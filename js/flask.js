'use strict';
// The flask (薬瓶): the one way to mend in a run. It takes no cell in the bag and is never lost.
//  - Its draughts (F.max): the difficulty's own number (F.BASE: easy 3, normal 2, hard 1, extra 1 at every level) and what the 功績の台's
//    row 薬瓶 adds (+1 / +2: meta.js M.flaskBonus, each player's own). Each gives back 40% of max HP, more or less with 回復量 (P.stats.healMul): the figure shown on the flask's tile and in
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
// add up) x (1 - P.stats.useFast) (手際 / 野戦の心得: 回復・強化アイテムの使用時間). Every share there is keeps it above nothing; it has no floor.
(function () {
  const F = (G.Flask = { ID: 'flask', NAME: '薬瓶', FRAC: 0.4, OVER: 2 });
  const P = () => G.player;
  // the draughts a difficulty gives (the run's difficulty: G.Run.cur - in a shared game the host's, as every page sets it)
  F.BASE = { easy: 3, normal: 2, hard: 1, extra: 1 };
  F.base = (id) => { if (!id) id = G.Run && G.Run.cur ? G.Run.cur.id : 'normal'; return F.BASE[id] !== undefined ? F.BASE[id] : F.BASE.normal; };
  F.bonus = () => (G.Meta && G.Meta.flaskBonus ? G.Meta.flaskBonus() : 0);
  // the most it holds in this run (id: another difficulty's, as the lift's stele shows them)
  F.max = (id) => F.base(id) + F.bonus();
  F.icon = () => (G.Icons && G.Icons.ch ? G.Icons.ch('item:flask', '🧪') : '🧪');
  F.count = () => { const p = P(); return p && p.flask !== undefined ? p.flask : F.max(); };
  // what one draught gives back now (its HP over the 2 s: 回復量 is laid on it as on any healing over time, player.js)
  F.amount = (p) => { p = p || P(); const s = p && p.stats; return s ? s.maxHp * F.FRAC * Math.max(0, 1 + (s.healMul || 0)) : 0; };
  F.shown = (p) => Math.round(F.amount(p));
  F.desc = (p) => `${F.max()}回まで飲める。1回で最大HPの40%（今は${F.shown(p)}）を2秒かけて回復する。守護者を倒すと満ちる。`;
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
    if (p.hp >= p.stats.maxHp) { G.ui.toastSmall('❤️ HPは満タン'); G.sfx.ui('deny'); return false; }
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
      G.ui.toast(`${F.icon()} ${mended ? '薬瓶が満ち、傷が癒えた' : '薬瓶が満ちた'}（${p.flask}/${F.max()}）`, 'good');
    }, 1600);
  };
})();
