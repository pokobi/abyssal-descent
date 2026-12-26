'use strict';
// What a chest holds beside what it always did, and the taking of it.
//  - a weapon, all but worn out (three in ten broken, the others with 1 to 30% of its wear left: durability.js): in twelve plain chests of
//    a hundred, in thirty-five fine ones, in every ornate one. Two a stretch of seven areas out of the plain and the fine; an ornate one's own does not count. Never a mythic one, and none in a
//    guardian's reliquary. It lies on top of the chest's other things, drawn by a seed of its own: those are what they would be without it.
//  - which kind: the one that has done the more damage in the run so far, a gun or a blade, three times in four (as things stood when the
//    area was entered: a lantern's second go finds the same chest again). Nothing done yet: even.
//  - a chest opens the looting screen (game.js GM.spillChest); the same key again takes all of it and shuts the screen. What there is no
//    room for stays in the chest, and so do the kinds marked 今後は拾わない (inventory.js IV.noPick).
(function () {
  const IV = G.Inv, U = G.U;
  const CH = (G.Chest = {
    COIN: [1.4, 3, 8, 7],   // the coins of one, by its kind: old, fine, ornate, a guardian's
    ARM: [0.12, 0.35, 1],   // a weapon in it
    ARM_MAX: 2,             // of them a stretch, out of the plain and the fine
    ARM_FLOOR: [0, 1, 2],   // its rarity at least
    ARM_DUR: [0.01, 0.3],   // what is left of its wear
    ARM_DEAD: 0.3,          // the share of them that are broken: nothing left of it
    SAME: 0.75,             // of the kind most used
  });
  const run = () => (G.game && G.game.run) || {};

  // ---------------- the weapon in it ----------------
  const kindNow = () => {
    const m = run().log || {}; let g = 0, b = 0;
    for (const k in m) if (k[0] === 'w' && k[1] === ':') { const id = k.slice(2); if (G.WEAPON_BY_ID[id]) g += +m[k] || 0; else if (G.MELEE_BY_ID[id]) b += +m[k] || 0; }
    return g > b ? 'gun' : b > g ? 'melee' : '';
  };
  // (an area entered: what has been used the most so far, kept with the run and so with its save - game.js enterArea)
  CH.enter = function (n) { const r = run(); if (!r.armK || r.armK[0] !== n) r.armK = [n, kindNow()]; };
  CH.kind = () => { const k = run().armK; return k && k[0] === G.game.area ? k[1] : ''; };
  // how many a stretch out of plain and fine chests (a shared game: one for each player, as the chests are - coop/sync.js)
  CH.cap = () => CH.ARM_MAX;
  const stretch = () => { const r = run(), s = Math.floor((Math.max(1, G.game.area) - 1) / G.Run.CYCLE); if (!r.arms || r.arms[0] !== s) r.arms = [s, 0]; return r.arms; };
  CH.arm = function (c, tier, kind) {
    const p = CH.ARM[tier]; if (!p || !(G.game.area > 0)) return null;
    const own = p >= 1, st = stretch(), x = Math.random(), y = Math.random(), z = Math.random();
    if (x >= p || (!own && st[1] >= CH.cap())) return null;
    if (!own) st[1]++;
    const P = G.player, other = kind === 'gun' ? 'melee' : 'gun', k = kind ? (y < CH.SAME ? kind : other) : y < 0.5 ? 'gun' : 'melee';
    const it = IV.rollArm(k, (P.stats.luck || 0) + (P.stats.chestBonus || 0), CH.ARM_FLOOR[tier]);
    G.Dur.set(it, z < CH.ARM_DEAD ? 0 : CH.ARM_DUR[0] + (CH.ARM_DUR[1] - CH.ARM_DUR[0]) * (z - CH.ARM_DEAD) / (1 - CH.ARM_DEAD));
    // (a chest as big as it takes: a row more where the others leave no room for it)
    for (let i = 0; i < 6 && IV.put(c, it) > 0; i++) c.rows++;
    return it;
  };

  // What it holds is fixed by the run's seed, the area and where it stands (kind: what the one who opens it uses the most)
  const seeded = (s, fn) => { const r = new G.RNG((G.game.seed ^ U.hashStr(s)) >>> 0), keep = Math.random; Math.random = () => r.next(); try { return fn(); } finally { Math.random = keep; } };
  CH.fill = function (it, kind) {
    const at = G.game.area + ':' + Math.round(it.pos.x) + ',' + Math.round(it.pos.z), c = seeded('chest' + at, () => IV.chestLoot(it.tier));
    seeded('chestarm' + at, () => CH.arm(c, it.tier, kind === undefined ? CH.kind() : kind));
    return c;
  };

  // ---------------- all of it at once ----------------
  // the chest whose things are on the screen (null: none, or something else is)
  CH.open = () => (G.InvUI && G.InvUI.isOpen() && IV.openCont && IV.openSrc && IV.openSrc.type === 'chest' ? IV.openSrc : null);
  CH.takeAll = function () {
    if (!CH.open()) return;
    const c = IV.openCont, batch = G.Haul.batch(); let n = 0, left = 0;
    for (const it of c.items.slice()) {
      if (IV.noPick(it)) continue;
      IV.remove(c, it);
      const k = G.Haul.take(it, batch);
      if (k > 0) { const o = G.Haul.rest(it, k); o.rot = false; IV.put(c, o); left++; } else n++;
    }
    G.sfx.ui(n ? 'select' : 'deny');
    G.InvUI.close();
    if (left) G.ui.toastSmall('🎒 入りきらないアイテムが残った');
  };
  // (its key heard before the screen's own, which shuts any other box with it: invui.js; its button too, on a phone)
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Escape' || !G.BIND.interact.includes(e.code) || !CH.open()) return;
    e.preventDefault(); e.stopImmediatePropagation();
    if (!e.repeat) CH.takeAll();
  }, true);
  document.addEventListener('click', (e) => {
    if (!e.target || !e.target.closest || !e.target.closest('#iv-all') || !CH.open()) return;
    e.preventDefault(); e.stopPropagation(); CH.takeAll();
  }, true);
})();
