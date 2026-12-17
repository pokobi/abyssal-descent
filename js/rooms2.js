'use strict';
// Coin-sink rooms: casino, abyssal bank, auction house, mercenary barracks, offering altar.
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

  function npc(def, pos, ev, light) {
    const w = G.world;
    const m = G.enemies.buildModel(def, {});
    m.group.position.copy(pos); w.group.add(m.group); if (G.Areas.keeperCol) G.Areas.keeperCol(w, m);
    w.lightSources.push({ pos: pos.clone().add(V(0, 2.6, 0.6)), color: light || '#ffd080', intensity: 7, range: 8, flame: 0, emit: false, ph: 0, prio: 2, steady: true });
    w.interactables.push({ type: 'npc', ev, pos: pos.clone().add(V(0, 1.4, 0)), model: m, used: false });
  }

  // room dressing (built with the level, before the world is finalised)
  R2.decor = function (w, kind, c, rng) {
    const Pr = G.Props;
    if (kind === 'casino') { for (const dx of [-6, 6]) { Pr.table(w, c.x + dx, c.z + 2, 0, true, rng); Pr.candles(w, c.x + dx, 0.86, c.z + 2, rng, true); } Pr.rug(w, c.x, c.z, 0, 12, 7, [0.45, 0.08, 0.06]); for (let i = 0; i < 4; i++) Pr.barrel(w, 3 + i, 5, 0, rng); }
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
    G.ui.showInteract({ key: 'basin' + c + Math.round(P.hp) + (used ? 'u' : ''), icon: '⛲', name: '癒しの水盆', rc: '#a8e8ff', cat: used ? 'もう涸れている' : `HPを最大HPの${Math.round(F.frac * 100)}%（${Math.round(GM.fountainHeal())}）回復する`,
      desc: used ? 'ここではもう飲めない' : `1回のみ · 現在 HP ${Math.ceil(P.hp)} / ${P.stats.maxHp}`, price: used ? undefined : cost, afford: !used && c >= cost && !full, action: used ? null : '飲む' });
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

  // ---------------- casino ----------------
  // What was drawn, played out over the counter's dialog: the coin thrown (coin), the three reels (slot), the ticket pulled and turned
  // (lot). The draw is made and the coins are settled before it begins (a page closed midway loses nothing); this only shows it. A press
  // or a key goes straight to the outcome, another closes it. o: { kind, win (true / false), faces (slot: three), face (coin, lot),
  // big (0 nothing, 1 a win, 2 a great one, 3 the jackpot), text, sub, col }; done: when it is gone
  const SYMS = ['🍒', '💎', '💀', '👑', '🔔'];
  R2.play = function (o, done) {
    const old = document.getElementById('cz'); if (old && old._end) old._end();
    const area = GM.area, el = document.createElement('div'), T = [], put = G.ui.put; el.id = 'cz'; el.className = 'cz-' + o.kind;
    const at = (ms, fn) => T.push(setTimeout(fn, ms));
    let html = '', len = 0;
    if (o.kind === 'slot') {
      // (two alike already: the last reel takes its time)
      const tease = o.faces[0] === o.faces[1], stop = [700, 1100, tease ? 2300 : 1500];
      html = '<div class="cz-reels">' + o.faces.map((f, i) => {
        const n = 14 + i * 6 + (i === 2 && tease ? 12 : 0), strip = [f]; for (let k = 1; k < n; k++) strip.push(SYMS[(k * 3 + i * 2 + (k >> 2)) % SYMS.length]);
        return `<div class="cz-reel${i === 2 && tease ? ' slow' : ''}"><div class="cz-strip" style="--n:${n - 1};animation-duration:${stop[i]}ms">${strip.map((x) => `<em>${x}</em>`).join('')}</div></div>`;
      }).join('') + '<u></u></div>';
      stop.forEach((t, i) => at(t, () => { const r = el.querySelectorAll('.cz-reel')[i]; if (r) r.classList.add('stop'); G.sfx.ui('click'); }));
      len = stop[2] + 60;
    } else if (o.kind === 'coin') {
      html = `<div class="cz-toss"><div class="cz-coin" style="--turn:${o.win ? 1800 : 1980}deg"><b>👑</b><b>💀</b></div></div>`; len = 1350;
    } else {
      html = `<div class="cz-tick" style="--tc:${o.col}"><div class="cz-back">?</div><div class="cz-front">${o.face}</div></div>`; len = 1250;
    }
    put(el, `<div class="cz-in"><div class="cz-stage">${html}</div><div class="cz-res${o.big ? ' win w' + o.big : ''}"${o.col ? ` style="color:${o.col}"` : ''}><b>${o.text}</b>${o.sub ? `<span>${o.sub}</span>` : ''}</div></div>`);
    let shown = false, over = false;
    const show = () => {
      if (shown) return; shown = true; T.forEach(clearTimeout); T.length = 0;
      el.classList.add('out'); if (o.big) el.classList.add('hit');
      if (o.big >= 2) { G.sfx.ui('rare'); if (o.big === 3 && G.sfx.bell) G.sfx.bell(); } else if (!o.big) G.sfx.ui('deny');
      if (o.big) {
        // (coins thrown up out of it, more the greater the win)
        const n = [0, 12, 26, 48][o.big], box = document.createElement('div'); box.className = 'cz-burst';
        for (let i = 0; i < n; i++) { const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.2, v = 16 + Math.random() * 26, c = document.createElement('em'); c.style.cssText = `--x:${(Math.cos(a) * v).toFixed(1)}vmin;--y:${(Math.sin(a) * v).toFixed(1)}vmin;--s:${(0.35 + Math.random() * 0.4).toFixed(2)}s;animation-delay:${(Math.random() * 0.12 * o.big).toFixed(2)}s`; box.appendChild(c); }
        el.appendChild(box);
      }
      at([750, 1150, 1700, 2600][o.big], end);
    };
    const end = () => {
      if (over) return; over = true; T.forEach(clearTimeout); window.removeEventListener('keydown', key, true); el.remove();
      if (GM.run && GM.area === area) done();
    };
    const press = () => { if (shown) end(); else show(); };
    const key = (e) => { if (/^F\d+$/.test(e.key)) return; e.preventDefault(); e.stopImmediatePropagation(); if (!e.repeat) press(); };
    el._end = end; el.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); press(); });
    window.addEventListener('keydown', key, true);
    document.body.appendChild(el); at(len, show);
  };
  // the coins of a win at once, what tells of them once it has been shown
  const settle = (v, earned) => { GM.run.coins += Math.round(v); GM.run.coinsTotal += Math.round(earned); };
  const told = (v, label) => { G.ui.coinPop(Math.round(v), label); G.sfx.coins(5); };
  // (back at the counter, unless you were taken from it meanwhile: killed, or the dialog closed)
  const played = (o, then, stay) => ({ sub: (back) => R2.play(o, () => { if (then) then(); if (GM.state !== 'modal' || P.dead) return; if (stay === false) GM.resume(); else back(); }) });
  R2.setup_casino = function (c) {
    // (the draws left are kept with the run - GM.run.lots, saved at the area's entry and midway: a page loaded again does not refill them)
    // (the slot machine's turns too: SLOTS a visit, s)
    const SLOTS = 5;
    let lotsLeft = 2, slotsLeft = SLOTS;
    const syncLots = () => { const L = GM.run && GM.run.lots; if (L && L.a === GM.area) { lotsLeft = L.n | 0; slotsLeft = L.s === undefined ? SLOTS : L.s | 0; } };
    const keepLots = () => { if (GM.run) GM.run.lots = { a: GM.area, n: lotsLeft, s: slotsLeft }; };
    npc(G.ENEMY_BY_ID.skeleton_bone, c, {
      id: 'casino', npc: '骨の胴元', icon: '🎰', repeat: true,
      get text() { return `「さぁ張った張った！ 深淵では運も実力のうちさ」<br>所持 🪙${fmt(coins())}`; },
      opts: () => {
        syncLots();
        const bet = Math.max(100, Math.round(coins() * 0.25 / 10) * 10), lot = GM.price(500), slot = GM.price(150);
        return [
          { icon: '🎲', label: `倍か無か（${fmt(bet)}🪙）`, sub: '所持の25%（最低100）を賭ける・47%で倍', disabled: coins() < bet, run: () => { pay(bet); const win = Math.random() < 0.47; if (win) settle(bet * 2, bet); return played({ kind: 'coin', win, big: win ? 2 : 0, text: win ? '当たり' : '外れ', sub: win ? `+${fmt(bet * 2)}🪙` : `-${fmt(bet)}🪙` }, () => { if (win) told(bet * 2, '倍!'); }); } },
          { icon: '📦', label: lotsLeft > 0 ? `宝箱くじ（${fmt(lot)}🪙） 残り${lotsLeft}回` : '宝箱くじ（売り切れ）', sub: lotsLeft > 0 ? '古びた55%・上等30%・装飾8%・ミミック7%' : '売り切れ', disabled: lotsLeft <= 0 || coins() < lot, run: () => {
            lotsLeft--; keepLots();
            pay(lot);
            const r = Math.random();
            if (r < 0.07) {
              return played({ kind: 'lot', face: '👹', big: 0, text: 'ミミック', col: '#ff5a40' }, () => { for (let i = 0; i < 2; i++) GM.spawnEnemy({ elite: true, near: true }); }, false);
            }
            const tier = r < 0.15 ? 2 : r < 0.45 ? 1 : 0;
            GM.spawnChestNear(tier);
            return played({ kind: 'lot', face: ['📦', '💎', '👑'][tier], big: tier + 1, text: ['古びた宝箱', '上等な宝箱', '装飾された宝箱'][tier], col: ['#cdbb98', '#62b4ff', '#ffc24a'][tier] });
          } },
          { icon: '🎰', label: slotsLeft > 0 ? `スロット（${fmt(slot)}🪙） 残り${slotsLeft}回` : 'スロット（終了）', sub: slotsLeft > 0 ? '2倍25%・5倍10%・15倍4%・大当たり50倍1%' : '終了', disabled: slotsLeft <= 0 || coins() < slot, run: () => {
            slotsLeft--; keepLots();
            pay(slot); const r = Math.random();
            let mul = 0; if (r < 0.01) mul = 50; else if (r < 0.05) mul = 15; else if (r < 0.15) mul = 5; else if (r < 0.4) mul = 2;
            // (a miss never shows three alike, nor two cherries first: those pay)
            let faces; if (mul === 50) faces = ['👑', '👑', '👑']; else if (mul === 15) faces = ['💎', '💎', '💎']; else if (mul === 5) faces = ['🔔', '🔔', '🔔'];
            else if (mul === 2) faces = ['🍒', '🍒', U.pick(SYMS)];
            else { faces = [U.pick(SYMS), U.pick(SYMS), U.pick(SYMS)]; if (faces[0] === '🍒' && faces[1] === '🍒') faces[1] = '💀'; if (faces[0] === faces[1] && faces[1] === faces[2]) faces[2] = SYMS[(SYMS.indexOf(faces[2]) + 1) % SYMS.length]; }
            const won = slot * mul; if (mul) settle(won, slot * (mul - 1));
            return played({ kind: 'slot', faces, big: mul === 50 ? 3 : mul >= 5 ? 2 : mul ? 1 : 0, text: mul === 50 ? '大当たり' : mul ? `×${mul}` : 'はずれ', sub: mul ? `+${fmt(won)}🪙` : '' }, () => { if (mul) told(won, 'スロット'); });
          } },
        ];
      },
    }, '#ffc060');
  };

  // ---------------- bank ----------------
  R2.setup_bank = function (c) {
    npc(G.ENEMY_BY_ID.shaman_normal, c, {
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
    for (const b of G.BUFFS) if ((b.rarity === 'legendary' || b.rarity === 'mythic') && !b.relic && !b.pact && b.cat !== 'curse' && !b.skill && (P.buffs.get(b.id) || 0) < b.max) pool.push({ kind: 'buff', obj: b, value: b.rarity === 'mythic' ? 5200 : 2600 });
    return pool;
  }
  R2.setup_auction = function (c) {
    const ar = new G.RNG((GM.seed ^ U.hashStr('auction' + GM.area)) >>> 0);
    const lots = U.shuffle(lotPool(), () => ar.next()).slice(0, 3).map((l) => Object.assign(l, { price: Math.round(GM.price(l.value) * 0.55 / 10) * 10, rival: GM.price(l.value) * (0.85 + ar.next() * 0.6), sold: false, mine: false }));
    R2.lots = lots;
    npc(G.ENEMY_BY_ID.shaman_normal, c, {
      id: 'auction', npc: '仮面の競売人', icon: '🔨', repeat: true,
      get text() { return `「さぁ本日の目玉だ。競り相手は手強いぞ…」<br>所持 🪙${fmt(coins())}`; },
      opts: () => lots.filter((l) => !l.sold).map((l) => {
        const bid = Math.round(l.price * 1.15 / 10) * 10;
        return { icon: l.obj.icon, label: `${l.obj.name}　入札 ${fmt(bid)}🪙`, sub: `${l.kind === 'relic' ? '🏺 遺物' : l.kind === 'buff' ? '🌟 レジェンダリーの加護' : '✴️ 神器'} · 現在値 ${fmt(l.price)}　— ${U.esc(l.obj.desc || '')}`, disabled: coins() < bid || (l.kind === 'relic' && GM.relicCount() >= 3), run: () => {
          if (bid > l.rival || Math.random() < 0.18) {
            pay(bid); l.sold = true; G.ui.toast(`🔨 落札！ ${l.obj.icon} ${l.obj.name}`, 'good'); G.sfx.ui('rare'); G.sfx.bell();
            // a 4th relic: close the auction and ask which one to give up
            if (l.kind === 'relic' && GM.relicCount() >= 3) { setTimeout(() => GM.relicSwap(l.obj, { cancelLabel: '手放さない・落札品は破棄' }), 120); return { reopen: false }; }
            R2.grant(l);
            return { reopen: lots.some((x) => !x.sold) };
          }
          l.price = Math.round(Math.min(l.rival, bid * U.rand(1.08, 1.22)) / 10) * 10;
          G.ui.toast(`🎭 競り相手が ${fmt(l.price)}🪙 で応札した`, 'warn');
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
    sword: { name: '傭兵剣士', icon: '🗡️', def: 'brute_normal', base: 1400, role: '前衛', hp: 420, dmg: 45, cd: 0.8, range: 1.4, ranged: false, desc: '敵に斬り込む前衛。' },
    bow: { name: '傭兵弓兵', icon: '🏹', def: 'skeleton_bone', base: 1700, role: '後衛', hp: 260, dmg: 36, cd: 1.1, range: 16, ranged: true, desc: '後方から矢を射る。' },
    shield: { name: '傭兵盾兵', icon: '🛡️', def: 'skeleton_elder', base: 1600, role: '壁役', hp: 780, dmg: 28, cd: 1.0, range: 1.4, ranged: false, reduce: 0.3, taunt: 14, desc: '被ダメ-30%。14m以内の敵はあなたより盾兵を優先して狙う。' },
    mage: { name: '傭兵魔術師', icon: '🔮', def: 'shaman_normal', base: 2000, role: '後衛', hp: 220, dmg: 30, cd: 1.6, range: 18, ranged: true, splash: 3.5, desc: '着弾点の半径3.5mに範囲ダメージ（外側は半分）。HPが低い。' },
    medic: { name: '傭兵衛生兵', icon: '➕', def: 'skeleton_crystal', base: 1800, role: '支援', hp: 300, dmg: 14, cd: 1.4, range: 10, ranged: true, heal: 0.02, healCd: 4, desc: 'HP90%以下の時、4秒ごとにあなたの最大HPの2%を回復。攻撃は弱い。' },
  };
  R2.MERCS = MERCS;
  // contract / growth / down rules (see mercStats and spawnMerc)
  const MERC = { cap: 10, term: 8, ext: 4, grow: 1.25, downMax: 4, downT: 10, lock: 0.25 };
  R2.MERC = MERC;
  const mercNeed = (lv) => 6 + 4 * (lv - 1);
  R2.mercNeed = mercNeed;
  // everything a mercenary is worth right now: full HP, the HP cap after this area's downs, damage, dps
  R2.mercStats = function (m) {
    const d = MERCS[m.type], gr = Math.pow(MERC.grow, m.lv - 1), downs = Math.min(MERC.downMax, m.downs || 0);
    const full = Math.round(d.hp * gr * (1 + (GM.area || 1) * 0.04));
    const cap = downs >= MERC.downMax ? 0 : Math.round(full * (1 - MERC.lock * downs));
    const dmg = d.dmg * gr;
    return { d, full, cap, downs, dmg, cd: d.cd, range: d.range, dps: dmg / d.cd, healPct: d.heal ? d.heal * (1 + (m.lv - 1) * 0.1) : 0 };
  };
  // the roster keeps each type's Lv / XP for the rest of the run, so a lapsed contract is not a lost investment
  function rosterSave(m) { if (!m) return; const r = GM.run.mercRoster || (GM.run.mercRoster = {}); r[m.type] = { lv: m.lv, xp: m.xp || 0 }; }
  // set the Lv (training, XP) and let a living mercenary's HP follow the new maximum
  function mercSetLv(m, lv) {
    const a = R2.mercAlly, c0 = a ? R2.mercStats(m).cap : 0;
    m.lv = lv;
    if (a && !a.dead && a.down <= 0) a.hp += R2.mercStats(m).cap - c0;
  }
  R2.mercXp = function (n) {
    const m = GM.run.merc; if (!m || m.left <= 0 || m.lv >= MERC.cap) return;
    m.xp = (m.xp || 0) + n; let up = 0;
    while (m.lv < MERC.cap && m.xp >= mercNeed(m.lv)) { m.xp -= mercNeed(m.lv); mercSetLv(m, m.lv + 1); up++; }
    if (m.lv >= MERC.cap) m.xp = 0;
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
    const s = R2.mercStats(m), d = s.d, a = R2.mercAlly, hp = a ? a.hp : s.cap, need = m.lv >= MERC.cap ? 0 : mercNeed(m.lv);
    const row = (k, v) => `<div class="ivt-r">${k}　<b>${v}</b></div>`;
    const lockTxt = s.downs >= MERC.downMax ? '<b style="color:#ff9090">戦闘不能 — このエリアでは復帰しない</b>' : s.downs ? `${s.downs}/${MERC.downMax}回　最大HP ${100 - MERC.lock * 100 * s.downs}%（このエリアのみ）` : 'なし（4ダウンで復帰不可）';
    const sp = [d.reduce ? `被ダメ-${d.reduce * 100}%` : '', d.taunt ? `${d.taunt}m以内の敵を引きつける` : '', d.splash ? `範囲 半径${d.splash}m（外側は半分）` : '', d.heal ? `${d.healCd}秒ごとに最大HPの${(s.healPct * 100).toFixed(1)}%を回復` : ''].filter(Boolean);
    return `<div class="ivt-h">${d.icon} ${U.esc(d.name)} <b style="color:#ffd890">Lv${m.lv}</b></div><div class="ivt-s">${d.role}・契約 残り${m.left}エリア</div>`
      + row('経験値', need ? `${m.xp || 0} / ${need}` : 'MAX')
      + row('HP', `${Math.ceil(hp)} / ${s.cap}（最大 ${s.full}）`)
      + row('攻撃力', `${Math.round(s.dmg)}${d.splash ? '（範囲）' : ''}`)
      + row('攻撃間隔', `${s.cd.toFixed(1)}秒`)
      + row('DPS', Math.round(s.dps))
      + row('射程', d.range <= 2 ? '近接' : `${d.range}m`)
      + (sp.length ? `<div class="ivt-fx">✦ ${sp.join('／')}</div>` : '')
      + `<div class="ivt-v">ダウン: ${lockTxt}</div>`
      + `<div class="ivt-s" style="margin-top:0.3em">撃破で経験値（通常1・精鋭5・守護者20）。詰所でコインでも強化できる。</div>`;
  };
  R2.setup_merc = function (c) {
    npc(G.ENEMY_BY_ID.brute_normal, c, {
      id: 'merc', npc: '傭兵隊長', icon: '🛡️', repeat: true,
      get text() { const m = GM.run.merc; return `「腕は確かだ。契約は${MERC.term}エリア分。倒れても起き上がるが、金は前払いだ。腕前は名簿に残る」<br>${m ? `現在の契約: ${MERCS[m.type].icon} ${MERCS[m.type].name} Lv${m.lv}（残り${m.left}エリア）` : '現在の契約: なし'}`; },
      opts: () => {
        const m = GM.run.merc, ros = GM.run.mercRoster || {};
        const out = Object.entries(MERCS).map(([k, d]) => {
          const pr = GM.price(d.base), rs = ros[k], same = m && m.type === k;
          return { icon: d.icon, label: `${d.name}を雇う（${fmt(pr)}🪙）`, sub: `${d.desc} ${rs ? `名簿 Lv${rs.lv} から再開` : 'Lv1'}・${MERC.term}エリア契約${m && !same ? '・今の契約は解除' : ''}`, disabled: coins() < pr || same, run: () => { pay(pr); if (m) rosterSave(m); const r2 = ros[k]; GM.run.merc = { type: k, lv: r2 ? r2.lv : 1, xp: r2 ? r2.xp : 0, left: MERC.term, downs: 0, dArea: 0 }; R2.spawnMerc(); G.ui.toast(`${d.icon} ${d.name}と契約した`, 'good'); return { reopen: true }; } };
        });
        if (m) {
          const up = GM.price(900 * Math.pow(1.35, m.lv)), ext = GM.price(MERCS[m.type].base * 0.6), cap = m.lv >= MERC.cap;
          out.push({ icon: '⬆️', label: cap ? `鍛える（Lv${MERC.cap} が上限）` : `鍛える Lv${m.lv}→${m.lv + 1}（${fmt(up)}🪙）`, sub: `火力・HP+${Math.round((MERC.grow - 1) * 100)}%　経験値 ${m.xp || 0}/${cap ? '—' : mercNeed(m.lv)}`, disabled: cap || coins() < up, run: () => { pay(up); mercSetLv(m, m.lv + 1); if (m.lv >= MERC.cap) m.xp = 0; rosterSave(m); return { reopen: true }; } });
          out.push({ icon: '📜', label: `契約延長 +${MERC.ext}エリア（${fmt(ext)}🪙）`, sub: `残り${m.left} → ${m.left + MERC.ext}`, disabled: coins() < ext, run: () => { pay(ext); m.left += MERC.ext; return { reopen: true }; } });
        }
        return out;
      },
    }, '#c0c0e0');
  };
  // ally readability: cyan outline, an x-ray silhouette through walls, a name/Lv/HP tag, a ground ring,
  // and a screen-edge pointer while off-screen
  const ALLY_COL = 0x50d8ff;
  // (o: an optional { txt, col } for the tag's line and its colour; left out, it reads "ally <name> Lv")
  function allyFx(mdl, d, m, o) {
    const outline = new THREE.MeshBasicMaterial({ color: ALLY_COL, side: THREE.BackSide, transparent: true, opacity: 0.95, depthWrite: false });
    // silhouette through walls: only switched on while a wall blocks your line of sight to the mercenary
    const xray = new THREE.MeshBasicMaterial({ color: ALLY_COL, transparent: true, opacity: 0, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending });
    let losT = 0, hidden = false, xk = 0;
    const extra = [];
    mdl.group.traverse((o) => {
      if (!o.isMesh || o.userData.allyFx) return;
      extra.push(o);
    });
    for (const o of extra) {
      const h = new THREE.Mesh(o.geometry, outline); h.scale.setScalar(1.14); h.userData.allyFx = true; h.castShadow = false; o.add(h);
      const x = new THREE.Mesh(o.geometry, xray); x.userData.allyFx = true; x.renderOrder = 4; x.castShadow = false; o.add(x);
    }
    const tagC = document.createElement('canvas'); tagC.width = 320; tagC.height = 96;
    const tagT = new THREE.CanvasTexture(tagC); tagT.colorSpace = THREE.SRGBColorSpace;
    const tag = new THREE.Sprite(new THREE.SpriteMaterial({ map: tagT, transparent: true, depthTest: false, depthWrite: false })); tag.scale.set(2.0, 0.6, 1); tag.renderOrder = 8; G.scene.add(tag);
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.75, 0.9, 32), new THREE.MeshBasicMaterial({ color: ALLY_COL, transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    ring.rotation.x = -Math.PI / 2; G.scene.add(ring);
    let last = '', host = null, el = null;
    const draw = (hpK, down, downT, downs) => {
      const key = `${m.lv}|${Math.round(hpK * 40)}|${down ? (downT === Infinity ? 'x' : Math.ceil(downT)) : -1}|${downs}`;
      if (key === last) return; last = key;
      const g = tagC.getContext('2d'); g.clearRect(0, 0, 320, 96);
      g.font = '900 30px "Noto Sans JP","Segoe UI Emoji",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.lineWidth = 6; g.strokeStyle = 'rgba(0,0,0,0.9)';
      const txt = o && o.txt ? o.txt : `${d.icon} 味方 ${d.name} Lv${m.lv}`;
      g.fillStyle = o && o.col ? o.col : '#9fe8ff'; (G.Icons ? G.Icons.fillText : (g2, t2, x2, y2, o2) => { if (o2 && o2.stroke) g2.strokeText(t2, x2, y2); g2.fillText(t2, x2, y2); })(g, txt, 160, 28, { stroke: true });
      g.fillStyle = 'rgba(0,0,0,0.75)'; g.fillRect(40, 58, 240, 20);
      g.fillStyle = down ? '#666' : hpK > 0.5 ? '#5fe07a' : hpK > 0.25 ? '#ffd050' : '#ff5050'; g.fillRect(43, 61, 234 * Math.max(0, hpK), 14);
      if (downs) { // the part of the bar that this area's downs have locked away
        const lw = 234 * MERC.lock * downs; g.fillStyle = '#3a3a40'; g.fillRect(43 + 234 - lw, 61, lw, 14);
        g.strokeStyle = '#7a7a84'; g.lineWidth = 2; g.beginPath(); for (let x = 43 + 234 - lw; x < 277; x += 8) { g.moveTo(x, 75); g.lineTo(Math.min(277, x + 14), 61); } g.stroke();
      }
      g.strokeStyle = '#9fe8ff'; g.lineWidth = 2; g.strokeRect(40, 58, 240, 20);
      if (down) { g.font = '900 18px "Noto Sans JP",sans-serif'; g.fillStyle = '#ffd0d0'; g.lineWidth = 4; g.strokeStyle = '#000'; const dt2 = downT === Infinity ? '戦闘不能' : `ダウン ${Math.ceil(downT)}秒`; g.strokeText(dt2, 160, 69); g.fillText(dt2, 160, 69); }
      tagT.needsUpdate = true;
    };
    return {
      update(dt, a) {
        const p = a.ent.pos, t = G.game.time;
        tag.position.set(p.x, p.y + (a.down > 0 ? 1.4 : 2.9), p.z);
        ring.position.set(p.x, p.y + 0.05, p.z); ring.rotation.z += dt * 1.2; ring.scale.setScalar(1 + 0.08 * Math.sin(t * 3));
        outline.opacity = 0.75 + 0.2 * Math.sin(t * 3);
        losT -= dt; if (losT <= 0) { losT = 0.2; hidden = !G.world.los(G.camera.position, p.clone().setY(p.y + 1.2)); }
        xk = U.damp(xk, hidden ? 1 : 0, 8, dt); xray.opacity = 0.32 * xk; xray.visible = xk > 0.01;
        { const inf = a.info(); draw(a.hp / Math.max(1, inf.maxHp), a.down > 0, a.down, inf.downs); }
        // off-screen pointer
        if (!host) { host = document.getElementById('ally-markers'); if (!host) { host = document.createElement('div'); host.id = 'ally-markers'; G.ui.el.hud.appendChild(host); } el = document.createElement('div'); el.className = 'am'; host.appendChild(el); }
        const v = _tv.set(p.x, p.y + 1.6, p.z).project(G.camera), Wd = window.innerWidth, Hd = window.innerHeight;
        let x = (v.x * 0.5 + 0.5) * Wd, y = (-v.y * 0.5 + 0.5) * Hd; const behind = v.z > 1;
        const off = behind || x < 30 || x > Wd - 30 || y < 60 || y > Hd - 60;
        if (!off) { el.style.display = 'none'; return; }
        if (behind) { x = Wd - x; y = Hd - 80; }
        el.style.display = ''; { const c = G.ui.markClamp ? G.ui.markClamp(x, y, 26, 20, null, el) : [U.clamp(x, 40, Wd - 40), U.clamp(y, 70, Hd - 70)]; el.style.transform = `translate(${c[0]}px, ${c[1]}px)`; } // (a mark at the screen's edge stays clear of the HUD's columns and band: ui.js UI.markClamp)
        const html = `<span>${d.icon}</span><b>${Math.round(Math.hypot(P.pos.x - p.x, P.pos.z - p.z))}m</b>`;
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
  // spawned at the start of each area while the contract lasts
  R2.spawnMerc = function () {
    const m = GM.run.merc; if (!m || m.left <= 0 || !G.world) return;
    if (R2.mercAlly) { R2.mercAlly.dead = true; R2.mercAlly = null; }
    const d = MERCS[m.type], def = G.ENEMY_BY_ID[d.def] || G.ENEMIES[0];
    const mdl = G.enemies.buildModel(def, { ally: true });
    const pos = P.pos.clone().add(V(1.5, 0, 1.5));
    mdl.group.position.copy(pos); G.scene.add(mdl.group);
    const ent = { pos: pos.clone(), vel: V(), yaw: 0, radius: 0.5, height: 2, def, cd: 0, walk: 0, atk: 0 };
    // the down penalty lasts for one area only: a new area starts with a clean slate
    if (m.dArea !== GM.area) { m.dArea = GM.area; m.downs = 0; }
    const dmg = () => R2.mercStats(m).dmg;
    const maxHp = () => R2.mercStats(m).cap; // the HP that is not locked by this area's downs
    // one blow, per type (melee: sword / shield; arrow: bow; instant arcane bolt with a splash: mage; weak green bolt: medic)
    function strike(tgt) {
      const from = ent.pos.clone().add(V(0, 1.6, 0));
      if (d.splash || d.heal) {
        const to = tgt.centerPos(), col = d.heal ? 0x70ff90 : 0xb080ff;
        G.fx.lightning(from, to, col);
        C.damageEnemy(tgt, dmg(), { src: 'ally', noMarker: true, pos: to });
        if (d.splash) {
          G.fx.ring(tgt.pos.clone().setY(tgt.pos.y + 0.1), d.splash, col, 0.35);
          for (const o of G.enemies.list) if (o !== tgt && o.alive && !o.ally && Math.hypot(o.pos.x - tgt.pos.x, o.pos.z - tgt.pos.z) < d.splash && Math.abs(o.pos.y - tgt.pos.y) < 3) C.damageEnemy(o, dmg() * 0.5, { src: 'ally', noMarker: true, pos: o.centerPos() });
        }
      } else if (d.ranged) { const dir = tgt.centerPos().sub(from).normalize(); C.spawnProjectile({ kind: 'arrow', pos: from.clone().addScaledVector(dir, 0.6), vel: dir.multiplyScalar(60), grav: 2, owner: 'player', dmg: dmg(), radius: 0.12, info: { src: 'ally', noMarker: true } }); }
      else { C.damageEnemy(tgt, dmg(), { src: 'ally', noMarker: true, pos: tgt.centerPos() }); G.sfx.melee(true); }
    }
    let healT = d.healCd || 0;
    G.fx.smoke(pos, 8, 1, 0x8080a0, 1, 1);
    // ---- the stacked-storey fields (halls / ruin): walk the nav like any foe does, never straight through slabs, bars or over the lava ----
    const dirv = { x: 0, z: 0 };
    let tgt = null, seekT = 0, fT = 0, fGoal = null, lostT = 0, farT = 0, skip = new Map();
    const here = () => { const w = G.world, i = w.navIdx(ent.pos.x, ent.pos.z, ent.pos.y); return i >= 0 && w.ndistM ? w.ndistM[i] : Infinity; }; // steps left to the goal along the walkable route
    const eyeP = () => V(ent.pos.x, ent.pos.y + 1.5, ent.pos.z);
    function pickTarget() {
      let best = null, bs = Infinity;
      for (const e of G.enemies.list) {
        if (!e.alive || e.ally || e.burrowed || e.untargetable || e.custom) continue;
        if ((skip.get(e) || 0) > G.game.time) continue;
        const dx = e.pos.x - ent.pos.x, dz = e.pos.z - ent.pos.z, dy = Math.abs(e.pos.y - ent.pos.y), dd = Math.hypot(dx, dz);
        if (dd > 36) continue;
        const sc = dd + (dy > 3 ? 20 + dy * 2 : 0) + (Math.hypot(e.pos.x - P.pos.x, e.pos.z - P.pos.z) > 28 ? 40 : 0); // enemies on another storey and ones far from you come last
        if (sc < bs) { bs = sc; best = e; }
      }
      return best;
    }
    function stratMove(a, dt, reach) {
      const w = G.world;
      seekT -= dt; fT -= dt;
      if (!tgt || !tgt.alive || seekT <= 0) { seekT = 0.5; tgt = pickTarget(); fT = 0; }
      let moving = false;
      const goal = tgt ? tgt.pos : P.pos;
      // the gates of the cells: a shut one in the way is simply opened
      for (const dr of G.Strata.doors) if (dr.state === 'closed' && Math.abs(ent.pos.y - dr.y) < 2 && Math.abs(ent.pos.x - dr.plane) < 1.7 && ent.pos.z > dr.lo - 0.8 && ent.pos.z < dr.hi + 0.8) G.Strata.openDoor(dr);
      if (tgt) {
        const dx = tgt.pos.x - ent.pos.x, dz = tgt.pos.z - ent.pos.z, l = Math.hypot(dx, dz), dy = Math.abs(tgt.pos.y - ent.pos.y);
        ent.yaw = Math.atan2(dx, dz);
        const seen = w.los(eyeP(), tgt.centerPos());
        const inRange = d.ranged ? (l < reach && seen) : (l < tgt.radius + reach && dy < 2.5 && !w.barsBetween(ent.pos, tgt.pos));
        if (inRange) {
          if (ent.cd <= 0) { ent.cd = d.cd; ent.atk = 0.4; strike(tgt); }
          return false;
        }
        if (fT <= 0 || fGoal !== tgt) { fT = 0.35; fGoal = tgt; if (!w.walkField(goal.x, goal.z, goal.y, ent.pos.x, ent.pos.z, ent.pos.y) || here() > 75) { skip.set(tgt, G.game.time + 4); tgt = null; seekT = 0.2; fGoal = null; return false; } } // unreachable, or a long way round (another storey): pick another foe
        moving = stepAlong(dt, 6);
        if (!moving) { lostT += dt; if (lostT > 2) { skip.set(tgt, G.game.time + 3); tgt = null; seekT = 0.2; lostT = 0; } } else lostT = 0;
        return moving;
      }
      // nobody to fight: stay with you
      const dx = P.pos.x - ent.pos.x, dz = P.pos.z - ent.pos.z, l = Math.hypot(dx, dz), dy = Math.abs(P.pos.y - ent.pos.y);
      if (l > 4 || dy > 3) {
        if (fT <= 0 || fGoal !== 'p') { fT = 0.35; fGoal = 'p'; if (!w.walkField(P.pos.x, P.pos.z, P.pos.y, ent.pos.x, ent.pos.z, ent.pos.y)) lostT += 0.35; }
        farT = here() > 75 ? farT + dt : 0; // a long way round (the stairs of three storeys): after a moment it simply catches up
        moving = stepAlong(dt, 7);
        if (moving) ent.yaw = Math.atan2(dirv.x, dirv.z);
        if (!moving && l > 6) lostT += dt; else if (moving) lostT = Math.max(0, lostT - dt);
      }
      if (l > 40 || lostT > 4 || farT > 2.5 || (dy > 12 && l < 14 && lostT > 1.5)) { // cut off from you: catch up
        lostT = 0; farT = 0; ent.pos.set(P.pos.x + 1.5, P.pos.y, P.pos.z + 1.5); const gy = w.groundAt(V(ent.pos.x, P.pos.y + 0.8, ent.pos.z), 0.2, 12); ent.pos.y = gy > -Infinity ? gy : P.pos.y;
        G.fx.smoke(ent.pos, 6, 1, 0x8080a0, 1, 1);
      }
      return moving;
    }
    function stepAlong(dt, speed) {
      const w = G.world;
      if (!w.flowDir(ent.pos.x, ent.pos.z, dirv, ent.pos.y, w.ndistM)) return false;
      if (!w.walkerSafe(ent.pos, ent.pos.x + dirv.x * (speed * dt + 0.5), ent.pos.z + dirv.z * (speed * dt + 0.5))) return false; // never over the lava or off a slab edge
      G.enemies.groundMove(ent, dirv.x, dirv.z, speed, dt);
      return true;
    }
    const ally = R2.mercAlly = C.addAlly({
      t: 1e9, ent, hp: maxHp(), down: 0, lastHurt: -10,
      taunt: d.taunt || 0,
      info() { const s = R2.mercStats(m); return { merc: true, icon: d.icon, name: d.name, lv: m.lv, hp: this.hp, maxHp: s.full, cap: s.cap, downs: s.downs, down: this.down, left: m.left, xp: m.xp || 0, need: m.lv >= MERC.cap ? 0 : mercNeed(m.lv) }; },
      targetable() { return this.down <= 0 && !(G.Arrival && G.Arrival.mine()); }, // (waits with you in the lift chamber: arrival.js)
      hurt(v) {
        if (this.down > 0) return;
        if (d.reduce) v *= 1 - d.reduce;
        this.hp -= v; this.lastHurt = G.game.time; G.fx.sparks(ent.pos.clone().add(V(0, 1.2, 0)), null, 4, 0xff3030, 2);
        if (this.hp <= 0) {
          this.hp = 0; m.downs = (m.downs || 0) + 1; G.fx.smoke(ent.pos, 6, 1, 0x606070, 1, 1);
          if (m.downs >= MERC.downMax) { this.down = Infinity; G.ui.toast(`${d.icon} ${d.name}が戦闘不能 — このエリアでは復帰しない`, 'bad'); }
          else { this.down = MERC.downT; G.ui.toast(`${d.icon} ${d.name}がダウンした（${MERC.downT}秒後に復帰・最大HP ${Math.round(100 - MERC.lock * 100 * m.downs)}%）`, 'warn'); }
        }
      },
      update(dt) {
        // stay on the floor: fall when standing on nothing (after a teleport / a ledge / a lowered floor), also while idle or downed
        { const gy = G.world.groundAt(_tv.set(ent.pos.x, ent.pos.y + 0.8, ent.pos.z), 0.2, 10); if (gy > -Infinity) ent.pos.y = ent.pos.y > gy + 0.05 ? Math.max(gy, ent.pos.y - 24 * dt) : gy; }
        // downed: lies still for a fixed 10 s and gets back up with half of the (locked-down) maximum; the 4th down lasts the whole area
        if (this.down > 0) {
          this.down -= dt;
          mdl.group.position.copy(ent.pos); mdl.group.rotation.set(-1.35, ent.yaw, 0);
          if (this.down <= 0) { this.hp = maxHp() * 0.5; mdl.group.rotation.set(0, ent.yaw, 0); G.fx.ring(ent.pos.clone(), 1.5, 0xc0c0ff, 0.4); G.ui.toastSmall(`${d.icon} ${d.name}が復帰した`); }
          return;
        }
        if (this.hp > maxHp()) this.hp = maxHp();
        if (G.game.time - this.lastHurt > 5) this.hp = Math.min(maxHp(), this.hp + maxHp() * 0.04 * dt);
        // the medic's pulse: a slice of your max HP every few seconds while you are hurt
        if (d.heal) {
          healT -= dt;
          if (healT <= 0) {
            healT = d.healCd;
            if (!P.dead && P.hp < P.stats.maxHp * 0.9 && Math.hypot(P.pos.x - ent.pos.x, P.pos.z - ent.pos.z) < 25) {
              C.heal(P.stats.maxHp * R2.mercStats(m).healPct, true);
              G.fx.ring(P.pos.clone().setY(P.pos.y + 0.1), 1.6, 0x70ff90, 0.4); G.fx.sparks(P.chestPos(), null, 8, 0x80ff9a, 3);
              G.ui.feed(`➕ ${d.name}があなたを回復`);
            }
          }
        }
        ent.cd -= dt;
        let moving = false;
        const reach = d.range;
        const held = G.Arrival && G.Arrival.mine(); // (you in the lift chamber: it stays by you, arrival.js)
        if (G.world.navLayers > 1 && !held) moving = stratMove(this, dt, reach);
        else {
        const e = held ? null : G.enemies.nearest(ent.pos, 40);
        if (e && !e.ally) {
          const to = e.pos.clone().sub(ent.pos); to.y = 0; const l = to.length();
          ent.yaw = Math.atan2(to.x, to.z);
          if (l > e.radius + reach) { G.enemies.groundMove(ent, to.x / l, to.z / l, 6, dt); moving = true; }
          else if (ent.cd <= 0) { ent.cd = d.cd; ent.atk = 0.4; strike(e); }
        } else {
          const to = P.pos.clone().sub(ent.pos); to.y = 0; const l = to.length();
          if (l > 4) { G.enemies.groundMove(ent, to.x / l, to.z / l, 7, dt); moving = true; ent.yaw = Math.atan2(to.x, to.z); }
          if (l > 30) { ent.pos.copy(P.pos).add(V(1.5, 0, 1.5)); ent.pos.y = G.world.groundAt(V(ent.pos.x, P.pos.y + 0.8, ent.pos.z), 0.2, 12) > -Infinity ? G.world.groundAt(V(ent.pos.x, P.pos.y + 0.8, ent.pos.z), 0.2, 12) : P.pos.y; }
        }
        }
        ent.atk = Math.max(0, ent.atk - dt); ent.walk += moving ? dt * 9 : 0;
        mdl.group.position.copy(ent.pos); mdl.group.rotation.y = ent.yaw;
        mdl.animate({ walk: ent.walk, moving, atk: ent.atk > 0 ? 1 - ent.atk / 0.4 : 0, t: G.game.time, flinch: 0, state: 'chase' });
      },
      remove() { G.scene.remove(mdl.group); },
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
    out.push({ icon: '↩', label: '戻る', onPick: () => { GM._keepModal = true; setTimeout(back, 0); } });
    GM.modal('📘 スキルの献納', `どれを捧げて強化する？　所持 🪙${fmt(coins())}`, out);
  };

  // ---------------- offering altar ----------------
  R2.setup_offering = function (c) {
    R2.offerN = 0;
    npc(G.ENEMY_BY_ID.wraith_normal, c, {
      id: 'offering', npc: '黄金の祭司', icon: '🏛️', repeat: true,
      get text() { return `「捧げよ。捧げた分だけ、深淵は応えよう」<br>所持 🪙${fmt(coins())}`; },
      opts: () => {
        const k = Math.pow(1.5, R2.offerN || 0);
        const t1 = GM.price(1500 * k), t2 = GM.price(4000 * k), t3 = GM.price(10000 * k), t4 = GM.price(25000 * k);
        const after = () => { R2.offerN = (R2.offerN || 0) + 1; G.fx.ring(P.pos.clone(), 3, 0xffd070, 0.6); G.sfx.bell(); };
        const pick = (icon, label, sub, cost, filter) => { const any = GM.buffPool(filter).length > 0; return { icon, label, sub: any ? sub : '授かれる加護が残っていない', disabled: !any || coins() < cost, run: () => { pay(cost); after(); return { offer: filter }; } }; };
        return [
          // (the small offering's boons are looked at first: with none left to give it is not offered, and takes no coins)
          (() => {
            const pool = G.BUFFS.filter((x) => G.RARITY[x.rarity] && G.RARITY[x.rarity].tier >= 2 && G.RARITY[x.rarity].tier <= 4 && !x.relic && !x.pact && x.cat !== 'curse' && (P.buffs.get(x.id) || 0) < x.max && G.buffNeedOk(x) && (!x.skill || P.skills.some((s) => s && s.id === x.skill)));
            return { icon: '🪙', label: `小献納（${fmt(t1)}🪙）`, sub: pool.length ? 'レア以上の加護をランダムに1つ' : '授かれる加護が残っていない', disabled: !pool.length || coins() < t1, run: () => { pay(t1); after(); const b = U.pick(pool); P.addBuff(b.id); G.ui.itemCard(b, '[献納]', { now: true }); return { reopen: true }; } };
          })(),
          // (the chosen offerings likewise: with no boon of their kind left to draw they are not offered, and take no coins)
          pick('💰', `大献納（${fmt(t2)}🪙）`, 'エピック以上の加護を3つから選ぶ', t2, (x) => G.RARITY[x.rarity] && G.RARITY[x.rarity].tier >= 3 && G.RARITY[x.rarity].tier <= 4 && x.cat !== 'pact' && x.cat !== 'relic'),
          pick('👑', `至高の献納（${fmt(t3)}🪙）`, 'レジェンダリーの加護を3つから選ぶ', t3, (x) => x.rarity === 'legendary' && x.cat !== 'pact' && x.cat !== 'relic'),
          pick('🌟', `神域の献納（${fmt(t4)}🪙）`, 'ミシックの加護を選ぶ', t4, (x) => x.rarity === 'mythic' && x.cat !== 'pact' && x.cat !== 'relic' && !x.skill),
          // coins into a skill level: pick the skill (or the ultimate / the pile driver); the price follows that skill's own Lv and the altar's rising factor
          (() => {
            const costs = GM.tomeTargets().map((x) => Math.round(GM.price(1500 * Math.pow(1.25, x.lv)) * k / 10) * 10), lo = costs.length ? Math.min(...costs) : 0;
            return { icon: '📘', label: costs.length ? `スキルの献納（${fmt(lo)}🪙〜）` : 'スキルの献納（全て最大レベル）', sub: 'スキル・アルティメット・パイルドライバーを1つ選んでレベル+1', disabled: !costs.length || coins() < lo, run: () => ({ sub: R2.skillOffering }) };
          })(),
        ];
      },
    }, '#ffe090');
  };
})();
