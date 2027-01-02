'use strict';
// The wear of the weapons (武器の耐久): a gun or a blade wears by what it takes off a foe's health, there and then, and at nothing left it
// is broken: half its damage until it is mended. Nothing in between: with 1% left it is as strong as new.
//   the value: dur 0..1 on the weapon in hand (w.dur) and on the thing in a bag, a chest or on the ground (it.gun.dur); none = whole, so
//   that a save from before reads as new. It goes wherever the weapon goes (game.js gunItem / takeGun / playerSnap).
//   W.durOf(o), W.durInfo(o): what is left, and how it is shown (o: a weapon or an item) - every screen reads these.
//   DU.wear: called where a blow is counted (combat.js), DU.guard: where one is taken on the guard (melee.js); DU.mend: put back; DU.fixCost / DU.upCost / DU.bench: the merchant's workbench.
// How it looks as it wears: wearlook.js.
(function () {
  const W = G.weapons, U = G.U, DU = (G.Dur = {});
  const P = () => G.player, GM = () => G.game;
  // the share that goes with one foe's whole health: a common foe, a great foe of the elite hunt, a guardian
  DU.LOSS = { foe: 0.03, strong: 0.1, boss: 0.3 };
  DU.GUARD = 0.06;      // a whole gauge of the guard taken up by blows (melee.js): that share of the hand weapon
  DU.BROKEN = 0.5;      // the damage a broken weapon still does
  DU.LOW = 0.2;         // the warning; the line under the weapon's name is red from here down (yellow from half)
  DU.FIX = 0.4;         // mending from nothing to whole: this share of the weapon's price
  DU.UP = 1.4;          // one rarity up: the price of the weapon at that rarity times this, less what this one would be taken in for

  const box = (o) => (!o ? null : o.type ? o.gun || null : o);
  W.durOf = (o) => { const x = box(o); return !x || x.dur === undefined ? 1 : U.clamp(x.dur, 0, 1); };
  // (in a match between players nothing wears and all are as new)
  const now = (o) => (GM().bout ? 1 : W.durOf(o));
  W.wearK = now;
  W.broken = (o) => { const x = box(o); return !!x && x.dur !== undefined && x.dur <= 0 && !GM().bout; };
  const COL = (k) => (k > 0.5 ? '#6ee06a' : k > DU.LOW ? '#f0b040' : '#ff4a3a');
  // { k: 0..1, pct, text, col, broken, blink } (a weapon with anything left never shows 0%)
  W.durInfo = function (o) {
    const k = now(o), pct = Math.max(0, Math.ceil(k * 100 - 1e-6)), broken = k <= 0;
    return { k, pct, text: broken ? '破損' : `耐久 ${pct}%`, col: COL(k), broken, blink: k <= 0.1 };
  };
  // the thin line of it, for a slot or a cell ('' for what does not wear)
  W.durLine = function (o) {
    if (!DU.wears(o)) return '';
    const n = W.durInfo(o); return `<span class="dur-line${n.broken ? ' brk' : n.blink ? ' blink' : ''}" style="--dk:${n.k.toFixed(3)};--dc:${n.col}"></span>`;
  };
  DU.wears = (o) => !!o && (!o.type || o.type === 'gun' || o.type === 'melee') && o.id !== (G.BARE_MELEE || 'fists');
  // put to v; whole again: nothing kept. (An item's record is made anew: it may be shared with a copy of it)
  DU.set = function (o, v) {
    const k = v >= 1 ? undefined : v < 1e-5 ? 0 : v;
    if (o.type) { o.gun = Object.assign({}, o.gun); if (k === undefined) delete o.gun.dur; else o.gun.dur = k; } else if (k === undefined) delete o.dur; else o.dur = k;
  };
  // the value as it is written down (undefined: whole)
  DU.keep = (o) => { const k = W.durOf(o); return k >= 1 ? undefined : k <= 0 ? 0 : Math.max(1e-5, Math.round(k * 1e5) / 1e5); };

  // ---------------- wearing ----------------
  // which of the weapons in your hands a blow was: the one it names, else the one of that kind
  DU.whose = function (info, id) {
    const p = P(), w = info && info.weapon;
    if (w && (p.weapons.includes(w) || w === p.melee)) return w;
    if (p.melee && p.melee.id === id) return p.melee;
    const h = p.handGun, c = h ? h.twinOf || h : p.weapons[p.wIdx]; return c && c.id === id ? c : p.weapons.find((q) => q.id === id) || null;
  };
  // the share one foe's whole health costs (a guardian of a group: its share of one guardian's, multiboss.js)
  DU.lossOf = (b) => (!b ? DU.LOSS.foe : b.hu ? DU.LOSS.strong : DU.LOSS.boss * (b.hpPart || 1));
  // a blow counted: dealt off e's health, by what (key: runlog.js RL.key - only 'w:', a weapon's own; info.noWear: a skill's or an
  // ultimate's, done with the weapon's damage)
  DU.wear = function (e, dealt, info, key) {
    const run = GM().run;
    if (!(dealt > 0) || !key || key[0] !== 'w' || key[1] !== ':' || !run || run.lobby || GM().bout || e.lobbyDummy || (info && info.noWear)) return;
    const w = DU.whose(info, key.slice(2)); if (!DU.wears(w)) return;
    const k0 = W.durOf(w); if (k0 <= 0) { if (w === P().melee) G.WearLook.shot(w); return; }
    const b = (e.multiPart && G.bosses && G.bosses.ownerOf(e)) || null, max = b ? b.maxHp : e.maxHp; if (!(max > 0)) return;
    // (an area of many more foes: each of them wears less by as much as it pays less - arena2.js yieldK)
    lose(w, DU.lossOf(b) * Math.min(1, dealt / max) * (GM().yieldK ?? 1));
  };
  // blows taken on the guard: share, how much of a full gauge they took
  DU.guard = function (share) {
    const run = GM().run, w = P().melee;
    if (!(share > 0) || !run || run.lobby || GM().bout || !DU.wears(w) || W.durOf(w) <= 0) return;
    lose(w, DU.GUARD * Math.min(1, share));
  };
  function lose(w, v) {
    const k0 = W.durOf(w); DU.set(w, k0 - v * Math.max(0, 1 - (P().stats.armWear || 0)));
    const k = W.durOf(w), name = w.def.name;
    if (k <= 0) {
      G.ui.toast(`💥 ${name} 破損　威力-${Math.round((1 - DU.BROKEN) * 100)}%`, 'warn');
      if (G.sfx.armBreak) G.sfx.armBreak();
      DU.changed(w);
    } else if (k0 > DU.LOW && k <= DU.LOW) { G.ui.toast(`⚠ ${name} 耐久${W.durInfo(w).pct}%`, 'warn'); if (G.sfx.armWarn) G.sfx.armWarn(); G.WearLook.ahead(w); }
    DU.hud();
  }

  // ---------------- mending ----------------
  DU.arms = () => G.Chisel.arms();
  // by = how much of the whole is put back. Returns what was gained
  DU.mend = function (o, by) {
    const k = W.durOf(o); if (!DU.wears(o) || k >= 1) return 0;
    DU.set(o, Math.min(1, k + by)); DU.changed(o); return W.durOf(o) - k;
  };
  // every weapon in your hands made whole (the prayer at the shrine). Returns how many were worn
  DU.mendHeld = function () { let n = 0; for (const w of P().weapons.concat(P().melee || [])) if (DU.mend(w, 1) > 0) n++; return n; };
  // the weapon in your hands now. What the bag's own mend with: a repair kit or a gun oil (its data.arm) on one of CH.arms, dropped on it
  // in the inventory. DU.kitTo: how whole it would be then; DU.useKit: what was put back (0..1), -1 when it is as good as new
  DU.held = () => { const p = P(), w = p.meleeMode ? p.melee : p.weapon; return DU.wears(w) ? w : null; };
  DU.kitArms = () => DU.arms().filter((t) => W.durOf(t.it || t.w) < 1);
  DU.kitWorst = () => DU.kitArms().filter((t) => !t.it).sort((a, b) => W.durOf(a.w) - W.durOf(b.w))[0] || null;
  DU.kitTo = (t, kit) => Math.min(1, W.durOf(t.it || t.w) + (G.ITEM_BY_ID[kit.id].data.arm || 0));
  DU.useKit = function (t, kit, from) {
    if (G.abilities.itemNo && G.abilities.itemNo()) return -1;
    const o = t && (t.it || t.w), d = kit && G.ITEM_BY_ID[kit.id], by = d && d.data.arm;
    const gain = o && by ? DU.mend(o, by) : 0; if (!(gain > 0)) { G.sfx.ui('deny'); if (t) G.ui.toastSmall(`${d ? d.icon : '🛠️'} ${t.def.name} の耐久は最大`); return -1; }
    if (t.it) G.Inv.changed(t.c);
    G.Inv.spendKit(kit, from); if (d.data.repair || !G.sfx.oiled || !G.sfx.oiled()) { G.sfx.mech('magIn', 0, 0.9); setTimeout(() => G.sfx.mech('magOut', 0, 0.8), 110); }
    G.ui.toastSmall(`${d.icon} ${t.def.name} の耐久を +${Math.round(gain * 100)}% 回復した（${W.durInfo(o).pct}%）`);
    return gain;
  };
  // broken, or mended: its numbers and its looks anew
  DU.changed = function (o) {
    if (!o.type) { o.ver = (o.ver || 0) + 1; G.weapons.dirty = true; W.wearShow(o); }
    if (G.ui && G.ui.el && G.ui.el.wName && P().weapons) G.ui.refreshWeapon();
    DU.hud();
    if (G.InvUI && G.InvUI.isOpen && G.InvUI.isOpen() && G.Inv.onChange) G.Inv.onChange();
  };

  // ---------------- what it costs ----------------
  // (deeper, dearer, as a weapon on the merchant's stand is: GM.price with no rise by the visit)
  DU.fixCost = (o, def) => { const k = W.durOf(o); return k >= 1 ? 0 : Math.max(10, GM().price(G.armPriceOf(def || o.def) * DU.FIX * (1 - k), true)); };
  // t: one of chisel.js CH.arms
  DU.upCost = function (t) {
    const to = G.Chisel.toOf(t.def); if (!to) return 0;
    return Math.max(10, GM().price(G.armPriceOf(G.armAt(t.def, to)) * DU.UP, true) - G.Pawn.tradeValue(t.w, t.kind === 'melee'));
  };

  // ---------------- the merchant's workbench ----------------
  // from the cheapest thing it could do now to the dearest (the tag over it, as over the hall's other workshops); a mark on it while a
  // weapon in your hands is below half
  DU.benchRange = function () { const c = []; for (const t of DU.arms()) { const f = DU.fixCost(t.it || t.w, t.def), u = DU.upCost(t); if (f) c.push(f); if (u) c.push(u); } return c.length ? [Math.min(...c), Math.max(...c)] : [0, 0]; };
  DU.benchMark = () => P().weapons.concat(P().melee || []).some((w) => DU.wears(w) && W.durOf(w) < 0.5);
  function did(kind) {
    GM().quietUntil = performance.now() + 1200; G.sfx.ui('buy'); if (G.sfx.forge) G.sfx.forge(kind);
    const a = G.world && G.world.workshop && G.world.workshop.arms; if (a) G.fx.sparks(a.clone().setY(a.y + 0.1), new THREE.Vector3(0, 1, 0), 16, 0xffc070, 4);
    G.ui.refreshItems(); G.ui._ikey = null;
  }
  DU.fix = function (t) {
    const run = GM().run, o = t.it || t.w, c = DU.fixCost(o, t.def); if (!c) return false;
    if (run.coins < c) { G.sfx.ui('deny'); G.ui.toastSmall('🪙 コインが足りない'); return false; }
    run.coins -= c; DU.mend(o, 1); if (t.it) G.Inv.changed(t.c);
    did('fix'); G.ui.toast(`🔧 ${t.def.name} の耐久を全回復した`, 'good'); return true;
  };
  DU.up = function (t) {
    const run = GM().run, to = G.Chisel.toOf(t.def); if (!to) return false;
    const c = DU.upCost(t);
    if (run.coins < c) { G.sfx.ui('deny'); G.ui.toastSmall('🪙 コインが足りない'); return false; }
    run.coins -= c; G.Chisel.raise(t); did('roll'); return true;
  };
  const R = (r) => G.ui.R(r);
  function rowHTML(t, i) {
    const o = t.it || t.w, n = W.durInfo(o), coins = GM().run.coins, to = G.Chisel.toOf(t.def), f = DU.fixCost(o, t.def), u = to ? DU.upCost(t) : 0;
    return `<div class="pw-row db-row" style="--rc:${R(t.def.rarity)}"><span class="pw-ic">${t.def.icon}${G.Elem.badge(t.w, 'in')}</span><div class="pw-t"><b>${U.esc(t.def.name)}</b><small>${t.where} · <span style="color:${n.col}">${n.text}</span></small>${W.durLine(o)}</div>`
      + `<button class="btn small" data-fix="${i}" ${f && coins >= f ? '' : 'disabled'}>${f ? `直す　${U.fmt(f)}🪙` : '直す'}</button>`
      + `<button class="btn small db-up" data-up="${i}" style="--uc:${to ? R(to) : 'inherit'}" ${to && coins >= u ? '' : 'disabled'}>${to ? `<b>${G.RARITY[to].name}</b>に上げる　${U.fmt(u)}🪙` : '上げる'}</button></div>`;
  }
  DU.bench = function () {
    if (G.NuShop) return G.NuShop.bench();
    const L = DU.arms(); GM().state = 'modal'; G.input.exitLock();
    const s = G.ui.screen(`<div class="panel pw-panel db-panel" data-sig="durbench" style="width:min(940px,96vw)">
      <div class="pw-head"><h2>🔧 修理台</h2><span>上げた武器は耐久も全回復する</span>${G.ui.coinBox()}</div>
      <div class="pw-list">${L.length ? L.map(rowHTML).join('') : '<div class="pw-none">武器がない</div>'}</div>
      <div style="text-align:right;margin-top:10px"><button class="btn" id="pw-close">↩ 閉じる</button></div></div>`, 'dim');
    s.querySelectorAll('[data-fix]').forEach((b) => (b.onclick = () => { const t = L[+b.dataset.fix]; if (t && G.ui.quickGuard('fix' + t.key, 1) && DU.fix(t)) DU.bench(); }));
    s.querySelectorAll('[data-up]').forEach((b) => (b.onclick = () => { const t = L[+b.dataset.up]; if (t && G.ui.quickGuard('up' + t.key, 1) && DU.up(t)) DU.bench(); }));
    s.querySelector('#pw-close').onclick = () => { G.sfx.ui('click'); GM()._keepModal = false; GM().resume(); };
  };

  // ---------------- the line under the weapon's name, always there ----------------
  let el = null, key = '', brks = '';
  DU.hud = function () {
    const p = P(); if (!p || !p.weapons || !G.ui || !G.ui.el || !G.ui.el.wName) return;
    // (one broken or mended, in the hand or not: the weapons' place tells it)
    const bs = p.weapons.map((x) => (W.broken(x) ? 1 : 0)).join('') + (p.melee && W.broken(p.melee) ? 'm' : '');
    if (bs !== brks) { brks = bs; G.ui.refreshWeapon(); }
    const w = p.meleeMode ? p.melee : p.weapon, on = DU.wears(w), n = on ? W.durInfo(w) : null, k = on ? `${Math.round(n.k * 200)}|${n.col}|${n.broken ? 2 : n.blink ? 1 : 0}` : '';
    if (!el || !el.isConnected) { el = document.createElement('div'); el.id = 'arm-dur'; el.innerHTML = '<span class="ad-f"></span>'; G.ui.el.wName.after(el); key = null; }
    if (k === key) return; key = k;
    el.classList.toggle('off', !on); if (!on) return;
    el.classList.toggle('blink', n.blink && !n.broken); el.classList.toggle('brk', n.broken);
    el.style.setProperty('--dk', n.k.toFixed(3)); el.style.setProperty('--dc', n.col);
  };
})();
