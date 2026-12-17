'use strict';
// The flask (薬瓶): the one way to mend in a run. It takes no cell in the bag and is never lost.
//  - Its draughts (F.max): three at every difficulty and for everyone (F.BASE). Each gives back 40% of max HP, more or less with 回復量 (P.stats.healMul): the figure shown on the flask's tile and in
//    its description is the one given (F.amount). Drunk with its key (4; on a phone its tile): the drink's motion (itemanim.js, the flask's
//    own vessel - dark glass, the draughts left showing in it), and from the moment it takes effect the HP comes back over 2 s (a temp
//    named regen_flask: the HP bar's guide shows what is coming, pstatus.js / hpguide.js).
//  - A draught is taken from it only when it takes effect: put down before that (a shot, the sights, another item - abilities.js
//    tickUseCut, player.js stopActions) it is as full as it was. Not with the HP full, not with the hands taken (as any item).
//  - Full at the start of a run; full again, the HP with it, when a guardian falls (game.js clearArea; one who is down keeps the HP the
//    rules of the fall give) - nowhere else: no shop, no find, no boon fills it.
//  - P.flask is kept with the rest of what is carried (game.js playerSnap / applyPlayerSnap: the area's entry, a save midway, the
//    lantern's restart). A save from before the flask comes back with it full.
// How long a draught takes: the drink's own length (itemanim.js) x (1 + P.stats.flaskTime) (the legs' fixed effect, 治癒の才: shares that
// add up) x (1 - P.stats.useFast) (手際 / 衛生兵: 薬瓶と消耗品の使用時間). Every share there is keeps it above nothing; it has no floor.
(function () {
  const F = (G.Flask = { ID: 'flask', NAME: '薬瓶', FRAC: 0.4, OVER: 2 });
  const P = () => G.player;
  // the draughts every run starts with: the same at every difficulty (F.base(id) kept for its callers: the id changes nothing)
  F.BASE = 3;
  F.base = () => F.BASE;
  // the most it holds in this run
  F.max = () => F.base();
  F.icon = () => (G.Icons && G.Icons.ch ? G.Icons.ch('item:flask', '🧪') : '🧪');
  F.count = () => { const p = P(); return p && p.flask !== undefined ? p.flask : F.max(); };
  // what one draught gives back now (its HP over the 2 s: 回復量 is laid on it as on any healing over time, player.js)
  F.amount = (p) => { p = p || P(); const s = p && p.stats; return s ? s.maxHp * F.FRAC * Math.max(0, 1 + (s.healMul || 0)) : 0; };
  F.shown = (p) => Math.round(F.amount(p));
  F.desc = (p) => `1回で最大HPの40%（現在${F.shown(p)}）を2秒かけて回復する。最大${F.max()}回。守護者を倒すと補充。`;
  // the drink and the kit share the key (4: a tap uses the one chosen, a hold chooses - abilities.js updateItemKeys)
  // the drink's length is multiplied by this
  F.timeMul = (p) => {
    p = p || P(); const s = (p && p.stats) || {};
    return (1 + (s.flaskTime || 0)) * (s.useFast > 0 ? 1 - s.useFast : 1);
  };
  // a count read from a save: a save from before the flask has none (full); one over the most this run holds is brought down to it
  F.load = (v) => { const m = F.max(); return typeof v === 'number' && isFinite(v) ? Math.max(0, Math.min(m, Math.round(v))) : m; };
  // the flask as a card (the start of a run) and as an entry of the codex: one object, its figures read when shown
  const entry = { id: F.ID, kind: 'flask', name: F.NAME, get icon() { return F.icon(); }, get desc() { return F.desc(); } };
  F.card = () => entry;
  F.entry = () => entry;

  // ---- drinking ----
  F.use = function () {
    const p = P(), A = G.abilities, IA = G.ItemAnim, GM = G.game;
    if (!p || p.dead || !GM.run || GM.state !== 'playing') return false;
    if (p.duelLock) { G.sfx.ui('deny'); return false; }
    // (the same flask already at the lips: the key again changes nothing)
    if (IA.busy() && IA.left(F.ID)) return false;
    if (!(p.flask > 0)) { G.ui.toastSmall(`${F.icon()} 薬瓶は空`); G.sfx.ui('deny'); return false; }
    if (p.hp >= p.stats.maxHp) { G.ui.toastSmall('❤️ HPは最大'); G.sfx.ui('deny'); return false; }
    if (p.handsBlocked()) return false;
    if (A.useQueue) A.useQueue = null;   // (drinking by hand ends a queue of items, as using anything does)
    if (G.GrenHold) G.GrenHold.putAway(true);
    p.beginHands('item');
    A.usingId = F.ID;
    if (!IA.play('drink', F.ID, F.apply, () => { if (A.usingId === F.ID) A.usingId = null; })) { A.usingId = null; return false; }
    // the centre gauge until it takes effect (hudextra.js), as for any item used with a motion
    p.healGauge = { t: 0, id: F.ID, over: F.OVER, icon: F.icon() };
    return true;
  };
  // the moment it takes effect (itemanim.js, the drink's 'apply'): one draught less, its HP over the next 2 s. Drunk again while the last
  // one still mends, what that one had left is put with the new one (none of it lost), over 2 s from now
  F.apply = function () {
    const p = P(); if (!p || !(p.flask > 0)) return;
    p.flask--;
    const key = 'regen_' + F.ID, cur = p.temps.get(key), left = cur && cur.t > 0 && cur.mods ? cur.t * (cur.mods.hpRegen || 0) : 0;
    G.combat.temp(key, F.OVER, { hpRegen: (p.stats.maxHp * F.FRAC + left) / F.OVER }, F.icon(), F.NAME);
    G.sfx.drink(); setTimeout(() => G.sfx.heal(), 300);
    if (G.ui.refreshItems) G.ui.refreshItems();
  };

  // ---- filled ----
  // a guardian has fallen (game.js clearArea): the flask full, and the HP (not for one who is down: the fall's own rules bring them back).
  // What it does is at once; the word, the sound and the light come a little after the clear's own
  F.refill = function () {
    const p = P(); if (!p) return;
    p.flask = F.max();
    const mended = !p.dead;
    if (mended) p.hp = p.stats.maxHp;
    if (G.ui.refreshItems) G.ui.refreshItems();
    setTimeout(() => {
      if (!G.game.run || P() !== p) return;
      if (G.sfx.flaskFill) G.sfx.flaskFill(); else G.sfx.heal();
      if (G.ui.flaskFill) G.ui.flaskFill();
      G.ui.toast(`${F.icon()} ${mended ? '薬瓶を補充・傷が癒えた' : '薬瓶を補充'}（${p.flask}/${F.max()}）`, 'good');
    }, 1600);
  };
  // ---- the key shared with the kit (G.Medkit below): a tap uses the one chosen (P.healSel: 'flask', the first, or 'kit'); the one chosen
  // empty and the other not, the other. Neither: the flask's own word that it is empty ----
  // (the slow draughts in the bag, G.Brew below, after them: the one chosen empty, the first of flask, kit and draughts that is not)
  F.useChosen = function () {
    const p = P(), K = G.Medkit, B = G.Brew; if (!p) return false;
    const id = [B.selId(), F.ID, K.ID].concat(B.held(p)).find((x) => B.have(x));
    if (!id || id === F.ID) return F.use();
    if (id === K.ID) return K.use();
    G.abilities.useItemId(id);
    return true;
  };
})();

// The kit (救急キット): what the 功績の台's row 救急キット gives at the start of a run - 1 / 2 / 3 of them (meta.js M.kitStart, each player's
// own). Spent and gone: no guardian brings it back, no shop, chest or foe gives one, it takes no cell in the bag (a count, P.kits, kept with
// the flask's: game.js playerSnap / applyPlayerSnap). One gives back what a draught of the flask does (40% of max HP, 回復量 on it, over 2 s
// from the moment it takes effect), on the flask's rules (not with the HP full, not with the hands taken; put down before it takes effect,
// none is spent). Its look, its motion (the kit hung from the other fist, its flap undone, the syrette out and into the arm) and its sounds
// are the medkit's of before the flask (itemanim.js plan 'kit', audio.js); its time is the flask's multiplier on that motion's length.
// Used with the flask's key: a hold of it (only while one is carried) brings up the wheel of the two, to choose which a tap uses.
// Passed on by hand: one at a time laid at your feet from the bag's screen (invui.js, the kit's cell in key 4's slot: dragged out,
// or its menu), where anyone takes it up with the interact key (inventory.js IV.pickUp: a thing on the ground of its own type 'kit', which
// never goes into a bag; co-op shares it as any thing on the ground). No more than K.MAX are carried (the 功績's most): one carrying that many
// cannot take one up, and it stays where it lies. Not dropped in the hall (the next run starts with the 功績's count anyway).
(function () {
  const F = G.Flask, P = () => G.player;
  const K = (G.Medkit = { ID: 'h_medkit', NAME: '救急キット' });
  // the most carried at once: the 功績's row's last step (meta.js, 3個)
  K.MAX = 3;
  K.icon = () => (G.Icons && G.Icons.ch ? G.Icons.ch('item:h_medkit', '🧰') : '🧰');
  K.count = () => { const p = P(); return p && p.kits > 0 ? p.kits : 0; };
  // how many a run starts with (the 功績's row: none bought, none)
  K.start = () => (G.Meta && G.Meta.kitStart ? G.Meta.kitStart() : 0);
  K.desc = (p) => `1個で最大HPの40%（現在${F.shown(p)}）を2秒かけて回復する。最大${K.MAX}個まで所持。インベントリから外へドラッグすると足元に落とせる。`;
  K.load = (v) => (typeof v === 'number' && isFinite(v) ? Math.max(0, Math.min(K.MAX, Math.round(v))) : 0);
  const entry = { id: K.ID, kind: 'kit', name: K.NAME, get icon() { return K.icon(); }, get desc() { return K.desc(); } };
  // a kit as a thing on the ground (inventory.js IV.def for the type 'kit'): its name, its drawing, a plain rarity for its ring
  K.def = { id: K.ID, name: K.NAME, rarity: 'common', cat: 'heal', get icon() { return K.icon(); }, get desc() { return K.desc(); } };
  K.TYPE = 'kit';
  K.isKit = (it) => !!it && it.type === K.TYPE;
  // how many may be dropped now: not the one at the lips (taken from the count only when it takes effect, so it is still counted)
  K.spare = () => {
    const p = P(), A = G.abilities, IA = G.ItemAnim; if (!p) return 0;
    const using = !!(A && A.usingId === K.ID && IA && IA.busy() && IA.left(K.ID) && IA.left(K.ID)[0] > 0);
    return Math.max(0, K.count() - (using ? 1 : 0));
  };
  K.canDrop = () => !!(G.game && G.game.run && !(G.Lobby && G.Lobby.active) && G.player && !G.player.dead);
  // one laid at your feet (a little in front, as a thing thrown away from the bag is: invui.js discard)
  K.drop = function () {
    const p = P(), IV = G.Inv; if (!p || !IV || !K.canDrop()) { G.sfx.ui('deny'); return false; }
    if (!(K.spare() > 0)) { G.sfx.ui('deny'); G.ui.toastSmall(K.count() > 0 ? `${K.icon()} 使っている救急キットは落とせない` : `${K.icon()} 救急キットを持っていない`); return false; }
    p.kits--;
    if (p.kits <= 0 && p.healSel === 'kit') p.healSel = 'flask';
    const fw = p.forward().setY(0); if (fw.lengthSq() > 1e-6) fw.normalize();
    IV.dropToGround(IV.make(K.TYPE, K.ID, 1), p.pos.clone().add(new THREE.Vector3(0, 0.4, 0)).addScaledVector(fw, 0.9));
    G.sfx.ui('click');
    G.ui.toastSmall(`🗑️ ${K.icon()} ${K.NAME}を落とした（残り${p.kits}）`);
    if (G.ui.refreshItems) G.ui.refreshItems();
    if (IV.onChange) IV.onChange(p.bag);
    return true;
  };
  // one taken up from the ground (inventory.js IV.pickUp): false, and a word, when as many as may be are carried
  K.take = function () {
    const p = P(); if (!p) return false;
    if (K.count() >= K.MAX) { G.sfx.ui('deny'); G.ui.toastSmall(`${K.icon()} 救急キットはこれ以上持てない（${K.MAX}個まで）`); return false; }
    p.kits = K.count() + 1; G.Inv.kitSeat(p);
    G.sfx.ui('select');
    G.ui.toastSmall(`${K.icon()} ${K.NAME}を拾った（${p.kits}/${K.MAX}）`);
    if (G.ui.refreshItems) G.ui.refreshItems();
    if (G.Inv && G.Inv.onChange) G.Inv.onChange(p.bag);
    return true;
  };
  K.card = () => entry;
  K.entry = () => entry;
  K.use = function () {
    const p = P(), A = G.abilities, IA = G.ItemAnim, GM = G.game;
    if (!p || p.dead || !GM.run || GM.state !== 'playing') return false;
    if (p.duelLock) { G.sfx.ui('deny'); return false; }
    if (IA.busy() && IA.left(K.ID)) return false;
    if (!(p.kits > 0)) { G.ui.toastSmall(`${K.icon()} 救急キットを持っていない`); G.sfx.ui('deny'); return false; }
    if (p.hp >= p.stats.maxHp) { G.ui.toastSmall('❤️ HPは最大'); G.sfx.ui('deny'); return false; }
    if (p.handsBlocked()) return false;
    if (A.useQueue) A.useQueue = null;
    if (G.GrenHold) G.GrenHold.putAway(true);
    p.beginHands('item');
    A.usingId = K.ID;
    if (!IA.play('inject', K.ID, K.apply, () => { if (A.usingId === K.ID) A.usingId = null; })) { A.usingId = null; return false; }
    p.healGauge = { t: 0, id: K.ID, over: F.OVER, icon: K.icon() };
    return true;
  };
  // the moment it takes effect: one kit less, its HP over the next 2 s (what one still mending had left put with it, as the flask's)
  K.apply = function () {
    const p = P(); if (!p || !(p.kits > 0)) return;
    p.kits--;
    const key = 'regen_' + K.ID, cur = p.temps.get(key), left = cur && cur.t > 0 && cur.mods ? cur.t * (cur.mods.hpRegen || 0) : 0;
    G.combat.temp(key, F.OVER, { hpRegen: (p.stats.maxHp * F.FRAC + left) / F.OVER }, K.icon(), K.NAME);
    setTimeout(() => G.sfx.heal(), 200);
    if (p.kits <= 0) { if (p.healSel === 'kit') p.healSel = 'flask'; G.ui.toastSmall(`${K.icon()} 救急キットを使い切った`); }
    if (G.ui.refreshItems) G.ui.refreshItems();
  };
  // the wheel of the two (abilities.js, a hold of the flask's key): what each shows
  K.wheel = () => [F.ID, K.ID];
  K.wheelEntry = (id) => (id === K.ID
    ? { icon: K.icon(), sub: '×' + K.count(), name: K.NAME, desc: K.desc(), empty: false }
    : { icon: F.icon(), sub: F.count() + '/' + F.max(), name: F.NAME, desc: F.desc(), empty: false });
})();
// The slow draughts (薬酒 / 蛇酒 / 竜血酒: data_items.js, data.brew). Carried in key 4's slot (inventory.js IV.SPEC 'h'), then in the bag, as any consumable (taken up, dropped, passed on and
// sold as one), drunk with the flask's key: a hold of it brings up its wheel, the flask, the kit while one is carried and every kind of
// these carried (the count all of that kind); a tap uses the one chosen (P.healSel: 'flask', 'kit' or a draught's id).
// Drunk (abilities.js useItemId / applyItem, the drink's motion: taken from the bag at once, given back if put down before it takes
// effect), it gives back its share of max HP over its time - 回復量 laid on it as on any healing over time (player.js) - and, only while it
// heals, its extra. One at a time: another drunk while one still heals takes its place (one temp, B.KEY, its time shown by pstatus.js).
// A hit does not stop it. Saved midway with the other temps (midsave.js).
(function () {
  const F = G.Flask, K = G.Medkit, P = () => G.player;
  const B = (G.Brew = { KEY: 'regen_brew' });
  B.is = (id) => !!(id && G.ITEM_BY_ID[id] && G.ITEM_BY_ID[id].data && G.ITEM_BY_ID[id].data.brew);
  B.ids = () => B._ids || (B._ids = G.ITEMS.filter((it) => it.data && it.data.brew).map((it) => it.id));
  B.held = (p) => { p = p || P(); return p && p.bag ? B.ids().filter((id) => p.itemCount(id) > 0) : []; };
  // what one gives back now, 回復量 on it (the HP bar's guide, pstatus.js)
  B.amount = (id, p) => { p = p || P(); const d = G.ITEM_BY_ID[id].data, s = p && p.stats; return s ? s.maxHp * d.frac * Math.max(0, 1 + (s.healMul || 0)) : 0; };
  // the moment it takes effect (abilities.js applyItem): the one healing now, if any, gives way to it
  B.apply = function (id) {
    const p = P(), it = G.ITEM_BY_ID[id], d = it && it.data; if (!p || !d || !d.brew) return;
    G.combat.temp(B.KEY, d.dur, Object.assign({ hpRegen: p.stats.maxHp * d.frac / d.dur }, d.extra || {}), it.icon, it.name);
    G.sfx.drink(); setTimeout(() => G.sfx.heal(), 300);
  };
  // the one healing now (its temp: t, max, icon, label) or null
  B.cur = (p) => { p = p || P(); const t = p && p.temps && p.temps.get(B.KEY); return t && t.t > 0 ? t : null; };
  // ---- the flask's key ----
  B.list = () => [F.ID].concat(K.count() > 0 ? [K.ID] : [], B.held());
  B.have = (id) => (id === F.ID ? F.count() > 0 : id === K.ID ? K.count() > 0 : !!id && P().itemCount(id) > 0);
  B.selId = () => { const p = P(), s = p && p.healSel; return s === 'kit' ? K.ID : B.is(s) ? s : F.ID; };
  B.choose = (id) => { P().healSel = id === K.ID ? 'kit' : B.is(id) ? id : 'flask'; };
  B.entry = (id) => {
    if (!B.is(id)) return K.wheelEntry(id);
    const it = G.ITEM_BY_ID[id];
    return { icon: it.icon, sub: '×' + P().itemCount(id), name: it.name, desc: it.desc, empty: false };
  };
})();
