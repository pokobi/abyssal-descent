'use strict';
// Pawn counter in the merchant hall: sell weapons, melee weapons, skills, attachments, items and grenades for a fraction of their price.
// The starting pistol (and bare fists) can't be sold; selling a weapon or an attachment mounted on one asks for confirmation first.
(function () {
  const PW = (G.Pawn = {});
  const U = G.U;
  PW.RATE = 0.4; // sell for 40% of the base price
  const P = () => G.player, GM = () => G.game;
  const fmt = (n) => U.fmt(n);
  const R = (r) => G.ui.R(r);

  // the class's starting kit (classes.js) is worth only what was put into it (its upgrades), like the old starting pistol; its ultimate can't be sold
  // plus a share of the coins paid for forging it (areas.js FORGE_REFUND): a well-forged weapon is not thrown away for a newer one
  PW.forgeBack = (w) => Math.round((w.forge || 0) * G.Areas.FORGE_REFUND / 5) * 5;
  PW.weaponValue = (w) => (w.def.price && !w.kit ? Math.max(5, Math.round(w.def.price * PW.RATE * (1 + 0.2 * (w.lv || 0)) / 5) * 5) : (w.lv || 0) * 60) + PW.forgeBack(w);
  PW.meleeValue = (m) => (m.def.price && !m.kit ? Math.max(5, Math.round(m.def.price * PW.RATE * (1 + 0.2 * (m.lv || 0)) / 5) * 5) : (m.lv || 0) * 60) + PW.forgeBack(m);
  PW.attValue = (id) => { const a = G.ATT_BY_ID[id]; if (!a) return 0; if ((G.player.kitAtts || []).includes(id)) return 0; return Math.max(1, Math.round((a.price || 0) * PW.RATE / 5) * 5); };
  const spendKitAtt = (id) => { const k = G.player.kitAtts || [], i = k.indexOf(id); if (i >= 0) k.splice(i, 1); };
  PW.skillValue = (sk) => (sk.kit ? Math.round((sk.def.price || 0) * PW.RATE * 0.2 * (sk.lv || 0) / 5) * 5 : Math.max(1, Math.round((sk.def.price || 0) * PW.RATE * (1 + 0.2 * (sk.lv || 0)) / 5) * 5));

  // a skill given up for another (a stone learnt with every slot full, one bought): taken in at what the buyer would pay for it (a class's
  // own first skill: only its levels). The coins are paid here; returns them. tradeText: what the choice of the slot shows
  PW.tradeText = (sk) => { const v = sk ? PW.skillValue(sk) : 0; return v > 0 ? `換金 +${fmt(v)}🪙` : '換金なし'; };
  PW.tradeIn = function (sk) {
    const v = sk ? PW.skillValue(sk) : 0; if (!(v > 0) || !GM().run) return 0;
    GM().run.coins += v;
    G.sfx.coins && G.sfx.coins(Math.min(8, 2 + Math.floor(v / 200)));
    G.ui.toast(`⚖️ ${sk.def.name} を換金 +${fmt(v)}🪙`, 'good');
    return v;
  };
  function pay(v, what) {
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
    let v = PW.weaponValue(w);
    const atts = Object.values(w.atts || {}).filter((a) => G.ATT_BY_ID[a]);
    if (withAtts) { v += atts.reduce((s, a) => s + PW.attValue(a), 0); for (const a of atts) spendKitAtt(a); } else for (const a of atts) p.attStash.push(a);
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
    if (!withAtts && atts.length) G.ui.toastSmall(`🗃️ アタッチメント${atts.length}個をインベントリへ移した`);
  }
  function sellMelee() {
    const p = P(), m = p.melee, v = PW.meleeValue(m);
    if (m.atts && m.atts.core) { p.attStash.push(m.atts.core); setTimeout(() => G.ui.toastSmall(`🗃️ ${G.ATT_BY_ID[m.atts.core].name}をインベントリへ移した`), 0); } // (its 属性コア goes to the inventory)
    p.melee = G.weapons.makeMelee(G.BARE_MELEE || 'fists');
    if (p.meleeMode) G.weapons.melee.equip(false);
    pay(v, m.def.name);
  }
  function sellAtt(id, from) {
    const p = P();
    if (from === 'stash') { const k = p.attStash.indexOf(id); if (k < 0) return; p.attStash.splice(k, 1); }
    else { const a = G.ATT_BY_ID[id]; delete from.atts[a.slot]; from.ver++; G.weapons.dirty = true; if (!p.meleeMode && from === p.weapon) G.weapons.equip(true); }
    const av = PW.attValue(id); spendKitAtt(id);
    pay(av, G.ATT_BY_ID[id].name);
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
    GM().modal(`⚠ ${d.ult ? 'アルティメット' : 'スキル'}を売却しますか？`, `<b style="color:${R(d.rarity)}">[${key}] ${d.icon} ${U.esc(d.name)}${G.abilities.lvText(sk) ? ' ' + G.abilities.lvText(sk) : ''}</b> を売却します。${d.ult ? `${key}枠は初期のアルティメット（${G.SKILL_BY_ID[G.Classes ? G.Classes.of(P().cls).ult : G.DEFAULT_ULT].name}）に戻ります。` : key + '枠は空になります。'}${augs ? `<br>このスキル専用の強化（${augs}種）は、同じスキルを再び手に入れるまで効果がありません。` : ''}`, [
      { icon: '💰', label: `売る（+${fmt(PW.skillValue(sk))}🪙）`, onPick: () => { sellSkill(i); again(); } },
      { icon: '↩', label: 'やめる', onPick: again },
    ]);
  }
  // ---------------- confirmations ----------------
  function confirmGun(w) {
    const atts = Object.values(w.atts || {}).filter((a) => G.ATT_BY_ID[a]);
    const base = PW.weaponValue(w), extra = atts.reduce((s, a) => s + PW.attValue(a), 0);
    const attTxt = atts.length ? `<br>装着中のアタッチメント：${atts.map((a) => `${G.ATT_BY_ID[a].icon} ${G.ATT_BY_ID[a].name}`).join('、')}` : '';
    const opts = [];
    if (atts.length) {
      opts.push({ icon: '🗃️', label: `武器だけ売る（+${fmt(base)}🪙）`, sub: 'アタッチメントは外してインベントリへ', onPick: () => { sellGun(w, false); again(); } });
      opts.push({ icon: '💰', label: `アタッチメントごと売る（+${fmt(base + extra)}🪙）`, sub: 'アタッチメントも一緒に手放します', onPick: () => { sellGun(w, true); again(); } });
    } else opts.push({ icon: '💰', label: `売る（+${fmt(base)}🪙）`, onPick: () => { sellGun(w, false); again(); } });
    opts.push({ icon: '↩', label: 'やめる', onPick: again });
    GM().modal('⚠ 武器を売却しますか？', `<b style="color:${R(w.def.rarity)}">${G.weapons.keyLabel(w)}${w.def.icon} ${U.esc(w.def.name)}${w.lv ? ' +' + w.lv : ''}</b> を売却します。売った武器は戻ってきません。${w.lv ? `<br>⚒️ 鍛冶の強化（+${w.lv}）も失われます。` : ''}${attTxt}${P().weapons.length <= 1 ? `<br><b style="color:#ff8a70">⚠ これが最後の銃です。売ると銃が無くなり、${P().melee && P().melee.id !== (G.BARE_MELEE || 'fists') ? '近接武器' : '素手'}だけで戦うことになります。</b>` : ''}`, opts);
  }
  function confirmMelee() {
    const m = P().melee;
    GM().modal('⚠ 近接武器を売却しますか？', `<b style="color:${R(m.def.rarity)}">${m.def.icon} ${U.esc(m.def.name)}${m.lv ? ' +' + m.lv : ''}</b> を売却します。売ると近接武器は素手になります。`, [
      { icon: '💰', label: `売る（+${fmt(PW.meleeValue(m))}🪙）`, onPick: () => { sellMelee(); again(); } },
      { icon: '↩', label: 'やめる', onPick: again },
    ]);
  }
  function confirmAtt(id, w) {
    const a = G.ATT_BY_ID[id];
    GM().modal('⚠ 装着中のアタッチメントを売却しますか？', `<b style="color:${R(a.rarity)}">${a.icon} ${U.esc(a.name)}</b> は <b>${G.weapons.keyLabel(w)}${w.def.icon} ${U.esc(w.def.name)}</b> に装着中です。<br>外して売却すると、その武器から効果（${U.esc(a.desc)}）がなくなります。`, [
      { icon: '💰', label: `外して売る（+${fmt(PW.attValue(id))}🪙）`, onPick: () => { sellAtt(id, w); again(); } },
      { icon: '↩', label: 'やめる', onPick: again },
    ]);
  }

  function confirmArmor(it, n) {
    const d = G.ARMOR_BY_ID[it.id], v = G.Inv.value(Object.assign({}, it, { n: 1 })) * n;
    GM().modal('⚠ エンチャント付きの防具を売却しますか？', `<b style="color:${R(d.rarity)}">${G.armorIcon(d)} ${U.esc(d.name)}${n > 1 ? ` ×${n}` : ''}</b> を売却します。<br>付与されているエンチャント：${it.ench.map((e) => U.esc(G.enchantText(e))).join('、')}<br>売った防具は戻ってきません。`, [
      { icon: '💰', label: `売る（+${fmt(v)}🪙）`, onPick: () => { sellInst(it, n); again(); } },
      { icon: '↩', label: 'やめる', onPick: again },
    ]);
  }  // ---------------- the counter: categories, one row per thing, bulk sale of valuables ----------------
  PW.tab = 'all';
  PW._top = {}; // (each tab's place in the list while the counter is open: PW.open from the counter starts it afresh)
  const CATS = [['all', '全て'], ['weapon', '🔫 武器'], ['melee', '🗡️ 近接'], ['att', '🔩 アタッチメント'], ['item', '🧪 消耗品'], ['grenade', '💣 グレネード'], ['skill', '🔮 スキル'], ['armor', '🛡️ 防具'], ['part', '🔧 パーツ'], ['valuable', '💰 トレジャー']];
  function sellInst(it, n) {
    const p = P(), IV = G.Inv; n = Math.min(n || 1, it.n);
    const unit = IV.value(Object.assign({}, it, { n: 1 }));
    const d = IV.def(it);
    const home = IV.pcs(p).find((c) => c.items.includes(it)) || p.bag;
    it.n -= n; if (it.n <= 0) IV.remove(home, it); else IV.changed(home);
    if (it.type === 'item' && d.cat === 'grenade' && G.GrenHold && G.GrenHold.active()) G.GrenHold.putAway(true);
    pay(unit * n, d.name + (n > 1 ? ` ×${n}` : ''));
  }
  // weapon parts are a count per rarity (inventory.js P.parts), not things in the bag
  const partUnit = (r) => G.Inv.value(G.Inv.make('part', G.Parts.id(r), 1));
  function sellParts(r, n) {
    const p = P(), d = G.PART_BY_ID[G.Parts.id(r)]; n = Math.min(n || 1, G.Parts.count(r));
    if (n <= 0 || !G.Inv.takeParts(p, r, n)) return;
    pay(partUnit(r) * n, d.name + (n > 1 ? ` ×${n}` : ''));
  }
  function rows() {
    const p = P(), IV = G.Inv, out = [];
    const guns = G.weapons.gunsInOrder();
    for (const w of guns) {
      const start = w.id === 'starter' || !!w.kit, last = p.weapons.length <= 1, atts = Object.values(w.atts || {}).filter((a) => G.ATT_BY_ID[a]); // (the last gun sells too, after a warning)
      out.push({ cat: 'weapon', icon: w.def.icon, el: G.Elem.tagOf(w), rc: w.def.rarity, name: `${G.weapons.keyLabel(w)}${w.def.name}${w.lv ? ' +' + w.lv : ''}`, sub: `${last ? '⚠ 最後の銃・' : ''}${start ? '初期装備' : '銃'}${w.lv ? `・強化+${w.lv}` : start ? '（未強化は0🪙）' : ''}${atts.length ? `・アタッチメント${atts.length}個装着中` : ''}`, v: PW.weaponValue(w), act: () => { GM()._keepModal = true; setTimeout(() => confirmGun(w), 0); } });
    }
    if (p.melee && p.melee.id !== (G.BARE_MELEE || 'fists')) { const startM = p.melee.id === G.DEFAULT_MELEE || !!p.melee.kit; out.push({ cat: 'melee', icon: p.melee.def.icon, el: G.Elem.tagOf(p.melee), rc: p.melee.def.rarity, name: p.melee.def.name + (p.melee.lv ? ' +' + p.melee.lv : ''), sub: `${startM ? '初期近接武器' : '近接武器'}${p.melee.lv ? `・強化+${p.melee.lv}` : startM ? '（未強化は0🪙）' : ''}（売ると素手になる）`, v: PW.meleeValue(p.melee), act: () => { GM()._keepModal = true; setTimeout(() => confirmMelee(), 0); } }); }
    for (const w of guns) for (const sl in w.atts) { const id = w.atts[sl], a = G.ATT_BY_ID[id]; if (a) out.push({ cat: 'att', icon: a.icon, el: G.Elem.tagOf(a), rc: a.rarity, name: a.name, sub: `${w.def.name}に装着中`, v: PW.attValue(id), act: () => { GM()._keepModal = true; setTimeout(() => confirmAtt(id, w), 0); } }); }
    p.skills.forEach((sk, i) => { if (!sk) return; const def = !!(sk.kit && sk.def.ult); out.push({ cat: 'skill', icon: sk.def.icon, el: G.Elem.tagOf(sk.def), rc: sk.def.rarity, name: `[${G.input.skillKey(i)}] ${sk.def.name}${G.abilities.lvText(sk) ? ' ' + G.abilities.lvText(sk) : ''}`, sub: def ? '初期装備のアルティメットは売れません' : sk.def.ult ? 'アルティメット' : sk.kit ? `初期装備のスキル${sk.lv ? '' : '（未強化は0🪙）'}` : 'スキル', v: def ? 0 : PW.skillValue(sk), no: def, act: () => { GM()._keepModal = true; setTimeout(() => confirmSkill(i), 0); } }); });
    // everything in the bag
    for (const it of IV.pcs(p).flatMap((c) => c.items).sort((a, b) => (a.type || '').localeCompare(b.type || '') || (a.id || '').localeCompare(b.id || ''))) {
      const d = IV.def(it); if (!d) continue;
      const cat = it.type === 'item' ? (d.cat === 'grenade' ? 'grenade' : 'item') : it.type === 'gun' ? 'weapon' : it.type;
      const unit = IV.value(Object.assign({}, it, { n: 1 })), ask = it.type === 'armor' && !!(it.ench && it.ench.length); // enchanted armour is confirmed first
      const sub = it.type === 'armor' ? `${G.ARMOR_SLOT_BY_ID[d.slot].name}防具・防御力${d.def}${it.ench && it.ench.length ? '・' + it.ench.map(G.enchantText).join(' ') : ''}` : it.type === 'valuable' ? 'トレジャー（売却専用）' : it.type === 'att' ? 'アタッチメント（インベントリ）' : IV.isArm(it) ? `${it.type === 'gun' ? '銃' : '近接武器'}（インベントリ）${it.gun && it.gun.lv ? '・強化+' + it.gun.lv : ''}` : d.passive ? '所持品（常時効果）' : cat === 'grenade' ? 'グレネード' : '消耗品';
      out.push({ cat, icon: it.type === 'armor' ? G.armorIcon(d) : d.icon, kc: G.InvUI && G.InvUI.kindCls ? G.InvUI.kindCls(it) : '', el: G.Elem.itemTag(it), rc: d.rarity, name: d.name + (it.n > 1 ? ` ×${it.n}` : ''), sub, v: unit, n: it.n, act: () => { if (ask) { GM()._keepModal = true; setTimeout(() => confirmArmor(it, 1), 0); } else { sellInst(it, 1); PW.open(); } }, actAll: it.n > 1 ? () => { if (ask) { GM()._keepModal = true; setTimeout(() => confirmArmor(it, it.n), 0); } else { sellInst(it, it.n); PW.open(); } } : null });
    }
    if (G.Parts) for (const r of G.Parts.R) {
      const n = G.Parts.count(r); if (!n) continue;
      const d = G.PART_BY_ID[G.Parts.id(r)], NEED = G.Parts.NEED;
      out.push({ cat: 'part', icon: d.icon, el: '', rc: r, name: d.name + (n > 1 ? ` ×${n}` : ''), sub: n >= NEED ? `ウェポンパーツ（${NEED}つ揃っている：ワークベンチで武器にできる）` : 'ウェポンパーツ', v: partUnit(r), n,
        act: () => { sellParts(r, 1); PW.open(); }, actAll: n > 1 ? () => { sellParts(r, n); PW.open(); } : null });
    }
    return out;
  }
  // tab bulk sales (all but valuables) always ask first: what goes, for how much, and any piece worth a second look
  function confirmBulk(title, what, sum, warn, doSell) {
    GM()._keepModal = true;
    setTimeout(() => GM().modal(title, `${what} <b>（+${fmt(sum)}🪙）</b> を売却します。${warn ? `<br><span style="color:#e080ff">⚠️ ${warn} が含まれています。</span>` : ''}`, [
      { icon: '💰', label: `すべて売る（+${fmt(sum)}🪙）`, onPick: () => { doSell(); again(); } },
      { icon: '↩', label: 'やめる', onPick: again },
    ]), 0);
  }
  function getBulk(tab) {
    const p = P(), IV = G.Inv;
    if (tab === 'valuable' || tab === 'all') {
      const items = p.bag.items.filter((o) => o.type === 'valuable');
      const sum = items.reduce((s, o) => s + IV.value(o), 0);
      return {
        label: `💰 トレジャーを一括売却（${items.length}点 +${fmt(sum)}🪙）`,
        count: items.length,
        primary: true,
        act: () => {
          if (!items.length) return;
          for (const o of items) IV.remove(p.bag, o);
          pay(sum, `トレジャー${items.length}点`);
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
          confirmBulk('🛡️ 防具を一括売却しますか？', `未装備の防具 <b>${count}点</b>`, sum, w.join('、'), () => {
            for (const o of armors.slice()) IV.remove(p.bag, o);
            pay(sum, `防具${count}点`);
            G.ui.toast(`🛡️ 未装備の防具 ${count}点を売却した（+${fmt(sum)}🪙）`, 'good');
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
            G.ui.toast(`🔩 未装着アタッチメント ${count}点を売却した（+${fmt(sum)}🪙）`, 'good');
          });
        },
      };
    }
    if (tab === 'part') {
      const parts = G.Parts ? G.Parts.R.filter((r) => G.Parts.count(r) > 0) : [];
      const count = parts.reduce((n, r) => n + G.Parts.count(r), 0);
      const sum = parts.reduce((s, r) => s + partUnit(r) * G.Parts.count(r), 0);
      return {
        label: `🔧 パーツを一括売却（${count}点 +${fmt(sum)}🪙）`,
        count,
        primary: false,
        act: () => {
          if (!parts.length) return;
          // (a set of three is a weapon at the workbench: worth a second look before it goes for a few coins)
          const sets = parts.filter((r) => G.Parts.count(r) >= G.Parts.NEED).length;
          confirmBulk('🔧 パーツを一括売却しますか？', `ウェポンパーツ <b>${count}点</b>`, sum, sets ? `${G.Parts.NEED}つ揃って組み立てられるレアリティ <b>${sets}種</b>` : '', () => {
            for (const r of parts) IV.takeParts(p, r, G.Parts.count(r));
            pay(sum, `パーツ${count}点`);
            G.ui.toast(`🔧 パーツ ${count}点を売却した（+${fmt(sum)}🪙）`, 'good');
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
            G.ui.toast(`🧪 消耗品 ${count}点を売却した（+${fmt(sum)}🪙）`, 'good');
          });
        },
      };
    }
    if (tab === 'grenade') {
      const grens = IV.pcs(p).flatMap((c) => c.items).filter((o) => o.type === 'item' && G.ITEM_BY_ID[o.id] && G.ITEM_BY_ID[o.id].cat === 'grenade');
      const count = grens.reduce((n, o) => n + (o.n || 1), 0);
      const sum = grens.reduce((s, o) => s + IV.value(o), 0);
      return {
        label: `💣 グレネードを一括売却（${count}点 +${fmt(sum)}🪙）`,
        count,
        primary: false,
        act: () => {
          if (!grens.length) return;
          const rare = grens.filter((o) => G.RARITY[G.ITEM_BY_ID[o.id].rarity]?.tier >= 3).reduce((n, o) => n + (o.n || 1), 0);
          confirmBulk('💣 グレネードを一括売却しますか？', `グレネード <b>${count}点</b>`, sum, rare ? `エピック以上 <b>${rare}点</b>` : '', () => {
            for (const o of grens.slice()) {
              const home = IV.pcs(p).find((c) => c.items.includes(o)) || p.bag;
              IV.remove(home, o);
            }
            if (G.GrenHold && G.GrenHold.active()) G.GrenHold.putAway(true);
            pay(sum, `グレネード${count}点`);
            G.ui.toast(`💣 グレネード ${count}点を売却した（+${fmt(sum)}🪙）`, 'good');
          });
        },
      };
    }
    return null;
  }
  PW.open = function () {
    const p = P(), IV = G.Inv;
    const all = rows();
    const list = all.filter((r) => PW.tab === 'all' || r.cat === PW.tab);
    const bulk = getBulk(PW.tab);
    GM().state = 'modal'; G.input.exitLock();
    const s = G.ui.screen(`<div class="panel pw-panel" style="width:min(940px,96vw)">
      <div class="pw-head"><h2>⚖️ バイヤー</h2><span>買値の<b>${Math.round(PW.RATE * 100)}%</b>で買い取る（トレジャーは満額・武器は強化に使ったコインの${Math.round(G.Areas.FORGE_REFUND * 100)}%を上乗せ）</span>${G.ui.coinBox()}</div>
      <div class="pw-tabs">${CATS.map(([k, n]) => { const c = k === 'all' ? all.length : all.filter((r) => r.cat === k).length; return `<span class="pw-tab${PW.tab === k ? ' on' : ''}${c ? '' : ' none'}" data-t="${k}">${n} <small>${c}</small></span>`; }).join('')}</div>
      <div class="pw-bulk">${bulk ? `<button class="btn${bulk.primary && bulk.count ? ' primary' : ''}" id="pw-bulk-btn" ${bulk.count ? '' : 'disabled'}>${bulk.label}</button>` : ''}</div>
      <div class="pw-list">${list.length ? list.map((r, i) => `<div class="pw-row${r.no ? ' no' : ''}" style="--rc:${R(r.rc || 'common')}"><span class="pw-ic${r.kc ? ' ' + r.kc : ''}">${r.icon}${G.Elem.badge(r.el)}</span><div class="pw-t"><b>${U.esc(r.name)}</b><small>${U.esc(r.sub)}</small></div><span class="pw-v">${r.no ? '—' : '+' + fmt(r.v) + '🪙' + (r.n > 1 ? '<small>/1個</small>' : '')}</span>${r.no ? '' : `<button class="btn small" data-s="${i}">売る</button>`}${r.actAll ? `<button class="btn small" data-a="${i}">すべて（+${fmt(r.v * r.n)}）</button>` : ''}</div>`).join('') : '<div class="pw-none">売れるものがない</div>'}</div>
      <div style="text-align:right;margin-top:10px"><button class="btn" id="pw-close">🚶 取引を終える</button></div></div>`, 'dim');
    // (each tab keeps its own place in the list: a tab opened again is where it was left; a new one starts at the top)
    s.querySelectorAll('.pw-tab').forEach((t) => t.onclick = () => {
      const l0 = s.querySelector('.pw-list'), pn0 = s.querySelector('.pw-panel'); PW._top[PW.tab] = [l0 ? l0.scrollTop : 0, pn0 ? pn0.scrollTop : 0];
      PW.tab = t.dataset.t; G.sfx.ui('click'); G.ui._noKeep = true; PW.open();
      const k = PW._top[PW.tab], s2 = document.querySelector('#screens .screen'); if (!k || !s2) return;
      const l1 = s2.querySelector('.pw-list'), pn1 = s2.querySelector('.pw-panel'); if (pn1) pn1.scrollTop = k[1]; if (l1) l1.scrollTop = k[0];
    });
    s.querySelectorAll('[data-s]').forEach((b) => b.onclick = () => list[+b.dataset.s].act());
    s.querySelectorAll('[data-a]').forEach((b) => b.onclick = () => list[+b.dataset.a].actAll());
    if (bulk) {
      const b = s.querySelector('#pw-bulk-btn');
      if (b) b.onclick = bulk.act;
    }
    s.querySelector('#pw-close').onclick = () => { G.sfx.ui('click'); GM()._keepModal = false; GM().resume(); };
  };

  // ---------------- trade-in: a weapon that gets replaced is sold automatically ----------------
  // same rate as the pawn counter (starter pistol / fists are worth nothing); スクラップサルベージ adds +30% of the price on top
  PW.tradeValue = function (w, melee) {
    if (!w || (melee && w.id === (G.BARE_MELEE || 'fists'))) return 0;
    const base = melee ? PW.meleeValue(w) : PW.weaponValue(w);
    return base + (w.def.price && P().has('e_salvage') ? Math.round((w.def.price || 0) * 0.3 / 5) * 5 : 0);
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
    const def = G.ENEMY_BY_ID.skeleton_normal || G.ENEMY_BY_ID.imp_normal || G.ENEMIES[0];
    const m = G.enemies.buildModel(def, { ally: true });
    if (w.pawnNpc) { m.group.position.set(w.pawnNpc.x, 0, w.pawnNpc.z); m.group.rotation.y = w.pawnNpc.ry; } else { m.group.position.set(w.sellPos.x - 1.6, 0, w.sellPos.z); m.group.rotation.y = Math.PI / 2; }
    w.group.add(m.group);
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
    el.innerHTML = '<span>💰</span><em>バイヤー</em><b></b>'; if (root) root.appendChild(el);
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
    if (!h.toasted && h.t >= T0) { h.toasted = true; G.ui.toast('💰 バイヤー — 要らない物や武器を売ってコインに換えられる（カウンターの前でインタラクト）', 'good'); G.sfx.ui && G.sfx.ui('select'); }
    const pulse = 0.55 + 0.45 * Math.sin(GM.time * 5);
    h.glowM.opacity = k * (0.16 + 0.16 * pulse); h.beamM.opacity = k * 0.16;
    // the screen marker: over the counter, at the screen edge when it is out of view
    const el = h.el; if (k <= 0) { el.style.display = 'none'; return; }
    _pv.set(sp.x, 3.0, sp.z + 1.4).project(G.camera);
    let sx = _pv.x, sy = _pv.y; const behind = _pv.z > 1; if (behind) { sx = -sx; sy = -sy; }
    const out = behind || Math.abs(sx) > 0.9 || Math.abs(sy) > 0.85;
    if (out) { const q = Math.max(Math.abs(sx) / 0.9, Math.abs(sy) / 0.85, 0.001); sx /= q; sy /= q; if (behind) sy = Math.max(sy, 0.85); }
    el.style.display = ''; el.style.opacity = (0.9 * k).toFixed(2); el.style.left = ((sx * 0.5 + 0.5) * innerWidth) + 'px'; el.style.top = ((-sy * 0.5 + 0.5) * innerHeight) + 'px';
    el.classList.toggle('edge', out);
    const dd = Math.round(Math.hypot(P.pos.x - sp.x, P.pos.z - sp.z)); if (h.dv !== dd) { h.dv = dd; h.d.textContent = dd + 'm'; }
  };
})();
