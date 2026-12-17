'use strict';
// The HUD's columns (css/hud.css). The corner pieces of index.html, and the boxes other parts make for themselves (the lines of what came
// in, the cards of new things, the team's cards and the chat), are put into two columns, left and right, each stacked in order and bounded
// top and bottom: nothing in them can lie over anything else. Built once (UI.init); the boxes made later are taken in as they appear
// (HL.adopt, from UI.update's slow round). HL.box: the room left between the columns and over the band at the bottom, for the marks that
// stick to the screen's edge (UI.markClamp).
(function () {
  const HL = (G.HudLay = {});
  const $ = (id) => document.getElementById(id);
  const mk = (id, cls) => { const d = document.createElement('div'); if (id) d.id = id; if (cls) d.className = cls; return d; };
  let L = null, R = null, lmid = null, rmid = null, footL = null;

  HL.init = function () {
    const hud = $('hud'); if (!hud || $('hud-L')) return;
    const band = mk('hud-band'); hud.insertBefore(band, hud.firstChild);
    L = mk('hud-L'); R = mk('hud-R');
    lmid = mk('hud-lmid'); rmid = mk('hud-rmid');
    footL = $('hud-bl');
    // (made here, before anything is put in them: haul.js and UI.itemCard find them by their names)
    const feed = $('loot-feed') || mk('loot-feed'), cards = $('item-cards') || mk('item-cards');
    lmid.append(feed, cards);
    L.append($('hud-tl'), lmid, mk(null, 'hud-spring'), footL);
    rmid.append($('feed'));
    R.append($('hud-tr'), rmid, mk(null, 'hud-spring'), $('hud-br'));
    hud.insertBefore(R, band.nextSibling); hud.insertBefore(L, band.nextSibling);
    // the columns' middles: told when they are full (their oldest end then fades out at the top)
    const ro = new ResizeObserver((ents) => {
      for (const en of ents) {
        const t = en.target;
        // (its height as drawn: a large screen draws the column with zoom, css/hud.css)
        if (t === footL) { document.documentElement.style.setProperty('--bl-h', Math.round(t.getBoundingClientRect().height) + 'px'); if (HL.onFoot) HL.onFoot(); continue; } // (a phone: a moved foot kept on the screen as it grows - mobile.js placePanels)
        if (t === L || t === R || t.id === 'hud-bc') continue;
        const cut = t.scrollHeight > t.clientHeight + 2;
        if (t._cut !== cut) { t._cut = cut; t.classList.toggle('cut', cut); }
      }
      HL.measure();
    });
    HL._ro = ro;
    // (the band's middle too: a second row of things carried makes it taller, and the room over it smaller)
    for (const t of [lmid, rmid, footL, L, R, $('hud-bc')]) if (t) ro.observe(t);
    // (the content of a middle changes without its own box changing size once it is full: its children are watched too)
    const mo = new MutationObserver(() => { for (const t of [lmid, rmid, HL._chat]) if (t) { const cut = t.scrollHeight > t.clientHeight + 2; if (t._cut !== cut) { t._cut = cut; t.classList.toggle('cut', cut); } } });
    HL._mo = mo;
    mo.observe(lmid, { childList: true, subtree: true }); mo.observe(rmid, { childList: true, subtree: true });
    window.addEventListener('resize', () => HL.measure());
    HL.adopt();
    HL.measure();
  };

  // boxes other parts make and ask a place for (HL.put): 'right' - the top of the right column's middle (a phone: under the top row of
  // buttons, ui.js UI.layoutCenter); 'left-foot' - over the left column's foot (its lines kept, the oldest fading at the top)
  HL.slots = [];
  HL.put = function (el, where) { if (el && !HL.slots.some((s) => s[0] === el)) HL.slots.push([el, where]); HL.adopt(); };
  HL.top = () => { const s = HL.slots.find((x) => x[1] === 'right'); return s ? s[0] : null; };
  // the boxes other parts make for themselves, into their places (each looked for by its name; cheap)
  HL.adopt = function () {
    if (!L) return;
    for (const [el, where] of HL.slots) {
      if (where === 'right' && el.parentNode !== rmid) rmid.insertBefore(el, rmid.firstChild);
      else if (where === 'left-foot' && el.parentNode !== L) { L.insertBefore(el, footL); HL._chat = el; HL._ro.observe(el); HL._mo.observe(el, { childList: true }); }
    }
    const lf = $('loot-feed'); if (lf && lf.parentNode !== lmid) lmid.insertBefore(lf, lmid.firstChild);
    const ic = $('item-cards'); if (ic && ic.parentNode !== lmid) lmid.appendChild(ic);
    // the guide's card (guidecard.js): on a phone, at the foot of the column's middle - there it keeps clear of the button beside the
    // column, and its own buttons can be pressed; on a PC it stands free over the HUD (its place: guidecard.js)
    const m = document.documentElement.classList.contains('m'), want = m ? lmid : $('hud');
    if (want && !(G.ui && G.ui.pressing && G.ui.pressing())) { const g = $('guide'); if (g && !g.classList.contains('gd-lent') && (g.parentNode !== want || (m && g.nextElementSibling))) want.appendChild(g); }
  };

  // the free room between the columns and above the band (read after the page's layout: the observer above, a resize)
  HL.box = { l: 0, t: 0, r: innerWidth, b: innerHeight };
  HL.measure = function () {
    if (!L) return;
    const W = innerWidth, H = innerHeight, m = document.documentElement.classList.contains('m');
    const lr = L.getBoundingClientRect(), rr = R.getBoundingClientRect();
    const bc = $('hud-bc'), br = bc ? bc.getBoundingClientRect() : null;
    const b = { l: Math.round(lr.right + 12), r: Math.round(rr.left - 12), t: m ? 40 : 52, b: Math.round((br && br.height ? br.top : H - 130) - 12) };
    if (m) {
      b.l = Math.round(Math.min(W * 0.4, lr.right + 10)); b.r = Math.round(W * 0.78);
      const u = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--u')) || 1;
      if (G.ui) G.ui._mu = u; // (a phone's unit: ui.js UI.layoutCenter)
      b.t = Math.round(56 * u); // (under the row of buttons at the top)
      // a phone's button lying over the left column between its top panel and its foot (the left fire button, where the player put
      // it): the column's middle and the chat start right of it (css/hud.css --m-lpad)
      const tl = $('hud-tl'), top = tl ? tl.getBoundingClientRect().bottom : lr.top, bot = footL ? footL.getBoundingClientRect().top : lr.bottom;
      let pad = 0, bTop = H;
      for (const e of document.querySelectorAll('#m-btns .mb')) {
        const r = e.getBoundingClientRect();
        if (!r.width || r.left > lr.left + lr.width * 0.5) continue;
        if (r.top > lr.top + 20) bTop = Math.min(bTop, r.top); // (the top panel's room ends over it: ui.js lcPlaceTl)
        if (r.bottom < top || r.top > bot) continue;
        pad = Math.max(pad, r.right - lr.left + 6);
      }
      HL.btnTop = Math.round(bTop);
      // (the marks keep right of what the left column really shows: its pieces may be wider than the column)
      let right = lr.right;
      for (const e of [tl, ...(lmid ? lmid.children : []), HL._chat]) if (e && e.isConnected) { const r = e.getBoundingClientRect(); if (r.width && r.height) right = Math.max(right, r.right); }
      b.l = Math.round(Math.min(W * 0.5, right + 10));
      // (over the phone's row of tiles at the bottom)
      let tTop = H; for (const e of document.querySelectorAll('#m-tiles .ab')) { const r = e.getBoundingClientRect(); if (r.width) tTop = Math.min(tTop, r.top); }
      b.b = Math.round(Math.min(b.b, tTop - 12));
      pad = Math.round(pad);
      // (set before the next frame, not here: from inside the observer it would resize what the observer watches - a loop warning)
      if (HL._pad !== pad) { HL._pad = pad; requestAnimationFrame(() => document.documentElement.style.setProperty('--m-lpad', HL._pad + 'px')); }
    }
    if (b.r - b.l < 160) { const c = W / 2; b.l = c - 80; b.r = c + 80; }
    HL.box = b;
  };
})();
