'use strict';
// The one carry screen (Tab / B). Three tabs along the top (インベントリ / 能力値 / 加護, Q and E). A PC's and a phone's are two layouts of
// the same parts: what is done with a thing (held, let go, equipped, mended, thrown away) is one code for both, only the markup differs.
//   a PC (pcRender and the pc... functions, css/bag.css; 1920x1080): the body at the left - or what is pointed at, js/bagcard.js - then
//     the armour, the bag with its pockets and the weapons, the skills. Looting, what is searched stands where the body does
//   a phone held sideways (render, css/style.css under html.m): the bag, and beside it the card, the armour, the weapons and the skills,
//     packed to fit without scrolling; looting, the box and its card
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
  const inHall = () => !!(G.Lobby && G.Lobby.active);
  // the buyer's counter (a PC's, pawn.js): what is searched is the buyer's table, what is laid on it is sold together. There a thing let go
  // beside every place goes back to where it was: nothing is thrown away by missing the table
  const isPawn = () => !!IV.openCont && IV.openCont.kind === 'pawn', onTable = (f) => isPawn() && f.from === IV.openCont;
  const noDrop = () => inHall() || isPawn();
  // the tab shown: 'inv' (持ち物), 'stat' (能力値), 'boon' (加護)
  const TABS = [['inv', 'インベントリ'], ['stat', '能力値'], ['boon', '加護']];
  let TAB = 'inv';
  UIV.tab = () => TAB;

  // ---------------- open / close ----------------
  function ensureRoot() {
    if (root) return;
    root = document.createElement('div'); root.id = 'inv-ui';
    root.style.willChange = 'opacity'; parkRoot(true); // (its own layer: showing it again is only a change of its opacity)
    if (isPC()) pcRoot();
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
    foot.addEventListener('click', (e) => { if (e.target.closest('#iv-peekback')) UIV.close(); else if (e.target.closest('[data-ops]')) pinList('ops'); });
    // (a phone: the card's buttons; a touch anywhere puts away the numbers one of them opened)
    root.addEventListener('click', (e) => { const b = e.target.closest('.ivc-act [data-act]'); if (b) cardAct(b); });
    root.addEventListener('pointerdown', () => { if (window.G_MOBILE) hideTip(); }, true);
    window.addEventListener('resize', onResize);
  }
  function parkRoot(on) {
    if (on) root.style.opacity = '0'; else root.style.removeProperty('opacity');
    root.classList.toggle('parked', !!on); // (put away it is only unseen, and cut off: nothing of it may take a press meant for the screen above. css/bag.css)
    document.documentElement.classList.toggle('inv-up', !on); // (mobile.css: a phone's own close button stays away while the bag is up - a mark on the page, not a :has of it)
  }
  UIV.open = function (cont, src) {
    P = G.player; GM = G.game;
    if (!P || !GM.run || P.dead) return;
    if (ghostEnd) ghostEnd(); // (the unseen drawing of the first area's fade put away first: invui ghost)
    // (up already, over something else - a box whose answer comes from the host while the buyer's table is up: that one is let go of as a
    // closing lets go of it, or what lies on the table would stay there)
    const last = IV.openSrc;
    if (shown && last && last !== src) { if (drag) endDrag(null); closeMenu(); if (last.onClose) last.onClose(); IV.openCont = null; IV.openSrc = null; }
    IV.openCont = cont || null; IV.openSrc = src || null;
    if (GM.state === 'playing') { GM.state = 'inv'; G.input.exitLock(); }
    ensureRoot();
    const was = shown; shown = true;
    if (!was) TAB = 'inv'; // (every opening shows the things first)
    if (!was && isPC()) { sel = hov = null; const b = BV(); if (b) b.run(true); }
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
  let laid = false;
  UIV.ghost = async function () {
    if (shown || UIV._ghost) return;
    P = G.player; GM = G.game; if (!P || !GM.run || P.dead) return;
    UIV._ghost = true;
    // (the screen built first, as the first run's own warm-up builds it - G.Warm.ui, called after this)
    UIV.warm();
    const t0 = performance.now(), frame = () => new Promise((ok) => requestAnimationFrame(() => ok()));
    const keepCont = IV.openCont, keepSrc = IV.openSrc, sfxUi = G.sfx.ui;
    G.sfx.ui = () => {};
    ghosting = true; G.ui._ghost = true; let unseen = null;
    try {
      ensureRoot(); IV.openCont = null; IV.openSrc = null;
      render();
      // (put away it is cut off whole - css .parked - and what is cut off is not drawn: not so while this lasts, nor under the pointer)
      root.classList.remove('parked'); root.inert = true; root.style.opacity = '0.002';
      // (and what is only drawn once it is open: the pictures of the body and the weapons laid down. Once a page)
      if (!laid && isPC()) { laid = true; const b = BV(); if (b) unseen = b.rehearse(root, LY && LY.u); }
    } catch (e) { console.warn('inventory ghost failed', e); }
    G.sfx.ui = sfxUi; IV.openCont = keepCont; IV.openSrc = keepSrc;
    // (put away when the frames come quickly again, or at once when the inventory is to be shown for real)
    let done = false;
    const end = (ghostEnd = () => {
      if (done) return;
      done = true; ghostEnd = null; if (unseen) unseen();
      root.inert = false; if (!shown) { G.StatusUI.unmount(); parkRoot(true); }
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
    if (isPC()) { sel = hov = null; clearTimeout(hovT); hovT = 0; const b = BV(); if (b) b.run(false); }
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
      G.ui.toastSmall(s.e ? '💀 亡骸から離れた' : s.type === 'chest' ? '📦 宝箱から離れた' : s.type === 'pawn' ? '⚖️ 買取屋から離れた' : '📦 箱から離れた');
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
  // does a name go on one line across a thing this wide (the name's type size as css .iv-nm sets it)
  function nameFits(name, wpx, cell) {
    const fs = Math.max(11, cell * 0.24);
    let em = 0; for (const c of String(name)) em += c.charCodeAt(0) > 0xff ? 1.02 : 0.62;
    return em * fs + fs * 0.7 + 6 <= wpx;
  }
  // a worth on its plate: shortened (1.2k) where the cell is too narrow for it whole, left off where even that would be cut (the card has it)
  function numTag(n, wpx, cell) {
    const fs = Math.max(10, cell * 0.23), fits = (t) => t.length * 0.66 * fs + fs * 0.6 + 4 <= wpx;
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
    const dur = it.type === 'armor' ? durBar(it) : armBar(it), brk = it.broken || G.weapons.broken(it);
    const np = IV.noPick(it);
    const tl = it.type === 'armor' ? `<em class="iv-def">🛡${d.def}</em>` : it.type === 'valuable' ? numTag(IV.value(it), w * cell - 3, cell) : '';
    // (an element's badge rides in the top right, before the count: anywhere lower it sat on the name)
    const tr = `${G.Elem.badge(G.Elem.itemTag(it), 'in')}${it.n > 1 ? `<b class="iv-n">${it.n}</b>` : ''}${ench}${np ? `<b class="iv-npm" title="今後は拾わない">${NP_SVG}</b>` : ''}`;
    const small = named ? '' : ' iv-noname', rec = isRec(it, where);
    if (IV.shaped(it)) return shapedEl(it, where, cell, d, w, h, np);
    return `<div class="iv-it t-${it.type} ${UIV.kindCls(it)}${one ? ' one' : ''}${w === 1 ? ' w1' : ''}${small}${fit ? ' iv-fit' : ''}${rec ? ' iv-rec' : ''}${brk ? ' iv-broken' : ''}${np ? ' iv-np' : ''}${isSel(where, it.uid) ? ' iv-sel' : ''}" data-uid="${it.uid}" data-where="${where}" style="--rc:${R(d.rarity)};--cs:${cell}px;left:${it.x * cell}px;top:${it.y * cell}px;width:${w * cell - 3}px;height:${h * cell - 3}px">
      <span class="iv-ic" style="font-size:${ic}px">${it.type === 'armor' ? G.armorIcon(d) : d.icon}</span>${tl ? `<span class="iv-tl">${tl}</span>` : ''}${tr ? `<span class="iv-tr">${tr}</span>` : ''}${fit ? '<b class="iv-fitb">装着可</b>' : ''}${rec ? `<b class="iv-recb">${REC_SVG}</b>` : ''}<span class="iv-nm">${U.esc(d.name)}</span>${dur}${brk ? '<b class="iv-brk">破損</b>' : ''}</div>`;
  }
  // ---------------- a thing of an odd shape (data_armor.js relics): its cells only ----------------
  // The element is the box round it, cut to its cells (clip-path: a press on a cell it does not take falls through to the grid), with
  // its drawing laid over its cells (turned with it) and its outline in its rarity's colour. Its worth sits in its first cell.
  // (each of its cells stops 3 px short of its right and bottom edges where the next one is not its own, as every thing's box does: the
  // line of the grid shows all round it, inside its bends too. The loops run clockwise: down is a right edge, leftward a bottom one)
  function shapePath(it, rot, cell) {
    return IV.outline(IV.cellsOf(it, rot & 3)).map((L) => 'M' + L.map((p, i) => {
      const a = L[(i + L.length - 1) % L.length], b = L[(i + 1) % L.length], [v0, v1] = a[0] === p[0] ? [a, p] : [p, b], [h0, h1] = a[0] === p[0] ? [p, b] : [a, p];
      return (p[0] * cell - (v1[1] > v0[1] ? 3 : 0)) + ' ' + (p[1] * cell - (h1[0] < h0[0] ? 3 : 0));
    }).join('L') + 'Z').join('');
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
  const artCss = (it, rot, cell) => { const [bw, bh] = IV.baseSize(it), r = rot & 3; return `width:${bw * cell}px;height:${bh * cell}px;${r ? `transform:translate(${[0, bh, bw, 0][r] * cell}px,${[0, 0, bh, bw][r] * cell}px) rotate(${r * 90}deg)` : ''}`; };
  function shapedEl(it, where, cell, d, w, h, np) {
    const p = shapePath(it, it.rot, cell), c0 = IV.cellsOf(it)[0];
    const art = artSvg(d, 'iva' + d.id + '_').replace('<svg class="iv-art"', `<svg class="iv-art" style="${artCss(it, it.rot, cell)}"`);
    return `<div class="iv-it iv-shp t-${it.type} ${UIV.kindCls(it)}${np ? ' iv-np' : ''}${isSel(where, it.uid) ? ' iv-sel' : ''}" data-uid="${it.uid}" data-where="${where}" style="--rc:${R(d.rarity)};--cs:${cell}px;left:${it.x * cell}px;top:${it.y * cell}px;width:${w * cell - 3}px;height:${h * cell - 3}px;clip-path:path(evenodd,'${p}')">`
      + `${art}<svg class="iv-sol" width="${w * cell - 3}" height="${h * cell - 3}"><path class="iv-solu" d="${p}"/><path d="${p}"/></svg>`
      + `<span class="iv-tl" style="left:${c0[0] * cell + 4}px;top:${c0[1] * cell + 3}px"><em class="iv-val">${U.fmt(IV.value(it))}</em>${np ? `<b class="iv-npm" title="今後は拾わない">${NP_SVG}</b>` : ''}</span></div>`;
  }
  // a held odd-shaped thing: its cut, drawing and outline made again for the cell size and turn it is held at
  function shapeTo(el, it, rot, cell) {
    const [bw, bh] = IV.baseSize(it), [w, h] = rot & 1 ? [bh, bw] : [bw, bh], p = shapePath(it, rot, cell);
    el.style.clipPath = `path(evenodd,'${p}')`;
    const a = el.querySelector('.iv-art'); if (a) a.setAttribute('style', artCss(it, rot, cell));
    const o = el.querySelector('.iv-sol'); if (o) { o.setAttribute('width', w * cell - 3); o.setAttribute('height', h * cell - 3); o.querySelectorAll('path').forEach((q) => q.setAttribute('d', p)); }
    const t = el.querySelector('.iv-tl'); if (t) { const c0 = IV.cellsOf(it, rot)[0]; t.style.left = c0[0] * cell + 4 + 'px'; t.style.top = c0[1] * cell + 3 + 'px'; }
  }
  // armour durability: a thin bar along the bottom of the cell (green > amber > red)
  const durCol = (f) => (f > 0.5 ? '#6ee06a' : f > 0.2 ? '#f0b040' : '#ff4a3a');
  function durBar(it) { const f = IV.durFrac(it); return `<i class="iv-dur" style="--f:${f.toFixed(3)};--dc:${durCol(f)}"></i>`; }
  // a weapon's, in a cell or in its box (durability.js); '' for what does not wear
  const armWear = (o) => { if (!G.Dur.wears(o)) return ''; const n = G.weapons.durInfo(o); return `・<span style="color:${n.col}">${n.text}</span>`; };
  function armBar(o) { if (!G.Dur.wears(o)) return ''; const n = G.weapons.durInfo(o); return `<i class="iv-dur" style="--f:${n.k.toFixed(3)};--dc:${n.col}"></i>`; }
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
  // the melee weapon's one socket: the 属性コア (closed on a weapon with an element of its own, absent on bare hands)
  function meleeCore(m) {
    if (!m || m.id === (G.BARE_MELEE || 'fists')) return '';
    return socket(m, 'm', 'core');
  }
  // one gun's sockets, in the card of the chosen gun. The part fitted, or why there is none (data-why): an empty one that a part in the bag
  // would go into is marked, one no part of this kind is made for is dimmed, so the empty ones that matter stand out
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
  const sockets = (w, i) => G.attSlots(w).map((sl) => socket(w, i, sl)).join('');
  function weaponBoxes() {
    const W = G.weapons, guns = W.gunSlots();
    const out = [0, 1].map((i) => {
      const w = guns[i];
      if (!w) return `<div class="iv-wbox empty" data-wslot="${i}"><div class="iv-wh"><kbd>${G.K('w' + (i + 1))}</kbd><span class="wnm"><b class="dim">武器枠：空き</b></span></div></div>`;
      const dps = Math.round(W.gunDps(w)); // (same number as the status screen: 与ダメージ included)
      return `<div class="iv-wbox${isSel('w:' + i, 0) ? ' iv-sel' : ''}" data-wslot="${i}" style="--rc:${R(w.def.rarity)}"><div class="iv-wh"><kbd>${G.K('w' + (i + 1))}</kbd><span class="wnm"><b style="color:${R(w.def.rarity)}">${U.esc(w.def.name)}${G.Elem.badge(w, 'in')}</b><small>${U.esc(w.def.cat || '')}${armWear(w)}</small></span><span class="wdps"><b>${dps}</b><small>DPS</small></span></div>${armBar(w)}</div>`;
    });
    const m = P.melee, md = m.def, mv = W.meleeView(m), mfx = W.meleeFx ? W.meleeFx(md) : [];
    out.push(`<div class="iv-wbox mel${isSel('w:m', 0) ? ' iv-sel' : ''}" data-melee="1" style="--rc:${R(md.rarity)}"><div class="iv-wh"><kbd>${G.K('w3')}</kbd><span class="wnm"><b style="color:${R(md.rarity)}">${U.esc(md.name)}${G.Elem.badge(m, 'in')}</b><small>${U.esc(md.cat || '')}${armWear(m)}${md.id === (G.BARE_MELEE || 'fists') ? '・素手' : mfx.length ? ' · ' + U.esc(mfx[0]) : ''}</small></span><span class="wdps"><b>${Math.round(mv.dps)}</b><small>DPS</small></span></div>${armBar(m)}</div>`);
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
      out.push(`<div class="iv-sk${i === 0 ? ' ult' : ''}" data-sk="${i}" style="--rc:${R(sk.def.rarity)}"><span class="sb">${skKbd(key)}<span class="sic">${sk.def.icon}${G.Elem.badge(G.Elem.ofSlot(sk))}</span><span class="slv">${A.lvHTML(sk)}</span></span><span class="snm">${U.esc(sk.def.name)}</span><span class="sst${ready ? ' ok' : ''}">${st}</span></div>`);
    });
    const pi = P.pileInfo();
    out.push(`<div class="iv-sk fixed" data-sk="pile" style="--rc:var(--gold2)"><span class="sb">${skKbd('crouch')}<span class="sic">🔨</span><span class="slv">Lv${pi.lvl + 1}</span></span><span class="snm">パイル</span><span class="sst${P.pileReady() ? ' ok' : ''}">${P.pileReady() ? 'READY' : Math.ceil(P.pileCd) + 's'}</span></div>`);
    return out.join('');
  }
  // the contracted mercenary under the skills: Lv, HP (with the locked part), XP. Hover for the full numbers.
  function mercChip() {
    const R2 = G.Rooms2, m = GM.run && GM.run.merc; if (!R2 || !m || m.left <= 0 || !R2.mercStats) return '';
    const s = R2.mercStats(m), a = R2.mercAlly, hp = a ? a.hp : s.cap, need = R2.mercNeed(m.lv), down = a && a.down > 0;
    return `<div class="iv-merc${down ? ' down' : ''}" data-merc="1"><div class="mc-h"><span>${s.d.icon}</span><b>Lv${m.lv}</b><small>残${m.left}</small></div><div class="pa-hp"><div style="width:${U.clamp(hp / s.full, 0, 1) * 100}%"></div>${s.downs ? `<i class="pa-lock" style="width:${Math.min(100, s.downs * 25)}%"></i>` : ''}<span>${down ? (a.down === Infinity ? '戦闘不能' : '戦闘不能 ' + Math.ceil(a.down) + '秒') : Math.ceil(hp) + '/' + s.cap}</span></div><div class="pa-xp"><div style="width:${U.clamp((m.xp || 0) / need, 0, 1) * 100}%"></div><span>XP ${m.xp || 0}/${need}</span></div></div>`;
  }
  // ---------------- the screens' frames: the parts marked data-p are patched one by one (each only when its markup changed) ----------------
  const PL = 'iv-pl';
  const INV_PANEL = `<div class="iv-panel iv-invpanel ${PL}"><div class="iv-bagbar" data-p="invh"></div><div class="iv-bagwrap" data-p="bag"></div><div class="iv-specs" data-p="specs"></div></div>`;
  function makeScreen(loot, MB) {
    const t = document.createElement('template');
    let h;
    if (MB) h = loot
      ? `<div class="iv-screen m loot">${INV_PANEL}<div class="iv-side iv-panel ${PL} iv-contp"><div class="iv-eqstrip" data-p="eq"></div><div class="iv-conthead" data-p="conth"></div><div class="iv-contbody" data-p="cont"></div><div class="iv-card" data-p="card"></div></div></div>`
      : `<div class="iv-screen m">${INV_PANEL}<div class="iv-side iv-panel ${PL}"><div class="iv-card" data-p="card"></div><div class="iv-eqstrip" data-p="arm"></div><div class="iv-weaprow" data-p="weap"></div><div class="iv-sks" data-p="skill"></div><div class="iv-mercw" data-p="merc"></div></div></div>`;
    else h = `<div class="iv-screen${loot ? ' loot' : ''}"><div class="iv-card" data-p="card"></div>${loot ? '<div class="iv-contp" data-p="contp"><div class="iv-conthead" data-p="conth"></div><div class="ib-kinds" data-p="kinds"></div><div class="iv-contbody" data-p="cont"></div><div class="ib-sum" data-p="sum"></div></div>' : ''}<div class="ib-sets" data-p="sets"></div><div class="ib-arm" data-p="arm"></div><div class="iv-bagbar" data-p="invh"></div><div class="iv-bagwrap" data-p="bag"></div><div class="iv-specs" data-p="specs"></div><div class="iv-weaprow" data-p="weap"></div><div class="iv-sks" data-p="skill"></div><div class="ib-under" data-p="under"></div></div>`;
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
    for (const el of s.querySelectorAll('.iv-it, .iv-wbox, .iv-sk, .iv-merc, .iv-eq[data-eq], .iv-lk, .ib-sets > .nu-set')) {
      if (el._w) continue;
      el._w = 1;
      const c = el.classList;
      if (c.contains('iv-kit')) wireKit(el);
      else if (c.contains('iv-it')) wire(el);
      else if (c.contains('iv-lk')) wireLock(el);
      else if (c.contains('iv-eq')) wireEq(el);
      else if (c.contains('iv-sk')) wireBox(el, 's');
      else if (c.contains('iv-merc')) wireMerc(el);
      else if (c.contains('nu-set')) { el.addEventListener('mouseenter', () => { kin = el.dataset.set; lamps(); }); el.addEventListener('mouseleave', () => { kin = ''; lamps(); }); }
      else if (el.hasAttribute('data-wslot')) wireBox(el, 'w');
      else if (el.hasAttribute('data-melee')) wireBox(el, 'm');
    }
  }
  function wireMerc(el) {
    if (isPC()) { pcHover(el, () => 'merc'); return; }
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
    scr.querySelectorAll('.iv-glow, .hover, .ib-open').forEach((n) => n.classList.remove('iv-glow', 'hover', 'ib-open'));
  }
  // the sizes, read from the window (a phone held sideways: 844x390 = 1.0; a PC's: pcLayout). u is one design pixel; the cells are whole pixels
  let LY = null, cardOff = false;
  // (what is searched is sized as for its first VIEW_ROWS rows at most - the box by the gates grows without a top: past those its
  // cells do not shrink, it scrolls; SBW: the room its scroll bar takes beside the cells)
  const VIEW_ROWS = 6, PAWN_ROWS = 5, SBW = 16;
  function layout(loot, C) {
    const W = innerWidth, H = innerHeight;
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
  function render() {
    if (!root || (!shown && !warming && !bgRender && !ghosting)) return;
    if (isPC()) { pcRender(); return; }
    due = false;
    const loot = !!IV.openCont, C = IV.openCont;
    const ly = (LY = layout(loot, C));
    CS = ly.cs; PCS = ly.pcs; CCS = ly.ccs; SC = ly.u;
    cardOff = loot && ly.cardH < 60 * ly.u;
    // (nothing chosen yet: the first weapon in the card, not an empty plate)
    if (!loot && !sel) { const i = G.weapons.gunSlots().findIndex(Boolean); sel = { where: i < 0 ? 'w:m' : 'w:' + i, uid: '0' }; }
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
      const s = screens[key] || (screens[key] = makeScreen(loot, true)), sec = s._sec;
      if (scr !== s) { if (scr) scr.remove(); if (G.Icons.refresh) G.Icons.refresh(s); root.insertBefore(s, top.nextSibling); scr = s; } // (refresh: drawings in the screen kept off the page take the bitmaps made meanwhile)
      setAttr(s, 'data-kf', KF);
      // the bag's title line: the filter, the 拾わない list, the worth of the valuables, the sort
      const sortB = UIV.viewOnly ? '' : `<button class="iv-sort btn" id="iv-sort" title="種類 → レアリティ順に並べて左上へ詰める">${SORT_SVG}整理</button>`;
      patch(sec.invh, `${kindBar()}${UIV.viewOnly ? '' : npBox()}<span class="iv-cnt"><em class="iv-vt">💰<b>${U.fmt(valTotal)}</b></em></span>${sortB}`);
      patch(sec.bag, gridEl(P.bag, 'bag'));
      patch(sec.specs, IV.SPEC.map((S) => `<div class="iv-spec" data-spec="${S.id}"><div class="iv-sph"><span>${S.icon} ${S.name}</span><kbd>${G.K(S.key)}</kbd></div>${S.id === 'h' ? healGrid() : gridEl(P.spec[S.id], 'spec:' + S.id, PCS)}</div>`).join(''));
      if (loot) {
        patch(sec.eq, SLOT_ORDER.map((k) => eqBox(SL[k])).join(''));
        patch(sec.conth, `<div class="iv-hd"><span class="en">${C.kind === 'corpse' ? 'REMAINS' : C.kind === 'chest' ? 'CHEST' : 'BOX'}</span><span class="jp">${C.kind === 'corpse' ? U.esc(C.name) + 'の亡骸' : U.esc(C.name)}</span></div>${UIV.viewOnly ? '' : '<button class="btn small iv-all" id="iv-all">全て取る</button>'}`);
        patch(sec.cont, gridEl(C, 'cont', CCS));
        contFrame(sec.cont, C, ly.cvh);
      } else {
        patch(sec.weap, weaponBoxes());
        patch(sec.arm, SLOT_ORDER.map((k) => eqBox(SL[k])).join('') + starBtn());
        patch(sec.skill, skillBoxes());
        patch(sec.merc, mercChip());
      }
      setAttr(sec.card, 'class', 'iv-card' + (cardOff ? ' off' : ''));
      if (!cardOff) patch(sec.card, cardFull());
      patch(foot, '');
      // the other two tabs' pane: drawn only while one of them is shown
      if (TAB !== 'inv' && !bgRender) patch(stp, G.StatusUI.tabHTML(TAB));
      wireAll(s); wireBar(s);
    } finally { AC = null; }
    if (!bgRender) G.StatusUI.mount(root);
  }
  // the buttons of the bag's bar and round it
  function wireBar(s) {
    wireNp(s);
    const stb = s.querySelector('.iv-starb'); if (stb) stb.onclick = (e) => { e.stopPropagation(); starMenu({ clientX: e.clientX, clientY: e.clientY }); };
    const srt = s.querySelector('#iv-sort');
    if (srt) srt.onclick = () => { closeMenu(); IV.acts = (IV.acts || 0) + 1; const ok = IV.sortContainer(P.bag); G.sfx.ui(ok ? 'select' : 'deny'); if (!ok) G.ui.toastSmall('🎒 並べ替えできなかった'); render(); };
    const all = s.querySelector('#iv-all');
    if (all) all.onclick = () => { takeAll(); };
    s.querySelectorAll('.iv-kf button').forEach((b) => { b.onclick = () => { closeMenu(); setKf(b.dataset.kf); }; });
  }
  function topBar(def, st) {
    const run = GM.run || {}, hall = inHall();
    const tabs = TABS.map(([k, n]) => `<button class="${k === TAB ? 'on' : ''}" data-tab="${k}">${n}</button>`).join('');
    const chips = `${hall ? '<span class="iv-chip">降下口</span>' : `<span class="iv-chip"><b>${G.game.area}</b></span>`}<span class="iv-chip">❤<b>${G.ui.hpN(P.hp)}</b><small>/${G.ui.hpN(st.maxHp)}</small></span>${P.os > 0.5 ? `<span class="iv-chip os">🛡<b>+${G.ui.hpN(P.os)}</b></span>` : ''}<span class="iv-chip">🛡<b>${Math.round(def)}</b></span><span class="iv-chip">⚖<b>${(st.weight || 0).toFixed(1)}</b></span>${hall ? '' : `<span class="iv-chip gold">🪙<b>${U.fmt(run.coins || 0)}</b></span>`}`;
    return `<div class="iv-tabs" role="tablist">${tabs}</div><div class="iv-chips">${chips}</div><button class="iv-x" id="iv-x" title="閉じる">✕</button>`;
  }
  // the keys that turn the tabs (Q back, E on; looting, E closes, so Q alone goes round)
  // (a key bound to moving keeps moving: you still walk with the bag open - the other one alone goes round, with both none does)
  const MOVES = ['forward', 'back', 'left', 'right', 'jump', 'sprint', 'crouch'], moves = (c) => MOVES.some((a) => (G.BIND[a] || []).includes(c));
  const tabKey = (k) => { const q = moves('KeyQ') ? '' : 'Q', e = moves('KeyE') || (IV.openCont && G.BIND.interact.includes('KeyE')) ? '' : 'E'; return k < 0 ? q || e : e || q; };

  // ================ a PC's screen (its looks: css/bag.css; the words on its left: js/bagcard.js) ================
  // Laid out on a stage of 1920 x 1080 design pixels in the middle of the window, one of them --u: at the left the body (js/bodyview.js) -
  // or, while something is pointed at, chosen or held, what it is - then the armour, the bag with its pockets and the weapons under it, the
  // skills. Looting, what is searched stands where the body does. Only the markup is another than a phone's: what is done with it is above.
  const BC = G.BagCard, SV = BC.SV, isPC = () => !window.G_MOBILE || !!G.SP;
  const BV = () => (G.BodyView && G.BodyView.ok() ? G.BodyView : null);
  const LAMP = '<i class="ib-lamp"></i>';
  // how worn a thing is, 0 - 1, or null where it does not wear. A weapon's (in hand, or as a thing of a grid) is the wear of the weapons'
  // own to tell (G.weapons.durLine / durInfo / broken), where there is such a thing
  const wearOf = (o) => {
    if (!o) return null;
    if (o.type === 'armor') return IV.durFrac(o);
    const W = G.weapons, v = W.durLine && W.durLine(o) ? (W.durInfo ? W.durInfo(o).k : W.durOf(o)) : null;
    return typeof v === 'number' && v >= 0 ? Math.min(1, v) : null;
  };
  const brokenOf = (o) => !!o && (o.type === 'armor' ? !!o.broken : !!(G.weapons.broken && G.weapons.broken(o)));
  const pcWear = (w) => { const f = wearOf(w); return f == null ? '' : `<span class="ib-wpc${f <= 0.2 ? ' lo' : f <= 0.5 ? ' mid' : ''}"><label>耐久</label><b>${G.weapons.durInfo(w).pct}%</b></span>`; };
  function pcDur(o, cls) { const f = wearOf(o); return f == null ? '' : `<i class="iv-dur${cls ? ' ' + cls : ''}${f >= 0.995 ? ' ib-full' : f <= 0.5 ? ' ib-low' : ''}" style="--f:${f.toFixed(3)};--dc:${f > 0.5 ? '#F4EFE4' : f > 0.2 ? '#E9B45C' : '#DB2A40'}"></i>`; }
  // the armour to put on, of what lies in the bag and in the open box (autowear.js IV.recs, where there is one): a gold star on it. Read once a render
  let recNow = null;
  const pcRecs = () => (IV.recs ? IV.recs(P.bag.items.concat(IV.openCont ? IV.openCont.items : []).filter((o) => o.type === 'armor'), P) : null);
  const recOf = (it) => !!(recNow && it.type === 'armor' && recNow.has(it));
  // the chest's own rules: E takes all and leaves, and what is not to be picked up stays in it (the box by the gates is where that ends up)
  const isChest = () => !!IV.openCont && IV.openCont.kind === 'chest';

  function pcLayout(loot, C) {
    const W = innerWidth, H = innerHeight, u = Math.max(0.5, Math.min(2, Math.min(W / 1920, H / 1080))), B = P.bag, fl = (n) => Math.floor(n + 1e-6);
    // (across: the armour, the bag; with something searched they stand further left, closer, and it has the right side, where the skills were)
    const X = loot ? { ax: 316, aw: 136, bx: 468, bw: 812, pc: 58, wg: 286, ww: 240, as: 48 } : { ax: 580, aw: 152, bx: 752, bw: 896, pc: 64, wg: 320, ww: 256, as: 51 };
    const cs = Math.max(20, fl(Math.min(X.pc * u, X.bw * u / B.cols, 396 * u / B.rows)));
    const cells = IV.SPEC.reduce((n, S) => n + P.spec[S.id].cols, 0);
    const ly = Object.assign(X, { u, ox: Math.max(0, Math.round((W - 1920 * u) / 2)), oy: Math.max(0, Math.round((H - 1080 * u) / 2)), cs, pcs: fl(X.pc * u), ccs: cs, cvh: 0,
      up: 0, us: 0, gap: Math.max(0, (X.bw - X.pc * cells) / (IV.SPEC.length - 1)), as: fl(X.as * u), ct: 0 });
    // (what a low bag leaves: under 56 of it is too little for the weapons' numbers, and it is shared out between the rows)
    { const f = Math.max(0, Math.round(384 - B.rows * cs / u)); ly.us = f < 56 ? Math.round(f * 2 / 3) : f; ly.up = f < 56 ? Math.round(f / 3) : f; }
    if (loot) {
      const tall = C.rows > VIEW_ROWS;
      ly.ccs = Math.max(14, fl(Math.min(X.pc * u, (464 * u - (tall ? SBW : 0)) / C.cols, 348 * u / Math.min(C.rows, VIEW_ROWS))));
      if (tall) ly.cvh = VIEW_ROWS * ly.ccs;
      // (the buyer's table: five rows whatever lies on it, the room for its scroll bar always kept, so that its cells never change)
      if (isPawn()) { ly.ccs = Math.max(14, fl(Math.min(X.pc * u, (464 * u - SBW) / C.cols))); ly.cvh = C.rows > PAWN_ROWS ? PAWN_ROWS * ly.ccs : 0; ly.ch = Math.ceil(PAWN_ROWS * ly.ccs / u); ly.ct = 184 + ly.ch + 152; return ly; }
      // (what is searched stands in a frame of three rows at the least; the words of what is looked at come under it)
      ly.ch = Math.max(174, Math.ceil(Math.min(C.rows, VIEW_ROWS) * ly.ccs / u)); ly.ct = 184 + ly.ch + 44;
    }
    return ly;
  }

  // ---------------- the ground: the game behind, small and blurred ----------------
  // The game's own last pass draws it so while this says it is wanted (game.js render, post.js Post.frame soft), and its canvas stands right
  // under this screen then, over the HUD (bag.css): nothing is copied. (Also while the screen is drawn unseen behind the black, UIV.ghost: made ready)
  UIV.soft = () => (shown || ghosting) && isPC() && !G.SP; // (a phone: a still ground, css/nui_sp.css)
  // a fine grain over it, made once
  function grain() {
    const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), d = g.createImageData(128, 128); let s = 7;
    for (let i = 0; i < d.data.length; i += 4) { s = (s * 1103515245 + 12345) % 2147483648; const v = s / 2147483648; d.data[i] = d.data[i + 1] = d.data[i + 2] = v > 0.5 ? 255 : 0; d.data[i + 3] = Math.abs(v - 0.5) * 150; }
    g.putImageData(d, 0, 0); return `url(${c.toDataURL()})`;
  }
  // (the root's own parts, made once with it: behind both views)
  let whoEl = null;
  function pcRoot() {
    const mk = (cls, h) => { const e = document.createElement('div'); e.className = cls; if (h) e.innerHTML = h; root.appendChild(e); return e; };
    mk('ib-back', '<div class="ib-veil"></div>').lastChild.style.setProperty('--grain', grain());
    whoEl = mk('ib-who'); mk('ib-dusk'); mk('ib-floor', LAMP);
    // (pressed where nothing is: what was chosen is let go, the body comes back)
    root.addEventListener('click', (e) => { const b = e.target.closest('[data-pw]'); if (b && !b.disabled) pawnDo(b.dataset.pw); });
    root.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || !sel || drag || e.target.closest('.iv-it, .iv-wbox, .iv-sk, .iv-eq, .iv-card, .iv-menu, .iv-merc, .nu-set, button')) return;
      sel = null; markSel(); drawLeft();
    });
  }

  // ---------------- a grid ----------------
  // one line round every free cell and round every thing whole, as one path; the ground only where the bag has cells
  function pcFrame(c, cell) {
    const W = c.cols, H = c.rows, own = new Array(W * H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) own[y * W + x] = IV.open(c, x, y) ? -1 : -2;
    for (const it of c.items) for (const [dx, dy] of IV.cellsOf(it)) { const x = it.x + dx, y = it.y + dy; if (x >= 0 && y >= 0 && x < W && y < H) own[y * W + x] = it.uid; }
    const at = (x, y) => (x < 0 || y < 0 || x >= W || y >= H ? -2 : own[y * W + x]);
    let d = '';
    for (let y = 0; y < H; y++) for (let x = 0; x <= W; x++) { const a = at(x - 1, y), b = at(x, y); if (a !== b || a === -1) d += `M${x * cell} ${y * cell}h1v${cell + 1}h-1z`; }
    for (let y = 0; y <= H; y++) for (let x = 0; x < W; x++) { const a = at(x, y - 1), b = at(x, y); if (a !== b || a === -1) d += `M${x * cell} ${y * cell}h${cell + 1}v1h-${cell + 1}z`; }
    let g = `M0 0H${W * cell + 1}V${H * cell + 1}H0Z`, o = '';
    if (c.mask) {
      const cells = []; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (IV.open(c, x, y)) cells.push([x, y]);
      g = IV.outline(cells).map((L) => 'M' + L.map(([x, y]) => x * cell + ' ' + y * cell).join('L') + 'Z').join('');
      o = `<path class="o" transform="translate(.5 .5)" d="${g}"/>`;
    }
    return `<svg class="ib-fr" width="${W * cell + 1}" height="${H * cell + 1}" aria-hidden="true"><path class="g" d="${g}"/><path class="l" d="${d}"/>${o}</svg>`;
  }
  function pcGrid(c, key, cell, over) {
    let h = '';
    if (c.mask) for (let y = 0; y < c.rows; y++) for (let x = 0; x < c.cols; x++) {
      if (IV.open(c, x, y)) continue;
      let e = x; while (e + 1 < c.cols && !IV.open(c, e + 1, y)) e++;
      h += `<i class="iv-hole" style="left:${x * cell}px;top:${y * cell}px;width:${(e - x + 1) * cell}px;height:${cell}px"></i>`; x = e;
    }
    return `<div class="iv-grid${c.mask ? ' iv-shaped' : ''}" data-grid="${key}" data-cs="${cell}" style="width:${c.cols * cell}px;height:${c.rows * cell}px;--cs:${cell}px">${pcFrame(over || c, cell)}${h}${c.items.map((it) => pcItem(it, key, cell)).join('')}</div>`;
  }
  // the number at a cell's foot: whole, else shortened, else (a valuable) without its coin; none where even that would be cut
  function footNum(cls, icon, n, room) {
    const fs = Math.max(11, 16 * SC), ic = icon ? 16 * Math.max(0.7, SC) : 0, w = (t) => t.length * 0.47 * fs, k = (v) => (v >= 1000 ? (v / 1000).toFixed(v >= 9950 ? 0 : 1).replace(/\.0$/, '') + 'k' : U.fmt(v));
    for (const [t, i] of [[U.fmt(n), ic], [k(n), ic], [k(n), 0]]) if (w(t) + i + (G.SP ? 3 : 7) <= room) return `<em class="${cls}">${i ? icon : ''}${t}</em>`;
    return G.SP && isPawn() ? `<em class="${cls}" style="letter-spacing:-.05em">${k(n)}</em>` : '';
  }
  // at the buyer's counter every number at a foot is what it would bring, a weapon's with what is fitted to it
  const coinI = () => `<i class="ib-coin">${BC.icon('🪙')}</i>`, sellW = (w) => Object.values(w.atts || {}).reduce((s, a) => s + (G.ATT_BY_ID[a] ? G.Pawn.attValue(a) : 0), w === P.melee ? G.Pawn.meleeValue(w) : G.Pawn.weaponValue(w));
  // (always the whole of it: short of room, its coin goes first. The comma takes half a figure's width)
  const sellNum = (v, room) => {
    const t = U.fmt(v), c = (t.match(/,/g) || []).length, w = ((t.length - c) * 0.47 + c * 0.24) * Math.max(11, 16 * SC) + 7;
    return w > room ? footNum('iv-val', '', v, room) : `<em class="iv-val">${w + 16 * Math.max(0.7, SC) <= room ? BC.icon('🪙') : ''}${t}</em>`;
  };
  // a weapon lying in a grid, as a weapon object (its rarity, parts and element as they ride along with it)
  function gunOf(it) {
    const x = it.gun || {}, w = G.weapons.make(it.id, x.rar);
    w.atts = Object.fromEntries(Object.entries(x.atts || {}).filter(([, a]) => G.ATT_BY_ID[a])); w.kills = x.kills || 0; if (x.el) w.el = x.el; if (x.kit) w.kit = true; if (x.dur !== undefined) w.dur = x.dur;
    return w;
  }
  function meleeOf(it) { const x = it.gun || {}, m = G.weapons.makeMelee(it.id, x.rar); m.atts = Object.fromEntries(Object.entries(x.atts || {}).filter(([, a]) => G.ATT_BY_ID[a])); if (x.dur !== undefined) m.dur = x.dur; return m; }
  const inset = (k, l) => l.map((n) => (n * k).toFixed(1) + 'px').join(' ');
  function pcItem(it, where, cell) {
    const d = IV.def(it); if (!d) return '';
    const [w, h] = IV.size(it), W = w * cell - 3, H = h * cell - 3, k = cell / 64, one = w === 1 && h === 1, np = IV.noPick(it), fit = it.type === 'att' && attFits(it), arm = it.type === 'gun' || it.type === 'melee', b = BV(), lim = it.type === 'att' && !!d.only && !(isPawn() && cell < 34); // (what it sells for takes the foot of so small a square: its picture first)
    const cls = `iv-it ib-it ${BC.rar(d.rarity)} t-${it.type} ${UIV.kindCls(it)}${one ? ' one' : ''}${fit ? ' iv-fit' : ''}${brokenOf(it) ? ' iv-broken' : ''}${np ? ' iv-np' : ''}${recOf(it) ? ' iv-rec' : ''}${lim ? ' iv-lim' : ''}`;
    const at = `${it.type === 'armor' && !brokenOf(it) ? `data-mat="${d.mat}" ` : ''}data-uid="${it.uid}" data-where="${where}" style="--cs:${cell}px;left:${it.x * cell}px;top:${it.y * cell}px;width:${W}px;height:${H}px`;
    const npm = np ? `<b class="iv-npm" title="今後は拾わない">${SV.no}</b>` : '';
    if (IV.shaped(it)) return pcShaped(it, d, cls, at, npm, cell, W, H);
    let n = '';
    if (it.type === 'gun') n = `<em class="ib-dps">${Math.round(G.weapons.gunDps(gunOf(it)))}</em>`;
    else if (it.type === 'melee') n = `<em class="ib-dps">${Math.round(G.weapons.meleeDps(meleeOf(it)))}</em>`;
    else if (it.type === 'armor') n = `<em class="iv-def">${SV.shield}${d.def}</em>`;
    else if (it.type === 'valuable') n = footNum('iv-val', BC.icon('🪙'), IV.value(it) * (it.n || 1), W);
    if (it.n > 1 || (it.type === 'item' && !d.kit && !d.passive)) n = `<b class="iv-n">${it.n}</b>`;
    const pawn = isPawn(); if (pawn) n = sellNum(IV.value(it), it.type === 'armor' ? W - 34 * SC : W);
    // (a blade is drawn slantwise, 34 degrees up: turned to stand or to lie, in a square as long as its cells. Every picture turns with its thing)
    const blade = it.type === 'melee', long = Math.max(w, h) * cell - 22 * k, rot = (it.rot & 3) * 90, bs = IV.baseSize(it);
    const pic = arm && b ? b.gunHTML({ kind: it.type, id: it.id, atts: it.gun && it.gun.atts, rar: d.rarity, view: 'side', w: blade ? long : w * cell - 16 * k, h: blade ? long : h * cell - 10 * k, ax: 0.5, ay: blade ? 0.5 : 0.4, turn: (blade ? (bs[1] > bs[0] ? 56 : -34) : 0) + rot }) : '';
    const ic = pic ? `<i class="ib-ic g">${pic}</i>` : `<i class="ib-ic" style="inset:${inset(k, w > 1 && h > 1 ? [14, 14, 18] : lim ? (isPawn() ? [18, 7, 6] : [4, 7, 20]) : one && n ? [4, 10, 17] : [6, 7, 5])}${rot ? `;transform:rotate(${rot}deg)` : ''}">${BC.icon(d.icon)}</i>`;
    const tag = G.Elem.itemTag(it), E = tag && G.Elem.BY[tag], own = it.type === 'item' || it.type === 'att' || arm;
    return `<div class="${cls}" ${at}">${LAMP}${G.NUI.fx(d.rarity, 'cell')}${ic}${lim ? G.NUI.only(d) : ''}${it.ench && it.ench.length ? `<span class="iv-tl"><i class="iv-ench">${'<u></u>'.repeat(it.ench.length)}</i></span>` : ''}${fit ? `<b class="iv-fitb">${SV.plus}</b>` : ''}${recOf(it) ? `<b class="iv-recb">${SV.star}</b>` : ''}${E && own && !np ? `<i class="ib-el">${BC.icon(E.icon)}</i>` : ''}${npm}${pawn && it.n > 1 ? `<b class="ib-x">×${it.n}</b>` : ''}${n ? `<span class="iv-tr">${n}</span>` : ''}${it.type === 'armor' ? matTag(d.mat) : ''}<span class="iv-nm">${U.esc(d.name)}</span>${pcDur(it)}${brokenOf(it) ? '<b class="iv-brk">破損</b>' : ''}</div>`;
  }
  // a thing of an odd shape: cut to its cells, a ground and a foot under each of them, its drawing over all
  function pcShaped(it, d, cls, at, npm, cell, W, H) {
    const p = shapePath(it, it.rot, cell), cs = IV.cellsOf(it), has = (x, y) => cs.some((c) => c[0] === x && c[1] === y), c0 = cs.reduce((a, c) => (c[1] === cs[0][1] && c[0] > a[0] ? c : a), cs[0]);
    const foot = cs.filter(([x, y]) => !has(x, y + 1)).map(([x, y]) => { const l = x * cell - (has(x - 1, y) && has(x - 1, y + 1) ? 3 : 0), n = (x + 1) * cell - (has(x + 1, y) ? 0 : 3) - l; return `M${l} ${(y + 1) * cell - 6}h${n}v3h-${n}z`; }).join('');
    const art = artSvg(d, 'iva' + d.id + '_').replace('<svg class="iv-art"', `<svg class="iv-art" style="${artCss(it, it.rot, cell)}"`).replace(/<g fill="#0b0806"[\s\S]*?<\/g>/, '');
    return `<div class="${cls} iv-shp" ${at};clip-path:path(evenodd,'${p}')"><svg class="iv-sol" width="${W}" height="${H}"><path d="${p}"/></svg><svg class="ib-sft" width="${W}" height="${H}"><path d="${foot}"/></svg>${art}`
      + `<span class="iv-tl" style="left:${(c0[0] + 1) * cell - 7}px;top:${(c0[1] + 1) * cell - 5}px"><em class="iv-val">${BC.icon('🪙')}${U.fmt(IV.value(it))}</em></span>${npm}<span class="iv-nm">${U.esc(d.name)}</span></div>`;
  }

  function pcHeld(ghost, it, rot) {
    const t = document.createElement('template'); t.innerHTML = pcItem(Object.assign({}, it, { rot, x: 0, y: 0 }), '', CS);
    const n = t.content.firstElementChild, b = BV(), w = document.createElement('b'); if (!n) return;
    w.className = 'iv-binl'; w.textContent = '捨てる';
    ghost.replaceChildren(...n.childNodes, w); ghost.style.clipPath = n.style.clipPath;
    if (b) b.fill(ghost);
  }

  // ---------------- the armour ----------------
  const matTag = (m) => `<span class="iv-mt" style="--mc:${G.ARMOR_MAT_BY_ID[m].col}">${G.ARMOR_MAT_BY_ID[m].name}</span>`;
  function pcArmor() {
    const worn = G.ArmorSet ? G.ArmorSet.counts(P.equip) : {};
    return '<div class="ib-hd">防具</div>' + SLOT_ORDER.map((k, i) => {
      const S = G.ARMOR_SLOT_BY_ID[k], it = P.equip[k], d = it && IV.def(it), top = `style="--i:${i}"`;
      if (!it) return `<div class="iv-eq ${k}" data-eq="${k}" ${top}><i class="ib-f1"></i><span class="iv-ghosticon">${BC.icon(S.icon, 'm')}</span><div class="ib-cap"><span class="ib-cn iv-eqe">空き</span></div></div>`;
      // (one piece, one plate: its picture, its material with how many of that set are worn, its defence, its name)
      const lk = IV.locked(P, k), n = it.broken ? 0 : worn[d.mat] || 0, lit = n >= 4 ? 4 : n >= 2 ? 2 : 0;
      return `<div class="iv-eq ${k} on" data-eq="${k}"${it.broken ? '' : ` data-mat="${d.mat}"`} ${top}><i class="ib-f1"></i><div class="iv-it ib-it ${BC.rar(d.rarity)} t-armor${it.broken ? ' iv-broken' : ''}" data-uid="${it.uid}" data-where="eq:${k}">${LAMP}<i class="ib-ic">${BC.icon(d.icon)}</i>${it.ench && it.ench.length ? `<span class="iv-tl"><i class="iv-ench">${'<u></u>'.repeat(it.ench.length)}</i></span>` : ''}<span class="iv-nm">${U.esc(d.name)}</span>${pcDur(it)}${it.broken ? '<b class="iv-brk">破損</b>' : ''}</div>`
        + `<div class="ib-cap"><p>${matTag(d.mat)}<span class="ib-pips">${[1, 2, 3, 4].map((q) => `<u class="${q > n ? '' : q <= lit ? 'on lit' : 'on'}"></u>`).join('')}</span><b class="iv-def">${isPawn() ? `${coinI()}${U.fmt(IV.value(it))}` : `${SV.shield}${d.def}`}</b></p><span class="ib-cn">${U.esc(d.name)}</span></div>${UIV.viewOnly && !lk ? '' : `<button class="iv-lk${lk ? ' on' : ''}" data-lk="${k}" title="${lk ? '自動で替えない' : '自動で替えてよい'}">${lk ? SV.lock : SV.unlock}</button>`}</div>`;
    }).join('');
  }

  // ---------------- the bag's bar, the pockets ----------------
  function pcFilter() {
    const worth = P.bag.items.filter((o) => o.type === 'valuable').reduce((s, o) => s + IV.value(o) * (o.n || 1), 0), np = UIV.viewOnly ? 0 : IV.noPickList().length;
    const tab = ([k, n]) => `<button class="${k === KF ? 'on' : ''}" data-kf="${k}">${LAMP}${n}${k === 'all' ? `<b class="iv-cnt">${P.bag.items.length}</b>` : k === 'val' ? `<i class="ib-coin">${BC.icon('🪙')}</i><b>${U.fmt(worth)}</b>` : ''}</button>`;
    return `<kbd class="ib-key">1–4</kbd><div class="iv-kf" role="tablist">${KINDS.map(tab).join('')}</div><span class="ib-gap"></span>${np ? `<button class="iv-npt" data-npt="1"><i>${SV.no}</i>拾わない<em>${np}</em></button>` : ''}${UIV.viewOnly ? '' : `<button class="iv-sort ib-btn" id="iv-sort"><i>${SV.sort}</i>自動整理</button>`}`;
  }
  function pcSpecs() {
    let x = 0;
    return IV.SPEC.map((S) => {
      const c = P.spec[S.id], left = x, g = S.id === 'h' ? `<div style="position:relative;width:${c.cols * PCS}px">${pcGrid(Object.assign({}, c, { mask: null }), 'spec:h', PCS)}${pcKit()}</div>` : pcGrid(c, 'spec:' + S.id, PCS);
      x += LY.pc * c.cols + LY.gap;
      return `<div class="iv-spec" data-spec="${S.id}" style="left:calc(${left} * var(--u))"><div class="iv-sph"><span>${S.name}</span><kbd class="ib-key">${U.esc(keyTag(S.key))}</kbd></div>${g}</div>`;
    }).join('');
  }
  function pcKit() {
    const K = G.Medkit, n = K ? K.count() : 0; if (!n) return '';
    return `<div class="iv-grid iv-kitsp" style="--cs:${PCS}px;left:${(P.spec.h.cols - 1) * PCS}px;width:${PCS}px;height:${PCS}px"><div class="iv-it ib-it iv-kit t-kit k-use u-heal one ib-r-uncommon" style="left:0;top:0;width:${PCS - 3}px;height:${PCS - 3}px">${LAMP}<i class="ib-ic" style="inset:${inset(PCS / 64, [4, 10, 17])}">${BC.icon(K.icon())}</i><span class="iv-tr"><b class="iv-n">${n}</b></span><span class="iv-nm">${K.NAME}</span></div></div>`;
  }
  // a key's name, short where it is long ("ホイールクリック" as M3)
  function keyTag(act) { const t = String(G.input.keyName(act) || ''), w = [...t].reduce((a, c) => a + (c.charCodeAt(0) > 0xff ? 2 : 1), 0); return w > 4 && G.input.tagName ? String(G.input.tagName(act) || t) : t; }

  // ---------------- the weapons ----------------
  const elIcon = (w) => { const e = G.Elem.wEl(w), E = e && G.Elem.BY[e]; return E ? `<i class="ib-e">${BC.icon(E.icon)}</i>` : ''; };
  function pcSocket(w, i, sl) {
    const S = G.ATT_SLOTS[sl], id = w.atts && w.atts[sl], a = id && G.ATT_BY_ID[id], where = `as:${i}:${sl}`, pad = `<i class="ib-ic e">${BC.icon(S.icon, 'm')}</i>`;
    if (a) return `<div class="iv-as on" data-as="${i}:${sl}"><div class="iv-it ib-it ${BC.rar(a.rarity)} t-att" data-uid="0" data-where="${where}">${LAMP}<i class="ib-ic">${BC.icon(a.icon)}</i>${isPawn() ? `<span class="iv-tr">${sellNum(G.Pawn.attValue(id), LY.as - 3)}</span>` : ''}<span class="iv-nm">${U.esc(a.name)}</span></div></div>`;
    if (sl === 'core' && G.ownEl(w)) return `<div class="iv-as iv-lock" data-as="${i}:${sl}" style="--ec:${G.Elem.BY[w.el || w.def.el].col}" data-why="武器自体が${G.Elem.BY[w.el || w.def.el].name}属性のため属性コアを装着できない"><i class="ib-ic">${BC.icon(G.Elem.BY[w.el || w.def.el].icon)}</i><i class="ib-shut">${LOCK_SVG(true)}</i></div>`; // (its own element, locked in)
    if (!canTake(w, sl)) return `<div class="iv-as iv-none" data-as="${i}:${sl}" data-why="装着できるアタッチメントなし">${pad}</div>`;
    const want = wantsOne(w, sl);
    return `<div class="iv-as${want ? ' iv-fitslot' : ''}" data-as="${i}:${sl}" data-why="空き">${LAMP}${pad}${want ? `<i class="ib-pl">${SV.plus}</i>` : ''}</div>`;
  }
  // (the numbers under the name: only where the bag is low enough to leave the weapons the height for them)
  function pcWNums(list, keys) { return `<div class="ib-wn">${keys.map((k) => list.find((f) => f.k === k)).filter(Boolean).map((f) => `<span><label>${f.k === 'heavy' ? '重撃' : f.lab}</label><b>${f.txt}<small>${f.unit}</small></b></span>`).join('')}</div>`; }
  // (a gun in each hand: which of them - js/dual.js)
  const handOf = (w) => (w && G.Dual && G.Dual.on() ? (w === P.weapon ? '右' : w === G.Dual.left() ? '左' : '') : ''), handTag = (w) => { const h = handOf(w); return h ? `<em class="nd-h">${h}</em>` : ''; };
  function pcWeapons() {
    const W = G.weapons, SU = G.StatusUI, guns = W.gunSlots(), b = BV(), D = LY.up, box = (o) => Object.assign({ view: 'side', ax: 0, ay: 1 }, o), ph = Math.min(150, 66 + D - (D >= 84 ? 84 : D >= 56 ? 56 : 0)), none = `<div class="iv-ats ib-nil">${'<i></i>'.repeat(9)}</div>`;
    const slot = (i, act, w, melee) => {
      const attr = `${melee ? 'data-melee="1"' : `data-wslot="${i}"`} style="--i:${i}"`, now = melee ? P.meleeMode : !!w && !P.meleeMode && (w === P.weapon || handOf(w) === '左'), kb = `<kbd class="ib-key${w && now ? ' on' : ''}">${U.esc(keyTag(act))}</kbd>`;
      if (!w) return `<div class="iv-wbox empty" ${attr}><div class="iv-wh">${kb}<span class="wnm"><b>空き</b></span></div>${LAMP}<i class="ib-line"></i>${none}</div>`;
      const d = w.def, bare = melee && d.id === (G.BARE_MELEE || 'fists'), where = melee ? 'w:m' : 'w:' + i, wd = melee ? 100 : Math.min(200, LY.ww - 56);
      const pic = bare ? '' : (b && b.gunHTML(box({ kind: melee ? 'melee' : 'gun', id: d.id, atts: w.atts, rar: d.rarity, w: wd * SC, h: (melee ? Math.min(110, 70 + D) : ph) * SC }))) || `<i class="ib-ic">${BC.icon(d.icon)}</i>`;
      const sl = G.attSlots(w);
      // (a melee weapon has one place only: its numbers stand beside it)
      const nums = bare ? '' : melee ? pcWNums(SU.meleeFacts(w).list, ['dmg', 'heavy', 'swing', 'reach']) : D < 56 ? '' : pcWNums(SU.gunFacts(w).list, D >= 84 ? ['dmg', 'rpm', 'mag', 'hot', 'reload', 'lock', 'range', 'speed', 'crit'] : ['dmg', 'rpm', 'mag', 'hot', 'reload', 'lock']);
      return `<div class="iv-wbox ${BC.rar(d.rarity)}${melee ? ' mel' : ''}${now ? ' ib-now' : ''}" ${attr}>${LAMP}<i class="ib-line"></i><div class="iv-wh">${kb}${handTag(w)}<span class="wnm"><b>${U.esc(d.name)}</b>${elIcon(w)}</span></div>${nums}<div class="ib-wart">${pic}</div>`
        + (isPawn() ? (bare ? '' : `<span class="wdps ib-pr">${coinI()}<b>${U.fmt(sellW(w))}</b></span>`) : `<span class="wdps"><b>${Math.round(melee ? W.meleeDps(w) : W.gunDps(w))}</b><small>DPS</small></span>`) + `${pcDur(w, 'ib-wdur')}${pcWear(w)}${brokenOf(w) ? '<b class="iv-brk">破損</b>' : ''}${bare ? '' : sl.length ? `<div class="iv-ats">${sl.map((s) => pcSocket(w, melee ? 'm' : i, s)).join('')}</div>` : '<span class="ib-noat">アタッチメント装着不可</span>'}</div>`;
    };
    return slot(0, 'w1', guns[0]) + slot(1, 'w2', guns[1]) + slot(2, 'w3', P.melee, true);
  }

  // ---------------- the skills ----------------
  function pcSkills() {
    const A = G.abilities, n = P.skills.length + 1, step = Math.min(136, Math.floor(690 / Math.max(1, n - 1)));
    // (one held: the places it can go to are lit; over one of them that place takes its name, and its own shows what would come back)
    const from = drag && drag.far && drag.f.sk !== undefined ? drag.f.sk : 0, to = from && drag.tsk ? drag.tsk : 0;
    const cell = (i, sk, name, icon, rar, left, frac, count, lv, act, on) => {
      const id = sk === 'pile' ? 'pile' : i, move = sk !== 'pile' && i > 0, where = 'sk:' + id;
      return `<div class="iv-sk${i === 0 ? ' ult' : ''}${sk === 'pile' ? ' fixed' : ''}${sk ? '' : ' empty'}${move ? ' mv' : ''}${left ? ' wait' : ''}${on || ''}" data-sk="${id}" style="--i:${sk === 'pile' ? n - 1 : i};--st:${step}"><i class="ib-f1"></i>`
        + (sk ? `<span class="sb ib-it ${BC.rar(rar)}">${LAMP}<i class="sic ib-ic" style="inset:${inset(PCS / 64, left || count ? [7, 15, 13, 7] : [10, 11, 9])}">${BC.icon(icon, 'l')}</i>${sk !== 'pile' && G.Elem.tagOf(sk.def) ? `<i class="ib-el">${BC.icon(G.Elem.BY[G.Elem.tagOf(sk.def)].icon)}</i>` : ''}${left ? `<s class="ib-rest" style="width:${(frac * 100).toFixed(0)}%"></s><b class="sst">${left}<small>秒</small></b>` : count ? `<b class="sst ok">${count}</b>` : ''}</span>` : '')
        + `<kbd class="ib-key">${U.esc(keyTag(act))}</kbd>${move && !UIV.viewOnly ? `<i class="ib-grip">${SV.grip}</i>` : ''}<span class="snm">${U.esc(name)}${lv ? `<span class="slv">${lv}</span>` : ''}</span></div>`;
    };
    const out = P.skills.map((s0, i) => {
      const act = 'skill' + (i + 1), on = !from || !i ? '' : i === from ? ' iv-dragging' + (to ? ' ib-next' : '') : ' iv-glow' + (i === to ? ' hover ib-to' : '');
      if (to && i === to) return cell(i, null, P.skills[from].def.name, '', '', 0, 0, '', '', act, on);
      const sk = to && i === from ? P.skills[to] : s0;
      if (!sk) return cell(i, null, '空き', '', '', 0, 0, '', '', act, on);
      if (isPawn()) return cell(i, sk, sk.def.name, sk.def.icon, sk.def.rarity, 0, 0, G.Pawn.skillOk(i) ? sellNum(G.Pawn.skillValue(sk), PCS) : '', A.dispLv(sk.lv) + A.mastery(sk) > 1 ? A.lvHTML(sk) : '', act, on + (G.Pawn.skillOk(i) ? '' : ' ib-kept'));
      const ch = sk.maxCharges > 1 ? `${sk.charges}/${sk.maxCharges}` : '', left = sk.cd > 0 && !A.ready(sk) ? Math.ceil(sk.cd) : 0;
      return cell(i, sk, sk.def.name, sk.def.icon, sk.def.rarity, left, left ? Math.min(1, sk.cd / Math.max(0.1, A.cdOf(sk))) : 0, ch, A.dispLv(sk.lv) + A.mastery(sk) > 1 ? A.lvHTML(sk) : '', act, on);
    });
    const pi = P.pileInfo(), wait = P.pileReady() ? 0 : Math.ceil(P.pileCd);
    out.push(cell(n - 1, 'pile', 'パイルドライバー', '🔨', 'common', wait, wait ? Math.min(1, P.pileCd / Math.max(0.1, pi.cd)) : 0, '', pi.lvl > 0 ? 'Lv' + (pi.lvl + 1) : '', 'crouch'));
    return '<div class="ib-hd">スキル</div>' + out.join('');
  }

  // ---------------- the bar over everything, the line under it, the help ----------------
  function pcMerc() {
    const R2 = G.Rooms2, m = GM.run && GM.run.merc; if (!R2 || !m || m.left <= 0 || !R2.mercStats) return '';
    const s = R2.mercStats(m), a = R2.mercAlly, hp = a ? a.hp : s.cap, down = a && a.down > 0;
    return `<div class="iv-merc${down ? ' down' : ''}" data-merc="1"><i>${BC.icon(s.d.icon, 'm')}</i><span class="ib-l16">${U.esc(s.d.name)}</span><b>${down ? (a.down === Infinity ? '戦闘不能' : Math.ceil(a.down) + '秒') : Math.ceil(hp)}</b><s></s><s class="on" style="width:${(U.clamp(down ? 0 : hp / s.full, 0, 1) * 100).toFixed(0)}%"></s>${s.downs ? `<s class="lk" style="width:${Math.min(100, s.downs * 25)}%"></s>` : ''}</div>`;
  }
  function pcTop(def, st) {
    const hall = inHall(), hp = G.ui.hpN, a = tabKey(-1), b = tabKey(1), chip = (l, v, cls) => `<span class="iv-chip${cls ? ' ' + cls : ''}">${l ? `<span class="ib-l16">${l}</span>` : ''}${v}</span>`;
    return `<div class="iv-tabs" role="tablist">${a ? `<span class="iv-tabk"><kbd class="ib-key">${a}</kbd></span>` : ''}${TABS.map(([k, n]) => `<button class="${k === TAB ? 'on' : ''}" data-tab="${k}">${LAMP}${n}${k === 'boon' ? `<b>${P.buffs.size}</b>` : ''}</button>`).join('')}${b && b !== a ? `<span class="iv-tabk"><kbd class="ib-key">${b}</kbd></span>` : ''}</div>`
      + `<div class="iv-chips">${pcMerc()}${hall ? chip('', '<b class="jp">降下口</b>') : ''}${chip('HP', `<b>${hp(P.hp)}<small> / ${hp(st.maxHp)}</small></b>`)}${P.os > 0.5 ? chip('オーバーシールド', `<b>+${hp(P.os)}</b>`, 'os') : ''}${chip('防御力', `<b>${Math.round(def)}</b>`)}${chip('重さ', `<b>${(st.weight || 0).toFixed(1)}</b>`)}${hall ? '' : chip('', `<i class="ib-coin">${BC.icon('🪙')}</i><b>${U.fmt((GM.run && GM.run.coins) || 0)}</b>`, 'gold')}</div>`;
  }
  // the armour's sets, at the foot of the body: the two most worn. What a set gives with four is told once two are worn
  function pcSets() {
    const l = G.ArmorSet ? G.ArmorSet.held(P.equip, 1, 2) : [];
    return l.length ? `<div class="ib-hd">セット効果</div>${l.map((s) => G.NUI.set(s.mat, s.n, { tiers: s.n < 2 ? [2] : [2, 4] })).join('')}` : '';
  }
  function pcUnder() {
    const C = G.Classes && G.Classes.of(P.cls), L = IV.stars(), names = L.length ? starNames(L, 26) : '優先する能力';
    return `<b class="ib-m22">${C ? U.esc(C.name) : ''}</b>${UIV.viewOnly ? (L.length ? `<span class="ib-stv"><i>${SV.star}</i>${names}</span>` : '') : `<button class="iv-starb ib-btn${L.length ? ' on' : ''}" title="自動装備で優先する能力"><i>${SV.star}</i><span>${names}</span></button>`}`;
  }
  const canUse = (it) => usable(it) || (it.type === 'item' && !IV.isKit(it) && IV.def(it) && IV.def(it).cat !== 'grenade' && !IV.def(it).passive);
  // what a double press does with a thing, in a word ('' = nothing)
  function dblWord(it, mine) {
    const d = IV.def(it);
    if (isPawn()) return mine ? '置く' : '戻す';
    if (it.type === 'armor') return P.equip[d.slot] ? '入れ替え' : '装備';
    if (it.type === 'gun') return cmpGun() ? '入れ替え' : '装備';
    if (it.type === 'melee') return P.melee && P.melee.id !== (G.BARE_MELEE || 'fists') ? '入れ替え' : '装備';
    if (!mine) return '取る';
    if (it.type === 'att') return '装着';
    if ((isRepair(it) || IV.isArmKit(it)) && !IV.isToolbox(it)) return '修理';
    if (!IV.isKit(it) && canUse(it)) return '使う';
    return IV.openCont && !IV.isToolbox(it) && !IV.isChisel(it) ? '箱へ移す' : '';
  }
  function pcFoot() {
    const show = (l, more) => l.filter(Boolean).map(([k, t]) => `<span><b>${U.esc(k)}</b>${t}</span>`).join('') + (more || ''), chest = isChest();
    const shut = [IV.openCont && !chest ? keyTag('interact') : keyTag('status'), '閉じる'], menuL = ['右クリック', 'メニュー'], hand2 = ['つかむ', '移動'], hold = drag && drag.far ? drag.f : null;
    if (TAB !== 'inv') { const a = tabKey(-1), b = tabKey(1); return show([a ? [a === b ? a : a + '・' + b, 'タブの切り替え'] : null, UIV.viewOnly ? null : shut]) + (UIV.viewOnly ? backB() : ''); }
    if (UIV.viewOnly) return show([['確認のみ', '']], backB());
    const drop = noDrop() ? null : ['枠の外', hold && hold.kit ? '1個落とす' : '捨てる'];
    if (isPawn()) {
      if (hold) return show([hold.it ? ['R', '回転'] : null, shut]);
      const s = hov || sel, w = s ? s.where : '', it = s && !/^(w:|sk:|ask)/.test(w) && selItem(s), end = [keyTag('interact') + '・' + keyTag('status'), '閉じる'];
      if (w.startsWith('ask')) return show([['Enter', '売る'], ['Esc', 'キャンセル']]);
      if (/^w:/.test(w)) return show([['つかむ', '移動'], menuL, end]);
      if (/^sk:[0-9]/.test(w)) return show([G.Pawn.skillOk(+w.slice(3)) ? ['クリック', '選択'] : null, end]);
      if (it) return show([['ダブルクリック', w === 'cont' ? '戻す' : '置く'], ['Shift+なぞる', w === 'cont' ? 'まとめて戻す' : 'まとめて置く'], ['つかむ', '移動'], menuL, end]);
      return show([G.Pawn.laid().length ? ['Enter', '売る'] : null, end]);
    }
    if (hold) return show((hold.sk !== undefined ? [['離す', '入れ替え']] : hold.it ? [['R', '回転'], drop] : hold.kit ? [drop] : [hold.wslot !== undefined ? ['離す', '入れ替え'] : null, drop]).concat([shut]));
    const s = hov || sel, w = s ? s.where : '', pin = !!sel && (!hov || (hov.where === sel.where && hov.uid === sel.uid)), pick = pin ? null : ['クリック', '選択'];
    if (w.startsWith('w:')) return show([pick, w === 'w:m' ? ['つかむ', '移動'] : ['つかむ', '入れ替え'], menuL, shut]);
    if (w.startsWith('as:')) return show(selItem(s) ? [hand2, menuL, shut] : [shut]);
    if (w.startsWith('sk:')) return show([/^sk:[1-9]/.test(w) && P.skills[+w.slice(3)] ? ['つかむ', 'キーの入れ替え'] : null, shut]);
    if (w === 'kit') return show([drop && ['つかむ', '落とす'], menuL, shut]);
    const it = s && selItem(s);
    if (it && IV.openCont) { const v = dblWord(it, isMine(contOf(w)) || w.startsWith('eq:')); return show([w.startsWith('eq:') ? ['ダブルクリック', '外す'] : v ? ['ダブルクリック', v] : null, ['Shift+なぞる', w === 'cont' ? 'まとめて取る' : 'まとめて移す'], menuL, shut]); }
    if (it) { const v = w.startsWith('eq:') ? '外す' : dblWord(it, true); return show([pick, pin || !v ? null : ['ダブルクリック', v], hand2, menuL, shut]); }
    return show([chest ? [keyTag('interact'), '全て取る'] : null, shut], s ? '' : '<button class="ib-opsb" data-ops="1">操作一覧</button>');
  }
  const backB = () => `<button class="ib-btn" id="iv-peekback">↩ 選択画面に戻る</button>`;
  const opsList = () => [['つかむ', '移動・入れ替え'], ['R', 'つかんだまま回転'], ['クリック', '選択'], ['ダブルクリック', '装備・使う・取る'], ['Shift+なぞる', 'まとめて移す'], ['右クリック', 'メニュー'], noDrop() ? null : ['右クリック長押し', '武器を捨てる'], noDrop() ? null : ['枠の外へつかむ', '捨てる'],
    ['1–4', '絞り込み'], tabKey(-1) ? [tabKey(-1) + (tabKey(1) !== tabKey(-1) ? '・' + tabKey(1) : ''), 'タブの切り替え'] : null, [`${keyTag('status')}・Esc`, '閉じる']].filter(Boolean);
  const contRar = (C) => (C.kind !== 'chest' ? 'common' : C.cols >= 8 ? 'mythic' : C.cols >= 6 ? 'legendary' : C.cols >= 5 ? 'rare' : 'common'); // (a chest by its kind, as its cells tell: the colours its name has before it is opened, game.js)
  function pcContHead(C) {
    if (isPawn()) return `<b class="ib-m22">${U.esc(C.name)}</b><small>${C.items.length || ''}</small><span class="ib-gap"></span><button class="ib-btn ib-undo" data-pw="back"${C.items.length ? '' : ' disabled'}>全て戻す</button>`;
    const nm = C.kind === 'corpse' ? C.name + 'の亡骸' : C.name, chest = isChest(), none = !C.items.some((it) => !(chest && IV.noPick(it)));
    return `<b class="ib-m22">${U.esc(nm)}</b>${C.items.length ? `<small>${C.items.length}</small>` : ''}<span class="ib-gap"></span>${UIV.viewOnly ? '' : `<button class="iv-all" id="iv-all"${none ? ' disabled' : ''}>${chest ? `<kbd class="ib-key">${U.esc(keyTag('interact'))}</kbd>` : ''}全て取る</button>`}`;
  }

  // ---- the buyer's counter ----
  // the kinds laid down all at once: the valuables with what they bring, first. (lit: none left with you, all of them on the table)
  function pcKinds() {
    return G.Pawn.KINDS.map(([k, n]) => { const K = G.Pawn.kind(k), all = !K.mine.length && K.laid.length > 0; return `<button data-pw="k:${k}" class="${k === 'valuable' ? 'go' : ''}${all ? ' on' : ''}"${K.mine.length || K.laid.length ? '' : ' disabled'}>${n}${k === 'valuable' && K.mine.length ? `${coinI()}<b>${U.fmt(K.v)}</b>` : ''}</button>`; }).join('');
  }
  function pcSum() {
    const S = G.Pawn.sum(), c = (GM.run && GM.run.coins) || 0;
    return `<div class="ib-tot"><div><span class="ib-l16">合計</span>${S.n ? `<span class="ib-purse">所持金<b>${U.fmt(c)}</b><i>${SV.to}</i><b class="to">${U.fmt(c + S.v)}</b></span>` : ''}</div><p>${coinI()}<b>${U.fmt(S.v)}</b></p></div><button class="iv-all" data-pw="sell"${S.n ? '' : ' disabled'}><kbd class="ib-key">Enter</kbd>売る</button>`;
  }
  // asked once before anything with a weapon in it is sold, and before a skill is: { h: its words, go: [[words, coins, what is done, a line under it] ...] }
  function askOf(w) {
    const PW = G.Pawn, no = (t) => `<div class="ib-ln no"><span>${t}</span></div>`, ash = (t) => `<div class="ib-ln ash"><span>${t}</span></div>`;
    if (w === 'ask') {
      const S = PW.sum(), b = BV(), u = LY.u; if (!S.arms.length) return null;
      const one = (it) => { const d = IV.def(it), pic = b && b.gunHTML({ kind: it.type, id: it.id, atts: it.gun && it.gun.atts, rar: d.rarity, view: 'side', w: 96 * u, h: 30 * u, ax: 0.5, ay: 0.5 }); return `<div class="${BC.rar(d.rarity)}"><i class="ib-ap">${pic || BC.icon(d.icon)}</i><b class="ib-rt">${U.esc(d.name)}</b><em>${coinI()}${U.fmt(IV.value(it))}</em></div>`; };
      const n = S.n - S.arms.length, last = !P.weapons.length && S.arms.some((it) => it.type === 'gun'), bare = P.melee.id === (G.BARE_MELEE || 'fists');
      return { t: '武器を売却しますか？', h: `<div class="ib-al">${S.arms.map(one).join('')}</div>${n ? ash(`ほか${n}点`) : ''}${last ? no(`銃がなくなり${bare ? '素手' : '近接武器'}だけで戦う`) : ''}`,
        go: S.atts.length ? [['武器だけ売る', S.v - S.attV, () => PW.sell(true), 'アタッチメントは外してインベントリへ'], ['アタッチメントごと売る', S.v, () => PW.sell(false)]] : [['売る', S.v, () => PW.sell(false)]] };
    }
    const i = +w.slice(4), sk = P.skills[i]; if (!sk || !PW.skillOk(i)) return null;
    const d = sk.def, k = keyTag('skill' + (i + 1)), augs = [...P.buffs.keys()].filter((id) => G.BUFF_BY_ID[id] && G.BUFF_BY_ID[id].skill === sk.id).length;
    return { t: `${d.ult ? 'アルティメット' : 'スキル'}を売却しますか？`, h: `<div class="ib-al"><div class="${BC.rar(d.rarity)}"><i class="ib-ap">${BC.icon(d.icon, 'l')}</i><b class="ib-rt">${U.esc(d.name)}</b><em>${coinI()}${U.fmt(PW.skillValue(sk))}</em></div></div>`
      + ash(d.ult ? `初期のアルティメット（${U.esc(G.SKILL_BY_ID[G.Classes ? G.Classes.of(P.cls).ult : G.DEFAULT_ULT].name)}）に戻る` : `${G.SP ? '' : k + ' の'}スキルが空きになる`) + (augs ? no(`専用の強化${augs}種は同じスキルを入手するまで効果なし`) : ''), go: [['売る', PW.skillValue(sk), () => { PW.sellSkill(i); return true; }]] };
  }
  let askT = 0;
  const NOT_SOLD = '初期のアルティメットは売れない';
  function ask(w) { if (!askOf(w)) { G.sfx.ui('deny'); G.ui.toastSmall(NOT_SOLD); return; } hov = null; sel = { where: w, uid: '0' }; askT = performance.now(); G.sfx.ui('select'); markSel(); drawLeft(); }
  // (k: which of its answers. The press that asked is not the answer to it)
  function answer(k) {
    const A = sel && sel.where.startsWith('ask') && askOf(sel.where), o = A && A.go[k]; if (!o || performance.now() - askT < 300) return;
    sel = null; if (!o[2]()) G.sfx.ui('deny'); render();
  }
  function sellNow() { const S = G.Pawn.sum(); if (!S.n) { G.sfx.ui('deny'); return; } closeMenu(); if (S.arms.length) { ask('ask'); return; } sel = null; G.Pawn.sell(); render(); }
  function pawnDo(k) {
    if (!isPawn() || drag || sweep) return;
    closeMenu(); IV.acts = (IV.acts || 0) + 1;
    if (k === 'sell') { sellNow(); return; }
    if (k === 'no') { sel = null; G.sfx.ui('click'); markSel(); drawLeft(); return; }
    if (k[0] === 'a') { answer(+k.slice(2)); return; }
    const n = k === 'back' ? G.Pawn.back() : G.Pawn.layKind(k.slice(2));
    G.sfx.ui(n ? 'select' : 'deny'); render();
  }
  // f laid on the table, over the cell at { x, y, rot } if it was let go over one; n: only so many
  function layOn(f, at, n) {
    if (f.sk !== undefined) { ask('ask:' + f.sk); return; }
    const o = f.wslot !== undefined ? { w: G.weapons.gunSlots()[f.wslot] } : f.melee ? { melee: true } : f, why = G.Pawn.why(o);
    if (!why && G.Pawn.lay(o, at, n)) G.sfx.ui('click'); else { G.sfx.ui('deny'); if (why) G.ui.toastSmall(why); }
    render();
  }
  function takeOff(f, n) { G.Pawn.home(f.it, n); G.sfx.ui('click'); render(); }
  // what lies on the table goes into the bag first, before it is put on or used from there. false: no room for it
  function ownFirst(f) {
    if (!onTable(f)) return true;
    const s = IV.findSpot(P.bag, f.it); if (!s) { G.sfx.ui('deny'); G.ui.toastSmall('🎒 インベントリに空きがない'); return false; }
    IV.remove(f.from, f.it); Object.assign(f.it, s); P.bag.items.push(f.it); IV.changed(P.bag); f.from = P.bag; return true;
  }

  // ---------------- the left: what is pointed at, chosen or held ----------------
  // hov: under the pointer now. It goes a moment after the pointer has left, so that going from one cell to the next does not blink
  let hov = null, hovT = 0;
  function look(where, uid) {
    if (drag || sweep || G.SP) return;
    clearTimeout(hovT); hovT = 0; uid = String(uid);
    if ((hov && hov.where === where && hov.uid === uid) || (sel && sel.where.startsWith('ask'))) return; // (nothing comes in front of a question)
    hov = { where, uid }; drawLeft();
  }
  // (a list opened on it keeps it there)
  function unlook() { clearTimeout(hovT); hovT = setTimeout(() => { hovT = 0; if (menu && shown) { unlook(); return; } if (hov) { hov = null; if (shown) drawLeft(); } }, 90); }
  // the gun in hand one from a bag would take the place of: null while a place is free
  const cmpGun = () => (P.weapons.length >= P.stats.weaponSlots ? (!P.meleeMode && P.weapon) || G.weapons.gunsInOrder()[0] || null : null);
  const slotKey = (w) => { const i = G.weapons.gunSlots().indexOf(w); return i < 0 ? '' : keyTag('w' + (i + 1)); };
  const armList = () => armsAll().map((w) => ({ w, melee: w === P.melee, k: w === P.melee ? keyTag('w3') : slotKey(w) }));
  // a thing's words: from: 'bag', 'cont', 'eq', 'as' ... (its place); acts: with its buttons
  function pcCard(it, where, btn, low) {
    const mine = where !== 'cont', worn = where.startsWith('eq:'), d = IV.def(it), o = { low, wear: wearOf(it) };
    if (btn && isPawn()) { const w = mine ? '置く' : '戻す'; o.acts = [['lay', w]].concat(it.n > 1 ? [['one', `1個だけ${w}`]] : []); o.more = !where.startsWith('as:'); } else if (btn) {
      const f = { it, from: contOf(where), eq: worn ? where.slice(3) : null, as: where.startsWith('as:') ? {} : null };
      let a = f.as ? '外す' : actWord(f); if (it.type === 'gun' && !low) { const g = cmpGun(); if (g) a = `${handOf(g) ? handOf(g) + '手の ' : ''}${g.def.name} と入れ替え`; }
      o.acts = mine ? (a ? [['do', a]] : []) : [['take', '取る']].concat(it.type === 'armor' || IV.isArm(it) ? [['do', '装備']] : []);
      if (mine && !noDrop()) o.acts.push(['drop', '捨てる']);
      o.more = true;
    }
    if (it.type === 'gun') { const vs = cmpGun(), i = G.weapons.gunSlots().findIndex((x) => !x); return BC.gun(gunOf(it), Object.assign(o, { vs, vsKey: vs ? slotKey(vs) : '', free: vs || i < 0 ? '' : keyTag('w' + (i + 1)) })); }
    if (it.type === 'melee') return BC.melee(meleeOf(it), Object.assign(o, { vs: P.melee, vsKey: keyTag('w3') }));
    if (it.type === 'armor') return BC.armor(it, P.equip[d.slot], Object.assign(o, { rec: !worn && recOf(it), locked: worn && IV.locked(P, d.slot) }));
    return BC.thing(it, Object.assign(o, { kind: where.startsWith('as:') || it.type === 'att' ? G.ATT_SLOTS[d.slot].name : KIND_NAME(it, d), arms: where.startsWith('as:') ? null : armList() }));
  }
  function pcArm(i, btn, low) {
    const m = i === 'm', w = m ? P.melee : G.weapons.gunSlots()[+i]; if (!w) return '';
    const o = { low, held: i, now: m ? P.meleeMode : w === P.weapon && !P.meleeMode, heldKey: m ? keyTag('w3') : slotKey(w), wear: wearOf(w) };
    if (btn && !(m && w.id === (G.BARE_MELEE || 'fists'))) { o.acts = isPawn() ? [['lay', '置く'], ['do', 'インベントリへ']] : [['do', 'インベントリへ']]; if (!noDrop()) o.acts.push(['drop', '捨てる']); o.more = true; }
    return m ? BC.melee(w, o) : BC.gun(w, o);
  }
  function pcSock(where, btn, low) {
    const [, i, sl] = where.split(':'), w = slotW(i), S = G.ATT_SLOTS[sl]; if (!w || !S) return '';
    const id = w.atts && w.atts[sl]; if (id && G.ATT_BY_ID[id]) return pcCard(IV.make('att', id, 1), where, btn, low);
    const el = scr.querySelector(`.iv-as[data-as="${i}:${sl}"]`), seen = new Set(), l = [];
    if (el && el.classList.contains('iv-fitslot')) for (const q of [...P.bag.items, ...(IV.openCont ? IV.openCont.items : [])]) { const a = q.type === 'att' && G.ATT_BY_ID[q.id]; if (a && a.slot === sl && G.attOk(a, w) && !seen.has(G.attBase(a.id))) { seen.add(G.attBase(a.id)); l.push(a); } }
    return BC.empty(S, (el && el.dataset.why) || '空き', l, { low });
  }
  function pcLeft() {
    const low = !!IV.openCont, o = { low, view: UIV.viewOnly };
    if (drag && drag.far) {
      const f = drag.f;
      if (f.sk !== undefined) return BC.pair(P, f.sk, drag.tsk, o);
      if (f.kit) return BC.kit(o);
      return f.it ? pcCard(f.it, f.as ? 'as:x' : f.eq ? 'eq:' + f.eq : f.from === IV.openCont ? 'cont' : 'bag', false, low) : pcArm(f.melee ? 'm' : f.wslot, false, low);
    }
    const s = sel && sel.where.startsWith('ask') ? sel : hov || sel; if (!s) return '';
    if (s.where.startsWith('ask')) { const A = askOf(s.where); return A ? BC.ask(A) : ''; }
    const w = s.where, btn = !UIV.viewOnly && !!sel && sel.where === w && sel.uid === s.uid;
    if (w === 'np') return BC.noPick(IV.noPickList(), o);
    if (w === 'ops') return BC.ops(opsList(), o);
    if (w === 'kit') return G.Medkit && G.Medkit.count() ? BC.kit(o) : '';
    if (w === 'merc') return pcMerc() ? BC.merc() : '';
    if (w === 'sk:pile') return BC.pile(o);
    if (w.startsWith('sk:')) { const i = +w.slice(3), sk = P.skills[i]; if (sk && isPawn()) { if (!G.Pawn.skillOk(i)) o.no = NOT_SOLD; else if (btn) o.acts = [['lay', '売る']]; } return sk ? BC.skill(sk, o) : ''; }
    if (w.startsWith('w:')) return pcArm(w.slice(2), btn, low);
    if (w.startsWith('as:')) return pcSock(w, btn, low);
    const it = selItem(s); return it ? pcCard(it, w, btn, low) : '';
  }
  // told of the pointer over a thing: where (and, in a grid, which one) it is
  function pcHover(el, where, uid) {
    const at = () => look(where(), uid ? uid() : 0);
    el.addEventListener('mouseenter', at); el.addEventListener('mousemove', at); el.addEventListener('mouseleave', unlook);
  }
  // a list at the left, opened and put away by its own button
  function pinList(k) { const on = !!sel && sel.where === k; sel = on ? null : { where: k, uid: '0' }; hov = null; G.sfx.ui('click'); markSel(); drawLeft(); }
  // what was held is let go: moved about, it is not chosen any more
  function pcLetGo() { if (!isPC()) return; root.classList.remove('ib-hold', 'ib-swap'); hov = null; if (drag && drag.far) sel = null; }
  // The other two tabs. The boons stand as large as their place holds them all without a scroll bar: three in a row, then four, then close
  const BOONS = ['bn-3', 'bn-3 bn-s', 'bn-4', ''];
  function pcStat() {
    patch(stp, G.StatusUI.tabHTML(TAB)); const at = `${stp.clientWidth}x${stp.clientHeight}`;
    if (!shown || (stp._fit === stp._h && stp._at === at)) return;
    stp._fit = stp._h; stp._at = at;
    for (const c of BOONS) { stp.className = 'iv-stp' + (c && TAB !== 'stat' ? ' ' + c : ''); if (TAB === 'stat' || stp.scrollHeight <= stp.clientHeight + 1) break; }
  }
  function drawLeft() {
    if (G.SP) { G.SP.card(); return; }
    if (!scr || !isPC() || !scr._sec.card) return;
    const words = () => { const had = AC; if (!had) AC = attCtx(); try { return TAB === 'inv' ? pcLeft() : ''; } finally { if (!had) AC = null; } };
    const h = words(), el = scr._sec.card, ch = el._h !== h, b = BV();
    patch(el, h);
    if (ch && h) {
      // (its parts as far from each other as its place lets them, --air. More than it holds even with none: set closer, then a line fewer. At
      // a box's foot, low, a line goes first: there the parts are told apart by the room between them alone)
      const over = () => [...el.querySelectorAll('.ib-flow')].some((f) => f.scrollHeight > f.clientHeight + 1);
      const air = () => { for (const k of [1, 0.75, 0.5, 0.25, 0]) { el.style.setProperty('--air', k); if (!over()) return k; } return -1; };
      const low = root.classList.contains('ib-loot'), ways = low ? ['', 'ib-less', 'ib-less ib-tight', 'ib-less ib-tight ib-close'] : ['', 'ib-tight', 'ib-tight ib-close', 'ib-less', 'ib-less ib-tight', 'ib-less ib-tight ib-close'];
      let less = false;
      if (!shown) el.classList.remove('ib-tight', 'ib-close', 'ib-less');
      else for (const w of ways) {
        el.classList.remove('ib-tight', 'ib-close', 'ib-less'); if (w) el.classList.add(...w.split(' '));
        if (!less && w.startsWith('ib-less')) { less = BC.less = true; try { G.ui.morph(el, words()); } finally { BC.less = false; } }
        if (air() >= (low && !w ? 0.75 : 0)) break;
      }
      if (b) b.fill(el);
      wireNp(scr);
    }
    root.classList.toggle('ib-on', h !== '');
    if (drag && drag.far && drag.f.sk !== undefined) patch(scr._sec.skill, pcSkills());
    patch(foot, pcFoot()); lamps();
  }
  // the light at the foot of what the words are about, and of where it would go; the armour of one material with the piece, or the set, that
  // is looked at (kin: the set under the pointer)
  let kin = '';
  const matOf = (it) => (it && it.type === 'armor' ? IV.def(it).mat : '');
  function lamps() {
    let mat = kin; const on = new Set(), q = (s) => scr.querySelectorAll(s).forEach((n) => on.add(n)), s = drag && drag.far ? null : hov || sel;
    if (s && TAB === 'inv') {
      const w = s.where, it = /^(w:|sk:)/.test(w) ? null : selItem(s);
      if (w.startsWith('w:')) q(w === 'w:m' ? '.iv-wbox[data-melee]' : `.iv-wbox[data-wslot="${w.slice(2)}"]`);
      else if (w.startsWith('sk:')) q(`.iv-sk[data-sk="${w.slice(3)}"]`);
      else if (w === 'kit') q('.iv-kit');
      else if (w.startsWith('as:')) { q(`.iv-as[data-as="${w.slice(3)}"], .iv-as[data-as="${w.slice(3)}"] > .iv-it`); q(w.startsWith('as:m') ? '.iv-wbox[data-melee]' : `.iv-wbox[data-wslot="${w.split(':')[1]}"]`); }
      else if (it) {
        mat = matOf(it) || mat; q(`.iv-it[data-where="${w}"][data-uid="${s.uid}"]`);
        const box = (x) => (x === P.melee ? '.iv-wbox[data-melee]' : `.iv-wbox[data-wslot="${G.weapons.gunSlots().indexOf(x)}"]`);
        if (it.type === 'gun') { const g = cmpGun(); q(g ? box(g) : '.iv-wbox.empty'); }
        else if (it.type === 'melee') q('.iv-wbox[data-melee]');
        else if (it.type === 'armor' && !w.startsWith('eq:')) q(`.iv-eq[data-eq="${IV.def(it).slot}"] > .iv-it`);
        else if (it.type === 'att') for (const x of armsAll()) if (G.attOk(G.ATT_BY_ID[it.id], x)) q(box(x));
      }
    }
    scr.querySelectorAll('.ib-lit').forEach((n) => { if (!on.has(n)) n.classList.remove('ib-lit'); });
    on.forEach((n) => n.classList.add('ib-lit'));
    for (const n of scr.querySelectorAll('.ib-kin, [data-mat], .ib-sets > .nu-set')) n.classList.toggle('ib-kin', !!mat && (n.dataset.mat || n.dataset.set) === mat);
  }
  function markSel() {
    if (!scr) return;
    const w = sel ? sel.where : '', q = !w ? null : w.startsWith('w:') ? (w === 'w:m' ? '.iv-wbox[data-melee]' : `.iv-wbox[data-wslot="${w.slice(2)}"]`) : w.startsWith('sk:') ? `.iv-sk[data-sk="${w.slice(3)}"]` : `.iv-it[data-where="${w}"][data-uid="${sel.uid}"]`, el = q && scr.querySelector(q);
    scr.querySelectorAll('.iv-sel').forEach((n) => { if (n !== el) n.classList.remove('iv-sel'); });
    if (el) el.classList.add('iv-sel');
    const t = scr.querySelector('.iv-npt'); if (t) t.classList.toggle('on', w === 'np');
  }

  // ---------------- drawn ----------------
  function pcRender() {
    due = false; if (isPawn()) G.Pawn.trim();
    if (G.SP) { G.SP.bag(); return; }
    const C = IV.openCont, loot = !!C, ly = (LY = pcLayout(loot, C)), b = BV();
    CS = ly.cs; PCS = ly.pcs; CCS = ly.ccs; SC = BC.u = ly.u;
    // (what was chosen is gone - sold, used, taken by another: the body comes back)
    if (sel && /^(bag|cont|spec:|eq:|as:)/.test(sel.where) && !selItem(sel)) sel = null;
    if (sel && sel.where.startsWith('ask') && !(isPawn() && askOf(sel.where))) sel = null;
    if (sel && ((sel.where === 'np' && !IV.noPickList().length) || (sel.where.startsWith('w:') && !(sel.where === 'w:m' ? P.melee : G.weapons.gunSlots()[+sel.where.slice(2)])))) sel = null;
    const sv = ly.u.toFixed(3);
    if (!bgRender) {
      if (document.body.style.getPropertyValue('--s') !== sv) document.body.style.setProperty('--s', sv);
      document.body.classList.add(ghosting && !shown ? 'inv-ghost' : 'inv-open');
      document.body.classList.toggle('inv-loot', loot); document.body.classList.toggle('inv-view', UIV.viewOnly);
    }
    const V = { '--u': ly.u.toFixed(4) + 'px', '--ox': ly.ox + 'px', '--oy': ly.oy + 'px', '--cs': CS + 'px', '--pcs': PCS + 'px', '--ccs': CCS + 'px', '--up': String(ly.up), '--us': String(ly.us), '--ax': String(ly.ax), '--aw': String(ly.aw), '--bx': String(ly.bx), '--bw': String(ly.bw), '--wg': String(ly.wg), '--ww': String(ly.ww), '--as': ly.as + 'px' };
    if (loot) { V['--ch'] = String(ly.ch); V['--ct'] = String(ly.ct); }
    for (const k in V) if (root.style.getPropertyValue(k) !== V[k]) root.style.setProperty(k, V[k]);
    setAttr(root, 'data-tab', TAB); root.classList.toggle('ib-flat', !(G.Post && G.Post.softOk)); root.classList.toggle('ib-loot', loot); root.classList.toggle('ib-pawn', isPawn()); root.classList.toggle('ib-view', UIV.viewOnly);
    AC = attCtx(); recNow = pcRecs();
    let s;
    try {
      const st = P.stats, key = loot ? 'loot' : 'tab';
      patch(top, pcTop(st.defense || 0, st));
      s = screens[key] || (screens[key] = makeScreen(loot, false)); const sec = s._sec;
      if (scr !== s) { if (scr) scr.remove(); root.insertBefore(s, top.nextSibling); scr = s; }
      setAttr(s, 'data-kf', KF);
      patch(sec.arm, pcArmor()); patch(sec.sets, pcSets()); patch(sec.invh, pcFilter()); patch(sec.bag, pcGrid(P.bag, 'bag', CS)); patch(sec.specs, pcSpecs()); patch(sec.weap, pcWeapons()); patch(sec.skill, pcSkills()); patch(sec.under, pcUnder());
      if (loot) {
        setAttr(sec.contp, 'class', `iv-contp ${isPawn() ? 'ib-r-pawn' : BC.rar(contRar(C))}${C.kind === 'chest' ? ' ib-chest' : ''}`);
        patch(sec.conth, pcContHead(C)); patch(sec.kinds, isPawn() ? pcKinds() : ''); patch(sec.sum, isPawn() ? pcSum() : '');
        patch(sec.cont, pcGrid(C, 'cont', CCS) + (isPawn() && !C.items.length ? `<span class="ib-void">ここに置いて売る<small>${G.Pawn.ratesText()}　金品は満額</small></span>` : '')); contFrame(sec.cont, C, ly.cvh);
      }
      if (TAB !== 'inv' && !bgRender) pcStat();
      markSel(); drawLeft();
      wireAll(s); wireAll(top); wireBar(s);
    } finally { AC = null; }
    if (b) { b.mount(whoEl); b.sync({ u: ly.u }); b.fill(s); }
  }

  // ---------------- a phone's card of the chosen thing (always shown at its side) ----------------
  function selItem(s) {
    s = s || sel; if (!s) return null;
    const w = s.where;
    if (/^(w:|sk:|ask)/.test(w)) return null;
    if (w.startsWith('eq:')) { const it = P.equip[w.slice(3)]; return it && String(it.uid) === s.uid ? it : null; }
    if (w.startsWith('as:')) { const [, i, sl] = w.split(':'); const g = slotW(i), id = g && g.atts && g.atts[sl]; return id ? IV.make('att', id, 1) : null; }
    const c = contOf(w); return (c && c.items.find((o) => String(o.uid) === s.uid)) || null;
  }
  const KIND_NAME = (it, d) => ({ item: d.cat === 'grenade' ? '投擲物' : d.passive ? '所持品' : d.kit ? (d.data.chisel ? '道具' : '補修具') : '消耗品', armor: '防具・' + ((G.ARMOR_SLOT_BY_ID[d.slot] || {}).name || ''), valuable: '金品', att: 'アタッチメント', melee: '近接武器', gun: d.cat || '銃' }[it.type] || '');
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
    // (a gun or the melee weapon chosen shows its sockets here, as its row has no room for them)
    if (sel && sel.where.startsWith('w:')) {
      const k = sel.where.slice(2), w = k === 'm' ? P.melee : G.weapons.gunSlots()[+k];
      if (w) {
        const d = w.def, dps = k === 'm' ? G.weapons.meleeView(w).dps : G.weapons.gunDps(w);
        return (cardHtml = `<div class="ivc" style="--rc:${R(d.rarity)}"><div class="ivc-h"><div class="ivc-ic">${d.icon}</div><div class="ivc-t"><b class="ivc-nm">${U.esc(d.name)}</b><span class="ivc-sub"><i>${G.RARITY[d.rarity] ? G.RARITY[d.rarity].name : ''}</i>${U.esc(d.cat || '')}${G.Labels.html(d)}</span></div><div class="ivc-dps"><b>${Math.round(dps)}</b>DPS</div></div>${armStats(k, w)}<div class="iv-asg">${k === 'm' ? meleeCore(w) : sockets(w, k)}</div></div>`);
      }
    }
    const it = selItem();
    if (!it) return cardHtml || '<div class="ivc empty"><div class="ivc-none">—</div></div>';
    const d = IV.def(it); if (!d) return cardHtml;
    let cmp = '';
    if (it.type === 'armor') {
      const worn = P.equip[d.slot];
      if (worn && worn !== it) { const df = IV.diffText(it, worn); cmp = `<div class="ivc-cmp">比較　${df ? df.replace(/([+-][\d.]+%?)/g, (m) => `<b class="${m[0] === '+' ? 'up' : 'dn'}">${m}</b>`) : '差はほとんどない'}</div>`; }
      else if (!worn) cmp = `<div class="ivc-cmp">${(G.ARMOR_SLOT_BY_ID[d.slot] || {}).name || ''}は空き</div>`;
    }
    const big = it.type === 'gun'; let words = UIV.describe(it, true);
    // (a phone's card: two lines of the comparison would leave no room for the main, so they come under it, before the enchantments)
    if (it.main && cmp && [...cmp.replace(/<[^>]+>/g, '')].reduce((n, c) => n + (c > '\u2000' ? 1 : 0.55), 0) > 19) { words = words.replace(/(<div class="ivt-main">[\s\S]*?<\/div>)/, (m) => m + cmp); cmp = ''; }
    return (cardHtml = `<div class="ivc${big ? ' gun' : ''}" style="--rc:${R(d.rarity)}"><div class="ivc-h"><div class="ivc-ic">${it.type === 'armor' ? G.armorIcon(d) : d.icon}</div><div class="ivc-t"><b class="ivc-nm">${U.esc(d.name)}</b><span class="ivc-sub"><i>${G.RARITY[d.rarity] ? G.RARITY[d.rarity].name : ''}</i>${KIND_NAME(it, d)}${G.Labels.html(d)}${it.type === 'armor' ? '・' + G.ARMOR_MAT_BY_ID[d.mat].name : ''}${sel && isRec(it, sel.where) ? REC_TAG : ''}${it.n > 1 ? `　×${it.n}` : ''}</span></div></div><div class="ivc-b">${words}</div>${cmp}</div>`);
  }
  // the card carries what the chosen thing is mostly for as a button (what a double tap does: primary), 捨てる, and the rest behind メニュー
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
    if (!IV.isToolbox(it) && !IV.isChisel(it)) { if (isRepair(it) || IV.isArmKit(it)) return '修理'; if (usable(it)) return '使う'; }
    return IV.openCont && !IV.isToolbox(it) && !IV.isChisel(it) ? '箱へ移す' : '';
  }
  function cardFull() {
    const h = cardHTML(); if (UIV.viewOnly) return h;
    const loot = !!IV.openCont, btn = (k, t, go) => `<button class="btn${go ? ' primary' : ''}" data-act="${k}">${t}</button>`;
    const add = (b) => (b ? h.replace(/<\/div>$/, `<div class="ivc-act">${b}</div></div>`) : h);
    if (sel && sel.where.startsWith('w:')) return add(btn('info', '詳細') + btn('more', 'メニュー'));
    const f = selFound(); if (!f) return h;
    const a = actWord(f), off = f.eq || f.as;
    // (looting: the card is low, one button beside its words)
    if (loot) return add(a ? btn('do', isMine(f.from) || off ? a : '取る', !off) : '');
    return add((a ? btn('do', a, !off) : '') + (noDrop() ? '' : btn('drop', '捨てる')) + btn('more', 'メニュー'));
  }
  function cardAct(b) {
    const k = b.dataset.act, r = b.getBoundingClientRect(), at = { clientX: r.left, clientY: r.top - 4 };
    closeMenu(); hideTip();
    if (isPawn() && sel && (k === 'lay' || k === 'one')) {
      const w = sel.where, f = w.startsWith('sk:') ? { sk: +w.slice(3) } : w === 'w:m' ? { melee: true } : w.startsWith('w:') ? { wslot: +w.slice(2) } : selFound(), n = k === 'one' ? 1 : 0;
      if (!f || (f.it && !stillThere(f))) { G.sfx.ui('deny'); render(); return; }
      if (onTable(f)) takeOff(f, n); else layOn(f, null, n);
      return;
    }
    if (sel && sel.where.startsWith('w:')) {
      const i = sel.where.slice(2), kind = i === 'm' ? 'm' : 'w', w = kind === 'm' ? P.melee : G.weapons.gunSlots()[+i]; if (!w) return;
      if (k === 'info') { showTip(kind === 'm' ? G.StatusUI.meleeTip() : G.StatusUI.gunTip(w), at, true); return; }
      const m = armMenu(kind, +i); if (!m) return;
      if (k === 'do') m.opts[m.opts.length - 1][1](); else if (k === 'drop') m.drop(); else popMenu(noDrop() ? m.opts : m.opts.concat([['🗑️ 捨てる', m.drop]]), at);
      return;
    }
    const f = selFound(); if (!f || !stillThere(f)) { G.sfx.ui('deny'); render(); return; }
    if (k === 'do') { primary(f); return; }
    if (k === 'take') { quickMove(f); return; }
    if (k === 'drop') { hand(f.it); discard(f); return; }
    const el = scr.querySelector(`.iv-it[data-where="${sel.where}"][data-uid="${sel.uid}"]`); if (el) openMenu(el, at);
  }
  // choose a thing: its card is drawn, its cell marked (in place: the cells are not drawn again for it)
  function choose(where, uid) {
    uid = String(uid);
    // (a PC: it stays at the left, with its buttons, when the pointer goes on)
    if (isPC()) { sel = { where, uid }; if (hov && (hov.where !== where || hov.uid !== uid)) hov = null; markSel(); drawLeft(); return; }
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
    if (isPC()) pcHover(el, () => 'kit');
    else {
      el.addEventListener('mouseenter', (e) => { if (!drag && G.Medkit) showTip(kitTip(), e); });
      el.addEventListener('mousemove', (e) => { if (!drag && tip) placeTip(e); });
      el.addEventListener('mouseleave', hideTip);
    }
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
  // leave: E was pressed over a chest: what fits is taken and the screen is closed. What is not to be picked up stays in a chest (the box by
  // the gates and a body give all: the box is where such things end up)
  function takeAll(leave) {
    const C = IV.openCont; if (!C) return;
    let moved = 0, rest = 0; const chest = isPC() && isChest();
    for (const it of C.items.slice()) { if (chest && IV.noPick(it)) continue; hand(it); IV.remove(C, it); const left = IV.stow(P, it); if (left > 0) { it.n = left; it.rot = 0; IV.put(C, it); rest++; } else moved++; }
    if (!leave || moved || rest) G.sfx.ui(moved ? 'select' : 'deny');
    if (chest ? rest : C.items.length) G.ui.toastSmall('🎒 入りきらないアイテムが残った');
    if (leave) UIV.close(); else render();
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
      if ((e.button === 0 || e.pointerType === 'touch') && !(isPC() && e.shiftKey)) choose(el.dataset.where, el.dataset.uid);
      if (UIV.viewOnly) { e.preventDefault(); return; }
      if (e.button === 2) {
        e.preventDefault();
        const w = findIt(el);
        if (w.it && (w.as || (w.from && IV.isArm(w.it))) && !noDrop()) { closeMenu(); hideTip(); holdDrop(e, () => openMenu(el, e), () => { if (stillThere(w)) { const nm = IV.def(w.it).name; discard(w); G.ui.toastSmall(`🗑️ ${nm} を捨てた`); } }); return; }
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
    if (isPC()) { pcHover(el, () => el.dataset.where, () => el.dataset.uid); return; }
    // pointing at a thing chooses it (its card at the side); where the card is folded away (a tall chest beside the bag) a hover card instead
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
  // weapon / skill boxes: what they are under the pointer + drag (guns swap keys 1/2, skills swap keys X/Z/V)
  function wireBox(el, kind) {
    const html = () => {
      const SU = G.StatusUI, k = el.dataset.sk;
      if (k === 'pile') return SU.pileTip();
      const sk = P.skills[+k]; return sk ? SU.skillTip(sk, G.input.skillKey(+k)) : '';
    };
    if (isPC()) {
      // (over a socket of a weapon: that socket's words in place of the weapon's)
      const at = (e) => {
        if (el.classList.contains('empty')) return;
        const s = kind !== 's' && e.target.closest ? e.target.closest('.iv-as') : null;
        look(s ? 'as:' + s.dataset.as : kind === 's' ? 'sk:' + el.dataset.sk : kind === 'm' ? 'w:m' : 'w:' + el.dataset.wslot, 0);
      };
      el.addEventListener('mouseover', at); el.addEventListener('mousemove', at); el.addEventListener('mouseleave', unlook);
    } else {
      // (a weapon tapped is in the card; its numbers by the card's 詳細)
      const hover = (e) => {
        if (drag || sweep || kind !== 's') return;
        if (e.type === 'mousemove' && (e.buttons || menu)) { if (tip && tip.style.display !== 'none') placeTip(e); return; } // (not brought back under a held press or an open menu)
        if (!tip || tip.style.display === 'none') showTip(html(), e, true); else placeTip(e);
      };
      el.addEventListener('mouseenter', hover);
      el.addEventListener('mousemove', hover);
      el.addEventListener('mouseleave', hideTip);
    }
    el.addEventListener('pointerdown', (e) => {
      // (a phone: a weapon's row tapped shows the weapon, with its sockets, in the card)
      if (!isPC() && kind !== 's' && !el.classList.contains('empty') && !e.target.closest('.iv-as')) choose(kind === 'm' ? 'w:m' : 'w:' + el.dataset.wslot, 0);
      if (isPC() && e.button === 0 && !el.classList.contains('empty') && !e.target.closest('.iv-as')) choose(kind === 's' ? 'sk:' + el.dataset.sk : kind === 'm' ? 'w:m' : 'w:' + el.dataset.wslot, 0);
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
      else if (kind === 's' && el.dataset.sk !== 'pile' && (el.dataset.sk !== '0' || (isPawn() && G.Pawn.skillOk(0))) && !el.classList.contains('empty')) startDrag({ sk: +el.dataset.sk }, el, e);
    });
  }
  // a weapon in hand: the lines of its menu, and what throwing it away does (kind 'w': the gun of slot i; 'm': the melee weapon)
  function armMenu(kind, i) {
    const gun = kind === 'w', w = gun ? G.weapons.gunSlots()[i] : P.melee; if (!w) return null;
    if (!gun && w.id === (G.BARE_MELEE || 'fists')) { G.sfx.ui('deny'); G.ui.toastSmall('素手は外せない'); return null; }
    const held = () => (gun ? P.weapons.includes(w) : P.melee === w);
    const drop = () => { if (held() && (gun ? GM.dropGun(w) : GM.dropMelee())) { G.sfx.ui('click'); G.ui.toastSmall(`🗑️ ${w.def.name} を捨てた`); } else { G.sfx.ui('deny'); if (!gun) G.ui.toastSmall('素手は捨てられない'); } render(); };
    const stow = () => { if (held() && (gun ? GM.stowGun(w) : GM.stowMelee())) { G.sfx.ui('click'); G.ui.toastSmall(`🎒 ${w.def.name} をインベントリへ`); } else { G.sfx.ui('deny'); G.ui.toastSmall('🎒 インベントリに空きがない'); } render(); };
    return { opts: (isPawn() ? [['⚖️ 置く', () => layOn(gun ? { wslot: G.weapons.gunSlots().indexOf(w) } : { melee: true })]] : []).concat([['📥 インベントリへ', stow]]), drop };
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
  // the bag tools: the repair kit and the armourer's box (dropped on a piece of armour), the chisel and what mends a weapon (IV.isArmKit:
  // the repair kit, the gun oil; dropped on a weapon)
  const isRepair = (it) => IV.isRepairKit(it);
  // the weapon under a held chisel or weapon's kit, as one of chisel.js CH.arms: a gun's box (or one of its sockets), the melee weapon's, a weapon lying
  // in the bag under the cell it is dropped on. null: a weapon's place with nothing to raise in it; undefined: no weapon's place
  function chiselArm(t, it, rot) {
    if (!t) return undefined;
    const arms = G.Chisel.arms();
    let w = null;
    if (t.wslot !== undefined) w = G.weapons.gunSlots()[t.wslot] || null;
    else if (t.melee) w = P.melee;
    else if (t.as) w = slotW(t.as.split(':')[0]) || null;
    else if (t.grid && t.key === 'bag') { const o = IV.under(P.bag, it, t.cx, t.cy, rot).find((q) => q.type === 'gun' || q.type === 'melee'); if (!o) return undefined; return arms.find((a) => a.it === o) || null; }
    else return undefined;
    return (w && arms.find((a) => a.w === w)) || null;
  }
  // (nothing is used in a match between players: abilities.js itemOff)
  const noUse = () => { if (!G.abilities.itemNo()) return false; render(); return true; };
  function chiselOn(f, it, a) {
    if (noUse()) return;
    const why = G.Chisel.use(a, it, f.from);
    if (why) { G.sfx.ui('deny'); G.ui.toastSmall(`⚒️ ${a ? a.def.name + '：' : ''}${why}`); }
    render();
  }
  // the armourer's box on a piece. Worn down: it is mended whole and the box is spent at once, in one step, so a page closed after that has
  // both; then its one free re-roll, on the workshop's own screen (forge.js). Whole already: the box is spent by the re-roll itself, and
  // one put away without it is still there. The bag makes way for that screen and comes back after it, the piece's card shown - with
  // the chest or the box it was open beside, while that still holds something
  const boxIcon = () => G.ITEM_BY_ID.u_toolbox.icon;
  function boxOn(f, it, piece) {
    if (noUse()) return;
    const from = f.from, d = G.ARMOR_BY_ID[piece.id], src = IV.openSrc, w = G.world;
    // (a re-roll paid for and not chosen from yet comes first, forge.js FG.again: this box is not touched)
    if (GM.run.rrl) { GM.state = 'modal'; UIV.close(); if (G.Forge.again(GM.run.rrl)) return; }
    const gain = IV.useKit(P, it, from, piece);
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
    if (noUse()) return;
    if (IV.isToolbox(it)) { if (isMine(f.from)) { boxOn(f, it, piece); return; } G.sfx.ui('deny'); G.ui.toastSmall(`${boxIcon()} 先にインベントリへ入れる`); render(); return; }
    const d = G.ARMOR_BY_ID[piece.id], gain = IV.useKit(P, it, f.from, piece);
    if (gain < 0) { G.sfx.ui('deny'); G.ui.toastSmall(`🛠️ ${d.name} の耐久は最大`); }
    else G.ui.toastSmall(`🛠️ ${d.name} の耐久を +${Math.round(gain)} 回復した（${Math.ceil(IV.durOf(piece))} / ${IV.durMax(piece)}）`);
    render();
  }
  function primary(f) {
    const it = f.it; hand(it);
    if (isPawn()) { quickMove(f); return; }
    if (f.eq) { IV.unequip(P, f.eq); render(); return; }
    if (f.as) { unequipAtt(f.as); return; }
    if (it.type === 'armor') { IV.equip(P, it, f.from); render(); return; } // from the bag or straight out of a chest / corpse
    if (IV.isArm(it)) { if (GM.equipArm(it, f.from)) G.sfx.mech('switch'); else G.sfx.ui('deny'); render(); return; }
    if (it.type === 'att' && isMine(f.from)) { equipAtt(it); return; }
    if (!isMine(f.from)) { quickMove(f); return; }
    if (IV.isToolbox(it)) { G.sfx.ui('deny'); G.ui.toastSmall(`${boxIcon()} 使いたい防具へドラッグして使う`); return; }
    if (isRepair(it) || IV.isArmKit(it)) { const w = isRepair(it) && worstWorn(), a = !w && G.Dur.kitWorst(); if (w) mend(f, it, w); else if (a) { G.Dur.useKit(a, it, f.from); render(); } else { G.sfx.ui('deny'); G.ui.toastSmall(isRepair(it) ? '🛠️ 傷んでいる装備はない' : `${IV.def(it).icon} 傷んでいる武器はない`); } return; }
    if (IV.isChisel(it)) { G.sfx.ui('deny'); G.ui.toastSmall('⚒️ レアリティを上げたい武器へドラッグして使う'); return; }
    if (usable(it)) { if (noUse()) return; UIV.close(); G.abilities.useItemId(it.id); return; }
    if (IV.openCont) quickMove(f);
  }
  function quickMove(f) {
    const it = f.it; hand(it);
    if (isPawn()) { if (onTable(f)) takeOff(f); else layOn(f); return; }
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
    if (f.as) { if (!stillThere(f)) { G.sfx.ui('deny'); render(); return; } GM.setPart(f.as.w, f.as.sl, null); G.sfx.mech('magOut'); }   // (straight off the weapon it is on)
    else if (f.eq) IV.unworn(P, f.eq); else IV.remove(f.from, it);
    IV.handOff(it); it.rot = 0;   // (armour thrown away does not go on again by itself when it is picked up)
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
  // a kit's press: not taken up at once as a cell of the bag is, so that a plain press (a click, a tap) still opens its
  // menu - moved with the press held past a few pixels (a finger: as far as the phone's long press allows, mobile.js), it is held
  const PRESS_MOVE = G.SP ? 10 : 4, PRESS_MOVE_TOUCH = 10;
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
    if (f.sk !== undefined || isPC()) root.appendChild(ghost); else document.body.appendChild(ghost);
    drag = { f, el, ghost, gx: e.clientX - r.left, gy: e.clientY - r.top, rot: f.it ? f.it.rot & 3 : 0, x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, w0: r.width, h0: r.height, pid: e.pointerId };
    // (a PC: a thing is held at the size of the bag's cells, turned as it would lie; a skill by its picture; a weapon's picture is drawn again)
    if (isPC()) { if (f.it) { drag.gRot = drag.rot; pcHeld(ghost, f.it, drag.rot); } else { if (f.sk !== undefined) { drag.gx = Math.min(drag.gx, PCS * 0.6); drag.gy = Math.min(drag.gy, PCS * 0.6); } const b = BV(); if (b) b.fill(ghost); } }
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
  // where one of chisel.js CH.arms stands on the screen
  const armSel = (a) => (a.it ? `.iv-it[data-where="bag"][data-uid="${a.it.uid}"]` : a.kind === 'melee' ? '.iv-wbox[data-melee]' : `.iv-wbox[data-wslot="${G.weapons.gunSlots().indexOf(a.w)}"]`);
  // light up everything the held thing can go to
  function glow(f) {
    const add = (sel2) => root.querySelectorAll(sel2).forEach((n) => n.classList.add('iv-glow'));
    if (isPawn() && !onTable(f) && !f.kit && !(f.sk !== undefined && !G.Pawn.skillOk(f.sk))) add('.iv-contp');
    if (f.wslot !== undefined) { add(`.iv-wbox[data-wslot]:not([data-wslot="${f.wslot}"])`); return; }
    if (f.sk !== undefined) { for (let k = 1; k < P.skills.length; k++) if (k !== f.sk) add(`.iv-sk[data-sk="${k}"]`); return; }
    const it = f.it; if (!it) return;
    if (IV.isChisel(it)) { // the chisel: the weapons that can still go up light up (in hand, the melee weapon, the ones in the bag)
      for (const a of G.Chisel.arms()) {
        if (!G.Chisel.why(a)) add(armSel(a));
      }
      return;
    }
    if (IV.isKit(it)) { // a repair kit: only the pieces that are actually worn down light up (worn ones and the ones lying in the bag), and the worn weapons (the gun oil: these alone); the armourer's box: all
      const takes = (p) => IV.isToolbox(it) || (isRepair(it) && IV.durFrac(p) < 0.995);
      for (const k in P.equip) { const p = P.equip[k]; if (p && takes(p)) add(`.iv-eq[data-eq="${k}"]`); }
      for (const p of P.bag.items) if (p.type === 'armor' && takes(p)) add(`.iv-it[data-where="bag"][data-uid="${p.uid}"]`);
      if (IV.isArmKit(it)) for (const a of G.Dur.kitArms()) add(armSel(a));
      return;
    }
    if (it.type === 'armor') add(`.iv-eq[data-eq="${G.ARMOR_BY_ID[it.id].slot}"]`);
    else if (it.type === 'att') {
      const a = G.ATT_BY_ID[it.id];
      root.querySelectorAll('.iv-as').forEach((n) => { const [i, sl] = n.dataset.as.split(':'); const w = slotW(i); if (w && sl === a.slot && G.attOk(a, w)) n.classList.add('iv-glow'); });
      if (isPC()) root.querySelectorAll('.iv-as.iv-glow').forEach((n) => n.closest('.iv-wbox').classList.add('ib-open')); // (its nine places come up, the one it goes to lit)
      else root.querySelectorAll('.iv-wbox').forEach((n) => { const w = n.dataset.melee ? P.melee : G.weapons.gunSlots()[+n.dataset.wslot]; if (w && !(n.dataset.melee && a.slot !== 'core') && G.attOk(a, w)) n.classList.add('iv-glow'); });
    } else if (isPC() && IV.isArm(it)) add(it.type === 'gun' ? '.iv-wbox[data-wslot]' : '.iv-wbox[data-melee]');
    else { const k = IV.specOf(it); if (k) add(`.iv-spec[data-spec="${k}"]`); }
  }
  // repair kit held over a piece: the bar shows the part that would come back (pulsing cyan) and a small "+150" / "最大" tag (the armourer's box: what it does)
  function previewKit(piece, kit) {
    const el = root.querySelector(`.iv-it[data-uid="${piece.uid}"]`); if (!el) return;
    const gain = IV.kitGain(kit, piece), m = IV.durMax(piece), box = IV.isToolbox(kit);
    const note = document.createElement('b'); note.className = 'iv-kitnote' + (gain > 0 || box ? '' : ' no'); note.textContent = box ? (gain > 0 ? '全回復＋リロール' : 'リロール') : gain > 0 ? `+${Math.round(gain)}` : '耐久最大';
    el.appendChild(note);
    const bar = el.querySelector('.iv-dur'); if (bar && gain > 0) { bar.classList.add('iv-mend'); bar.style.setProperty('--pf', ((IV.durOf(piece) + gain) / m).toFixed(3)); }
  }
  // ... and held over a weapon (one of CH.arms; null: a weapon's place with none that wears): the same, with how whole it is and would be
  function previewArm(a, kit) {
    const el = a && root.querySelector(armSel(a)); if (!el) return;
    const o = a.it || a.w; if (!G.Dur.wears(o)) return;
    const k = G.weapons.durOf(o), to = G.Dur.kitTo(a, kit), pct = (x) => G.weapons.durInfo({ dur: x }).pct + '%';
    const note = document.createElement('b'); note.className = 'iv-kitnote' + (k < 1 ? '' : ' no'); note.textContent = isPC() && !a.it ? (k < 1 ? `${pct(k)}\n→${pct(to)}` : '耐久\n最大') : k < 1 ? `${pct(k)}→${pct(to)}` : '耐久最大';
    el.appendChild(note);
    const bar = el.querySelector('.iv-dur'); if (bar && k < 1) { bar.classList.add('iv-mend'); bar.style.setProperty('--pf', to.toFixed(3)); }
  }
  // a bag tool in hand: one line beside the cursor on where it goes (or that there is nothing to use it on)
  function kitGuide(it) {
    const n = root.querySelectorAll('.iv-glow').length, g = document.createElement('div'); g.className = 'iv-kitguide';
    if (IV.isChisel(it)) g.innerHTML = n ? '<span>⚒️ 光る武器へドラッグで<b>レアリティ+1</b></span>' : '<span>⚒️ レアリティを上げられる武器はない</span>';
    else if (IV.isToolbox(it)) g.innerHTML = n ? `<span>${boxIcon()} 光る防具へドラッグで<b>耐久全回復＋能力指定リロール</b></span>` : `<span>${boxIcon()} 防具がない</span>`;
    else if (!isRepair(it)) g.innerHTML = n ? `<span>${IV.def(it).icon} 光る武器へドラッグで<b>耐久+${Math.round(IV.def(it).data.arm * 100)}%</b></span>` : `<span>${IV.def(it).icon} 傷んでいる武器はない</span>`;
    else g.innerHTML = n ? `<span>🛠️ 光る装備へドラッグ　<b>防具+${IV.kitPower(it)}　武器+${Math.round(G.ITEM_BY_ID[it.id].data.arm * 100)}%</b></span>` : '<span>🛠️ 傷んでいる装備はない</span>';
    if (!n) g.classList.add('no');
    (isPC() ? root : document.body).appendChild(g); return g;
  }
  function dims() { const [w, h] = IV.baseSize(drag.f.it); return drag.rot & 1 ? [h, w] : [w, h]; }
  function moveGhost(x, y) {
    drag.x = x; drag.y = y;
    // (a PC: a press becomes a hold when it has gone a few pixels; until then the thing lies where it is)
    let told = false;
    if (isPC() && !drag.far && Math.hypot(x - drag.x0, y - drag.y0) > PRESS_MOVE) { drag.far = told = true; root.classList.add('ib-hold'); root.classList.toggle('ib-swap', drag.f.sk !== undefined); }
    let w, h;
    if (drag.f.it) { [w, h] = dims(); w = w * CS - 3; h = h * CS - 3; drag.ghost.style.width = w + 'px'; drag.ghost.style.height = h + 'px'; if (isPC()) { if (drag.gRot !== drag.rot) { drag.gRot = drag.rot; pcHeld(drag.ghost, drag.f.it, drag.rot); } } else if (IV.shaped(drag.f.it) && drag.gRot !== drag.rot) { drag.gRot = drag.rot; shapeTo(drag.ghost, drag.f.it, drag.rot, CS); } }
    else { w = drag.w0; h = drag.h0; }
    drag.ghost.style.left = x - Math.min(drag.gx, w - 10) + 'px'; drag.ghost.style.top = y - Math.min(drag.gy, h - 10) + 'px';
    root.querySelectorAll('.iv-hl').forEach((n) => n.remove());
    const t = target(x, y);
    drag.ghost.classList.toggle('iv-out', !!(t && t.ground && (drag.f.it || drag.f.wslot !== undefined || drag.f.melee || drag.f.kit)));
    root.querySelectorAll('.iv-kitnote').forEach((n) => n.remove());
    root.querySelectorAll('.iv-dur.iv-mend').forEach((n) => { n.classList.remove('iv-mend'); n.style.removeProperty('--pf'); });
    const kp = isRepair(drag.f.it) ? kitPiece(t, drag.f.it, drag.rot) : null; // a repair kit over an armour piece: preview what it would restore instead of the cell highlight
    if (kp) previewKit(kp, drag.f.it);
    const ka = !kp && IV.isArmKit(drag.f.it) && isMine(drag.f.from) ? chiselArm(t, drag.f.it, drag.rot) : undefined, on = !!(kp || ka); // ... or over a weapon
    if (ka) previewArm(ka, drag.f.it);
    if (drag.guide) { drag.guide.style.left = drag.ghost.style.left; drag.guide.style.top = parseFloat(drag.ghost.style.top) + h + 8 + 'px'; // (just under the held item)
      drag.guide.style.display = on ? 'none' : ''; }
    if (t && t.grid && drag.f.it && !on) {
      const ok = canDrop(t);
      const [gw, gh] = dims();
      const hl = document.createElement('div'); hl.className = 'iv-hl' + (ok ? '' : ' bad');
      hl.style.left = t.cx * t.cs + 'px'; hl.style.top = t.cy * t.cs + 'px'; hl.style.width = gw * t.cs - 3 + 'px'; hl.style.height = gh * t.cs - 3 + 'px';
      if (IV.shaped(drag.f.it)) hl.style.clipPath = `path(evenodd,'${shapePath(drag.f.it, drag.rot, t.cs)}')`;
      t.grid.appendChild(hl);
    }
    // (the held copy lies over the cells it would take: where it cannot go it says so itself, edged in the red of those cells)
    drag.ghost.classList.toggle('iv-nofit', !!(t && t.grid && drag.f.it && !on && !canDrop(t)));
    { const cp = isPawn() && scr._sec.contp; if (cp) cp.classList.toggle('hover', !!(t && t.table)); }
    root.querySelectorAll('.iv-eq').forEach((n) => n.classList.toggle('hover', !!(t && t.eq === n.dataset.eq)));
    root.querySelectorAll('.iv-as').forEach((n) => n.classList.toggle('hover', !!(t && t.as === n.dataset.as)));
    { const hw = t && (t.wslot !== undefined ? t.wslot : (t.as && drag.f.it && drag.f.it.type === 'att' ? +t.as.split(':')[0] : undefined)); root.querySelectorAll('[data-wslot]').forEach((n) => n.classList.toggle('hover', hw !== undefined && hw === +n.dataset.wslot)); }
    root.querySelectorAll('[data-sk]').forEach((n) => n.classList.toggle('hover', !!(t && t.sk !== undefined && t.sk === n.dataset.sk)));
    if (isPC()) {
      const k = drag.f.sk !== undefined && t && /^[1-9]/.test(t.sk) && +t.sk !== drag.f.sk ? +t.sk : null;
      if (k !== drag.tsk) { drag.tsk = k; told = true; }
      if (told && drag.far) drawLeft();
    }
  }
  // where the held thing would be let go. The places that take things (a grid, a pocket, an armour place, a socket, a weapon's or a
  // skill's box) answer by their own rules; anywhere else - the card, the panels' margins, the bar, the help line, the dark
  // round them - throws it away (not in the hall: noDrop)
  function target(x, y) {
    drag.ghost.style.display = 'none';
    const el = document.elementFromPoint(x, y);
    drag.ghost.style.display = '';
    const away = () => (noDrop() ? null : { ground: true });
    if (!el) return away();
    // (a menu, or anything over the screen that is not of it: nothing happens)
    if (el.closest('.iv-menu')) return null;
    // a kit held: out of the screen's places it is laid on the ground. Over a cell, a box, a pocket or the box's card nothing happens
    if (drag.f.kit) {
      if (el.closest('[data-eq], [data-as], [data-wslot], [data-sk], [data-melee], [data-grid], .iv-spec, .iv-contp, .iv-it')) return null;
      return away();
    }
    if (el.closest('.iv-kitsp')) return null; // (the kits' cell takes nothing)
    // (the buyer's table takes a thing anywhere on its frame: over the cell it is let go on, or where there is room)
    if (isPawn() && el.closest('.iv-contp')) {
      const g = el.closest('[data-grid]'), own = onTable(drag.f); if (!g && own) return null;
      if (!g || !drag.f.it) return { table: true };
      const r = g.getBoundingClientRect(), [w, h] = dims(), cx = Math.round((x - Math.min(drag.gx, w * CCS - 10) - r.left) / CCS), cy = Math.round((y - Math.min(drag.gy, h * CCS - 10) - r.top) / CCS);
      if (own) return { grid: g, key: 'cont', cs: CCS, cx, cy };
      const s = IV.fitsAt(IV.openCont, drag.f.it, cx, cy, drag.rot) ? { x: cx, y: cy } : null;
      return s ? { grid: g, key: 'cont', cs: CCS, cx, cy, table: true } : { table: true };
    }
    const eq = el.closest('[data-eq]'); if (eq) return { eq: eq.dataset.eq };
    const as = el.closest('[data-as]'); if (as) return { as: as.dataset.as };
    const ws = el.closest('[data-wslot]'); if (ws) return { wslot: +ws.dataset.wslot };
    const sk = el.closest('[data-sk]'); if (sk) return { sk: sk.dataset.sk };
    if (el.closest('[data-melee]')) return drag.f.it ? { melee: true } : null;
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
        for (const r2 of IV.turns(over, over.rot)) {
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
    clearMarks(); pcLetGo();
    const rot = drag.rot; drag = null;
    // (what was held may have moved meanwhile - a pickup, a thing used up: then nothing happens)
    if (it && !stillThere(f)) { G.sfx.ui('deny'); render(); return; }
    if (t && t.table) { hand(it); layOn(f, t.grid ? { x: t.cx, y: t.cy, rot } : null); return; }
    if (t && it && (t.eq || t.as || t.wslot !== undefined || t.melee) && !ownFirst(f)) { render(); return; }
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
    if (!t) { render(); return; }
    hand(it);
    if (t.ground) { const nm = IV.def(it) ? IV.def(it).name : ''; discard(f); if (nm && !noDrop()) G.ui.toastSmall(`🗑️ ${nm} を捨てた`); return; }
    // the chisel dropped on a weapon (its box, a socket of it, or a weapon in the bag) raises it instead of moving
    if (IV.isChisel(it) && isMine(f.from)) { const a = chiselArm(t, it, rot); if (a !== undefined) { chiselOn(f, it, a); return; } }
    // a repair kit or a gun oil dropped on one mends it
    if (IV.isArmKit(it) && isMine(f.from)) { const a = chiselArm(t, it, rot); if (a !== undefined) { if (a) G.Dur.useKit(a, it, f.from); else G.sfx.ui('deny'); render(); return; } }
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
    if (drag && e.code === 'KeyR' && drag.f.it) { e.preventDefault(); e.stopPropagation(); drag.rot = (drag.rot + 1) & 3; moveGhost(drag.x, drag.y); return; }
    // (a PC, over a chest: all of it is taken and the screen closed)
    if (isPC() && isChest() && !drag && !UIV.viewOnly && G.BIND.interact.includes(e.code)) { e.preventDefault(); e.stopImmediatePropagation(); if (!e.repeat) takeAll(true); return; }
    // (the buyer's counter: Enter sells, and answers what is asked; Esc takes the question back)
    if (isPawn() && !drag && !sweep && TAB === 'inv' && !G.input.typing(e.target) && !e.ctrlKey && !e.altKey && !e.metaKey) {
      const q = !!sel && sel.where.startsWith('ask');
      if (e.code === 'Enter' || e.code === 'NumpadEnter') { e.preventDefault(); e.stopImmediatePropagation(); if (!e.repeat) { if (q) answer(0); else sellNow(); } return; }
      if (q && e.code === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); pawnDo('no'); return; }
    }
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
    if (isPawn()) { const lay = (n) => () => (onTable(f) ? takeOff(f, n) : layOn(f, null, n)), w = onTable(f) ? '戻す' : '置く'; opts.push([`⚖️ ${w}`, lay(0)]); if (it.n > 1) opts.push([`⚖️ 1個だけ${w}`, lay(1)]); }
    if (onTable(f)) { popMenu(opts.map(([l, fn]) => [l, () => { if (stillThere(f)) fn(); else { G.sfx.ui('deny'); render(); } }]), e); return; }
    if (f.as) { opts.push(['📥 外してインベントリへ', () => unequipAtt(f.as)]); if (!noDrop()) opts.push(['🗑️ 捨てる', () => discard(f)]); }
    else if (it.type === 'att' && isMine(f.from)) for (const w of armsAll()) if (G.attOk(G.ATT_BY_ID[it.id], w)) opts.push([`🔩 装着：${w === P.melee ? '' : G.weapons.keyLabel(w)}${w.def.name}`, () => equipAtt(it, w)]);
    if (f.as) { popMenu(opts.map(([l, fn]) => [l, () => { if (stillThere(f)) fn(); else { G.sfx.ui('deny'); render(); } }]), e); return; }
    if (isMine(f.from) && usable(it)) opts.push(['🍶 使う', () => { if (noUse()) return; UIV.close(); G.abilities.useItemId(it.id); }]);
    if (isMine(f.from) && usable(it) && P.itemCount(it.id) > 1) { const n = P.itemCount(it.id); opts.push([`🍶 まとめて使う（×${n}）`, () => { if (noUse()) return; UIV.close(); G.abilities.queueUse(it.id, n); }]); }
    if (isMine(f.from) && IV.isChisel(it)) for (const a of G.Chisel.arms()) if (!G.Chisel.why(a)) opts.push([`⚒️ レアリティ+1：${a.where} ${a.def.name}`, () => chiselOn(f, it, a)]);
    if (isMine(f.from) && IV.isToolbox(it)) for (const p of G.Forge.pieces()) opts.push([`${boxIcon()} ${IV.kitGain(it, p) > 0 ? '耐久全回復＋リロール' : 'リロール'}：${Object.values(P.equip).includes(p) ? '装備中 ' : ''}${G.ARMOR_BY_ID[p.id].name}`, () => boxOn(f, it, p)]);
    else if (isMine(f.from) && isRepair(it)) { const w = worstWorn(), wd = w && G.ARMOR_BY_ID[w.id]; if (w) opts.push([`🛠️ 最も傷んでいる防具を修理：${wd.name} ${Math.ceil(IV.durOf(w))}/${IV.durMax(w)}`, () => mend(f, it, w)]); const a = G.Dur.kitWorst(); if (a) opts.push([`🛠️ 最も傷んでいる武器を修理：${a.def.name} ${G.weapons.durInfo(a.w).pct}%`, () => { G.Dur.useKit(a, it, f.from); render(); }]); }
    else if (isMine(f.from) && IV.isArmKit(it)) for (const a of G.Dur.kitArms()) opts.push([`${IV.def(it).icon} 耐久+${Math.round(IV.def(it).data.arm * 100)}%：${a.where} ${a.def.name} ${G.weapons.durInfo(a.it || a.w).pct}%`, () => { G.Dur.useKit(a, it, f.from); render(); }]);
    if (it.type === 'armor' && !f.eq) opts.push(['🛡️ 装備する', () => { IV.equip(P, it, f.from); render(); }]);
    if (IV.isArm(it)) opts.push([`${it.type === 'gun' ? '🔫' : '🗡️'} 装備する${it.type === 'gun' && P.weapons.length >= P.stats.weaponSlots ? ' — 持っている銃と入れ替え' : it.type === 'melee' && P.melee && P.melee.id !== (G.BARE_MELEE || 'fists') ? ' — 今の近接武器と入れ替え' : ''}`, () => { if (GM.equipArm(it, f.from)) G.sfx.mech('switch'); else G.sfx.ui('deny'); render(); }]);
    if (f.eq) opts.push(['📥 外す', () => { IV.unequip(P, f.eq); render(); }]);
    if (f.eq) opts.push(lockOpt(f.eq));
    if (IV.openCont && !isPawn() && !f.eq) opts.push([isMine(f.from) ? '📤 箱へ移す' : '📥 インベントリへ', () => quickMove(f)]);
    if (IV.stacks(it) && it.n > 1 && !f.eq) opts.push(['✂️ 半分に分ける', () => { const k = Math.floor(it.n / 2); if (!k) { G.sfx.ui('deny'); render(); return; } const part = IV.make(it.type, it.id, k); const s = IV.findSpot(f.from, part); if (!s) { G.sfx.ui('deny'); return; } it.n -= k; Object.assign(part, s); f.from.items.push(part); IV.changed(f.from); render(); }]);
    if (!f.eq) opts.push(['🔄 回転', () => { const nr = [1, 2, 3].map((q) => (it.rot + q) & 3).find((q) => IV.fitsAt(f.from, it, it.x, it.y, q, it)); if (nr !== undefined) { it.rot = nr; IV.changed(f.from); render(); } else G.sfx.ui('deny'); }]); // (the next turn it has room for where it lies)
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
  function npBox() {
    const L = IV.noPickList(); if (!L.length) { npOpen = false; return ''; }
    const rows = npOpen ? `<div class="iv-npl">${L.map(([t, id]) => { const d = IV.def({ type: t, id }); return `<div class="iv-npr" style="--rc:${R(d.rarity)}"><span class="iv-npi">${t === 'armor' ? G.armorIcon(d) : d.icon}</span><b>${U.esc(d.name)}</b><button data-npx="${U.esc(t + ':' + id)}" title="拾うようにする">外す</button></div>`; }).join('')}</div>` : '';
    return `<div class="iv-npbox strip"><button class="iv-npt${npOpen ? ' on' : ''}" data-npt="1"><b class="iv-npm">${NP_SVG}</b><em>${L.length}</em></button>${rows}</div>`;
  }
  function wireNp(s) {
    const t = s.querySelector('[data-npt]'); if (t) t.onclick = () => { if (isPC()) { pinList('np'); return; } npOpen = !npOpen; G.sfx.ui('click'); render(); };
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
    clearMarks(); pcLetGo(); drag = null; render();
  }
  // the names of the kinds starred, as many as stand in so many full letters, and how many more there are
  function starNames(L, room) {
    const N = L.map((id) => IV.starKinds().find((k) => k.id === id).name), wide = (n) => G.NUI.wide(N.slice(0, n).join('・')) + (n < N.length ? 4 : 0);
    let n = N.length; while (n > 1 && wide(n) > room) n--;
    return N.slice(0, n).join('・') + (n < N.length ? `・ほか${N.length - n}種` : '');
  }
  // the kinds of stat starred for the armour that goes on by itself: the button at the end of a phone's armour row (a PC: under the
  // floor, pcUnder) and its list, which stays open while kinds are being chosen. Its last line gives the class its own back (always
  // there, so that the list keeps its place)
  function starBtn() {
    if (UIV.viewOnly) return '';
    const L = IV.starKinds().filter((k) => IV.starred(k.id));
    return `<button class="iv-starb${L.length ? ' on' : ''}" title="自動装備で優先する能力">${STAR_SVG}<b>${L.length || ''}</b></button>`;
  }
  function starMenu(at) {
    if (UIV.viewOnly) return;
    closeMenu(); hideTip();
    const then = (fn) => () => { fn(); G.sfx.ui('click'); render(); starMenu(at); };
    popMenu([[`${G.Classes.of(G.player.cls).name}の優先する能力`, () => starMenu(at)]]
      .concat(IV.starKinds().map((k) => [`<span class="iv-str${IV.starred(k.id) ? ' on' : ''}">${STAR_SVG}${k.name}</span>`, then(() => IV.setStar(k.id, !IV.starred(k.id)))]))
      .concat([[`<span class="iv-sdf${IV.starOwn() ? '' : ' off'}">クラスのおすすめに戻す</span>`, IV.starOwn() ? then(IV.starReset) : () => starMenu(at)]]), at, 'stars');
    const head = menu && menu.firstChild; if (head) head.classList.add('iv-mh');
  }
  function popMenu(opts, e, cls) {
    if (menu) { menu.remove(); menu = null; }
    // (one menu element, its lines brought up to date in place each time it opens: G.ui.put)
    menu = menuEl || (menuEl = document.createElement('div')); menu.className = 'iv-menu' + (cls ? ' ' + cls : '');
    G.ui.put(menu, opts.map(([l], i) => `<div data-i="${i}">${l}</div>`).join(''));
    menu.style.left = e.clientX + 'px'; menu.style.top = e.clientY + 'px';
    root.appendChild(menu);
    if (G.SP) G.SP.menu(menu, e);
    { const r = menu.getBoundingClientRect(); if (r.bottom > innerHeight - 4) menu.style.top = Math.max(4, e.clientY - r.height) + 'px'; if (r.right > innerWidth - 4) menu.style.left = Math.max(4, innerWidth - r.width - 4) + 'px'; } // (kept on screen)
    menu.querySelectorAll('[data-i]').forEach((n) => n.onclick = () => { const o = opts[+n.dataset.i]; const keep = due; due = false; closeMenu(); o[1](); if (keep && shown) render(); });
  }

  // ---------------- the card's text (and the hover card where the card is folded away) ----------------
  // body: a phone's card already shows the name, rarity and kind in its head: only what follows
  UIV.describe = function (it, body) {
    const d = IV.def(it); if (!d) return '';
    if (it && it.type === 'gun') { // the same card as a gun in your hands
      return G.StatusUI.gunTip(gunOf(it)) + `<div class="ivt-v">ダブルクリック／武器枠へドラッグで装備　売値 ${U.fmt(IV.value(it))}🪙</div>`;
    }
    const rar = G.RARITY[d.rarity];
    let out = body ? '' : `<div class="ivt-h" style="color:${R(d.rarity)}">${it.type === 'armor' ? G.armorIcon(d) : d.icon} ${U.esc(d.name)}</div><div class="ivt-s">${rar ? rar.name : ''} · ${{ item: d.cat === 'grenade' ? '投擲物' : d.passive ? '所持品 · 常時発動' : d.kit ? (d.data.chisel ? '道具 · 武器へドラッグで使用' : `補修具 · ${d.data.arm ? (d.data.repair ? '防具か武器' : '武器') : '防具'}へドラッグで使用`) : '消耗品', armor: '防具', valuable: '金品 · 売却専用', att: 'アタッチメント', melee: `近接武器（${d.cat}）` }[it.type]}${it.n > 1 ? ` · ×${it.n}` : ''}</div>`;
    { const tg = G.Elem.itemTag(it), core = it.gun && it.gun.atts && it.gun.atts.core && G.ATT_BY_ID[it.gun.atts.core];
      if (tg) out += `<div class="ivt-r">${G.Elem.chip(tg)} <span style="color:var(--dim)">${core && !d.el ? `${core.icon} ${U.esc(core.name)}を装着中` : it.type === 'item' ? '当たった敵に付く' : it.type === 'att' && d.slot === 'core' ? '装着した武器の攻撃に付く' : it.type === 'att' ? '状態異常と一緒に付く' : '攻撃に付く'}</span></div>`; }
    if (it.type === 'armor') {
      const M = G.ARMOR_MAT_BY_ID[d.mat], S = G.ARMOR_SLOT_BY_ID[d.slot];
      if (!body && isRec(it)) out += REC_LINE;
      if (body) {
        const f = IV.durFrac(it);
        // (a phone's card is small: the durability stands with the other two, what it is made of beside its kind)
        out += `<div class="ivc-st ar"><div><label>防御力${IV.starred('def') ? STAR_SVG : ''}</label><b>${d.def}</b></div><div><label>重さ</label><b>${d.weight || '—'}</b></div><div><label>耐久</label><b style="color:${durCol(f)}">${Math.ceil(IV.durOf(it))}<small> / ${IV.durMax(it)}</small></b></div></div>`;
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
      if (d.kind === 'weapon' || d.kind === 'melee') out += G.armPoints(d).map((p) => `<div class="ivt-fx">${p.i} ${p.t}</div>`).join('');
    }
    if (it.type === 'melee' && G.Dur.wears(it)) { const n = G.weapons.durInfo(it); out += `<div class="ivt-r">🔧 <b style="color:${n.col}">${n.text}</b></div>`; }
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
  // (a phone in the PC's looks sets the same parts out itself: js/nuisp.js)
  if (G.SP) G.SP.kit({ pcKinds, pcSum, askOf, sellNum, sellW, BC, SV, BV, LAMP, TABS, KINDS, SLOT_ORDER, patch, setAttr, makeScreen, contFrame, wireAll, wireBar, wireNp, markSel, lamps, choose, selItem, slotW, noDrop, keyTag, isChest, wearOf, brokenOf, pcDur, elIcon, pcGrid, pcKit, pcSkills, pcSocket, pcMerc, pcLeft, pcWear, matTag, contRar, insets: inset, screens,
    get P() { return P; }, get GM() { return GM; }, get root() { return root; }, get top() { return top; }, get stp() { return stp; }, get foot() { return foot; }, get who() { return whoEl; }, get drag() { return drag; }, get tab() { return TAB; }, get kf() { return KF; }, get bg() { return bgRender; }, get ghosting() { return ghosting && !shown; },
    get sel() { return sel; }, set sel(v) { sel = v; }, get scr() { return scr; }, set scr(v) { scr = v; }, cells(a, b, c, u, as) { CS = a; PCS = b; CCS = c; SC = BC.u = u; LY = { u, as }; }, marks(on) { AC = on ? attCtx() : null; if (on) recNow = pcRecs(); } });
})();
