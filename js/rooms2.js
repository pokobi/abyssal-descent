'use strict';
// Coin-sink rooms: casino (its hall and its machines: casino.js), abyssal bank, auction house, mercenary barracks, offering altar.
(function () {
  const R2 = (G.Rooms2 = {});
  const U = G.U;
  const V = G.U.V;
  const _tv = new THREE.Vector3(); // (a scratch vector for what is worked out every frame)
  let P, GM, C, AR;
  R2.init = function () { P = G.player; GM = G.game; C = G.combat; AR = G.Areas; };

  R2.KINDS = ['casino', 'bank', 'auction', 'merc', 'offering'];
  setTimeout(() => Object.assign(G.Areas.TYPES, R2.TYPES), 0);
  R2.TYPES = {
    casino: { name: 'カジノ', icon: '🎰', hint: 'コインを賭けて一攫千金', color: '#e0a040', w: 0.8, min: 5 },
    bank: { name: '深淵銀行', icon: '🏦', hint: '預けたコインに利息が付く', color: '#60c0a0', w: 0.75, min: 6 },
    auction: { name: '競売所', icon: '🔨', hint: '神器・遺物を競り落とせ', color: '#c080e0', w: 0.7, min: 10 },
    merc: { name: '傭兵の詰所', icon: '🛡️', hint: 'コインで傭兵を雇う', color: '#a0a0c0', w: 0.7, min: 8 },
    offering: { name: '献納の祭壇', icon: '🏛️', hint: '大金を捧げて上位の加護を入手', color: '#f0d070', w: 0.65, min: 12 },
  };
  const coins = () => GM.run.coins;
  const fmt = (v) => U.fmt(Math.round(v));
  const pay = (v) => { GM.run.coins -= Math.round(v); G.sfx.coins(3); GM.quietUntil = performance.now() + 1200; };
  const gain = (v, label, earned) => C.payout(v, label, earned); // (handed back as it is: no coin-gain bonus on a stake or a deposit)

  function npc(def, pos, ev, light, up) { // (up: how high the step is that he stands on)
    const w = G.world;
    const m = typeof def === 'string' ? G.KeepFigs.model(def) : def; // (who keeps the room: keepfigs.js, or a mercenary's own body)
    m.group.position.copy(pos); w.group.add(m.group); if (G.Areas.keeperCol) G.Areas.keeperCol(w, m); if (up) m.group.position.y += up;
    w.lightSources.push({ pos: pos.clone().add(V(0, 2.6, 0.6)), color: light || '#ffd080', intensity: 7, range: 8, flame: 0, emit: false, ph: 0, prio: 2, steady: true });
    w.interactables.push({ type: 'npc', ev, pos: pos.clone().add(V(0, 1.4, 0)), model: m, used: false });
  }

  // room dressing (built with the level, before the world is finalised)
  R2.decor = function (w, kind, c, rng, gates) {
    const Pr = G.Props;
    if (kind === 'casino') G.Casino.build(w, w.W, w.D, c, gates);
    if (kind === 'bank') { for (const dx of [-4, -2.6, 2.6, 4]) Pr.crate(w, c.x + dx, c.z + 2.5, 0, rng, 1.1); Pr.chest(w, c.x - 6, c.z - 1, 0, Math.PI / 2, 2).locked = true; Pr.chest(w, c.x + 6, c.z - 1, 0, -Math.PI / 2, 2).locked = true; }
    if (kind === 'auction') { Pr.table(w, c.x, c.z + 2.5, 0, true, rng); Pr.rug(w, c.x, c.z + 5, 0, 8, 5, [0.25, 0.1, 0.35]); for (const dx of [-5, 5]) Pr.statue(w, c.x + dx, c.z - 1, 0, 0, rng, 1); }
    if (kind === 'merc') { Pr.weaponRack(w, c.x - 4, c.z + 2, 0, true); Pr.weaponRack(w, c.x + 4, c.z + 2, 0, true); for (let i = 0; i < 3; i++) Pr.barrel(w, c.x + 7 + i * 0.9, c.z + 3, 0, rng); Pr.banner(w, 0, 8, c.z, 'px', 4, 0x404070); Pr.banner(w, w.W, 8, c.z, 'nx', 4, 0x404070); }
    if (kind === 'offering') { w.solid('trim', c.x - 3.5, 0, c.z - 3, c.x + 3.5, 0.3, c.z + 1, { uv: 2 }); for (const dx of [-5, 5]) Pr.statue(w, c.x + dx, c.z - 1.5, 0.0, 0, rng, 1.2); Pr.brazier(w, c.x - 2.4, 0.3, c.z + 0.3, 1); Pr.brazier(w, c.x + 2.4, 0.3, c.z + 0.3, 1); }
  };
  R2.setup = function (kind) {
    const w = G.world, sp = w.npcSpots;
    const c = sp[0];
    // the bank keeps its showcase chests shut
    for (const it of w.interactables) if (it.type === 'chest' && it.locked) it.opened = true;
    const T = R2.TYPES[kind];
    GM.objective = { icon: T.icon, text: () => `${T.name} — ${G.KDo('interact', '話しかけろ')} ／ 準備ができたら門へ`, done: true };
    R2['setup_' + kind](c);
  };

  // ---------------- the road's shop before a guardian: three stands in the nook beside the road ----------------
  // (two of the four wares that guard you and a throwable, bought at the stands as the mini shop's are: areas.js AR.spawnRoadShop.
  // The healing on the road is the basin beside them: R2.buildBasin)
  R2.setupRoadMerchant = function () {
    const w = G.world;
    if (w.road) R2.buildBasin(w);
    if (!w.road || !w.miniSlots || !w.miniSlots.length) return;
    G.Areas.spawnRoadShop();
    // (said once the area's banner has gone by; the basin named only while it holds water - a page loaded again on a road where it was drunk)
    setTimeout(() => {
      if (G.world !== w || GM.stage !== 'boss' || GM.bossEngaged) return;
      const b = !!w.basin && !R2.basinUsed();
      G.ui.toastSmall(w.roadMerchant ? `🧳 道の脇に薬売りがいる${b ? '・癒しの水盆あり' : ''}` : `🛒 道の脇に露店${b ? 'と癒しの水盆' : ''}がある`);
    }, 3200);
  };

  // ---------------- the healing basin by a guardian's road ----------------
  // In the place each road keeps bare beside its shop (w.miniHeal): a draught once on each road, what the merchant hall's
  // fountain gives for what it costs (game.js GM.FOUNTAIN, GM.fountainCost, GM.fountainHeal: one table for both). Taken once: kept with
  // the run by the area's number (GM.run.treated, saved at the area's entry and midway - the old stone machine's treatment it took the
  // place of wrote the same), so a page loaded again, or a save in which that treatment was taken, finds it dry. Each player's run is their
  // own: in co-op each one drinks once, and each screen shows its own player's basin full or drawn down (as the hall's fountain is each one's).
  R2.basinUsed = () => !!(GM.run && GM.run.treated === 'treat' + GM.area);
  R2.buildBasin = function (w) {
    if (!w.miniHeal || w.basin) return;
    const h = basinSpot(w); w.miniHeal.copy(h);
    w.addCollider(h.x - 0.7, h.y, h.z - 0.7, h.x + 0.7, h.y + 0.92, h.z + 0.7, { surf: 'stone' });
    const g = new THREE.Group(); g.position.copy(h);
    // (carved stone on a stem - a foot, a waisted stem, a bowl with a thick lip and bands cut round it - inside the 0.7 m it takes;
    // dark water standing in it, a faint warm light over it, a breath of steam and a few motes rising off it while it is full)
    const prof = [[0.56, 0], [0.6, 0.05], [0.52, 0.13], [0.3, 0.19], [0.22, 0.3], [0.22, 0.48], [0.3, 0.55], [0.5, 0.64], [0.64, 0.76], [0.69, 0.86], [0.66, 0.91], [0.6, 0.9], [0.56, 0.84], [0.4, 0.8], [0.001, 0.78]];
    // (in the walls' own weathered stone, the bands in the trim's: a pale dressed stone made it look new and clean beside the road's grime)
    g.add(new THREE.Mesh(new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(r, y)), 28), w.mats.block));
    for (const [r, y, tb] of [[0.3, 0.55, 0.028], [0.66, 0.8, 0.022], [0.53, 0.1, 0.03]]) { const band = new THREE.Mesh(new THREE.TorusGeometry(r, tb, 6, 32), w.mats.trim); band.rotation.x = Math.PI / 2; band.position.y = y; g.add(band); }
    g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    g.userData.shopPiece = true; // (what stands in the place kept, not the room: tests/geom_audit.js 'mini')
    const water = new THREE.Mesh(new THREE.CircleGeometry(0.58, 32), new THREE.MeshStandardMaterial({ color: 0x04080a, emissive: 0x100b05, roughness: 0.06, metalness: 0.2, envMapIntensity: 0.8, transparent: true, opacity: 0.94, depthWrite: false }));
    water.rotation.x = -Math.PI / 2; water.position.y = 0.86; g.add(water);
    w.group.add(g);
    const light = { pos: h.clone().add(V(0, 1.3, 0)), color: '#d8b070', intensity: 1.6, range: 3.6, flame: 0, emit: false, ph: 0, prio: 1.5, steady: true };
    w.lightSources.push(light);
    const B = (w.basin = { pos: h.clone(), at: h.clone().setY(h.y + 0.9), g, water, light, I0: light.intensity, k: 1, seen: false, t: 0, mote: 0, steam: 0 });
    B.k = R2.basinUsed() ? 0 : 1; poseBasin(B); // (a run gone on with from its save: GM.run is back before the area is made)
  };
  // the water at its level (B.k: 1 full, 0 drawn down) and the light with it; returns the eased level. B.hlW, B.hlL: how much brighter
  // the water's glow and the light are made while it is shown to one low on health (healmark.js; 0: as it is)
  function poseBasin(B) {
    const k = B.k, e = k * k * (3 - 2 * k), m = B.water.material;
    B.water.position.y = 0.806 + 0.054 * e; B.water.scale.setScalar(0.69 + 0.31 * e); // (the bowl narrows as it goes down: a wet dark film left at its bottom, kept clear of the stone under it)
    m.emissiveIntensity = e * (1 + (B.hlW || 0)); m.opacity = 0.86 + 0.08 * e; m.roughness = 0.06 + 0.6 * (1 - e); // (the film dull and dark enough to hide the bowl's floor under it)
    B.light.intensity = B.I0 * e * (1 + (B.hlL || 0));
    return e;
  }
  // where it stands: the place the road kept for it, or the nearest beside it (up to 1.5 m) that is level floor at the same height with
  // nothing standing in its 0.7 m and above it to head height, no lamp in it, and clear of the shop's stands - a road's own dressing
  // (a pillar's foot, a camp's tent, a boulder) now and then comes up to the place kept
  function basinSpot(w) {
    const h0 = w.miniHeal, y = h0.y, R = 0.8, st = w.miniSlots || [];
    const fits = (x, z) => {
      for (const [a, b] of [[0, 0], [R, 0], [-R, 0], [0, R], [0, -R], [0.55, 0.55], [-0.55, 0.55], [0.55, -0.55], [-0.55, -0.55]]) if (Math.abs(w.floorBelow(x + a, y + 1.2, z + b) - y) > 0.04) return false;
      for (const c of w.query(x - R, y + 0.05, z - R, x + R, y + 2.2, z + R)) if (c.alive !== false && c.x0 < x + R && c.x1 > x - R && c.z0 < z + R && c.z1 > z - R && c.y1 > y + 0.05 && c.y0 < y + 2.2) return false;
      for (const L of w.lightSources) if (L.pos.y < y + 2.4 && Math.hypot(L.pos.x - x, L.pos.z - z) < 1.0) return false;
      // (and the room in front of each: on the side it is bought from, q.face 'px' the road's +x, else +z)
      return st.every((q) => { const fx = q.face === 'px' ? 1.8 : 0, fz = fx ? 0 : 1.8, m = 0.55 + 0.3;
        return x + R < q.x - m || x - R > q.x + m + fx || z + R < q.z - m || z - R > q.z + m + fz; });
    };
    if (fits(h0.x, h0.z)) return h0.clone();
    for (let d = 0.25; d <= 1.5; d += 0.25) for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2, x = h0.x + Math.cos(a) * d, z = h0.z + Math.sin(a) * d; if (fits(x, z)) return V(x, y, z); }
    return h0.clone();
  }
  // the water drawn down and its light put out once it is drunk (about 2 s); the steam and the motes while it stands full
  R2.tickBasin = function () {
    const B = G.world && G.world.basin; if (!B) return;
    const t = GM.time, dt = U.clamp(t - B.t, 0, 0.1); B.t = t;
    const want = R2.basinUsed() ? 0 : 1;
    if (!B.seen) { B.seen = true; B.k = want; } // (as it stands when first seen - a save midway put back after the area was made: one found dry is dry, not drying)
    else if (B.k !== want) B.k = want ? 1 : Math.max(0, B.k - dt / 2.2);
    const e = poseBasin(B);
    if (e < 0.5 || !G.camera || G.camera.position.distanceToSquared(B.pos) > 26 * 26) return;
    const h = B.pos;
    B.steam += dt; if (B.steam > 0.24) { B.steam = 0; const a = Math.random() * 6.283, d = Math.random() * 0.45; G.fx.norm.spawn(h.x + Math.cos(a) * d, h.y + 0.9, h.z + Math.sin(a) * d, (Math.random() - 0.5) * 0.08, 0.18 + Math.random() * 0.12, (Math.random() - 0.5) * 0.08, 2.2, 0.12, 0.55, 0.74, 0.73, 0.7, 0.14 * e, -0.03, 0.4); }
    B.mote += dt * 3.5; while (B.mote >= 1) { B.mote -= 1; const a = Math.random() * 6.283, d = Math.random() * 0.45; G.fx.add.spawn(h.x + Math.cos(a) * d, h.y + 0.9, h.z + Math.sin(a) * d, 0, 0.25 + Math.random() * 0.3, 0, 2.2, 0.05, 0.02, 0.85, 0.68, 0.38, 0.6 * e, -0.04, 0.4); }
  };
  // looked at (game.js updateInteraction): what it gives and costs, written as the hall's fountain is; the interact key drinks
  R2.considerBasin = function (consider) {
    R2.tickBasin();
    const B = G.world && G.world.basin; if (!B) return;
    consider(B.at, 0.9, { type: 'basin', prompt: R2.basinPrompt }, 3.6);
  };
  R2.basinPrompt = function (best, I) {
    const F = GM.FOUNTAIN, used = R2.basinUsed(), cost = GM.fountainCost(), full = P.hp >= P.stats.maxHp, c = coins();
    G.ui.showInteract({ key: 'basin' + c + Math.round(P.hp) + (used ? 'u' : full ? 'f' : ''), icon: '⛲', name: '癒しの水盆', rc: '#a8e8ff', cat: used ? 'もう涸れている' : `最大HPの${Math.round(F.frac * 100)}%（${Math.round(GM.fountainHeal())}）回復する`,
      desc: used ? '' : `1回のみ · ${full ? 'HPは最大' : `現在 HP ${Math.ceil(P.hp)} / ${P.stats.maxHp}`}`, price: used ? undefined : cost, afford: c >= cost, action: used || full ? null : '飲む' });
    if (I.hit('interact')) R2.useBasin();
  };
  R2.useBasin = function () {
    const no = (msg) => { G.sfx.ui('error'); G.ui.shakeInteract(); G.ui.toastSmall(msg); return false; };
    if (!GM.run || !G.world || !G.world.basin) return false;
    if (R2.basinUsed()) return no('⛲ 水盆はもう涸れている');
    if (P.hp >= P.stats.maxHp) return no('❤️ HPは最大');
    const c = GM.fountainCost(); if (coins() < c) return no('🪙 コインが足りない');
    GM.run.coins -= c; GM.run.treated = 'treat' + GM.area; C.heal(P.stats.maxHp * GM.FOUNTAIN.frac); G.sfx.heal(); G.sfx.ui('buy'); G.ui._ikey = null;
    return true;
  };

  R2.setup_casino = (c) => G.Casino.setup(c);

  // ---------------- bank ----------------
  R2.setup_bank = function (c) {
    npc('bank', c, {
      id: 'bank', npc: '深淵銀行の番人', icon: '🏦', repeat: true,
      get text() { return `「預ければエリアをクリアするたびに8%の利息を付けてやろう。引き出しは銀行でのみ」<br>預金 🏦${fmt(GM.run.bank || 0)}　所持 🪙${fmt(coins())}`; },
      opts: () => [
        { icon: '📥', label: '全額預ける', sub: `🪙${fmt(coins())} を預金`, disabled: coins() < 1, run: () => { GM.run.bank = (GM.run.bank || 0) + coins(); GM.run.coins = 0; G.sfx.coins(5); return { reopen: true }; } },
        { icon: '📥', label: '半分預ける', sub: `🪙${fmt(Math.floor(coins() / 2))} を預金`, disabled: coins() < 2, run: () => { const v = Math.floor(coins() / 2); GM.run.bank = (GM.run.bank || 0) + v; GM.run.coins -= v; G.sfx.coins(3); return { reopen: true }; } },
        { icon: '📤', label: '全額引き出す', sub: `🏦${fmt(GM.run.bank || 0)} を受け取る`, disabled: !(GM.run.bank > 0), run: () => { gain(GM.run.bank, '払い戻し', 0); GM.run.bank = 0; GM.run.bankUp = 0; return { reopen: true }; } },
      ],
    }, '#80e0c0');
  };
  R2.onAreaClear = function () {
    // money left in the bank draws you back: every area its door gets a little likelier (no limit), until you take the money out
    if (GM.run.bank > 0) GM.run.bankUp = (GM.run.bankUp || 0) + 1;
    if (GM.run.bank > 0) { const it = Math.round(GM.run.bank * 0.08); GM.run.bank += it; G.ui.feed(`🏦 利息 +${fmt(it)}（預金 ${fmt(GM.run.bank)}）`); }
    if (GM.run.merc && GM.run.merc.left > 0) { GM.run.merc.left--; if (GM.run.merc.left <= 0) { const m = GM.run.merc; rosterSave(m); G.ui.toast(`🛡️ 傭兵の契約が満了 — Lv${m.lv} は名簿に残る`, 'warn'); GM.run.merc = null; } }
  };

  // ---------------- auction ----------------
  function lotPool() {
    const pool = [];
    for (const w of G.WEAPONS) if (w.mythic && !P.weapons.some((pw) => pw.id === w.id)) pool.push({ kind: 'weapon', obj: w, value: w.price });
    for (const m of G.MELEE) if (m.mythic && P.melee.id !== m.id) pool.push({ kind: 'melee', obj: m, value: m.price });
    for (const b of G.BUFFS) if (b.cat === 'relic' && !P.has(b.id)) pool.push({ kind: 'relic', obj: b, value: b.price });
    for (const b of G.BUFFS) if ((b.rarity === 'legendary' || b.rarity === 'mythic') && !b.relic && b.cat !== 'curse' && !b.skill && (P.buffs.get(b.id) || 0) < b.max && G.buffNeedOk(b)) pool.push({ kind: 'buff', obj: b, value: b.rarity === 'mythic' ? 5200 : 2600 });
    return pool;
  }
  R2.setup_auction = function (c) {
    const ar = new G.RNG((GM.seed ^ U.hashStr('auction' + GM.area)) >>> 0);
    const lots = U.shuffle(lotPool(), () => ar.next()).slice(0, 3).map((l) => Object.assign(l, { price: Math.round(GM.price(l.value) * 0.55 / 10) * 10, rival: GM.price(l.value) * (0.85 + ar.next() * 0.6), sold: false, mine: false }));
    R2.lots = lots;
    npc('auction', c, {
      id: 'auction', npc: '仮面の競売人', icon: '🔨', repeat: true,
      get text() { return `「さぁ本日の目玉だ。競り相手は手強いぞ…」<br>所持 🪙${fmt(coins())}`; },
      opts: () => lots.filter((l) => !l.sold).map((l) => {
        const bid = Math.round(l.price * 1.15 / 10) * 10, full = l.kind === 'relic' && GM.relicCount() >= 3;
        return { icon: l.obj.icon, label: `${l.obj.name}　入札 ${fmt(bid)}🪙`, sub: `${l.kind === 'relic' ? '🏺 遺物' : l.kind === 'buff' ? '🌟 レジェンダリーの加護' : '✴️ 神器'} · 現在値 ${fmt(l.price)}　— ${U.esc(l.obj.desc || '')}${full ? '　⚠ 落札時に手持ちの遺物と入れ替え' : ''}`, brief: `${l.kind === 'relic' ? '遺物' : l.kind === 'buff' ? 'レジェンダリーの加護' : '神器'}　現在値 <b>${fmt(l.price)}</b><br>${U.esc(l.obj.desc || '')}${full ? '<br>落札時に手持ちの遺物と入れ替え' : ''}`, disabled: coins() < bid, run: () => {
          if (bid > l.rival || Math.random() < 0.18) {
            // a 4th relic: close the auction and ask which one to give up - paid for when one is, and not taken when none is
            if (full) { G.sfx.bell(); setTimeout(() => GM.relicSwap(l.obj, { cancelLabel: 'キャンセル', onDone: () => { pay(bid); l.sold = true; G.sfx.ui('rare'); } }), 120); return { reopen: false }; }
            pay(bid); l.sold = true; G.ui.toast(`🔨 落札！ ${l.obj.icon} ${l.obj.name}`, 'good'); G.sfx.ui('rare'); G.sfx.bell();
            R2.grant(l);
            return { reopen: lots.some((x) => !x.sold) };
          }
          l.price = Math.round(Math.min(l.rival, bid * U.rand(1.08, 1.22)) / 10) * 10;
          G.ui.toast(`🎭 競り相手が ${fmt(l.price)}🪙 で入札した`, 'warn');
          return { reopen: true };
        } };
      }),
    }, '#d0a0ff');
  };
  R2.grant = function (l) {
    if (l.kind === 'weapon') GM.giveWeapon(l.obj.id);
    else if (l.kind === 'melee') GM.giveMelee(l.obj.id); // (the one in hand stays: the new one goes into the bag)
    else { P.addBuff(l.obj.id); G.ui.itemCard(l.obj, l.kind === 'relic' ? '[遺物]' : '[加護]'); }
  };

  // ---------------- mercenaries ----------------
  const MERCS = {
    sword: { name: '傭兵剣士', icon: '🗡️', base: 1400, role: '前衛', hp: 420, dmg: 45, cd: 0.8, range: 1.4, ranged: false, desc: '敵に斬り込む前衛。' },
    bow: { name: '傭兵弓兵', icon: '🏹', base: 1700, role: '後衛', hp: 260, dmg: 36, cd: 1.1, range: 16, ranged: true, desc: '後方から矢を射る。' },
    shield: { name: '傭兵盾兵', icon: '🛡️', base: 1600, role: '壁役', hp: 780, dmg: 28, cd: 1.0, range: 1.4, ranged: false, reduce: 0.3, taunt: 14, desc: '被ダメージ-30%。14m以内の敵を引きつける。' },
    mage: { name: '傭兵術士', icon: '🔮', base: 2000, role: '後衛', hp: 220, dmg: 30, cd: 1.6, range: 18, ranged: true, splash: 3.5, desc: '着弾点の半径3.5mに範囲ダメージ（外側は-50%）。' },
    medic: { name: '傭兵衛生兵', icon: '➕', base: 1800, role: '支援', hp: 300, dmg: 14, cd: 1.4, range: 10, ranged: true, heal: 0.02, healCd: 4, desc: '自分のHPが90%以下の時、4秒ごとに最大HPの2%を回復する。協力プレイでは仲間も回復する。' },
  };
  R2.MERCS = MERCS;
  // contract / growth / down rules (see mercStats and spawnMerc)
  const MERC = { term: 8, ext: 4, grow: 0.5, train: 1.15, downMax: 4, downT: 10, lock: 0.25 };
  R2.MERC = MERC;
  // A level adds half of what it has at Lv1 to its HP and damage, the same each time, and there is no end to them; each asks for four more kills' worth than the last
  const mercNeed = (lv) => 6 + 4 * (lv - 1);
  R2.mercNeed = mercNeed;
  // (one kept in a run from when its Lv was the foes' own scale, ten kills' worth to each and begun at the foes' Lv there: what it had
  // earned over them, counted again by the steps above)
  R2.mercFit = function (r) {
    if (!r || r.v === 2) return r;
    if (r.v) { let x = 10 * Math.max(0, (r.lv || 1) - G.Run.enemyLv(GM.area || 1)) + (r.xp || 0), lv = 1; while (x >= mercNeed(lv)) x -= mercNeed(lv++); r.lv = lv; r.xp = x; }
    r.v = 2; return r;
  };
  // (the medic's slice of an HP bar, a tenth more of it a level)
  R2.mercMend = (d, lv) => (d.heal ? d.heal * (1 + ((lv || 1) - 1) * 0.1) : 0);
  R2.MEND_R = 25; R2.mendHook = null; // (how far the medic tends; { any(at), give(at) } for the others in the room: team.js)
  // ---- what is done for those round you reaches it as well: a healing ground, a rite, the bastion's guard ----
  // Each by its name, in this order (js/coop/team.js sends them as bits), with the picture of the skill it is from
  const UPS = ['bless', 'guard', 'miracle', 'bast', 'spring', 'wall', 'sanct', 'dawn'], UP_OF = { miracle: 'ult_miracle', bast: 'ult_bastion', spring: 'healaura', wall: 'barrier', sanct: 'ult_sanctuary', dawn: 'holynova' };
  R2.upIcon = (k) => { if (k === 'guard') return G.Icons && G.Icons.ch ? G.Icons.ch('ui:os', '🛡️') : '🛡️'; const r = G.Priest && G.Priest.BY[k], s = r || (G.SKILL_BY_ID && G.SKILL_BY_ID[UP_OF[k]]); return s ? s.icon : '✨'; };
  R2.upBits = (L) => L.reduce((n, q) => n | 1 << UPS.indexOf(q.k), 0);
  R2.upList = (n) => UPS.filter((k, i) => n >> i & 1).map((k) => ({ k, icon: R2.upIcon(k), s: 0 }));
  // yours, if it is up and within r of pos (h: and no further above or below it)
  R2.mercNear = function (pos, r, h) { const a = R2.mercAlly; return a && !a.dead && a.up && C.allies.includes(a) && Math.hypot(a.ent.pos.x - pos.x, a.ent.pos.z - pos.z) <= r && Math.abs(a.ent.pos.y - pos.y) <= (h || 4) ? a : null; };
  // a healing ground's: hp by the number, or k of its own full HP
  R2.mercBathe = function (name, pos, r, hp, k) { const a = R2.mercNear(pos, r); if (a && a.down <= 0) { a.mend(hp || 0, k || 0); a.up(name, 0.7, null, true); } };
  // everything a mercenary is worth right now: full HP, the HP cap after this area's downs, damage, dps
  R2.mercStats = function (m) {
    const d = MERCS[m.type], gr = 1 + MERC.grow * (m.lv - 1), downs = Math.min(MERC.downMax, m.downs || 0);
    const full = Math.round(d.hp * gr * (1 + (GM.area || 1) * 0.04));
    const cap = downs >= MERC.downMax ? 0 : Math.round(full * (1 - MERC.lock * downs));
    const dmg = d.dmg * gr;
    return { d, full, cap, downs, dmg, cd: d.cd, range: d.range, dps: dmg / d.cd, healPct: R2.mercMend(d, m.lv) };
  };
  // the roster keeps each type's Lv / XP for the rest of the run, so a lapsed contract is not a lost investment
  function rosterSave(m) { if (!m) return; const r = GM.run.mercRoster || (GM.run.mercRoster = {}); r[m.type] = { lv: m.lv, xp: m.xp || 0, v: 2 }; }
  // set the Lv (training, XP) and let a living mercenary's HP follow the new maximum
  function mercSetLv(m, lv) {
    const a = R2.mercAlly, c0 = a ? R2.mercStats(m).cap : 0;
    m.lv = lv;
    if (a && !a.dead && a.down <= 0) a.hp += R2.mercStats(m).cap - c0;
  }
  R2.mercXp = function (n) {
    const m = GM.run.merc; if (!m || m.left <= 0) return;
    m.xp = (m.xp || 0) + n; let up = 0;
    while (m.xp >= mercNeed(m.lv + up)) { m.xp -= mercNeed(m.lv + up); up++; }
    if (up) mercSetLv(m, m.lv + up);
    rosterSave(m);
    if (up) {
      const d = MERCS[m.type], a = R2.mercAlly;
      G.ui.toast(`${d.icon} ${d.name}が Lv${m.lv} に上がった`, 'good');
      if (a && !a.dead) { G.fx.ring(a.ent.pos.clone().setY(a.ent.pos.y + 0.1), 2.2, 0xffe090, 0.5); G.fx.sparks(a.ent.pos.clone().add(V(0, 1.4, 0)), null, 14, 0xffe090, 4); }
      G.sfx.ui && G.sfx.ui('select');
    }
  };
  // XP for every kill, yours or the mercenary's (a downed one still gains it); boss adds and clear sweeps give none
  R2.mercKill = function (e) { if (!GM.run || !GM.run.merc || e.noReward || e.bossSpawn) return; R2.mercXp(e.boss ? 20 : e.elite ? 5 : 1); };
  // Tab screen: the hover card (also usable by anything else that wants the numbers)
  R2.mercTip = function () {
    const m = GM.run && GM.run.merc; if (!m || m.left <= 0) return '';
    const s = R2.mercStats(m), d = s.d, a = R2.mercAlly, hp = a ? a.hp : s.cap;
    const row = (k, v) => `<div class="ivt-r">${k}　<b>${v}</b></div>`;
    const lockTxt = s.downs >= MERC.downMax ? '<b style="color:#ff9090">このエリアでは復帰しない</b>' : s.downs ? `${s.downs}/${MERC.downMax}回　最大HP ${100 - MERC.lock * 100 * s.downs}%（このエリアのみ）` : 'なし（4回で復帰不可）';
    const sp = [d.reduce ? `被ダメージ-${d.reduce * 100}%` : '', d.taunt ? `${d.taunt}m以内の敵を引きつける` : '', d.splash ? `範囲 半径${d.splash}m（外側は-50%）` : '', d.heal ? `${d.healCd}秒ごとに最大HPの${(s.healPct * 100).toFixed(1)}%を回復` : ''].filter(Boolean);
    return `<div class="ivt-h">${d.icon} ${U.esc(d.name)} <b style="color:#ffd890">Lv${m.lv}</b></div><div class="ivt-s">${d.role}・契約 残り${m.left}エリア</div>`
      + row('経験値', `${m.xp || 0} / ${mercNeed(m.lv)}`)
      + row('HP', `${Math.ceil(hp)} / ${s.cap}（最大 ${s.full}）`)
      + row('攻撃力', `${Math.round(s.dmg)}${d.splash ? '（範囲）' : ''}`)
      + row('攻撃間隔', `${s.cd.toFixed(1)}秒`)
      + row('DPS', Math.round(s.dps))
      + row('射程', d.range <= 2 ? '近接' : `${d.range}m`)
      + (sp.length ? `<div class="ivt-fx">✦ ${sp.join('／')}</div>` : '')
      + `<div class="ivt-v">戦闘不能：${lockTxt}</div>`
      + `<div class="ivt-s" style="margin-top:0.3em">撃破で経験値（通常1・精鋭5・守護者20）。詰所でコインでも強化できる。</div>`;
  };
  R2.setup_merc = function (c) {
    npc(G.MercFigs.model('captain'), c, {
      id: 'merc', npc: '傭兵隊長', icon: '🛡️', repeat: true,
      get text() { const m = GM.run.merc; return `「腕は確かだ。契約は${MERC.term}エリア分。倒れても起き上がるが、金は前払いだ。腕前は名簿に残る」<br>${m ? `現在の契約：${MERCS[m.type].icon} ${MERCS[m.type].name} Lv${m.lv}（残り${m.left}エリア）` : '現在の契約：なし'}`; },
      opts: () => {
        const m = GM.run.merc, ros = GM.run.mercRoster || {};
        const out = Object.entries(MERCS).map(([k, d]) => {
          const pr = GM.price(d.base), rs = R2.mercFit(ros[k]), same = m && m.type === k, kept = rs || null, lv = kept ? kept.lv : 1, q = R2.mercStats({ type: k, lv });
          return { icon: d.icon, label: `${d.name}を雇う（${fmt(pr)}🪙）`, sub: `${d.desc} ${kept ? `名簿 Lv${kept.lv} から再開` : 'Lv1'}・${MERC.term}エリア契約${m && !same ? '・今の契約は解除' : ''}`, disabled: coins() < pr || same, brief: d.desc + (kept ? '　名簿から再開' : ''), terms: `${MERC.term}エリア契約${m ? '・新しく雇うと今の契約は解除' : ''}`, nums: [['Lv', lv], ['HP', fmt(q.full)], ['DPS', fmt(Math.round(q.dps))], ['射程', d.range <= 2 ? '近接' : d.range + 'm']], run: () => { pay(pr); if (m) rosterSave(m); GM.run.merc = { type: k, lv, xp: kept ? kept.xp : 0, v: 2, left: MERC.term, downs: 0, dArea: 0 }; R2.spawnMerc(); G.ui.toast(`${d.icon} ${d.name}と契約した`, 'good'); return { reopen: true }; } };
        });
        if (m) {
          const up = GM.price(1215 * Math.pow(MERC.train, m.lv - 1)), ext = GM.price(MERCS[m.type].base * 0.6);
          out.push({ icon: '⬆️', label: `鍛える Lv${m.lv}→${m.lv + 1}（${fmt(up)}🪙）`, sub: `HP・攻撃力+${Math.round(MERC.grow / (1 + MERC.grow * (m.lv - 1)) * 100)}%　経験値 ${m.xp || 0}/${mercNeed(m.lv)}`, disabled: coins() < up, run: () => { pay(up); mercSetLv(m, m.lv + 1); rosterSave(m); return { reopen: true }; } });
          out.push({ icon: '📜', label: `契約延長 +${MERC.ext}エリア（${fmt(ext)}🪙）`, sub: `残り${m.left} → ${m.left + MERC.ext}`, disabled: coins() < ext, run: () => { pay(ext); m.left += MERC.ext; return { reopen: true }; } });
        }
        return out;
      },
    }, '#c0c0e0');
  };
  // ally readability: cyan outline, an x-ray silhouette through walls, a name/Lv/HP tag, a ground ring,
  // and a screen-edge pointer while off-screen
  const ALLY_COL = 0x50d8ff, DOWN_COL = 0xff4a55; // (down: all of these in red)
  // What the foes have left on it (n: PStatus.pack), about its body: the flames, the drip and the murk of a foe that burns or is poisoned
  // (combat.js), the sparks of a stunned friend (coop/body.js). A slow shows in its walk
  function ailFx(p, n, dt) {
    const on = (k) => G.PStatus.packed(n, k) > 0, q = (r) => U.rand(-r, r);
    if (on('burn') && Math.random() < dt * 14) G.fx.flameLick(p.x + q(0.3), p.y + U.rand(0.35, 1.5), p.z + q(0.3), 0.8);
    if (on('poison')) {
      if (Math.random() < dt * 16) G.fx.drops.spawn(p.x + q(0.2), p.y + U.rand(0.55, 1.45), p.z + q(0.2), 0, -0.2, 0, 0.6, 0.02, 0.24, 0.27, 0.07, 9.8, 0.3, 0.05);
      if (Math.random() < dt * 8) G.fx.norm.spawn(p.x + q(0.35), p.y + 0.15, p.z + q(0.35), q(0.3), 0.08, q(0.3), 2.0, 0.45, 1.8, 0.34, 0.36, 0.14, 0.55, 0.04, 1.2);
    }
    if (on('shock') && Math.random() < dt * 8) G.fx.sparks(_tv.set(p.x, p.y + 1.1, p.z).clone(), null, 2, 0xfff0a0, 3);
  }
  // (o: an optional { txt, col } for the tag's line and its colour; left out, it reads "<name> Lv")
  const TAGF = (px) => `700 ${px}px 'Saira Condensed','Zen Kaku Gothic New','Noto Sans JP',sans-serif`;
  const UP_COL = 0xffcf6a; // (its ring on the floor, while something is done for it)
  function allyFx(mdl, d, m, o) {
    const outline = new THREE.MeshBasicMaterial({ color: ALLY_COL, side: THREE.BackSide, transparent: true, opacity: 0.95, depthWrite: false });
    // silhouette through walls: only switched on while a wall blocks your line of sight to the mercenary
    const xray = new THREE.MeshBasicMaterial({ color: ALLY_COL, transparent: true, opacity: 0, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending });
    let losT = 0, hidden = false, xk = 0, wasDn = false, wasUp = false;
    const extra = [];
    if (mdl.hulls) for (const q of mdl.hulls) { // (one with an outline of its own, an even hand's breadth off its body: mercfigs.js)
      const h = new THREE.Mesh(q.g, outline); h.userData.allyFx = true; h.castShadow = false; q.o.add(h);
      const x = new THREE.Mesh(q.g, xray); x.userData.allyFx = true; x.renderOrder = 4; x.castShadow = false; q.o.add(x);
    } else mdl.group.traverse((o) => {
      if (!o.isMesh || o.userData.allyFx) return;
      extra.push(o);
    });
    for (const o of extra) {
      const h = new THREE.Mesh(o.geometry, outline); h.scale.setScalar(1.14); h.userData.allyFx = true; h.castShadow = false; o.add(h);
      const x = new THREE.Mesh(o.geometry, xray); x.userData.allyFx = true; x.renderOrder = 4; x.castShadow = false; o.add(x);
    }
    const tagC = document.createElement('canvas'); tagC.width = 640; tagC.height = 264; // (drawn at twice its 320 x 132; 36 of them over the name: what is on it)
    const tagT = new THREE.CanvasTexture(tagC); tagT.colorSpace = THREE.SRGBColorSpace; tagT.userData.sign = 2;
    const tag = new THREE.Sprite(new THREE.SpriteMaterial({ map: tagT, transparent: true, depthTest: false, depthWrite: false })); tag.scale.set(2.0, 0.825, 1); tag.center.set(0.5, 48 / 132); tag.renderOrder = 8; G.scene.add(tag);
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.75, 0.9, 32), new THREE.MeshBasicMaterial({ color: ALLY_COL, transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    ring.rotation.x = -Math.PI / 2; G.scene.add(ring);
    let last = '', host = null, el = null;
    const draw = (hpK, down, downT, downs, ail, ups) => {
      const key = `${m.lv}|${Math.round(hpK * 40)}|${down ? (downT === Infinity ? 'x' : Math.ceil(downT)) : -1}|${downs}|${ail}|${R2.upBits(ups)}`;
      if (key === last) return; last = key;
      const g = tagC.getContext('2d'); g.setTransform(2, 0, 0, 2, 0, 0); g.clearRect(0, 0, 320, 132); g.lineJoin = 'round'; g.textBaseline = 'middle';
      // (over its name: what is done for it, then what the foes have left on it)
      const L = G.PStatus.marks(ail), n = L.length, u = ups.length, x0 = 160 - (n * 62 + u * 34) / 2;
      if (u) { g.font = TAGF(26); g.textAlign = 'left'; g.fillStyle = '#ffe9b0'; ups.forEach((q, i) => G.Icons.fillText(g, q.icon, x0 + i * 34, 18)); }
      if (n) {
        g.font = TAGF(24); g.textAlign = 'left'; g.lineWidth = 4; g.strokeStyle = 'rgba(8,7,6,.85)';
        L.forEach((q, i) => { const x = x0 + u * 34 + i * 62; g.fillStyle = q.col; G.Icons.fillText(g, q.icon, x, 18); g.strokeText(q.rm, x + 31, 19); g.fillText(q.rm, x + 31, 19); });
      }
      g.translate(0, 36);
      // (as over a friend's head: the name after a stroke of its side's colour, a thin line under it)
      const txt = (o && o.txt ? o.txt : `${d.name} Lv${m.lv}`).replace(/^\p{Extended_Pictographic}[\p{M}\p{Cf}]*\s*/u, ''); g.font = TAGF(30); { const w = g.measureText(txt).width; if (w > 290) g.font = TAGF(Math.floor(30 * 290 / w)); } // (a long name: drawn smaller, not cut off at the edge)
      const w = g.measureText(txt).width, l = (320 - w - 13) / 2; g.textAlign = 'left'; g.shadowColor = 'rgba(0,0,0,.9)'; g.shadowBlur = 5;
      g.fillStyle = down ? '#ff4a55' : o && o.col ? o.col : '#8fe0f5'; g.fillRect(l, 14, 5, 28); g.lineWidth = 4; g.strokeStyle = 'rgba(8,7,6,.8)'; g.strokeText(txt, l + 13, 29); g.shadowBlur = 0; g.fillStyle = '#f4efe4'; g.fillText(txt, l + 13, 29);
      if (down) { g.font = TAGF(23); g.textAlign = 'center'; const dt2 = downT === Infinity ? '戦闘不能' : `戦闘不能 ${Math.ceil(downT)}秒`; g.strokeText(dt2, 160, 64); g.fillStyle = '#ff7f88'; g.fillText(dt2, 160, 64); }
      else {
        g.fillStyle = 'rgba(12,11,10,.72)'; g.fillRect(64, 54, 192, 10);
        if (downs) { const lw = 188 * MERC.lock * downs; g.fillStyle = '#4a443c'; g.fillRect(254 - lw, 56, lw, 6); } // the part of the bar that this area's downs have locked away
        g.fillStyle = hpK < 0.3 ? '#f0505a' : '#f4efe4'; g.fillRect(66, 56, 188 * Math.max(0, hpK), 6);
      }
      tagT.needsUpdate = true;
    };
    return {
      update(dt, a) {
        const p = a.ent.pos, t = G.game.time;
        tag.position.set(p.x, p.y + (a.down > 0 ? mdl.tagD || 1.4 : mdl.tagY || 2.9), p.z);
        // (one standing before you: no larger on the screen than from 6 m off)
        { const k = U.clamp(tag.position.distanceTo(G.camera.position) / 6, 0.15, 1); tag.scale.set(2.0 * k, 0.825 * k, 1); }
        ring.position.set(p.x, p.y + 0.05, p.z); ring.rotation.z += dt * 1.2; ring.scale.setScalar(1 + 0.08 * Math.sin(t * 3));
        const dn = a.down > 0, inf = a.info(), ups = (!dn && inf.ups) || [], lit = ups.length > 0; if (lit !== wasUp) { wasUp = lit; ring.material.color.setHex(lit ? UP_COL : dn ? DOWN_COL : ALLY_COL); ring.material.opacity = lit ? 0.95 : 0.7; }
        if (dn !== wasDn) { wasDn = dn; for (const q of [outline, xray, ring.material]) q.color.setHex(dn ? DOWN_COL : ALLY_COL); }
        if (dn) ring.scale.setScalar(1.5 + 0.22 * Math.sin(t * 5));
        outline.opacity = 0.75 + 0.2 * Math.sin(t * 3);
        losT -= dt; if (losT <= 0) { losT = 0.2; hidden = !G.world.los(G.camera.position, p.clone().setY(p.y + 1.2)); }
        xk = U.damp(xk, hidden ? 1 : 0, 8, dt); xray.opacity = 0.32 * xk; xray.visible = xk > 0.01;
        { const ail = inf.ail | 0; draw(a.hp / Math.max(1, inf.maxHp), dn, a.down, inf.downs, ail, ups); if (ail) ailFx(p, ail, dt); }
        // off-screen pointer
        if (!host) { host = document.getElementById('ally-markers'); if (!host) { host = document.createElement('div'); host.id = 'ally-markers'; G.ui.el.hud.appendChild(host); } el = document.createElement('div'); el.className = 'am'; host.appendChild(el); }
        const v = _tv.set(p.x, p.y + 1.6, p.z).project(G.camera), Wd = window.innerWidth, Hd = window.innerHeight;
        let x = (v.x * 0.5 + 0.5) * Wd, y = (-v.y * 0.5 + 0.5) * Hd; const behind = v.z > 1;
        const off = behind || x < 30 || x > Wd - 30 || y < 60 || y > Hd - 60;
        if (!off) { el.style.display = 'none'; return; }
        if (behind) { x = Wd - x; y = Hd - 80; }
        el.style.display = ''; { const c = G.ui.markClamp ? G.ui.markClamp(x, y, 26, 20, null, el) : [U.clamp(x, 40, Wd - 40), U.clamp(y, 70, Hd - 70)]; el.style.transform = `translate(${c[0]}px, ${c[1]}px)`; } // (a mark at the screen's edge stays clear of the HUD's columns and band: ui.js UI.markClamp)
        el.classList.toggle('down', dn);
        const html = `<span>${d.icon}</span><b>${dn ? '戦闘不能' : Math.round(Math.hypot(P.pos.x - p.x, P.pos.z - p.z)) + 'm'}</b>`;
        if (el._h !== html) { el.innerHTML = html; el._h = html; }
      },
      dispose() { G.scene.remove(tag); G.scene.remove(ring); tagT.dispose(); if (el) el.remove(); },
    };
  }
  R2.allyFx = allyFx;
  // the guardian's gate falls shut behind you (and the last field's entrance ledge is sealed): a mercenary left on the far side is brought in next to you
  R2.mercFetch = function (a) {
    const w = G.world; if (!a || !w || GM.stage !== 'boss' || !GM.bossEngaged || P.dead) return;
    const lim = w.ledgeZ ? w.ledgeZ - 1 : w.arenaD ? w.arenaD - 2 : Infinity, e = a.ent;
    const sky = G.bosses.terrain && G.bosses.terrain.stage; // the last guardian's sky stage: brought up with you
    if (sky ? Math.abs(e.pos.y - P.pos.y) < 6 || !P.grounded : e.pos.z < lim) return;
    e.pos.set(P.pos.x + 1.5, P.pos.y, P.pos.z - 1.5);
    const gy = w.groundAt(V(e.pos.x, P.pos.y + 0.8, e.pos.z), 0.2, 12);
    if (gy > -Infinity) e.pos.y = gy; else e.pos.set(P.pos.x, P.pos.y, P.pos.z);
    G.fx.smoke(e.pos, 6, 1, 0x8080a0, 1, 1);
  };
  // ---- whom a mercenary goes for ----
  // Any foe that can be hurt, on every ground: the great foes of an elite hunt and the guardians too (each of their bodies and what they
  // set up is in the list by itself, bosses.js part). Not: what cannot be hurt just now (a ward up, a shell shut, a body only for show),
  // what is hidden, a practice target, the one a bout is fought against
  R2.mercFoe = function (e) {
    if (!e.alive || e.dying || e.ally || e.burrowed || e.untargetable || e.unseen || e.rival || e.isTarget || e.lobbyDummy) return false;
    return !(e.multiPart && (e.invuln || (e.isInvuln && e.isInvuln({})) || (G.bosses.held && G.bosses.held(e))));
  };
  // how far a foe is from one standing at p: to its skin, not its middle. A great one is as wide as its bodies (hitW: balls, each where it
  // is now): the nearest of them that an arm can come at from the ground, HAND at most over the feet. { gap, x, z: the middle of that body,
  // h: it, up: none of them is that low }
  const HAND = 2.4;
  R2.mercSpan = function (e, p, out) {
    out = out || {}; out.h = null; out.up = false;
    if (!(e.multiPart && e.hitW && e.hitW.length)) { out.x = e.pos.x; out.z = e.pos.z; out.gap = Math.hypot(e.pos.x - p.x, e.pos.z - p.z) - (e.radius || 0.5); return out; }
    let best = Infinity, far = Infinity, fh = null;
    for (const h of e.hitW) {
      const l = Math.hypot(h.w.x - p.x, h.w.z - p.z), dy = Math.abs(h.w.y - U.clamp(h.w.y, p.y + 0.2, p.y + HAND));
      if (l - h.r < far) { far = l - h.r; fh = h; }
      if (dy >= h.r) continue;
      const g = l - Math.sqrt(h.r * h.r - dy * dy); if (g < best) { best = g; out.h = h; }
    }
    out.up = !out.h; if (out.up) { out.h = fh; best = far; }
    out.gap = best; out.x = out.h.w.x; out.z = out.h.w.z; return out;
  };
  // What a save has of the one at your side (midsave.js, and what is kept of a player in a shared game): { a: the area, k: its kind, h: its
  // HP as a share of the whole (its level and the depth say how much that is), d: the seconds till it is up again, -1 not in this area }.
  // Put back (mercBack), the next one to come up takes it, of the same kind and in the same area - an area's start and one just hired
  // are whole, as ever
  let back = null;
  R2.mercBack = (o) => { back = o || null; };
  R2.mercKeep = function () {
    const m = GM.run && GM.run.merc, a = R2.mercAlly; if (!m || m.left <= 0) return undefined;
    if (!a || a.dead) return back && back.a === GM.area && back.k === m.type ? back : undefined; // (not up yet: still owed)
    return { a: GM.area, k: m.type, h: Math.round(a.hp / Math.max(1, R2.mercStats(m).full) * 1000) / 1000, d: a.down === Infinity ? -1 : Math.round(Math.max(0, a.down) * 10) / 10 };
  };
  // spawned at the start of each area while the contract lasts
  R2.spawnMerc = function () {
    const m = R2.mercFit(GM.run.merc); if (!m || m.left <= 0 || !G.world) return;
    const was = back && back.a === GM.area && back.k === m.type ? back : null; back = null;
    if (R2.mercAlly) { R2.mercAlly.dead = true; R2.mercAlly = null; }
    const d = MERCS[m.type], MF = G.MercFigs, HIT = MF.HIT[m.type], mdl = MF.model(m.type), fig = mdl.fig;
    const pos = P.pos.clone().add(V(1.5, 0, 1.5));
    // (begun in the lift chamber, arrival.js: a step ahead of you to the side with room, clear of its walls)
    { const A = G.Arrival, r = A && A.inside(P.pos) ? A.room() : null; if (r) pos.set(P.pos.x + (P.pos.x > r.cx + 0.6 ? -1.5 : 1.5), P.pos.y, Math.max(r.zi + 0.8, P.pos.z - 0.8)); }
    mdl.group.position.copy(pos); G.scene.add(mdl.group);
    const ent = { pos: pos.clone(), vel: V(), yaw: 0, radius: 0.5, height: 2, cd: 0, blows: 0, shots: 0, tends: 0, flinches: 0, aim: V(), to: null }; // (blows begun, landed, tendings, blows it reeled under: counted for the others' screens, team.js)
    // the down penalty lasts for one area only: a new area starts with a clean slate
    if (m.dArea !== GM.area) { m.dArea = GM.area; m.downs = 0; delete m.lies; }
    const ups = new Map(); // what is done for it now: name -> { t: seconds left, m: { dmg, fireRate, moveSpeed }, on: no end told (a ground it stands on) }
    const upBy = (k) => { let v = 0; for (const u of ups.values()) if (u.m && u.m[k]) v += u.m[k]; return v; };
    const guarded = () => (P.temps.has('ult_bastion') && !P.dead && P.pos.distanceTo(ent.pos) < 8) || !!(G.Classes && G.Classes.allyGuard(ent.pos)); // 不屈の城塞, yours or a team-mate's
    let osh = 0;
    const dmg = () => R2.mercStats(m).dmg * (1 + upBy('dmg'));
    const maxHp = () => R2.mercStats(m).cap; // the HP that is not locked by this area's downs
    const eyeP = () => V(ent.pos.x, ent.pos.y + 1.5, ent.pos.z);
    let healT = d.healCd || 0, mending = false;
    G.fx.smoke(pos, 8, 1, 0x8080a0, 1, 1);
    // ---- its foe, and the way there ----
    const dirv = { x: 0, z: 0 }, S = {}, skip = new Map();
    const layered = () => G.world.navLayers > 1; // (the stacked-storey fields)
    const here = () => { const w = G.world, i = w.navIdx(ent.pos.x, ent.pos.z, ent.pos.y); return i >= 0 && w.ndistM ? (w.nb[i] ? 0 : w.ndistM[i]) : Infinity; }; // steps left to the goal along the walkable route
    let tgt = null, seekT = 0, fT = 0, fGoal = null, lostT = 0, farT = 0, aimT = 0, seen = null, openT = 0, isOpen = false, openTo = null, way = false;
    const BIG = 60; // (a great foe is seen from as far as this, any other from 40 m - 36 where storeys lie over storeys)
    function pickTarget() {
      let best = null, bs = Infinity; const lay = layered();
      for (const e of G.enemies.list) {
        if (!R2.mercFoe(e) || (skip.get(e) || 0) > G.game.time) continue;
        const off = Math.hypot(e.pos.x - P.pos.x, e.pos.z - P.pos.z); let sc;
        if (e.multiPart) {
          R2.mercSpan(e, ent.pos, S); if (S.gap > BIG || off > BIG) continue;
          // (one in the air is left to those who shoot, as long as there is another)
          const lo = S.h.w.y - S.h.r - ent.pos.y; sc = Math.max(0, S.gap) + (S.up && !d.ranged ? 30 : 0) + (off > 28 ? 40 : 0) + (lay && S.up && lo > 6 ? 20 : 0);
        } else if (lay) {
          const dy = Math.abs(e.pos.y - ent.pos.y), dd = Math.hypot(e.pos.x - ent.pos.x, e.pos.z - ent.pos.z); if (dd > 36) continue;
          sc = dd + (dy > 3 ? 20 + dy * 2 : 0) + (off > 28 ? 40 : 0); // enemies on another storey and ones far from you come last
        } else { sc = (e.centerRef || e.pos).distanceTo(ent.pos); if (sc > 40) continue; }
        if (sc < bs) { bs = sc; best = e; }
      }
      return best;
    }
    // the point of a foe that one who shoots can see from where it stands (of a great one the nearest body in sight), or null
    function sight(e) {
      const w = G.world, a = eyeP();
      if (!(e.multiPart && e.hitW && e.hitW.length)) { const c = e.centerPos(); return w.los(a, c) ? { h: null } : null; }
      const L = e.hitW.map((h) => [h.w.distanceTo(a) - h.r, h]).sort((x, y) => x[0] - y[0]);
      for (let i = 0; i < L.length && i < 6; i++) if (w.los(a, L[i][1].w)) return { h: L[i][1] };
      return null;
    }
    // near enough to strike e (more: a little further, for a blow already begun)
    function reaches(e, more) {
      const w = G.world, q = R2.mercSpan(e, ent.pos, S), r = d.range + (more || 0);
      if (e.multiPart) return !q.up || d.ranged ? q.gap <= r : false;
      const l = q.gap + (e.radius || 0.5);
      if (!layered()) return l <= e.radius + r;
      return d.ranged ? l < r : l < e.radius + r && Math.abs(e.pos.y - ent.pos.y) < 2.5 && !w.barsBetween(ent.pos, e.pos);
    }
    // may it walk straight to (x, z), up to `stop` short of it? The floor goes on, step by step, and nothing stands on it
    function straight(x, z, stop) {
      const w = G.world, dx = x - ent.pos.x, dz = z - ent.pos.z, l = Math.hypot(dx, dz), n = Math.ceil((l - stop) / 0.8); let y = ent.pos.y;
      if (!w.nf) return true;
      for (let i = 1; i <= n; i++) { const k = Math.min(1, i * 0.8 / l), j = w.navIdx(ent.pos.x + dx * k, ent.pos.z + dz * k, y); if (j < 0 || w.nb[j] || !(Math.abs(w.nf[j] - y) < 0.95)) return false; y = w.nf[j]; }
      return !w.barsBetween(ent.pos, V(x, y, z));
    }
    const mayStep = (x, z) => (layered() ? G.world.walkerSafe(ent.pos, x, z) : G.world.edgeSafe(ent.pos, x, z)); // never over the lava, off a slab's edge or into the void
    // how much of its speed is left: slowed as you would be; under a shock it cannot run (run: false for a mere step)
    const pace = (run) => (1 + upBy('moveSpeed')) * (ally.st.slow > 0 ? C.slowK(ally.st) : 1) * (run !== false && ally.st.shock > 0 ? G.MOVE_BASE.walk / G.MOVE_BASE.sprint : 1);
    // ---- what the foes leave on the floor (fire, acid, webs) ----
    // It steps out of one it stands in and goes round one in its way, but for MIND seconds in all (given back at half the rate while none
    // is in its way): then, or with nowhere to step to, it goes on as if they were not there for BEAR seconds. It neither stands about at
    // the edge of one nor runs in and out of it
    const MIND = 2.5, BEAR = 4, TURNS = [0.5, 0.9, 1.3, 1.7, 2.1], fields = [];
    let fieldT = 0, minded = 0, bearT = 0, minding = false, clear = null, clearT = 0, side = 0, sideT = 0;
    const inField = (x, z, m) => { for (const f of fields) if (Math.hypot(x - f.pos.x, z - f.pos.z) < f.r + m) return true; return false; };
    function lookDown(dt, held) {
      if (minding) minded += dt; else minded = Math.max(0, minded - dt * 0.5);
      minding = false; bearT -= dt; sideT -= dt; if (sideT <= 0) side = 0;
      if (minded > MIND) { minded = 0; bearT = BEAR; fields.length = 0; }
      fieldT -= dt; if (fieldT > 0) return; fieldT = 0.2; fields.length = 0;
      if (held || bearT > 0) return;
      for (const z of C.zones) if (z.enemy && (z.dps > 0 || z.kind === 'web') && z.dur - z.t > 0.4 && Math.abs(z.pos.y - ent.pos.y) < 2 && Math.hypot(z.pos.x - ent.pos.x, z.pos.z - ent.pos.z) < z.r + 5) fields.push(z);
    }
    // the nearest spot clear of them all, a few steps off at most, that it can walk straight to (of two as near, the one nearer its foe, or you)
    function clearSpot() {
      const L = [], to = tgt ? tgt.pos : P.pos;
      for (let i = 0; i < 12; i++) {
        const a = i * Math.PI / 6, sx = Math.sin(a), sz = Math.cos(a);
        for (let r = 0.8; r < 5.8; r += 0.8) { const x = ent.pos.x + sx * r, z = ent.pos.z + sz * r; if (!inField(x, z, 0.45)) { L.push({ x, z, s: r + 0.25 * Math.hypot(to.x - x, to.z - z) }); break; } }
      }
      L.sort((a, b) => a.s - b.s);
      return L.find((q) => straight(q.x, q.z, 0)) || null;
    }
    // Returns whether it is on its way out of one
    function stepOut(dt) {
      if (!fields.length) { clear = null; return false; }
      clearT -= dt;
      if (clear && (inField(clear.x, clear.z, 0.3) || Math.hypot(clear.x - ent.pos.x, clear.z - ent.pos.z) < 0.3)) clear = null;
      if (!clear) {
        if (clearT > 0 || !inField(ent.pos.x, ent.pos.z, 0)) return false;
        clearT = 0.4; clear = clearSpot();
        if (!clear) { bearT = BEAR; fields.length = 0; return false; }
      }
      const dx = clear.x - ent.pos.x, dz = clear.z - ent.pos.z, l = Math.hypot(dx, dz) || 1, s = 6 * pace(); dirv.x = dx / l; dirv.z = dz / l;
      if (!mayStep(ent.pos.x + dirv.x * (s * dt + 0.3), ent.pos.z + dirv.z * (s * dt + 0.3))) { clear = null; minding = true; return false; }
      G.enemies.groundMove(ent, dirv.x, dirv.z, Math.min(s, l / Math.max(dt, 1e-3)), dt); turn(Math.atan2(dirv.x, dirv.z), dt);
      return (minding = true);
    }
    // a step the way dirv says, or round what lies in it (dirv: then the way it went). Returns whether it took one; if not, it waits at the edge
    function walk(speed, dt) {
      if (fields.length && !inField(ent.pos.x, ent.pos.z, 0)) {
        const x = dirv.x, z = dirv.z, bad = (a, b) => inField(ent.pos.x + a * 0.7, ent.pos.z + b * 0.7, 0.25);
        if (bad(x, z)) {
          minding = true; let on = false;
          const w = G.world, shut = (a, b) => { const j = w.nb ? w.navIdx(ent.pos.x + a * 0.7, ent.pos.z + b * 0.7, ent.pos.y) : 0; return j < 0 || (w.nb && w.nb[j]); }; // (a wall there, or lava)
          const go = (a) => { const c = Math.cos(a), s = Math.sin(a), nx = x * c + z * s, nz = z * c - x * s; if (bad(nx, nz) || shut(nx, nz) || !mayStep(ent.pos.x + nx * (speed * dt + 0.5), ent.pos.z + nz * (speed * dt + 0.5))) return false; dirv.x = nx; dirv.z = nz; side = Math.sign(a); sideT = 0.8; return true; };
          for (const k of side ? [side, -side] : [0]) { for (const a of TURNS) if (k ? go(a * k) : go(a) || go(-a)) { on = true; break; } if (on) break; } // (the side it began on, as long as it can)
          if (!on) return false;
        }
      }
      G.enemies.groundMove(ent, dirv.x, dirv.z, speed * pace(), dt);
      return true;
    }
    function stepAlong(dt, speed) {
      const w = G.world;
      if (!(w.flowDir(ent.pos.x, ent.pos.z, dirv, ent.pos.y, w.ndistM) || w.blockedDir(ent.pos.x, ent.pos.z, ent.pos.y, dirv, w.ndistM)) || !mayStep(ent.pos.x + dirv.x * (speed * dt + 0.5), ent.pos.z + dirv.z * (speed * dt + 0.5))) return false;
      return walk(speed, dt);
    }
    // a step towards (x, y, z): straight at it while the way is open, else round by the walking field. Returns whether it got on; 'no': no way there
    function goTo(who, x, y, z, stop, speed, dt) {
      const w = G.world, lay = layered(), ox = ent.pos.x, oz = ent.pos.z;
      openT -= dt; if (openT <= 0 || openTo !== who) { openT = 0.25; openTo = who; isOpen = !lay && straight(x, z, stop); }
      let on = false;
      if (isOpen) {
        const dx = x - ox, dz = z - oz, l = Math.hypot(dx, dz) || 1; dirv.x = dx / l; dirv.z = dz / l;
        if (mayStep(ox + dirv.x * (speed * dt + 0.3), oz + dirv.z * (speed * dt + 0.3))) { if (!walk(speed, dt)) return false; on = true; } else isOpen = false;
      }
      if (!on) {
        fT -= dt;
        if (fT <= 0 || fGoal !== who) { fT = lay ? 0.35 : 0.5; fGoal = who; way = w.walkField(x, z, y, ent.pos.x, ent.pos.z, ent.pos.y); if (!way && lay) { fGoal = null; return 'no'; } }
        if (way) on = stepAlong(dt, speed);
        else { // (no floor leads there - one in the air over a pit: straight at it, as far as the ground goes)
          const dx = x - ox, dz = z - oz, l = Math.hypot(dx, dz) || 1; dirv.x = dx / l; dirv.z = dz / l;
          if (mayStep(ox + dirv.x * (speed * dt + 0.5), oz + dirv.z * (speed * dt + 0.5))) on = walk(speed, dt);
        }
      }
      return on && Math.hypot(ent.pos.x - ox, ent.pos.z - oz) > speed * pace() * dt * 0.25;
    }
    // a frame of fighting and following. Returns whether it walks
    function act(dt, held) {
      const w = G.world, lay = layered(); let moving = false;
      seekT -= dt; aimT -= dt;
      if (held) tgt = null;
      else if (!blow && (!tgt || !R2.mercFoe(tgt) || seekT <= 0)) { seekT = 0.5; const t = pickTarget(); if (t !== tgt) { tgt = t; aimT = 0; lostT = 0; } }
      if (!blow && stepOut(dt)) return true;
      if (tgt) {
        const e = tgt, q = R2.mercSpan(e, ent.pos, S), gap = q.gap, up = q.up, qx = q.x, qz = q.z, big = !!e.multiPart, near = reaches(e);
        turn(Math.atan2(qx - ent.pos.x, qz - ent.pos.z), dt);
        if (d.ranged && aimT <= 0) { aimT = 0.15; seen = near ? sight(e) : null; }
        ent.aim.copy(d.ranged && seen && seen.h ? seen.h.w : big ? q.h.w : e.centerPos());
        if (near && (!d.ranged || seen)) { lostT = 0; begin(e); }
        else if (!blow) {
          // (a great one up in the air, and nobody else to go for: under it, and wait for it to come down)
          if (up && !d.ranged && gap < 3) return false;
          const r = goTo(e, qx, big ? q.h.w.y : e.pos.y, qz, big ? Math.max(1, Math.hypot(qx - ent.pos.x, qz - ent.pos.z) - gap) : 0.8, 6, dt);
          // unreachable, or a long way round (another storey): it lets this one be for a while
          if (r === 'no' || (!isOpen && way && here() > (big ? 110 : 75))) { skip.set(e, G.game.time + 4); tgt = null; seekT = 0.2; return false; }
          moving = r; if (moving) { turn(Math.atan2(dirv.x, dirv.z), dt); lostT = 0; } else if ((lostT += dt) > 2) { skip.set(e, G.game.time + 3); tgt = null; seekT = 0.2; lostT = 0; }
        }
        // (nor does it stand inside a great one that has come over it)
        if (big && !up && gap < 0.25 && !moving) { const dx = ent.pos.x - qx, dz = ent.pos.z - qz, l = Math.hypot(dx, dz) || 1; if (mayStep(ent.pos.x + dx / l * 0.5, ent.pos.z + dz / l * 0.5)) { G.enemies.groundMove(ent, dx / l, dz / l, 3 * pace(false), dt); moving = true; } }
        return moving;
      }
      // nobody to fight: stay with you
      const dx = P.pos.x - ent.pos.x, dz = P.pos.z - ent.pos.z, l = Math.hypot(dx, dz), dy = Math.abs(P.pos.y - ent.pos.y);
      if (l > 4 || (lay && dy > 3)) {
        const r = goTo('p', P.pos.x, P.pos.y, P.pos.z, 2, 7, dt); moving = r === true;
        if (lay) farT = here() > 75 ? farT + dt : 0; // (a long way round, the stairs of three storeys: after a moment it simply catches up)
        if (!moving && l > 6) lostT += dt; else if (moving) lostT = Math.max(0, lostT - dt);
        if (moving) turn(Math.atan2(dirv.x, dirv.z), dt);
      }
      if (w.updraft && !P.grounded) return moving; // (you are in the wind under the whirlwind's ground: it waits till you stand)
      if (lay ? l > 40 || lostT > 4 || farT > 2.5 || (dy > 12 && l < 14 && lostT > 1.5) : l > 30 || lostT > 4) { // cut off from you: catch up
        lostT = 0; farT = 0; ent.pos.set(P.pos.x + 1.5, P.pos.y, P.pos.z + 1.5); const gy = w.groundAt(V(ent.pos.x, P.pos.y + 0.8, ent.pos.z), 0.2, 12); ent.pos.y = gy > -Infinity ? gy : P.pos.y; if (w.updraft && !(gy > -Infinity)) ent.pos.copy(P.pos);
        G.fx.smoke(ent.pos, 6, 1, 0x8080a0, 1, 1);
      }
      return moving;
    }
    const turn = (yaw, dt) => { ent.yaw += U.wrapAngle(yaw - ent.yaw) * Math.min(1, dt * 12); };
    // ---- its blows ----
    // The arms set off HIT seconds ahead of the moment the last blow's interval runs out, so that this one lands just then: the time from
    // blow to blow is d.cd, as it always was. A foe that falls meanwhile: another within reach takes it, or nothing is spent
    let blow = null; // the one under way: { e, t: seconds till it lands }
    function begin(e) {
      if (blow || ent.cd > HIT) return;
      blow = { e, t: ent.cd > HIT * 0.75 ? ent.cd : HIT, n: true }; ent.blows++; fig.blow(HIT - blow.t);
    }
    function land(dt) {
      if (!blow) return; if (blow.n) { blow.n = false; return; } blow.t -= dt;
      if (!d.ranged && !blow.s && blow.t < 0.08) { blow.s = true; G.sfx.melee(R2.mercFoe(blow.e) && reaches(blow.e, 1)); } // (the knock of it comes 0.08 s after its swing: audio.js)
      if (blow.t > 0) return;
      let e = blow.e; blow = null; const can = (x) => R2.mercFoe(x) && reaches(x, 1) && (!d.ranged || sight(x));
      if (!can(e)) { e = null; let bs = Infinity; for (const x of G.enemies.list) if (R2.mercFoe(x)) { const g = R2.mercSpan(x, ent.pos, S).gap; if (g < bs && g < d.range + 1 && can(x)) { bs = g; e = x; } } }
      if (!e) { fig.cut(); return; }
      ent.cd = d.cd / (1 + upBy('fireRate')); strike(e);
    }
    // one blow, per type (melee: sword / shield; arrow: bow; a discharge with a splash: mage; a pistol shot: medic)
    function strike(e) {
      const s = d.ranged && sight(e), q = R2.mercSpan(e, ent.pos, S), h = d.ranged ? s && s.h : q.h && e.multiPart ? q.h : null, to = h ? h.w.clone() : e.centerPos();
      if (h && !d.ranged) { const n = V(ent.pos.x, ent.pos.y + 1.3, ent.pos.z).sub(to); to.addScaledVector(n, Math.min(1, h.r * 0.85 / (n.length() || 1))); }
      let from = fig.tip(V()); if (d.ranged && !(G.world.los(eyeP(), from) && G.world.los(from, to))) from = eyeP(); // (the tip through a wall it stands close to: from where it looks)
      const o = { r: d.splash || 0 }; if (d.splash) o.floor = G.world.groundAt(V(to.x, to.y + 0.3, to.z), 0.2, 14);
      ent.aim.copy(to); ent.to = to; ent.shots++;
      if (m.type === 'bow') { const dir = to.clone().sub(from).normalize(); C.spawnProjectile({ kind: 'arrow', pos: from, vel: dir.multiplyScalar(60), grav: 2, owner: 'player', dmg: dmg(), radius: 0.12, info: { src: 'ally', upped: true, noMarker: true } }); MF.shot('bow', from, to); return; }
      MF.shot(m.type, from, to, o);
      C.damageEnemy(e, dmg(), { src: 'ally', upped: true, noMarker: true, pos: to });
      const c = h ? to : e.pos; // (round the place it lands: of a great one, the body struck)
      if (d.splash) for (const x of G.enemies.list) if (x !== e && x.alive && !x.ally && !x.rival && Math.hypot(x.pos.x - c.x, x.pos.z - c.z) < d.splash && Math.abs(x.pos.y - (h ? e.pos.y : c.y)) < 3) C.damageEnemy(x, dmg() * 0.5, { src: 'ally', upped: true, noMarker: true, pos: x.centerPos() });
    }
    // the lift chamber's doorway: its veil stops whatever walks but you, so once you are out it comes out after you - to the middle of
    // the doorway, then straight through to just outside the gate
    function comeOut(dt) {
      const A = G.Arrival, r = A && A.inside(ent.pos) && !A.inside(P.pos) ? A.room() : null; if (!r) return false;
      const wide = Math.abs(ent.pos.x - r.cx) > A.GW - 0.9 && ent.pos.z > r.zF, tx = wide ? r.cx : ent.pos.x, tz = wide ? ent.pos.z : r.out.z;
      const dx = tx - ent.pos.x, dz = tz - ent.pos.z, l = Math.hypot(dx, dz) || 1, s = Math.min(l, 7 * pace() * dt);
      ent.pos.x += (dx / l) * s; ent.pos.z += (dz / l) * s; turn(Math.atan2(dx, dz), dt);
      return true;
    }
    // what burning and poison take from it, every 0.5 s (combat.js C.wearStatus: your own rule). jolt: the current of a grip still going
    // through it - { dmg, n: how many more, c: every c seconds, t }
    const tick = (kind, v) => ally.hurt(v, null, true);
    let jolt = null;
    const ally = R2.mercAlly = C.addAlly({
      t: 1e9, ent, mdl, hp: m.lies ? 0 : was ? U.clamp(R2.mercStats(m).full * (+was.h || 0), 1, Math.max(1, maxHp())) : maxHp(), down: (m.downs || 0) >= MERC.downMax ? Infinity : m.lies ? (was && was.d > 0 ? Math.min(MERC.downT, was.d) : MERC.downT) : 0, lastHurt: -10, // (down, for a while or for good in this area: a run gone on with finds them so)
      st: {}, // (what the foes' blows have left on it, as your own P.st)
      taunt: d.taunt || 0,
      get foe() { return tgt; },
      info() { const s = R2.mercStats(m); return { merc: true, icon: d.icon, name: d.name, lv: m.lv, hp: this.hp, maxHp: s.full, cap: s.cap, downs: s.downs, down: this.down, left: m.left, xp: m.xp || 0, need: mercNeed(m.lv), ail: G.PStatus.pack(this.st), ups: this.upsNow() }; },
      upsNow() { const L = this.down > 0 ? [] : UPS.filter((k) => (k === 'bast' ? guarded() : ups.has(k))); return L.map((k) => { const u = ups.get(k); return { k, icon: R2.upIcon(k), s: u && !u.on ? Math.ceil(u.t) : 0 }; }); },
      // something done for it: mods for t seconds (the same again: the longer and the stronger of the two)
      up(k, t, mods, on) { if (this.down > 0) return; const u = ups.get(k); if (!u) ups.set(k, { t, m: mods || null, on: !!on }); else { u.t = Math.max(u.t, t); if (mods) for (const q in mods) u.m[q] = Math.max(u.m[q] || 0, mods[q]); } },
      mend(hp, k) { if (this.down <= 0) this.hp = Math.min(maxHp(), this.hp + (hp || 0) + (k || 0) * R2.mercStats(m).full); },
      cleanse() { this.st = {}; jolt = null; },
      cover(v, t, k) { if (this.down <= 0) { osh = Math.max(osh, v); this.up(k || 'dawn', t, null); } }, // (k: whose it is, 朝日's or 守護's)
      // (those that are only down for a while; one out for this area stays out)
      raise(u) { if (this.down > 0 && this.down !== Infinity) { this.down = 1e-4; this.rose = u || null; } }, // (u: [s, mods], what 奇跡 gives it as it gets up)
      targetable() { return this.down <= 0 && !(G.Arrival && G.Arrival.mine()); }, // (waits with you in the lift chamber: arrival.js)
      // elem: the blow's element, which leaves on it what it leaves on you; soft: a burn's, a poison's, a field's tick - it does not reel under it
      hurt(v, elem, soft) {
        if (this.down > 0) return;
        if (d.reduce) v *= 1 - d.reduce;
        if (guarded()) v *= 0.75;
        if (osh > 0) { const q = Math.min(osh, v); osh -= q; v -= q; if (osh <= 0) { ups.delete('dawn'); ups.delete('guard'); } if (v <= 0) { G.fx.sparks(ent.pos.clone().add(V(0, 1.2, 0)), null, 3, 0xffe0a0, 2); return; } }
        if (!soft && v > this.hp * 0.02) { ent.flinches++; fig.flinch(); }
        this.hp -= v; this.lastHurt = G.game.time; if (!soft) G.fx.sparks(ent.pos.clone().add(V(0, 1.2, 0)), null, 4, 0xff3030, 2);
        if (this.hp > 0) { if (elem && v > 0) C.layStatus(this.st, elem, 1, ''); } else {
          this.hp = 0; this.st = {}; ups.clear(); osh = 0; jolt = null; blow = null; m.downs = (m.downs || 0) + 1; m.lies = 1; G.fx.dust(ent.pos.clone().setY(ent.pos.y + 0.1), V(0, 1, 0), 0x6a645a, 5);
          if (m.downs >= MERC.downMax) { this.down = Infinity; G.ui.toast(`${d.icon} ${d.name}が戦闘不能 — このエリアでは復帰しない`, 'bad'); }
          else { this.down = MERC.downT; G.ui.toast(`${d.icon} ${d.name}が戦闘不能（${MERC.downT}秒後に復帰・最大HP ${Math.round(100 - MERC.lock * 100 * m.downs)}%）`, 'bad'); }
          G.sfx.mercDown();
        }
      },
      // what a foe's move lays by hand, not by its blow's element: 'slow' / 'shock', for a seconds; 'jolt', a damage every c seconds for b
      lay(kind, a, b, c) {
        if (this.down > 0 || !(a > 0)) return;
        if (kind === 'jolt') { if (b > 0 && c > 0) jolt = { dmg: a, n: Math.round(b / c), c, t: 0 }; } else if (kind === 'slow' || kind === 'shock') this.st[kind] = Math.max(this.st[kind] || 0, a);
      },
      update(dt) {
        // stay on the floor: fall when standing on nothing (after a teleport / a ledge / a lowered floor), also while idle or downed
        { const gy = G.world.groundAt(_tv.set(ent.pos.x, ent.pos.y + 0.8, ent.pos.z), 0.2, 10); const K = G.gravK(); ent.falls = true; const up = gy > -Infinity && ent.pos.y > gy + 0.05; this.fallV = up && K !== 1 ? Math.min(24, (this.fallV || 0) + 22 * K * dt) : 0; if (gy > -Infinity) ent.pos.y = up ? Math.max(gy, ent.pos.y - (K !== 1 ? this.fallV : 24) * dt) : gy; }
        // downed: lies still for a fixed 10 s and gets back up with half of the (locked-down) maximum; the 4th down lasts the whole area
        if (this.down > 0) {
          this.down -= dt;
          fig.step(dt, { pos: ent.pos, yaw: ent.yaw, dn: Math.max(0, Math.min(99, this.down)) });
          if (this.down <= 0) { delete m.lies; this.hp = maxHp() * 0.5; G.ui.toastSmall(`${d.icon} ${d.name}が復帰した`); G.sfx.mercUp(); const u = this.rose; this.rose = null; if (u) this.up('miracle', u[0], u[1]); }
          return;
        }
        for (const [k, u] of ups) if ((u.t -= dt) <= 0) { ups.delete(k); if (k === 'dawn') osh = 0; }
        C.wearStatus(this.st, dt, dt, 1, 1, tick);
        if (jolt) { jolt.t += dt; while (jolt && jolt.t >= jolt.c - 1e-6) { const j = jolt; j.t -= j.c; if (--j.n <= 0) jolt = null; this.hurt(j.dmg, 'shock', true); } }
        if (this.down > 0) return; // (that was the end of it)
        if (this.hp > maxHp()) this.hp = maxHp();
        if (G.game.time - this.lastHurt > 5) this.hp = Math.min(maxHp(), this.hp + maxHp() * 0.04 * dt);
        // the medic: a slice of your max HP every few seconds while you are hurt (the bandage is taken out a moment before). Your teammates'
        // likewise, those as near and as hurt (R2.mendHook, filled where there are any)
        if (d.heal) {
          healT -= dt;
          const H = R2.mendHook, mine = healT <= 0.55 && !P.dead && P.hp < P.stats.maxHp * 0.9 && Math.hypot(P.pos.x - ent.pos.x, P.pos.z - ent.pos.z) < R2.MEND_R, need = mine || (healT <= 0.55 && !!H && H.any(ent.pos));
          if (need && !mending && !blow) { mending = true; ent.tends++; fig.tend(); }
          if (healT <= 0) {
            healT = d.healCd; mending = false;
            if (mine) { C.heal(P.stats.maxHp * R2.mercStats(m).healPct, true); MF.mend(P.chestPos()); G.ui.feed(`➕ ${d.name}の回復を受けた`); }
            if (need && H) H.give(ent.pos);
          }
        }
        ent.cd -= dt;
        const held = !!(G.Arrival && G.Arrival.mine()); // (you in the lift chamber: it stays by you, arrival.js)
        // the gates of the cells: a shut one in the way is simply opened
        if (!held && layered()) for (const dr of G.Strata.doors) if (dr.state === 'closed' && Math.abs(ent.pos.y - dr.y) < 2 && Math.abs(ent.pos.x - dr.plane) < 1.7 && ent.pos.z > dr.lo - 0.8 && ent.pos.z < dr.hi + 0.8) G.Strata.openDoor(dr);
        lookDown(dt, held);
        const moving = comeOut(dt) || act(dt, held);
        if (!tgt && !moving && GM.areaCleared) fig.rest(0.6); // (it is over: at ease)
        fig.step(dt, { pos: ent.pos, yaw: ent.yaw, foe: tgt || blow ? ent.aim : null, run: moving });
        land(dt);
      },
      remove() { G.scene.remove(mdl.group); fig.dispose(); },
    });
    const fx = allyFx(mdl, d, m);
    const u0 = ally.update, r0 = ally.remove;
    ally.update = function (dt) { u0.call(this, dt); R2.mercFetch(this); fx.update(dt, this); };
    ally.remove = function () { r0.call(this); fx.dispose(); };
    return ally;
  };

  // the altar's skill sub-menu: Lv+1 for coins, 1.5x the forge price per skill, rising with every offering made here
  R2.skillOffering = function (back) {
    const k = Math.pow(1.5, R2.offerN || 0), list = GM.tomeTargets();
    const out = list.map((x) => {
      const cost = Math.round(GM.price(1500 * Math.pow(1.25, x.lv)) * k / 10) * 10;
      const d = x.pile ? { icon: '🔨', name: 'パイルドライバー', key: G.input.keyName('crouch') } : { icon: x.s.def.icon, name: x.s.def.name, key: G.input.skillKey(x.i) };
      return { icon: d.icon, label: `[${d.key}]${!x.pile && x.s.def.ult ? ' アルティメット' : ''} ${d.name} Lv${x.lv + 1} → Lv${x.lv + 2}（${fmt(cost)}🪙）`, disabled: coins() < cost, onPick: () => {
        pay(cost); R2.offerN = (R2.offerN || 0) + 1; G.fx.ring(P.pos.clone(), 3, 0xffd070, 0.6); G.sfx.bell();
        if (x.pile) P.pileTome = (P.pileTome || 0) + 1; else { x.s.lv = x.lv + 1; x.s.maxCd = G.abilities.cdOf(x.s); }
        G.ui.toast(`📘 ${d.name} Lv${x.lv + 2}`, 'good');
        GM._keepModal = true; setTimeout(back, 0);
      } };
    });
    // (worded so that the button at the foot, and Esc, do what this row does: back to the altar - ui.js UI.choice)
    out.push({ icon: '↩', label: 'キャンセル', out: true, onPick: () => { GM._keepModal = true; setTimeout(back, 0); } });
    // (a PC's screen of it, game.js modal: the row pressed goes back to the altar by itself)
    const raise = list.map((x) => Object.assign({}, x, { cost: Math.round(GM.price(1500 * Math.pow(1.25, x.lv)) * k / 10) * 10 }));
    GM.modal('📘 スキルの献納', `どれを捧げて強化する？　所持 🪙${fmt(coins())}`, out, { pick: true, raise, head: 'スキルの献納', again: () => { GM._keepModal = false; }, leave: back });
  };

  // ---------------- offering altar ----------------
  R2.setup_offering = function (c) {
    R2.offerN = 0;
    npc('offering', c, {
      id: 'offering', npc: '黄金の祭司', icon: '🏛️', repeat: true, pick: true,
      get text() { return `「捧げよ。捧げた分だけ、深淵は応えよう」<br>所持 🪙${fmt(coins())}`; },
      opts: () => {
        const k = Math.pow(1.5, R2.offerN || 0);
        const t1 = GM.price(900 * k), t2 = GM.price(2500 * k), t3 = GM.price(4500 * k), t4 = GM.price(9000 * k);
        const after = () => { R2.offerN = (R2.offerN || 0) + 1; G.fx.ring(P.pos.clone(), 3, 0xffd070, 0.6); G.sfx.bell(); };
        const pick = (icon, label, sub, cost, kind) => { const any = GM.buffPool(GM.PAID_BOONS[kind][1].filter).length > 0; return { icon, label, sub: any ? sub : '授かれる加護が残っていない', get: any && sub, disabled: !any || coins() < cost, run: () => { pay(cost); after(); return { offer: kind }; } }; };
        return [
          // (the small offering's boons are looked at first: with none left to give it is not offered, and takes no coins)
          (() => {
            const pool = G.BUFFS.filter((x) => G.RARITY[x.rarity] && G.RARITY[x.rarity].tier >= 2 && G.RARITY[x.rarity].tier <= 4 && !x.relic && x.cat !== 'curse' && (P.buffs.get(x.id) || 0) < x.max && G.buffNeedOk(x) && (!x.skill || P.skills.some((s) => s && s.id === x.skill)));
            return { icon: '🪙', label: `小献納（${fmt(t1)}🪙）`, sub: pool.length ? 'レア以上の加護をランダムに1つ' : '授かれる加護が残っていない', get: pool.length && 'レア以上の加護をランダムに1つ', disabled: !pool.length || coins() < t1, run: () => { pay(t1); after(); const b = U.pick(pool); P.addBuff(b.id); G.ui.itemCard(b, '[献納]', { now: true }); return { reopen: true }; } };
          })(),
          // (the chosen offerings likewise: with no boon of their kind left to draw they are not offered, and take no coins)
          pick('💰', `大献納（${fmt(t2)}🪙）`, 'エピック以上の加護から1つ選ぶ', t2, 'high'),
          pick('👑', `至高の献納（${fmt(t3)}🪙）`, 'レジェンダリーの加護から1つ選ぶ', t3, 'leg'),
          pick('🌟', `神域の献納（${fmt(t4)}🪙）`, 'ミシックの加護から1つ選ぶ', t4, 'myth'),
          // coins into a skill level: pick the skill (or the ultimate / the pile driver); the price follows that skill's own Lv and the altar's rising factor
          (() => {
            const costs = GM.tomeTargets().map((x) => Math.round(GM.price(1500 * Math.pow(1.25, x.lv)) * k / 10) * 10), lo = costs.length ? Math.min(...costs) : 0;
            return { icon: '📘', label: costs.length ? `スキルの献納（${fmt(lo)}🪙〜）` : 'スキルの献納（全て最大レベル）', sub: 'スキル・アルティメット・パイルドライバーを1つ選んでレベル+1', disabled: !costs.length || coins() < lo, run: () => ({ sub: R2.skillOffering }) };
          })(),
        ];
      },
    }, '#ffe090', 0.3);
  };
})();
