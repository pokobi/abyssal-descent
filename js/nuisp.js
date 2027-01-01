'use strict';
// A phone's menus in the looks of the PC's (css/bag.css, css/nui.css), set out again for a screen held sideways in two hands: each fits the
// screen whole, nothing scrolls. What does not fit goes on a next page (SP.pages) or is shown large for the one thing chosen (the card).
// What is done with a thing stays where it was (js/invui.js, js/nui.js ...): here is only where everything stands, in css pixels and inside
// the safe area (the notch, the home bar). The looks: css/nui_sp.css. ?sp=0 in the address: the older phone screens.
(function () {
  if (!window.G_MOBILE || /[?&]sp=0/.test(location.search)) return;
  const SP = (G.SP = {}), DOC = document.documentElement, U = G.U;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), fl = Math.floor, esc = (s) => U.esc(String(s == null ? '' : s));
  DOC.classList.add('sp');

  // ---------------- the safe area ----------------
  let probe = null;
  SP.safe = function () {
    if (!probe) { probe = document.createElement('div'); probe.style.cssText = 'position:fixed;left:0;top:0;width:0;height:0;visibility:hidden;pointer-events:none;padding:env(safe-area-inset-top,0px) env(safe-area-inset-right,0px) env(safe-area-inset-bottom,0px) env(safe-area-inset-left,0px)'; (document.body || DOC).appendChild(probe); }
    const c = getComputedStyle(probe), n = (k) => parseFloat(c[k]) || 0;
    return { l: n('paddingLeft'), r: n('paddingRight'), t: n('paddingTop'), b: n('paddingBottom') };
  };
  // (the edges of what may be pressed, for the css: --x0 --x1 --y0 --y1 are the margins, --W --H the screen as it is seen - a browser's own bar
  // is in 100vh. The menus are set out for 667 x 375 at the least, 643 x 360 of it within the margins: on less than that they are drawn smaller, --sz, and --z.. are the same six
  // for what is drawn so. Not while a word is typed: the keyboard takes half the height for that long)
  let sz = 1;
  SP.edges = function () {
    const s = SP.safe(), W = innerWidth, H = innerHeight, at = document.activeElement, typing = at && /^(INPUT|TEXTAREA)$/.test(at.tagName) && !/range|checkbox/.test(at.type);
    if (!typing && W > H) { sz = clamp(Math.min((W - Math.max(s.l, 12) - Math.max(s.r, 12)) / 643, (H - Math.max(s.t, 4) - Math.max(s.b, 8)) / 360), 0.8, 1); if (sz > 0.985) sz = 1; }
    const m = (k) => ({ x0: Math.max(s.l / k, 12), x1: Math.max(s.r / k, 12), y0: Math.max(s.t / k, 4), y1: Math.max(s.b / k, 8), W: W / k, H: H / k }), e = m(1), z = m(sz);
    const put = (k, v) => { if (DOC.style.getPropertyValue(k) !== v) DOC.style.setProperty(k, v); };
    for (const k in e) { put('--' + k, +e[k].toFixed(2) + 'px'); put('--z' + k, +z[k].toFixed(2) + 'px'); }
    put('--sz', sz.toFixed(4)); DOC.classList.toggle('sp-sz', sz < 1);
    return e;
  };
  window.addEventListener('resize', () => SP.edges());
  if (document.body) SP.edges(); else document.addEventListener('DOMContentLoaded', () => SP.edges());

  // the older rules of a phone's bag (style.css, mobile.css: marked html.m) are taken out of the page: they were made for another markup
  // (they go from the files themselves with the older screens)
  let clean = false;
  function sweep() {
    if (clean) return; clean = true;
    const cut = (t) => { const o = []; let d = 0, s = ''; for (const c of t) { if (c === '(' || c === '[') d++; if (c === ')' || c === ']') d--; if (c === ',' && !d) { o.push(s); s = ''; } else s += c; } o.push(s); return o; };
    const old = (s) => /html\.m(?![\w-])/.test(s) && /#inv-ui|\.iv-|\.ivc|\.ivt/.test(s);
    const walk = (box) => {
      for (let i = box.cssRules.length - 1; i >= 0; i--) {
        const r = box.cssRules[i];
        if (r.selectorText !== undefined) { if (/#iv-st(?![\w-])/.test(r.selectorText)) r.selectorText = r.selectorText.replace(/#iv-st(?![\w-])/g, '#iv-none'); if (!old(r.selectorText)) continue; const keep = cut(r.selectorText).filter((p) => !old(p)); if (keep.length) r.selectorText = keep.join(','); else box.deleteRule(i); } else if (r.cssRules) walk(r);
      }
    };
    for (const s of document.styleSheets) if (/\/css\/(style|mobile|skin|hud|meta)\.css/.test(s.href || '')) try { walk(s); } catch (e) { console.warn('nuisp: rules', s.href, e); }
  }

  // ---------------- pages: what is longer than its place goes on beside it ----------------
  // <div class="sp-pg" data-pg="name" data-n="columns" data-key="what it is"><div class="sp-fl">...</div></div> and, anywhere,
  // <div class="sp-dots" data-for="name"></div>. (data-nb: the columns where the words are large, SP.type.) Turned by a flick, a tap on its words or on the dots, or an arrow. Another key starts at the first
  const PG = {};
  const pageOf = (el) => PG[el.dataset.pg] || (PG[el.dataset.pg] = { i: 0, n: 1, key: null });
  SP.wrap = (name, html, key, n, cls) => `<div class="sp-pg${cls ? ' ' + cls : ''}" data-pg="${name}" data-n="${n || 1}" data-key="${esc(key || '')}"><div class="sp-fl">${html}</div></div>`;
  SP.dots = (name, big) => `<div class="sp-dots${big ? ' big' : ''}" data-for="${name}"></div>`;
  function turn(el, st, fast) { const f = el.firstElementChild, g = +el.dataset.g || 20; f.style.transition = fast ? 'none' : ''; f.style.transform = st.i ? `translateX(${-(el.clientWidth + g) * st.i}px)` : 'none'; }
  function dots(root, name) {
    const st = PG[name], m = st.n > 1;
    for (const d of root.querySelectorAll(`.sp-dots[data-for="${name}"]`)) {
      const big = d.classList.contains('big'), arr = (k, t, off) => (big ? `<button class="sp-ar" data-sp="pg" data-pgn="${name}" data-d="${k}"${off ? ' disabled' : ''} aria-label="${t}"><svg viewBox="0 0 24 24"><path d="${k < 0 ? 'M15 4l-8 8 8 8' : 'M9 4l8 8-8 8'}" fill="none" stroke="currentColor" stroke-width="2.4"/></svg></button>` : '');
      const h = m ? `${arr(-1, '前へ', st.i <= 0)}<span class="sp-dl">${st.n > 8 ? `<b>${st.i + 1}<small> / ${st.n}</small></b>` : Array.from({ length: st.n }, (_, i) => `<u${i === st.i ? ' class="on"' : ''}></u>`).join('')}</span>${arr(1, '次へ', st.i >= st.n - 1)}` : '';
      if (d._d !== h || (h && !d.firstChild)) { d.innerHTML = h; d._d = h; } d.classList.toggle('one', !m);
    }
  }
  // (.sp-fit: as high as what is in it, up to what its box - one of a set height - has left beside the others in it)
  function fit(el, f) {
    let b = el.parentElement, k = 0; while (b && getComputedStyle(b).position !== 'absolute') { k++; b = b.parentElement; } if (!b || k > 3) return;
    f.style.height = 'auto'; f.style.columnFill = 'balance'; const want = Math.ceil(f.offsetHeight); f.style.columnFill = ''; el.style.height = '0px';
    let used = 0; for (const c of b.children) { const s = getComputedStyle(c); if (s.position !== 'absolute' && s.display !== 'none') used += c.offsetHeight + (parseFloat(s.marginTop) || 0) + (parseFloat(s.marginBottom) || 0); }
    el.style.height = Math.min(want + 1, Math.max(60, b.clientHeight - used)) + 'px';
  }
  // (one whose place comes to its size later - shown, or beside something made after it - is laid out again then)
  // Before the next frame, not from inside the observer: what is laid out there changes sizes it watches, and the browser calls that an error
  const LS = new Set(); let lateF = 0;
  const again = () => { lateF = 0; const s = new Set(); for (const e of LS) if (e.isConnected && e.clientWidth && e._wh !== e.clientWidth + 'x' + e.clientHeight) s.add(e.closest('.nu-page, #inv-ui') || e.parentElement); LS.clear(); for (const r of s) { if (r.matches('.nu-page')) SP.nu(); else SP.pages(r); } };
  const late = window.ResizeObserver ? new ResizeObserver((l) => { for (const { target: e } of l) if (e.isConnected && e.clientWidth && e._wh !== e.clientWidth + 'x' + e.clientHeight) LS.add(e); if (LS.size && !lateF) lateF = requestAnimationFrame(again); }) : null;
  SP.pages = function (root) {
    for (const el of root.querySelectorAll('.sp-pg')) {
      if (late && !el._ro) { el._ro = 1; late.observe(el); }
      const f = el.firstElementChild, w = el.clientWidth, h = el.clientHeight || el.classList.contains('sp-fit'), n = +((document.documentElement.classList.contains('sp-big') && el.dataset.nb) || el.dataset.n) || 1, g = +el.dataset.g || 20, st = pageOf(el); if (!f || !w || !h) continue;
      f.style.width = w + 'px'; f.style.columnWidth = ((w - g * (n - 1)) / n - 0.02).toFixed(2) + 'px'; f.style.columnGap = g + 'px';
      if (el.classList.contains('sp-fit')) fit(el, f);
      f.style.height = el.clientHeight + 'px';
      if (st.key !== el.dataset.key) { st.key = el.dataset.key; st.i = 0; }
      st.n = Math.max(1, Math.ceil((f.scrollWidth + g - 2) / (w + g))); st.i = Math.min(st.i, st.n - 1);
      turn(el, st, true); dots(root, el.dataset.pg); hook(el); el._wh = el.clientWidth + 'x' + el.clientHeight;
    }
  };
  SP.go = function (name, d, root) {
    const st = PG[name], box = root || document, el = box.querySelector(`.sp-pg[data-pg="${name}"]`); if (!st || !el || st.n < 2) return false;
    const i = clamp(st.i + d, 0, st.n - 1); if (i !== st.i) { st.i = i; G.sfx.ui('click'); } turn(el, st); dots(box, name); return true;
  };
  function hook(el) {
    if (el._pg) return; el._pg = 1; let h = null;
    el.addEventListener('pointerdown', (e) => { if (!e.target.closest('.iv-it, input') || e.target.closest('.sp-pgi')) h = { id: e.pointerId, x: e.clientX, y: e.clientY, go: false }; });
    const move = (e) => {
      if (!h || e.pointerId !== h.id) return; const dx = e.clientX - h.x, dy = e.clientY - h.y, st = pageOf(el);
      if (!h.go) { if (Math.abs(dx) < 12 || Math.abs(dx) < Math.abs(dy) || st.n < 2) return; h.go = true; }
      const f = el.firstElementChild, g = +el.dataset.g || 20, edge = (st.i === 0 && dx > 0) || (st.i === st.n - 1 && dx < 0); f.style.transition = 'none'; f.style.transform = `translateX(${-(el.clientWidth + g) * st.i + dx * (edge ? 0.25 : 1)}px)`;
    };
    const end = (e) => {
      if (!h || e.pointerId !== h.id) return; const q = h, dx = e.clientX - q.x; h = null; if (!q.go) return;
      el._sw = performance.now(); if (e.type === 'pointercancel' || Math.abs(dx) < 36 || !SP.go(el.dataset.pg, dx < 0 ? 1 : -1, el.closest('#inv-ui, #screens') || document)) turn(el, pageOf(el));
    };
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', end); window.addEventListener('pointercancel', end);
    // (a flick is no press on what lies under it)
    el.addEventListener('click', (e) => { if (el._sw && performance.now() - el._sw < 350) { e.stopPropagation(); e.preventDefault(); } }, true);
  }
  document.addEventListener('click', (e) => {
    const b = e.target.closest && e.target.closest('[data-sp="pg"]'); if (!b) return;
    SP.go(b.dataset.pgn, +b.dataset.d, b.closest('#inv-ui, #screens') || document);
  });

  // ================ the bag ================
  let K = null, LY = null;
  SP.kit = (k) => { K = k; };
  const X = '<svg viewBox="0 0 24 24"><path d="M5 5l14 14M19 5L5 19" fill="none" stroke="currentColor" stroke-width="2.2"/></svg>';
  const put = (el, x, y, w, h) => { const s = `left:${Math.round(x)}px;top:${Math.round(y)}px;${w == null ? '' : `width:${Math.round(w)}px;`}${h == null ? '' : `height:${Math.round(h)}px`}`; if (el._at !== s) { el.style.cssText = s; el._at = s; } };

  // The sizes. A cell of the bag is as large as its shape (js/inventory.js: 14 x 6 to 20 x 5) lets it be. 'one': the body, the armour and the
  // weapons at the left, the bag with the pockets and the skills under it at the right; 'wide': a long bag across the screen, all the rest
  // in two rows under it; 'loot': what is searched, the bag, the armour and the weapons under it
  function layout(C, B) {
    const W = innerWidth, H = innerHeight, e = SP.edges(), x0 = e.x0, x1 = W - e.x1, y0 = e.y0, y1 = H - e.y1, w = x1 - x0, by = y0 + 46, R = B.rows, N = B.cols, n = IVspec();
    const o = { W, H, x0, x1, y0, y1, w, by, AS: 44, C, N, R };
    if (C && C.kind === 'pawn') return saleLay(o, C);
    if (C) {
      for (o.cs = 44; o.cs > 22; o.cs--) if (N * o.cs + 20 + Math.max(C.cols * o.cs, 176) <= w && (R + 1) * o.cs + 74 <= y1 - by) break;
      const cs = o.cs; o.mode = 'loot'; o.bx = x0; o.lw = w - N * cs - 20; o.ccs = Math.min(44, fl(o.lw / C.cols), C.rows * cs > y1 - by ? cs : 44); const ch = y1 - by - 46; o.ccs = Math.max(cs, Math.min(o.ccs, fl(ch / C.rows)));
      { const r = o.lw; o.lw = clamp(C.cols * o.ccs, 176, r); o.cx = x1 - r + (r - o.lw) / 2; } // (the bag at the left, what is searched at the right as on a PC, its name no wider than it)
      o.rows = C.rows > fl(ch / o.ccs) ? fl((ch - 46) / o.ccs) : 0; o.pcs = Math.max(cs, Math.min(40, fl((N * cs - 86) / n), y1 - by - R * cs - 6 - 6 - 62)); o.wy = y1 - 62 - Math.max(0, y1 - 62 - (by + R * cs + 12 + o.pcs)) * 0.4;
      // (30px a cell at the least: where the two do not come to that beside each other, the bag goes across and the box under it)
      const vr = Math.min(5, C.rows), c4 = Math.min(44, fl(w / N), fl((y1 - by - 8 - Math.max(22, 150 - vr * 30)) / (R + vr)));
      o.st = c4 > cs && (cs < 30 || c4 > cs + 2) ? 1 : 0;
      if (o.st) {
        o.cs = o.ccs = c4; o.bx = x0 + fl((w - N * c4) / 2); o.y2 = by + R * c4 + 8; o.ex = C.cols * c4 + 14; o.rows = C.rows > vr ? fl((y1 - o.y2 - 22) / c4) : 0; o.lw = w - o.ex - (o.rows ? 160 : 0);
        const rw = w - o.ex; o.bare = fl((rw - 86) / n) < 28; o.pcs = Math.min(38, fl((rw - (o.bare ? 24 : 86)) / n)); o.py = Math.max(o.y2 + 48, o.y2 + 48 + (y1 - 62 - o.y2 - 48 - o.pcs) / 2 - 4); o.wy = y1 - 62;
      }
      return o;
    }
    const lw = clamp(w * 0.31, 196, 270);
    const c1 = fl(Math.min((w - lw - 10) / N, (y1 - by - 66) / (R + 1))), c3 = fl(Math.min(w / N, (y1 - by - 82) / (R + 1)));
    o.cs = c1; o.mode = 'one'; if (N > 15 && c3 > o.cs) { o.cs = c3; o.mode = 'wide'; }
    const cs = (o.pcs = o.cs), bw = N * cs, bh = R * cs;
    if (o.mode === 'one') { o.bx = x1 - bw; o.lw = o.bx - 10 - x0; o.ph = y1 - 62 - by - 8; o.AS = clamp(fl((o.ph - 12) / 5), 32, 44); o.ag = clamp((o.ph - 5 * o.AS) / 4, 3, 8); }
    else { o.bx = x0 + fl((w - bw) / 2); o.AS = Math.min(44, fl((w - n * 28 - 92) / 5)); o.pcs = Math.min(cs, fl((w - 5 * o.AS - 32 - 92) / n)); }
    o.bh = bh; return o;
  }
  // (the buyer's counter, js/pawn.js: the bag, the pockets, the skills, the armour and the weapons at the left - all of it can be laid down -,
  // the table at the right with what lies on it and what that brings. A long bag goes across, the table under its right end)
  function saleLay(o, C) {
    const { N, R, w, by, y1, x0, x1 } = o, n = IVspec(), h = y1 - by, tc = C.cols; o.mode = 'loot'; o.pawn = 1; o.sk = 34; o.AS = 36;
    for (o.cs = 44; o.cs > 17; o.cs--) if (N * o.cs + 20 + Math.max(tc * Math.min(o.cs, 27), 176) <= w && (R + 1) * o.cs + o.sk + 82 <= h) break;
    const wd = Math.min(32, fl(w / N), fl((h - 186) / R));
    if (o.cs < 27 && wd > o.cs + 2) {
      o.st = 1; o.cs = wd; o.bx = x0 + fl((w - N * wd) / 2); o.y2 = by + R * wd + 8; const r = y1 - o.y2; o.ccs = Math.min(wd, fl((r - 38) / 5)); o.tw = tc * o.ccs; o.ex = o.tw + 16; o.lw = o.tw;
      o.pcs = Math.min(o.cs, fl((w - o.ex - 86) / n), 28); o.sk = Math.min(34, r - 46 - o.pcs - 54 - 14); o.wh = 54; o.py = o.y2 + 46; o.ky = o.py + o.pcs + 6; o.wy = y1 - o.wh;
    } else {
      o.bx = x0; o.st = 0; const r = w - N * o.cs - 20; o.ccs = Math.min(40, fl(r / tc), fl((h - 46 - 50) / 5)); o.lw = clamp(tc * o.ccs, 176, r); o.cx = x1 - r + (r - o.lw) / 2; o.pcs = Math.min(38, fl((N * o.cs - 86) / n));
      const sp = h - R * o.cs - o.pcs - o.sk - 62; o.py = by + R * o.cs + Math.max(6, sp * 0.26); o.wh = 62; o.wy = y1 - 62; o.ky = o.py + o.pcs + (o.wy - o.py - o.pcs - o.sk) / 2;
    }
    if (((o.st ? w - o.ex : N * o.cs) - 5 * o.AS - 46) / 3 < 44) { o.AS = 32; o.tight = 1; } // (room for what the weapons bring, beside the armour)
    const pr = C.rows > 5 ? fl((o.st ? 5 * o.ccs : h - 46 - 50) / o.ccs) : 0; o.rows = pr && C.rows > pr ? pr : 0; return o;
  }
  const IVspec = () => G.Inv.SPEC.reduce((s, S) => s + K.P.spec[S.id].cols, 0);

  const pocket = (S, cs) => {
    const c = K.P.spec[S.id], g = S.id === 'h' ? `<div style="position:relative;width:${c.cols * cs}px">${K.pcGrid(Object.assign({}, c, { mask: null }), 'spec:h', cs)}${K.pcKit()}</div>` : K.pcGrid(c, 'spec:' + S.id, cs);
    return `<div class="iv-spec" data-spec="${S.id}">${LY.bare ? '' : `<i class="sp-si" title="${S.name}">${K.BC.icon(S.icon, 'm')}</i>`}${g}</div>`;
  };
  function armour(cs) {
    const IV = G.Inv, P = K.P, BC = K.BC;
    return K.SLOT_ORDER.map((k) => {
      const S = G.ARMOR_SLOT_BY_ID[k], it = P.equip[k], d = it && IV.def(it);
      if (!it) return `<div class="iv-eq ${k}" data-eq="${k}"><i class="ib-f1"></i><span class="iv-ghosticon">${BC.icon(S.icon, 'm')}</span></div>`;
      return `<div class="iv-eq ${k} on" data-eq="${k}"${it.broken ? '' : ` data-mat="${d.mat}"`}><i class="ib-f1"></i><div class="iv-it ib-it ${BC.rar(d.rarity)} t-armor${it.broken ? ' iv-broken' : ''}" data-uid="${it.uid}" data-where="eq:${k}" style="left:0;top:0;width:${cs - 3}px;height:${cs - 3}px">${K.LAMP}<i class="ib-ic" style="inset:4px 5px 5px">${BC.icon(d.icon)}</i><span class="iv-tr">${LY.pawn ? K.sellNum(IV.value(it), cs - 3) : d.def}</span><span class="iv-nm">${esc(d.name)}</span>${K.pcDur(it)}${it.broken ? '<b class="iv-brk">破損</b>' : ''}</div>${K.matTag(d.mat)}${IV.locked(P, k) ? `<i class="sp-lk">${K.SV.lock}</i>` : ''}</div>`;
    }).join('');
  }
  const SEG = window.Intl && Intl.Segmenter ? new Intl.Segmenter('ja', { granularity: 'word' }) : null, SOFT = new Map();
  // (a piece under three letters stays with the one before it: レンジャー is one word to a reader, whatever a dictionary says)
  const pieces = (t) => { const o = []; for (const q of SEG ? SEG.segment(t) : [{ segment: t }]) { const s = q.segment, k = o.length - 1; if (k >= 0 && (s.length < 3 || o[k].length < 3)) o[k] += s; else o.push(s); } return o; };
  const words = (t) => { let l = SOFT.get(t); if (!l) SOFT.set(t, (l = t.split(' ').map(pieces))); return l; };
  // a weapon: its picture, its name and DPS, a mark for each of its nine places (the places themselves are in its card)
  function weapons(w0, h0, two) {
    const W = G.weapons, guns = W.gunSlots(), P = K.P, b = K.BV(), BC = K.BC;
    const name = (d, el) => {
      const m = w0 - (el ? 16 : 0), n = wide(d.name, 12.1);
      if (n > m && two) return '<b>' + words(d.name).map((ps) => { const s = ps.reduce((a, b) => (wide(b, 12.1) > wide(a, 12.1) ? b : a)), v = wide(s, 12.1), t = ps.map(esc).join('<wbr>'); if (v <= m - 1) return t; const k = Math.max(-1, (m - 1 - v) / s.length), q = clamp((m - 1) / (v + k * s.length), 0.72, 1); return `<span class="wl" style="letter-spacing:${k.toFixed(2)}px${q < 0.995 ? `;width:${(m / q).toFixed(1)}px;transform:scaleX(${q.toFixed(3)})` : ''}">${t}</span>`; }).join(' ');
      return (n <= m ? '<b>' : `<b class="sq" style="--w:${m.toFixed(0)}px;--r:${Math.max(0.7, m / n).toFixed(3)}">`) + esc(d.name);
    };
    const slot = (i, w, melee) => {
      const attr = melee ? 'data-melee="1"' : `data-wslot="${i}"`, now = melee ? P.meleeMode : w === P.weapon && !P.meleeMode;
      if (!w) return `<div class="iv-wbox empty" ${attr}>${K.LAMP}<i class="ib-line"></i><span class="wnm"><b>空き</b></span></div>`;
      const d = w.def, bare = melee && d.id === (G.BARE_MELEE || 'fists'), pic = bare ? '' : (b && b.gunHTML({ kind: melee ? 'melee' : 'gun', id: d.id, atts: w.atts, rar: d.rarity, view: 'side', ax: 0, ay: 1, w: w0 - (melee ? 34 : 26), h: h0 - (two ? 31 : 17) })) || `<i class="ib-ic">${BC.icon(d.icon)}</i>`;
      const sl = G.attSlots(w), k = melee ? 'm' : i;
      return `<div class="iv-wbox ${BC.rar(d.rarity)}${melee ? ' mel' : ''}${now ? ' ib-now' : ''}" ${attr}>${K.LAMP}<i class="ib-line"></i><div class="ib-wart">${pic}</div><span class="wnm${two ? ' w2' : ''}">${w0 < 50 ? '<b>' : name(d, K.elIcon(w))}</b>${K.elIcon(w)}</span><span class="wdps${LY.pawn ? ' ib-pr' : ''}">${LY.pawn ? (bare ? '' : `${w0 < 44 ? '' : `<i class="ib-coin">${BC.icon('🪙')}</i>`}<b>${U.fmt(K.sellW(w))}</b>`) : `<b>${Math.round(melee ? W.meleeDps(w) : W.gunDps(w))}</b>`}</span>${K.pcDur(w, 'ib-wdur')}${(K.wearOf(w) == null ? 1 : K.wearOf(w)) < 0.995 ? K.pcWear(w) : ''}${K.brokenOf(w) ? '<b class="iv-brk">破損</b>' : ''}<span class="sp-pips">${sl.map((s) => `<i class="iv-as${w.atts && w.atts[s] && G.ATT_BY_ID[w.atts[s]] ? ' on' : ''}" data-as="${k}:${s}"></i>`).join('')}</span></div>`;
    };
    return slot(0, guns[0]) + slot(1, guns[1]) + slot(2, P.melee, true);
  }
  // (a name longer than its place is drawn narrower, down to 70%; where there is height for it, over two lines instead)
  const wide = (t, full) => { let n = 0; for (const c of t) n += c.charCodeAt(0) > 255 ? full : 6.6; return n; };
  // (at the buyer's: the picture with its price, the name beside it)
  const saleSkills = (w) => K.pcSkills().replace(/<span class="snm">([^<]*)/g, (m, t) => {
    if (w < 32) return '<span class="snm">'; // (no room for a word: its picture and its price)
    let a = [t]; const f = (l) => Math.max(...l.map((q) => wide(q, 12.1)));
    if (f(a) > w) { const p = words(t).flat(); let b = null; for (let k = 1; k < p.length; k++) { const x = [p.slice(0, k).join(''), p.slice(k).join('')]; if (!b || f(x) < f(b)) b = x; } a = b || (/^[\u4e00-\u9fff]{4}$/.test(t) ? [t.slice(0, 2), t.slice(2)] : a); }
    const r = clamp(w / f(a), 0.6, 1); return `<span class="snm${a.length > 1 ? ' ln2' : ''}"${r < 1 ? ` style="--r:${r.toFixed(3)}"` : ''}>${a.join('<br>')}`;
  });
  const skills = (w, two) => K.pcSkills().replace(/<span class="snm">([^<]*)/g, (m, t) => (wide(t, 12.1) <= w ? m : two ? `<span class="snm l2"${((b) => (b > w ? ` style="--ls:-.6px;--r:${clamp(w / (b - 3), 0.8, 1).toFixed(3)}"` : ''))(Math.max(...words(t).flat().map((q) => wide(q, 12.1))))}>${words(t).map((q) => q.join('<wbr>')).join(' ')}` : `<span class="snm" style="--ls:-.7px;--r:${clamp(w / wide(t, 11.5), 0.65, 1).toFixed(3)}">${t}`));
  // (a canvas made another size is wiped by that: it is drawn anew)
  const redraw = (box) => { for (const c of box.querySelectorAll('canvas.bv-gun')) { const s = c.width + 'x' + c.height; if (c._sz !== s) { if (c._sz) c._bv = null; c._sz = s; } } };
  const hall = () => K.noDrop();
  function topBar(o) {
    if (o.pawn) return `<b class="sp-pt">買取屋</b><div class="sp-pk"><small>まとめて置く</small>${K.pcKinds()}</div><span class="sp-ch sp-pc"><b><i class="ib-coin">${K.BC.icon('🪙')}</i>${U.fmt((K.GM.run && K.GM.run.coins) || 0)}</b></span><button class="iv-sort sp-ib t" id="iv-sort" aria-label="整理"><i>${K.SV.sort}</i><u>整理</u></button><button class="iv-x" id="iv-x" aria-label="閉じる">${X}</button>`;
    const V = G.InvUI.viewOnly, P = K.P, IV = G.Inv, np = V ? 0 : IV.noPickList().length, L = IV.starKinds().filter((k) => IV.starred(k.id)), inv = K.tab === 'inv';
    const worth = P.bag.items.filter((q) => q.type === 'valuable').reduce((s, q) => s + IV.value(q) * (q.n || 1), 0);
    return `<div class="iv-tabs" role="tablist">${K.TABS.map(([k, n]) => `<button class="${k === K.tab ? 'on' : ''}" data-tab="${k}">${K.LAMP}${n}${k === 'boon' ? `<b>${P.buffs.size}</b>` : ''}</button>`).join('')}</div>`
      + `<div class="sp-tools">${inv ? `<div class="iv-kf" role="tablist">${K.KINDS.map(([k, n]) => `<button class="${k === K.kf ? 'on' : ''}" data-kf="${k}">${K.LAMP}${n}${k === 'val' && worth ? `<b>${U.fmt(worth)}</b>` : ''}</button>`).join('')}</div>` : ''}`
      + (V ? '' : inv ? `${np ? `<button class="iv-npt sp-ib" data-npt="1" aria-label="拾わないアイテム"><i>${K.SV.no}</i><em>${np}</em></button>` : ''}<button class="iv-starb sp-ib${L.length ? ' on' : ''}" aria-label="自動装備で優先する能力"><i>${K.SV.star}</i>${L.length ? `<em>${L.length}</em>` : ''}</button><button class="iv-sort sp-ib t" id="iv-sort"><i>${K.SV.sort}</i>整理</button>` : '')
      + `</div>${V ? '<button class="iv-x sp-back" id="iv-x">↩ 選択画面に戻る</button>' : `<button class="iv-x" id="iv-x" aria-label="閉じる">${X}</button>`}`;
  }
  // what one carries at a glance
  function facts() {
    // (the sets of armour: how many of each, their words being in the armour's card and among the numbers)
    const sets = (G.ArmorSet ? G.ArmorSet.held(K.P.equip, 1, 2) : []).map((s) => { const M = G.ARMOR_MAT_BY_ID[s.mat]; return `<span class="sp-st${s.n > 3 ? ' two four' : s.n > 1 ? ' two' : ''}" style="--mc:${M.col}"><u class="nu-set-d"></u>${esc(M.name)}<span class="nu-pips">${[1, 2, 3, 4].map((i) => `<u class="nu-pip${i <= s.n ? ' on' : ''}"></u>`).join('')}</span></span>`; }).join('');
    const P = K.P, st = P.stats, hp = G.ui.hpN, c = (l, v, cls) => `<span class="sp-ch${cls ? ' ' + cls : ''}">${l ? `<label>${l}</label>` : ''}<b>${v}</b></span>`;
    return c('HP', `${hp(P.hp)}<small>/${hp(st.maxHp)}</small>`) + (P.os > 0.5 ? c('オーバーシールド', '+' + hp(P.os), 'os') : '') + c('防御力', Math.round(st.defense || 0)) + c('重さ', (st.weight || 0).toFixed(1)) + (hall() ? '<span class="sp-ch"><b class="jp">降下口</b></span>' : c('', `<i class="ib-coin">${K.BC.icon('🪙')}</i>${U.fmt((K.GM.run && K.GM.run.coins) || 0)}`)) + K.pcMerc() + (sets ? `<span class="sp-sets">${sets}</span>` : '');
  }
  function contHead(C) {
    if (LY.pawn) return `<b class="sp-cn">${C.items.length ? `<small>${C.items.length}</small>点` : ''}</b><button class="iv-all" data-pw="back"${C.items.length ? '' : ' disabled'}>全て戻す</button>`;
    const IV = G.Inv, nm = C.kind === 'corpse' ? C.name + 'の亡骸' : C.name, chest = K.isChest(), none = !C.items.some((it) => !(chest && IV.noPick(it)));
    const n = wide(nm, 15), m = (LY.st ? LY.ex - 14 : LY.lw - 96) - (C.items.length ? 24 : 0), r = clamp(m / n, 0.7, 1);
    return `<b class="sp-cn">${r < 1 ? `<span style="--r:${r.toFixed(3)};--m:${(n * (1 - r)).toFixed(0)}">${esc(nm)}</span>` : esc(nm)}${C.items.length ? `<small>${C.items.length}</small>` : ''}</b>${G.InvUI.viewOnly ? '' : `<button class="iv-all" id="iv-all"${none ? ' disabled' : ''}>全て取る</button>`}`;
  }

  // (the numbers first: on the PC they stand beside the way walked)
  function tabHTML(tab) {
    const h = G.StatusUI.tabHTML(tab); if (tab !== 'stat') return h;
    const t = document.createElement('template'); t.innerHTML = h; const c = t.content.querySelectorAll('.scols > .col'), f = t.content.querySelector('.iv-stfacts'); if (c.length > 1) { c[0].before(c[1]); if (f) c[1].prepend(f); } return t.innerHTML;
  }
  const hue = (c, cr) => { if (c.cont._cr === cr) return; for (const q of [c.cont, c.conth]) { if (c.cont._cr) q.classList.remove(c.cont._cr); q.classList.add(cr); } c.cont._cr = cr; };
  SP.bag = function () {
    sweep(); hookRoot();
    const IV = G.Inv, P = K.P, root = K.root, C = IV.openCont, loot = !!C, o = (LY = layout(C, P.bag)), b = K.BV(), UIV = G.InvUI, cs = o.cs, V = UIV.viewOnly;
    K.cells(cs, o.pcs, o.ccs || cs, 0.75, o.AS);
    const s0 = K.sel; if (s0 && s0.where.startsWith('ask') && !(o.pawn && K.askOf(s0.where))) K.sel = null;
    if (s0 && ((/^(bag|cont|spec:|eq:)/.test(s0.where) && !K.selItem(s0)) || (s0.where === 'np' && !IV.noPickList().length) || (s0.where.startsWith('w:') && !K.slotW(s0.where.slice(2))) || (s0.where.startsWith('as:') && !K.slotW(s0.where.split(':')[1])))) K.sel = null;
    if (!K.bg) {
      const B = document.body; if (B.style.getPropertyValue('--s') !== '1.000') B.style.setProperty('--s', '1.000');
      B.classList.add(K.ghosting ? 'inv-ghost' : 'inv-open'); B.classList.toggle('inv-loot', loot); B.classList.toggle('inv-view', V);
    }
    const fig = o.mode === 'one' ? (o.ph + 2) / 872 : 0;
    const VA = { '--u': (cs / 64).toFixed(4) + 'px', '--ox': '0px', '--oy': '0px', '--cs': cs + 'px', '--pcs': o.pcs + 'px', '--ccs': (o.ccs || cs) + 'px', '--as': o.AS + 'px', '--ag': (o.ag || 8).toFixed(1) + 'px', '--up': '0', '--lx': (o.x0 + (o.lw || 0)) + 'px', '--by': o.by + 'px', '--ex': (o.ex || 0) + 'px' };
    for (const k in VA) if (root.style.getPropertyValue(k) !== VA[k]) root.style.setProperty(k, VA[k]);
    K.setAttr(root, 'data-tab', K.tab); K.setAttr(root, 'data-mode', o.mode); K.setAttr(root, 'data-st', o.st ? '1' : '0'); root.classList.toggle('ib-loot', loot); root.classList.toggle('ib-pawn', !!o.pawn); root.classList.toggle('ib-view', V);
    K.marks(true);
    let s;
    try {
      for (const b of K.top.querySelectorAll('button')) b.onclick = null; K.patch(K.top, topBar(o)); K.patch(K.foot, '');
      const key = loot ? 'loot' : 'tab', all = K.screens; s = all[key] || (all[key] = K.makeScreen(loot, false)); const c = s._sec; if (c.conth) for (const b of c.conth.querySelectorAll('button')) b.onclick = null;
      if (K.scr !== s) { if (K.scr) K.scr.remove(); root.insertBefore(s, K.top.nextSibling); K.scr = s; }
      K.setAttr(s, 'data-kf', K.kf);
      K.patch(c.bag, K.pcGrid(P.bag, 'bag', cs)); put(c.bag, o.bx, o.by);
      K.patch(c.specs, IV.SPEC.map((S) => pocket(S, o.pcs)).join(''));
      const py = o.by + o.R * cs + 6, bw = o.N * cs;
      if (o.pawn) {
        const xr = o.st ? o.x1 - o.ex : o.bx + bw, lw = xr - o.x0, aw = 5 * o.AS + 24, box = c.cont.parentNode; c.arm.classList.toggle('tight', !!o.tight); c.bag.classList.toggle('nomt', cs < 32); c.cont.classList.toggle('nomt', o.ccs < 32); box.classList.toggle('slim', !o.st && o.lw < 210); hue(c, 'ib-r-pawn');
        put(c.specs, o.x0, o.py, lw, o.pcs); K.cells(cs, 34, o.ccs || cs, 0.75, o.AS); K.patch(c.skill, saleSkills((lw - 20) / 5 - 38)); K.cells(cs, o.pcs, o.ccs || cs, 0.75, o.AS); put(c.skill, o.x0, o.ky, lw, o.sk);
        K.patch(c.arm, armour(o.AS)); put(c.arm, o.x0, o.wy + (o.wh - o.AS), null, o.AS); K.patch(c.weap, weapons((lw - aw - 10 - 12) / 3, o.wh, true)); put(c.weap, o.x0 + aw + 10, o.wy, lw - aw - 10, o.wh);
        if (o.st) put(box, o.x0, o.y2, o.w, o.y1 - o.y2); else put(box, o.cx, o.y0 + 44, o.lw, o.y1 - o.y0 - 44);
        K.patch(c.conth, contHead(C)); K.patch(c.kinds, ''); K.patch(c.sum, K.pcSum()); K.patch(c.cont, K.pcGrid(C, 'cont', o.ccs) + (C.items.length ? '' : `<span class="ib-void">ここに置いて売る<small>買値の${Math.round(G.Pawn.RATE * 100)}%で買い取り</small><small>金品は満額</small></span>`));
        K.contFrame(c.cont, C, (o.rows || 0) * o.ccs); rowsBar(box, C, o); put(c.under, 0, 0, 0, 0);
      } else if (loot) {
        const lx = o.x0, xr = o.st ? o.x1 - o.ex : o.bx + bw, wx = lx + 5 * o.AS + 4 * 6 + 10, ww = (xr - wx - 12) / 3;
        put(c.specs, lx, o.st ? o.py : py, xr - lx, o.pcs); K.patch(c.arm, armour(o.AS));
        // (too narrow beside the armour for a weapon's name: a line of their own under it, where there is height for one)
        const up = py + o.pcs + 8, low = o.y1 - 46 - up - o.AS;
        if (ww < 56 && !o.st && low >= 4) { put(c.arm, lx, up + low / 2 - 3, null, o.AS); K.patch(c.weap, weapons((xr - lx - 12) / 3, 46)); put(c.weap, lx, o.y1 - 46, xr - lx, 46); } else { put(c.arm, lx, o.wy + 18, null, o.AS); K.patch(c.weap, weapons(ww, 62, true)); put(c.weap, wx, o.wy, xr - wx, 62); }
        const box = c.cont.parentNode; c.bag.classList.remove('nomt'); hue(c, K.BC.rar(K.contRar(C)));
        if (o.st) put(box, o.x0, o.y2, o.w, o.y1 - o.y2); else put(box, o.cx, o.y0 + 44, o.lw, o.y1 - o.y0 - 44); K.patch(c.conth, contHead(C)); K.patch(c.cont, K.pcGrid(C, 'cont', o.ccs)); K.contFrame(c.cont, C, o.rows * o.ccs); rowsBar(box, C, o);
        put(c.skill, 0, 0, 0, 0); put(c.under, 0, 0, 0, 0);
      } else {
        K.patch(c.arm, armour(o.AS)); K.patch(c.under, facts());
        if (o.mode === 'one') {
          armAt(); put(c.under, o.x0, o.by + 2, 74, o.y1 - 62 - 10 - o.by - 2);
          const sy = py + o.pcs + 6, sh = Math.min(70, o.y1 - sy), spare = o.y1 - sy - sh;
          put(c.specs, o.bx, py + spare * 0.4, bw, o.pcs); o.skw = (bw - 20) / 6; o.sk2 = sh >= 70; K.patch(c.skill, skills(o.skw, o.sk2)); put(c.skill, o.bx, o.y1 - sh, bw, sh); K.patch(c.weap, weapons((o.lw - 16) / 3, 62, true)); put(c.weap, o.x0, o.y1 - 62, o.lw, 62);
        } else {
          const ph = Math.max(o.pcs, o.AS), wy = py + ph + 8, wh = Math.min(56, o.y1 - 20 - wy), ww = o.w * 0.44;
          put(c.specs, o.x0, py + (ph - o.pcs) / 2, o.w - 5 * o.AS - 32 - 14, o.pcs); o.skw = (o.w - ww - 14 - 20) / 6; o.sk2 = o.y1 - 18 - wy - wh >= 14; K.patch(c.skill, skills(o.skw, o.sk2)); put(c.arm, o.x1 - 5 * o.AS - 32, py, 5 * o.AS + 32, o.AS);
          K.patch(c.weap, weapons((ww - 16) / 3, wh)); put(c.weap, o.x0, wy, ww, wh); put(c.skill, o.x0 + ww + 14, wy, o.w - ww - 14, wh + (o.sk2 ? 14 : 0)); put(c.under, o.x0, o.y1 - 15, o.w, 15);
        }
      }
      if (K.tab !== 'inv' && !K.bg) { K.patch(K.stp, SP.wrap(K.tab, tabHTML(K.tab), K.tab, o.w > 700 ? 3 : K.tab === 'boon' ? 2 : 3) + SP.dots(K.tab, true)); }
      K.markSel(); SP.card(); K.wireAll(s); K.wireAll(K.top); K.wireBar(root);
    } finally { K.marks(false); }
    if (K.tab !== 'inv' && !K.bg) SP.pages(K.stp);
    if (b) {
      if (!loot && o.mode !== 'wide') {
        const who = K.who; put(who, o.x0 + 70 + (o.lw - 70 - o.AS - 8) / 2 - 292 * fig, o.by - 136 * fig - 2, 790 * fig, 1080 * fig);
        b.mount(who); if (!K.bg) b.sync({ u: fig });
      }
      redraw(s); b.fill(s);
    }
  };
  // more rows than fit: the box goes a page at a time (held near its edge, a thing makes it move by itself: invui.js edgeScroll)
  function rowsBar(box, C, o) {
    let d = box.querySelector('.sp-rows'); if (!d) { d = document.createElement('div'); d.className = 'sp-rows'; box.appendChild(d); d.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; const q = K.scr._sec.cont, h = LY.rows * LY.ccs; q.scrollTop = clamp(Math.round(q.scrollTop / h) + +b.dataset.d, 0, 99) * h; G.sfx.ui('click'); label(); }); K.scr._sec.cont.addEventListener('scroll', () => label(), { passive: true }); }
    const label = () => { if (!LY.C || !LY.rows) { d.innerHTML = ''; return; } const q = K.scr._sec.cont, h = LY.rows * LY.ccs, n = Math.ceil(LY.C.rows / LY.rows), i = q.scrollTop + q.clientHeight >= q.scrollHeight - 2 ? n - 1 : Math.round(q.scrollTop / h); d.innerHTML = `<button data-d="-1"${i <= 0 ? ' disabled' : ''} aria-label="上へ"><svg viewBox="0 0 24 24"><path d="M4 15l8-8 8 8" fill="none" stroke="currentColor" stroke-width="2.4"/></svg></button><b>${i + 1}<small>/${n}</small></b><button data-d="1"${i >= n - 1 ? ' disabled' : ''} aria-label="下へ"><svg viewBox="0 0 24 24"><path d="M4 9l8 8 8-8" fill="none" stroke="currentColor" stroke-width="2.4"/></svg></button>`; };
    label();
  }

  // ---------------- the card: what the chosen thing is, and what can be done with it ----------------
  // It stands on the side the finger is not on. Its words go on over pages; the nine places of a weapon and the buttons stay where they are.
  // Held, it is out of the way (it is not taken down: what is carried may have come out of it)
  let last = null;
  // the body, the armour and the weapons make way for the card. Of what is worn one is looked at after another too: while a weapon is read
  // the pictures of the three stay under its card, while a piece of armour is, the five stand in a row there (after the moment in which
  // a second tap on the same place takes it off)
  let newT = 0;
  const armAt = () => {
    const c = K.scr._sec, o = LY, row = K.root.dataset.cl === 'eq' && !K.root.classList.contains('sp-new'), w = 5 * o.AS;
    if (!row) { put(c.arm, o.x0 + o.lw - o.AS, o.by, o.AS, w + 32); return; }
    const k = Math.min(1, o.lw / w), s = `left:${o.x0}px;top:${Math.round(o.y1 - o.AS * k)}px;flex-direction:row;gap:${Math.max(0, Math.min(8, (o.lw - w) / 4)).toFixed(1)}px;transform:scale(${k.toFixed(3)});transform-origin:0 0`;
    if (c.arm._at !== s) { c.arm.style.cssText = s; c.arm._at = s; }
  };
  const over = (cl) => {
    const r = K.root, was = r.dataset.cl || ''; if (was === cl) return; K.setAttr(r, 'data-cl', cl); clearTimeout(newT); r.classList.toggle('sp-new', cl === 'eq');
    const go = () => { if (DOWN.size) { newT = setTimeout(go, 90); return; } r.classList.remove('sp-new'); if (K.scr && LY && LY.mode === 'one') armAt(); }; // (not from under a finger that still rests on it)
    if (cl === 'eq') newT = setTimeout(go, 440); if (LY.mode === 'one') armAt();
  };
  SP.card = function () {
    const scr = K.scr; if (!scr) return; const root = K.root, el = scr._sec.card, held = !!(K.drag && K.drag.far);
    if (!held) {
      const sel = K.sel, on = !!sel && K.tab === 'inv'; let h = '', acts = '', set = '', ask = false;
      if (on) {
        const w = sel.where; K.marks(true); try { h = K.pcLeft(); } finally { K.marks(false); }
        ask = w.startsWith('ask');
        h = h.replace(/<div class="ivc-act[\s\S]*$/, (m) => { acts = m.replace(/ style="[^"]*"/, ''); return ''; });
        if (h.includes('ib-band')) h = h.replace(/<div class="ib-md"><div>(<em.*?<\/em>)<\/div>(.*?)<\/div><span class="ib-l16 ib-note">/, '<div class="ib-md">$2</div><span class="ib-l16 ib-note"><b class="sp-df">$1</b>');
        h = h.replace(/<b class="ib-n20">(<em.*?<\/em>)([^<]+)<\/b><span class="ib-n20 ib-d"><\/span>/g, '<b class="ib-n20">$2</b><span class="ib-n20 ib-d">$1</span>');
        const i = w.startsWith('w:') ? w.slice(2) : w.startsWith('as:') ? w.split(':')[1] : null, arm = i != null && K.slotW(i);
        if (arm && G.attSlots(arm).length) set = `<div class="sp-as${i === 'm' ? ' one' : ''}">${G.attSlots(arm).map((q) => K.pcSocket(arm, i, q)).join('')}</div>`;
        if (h) h = ask ? `<div class="sp-ask">${h}</div>` : `<div class="sp-cd${set ? ' arm' : ''}${h.includes('sp-df') ? '' : ' nd'}">${SP.wrap('card', h, w + '/' + sel.uid)}${SP.dots('card')}${set}${acts}</div><button class="sp-cx" data-sp="x" aria-label="閉じる">${X}</button>`;
      }
      root.classList.toggle('sp-asks', ask && h !== ''); if (h && ask) { over(''); K.setAttr(el, 'data-side', 'c'); K.setAttr(el, 'data-full', '0'); put(el, 0, 0, LY.W, LY.H); } else if (h) { const r = side(sel); last = r; K.setAttr(el, 'data-side', r); const o = LY, cw = o.mode === 'one' ? o.lw : clamp(o.w * 0.34, 226, 290), full = o.mode !== 'one', w = sel.where, cl = full ? '' : w.startsWith('eq:') ? 'eq' : /^(w|as):/.test(w) ? 'w' : 'b'; over(cl); put(el, r === 'l' ? (full ? 0 : o.x0) : o.W - cw - 12 - (o.W - o.x1), o.y0 + 42, full ? cw + 12 + (r === 'l' ? o.x0 : o.W - o.x1) : cw, cl === 'eq' || cl === 'w' ? o.y1 - o.y0 - 42 - (cl === 'eq' ? o.AS + 8 : 40) : o.H - o.y0 - 42); K.setAttr(el, 'data-full', full ? '1' : '0'); } else over('');
      const ch = el._h !== h; K.patch(el, h); if (ch && h) { SP.pages(el); const b = K.BV(); if (b) b.fill(el); K.wireAll(scr); K.wireNp(root); }
      root.classList.toggle('ib-on', h !== ''); root.classList.toggle('sp-cl', h !== '' && LY.mode === 'one');
    } else if (K.drag.f.sk !== undefined && LY.skw) K.patch(scr._sec.skill, skills(LY.skw, LY.sk2));
    K.lamps();
  };
  function side(sel) {
    const w = sel.where, scr = K.scr, el = w.startsWith('w:') ? scr.querySelector(w === 'w:m' ? '.iv-weaprow .iv-wbox[data-melee]' : `.iv-weaprow .iv-wbox[data-wslot="${w.slice(2)}"]`) : w.startsWith('as:') ? scr.querySelector(`.iv-weaprow [data-as="${w.slice(3)}"]`) : w.startsWith('sk:') ? scr.querySelector(`.iv-sk[data-sk="${w.slice(3)}"]`) : w === 'kit' ? scr.querySelector('.iv-kit') : /^(np|merc)$/.test(w) ? K.root.querySelector(w === 'np' ? '.iv-npt' : '.iv-merc') : scr.querySelector(`.iv-it[data-where="${w}"][data-uid="${sel.uid}"]`);
    if (!el) return last || 'l';
    const r = el.getBoundingClientRect(), x = (r.left + r.right) / 2;
    if (LY.mode === 'one') return 'l';
    return x > LY.W / 2 ? 'l' : 'r';
  }
  // a list opened on a thing: two columns when it is long, always whole on the screen, off the finger
  const DOWN = new Set();
  window.addEventListener('pointerdown', (e) => DOWN.add(e.pointerId), true);
  for (const k of ['pointerup', 'pointercancel']) window.addEventListener(k, (e) => DOWN.delete(e.pointerId), true);
  SP.menu = function (m, e) {
    m.classList.toggle('two', m.childElementCount > 5); m.style.left = m.style.top = '0px'; const r = m.getBoundingClientRect(), o = LY || layout(null, K.P.bag), ex = e.clientX, ey = e.clientY;
    const beside = ex + 16 + r.width <= o.x1 ? ex + 16 : ex - 16 - r.width >= o.x0 ? ex - 16 - r.width : null;
    const x = beside == null ? clamp(ex - r.width / 2, o.x0, o.x1 - r.width) : beside, y = beside != null ? ey - r.height / 2 : ey - 26 - r.height >= o.y0 ? ey - 26 - r.height : ey + 26;
    m.style.left = Math.round(x) + 'px'; m.style.top = Math.round(clamp(y, o.y0, o.y1 - r.height)) + 'px';
    if (DOWN.size) { m.classList.add('wait'); const t = () => { if (DOWN.size) { setTimeout(t, 60); return; } setTimeout(() => m.classList.remove('wait'), 60); }; t(); }
  };
  let hooked = null;
  function hookRoot() {
    const root = K.root; if (hooked === root) return; hooked = root;
    root.addEventListener('click', (e) => {
      const b = e.target.closest('[data-sp="x"]'); if (b) { K.sel = null; K.markSel(); SP.card(); return; }
      if (e.target.closest('.iv-merc')) { K.choose('merc', 0); return; }
      // (the words of the card pressed: its next page, and round to the first)
      const p = e.target.closest('.sp-pg[data-pg="card"], .sp-dots[data-for="card"]'); if (p && !e.target.closest('button') && PG.card && PG.card.n > 1) SP.go('card', PG.card.i >= PG.card.n - 1 ? -PG.card.i : 1, root);
    });
    root.addEventListener('pointerdown', (e) => {
      const a = e.target.closest('.sp-as .iv-as'); if (a && !e.target.closest('.iv-it')) { K.choose('as:' + a.dataset.as, 0); return; }
      if (e.target.closest('.iv-kit')) K.choose('kit', 0);
    });
  }

  // ================ the screens made of the PC's parts (js/nui.js: N) ================
  // Their markup and what a press does are the PC's; the css sets them out again. What the css alone cannot do is here: the boons held go
  // on pages, a card's words are set smaller until they fit, seven or eight cards are a list with the chosen one large beside it, the end of
  // a run shows one of its lists at a time, the buying counter shows its wares as squares of one size.
  const mini = (p) => {
    const q = p.querySelector('.nu-cards'), names = q ? [...q.querySelectorAll('.nu-name')].map((e) => e.textContent).join() + innerWidth : '';
    if (q && q.classList.contains('sp4') && q._k !== names) q.classList.remove('sp4', 'many');
    let bad = false;
    for (const c of p.querySelectorAll('.nu-cards:not(.many) > .nu-card')) {
      c.classList.remove('s1', 's2'); const box = c.querySelector('.nu-card-in'), ft = c.querySelector('.nu-card-ft'); if (!box) continue;
      const over = () => box.offsetTop + box.offsetHeight + (ft ? ft.offsetHeight : 0) > c.clientHeight - 6; if (over()) { c.classList.add('s1'); if (over()) { c.classList.add('s2'); bad = bad || over(); } }
    }
    { const l = [...p.querySelectorAll('.nu-cards:not(.many) > .nu-card')], k = l.some((c) => c.classList.contains('s2')) ? 2 : l.some((c) => c.classList.contains('s1')) ? 1 : 0; for (const c of l) { c.classList.toggle('s1', k > 0); c.classList.toggle('s2', k > 1); } } // (side by side, all of one size)
    if (bad) { q.classList.add('sp4', 'many'); q._k = names; }
  };
  // (seven or eight: the words of the chosen one at the right)
  const large = (p) => {
    const l = p.querySelector('.nu-cards.many'); let b = p.querySelector('.sp-big'); if (!l) { if (b) b.remove(); return; }
    if (!b) { b = document.createElement('div'); l.after(b); }
    // (a row too narrow for both: its kind alone, how rare it is being said at the right; one still too long is drawn narrower)
    for (const k of l.querySelectorAll('.nu-kind')) { k.classList.remove('k1', 'k2'); const s = k.querySelector(':scope > .nu-own') || k.querySelector(':scope > span'); if (s) s.style.transform = ''; if (s && k.scrollWidth > k.clientWidth + 1) { k.classList.add('k1'); if (k.scrollWidth > k.clientWidth + 1) k.classList.add('k2'); if (s.offsetWidth > k.clientWidth) s.style.transform = `scaleX(${Math.max(0.7, k.clientWidth / s.offsetWidth).toFixed(3)})`; } }
    const c = l.querySelector('.nu-card.on'), h = c ? [...c.children].filter((e) => e.matches('.nu-card-in, .nu-card-ft')).map((e) => e.outerHTML).join('') : '';
    b.className = 'sp-big' + (c ? ' ' + [...c.classList].filter((k) => /^nu-r-|np-curse/.test(k)).join(' ') : ' none'); if (b._h !== h || (h && !b.firstChild)) { b.innerHTML = h; b._h = h; }
  };
  // the end of a run: one list at a time, by the names over them
  let endTab = 0;
  const TAB = { 'ne-dealt': '与ダメージ', 'ne-took': '受けた攻撃', 'ne-merit': '功績', 'nu-held': '加護', 'coop-stats': '全員' };
  const lists = (p) => {
    const box = p.querySelector('.ne-p'), l = box ? ['.coop-stats', '.ne-took', '.ne-dealt', '.ne-merit', '.nu-held'].map((s) => box.querySelector(s)).filter(Boolean) : []; if (!l.length) return;
    let t = box.querySelector('.sp-tabs'); if (!t) { t = document.createElement('div'); t.className = 'sp-tabs'; box.appendChild(t); }
    if (endTab >= l.length) endTab = 0;
    const h = l.map((e, i) => { const k = Object.keys(TAB).find((c) => e.classList.contains(c)), n = k === 'nu-held' && e.querySelector('.nu-hd > b'); return `<button data-sp="end" data-i="${i}" tabindex="-1"${i === endTab ? ' class="on"' : ''}>${G.NUI.LAMP}${TAB[k]}${n ? `<b>${n.textContent}</b>` : ''}</button>`; }).join('');
    t.classList.toggle('one', l.length < 2); if (t._h !== h || !t.firstChild) { t.innerHTML = h; t._h = h; } l.forEach((e, i) => e.classList.toggle('sp-on', i === endTab));
  };
  // a line longer than its place is never cut: drawn narrower, or over two lines where its words part (a name under its picture, what a piece
  // of armour brings) when that would make it too narrow to read. Measured once for a text (a redraw that takes the style off is seen)
  const FIT = '.nx-nm, .sp-fg .ns-mw, .ns-tw > b, .ns-tw > span, .ns-hh > b, .ns-cl, .ns-aim, .ns-aim > b, .nb-slw > :is(b, small), .nf-w > :is(b, small), .nk-wn > b, .nk-p > b, .nb-kw > b, .nb-kd.arm .nb-kw > p, .nz-r:not(.wide) > .nz-w, .nd-rw > :is(b, small), .nv-took .rl-t > span';
  const squeeze = (e, w, n, s) => { n += 1; const r = Math.max(0.64, w / n); return `${s};${e.classList.contains('nx-nm') ? 'align-self:flex-start;' : ''}flex:none;width:${(w / r).toFixed(1)}px;margin-right:${(w - w / r).toFixed(1)}px;transform-origin:0 0;transform:scaleX(${r.toFixed(3)})`; };
  function names(p) {
    const at = innerWidth + (DOC.style.getPropertyValue('--tx') || ''), key = (e) => e.textContent + at, look = (e, s) => { e.style.cssText = s; e._fs = e.getAttribute('style') || ''; };
    const l = [...p.querySelectorAll(FIT)].filter((e) => e._ft !== key(e) || (e._fs || '') !== (e.getAttribute('style') || '')); if (!l.length) return false;
    const one = !!p.querySelector('#nk-grid.gun'), two = (e) => !one && (e.classList.contains('nx-nm') || (e.matches('.ns-tw > span') && !!e.querySelector('wbr')));
    for (const e of l) look(e, 'white-space:nowrap'); const m = l.map((e) => [e.clientWidth, e.scrollWidth]), more = [];
    l.forEach((e, i) => {
      const [w, n] = m[i]; if (!w) { look(e, ''); e._ft = null; return; } e._ft = key(e);
      if (n <= w) look(e, ''); else if (two(e) && n > w * 1.25) { look(e, 'white-space:normal;word-break:keep-all;overflow-wrap:normal'); more.push([e, w]); } else look(e, squeeze(e, w, n, 'white-space:nowrap'));
    });
    const k = more.map(([e]) => e.scrollWidth); more.forEach(([e, w], i) => { if (k[i] > w) look(e, squeeze(e, w, k[i], 'white-space:normal;word-break:keep-all;overflow-wrap:normal')); }); return more.length > 0;
  }
  SP.nu = function () {
    const p = document.querySelector('#screens .nu.nu-page, #coop-back .nu.nu-page'); if (!p) return;
    SP.edges(); { const o = p.classList.contains('ns-page') && p.querySelector('.ns-out, .ns-close'), c = o && p.querySelector('.nu-chips'); if (c && o.offsetWidth) c.style.marginRight = o.offsetWidth + 18 + 'px'; } mini(p); large(p); if (p.classList.contains('ne-page')) lists(p); SP.pages(p); if (names(p)) SP.pages(p); // (the lines last: how wide they may be is known once the columns are)
  };

  // ---- the buying counter: its wares ----
  // rows: pawn.js rows(). In the bag first, then what is in use (said on the square); a weapon takes two squares, as long as it is
  const inUse = (r) => (r.key ? '' : r.cat === 'att' ? '装着中' : '装備中');
  function ware(r, i, on) {
    const N = G.NUI, NT = SP.NT, IV = G.Inv, W = G.weapons, it = r.key, arm = r.cat === 'weapon' || r.cat === 'melee', blade = r.cat === 'melee', b = arm && NT.BV(), o = it || r.ref, w = it ? it.gun || {} : r.ref;
    const pic = b ? b.gunHTML({ kind: blade ? 'melee' : 'gun', id: it ? it.id : r.ref.id, atts: w.atts, of: it ? undefined : r.ref, view: 'side', w: 108, h: inUse(r) ? 28 : 36, ax: 0.5, ay: 0.5 }) : '';
    const n = arm ? W.durInfo(o).k : it && it.type === 'armor' ? IV.durFrac(it) : 1, star = it && it.type === 'armor' && IV.recs(IV.bagArmor(G.player), G.player).has(it), u = inUse(r);
    return `<button class="sp-w ${N.r(r.rc)}${arm ? ' w2' : ''}${u ? ' u' : ''}${on ? ' on' : ''}${r.no ? ' no' : ''}" data-i="${i}" tabindex="-1">${N.LAMP}${pic ? `<i class="ns-g"><i class="nt-wait">${N.icon(r.icon, 'm')}</i>${pic}</i>` : `<i class="p">${N.icon(it && it.type === 'armor' ? IV.def(it).icon : r.icon, r.cat === 'skill' ? 'l' : '')}</i>`}`
      + `${u ? `<small>${u}</small>` : ''}${r.n > 1 ? `<small class="n">×${r.n}</small>` : ''}${it && it.ench && it.ench.length ? `<span class="e">${'<u></u>'.repeat(it.ench.length)}</span>` : ''}${star ? `<i class="s">${G.BagCard.SV.star}</i>` : ''}<em>${r.no ? '' : N.coin() + U.fmt(r.v)}</em>${n < 0.995 ? `<s class="${n <= 0.2 ? 'low' : ''}" style="--k:${n.toFixed(3)}"></s>` : ''}</button>`;
  }
  function counter(rows, cats, on) {
    const N = G.NUI, tab = G.Pawn.tab;
    const l = rows.map((r, i) => [r, i]).filter(([r]) => tab === 'all' || r.cat === tab).sort((a, b) => !!b[0].key - !!a[0].key);
    return `<div class="sp-kinds">${cats.map(([k, n]) => { const q = k === 'all' ? rows.length : rows.filter((x) => x.cat === k).length, m = /^\p{Extended_Pictographic}\uFE0F?/u.exec(n); return `<button class="${tab === k ? 'on' : ''}${q ? '' : ' none'}" data-tab="${k}" tabindex="-1">${N.LAMP}${m ? `<i>${N.icon(m[0], 'm')}</i>` : ''}<span>${N.bare(n)}</span><b>${q}</b></button>`; }).join('')}</div>`
      + SP.wrap('wares', l.map(([r, i]) => ware(r, i, i === on)).join('') || '<div class="ns-none">売却できるアイテムがない</div>', tab, 1, 'sp-wares') + SP.dots('wares', true);
  }
  function pawn() {
    const NS = G.NuShop, page = NS.page, draw = NS.pawn; let R = [], C = [];
    NS.pawn = (rows, cats, bulk) => { R = rows; C = cats; draw(rows, cats, bulk); };
    NS.page = (id, o) => {
      if (id !== 'pawn') return page(id, o);
      const k = o.body.indexOf('<div class="ns-side">'), t = document.createElement('template'); t.innerHTML = o.body.slice(k); const was = t.content.querySelector('.on[data-i]'), sel = was ? +was.dataset.i : -1;
      const card = o.body.slice(0, k).replace(/<div class="ns-mid nu-scroll">([\s\S]*)<\/div>(?=<div class="ns-act">)/, (m, h) => SP.wrap('sold', h, (o.cls || '') + G.Pawn.tab + sel, 1, 'ns-mid') + SP.dots('sold'));
      return page(id, Object.assign({}, o, { sub: `買値の${Math.round(G.Pawn.RATE * 100)}%で買い取る　金品は満額`, body: card + '<div class="ns-side">' + counter(R, C, sel) + '</div>' }));
    };
  }

  // ---- put in place once all the files are read ----
  function parts() {
    const N = G.NUI, UI = G.ui; if (!N || !N.on || !UI) return;
    // (one design pixel: the css has the same, html.sp .nu --u. No keys to name)
    N.u = () => 0.64; N.key = () => ''; N.foot = () => '';
    N.held = (title, l) => (l.length ? `<div class="nu-held"><div class="nu-hd">${esc(title)}<b>${l.length}</b>${SP.dots('held')}</div>${SP.wrap('held', l.map((c) => N.cell(Object.assign({ size: 52 }, c))).join(''), l.length, 1, 'nu-cells')}</div>` : '');
    if (G.NuShop) { SP.NT = G.NuTag; G.NuTag = null; pawn(); }
    const scr = UI.screen; const put0 = UI.put; UI.put = function (e, html) { const f = e && e.id && SP.PUT && SP.PUT[e.id]; put0.call(this, e, f ? f(html, e) : html); if (f && SP.nu) { SP.nu(); if (!e.closest('#screens')) SP.pages(e); } };
  UI.screen = function (html, cls) { const s = scr.call(this, SP.recast(html), cls); if (s && s.querySelector('.nu-page')) { if (!s.classList.contains('again')) endTab = 0; SP.nu(); } return s; };
    // (a phone turned round)
    window.addEventListener('resize', () => setTimeout(SP.nu, 60));
    // a press on what is chosen already is no yes: that is the button's
    document.addEventListener('click', (e) => {
      const q = (s) => e.target.closest && e.target.closest(s), b = q('[data-sp="end"]');
      if (b) { endTab = +b.dataset.i; G.sfx.ui('click'); SP.nu(); return; }
      const c = q('.nu-cards > .nu-card'); if (c) { if (c.classList.contains('on') && c.parentNode.parentNode.querySelector('.nu-pickgo:not(.none)')) { e.stopImmediatePropagation(); return; } setTimeout(SP.nu, 0); return; }
      if (q('.sp-w.on')) e.stopImmediatePropagation();
    }, true);
    // the words of a boon held: over it while it is touched
    const tip = { get style() { return UI.tt.style; } }, TIP = '.nu-held .nu-cell, .ns-ats .nu-cell'; let shown = 0;
    window.addEventListener('mousemove', (e) => { if (!document.querySelector('#screens .nu-page')) return; if (!(e.target.closest && e.target.closest(TIP))) tip.style.display = 'none'; else if (shown) place(e.target.closest(TIP)); });
    const place = (c) => { const tip = UI.tt; tip.classList.add('nu'); tip.innerHTML = c.getAttribute('data-tip') || ''; tip.style.setProperty('--rc', c.getAttribute('data-rc') || ''); tip.style.display = 'block'; const r = c.getBoundingClientRect(), w = tip.offsetWidth, h = tip.offsetHeight; tip.style.left = clamp(r.left + r.width / 2 - w / 2, 8, innerWidth - w - 8) + 'px'; tip.style.top = (r.top - h - 10 < 4 ? r.bottom + 10 : r.top - h - 10) + 'px'; };
    document.addEventListener('pointerdown', (e) => { const c = e.target.closest && e.target.closest('#screens .nu-page') && e.target.closest(TIP); shown = c ? 1 : 0; if (c && c.hasAttribute('data-tip')) place(c); else if (UI.tt && UI.tt.classList.contains('nu')) tip.style.display = 'none'; }, true);   // (none yet: a touch while the game is still loading)
  }
  document.addEventListener('DOMContentLoaded', parts);
})();
