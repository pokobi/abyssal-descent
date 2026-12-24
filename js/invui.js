'use strict';
// The one carry screen (Tab / B). Three tabs along the top (持ち物 / 能力値 / 加護, Q and E), with the area, HP, defence, weight and
// coins at a glance on the right of that bar. The 持ち物 tab (1920x1080):
//   left   : the body - a figure in fine gold lines with the five armour places over it - and the skills under it
//   middle : the bag (cells with the things' names), the three pockets under it, the three weapon cards under that
//   right  : the card of the thing chosen (pressed or pointed at; always shown), the valuables' worth, the weapon parts, 拾わない物
// Looting (a chest, a corpse, the box by the gates): the body folds into a narrow strip of the five places, the bag stays, and what
// is searched comes in on the right with the card under it. A phone held sideways gets the same parts packed to fit without scrolling.
// Everything is drag & drop: items between grids, armour / attachments onto their sockets, guns and skills onto each other
// (that rearranges the keys). A thing let go anywhere that does not take it is thrown on the ground.
(function () {
  const IV = G.Inv, U = G.U;
  const UIV = (G.InvUI = {});
  let CS = 56, PCS = 56, CCS = 56, SC = 1;
  let root = null, P = null, GM = null, drag = null, tip = null, menu = null, menuEl = null, sweep = null;
  // The screen is built once and kept. Closing parks it (fully transparent and let through by the pointer, its styles, layout and
  // paint kept) and every render patches in only what changed (G.ui.morph), so an opening or a change in the bag no longer builds and
  // lays out the whole screen. The Tab view and the looting view are two screens; the one not in use is kept off the page, so the
  // page never holds a stale copy that a lookup could find. The top bar, the other tabs' pane and the help line are the root's own.
  let shown = false, warming = false, ghosting = false, scr = null;
  const screens = { tab: null, loot: null };
  let top = null, stp = null, foot = null;
  UIV.isOpen = () => shown;
  const isMine = (c) => !!c && !!P && (c === P.bag || c.kind === 'spec');
  // in the hall of descent (lobby.js) nothing is thrown away: the kit is dealt again there, and what lay on the floor would only be left behind
  const noDrop = () => !!(G.Lobby && G.Lobby.active);
  // the tab shown: 'inv' (持ち物), 'stat' (能力値), 'boon' (加護)
  const TABS = [['inv', 'インベントリ', 'INVENTORY'], ['stat', '能力値', 'STATUS'], ['boon', '加護', 'BOONS']];
  let TAB = 'inv';
  UIV.tab = () => TAB;

  // ---------------- open / close ----------------
  function ensureRoot() {
    if (root) return;
    root = document.createElement('div'); root.id = 'inv-ui';
    root.style.willChange = 'opacity'; parkRoot(true); // (its own layer: showing it again is only a change of its opacity)
    top = document.createElement('div'); top.className = 'iv-top'; root.appendChild(top);
    stp = document.createElement('div'); stp.id = 'iv-st'; stp.className = 'iv-stp'; root.appendChild(stp);
    foot = document.createElement('div'); foot.className = 'iv-footbar'; root.appendChild(foot);
    G.ui.el.hud.appendChild(root); // inside the HUD layer, so the message areas (toasts, banners ...) can sit above the dark backdrop without being moved
    root.addEventListener('contextmenu', (e) => e.preventDefault());
    // (a right click on an item opens the menu in its own handler, which runs first: do not close it again here)
    root.addEventListener('pointerdown', (e) => { if (e.button === 2 && e.target.closest('.iv-it, .iv-wbox, .iv-eq')) return; if (!menu || !menu.contains(e.target)) closeMenu(); });
    // the tabs and the close button: one listener on the bar (its buttons are patched in place)
    top.addEventListener('click', (e) => {
      // (the tab buttons only: the screen's root carries data-tab too, and every click in the bar - the close button's included - was
      // taken for a press on the tab already shown)
      const b = e.target.closest('.iv-tabs [data-tab]'); if (b) { setTab(b.dataset.tab); return; }
      if (e.target.closest('#iv-x')) UIV.close();
    });
    // (a phone's close button answers the press itself: a touch is not always followed by a click)
    top.addEventListener('pointerdown', (e) => { if (e.target.closest('#iv-x')) { e.preventDefault(); UIV.close(); } });
    // (so does a tab under a finger: a press held a little long is a long press, and a phone sends no click after it)
    top.addEventListener('pointerdown', (e) => { const b = e.pointerType === 'touch' && e.target.closest('.iv-tabs [data-tab]'); if (b) setTab(b.dataset.tab); });
    foot.addEventListener('click', (e) => { if (e.target.closest('#iv-peekback')) UIV.close(); });
    // (a phone: the card's buttons; a touch anywhere puts away the numbers one of them opened)
    root.addEventListener('click', (e) => { const b = e.target.closest('.ivc-act [data-act]'); if (b) cardAct(b); });
    root.addEventListener('pointerdown', () => { if (window.G_MOBILE) hideTip(); }, true);
    window.addEventListener('resize', onResize);
  }
  function parkRoot(on) {
    if (on) { root.style.opacity = '0'; root.style.pointerEvents = 'none'; } else { root.style.removeProperty('opacity'); root.style.removeProperty('pointer-events'); }
    root.classList.toggle('parked', !!on); // (put away it is only unseen: what inside it asks for the pointer of itself must not take a press meant for the screen above)
    document.documentElement.classList.toggle('inv-up', !on); // (mobile.css: a phone's own close button stays away while the bag is up - a mark on the page, not a :has of it)
  }
  UIV.open = function (cont, src) {
    P = G.player; GM = G.game;
    if (!P || !GM.run || P.dead) return;
    if (ghostEnd) ghostEnd(); // (the unseen drawing of the first area's fade put away first: invui ghost)
    IV.openCont = cont || null; IV.openSrc = src || null;
    if (GM.state === 'playing') { GM.state = 'inv'; G.input.exitLock(); }
    ensureRoot();
    const was = shown; shown = true;
    if (!was) TAB = 'inv'; // (every opening shows the things first)
    G.sfx.ui('open'); G.ui.showInteract(null); G.ui.holdRing(-1);
    if (!was) document.querySelectorAll('#toasts > .toast').forEach((n) => n.classList.add('iv-hush')); // (what was said before: not over the screen)
    hushHints();
    try { render(); } finally { parkRoot(false); }
    // (what may be thrown away from here: its look on the ground made ready behind the screen, a little a frame, while it is open)
    if (!was) { G.GroundLook.prep(P.bag.items.concat(Object.values(P.equip || {})), { on: () => shown }); GM.prepHeld(); }
  };
  // a hint toast (💡 ...) said while the screen is open is kept off it too (the screen's own toasts stay)
  let hushObs = null;
  function hushHints() {
    const box = document.getElementById('toasts');
    if (hushObs || !box || typeof MutationObserver === 'undefined') return;
    hushObs = new MutationObserver((recs) => { if (!shown) return; for (const r of recs) for (const n of r.addedNodes) if (n.nodeType === 1 && (/💡/.test(n.textContent || '') || n.querySelector('[data-ic*="💡"], [data-ic="light-bulb"]'))) n.classList.add('iv-hush'); });
    hushObs.observe(box, { childList: true });
  }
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
      if (scr) scr.remove(); scr = null; screens.tab = screens.loot = null; // (built again at the first opening)
    }
    try { G.StatusUI.unmount(); } catch (e) { /* ignore */ }
    document.body.classList.remove('inv-open', 'inv-loot', 'inv-view');
    warming = false;
    G.sfx.ui = sfxUi; IV.openCont = keepCont; IV.openSrc = keepSrc;
  };
  // The Tab screen drawn once, all but invisible, while an area is made ready behind the black (warmup.js: the first area of a page).
  // Its first real opening held the page for 0.2 - 1.5 s: the browser made ready its own drawing of what it had never drawn (the
  // panels, the type, the weapon cards' pictures), and the game's frame waited on it. Drawn here as when open, but not open: nothing
  // is told it is (isOpen, the game's state, the pointer, a sound), the body is marked inv-ghost, not inv-open, at 0.2 % (under half
  // a step of 255 on any pixel) and above the black, so that the browser does draw it. Done when the frames come quickly again (3 s at
  // most), or at once when the real inventory opens meanwhile.
  UIV.ghost = async function () {
    if (shown || UIV._ghost) return;
    P = G.player; GM = G.game; if (!P || !GM.run || P.dead) return;
    UIV._ghost = true;
    // (the screen built first, as the first run's own warm-up builds it - G.Warm.ui, called after this)
    UIV.warm();
    const t0 = performance.now(), frame = () => new Promise((ok) => requestAnimationFrame(() => ok()));
    const keepCont = IV.openCont, keepSrc = IV.openSrc, sfxUi = G.sfx.ui;
    G.sfx.ui = () => {};
    ghosting = true; G.ui._ghost = true;
    try {
      ensureRoot(); IV.openCont = null; IV.openSrc = null;
      render();
      root.style.opacity = '0.002';
    } catch (e) { console.warn('inventory ghost failed', e); }
    G.sfx.ui = sfxUi; IV.openCont = keepCont; IV.openSrc = keepSrc;
    // (put away when the frames come quickly again, or at once when the inventory is to be shown for real)
    let done = false;
    const end = (ghostEnd = () => {
      if (done) return;
      done = true; ghostEnd = null;
      if (!shown) { G.StatusUI.unmount(); parkRoot(true); }
      document.body.classList.remove('inv-ghost');
      ghosting = false; G.ui._ghost = false;
      UIV.ghostMs = Math.round(performance.now() - t0);
    });
    try {
      // (at least six frames drawn, the time limit counted from the first: the area's own warm-up can hold the first frame for seconds)
      for (let i = 0, quick = 0, last = 0, tf = 0; (i < 6 || quick < 3) && !done; i++) { await frame(); const t = performance.now(); if (!tf) tf = t; quick = last && t - last < 30 ? quick + 1 : 0; last = t; if (i >= 5 && t - tf > 3000) break; }
      // then the other two tabs, two frames each, the same way (their first showing drew the panels' type and frames for the first time)
      for (const t of ['stat', 'boon']) {
        if (done || shown) break;
        TAB = t; G.sfx.ui = () => {};
        try { render(); } catch (e) { console.warn('inventory ghost (' + t + ') failed', e); } finally { G.sfx.ui = sfxUi; }
        await frame(); await frame();
      }
      // (and back on 持ち物, drawn once more, so the first real opening finds the screen as it will show it)
      if (TAB !== 'inv' && !done && !shown) { TAB = 'inv'; G.sfx.ui = () => {}; try { render(); } catch (e) { /* the opening draws it */ } finally { G.sfx.ui = sfxUi; } await frame(); }
    } finally { if (!shown) TAB = 'inv'; end(); }
  };
  let ghostEnd = null;
  UIV.endGhost = () => { if (ghostEnd) ghostEnd(); };
  UIV.close = function () {
    if (!shown) return;
    if (drag) endDrag(null);
    if (sweep) sweepEnd();
    closeMenu(); hideTip();
    shown = false; due = false;
    parkRoot(true);
    G.StatusUI.unmount();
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
      G.ui.toastSmall(s.e ? '💀 亡骸から離れた' : s.type === 'chest' ? '📦 宝箱から離れた' : '📦 箱から離れた');
    }
  };
  // While the inventory is closed, a change in your own bag or pockets (a pickup, an item used) is patched into the parked Tab screen
  // when the page is idle, so the next opening finds those cells done (a patch touches only the cells that changed). The page's
  // classes and the 3D previews are left to the opening.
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
      try { render(); } catch (e) { console.error(e); /* (shown; the opening renders it again) */ } finally { bgRender = false; G.StatusUI.drop(); }
    }, { timeout: 2000 });
  }
  // A change that comes by itself while the screen is open (a pickup, a thing used up, armour worn down) is drawn in when nothing is
  // held: not under a press (its button would be taken away before its click: G.ui.afterPress), not while a drag, a sweep or a menu is
  // open (the menu's choices name what they act on; they look again when chosen). The redraw then happens once, when that ends.
  let due = false;
  function later() {
    if (!shown) return;
    if (drag || sweep || menu) { due = true; return; }
    due = true;
    G.ui.afterPress(() => { if (due && shown && !drag && !sweep && !menu) render(); });
  }
  IV.onChange = (c) => { if (shown) later(); else if (c && G.player && (c === G.player.bag || c.kind === 'spec')) bgLater(); };

  // ---------------- render ----------------
  const R = (r) => G.ui.R(r || 'common');
  const px = (n) => Math.round(n) + 'px';
  // what a thing is for, read from its data so a new item sorts itself: 'val' (sold for coins), 'use' (spent: its use is
  // 'heal', 'throw' or 'boost' - everything else that is used up), 'gear' (worn, mounted, wielded or built with).
  // The cell shows it by its ground and a mark in the top-left corner (css: item kinds); the rarity keeps the frame.
  UIV.kindOf = function (it) {
    if (!it) return null;
    if (it.type === 'valuable') return { k: 'val' };
    if (it.type === 'kit') return { k: 'use', u: 'heal' }; // (the kit on the ground: js/flask.js G.Medkit)
    if (it.type === 'item') { const d = IV.def(it); return { k: 'use', u: d && d.cat === 'grenade' ? 'throw' : d && d.cat === 'heal' ? 'heal' : 'boost' }; }
    return { k: 'gear' };
  };
  UIV.kindCls = function (it) { const k = UIV.kindOf(it); return !k ? '' : k.u ? 'k-' + k.k + ' u-' + k.u : 'k-' + k.k; };
  // the filter over the bag: everything not of the picked kind is dimmed where it lies (nothing moves, so places stay learnt)
  const KINDS = [['all', '全て'], ['gear', '装備'], ['use', '消耗品'], ['val', '金品']];
  let KF = 'all';
  function kindBar() {
    return `<div class="iv-kf" role="tablist">${KINDS.map(([k, n], i) => `<button class="${k === KF ? 'on' : ''}" data-kf="${k}" title="${i + 1} ${n}を明るく表示"><i class="kfm k-${k}${k === 'use' ? ' u-heal' : ''}"></i>${n}<small>${i + 1}</small></button>`).join('')}</div>`;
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
  // the tabs: the 持ち物 screen and the other two share the space under the bar; only the bar and the pane shown are touched
  function setTab(t) {
    if (!shown || !TABS.some((o) => o[0] === t) || t === TAB) return;
    closeMenu(); hideTip();
    TAB = t;
    G.sfx.ui('click');
    render();
    if (t !== 'inv') stp.scrollTop = 0;
  }
  UIV.setTab = setTab;
  const stepTab = (k) => { const i = TABS.findIndex((o) => o[0] === TAB); setTab(TABS[(i + k + TABS.length) % TABS.length][0]); };

  // small drawings: the lock on a worn piece (open = may be changed by itself, closed in gold = kept), the 拾わない mark, the sort arrow
  const LOCK_SVG = UIV.lockSvg = (on) => (on
    ? '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7.5 10.5V7.6a4.5 4.5 0 0 1 9 0v2.9" fill="none" stroke="currentColor" stroke-width="2.3"/><rect x="4.6" y="10.2" width="14.8" height="11" rx="1.6" fill="currentColor"/><path d="M12 14.2v3.4" stroke="#140f09" stroke-width="2" stroke-linecap="round"/></svg>'
    : '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7.5 10.5V7.6a4.5 4.5 0 0 1 8.7-1.6" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round"/><rect x="4.6" y="10.2" width="14.8" height="11" rx="1.6" fill="none" stroke="currentColor" stroke-width="2"/></svg>');
  // the star of a kind of stat the armour that goes on by itself is to keep to (autowear.js IV.setStar)
  const STAR_SVG = '<svg class="iv-stv" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.6l2.9 6 6.5.9-4.7 4.6 1.1 6.5L12 17.5l-5.8 3.1 1.1-6.5L2.6 9.5l6.5-.9z"/></svg>';
  const NP_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.6" fill="none" stroke="currentColor" stroke-width="2.6"/><path d="M6.2 17.8L17.8 6.2" stroke="currentColor" stroke-width="2.6"/></svg>';
  const SORT_SVG = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="3" y="4" width="11" height="3.2" rx=".6"/><rect x="3" y="10.4" width="8" height="3.2" rx=".6"/><rect x="3" y="16.8" width="5" height="3.2" rx=".6"/><path d="M16 3.5v13.5h-3l4.5 4.5l4.5-4.5h-3V3.5z"/></svg>';

  // the thing chosen (its card on the right): where it lies and its uid, as the cells carry them
  let sel = null, cardHtml = '';
  const isSel = (where, uid) => !!sel && sel.where === where && sel.uid === String(uid);
  // does a name go on one line across a thing this wide (the name's type size as css .iv-nm sets it: PC / phone)
  function nameFits(name, wpx, cell) {
    const fs = window.G_MOBILE ? Math.max(11, cell * 0.24) : Math.max(11, cell * 0.19);
    let em = 0; for (const c of String(name)) em += c.charCodeAt(0) > 0xff ? 1.02 : 0.62;
    return em * fs + fs * 0.7 + 6 <= wpx;
  }
  // a worth on its plate: shortened (1.2k) where the cell is too narrow for it whole, left off where even that would be cut (the card has it)
  function numTag(n, wpx, cell) {
    const fs = window.G_MOBILE ? Math.max(10, cell * 0.23) : Math.max(11, cell * 0.19), fits = (t) => t.length * 0.66 * fs + fs * 0.6 + 4 <= wpx;
    let t = U.fmt(n);
    if (!fits(t) && n >= 1000) t = (n / 1000).toFixed(n >= 9950 ? 0 : 1).replace(/\.0$/, '') + 'k';
    return fits(t) ? `<em class="iv-val">${t}</em>` : '';
  }
  // the armour to put on, of what lies in the bag and in the open box (autowear.js IV.recs)
  const recSet = () => IV.recs(IV.bagArmor(P).concat(IV.openCont ? IV.openCont.items.filter((o) => o.type === 'armor') : []), P);
  const isRec = (it, where) => it.type === 'armor' && !(where && where.startsWith('eq:')) && recSet().has(it);
  const REC_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 1.8l3.1 6.5 7.1 1-5.2 5 1.3 7.1L12 18l-6.3 3.4L7 14.3l-5.2-5 7.1-1z" fill="#ffd84a" stroke="#2a1704" stroke-width="2.2" stroke-linejoin="round" paint-order="stroke"/></svg>';
  const REC_LINE = '<div class="iv-recl">★ おすすめ</div>', REC_TAG = '<em class="iv-recl">★ おすすめ</em>';
  function itemEl(it, where, cell) {
    cell = cell || CS;
    const d = IV.def(it); if (!d) return '';
    const [w, h] = IV.size(it);
    const one = w === 1 && h === 1;
    // the name only where it is read whole on one line under the picture (two cells wide or more); a narrow thing shows its picture
    // and its rarity, its name in the card / the hover card
    const named = cell >= 34 && w >= 2 && nameFits(d.name, w * cell - 3, cell);
    const ic = Math.round((named ? (h === 1 ? 0.5 : 0.6) : w === 1 || h === 1 ? 0.62 : 0.66) * Math.min(w, h) * cell);
    const ench = it.ench && it.ench.length ? `<i class="iv-ench">${'✦'.repeat(it.ench.length)}</i>` : '';
    const fit = it.type === 'att' && attFits(it);
    const dur = it.type === 'armor' ? durBar(it) : '';
    const np = IV.noPick(it);
    const tl = it.type === 'armor' ? `<em class="iv-def">🛡${d.def}</em>` : it.type === 'valuable' ? numTag(IV.value(it), w * cell - 3, cell) : '';
    // (an element's badge rides in the top right, before the count: anywhere lower it sat on the name)
    const tr = `${G.Elem.badge(G.Elem.itemTag(it), 'in')}${it.n > 1 ? `<b class="iv-n">${it.n}</b>` : ''}${ench}${np ? `<b class="iv-npm" title="今後は拾わない">${NP_SVG}</b>` : ''}`;
    const small = named ? '' : ' iv-noname', rec = isRec(it, where);
    if (IV.shaped(it)) return shapedEl(it, where, cell, d, w, h, np);
    return `<div class="iv-it t-${it.type} ${UIV.kindCls(it)}${one ? ' one' : ''}${w === 1 ? ' w1' : ''}${small}${fit ? ' iv-fit' : ''}${rec ? ' iv-rec' : ''}${it.broken ? ' iv-broken' : ''}${np ? ' iv-np' : ''}${isSel(where, it.uid) ? ' iv-sel' : ''}" data-uid="${it.uid}" data-where="${where}" style="--rc:${R(d.rarity)};--cs:${cell}px;left:${it.x * cell}px;top:${it.y * cell}px;width:${w * cell - 3}px;height:${h * cell - 3}px">
      <span class="iv-ic" style="font-size:${ic}px">${it.type === 'armor' ? G.armorIcon(d) : d.icon}</span>${tl ? `<span class="iv-tl">${tl}</span>` : ''}${tr ? `<span class="iv-tr">${tr}</span>` : ''}${fit ? '<b class="iv-fitb">装着可</b>' : ''}${rec ? `<b class="iv-recb">${REC_SVG}</b>` : ''}<span class="iv-nm">${U.esc(d.name)}</span>${dur}${it.broken ? '<b class="iv-brk">破損</b>' : ''}</div>`;
  }
  // ---------------- a thing of an odd shape (data_armor.js relics): its cells only ----------------
  // The element is the box round it, cut to its cells (clip-path: a press on a cell it does not take falls through to the grid), with
  // its drawing laid over its cells (turned with it) and its outline in its rarity's colour. Its worth sits in its first cell.
  const pxOf = (v, n, cell) => Math.min(v * cell, n * cell - 3);
  function shapePath(it, rot, cell) {
    const [w, h] = rot ? [IV.baseSize(it)[1], IV.baseSize(it)[0]] : IV.baseSize(it);
    return IV.outline(IV.cellsOf(it, !!rot)).map((L) => 'M' + L.map(([x, y]) => pxOf(x, w, cell) + ' ' + pxOf(y, h, cell)).join('L') + 'Z').join('');
  }
  const hexMix = (c, t, k) => { const a = [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)), b = [1, 3, 5].map((i) => parseInt(t.slice(i, i + 2), 16)); return '#' + a.map((v, i) => Math.round(v + (b[i] - v) * k).toString(16).padStart(2, '0')).join(''); };
  // the drawing: an outline under it, each part in its colour from light to dark (as the icons are drawn)
  function artSvg(d, key) {
    const W = d.size[0] * 100, H = d.size[1] * 100, cols = [...new Set(d.art.map((l) => l.c))];
    const defs = cols.map((c, i) => `<linearGradient id="${key}${i}" x1="0" y1="0" x2="0.25" y2="1"><stop offset="0" stop-color="${hexMix(c, '#ffffff', 0.38)}"/><stop offset="0.5" stop-color="${c}"/><stop offset="1" stop-color="${hexMix(c, '#000000', 0.4)}"/></linearGradient>`).join('');
    const ol = d.art.map((l) => `<path d="${l.d}"${l.ev ? ' fill-rule="evenodd"' : ''}/>`).join('');
    const fl = d.art.map((l) => `<path d="${l.d}"${l.ev ? ' fill-rule="evenodd"' : ''} fill="url(#${key}${cols.indexOf(l.c)})"${l.o != null ? ` opacity="${l.o}"` : ''}/>`).join('');
    return `<svg class="iv-art" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none"><defs>${defs}</defs><g fill="#0b0806" stroke="#0b0806" stroke-width="9" stroke-linejoin="round" opacity="0.85">${ol}</g>${fl}</svg>`;
  }
  // the drawing's size and turn for a cell size (also the held copy's, as it is turned)
  const artCss = (it, rot, cell) => { const [bw, bh] = IV.baseSize(it); return `width:${bw * cell}px;height:${bh * cell}px;${rot ? `transform:translate(${bh * cell}px,0) rotate(90deg)` : ''}`; };
  function shapedEl(it, where, cell, d, w, h, np) {
    const p = shapePath(it, it.rot, cell), c0 = IV.cellsOf(it)[0];
    const art = artSvg(d, 'iva' + d.id + '_').replace('<svg class="iv-art"', `<svg class="iv-art" style="${artCss(it, it.rot, cell)}"`);
    return `<div class="iv-it iv-shp t-${it.type} ${UIV.kindCls(it)}${np ? ' iv-np' : ''}${isSel(where, it.uid) ? ' iv-sel' : ''}" data-uid="${it.uid}" data-where="${where}" style="--rc:${R(d.rarity)};--cs:${cell}px;left:${it.x * cell}px;top:${it.y * cell}px;width:${w * cell - 3}px;height:${h * cell - 3}px;clip-path:path(evenodd,'${p}')">`
      + `${art}<svg class="iv-sol" width="${w * cell - 3}" height="${h * cell - 3}"><path class="iv-solu" d="${p}"/><path d="${p}"/></svg>`
      + `<span class="iv-tl" style="left:${c0[0] * cell + 4}px;top:${c0[1] * cell + 3}px"><em class="iv-val">${U.fmt(IV.value(it))}</em>${np ? `<b class="iv-npm" title="今後は拾わない">${NP_SVG}</b>` : ''}</span></div>`;
  }
  // a held odd-shaped thing: its cut, drawing and outline made again for the cell size and turn it is held at
  function shapeTo(el, it, rot, cell) {
    const [bw, bh] = IV.baseSize(it), [w, h] = rot ? [bh, bw] : [bw, bh], p = shapePath(it, rot, cell);
    el.style.clipPath = `path(evenodd,'${p}')`;
    const a = el.querySelector('.iv-art'); if (a) a.setAttribute('style', artCss(it, rot, cell));
    const o = el.querySelector('.iv-sol'); if (o) { o.setAttribute('width', w * cell - 3); o.setAttribute('height', h * cell - 3); o.querySelectorAll('path').forEach((q) => q.setAttribute('d', p)); }
    const t = el.querySelector('.iv-tl'); if (t) { const c0 = IV.cellsOf(it, rot)[0]; t.style.left = c0[0] * cell + 4 + 'px'; t.style.top = c0[1] * cell + 3 + 'px'; }
  }
  // armour durability: a thin bar along the bottom of the cell (green > amber > red)
  const durCol = (f) => (f > 0.5 ? '#6ee06a' : f > 0.2 ? '#f0b040' : '#ff4a3a');
  function durBar(it) { const f = IV.durFrac(it); return `<i class="iv-dur" style="--f:${f.toFixed(3)};--dc:${durCol(f)}"></i>`; }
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
    return `<div class="iv-grid${cell < 34 ? ' sm' : ''}${c.mask ? ' iv-shaped' : ''}" data-grid="${key}" data-cs="${cell}" style="width:${c.cols * cell}px;height:${c.rows * cell}px;--cs:${cell}px">${c.mask ? holesEl(c, cell) : ''}${c.items.map((it) => itemEl(it, key, cell)).join('')}</div>`;
  }
  // a bag of its own shape: where it has no cell, the dark (a run of such cells in a row is one piece), and its outline in gold
  function holesEl(c, cell) {
    let h = '';
    for (let y = 0; y < c.rows; y++) for (let x = 0; x < c.cols; x++) {
      if (IV.open(c, x, y)) continue;
      let e = x; while (e + 1 < c.cols && !IV.open(c, e + 1, y)) e++;
      h += `<i class="iv-hole" style="left:${x * cell}px;top:${y * cell}px;width:${(e - x + 1) * cell}px;height:${cell}px"></i>`; x = e;
    }
    const cells = []; for (let y = 0; y < c.rows; y++) for (let x = 0; x < c.cols; x++) if (IV.open(c, x, y)) cells.push([x, y]);
    const d = IV.outline(cells).map((L) => 'M' + L.map(([x, y]) => x * cell + ' ' + y * cell).join('L') + 'Z').join('');
    return h + `<svg class="iv-bagol" width="${c.cols * cell}" height="${c.rows * cell}"><path d="${d}"/></svg>`;
  }
  // one armour place: its name, the piece's defence and enchantments, the lock (only on a worn piece), the picture, the name, the wear
  function eqBox(S, cls) {
    const it = P.equip[S.id], d = it && IV.def(it);
    if (!it) return `<div class="iv-eq ${S.id} ${cls || ''}" data-eq="${S.id}" style="--rc:#3a332a"><span class="iv-eql">${S.name}</span><span class="iv-ghosticon">${S.icon}</span><span class="iv-eqe">${S.name}・空き</span></div>`;
    const lk = IV.locked(P, S.id);
    return `<div class="iv-eq ${S.id} ${cls || ''} on" data-eq="${S.id}" style="--rc:${R(d.rarity)}">
      <div class="iv-it t-armor${it.broken ? ' iv-broken' : ''}${isSel('eq:' + S.id, it.uid) ? ' iv-sel' : ''}" data-uid="${it.uid}" data-where="eq:${S.id}" style="--rc:${R(d.rarity)};position:relative;width:100%;height:100%"><span class="iv-tl"><span class="iv-eql">${S.name}</span><em class="iv-def">🛡${d.def}</em>${it.ench && it.ench.length ? `<i class="iv-ench">${'✦'.repeat(it.ench.length)}</i>` : ''}</span><span class="iv-ic">${G.armorIcon(d)}</span><span class="iv-nm">${U.esc(d.name)}</span>${durBar(it)}${it.broken ? '<b class="iv-brk">破損</b>' : ''}</div>
      <button class="iv-lk${lk ? ' on' : ''}" data-lk="${S.id}" title="${lk ? '自動で替えない' : '自動で替えてよい'}">${LOCK_SVG(lk)}</button></div>`;
  }
  const SLOT_ORDER = ['head', 'chest', 'hands', 'legs', 'feet'];
  // the figure behind the five places (fine gold lines)
  const FIG = '<svg class="iv-fig" viewBox="0 0 300 586" fill="none" stroke="rgba(201,164,92,0.28)" stroke-width="1.6" aria-hidden="true"><ellipse cx="150" cy="70" rx="40" ry="48"/><path d="M128 114 L126 138 Q96 142 74 158 Q58 170 54 196 L40 300 Q36 330 44 352 M172 114 L174 138 Q204 142 226 158 Q242 170 246 196 L260 300 Q264 330 256 352"/><path d="M96 160 Q100 250 104 300 L110 330 Q150 344 190 330 L196 300 Q200 250 204 160"/><path d="M110 330 L100 440 Q98 480 104 520 L102 560 M190 330 L200 440 Q202 480 196 520 L198 560 M150 344 L146 440 L142 540 M150 344 L154 440 L158 540"/><path d="M20 30 H280 M20 570 H280" stroke="rgba(201,164,92,0.12)"/></svg>';
  // the melee weapon's one socket: the 属性コア (closed on a weapon with an element of its own, absent on bare hands). Its words show
  // on a PC's box (style.css), as a gun's sockets
  function meleeCore(m) {
    if (!m || m.id === (G.BARE_MELEE || 'fists')) return '';
    return socket(m, 'm', 'core');
  }
  // one gun's sockets (the card on a PC; the card of a chosen gun on a phone). Each says which part it is and what is in it (a PC's
  // card shows the words, three to a row - style.css; a phone's row keeps the pictures alone): the part fitted, by name in its grade's
  // colour; 空き; 持ち物にあり (one in the bag would go in); 付かない (no part of this kind is made for this gun: dimmed and hatched, so
  // the empty ones that matter stand out). What the pointer over one shows (sockTip) is in data-why; a long name is set smaller (n1-n3)
  const attTxt = (S, b, cls, n) => `<span class="iv-ast"><small>${S.name}</small><b class="${cls || ''}${n > 8 ? ' n3' : n > 7 ? ' n2' : n > 6 ? ' n1' : ''}">${b}</b></span>`;
  const canTake = (w, sl) => (G.ATTACHMENTS || []).some((a) => a.slot === sl && G.attOk(a, w));
  function socket(w, i, sl) {
    const id = w.atts && w.atts[sl], a = id && G.ATT_BY_ID[id], S = G.ATT_SLOTS[sl];
    // a weapon with an element of its own: its 属性コア slot is closed
    if (sl === 'core' && !a && G.ownEl(w)) { const E = G.Elem.BY[w.el || w.def.el]; return `<div class="iv-as iv-lock" data-as="${i}:${sl}" data-why="${E.name}属性の武器には属性コアを装着できない" style="--rc:${E.col}"><span class="iv-asl">${E.icon}</span>${attTxt(S, E.name + '属性', 'no')}</div>`; }
    if (!a && !canTake(w, sl)) return `<div class="iv-as iv-none" data-as="${i}:${sl}" data-why="装着できるアタッチメントなし"><span class="iv-asl">${S.icon}</span>${attTxt(S, '装着不可', 'no')}</div>`;
    const want = !a && wantsOne(w, sl);
    return `<div class="iv-as${a ? ' on' : ''}${want ? ' iv-fitslot' : ''}" data-as="${i}:${sl}"${a ? '' : ` data-why="${want ? '装着できるアタッチメントあり' : '空き'}"`} style="--rc:${a ? R(a.rarity) : '#3a332a'}">${a ? `<div class="iv-it t-att" data-uid="0" data-where="as:${i}:${sl}" style="--rc:${R(a.rarity)};position:relative;width:100%;height:100%"><span class="iv-ic">${a.icon}</span>${attTxt(S, U.esc(a.name), '', a.name.length)}</div>` : `<span class="iv-asl">${S.icon}</span>${attTxt(S, want ? 'インベントリにあり' : '空き', want ? 'fit' : 'emp')}`}</div>`;
  }
  const sockets = (w, i) => Object.keys(G.ATT_SLOTS).map((sl) => socket(w, i, sl)).join('');
  // the hover card of a socket: the part in it (its name, grade, what it does), else the socket and why it is empty - with the parts
  // in the bag (or the box being looted) that would go in
  function sockTip(el, sEl) {
    const [i, sl] = sEl.dataset.as.split(':'), w = i === 'm' ? P.melee : G.weapons.gunSlots()[+i], S = G.ATT_SLOTS[sl];
    if (!w || !S) return '';
    const a = w.atts && w.atts[sl] && G.ATT_BY_ID[w.atts[sl]];
    if (a) return UIV.describe(IV.make('att', a.id, 1)).replace('アタッチメント', `アタッチメント · ${S.name}`);
    let out = `<div class="ivt-h">${S.icon} ${S.name}</div><div class="ivt-s">${U.esc(sEl.dataset.why || '')}</div>`;
    if (sEl.classList.contains('iv-fitslot')) {
      const A = G.ATT_BY_ID, seen = new Set(), list = [...P.bag.items, ...(IV.openCont ? IV.openCont.items : [])];
      for (const q of list) { const qa = q.type === 'att' && A[q.id]; if (qa && qa.slot === sl && G.attOk(qa, w) && !seen.has(G.attBase(qa.id))) { seen.add(G.attBase(qa.id)); out += `<div class="ivt-r">${qa.icon} <b style="color:${R(qa.rarity)}">${U.esc(qa.name)}</b></div>`; } }
      out += '<div class="ivt-v">この枠へドラッグして装着</div>';
    }
    return out;
  }
  // the count over a gun's sockets: parts fitted / the sockets this gun can take at all
  function attCount(w) {
    const ks = Object.keys(G.ATT_SLOTS), on = ks.filter((sl) => w.atts[sl] && G.ATT_BY_ID[w.atts[sl]]).length;
    const can = ks.filter((sl) => (w.atts[sl] && G.ATT_BY_ID[w.atts[sl]]) || (canTake(w, sl) && !(sl === 'core' && G.ownEl(w)))).length;
    return `<div class="iv-ash"><span>アタッチメント</span><b>${on}<small> / ${can}</small></b></div>`;
  }
  function weaponBoxes(MB) {
    const W = G.weapons, guns = W.gunSlots();
    const pv = (k, d, a) => (MB ? '' : `<div class="iv-wpv">${G.StatusUI.preview(k, d, a)}</div>`);
    const out = [0, 1].map((i) => {
      const w = guns[i];
      if (!w) return `<div class="iv-wbox empty" data-wslot="${i}"><div class="iv-wh"><kbd>${G.K('w' + (i + 1))}</kbd><span class="wnm"><b class="dim">武器枠：空き</b></span></div></div>`;
      const dps = Math.round(W.gunDps(w)); // (same number as the status screen: 与ダメ included)
      return `<div class="iv-wbox${isSel('w:' + i, 0) ? ' iv-sel' : ''}" data-wslot="${i}" style="--rc:${R(w.def.rarity)}"><div class="iv-wh"><kbd>${G.K('w' + (i + 1))}</kbd><span class="wnm"><b style="color:${R(w.def.rarity)}">${U.esc(w.def.name)}${G.Elem.badge(w, 'in')}</b><small>${U.esc(w.def.cat || '')}</small></span><span class="wdps"><b>${dps}</b><small>DPS</small></span></div>${pv('gun', w.def, w.atts)}${MB ? '' : `${attCount(w)}<div class="iv-asg">${sockets(w, i)}</div>`}</div>`;
    });
    const m = P.melee, md = m.def, mv = W.meleeView(m), mfx = W.meleeFx ? W.meleeFx(md) : [];
    const mcore = MB ? '' : meleeCore(m);
    const mst = `<div class="iv-mst"><div><small>ダメージ</small><b>${Math.round(mv.dmg)}</b></div><div><small>重撃</small><b>${Math.round(mv.heavyDmg)}</b></div><div><small>間隔</small><b>${mv.swing.toFixed(2)}s</b></div><div><small>リーチ</small><b>${mv.range}m</b></div></div>`;
    out.push(`<div class="iv-wbox mel${isSel('w:m', 0) ? ' iv-sel' : ''}" data-melee="1" style="--rc:${R(md.rarity)}"><div class="iv-wh"><kbd>${G.K('w3')}</kbd><span class="wnm"><b style="color:${R(md.rarity)}">${U.esc(md.name)}${G.Elem.badge(m, 'in')}</b><small>${U.esc(md.cat || '')}${md.id === (G.BARE_MELEE || 'fists') ? '・素手' : mfx.length ? ' · ' + U.esc(mfx[0]) : ''}</small></span><span class="wdps"><b>${Math.round(mv.dps)}</b><small>DPS</small></span></div>${pv('melee', md)}${MB ? '' : `${mcore ? `<div class="iv-asg iv-masg">${mcore}</div>` : ''}<div class="iv-mrow">${mst}</div>`}</div>`);
    return out.join('');
  }
  // a skill box's key cap, hung on the box's top edge (over no part of the icon): the key's name, a long one ("ホイールクリック") as
  // the HUD's short tag (M3), so it is read whole at a size that reads
  const skKbd = (act) => {
    const wd = (t) => [...t].reduce((a, c) => a + (c.charCodeAt(0) > 0xff ? 2 : 1), 0);
    let t = String(G.input.keyName(act) || '');
    if (wd(t) > 8 && G.input.tagName) t = String(G.input.tagName(act) || t);
    const w = wd(t);
    return `<kbd${w > 5 ? ' class="kw7"' : w > 3 ? ' class="kw4"' : ''}>${U.esc(t)}</kbd>`;
  };
  function skillBoxes() {
    const A = G.abilities, out = [];
    P.skills.forEach((sk, i) => {
      const key = 'skill' + (i + 1);
      if (!sk) { out.push(`<div class="iv-sk empty${i === 0 ? ' ult' : ''}" data-sk="${i}"><span class="sb">${skKbd(key)}</span><span class="snm dim">空き</span><span class="sst">—</span></div>`); return; }
      const ready = A.ready(sk), st = sk.maxCharges ? `${sk.charges}/${sk.maxCharges}` : ready ? 'READY' : `${Math.ceil(sk.cd)}s`;
      out.push(`<div class="iv-sk${i === 0 ? ' ult' : ''}" data-sk="${i}" style="--rc:${R(sk.def.rarity)}"><span class="sb">${skKbd(key)}<span class="sic">${sk.def.icon}${G.Elem.badge(sk.def)}</span><span class="slv">${A.lvHTML(sk)}</span></span><span class="snm">${U.esc(sk.def.name)}</span><span class="sst${ready ? ' ok' : ''}">${st}</span></div>`);
    });
    const pi = P.pileInfo();
    out.push(`<div class="iv-sk fixed" data-sk="pile" style="--rc:var(--gold2)"><span class="sb">${skKbd('crouch')}<span class="sic">🔨</span><span class="slv">Lv${pi.lvl + 1}</span></span><span class="snm">パイル</span><span class="sst${P.pileReady() ? ' ok' : ''}">${P.pileReady() ? 'READY' : Math.ceil(P.pileCd) + 's'}</span></div>`);
    return out.join('');
  }
  // the contracted mercenary under the skills: Lv, HP (with the locked part), XP. Hover for the full numbers.
  function mercChip() {
    const R2 = G.Rooms2, m = GM.run && GM.run.merc; if (!R2 || !m || m.left <= 0 || !R2.mercStats) return '';
    const s = R2.mercStats(m), a = R2.mercAlly, hp = a ? a.hp : s.cap, need = R2.MERC.xp, down = a && a.down > 0;
    return `<div class="iv-merc${down ? ' down' : ''}" data-merc="1"><div class="mc-h"><span>${s.d.icon}</span><b>Lv${m.lv}</b><small>残${m.left}</small></div><div class="pa-hp"><div style="width:${U.clamp(hp / s.full, 0, 1) * 100}%"></div>${s.downs ? `<i class="pa-lock" style="width:${Math.min(100, s.downs * 25)}%"></i>` : ''}<span>${down ? (a.down === Infinity ? '戦闘不能' : '戦闘不能 ' + Math.ceil(a.down) + '秒') : Math.ceil(hp) + '/' + s.cap}</span></div><div class="pa-xp"><div style="width:${U.clamp((m.xp || 0) / need, 0, 1) * 100}%"></div><span>XP ${m.xp || 0}/${need}</span></div></div>`;
  }
  // ---------------- the screens' frames: the parts marked data-p are patched one by one (each only when its markup changed) ----------------
  const HD = (en, jp) => `<div class="iv-hd"><span class="en">${en}</span><span class="jp">${jp}</span></div>`;
  const PL = 'iv-pl';
  const INV_PANEL = `<div class="iv-panel iv-invpanel ${PL}"><div class="iv-bagbar" data-p="invh"></div><div class="iv-bagwrap" data-p="bag"></div><div class="iv-specs" data-p="specs"></div></div>`;
  function makeScreen(loot, MB) {
    const t = document.createElement('template');
    let h;
    if (MB) h = loot
      ? `<div class="iv-screen m loot">${INV_PANEL}<div class="iv-side iv-panel ${PL} iv-contp"><div class="iv-eqstrip" data-p="eq"></div><div class="iv-conthead" data-p="conth"></div><div class="iv-contbody" data-p="cont"></div><div class="iv-card" data-p="card"></div></div></div>`
      : `<div class="iv-screen m">${INV_PANEL}<div class="iv-side iv-panel ${PL}"><div class="iv-card" data-p="card"></div><div class="iv-eqstrip" data-p="arm"></div><div class="iv-weaprow" data-p="weap"></div><div class="iv-sks" data-p="skill"></div><div class="iv-mercw" data-p="merc"></div></div></div>`;
    else h = loot
      ? `<div class="iv-screen loot"><div class="iv-strip iv-panel ${PL}">${HD('', '防具')}<div class="iv-eqstrip" data-p="eq"></div><div class="iv-sums" data-p="sums"></div></div><div class="iv-colM">${INV_PANEL}<div class="iv-weaprow" data-p="weap"></div></div><div class="iv-panel ${PL} iv-contp"><div class="iv-conthead" data-p="conth"></div><div class="iv-contbody" data-p="cont"></div><div class="iv-card" data-p="card"></div></div></div>`
      : `<div class="iv-screen"><div class="iv-colL iv-panel ${PL}">${HD('ARMOUR', '防具').replace('</div>', '<span class="iv-starw" data-p="star"></span></div>')}<div class="iv-doll" data-p="arm"></div><div class="iv-sums" data-p="sums"></div>${HD('SKILLS', '技')}<div class="iv-sks" data-p="skill"></div><div class="iv-mercw" data-p="merc"></div></div><div class="iv-colM">${INV_PANEL}<div class="iv-weaprow" data-p="weap"></div></div><div class="iv-colR"><div class="iv-card" data-p="card"></div><div class="iv-extra iv-panel ${PL}" data-p="extra"></div></div></div>`;
    t.innerHTML = h;
    const s = t.content.firstElementChild; s._sec = {};
    s.querySelectorAll('[data-p]').forEach((n) => { s._sec[n.dataset.p] = n; n.removeAttribute('data-p'); });
    if (s._sec.cont) s._sec.cont.addEventListener('scroll', contScrolled, { passive: true });
    return s;
  }
  // the frame of what is searched: a height and a scroll bar only when it is taller than the screen (a box grown past it); back at its
  // top for another box or chest, kept where it was while the same one stays open (a thing taken, a drop: no jump to the top)
  function contFrame(el, C, cvh) {
    const mh = cvh ? cvh + 'px' : '', who = IV.openSrc || C;
    if (el._mh !== mh) { el._mh = mh; el.style.maxHeight = mh; el.classList.toggle('iv-scroll', !!mh); }
    if (el._who !== who) { el._who = who; el.scrollTop = 0; }
  }
  // scrolled with a thing held (the wheel, the edge): where it would go is read again under the pointer; a hover card is put away
  function contScrolled() { if (drag) moveGhost(drag.x, drag.y); else hideTip(); }
  // a thing held near the top or bottom edge of a scrolling box: the box moves under it, faster the nearer the edge
  let edgeRaf = 0, edgeT = 0;
  function edgeScroll(t) {
    edgeRaf = 0;
    const b = drag && scr && scr._sec.cont;
    if (!b || !b.classList.contains('iv-scroll') || !b.isConnected) return;
    const r = b.getBoundingClientRect(), x = drag.x, y = drag.y, E = Math.max(24, CCS * 0.8);
    if (x < r.left || x > r.right || y < r.top || y > r.bottom) return;
    const v = y < r.top + E ? -(r.top + E - y) / E : y > r.bottom - E ? (y - (r.bottom - E)) / E : 0;
    if (!v) return;
    const dt = edgeT ? Math.min(0.05, (t - edgeT) / 1000) : 1 / 60; edgeT = t;
    b.scrollTop += v * CCS * 9 * dt; // (at the very edge about nine rows a second)
    edgeRaf = requestAnimationFrame(edgeScroll);
  }
  function edgeWatch() { if (!edgeRaf && drag) { edgeT = 0; edgeRaf = requestAnimationFrame(edgeScroll); } }
  function patch(el, html) { if (el && el._h !== html) { G.ui.morph(el, html); el._h = html; } }
  function setAttr(el, k, v) { if (el.getAttribute(k) !== v) el.setAttribute(k, v); }
  // listeners go on the cells once: a patch keeps the cells that did not change (with theirs) and brings in new ones without
  function wireAll(s) {
    for (const el of s.querySelectorAll('.iv-it, .iv-pt, .iv-wbox, .iv-sk, .iv-merc, .iv-eq[data-eq], .iv-lk')) {
      if (el._w) continue;
      el._w = 1;
      const c = el.classList;
      if (c.contains('iv-kit')) wireKit(el);
      else if (c.contains('iv-it')) wire(el);
      else if (c.contains('iv-lk')) wireLock(el);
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
  // what a drag left on the cells (lit targets, the drop outline, the repair previews): taken off when it ends, as a new
  // screen had none of it
  function clearMarks() {
    if (!scr) return;
    scr.querySelectorAll('.iv-hl, .iv-kitnote').forEach((n) => n.remove());
    scr.querySelectorAll('.iv-dur.iv-mend').forEach((n) => { n.classList.remove('iv-mend'); n.style.removeProperty('--pf'); });
    scr.querySelectorAll('.iv-glow, .hover').forEach((n) => n.classList.remove('iv-glow', 'hover'));
  }
  // the sizes, read from the window (1920x1080 = 1.0; a phone held sideways: 844x390 = 1.0). u is one design pixel; the cells are whole pixels
  let LY = null, cardOff = false;
  // (what is searched is sized as for its first VIEW_ROWS rows at most - the box by the gates grows without a top: past those its
  // cells do not shrink, it scrolls; SBW: the room its scroll bar takes beside the cells)
  const VIEW_ROWS = 6, SBW = 16;
  function layout(loot, C, MB) {
    const W = innerWidth, H = innerHeight;
    if (MB) {
      const u = Math.max(0.6, Math.min(2, Math.min(W / 844, H / 390)));
      const mx = 8 * u, g = 8 * u, bodyY = 46 * u, bodyH = H - bodyY - 6 * u;
      const BC = P.bag.cols, BR = P.bag.rows;
      // (under the title line the bag's rows and the pockets', whose cells are .72 of the bag's)
      let cs = Math.floor(Math.min((W - 2 * mx - g - 240 * u) / BC, (bodyH - 36 * u - 26 * u) / (BR + 0.72)));
      // (looting: the bag and what is searched share the width cell for cell - at the side column's own width the box's cells came
      // out too small to touch)
      if (loot) cs = Math.min(cs, Math.floor((W - 2 * mx - g - 8 * u) / (BC + C.cols)));
      cs = Math.max(20, cs);
      const M = BC * cs + 3, side = W - 2 * mx - g - M;
      const pcs = Math.max(18, Math.round(cs * 0.72));
      let ccs = cs;
      let cvh = 0, room = 0;
      if (loot) {
        ccs = Math.max(14, Math.floor(Math.min(cs, (side - 4) / C.cols, (bodyH - 50 * u - 34 * u - 82 * u) / Math.min(C.rows, VIEW_ROWS))));
        room = bodyH - 50 * u - 34 * u - 6 * u;
        if (C.rows * ccs > room) { cvh = Math.floor(room); ccs = Math.max(14, Math.min(ccs, Math.floor((side - 4 - SBW) / C.cols))); }
      }
      return { u, mx, g, bodyY, bodyH, M, L: 0, Rw: side, cs, pcs, ccs, cvh, cardH: loot ? bodyH - 50 * u - 34 * u - (cvh || C.rows * ccs) - 8 * u : 0 };
    }
    const u = Math.max(0.5, Math.min(1.6, Math.min(W / 1920, H / 1080)));
    const mx = 28 * u, g = 20 * u, bodyY = 90 * u, bodyH = H - bodyY - 48 * u;
    const L = loot ? 136 * u : 372 * u;
    const Rw = loot ? Math.max(372 * u, W - 2 * mx - 2 * g - L - 1080 * u) : 372 * u;
    const M = W - 2 * mx - 2 * g - L - Rw;
    const cs = Math.max(20, Math.floor(Math.min((M - 44 * u) / P.bag.cols, (bodyH - 390 * u) / (Math.max(6, P.bag.rows) + 1))));
    let ccs = cs, cardH = 0, cvh = 0;
    if (loot) {
      const R0 = Math.min(C.rows, VIEW_ROWS);
      ccs = Math.max(16, Math.floor(Math.min(cs, (Rw - 44 * u) / C.cols, (bodyH - 84 * u - 240 * u) / R0)));
      // (a tall box - the haul box grown past its first rows: the card under it would leave its cells small; the box takes the height,
      // the card gives way to the hover cards)
      const full = Math.max(16, Math.floor(Math.min(cs, (Rw - 44 * u) / C.cols, (bodyH - 84 * u - 24 * u) / R0)));
      if (ccs < full * 0.85) ccs = full;
      // (taller than the whole height at that size: the cells keep it and the box scrolls in its own frame, the bar beside the cells)
      const room = bodyH - 84 * u - 24 * u;
      if (C.rows * ccs > room) { cvh = Math.floor(room); ccs = Math.max(16, Math.min(ccs, Math.floor((Rw - 44 * u - SBW) / C.cols))); }
      cardH = bodyH - 84 * u - (cvh || C.rows * ccs) - 24 * u;
    }
    return { u, mx, g, bodyY, bodyH, M, L, Rw, cs, pcs: cs, ccs, cvh, cardH };
  }
  function render() {
    if (!root || (!shown && !warming && !bgRender && !ghosting)) return;
    due = false;
    const loot = !!IV.openCont, C = IV.openCont, MB = !!window.G_MOBILE;
    const ly = (LY = layout(loot, C, MB));
    CS = ly.cs; PCS = ly.pcs; CCS = ly.ccs; SC = ly.u;
    cardOff = loot && ly.cardH < (MB ? 60 : 190) * ly.u;
    // (a phone, nothing chosen yet: the first weapon in the card, not an empty plate)
    if (MB && !loot && !sel) { const i = G.weapons.gunSlots().findIndex(Boolean); sel = { where: i < 0 ? 'w:m' : 'w:' + i, uid: '0' }; }
    // (the scale is written only when it changed: a new value restyles the whole page)
    const sv = ly.u.toFixed(3);
    if (!bgRender) {
      if (document.body.style.getPropertyValue('--s') !== sv) document.body.style.setProperty('--s', sv);
      document.body.classList.add(ghosting && !shown ? 'inv-ghost' : 'inv-open');
      document.body.classList.toggle('inv-loot', loot);
      document.body.classList.toggle('inv-view', UIV.viewOnly);
    }
    // (the sizes as the screen's own variables, each written only when it changed)
    const V = { '--u': ly.u.toFixed(4) + 'px', '--cs': CS + 'px', '--pcs': PCS + 'px', '--ccs': CCS + 'px', '--mx': px(ly.mx), '--g': px(ly.g), '--by': px(ly.bodyY), '--bh': px(ly.bodyH), '--L': px(ly.L), '--M': px(ly.M), '--R': px(ly.Rw), '--cardh': px(ly.cardH) };
    for (const k in V) if (root.style.getPropertyValue(k) !== V[k]) root.style.setProperty(k, V[k]);
    setAttr(root, 'data-tab', TAB);
    AC = attCtx();
    try {
      const st = P.stats, def = st.defense || 0;
      const SL = G.ARMOR_SLOT_BY_ID;
      const valTotal = P.bag.items.filter((o) => o.type === 'valuable').reduce((s, o) => s + IV.value(o), 0);
      // the bar over everything: the tabs, and what you carry at a glance
      patch(top, topBar(def, st));
      // the screen of this view on the page (the other one kept off it)
      const key = loot ? 'loot' : 'tab';
      const s = screens[key] || (screens[key] = makeScreen(loot, MB)), sec = s._sec;
      if (scr !== s) { if (scr) scr.remove(); if (G.Icons.refresh) G.Icons.refresh(s); root.insertBefore(s, top.nextSibling); scr = s; } // (refresh: drawings in the screen kept off the page take the bitmaps made meanwhile)
      setAttr(s, 'data-kf', KF);
      // the bag's title line: the filter, the count, the sort (looting: the parts and the 拾わない list come here, as the right side is the other's)
      const sortB = UIV.viewOnly ? '' : `<button class="iv-sort btn" id="iv-sort" title="種類 → レアリティ順に並べて左上へ詰める">${SORT_SVG}${MB ? '整理' : '自動整理'}</button>`;
      const bagHd = MB ? '' : loot ? '<div class="iv-hd"><span class="jp">インベントリ</span></div>' : HD('INVENTORY', 'インベントリ');
      const side = MB || loot ? `${partsBox(true)}${UIV.viewOnly ? '' : npBox(true)}` : '';
      patch(sec.invh, `${bagHd}${kindBar()}${side}<span class="iv-cnt">${MB ? `<em class="iv-vt">💰<b>${U.fmt(valTotal)}</b></em>` : `<b>${P.bag.items.length}</b> 個`}</span>${sortB}`);
      patch(sec.bag, gridEl(P.bag, 'bag'));
      patch(sec.specs, IV.SPEC.map((S) => `<div class="iv-spec" data-spec="${S.id}"><div class="iv-sph"><span>${S.icon} ${S.name}</span><kbd>${G.K(S.key)}</kbd></div>${S.id === 'h' ? healGrid() : gridEl(P.spec[S.id], 'spec:' + S.id, PCS)}</div>`).join(''));
      if (!(loot && MB)) patch(sec.weap, weaponBoxes(MB));
      if (loot) {
        patch(sec.eq, SLOT_ORDER.map((k) => eqBox(SL[k])).join(''));
        if (sec.sums) patch(sec.sums, sums(def, st, true));
        patch(sec.conth, `<div class="iv-hd"><span class="en">${C.kind === 'corpse' ? 'REMAINS' : C.kind === 'chest' ? 'CHEST' : 'BOX'}</span><span class="jp">${C.kind === 'corpse' ? U.esc(C.name) + 'の亡骸' : U.esc(C.name)}</span></div>${UIV.viewOnly ? '' : '<button class="btn small iv-all" id="iv-all">全て取る</button>'}`);
        patch(sec.cont, gridEl(C, 'cont', CCS));
        contFrame(sec.cont, C, ly.cvh);
      } else if (MB) {
        patch(sec.arm, SLOT_ORDER.map((k) => eqBox(SL[k])).join('') + starBtn(true));
        patch(sec.skill, skillBoxes());
        patch(sec.merc, mercChip());
      } else {
        patch(sec.star, starBtn());
        patch(sec.arm, FIG + SLOT_ORDER.map((k) => eqBox(SL[k])).join('') + `<div class="iv-lklegend"><span><b class="iv-lk on">${LOCK_SVG(true)}</b>自動で替えない</span><span><b class="iv-lk">${LOCK_SVG(false)}</b>替えてよい</span></div>`);
        patch(sec.sums, sums(def, st));
        patch(sec.skill, skillBoxes());
        if (P.skills.length + 1 !== 5) sec.skill.style.gridTemplateColumns = `repeat(${P.skills.length + 1}, minmax(0, 1fr))`; else sec.skill.style.removeProperty('grid-template-columns');
        patch(sec.merc, mercChip());
        patch(sec.extra, `<div class="iv-kv">💰<span>金品の価値</span><b>${U.fmt(valTotal)}</b></div>${partsBox()}${UIV.viewOnly ? '' : npBox()}`);
      }
      setAttr(sec.card, 'class', 'iv-card' + (cardOff ? ' off' : ''));
      if (!cardOff) patch(sec.card, cardFull());
      patch(foot, MB ? '' : footHTML(loot));
      // the other two tabs' pane: drawn only while one of them is shown
      if (TAB !== 'inv' && !bgRender) patch(stp, G.StatusUI.tabHTML(TAB));
      wireAll(s); wireNp(s);
      const stb = s.querySelector('.iv-starb'); if (stb) stb.onclick = (e) => { e.stopPropagation(); starMenu({ clientX: e.clientX, clientY: e.clientY }); };
      const srt = s.querySelector('#iv-sort');
      if (srt) srt.onclick = () => { closeMenu(); IV.acts = (IV.acts || 0) + 1; const ok = IV.sortContainer(P.bag); G.sfx.ui(ok ? 'select' : 'deny'); if (!ok) G.ui.toastSmall('🎒 並べ替えできなかった'); render(); };
      const all = s.querySelector('#iv-all');
      if (all) all.onclick = () => { takeAll(); };
      s.querySelectorAll('.iv-kf button').forEach((b) => { b.onclick = () => { closeMenu(); setKf(b.dataset.kf); }; });
    } finally { AC = null; }
    if (!bgRender) G.StatusUI.mount(root);
  }
  const sums = (def, st, narrow) => `<div><span>🛡${narrow ? '' : '防御'}</span><b>${Math.round(def)}</b></div><div><span>⚖${narrow ? '' : '重さ'}</span><b>${(st.weight || 0).toFixed(1)}</b></div>`;
  function topBar(def, st) {
    const run = GM.run || {}, hall = noDrop(), MB = !!window.G_MOBILE;
    const tabs = TABS.map(([k, n, en]) => `<button class="${k === TAB ? 'on' : ''}" data-tab="${k}">${n}${MB ? '' : `<small>${en}</small>`}</button>`).join('');
    const k1 = tabKey(1), keys = MB ? '' : `<span class="iv-tabk">${k1 ? `<kbd>${tabKey(-1)}</kbd>` : ''}${k1 === tabKey(-1) ? '' : `<kbd>${k1}</kbd>`}</span>`;
    const chips = `${hall ? '<span class="iv-chip">降下口</span>' : `<span class="iv-chip">${MB ? '' : 'エリア '}<b>${G.game.area}</b></span>`}<span class="iv-chip">❤<b>${G.ui.hpN(P.hp)}</b><small>/${G.ui.hpN(st.maxHp)}</small></span>${P.os > 0.5 ? `<span class="iv-chip os">🛡<b>+${G.ui.hpN(P.os)}</b></span>` : ''}<span class="iv-chip">🛡${MB ? '' : '防御 '}<b>${Math.round(def)}</b></span><span class="iv-chip">⚖${MB ? '' : '重さ '}<b>${(st.weight || 0).toFixed(1)}</b></span>${hall ? '' : `<span class="iv-chip gold">🪙<b>${U.fmt(run.coins || 0)}</b></span>`}`;
    return `<div class="iv-tabs" role="tablist">${tabs}</div>${keys}<div class="iv-chips">${chips}</div>${MB ? '<button class="iv-x" id="iv-x" title="閉じる">✕</button>' : ''}`;
  }
  // the keys that turn the tabs (Q back, E on; looting, E closes, so Q alone goes round)
  // (a key bound to moving keeps moving: you still walk with the bag open - the other one alone goes round, with both none does)
  const MOVES = ['forward', 'back', 'left', 'right', 'jump', 'sprint', 'crouch'], moves = (c) => MOVES.some((a) => (G.BIND[a] || []).includes(c));
  const tabKey = (k) => { const q = moves('KeyQ') ? '' : 'Q', e = moves('KeyE') || (IV.openCont && G.BIND.interact.includes('KeyE')) ? '' : 'E'; return k < 0 ? q || e : e || q; };
  function footHTML(loot) {
    if (UIV.viewOnly) return `<span><b>確認のみ</b>移動・使用・装備は不可</span><span><b>${G.K('status')}</b>・<b>Esc</b>　<button class="btn small" id="iv-peekback">↩ 選択画面に戻る</button></span>`;
    const L = [['ドラッグ', '移動・入れ替え'], ['R', '回転'], ['ダブルクリック', loot ? '反対側へ・使う' : '使う・装備'], ['Shift+なぞる', '反対側へ'], ['右クリック', 'メニュー・今後は拾わない']];
    if (!noDrop()) L.push(['枠の外へ', '捨てる']);
    L.push([loot ? `${G.K('interact')}・Esc` : `${G.K('status')}・Esc`, '閉じる']);
    return L.map(([k, v]) => `<span><b>${k}</b>${v}</span>`).join('');
  }
  // ---------------- the card of the chosen thing (always shown on the right) ----------------
  function selItem() {
    if (!sel) return null;
    const w = sel.where;
    if (w.startsWith('w:')) return null;
    if (w.startsWith('eq:')) { const it = P.equip[w.slice(3)]; return it && String(it.uid) === sel.uid ? it : null; }
    if (w.startsWith('as:')) { const [, i, sl] = w.split(':'); const g = slotW(i), id = g && g.atts && g.atts[sl]; return id ? IV.make('att', id, 1) : null; }
    const c = contOf(w); return (c && c.items.find((o) => String(o.uid) === sel.uid)) || null;
  }
  const KIND_NAME = (it, d) => ({ item: d.cat === 'grenade' ? '投擲物' : d.passive ? '所持品' : d.kit ? (d.data.chisel ? '道具' : '補修具') : '消耗品', armor: '防具・' + ((G.ARMOR_SLOT_BY_ID[d.slot] || {}).name || ''), valuable: '金品', att: 'アタッチメント', part: '武器の部品', melee: '近接武器', gun: d.cat || '銃' }[it.type] || '');
  // a phone's card of a weapon in hand: its four main numbers (as the status sheet's), the rest behind 詳細
  function armStats(k, w) {
    const W = G.weapons, n = (v, d) => String(+(+v).toFixed(d === undefined ? 1 : d));
    let q;
    if (k === 'm') { const v = W.meleeView(w); q = [['ダメージ', Math.round(v.dmg)], ['重撃', Math.round(v.heavyDmg)], ['間隔', v.swing.toFixed(2) + 's'], ['リーチ', v.range + 'm']]; }
    else {
      const s = W.stats(w), hot = G.heatGun(w.def) && W.heatText();
      q = [['ダメージ', n(s.dmg * W.dmgMul()) + (s.pellets > 1 ? '×' + s.pellets : '')], ['連射', n(s.rpm, 0)]].concat(hot ? [['過熱まで', hot.fill]] : [['装弾数', n(s.mag, 0)], ['リロード', n(s.reload, 2) + '秒']]);
    }
    return `<div class="ivc-st two">${q.map((r) => `<div><label>${r[0]}</label><b>${r[1]}</b></div>`).join('')}</div>`;
  }
  function cardHTML() {
    const MB = !!window.G_MOBILE;
    // (a phone: a gun or the melee weapon chosen shows its sockets here, as its row has no room for them)
    if (sel && sel.where.startsWith('w:')) {
      const k = sel.where.slice(2), w = k === 'm' ? P.melee : G.weapons.gunSlots()[+k];
      if (w) {
        const d = w.def, dps = k === 'm' ? G.weapons.meleeView(w).dps : G.weapons.gunDps(w);
        return (cardHtml = `<div class="ivc" style="--rc:${R(d.rarity)}"><div class="ivc-h"><div class="ivc-ic">${d.icon}</div><div class="ivc-t"><b class="ivc-nm">${U.esc(d.name)}</b><span class="ivc-sub"><i>${G.RARITY[d.rarity] ? G.RARITY[d.rarity].name : ''}</i>${U.esc(d.cat || '')}${MB ? '' : `　<b>${Math.round(dps)}</b> DPS`}</span></div>${MB ? `<div class="ivc-dps"><b>${Math.round(dps)}</b>DPS</div>` : ''}</div>${MB ? `${armStats(k, w)}<div class="iv-asg">${k === 'm' ? meleeCore(w) : sockets(w, k)}</div>` : ''}</div>`);
      }
    }
    const it = selItem();
    if (!it) return cardHtml || '<div class="ivc empty"><div class="ivc-none">—</div></div>';
    const d = IV.def(it); if (!d) return cardHtml;
    let cmp = '';
    if (it.type === 'armor') {
      const worn = P.equip[d.slot];
      if (worn && worn !== it) { const wd = IV.def(worn), df = IV.diffText(it, worn); cmp += `<div class="ivc-cmp">${MB ? '比較' : `装備中の <b style="color:${R(wd.rarity)}">${U.esc(wd.name)}</b> と比較`}　${df ? df.replace(/([+-][\d.]+%?)/g, (m) => `<b class="${m[0] === '+' ? 'up' : 'dn'}">${m}</b>`) : '差はほとんどない'}</div>`; }
      else if (!worn) cmp += `<div class="ivc-cmp">${(G.ARMOR_SLOT_BY_ID[d.slot] || {}).name || ''}は空き</div>`;
    }
    const big = it.type === 'gun';
    return (cardHtml = `<div class="ivc${big ? ' gun' : ''}" style="--rc:${R(d.rarity)}"><div class="ivc-h"><div class="ivc-ic">${it.type === 'armor' ? G.armorIcon(d) : d.icon}</div><div class="ivc-t"><b class="ivc-nm">${U.esc(d.name)}</b><span class="ivc-sub"><i>${G.RARITY[d.rarity] ? G.RARITY[d.rarity].name : ''}</i>${KIND_NAME(it, d)}${MB && it.type === 'armor' ? '・' + G.ARMOR_MAT_BY_ID[d.mat].name : ''}${sel && isRec(it, sel.where) ? REC_TAG : ''}${it.n > 1 ? `　×${it.n}` : ''}</span></div></div><div class="ivc-b">${UIV.describe(it, true)}</div>${cmp}</div>`);
  }
  // a phone's card carries what the chosen thing is mostly for as a button (what a double tap does: primary), 捨てる, and the rest behind メニュー
  // (what a long press opens). Left off where the card only looks back at a thing that is gone
  function selFound() {
    const it = selItem(), w = sel && sel.where; if (!it) return null;
    if (w.startsWith('as:')) { const [, i, sl] = w.split(':'); return { it, from: null, as: { w: slotW(i), sl } }; }
    return w.startsWith('eq:') ? { it, from: null, eq: w.slice(3) } : { it, from: contOf(w), eq: null };
  }
  function actWord(f) {
    const it = f.it;
    if (f.eq || f.as) return '外す';
    if (it.type === 'armor' || IV.isArm(it)) return '装備';
    if (it.type === 'att' && isMine(f.from)) return '装着';
    if (!isMine(f.from)) return 'インベントリへ';
    if (!IV.isToolbox(it) && !IV.isChisel(it)) { if (isRepair(it)) return '修理'; if (usable(it)) return '使う'; }
    return IV.openCont && !IV.isToolbox(it) && !IV.isChisel(it) ? '箱へ移す' : '';
  }
  function cardFull() {
    const h = cardHTML(); if (!window.G_MOBILE || UIV.viewOnly) return h;
    const loot = !!IV.openCont, btn = (k, t, go) => `<button class="btn${go ? ' primary' : ''}" data-act="${k}">${t}</button>`;
    const add = (b) => (b ? h.replace(/<\/div>$/, `<div class="ivc-act">${b}</div></div>`) : h);
    if (sel && sel.where.startsWith('w:')) return add(btn('info', '詳細') + btn('more', 'メニュー'));
    const f = selFound(); if (!f) return h;
    const a = actWord(f), off = f.eq || f.as;
    // (looting: the card is low, one button beside its words)
    if (loot) return add(a ? btn('do', isMine(f.from) || off ? a : '取る', !off) : '');
    return add((a ? btn('do', a, !off) : '') + (noDrop() || f.as ? '' : btn('drop', '捨てる')) + btn('more', 'メニュー'));
  }
  function cardAct(b) {
    const k = b.dataset.act, r = b.getBoundingClientRect(), at = { clientX: r.left, clientY: r.top - 4 };
    closeMenu(); hideTip();
    if (sel && sel.where.startsWith('w:')) {
      const i = sel.where.slice(2), kind = i === 'm' ? 'm' : 'w', w = kind === 'm' ? P.melee : G.weapons.gunSlots()[+i]; if (!w) return;
      if (k === 'info') { showTip(kind === 'm' ? G.StatusUI.meleeTip() : G.StatusUI.gunTip(w), at, true); return; }
      const m = armMenu(kind, +i); if (m) popMenu(noDrop() ? m.opts : m.opts.concat([['🗑️ 捨てる', m.drop]]), at);
      return;
    }
    const f = selFound(); if (!f || !stillThere(f)) { G.sfx.ui('deny'); render(); return; }
    if (k === 'do') { primary(f); return; }
    if (k === 'drop') { hand(f.it); discard(f); return; }
    const el = scr.querySelector(`.iv-it[data-where="${sel.where}"][data-uid="${sel.uid}"]`); if (el) openMenu(el, at);
  }
  // choose a thing: its card is drawn, its cell marked (in place: the cells are not drawn again for it)
  function choose(where, uid) {
    uid = String(uid);
    if (sel && sel.where === where && sel.uid === uid) return;
    sel = { where, uid };
    if (!scr) return;
    scr.querySelectorAll('.iv-sel').forEach((n) => n.classList.remove('iv-sel'));
    const el = where.startsWith('w:') ? scr.querySelector(where === 'w:m' ? '.iv-wbox[data-melee]' : `.iv-wbox[data-wslot="${where.slice(2)}"]`) : scr.querySelector(`.iv-it[data-where="${where}"][data-uid="${uid}"]`);
    if (el) el.classList.add('iv-sel');
    if (!cardOff && scr._sec.card) { AC = attCtx(); try { patch(scr._sec.card, cardFull()); } finally { AC = null; } wireAll(scr); }
  }
  UIV.choose = choose;
  UIV.card = () => (scr && scr._sec.card ? scr._sec.card : null);
  // ---------------- weapon parts: a row of counts by rarity (they take no cell; parts.js / inventory.js P.parts) ----------------
  // (looting and the phone: a strip in the bag's title line)
  function partsBox(strip) {
    const PT = G.Parts; if (!PT || !PT.R.length) return '';
    const chips = PT.R.map((r) => { const n = PT.count(r); return `<button class="iv-pt${n ? ' have' : ''}${n >= PT.NEED ? ' ok' : ''}" data-pr="${r}" style="--rc:${R(r)}"><span class="iv-pti">${PT.ICON}</span><b>${n}</b></button>`; }).join('');
    if (strip) return `<div class="iv-parts iv-ptstrip">${chips}</div>`;
    return `<div class="iv-parts" data-spec="parts"><div class="iv-kv">${PT.ICON}<span>武器の部品</span></div><div class="iv-ptrow">${chips}</div></div>`;
  }
  function partTip(r) {
    const PT = G.Parts, d = G.PART_BY_ID[PT.id(r)], n = PT.count(r);
    return `<div class="ivt-h" style="color:${R(r)}">${d.icon} ${U.esc(d.name)}</div><div class="ivt-s">${G.RARITY[r].name} · 武器の部品 · 枠を取らない${n ? ` · ×${n}` : ''}</div><div class="ivt-d">${U.esc(d.desc)}</div>`
      + `<div class="ivt-r">${n >= PT.NEED ? `<b style="color:${R(r)}">${PT.NEED}つ揃っている</b> — 作業台で使える` : `作業台で使うには あと <b>${PT.NEED - n}</b> 個`}</div><div class="ivt-v">売値 ${U.fmt(IV.value(IV.make('part', d.id, 1)))}🪙／1個${UIV.viewOnly || noDrop() ? '' : '　クリックでメニュー・外へドラッグで捨てる'}</div>`;
  }
  // throw parts on the ground / put them in what is being looted
  function partOut(r, k, into) {
    const PT = G.Parts, it = IV.make('part', PT.id(r), k);
    if (!into && noDrop()) return;
    if (!IV.takeParts(P, r, k)) { G.sfx.ui('deny'); return; }
    if (into) { const left = IV.put(into, it); if (left > 0) { IV.addParts(P, r, left, true); G.sfx.ui('deny'); G.ui.toastSmall('入りきらない'); } else G.sfx.ui('click'); }
    else { IV.toss(it); G.sfx.ui('click'); G.ui.toastSmall(`🗑️ ${G.PART_BY_ID[PT.id(r)].name}${k > 1 ? ` ×${k}` : ''} を捨てた`); }
    render();
  }
  function wirePart(el) {
    el.addEventListener('mouseenter', (e) => { if (!drag) showTip(partTip(el.dataset.pr), e); });
    el.addEventListener('mousemove', (e) => { if (!drag && tip) placeTip(e); });
    el.addEventListener('mouseleave', hideTip);
    el.addEventListener('contextmenu', (e) => e.preventDefault());
    // held and moved: all of that rarity in hand - let go where nothing is taken they are thrown away, on the open box they go into it
    // (none in the hall but into a box: noDrop)
    el.addEventListener('pointerdown', (e) => {
      el._dragged = false;
      if ((e.button !== 0 && e.pointerType !== 'touch') || UIV.viewOnly || !G.Parts || drag || sweep) return;
      pressDrag(el, e, () => { const r = el.dataset.pr; return G.Parts.count(r) && (IV.openCont || !noDrop()) ? { pr: r } : null; });
    });
    el.addEventListener('click', (e) => {
      if (el._dragged) { el._dragged = false; return; } // (the release of a drag over the chip itself: no menu)
      if (UIV.viewOnly) return;
      const r = el.dataset.pr; // (read when clicked: the chip is kept from render to render)
      closeMenu(); hideTip();
      const n = G.Parts.count(r); if (!n) { G.sfx.ui('deny'); return; }
      const nm = G.PART_BY_ID[G.Parts.id(r)].name, opts = [];
      if (IV.openCont) { opts.push([`📤 箱へ移す（1個）`, () => partOut(r, 1, IV.openCont)]); if (n > 1) opts.push([`📤 全て箱へ移す（×${n}）`, () => partOut(r, n, IV.openCont)]); }
      if (!noDrop()) { opts.push([`🗑️ 1個捨てる`, () => partOut(r, 1, null)]); if (n > 1) opts.push([`🗑️ 全て捨てる（×${n}）`, () => partOut(r, n, null)]); }
      if (!opts.length) return;
      // (what the menu acts on is read again when it is chosen: the count may have changed meanwhile)
      popMenu([[`<b style="color:${R(r)}">${U.esc(nm)}</b> ×${n}`, () => {}]].concat(opts.map(([l, fn]) => [l, () => { if (G.Parts.count(r)) fn(); else G.sfx.ui('deny'); }])), e);
      const head = menu && menu.firstChild; if (head) head.classList.add('iv-mh');
    });
  }
  // ---------------- the kits (js/flask.js G.Medkit): a count, no thing of a grid - shown over the last cell of key 4's slot while any is carried (that cell takes nothing then: inventory.js) ----------------
  const healGrid = () => `<div style="position:relative;width:${P.spec.h.cols * PCS}px">${gridEl(Object.assign({}, P.spec.h, { mask: null }), 'spec:h', PCS)}${kitBox()}</div>`;
  // Laid on the ground one at a time, dragged out, or by its menu (a right click, a
  // left click; on a phone a long press or a tap). Not in the hall (noDrop: the menu then only names it)
  function kitBox() {
    const K = G.Medkit, n = K ? K.count() : 0; if (!n) return '';
    const ic = Math.round(0.62 * PCS);
    return `<div class="iv-grid iv-kitsp${PCS < 34 ? ' sm' : ''}" style="--cs:${PCS}px;position:absolute;border:0;background:none;box-shadow:none;top:1px;left:${(P.spec.h.cols - 1) * PCS + 1}px;width:${PCS}px;height:${PCS}px">`
      + `<div class="iv-it iv-kit t-kit k-use u-heal one iv-noname" style="--rc:${R('common')};--cs:${PCS}px;left:0;top:0;width:${PCS - 3}px;height:${PCS - 3}px">`
      + `<span class="iv-ic" style="font-size:${ic}px">${K.icon()}</span><span class="iv-tr"><b class="iv-n">${n}</b></span><span class="iv-nm">${K.NAME}</span></div></div>`;
  }
  function kitTip() {
    const K = G.Medkit, n = K.count();
    return `<div class="ivt-h" style="color:${R('common')}">${K.icon()} ${U.esc(K.NAME)}</div><div class="ivt-s">回復 · ×${n}／${K.MAX}</div><div class="ivt-d">${U.esc(K.desc())}</div>`
      + (UIV.viewOnly || noDrop() ? '' : `<div class="ivt-v">外へドラッグで1個足元に落とす　クリックでメニュー</div>`);
  }
  function kitDrop() { if (G.Medkit.drop()) render(); }
  function kitMenu(e) {
    const K = G.Medkit, n = K.count(); if (!n) { G.sfx.ui('deny'); return; }
    const opts = noDrop() ? [] : [['🗑️ 1個落とす', () => { if (K.count()) kitDrop(); else G.sfx.ui('deny'); }]];
    popMenu([[`<b style="color:${R('common')}">${U.esc(K.NAME)}</b> ×${n}`, () => {}]].concat(opts), e);
    const head = menu && menu.firstChild; if (head) head.classList.add('iv-mh');
  }
  function wireKit(el) {
    el.addEventListener('mouseenter', (e) => { if (!drag && G.Medkit) showTip(kitTip(), e); });
    el.addEventListener('mousemove', (e) => { if (!drag && tip) placeTip(e); });
    el.addEventListener('mouseleave', hideTip);
    el.addEventListener('contextmenu', (e) => e.preventDefault());
    el.addEventListener('pointerdown', (e) => {
      el._dragged = false;
      // (held and moved: one in hand, laid at your feet where nothing is taken - kitDrop, as the menu's line)
      if (e.button === 0 || e.pointerType === 'touch') { if (!UIV.viewOnly && G.Medkit && !drag && !sweep && !noDrop()) pressDrag(el, e, () => (G.Medkit.count() ? { kit: true } : null)); return; }
      if (e.button !== 2 || UIV.viewOnly || !G.Medkit || drag || sweep) return;
      e.preventDefault(); closeMenu(); hideTip();
      kitMenu(e);
    });
    el.addEventListener('click', (e) => { if (el._dragged) { el._dragged = false; return; } if (UIV.viewOnly || !G.Medkit || drag || sweep) return; closeMenu(); hideTip(); kitMenu(e); });
  }
  // a thing moved by hand is no longer one that came in by itself: it is never moved out to the box for a better one (haul.js)
  const hand = (it) => { if (it && it.auto) delete it.auto; };
  function takeAll() {
    const C = IV.openCont; if (!C) return;
    let moved = 0;
    for (const it of C.items.slice()) { hand(it); IV.remove(C, it); const left = IV.stow(P, it); if (left > 0) { it.n = left; it.rot = false; IV.put(C, it); } else moved++; }
    G.sfx.ui(moved ? 'select' : 'deny');
    if (C.items.length) G.ui.toastSmall('🎒 入りきらないアイテムが残った');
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
  // is a thing still where a menu or a held press found it?
  const stillThere = (f) => (f.eq ? P.equip[f.eq] === f.it : f.as ? !!(f.as.w && f.as.w.atts[f.as.sl] === f.it.id) : !f.from || f.from.items.includes(f.it));

  // ---------------- interactions ----------------
  let lastDown = { key: '', t: 0 };
  function wire(el) {
    el.addEventListener('pointerdown', (e) => {
      if (e.button === 0 || e.pointerType === 'touch') choose(el.dataset.where, el.dataset.uid);
      if (UIV.viewOnly) { e.preventDefault(); return; }
      if (e.button === 2) {
        e.preventDefault();
        const w = findIt(el);
        if (w.it && w.from && IV.isArm(w.it) && !noDrop()) { closeMenu(); hideTip(); holdDrop(e, () => openMenu(el, e), () => { if (w.from.items.includes(w.it)) { const nm = IV.def(w.it).name; discard(w); G.ui.toastSmall(`🗑️ ${nm} を捨てた`); } }); return; }
        openMenu(el, e); return;
      }
      if (e.button !== 0 || drag || sweep) return;
      closeMenu();
      const f = findIt(el); if (!f.it) return;
      if (e.shiftKey) { e.preventDefault(); startSweep(el, e); return; }
      // double click is detected here by hand: every drop re-renders the screen, so the browser's own dblclick never sees the same element twice
      const key = el.dataset.where + ':' + el.dataset.uid, now = performance.now();
      if (lastDown.key === key && now - lastDown.t < 420) { lastDown = { key: '', t: 0 }; hideTip(); primary(f); return; }
      lastDown = { key, t: now };
      startDrag(f, el, e);
    });
    // pointing at a thing chooses it (its card on the right); where the card is folded away (a tall chest beside the bag) a hover card instead
    el.addEventListener('mouseenter', (e) => { if (drag || sweep) return; if (cardOff) showTip(UIV.describe(findIt(el).it), e); else choose(el.dataset.where, el.dataset.uid); });
    el.addEventListener('mousemove', (e) => { if (!drag && tip) placeTip(e); });
    el.addEventListener('mouseleave', hideTip);
  }
  // ---------------- Shift held, the button held, drawn over things: each one passed goes to the other side, once ----------------
  // (no drag starts meanwhile; letting go of either ends it. What is moved so is moved by hand: hand(), in quickMove)
  function startSweep(el, e) {
    hideTip();
    sweep = { done: new Set(), x: e.clientX, y: e.clientY };
    sweepAt(el);
    window.addEventListener('pointermove', sweepMove, true);
    window.addEventListener('pointerup', sweepEnd, true);
    window.addEventListener('pointercancel', sweepEnd, true);
    window.addEventListener('keyup', sweepKey, true);
    window.addEventListener('blur', sweepEnd);
  }
  function sweepAt(el) {
    if (!sweep || !el || !el.dataset || el.dataset.uid === undefined) return;
    const f = findIt(el); if (!f.it || sweep.done.has(f.it)) return;
    // (an attachment in a socket is made afresh at each lookup: it is known by its socket)
    const k = f.as ? f.as : f.it;
    if (f.as) { for (const d of sweep.done) if (d && d.w === f.as.w && d.sl === f.as.sl) return; }
    sweep.done.add(k); if (f.as) sweep.done.add(f.it);
    IV.acts = (IV.acts || 0) + 1;
    quickMove(f);
    // (seen at once: the sweep follows the pointer itself, not the pressed cell, so the patch can take that cell away)
    if (due && shown) render();
  }
  function sweepMove(e) {
    if (!sweep) return;
    if (!e.shiftKey || !(e.buttons & 1)) { sweepEnd(); return; }
    // (the points between the last move and this one are looked at too, so a quick stroke does not skip a cell)
    const dx = e.clientX - sweep.x, dy = e.clientY - sweep.y, n = Math.max(1, Math.ceil(Math.hypot(dx, dy) / Math.max(8, CS / 3)));
    for (let i = 1; i <= n && sweep; i++) {
      const at = document.elementFromPoint(sweep.x + dx * i / n, sweep.y + dy * i / n), el = at && at.closest && at.closest('#inv-ui .iv-it');
      if (el) sweepAt(el);
    }
    if (sweep) { sweep.x = e.clientX; sweep.y = e.clientY; }
  }
  function sweepKey(e) { if (e.key === 'Shift') sweepEnd(); }
  function sweepEnd() {
    window.removeEventListener('pointermove', sweepMove, true);
    window.removeEventListener('pointerup', sweepEnd, true);
    window.removeEventListener('pointercancel', sweepEnd, true);
    window.removeEventListener('keyup', sweepKey, true);
    window.removeEventListener('blur', sweepEnd);
    if (!sweep) return;
    sweep = null;
    if (due) later();
  }
  UIV.sweeping = () => !!sweep;
  // the lock on a worn piece: pressed, it turns (the menu keeps its own line for it too)
  function wireLock(el) {
    el.addEventListener('click', (e) => {
      e.stopPropagation();
      if (UIV.viewOnly) return;
      const slot = el.dataset.lk; if (!P.equip[slot]) return;
      IV.setLock(P, slot, !IV.locked(P, slot)); G.sfx.ui('click'); render();
    });
    el.addEventListener('pointerdown', (e) => { if (e.button === 0) e.stopPropagation(); }); // (not a press on the piece: no drag)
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
    // (over a socket of a weapon's box: that socket's card - sockTip - in place of the weapon's; it is changed as the pointer goes
    // from one socket to another)
    let tk = null;
    const hover = (e) => {
      if (drag || sweep || (window.G_MOBILE && kind !== 's')) return; // (a phone: a weapon tapped is in the card; its numbers by the card's 詳細)
      if (e.type === 'mousemove' && (e.buttons || menu)) { if (tip && tip.style.display !== 'none') placeTip(e); return; } // (not brought back under a held press or an open menu)
      const s = kind !== 's' && e.target.closest ? e.target.closest('.iv-as') : null, k = s && el.contains(s) ? s.dataset.as : '';
      if (k !== tk || !tip || tip.style.display === 'none') { tk = k; showTip(k ? sockTip(el, s) : html(), e, !k); } else placeTip(e);
    };
    el.addEventListener('mouseenter', hover);
    el.addEventListener('mousemove', hover);
    el.addEventListener('mouseleave', () => { tk = null; hideTip(); });
    el.addEventListener('pointerdown', (e) => {
      // (a phone: a weapon's row tapped shows the weapon, with its sockets, in the card)
      if (window.G_MOBILE && kind !== 's' && !el.classList.contains('empty') && !e.target.closest('.iv-as')) choose(kind === 'm' ? 'w:m' : 'w:' + el.dataset.wslot, 0);
      if (UIV.viewOnly) { e.preventDefault(); return; }
      // right click on a gun: its menu; held, the gun thrown away (holdDrop: the same as the menu's 捨てる - on the ground, none in the
      // hall). Anywhere on its box - an empty or closed socket too, which take most of a PC's box - but a fitted part, whose own menu
      // its cell opens
      const onPart = !!e.target.closest('.iv-as .iv-it');
      if (e.button === 2 && kind !== 's' && !onPart && !(kind === 'w' && el.classList.contains('empty'))) {
        e.preventDefault(); closeMenu(); hideTip();
        const a = armMenu(kind, +el.dataset.wslot); if (!a) return;
        if (noDrop()) { popMenu(a.opts, e); return; }
        holdDrop(e, () => popMenu(a.opts.concat([['🗑️ 捨てる', a.drop]]), e), a.drop);
        return;
      }
      if (e.button !== 0 || e.target.closest('.iv-as') || sweep) return;
      closeMenu();
      if (kind === 'w' && !el.classList.contains('empty') && G.weapons.gunsInOrder().length) startDrag({ wslot: +el.dataset.wslot }, el, e);
      else if (kind === 'm' && P.melee && P.melee.id !== (G.BARE_MELEE || 'fists')) startDrag({ melee: true }, el, e);
      else if (kind === 's' && el.dataset.sk !== 'pile' && el.dataset.sk !== '0' && !el.classList.contains('empty')) startDrag({ sk: +el.dataset.sk }, el, e);
    });
  }
  // a weapon in hand: the lines of its menu, and what throwing it away does (kind 'w': the gun of slot i; 'm': the melee weapon)
  function armMenu(kind, i) {
    const gun = kind === 'w', w = gun ? G.weapons.gunSlots()[i] : P.melee; if (!w) return null;
    if (!gun && w.id === (G.BARE_MELEE || 'fists')) { G.sfx.ui('deny'); G.ui.toastSmall('素手は外せない'); return null; }
    const held = () => (gun ? P.weapons.includes(w) : P.melee === w);
    const drop = () => { if (held() && (gun ? GM.dropGun(w) : GM.dropMelee())) { G.sfx.ui('click'); G.ui.toastSmall(`🗑️ ${w.def.name} を捨てた`); } else { G.sfx.ui('deny'); if (!gun) G.ui.toastSmall('素手は捨てられない'); } render(); };
    const stow = () => { if (held() && (gun ? GM.stowGun(w) : GM.stowMelee())) { G.sfx.ui('click'); G.ui.toastSmall(`🎒 ${w.def.name} をインベントリへ`); } else { G.sfx.ui('deny'); G.ui.toastSmall('🎒 インベントリに空きがない'); } render(); };
    return { opts: [['📥 インベントリへ', stow]], drop };
  }
  function usable(it) { const d = IV.def(it); return it.type === 'item' && d && !d.passive && !d.kit && d.cat !== 'grenade'; }
  // repair kit: the piece it would mend most urgently (the worn piece with the lowest durability share), if any is worn down
  function worstWorn() { let best = null; for (const k in P.equip) { const p = P.equip[k]; if (p && IV.durFrac(p) < 0.995 && (!best || IV.durFrac(p) < IV.durFrac(best))) best = p; } return best; }
  // the armour piece under a held kit: a worn piece (equipment slot) or a piece lying in the bag under the cell it is dropped on
  function kitPiece(t, it, rot) {
    if (!t) return null;
    if (t.eq) return P.equip[t.eq] || null;
    if (t.grid && t.key === 'bag') return IV.under(P.bag, it, t.cx, t.cy, rot).find((o) => o.type === 'armor') || null;
    return null;
  }
  // the bag tools: the repair kit and the armourer's box (dropped on a piece of armour) and the chisel (dropped on a weapon)
  const isRepair = (it) => IV.isRepairKit(it);
  // the weapon under a held chisel, as one of parts.js PT.arms: a gun's box (or one of its sockets), the melee weapon's, a weapon lying
  // in the bag under the cell it is dropped on. null: a weapon's place with nothing to raise in it; undefined: no weapon's place
  function chiselArm(t, it, rot) {
    if (!t || !G.Parts) return undefined;
    const arms = G.Parts.arms();
    let w = null;
    if (t.wslot !== undefined) w = G.weapons.gunSlots()[t.wslot] || null;
    else if (t.melee) w = P.melee;
    else if (t.as) w = slotW(t.as.split(':')[0]) || null;
    else if (t.grid && t.key === 'bag') { const o = IV.under(P.bag, it, t.cx, t.cy, rot).find((q) => q.type === 'gun' || q.type === 'melee'); if (!o) return undefined; return arms.find((a) => a.it === o) || null; }
    else return undefined;
    return (w && arms.find((a) => a.w === w)) || null;
  }
  function chiselOn(f, it, a) {
    const why = G.Parts ? G.Parts.chisel(a, it, f.from) : '武器がない';
    if (why) { G.sfx.ui('deny'); G.ui.toastSmall(`⚒️ ${a ? a.def.name + '：' : ''}${why}`); }
    render();
  }
  // the armourer's box on a piece. Worn down: it is mended whole and the box is spent at once, in one step, so a page closed after that has
  // both; then its one free re-roll, on the workshop's own screen (forge.js). Whole already: the box is spent by the re-roll itself, and
  // one put away without it is still there. The bag makes way for that screen and comes back after it, the piece's card shown - with
  // the chest or the box it was open beside, while that still holds something
  const boxIcon = () => G.ITEM_BY_ID.u_toolbox.icon;
  function boxOn(f, it, piece) {
    const from = f.from, d = G.ARMOR_BY_ID[piece.id], gain = IV.useKit(P, it, from, piece), src = IV.openSrc, w = G.world;
    if (gain > 0) G.ui.toastSmall(`${boxIcon()} ${d.name} の耐久を全回復した`);
    GM.state = 'modal'; UIV.close();
    G.Forge.boxReroll(piece, () => { if (gain > 0) return; IV.repairOne(P, piece, 1); IV.spendKit(it, from); }, () => {
      // (what the re-roll said stays up: the bag opening hushes what was on the screen before it)
      const said = [...document.querySelectorAll('#toasts > .toast:not(.iv-hush)')], slot = Object.keys(P.equip).find((k) => P.equip[k] === piece);
      G.ui.clearScreen(); GM.state = 'playing';
      // (played together it is let go of meanwhile, and asked for again: the bag alone until the answer comes, or for good when another has it)
      if (src && src.cont && src.cont.items.length && G.world === w) UIV.open(src.cont, src);
      if (!shown) UIV.open(null);
      if (!shown) { GM.resume(); return; }
      said.forEach((n) => n.classList.remove('iv-hush'));
      choose(slot ? 'eq:' + slot : 'bag', piece.uid);
    });
  }
  function mend(f, it, piece) {
    if (IV.isToolbox(it)) { if (isMine(f.from)) { boxOn(f, it, piece); return; } G.sfx.ui('deny'); G.ui.toastSmall(`${boxIcon()} 先にインベントリへ入れる`); render(); return; }
    const d = G.ARMOR_BY_ID[piece.id], gain = IV.useKit(P, it, f.from, piece);
    if (gain < 0) { G.sfx.ui('deny'); G.ui.toastSmall(`🛠️ ${d.name} の耐久は最大`); }
    else G.ui.toastSmall(`🛠️ ${d.name} の耐久を +${Math.round(gain)} 回復した（${Math.ceil(IV.durOf(piece))} / ${IV.durMax(piece)}）`);
    render();
  }
  function primary(f) {
    const it = f.it; hand(it);
    if (f.eq) { IV.unequip(P, f.eq); render(); return; }
    if (f.as) { unequipAtt(f.as); return; }
    if (it.type === 'armor') { IV.equip(P, it, f.from); render(); return; } // from the bag or straight out of a chest / corpse
    if (IV.isArm(it)) { if (GM.equipArm(it, f.from)) G.sfx.mech('switch'); else G.sfx.ui('deny'); render(); return; }
    if (it.type === 'att' && isMine(f.from)) { equipAtt(it); return; }
    if (!isMine(f.from)) { quickMove(f); return; }
    if (IV.isToolbox(it)) { G.sfx.ui('deny'); G.ui.toastSmall(`${boxIcon()} 使いたい防具へドラッグして使う`); return; }
    if (isRepair(it)) { const w = worstWorn(); if (w) mend(f, it, w); else { G.sfx.ui('deny'); G.ui.toastSmall('🛠️ 修理が必要な防具を装備していない'); } return; }
    if (IV.isChisel(it)) { G.sfx.ui('deny'); G.ui.toastSmall('⚒️ レアリティを上げたい武器へドラッグして使う'); return; }
    if (usable(it)) { UIV.close(); G.abilities.useItemId(it.id); return; }
    if (IV.openCont) quickMove(f);
  }
  function quickMove(f) {
    const it = f.it; hand(it);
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
    if (!w) { G.sfx.ui('deny'); G.ui.toastSmall('装着できる武器がない'); return false; }
    if (!GM.moveAtt(it.id, 'stash', w)) { G.sfx.ui('deny'); G.ui.toastSmall('この武器には装着できない'); return false; }
    G.sfx.mech('magIn'); render(); return true;
  }
  function unequipAtt(as) {
    const id = as.w && as.w.atts[as.sl]; if (!id) return;
    if (!IV.findSpot(P.bag, IV.make('att', id, 1))) { G.sfx.ui('deny'); G.ui.toastSmall('🎒 インベントリに空きがない'); render(); return; }
    GM.moveAtt(id, as.w, 'stash'); G.sfx.mech('magOut'); render();
  }
  function discard(f) {
    if (noDrop()) { render(); return; }
    const it = f.it;
    if (f.eq) IV.unworn(P, f.eq); else IV.remove(f.from, it);
    IV.handOff(it); it.rot = false;   // (armour thrown away does not go on again by itself when it is picked up)
    IV.toss(it);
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
    const ok = (k) => Number.isInteger(k) && k >= 1 && k < P.skills.length; // (the skill slots: not the ultimate's)
    if (i === j || !ok(i) || !ok(j)) { G.sfx.ui('deny'); return; }
    const t = P.skills[i]; P.skills[i] = P.skills[j]; P.skills[j] = t;
    G.ui.buildAbilityRow && G.ui.buildAbilityRow(); G.ui.refreshItems && G.ui.refreshItems();
    G.sfx.ui('click');
    G.ui.toastSmall(`🔁 ${G.input.skillKey(i)}: ${P.skills[i] ? P.skills[i].def.name : '空き'}　${G.input.skillKey(j)}: ${P.skills[j] ? P.skills[j].def.name : '空き'}`);
  }

  // ---------------- drag & drop ----------------
  // a kit's or a parts chip's press: not taken up at once as a cell of the bag is, so that a plain press (a click, a tap) still opens its
  // menu - moved with the press held past a few pixels (a finger: as far as the phone's long press allows, mobile.js), it is held
  const PRESS_MOVE = 4, PRESS_MOVE_TOUCH = 10;
  let pend = null;
  function pressDrag(el, e, mk) {
    if (pend) pend();
    const x0 = e.clientX, y0 = e.clientY, pid = e.pointerId, far = e.pointerType === 'touch' ? PRESS_MOVE_TOUCH : PRESS_MOVE;
    const stop = () => { window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', stop); window.removeEventListener('pointercancel', stop); window.removeEventListener('blur', stop); if (pend === stop) pend = null; };
    const mv = (ev) => {
      if (ev.pointerId !== pid || Math.hypot(ev.clientX - x0, ev.clientY - y0) <= far) return;
      stop();
      if (!shown || UIV.viewOnly || drag || sweep || !el.isConnected) return;
      const f = mk(); if (!f) return;
      closeMenu(); hideTip();
      el._dragged = true; // (a release over the press's own place clicks it: that click is no press for the menu)
      startDrag(f, el, { clientX: x0, clientY: y0, pointerId: pid });
      moveGhost(ev.clientX, ev.clientY);
    };
    pend = stop;
    window.addEventListener('pointermove', mv); window.addEventListener('pointerup', stop); window.addEventListener('pointercancel', stop); window.addEventListener('blur', stop);
  }
  function startDrag(f, el, e) {
    if (drag) endDrag(null); // (a hold left over - its finger taken by the system, a second finger on another thing: put back first, its ghost gone)
    hideTip();
    const r = el.getBoundingClientRect();
    const ghost = el.cloneNode(true); ghost.classList.add('iv-ghost'); ghost.classList.remove('iv-sel');
    ghost.style.width = r.width + 'px'; ghost.style.height = r.height + 'px';
    ghost.style.setProperty('--cs', CS + 'px');
    { const b = document.createElement('b'); b.className = 'iv-binl'; b.textContent = '捨てる'; ghost.appendChild(b); } // (shown while it is over a place that takes nothing)
    // (the screen's scale and type go with the held copy; a skill's box is laid out by the screen's own rules - out of the screen it lost
    // them and its key, name and level spilt out below a narrow empty column)
    { const cs = getComputedStyle(root); for (const v of ['--u', '--jp', '--cin']) { const x = cs.getPropertyValue(v); if (x) ghost.style.setProperty(v, x); } }
    if (f.sk !== undefined || f.pr) root.appendChild(ghost); else document.body.appendChild(ghost);
    drag = { f, el, ghost, gx: e.clientX - r.left, gy: e.clientY - r.top, rot: !!(f.it && f.it.rot), x: e.clientX, y: e.clientY, w0: r.width, h0: r.height, pid: e.pointerId };
    el.classList.add('iv-dragging');
    glow(f);
    if (IV.isKit(f.it)) drag.guide = kitGuide(f.it);
    moveGhost(e.clientX, e.clientY);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    // (a touch can end without a pointerup - a system gesture, a call, the page put away: the thing goes back where it was. Left
    // held, its ghost stayed on the screen and a phone took every later touch for the second finger that turns it: nothing could be
    // pressed any more, the close button included)
    window.addEventListener('pointercancel', onCancel); window.addEventListener('blur', onCancel);
  }
  function onCancel() { if (drag) endDrag(null); }
  // light up everything the held thing can go to
  function glow(f) {
    const add = (sel2) => root.querySelectorAll(sel2).forEach((n) => n.classList.add('iv-glow'));
    if (f.wslot !== undefined) { add(`.iv-wbox[data-wslot]:not([data-wslot="${f.wslot}"])`); return; }
    if (f.sk !== undefined) { for (let k = 1; k < P.skills.length; k++) if (k !== f.sk) add(`.iv-sk[data-sk="${k}"]`); return; }
    if (f.pr) { if (IV.openCont) add('.iv-contbody'); return; }
    const it = f.it; if (!it) return;
    if (IV.isChisel(it)) { // the chisel: the weapons that can still go up light up (in hand, the melee weapon, the ones in the bag)
      if (G.Parts) for (const a of G.Parts.arms()) {
        if (G.Parts.chiselWhy(a)) continue;
        if (a.it) add(`.iv-it[data-where="bag"][data-uid="${a.it.uid}"]`);
        else if (a.kind === 'melee') add('.iv-wbox[data-melee]');
        else { const i = G.weapons.gunSlots().indexOf(a.w); if (i >= 0) add(`.iv-wbox[data-wslot="${i}"]`); }
      }
      return;
    }
    if (IV.isKit(it)) { // a repair kit: only the pieces that are actually worn down light up (worn ones and the ones lying in the bag); the armourer's box: all
      const takes = (p) => IV.isToolbox(it) || IV.durFrac(p) < 0.995;
      for (const k in P.equip) { const p = P.equip[k]; if (p && takes(p)) add(`.iv-eq[data-eq="${k}"]`); }
      for (const p of P.bag.items) if (p.type === 'armor' && takes(p)) add(`.iv-it[data-where="bag"][data-uid="${p.uid}"]`);
      return;
    }
    if (it.type === 'armor') add(`.iv-eq[data-eq="${G.ARMOR_BY_ID[it.id].slot}"]`);
    else if (it.type === 'part') add('.iv-parts');
    else if (it.type === 'att') {
      const a = G.ATT_BY_ID[it.id];
      root.querySelectorAll('.iv-as').forEach((n) => { const [i, sl] = n.dataset.as.split(':'); const w = slotW(i); if (w && sl === a.slot && G.attOk(a, w)) n.classList.add('iv-glow'); });
      if (window.G_MOBILE) root.querySelectorAll('.iv-wbox').forEach((n) => { const w = n.dataset.melee ? P.melee : G.weapons.gunSlots()[+n.dataset.wslot]; if (w && !(n.dataset.melee && a.slot !== 'core') && G.attOk(a, w)) n.classList.add('iv-glow'); });
    } else { const k = IV.specOf(it); if (k) add(`.iv-spec[data-spec="${k}"]`); }
  }
  // repair kit held over a piece: the bar shows the part that would come back (pulsing cyan) and a small "+150" / "最大" tag (the armourer's box: what it does)
  function previewKit(piece, kit) {
    const el = root.querySelector(`.iv-it[data-uid="${piece.uid}"]`); if (!el) return;
    const gain = IV.kitGain(kit, piece), m = IV.durMax(piece), box = IV.isToolbox(kit);
    const note = document.createElement('b'); note.className = 'iv-kitnote' + (gain > 0 || box ? '' : ' no'); note.textContent = box ? (gain > 0 ? '全回復＋リロール' : 'リロール') : gain > 0 ? `+${Math.round(gain)}` : '耐久最大';
    el.appendChild(note);
    const bar = el.querySelector('.iv-dur'); if (bar && gain > 0) { bar.classList.add('iv-mend'); bar.style.setProperty('--pf', ((IV.durOf(piece) + gain) / m).toFixed(3)); }
  }
  // a bag tool in hand: one line beside the cursor on where it goes (or that there is nothing to use it on)
  function kitGuide(it) {
    const n = root.querySelectorAll('.iv-glow').length, g = document.createElement('div'); g.className = 'iv-kitguide';
    if (IV.isChisel(it)) g.innerHTML = n ? '<span>⚒️ 光る武器へドラッグで<b>レアリティ+1</b></span>' : '<span>⚒️ レアリティを上げられる武器はない</span>';
    else if (IV.isToolbox(it)) g.innerHTML = n ? `<span>${boxIcon()} 光る防具へドラッグで<b>耐久全回復＋リロール1回</b></span>` : `<span>${boxIcon()} 防具がない</span>`;
    else g.innerHTML = n ? `<span>🛠️ 光る防具へドラッグで<b>耐久+${IV.kitPower(it)}</b></span>` : '<span>🛠️ 傷んでいる防具はない</span>';
    if (!n) g.classList.add('no');
    document.body.appendChild(g); return g;
  }
  function dims() { const [w, h] = IV.baseSize(drag.f.it); return drag.rot ? [h, w] : [w, h]; }
  function moveGhost(x, y) {
    drag.x = x; drag.y = y;
    let w, h;
    if (drag.f.it) { [w, h] = dims(); w = w * CS - 3; h = h * CS - 3; drag.ghost.style.width = w + 'px'; drag.ghost.style.height = h + 'px'; if (IV.shaped(drag.f.it) && drag.gRot !== drag.rot) { drag.gRot = drag.rot; shapeTo(drag.ghost, drag.f.it, drag.rot, CS); } }
    else { w = drag.w0; h = drag.h0; }
    drag.ghost.style.left = x - Math.min(drag.gx, w - 10) + 'px'; drag.ghost.style.top = y - Math.min(drag.gy, h - 10) + 'px';
    root.querySelectorAll('.iv-hl').forEach((n) => n.remove());
    const t = target(x, y);
    drag.ghost.classList.toggle('iv-out', !!(t && t.ground && (drag.f.it || drag.f.wslot !== undefined || drag.f.melee || drag.f.kit || drag.f.pr) && !drag.f.as));
    if (drag.f.pr) root.querySelectorAll('.iv-contbody').forEach((n) => n.classList.toggle('hover', !!(t && t.into)));
    root.querySelectorAll('.iv-kitnote').forEach((n) => n.remove());
    root.querySelectorAll('.iv-dur.iv-mend').forEach((n) => { n.classList.remove('iv-mend'); n.style.removeProperty('--pf'); });
    const kp = isRepair(drag.f.it) ? kitPiece(t, drag.f.it, drag.rot) : null; // a repair kit over an armour piece: preview what it would restore instead of the cell highlight
    if (kp) previewKit(kp, drag.f.it);
    if (drag.guide) { drag.guide.style.left = drag.ghost.style.left; drag.guide.style.top = parseFloat(drag.ghost.style.top) + h + 8 + 'px'; // (just under the held item)
      drag.guide.style.display = kp ? 'none' : ''; }
    if (t && t.grid && drag.f.it && !kp) {
      const ok = canDrop(t);
      const [gw, gh] = dims();
      const hl = document.createElement('div'); hl.className = 'iv-hl' + (ok ? '' : ' bad');
      hl.style.left = t.cx * t.cs + 'px'; hl.style.top = t.cy * t.cs + 'px'; hl.style.width = gw * t.cs - 3 + 'px'; hl.style.height = gh * t.cs - 3 + 'px';
      if (IV.shaped(drag.f.it)) hl.style.clipPath = `path(evenodd,'${shapePath(drag.f.it, drag.rot, t.cs)}')`;
      t.grid.appendChild(hl);
    }
    // (the held copy lies over the cells it would take: where it cannot go it says so itself, edged in the red of those cells)
    drag.ghost.classList.toggle('iv-nofit', !!(t && t.grid && drag.f.it && !kp && !canDrop(t)));
    root.querySelectorAll('.iv-eq').forEach((n) => n.classList.toggle('hover', !!(t && t.eq === n.dataset.eq)));
    root.querySelectorAll('.iv-as').forEach((n) => n.classList.toggle('hover', !!(t && t.as === n.dataset.as)));
    { const hw = t && (t.wslot !== undefined ? t.wslot : (t.as && drag.f.it && drag.f.it.type === 'att' ? +t.as.split(':')[0] : undefined)); root.querySelectorAll('[data-wslot]').forEach((n) => n.classList.toggle('hover', hw !== undefined && hw === +n.dataset.wslot)); }
    root.querySelectorAll('[data-sk]').forEach((n) => n.classList.toggle('hover', !!(t && t.sk !== undefined && t.sk === n.dataset.sk)));
  }
  // where the held thing would be let go. The places that take things (a grid, a pocket, an armour place, a socket, a weapon's or a
  // skill's box, the parts) answer by their own rules; anywhere else - the card, the panels' margins, the bar, the help line, the dark
  // round them - throws it away (not in the hall: noDrop)
  function target(x, y) {
    drag.ghost.style.display = 'none';
    const el = document.elementFromPoint(x, y);
    drag.ghost.style.display = '';
    const away = () => (noDrop() ? null : { ground: true });
    if (!el) return away();
    // (a menu, or anything over the screen that is not of it: nothing happens)
    if (el.closest('.iv-menu')) return null;
    // a kit or parts held: out of the screen's places they are laid on the ground; parts on the open box (its head or its cells) go into it.
    // Over a cell, a box, a pocket, the parts or the box's card nothing happens
    if (drag.f.kit || drag.f.pr) {
      if (drag.f.pr && IV.openCont && el.closest('.iv-contbody, .iv-conthead')) return { into: true };
      if (el.closest('[data-eq], [data-as], [data-wslot], [data-sk], [data-melee], [data-grid], .iv-spec, .iv-parts, .iv-ptstrip, .iv-contp, .iv-it')) return null;
      return away();
    }
    if (el.closest('.iv-kitsp')) return null; // (the kits' cell takes nothing)
    const eq = el.closest('[data-eq]'); if (eq) return { eq: eq.dataset.eq };
    const as = el.closest('[data-as]'); if (as) return { as: as.dataset.as };
    const ws = el.closest('[data-wslot]'); if (ws) return { wslot: +ws.dataset.wslot };
    const sk = el.closest('[data-sk]'); if (sk) return { sk: sk.dataset.sk };
    if (el.closest('[data-melee]')) return drag.f.it ? { melee: true } : null;
    if (el.closest('.iv-parts')) return drag.f.it && drag.f.it.type === 'part' ? { parts: true } : null;
    const grid = el.closest('[data-grid]');
    if (grid && !drag.f.it && (drag.f.wslot !== undefined || drag.f.melee)) return { grid, key: grid.dataset.grid, whole: true }; // a weapon put away: any free cell
    if (grid && drag.f.it) {
      const r = grid.getBoundingClientRect(), [w, h] = dims(), cs = +grid.dataset.cs || CS;
      const gl = x - Math.min(drag.gx, w * cs - 10), gt = y - Math.min(drag.gy, h * cs - 10);
      return { grid, key: grid.dataset.grid, cs, cx: Math.round((gl - r.left) / cs), cy: Math.round((gt - r.top) / cs) };
    }
    if (grid) return null; // (a skill's box over a grid: nothing)
    return away();
  }
  UIV._target = (x, y) => (drag ? target(x, y) : null);
  function canDrop(t) {
    const c = contOf(t.key), it = drag.f.it; if (!c) return false;
    if (it.type === 'part' && isMine(c) && !isMine(drag.f.from)) return true; // (it goes to the parts count, wherever it is let go)
    if (c.accept && !c.accept(it)) return false;
    if (IV.fitsAt(c, it, t.cx, t.cy, drag.rot, c === drag.f.from ? it : null)) return true;
    const over = IV.under(c, it, t.cx, t.cy, drag.rot);
    if (over.length === 1) { const o = over[0]; if (IV.stacks(o) && o.type === it.type && o.id === it.id && o.n < IV.maxStack(o)) return true; return !!drag.f.from; }
    return false;
  }
  // two items trade places
  function trySwap(f, it, c, cx, cy, rot, over) {
    const src = f.from; if (!src) return false;
    const oldX = it.x, oldY = it.y, oldRot = it.rot, oX = over.x, oY = over.y, oRot = over.rot;
    src.items = src.items.filter((o) => o !== it); c.items = c.items.filter((o) => o !== over);
    let placed = false;
    if ((!c.accept || c.accept(it)) && IV.fitsAt(c, it, cx, cy, rot)) {
      it.x = cx; it.y = cy; it.rot = rot; c.items.push(it);
      if (!src.accept || src.accept(over)) {
        for (const r2 of [!!over.rot, !over.rot]) {
          if (IV.fitsAt(src, over, oldX, oldY, r2)) { over.x = oldX; over.y = oldY; over.rot = r2; src.items.push(over); placed = true; break; }
        }
        if (!placed) { const sp = IV.findSpot(src, over); if (sp) { Object.assign(over, sp); src.items.push(over); placed = true; } }
      }
      if (!placed) c.items = c.items.filter((o) => o !== it);
    }
    if (!placed) { it.x = oldX; it.y = oldY; it.rot = oldRot; over.x = oX; over.y = oY; over.rot = oRot; src.items.push(it); c.items.push(over); return false; }
    hand(over);
    IV.changed(src); IV.changed(c);
    return true;
  }
  // (only the finger that carries: another one already on the glass - put down before this press - lifting or sliding let the thing go
  // where that finger was, or pulled it there. The phone's long press lets go by a made-up release of its own: __m2, mobile.js)
  const ownPtr = (e) => !drag || drag.pid === undefined || e.pointerId === drag.pid || !!e.__m2;
  const onMove = (e) => { if (drag && ownPtr(e)) { moveGhost(e.clientX, e.clientY); edgeWatch(); } };
  const onUp = (e) => { if (ownPtr(e)) endDrag(target(e.clientX, e.clientY)); };
  function endDrag(t) {
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerup', onUp);
    window.removeEventListener('pointercancel', onCancel); window.removeEventListener('blur', onCancel);
    if (!drag) return;
    IV.acts = (IV.acts || 0) + 1; // something was dragged and dropped (the tutorial watches this)
    const { f, ghost, el } = drag; const it = f.it;
    ghost.remove(); el.classList.remove('iv-dragging'); if (drag.guide) drag.guide.remove();
    clearMarks();
    const rot = drag.rot; drag = null;
    // (what was held may have moved meanwhile - a pickup, a thing used up: then nothing happens)
    if (it && !stillThere(f)) { G.sfx.ui('deny'); render(); return; }
    // guns / skills onto each other
    if (f.melee) {
      if (t && t.grid && t.key === 'bag') { const m = P.melee; if (GM.stowMelee()) { G.sfx.ui('click'); G.ui.toastSmall(`🎒 ${m.def.name} をインベントリへ`); } else { G.sfx.ui('deny'); G.ui.toastSmall('🎒 インベントリに空きがない'); } render(); return; }
      if (t && t.ground) { const m = P.melee; if (m && GM.dropMelee()) { G.sfx.ui('click'); G.ui.toastSmall(`🗑️ ${m.def.name} を捨てた`); } else { G.sfx.ui('deny'); G.ui.toastSmall('素手は捨てられない'); } }
      render(); return;
    }
    if (f.wslot !== undefined && t && t.ground) {
      const w = G.weapons.gunSlots()[f.wslot];
      if (w && GM.dropGun(w)) { G.sfx.ui('click'); G.ui.toastSmall(`🗑️ ${w.def.name} を捨てた`); } else G.sfx.ui('deny');
      render(); return;
    }
    if (f.wslot !== undefined && t && t.grid && t.key === 'bag') {
      const w = G.weapons.gunSlots()[f.wslot];
      if (w && GM.stowGun(w)) { G.sfx.ui('click'); G.ui.toastSmall(`🎒 ${w.def.name} をインベントリへ`); } else { G.sfx.ui('deny'); G.ui.toastSmall('🎒 インベントリに空きがない'); }
      render(); return;
    }
    if (f.wslot !== undefined) { if (t && t.wslot !== undefined && t.wslot !== f.wslot) swapGuns(); render(); return; }
    if (f.sk !== undefined) { if (t && t.sk !== undefined && +t.sk !== f.sk) swapSkills(f.sk, +t.sk); render(); return; }
    if (f.kit) { if (t && t.ground && G.Medkit) G.Medkit.drop(); render(); return; }
    if (f.pr) {
      // (the count read again: it may have changed while held)
      const n = G.Parts ? G.Parts.count(f.pr) : 0;
      if (t && (t.into || t.ground) && !n) G.sfx.ui('deny');
      else if (t && t.into && IV.openCont) { partOut(f.pr, n, IV.openCont); return; }
      else if (t && t.ground) { partOut(f.pr, n, null); return; }
      render(); return;
    }
    if (!t) { render(); return; }
    hand(it);
    if (t.ground) { if (f.as) { render(); return; } { const nm = IV.def(it) ? IV.def(it).name : ''; discard(f); if (nm && !noDrop()) G.ui.toastSmall(`🗑️ ${nm} を捨てた`); } return; }
    // the chisel dropped on a weapon (its box, a socket of it, or a weapon in the bag) raises it instead of moving
    if (IV.isChisel(it) && isMine(f.from)) { const a = chiselArm(t, it, rot); if (a !== undefined) { chiselOn(f, it, a); return; } }
    // a part dropped anywhere on a gun's box (even on the wrong little socket) goes into the socket it belongs to
    if (t.as && t.as[0] !== 'm' && it.type === 'att' && G.ATT_BY_ID[it.id] && !(f.as && f.as.w === G.weapons.gunSlots()[+t.as.split(':')[0]])) t = { wslot: +t.as.split(':')[0] };
    if (t.melee && it.type === 'att') t = { as: 'm:core' }; // (a part dropped on the melee weapon's box goes to its core socket)
    if (t.melee) { if (it.type === 'melee' && GM.equipArm(it, f.from)) G.sfx.mech('switch'); else { G.sfx.ui('deny'); if (it.type !== 'melee') G.ui.toastSmall('その枠は近接武器専用'); } render(); return; }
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
      if (!a || !w) { G.sfx.ui('deny'); G.ui.toastSmall('その枠はアタッチメント専用'); }
      else if (a.slot !== sl) { G.sfx.ui('deny'); G.ui.toastSmall(`${a.name} は ${G.ATT_SLOTS[a.slot].icon}${G.ATT_SLOTS[a.slot].name} 枠用`); }
      else if (!G.attOk(a, w)) { G.sfx.ui('deny'); G.ui.toastSmall(a.slot === 'core' && G.ownEl(w) ? '属性を持つ武器には属性コアを装着できない' : 'この武器には装着できない'); }
      else if (f.as) { if (f.as.w !== w && GM.moveAtt(it.id, f.as.w, w)) G.sfx.mech('magIn'); }
      else if (isMine(f.from)) { equipAtt(it, w); return; }
      else {
        IV.remove(f.from, it); const was = IV.noAuto; IV.noAuto = true; let left; try { left = IV.stow(P, it); } finally { IV.noAuto = was; }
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
      const c = contOf(t.key);
      if (c.accept && !c.accept(it)) { G.sfx.ui('deny'); G.ui.toastSmall(`その枠は${c.name}専用`); render(); return; }
      if (IV.fitsAt(c, it, t.cx, t.cy, rot, c === f.from ? it : null)) {
        if (f.eq) IV.unworn(P, f.eq); else if (c !== f.from) IV.remove(f.from, it);
        it.x = t.cx; it.y = t.cy; it.rot = rot;
        if (!c.items.includes(it)) c.items.push(it);
        IV.changed(c); G.sfx.ui('click');
      } else {
        const over = IV.under(c, it, t.cx, t.cy, rot);
        const o = over.length === 1 ? over[0] : null;
        if (o && IV.stacks(o) && o.type === it.type && o.id === it.id && o.n < IV.maxStack(o)) { const k = Math.min(IV.maxStack(o) - o.n, it.n); o.n += k; it.n -= k; if (it.n <= 0) IV.remove(f.from, it); else if (f.from) IV.changed(f.from); IV.changed(c); G.sfx.ui('click'); }
        else if (o && !f.eq && f.from && trySwap(f, it, c, t.cx, t.cy, rot, o)) G.sfx.ui('select');
        else G.sfx.ui('deny');
      }
    }
    render();
  }
  window.addEventListener('keydown', (e) => {
    if (!shown) return;
    if (drag && e.code === 'KeyR' && drag.f.it) { e.preventDefault(); e.stopPropagation(); drag.rot = !drag.rot; moveGhost(drag.x, drag.y); return; }
    if (e.code === 'Escape' || G.BIND.status.includes(e.code) || (G.BIND.inventory && G.BIND.inventory.includes(e.code)) || (IV.openCont && G.BIND.interact.includes(e.code))) { e.preventDefault(); e.stopImmediatePropagation(); if (!e.repeat) { if (e.code === 'Escape') G.game.escCloseT = performance.now(); UIV.close(); } return; }
    // Q / E: the tabs (looting, E closes: Q alone goes round)
    if (!drag && !e.repeat && !e.ctrlKey && !e.altKey && !e.metaKey && (e.code === 'KeyQ' || e.code === 'KeyE') && !moves(e.code)) { e.preventDefault(); e.stopImmediatePropagation(); stepTab(e.code === 'KeyQ' && tabKey(1) !== 'Q' ? -1 : 1); return; }
    // 1-4: the kind filter (all / gear / consumables / valuables); a digit bound to moving keeps moving
    if (TAB === 'inv' && !drag && !e.repeat && /^Digit[1-4]$/.test(e.code) && !e.ctrlKey && !e.altKey && !e.metaKey && !moves(e.code)) {
      e.preventDefault(); setKf(KINDS[+e.code.slice(5) - 1][0]);
    }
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
  // (while it is open, a change that came by itself waits: later(). Closed, the screen is brought up to date)
  function closeMenu() { if (menu) { menu.remove(); menu = null; if (due && shown) later(); } }
  function openMenu(el, e) {
    closeMenu(); hideTip();
    const f = findIt(el); if (!f.it) return;
    const it = f.it, opts = [];
    if (f.as) opts.push(['📥 外してインベントリへ', () => unequipAtt(f.as)]);
    else if (it.type === 'att' && isMine(f.from)) for (const w of armsAll()) if (G.attOk(G.ATT_BY_ID[it.id], w)) opts.push([`🔩 装着：${w === P.melee ? '' : G.weapons.keyLabel(w)}${w.def.name}`, () => equipAtt(it, w)]);
    if (f.as) { popMenu(opts.map(([l, fn]) => [l, () => { if (stillThere(f)) fn(); else { G.sfx.ui('deny'); render(); } }]), e); return; }
    if (isMine(f.from) && usable(it)) opts.push(['🍶 使う', () => { UIV.close(); G.abilities.useItemId(it.id); }]);
    if (isMine(f.from) && usable(it) && P.itemCount(it.id) > 1) { const n = P.itemCount(it.id); opts.push([`🍶 まとめて使う（×${n}）`, () => { UIV.close(); G.abilities.queueUse(it.id, n); }]); }
    if (isMine(f.from) && IV.isChisel(it) && G.Parts) for (const a of G.Parts.arms()) if (!G.Parts.chiselWhy(a)) opts.push([`⚒️ レアリティ+1：${a.where} ${a.def.name}`, () => chiselOn(f, it, a)]);
    if (isMine(f.from) && IV.isToolbox(it)) for (const p of G.Forge.pieces()) opts.push([`${boxIcon()} ${IV.kitGain(it, p) > 0 ? '耐久全回復＋リロール' : 'リロール'}：${Object.values(P.equip).includes(p) ? '装備中 ' : ''}${G.ARMOR_BY_ID[p.id].name}`, () => boxOn(f, it, p)]);
    else if (isMine(f.from) && isRepair(it)) { const w = worstWorn(), wd = w && G.ARMOR_BY_ID[w.id]; if (w) opts.push([`🛠️ 最も傷んでいる防具を修理：${wd.name} ${Math.ceil(IV.durOf(w))}/${IV.durMax(w)}`, () => mend(f, it, w)]); }
    if (it.type === 'armor' && !f.eq) opts.push(['🛡️ 装備する', () => { IV.equip(P, it, f.from); render(); }]);
    if (IV.isArm(it)) opts.push([`${it.type === 'gun' ? '🔫' : '🗡️'} 装備する${it.type === 'gun' && P.weapons.length >= P.stats.weaponSlots ? ' — 持っている銃と入れ替え' : it.type === 'melee' && P.melee && P.melee.id !== (G.BARE_MELEE || 'fists') ? ' — 今の近接武器と入れ替え' : ''}`, () => { if (GM.equipArm(it, f.from)) G.sfx.mech('switch'); else G.sfx.ui('deny'); render(); }]);
    if (f.eq) opts.push(['📥 外す', () => { IV.unequip(P, f.eq); render(); }]);
    if (f.eq) opts.push(lockOpt(f.eq));
    if (IV.openCont && !f.eq) opts.push([isMine(f.from) ? '📤 箱へ移す' : '📥 インベントリへ', () => quickMove(f)]);
    if (IV.stacks(it) && it.n > 1 && !f.eq) opts.push(['✂️ 半分に分ける', () => { const k = Math.floor(it.n / 2); const part = IV.make(it.type, it.id, k); const s = IV.findSpot(f.from, part); if (!s) { G.sfx.ui('deny'); return; } it.n -= k; Object.assign(part, s); f.from.items.push(part); IV.changed(f.from); render(); }]);
    if (!f.eq) opts.push(['↻ 回転', () => { const nr = !it.rot; if (IV.fitsAt(f.from, it, it.x, it.y, nr, it)) { it.rot = nr; IV.changed(f.from); render(); } else G.sfx.ui('deny'); }]);
    if (!noDrop()) opts.push(['🗑️ 捨てる', () => discard(f)]);
    // (shown to the others: the ping's mark with this thing's name over where you stand - a hook, filled where the pings are made)
    if (UIV.onShow && (isMine(f.from) || f.eq)) opts.push(['📣 仲間に見せる', () => UIV.onShow(it)]);
    opts.push(npOpt(it));
    if (!opts.length) return;
    // (the thing is looked for again when a line is chosen: it may have moved, been used up or picked up meanwhile)
    popMenu(opts.map(([l, fn], i) => [l, () => { if (i === opts.length - 1 || stillThere(f)) { hand(it); fn(); } else { G.sfx.ui('deny'); render(); } }]), e);
  }
  // 今後は拾わない: the kind of this thing never comes into the bag by itself again (to the box by the gates instead), or it does again
  function npOpt(it) { const t = it.type, id = it.id; return IV.noPick(it) ? ['↩ 拾うようにする', () => { IV.setNoPick(t, id, false); G.sfx.ui('click'); render(); }] : ['🚫 今後は拾わない', () => { IV.setNoPick(t, id, true); G.sfx.ui('click'); render(); }]; }
  // the list of the kinds marked so (shown only when there are any; folded until opened), each to be taken off
  let npOpen = false;
  function npBox(strip) {
    const L = IV.noPickList(); if (!L.length) { npOpen = false; return ''; }
    const rows = npOpen ? `<div class="iv-npl">${L.map(([t, id]) => { const d = IV.def({ type: t, id }); return `<div class="iv-npr" style="--rc:${R(d.rarity)}"><span class="iv-npi">${t === 'armor' ? G.armorIcon(d) : d.icon}</span><b>${U.esc(d.name)}</b><button data-npx="${U.esc(t + ':' + id)}" title="拾うようにする">外す</button></div>`; }).join('')}</div>` : '';
    return `<div class="iv-npbox${strip ? ' strip' : ''}"><button class="iv-npt${npOpen ? ' on' : ''}" data-npt="1"><b class="iv-npm">${NP_SVG}</b>${strip ? '' : '<span>拾わないアイテム</span>'}<em>${L.length}</em>${strip ? '' : `<i>${npOpen ? 'たたむ' : 'ひらく'}</i>`}</button>${rows}</div>`;
  }
  function wireNp(s) {
    const t = s.querySelector('[data-npt]'); if (t) t.onclick = () => { npOpen = !npOpen; G.sfx.ui('click'); render(); };
    s.querySelectorAll('[data-npx]').forEach((b) => { b.onclick = () => { const k = b.dataset.npx, i = k.indexOf(':'); IV.setNoPick(k.slice(0, i), k.slice(i + 1), false); G.sfx.ui('click'); render(); }; });
  }
  // the lock on an armour part: the automatic choice (picking up, a spare after a break) leaves a locked part alone
  function lockOpt(slot) { return IV.locked(P, slot) ? ['🔓 自動で替えてよい', () => { IV.setLock(P, slot, false); G.sfx.ui('click'); render(); }] : ['🔒 自動で替えない', () => { if (!P.equip[slot]) return; IV.setLock(P, slot, true); G.sfx.ui('click'); render(); }]; }
  // a bare armour slot holds no lock (a lock belongs to the piece worn); a worn piece's menu comes by its own cell. Long press (touch):
  // the worn piece's menu; a drag already begun is put back
  function wireEq(el) {
    el.addEventListener('pointerdown', (e) => {
      if (UIV.viewOnly || e.pointerType !== 'touch' || e.target.closest('.iv-lk')) return;
      const x0 = e.clientX, y0 = e.clientY;
      const stop = () => { clearTimeout(tm); window.removeEventListener('pointermove', mv, true); window.removeEventListener('pointerup', stop, true); window.removeEventListener('pointercancel', stop, true); };
      const mv = (ev) => { if (Math.hypot(ev.clientX - x0, ev.clientY - y0) > 12) stop(); };
      const tm = setTimeout(() => {
        stop(); if (drag) abortDrag();
        const itEl = el.querySelector('.iv-it');
        if (itEl) openMenu(itEl, { clientX: x0, clientY: y0 });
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
  // the kinds of stat starred for the armour that goes on by itself (two at most): the button by the armour's title (a phone: at the end of
  // the armour's row) and its list, which stays open while kinds are being chosen
  function starBtn(small) {
    if (UIV.viewOnly) return '';
    const L = IV.starKinds().filter((k) => IV.starred(k.id));
    return `<button class="iv-starb${L.length ? ' on' : ''}" title="自動装備で優先する能力">${STAR_SVG}${small ? `<b>${L.length || ''}</b>` : `<span>${L.length ? L.map((k) => k.name).join('・') : '優先する能力'}</span>`}</button>`;
  }
  function starMenu(at) {
    if (UIV.viewOnly) return;
    closeMenu(); hideTip();
    popMenu([[`自動装備で優先する能力（${IV.STAR_MAX}つまで）`, () => starMenu(at)]].concat(IV.starKinds().map((k) => [`<span class="iv-str${IV.starred(k.id) ? ' on' : ''}">${STAR_SVG}${k.name}</span>`, () => {
      if (IV.setStar(k.id, !IV.starred(k.id))) G.sfx.ui('click'); else { G.sfx.ui('deny'); G.ui.toastSmall(`優先できるのは${IV.STAR_MAX}つまで`); }
      render(); starMenu(at);
    }])), at, 'stars');
    const head = menu && menu.firstChild; if (head) head.classList.add('iv-mh');
  }
  function popMenu(opts, e, cls) {
    if (menu) { menu.remove(); menu = null; }
    // (one menu element, its lines brought up to date in place each time it opens: G.ui.put)
    menu = menuEl || (menuEl = document.createElement('div')); menu.className = 'iv-menu' + (cls ? ' ' + cls : '');
    G.ui.put(menu, opts.map(([l], i) => `<div data-i="${i}">${l}</div>`).join(''));
    menu.style.left = e.clientX + 'px'; menu.style.top = e.clientY + 'px';
    root.appendChild(menu);
    { const r = menu.getBoundingClientRect(); if (r.bottom > innerHeight - 4) menu.style.top = Math.max(4, e.clientY - r.height) + 'px'; if (r.right > innerWidth - 4) menu.style.left = Math.max(4, innerWidth - r.width - 4) + 'px'; } // (kept on screen: the parts row sits low)
    menu.querySelectorAll('[data-i]').forEach((n) => n.onclick = () => { const o = opts[+n.dataset.i]; const keep = due; due = false; closeMenu(); o[1](); if (keep && shown) render(); });
  }

  // ---------------- the card's text (and the hover card where the card is folded away) ----------------
  // body: the card on the right already shows the name, rarity and kind in its head: only what follows
  UIV.describe = function (it, body) {
    const d = IV.def(it); if (!d) return '';
    if (it && it.type === 'gun') { // the same card as a gun in your hands
      const x = it.gun || {}, w = G.weapons.make(it.id, x.rar);
      w.atts = Object.fromEntries(Object.entries(x.atts || {}).filter(([, a]) => G.ATT_BY_ID[a])); w.kills = x.kills || 0; if (x.el) w.el = x.el; if (x.kit) w.kit = true;
      return G.StatusUI.gunTip(w) + `<div class="ivt-v">ダブルクリック／武器枠へドラッグで装備　売値 ${U.fmt(IV.value(it))}🪙</div>`;
    }
    const rar = G.RARITY[d.rarity];
    let out = body ? '' : `<div class="ivt-h" style="color:${R(d.rarity)}">${it.type === 'armor' ? G.armorIcon(d) : d.icon} ${U.esc(d.name)}</div><div class="ivt-s">${rar ? rar.name : ''} · ${{ item: d.cat === 'grenade' ? '投擲物' : d.passive ? '所持品 · 常時効果' : d.kit ? (d.data.chisel ? '道具 · 武器へドラッグで使用' : '補修具 · 防具へドラッグで使用') : '消耗品', armor: '防具', valuable: '金品 · 売却専用', att: 'アタッチメント', part: `武器の部品 · 枠を取らない`, melee: `近接武器（${d.cat}）` }[it.type]}${it.n > 1 ? ` · ×${it.n}` : ''}</div>`;
    { const tg = G.Elem.itemTag(it), core = it.gun && it.gun.atts && it.gun.atts.core && G.ATT_BY_ID[it.gun.atts.core];
      if (tg) out += `<div class="ivt-r">${G.Elem.chip(tg)} <span style="color:var(--dim)">${core && !d.el ? `${core.icon} ${U.esc(core.name)}を装着中` : it.type === 'item' ? '当たった敵に付く' : it.type === 'att' && d.slot === 'core' ? '装着した武器の攻撃に付く' : it.type === 'att' ? '状態異常と一緒に付く' : '攻撃に付く'}</span></div>`; }
    if (it.type === 'armor') {
      const M = G.ARMOR_MAT_BY_ID[d.mat], S = G.ARMOR_SLOT_BY_ID[d.slot];
      if (!body && isRec(it)) out += REC_LINE;
      if (body) {
        const f = IV.durFrac(it);
        // (a phone's card is small: the durability stands with the other two, what it is made of beside its kind)
        if (window.G_MOBILE) out += `<div class="ivc-st ar"><div><label>防御力</label><b>${d.def}</b></div><div><label>重さ</label><b>${d.weight || '—'}</b></div><div><label>耐久</label><b style="color:${durCol(f)}">${Math.ceil(IV.durOf(it))}<small> / ${IV.durMax(it)}</small></b></div></div>`;
        else out += `<div class="ivc-st"><div><label>防御力</label><b>${d.def}</b></div><div><label>重さ</label><b>${d.weight || '—'}</b></div><div><label>素材</label><b class="jp">${M.name}</b></div></div>`;
        if (!window.G_MOBILE) out += `<div class="ivc-dur"><label>耐久</label><span class="bar"><i style="width:${(f * 100).toFixed(1)}%;background:${durCol(f)}"></i></span><b>${Math.ceil(IV.durOf(it))}<small> / ${IV.durMax(it)}</small></b></div>`;
        if (it.rr) out += `<div class="ivt-r">リロール ${it.rr}回</div>`;
      } else {
        out += `<div class="ivt-r">部位 <b>${S.name}</b>　素材 <b>${M.name}</b></div><div class="ivt-r">🛡️ 防御力 <b>${d.def}</b>　⚖️ 重さ <b>${d.weight || 'なし'}</b></div>`;
      }
      if (it.main) out += `<div class="ivt-main">◆ ${U.esc(G.mainText(it))}${IV.starred(it.main.id) ? STAR_SVG : ''}</div>`;
      if (body && (it.ench || []).length) out += '<div class="ivc-sec">エンチャント</div>';
      for (const e of it.ench || []) out += `<div class="ivt-en">✦ ${G.enchantText(e)}${IV.starred(e.id) ? STAR_SVG : ''}</div>`;
      if (G.ArmorSet) out += (body ? '<div class="ivc-sec set">セット効果</div>' : '') + G.ArmorSet.lines(d.mat, G.player && G.player.equip);
      if (!body) { const f = IV.durFrac(it); out += `<div class="ivt-r">🔧 耐久 <b style="color:${durCol(f)}">${Math.ceil(IV.durOf(it))} / ${IV.durMax(it)}</b>（${Math.round(f * 100)}%）${it.rr ? `　✦ リロール ${it.rr}回` : ''}</div>`; }
      if (it.broken) out += '<div class="ivt-brk">⚠ 破損：修理するまで防御力・メイン・エンチャントなし</div>';
    } else {
      out += `<div class="ivt-d">${U.esc(U.hpText(d.desc || ''))}</div>`;
      // (a weapon's own description is one line of character: what its trait does is told here, with the numbers)
      const T = d.kind === 'weapon' ? G.traitInfo(d) : null;
      if (T && it.type !== 'melee') out += `<div class="ivt-fx">${T.icon} ${T.name}：${T.desc}</div>`;
      else if (d.traitDesc) out += `<div class="ivt-fx">✦ ${d.traitDesc}</div>`;
    }
    if (it.type === 'melee') out += `<div class="ivt-r">${G.weapons.guardStats(d).map(([k, v]) => `${k} <b>${v}</b>`).join('　')}</div>${body ? '' : '<div class="ivt-r">ダブルクリック／近接枠へドラッグで装備</div>'}`;
    out += body ? `<div class="ivc-price"><label>売値</label>🪙<b>${U.fmt(IV.value(it))}</b></div>` : `<div class="ivt-v">売値 ${U.fmt(IV.value(it))}🪙</div>`;
    return out;
  };
  function showTip(html, e, wide) {
    if (!html) return;
    if (!tip) { tip = document.createElement('div'); tip.className = 'iv-tip'; document.body.appendChild(tip); }
    tip.classList.toggle('wide', !!wide);
    G.ui.put(tip, html); // (the same nodes where the next card has the same lines: no new card on every hover)
    tip.style.display = 'block'; placeTip(e);
  }
  function placeTip(e) { if (!tip) return; const w = tip.offsetWidth, h = tip.offsetHeight; tip.style.left = Math.max(4, Math.min(innerWidth - w - 8, e.clientX + 16)) + 'px'; tip.style.top = Math.max(4, Math.min(innerHeight - h - 8, e.clientY + 12)) + 'px'; }
  function hideTip() { if (tip) tip.style.display = 'none'; }
})();
