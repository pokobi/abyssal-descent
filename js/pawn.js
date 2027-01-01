'use strict';
// Pawn counter in the merchant hall: sell weapons, melee weapons, skills, attachments, items and grenades for a fraction of their price.
// The starting pistol (and bare fists) can't be sold; selling a weapon (in hand or in the bag) or an attachment mounted on one asks for
// confirmation first.
(function () {
  const PW = (G.Pawn = {});
  const U = G.U;
  PW.RATE = 0.4; // sell for 40% of the base price
  PW.ARM_RATE = 0.6; PW.SALVAGE = 0.2; // a weapon for more, and for 鉄屑回収 this much of its price on top, however worn
  PW.armPct = () => Math.round((PW.ARM_RATE + (G.player && G.player.has('e_salvage') ? PW.SALVAGE : 0)) * 100);
  PW.ratesText = () => `武器は買値の${PW.armPct()}%、ほかは${Math.round(PW.RATE * 100)}%で買い取り`;
  const P = () => G.player, GM = () => G.game;
  const fmt = (n) => U.fmt(n);
  const R = (r) => G.ui.R(r);

  // the class's starting kit (classes.js) is worth nothing, like the old starting pistol; its ultimate can't be sold (no forging any more:
  // a weapon is worth a share of its price, nothing on top)
  // (a kit weapon raised in rarity is worth what the raising added to its price - def.raised, data_weapons.js G.armAt: less than the
  // raising cost, so nothing is made by it, but no longer nothing)
  PW.armPrice = (def, kit) => (!def || !def.price ? 0 : kit ? Math.max(0, (def.raised || 0) - (G.Meta && G.Meta.kitRaise ? G.Meta.kitRaise(def) : 0)) : def.price); // (less what the 功績 branch raised it by: given too)
  // (dur: how whole it is, 0..1 - the more worn, the less it sells for, as armour does)
  PW.armValue = (def, kit, dur) => { const p = PW.armPrice(def, kit); return p > 0 ? Math.max(5, Math.round(p * (PW.ARM_RATE * (0.2 + 0.8 * (dur === undefined ? 1 : dur)) + (P().has('e_salvage') ? PW.SALVAGE : 0)) / 5) * 5) : 0; };
  PW.weaponValue = (w) => PW.armValue(w.def, w.kit, G.weapons.durOf(w));
  PW.meleeValue = (m) => PW.armValue(m.def, m.kit, G.weapons.durOf(m));
  PW.attValue = (id) => { const a = G.ATT_BY_ID[id]; if (!a || a.given) return 0; /* (the starting kit's) */ return Math.max(1, Math.round((a.price || 0) * PW.RATE / 5) * 5); };
  PW.skillValue = (sk) => (sk.kit ? Math.round((sk.def.price || 0) * PW.RATE * 0.2 * (sk.lv || 0) / 5) * 5 : Math.max(1, Math.round((sk.def.price || 0) * PW.RATE * (1 + 0.2 * (sk.lv || 0)) / 5) * 5));

  // a skill given up for another (a stone learnt with every slot full, one bought): taken in at what the buyer would pay for it (a class's
  // own first skill: only its levels). The coins are paid here; returns them. tradeText: what the choice of the slot shows
  PW.tradeText = (sk) => { const v = sk ? PW.skillValue(sk) : 0; return v > 0 ? `換金 +${fmt(v)}🪙` : '換金なし'; };
  PW.tradeInSkill = function (sk) {
    const v = sk ? PW.skillValue(sk) : 0; if (!(v > 0) || !GM().run) return 0;
    GM().run.coins += v;
    G.sfx.coins && G.sfx.coins(Math.min(8, 2 + Math.floor(v / 200)));
    G.ui.toast(`⚖️ ${sk.def.name} を換金 +${fmt(v)}🪙`, 'good');
    return v;
  };
  function pay(v, what) {
    if (PW.npc && PW.npc.act) PW.npc.act('deal');
    GM().run.coins += v;
    G.sfx.coins && G.sfx.coins(Math.min(8, 2 + Math.floor(v / 200)));
    G.sfx.ui('buy');
    G.ui.toast(`⚖️ ${what} を売却 +${fmt(v)}🪙`, 'good');
    G.ui.refreshWeapon(); G.ui.refreshItems();
    G.ui._ikey = null;
  }
  // re-open the list after every sale (or after backing out of a confirmation)
  const again = () => { GM()._keepModal = true; setTimeout(PW.open, 0); };

  function sellGun(w, withAtts) {
    const p = P(), i = p.weapons.indexOf(w); if (i < 0) return;
    let v = PW.weaponValue(w), kept = 0; // (kept: the attachments that went into the bag, never onto another gun by themselves: GM.attOff; the rest were laid at your feet, which IV.give says)
    const atts = Object.values(w.atts || {}).filter((a) => G.ATT_BY_ID[a]);
    if (withAtts) { v += atts.reduce((s, a) => s + PW.attValue(a), 0); } else for (const a of atts) if (GM().attOff(a)) kept++;
    w.atts = {};
    const wasCur = p.weapon === w;
    p.weapons.splice(i, 1);
    p.wOrder = (p.wOrder || []).map((t) => (t === w ? null : t));
    if (p.wIdx >= p.weapons.length || wasCur) p.wIdx = 0;
    else if (i < p.wIdx) p.wIdx--;
    G.weapons.dirty = true;
    if (!p.weapons.length) { if (!p.meleeMode) G.weapons.setMelee(); } // (the last gun: on with the melee weapon / fists)
    else if (!p.meleeMode) G.weapons.equip(false);
    G.weapons.order();
    pay(v, w.def.name + (withAtts && atts.length ? '（アタッチメント込み）' : ''));
    if (kept) G.ui.toastSmall(`🗃️ アタッチメント${kept}個をインベントリへ移した`);
  }
  function sellMelee() {
    const p = P(), m = p.melee, v = PW.meleeValue(m);
    if (m.atts && m.atts.core && GM().attOff(m.atts.core)) { setTimeout(() => G.ui.toastSmall(`🗃️ ${G.ATT_BY_ID[m.atts.core].name}をインベントリへ移した`), 0); } // (its 属性コア goes to the inventory)
    p.melee = G.weapons.makeMelee(G.BARE_MELEE || 'fists');
    if (p.meleeMode) G.weapons.melee.equip(false);
    pay(v, m.def.name);
  }
  function sellAtt(id, from) {
    const p = P();
    if (from === 'stash') { const k = p.attStash.indexOf(id); if (k < 0) return; p.attStash.splice(k, 1); }
    else { const a = G.ATT_BY_ID[id]; delete from.atts[a.slot]; from.ver++; G.weapons.dirty = true; GM().capMag(from); if (!p.meleeMode && from === p.weapon) G.weapons.equip(true); }
    pay(PW.attValue(id), G.ATT_BY_ID[id].name);
  }

  function sellSkill(i) {
    const p = P(), sk = p.skills[i]; if (!sk) return;
    const v = PW.skillValue(sk);
    if (sk.def.ult && sk.kit) return; // (the class's own ultimate is never sold)
    // Q is never empty: selling an ultimate puts the class's starting one back (still unsellable, on a 30 s cooldown)
    p.skills[i] = sk.def.ult ? Object.assign(G.abilities.makeSlot(G.Classes ? G.Classes.of(p.cls).ult : G.DEFAULT_ULT), { cd: 30, kit: true }) : null;
    G.ui.buildAbilityRow && G.ui.buildAbilityRow();
    pay(v, sk.def.name);
  }
  function confirmSkill(i) {
    const sk = P().skills[i], d = sk.def, key = G.input.skillKey(i);
    const augs = [...P().buffs.keys()].filter((id) => G.BUFF_BY_ID[id] && G.BUFF_BY_ID[id].skill === sk.id).length;
    ask(`⚠ ${d.ult ? 'アルティメット' : 'スキル'}を売却しますか？`, `<b style="color:${R(d.rarity)}">[${key}] ${d.icon} ${U.esc(d.name)}${G.abilities.lvText(sk) ? ' ' + G.abilities.lvText(sk) : ''}</b> を売却します。${d.ult ? `${key}枠は初期のアルティメット（${G.SKILL_BY_ID[G.Classes ? G.Classes.of(P().cls).ult : G.DEFAULT_ULT].name}）に戻ります。` : key + '枠は空になります。'}${augs ? `<br>このスキル専用の強化（${augs}種）は同じスキルを再び入手するまで効果がありません。` : ''}`, [
      { icon: '💰', label: `売る（+${fmt(PW.skillValue(sk))}🪙）`, onPick: () => { sellSkill(i); again(); } },
      { icon: '↩', label: 'キャンセル', onPick: again },
    ]);
  }
  // ---------------- confirmations ----------------
  // (a phone's: a PC asks in the card of its own screen, invui.js)
  const ask = (t, d, o) => GM().modal(t, d, o);
  function confirmGun(w) {
    const atts = Object.values(w.atts || {}).filter((a) => G.ATT_BY_ID[a]);
    const base = PW.weaponValue(w), extra = atts.reduce((s, a) => s + PW.attValue(a), 0);
    const attTxt = atts.length ? `<br>装着中のアタッチメント：${atts.map((a) => `${G.ATT_BY_ID[a].icon} ${G.ATT_BY_ID[a].name}`).join('・')}` : '';
    const opts = [];
    if (atts.length) {
      opts.push({ icon: '🗃️', label: `武器だけ売る（+${fmt(base)}🪙）`, sub: 'アタッチメントは外してインベントリへ', onPick: () => { sellGun(w, false); again(); } });
      opts.push({ icon: '💰', label: `アタッチメントごと売る（+${fmt(base + extra)}🪙）`, onPick: () => { sellGun(w, true); again(); } });
    } else opts.push({ icon: '💰', label: `売る（+${fmt(base)}🪙）`, onPick: () => { sellGun(w, false); again(); } });
    opts.push({ icon: '↩', label: 'キャンセル', onPick: again });
    ask('⚠ 武器を売却しますか？', `<b style="color:${R(w.def.rarity)}">${G.weapons.keyLabel(w)}${w.def.icon} ${U.esc(w.def.name)}</b> を売却します。売却した武器は戻りません。${attTxt}${P().weapons.length <= 1 ? `<br><b style="color:#ff8a70">⚠ これが最後の銃です。売ると${P().melee && P().melee.id !== (G.BARE_MELEE || 'fists') ? '近接武器' : '素手'}だけで戦うことになります。</b>` : ''}`, opts);
  }
  function confirmMelee() {
    const m = P().melee;
    ask('⚠ 近接武器を売却しますか？', `<b style="color:${R(m.def.rarity)}">${m.def.icon} ${U.esc(m.def.name)}</b> を売却します。売ると近接武器は素手になります。`, [
      { icon: '💰', label: `売る（+${fmt(PW.meleeValue(m))}🪙）`, onPick: () => { sellMelee(); again(); } },
      { icon: '↩', label: 'キャンセル', onPick: again },
    ]);
  }
  // a weapon in the bag: asked as one in hand is, always (what is on it goes with it, or into the bag)
  function confirmBagArm(it) {
    const IV = G.Inv, d = IV.def(it), atts = Object.values((it.gun && it.gun.atts) || {}).filter((a) => G.ATT_BY_ID[a]);
    const all = IV.value(Object.assign({}, it, { n: 1 })), extra = atts.reduce((s, a) => s + PW.attValue(a), 0);
    const held = () => IV.pcs(P()).some((c) => c.items.includes(it));
    const opts = [];
    if (atts.length) {
      opts.push({ icon: '🗃️', label: `武器だけ売る（+${fmt(all - extra)}🪙）`, sub: 'アタッチメントは外してインベントリへ', onPick: () => {
        if (held()) { it.gun = Object.assign({}, it.gun, { atts: {} }); sellInst(it, 1); const kept = atts.filter((a) => GM().attOff(a)).length; if (kept) G.ui.toastSmall(`🗃️ アタッチメント${kept}個をインベントリへ移した`); }
        again();
      } });
      opts.push({ icon: '💰', label: `アタッチメントごと売る（+${fmt(all)}🪙）`, onPick: () => { if (held()) sellInst(it, 1); again(); } });
    } else opts.push({ icon: '💰', label: `売る（+${fmt(all)}🪙）`, onPick: () => { if (held()) sellInst(it, 1); again(); } });
    opts.push({ icon: '↩', label: 'キャンセル', onPick: again });
    const attTxt = atts.length ? `<br>装着中のアタッチメント：${atts.map((a) => `${G.ATT_BY_ID[a].icon} ${G.ATT_BY_ID[a].name}`).join('・')}` : '';
    ask(it.type === 'melee' ? '⚠ 近接武器を売却しますか？' : '⚠ 武器を売却しますか？', `インベントリの <b style="color:${R(d.rarity)}">${d.icon} ${U.esc(d.name)}</b> を売却します。売却した武器は戻りません。${attTxt}`, opts);
  }
  function confirmAtt(id, w) {
    const a = G.ATT_BY_ID[id];
    ask('⚠ 装着中のアタッチメントを売却しますか？', `<b style="color:${R(a.rarity)}">${a.icon} ${U.esc(a.name)}</b> は <b>${G.weapons.keyLabel(w)}${w.def.icon} ${U.esc(w.def.name)}</b> に装着中です。<br>外して売却するとその武器から効果（${U.esc(a.desc)}）が失われます。`, [
      { icon: '💰', label: `外して売る（+${fmt(PW.attValue(id))}🪙）`, onPick: () => { sellAtt(id, w); again(); } },
      { icon: '↩', label: 'キャンセル', onPick: again },
    ]);
  }

  // ---------------- the counter: categories, one row per thing, bulk sale of valuables ----------------
  PW.tab = 'all';
  PW._top = {}; // (each tab's place in the list while the counter is open: PW.open from the counter starts it afresh)
  const CATS = [['all', '全て'], ['weapon', '🔫 武器'], ['melee', '🗡️ 近接'], ['att', '🔩 アタッチメント'], ['item', '🧪 消耗品'], ['grenade', '💣 投擲物'], ['skill', '🔮 スキル'], ['armor', '🛡️ 防具'], ['valuable', '💰 金品']];
  function sellInst(it, n) {
    const p = P(), IV = G.Inv; n = Math.min(n || 1, it.n);
    const unit = IV.value(Object.assign({}, it, { n: 1 }));
    const d = IV.def(it);
    const home = IV.pcs(p).find((c) => c.items.includes(it)) || p.bag;
    it.n -= n; if (it.n <= 0) IV.remove(home, it); else IV.changed(home);
    if (it.type === 'item' && d.cat === 'grenade' && G.GrenHold && G.GrenHold.active()) G.GrenHold.putAway(true);
    pay(unit * n, d.name + (n > 1 ? ` ×${n}` : ''));
  }
  const worn = (o) => (G.weapons.durOf(o) < 1 ? '・' + G.weapons.durInfo(o).text : '');
  function rows() {
    const p = P(), IV = G.Inv, out = [];
    const guns = G.weapons.gunsInOrder();
    for (const w of guns) {
      const start = w.id === 'starter' || !!w.kit, last = p.weapons.length <= 1, atts = Object.values(w.atts || {}).filter((a) => G.ATT_BY_ID[a]); // (the last gun sells too, after a warning)
      out.push({ cat: 'weapon', ref: w, last, icon: w.def.icon, el: G.Elem.tagOf(w), rc: w.def.rarity, name: `${G.weapons.keyLabel(w)}${w.def.name}`, sub: `${last ? '⚠ 最後の銃・' : ''}${start ? '初期装備（0🪙）' : '銃'}${atts.length ? `・アタッチメント${atts.length}個装着中` : ''}${worn(w)}`, v: PW.weaponValue(w), act: () => { GM()._keepModal = true; setTimeout(() => confirmGun(w), 0); } });
    }
    if (p.melee && p.melee.id !== (G.BARE_MELEE || 'fists')) { const startM = p.melee.id === G.DEFAULT_MELEE || !!p.melee.kit; out.push({ cat: 'melee', ref: p.melee, icon: p.melee.def.icon, el: G.Elem.tagOf(p.melee), rc: p.melee.def.rarity, name: p.melee.def.name, sub: `${startM ? '初期近接武器（0🪙）' : '近接武器'}・売ると素手になる${worn(p.melee)}`, v: PW.meleeValue(p.melee), act: () => { GM()._keepModal = true; setTimeout(() => confirmMelee(), 0); } }); }
    for (const w of guns) for (const sl in w.atts) { const id = w.atts[sl], a = G.ATT_BY_ID[id]; if (a) out.push({ cat: 'att', ref: w, sl, icon: a.icon, el: G.Elem.tagOf(a), rc: a.rarity, name: a.name, sub: `${a.given ? '初期装備（0🪙）・' : ''}${w.def.name}に装着中`, v: PW.attValue(id), act: () => { GM()._keepModal = true; setTimeout(() => confirmAtt(id, w), 0); } }); }
    p.skills.forEach((sk, i) => { if (!sk) return; const def = !!(sk.kit && sk.def.ult); out.push({ cat: 'skill', ref: sk, sl: i, icon: sk.def.icon, el: G.Elem.tagOf(sk.def), rc: sk.def.rarity, name: `[${G.input.skillKey(i)}] ${sk.def.name}${G.abilities.lvText(sk) ? ' ' + G.abilities.lvText(sk) : ''}`, sub: def ? '初期装備のアルティメットは売れません' : sk.def.ult ? 'アルティメット' : sk.kit ? `初期装備のスキル${sk.lv ? '' : '（未強化は0🪙）'}` : 'スキル', v: def ? 0 : PW.skillValue(sk), no: def, act: () => { GM()._keepModal = true; setTimeout(() => confirmSkill(i), 0); } }); });
    // everything in the bag
    for (const it of IV.pcs(p).flatMap((c) => c.items).sort((a, b) => (a.type || '').localeCompare(b.type || '') || (a.id || '').localeCompare(b.id || ''))) {
      const d = IV.def(it); if (!d) continue;
      const cat = it.type === 'item' ? (d.cat === 'grenade' ? 'grenade' : 'item') : it.type === 'gun' ? 'weapon' : it.type;
      const unit = IV.value(Object.assign({}, it, { n: 1 }));
      const sub = it.type === 'armor' ? `${IV.recs(IV.bagArmor(p), p).has(it) ? '★ おすすめ・' : ''}${G.ARMOR_SLOT_BY_ID[d.slot].name}防具・防御力${d.def}${it.main ? '・◆' + G.mainText(it) : ''}${it.ench && it.ench.length ? '・' + it.ench.map(G.enchantText).join(' ') : ''}` : it.type === 'valuable' ? '金品 · 売却専用' : it.type === 'att' ? `${d.given ? '初期装備（0🪙）' : 'アタッチメント'} · インベントリ` : IV.isArm(it) ? `${it.type === 'gun' ? '銃' : '近接武器'} · インベントリ${worn(it)}` : d.passive ? '所持品 · 常時発動' : cat === 'grenade' ? '投擲物' : '消耗品';
      out.push({ key: it, cat, icon: it.type === 'armor' ? G.armorIcon(d) : d.icon, kc: G.InvUI && G.InvUI.kindCls ? G.InvUI.kindCls(it) : '', el: G.Elem.itemTag(it), rc: d.rarity, name: d.name + (it.n > 1 ? ` ×${it.n}` : ''), sub, v: unit, n: it.n, act: IV.isArm(it) ? () => { GM()._keepModal = true; setTimeout(() => confirmBagArm(it), 0); } : () => { sellInst(it, 1); sold(it); }, actAll: it.n > 1 ? () => { sellInst(it, it.n); sold(it); } : null });
    }
    return out;
  }
  // tab bulk sales (all but valuables) always ask first: what goes, for how much, and any piece worth a second look
  function confirmBulk(title, what, sum, warn, doSell) {
    GM()._keepModal = true;
    setTimeout(() => ask(title, `${what} <b>（+${fmt(sum)}🪙）</b> を売却します。${warn ? `<br><span style="color:#e080ff">⚠ ${warn} が含まれています。</span>` : ''}`, [
      { icon: '💰', label: `全て売る（+${fmt(sum)}🪙）`, onPick: () => { doSell(); again(); } },
      { icon: '↩', label: 'キャンセル', onPick: again },
    ]), 0);
  }
  function getBulk(tab) {
    const p = P(), IV = G.Inv;
    if (tab === 'valuable' || tab === 'all') {
      const items = p.bag.items.filter((o) => o.type === 'valuable');
      const sum = items.reduce((s, o) => s + IV.value(o), 0);
      return {
        label: `💰 金品を一括売却（${items.length}点 +${fmt(sum)}🪙）`,
        count: items.length,
        primary: true,
        act: () => {
          if (!items.length) return;
          for (const o of items) IV.remove(p.bag, o);
          pay(sum, `金品${items.length}点`);
          PW.open();
        },
      };
    }
    if (tab === 'armor') {
      const armors = p.bag.items.filter((o) => o.type === 'armor');
      const count = armors.reduce((n, o) => n + (o.n || 1), 0);
      const sum = armors.reduce((s, o) => s + IV.value(o), 0);
      const ench = armors.filter((o) => o.ench && o.ench.length);
      const epics = armors.filter((o) => { const d = IV.def(o); return d && G.RARITY[d.rarity]?.tier >= 3; });
      return {
        label: `🛡️ 未装備の防具を一括売却（${count}点 +${fmt(sum)}🪙）`,
        count,
        primary: false,
        act: () => {
          if (!armors.length) return;
          const w = [];
          if (ench.length) w.push(`エンチャント付き <b>${ench.length}点</b>`);
          if (epics.length) w.push(`エピック以上 <b>${epics.length}点</b>`);
          confirmBulk('🛡️ 防具を一括売却しますか？', `未装備の防具 <b>${count}点</b>`, sum, w.join('・'), () => {
            for (const o of armors.slice()) IV.remove(p.bag, o);
            pay(sum, `防具${count}点`);
          });
        },
      };
    }
    if (tab === 'att') {
      const atts = p.bag.items.filter((o) => o.type === 'att');
      const count = atts.reduce((n, o) => n + (o.n || 1), 0);
      const sum = atts.reduce((s, o) => s + IV.value(o), 0);
      return {
        label: `🔩 未装着アタッチメントを一括売却（${count}点 +${fmt(sum)}🪙）`,
        count,
        primary: false,
        act: () => {
          if (!atts.length) return;
          const rare = atts.filter((o) => G.RARITY[G.ATT_BY_ID[o.id].rarity]?.tier >= 3).length;
          confirmBulk('🔩 アタッチメントを一括売却しますか？', `未装着のアタッチメント <b>${count}点</b>`, sum, rare ? `エピック以上 <b>${rare}点</b>` : '', () => {
            for (const o of atts.slice()) IV.remove(p.bag, o);
            pay(sum, `アタッチメント${count}点`);
          });
        },
      };
    }
    if (tab === 'item') {
      const items = IV.pcs(p).flatMap((c) => c.items).filter((o) => o.type === 'item' && G.ITEM_BY_ID[o.id] && G.ITEM_BY_ID[o.id].cat !== 'grenade');
      const count = items.reduce((n, o) => n + (o.n || 1), 0);
      const sum = items.reduce((s, o) => s + IV.value(o), 0);
      return {
        label: `🧪 消耗品を一括売却（${count}点 +${fmt(sum)}🪙）`,
        count,
        primary: false,
        act: () => {
          if (!items.length) return;
          const rare = items.filter((o) => G.RARITY[G.ITEM_BY_ID[o.id].rarity]?.tier >= 3).reduce((n, o) => n + (o.n || 1), 0);
          confirmBulk('🧪 消耗品を一括売却しますか？', `消耗品 <b>${count}点</b>`, sum, rare ? `エピック以上 <b>${rare}点</b>` : '', () => {
            for (const o of items.slice()) {
              const home = IV.pcs(p).find((c) => c.items.includes(o)) || p.bag;
              IV.remove(home, o);
            }
            pay(sum, `消耗品${count}点`);
          });
        },
      };
    }
    if (tab === 'grenade') {
      const grens = IV.pcs(p).flatMap((c) => c.items).filter((o) => o.type === 'item' && G.ITEM_BY_ID[o.id] && G.ITEM_BY_ID[o.id].cat === 'grenade');
      const count = grens.reduce((n, o) => n + (o.n || 1), 0);
      const sum = grens.reduce((s, o) => s + IV.value(o), 0);
      return {
        label: `💣 投擲物を一括売却（${count}点 +${fmt(sum)}🪙）`,
        count,
        primary: false,
        act: () => {
          if (!grens.length) return;
          const rare = grens.filter((o) => G.RARITY[G.ITEM_BY_ID[o.id].rarity]?.tier >= 3).reduce((n, o) => n + (o.n || 1), 0);
          confirmBulk('💣 投擲物を一括売却しますか？', `投擲物 <b>${count}点</b>`, sum, rare ? `エピック以上 <b>${rare}点</b>` : '', () => {
            for (const o of grens.slice()) {
              const home = IV.pcs(p).find((c) => c.items.includes(o)) || p.bag;
              IV.remove(home, o);
            }
            if (G.GrenHold && G.GrenHold.active()) G.GrenHold.putAway(true);
            pay(sum, `投擲物${count}点`);
          });
        },
      };
    }
    return null;
  }
  // the parts of the counter's screen (each drawn alone again after a sale: sold)
  const tabsHTML = (all) => CATS.map(([k, n]) => { const c = k === 'all' ? all.length : all.filter((r) => r.cat === k).length; return `<span class="pw-tab${PW.tab === k ? ' on' : ''}${c ? '' : ' none'}" data-t="${k}">${n} <small>${c}</small></span>`; }).join('');
  const bulkHTML = (bulk) => (bulk ? `<button class="btn${bulk.primary && bulk.count ? ' primary' : ''}" id="pw-bulk-btn" ${bulk.count ? '' : 'disabled'}>${bulk.label}</button>` : '');
  const rowIn = (r, i) => `<span class="pw-ic${r.kc ? ' ' + r.kc : ''}">${r.icon}${G.Elem.badge(r.el)}</span><div class="pw-t"><b>${U.esc(r.name)}</b><small>${U.esc(r.sub)}</small></div><span class="pw-v">${r.no ? '—' : '+' + fmt(r.v) + '🪙' + (r.n > 1 ? '<small>/1個</small>' : '')}</span>${r.no ? '' : `<button class="btn small" data-s="${i}">売る</button>`}${r.actAll ? `<button class="btn small" data-a="${i}">全て（+${fmt(r.v * r.n)}）</button>` : ''}`;
  const NONE = '<div class="pw-none">売却できるアイテムがない</div>';
  let cur = null; // (the counter as drawn: its screen, the drawing it is, its rows by their place)
  function wireRows(el, list) {
    // (a row sold out goes and the next comes up under the pointer: the second click of a double click is not taken for that row - UI.quickGuard)
    el.querySelectorAll('[data-s]').forEach((b) => b.onclick = () => { const r = list[+b.dataset.s]; if (r && G.ui.quickGuard(r.key)) r.act(); });
    el.querySelectorAll('[data-a]').forEach((b) => b.onclick = () => { const r = list[+b.dataset.a]; if (r && r.actAll && G.ui.quickGuard(r.key)) r.actAll(); });
  }
  function wireTabs(s) {
    // (each tab keeps its own place in the list: a tab opened again is where it was left; a new one starts at the top)
    s.querySelectorAll('.pw-tab').forEach((t) => t.onclick = () => {
      const l0 = s.querySelector('.pw-list'), pn0 = s.querySelector('.pw-panel'); PW._top[PW.tab] = [l0 ? l0.scrollTop : 0, pn0 ? pn0.scrollTop : 0];
      PW.tab = t.dataset.t; G.sfx.ui('click'); G.ui._noKeep = true; PW.open();
      const k = PW._top[PW.tab], s2 = document.querySelector('#screens .screen'); if (!k || !s2) return;
      const l1 = s2.querySelector('.pw-list'), pn1 = s2.querySelector('.pw-panel'); if (pn1) pn1.scrollTop = k[1]; if (l1) l1.scrollTop = k[0];
    });
  }
  function wireBulk(s, bulk) { const b = s.querySelector('#pw-bulk-btn'); if (b && bulk) b.onclick = bulk.act; }
  PW.open = function () {
    if (!window.G_MOBILE || G.SP) return PW.openTable();
    const all = rows();
    const list = all.filter((r) => PW.tab === 'all' || r.cat === PW.tab);
    const bulk = getBulk(PW.tab);
    GM().state = 'modal'; G.input.exitLock();
    const s = G.ui.screen(`<div class="panel pw-panel" style="width:min(940px,96vw)">
      <div class="pw-head"><h2>⚖️ 買取屋</h2><span>${PW.ratesText()}（金品は満額）</span>${G.ui.coinBox()}</div>
      <div class="pw-tabs">${tabsHTML(all)}</div>
      <div class="pw-bulk">${bulkHTML(bulk)}</div>
      <div class="pw-list">${list.length ? list.map((r, i) => `<div class="pw-row${r.no ? ' no' : ''}" data-r="${i}" style="--rc:${R(r.rc || 'common')}">${rowIn(r, i)}</div>`).join('') : NONE}</div>
      <div style="text-align:right;margin-top:10px"><button class="btn" id="pw-close">🚶 取引を終える</button></div></div>`, 'dim');
    cur = { s, gen: s._gen, list };
    wireTabs(s);
    wireRows(s, list);
    wireBulk(s, bulk);
    s.querySelector('#pw-close').onclick = () => { G.sfx.ui('back'); GM()._keepModal = false; GM().resume(); };
  };
  // one row's thing sold (one, or all of it): that row drawn again - or gone, sold out - and the tabs' counts, the coins and the bulk
  // button; the rest of the screen is left as it is. The counter drawn since by another hand (a confirmation over it): drawn whole
  function sold(key) {
    const c = cur, s = c && c.s;
    if (!s || G.ui.gone(s, c.gen) || GM().state !== 'modal') return PW.open();
    const i = c.list.findIndex((r) => r && r.key === key), el = i >= 0 ? s.querySelector(`.pw-row[data-r="${i}"]`) : null;
    if (!el) return PW.open();
    const all = rows(), nr = all.find((r) => r.key === key && (PW.tab === 'all' || r.cat === PW.tab));
    if (nr) {
      c.list[i] = nr;
      el.className = 'pw-row' + (nr.no ? ' no' : ''); el.style.setProperty('--rc', R(nr.rc || 'common'));
      G.ui.put(el, rowIn(nr, i)); wireRows(el, c.list);
    } else {
      c.list[i] = null; el.remove();
      const ls = s.querySelector('.pw-list'); if (ls && !c.list.some(Boolean)) G.ui.put(ls, NONE);
    }
    const tb = s.querySelector('.pw-tabs'); if (tb) { G.ui.put(tb, tabsHTML(all)); wireTabs(s); }
    const bulk = getBulk(PW.tab), bk = s.querySelector('.pw-bulk'); if (bk) { G.ui.put(bk, bulkHTML(bulk)); wireBulk(s, bulk); }
    const cb = s.querySelector('.pw-head .coinbox b'); if (cb) cb.textContent = fmt((GM().run && GM().run.coins) || 0);
  }

  // ================ the table (a PC's counter) ================
  // On a PC the counter is the bag's own screen with a table at its right (invui.js, kind 'pawn'): what is laid on it is sold together, and
  // until then it is only set down. from: where each thing was - its grid and cell, the hand, the part of the body or the place on a weapon -
  // to put it back there. Closed, an area left or a save made meanwhile: all of it is still yours (PW.back, PW.saved)
  const COLS = 8, ROWS = 5;
  // blade: the melee weapon was in the hand when the first weapon was laid down (with each one laid the hand goes on to the next)
  let T = null, blade = false; const from = new Map();
  PW.table = () => T || (T = G.Inv.container(COLS, ROWS, '買取屋', 'pawn'));
  PW.laid = () => (T ? T.items : []);
  // (as many rows as its things need and one more, five at the least; what has left it is forgotten)
  PW.trim = function () {
    const c = PW.table(), n = c.items.reduce((m, o) => Math.max(m, o.y + G.Inv.size(o)[1]), 0);
    c.rows = n >= ROWS ? n + 1 : ROWS;
    for (const o of [...from.keys()]) if (!c.items.includes(o)) from.delete(o);
  };
  // where a thing let go over x, y comes to lie: there, else the first free place, the table made longer for it
  PW.spot = function (it, x, y, rot) {
    const IV = G.Inv, c = PW.table();
    if (x !== undefined && IV.fitsAt(c, it, x, y, rot)) return { x, y, rot: rot & 3 };
    for (let k = 0; k < 40; k++) { const s = IV.findSpot(c, it); if (s) return s; c.rows++; }
    return null;
  };
  // what may be laid there: '' or why not
  PW.why = function (o) {
    const p = P();
    if (o.eq && G.Inv.locked(p, o.eq)) return 'ロック中の防具は売れない';
    if (o.melee && (!p.melee || p.melee.id === (G.BARE_MELEE || 'fists'))) return '素手は売れない';
    return '';
  };
  // o: { it, from } in a grid · { eq } worn · { as: { w, sl } } on a weapon in hand · { w } a gun in hand · { melee: true }.
  // at: { x, y, rot } where it was let go; n: only so many of it
  PW.lay = function (o, at, n) {
    const IV = G.Inv, p = P(), c = PW.table(), was = IV.noAuto; at = at || {};
    if (PW.why(o)) return false;
    let it = o.it, note = null;
    IV.noAuto = true;
    try {
      if (o.w || o.melee) {
        const w = o.w || p.melee, probe = o.w ? GM().gunItem(w) : GM().meleeItem(w), s = PW.spot(probe, at.x, at.y, at.rot), k = o.w ? G.weapons.order().indexOf(w) : -1, mode = !!p.meleeMode, cur = o.w ? w === p.weapon && !mode : mode;
        if (!s || !(o.w ? GM().stowGun(w, c, s.x, s.y, s.rot) : GM().stowMelee(c, s.x, s.y, s.rot))) return false;
        const L = [...from.values()]; if (!L.some((x) => x.arm)) blade = mode;
        from.set(c.items[c.items.length - 1], { hand: k, melee: !o.w, cur: cur && !L.some((x) => x.cur), arm: w });
        return true;
      }
      if (o.eq) { it = p.equip[o.eq]; if (!it) return false; note = { eq: o.eq }; IV.unworn(p, o.eq); }
      else if (o.as) { const id = o.as.w.atts[o.as.sl]; if (!id) return false; it = IV.make('att', id, 1); note = { as: { w: o.as.w, sl: o.as.sl } }; GM().setPart(o.as.w, o.as.sl, null); }
      else {
        if (!it || !o.from || !o.from.items.includes(it)) return false;
        const d = IV.def(it), k = Math.min(n || it.n, it.n); note = { c: o.from, x: it.x, y: it.y, rot: it.rot & 3 };
        if (k < it.n) { it.n -= k; IV.changed(o.from); it = IV.make(it.type, it.id, k); } else IV.remove(o.from, it);
        if (it.type === 'item' && d.cat === 'grenade' && G.GrenHold && G.GrenHold.active()) G.GrenHold.putAway(true);
        if (IV.stacks(it)) for (const q of c.items) if (it.n > 0 && q.type === it.type && q.id === it.id && q.n < IV.maxStack(q)) { const m = Math.min(IV.maxStack(q) - q.n, it.n); q.n += m; it.n -= m; }
        if (it.n <= 0) { IV.changed(c); return true; }
      }
      Object.assign(it, PW.spot(it, at.x, at.y, at.rot)); c.items.push(it); from.set(it, note); IV.changed(c);
      return true;
    } finally { IV.noAuto = was; }
  };
  // off the table: back where it was when that is still free, else wherever there is room, the bag packed again for it if need be (no room
  // at all: it goes on to the box by the gates, never lost - IV.overflow)
  PW.home = function (it, n) {
    const IV = G.Inv, p = P(), c = PW.table(), q = from.get(it) || {}, was = IV.noAuto;
    if (!c.items.includes(it)) return;
    if (n && n < it.n) { it.n -= n; it = IV.make(it.type, it.id, n); } else { IV.remove(c, it); from.delete(it); }
    // (a weapon taken up again is a new one in the hand: a part laid down off it before goes back on that one)
    const again = (w) => { for (const x of from.values()) if (x.as && x.as.w === q.arm) x.as.w = w; };
    IV.noAuto = true;
    try {
      if (q.eq && !p.equip[q.eq]) { IV.equip(p, it, null); return; }
      if (q.as) { const w = q.as.w; if ((w === p.melee || p.weapons.includes(w)) && !w.atts[q.as.sl] && G.attOk(G.ATT_BY_ID[it.id], w)) { GM().setPart(w, q.as.sl, it.id); return; } }
      if (q.melee && p.melee.id === (G.BARE_MELEE || 'fists')) { GM().takeMelee(it, true); again(p.melee); if (q.cur && !p.meleeMode) G.weapons.setMelee(); return; }
      if (q.hand >= 0 && p.weapons.length < p.stats.weaponSlots) {
        const keys = G.weapons.order().slice(), mode = p.meleeMode; if (!GM().takeGun(it, true, !q.cur && p.weapons.length > 0)) return IV.overflow(p, it);
        again(p.weapons[p.weapons.length - 1]);
        if (!keys[q.hand]) { keys[q.hand] = p.weapons[p.weapons.length - 1]; p.wOrder = keys.map((x) => x || null); G.weapons.order(); G.ui.refreshWeapon(); }
        if (mode && !q.cur && !p.meleeMode && (p.weapons.length > 1 || blade)) G.weapons.setMelee();
        return;
      }
      if (q.c && IV.pcs(p).includes(q.c) && IV.fitsAt(q.c, it, q.x, q.y, q.rot)) { Object.assign(it, { x: q.x, y: q.y, rot: q.rot }); q.c.items.push(it); IV.changed(q.c); return; }
      it.rot = 0; const left = IV.stow(p, it);
      if (left > 0) { it.n = left; IV.overflow(p, it); }
    } finally { IV.noAuto = was; }
  };
  // all of it (what has a place of its own in the bag first, so that nothing else is put there; the weapons before what was fitted to them)
  PW.back = function () {
    if (!T || !T.items.length) return 0;
    const rank = (it) => { const q = from.get(it) || {}; return q.c ? 0 : q.arm ? 1 : 2; }, L = T.items.slice().sort((a, b) => rank(a) - rank(b));
    for (const it of L) PW.home(it);
    PW.wipe();
    return L.length;
  };
  // forgotten, not given back: whose they were is dealt or read anew, all of what they have (a new run, a save taken up - IV.setupPlayer)
  PW.wipe = function () { if (T) { T.items = []; T.rows = ROWS; } from.clear(); };
  // (for the save: in the bag, at the cell it came from; what came from elsewhere is given a place as the save is read, IV.load)
  PW.saved = () => PW.laid().map((it) => { const q = from.get(it) || {}, s = G.Inv.ser(it), b = q.c && q.c === P().bag; return Object.assign(s, b ? { x: q.x, y: q.y, r: q.rot & 3 } : { x: -1, y: -1, r: 0 }); });
  // the kinds that are laid down all at once. A press more, with none left in the bag, takes them back
  PW.KINDS = [['valuable', '金品'], ['armor', '防具'], ['att', 'アタッチメント'], ['item', '消耗品'], ['grenade', '投擲物']];
  const kindOf = (it) => (it.type === 'item' ? ((G.ITEM_BY_ID[it.id] || {}).cat === 'grenade' ? 'grenade' : 'item') : it.type);
  // of a kind: what is with you, what lies on the table (each a list of { it, from }), what the first is worth
  PW.kind = function (k) {
    const IV = G.Inv, mine = []; for (const c of IV.pcs(P())) for (const it of c.items) if (kindOf(it) === k) mine.push({ it, from: c });
    return { mine, laid: PW.laid().filter((it) => kindOf(it) === k), v: mine.reduce((s, o) => s + IV.value(o.it), 0) };
  };
  PW.layKind = function (k) {
    const K = PW.kind(k); if (!K.mine.length) { K.laid.forEach((it) => PW.home(it)); return K.laid.length; }
    K.mine.sort((a, b) => G.Inv.value(b.it) - G.Inv.value(a.it)).forEach((o) => PW.lay(o)); return K.mine.length;
  };
  // what lies there: how many, for how much, the weapons among it, what is fitted to them and is worth
  PW.sum = function () {
    const IV = G.Inv, L = PW.laid(), arms = L.filter(IV.isArm), atts = arms.flatMap((it) => Object.values((it.gun && it.gun.atts) || {}).filter((a) => G.ATT_BY_ID[a]));
    return { n: L.length, v: L.reduce((s, it) => s + IV.value(it), 0), arms, atts, attV: atts.reduce((s, a) => s + PW.attValue(a), 0) };
  };
  // sold, all of it. bare: what is fitted to the weapons is kept, and goes into the bag
  PW.sell = function (bare) {
    const S = PW.sum(), L = PW.laid().slice(), IV = G.Inv; if (!L.length || !GM().run) return false;
    T.items = []; from.clear(); T.rows = ROWS; IV.changed(T);
    pay(S.v - (bare ? S.attV : 0), L.length === 1 ? IV.def(L[0]).name + (L[0].n > 1 ? ` ×${L[0].n}` : '') : `${L.length}点`);
    if (bare) { const kept = S.atts.filter((a) => GM().attOff(a)).length; if (kept) G.ui.toastSmall(`🗃️ アタッチメント${kept}個をインベントリへ移した`); }
    return true;
  };
  // a skill is not laid down: it is asked about and sold by itself (the class's own ultimate never is)
  PW.skillOk = (i) => { const sk = P().skills[i]; return !!sk && !(sk.def.ult && sk.kit); };
  PW.sellSkill = sellSkill;
  PW.openTable = function () {
    const s = G.world && G.world.sellPos, me = P().pos, at = s && s.distanceTo(me) < 4.5 ? s : me.clone(); // (walked away from, it closes: invui.js tick)
    G.InvUI.open(PW.table(), { type: 'pawn', pos: at, onClose: PW.back });
  };

  // ---------------- trade-in: a weapon that gets replaced is sold automatically ----------------
  // as the pawn counter pays for it (the class's own kit and bare fists are worth nothing)
  PW.tradeValue = function (w, melee) {
    if (!w || (melee && w.id === (G.BARE_MELEE || 'fists'))) return 0;
    return melee ? PW.meleeValue(w) : PW.weaponValue(w);
  };
  PW.tradeIn = function (w, melee) {
    const v = PW.tradeValue(w, melee);
    if (v > 0) {
      GM().run.coins += v;
      G.sfx.coins && G.sfx.coins(Math.min(6, 2 + Math.floor(v / 300)));
      G.ui.toast(`♻️ ${w.def.icon} ${w.def.name} を下取り +${fmt(v)}🪙`, 'good');
    }
    return v;
  };

  // ---------------- the counter in the merchant hall ----------------
  PW.setup = function (w) {
    if (!w.sellPos) return;
    const q = w.pawnNpc, m = G.KeepFigs.model('pawn', { yaw: q ? q.ry : Math.PI / 2, turn: 0.6 });
    if (q) m.group.position.set(q.x, 0.12, q.z); else m.group.position.set(w.sellPos.x - 1.6, 0, w.sellPos.z); // (the counter's own floor is a step up)
    w.group.add(m.group); (w.keepers || (w.keepers = [])).push(m);
    w.lightSources.push({ pos: w.sellPos.clone().add(new THREE.Vector3(0, 2.2, 0)), color: '#ffe0a0', intensity: 7, range: 7, flame: 0, emit: false, ph: 0, prio: 1.6, steady: true });
    PW.npc = m;
    PW.hintStart(w);
  };
  // ---- a few seconds after you step in, the counter is pointed out: a gold glow and light pillar on it, a screen marker, and a notice ----
  PW.h = null;
  PW.hintStart = function (w) {
    PW.hintEnd();
    const n = w.pawnNpc; if (!n) return;
    const g = new THREE.Group(); g.position.set(n.x, 0, n.z - 0.8);
    const glowM = new THREE.MeshBasicMaterial({ color: 0xffd060, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.BackSide });
    const box = new THREE.Mesh(new THREE.BoxGeometry(4.5, 1.5, 2.0), glowM); box.position.y = 0.62; g.add(box);
    const beamM = new THREE.MeshBasicMaterial({ color: 0xffd060, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 1.1, 7, 16, 1, true), beamM); beam.position.y = 4.4; g.add(beam);
    w.group.add(g);
    const root = document.getElementById('worldui'), el = document.createElement('div'); el.className = 'exit-mark pawn-mark'; el.style.setProperty('--c', '#ffd060'); el.style.display = 'none';
    el.innerHTML = '<span>💰</span><em>買取屋</em><b></b>'; if (root) root.appendChild(el);
    PW.h = { w, g, glowM, beamM, el, d: el.querySelector('b'), t: 0, toasted: false, done: false };
  };
  PW.hintEnd = function () {
    const h = PW.h; if (!h) return; PW.h = null;
    if (h.g.parent) h.g.parent.remove(h.g); h.glowM.dispose(); h.beamM.dispose(); h.el.remove();
  };
  const _pv = new THREE.Vector3();
  PW.update = function (dt) {
    const h = PW.h; if (!h) return;
    const GM = G.game;
    if (G.world !== h.w || GM.stage !== 'shop') { PW.hintEnd(); return; }
    if (GM.state === 'playing') h.t += dt;
    const P = G.player, sp = h.w.sellPos, near = Math.hypot(P.pos.x - sp.x, P.pos.z - sp.z) < 3.2;
    if (near && h.t > 2) h.done = true;
    const T0 = 1.5, T1 = 11, k = h.done ? 0 : h.t < T0 ? 0 : h.t > T1 ? 0 : Math.min(1, (h.t - T0) / 0.6, (T1 - h.t) / 1.2);
    if (h.t > T1 || (h.done && h.t > 2)) { PW.hintEnd(); return; }
    if (!h.toasted && h.t >= T0) { h.toasted = true; G.ui.toast('💰 買取屋', 'good'); G.sfx.ui && G.sfx.ui('select'); }
    const pulse = 0.55 + 0.45 * Math.sin(GM.time * 5);
    h.glowM.opacity = k * (0.16 + 0.16 * pulse); h.beamM.opacity = k * 0.16;
    // the screen marker: over the counter, at the screen edge when it is out of view
    const el = h.el; if (k <= 0) { el.style.display = 'none'; return; }
    _pv.set(sp.x, 3.0, sp.z + 1.4).project(G.camera);
    let sx = _pv.x, sy = _pv.y; const behind = _pv.z > 1; if (behind) { sx = -sx; sy = -sy; }
    let out = behind || Math.abs(sx) > 0.9 || Math.abs(sy) > 0.85;
    if (out) { const q = Math.max(Math.abs(sx) / 0.9, Math.abs(sy) / 0.85, 0.001); sx /= q; sy /= q; if (behind) sy = Math.max(sy, 0.85); }
    let px = (sx * 0.5 + 0.5) * innerWidth, py = (-sy * 0.5 + 0.5) * innerHeight;
    if (G.ui.markClamp) { const c = G.ui.markClamp(px, py, 38, 30, el); px = c[0]; py = c[1]; out = out || c[2]; } // (clear of the HUD's columns, the buttons and the other marks)
    el.style.display = ''; el.style.opacity = (0.9 * k).toFixed(2); el.style.left = Math.round(px) + 'px'; el.style.top = Math.round(py) + 'px';
    el.classList.toggle('edge', out);
    const dd = Math.round(Math.hypot(P.pos.x - sp.x, P.pos.z - sp.z)); if (h.dv !== dd) { h.dv = dd; h.d.textContent = dd + 'm'; }
  };
})();
