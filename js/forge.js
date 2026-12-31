'use strict';
// The armour workshop (防具工房, the room's id is still 'forge') and the armour's own bits of display elsewhere:
//  - the workshop's screen (G.Forge.open, from the anvil): re-roll one enchantment of a piece of armour (three new ones to choose
//    from, or keep it) or its main (one new kind at once, G.MAIN_REROLL_MUL times the price), repair armour. Armour only: skill
//    levels are another room's (the functions stay in areas.js, AR.skillUp).
//    Each player's own screen in co-op, as the other rooms are.
//  - a shop's stand of kind 'forge' (the merchant's hall, the stall after an area): one re-roll, the same screen and the same price,
//    closed after it (G.Forge.standReroll)
//  - the armourer's box (a bag tool, invui.js boxOn): one re-roll of the piece it was used on, for nothing and to a kind of your own
//    choosing (its value drawn as ever), back to the bag after it (G.Forge.boxReroll). With one in the bag every screen of re-rolls
//    has a button for the same (S.pick: the kinds to choose from)
//  - the status screen's armour panel (worn pieces, their mains, their enchantments added up by group): G.Forge.statusBody
//  - the HUD chips for a worn piece that is broken or nearly so
(function () {
  const FG = (G.Forge = {});
  const U = G.U;
  const V = G.U.V;
  const R = (r) => G.ui.R(r);
  const esc = (s) => U.esc(String(s));
  const fmt = (n) => U.fmt(n);
  const GM = () => G.game;
  const PL = () => G.player;

  // ---------------- prices ----------------
  // a re-roll: the rarity's base x1.5 for every earlier re-roll of that piece, risen with depth as the shops' prices are (GM.price)
  // (nothing while a free one is left in the area, meta.js M.free: the armour workshop's own first, and with 防具工房のリロール bought one
  // more - at the workshop, the merchant's hall's workshop and a stand alike)
  // (mul: the merchant's hall's workshop asks 1.5 times the workshop's price, game.js GM.WS_MUL; each re-roll of a piece still x1.5)
  FG.rerollCost = (it, mul) => { if (G.Meta && G.Meta.free('forge')) return 0; const d = G.ARMOR_BY_ID[it.id]; return GM().price((G.REROLL_BASE[d.rarity] || 100) * Math.pow(1.5, it.rr || 0) * (mul || 1), true); };
  // a repair: by the durability missing (inventory.js IV.repairCostOf), as the armourer's and the shop's
  FG.repairPrice = (it) => Math.max(10, Math.round(GM().price(G.Inv.repairCostOf(it)) / 10) * 10);
  FG.repairTotal = (list) => list.reduce((s, it) => s + FG.repairPrice(it), 0);

  // ---------------- what you carry ----------------
  const isWorn = (it) => { const P = PL(); return !!P.equip && Object.values(P.equip).includes(it); };
  // every piece of armour you have: the worn ones in the order of the parts, then the bag's, the rarer first
  FG.pieces = function () {
    const P = PL(), out = [], tier = (it) => G.RARITY[G.ARMOR_BY_ID[it.id].rarity].tier;
    for (const S of G.ARMOR_SLOTS) { const it = P.equip && P.equip[S.id]; if (it && G.ARMOR_BY_ID[it.id]) out.push(it); }
    const bag = (P.bag ? P.bag.items : []).filter((o) => o.type === 'armor' && G.ARMOR_BY_ID[o.id]);
    bag.sort((a, b) => tier(b) - tier(a) || G.ARMOR_SLOTS.findIndex((s) => s.id === G.ARMOR_BY_ID[a.id].slot) - G.ARMOR_SLOTS.findIndex((s) => s.id === G.ARMOR_BY_ID[b.id].slot));
    return out.concat(bag);
  };
  // what can be re-rolled: every piece (each has its main)
  FG.rerollTargets = () => FG.pieces();
  // what needs a repair: broken first, then the most worn
  FG.damagedList = () => G.Inv.damaged(PL(), 'all').filter((o) => G.ARMOR_BY_ID[o.id]).sort((a, b) => (b.broken ? 1 : 0) - (a.broken ? 1 : 0) || G.Inv.durFrac(a) - G.Inv.durFrac(b));

  // ---------------- re-rolling ----------------
  // three new enchantments for slot i: kinds none of the piece's other enchantments has nor its main, no kind twice
  FG.candidates = function (it, i, rnd) {
    const d = G.ARMOR_BY_ID[it.id], others = (it.ench || []).filter((_, k) => k !== i).map((e) => e.id), out = [];
    for (let n = 0; n < 3; n++) { const o = G.rollEnchant(d.rarity, rnd, it.main, others.concat(out.map((e) => e.id))); if (o) out.push(o); }
    return out;
  };
  // what the candidates of a re-roll paid for are drawn with: the run's seed, the piece as it stands and how often it was re-rolled. (An
  // area begun again from its checkpoint, the coins back with it, brings the same three of the same piece)
  const mark = (it) => JSON.stringify([it.id, it.rr || 0, it.main ? [it.main.id, it.main.v, it.main.el || 0] : 0, (it.ench || []).map((e) => [e.id, e.v, e.el || 0])]);
  const lot = (it, i) => { const g = new G.RNG((GM().seed ^ U.hashStr(`rr${GM().run.shopOwn || ''}:${i}:${mark(it)}`)) >>> 0); return () => g.next(); };
  // a new main of any kind of the part but the one it has; an enchantment of the new main's kind is drawn again as another kind
  FG.newMain = (it, rnd) => setMain(it, G.rollMain(G.ARMOR_BY_ID[it.id].slot, rnd, it.main && it.main.id), rnd);
  function setMain(it, main, rnd) {
    const d = G.ARMOR_BY_ID[it.id];
    it.main = main;
    (it.ench || []).forEach((e, i) => { if (G.enchClash(it.main, e)) it.ench[i] = G.rollEnchant(d.rarity, rnd, it.main, it.ench.filter((_, k) => k !== i).map((x) => x.id)); });
    if (isWorn(it)) PL().recalc();
    G.Inv.changed(PL().bag);
    return it.main;
  }
  // the armourer's box in the bag, if there is one
  FG.box = () => (PL().bag ? PL().bag.items.find((o) => G.Inv.isToolbox(o)) : null) || null;
  // what a slot ('m': the main) can be made with it: { id, el, name, txt } - a main of any other kind of the part, 属性ダメージ once for each
  // element; an enchantment of any kind the piece's others and its main are not
  FG.choices = function (it, i) {
    const d = G.ARMOR_BY_ID[it.id];
    if (i === 'm') {
      const now = it.main || {}, out = [];
      for (const M of G.mainPool(d.slot)) for (const L of M.perEl ? G.Elem.LIST : [null]) {
        if (M.id === now.id && (!L || L.id === now.el)) continue;
        const o = L ? { id: M.id, el: L.id } : { id: M.id }, t = G.mainText({ id: it.id, main: o }), k = t.lastIndexOf('+');
        out.push({ o, name: t.slice(0, k), txt: t.slice(k) });
      }
      return out;
    }
    const no = (it.ench || []).filter((_, k) => k !== i).map((e) => (G.ENCHANT_BY_ID[e.id] || e).id);
    return G.ENCHANTS.filter((E) => !no.includes(E.id) && !(it.main && it.main.id === E.id)).map((E) => { const [lo, hi] = G.enchantBand(E, d.rarity); return { o: { id: E.id }, name: E.name, txt: `+${lo}〜${hi}${E.flat ? '' : '%'}` }; });
  };
  // slot i made of the kind o (one of FG.choices' own): an enchantment's value drawn from the piece's band as at any re-roll
  FG.aim = function (it, i, o) {
    it.rr = (it.rr || 0) + 1;
    const rnd = lot(it, `${i}:${o.id}`);
    if (i === 'm') { setMain(it, Object.assign({}, o), rnd); return it.main; }
    const e = G.rollEnchant(G.ARMOR_BY_ID[it.id].rarity, rnd, it.main, G.ENCHANTS.map((E) => E.id).filter((id) => id !== o.id));
    return FG.apply(it, i, e) ? e : null;
  };
  // pay and re-roll the main (the piece's count, it.rr, is the enchantments' too); null when the coins are short
  FG.rollMain = function (it, mul) {
    const c = FG.rerollCost(it, (mul || 1) * G.MAIN_REROLL_MUL), run = GM().run;
    if (!it.main || run.coins < c) return null;
    run.coins -= c; it.rr = (it.rr || 0) + 1;
    if (G.Meta) G.Meta.useFree('forge');
    return FG.newMain(it);
  };
  // pay and draw (the piece's count goes up whatever is then chosen); null when the coins are short
  FG.roll = function (it, i, mul) {
    const c = FG.rerollCost(it, mul), run = GM().run;
    if (!it.ench || !it.ench[i] || run.coins < c) return null;
    run.coins -= c; it.rr = (it.rr || 0) + 1;
    if (G.Meta) G.Meta.useFree('forge');
    return FG.candidates(it, i, lot(it, i));
  };
  // the choice: one of the candidates in place of slot i (or nothing: kept as it was)
  FG.apply = function (it, i, e) {
    if (!e || !it.ench || i < 0 || i >= it.ench.length) return false;
    it.ench[i] = e;
    if (isWorn(it)) PL().recalc();
    G.Inv.changed(PL().bag);
    return true;
  };
  // a repair of one piece (or all) at the forge or a stand
  FG.repair = function (list) {
    let back = false;
    for (const it of list) if (G.Inv.repairOne(PL(), it, 1)) back = true;
    if (back) PL().recalc();
    G.Inv.changed(PL().bag);
  };

  // ---------------- the look of a piece ----------------
  const durCol = (f) => (f > 0.5 ? '#6ee06a' : f > 0.2 ? '#f0b040' : '#ff4a3a');
  const durBar = (it) => { const f = G.Inv.durFrac(it); return `<i class="iv-dur" style="--f:${f.toFixed(3)};--dc:${durCol(f)}"></i>`; };
  // where a value lies in its kind's range (the bar under an enchantment)
  const qBar = (e) => { const q = U.clamp(G.enchantQ(e), 0, 1); return `<span class="fg-q"><i style="width:${Math.round(q * 100)}%"></i></span>`; };
  // (the band this piece's rarity draws from)
  const range = (e, d) => { const E = G.ENCHANT_BY_ID[e.id]; if (!E) return ''; const [lo, hi] = G.enchantBand(E, d && d.rarity); return `${lo}〜${hi}${E.flat ? '' : '%'}`; };

  const slotName = (d) => (G.ARMOR_SLOT_BY_ID[d.slot] || {}).name || '';
  const itemTile = (it, k, sel, sub, badge) => {
    const d = G.ARMOR_BY_ID[it.id], rc = R(d.rarity);
    return `<button class="alch-item fg-it${sel ? ' sel' : ''}${it.broken ? ' fg-brk' : ''}" data-k="${k}" style="--rc:${rc}">
      ${badge ? `<span class="ai-badge">${badge}</span>` : ''}
      <div class="ai-ic">${G.armorIcon(d)}${durBar(it)}${it.broken ? '<b class="fg-stamp">破損</b>' : ''}</div>
      <div class="ai-tx"><div class="ai-nm">${esc(d.name)}</div><div class="ai-rar" style="color:${rc}">${G.RARITY[d.rarity].name} · ${slotName(d)}（${G.ARMOR_MAT_BY_ID[d.mat].name}）</div><div class="ai-sub">${sub}</div></div>
    </button>`;
  };

  // ---------------- the workshop's screen ----------------
  let S = null; // { tab, sel (the piece), cands, slot, once (a single re-roll, a stand's or a box's: { o, done, it: only this piece, back: where to go after it, box: the armourer's }), pick (the kinds to choose from: FG.choices), ws (the merchant's hall's workshop: its price x mul, no repairs) }
  // the moment of the work: kind 'roll' (a re-roll), 'apply' (a candidate taken), 'fix' (a repair) - the blows, the sparks and the
  // glow on the screen (forgeroom.js FR.strike), a few sparks off the anvil in the room behind it
  const fx = (kind) => {
    const a = G.world && (G.world.anvilPos || (G.world.workshop && G.world.workshop.forge)); // (the merchant's hall's forge too)
    if (G.ForgeRoom) G.ForgeRoom.strike(kind, S && S.root); else G.sfx.ui('level');
    if (a) G.fx.sparks(a.clone().add(V(0, 0.3, 0)), V(0, 1, 0), kind === 'apply' ? 24 : 14, 0xffb060, 5);
    const it = G.world && G.world.interactables.find((q) => q.type === 'anvil'); if (it && it.model && it.model.act) it.model.act('deal'); // (the master of the workshop, keepfigs.js)
  };
  // Paid for a re-roll, and its candidates not chosen from yet: they stand in the book of the run (GM.run.rrl, plain words: { n: the area,
  // k: the piece as it stands, i: the slot, c: the three }), saved with the price paid, till one is taken or the screen is left. Null then,
  // never deleted (areas.js, on GM.run.alch). The screen gone any other way, they come up again of themselves (areas.js owedTick)
  const owe = (it, i) => { GM().run.rrl = { n: GM().area, k: mark(it), i, c: S.cands.map((e) => Object.assign({}, e)) }; if (G.MidSave) G.MidSave.tick(); };
  const settled = () => { const r = GM().run; if (r && r.rrl) r.rrl = null; };
  // q: such a re-roll. false: its piece is not on you (forgotten in the next area)
  FG.again = function (q) {
    const it = FG.pieces().find((o) => mark(o) === q.k), c = (q.c || []).filter((e) => e && G.ENCHANT_BY_ID[e.id]);
    if (!it || !c.length || !(it.ench || [])[q.i]) { if (!c.length || q.n !== GM().area) settled(); return false; }
    return FG.open('ench', { o: { free: true }, done() {}, it }, null, { sel: it, slot: q.i, cands: c });
  };
  const deny = (msg) => { G.sfx.ui('deny'); if (msg) G.ui.toastSmall(msg); };
  FG.open = function (tab, once, ws, held) {
    const due = !held && GM().run && GM().run.rrl, s0 = due && FG.again(due); if (s0) return s0; // (one paid for and not chosen from yet: that first)
    S = Object.assign({ tab: once || ws ? 'ench' : tab === 'fix' ? 'fix' : 'ench', sel: null, cands: null, pick: null, slot: -1, once: once || null, ws: ws || null }, held);
    GM().state = 'modal';
    G.input.exitLock();
    const hd = once ? '<b>✦ エンチャントのリロール（1回）</b>' : ws ? '<b>⚒️ エンチャントのリロール</b>' : '<b>⚒️ 防具工房</b>';
    if (G.NuShop) return G.NuShop.forge(S, PCS);
    const s = G.ui.screen(`<div class="panel alch-panel fg-panel${once ? ' fg-once' : ''}">
      <div class="alch-ph">${hd}<div class="alch-uses fg-coins"></div></div>
      <div class="pw-tabs alch-tabs fg-tabs"></div>
      <div class="alch-body"><div class="alch-inv"><div class="alch-grid fg-grid"></div></div><div class="alch-work fg-work"></div></div>
    </div>`, 'dim');
    S.root = s.querySelector('.fg-panel');
    render();
    return s;
  };
  FG.isOpen = () => !!(S && S.root && S.root.isConnected);
  const close = () => { const back = S && S.once && S.once.back; if (S && S.cands) settled(); S = null; if (back) back(); else GM().resume(); };

  // (what the PC's screen of it works with: nuishop.js NS.forge)
  const PCS = { aim: () => aimAt(), aimed: (k) => aimed(k), unaim: () => { S.pick = null; render(); }, lockIt: () => lockIt(), roll: () => roll(), take: (k) => takeCand(k), fixOne: () => fixOne(), fixAll: () => fixAll(), close: () => close(), deny: (m) => deny(m), cost: (it) => cost(it), isWorn: (it) => isWorn(it), locked: (it) => wornLock(it), mainTip: (it, d) => mainTip(it, d), range: (e, d) => range(e, d) };

  // the rows of the list on the left, by tab: { it, html }
  function rows() {
    const out = [];
    if (S.tab === 'ench') {
      for (const it of S.once && S.once.it ? [S.once.it] : FG.rerollTargets()) {
        const n = (it.ench || []).length;
        out.push({ it, html: (k, sel) => itemTile(it, k, sel, `<span class="fg-mn">${esc(G.mainText(it))}</span> <span class="cd-en">${'✦'.repeat(n)}</span>${it.rr ? `<span class="fg-rr">リロール ${it.rr}回</span>` : ''}`, isWorn(it) ? (wornLock(it) ? '🔒 装備中' : '装備中') : '') });
      }
    } else {
      for (const it of FG.damagedList()) {
        const f = G.Inv.durFrac(it), c = FG.repairPrice(it);
        out.push({ it, html: (k, sel) => itemTile(it, k, sel, `${it.broken ? '<b class="fg-bad">破損</b>' : `耐久 <b style="color:${durCol(f)}">${Math.round(f * 100)}%</b>`}　<b class="fg-pr">${fmt(c)}🪙</b>`, isWorn(it) ? '装備中' : '') });
      }
    }
    return out;
  }

  // ---- what can be done ----
  const lockIt = () => { const it = S.sel, slot = it && G.ARMOR_BY_ID[it.id].slot; if (!it || !isWorn(it)) return; G.Inv.setLock(PL(), slot, !G.Inv.locked(PL(), slot)); S.hot = null; G.sfx.ui('click'); render(); };
  const roll = () => {
    const run = GM().run;
    const it = S.sel, i = S.slot;
    if (!it || i < 0) return deny('リロールする枠を選択');
    const c = cost(it); if (run.coins < c) return deny('🪙 コインが足りない');
    if (i === 'm') {
      // the main: one new kind at once, nothing to choose (an enchantment of its kind is drawn again as another, FG.newMain: said too)
      const was = (it.ench || []).slice();
      if (S.once) { S.once.o.price = c; it.rr = (it.rr || 0) + 1; FG.newMain(it); S.once.done(); if (G.Meta && !S.once.o.free) G.Meta.useFree('forge'); }
      else { if (!FG.rollMain(it, S.ws && S.ws.mul)) return deny(); G.sfx.ui('buy'); }
      G.sfx.ui('rare'); G.ui.toast(`◆ ${G.ARMOR_BY_ID[it.id].name}：${G.mainText(it)}`, 'good');
      (it.ench || []).forEach((e, k) => { if (e && e !== was[k]) G.ui.toast(`✦ ${G.enchantText(was[k])} → ${G.enchantText(e)}`, 'warn'); });
      if (S.once) { fx('apply'); return close(); }
      S.hot = it; render(); fx('apply'); return;
    }
    if (S.once) {
      // a stand's one re-roll: the stand is bought here (done() charges o.price and takes it off the shelf), the piece's count goes up
      // as at the workshop
      if (!it.ench || !it.ench[i]) return deny();
      S.once.o.price = c; it.rr = (it.rr || 0) + 1; S.cands = FG.candidates(it, i, lot(it, i)); S.once.done();
      if (G.Meta && !S.once.o.free) G.Meta.useFree('forge');
    } else { S.cands = FG.roll(it, i, S.ws && S.ws.mul); if (!S.cands) return deny(); G.sfx.ui('buy'); }
    owe(it, i); render(); fx('roll');
  };
  // the armourer's box: the kinds to choose from put up (nothing used yet), then the one chosen made, the piece whole and the box gone
  const aimAt = () => {
    if (!S.sel || S.slot === -1) return deny('リロールする枠を選択');
    if (!(S.once && S.once.box) && !FG.box()) return deny();
    S.pick = FG.choices(S.sel, S.slot); G.sfx.ui('open'); render();
  };
  const aimed = (k) => {
    const it = S.sel, i = S.slot, c = S.pick && S.pick[k], own = S.once && S.once.box, kit = own ? null : FG.box(), P = PL();
    S.pick = null; if (!c || (!own && !kit)) { deny(); return render(); }
    const was = (it.ench || []).slice();
    if (!own) { if (G.Inv.repairOne(P, it, 1)) P.recalc(); G.Inv.spendKit(kit, P.bag); }
    const e = FG.aim(it, i, c.o); if (own) S.once.done();
    G.sfx.ui('rare'); G.ui.toast(i === 'm' ? `◆ ${G.ARMOR_BY_ID[it.id].name}：${G.mainText(it)}` : `✦ ${G.ARMOR_BY_ID[it.id].name}：${G.enchantText(e)}`, 'good');
    if (i === 'm') (it.ench || []).forEach((x, n) => { if (x !== was[n]) G.ui.toast(`✦ ${G.enchantText(was[n])} → ${G.enchantText(x)}`, 'warn'); });
    if (own) { fx('apply'); return close(); }
    S.hot = it; render(); fx('apply');
  };
  // k: which of the candidates (-1: it stays as it is)
  const takeCand = (k) => {
    const it = S.sel, i = S.slot, e = k >= 0 ? S.cands[k] : null, d = G.ARMOR_BY_ID[it.id];
    S.cands = null; settled();
    const ok = !!(e && FG.apply(it, i, e));
    if (ok) { G.sfx.ui('rare'); G.ui.toast(`✦ ${d.name}：${G.enchantText(e)}`, 'good'); } else G.sfx.ui('click');
    if (S.once) { if (ok) fx('apply'); return close(); }
    if (ok) S.hot = it;
    render(); if (ok) fx('apply');
  };
  const fixOne = () => { const run = GM().run; const it = S.sel, c = FG.repairPrice(it); if (run.coins < c) return deny('🪙 コインが足りない'); run.coins -= c; const was = it.broken; FG.repair([it]); G.ui.toast(`🛡️ ${G.ARMOR_BY_ID[it.id].name} を修理${was ? ' — 効果が復活' : ''}`, 'good'); render(); fx('fix'); };
  const fixAll = () => { const run = GM().run; const l = FG.damagedList(), c = FG.repairTotal(l); if (!l.length) return deny(); if (run.coins < c) return deny('🪙 コインが足りない'); run.coins -= c; FG.repair(l); G.ui.toast(`🛡️ 防具を ${l.length}点 修理`, 'good'); render(); fx('fix'); };

  function render() {
    if (!FG.isOpen()) return;
    if (G.NuShop) return G.NuShop.forge(S, PCS);
    const run = GM().run, root = S.root, list = rows();
    const keyOf = (r) => r.it;
    // the selection: kept while it is still in the list, else the first row
    if (!list.some((r) => keyOf(r) === S.sel)) { S.sel = list.length ? keyOf(list[0]) : null; S.cands = null; S.slot = -1; }
    // (each part is put in place, G.ui.put: what a press did not change stays as it was - the button pressed, the scroll, the hover)
    G.ui.put(root.querySelector('.fg-coins'), `<span>所持金</span><b>🪙 ${fmt(run.coins)}</b>`);
    const nFix = FG.damagedList().length;
    const tabs = S.once || S.ws ? [] : [['ench', '✦ エンチャントのリロール', ''], ['fix', '🛡️ 修理', nFix ? String(nFix) : '']];
    const tabsEl = root.querySelector('.fg-tabs');
    G.ui.put(tabsEl, tabs.map(([k, n, c]) => `<span class="pw-tab${S.tab === k ? ' on' : ''}${S.cands && S.tab !== k ? ' none' : ''}" data-tab="${k}">${n}${c ? ` <small>${c}</small>` : ''}</span>`).join(''));
    tabsEl.style.display = tabs.length ? '' : 'none';
    const inv = root.querySelector('.alch-inv'), grid = root.querySelector('.fg-grid'), top = inv.scrollTop;
    G.ui.put(grid, list.length ? list.map((r, k) => r.html(k, keyOf(r) === S.sel)).join('')
      : `<div class="alch-empty">${S.tab === 'ench' ? '防具がない' : '傷んでいる防具はない'}</div>`);
    inv.scrollTop = top;
    grid.classList.toggle('fg-lock', !!S.cands);
    G.ui.put(root.querySelector('.fg-work'), S.tab === 'ench' ? workEnch() : workFix(list));
    // the handlers
    tabsEl.querySelectorAll('.pw-tab').forEach((b) => { b.onmouseenter = () => G.sfx.ui('hover'); b.onclick = () => { if (S.tab === b.dataset.tab) return; if (S.cands) return deny('候補を選択'); G.sfx.ui('click'); S.tab = b.dataset.tab; S.sel = null; inv.scrollTop = 0; render(); }; });
    grid.querySelectorAll('.fg-it').forEach((b) => { b.onmouseenter = () => G.sfx.ui('hover'); b.onclick = () => { if (S.cands) return deny('候補を選択'); const r = list[+b.dataset.k]; if (!r) return; G.sfx.ui('click'); S.sel = keyOf(r); S.slot = -1; S.hot = null; render(); }; });
    const work = root.querySelector('.fg-work');
    work.querySelectorAll('button').forEach((b) => { b.onmouseenter = () => G.sfx.ui('hover'); });
    const on = (sel, f) => { const b = work.querySelector(sel); if (b) b.onclick = f; };
    work.querySelectorAll('[data-slot]').forEach((b) => { b.onclick = () => { if (S.cands) return; G.sfx.ui('click'); S.slot = b.dataset.slot === 'm' ? 'm' : +b.dataset.slot; render(); }; });
    on('#fg-lk', lockIt);
    const once = (k, f) => () => { if (G.ui.quickGuard(k, 1)) f(); };
    on('#fg-roll', once('roll', roll));
    // (a phone: the one pressed lights up, the button under them takes it - ui.js UI.wireCards)
    const cands = [...work.querySelectorAll('[data-cand]')], go = work.querySelector('.pick-go');
    const take = (n) => takeCand(+cands[n].dataset.cand);
    if (go) G.ui.wireCards(cands, go, take, () => !S.cands); else cands.forEach((b, n) => { b.onclick = () => take(n); });
    on('#fg-fix1', once('fix', fixOne));
    on('#fg-fixall', once('fixall', fixAll));
    // leaving with candidates up keeps the piece as it was (the re-roll is paid)
    on('#c-cancel', () => { G.sfx.ui('click'); close(); });
  }

  // the lock of a worn piece, the inventory's own (G.Inv.setLock): never changed for another of itself. Just after a re-roll of it (S.hot)
  // it glows a little, until it is pressed or another piece is chosen
  const wornLock = (it) => { const slot = G.ARMOR_BY_ID[it.id].slot; return isWorn(it) && G.Inv.locked(PL(), slot); };
  const lockBtn = (it) => { if (!isWorn(it)) return ''; const on = wornLock(it); return `<button class="fg-lk${on ? ' on' : S.hot === it ? ' hot' : ''}" id="fg-lk"><span class="iv-lk${on ? ' on' : ''}">${G.InvUI.lockSvg(on)}</span>${on ? 'ロック中' : 'ロック'}</button>`; };
  // the right side, enchantments: the piece, its slots, the re-roll (or the three candidates)
  function workEnch() {
    const it = S.sel, leave = `<button class="btn small alch-close" id="c-cancel">${S.once && S.once.back ? '🎒 インベントリに戻る' : '🚶 立ち去る'}</button>`;
    if (!it) return `<div class="alch-prev wait"><div class="ap-ic">✦</div><div class="ap-txt">防具がない</div></div>${leave}`;
    const d = G.ARMOR_BY_ID[it.id], rc = R(d.rarity), run = GM().run;
    const head = `<div class="fg-hd" style="--rc:${rc}"><div class="fg-hic">${G.armorIcon(d)}</div><div class="fg-htx"><b style="color:${rc}">${esc(d.name)}</b><span>${G.RARITY[d.rarity].name} · ${slotName(d)}（${G.ARMOR_MAT_BY_ID[d.mat].name}）· 防御力 ${d.def}${it.broken ? ' · <b class="fg-bad">破損</b>' : ''}</span></div>${lockBtn(it)}</div>`;
    if (S.cands) {
      const cur = it.ench[S.slot];
      const card = (e, k) => `<button class="fg-cand" data-cand="${k}"><span class="fg-ctx">✦ ${esc(G.enchantText(e))}</span>${qBar(e)}<small>${range(e, d)}</small></button>`;
      return `${head}<div class="fg-ch">候補を選択</div>
        <div class="fg-cands">${S.cands.map(card).join('')}<button class="fg-cand keep" data-cand="-1"><span class="fg-ctx">元のまま：${esc(G.enchantText(cur))}</span>${qBar(cur)}<small>${range(cur, d)}</small></button></div>${G.ui.goBtn('', 'alch-go')}${leave}`;
    }
    const slots = (it.ench || []).map((e, i) => `<button class="fg-slot${S.slot === i ? ' on' : ''}" data-slot="${i}"><span class="fg-stx">✦ ${esc(G.enchantText(e))}</span>${qBar(e)}<small>${range(e, d)}</small></button>`).join('');
    const isM = S.slot === 'm', c = cost(it), ok = (isM || S.slot >= 0) && run.coins >= c;
    const main = `<div class="fg-sh">メイン</div><button class="fg-slot fg-main${isM ? ' on' : ''}" data-slot="m"${noHover() ? '' : ` data-tip="${mainTip(it, d).replace(/"/g, '&quot;')}"`}><span class="fg-stx">◆ ${esc(G.mainText(it))}</span><small>${G.mainPool(d.slot).length - 1}種から</small></button>${isM && noHover() ? `<div class="fg-mt">${mainTip(it, d)}</div>` : ''}`;
    return `${head}${main}<div class="fg-sh">エンチャント <small>${(it.ench || []).length}枠${it.rr ? `・リロール ${it.rr}回` : ''}</small></div><div class="fg-slots">${slots}</div>
      <div class="fg-note">${isM ? '今の種類以外から1つ' : S.slot >= 0 ? '候補3つから選択・元のままも可' : 'リロールする枠を選択'}・リロールのたびにこの防具の代金+50%${S.once ? '・リロールは1回のみ' : ''}${freeNote()}</div>
      <button class="btn primary alch-go" id="fg-roll" ${ok ? '' : 'disabled'}>${isM ? '◆ メインをリロールする' : '✦ この枠をリロールする'}（${c ? fmt(c) + '🪙' : '無料'}）</button>${leave}`;
  }
  // the kinds a piece's main is drawn from at a re-roll (data_armor.js G.mainPool: the part's, any but the one it has), each with the value
  // this piece would have of it and how often it comes: the main's slot says it under the pointer; where there is no pointer to hold
  // over it (a phone), under the slots while the main is the one chosen
  const noHover = () => !!(window.G_MOBILE || (window.matchMedia && window.matchMedia('(hover: none)').matches));
  // a table: the part's own kinds, then the ones every part has; name, value (right), chance (right); the kind it has marked
  function mainTip(it, d) {
    const pool = G.mainPool(d.slot), cur = it.main && it.main.id, ri = Math.max(0, G.RARITY_ORDER.indexOf(d.rarity));
    const sum = pool.reduce((a, m) => a + (m.id === cur ? 0 : m.w), 0) || 1, all = G.ARMOR_SLOTS.length;
    const els = G.Elem ? G.Elem.LIST.map((L) => `<i class="mt-el">${L.icon}</i>`).join('') : '';
    const row = (m) => `<div class="mt-r${m.id === cur ? ' cur' : ''}"><span class="mt-n">${m.perEl ? `${m.elWord}<span class="mt-els">${els}</span>` : m.name}</span><span class="mt-v">+${m.v[ri]}<span class="mt-u">${m.flat ? '' : '%'}</span></span><span class="mt-p">${m.id === cur ? '—' : Math.round(m.w / sum * 100) + '%'}</span></div>`;
    const own = pool.filter((m) => m.slots.length < all), com = pool.filter((m) => m.slots.length >= all);
    const grp = (name, l) => (l.length ? `<div class="mt-g">${name}</div>${l.map(row).join('')}` : '');
    return `<div class="mt"><div class="mt-h"><b>メインの候補</b><span style="color:${R(d.rarity)}">${G.RARITY[d.rarity].name}</span></div><div class="mt-c"><span></span><span>値</span><span>確率</span></div>${grp(slotName(d) + '専用', own)}${grp('共通', com)}</div>`;
  }
  // the free re-rolls left here, said under the slots (a stand free of itself, 常連客, says nothing of them)
  const freeNote = () => { const n = S.once && S.once.o.free ? 0 : G.Meta ? G.Meta.freeLeft('forge') : 0; return n ? `・<b class="fg-free">あと${n}回リロール無料</b>` : ''; };
  // a stand's price for a piece: the workshop's (nothing when the stand is free, 常連客)
  const standPrice = (o, it, k) => (o.free ? 0 : FG.rerollCost(it, k));
  // what one re-roll of the piece costs on the screen as it is open (the main's: G.MAIN_REROLL_MUL times)
  const cost = (it) => { const k = S.slot === 'm' ? G.MAIN_REROLL_MUL : 1; return S.once ? standPrice(S.once.o, it, k) : FG.rerollCost(it, ((S.ws && S.ws.mul) || 1) * k); };
  // the right side, repair: the chosen piece, and all at once
  function workFix(list) {
    const it = S.sel, run = GM().run, leave = '<button class="btn small alch-close" id="c-cancel">🚶 立ち去る</button>';
    const all = list.map((r) => r.it), tot = FG.repairTotal(all);
    const allBtn = all.length > 1 ? `<button class="btn alch-go fg-all" id="fg-fixall" ${run.coins >= tot ? '' : 'disabled'}>🛡️ 全て修理（${all.length}点・${fmt(tot)}🪙）</button>` : '';
    if (!it) return `<div class="alch-prev wait"><div class="ap-ic">🛡️</div><div class="ap-txt">傷んでいる防具はない</div></div>${leave}`;
    const d = G.ARMOR_BY_ID[it.id], rc = R(d.rarity), f = G.Inv.durFrac(it), c = FG.repairPrice(it);
    return `<div class="fg-hd" style="--rc:${rc}"><div class="fg-hic">${G.armorIcon(d)}</div><div class="fg-htx"><b style="color:${rc}">${esc(d.name)}</b><span>${G.RARITY[d.rarity].name} · ${slotName(d)}（${G.ARMOR_MAT_BY_ID[d.mat].name}）</span></div></div>
      <div class="fg-durbig"><span>耐久</span><i style="--f:${f.toFixed(3)};--dc:${durCol(f)}"></i><b style="color:${durCol(f)}">${Math.ceil(G.Inv.durOf(it))} / ${G.Inv.durMax(it)}</b></div>
      ${it.broken ? '<div class="fg-warn">破損：修理するまで防御力・メイン・エンチャントなし</div>' : ''}
      <button class="btn primary alch-go" id="fg-fix1" ${run.coins >= c ? '' : 'disabled'}>🛡️ 修理（${fmt(c)}🪙）</button>${allBtn}${leave}`;
  }
  // ---------------- a stand's one re-roll (the merchant's hall, the stall after an area) ----------------
  // o: the stand's offer; done(): the purchase made (charges o.price, takes the stand off the shelf). The workshop's screen, the
  // enchantments only, closed after the one re-roll; leaving before it buys nothing.
  FG.standReroll = function (o, done) {
    if (!FG.rerollTargets().length) { G.sfx.ui('error'); G.ui.shakeInteract && G.ui.shakeInteract(); G.ui.toastSmall('✦ 防具がない'); return; }
    return FG.open('ench', { o, done });
  };
  // the armourer's box (invui.js boxOn): one free re-roll of the one piece, to a kind chosen. done(): it is being made; back(): the screen is left, re-rolled or not
  FG.boxReroll = (it, done, back) => FG.open('ench', { o: { free: true }, done, it, back, box: true });

  // ---------------- the status screen: the armour worn, what its enchantments add up to ----------------
  FG.statusBody = function () {
    const P = PL(); if (!P.equip) return '';
    const rows = G.ARMOR_SLOTS.map((Sl) => {
      const it = P.equip[Sl.id], d = it && G.ARMOR_BY_ID[it.id];
      if (!d) return `<div class="fga-row none"><span class="fga-p">${Sl.name}</span><span class="fga-nm">—</span></div>`;
      const f = G.Inv.durFrac(it);
      return `<div class="fga-row${it.broken ? ' brk' : ''}" style="--rc:${R(d.rarity)}"><span class="fga-p">${Sl.name}</span><span class="fga-nm">${esc(d.name)}</span><span class="fga-en">${'✦'.repeat((it.ench || []).length)}</span><span class="fga-st">${it.broken ? '破損' : `<i class="fga-d" style="--f:${f.toFixed(3)};--dc:${durCol(f)}"></i>`}</span></div>`;
    }).join('');
    // the enchantments of the sound pieces, added up kind by kind (属性ダメージ by element), in their groups
    const sum = new Map();
    const mains = [];
    for (const Sl of G.ARMOR_SLOTS) {
      const it = P.equip[Sl.id], d = it && G.ARMOR_BY_ID[it.id]; if (!d || it.broken) continue;
      for (const e of it.ench || []) { const E = G.ENCHANT_BY_ID[e.id]; if (!E) continue; const k = E.id + (E.perEl ? ':' + (e.el || 'fire') : ''); const s = sum.get(k) || { id: E.id, el: e.el, v: 0 }; s.v += e.v; sum.set(k, s); }
      if (it.main) mains.push(`<div class="fga-cat"><b>${Sl.name}</b><span><i class="fga-mn">◆ ${esc(G.mainText(it))}</i></span></div>`);
    }
    const cats = G.ENCHANT_CATS.map((C) => {
      const items = [...sum.values()].filter((s) => G.ENCHANT_BY_ID[s.id].cat === C.id).sort((a, b) => G.ENCHANTS.indexOf(G.ENCHANT_BY_ID[a.id]) - G.ENCHANTS.indexOf(G.ENCHANT_BY_ID[b.id]));
      if (!items.length) return '';
      return `<div class="fga-cat"><b>${C.name}</b><span>${items.map((s) => `<i>${esc(G.enchantText({ id: s.id, el: s.el, v: Math.round(s.v * 10) / 10 }))}</i>`).join('')}</span></div>`;
    }).join('');
    const broken = G.ARMOR_SLOTS.filter((Sl) => P.equip[Sl.id] && P.equip[Sl.id].broken).length;
    const sets = !G.ArmorSet ? '' : !window.G_MOBILE && G.NUI ? G.NUI.sets(P.equip) : G.ArmorSet.worn(P.equip).map((s) => { const D = G.ArmorSet.BY[s.mat]; return `<div class="fga-cat"><b>${G.ARMOR_MAT_BY_ID[s.mat].name}${s.n}</b><span><i>${esc(s.n === 2 ? D.twoText : D.fourText)}</i></span></div>`; }).join('');
    return `<div class="fga">${rows}</div>
      ${mains.length ? `<div class="fga-h">メイン</div>${mains.join('')}` : ''}
      <div class="fga-h">エンチャントの合計</div>${cats || '<div class="none">エンチャントなし</div>'}
      ${sets ? `<div class="fga-h">セット効果</div>${sets}` : ''}
      ${broken ? `<div class="fga-warn">破損した防具 ${broken}点：修理するまで効果なし</div>` : ''}`;
  };

  // ---------------- the HUD: a chip for each worn piece that is broken or nearly so ----------------
  let hudEl = null, hudKey = '';
  function hud() {
    const P = PL();
    if (!P || !P.equip || !G.game || !G.game.run) { if (hudEl && hudKey) { hudEl.innerHTML = ''; hudKey = ''; } return; }
    if (!hudEl) {
      const hpw = document.getElementById('hp-wrap'); if (!hpw) return;
      hudEl = document.createElement('div'); hudEl.id = 'arm-hud';
      const ps = document.getElementById('pstatus');
      hpw.parentNode.insertBefore(hudEl, ps || hpw);
    }
    const bad = G.ARMOR_SLOTS.map((Sl) => { const it = P.equip[Sl.id]; if (!it || !G.ARMOR_BY_ID[it.id]) return null; const f = G.Inv.durFrac(it); return it.broken ? [Sl, 'b', 0] : f <= 0.2 ? [Sl, 'l', f] : null; }).filter(Boolean);
    const key = bad.map(([Sl, k, f]) => Sl.id + k + Math.round(f * 20)).join(',');
    if (key === hudKey) return;
    hudKey = key;
    hudEl.innerHTML = bad.map(([Sl, k, f]) => `<div class="ah ${k === 'b' ? 'brk' : 'low'}" title="${k === 'b' ? `${Sl.name}の防具が破損` : `${Sl.name}の防具の耐久が残りわずか`}"><span class="ah-p">${Sl.name}</span>${k === 'b' ? '<em>破損</em>' : `<i style="--f:${f.toFixed(3)}"></i>`}</div>`).join('');
  }
  setInterval(() => { try { hud(); } catch (e) { console.error(e); } }, 300);

  // ---------------- the look ----------------
  const css = document.createElement('style');
  css.textContent = `
.fg-panel { width: min(1060px, 96vw); }
.fg-panel .alch-body { grid-template-columns: minmax(0, 1.25fr) minmax(320px, 1fr); }
.fg-grid.fg-lock .alch-item:not(.sel) { opacity: 0.35; filter: grayscale(0.6); cursor: not-allowed; }
.fg-it .ai-sub .cd-en { letter-spacing: 1px; font-size: 12px; }
.fg-rr { margin-left: 8px; color: #a99d88; }
.fg-pr { color: #ffd27a; }
.fg-bad { color: #ff6a5a; }
.fg-it.fg-brk .ai-ic > :first-child { filter: grayscale(0.9) brightness(0.6); }
.fg-stamp { position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%) rotate(-14deg); font: 900 11px/1 'Noto Sans JP', sans-serif; color: #ff5a48; padding: 2px 4px; border: 1.5px solid #ff5a48; border-radius: 2px; background: rgba(20,6,4,0.78); letter-spacing: 1px; pointer-events: none; z-index: 4; }
.fg-work { justify-content: flex-start; gap: 7px; overflow-y: auto; max-height: 62vh; }
.fg-work .alch-close { margin-top: auto; }
.fg-hd { display: flex; gap: 10px; align-items: center; padding: 6px 8px; border-radius: 3px; border: 1px solid var(--rc); background: linear-gradient(160deg, color-mix(in srgb, var(--rc) 18%, rgba(20,16,12,0.95)), rgba(14,11,8,0.95)); }
.fg-hic { width: 46px; height: 46px; flex: none; display: flex; align-items: center; justify-content: center; font-size: 26px; }
.fg-hic .amat, .fg-hic svg { max-width: 100%; max-height: 100%; }
.fg-htx { min-width: 0; display: flex; flex-direction: column; gap: 2px; }
.fg-htx b { font-size: 14.5px; font-weight: 900; }
.fg-htx span { font-size: 11.5px; color: #a99d88; }
.fg-hd .fg-htx { flex: 1; }
.fg-lk { flex: none; display: inline-flex; align-items: center; gap: 6px; min-height: 34px; padding: 4px 10px 4px 6px; border: 1px solid rgba(201,164,92,0.35); border-radius: 3px; background: rgba(12,9,6,0.7); color: #b5a88e; font: 700 12.5px/1 var(--display, inherit); cursor: pointer; }
.fg-lk:hover { border-color: rgba(236,212,154,0.75); color: #f0e2c0; }
.fg-lk.on { color: #f3d58e; border-color: rgba(236,212,154,0.7); background: rgba(42,31,14,0.85); }
.fg-lk .iv-lk { position: static; width: 20px; height: 20px; padding: 2px; background: none; box-shadow: none; color: inherit; pointer-events: none; }
.fg-lk.hot { color: #f3dca4; border-color: rgba(236,212,154,0.8); animation: fgLk 1.5s ease-in-out infinite; }
@keyframes fgLk { 0%, 100% { box-shadow: 0 0 0 0 rgba(236,200,120,0); } 50% { box-shadow: 0 0 11px 1px rgba(236,200,120,0.5); } }
html.m .fg-lk { min-height: 42px; padding: 4px 12px 4px 8px; }
.fg-mn { color: #ffd890; font-weight: 800; }
.fg-slot.fg-main { padding: 9px 12px; border-color: rgba(255,216,144,0.45); }
.fg-slot.fg-main .fg-stx { font-size: 16px; font-weight: 900; color: #ffd890; }
.fga-cat i.fga-mn { color: #ffd890; }
.fg-sh { margin-top: 3px; font-size: 12px; font-weight: 800; color: #e8d6b0; letter-spacing: 1px; border-bottom: 1px solid rgba(220,190,130,0.16); padding-bottom: 3px; }
.fg-sh small { font-weight: 600; color: #a99d88; letter-spacing: 0; margin-left: 6px; }
.fg-slots, .fg-cands { display: flex; flex-direction: column; gap: 5px; }
.fg-slot, .fg-cand { position: relative; display: grid; grid-template-columns: minmax(0, 1fr) 74px; grid-template-rows: auto auto; column-gap: 10px; align-items: center; text-align: left; padding: 6px 10px; border-radius: 3px; font-family: inherit; color: #e8d6b0; cursor: pointer;
  background-color: #14120f; background-image: linear-gradient(180deg, rgba(40, 35, 29, 0.93), rgba(19, 17, 14, 0.95)); border: 1px solid rgba(170,138,84,0.3); box-shadow: 0 2px 8px rgba(0,0,0,0.4); }
.fg-slot:hover, .fg-cand:hover { border-color: rgba(236,212,154,0.75); }
.fg-slot.on { border-color: #ffd27a; box-shadow: 0 0 0 1px #ffd27a, 0 0 14px rgba(255,210,122,0.22); background-image: linear-gradient(160deg, rgba(255,210,122,0.13), rgba(19,17,14,0.95)); }
.fg-stx, .fg-ctx { grid-row: 1 / 3; font-size: 13.5px; font-weight: 800; color: #d4b8ff; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.fg-slot small, .fg-cand small { font-size: 10px; color: #8f8472; text-align: right; }
.fg-q { display: block; height: 5px; border-radius: 2px; background: rgba(0,0,0,0.65); box-shadow: 0 0 0 1px rgba(170,138,84,0.35); overflow: hidden; }
.fg-q i { display: block; height: 100%; background: linear-gradient(90deg, #6d5a8c, #c9a0ff); }
.fg-ch { font-size: 12.5px; font-weight: 800; color: #ffd27a; }
.fg-cand { padding: 9px 10px; border-color: rgba(201,160,255,0.45); }
.fg-cand:not(.keep) { animation: fgIn .32s ease-out both; }
.fg-cand:nth-child(2) { animation-delay: .07s; } .fg-cand:nth-child(3) { animation-delay: .14s; }
.fg-cand.keep { border-style: dashed; border-color: rgba(220,190,130,0.4); }
.fg-cand.keep .fg-ctx { color: #c8bca0; font-weight: 700; }
@keyframes fgIn { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: none; } }
.fg-note { font-size: 11.5px; color: #a99d88; line-height: 1.5; }
/* the kinds a main is drawn from (mainTip): in the tooltip under the pointer, or under the main's slot on a phone (.fg-mt) */
div.mt { width: 252px; display: grid; grid-template-columns: minmax(0, 1fr) auto 44px; column-gap: 10px; font-size: 12.5px; line-height: 1.25; }
div.mt > div { grid-column: 1 / -1; }
.mt-h { display: flex; justify-content: space-between; align-items: baseline; gap: 8px; padding-bottom: 5px; margin-bottom: 3px; border-bottom: 1px solid rgba(220,190,130,0.28); }
.mt-h b { font-size: 13px; color: #ffd890; letter-spacing: 1px; }
.mt-h span { font-size: 11px; font-weight: 700; }
.mt-c, .mt-r { display: grid; grid-template-columns: subgrid; align-items: center; }
.mt-c { font-size: 10px; color: #8f8472; padding: 0 6px; }
.mt-c span, .mt-v, .mt-p { text-align: right; }
.mt-g { margin-top: 5px; padding: 2px 6px 3px; font-size: 10.5px; font-weight: 800; letter-spacing: 1px; color: #a99d88; border-bottom: 1px solid rgba(220,190,130,0.14); }
.mt-r { padding: 3px 6px 3px 6px; border-left: 2px solid transparent; color: #e8d6b0; }
.mt-n { min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: clip; font-weight: 700; }
.mt-v { font-weight: 800; color: #ffd890; font-variant-numeric: tabular-nums; white-space: nowrap; }
.mt-u { display: inline-block; width: 0.95em; text-align: left; }
.mt-p { color: #b5a88e; font-variant-numeric: tabular-nums; }
.mt-r.cur { border-left-color: #ffd27a; background: linear-gradient(90deg, rgba(255,210,122,0.2), rgba(255,210,122,0.04)); }
.mt-r.cur .mt-n::before { content: '◆ '; color: #ffd27a; }
.mt-r.cur .mt-v, .mt-r.cur .mt-p { color: #8f8472; }
.mt-els { margin-left: 5px; font-size: 10px; letter-spacing: -1px; white-space: nowrap; }
.mt-els .mt-el { font-style: normal; }
.fg-mt { padding: 6px 8px; border: 1px solid rgba(220,190,130,0.22); border-radius: 3px; background: rgba(10,8,6,0.55); }
.fg-mt .mt { width: auto; }
html.m .fg-mt .mt { font-size: 15px; } html.m .fg-mt .mt-h b { font-size: 15px; } html.m .fg-mt :is(.mt-c, .mt-g, .mt-h span, .mt-els) { font-size: 12.5px; }
.fg-warn, .fga-warn { font-size: 12px; color: #ff8a70; line-height: 1.5; padding: 4px 8px; border-left: 2px solid #ff5a48; background: rgba(60,12,8,0.35); }
.fg-durbig { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; gap: 8px; align-items: center; font-size: 12px; color: #a99d88; }
.fg-durbig i { height: 8px; border-radius: 2px; background: rgba(0,0,0,0.7); box-shadow: 0 0 0 1px rgba(170,138,84,0.35); overflow: hidden; position: relative; }
.fg-durbig i::after { content: ''; position: absolute; left: 0; top: 0; bottom: 0; width: calc(var(--f) * 100%); background: var(--dc); }
.fg-all { width: 100%; }
.fg-coins { background: none; border: 0; } .fg-coins b { font-size: 18px; color: #ecd49a; }
/* a phone held level: the list and the piece side by side, each scrolled by itself, the button that re-rolls always in reach */
@media (orientation: landscape) and (max-height: 520px) {
  /* (the layer is drawn at --mz: the screen's own sizes are divided back) */
  html.m #screens .panel.fg-panel { display: grid; grid-template-columns: auto minmax(0, 1fr); grid-template-rows: auto minmax(0, 1fr); width: min(1120px, calc(94vw / var(--mz, 0.72))); height: calc(var(--vh1, 100vh) / var(--mz, 0.72) - 20px); max-height: none; gap: 6px 14px; padding: 8px 12px 10px; overflow: hidden; }
  html.m .fg-panel .alch-ph { border-bottom: 0; align-items: center; flex-wrap: nowrap; } html.m .fg-panel .fg-tabs { justify-content: flex-end; } html.m .fg-panel .alch-body { grid-column: 1 / -1; }
  html.m .fg-panel .alch-ph { padding-bottom: 4px; }
  html.m .fg-panel .alch-body { display: grid; grid-template-columns: minmax(0, 0.8fr) minmax(0, 1.2fr); grid-template-rows: minmax(0, 1fr); gap: 10px; overflow: hidden; }
  html.m .fg-panel .alch-inv, html.m .fg-panel .fg-work { min-height: 0; max-height: none; overflow-y: auto; }
  html.m .fg-panel .fg-grid { grid-template-columns: minmax(0, 1fr); }
  html.m .fg-panel .fg-work { padding: 6px 8px; gap: 5px; justify-content: flex-start; }
  html.m .fg-panel .fg-work > * { flex: none; }
  html.m .fg-panel .fg-hd { padding: 3px 6px; } html.m .fg-panel .fg-hic { width: 34px; height: 34px; } html.m .fg-panel .fg-lk { min-height: 38px; }
  html.m .fg-panel .fg-cand, html.m .fg-panel .fg-slot, html.m .fg-panel .fg-slot.fg-main { min-height: 50px; padding: 4px 10px; }
  html.m .fg-panel #fg-roll, html.m .fg-panel #fg-fix1 { position: sticky; bottom: 0; z-index: 3; box-shadow: 0 0 0 6px #0b0a08; }
  html.m .fg-panel #fg-roll:disabled, html.m .fg-panel #fg-fix1:disabled { opacity: 1; filter: brightness(0.5) saturate(0.5); }
}
/* the status screen's armour panel */
.fga { display: flex; flex-direction: column; gap: 3px; }
.fga-row { display: grid; grid-template-columns: 26px minmax(0, 1fr) auto 46px; gap: 6px; align-items: center; font-size: 13px; padding: 2px 6px; border-left: 2px solid var(--rc, #3a332a); background: rgba(0,0,0,0.22); }
.fga-row.none { color: #6f6656; }
.fga-p { color: #a99d88; font-weight: 700; }
.fga-nm { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; color: var(--rc, #8f8472); font-weight: 700; }
.fga-en { color: #c9a0ff; font-size: 11px; letter-spacing: 1px; }
.fga-st { text-align: right; font-size: 11px; font-weight: 900; color: #ff5a48; }
.fga-row.brk .fga-nm { text-decoration: line-through; opacity: 0.7; }
.fga-d { display: inline-block; width: 40px; height: 5px; border-radius: 2px; background: rgba(0,0,0,0.7); position: relative; overflow: hidden; vertical-align: middle; }
.fga-d::after { content: ''; position: absolute; left: 0; top: 0; bottom: 0; width: calc(var(--f) * 100%); background: var(--dc); }
.fga-h { margin: 8px 0 3px; font-size: 12px; font-weight: 800; color: #e8d6b0; border-bottom: 1px solid rgba(220,190,130,0.16); padding-bottom: 2px; }
.fga-cat { display: grid; grid-template-columns: 40px minmax(0, 1fr); gap: 6px; font-size: 12.5px; padding: 2px 0; }
.fga-cat b { color: #a99d88; }
.fga-cat span { display: flex; flex-wrap: wrap; gap: 2px 10px; }
.fga-cat i { font-style: normal; color: #d4b8ff; font-weight: 700; }
/* the HUD chips */
#arm-hud { display: flex; gap: 5px; margin-bottom: 6px; }
#arm-hud:empty { display: none; }
#arm-hud .ah { position: relative; width: 34px; height: 30px; box-sizing: border-box; border-radius: 3px; background: rgba(14,11,8,0.86); border: 1px solid rgba(240,176,64,0.75); display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 2px; }
#arm-hud .ah-p { font: 900 12px/1 'Noto Sans JP', sans-serif; color: #f0c070; text-shadow: 0 1px 0 #000; }
#arm-hud .ah i { width: 24px; height: 3px; background: rgba(255,255,255,0.12); border-radius: 2px; overflow: hidden; position: relative; }
#arm-hud .ah i::after { content: ''; position: absolute; left: 0; top: 0; bottom: 0; width: calc(var(--f) * 100%); background: #f0b040; }
#arm-hud .ah.brk { border-color: #ff5a48; box-shadow: 0 0 8px rgba(255,80,60,0.45); background: rgba(40,8,6,0.88); animation: ahPulse 1.1s ease-in-out infinite alternate; }
#arm-hud .ah.brk .ah-p { color: #ff8a70; }
#arm-hud .ah em { font: 900 8.5px/1 'Noto Sans JP', sans-serif; font-style: normal; color: #ff5a48; letter-spacing: 0.5px; }
@keyframes ahPulse { from { box-shadow: 0 0 4px rgba(255,80,60,0.3); } to { box-shadow: 0 0 12px rgba(255,80,60,0.6); } }
/* a broken piece in the bag and on the body */
.iv-it.iv-broken .iv-ic { filter: grayscale(0.9) brightness(0.55); }
.iv-brk { position: absolute; left: 50%; top: 46%; transform: translate(-50%, -50%) rotate(-14deg); font: 900 10px/1 'Noto Sans JP', sans-serif; font-style: normal; color: #ff5a48; padding: 2px 3px; border: 1.5px solid #ff5a48; border-radius: 2px; background: rgba(20,6,4,0.8); letter-spacing: 1px; pointer-events: none; z-index: 4; white-space: nowrap; }
.iv-tip .ivt-brk { color: #ff8a70; margin-top: 0.2em; }

@media (max-width: 860px) {
  .fg-panel .alch-body { grid-template-columns: 1fr; overflow-y: auto; }
  .fg-work { max-height: none; overflow: visible; }
}
`;
  document.head.appendChild(css);
})();
