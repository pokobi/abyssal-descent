'use strict';
// A phone's menus, the rest of them (js/nuisp.js has the bag, the cards, the end of a run, the buying counter, and the parts used here:
// SP.wrap, SP.dots, SP.pages). A screen's markup and what a press does stay the PC's: RE[sig] only puts its pieces in other places before it
// is drawn - what stands in columns on a PC goes on pages (flow) or behind names at the top (panes). The looks: css/nui_sp2.css.
(function () {
  const SP = G.SP; if (!SP) return;
  const U = G.U, esc = (s) => U.esc(String(s == null ? '' : s)), RE = (SP.RE = {});
  const el = (h) => { const t = document.createElement('template'); t.innerHTML = h; return t.content.firstElementChild; };
  const wide = () => window.innerWidth > 740;

  // a screen before it is drawn. The signature is that of its page (N.page's id), or what stands before its first "-"
  SP.recast = function (html) {
    if (!/class="nu nu-page/.test(html)) return html;
    const t = document.createElement('template'); t.innerHTML = html;
    const p = t.content.querySelector('.nu-page'), k = p && (p.dataset.sig || ''), f = p && (RE[k] || RE[k.split('-')[0] + '-']);
    if (!f) return html; f(p); return t.innerHTML;
  };
  // some pieces, one after another, in columns and on pages. o: { key, n columns, nb columns where the words are large, g gap, cls, big }
  const flow = (name, l, o) => {
    o = o || {}; l = [...l].filter(Boolean); if (!l.length) return null;
    const b = el(SP.wrap(name, '', o.key, o.n, o.cls)); if (o.g) b.dataset.g = o.g; if (o.nb) b.dataset.nb = o.nb; l[0].before(b); b.firstElementChild.append(...l); if (o.dots !== false) b.after(el(SP.dots(name, o.big))); return b;
  };
  // names at the top, one of the pieces under them at a time. l: [name, piece]
  const PANE = {};
  const panes = (p, sig, l, o) => {
    l = l.filter((x) => x[1]); const at = Math.min(PANE[sig] || 0, l.length - 1);
    l.forEach(([, e], i) => { e.classList.add('sp-pane'); e.dataset.pn = i; e.classList.toggle('sp-at', i === at); });
    const t = el(`<div class="sp-tabs sp-pt" data-sig="${sig}">${l.map(([n], i) => `<button data-sp="pane" data-i="${i}" tabindex="-1"${i === at ? ' class="on"' : ''}>${G.NUI.LAMP}${n}</button>`).join('')}</div>`);
    ((o && o.at) || p.querySelector('.nu-top')).appendChild(t); return t;
  };
  SP.pane = (sig, i) => { PANE[sig] = i; };
  document.addEventListener('click', (e) => {
    const b = e.target.closest && e.target.closest('[data-sp="pane"]'); if (!b) return;
    const t = b.closest('.sp-pt'), p = b.closest('.nu-page'); PANE[t.dataset.sig] = +b.dataset.i; G.sfx.ui('click');
    t.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b)); p.querySelectorAll('.sp-pane').forEach((x) => x.classList.toggle('sp-at', x.dataset.pn === b.dataset.i)); SP.nu();
  });
  const q = (p, s) => p.querySelector(s), qa = (p, s) => [...p.querySelectorAll(s)];

  // ---- the title and the pause menu: the looks alone. A finger, not a pointer ----
  RE['nm-click'] = (p) => { const w = q(p, 'p'); if (w) w.innerHTML = w.innerHTML.replace('クリック', 'タップ'); };

  // ---- a class's page: what it carries, slot by slot, and the one chosen: the kinds to take it in are a column of their own, on pages ----
  RE['nc-tree'] = (p) => { const on = q(p, '.nc-list .on'), k = q(p, '.nb-kg'), at = q(p, '.nb-one'); if (k) { k.dataset.k = k.children.length; flow('kinds', k.children, { key: (on ? on.dataset.i : '') + at.dataset.id }); } else if (at) at.classList.add('sp-1'); };
  // (the hall's bench is two tabs of one page: nuiclass.js)
  RE['nc-bench'] = (p) => { if (p.classList.contains('nc-tree')) RE['nc-tree'](p); };

  // ---- a few lines to choose from: a plate in the middle, what one has to pay with in it. Two to a row where they are many, on pages where they are more ----
  RE['ask-'] = (p) => {
    const h = q(p, '.ns-hd'), c = q(p, '.nu-chips'); if (h && c && c.children.length) { if (c.children.length > 2) c.firstElementChild.remove(); h.append(c); }
    const l = q(p, '.nu-list'); if (!l) return; const n = l.children.length > 3 ? 2 : 1; p.dataset.n = n; l.classList.remove('nu-scroll');
    const b = flow('ask', l.children, { n, g: 12 }); if (b) b.classList.add('sp-fit');
  };
  // ---- the boons: what another draw costs under its name, so that it and the button that takes one stand side by side in the middle ----
  RE['pick-boon'] = (p) => { const b = q(p, '.np-roll'); if (!b) return; const s = el('<small></small>'), n = el('<span>リロール</span>'); s.append(...qa(b, ':scope > b, :scope > em')); for (const t of [...b.childNodes]) if (t.nodeType === 3) t.remove(); b.append(n, s); };
  // ---- the places where things change hands: the thing chosen at the left, its longer part on pages; what there is to choose from in columns ----
  const paged = (p, name, key) => { const m = q(p, '.ns-mid'); if (!m) return; for (let e = m.nextElementSibling; e && e.classList.contains('nt-ln');) { const n = e.nextElementSibling; m.appendChild(e); e = n; } const b = flow(name, m.children, { key, cls: 'ns-mid' }); if (b) { const d = b.nextElementSibling; m.before(b, d); } m.remove(); };
  const chosen = (p) => { const e = q(p, '.ns-card .nt-nm, .ns-lc .nt-nm'); return e ? e.textContent : ''; };
  const inner = (l) => l.flatMap((e) => (e.classList.contains('ns-tiles') ? [...e.children] : [e]));
  // (the armour's bench: the main and every enchantment seen at once, two of these to a row; how often it was drawn again beside its numbers)
  RE.forge = (p) => {
    const l = q(p, '.ns-lists'), t = q(p, '.ns-top .on'), m = q(p, '.ns-mid'), c = q(p, '.ns-card');
    if (m) {
      const h = q(m, '.ns-sh'), d = q(c, '.ns-duo'), r = h && q(h, 'em'), ls = qa(c, ':scope > .nt-ln'); c.classList.add('sp-fg'); m.classList.remove('nu-scroll'); if (d && r && r.textContent) d.append(r); if (h) h.remove();
      for (const b of qa(m, '.ns-slot > b')) { const w = [...b.textContent].reduce((s, c) => s + (c > '\u2000' ? 12 : 5.6), 0); const k = innerWidth <= 740 ? 38 : 0; b.classList.toggle('l', w > 140 - k); b.classList.toggle('l2', w > 168 - k); }
      if (ls.length) { const w = el('<div class="sp-lns"></div>'), g = ls.find((x) => x.classList.contains('gold')), a = q(c, '.ns-act'); ls[0].before(w); w.append(...ls); if (g && a) a.append(g); }
    } if (l) { l.classList.remove('nu-scroll'); flow('fgl', inner([...l.children]), { key: t ? t.dataset.tab : '', n: 2, g: 18 }); }
  };
  RE.bench = (p) => { const b = q(p, '.ns-bench'); if (!b) return; const l = qa(b, '.ns-bs').flatMap((e) => [e.firstElementChild, ...e.lastElementChild.children]); const f = flow('bnl', l, { n: wide() ? 3 : 2, nb: 2, g: 16 }); b.prepend(f, f.nextElementSibling); qa(b, '.ns-bs').forEach((e) => e.remove()); };
  RE.raise = (p) => { const l = q(p, '.ns-lifts'); paged(p, 'rsm', chosen(p)); if (l) { l.classList.remove('nu-scroll'); l.dataset.n = l.children.length; if (l.children.length > 7) flow('rsl', l.children, {}); } };
  RE.alchemy = (p) => { const l = q(p, '.ns-lists'), t = q(p, '.ns-kinds .on'), ts = l && q(l, '.ns-tiles'); if (ts) { l.classList.remove('nu-scroll'); flow('alch', inner([ts]), { key: t ? t.dataset.tab : '', n: wide() ? 3 : 2, nb: 2, g: 14 }); l.append(...qa(ts, ':scope > .sp-pg, :scope > .sp-dots')); ts.remove(); } };
  // (a press on what is chosen already is no yes here either: that is the button's)
  document.addEventListener('click', (e) => {
    const c = e.target.closest && e.target.closest('.nu-page .choice.nu-row.on, .ns-lift.on, .ns-cand.on'); if (!c || e.target.closest('.choice-aside')) return;
    if (q(c.closest('.nu-page'), '[data-act="take"], .nu-pickgo, .ns-lc .nu-go')) e.stopImmediatePropagation();
  }, true);

  // ---- one for one of those held: those at the left, the new one and the chosen one side by side ----
  RE['pick-swap'] = (p) => { const c = q(p, '.nu-cards'); if (c) c.classList.add('many'); };
  RE['pick-perk'] = (p) => { const w = q(p, '.np-warn'), t = q(p, '.nu-ttl > small'); if (w && t) { t.insertAdjacentHTML('beforeend', `　${w.innerHTML}`); w.remove(); } };

  // ================ what a screen writes into its parts afterwards (UI.put): the same, by the part's id ================
  const P = (SP.PUT = {});
  const turn = (f) => (html, e) => { const t = document.createElement('template'); t.innerHTML = `<div>${html}</div>`; const b = t.content.firstElementChild; f(b, e); return b.innerHTML; };
  const LAMP = () => G.NUI.LAMP;

  // ---- the codex: its six groups down the left, the kinds of the one open over the squares ----
  const last = {};
  P['nx-side'] = turn((b) => {
    const C = G.codex.parts, on = q(b, '.nx-tab.on'), gr = on && on.closest('.nx-grp'); if (!on) return; last[gr.dataset.g] = on.dataset.t;
    const gs = qa(b, '.nx-grp').map((g) => { const D = C.GROUPS.find((x) => x[0] === g.dataset.g), l = qa(g, '.nx-tab'); return `<button class="nx-tab sp-g${g === gr ? ' on' : ''}${l.every((x) => x.classList.contains('none')) ? ' none' : ''}" data-t="${last[D[0]] && l.some((x) => x.dataset.t === last[D[0]]) ? last[D[0]] : D[2][0]}" tabindex="-1">${LAMP()}<b>${D[1]}</b></button>`; }).join('');
    const ks = qa(gr, '.nx-tab'); b.innerHTML = `<div class="sp-gs">${gs}</div><div class="sp-ts"></div>`; if (ks.length > 1) q(b, '.sp-ts').append(...ks);
  });
  P['nx-detail'] = turn((b) => { noKey(b); const x = q(b, '.nx-txt'), n = x && q(x, '.nx-name'); if (!n || !n.nextElementSibling) return; x.classList.remove('nu-scroll'); const l = [...x.children]; flow('nxd', l.slice(l.indexOf(n) + 1), { key: n.textContent }); });
  // (a page of squares turned by a finger drawn across it, as every other page is)
  let from = null;
  document.addEventListener('pointerdown', (e) => { const g = e.target.closest && e.target.closest('.nu .nx-grid'); from = g ? [e.clientX, e.clientY, g] : null; }, true);
  document.addEventListener('pointerup', (e) => { const f = from; from = null; if (!f) return; const x = e.clientX - f[0], y = e.clientY - f[1]; if (Math.abs(x) < 36 || Math.abs(x) < Math.abs(y) * 1.5) return; const p = f[2].closest('.nu-page'), b = p && q(p, `.nx-pg[data-pg="${x < 0 ? 1 : -1}"]`); if (b && !b.disabled) b.click(); }, true);

  // ---- the weapon rack: the sockets of the weapon chosen in one row over what can go in them ----
  P['nk-set'] = turn((b) => {
    const s1 = q(b, '.nk-s.on'), on = q(b, '.nk-w.on') || (s1 && s1.closest('.nk-w')); qa(b, 'h3').forEach((h) => h.remove());
    for (const w of qa(b, '.nk-w')) { const s = q(w, '.nk-socks'); s.remove(); if (w === on) { w.classList.add('at'); b.append(s); } }
    const pg = document.querySelector('.nu.nk'); if (pg) pg.classList.toggle('sock', !!on);
  });
  const noKey = (b) => { for (const e of qa(b, '.nx-ln')) if (e.firstElementChild && (e.firstElementChild.textContent === 'キー' || /クリック/.test(e.textContent))) e.remove(); };
  P['nx-grid'] = P['nk-grid'] = (h) => h.replace(/([ァ-ヶー]{3})(?=\d+[A-Z])/g, '$1<wbr>'); // (the names under the pictures: SP.nu looks after their lines)
  P['nk-one'] = turn((b) => { noKey(b); const x = q(b, '.nk-txt'); if (!x || !x.children.length) return; x.classList.remove('nu-scroll'); flow('nko', [...x.children].flatMap((e) => (e.classList.contains('nx-sts') ? [...e.children] : [e])), { key: (q(b, '.nx-name') || {}).textContent }); });

  // ---- the difficulty stele: the steps of the extra beside its name ----
  let lv = '';
  P['nd-list'] = turn((b) => { const on = q(b, '.nd-row.on .nd-lv'); lv = on ? on.outerHTML : ''; for (const e of qa(b, '.nd-lv')) { const c = q(e, '.on'); if (c) e.insertAdjacentHTML('beforebegin', `<small>${esc(c.getAttribute('aria-label'))}</small>`); e.remove(); } });
  P['nd-kept'] = (h) => h.replace(/ に保存/g, '');
  P['nd-seen'] = turn((b) => { const c = q(b, '.nd-cl'); if (lv && c) c.insertAdjacentHTML('beforebegin', lv); });

  // ---- the settings: all of them on one screen; what a phone has no use for is out, its own are in ----
  RE.sys = (p) => { const k = q(p, '.nz-m[data-p="keys"]'); if (k) k.remove(); };
  const NOT = ['fullscreen', 'showFps', 'showSpeed', 'castRelease'];
  // (the controls: the kinds in a row at the top, a kind's own under them in two columns, the finger that does the one chosen at the right)
  const says = (b) => {
    const o = q(b, '.nz-ops'), h = q(b, 'h3'); if (o) { flow('nzl', o.children, { key: (q(o, '.nz-op') || {}).textContent, n: 2, nb: 1, g: 26 }); return; }
    const u = q(b, 'ul'), k = h ? h.textContent : ''; if (h) h.remove(); if (u && u.children.length) flow('nzl', u.children, { key: k, n: 2, nb: 1, g: 34 });
  };
  P['nz-lines'] = turn(says);
  P['nz-body'] = turn((b, e) => {
    const cols = qa(b, '.nz-cols > section'), S = G.save.data.settings;
    if (cols.length) {
      for (const id of NOT) { const i = q(b, '#s-' + id); if (i) i.closest('.nz-r').remove(); }
      { const c = q(b, '[data-set="fpsCap"]'), r = c && c.closest('.nz-r'); if (r) r.classList.add('wide'); }
      const sens = q(b, '#s-sens'); if (sens) q(sens.closest('.nz-r'), '.nz-w').textContent = 'ドラッグの視点感度';
      const sp = q(b, '#s-autoSprint'); if (sp) { const s = q(sp.closest('.nz-r'), '.nz-w > small'); if (s) s.remove(); }
      if (window.__mobile) q(cols[0], 'h3').insertAdjacentHTML('afterend', `<button class="nz-r sp-lay" id="m-layout" data-sp="mlay" tabindex="-1"><span class="nz-w">ボタン配置・大きさ・濃さ</span><i class="nx-ar"></i></button>`);
      const mk = menuK(); cols[2].insertAdjacentHTML('beforeend', `<div class="nz-r num"><span class="nz-w">メニューの文字の大きさ</span><span class="nz-v"><b>${pct(mk)}</b><small>%</small></span><input type="range" id="m-menu" min=".85" max="1.5" step=".05" value="${mk}" style="--k:${fill(mk)}"></div>`);
      cols[2].insertAdjacentHTML('beforeend', `<label class="nz-r flag"><span class="nz-w">ボタンの振動</span><input type="checkbox" id="m-vib"${S.mNoVib ? '' : ' checked'}><span class="nz-sw"><b>入</b><b>切</b></span></label>`);
      flow('nzs', cols.flatMap((c) => [...c.children]), { key: 'set', n: 3, nb: 2, g: 26 }); cols.slice(1).forEach((c) => c.remove());
      return;
    }
    if (q(b, '.nz-topics')) { const l = q(b, '.nz-lines'); if (l) says(l); }
  });
  // (the guide's own station has the practice of the fingers too)
  P['nz-out'] = (h, e) => { const p = e.closest('.nu-page'); return p && p.dataset.sig === 'sys-one' && q(p, '.nz-topics') && G.Guide && G.Guide.practice ? `<button class="nu-btn" data-sp="drill" tabindex="-1">指の操作の練習</button>${h}` : h; };
  // ---- the size of a menu's words: the player's own factor (S.mMenu, .85 - 1.5): the screens that are read (the settings, the
  // guide, the codex, a talk) go all the way, the others as far as they have room, css/nui_sp2.css (--tx0: what was asked for) ----
  // --tx on the root times every size of type of the new screens and the lines they stand on; a line as high as its button (that is how one
  // word is set in its middle) stays. The sheets are gone through when a factor other than 1 is first asked for: at 1 they stand as written
  const menuK = () => Math.max(.85, Math.min(1.5, G.save.data.settings.mMenu || 1));
  const FS = { '--f60': 30, '--f30': 20, '--f22': 16, '--f20': 14, '--f16': 13, '--f15': 12, '--fn': 12 }, typed = new WeakSet();
  const px = (v) => { const m = /^var\((--f\w+)\)$/.exec(v); if (m) return FS[m[1]] || 13; const n = /([\d.]+)px/.exec(v), u = /([\d.]+)\s*\*\s*var\(--u\)/.exec(v); return n ? +n[1] : u ? u[1] * .64 : 0; };
  const timed = (v) => (/^var\(--f|em$|%$|^[\d.]+$|^(normal|inherit|unset|initial)$/.test(v) ? v : `calc(${v} * var(--tx, 1))`);
  const lined = (v, size) => { const l = px(v), f = px(size); if (!l || /^[\d.]+$|em$|%$/.test(v)) return v; return f && l > f * 1.75 ? `max(${v}, calc(${(f * 1.15).toFixed(2)}px * var(--tx, 1)))` : `calc(${v} * var(--tx, 1))`; };
  const words = (v) => { const o = []; let d = 0, c = ''; for (const h of v) { if (h === '(') d++; if (h === ')') d--; if (!d && /[\s/]/.test(h)) { if (c) o.push(c); if (h === '/') o.push('/'); c = ''; } else c += h; } if (c) o.push(c); return o; };
  function retype(rules) {
    for (const r of rules) {
      if (r.cssRules && !r.style) { retype(r.cssRules); continue; } const t = r.style; if (!t || /(^|[\s>])(svg|\.ci|\.iv-ic)\b/.test(r.selectorText || '')) continue;
      const set = (k, v) => t.setProperty(k, v, t.getPropertyPriority(k)), get = (k) => t.getPropertyValue(k).trim();
      for (const k in FS) { const v = get(k); if (v) set(k, `calc(${v} * var(--tx, 1))`); }
      const f = get('font'); let size = '';
      if (f && f !== 'inherit') { const w = words(f), i = w.findIndex((x) => /px|var\(--f\w|--u\)|--lu\)/.test(x)); if (i >= 0) { size = w[i]; w[i] = timed(size); if (w[i + 1] === '/') w[i + 2] = lined(w[i + 2], size); set('font', w.join(' ').replace(/ \/ /g, '/')); } }
      else { const z = get('font-size'), l = get('line-height'); if (z) set('font-size', timed(z)); if (l) set('line-height', lined(l, z || '14px')); }
    }
  }
  // how many to a page: fewer where their names are large (css/nui_sp2.css has the same numbers)
  const grids = (big) => {
    if (G.NuCodex) Object.assign(G.NuCodex.LAY, big ? { tile: [4, 2, 'tile'], gun: [3, 2, 'gun'], face: [3, 2, 'face'], place: [2, 3, 'place'] } : { tile: [5, 3, 'tile'], gun: [4, 3, 'gun'], face: [4, 2, 'face'], place: [3, 3, 'place'] });
    if (G.NuRack) Object.assign(G.NuRack.PER, big ? { gun: 6, tile: 8 } : { gun: 6, tile: 9 });
  };
  SP.type = (k) => {
    k = k || menuK();
    if (k !== 1) for (const h of document.styleSheets) { if (typed.has(h) || !/\/css\/(bag|nui\w*)\.css/.test(h.href || '') || /nui_(hud|dev|load)\.css/.test(h.href)) continue; try { retype(h.cssRules); typed.add(h); } catch (e) { /* not there yet: next time */ } }
    grids(k > 1.1);
    document.documentElement.style.setProperty('--tx', Math.min(k, 1.25)); document.documentElement.style.setProperty('--tx0', k); document.documentElement.classList.toggle('sp-big', k > 1.1); SP.nu();
  };
  if (document.readyState === 'complete') SP.type(); else window.addEventListener('load', () => SP.type());
  const pct = (v) => Math.round(v * 100), fill = (v) => ((v - .85) / .65 * 100).toFixed(1) + '%';
  for (const t of ['input', 'change']) document.addEventListener(t, (e) => {
    const i = e.target; if (i.id !== 'm-menu') return; e.stopPropagation(); const v = +i.value; i.style.setProperty('--k', fill(v)); q(i.closest('.nz-r'), '.nz-v > b').textContent = pct(v);
    // (put on when the finger lets go: under it the slider would move away)
    if (t === 'change') { G.save.data.settings.mMenu = v; G.save.write(); SP.type(); }
  }, true);

  let sysBack = null;
  document.addEventListener('change', (e) => { if (e.target.id !== 'm-vib') return; e.stopPropagation(); G.save.data.settings.mNoVib = e.target.checked ? undefined : 1; G.save.write(); G.sfx.ui('click'); }, true);
  document.addEventListener('click', (e) => {
    const b = e.target.closest && e.target.closest('[data-sp="mlay"], [data-sp="drill"]'); if (!b) return;
    if (b.dataset.sp === 'mlay') { const k = sysBack; G.sfx.ui('click'); window.__mobile.editor(() => G.ui.settings(k)); return; }
    G.sfx.ui('select'); G.Guide.practice(); const x = document.getElementById('h-back'); if (x) x.click(); if (!(G.Guide.hallActive && G.Guide.hallActive())) G.ui.toast('練習は1人の時に始まる', 'good');
  });

  // ---- friends: everyone and the one chosen, or yourself and the door ----
  const flat = (e) => (e.matches('.fp-cols, .fp-cols > div, .fp-log, .fp-rows') ? [...e.children].flatMap(flat) : [e]);
  RE.friends = (p) => {
    const l = q(p, '.nf-list'), o = q(p, '.nf-one'), m = q(p, '.nf-me'), f = q(p, '.nf-foot'), w = el('<div class="sp-frs"></div>'), b = el('<div class="sp-you"></div>'); if (!l || !o || !m) return;
    l.before(w); l.classList.remove('nu-scroll'); w.append(l, o); m.before(b); b.append(m, f); if (q(p, '.nf-in').classList.contains('solo')) PANE.friends = 1; panes(p, 'friends', [['一覧', w], ['自分', b]]);
  };
  P['fr-body'] = turn((b) => {
    for (const x of qa(b, '.nf-g')) for (const r of x.children) r.classList.add(x.classList.contains('big') ? 'fb' : x.classList.contains('g4') ? 'fl' : 'fm');
    const S = qa(b, ':scope > section'), l = S.flatMap((s) => { s.firstElementChild.classList.add(s.className || 's-'); return [...s.children].flatMap((e) => (e.classList.contains('nf-g') ? [...e.children] : [e])); });
    if (l.length) S[0].before(l[0]); flow('frl', l, {}); S.forEach((s) => s.remove());
  });
  P['nf-one'] = turn((b) => {
    const r = q(b, '.nf-rec'), g = r && q(r, '.nf-pg.on'); if (!g) return; r.classList.remove('nu-scroll');
    const l = [...g.children].flatMap(flat), nm = q(b, '.fp-nums'); if (nm) { if (g.dataset.p === 'two') { const e = [...nm.children], w = []; while (e.length) { const d = el('<div class="fp-pair"></div>'); d.append(...e.splice(0, 2)); w.push(d); } l.unshift(...w); } nm.remove(); } r.replaceChildren(...l); flow('frr', l, { key: q(b, '.nf-head > b').textContent + g.dataset.p });
  });
  // ---- the rules of playing together ----
  P['nr-say'] = turn((b) => { const u = q(b, 'ul'), h = q(b, 'h3'); if (u) flow('nrs', u.children, { key: h ? h.textContent : '' }); });
  // ---- a team-mate's equipment: the weapons, the skills with the class, the armour ----
  RE.mate = (p) => {
    const l = q(p, '.nm-l'), m = q(p, '.nm-m'), r = q(p, '.nm-r'); if (!l || !m || !r) return; r.classList.remove('nu-scroll'); const who = q(p, '.nm-tab.on'), key = who ? who.dataset.mate : '';
    flow('nmm', m.children, { n: 2, g: 24, key }); flow('nmr', [...r.children].flatMap((e) => (e.classList.contains('nm-as') ? [...e.children] : [e])), { n: 2, g: 24, key });
    panes(p, 'mate', [['武器', l], ['スキル・クラス', m], ['防具', r]], { at: q(p, '.nm-tabs') });
  };

  // ---- a guardian's bar: where its fight changes, as on a PC (js/nuihud.js H.cuts, cut). Held at one, the bar loses its red ----
  const cutsOf = (b) => { if (!b || !b.def || b.dead) return []; if (Array.isArray(b.gates) && b.gates.length) return b.gates; const l = b.S && Array.isArray(b.S.phases) ? b.S.phases.map((x) => x && x.at).filter((x) => x > 0 && x < 1) : []; return l.length ? l : [0.5]; };
  const cut = (bar, b, k) => {
    if (!bar) return; const cs = cutsOf(b), held = !!(cs.length && b.gates && b.gated && b.gated()), at = held ? cs.reduce((n, c, i) => (Math.abs(c - k) < Math.abs(cs[n] - k) ? i : n), 0) : -1, key = held + cs.join() + '|' + cs.map((c, i) => (i === at ? 2 : k < c ? 1 : 0)).join('');
    if (bar._ck === key && (!cs.length || bar.querySelector('.sp-cut'))) return; bar._ck = key; bar.classList.toggle('sp-held', held); bar.querySelectorAll('.sp-cut').forEach((x) => x.remove());
    cs.forEach((c, i) => { const s = document.createElement('s'); s.className = 'sp-cut' + (i === at ? ' at' : k < c ? ' gone' : ''); s.style.left = c * 100 + '%'; bar.appendChild(s); });
  };

  // ---- in the fight: where a heal on its way will bring health, as a figure over that end of the bar ----
  let hf = null, hv = 0;
  const heal = () => {
    const P = G.player, to = !P || P.dead ? 0 : G.PStatus.healTo || 0; if (!to) { if (hv) { hv = 0; hf.className = 'sp-heal'; } return; }
    if (!hf) { hf = document.createElement('b'); document.getElementById('hp-bars').appendChild(hf); }
    if (hv && Math.abs(to - hv) < 1) return; hv = to; hf.className = 'sp-heal on'; hf.textContent = G.ui.hpN(to); hf.style.left = Math.min(1, to / P.stats.maxHp) * 100 + '%';
  };

  // ---- put in place once all the files are read ----
  document.addEventListener('DOMContentLoaded', () => {
    for (const k of ['update', 'seen']) { const f = G.PStatus[k]; G.PStatus[k] = function () { f.apply(this, arguments); heal(); }; }
    { const UI = G.ui, b0 = UI.bossBar, l0 = UI.bossBars, part = (o) => Math.max(0, o.hp) / Math.max(1, o.max);
      UI.bossBar = function (o) { b0.apply(this, arguments); if (o && !o.split) cut(document.getElementById('boss-bar'), G.bosses && G.bosses.active, part(o)); };
      UI.bossBars = function (l) { l0.apply(this, arguments); const m = UI._bm; if (l && l.length && m && m._els) l.forEach((b, i) => { if (m._els[i]) cut(m._els[i].fill.parentNode, b, part(b._barO || { hp: b.hp, max: b.maxHp })); }); }; }
    const NC = G.NuClass, N = G.NUI; if (!N || !N.on) return;
    // (the end of a shared run is put over the game, not among its screens)
    if (G.NuEnd && G.NuEnd.room) { const r0 = G.NuEnd.room; G.NuEnd.room = (e, o) => { r0(e, o); SP.nu(); }; }
    grids(false);
    if (G.NuSys) {
      const o0 = G.NuSys.open; G.NuSys.open = (pg, b, only) => { sysBack = b; return o0(pg, b, only); };
    }
    // what a class is: its name, numbers and arms stand, the rest on pages
    if (NC && NC.detailHTML) {
      const dh = NC.detailHTML;
      NC.detailHTML = (c) => { const t = document.createElement('template'); t.innerHTML = `<div>${dh(c)}</div>`; const b = t.content.firstElementChild, sk = q(b, '.nc-sks'), kv = q(b, '.nc-kvs'); if (sk && q(b, '.nc-pm')) sk.prepend(q(b, '.nc-pm')); if (sk && kv) flow('cls', [...sk.children, ...kv.children], { key: c.id, n: 1, g: 24 }); if (sk) { const w = q(sk, '.sp-pg'), d = q(sk, '.sp-dots'); sk.before(w); sk.before(d); sk.remove(); } if (kv) kv.remove(); return b.innerHTML; };
    }
    // (what is drawn again by itself inside a screen - the words of the class chosen - is put on its pages before it is seen)
    // (what was said over the game waits behind a screen that comes up: what the screen itself says is all that is over it)
    const root = document.documentElement; let was = false; new MutationObserver(() => { const up = root.classList.contains('nu-up'); if (up === was) return; was = up; for (const e of document.querySelectorAll('#toasts > .toast')) e.classList.toggle('sp-old', up); }).observe(root, { attributes: true, attributeFilter: ['class'] });
    const box = document.getElementById('screens'); let due = false;
    if (box) new MutationObserver(() => { if (due || !box.querySelector('.nu-page')) return; due = true; queueMicrotask(() => { due = false; SP.nu(); }); }).observe(box, { childList: true, subtree: true, characterData: true });
  });
  SP.flow = flow; SP.panes = panes; SP.el = el; SP.wide = wide;
})();
