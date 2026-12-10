'use strict';
// What the fallen carry (no body is searched), and what is in a chest (H.spill: it springs out of it and comes the same way; what of
// a chest's does not fit the bag goes back into the chest, not to the box - see the end of this file):
//  - a foe that falls rolls what it carried at once (inventory.js IV.addCorpse -> IV.onLoot) and it is let go a moment later (those that
//    fall together are gathered: H.GATHER), in the fight as after it; the clear lets go what is still owed (game.js clearArea: H.pay;
//    one who came in after the clear is paid none of it: H.forfeit). Bodies come and go (the last 24 lie about).
//  - each thing flies in as coins do and is yours only when it reaches you: then it is packed by itself (IV.stow): consumables and
//    throwables into their pockets first, stacks topped up, the rest into the bag, turned if it fits better so. Armour goes on by itself
//    as it always has (IV.autoWear, the locks); a weapon goes into an open slot of your hands (IV.autoArm), else the bag.
//  - a full bag: what came in by itself and sells for less by the cell makes room for what sells for more (swapIn below) and goes to
//    the box instead.
//  - what does not fit flies on from you to one box by the gates and is in it when it gets there, seen from afar (the colour of the best
//    thing in it and how many). One press opens the ordinary looting screen, to swap with the bag. Left there, it goes with the area.
//  - nothing is lost on the way: leaving the area, falling, a save part-way, the run's end - what is still owed or in the air is put
//    where it would have gone there and then (H.settle).
//  - kinds marked 今後は拾わない (inventory.js IV.noPick, set in the inventory screen) never come to you: they fly to the box, unnamed;
//    a box of nothing but those stands dimmed.
//  - each thing that comes in is named at the screen's side in its rarity's colour as it reaches you (ten lines at most, the rest summed
//    up); epic and above with the sound and light of a good find.
// Every screen of a game of several players rolls its own player's things from each foe that falls on it (each has their own share).
//  - one who is down (a game of several players: H.down) is owed what comes meanwhile, and it all flies in once they are up again (or
//    is put away as the area is left).
//  - your box while another player has it open (H.boxBusy): what comes to it waits, and goes in once it is closed again.
(function () {
  const H = (G.Haul = {});
  const U = G.U, V = G.U.V, IV = G.Inv;
  H.owed = [];   // [{ it, at, box? }]: rolled, not yet let go (box: on its way to the box, not to you)
  H.boxes = [];  // the boxes by the gates: { cont, pos, g, tag, ring, col, owner }
  let soon = -1; // (what is owed is gathered for a moment, then let go together)
  H.GATHER = 0.25;
  H.SPILL_T = 0.25; // (a chest lets all of it out within this long; the fallen's things within SPREAD)
  // hooks (coop/sync.js): the share of a foe's things that is yours (below 1 when more players bring more foes); your place among the
  // players (each one's box a little apart); a player's colour; told when beads fly to you, when your box changes; you are down for
  // now (what comes waits until you are up); your box is open on another player's screen (what comes to it waits until it is closed)
  H.share = () => 1;
  H.down = () => false;
  H.boxBusy = () => false;
  H.slot = () => 0;
  H.me = () => 0;
  H.colOf = () => null;
  H.nameOf = () => '';
  H.onFly = null;
  H.onBox = null;
  H.onChest = null; // (told when what did not fit went back into a chest: coop/sync.js shares it)

  const tierOf = (it) => { const d = IV.def(it); return d && G.RARITY[d.rarity] ? G.RARITY[d.rarity].tier : 0; };
  const cells = (it) => IV.cellN(it);
  const GM = () => G.game;

  IV.onLoot = function (items, e) {
    if (!GM().run || !(GM().area > 0)) return; // (a run's areas only: not the hall of descent's training)
    const at = e && e.centerPos ? e.centerPos() : G.player.pos.clone().setY(G.player.pos.y + 1), k = H.share(e);
    for (const it of items) { if (k < 1 && Math.random() >= k) continue; H.owed.push({ it, at: at.clone() }); }
    if (!GM().transitioning && H.owed.length && soon < 0 && !H.down()) soon = H.GATHER;
  };
  // let go what is owed: it flies now and is yours when it gets to you (between areas: put away at once)
  H.pay = function () {
    soon = -1;
    if (H.down() && !GM().transitioning) return; // (kept: it comes when you are up)
    const list = H.owed; H.owed = [];
    if (!list.length) return;
    if (GM().transitioning || GM().state === 'dead') { for (const o of list) arrive(flight(o, null), true); return; }
    launch(list);
  };
  // the clear of an area one was not there for: nothing of it is paid (what was owed already, handed back with what one carried, stays)
  H.forfeit = function () { soon = -1; H.owed = H.owed.filter((o) => o.keep); };
  // what springs out of an opened chest (game.js GM.spillChest): let go at once from it, to come to you as the rest does
  // (src: the chest; what of it does not fit the bag goes back into it)
  H.spill = function (items, at, src) {
    const list = items.filter((it) => IV.def(it)).map((it) => ({ it, at: at.clone(), chest: src || null }));
    if (!list.length) return;
    if (GM().transitioning || GM().state === 'dead') { for (const o of list) arrive(flight(o, null), true); return; }
    launch(list, H.SPILL_T);
  };
  // everything owed, waiting to be let go or in the air, put where it would have gone, now and quietly (leaving the area, falling, a
  // save part-way, the run's end)
  H.settle = function () {
    soon = -1;
    const list = H.owed; H.owed = [];
    const pend = queue.splice(0).filter((q) => q.F).map((q) => q.F).concat([...flying]);
    flying.clear(); rate = 0; acc = 0;
    for (const F of pend) if (F.pk) { const C = G.combat, i = C.pickups.indexOf(F.pk); if (i >= 0) { G.scene.remove(F.pk.m); C.pickups.splice(i, 1); } }
    for (const F of pend) arrive(F, true);
    for (const o of list) arrive(flight(o, null), true);
    flushBox(true);
  };
  H.newArea = function () {
    H.owed = []; soon = -1; queue.length = 0; flying.clear(); rate = 0; acc = 0; plan = null; boxWait.length = 0; sndN = 0;
    for (const b of H.boxes) disposeBox(b);
    H.boxes = [];
  };

  // ------------------------------------------------ a thing on its way
  // F: { it, at, dest: 'me' | 'box', batch (the lines at the side it belongs to), pk (its bead, once let go), done }
  const flying = new Set();
  const flight = (o, batch) => ({ it: o.it, at: o.at, dest: o.box || never(o.it) ? 'box' : 'me', batch, pk: null, done: false, chest: o.chest || null });
  // it got where it was going (quiet: put away at once, nothing shown, nothing flies on)
  function arrive(F, quiet) {
    if (F.done) return; F.done = true; flying.delete(F);
    const it = F.it; if (!IV.def(it)) return;
    if (F.dest === 'box') { intoBox([it]); return; }
    // (it reached you as you went down: owed again, to come when you are up)
    if (!quiet && H.down()) { H.owed.push({ it, at: G.player.pos.clone().setY(G.player.pos.y + 1), chest: F.chest }); return; }
    if (never(it)) { toBox([it], quiet); return; } // (marked while it was on its way)
    const P = G.player, n0 = it.n || 1;
    it.auto = true; // (came in by itself: see the swap below)
    // (armour: what was worn on its part, to tell whether it went on by itself in its place: IV.autoWear)
    const ad = it.type === 'armor' ? G.ARMOR_BY_ID[it.id] : null, was = ad && P.equip ? P.equip[ad.slot] : null;
    // (a gun or a blade: into an open slot of your hands, IV.autoArm; else the bag like the rest)
    const armed = IV.isArm(it) && IV.autoArm(P, it);
    const left = armed ? 0 : it.type === 'part' ? (IV.addPartItem(P, it, true) ? 0 : n0) : IV.stow(P, it);
    const worn = armed || !!(ad && P.equip && P.equip[ad.slot] === it);
    if (left < n0) { H.gotN = (H.gotN || 0) + 1; if (!quiet) note(F.batch, it, n0 - left, worn, worn ? was : null); }
    if (left > 0) {
      const rest = IV.pcs(P).some((c) => c.items.includes(it)) ? IV.de(Object.assign(IV.ser(it), { n: left })) : it;
      rest.n = left; rest.auto = true;
      const out = rest.type !== 'part' ? swapIn(rest) : null;
      if (out) { if (left === n0) H.gotN = (H.gotN || 0) + 1; if (!quiet) { note(F.batch, rest, rest.n); noteOut(out); } toBox(out, quiet); }
      else if (F.chest) toChest(F, rest);
      else toBox([rest], quiet);
    }
    if (!quiet) sndN++;
  }
  // the sound of a thing coming in: every one is heard. Those that land together are sounded one after another a short step apart
  // (closer when many wait), each a little higher than the one before while they keep coming (audio.js A.haulIn)
  let sndN = 0, sndT = 0, sndI = 0;
  function chime() {
    const now = performance.now(), gap = Math.max(45, Math.min(90, 540 / sndN));
    if (now - sndT < gap) return;
    sndI = now - sndT < 700 ? sndI + 1 : 0; sndT = now; sndN--;
    G.sfx.haulIn(sndI);
  }
  // ------------------------------------------------ the bag full: the cheaper by the cell make room
  // A thing that does not fit takes the place of things that came in by themselves (it.auto; never one put or moved by hand, nothing
  // worn or held, nothing in the pockets) that sell for less by the cell than it does (IV.value / its cells), the cheapest by the cell
  // first, as long as they sell for less all told than it does. Those go to the box; what came in by itself is packed again round
  // what lies where it was put by hand (IV.planFit). Returns what went out, or null (then it goes to the box itself).
  H.swaps = 0; // (counted, for the tests)
  const keepPut = (o) => !o.auto;
  function swapIn(it) {
    const P = G.player, bag = P.bag; if (!bag) return null;
    const val = IV.value(it), per = val / cells(it);
    if (!(val > 0)) return null;
    const cand = bag.items.filter((o) => o.auto && o !== it).map((o) => ({ o, v: IV.value(o), q: IV.value(o) / cells(o) }))
      .filter((c) => c.q < per).sort((a, b) => (never(b.o) ? 1 : 0) - (never(a.o) ? 1 : 0) || a.q - b.q);
    const out = []; let sum = 0, plan = null;
    for (const c of cand) {
      out.push(c); sum += c.v;
      if (sum >= val) return null;
      plan = IV.planFit(bag, it, out.map((x) => x.o), keepPut);
      if (plan) break;
    }
    if (!plan) return null;
    // (what was taken out but is not needed for the room stays, the dearest by the cell looked at first)
    for (const c of out.slice().sort((a, b) => b.q - a.q)) {
      if (out.length < 2) break;
      const less = out.filter((x) => x !== c), p2 = IV.planFit(bag, it, less.map((x) => x.o), keepPut);
      if (p2) { out.splice(out.indexOf(c), 1); plan = p2; }
    }
    const gone = out.map((x) => x.o);
    bag.items = bag.items.filter((o) => !gone.includes(o));
    for (const [o, sp] of plan.moves) Object.assign(o, sp);
    Object.assign(it, plan.at); it.auto = true; bag.items.push(it);
    if (G.save) G.save.mark('items', it.id);
    IV.changed(bag);
    if (it.type === 'att') IV.autoAtt(P, it);
    H.swaps++;
    return gone;
  }
  // the kinds marked 今後は拾わない (inventory.js IV.noPick): straight to the box, ahead of any swap
  const never = (it) => IV.noPick(it);
  // on from you to the box by the gates (quiet: straight in)
  function toBox(list, quiet) {
    if (!list.length) return;
    if (quiet) { intoBox(list); return; }
    const P = G.player, from = P.pos.clone().setY(P.pos.y + 1);
    const Fs = list.map((it) => ({ it, at: from.clone(), dest: 'box', batch: null, pk: null, done: false }));
    send(Fs);
  }
  // back into the chest it came out of (a chest's thing that did not fit the bag): it stays there, to be taken by hand
  function toChest(F, it) {
    const src = F.chest, c = src.cont || (src.cont = IV.container(4, 3, '', 'chest'));
    delete it.auto;
    let left = IV.put(c, it);
    while (left > 0 && c.rows < BOX_MAX_ROWS) { c.rows++; left = IV.put(c, it); }
    if (left > 0) { toBox([it], true); return; }
    IV.changed(c);
    if (F.W) F.W.n += it.n || 1;
    if (H.onChest) H.onChest(src);
  }
  H.haulIn = function (list, quiet) { if (quiet) { for (const o of list) arrive(flight(o, null), true); } else launch(list); };

  // ------------------------------------------------ the flight in, and the lines at the side
  // One bead a thing, shaped as what it is (a gun, a blade, a breastplate, a flask, a grenade, a stone, a wheel, a sight) in its
  // rarity's colour, from where the foe fell (or the chest), flying the way the coins do (combat.js C.spawnPickup 'loot') into you, or into the box by the gates for what goes there. Many at once are let go a few a frame (all of them within about a second),
  // the best first. Its line at the side comes when it reaches you.
  const MAX_LINES = 10, SPREAD = 1.0;
  const queue = []; // beads to let go: { at, hex, to, land, F? }
  let rate = 0, acc = 0;
  H.beads = { me: 0, box: 0, other: 0 }; // (counted, for the tests)
  const hexOf = (d) => new THREE.Color(G.ui.R((d && d.rarity) || 'common')).getHex();
  const boxPt = (b) => b.pos.clone().setY(b.pos.y + 0.3);
  // where the box is, or will be when the first thing reaches it
  let plan = null;
  const boxTo = () => { const b = H.boxes.find((x) => x.mine); if (b) return boxPt(b); if (!plan) plan = place(); return plan.clone().setY(plan.y + 0.8); };
  // let beads go: list [{ at, hex, shape (combat.js C.LOOT_SHAPES: what kind of thing, by its outline), to, land, F? }]
  H.fly = function (list, within) {
    for (const q of list) queue.push(q);
    rate = Math.max(rate, queue.length / (within || SPREAD));
  };
  function launch(list, within) {
    list.sort((a, b) => tierOf(b.it) - tierOf(a.it) || cells(b.it) - cells(a.it));
    const batch = { lines: new Map(), more: 0, moreEl: null };
    send(list.map((o) => flight(o, batch)), within);
  }
  function send(Fs, within) {
    const qs = Fs.map((F) => ({ at: F.at, hex: hexOf(IV.def(F.it)), shape: G.combat.lootShapeOf(F.it), to: F.dest === 'box' ? boxTo : null, land: () => arrive(F), F }));
    for (const F of Fs) { flying.add(F); if (F.dest === 'box') H.beads.box++; else H.beads.me++; }
    H.fly(qs, within);
    // (the others see them come to you, and to your box: coop/sync.js)
    if (H.onFly) H.onFly(qs.map((q) => ({ at: q.at, hex: q.hex, shape: q.shape, box: q.to ? boxTo() : null })));
  }
  // the line of a thing that reached you: one a thing (a stack summed while its line is fresh); past ten in one go, one line sums up the rest
  const FRESH = 2500;
  // How long a line stays, in seconds, by the rarity of its thing (the fade at its end included): the plainest as long as a line always
  // stayed (4.1 s), the rest longer in the steps 3 / 3.5 / 4.5 / 6 / 8 / 10. A piece of armour with enchantments stays 1.5 s more for each
  // (6 s more at most); one that went on by itself 2 s more again.
  H.FEED_T = { common: 4.1, uncommon: 4.8, rare: 6.2, epic: 8.2, legendary: 10.9, mythic: 13.7 };
  H.FEED_ENCH = 1.5; H.FEED_ENCH_MAX = 6; H.FEED_WEAR = 2;
  const lineT = (l) => {
    if (l.more || !l.d) return H.FEED_T.common;
    let t = H.FEED_T[l.d.rarity] || H.FEED_T.common;
    if (l.ench && l.ench.length) t += Math.min(H.FEED_ENCH_MAX, H.FEED_ENCH * l.ench.length);
    if (l.worn) t += H.FEED_WEAR;
    return t;
  };
  H.lineT = lineT;
  // (worn: it went on by itself, was: the piece it took the place of)
  function note(batch, it, n, worn, was) {
    const d = IV.def(it), k = it.type + ':' + it.id, now = performance.now();
    if (!batch) batch = { lines: new Map(), more: 0, moreEl: null };
    const own = it.type === 'armor'; // (a piece of armour has its line to itself: each has its own enchantments)
    const l = own ? null : batch.lines.get(k);
    if (l && l.el.isConnected && now - l.t0 < FRESH) { l.n += n; l.el.innerHTML = lineHTML(l); return; }
    if (!l && batch.lines.size >= MAX_LINES - 1 && !own) {
      batch.more += n;
      if (batch.moreEl && batch.moreEl.isConnected && now - batch.moreT < FRESH) batch.moreEl.textContent = `ほか ${batch.more}点`;
      else { batch.moreEl = showLine({ more: batch.more }); batch.moreT = now; }
      return;
    }
    const nl = { d, n, tier: tierOf(it), t0: now, ench: own && it.ench && it.ench.length ? it.ench : null, worn: !!worn, was: was ? IV.def(was) : null, slot: own && G.ARMOR_SLOT_BY_ID[d.slot] ? G.ARMOR_SLOT_BY_ID[d.slot].name : '' };
    nl.el = showLine(nl); batch.lines.set(own ? k + ':' + it.uid : k, nl);
  }
  // a line: its icon and name (a stack's count); armour: its part, then one small line an enchantment (worded as on its card in the
  // inventory: G.enchantText); one that went on by itself: 装備 at its head and the piece it replaced after it
  const lineHTML = (l) => {
    return `${l.worn ? '<em class="lf-tag">装備</em>' : ''}<i>${l.d.icon || ''}</i><b>${U.esc(l.d.name)}</b>${l.slot ? `<s>${U.esc(l.slot)}</s>` : ''}${l.n > 1 ? `<s>×${l.n}</s>` : ''}${l.was ? `<s class="lf-was">← ${U.esc(l.was.name)}</s>` : ''}`
      + (l.ench ? `<span class="lf-en">${l.ench.map((e) => `<u>✦ ${U.esc(G.enchantText(e))}</u>`).join('')}</span>` : '');
  };
  // the line of what went to the box to make room: a quieter one (css #loot-feed .lf-out)
  function noteOut(list) {
    const d0 = IV.def(list[0]) || {}, n = list.reduce((s, o) => s + (o.n || 1), 0);
    put(`<i>📦</i><s>箱へ移した</s><b>${U.esc(d0.name || '')}</b>${list.length > 1 ? `<s>ほか${n - (list[0].n || 1)}点</s>` : (list[0].n || 1) > 1 ? `<s>×${list[0].n}</s>` : ''}`, 'lf-out', d0.rarity, -1, H.FEED_T.common);
  }
  let feedEl = null;
  // (the HUD's left column has its place made already: hudlay.js)
  function feed() { if (!feedEl || !feedEl.isConnected) { feedEl = document.getElementById('loot-feed'); if (!feedEl) { feedEl = document.createElement('div'); feedEl.id = 'loot-feed'; (G.ui.el.hud || document.body).appendChild(feedEl); } } return feedEl; }
  // a line into the feed for t seconds; past ten lines, the plainest and oldest goes first (a good find is not pushed out by the rest)
  function put(html, cls, rarity, tier, t) {
    const f = feed(), d = document.createElement('div');
    d.className = cls; d.dataset.t = tier;
    if (rarity) d.style.setProperty('--rc', G.ui.R(rarity));
    d.style.setProperty('--lt', t.toFixed(2) + 's');
    if (html !== null) d.innerHTML = html;
    f.appendChild(d);
    while (f.children.length > MAX_LINES) {
      // (never the line just put in: the plainest of the others goes - a line of what was moved to the box, the plainest kind, was
      // taken off again the moment it came while the side was full, and nothing said where the thing went)
      let low = null; for (const c of f.children) if (c !== d && (!low || +c.dataset.t < +low.dataset.t)) low = c;
      if (!low) break;
      low.remove();
    }
    setTimeout(() => d.remove(), t * 1000);
    return d;
  }
  function showLine(l) {
    if (l.more) { const d = put(null, 'lf-more', null, -1, lineT(l)); d.textContent = `ほか ${l.more}点`; return d; }
    const d = put(lineHTML(l), 'lf-ln' + (l.tier >= 3 ? ' hi' : '') + (l.ench ? ' lf-ench' : '') + (l.worn ? ' lf-wear' : ''), l.d.rarity || 'common', l.tier, lineT(l));
    if (l.tier >= 3) { G.sfx.ui('rare'); const P = G.player, c = new THREE.Color(G.ui.R(l.d.rarity)).getHex(); G.fx.flash(P.pos.clone().setY(P.pos.y + 1.2), c, 30, 0.35, 6); G.fx.sparks(P.pos.clone().setY(P.pos.y + 1.2).addScaledVector(P.forward(), 0.8), V(0, 1, 0), 16, c, 3); }
    return d;
  }

  // ------------------------------------------------ the box by the gates
  const BOX_COLS = 8, BOX_ROWS = 6, BOX_MAX_ROWS = 12;
  function myBox() {
    let b = H.boxes.find((x) => x.mine);
    if (!b) { b = makeBox(plan || place()); plan = null; b.mine = true; b.owner = H.me(); H.boxes.push(b); paintBox(b); }
    return b;
  }
  // into your box; while another player has it open, kept aside until it is closed (what they do there would otherwise be put over it)
  const boxWait = [];
  function intoBox(list) {
    if (H.boxBusy()) { for (const it of list) boxWait.push(it); return; }
    const b = myBox(); let out = 0; for (const it of list) out += putInBox(b, it); paintBox(b); if (H.onBox) H.onBox(b); boxFull(out);
  }
  // (force: the area is being left - in now, open or not)
  function flushBox(force) {
    if (!boxWait.length || (!force && H.boxBusy())) return;
    const b = myBox(); let out = 0; for (const it of boxWait.splice(0)) out += putInBox(b, it); paintBox(b); if (H.onBox) H.onBox(b); boxFull(out);
  }
  // (the box at its largest and still no room: the rest is laid on the floor beside it, not lost; returns how many pieces went there)
  function putInBox(b, it) {
    let left = IV.put(b.cont, it);
    while (left > 0 && b.cont.rows < BOX_MAX_ROWS) { b.cont.rows++; left = IV.put(b.cont, it); }
    if (left > 0) { IV.dropToGround(it, b.pos); return 1; }
    return 0;
  }
  function boxFull(n) { if (n > 0) G.ui.toastSmall(`📦 門のそばの箱がいっぱい — ${n}点を箱の横に置いた`); }
  // by the gates (the middle one), on level open floor clear of the stall that comes after the clear; else where you stand
  function place() {
    const w = G.world, P = G.player, ex = w.exit, taken = H.boxes.map((b) => [b.pos.x, b.pos.z]);
    if (w.miniSlots && w.miniSlots.length) {
      if (!w.road && G.Areas.miniPlace) G.Areas.miniPlace(w);
      for (const q of w.miniSlots) taken.push([q.x, q.z], [q.x, q.z + 1.8]);
      if (w.miniHeal) taken.push([w.miniHeal.x, w.miniHeal.z]);
    }
    if (ex && G.Areas.freeSpot) {
      // (each player's a little apart: by their place among the players)
      const ref = Math.max(-2, w.floorBelow(ex.x, 3, 4)), cand = [], sx = [0, -2.8, 2.8, -5.6, 5.6][H.slot()] || 0;
      for (let dz = 3; dz <= 16; dz++) for (let dx = -14; dx <= 14; dx++) cand.push([ex.x + dx, dz, Math.hypot((dx - sx) * 0.8, dz - 5)]);
      cand.sort((a, b) => a[2] - b[2]);
      for (const [x, z] of cand) { const f = G.Areas.freeSpot(w, x, z, taken, ref > -50 ? ref : 0); if (f != null) return V(x, f, z); }
    }
    const f = w.floorBelow(P.pos.x, P.pos.y + 0.6, P.pos.z);
    return V(P.pos.x, f > -50 ? f : P.pos.y, P.pos.z);
  }
  function makeBox(at) {
    const w = G.world, PG = G.Props.PG, g = new THREE.Group();
    const add = (geo, m, sx, sy, sz, px, py, pz) => { const o = new THREE.Mesh(geo, m); o.scale.set(sx, sy, sz); o.position.set(px, py, pz); o.castShadow = o.receiveShadow = true; g.add(o); return o; };
    // a plain crate of boards, open, bound with iron at its ends, its lid off and leant against it (props.js P.crateShapes)
    const CS = G.Props.crateShapes ? G.Props.crateShapes() : null;
    if (CS) for (const k in CS) add(CS[k], w.mats[k] || w.mats.wood, 1, 1, 1, 0, 0, 0);
    else add(PG.cbox, w.mats.wood, 0.9, 0.5, 0.62, 0, 0.25, 0);
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.85, 0.95, 36), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.035; g.add(ring);
    const tag = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthWrite: false }));
    tag.position.y = 1.35; g.add(tag);
    const who = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthWrite: false })); // (whose it is, in their colour: a game of several players)
    who.position.y = 1.8; who.visible = false; g.add(who);
    g.position.copy(at); g.rotation.y = Math.PI;
    if (G.Props.clearGrass) G.Props.clearGrass(w, at.x, at.z, 0.68);   // (no grass coming up inside it)
    w.group.add(g);
    const col = w.addCollider(at.x - 0.46, at.y, at.z - 0.33, at.x + 0.46, at.y + 0.52, at.z + 0.33, { surf: 'wood' });
    G.fx.smoke(at.clone().setY(at.y + 0.3), 8, 1, 0x8a7a50, 0.5, 1);
    return { cont: IV.container(BOX_COLS, BOX_ROWS, '残りの品', 'box'), pos: at.clone().setY(at.y + 0.5), g, tag, who, ring, col, tagText: '', haul: true };
  }
  function disposeBox(b) {
    if (b.g.parent) b.g.parent.remove(b.g);
    if (b.tag.material.map) b.tag.material.map.dispose();
    if (b.who.material.map) b.who.material.map.dispose();
    if (b.col) b.col.alive = false;
    if (IV.openSrc === b && G.InvUI.isOpen()) G.InvUI.close();
  }
  // (dim: nothing in it but kinds you marked to leave there - your own box only: the marks are each player's)
  const boxInfo = (b) => { let n = 0, top = null, tt = -1, dim = b.mine && b.cont.items.length > 0; for (const it of b.cont.items) { n += it.n || 1; const t = tierOf(it); if (t > tt) { tt = t; top = IV.def(it); } if (!never(it)) dim = false; } return { n, rc: G.ui.R((top && top.rarity) || 'common'), dim }; };
  function paintBox(b) {
    const { n, rc, dim } = boxInfo(b), text = `📦 ${n}`, oc = H.colOf(b.owner);
    b.dim = dim; b.tag.material.opacity = dim ? 0.4 : 1;
    if (b.tagText === text + rc + oc) return;
    b.tagText = text + rc + oc;
    if (oc && !b.who.material.map) {
      const t = G.Tex.textTex(H.nameOf(b.owner) || '', { size: 30, color: oc }); b.who.material.map = t; b.who.material.needsUpdate = true;
      const a = t.image && t.image.height ? t.image.width / t.image.height : 3; b.who.scale.set(0.32 * a, 0.32, 1); b.who.visible = true;
    }
    if (b.tag.material.map) b.tag.material.map.dispose();
    const tex = G.Tex.textTex(text, { size: 34, color: rc });
    b.tag.material.map = tex; b.tag.material.needsUpdate = true;
    const a = tex.image && tex.image.height ? tex.image.width / tex.image.height : 3; b.tag.scale.set(0.36 * a, 0.36, 1);
    b.ring.material.color.set(oc || rc);
  }
  // another player's box, as that player has it (coop/sync.js): where it stands and what is in it
  H.showBox = function (owner, p, cont) {
    let b = H.boxes.find((x) => !x.mine && x.owner === owner);
    if (!b) { b = makeBox(V(p[0], p[1], p[2])); b.owner = owner; H.boxes.push(b); }
    b.cont = cont; b.cont.name = `${H.nameOf(owner)} の残りの品`;
    paintBox(b); IV.ver++;
    return b;
  };
  H.consider = function (consider) { for (const b of H.boxes) if (b.cont.items.length) consider(b.pos, 0.9, { type: 'haulbox', b, prompt: H.prompt }, 3.4); };
  H.prompt = function (best, I) {
    const b = best.b, { n, rc } = boxInfo(b);
    G.ui.showInteract({ key: 'hbox' + b.owner + ':' + n, icon: '📦', name: b.cont.name, rc, cat: `バッグに入らなかった品 ${n}点`, desc: '門をくぐると消える。', action: '開く' });
    if (I.hit('interact') && G.game.mayOpen(b)) G.InvUI.open(b.cont, b);
  };

  // ------------------------------------------------ each frame
  let ver = -1;
  H.tick = function (dt) {
    if (H.down()) soon = -1;
    else if (soon >= 0) { soon -= dt; if (soon < 0) H.pay(); }
    else if (H.owed.length && !GM().transitioning) soon = H.GATHER; // (up again: what came meanwhile flies in now, all of it)
    // (what had no room in the bag it came back to - a run saved with another bag: inventory.js IV.overflow - to the box, said once)
    { const P = G.player; if (P && P.over && P.over.length && GM().run && GM().area > 0 && G.world && !GM().transitioning) { const list = P.over; P.over = []; toBox(list, true); G.ui.toastSmall(`📦 バッグに入らなかった品 ${list.length}点を門のそばの箱に置いた`); } }
    if (boxWait.length) flushBox(false);
    if (sndN > 0) chime();
    if (queue.length) {
      acc += rate * dt;
      for (let k = Math.max(1, Math.floor(acc)); k > 0 && queue.length; k--) {
        const q = queue.shift(), pk = G.combat.spawnPickup('loot', q.at, 0, { color: q.hex, shape: q.shape, to: q.to, land: q.land });
        if (q.F) { if (q.F.done) { G.scene.remove(pk.m); G.combat.pickups.splice(G.combat.pickups.indexOf(pk), 1); } else q.F.pk = pk; }
      }
      acc -= Math.floor(acc);
      if (!queue.length) { rate = 0; acc = 0; }
    }
    if (ver !== IV.ver) {
      ver = IV.ver;
      for (const b of H.boxes.slice()) {
        if (!b.cont.items.length && IV.openSrc !== b) { disposeBox(b); H.boxes.splice(H.boxes.indexOf(b), 1); continue; }
        paintBox(b);
      }
    }
    for (const b of H.boxes) b.ring.material.opacity = (0.45 + 0.25 * Math.sin(GM().time * 3)) * (b.dim ? 0.3 : 1);
  };
  // (for the tests: how many of your things are still on their way)
  H.pending = () => H.owed.length + flying.size + boxWait.length; // (flying: let go or waiting to be)
  H.boxWaiting = () => boxWait.length;

  // ------------------------------------------------ a game saved part-way through an area (midsave.js)
  // what is owed, waiting or in the air is kept as owed (b: on its way to the box), and let go again when the game is taken up
  const r2 = (v) => Math.round(v * 100) / 100;
  H.boxAt = (b) => [r2(b.pos.x), r2(b.pos.y - 0.5), r2(b.pos.z)];
  H.save = function () {
    const b = H.boxes.find((x) => x.mine), seen = new Set(), all = [];
    const add = (it, at, box) => { if (!it || seen.has(it)) return; seen.add(it); all.push([IV.ser(it), [r2(at.x), r2(at.y), r2(at.z)], box ? 1 : 0]); };
    for (const o of H.owed) add(o.it, o.at, o.box);
    for (const q of queue) if (q.F && !q.F.done) add(q.F.it, q.F.at, q.F.dest === 'box');
    for (const F of flying) if (!F.done) add(F.it, F.at, F.dest === 'box');
    if (boxWait.length) { const P = G.player.pos; for (const it of boxWait) add(it, P, true); }
    return { owed: all, box: b ? { p: [r2(b.pos.x), r2(b.pos.y - 0.5), r2(b.pos.z)], rows: b.cont.rows, it: b.cont.items.map(IV.ser) } : null };
  };
  // what was owed, handed back (a shared game: one back after a lost line, with what it carried): let go again, never forfeited
  H.restore = function (owed) {
    for (const o of owed || []) if (o && o[0] && IV.def({ type: o[0].t, id: o[0].id })) H.owed.push({ it: IV.de(o[0]), at: V(...o[1]), box: !!o[2], keep: true });
    if (H.owed.length && soon < 0) soon = 0.6;
  };
  H.load = function (s) {
    if (!s) return;
    H.owed = (s.owed || []).filter((o) => IV.def({ type: o[0].t, id: o[0].id })).map((o) => ({ it: IV.de(o[0]), at: V(...o[1]), box: !!o[2] }));
    if (s.box && s.box.it && s.box.it.length) {
      const b = makeBox(V(...s.box.p)); b.mine = true; b.owner = H.me(); b.cont.rows = Math.max(BOX_ROWS, s.box.rows || 0);
      for (const o of s.box.it) if (IV.def({ type: o.t, id: o.id })) b.cont.items.push(IV.de(o));
      H.boxes.push(b); paintBox(b);
    }
    if (H.owed.length) soon = 0.6;
  };

  // ------------------------------------------------ a chest's things that did not fit: the chest opens at once
  // When something out of a chest you opened does not fit the bag (not a kind marked 今後は拾わない, not what was moved out to make room),
  // it goes back into the chest (toChest above) and, once all of the chest's things have come in, that chest's own screen opens at once
  // beside the bag, the bag said to be full, to swap there. What is left in it stays in the chest, which shows how many and opens again
  // on a press (game.js 'chestOpen'). Only on the screen of the one who opened the chest (H.spill runs only there). The fallen's things
  // never open it.
  H.FULL_WAIT = 0.3; // (s after the last of the chest's things came in)
  H.fullOpens = 0;   // (counted, for the tests)
  const waits = [];  // [{ Fs: the chest's flights, chest, n: how many went back into it, t }]
  const spill0 = H.spill;
  H.spill = function (items, at, src) {
    const q0 = queue.length;
    spill0(items, at, src);
    if (!src || queue.length <= q0) return;
    const W = { Fs: [], chest: src, n: 0, t: H.FULL_WAIT };
    for (const q of queue.slice(q0)) { if (!q.F || q.F.dest !== 'me') continue; q.F.W = W; W.Fs.push(q.F); }
    if (W.Fs.length) waits.push(W);
  };
  function fullOpen(W) {
    const c = W.chest;
    if (!c.cont || !c.cont.items.length) return;
    G.sfx.ui('error');
    c.fullTag = `バッグがいっぱい　残り${W.n}点`; // (two short lines on the screen, split at the wide space: invui.js)
    c.far = true; // (the things took a moment to come in: a step or two away does not close it this time, invui.js UIV.tick)
    c.onClose = () => { c.fullTag = null; c.far = false; c.onClose = null; };
    G.InvUI.open(c.cont, c);
    // (said on the screen itself, by the chest's name: a toast over the open bag lay across its top row and could not be read)
    H.fullOpens++;
  }
  const tick0 = H.tick;
  H.tick = function (dt) {
    tick0(dt);
    if (!waits.length) return;
    const g = GM();
    if (g.transitioning || g.state === 'dead' || !g.run) { waits.length = 0; return; }
    const W = waits[0];
    if (W.Fs.some((F) => !F.done)) return;
    if (!W.n) { waits.shift(); return; }
    if ((W.t -= dt) > 0) return;
    // (not over another screen, nor while the hands are busy: it waits for them)
    if (g.state !== 'playing' && g.state !== 'inv') return;
    if (g.state === 'inv' && G.InvUI.isOpen() && IV.openCont) return;
    if (!g.mayOpen({})) return;
    waits.shift();
    // (several chests come in together: the first opens; the others keep theirs and show it)
    while (waits.length && !waits[0].Fs.some((F) => !F.done)) waits.shift();
    fullOpen(W);
  };
})();
