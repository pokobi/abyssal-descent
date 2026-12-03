'use strict';
// What the fallen carry (no body is searched):
//  - a foe that falls rolls what it carried at once (inventory.js IV.addCorpse -> IV.onLoot). It is owed to you and kept here, and comes
//    in when the area is cleared, as part of the clear's pay (game.js clearArea: H.pay; one who came in after the clear is paid none of
//    it: H.forfeit). A foe that falls after the clear is paid at once. Bodies come and go (the last 24 lie about); their things stay owed.
//  - it comes flying in, as coins do, and is packed by itself (IV.stow): consumables and throwables into their pockets first, stacks
//    topped up, the rest into the bag, the biggest first, each turned if it fits better so. Nothing in the bag is pushed out for it;
//    armour goes on by itself as it always has (IV.autoWear, the locks); a weapon only goes in the bag.
//  - what does not fit waits in one box by the gates, seen from afar (the colour of the best thing in it and how many). One press opens
//    the ordinary looting screen, to swap with the bag. Left there, it goes with the area.
//  - each thing that comes in is named at the screen's side in its rarity's colour (ten lines at most, the rest summed up); epic and
//    above with the sound and light of a good find.
// Every screen of a game of several players rolls its own player's things from each foe that falls on it (each has their own share).
(function () {
  const H = (G.Haul = {});
  const U = G.U, V = G.U.V, IV = G.Inv;
  H.owed = [];   // [{ it, at }]: rolled, not yet yours
  H.boxes = [];  // the boxes by the gates: { cont, pos, g, tag, ring, col, owner }
  let soon = -1; // (owed after the clear: gathered for a moment, then paid together)
  // hooks (coop/sync.js): the share of a foe's things that is yours (below 1 when more players bring more foes); your place among the
  // players (each one's box a little apart); a player's colour; told when beads fly to you, when your box changes
  H.share = () => 1;
  H.slot = () => 0;
  H.me = () => 0;
  H.colOf = () => null;
  H.nameOf = () => '';
  H.onFly = null;
  H.onBox = null;

  const tierOf = (it) => { const d = IV.def(it); return d && G.RARITY[d.rarity] ? G.RARITY[d.rarity].tier : 0; };
  const cells = (it) => { const [w, h] = IV.baseSize(it); return w * h; };
  const GM = () => G.game;

  IV.onLoot = function (items, e) {
    if (!GM().run || !(GM().area > 0)) return; // (a run's areas only: not the hall of descent's training)
    const at = e && e.centerPos ? e.centerPos() : G.player.pos.clone().setY(G.player.pos.y + 1), k = H.share();
    for (const it of items) { if (k < 1 && Math.random() >= k) continue; H.owed.push({ it, at: at.clone() }); }
    if (GM().areaCleared && !GM().transitioning && H.owed.length && soon < 0) soon = 0.4;
  };
  H.pay = function () { soon = -1; const list = H.owed; H.owed = []; if (list.length) haulIn(list); };
  H.forfeit = function () { soon = -1; H.owed = []; };
  H.newArea = function () {
    H.owed = []; soon = -1; queue.length = 0; rate = 0; acc = 0;
    for (const b of H.boxes) disposeBox(b);
    H.boxes = [];
  };

  // ------------------------------------------------ into the bag
  function haulIn(list, quiet) {
    const P = G.player;
    list.sort((a, b) => cells(b.it) - cells(a.it) || tierOf(b.it) - tierOf(a.it));
    const got = [], spill = [];
    for (const o of list) {
      const it = o.it, d = IV.def(it); if (!d) continue;
      const n0 = it.n || 1;
      const left = it.type === 'part' ? (IV.addPartItem(P, it, true) ? 0 : n0) : IV.stow(P, it);
      if (left < n0) { got.push({ type: it.type, id: it.id, n: n0 - left, d, at: o.at }); H.gotN = (H.gotN || 0) + 1; }
      if (left > 0) {
        const rest = IV.pcs(P).some((c) => c.items.includes(it)) ? IV.de(Object.assign(IV.ser(it), { n: left })) : it;
        rest.n = left; spill.push({ it: rest, d, at: o.at });
      }
    }
    let box = null;
    if (spill.length) { box = myBox(); for (const s of spill) putInBox(box, s.it); paintBox(box); if (H.onBox) H.onBox(box); }
    if (quiet) return;
    launch(got, spill, box);
  }
  H.haulIn = haulIn;

  // ------------------------------------------------ the flight in, and the lines at the side
  // One bead a thing, of its rarity's colour, from where the foe fell, flying the way the coins do (combat.js C.spawnPickup 'loot') into
  // you, or into the box by the gates for what went there. Many at once are let go a few a frame (all of them within about a second).
  // A line at the side comes with the bead of its thing; the summing-up line with the last one in.
  const MAX_LINES = 10, SPREAD = 1.0;
  const queue = []; // beads to let go: { at, hex, to, land }
  let rate = 0, acc = 0;
  H.beads = { me: 0, box: 0, other: 0 }; // (counted, for the tests)
  const hexOf = (d) => new THREE.Color(G.ui.R((d && d.rarity) || 'common')).getHex();
  const boxPt = (b) => b.pos.clone().setY(b.pos.y + 0.3);
  // let beads go: list [{ at, hex, to, land }]
  H.fly = function (list) {
    for (const q of list) queue.push(q);
    rate = Math.max(rate, queue.length / SPREAD);
  };
  function launch(got, spill, box) {
    // the lines: one a thing (a stack summed), the best first; past ten, the last sums up the rest
    const by = new Map();
    for (const g of got) { const k = g.type + ':' + g.id; const q = by.get(k); if (q) q.n += g.n; else by.set(k, { d: g.d, n: g.n, tier: tierOf(g), k }); }
    let lines = [...by.values()].sort((a, b) => b.tier - a.tier);
    if (lines.length > MAX_LINES) { const rest = lines.slice(MAX_LINES - 1); lines = lines.slice(0, MAX_LINES - 1).concat([{ more: rest.reduce((s, q) => s + q.n, 0) }]); }
    const lineOf = new Map(); for (const l of lines) if (l.k) lineOf.set(l.k, l);
    const mine = got.map((g) => { const ls = []; const l = lineOf.get(g.type + ':' + g.id); if (l && !l.shown) { l.shown = true; ls.push(l); } return { at: g.at, hex: hexOf(g.d), lines: ls }; });
    if (mine.length) for (const l of lines) if (!l.shown) mine[mine.length - 1].lines.push(l);
    const list = mine.map((m) => ({ at: m.at, hex: m.hex, land: () => land(m.lines) }))
      .concat(spill.map((s) => ({ at: s.at, hex: hexOf(s.d), to: () => boxPt(box), land: () => {} })));
    H.beads.me += mine.length; H.beads.box += spill.length;
    H.fly(list);
    // (the others see them come to you, and to your box: coop/sync.js)
    if (H.onFly) H.onFly(list.map((q) => ({ at: q.at, hex: q.hex, box: !!q.to })));
  }
  let sndT = 0;
  function land(lines) {
    const now = performance.now();
    if (now - sndT > 110) { sndT = now; G.sfx.ui('select'); }
    for (const l of lines) showLine(l);
  }
  let feedEl = null;
  function showLine(l) {
    if (!feedEl || !feedEl.isConnected) { feedEl = document.createElement('div'); feedEl.id = 'loot-feed'; (G.ui.el.hud || document.body).appendChild(feedEl); }
    const d = document.createElement('div');
    if (l.more) { d.className = 'lf-more'; d.textContent = `ほか ${l.more}点`; }
    else {
      d.className = 'lf-ln' + (l.tier >= 3 ? ' hi' : ''); d.style.setProperty('--rc', G.ui.R(l.d.rarity || 'common'));
      d.innerHTML = `<i>${l.d.icon || ''}</i><b>${U.esc(l.d.name)}</b>${l.n > 1 ? `<s>×${l.n}</s>` : ''}`;
      if (l.tier >= 3) { G.sfx.ui('rare'); const P = G.player, c = new THREE.Color(G.ui.R(l.d.rarity)).getHex(); G.fx.flash(P.pos.clone().setY(P.pos.y + 1.2), c, 30, 0.35, 6); G.fx.sparks(P.pos.clone().setY(P.pos.y + 1.2).addScaledVector(P.forward(), 0.8), V(0, 1, 0), 16, c, 3); }
    }
    feedEl.appendChild(d);
    while (feedEl.children.length > MAX_LINES) feedEl.firstChild.remove();
    setTimeout(() => d.remove(), 4200);
  }

  // ------------------------------------------------ the box by the gates
  const BOX_COLS = 8, BOX_ROWS = 6, BOX_MAX_ROWS = 12;
  function myBox() {
    let b = H.boxes.find((x) => x.mine);
    if (!b) { b = makeBox(place()); b.mine = true; b.owner = H.me(); H.boxes.push(b); paintBox(b); }
    return b;
  }
  function putInBox(b, it) {
    let left = IV.put(b.cont, it);
    while (left > 0 && b.cont.rows < BOX_MAX_ROWS) { b.cont.rows++; left = IV.put(b.cont, it); }
  }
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
    // a plain crate of boards, bound with iron at its ends, lid off and leaning on it
    add(PG.cbox, w.mats.wood, 0.9, 0.5, 0.62, 0, 0.25, 0);
    for (const sx of [-0.43, 0.43]) add(PG.cbox, w.mats.iron, 0.05, 0.52, 0.64, sx, 0.26, 0);
    for (const sy of [0.12, 0.38]) add(PG.cbox, w.mats.woodDark || w.mats.wood, 0.92, 0.04, 0.64, 0, sy, 0);
    const lid = add(PG.cbox, w.mats.woodDark || w.mats.wood, 0.92, 0.05, 0.62, 0, 0.42, -0.4); lid.rotation.x = -1.1;
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.85, 0.95, 36), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.035; g.add(ring);
    const tag = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthWrite: false }));
    tag.position.y = 1.35; g.add(tag);
    const who = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthWrite: false })); // (whose it is, in their colour: a game of several players)
    who.position.y = 1.8; who.visible = false; g.add(who);
    g.position.copy(at); g.rotation.y = Math.PI;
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
  const boxInfo = (b) => { let n = 0, top = null, tt = -1; for (const it of b.cont.items) { n += it.n || 1; const t = tierOf(it); if (t > tt) { tt = t; top = IV.def(it); } } return { n, rc: G.ui.R((top && top.rarity) || 'common') }; };
  function paintBox(b) {
    const { n, rc } = boxInfo(b), text = `📦 ${n}`, oc = H.colOf(b.owner);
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
    const P = G.player;
    if (soon >= 0) { soon -= dt; if (soon < 0 && GM().areaCleared) H.pay(); }
    if (queue.length) {
      acc += rate * dt;
      for (let k = Math.max(1, Math.floor(acc)); k > 0 && queue.length; k--) { const q = queue.shift(); G.combat.spawnPickup('loot', q.at, 0, { color: q.hex, to: q.to, land: q.land }); }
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
    for (const b of H.boxes) b.ring.material.opacity = 0.45 + 0.25 * Math.sin(GM().time * 3);
  };

  // ------------------------------------------------ a game saved part-way through an area (midsave.js)
  const r2 = (v) => Math.round(v * 100) / 100;
  H.boxAt = (b) => [r2(b.pos.x), r2(b.pos.y - 0.5), r2(b.pos.z)];
  H.save = function () {
    const b = H.boxes.find((x) => x.mine);
    return { owed: H.owed.map((o) => [IV.ser(o.it), [r2(o.at.x), r2(o.at.y), r2(o.at.z)]]), box: b ? { p: [r2(b.pos.x), r2(b.pos.y - 0.5), r2(b.pos.z)], rows: b.cont.rows, it: b.cont.items.map(IV.ser) } : null };
  };
  H.load = function (s) {
    if (!s) return;
    H.owed = (s.owed || []).filter((o) => IV.def({ type: o[0].t, id: o[0].id })).map((o) => ({ it: IV.de(o[0]), at: V(...o[1]) }));
    if (s.box && s.box.it && s.box.it.length) {
      const b = makeBox(V(...s.box.p)); b.mine = true; b.owner = H.me(); b.cont.rows = Math.max(BOX_ROWS, s.box.rows || 0);
      for (const o of s.box.it) if (IV.def({ type: o.t, id: o.id })) b.cont.items.push(IV.de(o));
      H.boxes.push(b); paintBox(b);
    }
    if (H.owed.length && GM().areaCleared) soon = 0.6;
  };
})();
