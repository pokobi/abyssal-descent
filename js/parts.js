'use strict';
// Weapon parts: corpses and chests sometimes hold a part. A part has a rarity and nothing else. Three of a rarity raise a weapon you hold
// (a gun in hand, the melee weapon, or one in the bag) to that rarity, one step at a time: the same weapon - its name, form, firing, trait,
// attachments and element - with the numbers of the higher rarity (data_weapons.js G.armAt). Up to レジェンダリー; there are no ミシック parts.
// Three of a lower rarity make one of the next. Parts take no room in the bag: picked up, they go into a count of their own (P.parts,
// inventory.js), shown in the inventory's parts row. The bench in the transmutation hall works for free and without limit; the one in the
// shop's workshop asks a price. Parts last for one run.
(function () {
  const U = G.U, IV = G.Inv;
  const PT = (G.Parts = {});
  const ORD = G.RARITY_ORDER;
  // what one finished weapon of the rarity costs in the shop (the guns' base price table); a part sells for 3% of it
  const WPRICE = { common: 900, uncommon: 1350, rare: 2000, epic: 2900, legendary: 4100, mythic: 7000 };
  PT.COST = { uncommon: 400, rare: 600, epic: 870, legendary: 1230 }; // the shop bench: a weapon raised to this rarity (what making one of it cost)
  PT.UP_COST = { uncommon: 135, rare: 200, epic: 290, legendary: 410 }; // the shop bench: three parts -> one of this rarity
  PT.NEED = 3;
  PT.ICON = '⚙️';
  PT.TOP = 'legendary'; // the highest rarity a bench raises to (ミシック weapons are only found)
  G.PARTS = [];
  for (const r of ORD.slice(0, ORD.indexOf(PT.TOP) + 1)) {
    const rn = G.RARITY[r].name;
    G.PARTS.push({ id: `pt_${r}`, kind: 'part', rarity: r, name: `武器の部品（${rn}）`, short: '武器の部品', icon: PT.ICON, value: Math.round(WPRICE[r] * 0.03),
      desc: r === 'common' ? `作業台で${PT.NEED}つをアンコモンの部品1つにできる。インベントリの枠は取らない。`
        : `作業台で${PT.NEED}つ使うと所持している武器1つを${rn}に上げられる。下のレアリティの部品${PT.NEED}つからも作れる。インベントリの枠は取らない。` });
  }
  G.PART_BY_ID = Object.fromEntries(G.PARTS.map((p) => [p.id, p]));
  PT.R = G.PARTS.map((p) => p.rarity); // the rarities parts come in, lowest first
  PT.id = (r) => `pt_${r}`;
  // a rarity from a rarity, a part id, or a part id of the old kind x rarity parts ('pt_sg_common': a run saved before parts lost their kind)
  PT.rOf = function (x) {
    if (!x) return null;
    if (G.RARITY[x]) return PT.R.includes(x) ? x : null;
    const m = /^pt_(?:[a-z]+_)?([a-z]+)$/.exec(String(x));
    return m && PT.R.includes(m[1]) ? m[1] : null;
  };
  PT.legacy = (id) => { const r = PT.rOf(id); return r ? G.PART_BY_ID[PT.id(r)] : null; };
  PT.next = (r) => { const i = PT.R.indexOf(r); return i >= 0 ? PT.R[i + 1] || null : null; };

  // ---------------- drops ----------------
  // a part is added to what the corpse / chest already holds (it never takes the place of anything); its rarity follows the loot depth and luck.
  // The chances were set from a count of a whole run (about 13-17 parts on normal): mostly from chests, whose number hardly grows with
  // depth, so the deep areas with twice the foes do not flood the bench.
  PT.roll = function (luck) {
    const area = G.game ? G.game.area : 1, d = G.Run ? G.Run.lootDepth(area) : area;
    const w = PT.R.map((r) => G.rarityWeightD(r, d, luck || 0));
    let x = Math.random() * w.reduce((s, v) => s + v, 0), r = PT.R[PT.R.length - 1];
    for (let i = 0; i < PT.R.length; i++) { x -= w[i]; if (x <= 0) { r = PT.R[i]; break; } }
    return IV.make('part', PT.id(r), 1);
  };
  // into a container, growing it by a row when it is full (a part found is never lost for want of room)
  function addTo(c, it) {
    if (IV.put(c, it) === 0) return;
    c.rows += 1; IV.put(c, it);
  }
  PT.CORPSE = { tiny: 0.01, plain: 0.02, elite: 0.08, champion: 0.3 };
  PT.CHEST = [0.4, 0.5, 0.7];
  PT.BOSS = 1; // parts a guardian's chest always holds
  const corpse0 = IV.corpseLoot;
  IV.corpseLoot = function (e) {
    const c = corpse0.call(IV, e);
    const p = e.champion ? PT.CORPSE.champion : e.elite ? PT.CORPSE.elite : IV.bodyClass(e) === 0 ? PT.CORPSE.tiny : PT.CORPSE.plain;
    if (Math.random() < p) addTo(c, PT.roll((G.player.stats.luck || 0)));
    return c;
  };
  const chest0 = IV.chestLoot;
  IV.chestLoot = function (tier) {
    const c = chest0.call(IV, tier), luck = (G.player.stats.luck || 0) + (G.player.stats.chestBonus || 0);
    if (tier >= 3) { for (let i = 0; i < PT.BOSS; i++) addTo(c, PT.roll(luck + 2)); }
    else if (Math.random() < (PT.CHEST[tier] || 0)) addTo(c, PT.roll(luck));
    return c;
  };

  // ---------------- what the player holds ----------------
  const P = () => G.player;
  PT.count = (x) => IV.partCount(P(), PT.rOf(x));
  PT.take = (x, n) => IV.takeParts(P(), PT.rOf(x), n);
  PT.total = () => PT.R.reduce((s, r) => s + PT.count(r), 0);
  const GM = () => G.game;
  PT.cost = (to, free) => (free ? 0 : GM().price(PT.COST[to]));
  PT.upCost = (r, free) => (free ? 0 : GM().price(PT.UP_COST[r]));
  // the rarity a weapon (its definition) goes up to at a bench: the next one up to レジェンダリー; none for a ミシック or bare hands
  PT.toOf = (d) => (!d || d.mythic || d.id === G.BARE_MELEE ? null : PT.next(d.rarity));

  // the weapons a bench can raise: the guns in hand, the melee weapon, and the weapons in the bag. Each one:
  // { key, kind: 'gun' | 'melee', where, def, w (the weapon, or a stand-in made from the bag's item for its numbers), it + c (a bag's item) }
  PT.arms = function () {
    const p = P(), Wp = G.weapons, out = [];
    p.weapons.forEach((w, i) => { const k = Wp.keyLabel(w).replace(/[[\]\s]/g, ''); out.push({ key: 'g' + i, kind: 'gun', where: /^\d$/.test(k) ? `銃 ${k}` : '銃', w, def: w.def }); });
    if (p.melee && p.melee.id !== (G.BARE_MELEE || 'fists')) out.push({ key: 'm', kind: 'melee', where: '近接', w: p.melee, def: p.melee.def });
    for (const it of (p.bag ? p.bag.items : [])) {
      if (it.type !== 'gun' && it.type !== 'melee') continue;
      const x = it.gun || {}, gun = it.type === 'gun';
      const w = gun ? Wp.make(it.id, x.rar) : Wp.makeMelee(it.id, x.rar);
      if (gun) w.atts = Object.fromEntries(Object.entries(x.atts || {}).filter(([, a]) => G.ATT_BY_ID[a]));
      out.push({ key: 'b' + it.uid, kind: gun ? 'gun' : 'melee', where: 'インベントリ', w, def: w.def, it, c: p.bag });
    }
    return out;
  };
  // why a weapon cannot go up now ('' when it can): at the top, short of parts, short of coins
  PT.why = function (t, free) {
    const to = PT.toOf(t.def);
    if (!to) return t.def.mythic ? 'ミシックは上げられない' : 'もう一番上のレアリティ';
    const n = PT.count(to);
    if (n < PT.NEED) return `${G.RARITY[to].name}の部品があと${PT.NEED - n}個いる`;
    const c = PT.cost(to, free);
    if (GM().run.coins < c) return `コインがあと${U.fmt(c - GM().run.coins)}足りない`;
    return '';
  };
  // three parts of the next rarity (and the price at the shop) -> the weapon one rarity up. Its attachments, element, kills, ammo stay on it.
  PT.raise = function (t, free) {
    const d = t.def, to = PT.toOf(d), run = GM().run;
    if (!to || PT.why(t, free)) return false;
    PT.take(to, PT.NEED); run.coins -= PT.cost(to, free);
    PT.lift(t, '🔧');
    return true;
  };
  // one of PT.arms one rarity up (what it costs is the caller's: the bench's parts and coins, or the chisel). false when it is at the top
  PT.lift = function (t, icon) {
    const to = PT.toOf(t.def); if (!to) return false;
    const nd = G.armAt(t.def, to);
    if (t.it) { t.it.gun = Object.assign({}, t.it.gun, { rar: to }); IV.changed(t.c); }
    t.w.def = nd; t.w.ver = (t.w.ver || 0) + 1; t.w._sc = null; t.def = nd;
    G.weapons.dirty = true;
    G.ui.refreshWeapon(); G.ui.refreshItems(); P().recalc();
    G.ui.toast(`${icon || '🔧'} ${nd.icon} ${nd.name} が${G.RARITY[to].name}に上がった`, 'good');
    return true;
  };
  // the whetstone (金剛砥石, inventory.js IV.isChisel) on one of PT.arms: that weapon one rarity up and the chisel spent; nothing taken when
  // the weapon cannot go up. Returns '' when it went up, or why it did not
  PT.chiselWhy = (t) => (!t ? '武器がない' : PT.toOf(t.def) ? '' : t.def.mythic ? 'ミシックは上げられない' : t.def.id === G.BARE_MELEE ? '素手は上げられない' : 'もう一番上のレアリティ');
  PT.chisel = function (t, kit, from) {
    const why = PT.chiselWhy(t); if (why) return why;
    if (!PT.lift(t, '⚒️')) return 'もう一番上のレアリティ';
    kit.n--; if (kit.n <= 0 && from) IV.remove(from, kit); else if (from) IV.changed(from);
    G.sfx.mech('magIn', 0, 0.9); setTimeout(() => G.sfx.mech('click', 0, 0.8), 120);
    return '';
  };
  // three of a rarity -> one of the next
  PT.up = function (rr, free) {
    const r = PT.rOf(rr), to = r && PT.next(r), run = GM().run;
    if (!to || PT.count(r) < PT.NEED) return false;
    const cost = PT.upCost(to, free); if (run.coins < cost) return false;
    PT.take(r, PT.NEED); run.coins -= cost;
    IV.addParts(P(), to, 1, true);
    G.ui.toast(`🔩 ${G.PART_BY_ID[PT.id(r)].name}×${PT.NEED} → ${G.PART_BY_ID[PT.id(to)].name}`, 'good');
    return true;
  };

  // ---------------- the workbench ----------------
  const esc = U.esc, RC = (r) => G.ui.R(r), RNm = (r) => G.RARITY[r].name;
  const costTxt = (c) => (c ? `${U.fmt(c)}🪙` : '無料');
  PT.benchInfo = function (free) {
    const ready = PT.arms().filter((t) => !PT.why(t, free)).length, have = PT.total();
    return { icon: '🔧', name: free ? '部品の作業台（無料）' : '部品の作業台', rc: '#c8a878', cat: free ? '武器のレアリティ+1（無料・何度でも）' : '武器のレアリティ+1（有料）',
      desc: !have ? '部品を持っていない。亡骸や宝箱から見つかる。' : ready ? `上げられる武器 ${ready}` : `所持している部品 ${have}個`, action: '使う' };
  };
  // the numbers that change with the rarity, as the weapon hits in your hands (weapons.js gunView / meleeView): [name, value, pellets]
  const numsAt = (t, def) => {
    const Wp = G.weapons;
    if (t.kind === 'melee') { const v = Wp.meleeView(Object.assign({}, t.w, { def })); return [['威力', v.dmg], ['重撃', v.heavyDmg], ['毎秒ダメージ', v.dps]]; }
    const v = Wp.gunView(Object.assign({}, t.w, { def, _sc: null }));
    return [['威力', v.hit, v.pellets], ['毎秒ダメージ', v.dps]];
  };
  const numTxt = (x) => `${U.fmt(Math.round(x[1]))}${x[2] > 1 ? `<i>×${x[2]}</i>` : ''}`;
  const rowsOf = (a, b) => a.map((x, i) => `<div class="pb-sr"><span>${x[0]}</span><b>${numTxt(x)}</b><em>➜</em><b class="up">${numTxt(b[i])}</b><small>+${Math.round((b[i][1] / x[1] - 1) * 100)}%</small></div>`).join('');
  // the ladder of rarities: where the weapon stands, the step it would take
  const ladder = (d, to) => `<div class="pb-lad">${PT.R.map((r) => `<span class="${r === d.rarity ? 'now' : r === to ? 'to' : PT.R.indexOf(r) < PT.R.indexOf(d.rarity) ? 'past' : ''}" style="--rc:${RC(r)}">${RNm(r)}</span>`).join('<i></i>')}</div>`;
  const dots = (n) => `<span class="pb-dots">${Array.from({ length: PT.NEED }, (_, k) => `<em class="${k < Math.min(n, PT.NEED) ? 'on' : ''}"></em>`).join('')}</span>`;

  let selKey = null, done = null;
  PT.open = function (free) {
    const gm = GM(), UI = G.ui;
    gm.state = 'modal'; G.input.exitLock();
    let arms = PT.arms();
    if (!arms.some((t) => t.key === selKey)) { const r = arms.find((t) => !PT.why(t, free)) || arms.find((t) => t.w === P().weapons[P().wIdx]) || arms[0]; selKey = r ? r.key : null; }
    done = null;
    const s = UI.screen(`<div class="pb-wrap">
      <div class="pb-head"><div class="pb-title">🔧 部品の作業台<span class="pb-tag${free ? ' free' : ''}">${free ? '無料' : '有料'}</span></div><div class="pb-coins"></div></div>
      <div class="pb-rule">1つ上のレアリティの部品${PT.NEED}つで武器のレアリティ+1</div>
      <div class="pb-main"><div class="pb-list"></div><div class="pb-side"></div></div>
      <div class="pb-foot"><div class="pb-mix"><div class="pb-mh"><b>${PT.ICON} 部品の合成</b><span>同じレアリティの部品${PT.NEED}つを1つ上のレアリティの部品1つに</span></div><div class="pb-parts"></div></div><button class="btn" id="pb-close">閉じる</button></div></div>`, window.G_MOBILE ? 'pb-screen dim' : 'pb-screen');
    const wrap = s.querySelector('.pb-wrap'), list = wrap.querySelector('.pb-list'), side = wrap.querySelector('.pb-side'), strip = wrap.querySelector('.pb-parts');
    const hov = (root) => root.querySelectorAll('button').forEach((b) => { if (!b._hv) { b._hv = 1; b.addEventListener('mouseenter', () => G.sfx.ui('hover')); } });
    const close = () => { UI.clearScreen(); gm.resume(); };
    const byKey = (k) => arms.find((t) => t.key === k);
    // (each part of the screen is drawn by its own function, and only what a press changed is drawn again)
    const updCoins = () => { wrap.querySelector('.pb-coins').textContent = `🪙 ${U.fmt(gm.run.coins)}`; };
    const rowIn = (t) => {
      const d = t.def, to = PT.toOf(d), n = to ? PT.count(to) : 0, why = PT.why(t, free);
      return `<span class="pb-wi">${d.icon}</span><span class="pb-wn"><b>${esc(d.name)}</b><small>${esc(t.where)}</small></span>
        <span class="pb-wr"><em style="--rc:${RC(d.rarity)}">${RNm(d.rarity)}</em>${to ? `<i>➜</i><em style="--rc:${RC(to)}">${RNm(to)}</em>` : ''}</span>
        ${to ? `<span class="pb-wp">${dots(n)}<small>${Math.min(n, 99)}/${PT.NEED}</small></span>` : '<span class="pb-wp top">最上</span>'}`;
    };
    const updRow = (t) => { const b = list.querySelector(`[data-k="${t.key}"]`); if (!b) return; UI.put(b, rowIn(t)); b.style.setProperty('--rc', RC(t.def.rarity)); b.classList.toggle('ready', !PT.why(t, free)); b.classList.toggle('max', !PT.toOf(t.def)); };
    const drawList = () => {
      UI.put(list, arms.length ? arms.map((t) => `<button class="pb-w${t.key === selKey ? ' sel' : ''}" data-k="${t.key}"></button>`).join('') : '<div class="pb-empty">レアリティを上げられる武器なし</div>');
      for (const t of arms) updRow(t);
      list.querySelectorAll('[data-k]').forEach((b) => { b.onclick = () => { if (selKey === b.dataset.k) return; selKey = b.dataset.k; done = null; G.sfx.ui('click'); list.querySelectorAll('.pb-w').forEach((x) => x.classList.toggle('sel', x.dataset.k === selKey)); updSide(); }; });
      hov(list);
    };
    const updSide = () => {
      const t = byKey(selKey);
      if (!t) { UI.put(side, '<div class="pb-empty">武器を選択</div>'); return; }
      const d = t.def, to = PT.toOf(d), why = PT.why(t, free);
      const tr = G.traitInfo(d), atts = Object.values(t.w.atts || {}).filter((a) => G.ATT_BY_ID[a]).length;
      const keep = ['名前と形', t.kind === 'gun' ? '撃ち方' : '振り方', tr ? `固有効果（${tr.name}）` : d.traitDesc ? '固有効果' : '', atts ? `付いている部品${atts}個` : '', t.w.el || d.el ? '属性' : ''].filter(Boolean).join('・');
      const head = `<div class="pb-cn" style="--rc:${RC(d.rarity)}"><span class="pb-big">${d.icon}</span><div><b>${esc(d.name)}</b><small>${esc(d.cat || '')}・${esc(t.where)}</small></div></div>`;
      const fin = done && done.key === t.key ? `<div class="pb-done" style="--rc:${RC(done.to)}"><div class="pb-dh">${RNm(done.from)} ➜ <b>${RNm(done.to)}</b> に上がった</div>${rowsOf(done.a, done.b)}</div>` : '';
      let body;
      if (!to) {
        body = `${ladder(d, null)}<div class="pb-sec">今の数値</div>${numsAt(t, d).map((x) => `<div class="pb-sr"><span>${x[0]}</span><b>${numTxt(x)}</b></div>`).join('')}`;
      } else {
        const nd = G.armAt(d, to), n = PT.count(to), c = PT.cost(to, free);
        body = `${ladder(d, to)}<div class="pb-sec">上げると</div>${rowsOf(numsAt(t, d), numsAt(t, nd))}
          <div class="pb-keep">変わらない項目：${esc(keep)}</div>
          <div class="pb-need"><span class="pb-pi" style="--rc:${RC(to)}">${PT.ICON}</span><span>${RNm(to)}の部品</span><b class="${n >= PT.NEED ? 'ok' : 'short'}">${n}</b><i>/ ${PT.NEED}</i><span class="pb-cost">${costTxt(c)}</span></div>`;
      }
      side.classList.toggle('fin', !!fin);
      UI.put(side, `${head}${fin}${body}<div class="pb-act"><button class="btn primary" id="pb-raise"${why ? ' disabled' : ''}>${to ? `${RNm(to)}に上げる<small>${costTxt(PT.cost(to, free))}</small>` : '上げられない'}</button><div class="pb-why">${esc(why)}</div></div>`);
      side.querySelector('#pb-raise').onclick = () => {
        const tt = byKey(selKey); if (!tt) return;
        const d0 = tt.def, a = numsAt(tt, d0);
        if (!PT.raise(tt, free)) { G.sfx.ui('deny'); return; }
        G.sfx.ui('select');
        done = { key: tt.key, from: d0.rarity, to: tt.def.rarity, a, b: numsAt(tt, tt.def) };
        updCoins(); for (const x of arms) updRow(x); updParts(); updSide();
      };
      hov(side);
    };
    const updParts = () => {
      // (each step of the strip: the parts held of a rarity, then the press that makes three of them one of the next - what it costs and
      // what is short written on the button itself, as a phone shows no tooltip)
      UI.put(strip, PT.R.map((r) => {
        const n = PT.count(r), to = PT.next(r);
        const chip = `<div class="pb-p${n ? ' have' : ''}" style="--rc:${RC(r)}"><span class="pb-pn">${RNm(r)}</span><b>${n}</b></div>`;
        if (!to) return chip;
        const c = PT.upCost(to, free), short = Math.max(0, PT.NEED - n), poor = gm.run.coins < c, ok = !short && !poor;
        const why = short ? `あと${short}個` : poor ? 'コイン不足' : '';
        return chip + `<button class="pb-pu" data-up="${r}" style="--rc:${RC(to)}"${ok ? '' : ' disabled'}><span class="pb-ua">${PT.NEED}つ <i>➜</i> 1つ</span><span class="pb-uc${poor && !short ? ' poor' : ''}">${costTxt(c)}${why ? `<em>${why}</em>` : ''}</span></button>`;
      }).join(''));
      strip.querySelectorAll('[data-up]').forEach((b) => { b.onclick = () => { if (!PT.up(b.dataset.up, free)) { G.sfx.ui('deny'); return; } G.sfx.ui('select'); updCoins(); updParts(); for (const x of arms) updRow(x); updSide(); }; });
      hov(strip);
    };
    wrap.querySelector('#pb-close').onclick = () => { G.sfx.ui('back'); close(); };
    updCoins(); drawList(); updSide(); updParts(); hov(wrap);
  };
  // where the bench stands in this area (the levels set world.benchPos / world.benchFree)
  PT.benchPos = () => (G.world && G.world.benchPos) || null;
})();
