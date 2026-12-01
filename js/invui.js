'use strict';
// The one carry screen (Tab / B). Layout (1920x1080):
//   left   : status sheet (stats + boons)  -- or the chest / corpse you are searching
//   middle : armour column (head / chest / legs / feet) beside the weapons row, the hand slot + skills row and the big inventory
//            with the three special slots (grenades, healing, support) under it.
// Everything is drag & drop: items between grids, armour / attachments onto their sockets, guns and skills onto each other
// (that rearranges the keys). Drop an item outside the inventory and it is thrown on the ground. Details come as hover cards.
(function () {
  const IV = G.Inv, U = G.U;
  const UIV = (G.InvUI = {});
  let CS = 56, SC = 1;
  let root = null, P = null, GM = null, drag = null, tip = null, menu = null;
  // The screen is built once and kept. Closing parks it (fully transparent and let through by the pointer, its styles, layout and
  // paint kept) and every render patches in only what changed (G.ui.morph), so an opening or a change in the bag no longer builds and
  // lays out the whole screen. The Tab view and the looting view are two screens; the one not in use is kept off the page, so the
  // page never holds a stale copy that a lookup could find.
  let shown = false, warming = false, ghosting = false, scr = null, geo = '', cellRect = null;
  const screens = { tab: null, loot: null };
  UIV.isOpen = () => shown;
  const isMine = (c) => !!c && !!P && (c === P.bag || c.kind === 'spec');

  // ---------------- open / close ----------------
  function ensureRoot() {
    if (root) return;
    root = document.createElement('div'); root.id = 'inv-ui';
    root.style.willChange = 'opacity'; parkRoot(true); // (its own layer: showing it again is only a change of its opacity)
    G.ui.el.hud.appendChild(root); // inside the HUD layer, so the message areas (toasts, banners ...) can sit above the dark backdrop without being moved
    root.addEventListener('contextmenu', (e) => e.preventDefault());
    // (a right click on an item opens the menu in its own handler, which runs first: do not close it again here)
    root.addEventListener('pointerdown', (e) => { if (e.button === 2 && e.target.closest('.iv-it, .iv-wbox, .iv-eq')) return; if (!menu || !menu.contains(e.target)) closeMenu(); });
    window.addEventListener('resize', onResize);
  }
  function parkRoot(on) {
    if (on) { root.style.opacity = '0'; root.style.pointerEvents = 'none'; } else { root.style.removeProperty('opacity'); root.style.removeProperty('pointer-events'); }
  }
  UIV.open = function (cont, src) {
    P = G.player; GM = G.game;
    if (!P || !GM.run || P.dead) return;
    if (ghostEnd) ghostEnd(); // (the unseen drawing of the first area's fade put away first: invui ghost)
    IV.openCont = cont || null; IV.openSrc = src || null;
    if (GM.state === 'playing') { GM.state = 'inv'; G.input.exitLock(); }
    ensureRoot();
    const was = shown; shown = true;
    G.sfx.ui('open'); G.ui.showInteract(null); G.ui.holdRing(-1);
    if (!was && window.G_MOBILE && root.scrollTop) root.scrollTop = 0; // (the phone's screen scrolls: every opening starts at the top, as a new screen did)
    try { render(); } finally { parkRoot(false); }
  };
  function onResize() { if (shown && !drag) render(); }
  // build the screen once, silent and parked (the looting view, then the Tab view, which stays on the page), so the first real
  // opening only patches in what changed since. Called once per page from G.Warm.ui(), when the first run starts.
  UIV.warm = function () {
    if (shown || UIV._warm) return;
    P = G.player; GM = G.game; if (!P || !GM.run || P.dead) return;
    UIV._warm = true;
    const keepCont = IV.openCont, keepSrc = IV.openSrc, sfxUi = G.sfx.ui;
    G.sfx.ui = () => {};
    warming = true;
    try {
      ensureRoot();
      for (const cont of [IV.container(6, 4, '', 'box'), null]) {
        IV.openCont = cont; IV.openSrc = null;
        render(); root.offsetHeight;
      }
    } catch (e) {
      console.warn('inventory warm-up failed', e);
      if (scr) scr.remove(); scr = null; screens.tab = screens.loot = null; geo = ''; // (built again at the first opening)
    }
    try { G.StatusUI.unmount(); G.ui.statusSheet(false); } catch (e) { /* ignore */ }
    document.body.classList.remove('inv-open', 'inv-loot', 'inv-view');
    warming = false;
    G.sfx.ui = sfxUi; IV.openCont = keepCont; IV.openSrc = keepSrc;
  };
  // The Tab screen drawn once, all but invisible, while an area is made ready behind the black (warmup.js: the first area of a page).
  // Its first real opening held the page for 0.2 - 1.5 s: the browser made ready its own drawing of what it had never drawn (the
  // panels, the type, the status column, the weapon cards' pictures), and the game's frame waited on it. Drawn here as when open, but
  // not open: nothing is told it is (isOpen, the game's state, the pointer, a sound, the status sheet's own question UI.statusOpen),
  // the body is marked inv-ghost, not inv-open (the status column's look only: the messages that rise over the open inventory stay
  // where they are), at 0.2 % (under half a step of 255 on any pixel) and above the black, so that the browser does draw it. Done
  // when the frames come quickly again (3 s at most), or at once when the real inventory opens meanwhile.
  UIV.ghost = async function () {
    if (shown || UIV._ghost) return;
    P = G.player; GM = G.game; if (!P || !GM.run || P.dead) return;
    UIV._ghost = true;
    // (the screen built first, as the first run's own warm-up builds it - G.Warm.ui, called after this: its end puts the column away)
    UIV.warm();
    const t0 = performance.now(), frame = () => new Promise((ok) => requestAnimationFrame(() => ok()));
    const keepCont = IV.openCont, keepSrc = IV.openSrc, sfxUi = G.sfx.ui, ov = G.ui.el.statusOv;
    G.sfx.ui = () => {};
    ghosting = true; G.ui._ghost = true;
    try {
      ensureRoot(); IV.openCont = null; IV.openSrc = null;
      render();
      root.style.opacity = '0.002';
      ov.style.setProperty('opacity', '0.002', 'important'); ov.style.setProperty('pointer-events', 'none', 'important');
    } catch (e) { console.warn('inventory ghost failed', e); }
    G.sfx.ui = sfxUi; IV.openCont = keepCont; IV.openSrc = keepSrc;
    // (put away when the frames come quickly again, or at once when the inventory or the status sheet is to be shown for real)
    let done = false;
    const end = (ghostEnd = () => {
      if (done) return;
      done = true; ghostEnd = null;
      if (!shown) { G.ui.statusSheet(false); G.StatusUI.unmount(); parkRoot(true); }
      ov.style.removeProperty('opacity'); ov.style.removeProperty('pointer-events');
      document.body.classList.remove('inv-ghost');
      ghosting = false; G.ui._ghost = false;
      UIV.ghostMs = Math.round(performance.now() - t0);
    });
    try {
      // (at least six frames drawn, the time limit counted from the first: the area's own warm-up can hold the first frame for seconds)
      for (let i = 0, quick = 0, last = 0, tf = 0; (i < 6 || quick < 3) && !done; i++) { await frame(); const t = performance.now(); if (!tf) tf = t; quick = last && t - last < 30 ? quick + 1 : 0; last = t; if (i >= 5 && t - tf > 3000) break; }
    } finally { end(); }
  };
  let ghostEnd = null;
  UIV.endGhost = () => { if (ghostEnd) ghostEnd(); };
  UIV.close = function () {
    if (!shown) return;
    if (drag) endDrag(null);
    closeMenu(); hideTip();
    shown = false;
    parkRoot(true);
    G.ui.statusSheet(false); G.StatusUI.unmount();
    document.body.classList.remove('inv-open', 'inv-loot'); // (the scale --s stays set: only the inventory's own parts read it)
    if (IV.openSrc && IV.openSrc.onClose) IV.openSrc.onClose();
    IV.openCont = null; IV.openSrc = null;
    if (G.game.state === 'inv') G.game.resume();
    G.sfx.ui('click');
    if (UIV.viewOnly) { const back = UIV._peekBack; UIV.viewOnly = false; UIV._peekBack = null; document.body.classList.remove('inv-view'); if (back) back(); }
  };
  UIV.toggle = () => (shown ? UIV.close() : UIV.open(null));
  // look-only inventory over a forced choice (a boon pick, a transmutation result): nothing can be moved, used, equipped or dropped,
  // so going back and forth never changes what is on offer or what the choice will consume; closing it calls onBack
  UIV.viewOnly = false;
  UIV.peek = function (onBack) {
    if (shown) return;
    UIV.viewOnly = true; UIV._peekBack = onBack || null;
    UIV.open(null);
    if (!shown) { UIV.viewOnly = false; UIV._peekBack = null; if (onBack) onBack(); }
  };
  // walking (or being knocked) away from the corpse / chest you are looting closes it: a body's middle lies a metre or two off its feet, so it gets more room
  UIV.tick = function () {
    if (!shown || !IV.openCont || !IV.openSrc || drag) return;
    const s = IV.openSrc, at = s.e ? s.e.pos : s.pos; if (!at || !P) return;
    if (Math.hypot(P.pos.x - at.x, P.pos.z - at.z) > (s.e ? 5.5 : 4.5) || Math.abs(P.pos.y - at.y) > 3.5) {
      UIV.close();
      G.ui.toastSmall(s.e ? '💀 亡骸から離れた' : '📦 宝箱から離れた');
    }
  };
  // While the inventory is closed, a change in your own bag or pockets (a pickup, an item used) is patched into the parked Tab screen
  // when the page is idle, so the next opening finds those cells done (a patch touches only the cells that changed). The status
  // sheet, the page's classes and the 3D previews are left to the opening.
  let bgDue = false, bgRender = false;
  const idle = window.requestIdleCallback || ((f) => setTimeout(f, 300));
  function bgLater() {
    if (bgDue || !root || !screens.tab) return;
    bgDue = true;
    idle(() => {
      bgDue = false;
      if (shown || drag || scr !== screens.tab || IV.openCont) return;
      P = G.player; GM = G.game; if (!P || !GM.run || P.dead) return;
      bgRender = true;
      try { render(); } catch (e) { /* the opening renders it again */ } finally { bgRender = false; G.StatusUI.drop(); }
    }, { timeout: 2000 });
  }
  IV.onChange = (c) => { if (shown) { if (!drag) render(); } else if (c && G.player && (c === G.player.bag || c.kind === 'spec')) bgLater(); };

  // ---------------- render ----------------
  const R = (r) => G.ui.R(r || 'common');
  const px = (n) => Math.round(n) + 'px';
  // what a thing is for, read from its data so a new item sorts itself: 'val' (sold for coins), 'use' (spent: its use is
  // 'heal', 'throw' or 'boost' - everything else that is used up), 'gear' (worn, mounted, wielded or built with).
  // The cell shows it by its ground and a mark in the top-left corner (css: item kinds); the rarity keeps the frame.
  UIV.kindOf = function (it) {
    if (!it) return null;
    if (it.type === 'valuable') return { k: 'val' };
    if (it.type === 'item') { const d = IV.def(it); return { k: 'use', u: d && d.cat === 'grenade' ? 'throw' : d && d.cat === 'heal' ? 'heal' : 'boost' }; }
    return { k: 'gear' };
  };
  UIV.kindCls = function (it) { const k = UIV.kindOf(it); return !k ? '' : k.u ? 'k-' + k.k + ' u-' + k.u : 'k-' + k.k; };
  // the filter over the bag: everything not of the picked kind is dimmed where it lies (nothing moves, so places stay learnt)
  const KINDS = [['all', '全部'], ['gear', '装備'], ['use', '消耗品'], ['val', 'トレジャー']];
  let KF = 'all';
  function kindBar() {
    return `<div class="iv-kf" role="tablist">${KINDS.map(([k, n], i) => `<button class="${k === KF ? 'on' : ''}" data-kf="${k}" title="${n}を明るく表示（${i + 1} キー）"><i class="kfm k-${k}${k === 'use' ? ' u-heal' : ''}"></i>${n}<small>${i + 1}</small></button>`).join('')}</div>`;
  }
  function setKf(k) {
    if (!shown || !KINDS.some((o) => o[0] === k)) return;
    KF = k;
    const sc = root.querySelector('.iv-screen'); if (sc) sc.dataset.kf = k;
    root.querySelectorAll('.iv-kf button').forEach((b) => b.classList.toggle('on', b.dataset.kf === k));
    if (scr) for (const n of ['invh', 'kf']) if (scr._sec[n]) scr._sec[n]._h = null; // (their buttons were changed here: the next render compares them again)
    G.sfx.ui('click');
  }
  UIV.setKind = setKf;
  function itemEl(it, where, cell) {
    cell = cell || CS;
    const d = IV.def(it); if (!d) return '';
    const [w, h] = IV.size(it);
    const big = Math.min(w, h);
    const ench = it.ench && it.ench.length ? `<i class="iv-ench">${'✦'.repeat(it.ench.length)}</i>` : '';
    const fit = it.type === 'att' && attFits(it);
    const dur = it.type === 'armor' ? durBar(it) : IV.isArm(it) ? G.ui.forgeBar((it.gun && it.gun.lv) || 0, G.ui.forgeCap(d), 0, 'thin') : ''; // (a weapon: its forge level against the cap)
    return `<div class="iv-it t-${it.type} ${UIV.kindCls(it)}${fit ? ' iv-fit' : ''}" data-uid="${it.uid}" data-where="${where}" style="--rc:${R(d.rarity)};left:${it.x * cell}px;top:${it.y * cell}px;width:${w * cell - 3}px;height:${h * cell - 3}px">
      <span class="iv-ic" style="font-size:${px((big >= 2 ? 0.8 : 0.56) * cell)}">${it.type === 'armor' ? G.armorIcon(d) : d.icon}</span>${G.Elem.badge(G.Elem.itemTag(it))}${it.n > 1 ? `<b class="iv-n">${it.n}</b>` : ''}${it.type === 'armor' ? `<em class="iv-def">🛡${d.def}</em>` : ''}${fit ? '<b class="iv-fitb">装着可</b>' : ''}${ench}${it.type === 'valuable' ? `<em class="iv-val">${U.fmt(IV.value(it))}</em>` : ''}${dur}</div>`;
  }
  // armour durability: a thin bar along the bottom of the cell (green > amber > red)
  function durBar(it) {
    const f = IV.durFrac(it), col = f > 0.5 ? '#6ee06a' : f > 0.2 ? '#f0b040' : '#ff4a3a';
    return `<i class="iv-dur" style="--f:${f.toFixed(3)};--dc:${col}"></i>`;
  }
  // an attachment that would be a free upgrade: some gun has its socket empty and can take it
  // the weapon behind a socket key: '0' / '1' = the guns, 'm' = the melee weapon (its 属性コア socket)
  const slotW = (i) => (i === 'm' ? P.melee : G.weapons.gunSlots()[+i]);
  const armsAll = () => [...G.weapons.gunsInOrder(), P.melee].filter(Boolean);
  // (a render looks these up for every cell and socket: what they need is gathered once per render, in AC)
  let AC = null;
  function attCtx() {
    const atts = [];
    for (const q of P.bag.items) if (q.type === 'att') atts.push(q);
    if (IV.openCont) for (const q of IV.openCont.items) if (q.type === 'att') atts.push(q);
    return { arms: armsAll(), atts, fit: new Map() };
  }
  function attFits(it) {
    const a = G.ATT_BY_ID[it.id]; if (!a) return false;
    if (!AC) return armsAll().some((w) => !w.atts[a.slot] && G.attOk(a, w));
    let f = AC.fit.get(it.id);
    if (f === undefined) { f = AC.arms.some((w) => !w.atts[a.slot] && G.attOk(a, w)); AC.fit.set(it.id, f); }
    return f;
  }
  // an empty socket that a part in the bag (or in what is being looted) would go into
  function wantsOne(w, sl) {
    const A = G.ATT_BY_ID, list = AC ? AC.atts : [...P.bag.items, ...(IV.openCont ? IV.openCont.items : [])];
    return list.some((q) => { const qa = q.type === 'att' && A[q.id]; return qa && qa.slot === sl && G.attOk(qa, w); });
  }
  function gridEl(c, key, cell) {
    cell = cell || CS;
    return `<div class="iv-grid${cell < 34 ? ' sm' : ''}" data-grid="${key}" data-cs="${cell}" style="width:${c.cols * cell}px;height:${c.rows * cell}px;--cs:${cell}px">${c.items.map((it) => itemEl(it, key, cell)).join('')}</div>`;
  }
  function eqBox(S, cls) {
    const it = P.equip[S.id], d = it && IV.def(it);
    return `<div class="iv-eq ${cls || ''}${it ? ' on' : ''}" data-eq="${S.id}" style="--rc:${d ? R(d.rarity) : '#3a332a'}">
      <span class="iv-eql">${S.name}</span>${IV.locked(P, S.id) ? '<b class="iv-eqlock" title="自動で替えない">🔒</b>' : ''}${it ? `<div class="iv-it t-armor" data-uid="${it.uid}" data-where="eq:${S.id}" style="--rc:${R(d.rarity)};position:relative;width:100%;height:100%"><span class="iv-ic" style="font-size:${px(CS * 0.95)}">${G.armorIcon(d)}</span><em class="iv-def">🛡${d.def}</em>${it.ench && it.ench.length ? `<i class="iv-ench">${'✦'.repeat(it.ench.length)}</i>` : ''}${durBar(it)}</div>` : `<span class="iv-ghosticon">${S.icon}</span>`}</div>`;
  }
  // the melee weapon's one socket: the 属性コア (closed on a weapon with an element of its own, absent on bare hands)
  function meleeCore(m) {
    if (!m || m.id === (G.BARE_MELEE || 'fists')) return '';
    const A = G.ATT_BY_ID, S = G.ATT_SLOTS.core, id = m.atts && m.atts.core, a = id && A[id];
    if (!a && G.ownEl(m)) { const E = G.Elem.BY[m.def.el]; return `<div class="iv-asg iv-masg"><div class="iv-as iv-lock" data-as="m:core" title="${E.name}属性を持つ武器なので、属性コアは付けられない" style="--rc:${E.col}"><span class="iv-asl">${E.icon}</span></div></div>`; }
    const want = !a && wantsOne(m, 'core');
    return `<div class="iv-asg iv-masg"><div class="iv-as${a ? ' on' : ''}${want ? ' iv-fitslot' : ''}" data-as="m:core" style="--rc:${a ? R(a.rarity) : '#3a332a'}">${a ? `<div class="iv-it t-att" data-uid="0" data-where="as:m:core" style="--rc:${R(a.rarity)};position:relative;width:100%;height:100%"><span class="iv-ic" style="font-size:${px(CS * 0.5)}">${a.icon}</span></div>` : `<span class="iv-asl">${S.icon}<small>${S.name}</small></span>`}</div></div>`;
  }
  function weaponBoxes() {
    const W = G.weapons, guns = W.gunSlots(), A = G.ATT_BY_ID;
    const out = [0, 1].map((i) => {
      const w = guns[i];
      if (!w) return `<div class="iv-wbox empty" data-wslot="${i}"><div class="iv-wh"><kbd>${G.K('w' + (i + 1))}</kbd><span class="wnm"><b class="dim">— 武器スロット —</b></span></div></div>`;
      const cells = Object.keys(G.ATT_SLOTS).map((sl) => {
        const id = w.atts[sl], a = id && A[id], S = G.ATT_SLOTS[sl];
        // a weapon with an element of its own: its 属性コア slot is closed
        if (sl === 'core' && !a && G.ownEl(w)) { const E = G.Elem.BY[w.el || w.def.el]; return `<div class="iv-as iv-lock" data-as="${i}:${sl}" title="${E.name}属性を持つ武器なので、属性コアは付けられない" style="--rc:${E.col}"><span class="iv-asl">${E.icon}</span></div>`; }
        const want = !a && wantsOne(w, sl);
        return `<div class="iv-as${a ? ' on' : ''}${want ? ' iv-fitslot' : ''}" data-as="${i}:${sl}" style="--rc:${a ? R(a.rarity) : '#3a332a'}">${a ? `<div class="iv-it t-att" data-uid="0" data-where="as:${i}:${sl}" style="--rc:${R(a.rarity)};position:relative;width:100%;height:100%"><span class="iv-ic" style="font-size:${px(CS * 0.5)}">${a.icon}</span></div>` : `<span class="iv-asl">${S.icon}<small>${S.name}</small></span>`}</div>`;
      }).join('');
      const dps = Math.round(W.gunDps(w)); // (same number as the status screen: 与ダメ included)
      return `<div class="iv-wbox" data-wslot="${i}" style="--rc:${R(w.def.rarity)}"><div class="iv-wh"><kbd>${i + 1}</kbd><span class="wnm"><b style="color:${R(w.def.rarity)}">${U.esc(w.def.name)}${w.lv ? ' +' + w.lv : ''}${G.Elem.badge(w, 'in')}</b><small>${U.esc(w.def.cat || '')}</small>${G.ui.forgeBar(w.lv, G.ui.forgeCap(w))}</span><span class="wdps"><b>${dps}</b><small>DPS</small></span></div><div class="iv-wpv">${G.StatusUI.preview('gun', w.def, w.atts)}</div><div class="iv-asg">${cells}</div></div>`;
    });
    const m = P.melee, md = m.def, mv = W.meleeView(m), mfx = W.meleeFx ? W.meleeFx(md) : [];
    out.push(`<div class="iv-wbox mel" data-melee="1" style="--rc:${R(md.rarity)}"><div class="iv-wh"><kbd>${G.K('w3')}</kbd><span class="wnm"><b style="color:${R(md.rarity)}">${U.esc(md.name)}${m.lv ? ' +' + m.lv : ''}${G.Elem.badge(m, 'in')}</b><small>${U.esc(md.cat || '')}${md.id === (G.BARE_MELEE || 'fists') ? '・素手' : mfx.length ? ' · ' + U.esc(mfx[0]) : ''}</small>${md.id === (G.BARE_MELEE || 'fists') ? '' : G.ui.forgeBar(m.lv, G.ui.forgeCap(m))}</span><span class="wdps"><b>${Math.round(mv.dps)}</b><small>DPS</small></span></div><div class="iv-wpv">${G.StatusUI.preview('melee', md)}</div>${meleeCore(m)}
      <div class="iv-mst"><div><small>ダメージ</small><b>${Math.round(mv.dmg)}</b></div><div><small>ヘビーアタック</small><b>${Math.round(mv.heavyDmg)}</b></div><div><small>間隔</small><b>${mv.swing.toFixed(2)}s</b></div><div><small>リーチ</small><b>${mv.range}m</b></div></div></div>`);
    return out.join('');
  }
  function skillBoxes() {
    const A = G.abilities, out = [];
    P.skills.forEach((sk, i) => {
      const key = G.input.skillKey(i);
      if (!sk) { out.push(`<div class="iv-sk empty${i === 0 ? ' ult' : ''}" data-sk="${i}"><kbd>${key}</kbd><span class="snm dim">— 空き —</span></div>`); return; }
      const ready = A.ready(sk), st = sk.maxCharges ? `${sk.charges}/${sk.maxCharges}` : ready ? 'READY' : `${Math.ceil(sk.cd)}s`;
      out.push(`<div class="iv-sk${i === 0 ? ' ult' : ''}" data-sk="${i}" style="--rc:${R(sk.def.rarity)}"><kbd>${key}</kbd><span class="sic">${sk.def.icon}${G.Elem.badge(sk.def)}</span><span class="snm">${U.esc(sk.def.name)}</span><span class="sst${ready ? ' ok' : ''}">${A.lvHTML(sk) ? A.lvHTML(sk) + ' · ' : ''}${st}</span></div>`);
    });
    const pi = P.pileInfo();
    out.push(`<div class="iv-sk fixed" data-sk="pile" style="--rc:var(--gold2)"><kbd>${G.input.keyName('crouch')}</kbd><span class="sic">🔨</span><span class="snm">パイルドライバー</span><span class="sst${P.pileReady() ? ' ok' : ''}">Lv${pi.lvl + 1} · ${P.pileReady() ? 'READY' : Math.ceil(P.pileCd) + 's'}</span></div>`);
    return out.join('');
  }
  // the contracted mercenary under the armour column: Lv, HP (with the locked part), XP. Hover for the full numbers.
  function mercChip() {
    const R2 = G.Rooms2, m = GM.run && GM.run.merc; if (!R2 || !m || m.left <= 0 || !R2.mercStats) return '';
    const s = R2.mercStats(m), a = R2.mercAlly, hp = a ? a.hp : s.cap, need = m.lv >= R2.MERC.cap ? 0 : R2.mercNeed(m.lv), down = a && a.down > 0;
    return `<div class="iv-merc${down ? ' down' : ''}" data-merc="1"><div class="mc-h"><span>${s.d.icon}</span><b>Lv${m.lv}</b><small>残${m.left}</small></div><div class="pa-hp"><div style="width:${U.clamp(hp / s.full, 0, 1) * 100}%"></div>${s.downs ? `<i class="pa-lock" style="width:${Math.min(100, s.downs * 25)}%"></i>` : ''}<span>${down ? (a.down === Infinity ? '戦闘不能' : 'ダウン ' + Math.ceil(a.down) + '秒') : Math.ceil(hp) + '/' + s.cap}</span></div><div class="pa-xp"><div style="width:${need ? U.clamp((m.xp || 0) / need, 0, 1) * 100 : 100}%"></div><span>${need ? 'XP ' + (m.xp || 0) + '/' + need : 'XP MAX'}</span></div></div>`;
  }
  // the two screens' frames: the parts marked data-p are patched one by one (each only when its markup changed)
  const INV_PANEL = (loot) => `<div class="iv-panel iv-invpanel"><div class="iv-ph" data-p="invh"></div>${loot ? '<div class="iv-kfrow" data-p="kf"></div>' : ''}<div class="iv-bagwrap" data-p="bag"></div><div class="iv-specs" data-p="specs"></div></div>`;
  function makeScreen(loot) {
    const t = document.createElement('template');
    t.innerHTML = loot
      ? `<div class="iv-screen loot"><div class="iv-lootrow"><div class="iv-panel iv-eqpanel" data-p="eq"></div>${INV_PANEL(true)}<div class="iv-panel iv-contp" data-p="cont"></div></div><div class="iv-lootnote" data-p="note"></div></div>`
      : `<div class="iv-screen"><div class="iv-cell-st"></div><div class="iv-armorcol" data-p="arm"></div><div class="iv-weaprow" data-p="weap"></div><div class="iv-foot-wrap" data-p="foot"></div><div class="iv-skillrow" data-p="skill"></div>${INV_PANEL(false)}</div>`;
    const s = t.content.firstElementChild; s._sec = {};
    s.querySelectorAll('[data-p]').forEach((n) => { s._sec[n.dataset.p] = n; n.removeAttribute('data-p'); });
    return s;
  }
  function patch(el, html) { if (el._h !== html) { G.ui.morph(el, html); el._h = html; } }
  function setAttr(el, k, v) { if (el.getAttribute(k) !== v) el.setAttribute(k, v); }
  // listeners go on the cells once: a patch keeps the cells that did not change (with theirs) and brings in new ones without
  function wireAll(s) {
    for (const el of s.querySelectorAll('.iv-it, .iv-pt, .iv-wbox, .iv-sk, .iv-merc, .iv-eq[data-eq]')) {
      if (el._w) continue;
      el._w = 1;
      const c = el.classList;
      if (c.contains('iv-it')) wire(el);
      else if (c.contains('iv-eq')) wireEq(el);
      else if (c.contains('iv-pt')) wirePart(el);
      else if (c.contains('iv-sk')) wireBox(el, 's');
      else if (c.contains('iv-merc')) wireMerc(el);
      else if (el.hasAttribute('data-wslot')) wireBox(el, 'w');
      else if (el.hasAttribute('data-melee')) wireBox(el, 'm');
    }
  }
  function wireMerc(el) {
    el.addEventListener('mouseenter', (e) => { if (!drag) showTip(G.Rooms2.mercTip(), e, false); });
    el.addEventListener('mousemove', (e) => { if (!drag && tip) placeTip(e); });
    el.addEventListener('mouseleave', hideTip);
  }
  // what a drag left on the cells (lit targets, the drop outline, the repair / forge previews): taken off when it ends, as a new
  // screen had none of it
  function clearMarks() {
    if (!scr) return;
    scr.querySelectorAll('.iv-hl, .iv-kitnote').forEach((n) => n.remove());
    scr.querySelectorAll('.iv-dur.iv-mend').forEach((n) => { n.classList.remove('iv-mend'); n.style.removeProperty('--pf'); });
    scr.querySelectorAll('.iv-glow, .hover').forEach((n) => n.classList.remove('iv-glow', 'hover'));
  }
  function render() {
    if (!root || (!shown && !warming && !bgRender && !ghosting)) return;
    closeMenu(); // (a menu was thrown away with the old screen: it may point at an item that has moved)
    const loot = !!IV.openCont, C = IV.openCont;
    // layout: sizes come from the window so nothing is wasted (1920x1080 = 1.0)
    // phone: a taller virtual screen (the root scrolls) and no status column - the status sheet stays in the pause menu
    const MB = !!window.G_MOBILE;
    const Wd = innerWidth, Ht = MB ? Math.max(innerHeight, 520) : innerHeight;
    SC = MB ? Math.max(0.3, Math.min(1, Math.min(Wd / 1920, Ht / 1080))) : Math.max(0.62, Math.min(1.6, Math.min(Wd / 1920, Ht / 1080)));
    const padX = Wd * 0.02, padY = Ht * 0.03, gap = Math.round(10 * SC);
    const IW = Wd - 2 * padX, IH = Ht - 2 * padY;
    const sw = MB ? 0 : Math.round(IW * 0.25), aw = Math.round(IW * 0.095), mw = IW - sw - aw - 2 * gap;
    const footH = Math.round(24 * SC), hW = Math.round(IH * 0.31), hS = Math.round(IH * 0.15), hI = IH - hW - hS - footH - 3 * gap;
    CS = Math.floor(Math.max(24, 0.9 * Math.min((mw - 30 * SC) / IV.BAG[0], (hI - 86 * SC) / (IV.BAG[1] + 1))));
    // looting: only the inventory, big and centred (bag next to the chest / corpse) so it never looks like the Tab screen
    // (the bag panel has a row of kind filters over the bag here: 30 px of the height are kept for it)
    if (loot) CS = Math.floor(Math.max(26, Math.min((IW * 0.95 - 90 * SC - 250 * SC) / (IV.BAG[0] + C.cols * 1.3), (IH * 0.88 - 180 * SC) / (IV.BAG[1] + 1), (IH * 0.88 - 150 * SC) / (C.rows * 1.3))));
    // (the scale is written only when it changed: a new value restyles the whole page)
    const sv = (MB ? Math.max(SC, 0.5) : SC).toFixed(3);
    if (!bgRender) {
      if (document.body.style.getPropertyValue('--s') !== sv) document.body.style.setProperty('--s', sv);
      document.body.classList.add(ghosting && !shown ? 'inv-ghost' : 'inv-open');
      document.body.classList.toggle('inv-loot', loot);
      document.body.classList.toggle('inv-view', UIV.viewOnly);
      // the status column first: its sheet is made before the weapon previews below are queued (statusHTML starts a new queue)
      if (loot || MB) G.ui.statusSheet(false); else G.ui.statusSheet(true);
    }
    AC = attCtx();
    try {
      const st = P.stats, def = st.defense || 0;
      const SL = G.ARMOR_SLOT_BY_ID;
      const valTotal = P.bag.items.filter((o) => o.type === 'valuable').reduce((s, o) => s + IV.value(o), 0);
      const specs = IV.SPEC.map((S) => `<div class="iv-spec" data-spec="${S.id}"><div class="iv-sph"><span>${S.icon} ${S.name}</span><kbd>${G.K(S.key)}</kbd></div>${gridEl(P.spec[S.id], 'spec:' + S.id)}</div>`).join('') + (loot ? '' : partsBox());
      // the screen of this view on the page (the other one kept off it)
      const s = screens[loot ? 'loot' : 'tab'] || (screens[loot ? 'loot' : 'tab'] = makeScreen(loot)), sec = s._sec;
      if (scr !== s) { if (scr) scr.remove(); if (G.Icons.refresh) G.Icons.refresh(s); root.insertBefore(s, root.firstChild); scr = s; } // (refresh: drawings in the screen kept off the page take the bitmaps made meanwhile)
      setAttr(s, 'data-kf', KF);
      setAttr(s, 'style', loot ? `--cs:${CS}px;--gap:${gap}px;width:${IW}px;height:${IH}px;left:${padX}px;top:${padY}px` : `--cs:${CS}px;--sw:${sw}px;--aw:${aw}px;--hw:${hW}px;--hs:${hS}px;--ft:${footH}px;--gap:${gap}px;width:${IW}px;height:${IH}px;left:${padX}px;top:${padY}px`);
      // (the kind filter: in the title line of the Tab screen; on a line of its own when looting, where the title line holds the parts)
      patch(sec.invh, `<b>🎒 インベントリ</b>${loot ? partsBox(true) : kindBar()}<span>${P.bag.items.length}個　·　トレジャーの価値 <b>${U.fmt(valTotal)}</b>🪙${UIV.viewOnly ? '' : '<button class="iv-sort" id="iv-sort" title="種類 → レアリティ順に並べて左上へ詰める">⇅ 整理</button>'}</span>`);
      if (loot) patch(sec.kf, kindBar());
      patch(sec.bag, gridEl(P.bag, 'bag'));
      patch(sec.specs, specs);
      if (loot) {
        patch(sec.eq, `<div class="iv-ph"><b>🛡 装備</b><span>防御 <b>${Math.round(def)}</b></span></div><div class="iv-eqgrid">${eqBox(SL.head, 'head')}${eqBox(SL.chest)}${eqBox(SL.hands)}${eqBox(SL.legs)}${eqBox(SL.feet)}</div>`);
        patch(sec.cont, `<div class="iv-ph"><b>${C.kind === 'corpse' ? '💀 ' + U.esc(C.name) + 'の亡骸' : '📦 ' + U.esc(C.name)}</b><button class="btn small" id="iv-all">すべて取る</button></div><div class="iv-contbody">${gridEl(C, 'cont', Math.round(CS * 1.3))}</div>`);
        patch(sec.note, `ドラッグで移動・入れ替え　<b>ダブルクリック</b> 反対側へ移す／使う　<b>右クリック</b> メニュー　<b>R</b> 回転　<b>1〜4</b> 種類で絞る　<b>${G.K('interact')}</b>・<b>Esc</b> 閉じる　（装備の確認は ${G.K('status')} キー）`);
      } else {
        const help = `<div class="iv-hs"><span>🛡 防御 <b>${Math.round(def)}</b></span><span>⚖ 重さ <b>${(st.weight || 0).toFixed(1)}</b></span></div>`;
        const foot = UIV.viewOnly ? `<div class="iv-foot"><b>👁 確認のみ</b>（ここでは移動・使用・装備はできません）　<b>${G.K('status')}</b>・<b>Esc</b>・<button class="btn small" id="iv-peekback">↩ 選択画面に戻る</button></div>` : `<div class="iv-foot">ドラッグで移動・入れ替え　<b>R</b> 回転　<b>右クリック</b> メニュー（武器は長押しで捨てる）　<b>ダブルクリック</b> 使う／装備　<b>Shift+クリック</b> 反対側へ　枠の外へドラッグ＝捨てる　<b>${G.K('status')}</b>・<b>Esc</b> 閉じる</div>`;
        patch(sec.arm, `${eqBox(SL.head, 'head')}${eqBox(SL.chest)}${eqBox(SL.legs)}${eqBox(SL.feet)}${help}${mercChip()}`);
        patch(sec.weap, weaponBoxes());
        patch(sec.foot, foot);
        patch(sec.skill, `${eqBox(SL.hands, 'hand')}<div class="iv-sks">${skillBoxes()}</div>`);
      }
      wireAll(s);
      const pb = s.querySelector('#iv-peekback'); if (pb) pb.onclick = () => UIV.close();
      const srt = s.querySelector('#iv-sort');
      if (srt) srt.onclick = () => { closeMenu(); IV.acts = (IV.acts || 0) + 1; const ok = IV.sortContainer(P.bag); G.sfx.ui(ok ? 'select' : 'deny'); if (!ok) G.ui.toastSmall('🎒 並べ替えできなかった'); render(); };
      const all = s.querySelector('#iv-all');
      if (all) all.onclick = () => { takeAll(); };
      s.querySelectorAll('.iv-kf button').forEach((b) => { b.onclick = () => { closeMenu(); setKf(b.dataset.kf); }; });
      // the status sheet fills the left cell (it lives in the HUD layer, so it is placed over it). The cell only moves with the
      // window: it is measured (which makes the page lay out at once) only when the window changed, not at every opening
      if (!loot && !MB && !bgRender) {
        const key = Wd + 'x' + Ht;
        if (geo !== key || !cellRect) {
          const r = s.querySelector('.iv-cell-st').getBoundingClientRect(), rc = { left: r.left, top: r.top, width: r.width, height: r.height };
          if (r.width > 0) { cellRect = rc; geo = key; } // (not kept while the page is not laid out: the HUD hidden)
          G.ui.statusPlace(rc);
        } else G.ui.statusPlace(cellRect);
      }
    } finally { AC = null; }
    if (!bgRender) G.StatusUI.mount(root);
  }
  // ---------------- weapon parts: a row of counts by rarity (they take no cell; parts.js / inventory.js P.parts) ----------------
  // (looting: a strip in the inventory's title line, so the bag panel keeps the width of the bag and the corpse still fits beside it)
  function partsBox(strip) {
    const PT = G.Parts; if (!PT || !PT.R.length) return '';
    const chips = PT.R.map((r) => { const n = PT.count(r); return `<button class="iv-pt${n ? ' have' : ''}${n >= PT.NEED ? ' ok' : ''}" data-pr="${r}" style="--rc:${R(r)}"><span class="iv-pti">${PT.ICON}</span><b>${n}</b></button>`; }).join('');
    if (strip) return `<div class="iv-parts iv-ptstrip"><em>ウェポンパーツ</em>${chips}</div>`;
    return `<div class="iv-spec iv-parts" data-spec="parts"><div class="iv-sph"><span>${PT.ICON} ウェポンパーツ</span></div><div class="iv-ptrow">${chips}</div></div>`;
  }
  function partTip(r) {
    const PT = G.Parts, d = G.PART_BY_ID[PT.id(r)], n = PT.count(r);
    return `<div class="ivt-h" style="color:${R(r)}">${d.icon} ${U.esc(d.name)}</div><div class="ivt-s">${G.RARITY[r].name} · ウェポンパーツ（枠を取らない）${n ? ` · ×${n}` : ''}</div><div class="ivt-d">${U.esc(d.desc)}</div>`
      + `<div class="ivt-r">${n >= PT.NEED ? `<b style="color:${R(r)}">${PT.NEED}つ揃っている</b> — ワークベンチで武器にできる` : `ワークベンチで武器にするには あと <b>${PT.NEED - n}</b> 個`}</div><div class="ivt-v">売値 ${U.fmt(IV.value(IV.make('part', d.id, 1)))}🪙／1個${UIV.viewOnly ? '' : '　クリックでメニュー（捨てる）'}</div>`;
  }
  // throw parts on the ground / put them in what is being looted
  function partOut(r, k, into) {
    const PT = G.Parts, it = IV.make('part', PT.id(r), k);
    if (!IV.takeParts(P, r, k)) { G.sfx.ui('deny'); return; }
    if (into) { const left = IV.put(into, it); if (left > 0) { IV.addParts(P, r, left, true); G.sfx.ui('deny'); G.ui.toastSmall('入りきらない'); } else G.sfx.ui('click'); }
    else { IV.dropToGround(it, P.pos.clone().add(new THREE.Vector3(0, 0.4, 0)).addScaledVector(P.forward().setY(0).normalize(), 0.9)); G.sfx.ui('click'); G.ui.toastSmall(`🗑️ ${G.PART_BY_ID[PT.id(r)].name}${k > 1 ? ` ×${k}` : ''} を捨てた`); }
    render();
  }
  function wirePart(el) {
    el.addEventListener('mouseenter', (e) => { if (!drag) showTip(partTip(el.dataset.pr), e); });
    el.addEventListener('mousemove', (e) => { if (!drag && tip) placeTip(e); });
    el.addEventListener('mouseleave', hideTip);
    el.addEventListener('contextmenu', (e) => e.preventDefault());
    el.addEventListener('click', (e) => {
      if (UIV.viewOnly) return;
      const r = el.dataset.pr; // (read when clicked: the chip is kept from render to render)
      closeMenu(); hideTip();
      const n = G.Parts.count(r); if (!n) { G.sfx.ui('deny'); return; }
      const nm = G.PART_BY_ID[G.Parts.id(r)].name, opts = [];
      if (IV.openCont) { opts.push([`📤 箱へ移す（1個）`, () => partOut(r, 1, IV.openCont)]); if (n > 1) opts.push([`📤 すべて箱へ移す（×${n}）`, () => partOut(r, n, IV.openCont)]); }
      opts.push([`🗑️ 1個捨てる`, () => partOut(r, 1, null)]);
      if (n > 1) opts.push([`🗑️ すべて捨てる（×${n}）`, () => partOut(r, n, null)]);
      popMenu([[`<b style="color:${R(r)}">${U.esc(nm)}</b> ×${n}`, () => {}]].concat(opts), e);
      const head = menu && menu.firstChild; if (head) head.classList.add('iv-mh');
    });
  }
  function takeAll() {
    const C = IV.openCont; if (!C) return;
    let moved = 0;
    for (const it of C.items.slice()) { IV.remove(C, it); const left = IV.stow(P, it); if (left > 0) { it.n = left; it.rot = false; IV.put(C, it); } else moved++; }
    G.sfx.ui(moved ? 'select' : 'deny');
    if (C.items.length) G.ui.toastSmall('🎒 入りきらない物が残った');
    render();
  }

  // ---------------- lookup ----------------
  const contOf = (key) => (key === 'bag' ? P.bag : key === 'cont' ? IV.openCont : key && key.startsWith('spec:') ? P.spec[key.slice(5)] : null);
  function findIt(el) {
    const uid = +el.dataset.uid, where = el.dataset.where;
    if (where.startsWith('eq:')) { const s = where.slice(3); return { it: P.equip[s], from: null, eq: s }; }
    if (where.startsWith('as:')) { const [, i, sl] = where.split(':'); const w = slotW(i), id = w && w.atts[sl]; return { it: id ? IV.make('att', id, 1) : null, from: null, as: { w, sl } }; }
    const c = contOf(where); return { it: c && c.items.find((o) => o.uid === uid), from: c, eq: null };
  }

  // ---------------- interactions ----------------
  let lastDown = { key: '', t: 0 };
  function wire(el) {
    el.addEventListener('pointerdown', (e) => {
      if (UIV.viewOnly) { e.preventDefault(); return; }
      if (e.button === 2) {
        e.preventDefault();
        const w = findIt(el);
        if (w.it && w.from && IV.isArm(w.it)) { closeMenu(); hideTip(); holdDrop(e, () => openMenu(el, e), () => { if (w.from.items.includes(w.it)) { const nm = IV.def(w.it).name; discard(w); G.ui.toastSmall(`🗑️ ${nm} を捨てた`); } }); return; }
        openMenu(el, e); return;
      }
      if (e.button !== 0) return;
      closeMenu();
      const f = findIt(el); if (!f.it) return;
      if (e.shiftKey) { quickMove(f); return; }
      // double click is detected here by hand: every drop re-renders the screen, so the browser's own dblclick never sees the same element twice
      const key = el.dataset.where + ':' + el.dataset.uid, now = performance.now();
      if (lastDown.key === key && now - lastDown.t < 420) { lastDown = { key: '', t: 0 }; hideTip(); primary(f); return; }
      lastDown = { key, t: now };
      startDrag(f, el, e);
    });
    el.addEventListener('mouseenter', (e) => { if (!drag) showTip(UIV.describe(findIt(el).it), e); });
    el.addEventListener('mousemove', (e) => { if (!drag && tip) placeTip(e); });
    el.addEventListener('mouseleave', hideTip);
  }
  // weapon / skill boxes: hover card + drag (guns swap keys 1/2, skills swap keys X/Z/V)
  function wireBox(el, kind) {
    const html = () => {
      const SU = G.StatusUI;
      if (kind === 'm') return SU.meleeTip();
      if (kind === 'w') { const w = G.weapons.gunSlots()[+el.dataset.wslot]; return w ? SU.gunTip(w) : ''; }
      const k = el.dataset.sk; if (k === 'pile') return SU.pileTip();
      const sk = P.skills[+k]; return sk ? SU.skillTip(sk, G.input.skillKey(+k)) : '';
    };
    el.addEventListener('mouseenter', (e) => { if (!drag) showTip(html(), e, true); });
    el.addEventListener('mousemove', (e) => { if (!drag && tip) placeTip(e); });
    el.addEventListener('mouseleave', hideTip);
    el.addEventListener('pointerdown', (e) => {
      if (UIV.viewOnly) { e.preventDefault(); return; }
      // right click on a gun: its menu (the last gun cannot be thrown away)
      if (e.button === 2 && kind === 'w' && !el.classList.contains('empty') && !e.target.closest('.iv-as')) {
        e.preventDefault(); closeMenu(); hideTip();
        const w = G.weapons.gunSlots()[+el.dataset.wslot]; if (!w) return;
        const drop = () => { if (P.weapons.includes(w) && GM.dropGun(w)) { G.sfx.ui('click'); G.ui.toastSmall(`🗑️ ${w.def.name} を捨てた`); } else G.sfx.ui('deny'); render(); };
        holdDrop(e, () => popMenu([
          ['📥 インベントリにしまう', () => { if (GM.stowGun(w)) { G.sfx.ui('click'); G.ui.toastSmall(`🎒 ${w.def.name} をしまった`); } else { G.sfx.ui('deny'); G.ui.toastSmall('🎒 インベントリに空きがない'); } render(); }],
          ['🗑️ 捨てる', drop],
        ], e), drop);
        return;
      }
      if (e.button === 2 && kind === 'm') {
        e.preventDefault(); closeMenu(); hideTip();
        const m = P.melee; if (!m) return;
        if (m.id === (G.BARE_MELEE || 'fists')) { G.sfx.ui('deny'); G.ui.toastSmall('素手はしまえない'); return; }
        const drop = () => { if (P.melee === m && GM.dropMelee()) { G.sfx.ui('click'); G.ui.toastSmall(`🗑️ ${m.def.name} を捨てた（素手になった）`); } else { G.sfx.ui('deny'); G.ui.toastSmall('素手は捨てられない'); } render(); };
        holdDrop(e, () => popMenu([
          ['📥 インベントリにしまう', () => { if (GM.stowMelee()) { G.sfx.ui('click'); G.ui.toastSmall(`🎒 ${m.def.name} をしまった（素手になった）`); } else { G.sfx.ui('deny'); G.ui.toastSmall('🎒 インベントリに空きがない'); } render(); }],
          ['🗑️ 捨てる', drop],
        ], e), drop);
        return;
      }
      if (e.button !== 0 || e.target.closest('.iv-as')) return;
      closeMenu();
      if (kind === 'w' && !el.classList.contains('empty') && G.weapons.gunsInOrder().length) startDrag({ wslot: +el.dataset.wslot }, el, e);
      else if (kind === 'm' && P.melee && P.melee.id !== (G.BARE_MELEE || 'fists')) startDrag({ melee: true }, el, e);
      else if (kind === 's' && el.dataset.sk !== 'pile' && el.dataset.sk !== '0' && !el.classList.contains('empty')) startDrag({ sk: +el.dataset.sk }, el, e);
    });
  }
  function usable(it) { const d = IV.def(it); return it.type === 'item' && d && !d.passive && !d.kit && d.cat !== 'grenade'; }
  // repair kit: the piece it would mend most urgently (the worn piece with the lowest durability share), if any is worn down
  function worstWorn() { let best = null; for (const k in P.equip) { const p = P.equip[k]; if (p && IV.durFrac(p) < 0.995 && (!best || IV.durFrac(p) < IV.durFrac(best))) best = p; } return best; }
  // the armour piece under a held kit: a worn piece (equipment slot) or a piece lying in the bag under the cell it is dropped on
  function kitPiece(t, it, rot) {
    if (!t) return null;
    if (t.eq) return P.equip[t.eq] || null;
    if (t.grid && t.key === 'bag') { const [bw, bh] = IV.baseSize(it), [w, h] = rot ? [bh, bw] : [bw, bh]; return overlapping(P.bag, it, t.cx, t.cy, w, h).find((o) => o.type === 'armor') || null; }
    return null;
  }
  // the forge hammer (a bag tool like the repair kit): the weapon under it - a gun box (or one of its sockets), the melee box, or a gun / melee item in the bag
  const isRepair = (it) => IV.isKit(it) && !IV.isForgeKit(it);
  function forgeTarget(t, it, rot) {
    if (!t) return null;
    if (t.wslot !== undefined) return G.weapons.gunSlots()[t.wslot] || null;
    if (t.as) return slotW(t.as.split(':')[0]) || null;
    if (t.melee) return P.melee || null;
    if (t.grid && t.key === 'bag') { const [bw, bh] = IV.baseSize(it), [w, h] = rot ? [bh, bw] : [bw, bh]; return overlapping(P.bag, it, t.cx, t.cy, w, h).find((o) => IV.isArm(o)) || null; }
    return null;
  }
  const armDef = (w) => (IV.isArm(w) ? IV.def(w) : w.def);
  // the weapons it can still raise: the one in hand first, then the other weapons held
  function forgeables(it) { const held = P.meleeMode || !P.weapon ? P.melee : P.weapon; return [held, ...armsAll()].filter((w, i, a) => w && a.indexOf(w) === i && IV.forgeGain(it, w) > 0); }
  function forge(f, it, w) {
    const d = armDef(w), lv = IV.forgeLv(w), k = IV.useForgeKit(P, it, f.from, w);
    if (k < 0) { G.sfx.ui('deny'); G.ui.toastSmall(w.id === (G.BARE_MELEE || 'fists') ? '🔨 素手は強化できない' : `🔨 ${d.name} は強化上限（+${G.Areas.forgeCap(d)}）に達している`); }
    else G.ui.toastSmall(`🔨 ${d.name} の強化値 +${lv} → +${lv + k}`);
    render();
  }
  function mend(f, it, piece) {
    const d = G.ARMOR_BY_ID[piece.id], gain = IV.useKit(P, it, f.from, piece);
    if (gain < 0) { G.sfx.ui('deny'); G.ui.toastSmall(`🛠️ ${d.name} は傷んでいない（耐久は最大）`); }
    else G.ui.toastSmall(`🛠️ ${d.name} の耐久を +${Math.round(gain)} 修復した（${Math.ceil(IV.durOf(piece))} / ${IV.durMax(piece)}）`);
    render();
  }
  function primary(f) {
    const it = f.it;
    if (f.eq) { IV.unequip(P, f.eq); render(); return; }
    if (f.as) { unequipAtt(f.as); return; }
    if (it.type === 'armor') { IV.equip(P, it, f.from); render(); return; } // from the bag or straight out of a chest / corpse
    if (IV.isArm(it)) { if (GM.equipArm(it, f.from)) G.sfx.mech('switch'); else G.sfx.ui('deny'); render(); return; }
    if (it.type === 'att' && isMine(f.from)) { equipAtt(it); return; }
    if (!isMine(f.from)) { quickMove(f); return; }
    if (IV.isForgeKit(it)) { const w = forgeables(it)[0]; if (w) forge(f, it, w); else { G.sfx.ui('deny'); G.ui.toastSmall('🔨 強化できる武器を持っていない（どれも上限）'); } return; }
    if (isRepair(it)) { const w = worstWorn(); if (w) mend(f, it, w); else { G.sfx.ui('deny'); G.ui.toastSmall('🛠️ 修復が必要な防具は装備していない（インベントリの防具にもドラッグで使える）'); } return; }
    if (usable(it)) { UIV.close(); G.abilities.useItemId(it.id); return; }
    if (IV.openCont) quickMove(f);
  }
  function quickMove(f) {
    const it = f.it;
    if (f.as) { unequipAtt(f.as); return; }
    if (f.eq) { if (!IV.unequip(P, f.eq, P.bag)) G.sfx.ui('deny'); render(); return; }
    // from what you are looting: armour goes on only when that part is bare; nothing you already wear is ever swapped out (it goes into the bag instead)
    if (it.type === 'armor' && !f.eq && IV.openCont && !isMine(f.from)) {
      const d = G.ARMOR_BY_ID[it.id];
      if (d && P.equip && !P.equip[d.slot]) { IV.equip(P, it, f.from); render(); return; }
      IV.remove(f.from, it); IV.noAuto = true;
      let left; try { left = IV.stow(P, it); } finally { IV.noAuto = false; }
      if (left > 0) { it.n = left; IV.put(f.from, it); G.sfx.ui('deny'); G.ui.toastSmall('入りきらない'); } else G.sfx.ui('click');
      render(); return;
    }
    if (isMine(f.from)) {
      const to = IV.openCont;
      if (!to) { if (it.type === 'armor') { IV.equip(P, it, f.from); render(); } return; }
      IV.remove(f.from, it);
      const left = IV.put(to, it);
      if (left > 0) { it.n = left; IV.put(f.from, it); G.sfx.ui('deny'); G.ui.toastSmall('入りきらない'); } else G.sfx.ui('click');
    } else {
      IV.remove(f.from, it);
      const left = IV.stow(P, it);
      if (left > 0) { it.n = left; IV.put(f.from, it); G.sfx.ui('deny'); G.ui.toastSmall('入りきらない'); } else G.sfx.ui('click');
    }
    render();
  }
  // attachments: bag <-> gun sockets
  function equipAtt(it, gun) {
    const a = G.ATT_BY_ID[it.id], guns = armsAll().filter((w) => G.attOk(a, w));
    const w = gun || (guns.includes(P.weapon) ? P.weapon : guns[0]);
    if (!w) { G.sfx.ui('deny'); G.ui.toastSmall('付けられる武器がない'); return false; }
    if (!GM.moveAtt(it.id, 'stash', w)) { G.sfx.ui('deny'); G.ui.toastSmall('この武器には付けられない'); return false; }
    G.sfx.mech('magIn'); render(); return true;
  }
  function unequipAtt(as) {
    const id = as.w && as.w.atts[as.sl]; if (!id) return;
    if (!IV.findSpot(P.bag, IV.make('att', id, 1))) { G.sfx.ui('deny'); G.ui.toastSmall('🎒 インベントリに空きがない'); render(); return; }
    GM.moveAtt(id, as.w, 'stash'); G.sfx.mech('magOut'); render();
  }
  function discard(f) {
    const it = f.it;
    if (f.eq) { P.equip[f.eq] = null; P.recalc(); } else IV.remove(f.from, it);
    it.rot = false;
    IV.dropToGround(it, P.pos.clone().add(new THREE.Vector3(0, 0.4, 0)).addScaledVector(P.forward().setY(0).normalize(), 0.9));
    G.sfx.ui('click');
    render();
  }
  function swapGuns() {
    const o = G.weapons.order(); const t = o[0]; o[0] = o[1]; o[1] = t; P.wOrder = o.map((x) => x || null);
    G.ui.refreshWeapon(); G.sfx.ui('click');
    const a = o[0], b = o[1];
    G.ui.toastSmall(`🔁 [${G.K('w1')}] ${a ? a.def.name : '空き'}　[${G.K('w2')}] ${b ? b.def.name : '空き'}`);
  }
  function swapSkills(i, j) {
    if (i === j || ![1, 2, 3].includes(i) || ![1, 2, 3].includes(j)) { G.sfx.ui('deny'); return; }
    const t = P.skills[i]; P.skills[i] = P.skills[j]; P.skills[j] = t;
    G.ui.buildAbilityRow && G.ui.buildAbilityRow(); G.ui.refreshItems && G.ui.refreshItems();
    G.sfx.ui('click');
    G.ui.toastSmall(`🔁 ${G.input.skillKey(i)}: ${P.skills[i] ? P.skills[i].def.name : '空き'}　${G.input.skillKey(j)}: ${P.skills[j] ? P.skills[j].def.name : '空き'}`);
  }

  // ---------------- drag & drop ----------------
  function startDrag(f, el, e) {
    hideTip();
    const r = el.getBoundingClientRect();
    const ghost = el.cloneNode(true); ghost.classList.add('iv-ghost');
    ghost.style.width = r.width + 'px'; ghost.style.height = r.height + 'px';
    document.body.appendChild(ghost);
    drag = { f, el, ghost, gx: e.clientX - r.left, gy: e.clientY - r.top, rot: !!(f.it && f.it.rot), x: e.clientX, y: e.clientY, w0: r.width, h0: r.height };
    el.classList.add('iv-dragging');
    glow(f);
    if (IV.isKit(f.it)) drag.guide = kitGuide(f.it);
    moveGhost(e.clientX, e.clientY);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  }
  // light up everything the held thing can go to
  function glow(f) {
    const add = (sel) => root.querySelectorAll(sel).forEach((n) => n.classList.add('iv-glow'));
    if (f.wslot !== undefined) { add(`.iv-wbox[data-wslot]:not([data-wslot="${f.wslot}"])`); return; }
    if (f.sk !== undefined) { for (const k of [1, 2, 3]) if (k !== f.sk) add(`.iv-sk[data-sk="${k}"]`); return; }
    const it = f.it; if (!it) return;
    if (IV.isForgeKit(it)) { // the forge hammer: the weapons it can still raise (in hand and in the bag)
      G.weapons.gunSlots().forEach((w, i) => { if (w && IV.forgeGain(it, w) > 0) add(`.iv-wbox[data-wslot="${i}"]`); });
      if (P.melee && IV.forgeGain(it, P.melee) > 0) add('.iv-wbox[data-melee]');
      for (const p of P.bag.items) if (IV.isArm(p) && IV.forgeGain(it, p) > 0) add(`.iv-it[data-where="bag"][data-uid="${p.uid}"]`);
      return;
    }
    if (IV.isKit(it)) { // a repair kit: only the pieces that are actually worn down light up (worn ones and the ones lying in the bag)
      for (const k in P.equip) { const p = P.equip[k]; if (p && IV.durFrac(p) < 0.995) add(`.iv-eq[data-eq="${k}"]`); }
      for (const p of P.bag.items) if (p.type === 'armor' && IV.durFrac(p) < 0.995) add(`.iv-it[data-where="bag"][data-uid="${p.uid}"]`);
      return;
    }
    if (it.type === 'armor') add(`.iv-eq[data-eq="${G.ARMOR_BY_ID[it.id].slot}"]`);
    else if (it.type === 'part') add('.iv-parts');
    else if (it.type === 'att') {
      const a = G.ATT_BY_ID[it.id];
      root.querySelectorAll('.iv-as').forEach((n) => { const [i, sl] = n.dataset.as.split(':'); const w = slotW(i); if (w && sl === a.slot && G.attOk(a, w)) n.classList.add('iv-glow'); });
    } else { const k = IV.specOf(it); if (k === 'g') add('.iv-spec[data-spec="g"]'); else if (k) add('.iv-spec[data-spec="c1"],.iv-spec[data-spec="c2"]'); }
  }
  // repair kit held over a piece: the bar shows the part that would come back (pulsing cyan) and a small "+150" / "最大" tag
  function previewKit(piece, kit) {
    const el = root.querySelector(`.iv-it[data-uid="${piece.uid}"]`); if (!el) return;
    const gain = IV.kitGain(kit, piece), m = IV.durMax(piece);
    const note = document.createElement('b'); note.className = 'iv-kitnote' + (gain > 0 ? '' : ' no'); note.textContent = gain > 0 ? `+${Math.round(gain)}` : '耐久最大';
    el.appendChild(note);
    const bar = el.querySelector('.iv-dur'); if (bar && gain > 0) { bar.classList.add('iv-mend'); bar.style.setProperty('--pf', ((IV.durOf(piece) + gain) / m).toFixed(3)); }
  }
  // the forge hammer held over a weapon: "+3 → +5" on it (or "強化上限")
  function previewForge(w, kit) {
    const i = G.weapons.gunSlots().indexOf(w);
    const el = IV.isArm(w) ? root.querySelector(`.iv-it[data-uid="${w.uid}"]`) : w === P.melee ? root.querySelector('.iv-wbox[data-melee]') : i >= 0 ? root.querySelector(`.iv-wbox[data-wslot="${i}"]`) : null;
    if (!el) return;
    const k = IV.forgeGain(kit, w), lv = IV.forgeLv(w);
    const note = document.createElement('b'); note.className = 'iv-kitnote forge' + (k > 0 ? '' : ' no'); if (k > 0) note.innerHTML = G.ui.forgeBar(lv, G.ui.forgeCap(armDef(w)), k); else note.textContent = w.id === (G.BARE_MELEE || 'fists') ? '素手は不可' : `強化上限（+${G.ui.forgeCap(armDef(w))}）`;
    el.appendChild(note);
  }
  // a bag tool in hand: one line beside the cursor on where it goes (or that there is nothing to use it on)
  function kitGuide(it) {
    const n = root.querySelectorAll('.iv-glow').length, g = document.createElement('div'); g.className = 'iv-kitguide';
    if (IV.isForgeKit(it)) g.innerHTML = n ? `<span>🔨 光っている武器へ落とすと<b>強化値+${G.ITEM_BY_ID[it.id].data.forge}</b></span>${IV.openCont ? '<small>手に持っている武器はダブルクリックで強化</small>' : ''}` : '<span>🔨 強化できる武器がない（どれも上限）</span>';
    else g.innerHTML = n ? `<span>🛠️ 光っている防具へ落とすと<b>耐久+${IV.kitPower(it)}</b></span>` : '<span>🛠️ 傷んでいる防具がない</span>';
    if (!n) g.classList.add('no');
    document.body.appendChild(g); return g;
  }
  function dims() { const [w, h] = IV.baseSize(drag.f.it); return drag.rot ? [h, w] : [w, h]; }
  function moveGhost(x, y) {
    drag.x = x; drag.y = y;
    let w, h;
    if (drag.f.it) { [w, h] = dims(); w = w * CS - 3; h = h * CS - 3; drag.ghost.style.width = w + 'px'; drag.ghost.style.height = h + 'px'; }
    else { w = drag.w0; h = drag.h0; }
    drag.ghost.style.left = x - Math.min(drag.gx, w - 10) + 'px'; drag.ghost.style.top = y - Math.min(drag.gy, h - 10) + 'px';
    root.querySelectorAll('.iv-hl').forEach((n) => n.remove());
    const t = target(x, y);
    drag.ghost.classList.toggle('iv-out', !!(t && t.ground && (drag.f.it || drag.f.wslot !== undefined || drag.f.melee) && !drag.f.as));
    root.querySelectorAll('.iv-kitnote').forEach((n) => n.remove());
    root.querySelectorAll('.iv-dur.iv-mend').forEach((n) => { n.classList.remove('iv-mend'); n.style.removeProperty('--pf'); });
    const kp = isRepair(drag.f.it) ? kitPiece(t, drag.f.it, drag.rot) : null; // a repair kit over an armour piece: preview what it would restore instead of the cell highlight
    if (kp) previewKit(kp, drag.f.it);
    const fw = IV.isForgeKit(drag.f.it) ? forgeTarget(t, drag.f.it, drag.rot) : null; // the forge hammer over a weapon: the levels it would add
    if (fw) previewForge(fw, drag.f.it);
    if (drag.guide) { drag.guide.style.left = drag.ghost.style.left; drag.guide.style.top = parseFloat(drag.ghost.style.top) + h + 8 + 'px'; // (just under the held item)
      drag.guide.style.display = kp || fw ? 'none' : ''; }
    if (t && t.grid && drag.f.it && !kp && !fw) {
      const ok = canDrop(t);
      const [gw, gh] = dims();
      const hl = document.createElement('div'); hl.className = 'iv-hl' + (ok ? '' : ' bad');
      hl.style.left = t.cx * t.cs + 'px'; hl.style.top = t.cy * t.cs + 'px'; hl.style.width = gw * t.cs - 3 + 'px'; hl.style.height = gh * t.cs - 3 + 'px';
      t.grid.appendChild(hl);
    }
    root.querySelectorAll('.iv-eq').forEach((n) => n.classList.toggle('hover', !!(t && t.eq === n.dataset.eq)));
    root.querySelectorAll('.iv-as').forEach((n) => n.classList.toggle('hover', !!(t && t.as === n.dataset.as)));
    { const hw = t && (t.wslot !== undefined ? t.wslot : (t.as && drag.f.it && drag.f.it.type === 'att' ? +t.as.split(':')[0] : undefined)); root.querySelectorAll('[data-wslot]').forEach((n) => n.classList.toggle('hover', hw !== undefined && hw === +n.dataset.wslot)); }
    root.querySelectorAll('[data-sk]').forEach((n) => n.classList.toggle('hover', !!(t && t.sk !== undefined && t.sk === n.dataset.sk)));
  }
  function target(x, y) {
    drag.ghost.style.display = 'none';
    const el = document.elementFromPoint(x, y);
    drag.ghost.style.display = '';
    if (!el) return { ground: true };
    const eq = el.closest('[data-eq]'); if (eq) return { eq: eq.dataset.eq };
    const as = el.closest('[data-as]'); if (as) return { as: as.dataset.as };
    const ws = el.closest('[data-wslot]'); if (ws) return { wslot: +ws.dataset.wslot };
    const sk = el.closest('[data-sk]'); if (sk) return { sk: sk.dataset.sk };
    if (el.closest('[data-melee]')) return drag.f.it ? { melee: true } : null;
    if (el.closest('.iv-parts')) return drag.f.it && drag.f.it.type === 'part' ? { parts: true } : null;
    if (el.closest('#status-overlay')) return null;
    const grid = el.closest('[data-grid]');
    if (grid && !drag.f.it && (drag.f.wslot !== undefined || drag.f.melee)) return { grid, key: grid.dataset.grid, whole: true }; // a weapon put away: any free cell
    if (grid && drag.f.it) {
      const r = grid.getBoundingClientRect(), [w, h] = dims(), cs = +grid.dataset.cs || CS;
      const gl = x - Math.min(drag.gx, w * cs - 10), gt = y - Math.min(drag.gy, h * cs - 10);
      return { grid, key: grid.dataset.grid, cs, cx: Math.round((gl - r.left) / cs), cy: Math.round((gt - r.top) / cs) };
    }
    if (el.closest('.iv-panel') || el.closest('.iv-spec')) return null; // inside the inventory but not on a cell: nothing happens
    return { ground: true };
  }
  function canDrop(t) {
    const c = contOf(t.key), it = drag.f.it; if (!c) return false;
    if (it.type === 'part' && isMine(c) && !isMine(drag.f.from)) return true; // (it goes to the parts count, wherever it is let go)
    if (c.accept && !c.accept(it)) return false;
    const [w, h] = dims();
    if (IV.fits(c, w, h, t.cx, t.cy, c === drag.f.from ? it : null)) return true;
    const over = overlapping(c, it, t.cx, t.cy, w, h);
    if (over.length === 1) { const o = over[0]; if (IV.stacks(o) && o.type === it.type && o.id === it.id && o.n < IV.maxStack(o)) return true; return !!drag.f.from; }
    return false;
  }
  function overlapping(c, it, cx, cy, w, h) {
    return c.items.filter((o) => { if (o === it) return false; const [ow, oh] = IV.size(o); return cx < o.x + ow && cx + w > o.x && cy < o.y + oh && cy + h > o.y; });
  }
  // two items trade places
  function trySwap(f, it, c, cx, cy, rot, over) {
    const src = f.from; if (!src) return false;
    const oldX = it.x, oldY = it.y, oldRot = it.rot, oX = over.x, oY = over.y, oRot = over.rot;
    const [bw, bh] = IV.baseSize(it), [w, h] = rot ? [bh, bw] : [bw, bh];
    src.items = src.items.filter((o) => o !== it); c.items = c.items.filter((o) => o !== over);
    let placed = false;
    if ((!c.accept || c.accept(it)) && IV.fits(c, w, h, cx, cy)) {
      it.x = cx; it.y = cy; it.rot = rot; c.items.push(it);
      if (!src.accept || src.accept(over)) {
        for (const r2 of [over.rot, !over.rot]) {
          const [ow, oh] = r2 ? [IV.baseSize(over)[1], IV.baseSize(over)[0]] : IV.baseSize(over);
          if (IV.fits(src, ow, oh, oldX, oldY)) { over.x = oldX; over.y = oldY; over.rot = r2; src.items.push(over); placed = true; break; }
        }
        if (!placed) { const sp = IV.findSpot(src, over); if (sp) { Object.assign(over, sp); src.items.push(over); placed = true; } }
      }
      if (!placed) c.items = c.items.filter((o) => o !== it);
    }
    if (!placed) { it.x = oldX; it.y = oldY; it.rot = oldRot; over.x = oX; over.y = oY; over.rot = oRot; src.items.push(it); c.items.push(over); return false; }
    IV.changed(src); IV.changed(c);
    return true;
  }
  const onMove = (e) => { if (drag) moveGhost(e.clientX, e.clientY); };
  const onUp = (e) => endDrag(target(e.clientX, e.clientY));
  function endDrag(t) {
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerup', onUp);
    if (!drag) return;
    IV.acts = (IV.acts || 0) + 1; // something was dragged and dropped (the tutorial watches this)
    const { f, ghost, el } = drag; const it = f.it;
    ghost.remove(); el.classList.remove('iv-dragging'); if (drag.guide) drag.guide.remove();
    clearMarks();
    const rot = drag.rot; drag = null;
    // guns / skills onto each other
    if (f.melee) {
      if (t && t.grid && t.key === 'bag') { const m = P.melee; if (GM.stowMelee()) { G.sfx.ui('click'); G.ui.toastSmall(`🎒 ${m.def.name} をしまった（素手になった）`); } else { G.sfx.ui('deny'); G.ui.toastSmall('🎒 インベントリに空きがない'); } render(); return; }
      if (t && t.ground) { const m = P.melee; if (m && GM.dropMelee()) { G.sfx.ui('click'); G.ui.toastSmall(`🗑️ ${m.def.name} を捨てた（素手になった）`); } else { G.sfx.ui('deny'); G.ui.toastSmall('素手は捨てられない'); } }
      render(); return;
    }
    if (f.wslot !== undefined && t && t.ground) {
      const w = G.weapons.gunSlots()[f.wslot];
      if (w && GM.dropGun(w)) { G.sfx.ui('click'); G.ui.toastSmall(`🗑️ ${w.def.name} を捨てた`); } else G.sfx.ui('deny');
      render(); return;
    }
    if (f.wslot !== undefined && t && t.grid && t.key === 'bag') {
      const w = G.weapons.gunSlots()[f.wslot];
      if (w && GM.stowGun(w)) { G.sfx.ui('click'); G.ui.toastSmall(`🎒 ${w.def.name} をしまった`); } else { G.sfx.ui('deny'); G.ui.toastSmall('🎒 インベントリに空きがない'); }
      render(); return;
    }
    if (f.wslot !== undefined) { if (t && t.wslot !== undefined && t.wslot !== f.wslot) swapGuns(); render(); return; }
    if (f.sk !== undefined) { if (t && t.sk !== undefined && +t.sk !== f.sk) swapSkills(f.sk, +t.sk); render(); return; }
    if (!t) { render(); return; }
    if (t.ground) { if (f.as) { render(); return; } discard(f); return; }
    // the forge hammer dropped on a weapon (its box, a socket of it, or a weapon in the bag) raises it instead of moving
    if (IV.isForgeKit(it)) { const w = forgeTarget(t, it, rot); if (w) { forge(f, it, w); return; } if (t.eq || t.sk !== undefined) { G.sfx.ui('deny'); render(); return; } }
    // a part dropped anywhere on a gun's box (even on the wrong little socket) goes into the socket it belongs to
    if (t.as && t.as[0] !== 'm' && it.type === 'att' && G.ATT_BY_ID[it.id] && !(f.as && f.as.w === G.weapons.gunSlots()[+t.as.split(':')[0]])) t = { wslot: +t.as.split(':')[0] };
    if (t.melee && it.type === 'att') t = { as: 'm:core' }; // (a part dropped on the melee weapon's box goes to its core socket)
    if (t.melee) { if (it.type === 'melee' && GM.equipArm(it, f.from)) G.sfx.mech('switch'); else { G.sfx.ui('deny'); if (it.type !== 'melee') G.ui.toastSmall('そこには近接武器しか持てない'); } render(); return; }
    if (t.wslot !== undefined) {
      const w = G.weapons.gunSlots()[t.wslot];
      if (it.type === 'gun') { if (GM.equipArm(it, f.from, w)) G.sfx.mech('switch'); else G.sfx.ui('deny'); render(); return; }
      if (it.type === 'att' && w) { if (f.as) { if (f.as.w !== w && GM.moveAtt(it.id, f.as.w, w)) G.sfx.mech('magIn'); else G.sfx.ui('deny'); render(); } else if (isMine(f.from)) equipAtt(it, w); else { G.sfx.ui('deny'); render(); } return; }
      G.sfx.ui('deny'); render(); return;
    }
    if (t.sk !== undefined) { G.sfx.ui('deny'); render(); return; }
    if (isRepair(it) && (t.eq || t.grid)) { const kp = kitPiece(t, it, rot); if (kp) { mend(f, it, kp); return; } } // a repair kit dropped on an armour piece mends it instead of moving
    if (t.as) {
      const [wi, sl] = t.as.split(':'), w = slotW(wi);
      const a = it.type === 'att' && G.ATT_BY_ID[it.id];
      if (!a || !w) { G.sfx.ui('deny'); G.ui.toastSmall('そこにはアタッチメントしか付けられない'); }
      else if (a.slot !== sl) { G.sfx.ui('deny'); G.ui.toastSmall(`${a.name} は ${G.ATT_SLOTS[a.slot].icon}${G.ATT_SLOTS[a.slot].name} スロット用`); }
      else if (!G.attOk(a, w)) { G.sfx.ui('deny'); G.ui.toastSmall(a.slot === 'core' && G.ownEl(w) ? 'この武器は自分の属性を持っているので、属性コアは付けられない' : 'この武器には付けられない'); }
      else if (f.as) { if (f.as.w !== w && GM.moveAtt(it.id, f.as.w, w)) G.sfx.mech('magIn'); }
      else if (isMine(f.from)) { equipAtt(it, w); return; }
      else {
        IV.remove(f.from, it); const left = IV.stow(P, it);
        if (left > 0) { it.n = left; IV.put(f.from, it); G.sfx.ui('deny'); G.ui.toastSmall('🎒 インベントリに空きがない'); } else equipAtt(it, w);
      }
      render(); return;
    }
    if (t.grid && f.as) { if (t.key === 'bag') unequipAtt(f.as); else { G.sfx.ui('deny'); render(); } return; }
    if (t.eq) {
      if (it.type === 'armor' && G.ARMOR_BY_ID[it.id].slot === t.eq) { if (!f.eq) IV.equip(P, it, f.from); }
      else { G.sfx.ui('deny'); if (it.type === 'armor') G.ui.toastSmall('その部位には装備できない'); }
      render(); return;
    }
    if (it.type === 'part' && (t.parts || (t.grid && isMine(contOf(t.key)))) && !isMine(f.from)) {
      IV.remove(f.from, it);
      const left = IV.stow(P, it);
      if (left > 0) { it.n = left; IV.put(f.from, it); G.sfx.ui('deny'); } else G.sfx.ui('click');
      render(); return;
    }
    if (t.grid) {
      const c = contOf(t.key), [bw, bh] = IV.baseSize(it), [w, h] = rot ? [bh, bw] : [bw, bh];
      if (c.accept && !c.accept(it)) { G.sfx.ui('deny'); G.ui.toastSmall(`その枠には${c.name}しか入らない`); render(); return; }
      if (IV.fits(c, w, h, t.cx, t.cy, c === f.from ? it : null)) {
        if (f.eq) { P.equip[f.eq] = null; P.recalc(); } else if (c !== f.from) IV.remove(f.from, it);
        it.x = t.cx; it.y = t.cy; it.rot = rot;
        if (!c.items.includes(it)) c.items.push(it);
        IV.changed(c); G.sfx.ui('click');
      } else {
        const over = overlapping(c, it, t.cx, t.cy, w, h);
        const o = over.length === 1 ? over[0] : null;
        if (o && IV.stacks(o) && o.type === it.type && o.id === it.id && o.n < IV.maxStack(o)) { const k = Math.min(IV.maxStack(o) - o.n, it.n); o.n += k; it.n -= k; if (it.n <= 0) IV.remove(f.from, it); IV.changed(c); G.sfx.ui('click'); }
        else if (o && !f.eq && f.from && trySwap(f, it, c, t.cx, t.cy, rot, o)) G.sfx.ui('select');
        else G.sfx.ui('deny');
      }
    }
    render();
  }
  window.addEventListener('keydown', (e) => {
    if (!shown) return;
    if (drag && e.code === 'KeyR' && drag.f.it) { e.preventDefault(); e.stopPropagation(); drag.rot = !drag.rot; moveGhost(drag.x, drag.y); return; }
    // 1-4: the kind filter (all / gear / consumables / valuables); a digit bound to moving keeps moving
    if (!drag && !e.repeat && /^Digit[1-4]$/.test(e.code) && !e.ctrlKey && !e.altKey && !e.metaKey && !['forward', 'back', 'left', 'right', 'jump', 'sprint', 'crouch'].some((a) => (G.BIND[a] || []).includes(e.code))) {
      e.preventDefault(); setKf(KINDS[+e.code.slice(5) - 1][0]); return;
    }
    if (e.code === 'Escape' || G.BIND.status.includes(e.code) || (G.BIND.inventory && G.BIND.inventory.includes(e.code)) || (IV.openCont && G.BIND.interact.includes(e.code))) { e.preventDefault(); e.stopImmediatePropagation(); if (!e.repeat) { if (e.code === 'Escape') G.game.escCloseT = performance.now(); UIV.close(); } }
  }, true);

  // ---------------- right click on a weapon ----------------
  // a quick click opens its menu; held for 0.7 s (a ring fills at the cursor, ticking higher as it fills) it is thrown away. Letting go late or moving off cancels.
  const HOLD_DROP = 0.7, HOLD_TAP = 0.3, HOLD_MOVE = 24, HOLD_TICK = 0.1;
  function holdDrop(e, onTap, onDone) {
    const x0 = e.clientX, y0 = e.clientY, t0 = performance.now();
    const ring = document.createElement('div'); ring.id = 'iv-dropring'; ring.innerHTML = '<i></i><span>🗑️</span>';
    ring.style.left = x0 + 'px'; ring.style.top = y0 + 'px'; document.body.appendChild(ring);
    let iv = 0, ticks = 0;
    const stop = () => { clearInterval(iv); ring.remove(); window.removeEventListener('pointerup', up, true); window.removeEventListener('pointermove', move, true); window.removeEventListener('blur', stop); };
    const age = () => (performance.now() - t0) / 1000;
    const up = (ev) => { if (ev.button !== 2) return; const quick = age() < HOLD_TAP; stop(); if (quick) onTap(); };
    const move = (ev) => { if (Math.hypot(ev.clientX - x0, ev.clientY - y0) > HOLD_MOVE) stop(); };
    window.addEventListener('pointerup', up, true); window.addEventListener('pointermove', move, true); window.addEventListener('blur', stop);
    iv = setInterval(() => {
      if (!UIV.isOpen()) { stop(); return; }
      const k = Math.min(1, age() / HOLD_DROP); ring.firstChild.style.setProperty('--p', k.toFixed(3));
      if (k < 1 && age() >= (ticks + 1) * HOLD_TICK) { ticks++; G.sfx.tick(1, 5 - ticks * 0.7); }
      if (k >= 1) { stop(); onDone(); }
    }, 30);
  }

  // ---------------- context menu ----------------
  function closeMenu() { if (menu) { menu.remove(); menu = null; } }
  function openMenu(el, e) {
    closeMenu(); hideTip();
    const f = findIt(el); if (!f.it) return;
    const it = f.it, opts = [];
    if (f.as) opts.push(['📥 外してインベントリへ', () => unequipAtt(f.as)]);
    else if (it.type === 'att' && isMine(f.from)) for (const w of armsAll()) if (G.attOk(G.ATT_BY_ID[it.id], w)) opts.push([`🔩 装着: ${w === P.melee ? '' : G.weapons.keyLabel(w)}${w.def.name}`, () => equipAtt(it, w)]);
    if (f.as) { popMenu(opts, e); return; }
    if (isMine(f.from) && usable(it)) opts.push(['🍶 使う', () => { UIV.close(); G.abilities.useItemId(it.id); }]);
    if (isMine(f.from) && usable(it) && P.itemCount(it.id) > 1) { const n = P.itemCount(it.id); opts.push([`🍶 まとめて使う（×${n}）`, () => { UIV.close(); G.abilities.queueUse(it.id, n); }]); }
    if (isMine(f.from) && IV.isForgeKit(it)) for (const w of forgeables(it)) { const lv = IV.forgeLv(w); opts.push([`🔨 強化：${armDef(w).name} +${lv} → +${lv + IV.forgeGain(it, w)}`, () => forge(f, it, w)]); }
    if (isMine(f.from) && isRepair(it)) { const w = worstWorn(), wd = w && G.ARMOR_BY_ID[w.id]; if (w) opts.push([`🛠️ 最も傷んだ防具を修復：${wd.name} ${Math.ceil(IV.durOf(w))}/${IV.durMax(w)}`, () => mend(f, it, w)]); }
    if (it.type === 'armor' && !f.eq) opts.push(['🛡️ 装備する', () => { IV.equip(P, it, f.from); render(); }]);
    if (IV.isArm(it)) opts.push([`${it.type === 'gun' ? '🔫' : '🗡️'} 装備する${it.type === 'gun' && P.weapons.length >= P.stats.weaponSlots ? '（持っている銃と入れ替え）' : it.type === 'melee' && P.melee && P.melee.id !== (G.BARE_MELEE || 'fists') ? '（今の近接武器と入れ替え）' : ''}`, () => { if (GM.equipArm(it, f.from)) G.sfx.mech('switch'); else G.sfx.ui('deny'); render(); }]);
    if (f.eq) opts.push(['📥 外す', () => { IV.unequip(P, f.eq); render(); }]);
    if (f.eq) opts.push(lockOpt(f.eq));
    if (IV.openCont && !f.eq) opts.push([isMine(f.from) ? '📤 箱へ移す' : '📥 インベントリへ', () => quickMove(f)]);
    if (IV.stacks(it) && it.n > 1 && !f.eq) opts.push(['✂️ 半分に分ける', () => { const k = Math.floor(it.n / 2); const part = IV.make(it.type, it.id, k); const s = IV.findSpot(f.from, part); if (!s) { G.sfx.ui('deny'); return; } it.n -= k; Object.assign(part, s); f.from.items.push(part); IV.changed(f.from); render(); }]);
    if (!f.eq) opts.push(['↻ 回転', () => { const [w, h] = IV.baseSize(it); const nr = !it.rot; const [ww, hh] = nr ? [h, w] : [w, h]; if (IV.fits(f.from, ww, hh, it.x, it.y, it)) { it.rot = nr; IV.changed(f.from); render(); } else G.sfx.ui('deny'); }]);
    opts.push(['🗑️ 捨てる', () => discard(f)]);
    popMenu(opts, e);
  }
  // the lock on an armour part: the automatic choice (picking up, a spare after a break) leaves a locked part alone
  function lockOpt(slot) { return IV.locked(P, slot) ? ['🔓 自動で替えてよい', () => { IV.setLock(P, slot, false); G.sfx.ui('click'); render(); }] : ['🔒 自動で替えない', () => { IV.setLock(P, slot, true); G.sfx.ui('click'); render(); }]; }
  // a bare armour slot: right click (or a long press on a phone) opens just the lock
  function wireEq(el) {
    el.addEventListener('pointerdown', (e) => {
      if (UIV.viewOnly || e.target.closest('.iv-it')) return;
      if (e.button === 2) { e.preventDefault(); closeMenu(); hideTip(); popMenu([lockOpt(el.dataset.eq)], e); }
    });
    // long press (touch): the slot's menu, a worn piece's or a bare slot's; a drag already begun is put back
    el.addEventListener('pointerdown', (e) => {
      if (UIV.viewOnly || e.pointerType !== 'touch') return;
      const x0 = e.clientX, y0 = e.clientY;
      const stop = () => { clearTimeout(tm); window.removeEventListener('pointermove', mv, true); window.removeEventListener('pointerup', stop, true); window.removeEventListener('pointercancel', stop, true); };
      const mv = (ev) => { if (Math.hypot(ev.clientX - x0, ev.clientY - y0) > 12) stop(); };
      const tm = setTimeout(() => {
        stop(); if (drag) abortDrag();
        const itEl = el.querySelector('.iv-it');
        if (itEl) openMenu(itEl, { clientX: x0, clientY: y0 }); else popMenu([lockOpt(el.dataset.eq)], { clientX: x0, clientY: y0 });
      }, 550);
      window.addEventListener('pointermove', mv, true); window.addEventListener('pointerup', stop, true); window.addEventListener('pointercancel', stop, true);
    });
  }
  // a drag dropped where it began (nothing moves)
  function abortDrag() {
    window.removeEventListener('pointermove', onMove); window.removeEventListener('pointerup', onUp);
    if (!drag) return;
    drag.ghost.remove(); drag.el.classList.remove('iv-dragging'); if (drag.guide) drag.guide.remove();
    clearMarks(); drag = null; render();
  }
  function popMenu(opts, e) {
    menu = document.createElement('div'); menu.className = 'iv-menu';
    menu.innerHTML = opts.map(([l], i) => `<div data-i="${i}">${l}</div>`).join('');
    menu.style.left = e.clientX + 'px'; menu.style.top = e.clientY + 'px';
    root.appendChild(menu);
    { const r = menu.getBoundingClientRect(); if (r.bottom > innerHeight - 4) menu.style.top = Math.max(4, e.clientY - r.height) + 'px'; if (r.right > innerWidth - 4) menu.style.left = Math.max(4, innerWidth - r.width - 4) + 'px'; } // (kept on screen: the parts row sits low)
    menu.querySelectorAll('[data-i]').forEach((n) => n.onclick = () => { const o = opts[+n.dataset.i]; closeMenu(); o[1](); });
  }

  // ---------------- hover cards ----------------
  UIV.describe = function (it) {
    const d = IV.def(it); if (!d) return '';
    if (it && it.type === 'gun') { // the same card as a gun in your hands
      const x = it.gun || {}, w = G.weapons.make(it.id);
      w.atts = Object.fromEntries(Object.entries(x.atts || {}).filter(([, a]) => G.ATT_BY_ID[a])); w.lv = x.lv || 0; w.forge = x.forge || 0; w.kills = x.kills || 0; if (x.el) w.el = x.el; if (x.kit) w.kit = true;
      return G.StatusUI.gunTip(w) + `<div class="ivt-v">ダブルクリック／武器枠へドラッグで装備　売値 ${U.fmt(IV.value(it))}🪙</div>`;
    }
    const rar = G.RARITY[d.rarity];
    let body = `<div class="ivt-h" style="color:${R(d.rarity)}">${it.type === 'armor' ? G.armorIcon(d) : d.icon} ${U.esc(d.name)}</div><div class="ivt-s">${rar ? rar.name : ''} · ${{ item: d.cat === 'grenade' ? 'グレネード' : d.passive ? '所持品（常時効果）' : d.kit ? (d.data.forge ? 'ツール（武器へドラッグして使う）' : 'リペアキット（防具へドラッグして使う）') : '消耗品', armor: '防具', valuable: 'トレジャー（売却専用）', att: 'アタッチメント', part: `ウェポンパーツ（取るとパーツの欄へ・枠を取らない）` }[it.type]}${it.n > 1 ? ` · ×${it.n}` : ''}</div>`;
    { const tg = G.Elem.itemTag(it), core = it.gun && it.gun.atts && it.gun.atts.core && G.ATT_BY_ID[it.gun.atts.core];
      if (tg) body += `<div class="ivt-r">${G.Elem.chip(tg)} <span style="color:var(--dim)">${core && !d.el ? `${core.icon} ${U.esc(core.name)}を装着中` : it.type === 'item' ? '当たった敵に付く' : it.type === 'att' && d.slot === 'core' ? '装着した武器の攻撃に付く' : it.type === 'att' ? '状態異常と一緒に付く' : '攻撃に付く'}</span></div>`; }
    if (it.type === 'armor') {
      const M = G.ARMOR_MAT_BY_ID[d.mat], S = G.ARMOR_SLOT_BY_ID[d.slot];
      body += `<div class="ivt-r">部位 <b>${S.name}</b>　素材 <b>${M.name}</b></div><div class="ivt-r">🛡️ 防御力 <b>${d.def}</b>　⚖️ 重さ <b>${d.weight || 'なし'}</b></div>`;
      for (const fx of d.fixed) body += `<div class="ivt-fx">◆ ${fx.desc}</div>`;
      for (const e of it.ench || []) body += `<div class="ivt-en">✦ ${G.enchantText(e)}</div>`;
      { const f = IV.durFrac(it), col = f > 0.5 ? '#6ee06a' : f > 0.2 ? '#f0b040' : '#ff4a3a';
        body += `<div class="ivt-r">🔧 耐久 <b style="color:${col}">${Math.ceil(IV.durOf(it))} / ${IV.durMax(it)}</b>（${Math.round(f * 100)}%）</div>`; }
    } else {
      body += `<div class="ivt-d">${U.esc(d.desc || '')}</div>`;
      // (a weapon's own description is one line of character: what its trait does is told here, with the numbers)
      const T = d.trait && G.WEAPON_TRAITS && G.WEAPON_TRAITS[d.trait];
      if (T && it.type !== 'melee') body += `<div class="ivt-fx">${T.icon} ${T.name}：${T.desc}</div>`;
      else if (d.traitDesc) body += `<div class="ivt-fx">✦ ${d.traitDesc}</div>`;
    }
    if (it.type === 'melee') body += `<div class="ivt-r">${G.weapons.guardStats(d).map(([k, v]) => `${k} <b>${v}</b>`).join('　')}</div><div class="ivt-r">⚒️ 強化 ${G.ui.forgeBar((it.gun && it.gun.lv) || 0, G.ui.forgeCap(d))}　ダブルクリック／近接枠へドラッグで装備</div>`;
    body += `<div class="ivt-v">売値 ${U.fmt(IV.value(it))}🪙</div>`;
    return body;
  };
  function showTip(html, e, wide) {
    if (!html) return;
    if (!tip) { tip = document.createElement('div'); tip.className = 'iv-tip'; document.body.appendChild(tip); }
    tip.classList.toggle('wide', !!wide);
    tip.innerHTML = html;
    tip.style.display = 'block'; placeTip(e);
  }
  function placeTip(e) { if (!tip) return; const w = tip.offsetWidth, h = tip.offsetHeight; tip.style.left = Math.max(4, Math.min(innerWidth - w - 8, e.clientX + 16)) + 'px'; tip.style.top = Math.max(4, Math.min(innerHeight - h - 8, e.clientY + 12)) + 'px'; }
  function hideTip() { if (tip) tip.style.display = 'none'; }
})();
