'use strict';
// HUD + menus. Everything is icon-first (emoji) with rarity colour coding.
(function () {
  const UI = (G.ui = {});
  // how many times larger the figures of your health (HP, overshield, the blows taken) are written than they are (the bars are not touched)
  UI.hpK = 1;
  UI.hpN = (v) => Math.ceil(Math.max(0, v) * UI.hpK - 1e-6);
  const U = G.U;
  const $ = (id) => document.getElementById(id);
  let P;
  const R = (r) => (G.RARITY[r] ? G.RARITY[r].ui || G.RARITY[r].color : '#aaa');
  UI.R = R;

  // ---- a question standing over whatever is up (coop/lobby.js UI.confirm: an invitation taken over a choice, a result, the fight) ----
  // What is under it stays as it is and hears no key until it is answered: UI.over (the question's own keys, null without one) takes them
  // all, here before any screen's own listener. Alt goes on to freeptr.js, which keeps it from the browser's menu
  UI.over = null;
  window.addEventListener('keydown', (e) => {
    if (!UI.over || e.code === 'AltLeft' || e.code === 'AltRight') return;
    e.stopImmediatePropagation(); UI.over(e);
  }, true);

  const scrMarks = () => {
    const box = UI.el && UI.el.screens; if (!box) return;
    let up = false, dim = false, tome = false, nu = false;
    for (const c of box.children) {
      const l = c.classList; if (!l.contains('screen')) continue;
      up = true;
      if (l.contains('dim') || l.contains('solid')) dim = true;
      if (l.contains('live') && l.contains('tome')) tome = true;
      if (l.contains('nu-scr')) nu = true;
    }
    const h = document.documentElement.classList;
    if (h.contains('scr-up') !== up) h.toggle('scr-up', up);
    if (h.contains('scr-dim') !== dim) h.toggle('scr-dim', dim);
    if (h.contains('scr-tome') !== tome) h.toggle('scr-tome', tome);
    if (nu && !h.contains('nu-up') && G.PStatus && G.PStatus.hush) G.PStatus.hush(); // (sparks at the very eye do not hang still before the words)
    if (h.contains('nu-up') !== nu) h.toggle('nu-up', nu); // (a screen of the new parts, nui.js: the HUD is put away behind it - css/nui.css)
  };
  UI.init = function () {
    P = G.player;
    UI.fontsReady = UI.warmFonts(); // (the start waits for it a while behind the loading screen: game.js)
    UI.el = {
      hud: $('hud'), hpBar: $('hp-bar'), hpFill: $('hp-fill'), hpTrail: $('hp-trail'), hpText: $('hp-text'), osFill: $('os-fill'), coinVal: $('coin-val'), coins: $('coins'), coinPops: $('coin-pops'),
      runMeta: $('run-meta'), wName: $('weapon-name'), wAtts: $('weapon-atts'), ammoMag: $('ammo-mag'), ammoMax: $('ammo-max'), ammo: $('ammo'), reloadBar: $('reload-bar'), wSlots: $('weapon-slots'),
      abilityRow: $('ability-row'), itemRow: $('item-row'), buffs: $('hud-buffs'), tempfx: $('tempfx'), feed: $('feed'), toasts: $('toasts'), interact: $('interact-panel'),
      boss: $('bossbar'), bossName: $('boss-name'), bossFill: $('boss-fill'), bossTrail: $('boss-trail'), bossShield: $('boss-shield'), bossShieldFill: $('boss-shield-fill'), bossPhase: $('boss-phase'),
      banner: $('banner'), areaTitle: $('area-title'), areaSub: $('area-sub'), objective: $('objective'), crosshair: $('crosshair'), hitmarker: $('hitmarker'), mirX: $('mir-x'), dirind: $('dirind'),
      grappleInd: $('grapple-ind'), pileInd: $('pile-ind'), dmgFlash: $('dmg-flash'), lowhp: $('lowhp'), scope: $('scope-overlay'), speed: $('speedlines'), screens: $('screens'), fade: $('fade'),
      statusOv: $('status-overlay'), tint: $('status-tint'), compass: $('compass-strip'), fps: $('fps'), spd: $('spd'),
    };
    UI.speedCtx = UI.el.speed.getContext('2d');
    const tt = document.createElement('div'); tt.id = 'tooltip'; tt.style.display = 'none'; document.body.appendChild(tt); UI.tt = tt;
    document.addEventListener('mousemove', (e) => {
      if (G.input.locked) { tt.style.display = 'none'; return; }
      const t = e.target.closest && e.target.closest('[data-tip]');
      if (!t) { tt.style.display = 'none'; return; }
      tt.classList.toggle('nu', t.hasAttribute('data-nu') || !!t.closest('.nu'));
      tt.innerHTML = t.getAttribute('data-tip');
      tt.style.setProperty('--rc', t.getAttribute('data-rc') || 'var(--line)');
      tt.style.display = 'block';
      const [mx, my] = UI.tipEdge && tt.classList.contains('nu') ? UI.tipEdge() : [10, 10]; // (the new screens: no further out than their own words, nuimenu.js)
      const x = Math.min(window.innerWidth - tt.offsetWidth - mx, e.clientX + 16), y = Math.min(window.innerHeight - tt.offsetHeight - my, e.clientY + 16);
      tt.style.left = x + 'px'; tt.style.top = y + 'px';
    });
    UI.dirHits = [];
    // what is up in #screens, marked on the page for the style sheets (a mark, not a :has of #app - that wraps the whole page): any screen
    // (scr-up), a dimmed or solid one (scr-dim: the HUD's columns hidden, hud.css), the skill tome's live screen (scr-tome, style.css).
    // (the status sheet is not in #screens: its own mark, scr-sheet, is set by UI.statusOverlay)
    // Kept by an observer, so a screen put or taken away from anywhere is followed; UI.screen and clearScreen set it at once too
    new MutationObserver(scrMarks).observe(UI.el.screens, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
    scrMarks();
    UI.buildAbilityRow();
    if (G.HudLay) G.HudLay.init(); // (the HUD's columns: hudlay.js)
  };

  // The faces come from the net in pieces, a piece when a character of it is first shown - and the page lays its text out again when the
  // piece arrives, in the middle of whatever is happening. So every character the game can show is asked for at once, at the start: the
  // characters are read out of the game's own scripts (already in the browser's cache) and out of the page.
  UI.warmFonts = async function () {
    // (not on a phone: fetching every piece at once there held the game up far longer than the pieces arriving one by one ever did)
    if (window.G_MOBILE || !document.fonts || !document.fonts.load || !window.fetch) return;
    try {
      const set = new Set(), eat = (t) => { for (const ch of t) if (ch.charCodeAt(0) > 0x2000) set.add(ch); };
      const srcs = Array.from(document.scripts).map((e) => e.src).filter((u) => u && u.indexOf(location.origin) === 0);
      const texts = await Promise.all(srcs.map((u) => fetch(u, { cache: 'force-cache' }).then((r) => r.text()).catch(() => '')));
      for (const t of texts) eat(t);
      eat(document.documentElement.innerHTML);
      const text = Array.from(set).join(''), latin = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+-%/.,:x';
      const faces = [["500 16px 'Shippori Mincho'", text], ["700 16px 'Shippori Mincho'", text], ["400 16px 'Zen Antique'", text],
        ['500 16px Spectral', latin], ['700 16px Spectral', latin], ['700 16px Cinzel', latin], ['900 16px Cinzel', latin], ["900 16px 'Cinzel Decorative'", latin]];
      await Promise.all(faces.map((f) => document.fonts.load(f[0], f[1]).catch(() => null)));
    } catch (e) { /* (no net, or a browser without it: the faces then come as they are needed, or the fallbacks stand) */ }
  };

  // ---------------- small helpers ----------------
  // the category of a boon as a label; the trade-off ("代償") and curse categories are marked as warnings so the player notices them
  UI.catLabel = (cat, suffix) => { const c = G.BUFF_CAT[cat]; if (!c) return ''; const t = `${c.icon} ${c.name}${suffix || ''}`; return cat === 'trade' || cat === 'curse' ? `<b class="cat-warn">${t}</b>` : t; };
  // (the new screens': what every other tip of theirs has - the name, its rarity and kind, what it does, a skill's recharge)
  function nuTip(N, o, extra) {
    const NP = G.NuPick, E = G.Elem, el = E && (o.kind === 'weapon' || o.kind === 'melee') && E.BY[o.el], tg = !el && E && E.tagOf(o);
    const kind = o.kind === 'buff' ? NP.kindWord(o) : o.kind === 'attachment' ? `アタッチメント（${G.ATT_SLOTS[o.slot].name}）` : o.kind === 'skill' ? (o.ult ? 'アルティメット' : 'スキル') : o.kind === 'item' ? G.ITEM_CAT[o.cat].name : G.ARMOR_BY_ID[o.id] ? G.ARMOR_SLOT_BY_ID[o.slot].name : o.cat || '';
    const cd = o.kind !== 'skill' ? '' : o.own ? `<div>消費 ${G.ownCost(o)}</div>` : `<div>クールタイム ${Math.round(o.cd * (o.ult ? 1 : G.abilities.SKILL_CD_MUL))}秒</div>`;
    const tr = o.kind === 'weapon' || o.kind === 'melee' ? (G.NuTag || G.SP.NT).effect(o) : null, own = tr && tr.text ? `<div>${tr.name ? `<b>${U.esc(tr.name)}</b>　` : ''}${U.descHTML(tr.text)}</div>` : '', more = tr ? tr.more.map((p) => `<div>${U.descHTML(p.t)}</div>`).join('') : '';
    const say = o.kind === 'skill' ? G.abilities.saysOf(o) : o.kind === 'buff' ? NP.descOf(o) : tr ? tr.desc : o.desc;
    return N.tipHTML(o.name, [N.rarName(o.rarity), kind, el ? `${el.name}属性` : ''].filter(Boolean).join('・') + G.Labels.html(o), own + more + (say ? U.descHTML(say) : '') + (tg ? `<div>${E.chip(tg)}</div>` : '') + cd + (extra || ''));
  }
  UI.tipFor = function (o, extra) {
    if (!o) return '';
    const N = G.NUI; if (N && N.on) return nuTip(N, o, extra);
    const rar = G.RARITY[o.rarity];
    const cat = o.kind === 'buff' ? (G.BUFF_CAT[o.cat] ? UI.catLabel(o.cat, '加護') : '加護') : o.kind === 'weapon' ? '🔫 ' + o.cat : o.kind === 'attachment' ? G.ATT_SLOTS[o.slot].icon + ' アタッチメント / ' + G.ATT_SLOTS[o.slot].name : o.kind === 'skill' ? '🔮 スキル（CT ' + Math.round(o.cd * G.abilities.SKILL_CD_MUL) + '秒）' : o.kind === 'item' ? G.ITEM_CAT[o.cat].icon + ' ' + G.ITEM_CAT[o.cat].name : '';
    const elL = (o.kind === 'weapon' || o.kind === 'melee') && o.el && G.Elem && G.Elem.BY[o.el] ? `<div style="margin-top:4px;color:${G.Elem.BY[o.el].col}">${G.Elem.BY[o.el].icon} ${G.Elem.BY[o.el].name}属性</div>` : '';
    const tg = !elL && G.Elem && G.Elem.tagOf(o), tgL = tg ? `<div style="margin-top:4px">${G.Elem.chip(tg)} <span style="color:var(--dim);font-size:12px">${o.kind === 'attachment' && o.slot === 'core' ? '装着した武器の攻撃に付く' : o.kind === 'attachment' || o.kind === 'weapon' ? '状態異常と一緒に付く' : '当たった敵に付く'}</span></div>` : '';
    return `<div class="tt-name">${o.icon || ''} ${U.esc(o.name)}</div><div class="tt-cat">${rar ? rar.name + ' · ' : ''}${cat}</div>${elL}${tgL}<div style="margin-top:6px">${U.descHTML(o.kind === 'skill' ? G.abilities.saysOf(o) : o.desc)}</div>${extra || ''}`;
  };
  UI.tipAttr = (o, extra) => `data-tip="${UI.tipFor(o, extra).replace(/"/g, '&quot;')}" data-rc="${R(o.rarity)}"${G.NUI && G.NUI.on ? ' data-nu="1"' : ''}`;
  UI.toast = function (text, cls) {
    const d = document.createElement('div'); d.className = 'toast ' + (cls || ''); d.textContent = text;
    UI.el.toasts.appendChild(d);
    while (UI.el.toasts.children.length > 2) UI.el.toasts.firstChild.remove();
    setTimeout(() => d.remove(), 3100);
  };
  let lastSmall = '', lastSmallT = 0;
  UI.toastSmall = function (text) {
    const now = performance.now();
    if (text === lastSmall && now - lastSmallT < 1200) return;
    lastSmall = text; lastSmallT = now;
    UI.toast(text, 'small');
  };
  UI.feed = function (text, cls) {
    const d = document.createElement('div'); d.className = cls || ''; d.textContent = text;
    UI.el.feed.appendChild(d);
    while (UI.el.feed.children.length > 6) UI.el.feed.firstChild.remove();
    setTimeout(() => d.remove(), 3000);
  };
  UI.coinPop = function (a, reason) {
    const d = document.createElement('div'); d.textContent = '+' + U.fmt(a) + (reason ? ' ' + reason : '');
    UI.el.coinPops.appendChild(d); setTimeout(() => d.remove(), 1100);
    // the purse's bump from its start again, without reading its size to restart it (that laid the whole page out on the spot, in the
    // middle of a guardian's fall). The class comes off when the bump ends; one still running comes off now and goes back on next frame
    // (one put on since the last frame has not started yet: it starts as it is).
    const c = UI.el.coins;
    if (!c._bumpW) { c._bumpW = true; const off = (e) => { if (e.target === c && e.animationName === 'bump') c.classList.remove('bump'); }; c.addEventListener('animationend', off); c.addEventListener('animationcancel', off); }
    if (!c.classList.contains('bump')) { c.classList.add('bump'); c._bumpNew = true; requestAnimationFrame(() => { c._bumpNew = false; }); }
    else if (!c._bumpNew) { c.classList.remove('bump'); c._bumpNew = true; requestAnimationFrame(() => { c.classList.add('bump'); requestAnimationFrame(() => { c._bumpNew = false; }); }); }
  };
  UI.hitMarker = function (kind) {
    const h = UI.el.hitmarker;
    h.className = kind || '';
    // the same fade as the old transitions (opacity 1 -> 0 in .25 s, the scale back to 1 in .2 s, both 'ease'), played as animations
    // started again: no read of the layout to restart a transition (it laid the page out once per pellet that hit)
    if (h._hmA) { h._hmA.cancel(); h._hmB.cancel(); }
    h.style.transition = 'none'; h.style.opacity = 0; h.style.transform = 'scale(1)';
    h._hmA = h.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 250, easing: 'ease' });
    h._hmB = h.animate([{ transform: kind === 'kill' ? 'scale(1.4)' : 'scale(1.1)' }, { transform: 'scale(1)' }], { duration: 200, easing: 'ease' });
    G.sfx.hitConfirm(kind === 'kill');
  };
  UI.damageFlash = function (k, srcPos) {
    const f = UI.el.dmgFlash;
    // (as the old transition: from the flash's strength to 0 in .5 s, 'ease' - an animation started again, no read of the layout)
    if (f._dfA) f._dfA.cancel();
    f.style.transition = 'none'; f.style.opacity = 0;
    f._dfA = f.animate([{ opacity: Math.min(0.9, 0.3 + k * 0.6) }, { opacity: 0 }], { duration: 500, easing: 'ease' });
    if (srcPos) {
      const d = document.createElement('div'); d.className = 'di';
      UI.el.dirind.appendChild(d);
      UI.dirHits.push({ el: d, pos: srcPos.clone ? srcPos.clone() : srcPos, t: 1.2 });
    }
  };
  // the flask filled again (js/flask.js F.refill): its tile flares, a slow warm glow round the screen's edge
  UI.flaskFill = function () {
    const el = UI.flEl; if (el) { el.classList.remove('fl-fill'); void el.offsetWidth; el.classList.add('fl-fill'); clearTimeout(el._flT); el._flT = setTimeout(() => el.classList.remove('fl-fill'), 1800); }
    const f = UI.el.tint; f.style.background = 'radial-gradient(ellipse at center, rgba(90,40,20,0) 55%, rgba(120,58,26,0.32) 100%)';
    f.style.transition = 'none'; f.style.opacity = 1; void f.offsetWidth; f.style.transition = 'opacity 1.4s'; f.style.opacity = 0;
  };
  UI.healFlash = function () {
    const f = UI.el.tint; f.style.background = 'radial-gradient(ellipse at center, rgba(40,120,40,0) 50%, rgba(60,160,60,0.35) 100%)';
    f.style.transition = 'none'; f.style.opacity = 1; void f.offsetWidth; f.style.transition = 'opacity .6s'; f.style.opacity = 0;
  };
  // 血の昂り (突撃兵): a kill heals and hastens. The amount rises from the HP bar, the bar flares, the whole screen flashes green for a moment
  // (the red edge that stays while the speed lasts is clsHud's)
  UI.bloodRush = function (healed) {
    const hw = document.getElementById('hp-wrap');
    if (hw && healed > 0) {
      const pop = document.createElement('div'); pop.className = 'rush-pop'; pop.textContent = `🩸 +${healed}`;
      hw.appendChild(pop); setTimeout(() => pop.remove(), 1200);
      hw.classList.remove('rush-heal'); void hw.offsetWidth; hw.classList.add('rush-heal');
    }
    let v = UI._rushEl;
    if (!v || !v.isConnected) { v = UI._rushEl = document.createElement('div'); v.id = 'rush-veil'; (UI.el.hud || document.body).appendChild(v); }
    let g = UI._rushGreen;
    if (!g || !g.isConnected) { g = UI._rushGreen = document.createElement('div'); g.id = 'rush-green'; (UI.el.hud || document.body).appendChild(g); }
    g.classList.remove('kick'); void g.offsetWidth; g.classList.add('kick');
  };
  // 全力疾走 (突撃兵) full: the bar jumps and throws a streak out to each side, the view's sides flare amber (a fainter glow stays: clsHud)
  UI.dashFull = function () {
    const hud = document.getElementById('hud'); if (!hud) return;
    let v = UI._dashVeil, b = UI._dashBurst; const db = UI._dashEl;
    if (!v || !v.isConnected) { v = UI._dashVeil = document.createElement('div'); v.id = 'dash-veil'; hud.appendChild(v); }
    if (!b || !b.isConnected) { b = UI._dashBurst = document.createElement('div'); b.id = 'dash-burst'; b.innerHTML = '<b></b><b></b>'; hud.appendChild(b); }
    b.classList.toggle('ads', G.weapons.adsT > 0.5);
    for (const el of [v, b, db]) if (el) el.classList.remove('kick');
    void b.offsetWidth;
    for (const el of [v, b, db]) if (el) el.classList.add('kick');
  };
  UI.whiteFlash = function (k) {
    const f = UI.el.tint; f.style.background = '#fff';
    f.style.transition = 'none'; f.style.opacity = k; void f.offsetWidth; f.style.transition = 'opacity 1.6s'; f.style.opacity = 0;
  };
  UI.fadeFlash = function () { const f = UI.el.fade; f.classList.add('on'); setTimeout(() => f.classList.remove('on'), 250); };
  const TINTS = { chrono: 'radial-gradient(ellipse at center, rgba(60,80,140,0) 40%, rgba(80,100,180,0.4) 100%)', cloak: 'radial-gradient(ellipse at center, rgba(40,40,60,0) 40%, rgba(40,40,70,0.55) 100%)', rage: 'radial-gradient(ellipse at center, rgba(140,20,0,0) 50%, rgba(160,30,0,0.35) 100%)', web: 'radial-gradient(ellipse at center, rgba(200,200,200,0) 40%, rgba(220,220,220,0.35) 100%)', rewind: 'radial-gradient(ellipse at center, rgba(80,120,180,0.2) 20%, rgba(80,120,200,0.5) 100%)' };
  UI.tint = function (k, dur) {
    UI.tintT = dur; UI.tintK = k;
    const f = UI.el.tint; f.style.transition = 'opacity .3s'; f.style.background = TINTS[k] || 'none'; f.style.opacity = 1;
  };
  // ---- time slowing / stopping (chrono, time stop, the item, the hourglass, the ADS perk): one effect for all of them, scaled by how strong the slowdown is.
  // a bluish, desaturated frame with a ripple that keeps rolling out, a burst when it starts, ticking and a low hum while it lasts (audio.js)
  UI.timeFx = function (target, dt) {
    const S = UI._tf || (UI._tf = { k: 0, on: false, tick: 0 });
    let el = UI._tfEl;
    if (!el) { el = UI._tfEl = document.createElement('div'); el.id = 'timefx'; UI.el.hud.appendChild(el); }
    const want = target > 0.05;
    const burst = (cls, ms) => { const b = document.createElement('div'); b.className = cls; UI.el.hud.appendChild(b); setTimeout(() => b.remove(), ms); };
    if (want && !S.on) {
      S.on = true; S.k = target; S.tick = 0.25;
      // only a full time stop gets the burst and the rolling ripple; a plain slow-down is just a quiet blue frame and a softer sound
      if (target >= 0.94) {
        burst('tf-flash', 600); burst('tf-burst', 800); setTimeout(() => burst('tf-burst', 800), 140);
        if (P && G.fx) { G.fx.ring(P.pos.clone().setY(P.pos.y + 0.1), 16, 0x9fc0ff, 0.9); G.fx.flash(P.chestPos(), 0xcfe0ff, 70, 0.5, 20); }
        G.sfx.timeIn(target);
      } else { burst('tf-edge', 700); G.sfx.timeIn(target * 0.55); }
    } else if (!want && S.on) {
      S.on = false; if (S.strong) burst('tf-flash', 600); G.sfx.timeOut(S.strong ? S.k : S.k * 0.55);
    }
    if (S.on) {
      S.k = U.damp(S.k, target, 5, dt); S.strong = target >= 0.94;
      // faint rewinding-clock marks scattered over the screen (a few at a time, barely there)
      S.clk = (S.clk || 0) - dt;
      if (S.clk <= 0 && el.querySelectorAll('.tf-clk').length < (S.strong ? 9 : 6)) {
        S.clk = S.strong ? 0.4 : 0.75;
        const c = document.createElement('div'), sz = 26 + Math.random() * 30; c.className = 'tf-clk';
        c.style.cssText = `left:${(4 + Math.random() * 88).toFixed(1)}%;top:${(6 + Math.random() * 84).toFixed(1)}%;width:${sz.toFixed(0)}px;height:${sz.toFixed(0)}px;animation-duration:${(2.6 + Math.random() * 1.6).toFixed(1)}s`;
        c.innerHTML = '<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 24a16 16 0 1 1 5 11.5"/><path d="M7 15v9h9"/><path d="M24 15v9l6 4"/></svg>';
        el.appendChild(c); setTimeout(() => c.remove(), 4400);
      }
      el.style.opacity = String(S.strong ? 1 : Math.min(0.75, 0.2 + 0.7 * S.k)); el.classList.toggle('stop', S.strong);
      S.tick -= dt; if (S.tick <= 0) { S.tick = 0.65 + 0.7 * S.k; G.sfx.timeTick(S.k); }
      G.sfx.timeDrone(S.k);
    } else el.style.opacity = '0';
  };
  UI.scope = function (on, kind) {
    const el = UI.el.scope;
    if (kind && el.dataset.kind !== kind) {
      el.dataset.kind = kind;
      if (kind === 'x8' && !el.querySelector('.x8') && G.Optics) { const d = document.createElement('div'); d.className = 'x8'; d.innerHTML = G.Optics.x8Svg(); el.appendChild(d); UI._x8rng = d.querySelector('.x8rng'); }
    }
    // (called every frame: the DOM is written only when it changes)
    const o = on ? '1' : '0'; if (el.style.opacity !== o) el.style.opacity = o;
    // (through the HUD's own write cache, sStyle: written past it, the crosshair stayed hidden after the scope was let go - the HUD's
    // next write of the same opacity it had before was skipped as unchanged)
    if (on) sStyle(UI.el.crosshair, 'opacity', 0);
  };
  UI.scopeRange = function (txt, foe) { const t = UI._x8rng; if (!t) return; if (t.textContent !== txt) t.textContent = txt; const c = foe ? '#ff5038' : '#ffb040'; if (t.getAttribute('fill') !== c) t.setAttribute('fill', c); };
  // (set every frame from the player's own state, player.js update: the DOM is touched only when it changes)
  UI.pileIndicator = function (on) { on = !!on; if (UI._pileOn === on) return; UI._pileOn = on; UI.el.pileInd.classList.toggle('hidden', !on); };
  UI.grappleHint = function (pv, state, cd) {
    const ch = UI.el.crosshair, gi = UI.el.grappleInd;
    const ok = !!(pv && pv.ok && state === 'none' && cd <= 0);
    // (every frame: the classes are touched only when they change)
    if (UI._grOk !== ok) { UI._grOk = ok; ch.classList.toggle('grapple-ok', ok); }
    if (!UI._grHid) { UI._grHid = true; gi.classList.remove('show'); }
  };
  UI.speedLines = function (k) {
    const c = UI.el.speed, g = UI.speedCtx;
    if (k <= 0.01) { if (c.style.opacity !== '0') { c.style.opacity = 0; } return; }
    if (c.width !== window.innerWidth >> 1) { c.width = window.innerWidth >> 1; c.height = window.innerHeight >> 1; }
    c.style.opacity = Math.min(0.85, k);
    g.clearRect(0, 0, c.width, c.height);
    const cx = c.width / 2, cy = c.height / 2, R0 = Math.min(cx, cy) * 0.55, R1 = Math.hypot(cx, cy);
    g.strokeStyle = 'rgba(255,255,255,0.22)';
    for (let i = 0; i < 36; i++) {
      const a = Math.random() * Math.PI * 2, r0 = R0 + Math.random() * R0 * 0.6;
      g.lineWidth = 0.5 + Math.random() * 1.2;
      g.beginPath(); g.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0); g.lineTo(cx + Math.cos(a) * R1, cy + Math.sin(a) * R1); g.stroke();
    }
  };

  // ---------------- HUD refresh ----------------
  UI.refreshWeapon = function () {
    const w = P.weapon;
    const md = P.melee && P.melee.def;
    if (!w && !(P.meleeMode && md)) return;
    if (P.meleeMode && md) {
      UI.el.wName.innerHTML = `<span style="color:${R(md.rarity)}">${md.icon} ${U.esc(md.name)}</span>${G.Elem.badge(P.melee, 'in')} <span style="font-size:11px;color:var(--dim)">左：連撃 右：重撃</span>`;
      UI.el.wAtts.innerHTML = '';
    } else {
      UI.el.wName.innerHTML = `<span style="color:${R(w.def.rarity)}">${w.def.icon} ${U.esc(w.def.name)}</span>${G.Elem.badge(w, 'in')}${w.def.trait ? ' <span title="">' + G.WEAPON_TRAITS[w.def.trait].icon + '</span>' : ''}`;
      UI.el.wAtts.innerHTML = Object.keys(G.ATT_SLOTS).map((s) => w.atts[s] ? G.ATT_BY_ID[w.atts[s]].icon : '').join('');
    }
    const n = P.stats.weaponSlots;
    // (the slots are put in place, UI.put: a slot pressed with the pointer let out - freeptr.js - stays the same node)
    let sh = '';
    // (a slot with a key of its own - the first three, weapon 1 / 2 / the melee weapon - carries its number in data-w; the key shown is the one bound to it now)
    // (a gun's slot carries its place among the guns carried in data-g: UI.qsFill)
    const slot = (n, html, active, g) => { const dg = g >= 0 ? ` data-g="${g}"` : ''; sh += n ? `<div class="wslot${active ? ' active' : ''}" data-w="${n}"${dg}><b>${G.input.tagName('w' + n)}</b>${html}</div>` : `<div class="wslot${active ? ' active' : ''}"${dg}><b>⇕</b>${html}</div>`; };
    // slots in key order (hold a number key to rearrange); free gun slots are listed last
    const o = G.weapons.order();
    const empty = '<span style="opacity:.5">空き</span>';
    let free = Math.max(0, n - P.weapons.length);
    o.forEach((t, i) => {
      if (!t) { if (free > 0) { free--; slot(i < 3 ? i + 1 : 0, empty, false); } return; }
      const lab = t === 'm' ? (md ? md.icon + ` <span class="wn">${U.esc(md.name)}</span>` + G.Elem.badge(P.melee, 'in') : '') : t.def.icon + ` <span class="wn">${U.esc(t.def.name)}</span>` + G.Elem.badge(t, 'in');
      slot(i < 3 ? i + 1 : 0, lab, t === 'm' ? P.meleeMode : !P.meleeMode && t === P.weapon, t === 'm' ? -1 : P.weapons.indexOf(t));
    });
    for (; free > 0; free--) slot(0, empty, false);
    UI.put(UI.el.wSlots, sh);
    G.Dur.hud();
  };
  // 早替え (兵士, classes.js): a gun put away has just been filled - its slot in the list lights up a moment
  UI.qsFill = function (w) {
    const i = P.weapons.indexOf(w), box = UI.el.wSlots; if (i < 0 || !box) return;
    const el = box.querySelector(`.wslot[data-g="${i}"]`); if (!el) return;
    el.classList.remove('qsfill'); void el.offsetWidth; el.classList.add('qsfill');
  };
  // tile icons: only touch the DOM when the icon really changes (the icon layer swaps characters for drawings)
  UI.setIc = (el, v) => { const ic = el.querySelector('.ic'); v = String(v); if (ic._v !== v) { ic._v = v; ic.textContent = v; } };
  // the element mark in a tile's corner (o: a skill / grenade / weapon, or null)
  UI.setEl = (el, o) => { const e = (o && G.Elem && (typeof o === 'string' ? o : G.Elem.tagOf(o))) || null; if (el._elT === e) return; el._elT = e; const b = el.querySelector(':scope > .elb'); if (b) b.remove(); if (e) el.insertAdjacentHTML('beforeend', G.Elem.badge(e)); };
  // ---- the grenade launcher's round, under the ammo while one is in hand: the throwable chosen with T (it is what it fires), and how
  // many are left (∞ the 擲弾兵's fragmentation grenades; none: red). weapons.js W.glNext ----
  // 可変スコープ: its two powers beside the lens for a moment, as the eye comes to it and whenever it is switched - the one in use lit, by the
  // other the key that goes over to it (a phone has a button for that)
  let vrEl = null, vrT = 0, vrAim = false;
  UI.varioHud = function (w, ws, P) {
    const aim = !!(w && ws && ws.vario && !P.meleeMode && G.weapons.adsT > 0.6 && G.weapons.isScoped);
    if (!vrEl && !aim) return;
    if (!vrEl) { vrEl = document.createElement('div'); vrEl.id = 'vario'; vrEl.innerHTML = '<div><b></b><kbd></kbd></div><div><b></b><kbd></kbd></div>'; document.getElementById('crosshair').after(vrEl); }
    if (aim && (!vrAim || (G.weapons.varioT || 0) > vrT)) {
      vrT = G.game.time; const far = !!w.farSight, key = document.documentElement.classList.contains('m') ? '' : G.K('sprint'), r = vrEl.children;
      [[ws.vario, far], [ws.near, !far]].forEach(([n, on], i) => { r[i].className = on ? 'on' : ''; r[i].children[0].textContent = n + '倍'; r[i].children[1].textContent = on ? '' : key; });
      vrEl.style.left = `calc(50% + ${(G.Optics.LENS_Q.vario * 50 + 3.4).toFixed(1)}vh + 14px)`;
    }
    vrAim = aim; const t = G.game.time - vrT; vrEl.style.opacity = aim ? Math.max(0, Math.min(1, (1.7 - t) / 0.35)).toFixed(2) : '0';
  };
  UI.glRound = function () {
    const wi = UI._glWi || (UI._glWi = document.getElementById('weapon-info')); if (!wi) return;
    let el = UI._glEl;
    const nx = G.weapons.glNext ? G.weapons.glNext() : null;
    if (!nx) { if (el && el._k !== '') { el._k = ''; el.style.display = 'none'; } return; }
    if (!el) {
      el = UI._glEl = document.createElement('div'); el.id = 'gl-round';
      el.innerHTML = '<span class="gl-l">弾</span><span class="ic"></span><span class="gl-n"></span><span class="gl-c"></span>';
      const am = document.getElementById('ammo'); if (am && am.parentNode === wi) am.after(el); else wi.appendChild(el);
    }
    const [id, n] = nx, it = G.ITEM_BY_ID[id], k = id + ':' + n;
    if (el._k === k) return;
    el._k = k; el.style.display = '';
    UI.setIc(el, it ? it.icon : '💣');
    el.querySelector('.gl-n').textContent = it && n > 0 ? it.name : '投擲物なし';
    el.querySelector('.gl-c').textContent = n === Infinity ? '×∞' : '×' + (n || 0);
    el.classList.toggle('none', !(n > 0));
  };
  // ---- 無尽's heat in place of the rounds (weapons.js W.HEAT): a bar under the gun's name that warms from amber to red, and 過熱 while
  // it is locked (the bar running down to nothing is the time left); an arc by the crosshair while it is hot, so it can be read without
  // looking away. Made once; written only when what it shows has changed (a step of 1%, a change of state) ----
  const HEAT_COL = [[0, [232, 192, 112]], [0.55, [255, 150, 60]], [0.8, [255, 84, 44]], [1, [255, 44, 30]]];
  const heatCol = (k) => { for (let i = 1; i < HEAT_COL.length; i++) { const [a, ca] = HEAT_COL[i - 1], [b, cb] = HEAT_COL[i]; if (k <= b) { const f = (k - a) / (b - a); return `rgb(${ca.map((c, j) => Math.round(c + (cb[j] - c) * f)).join(',')})`; } } return 'rgb(255,44,30)'; };
  UI.heatHud = function (w, on) {
    let H = UI._heat;
    if (!on) { if (H && H.on) { H.on = false; H.g.style.display = 'none'; H.arc.style.opacity = '0'; H.arcOn = false; UI.el.ammo.style.display = ''; } return; }
    if (!H) {
      const wi = document.getElementById('weapon-info'), hud = document.getElementById('hud'); if (!wi || !hud) return;
      const g = document.createElement('div'); g.id = 'heat-gauge';
      g.innerHTML = '<span class="hg-l">熱</span><span class="hg-bar"><i></i></span><b class="hg-s"></b>';
      const am = UI.el.ammo; if (am && am.parentNode === wi) am.after(g); else wi.appendChild(g);
      const arc = G.Sights.make('heat-arc', 'right'); arc.classList.add('on'); arc.style.opacity = '0';
      H = UI._heat = { g, arc, fill: g.querySelector('.hg-bar i'), st: g.querySelector('.hg-s'), af: arc._f, on: false, q: -1, over: null, arcOn: false };
    }
    if (!H.on) { H.on = true; H.g.style.display = ''; UI.el.ammo.style.display = 'none'; H.q = -1; H.over = null; }
    const over = w.overheat > 0, k = Math.max(0, Math.min(1, w.heat || 0)), q = Math.round(k * 100);
    if (over !== H.over) { H.over = over; H.g.classList.toggle('over', over); H.arc.classList.toggle('over', over); H.st.textContent = over ? '過熱' : ''; H.q = -1; }
    if (q !== H.q) {
      H.q = q; const c = over ? '' : heatCol(k);
      H.fill.style.width = q + '%'; H.fill.style.background = c; G.Sights.set(H.arc, q / 100); H.af.style.stroke = c;
      H.g.classList.toggle('hot', !over && k >= 0.75);
    }
    const arcOn = over || k >= 0.5; sClass(H.arc, 'in', P.cls === 'para' || P.cls === 'rider');
    if (arcOn !== H.arcOn) { H.arcOn = arcOn; H.arc.style.opacity = arcOn ? '1' : '0'; }
  };
  UI.buildAbilityRow = function () {
    const row = UI.el.abilityRow; row.innerHTML = '';
    UI.abEls = [];
    const mk = (key, small) => { const d = document.createElement('div'); d.className = 'ab' + (small ? ' small' : ''); d.innerHTML = `<span class="key">${key}</span><span class="ic"></span><div class="cd"></div><div class="cdt"></div><span class="cnt"></span><div class="bar"></div>`; return d; };
    const n = P.skills ? P.skills.length : 5, keys = Array.from({ length: n }, (_, i) => G.input.tagName('skill' + (i + 1))); // (the tiles' short key tags: the thumb button as M4)
    // Q = ultimate (big, gold), then the four skills (X/Z/V and the thumb button) and the pile driver (also a skill), then the grapple
    for (let i = 0; i < n; i++) { const d = mk(keys[i]); if (i === 0) { d.classList.add('ult'); d.insertAdjacentHTML('beforeend', '<span class="ulttag">ULT</span>'); } row.appendChild(d); UI.abEls.push(d); if (i === 0) row.insertAdjacentHTML('beforeend', '<span class="ab-sep"></span>'); }
    UI.pileEl = mk(G.input.tagName('crouch')); UI.pileEl.classList.add('pileab'); UI.pileEl.title = `パイルドライバー：空中で${G.input.keyName('crouch')}`; UI.setIc(UI.pileEl, '🔨'); row.appendChild(UI.pileEl);
    // (急加速, for who has it: js/para.js)
    UI.dsEl = mk(G.input.tagName('sprint')); UI.dsEl.classList.add('dashab'); UI.dsEl.style.display = 'none'; if (G.Classes && G.Classes.PERK.para_2a) UI.setIc(UI.dsEl, G.Classes.PERK.para_2a.icon); row.appendChild(UI.dsEl);
    row.insertAdjacentHTML('beforeend', '<span class="ab-sep"></span>');
    UI.grEl = mk(G.input.tagName('grapple')); UI.setIc(UI.grEl, '⚓'); row.appendChild(UI.grEl);
    const irow = UI.el.itemRow; irow.innerHTML = '';
    UI.gnEl = mk(G.input.tagName('grenade'), true); irow.appendChild(UI.gnEl);
    // the flask (js/flask.js): a tile a size up from the others, its key, the bottle drawn in it (flaskGlass: the draught's level in the
    // glass, a line on the glass between one draught and the next) and the count under it
    UI.flEl = mk(G.input.tagName('flask'), true); UI.flEl.classList.add('flask'); UI.flEl.title = '薬瓶';
    // (and in its top right corner, while kits are carried - js/flask.js G.Medkit - the kit's drawing and how many: lit when the key uses it)
    UI.flEl.insertAdjacentHTML('beforeend', '<span class="fl-glass"></span><span class="fl-kit"><i></i><b></b></span>'); irow.appendChild(UI.flEl); UI.flEl._fs = ''; UI.flEl._lv = ''; UI.flEl._mx = 0;
    UI.itEls = [];
    for (const [si, S] of G.ITEM_SLOTS.entries()) { const d = mk(G.input.tagName('item' + (si + 1)), true); d.title = S.name; d.insertAdjacentHTML('beforeend', `<span class="slotcap">${S.icon}</span>`); irow.appendChild(d); UI.itEls.push(d); }
  };
  // ---- big timer for the shooting gallery ----
  UI.trialClock = function (left, dur) {
    let el = document.getElementById('trial-clock');
    if (left < 0) { if (el) el.remove(); const v = document.getElementById('trial-vig'); if (v) v.remove(); return; }
    if (!el) { el = document.createElement('div'); el.id = 'trial-clock'; el.innerHTML = '<div class="tc-ring"></div><b></b>'; UI.el.hud.appendChild(el); }
    let vig = document.getElementById('trial-vig');
    if (!vig) { vig = document.createElement('div'); vig.id = 'trial-vig'; document.body.appendChild(vig); }
    const frac = Math.max(0, left / dur), urgent = left <= 5, warn = left <= 10;
    const col = urgent ? '#ff4030' : warn ? '#ffb040' : '#f1d79b';
    el.querySelector('b').textContent = left > 0 ? left.toFixed(left < 10 ? 1 : 0) : '0';
    el.style.setProperty('--c', col); el.style.setProperty('--p', (frac * 100).toFixed(1) + '%');
    const beat = 1 - (left % 1);
    el.style.transform = `translateX(-50%) scale(${warn ? 1 + Math.pow(beat, 6) * (urgent ? 0.28 : 0.14) : 1})`;
    vig.style.opacity = urgent ? (0.35 + Math.pow(beat, 4) * 0.5).toFixed(2) : warn ? (0.15 + Math.pow(beat, 6) * 0.2).toFixed(2) : 0;
    vig.style.boxShadow = `inset 0 0 220px 60px ${urgent ? 'rgba(255,40,20,0.75)' : 'rgba(255,170,40,0.6)'}`;
  };
  // ---- the wheel's shape: a hub in the middle and one cut-stone shard per entry around it, a gap between the shards.
  // Every shard is a symmetric ring sector, the gaps are even and run from the centre; both rims are true circles. ----
  const WH = { hub: 74, in: 90, out: 190, gap: 6, shift: 0 };
  function wheelShapes(n) {
    const clip = (poly, px, py, nx, ny) => { // keep what lies on the side of the line (px,py) that (nx,ny) points to
      const out = [];
      for (let i = 0; i < poly.length; i++) {
        const A = poly[i], B = poly[(i + 1) % poly.length];
        const da = (A[0] - px) * nx + (A[1] - py) * ny, db = (B[0] - px) * nx + (B[1] - py) * ny;
        if (da >= 0) out.push(A);
        if ((da >= 0) !== (db >= 0)) { const k = da / (da - db); out.push([A[0] + (B[0] - A[0]) * k, A[1] + (B[1] - A[1]) * k]); }
      }
      return out;
    };
    const step = Math.PI * 2 / n, paths = [], centers = [];
    // (one thing alone: the whole ring, parted by the same gap at its foot, the picture at its top)
    if (n === 1) {
      const rim = (r, k) => { const g = WH.gap / r, a = Math.PI / 2 + g + (Math.PI * 2 - 2 * g) * k; return (Math.cos(a) * r).toFixed(1) + ' ' + (Math.sin(a) * r).toFixed(1); }, L = [];
      for (let k = 0; k <= 100; k++) L.push(rim(WH.out, k / 100));
      for (let k = 100; k >= 0; k--) L.push(rim(WH.in, k / 100));
      return { paths: ['M' + L.join('L') + 'Z'], centers: [[0, -(WH.in + WH.out) / 2, 0, 0]] };
    }
    for (let i = 0; i < n; i++) {
      const a0 = -Math.PI / 2 + (i - 0.5) * step, a1 = a0 + step; // the shard of slot i lies between two boundary angles
      const pts = [];
      // outer rim, then inner rim (which follows the hub): both sampled finely so they read as circles
      const nOut = Math.max(8, Math.round(step / 0.06));
      for (let k = 0; k <= nOut; k++) { const a = a0 - 0.2 + (step + 0.4) * k / nOut; pts.push([Math.cos(a) * WH.out, Math.sin(a) * WH.out]); }
      const nIn = Math.max(8, Math.round(step / 0.06));
      for (let k = nIn; k >= 0; k--) { const a = a0 - 0.2 + (step + 0.4) * k / nIn; pts.push([Math.cos(a) * WH.in, Math.sin(a) * WH.in]); }
      let poly = pts;
      // boundary lines: shifted sideways (pinwheel); this shard keeps the near side of its two lines, with half a gap to spare
      for (const [a, sd] of [[a0, 1], [a1, -1]]) {
        const nx = -Math.sin(a), ny = Math.cos(a); // the normal points clockwise
        const o = WH.shift + (sd > 0 ? WH.gap : -WH.gap);
        poly = clip(poly, nx * o, ny * o, nx * sd, ny * sd);
      }
      // the pinwheel shift leaves each shard's middle a little off its slot angle: turn the shard (about the hub) until its middle sits exactly on it,
      // so the shards, the icons and the direction you aim at all line up and the spacing is even
      const ca = -Math.PI / 2 + i * step;
      const cen = (P) => { let A = 0, X = 0, Y = 0; for (let k = 0; k < P.length; k++) { const [x0, y0] = P[k], [x1, y1] = P[(k + 1) % P.length], c = x0 * y1 - x1 * y0; A += c; X += (x0 + x1) * c; Y += (y0 + y1) * c; } return [X / (3 * A), Y / (3 * A)]; };
      const [cx, cy] = cen(poly);
      const turn = ca - Math.atan2(cy, cx), ct = Math.cos(turn), st = Math.sin(turn);
      poly = poly.map((q) => [q[0] * ct - q[1] * st, q[0] * st + q[1] * ct]);
      paths.push('M' + poly.map((q) => q[0].toFixed(1) + ' ' + q[1].toFixed(1)).join('L') + 'Z');
      // (where the icon goes: the middle of the ring's width on the slot's angle. Not the shard's centroid - a wide shard's, with two
      // or three entries, lies near the inner rim)
      const rm = (WH.in + WH.out) / 2;
      centers.push([Math.cos(ca) * rm, Math.sin(ca) * rm, Math.cos(ca) * 9, Math.sin(ca) * 9]);
    }
    return { paths, centers };
  }
  function wheelHtml(n, head, cells) {
    const sh = wheelShapes(n), V = WH.out + 22;
    return `<svg class="iw-svg" viewBox="${-V} ${-V} ${V * 2} ${V * 2}" width="${V * 2}" height="${V * 2}"><circle class="iw-hub" r="${WH.hub}"/>` +
      sh.paths.map((d, i) => `<path class="iw-seg" data-i="${i}" d="${d}" style="--tx:${sh.centers[i][2]}px;--ty:${sh.centers[i][3]}px"/>`).join('') + '</svg>' +
      `<div class="iw-center">${head}<div class="iw-name"></div></div>` +
      cells.map((c, i) => `<div class="iw-it${c.sel ? ' sel' : ''}${c.empty ? ' empty' : ''}" data-i="${i}" style="left:${sh.centers[i][0]}px;top:${sh.centers[i][1]}px;--rc:${c.rc}"><span>${c.icon}</span><b>${c.sub}</b></div>`).join('');
  }
  // (the same wheel's drawing for other wheels: the calls' wheel, js/coop/callwheel.js)
  UI.wheelHtml = wheelHtml;
  // ---- radial item wheel (hold an item key) ----
  // (o: a wheel of things that are not items - the flask and the kit, js/flask.js: o.head its name, o.entry(id) what each shows)
  UI.itemWheel = function (slot, list, cur, o) {
    UI.itemWheelClose();
    const S = o ? { name: o.head, icon: '' } : slot === 'g' ? { name: '投擲物', icon: '💣' } : G.ITEM_SLOTS.find((s) => s.id === slot);
    const d = document.createElement('div'); d.id = 'iwheel';
    const n = list.length, R0 = 120;
    d.innerHTML = wheelHtml(n, `<div style="font-size:26px">${S.icon}</div><div>${S.name}</div>`, list.map((id) => {
      if (o) { const e = o.entry(id); return { sel: id === cur, rc: '#c9a46a', icon: e.icon, sub: e.sub }; }
      const it = G.ITEM_BY_ID[id];
      if (!it) return { empty: true, rc: '#6a5a40', icon: '', sub: '' }; // an empty cell keeps its place on the ring
      return { sel: id === cur, rc: R(it.rarity), icon: it.icon, sub: '×' + (slot === 'g' ? (G.abilities.grenHave(id) === Infinity ? '∞' : P.grenades[id]) : P.itemCount(id)) };
    }));
    UI.el.hud.appendChild(d);
    UI._iw = { list, sel: list.includes(cur) ? list.indexOf(cur) : Math.max(0, list.findIndex(Boolean)), vx: 0, vy: 0, el: d, ent: o ? o.entry : null };
    UI.itemWheelMove(0, 0);
  };
  UI.itemWheelMove = function (dx, dy) {
    const w = UI._iw; if (!w) return;
    w.vx = U.clamp(w.vx + dx, -160, 160); w.vy = U.clamp(w.vy + dy, -160, 160);
    if (Math.hypot(w.vx, w.vy) > 28) { let a = Math.atan2(w.vy, w.vx) + Math.PI / 2; if (a < 0) a += Math.PI * 2; w.sel = Math.round(a / (Math.PI * 2) * w.list.length) % w.list.length; }
    w.el.querySelectorAll('.iw-it, .iw-seg').forEach((e) => e.classList.toggle('sel', +e.dataset.i === w.sel));
    { const sg = w.el.querySelector(`.iw-seg[data-i="${w.sel}"]`), c = w.list[w.sel]; if (sg) { const t = w.ent ? null : (w.info ? G.weapons.tokInfo(c) : G.ITEM_BY_ID[c]); sg.style.setProperty('--rc', t ? R(t.rarity) : w.ent ? '#c9a46a' : '#f1d79b'); } }
    if (w.ent) { const e = w.ent(w.list[w.sel]); w.el.querySelector('.iw-name').innerHTML = `<b style="color:#e8d2a4">${U.esc(e.name)}</b><div class="iw-desc">${U.esc(e.desc)}</div>${e.side ? `<div class="iw-side">${e.side}</div>` : ''}`; return; }
    if (w.info) { w.el.querySelector('.iw-name').innerHTML = w.info(w.list[w.sel]); return; }
    const it = G.ITEM_BY_ID[w.list[w.sel]]; w.el.querySelector('.iw-name').innerHTML = it ? `<b style="color:${R(it.rarity)}">${it.name}</b><div class="iw-desc">${U.esc(U.hpText(it.desc))}</div>` : '';
  };
  UI.itemWheelClose = function () { const w = UI._iw; if (!w) return null; w.el.remove(); UI._iw = null; return w.list[w.sel]; };
  UI.abilityFlash = function (sk) {
    const i = P.skills.indexOf(sk); if (i < 0) return;
    const el = UI.abEls[i]; if (!el) return; el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash');
  };
  UI.abilityDeny = function (sk) { const i = P.skills.indexOf(sk); if (i >= 0 && UI.abEls[i]) { const el = UI.abEls[i]; el.style.transform = 'translateX(3px)'; setTimeout(() => el.style.transform = '', 80); } };
  UI.refreshItems = function () { UI._itemsDirty = true; };
  // change-only DOM writes: the HUD is refreshed every frame, but a write that changes nothing still costs (garbage, style work)
  const sText = (el, v) => { v = String(v); if (el._t !== v) { el._t = v; el.textContent = v; } };
  // the purse at the top right, while a screen over the run holds the game (the forge, a stall): coins spent there show
  // at once - UI.update, which keeps it, runs only while the run does (game.js frame)
  UI.coinSync = function () { const r = G.game.run; if (r && UI.el.coinVal) sText(UI.el.coinVal, U.fmt(r.coins)); };
  // the class's own effect on the HUD: 鉄壁 as a chip over the HP, 鉄壁 as a gold rim on the HP, 一点集中 as a bar under the crosshair
  UI.clsHud = function () {
    const CL = G.Classes; if (!CL || !P) return;
    let el = UI._clsEl;
    if (!el || !el.isConnected) { const bl = document.getElementById('hud-bl'); if (!bl) return; el = UI._clsEl = document.createElement('div'); el.id = 'cls-ind'; bl.prepend(el); }
    // (the parts joined as they come, with no list made per frame)
    let txt = '';
    if (P.cls === 'heavy' && CL.ironOn()) txt += (txt ? '　' : '') + '🛡️ 鉄壁';
    if (CL.has('heavy_2b') && CL.gritLeft() > 0) txt += (txt ? '　' : '') + `💢 不屈 ${Math.ceil(CL.gritLeft())}秒`;
    if (CL.rushLeft() > 0) txt += (txt ? '　' : '') + `🩸 血の昂り 移動+25% ${CL.rushLeft().toFixed(1)}秒`;
    if (UI._rushEl) sStyle(UI._rushEl, 'opacity', (CL.rushLeft() / 5 * 0.4).toFixed(2)); // (the red edge fades with the speed)
    if (CL.rxStacks() > 0) txt += (txt ? '　' : '') + `🔥 臨界 ×${CL.rxStacks()}`;
    if (CL.qsLeft && CL.qsLeft() > 0) txt += (txt ? '　' : '') + `🔀 早替え 与ダメージ+20% ${CL.qsLeft().toFixed(1)}秒`;
    sText(el, txt); el.classList.toggle('on', !!txt);
    // 防弾盾 (重装兵): its strength as an upright gauge beside the crosshair while the sights are up, a blue rim round the screen
    let sg = UI._shEl;
    if (CL.has('heavy_2a')) {
      if (!sg || !sg.isConnected) { const hud = document.getElementById('hud'); if (!hud) return; sg = UI._shEl = G.Sights.make('shield-gauge', 'left', { text: 1 }); const v = document.createElement('div'); v.id = 'shield-veil'; hud.appendChild(v); UI._shVeil = v; }
      const st = CL.state(), up = CL.shieldRaised(), mx = CL.shMax(), broke = (st.shBrokeT || 0) > G.game.time;
      G.Sights.set(sg, (st.shHp ?? mx) / mx);
      G.Sights.text(sg, broke ? `${Math.ceil(st.shBrokeT - G.game.time)}秒` : '');
      sg.classList.toggle('on', up); sg.classList.toggle('broken', broke);
      if (UI._shVeil) { UI._shVeil.classList.toggle('on', up && !broke); UI._shVeil.classList.toggle('hit', (st.shFlash || 0) > 0.5); }
    } else if (sg) { sg.classList.remove('on'); if (UI._shVeil) UI._shVeil.classList.remove('on', 'hit'); }
    const hw = document.getElementById('hp-wrap'); if (hw) hw.classList.toggle('iron', P.cls === 'heavy' && CL.ironOn());
    // 連斬 (剣士): the stacks as segments (5 / 6 / 7) and the time left as one long bar, under the crosshair like the sniper's gauge
    let bb = UI._bladeEl;
    if (P.cls === 'blade') {
      if (!bb || !bb.isConnected) { const hud = document.getElementById('hud'); if (!hud) return; bb = UI._bladeEl = G.Sights.make('blade-bar', 'under', { thin: 1, text: 1 }); }
      const n = CL.blade(), mx = CL.bladeMax(); G.Sights.set(bb, n / mx); G.Sights.text(bb, String(n)); bb.classList.toggle('full', n >= mx);
      const left = n ? Math.max(0, CL.state().bladeT - G.game.time) / 7.5 : 0;
      G.Sights.thin(bb, left);
      bb.classList.toggle('on', n > 0);
      bb.classList.toggle('dim', n > 0 && 7.5 - left * 7.5 > 1.5); // (full strength for 1.5 s after a hit, faint after that)
    } else if (bb) bb.classList.remove('on');
    let fb = UI._focusEl;
    if (P.cls === 'sniper') {
      // (its own element on the HUD, not in the crosshair: the crosshair is hidden while aiming down a scope)
      if (!fb || !fb.isConnected) { const hud = document.getElementById('hud'); if (!hud) return; fb = UI._focusEl = G.Sights.make('focus-bar', 'under'); }
      const f = CL.focus();
      G.Sights.set(fb, f); fb.classList.toggle('full', f >= 1); fb.classList.toggle('on', f > 0.01 && !P.meleeMode); fb.classList.toggle('ads', G.weapons.adsT > 0.5);
    } else if (fb) fb.classList.remove('on');
    // 全力疾走 (突撃兵): its gauge as a thin bar under the crosshair, gold and glowing when full, red-rimmed when empty (the slower fire)
    let db = UI._dashEl;
    if (P.cls === 'assault') {
      if (!db || !db.isConnected) { const hud = document.getElementById('hud'); if (!hud) return; db = UI._dashEl = G.Sights.make('dash-bar', 'under', { thin: 1 }); }
      const g = CL.dash(), ds = CL.state();
      G.Sights.set(db, g); sClass(db, 'dim', g <= 0); sClass(db, 'full', g >= 1); sClass(db, 'empty', CL.dashSlow());
      sClass(db, 'on', !P.dead); sClass(db, 'ads', G.weapons.adsT > 0.5); sClass(db, 'up', !!ds.dashUp && g < 1); sClass(db, 'held', g > 0 && (ds.dashHold || 0) > G.game.time); // (held: a kill keeps it from draining)
      if (UI._dashVeil) sClass(UI._dashVeil, 'on', g >= 1 && !P.dead);
      // the time it will not drain (after it is full, after a kill): a hairline under the bar, drawing in to its middle as the time runs out.
      // Only while that time is running - gone while the gauge is filling or the time is whole - so there is one bar to read, not two
      const hold = CL.DASH.hold, left = Math.max(0, (ds.dashHold || 0) - G.game.time), run = !P.dead && g > 0 && !ds.dashUp && left > 0 && left < hold - 0.05;
      G.Sights.thin(db, run ? left / hold : 0, true);
    } else if (db) { sClass(db, 'on', false); if (UI._dashVeil) sClass(UI._dashVeil, 'on', false); }
  };
  const sStyle = (el, k, v) => { const c = el._s || (el._s = {}); if (c[k] !== v) { c[k] = v; el.style[k] = v; } };
  const sClass = (el, k, on) => { on = !!on; const c = el._c || (el._c = {}); if (c[k] !== on) { c[k] = on; el.classList.toggle(k, on); } };
  const sHtml = (el, v) => { if (el._h !== v) { el._h = v; el.innerHTML = v; } };
  function setCd(el, frac, secs, ready) {
    const cd = el._cd || (el._cd = el.querySelector('.cd')), ct = el._cdt || (el._cdt = el.querySelector('.cdt'));
    const pc = Math.round(frac * 100);
    if (el._pc !== pc) { el._pc = pc; cd.style.setProperty('--p', pc + '%'); }
    sText(ct, secs > 0 ? (UI.cdText ? UI.cdText(secs) : secs < 10 ? secs.toFixed(1) : Math.ceil(secs)) : '');
    sClass(el, 'ready', ready);
  }
  // ---- the flask's tile (js/flask.js): the bottle in it, the level of its draught in the glass ----
  // A squat bottle of dark glass, its cork under a pewter cap, a pewter band at the shoulder and the foot (the look of the drink's own vessel,
  // itemanim.js, and of its icon). The glass from its foot to its shoulder holds the flask's draughts: a fine line across it between one
  // draught and the next, the dark red draught standing to the draughts left (--lv: their share of the most it holds). Made again only when
  // that most changes; the level is a style written when it changes, and moved by css
  const FL_TOP = 42, FL_FOOT = 73.5, FL_H = FL_FOOT - FL_TOP;
  function flaskGlass(mx) {
    const cut = []; for (let i = 1; i < mx; i++) { const y = (FL_FOOT - FL_H * i / mx).toFixed(2); cut.push(`<path d="M11 ${y}H53" class="fl-cut"/>`); }
    const notch = []; for (let i = 1; i < mx; i++) { const y = (FL_FOOT - FL_H * i / mx).toFixed(2); notch.push(`<path d="M3.6 ${y}h4.6" class="fl-notch"/>`); }
    const inner = 'M30 17H34V26C34 31 52.5 35.5 52.5 50.5V67.5C52.5 71.5 50 73.5 46 73.5H18C14 73.5 11.5 71.5 11.5 67.5V50.5C11.5 35.5 30 31 30 26Z';
    return `<svg viewBox="0 0 64 80" aria-hidden="true"><defs><clipPath id="fl-in"><path d="${inner}"/></clipPath>`
      + '<linearGradient id="fl-liqg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7c1c18"/><stop offset=".3" stop-color="#520e11"/><stop offset="1" stop-color="#290609"/></linearGradient>'
      + '<linearGradient id="fl-glassg" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#3c3f2c"/><stop offset=".35" stop-color="#202317"/><stop offset="1" stop-color="#0d0e09"/></linearGradient>'
      + '<linearGradient id="fl-pew" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#b4b2a6"/><stop offset=".5" stop-color="#7a786e"/><stop offset="1" stop-color="#4a4840"/></linearGradient></defs>'
      // the glass: its outline, its body, a faint rim where the light catches its edge
      + '<path d="M27 14H37V25C37 29 56 34 56 50V68C56 73.5 52 77 46.5 77H17.5C12 77 8 73.5 8 68V50C8 34 27 29 27 25Z" fill="url(#fl-glassg)" stroke="#070605" stroke-width="2.4" stroke-linejoin="round"/>'
      + '<path d="M27.9 15V25.2C27.9 30 9.2 35 9.2 50V68C9.2 72.6 12.6 75.8 17.5 75.8" fill="none" stroke="#a49c80" stroke-opacity=".38" stroke-width=".9"/>'
      // the draught, moved down by css (--lv); its top a lighter line where it meets the air; a fine line between one draught and the next
      + `<g clip-path="url(#fl-in)"><g class="fl-liq"><rect x="9" y="${FL_TOP}" width="46" height="${FL_H + 4}" fill="url(#fl-liqg)"/><rect x="9" y="${FL_TOP - 0.2}" width="46" height="1.3" fill="#b4523a" opacity=".75"/></g>`
      + cut.join('') + '</g>' + notch.join('')
      // light on the glass, the cork and its cap, the thong at the neck
      + '<path d="M15.5 47V66" stroke="#e0d4b8" stroke-opacity=".2" stroke-width="2.2" stroke-linecap="round"/><path d="M31 18.5V25" stroke="#e0d4b8" stroke-opacity=".16" stroke-width="1.3" stroke-linecap="round"/>'
      + '<rect x="28" y="8.5" width="8" height="7.5" rx="1.2" fill="#6e5236" stroke="#070605" stroke-width=".8"/><rect x="25.2" y="3.4" width="13.6" height="6.2" rx="2" fill="url(#fl-pew)" stroke="#070605" stroke-width=".9"/>'
      + '<path d="M26.4 21.6C29 23.2 35 23.2 37.6 21.6" stroke="#4a2e1c" stroke-width="2" fill="none" stroke-linecap="round"/></svg>';
  }
  // the HP bar's word of the flask: where the bar would stand after a draught drunk now (only while one can be drunk: not with the HP
  // full, the flask empty, or a draught or any other healing already on its way - that one has its own look, pstatus.js)
  function flaskTile(hpk) {
    const el = UI.flEl, F = G.Flask; if (!el || !F) return;
    const n = F.count(), mx = F.max(), amt = F.shown(), A = G.abilities, IA = G.ItemAnim, MK = G.Medkit, kn = MK ? MK.count() : 0;
    // the corner: the kit or a slow draught (js/flask.js G.Brew) - the one chosen for the key if it is not the flask, else the kit, else the first draught in the bag
    const B = G.Brew, sel = B.selId(), held = B.held(), alt = sel !== F.ID && B.have(sel) ? sel : kn > 0 ? MK.ID : held[0] || null;
    const an = !alt ? 0 : alt === MK.ID ? kn : G.player.itemCount(alt), ks = !!alt && alt === sel;
    // a draught at the lips, not yet taken: the level goes down by one share over what is left of the motion until it takes effect
    const lf = A && A.usingId === F.ID && IA && IA.busy() ? IA.left(F.ID) : null, sip = !!(lf && lf[0] > 0 && n > 0);
    const k = n + ':' + mx + ':' + amt + ':' + (sip ? 1 : 0) + ':' + kn + ':' + alt + ':' + an + ':' + held.length + ':' + (ks ? 1 : 0);
    if (el._fs !== k) {
      el._fs = k;
      if (el._mx !== mx) { el._mx = mx; UI.put(el._gl || (el._gl = el.querySelector('.fl-glass')), flaskGlass(mx)); }
      const lv = Math.max(0, Math.min(1, (sip ? n - 1 : n) / Math.max(1, mx))).toFixed(4);
      el.style.setProperty('--fl-t', sip ? lf[0].toFixed(2) + 's' : '.45s');
      if (el._lv !== lv) { el._lv = lv; el.style.setProperty('--lv', lv); }
      sText(el._cnt || (el._cnt = el.querySelector('.cnt')), n + '/' + mx);
      sClass(el, 'dry', n <= 0); sClass(el, 'sip', sip);
      el.title = `薬瓶　残り${n}/${mx}回（1回で${amt}回復）` + (kn ? `\n救急キット　${kn}個${ks && alt === MK.ID ? '・キーで使用' : ''}` : '') + held.map((id) => `\n${G.ITEM_BY_ID[id].name}　${G.player.itemCount(id)}個${ks && alt === id ? '・キーで使用' : ''}`).join('');
      // the kit's corner: its drawing put in once (the icons are made at the start), its count
      const kc = el._kc || (el._kc = el.querySelector('.fl-kit'));
      if (alt && kc._ic !== alt && G.Icons && G.Icons.has && G.Icons.has('item:' + alt)) { kc._ic = alt; UI.put(kc.firstChild, G.Icons.html('item:' + alt)); }
      sText(kc.lastChild, an ? '×' + an : '');
      sClass(el, 'kit', an > 0); sClass(el, 'ksel', ks);
    }
    // low on health with a draught (or a kit) left: the tile beats slowly (from where the screen's red edge begins: UI.update's lowk)
    const P = G.player, off = A.itemOff(), can = (n > 0 || an > 0) && !P.dead && P.hp < P.stats.maxHp && !off;
    sClass(el, 'noitem', off);
    sClass(el, 'urge', can && hpk < 0.5 && !sip);
  }
  let slowT = 0, lastHp = -1, trailHp = 0;
  // how low the health is, for what tells you so (0 at half health and above, 1 at none): the screen's red edge and the heartbeat
  // below, the places that heal standing out (healmark.js)
  UI.lowK = (hpk) => (hpk < 0.5 ? Math.pow(1 - Math.max(0, hpk) / 0.5, 0.7) : 0);
  UI.beatAt = -99;
  UI.update = function (dt) {
    const e = UI.el;
    if (!P || !P.weapons) return;
    const st = P.stats;
    UI.clsHud();
    UI.asideTick();
    UI.waitTick(); // (a choosing screen about to come up of itself: its wait, under the middle's card)
    // HP
    const hpk = Math.max(0, P.hp) / st.maxHp;
    sStyle(e.hpFill, 'width', (hpk * 100).toFixed(2) + '%');
    // the pale "damage trail": jumps up with the bar, but after a hit it holds a moment and then drains down to it.
    // (driven here, not by a CSS transition: continuous regeneration changes the width every frame and restarted that transition forever,
    // which left the old, higher level standing as a bar that looked like a promise of "healing up to here")
    { let tr = UI._tr === undefined ? hpk : UI._tr;
      if (hpk >= tr) { tr = hpk; UI._trHold = 0; }
      else { if (lastHp - P.hp > 0.5) UI._trHold = 0.25; if (UI._trHold > 0) UI._trHold -= dt; else tr = Math.max(hpk, tr - dt * 1.1); }
      UI._tr = tr; sStyle(e.hpTrail, 'width', (tr * 100).toFixed(2) + '%'); }
    lastHp = P.hp;
    // the figures: built once, each in its own place (css/hud.css: the overshield over the HP figure, level with its bar; the lanterns
    // beside the HP figure), and then only their numbers are written
    { const ht = e.hpText;
      if (!ht._n) {
        ht.innerHTML = `<span class="hp-os os-num" title="オーバーシールド">${G.Icons ? G.Icons.html('ui:os') : '🛡'}<b>+0</b></span>`
          + '<span class="hp-n"><b class="hp-cur">0</b><small class="hp-max">/ 0</small></span>'
          + '<span class="revives" title="魂の灯火 — 倒れた時に1つ使って復活">🪔<small>×</small><b>0</b></span>';
        ht._n = { os: ht.querySelector('.hp-os'), osN: ht.querySelector('.hp-os b'), cur: ht.querySelector('.hp-cur'), max: ht.querySelector('.hp-max'), rev: ht.querySelector('.revives'), revN: ht.querySelector('.revives b') };
        UI._hk = null;
      }
      const n = ht._n, cur = UI.hpN(P.hp), mxN = UI.hpN(st.maxHp), os = P.os > 0.5 ? UI.hpN(P.os) : 0, rv = P.revives || 0;
      const hk = cur + '|' + mxN + '|' + os + '|' + rv;
      if (UI._hk !== hk) {
        const o = (UI._hk || '').split('|'); UI._hk = hk;
        if (o[0] !== String(cur)) n.cur.textContent = cur;
        if (o[1] !== String(mxN)) { n.max.textContent = '/ ' + mxN; ht.style.setProperty('--hpd', String(mxN).length); } // (the current figure keeps the width of the max's digits: the bar does not move as it changes)
        if (o[2] !== String(os)) { n.osN.textContent = '+' + os; n.os.classList.toggle('on', os > 0); }
        if (o[3] !== String(rv)) { n.revN.textContent = rv; n.rev.classList.toggle('none', rv <= 0); }
      }
    }
    { // both bars share one scale: past max HP the HP bar gets shorter and the overshield bar fills the whole length
      const mx = Math.max(st.maxHp, P.os, 50);
      // the lasting part first, then the timed part (combat.js osTemp: spent first by a hit, so it sits at the end), blinking - faster and
      // faster as the one that runs out soonest nears its end
      const tmp = G.combat.osTemp ? G.combat.osTemp() : 0, perm = Math.max(0, P.os - tmp), pk = Math.min(100, perm / mx * 100), tk = Math.max(0, Math.min(100 - pk, tmp / mx * 100));
      sStyle(e.hpBar, 'width', (st.maxHp / mx * 100).toFixed(1) + '%'); sStyle(e.osFill, 'width', pk.toFixed(1) + '%');
      if (!e.osTemp) { e.osTemp = document.createElement('div'); e.osTemp.id = 'os-temp'; e.osFill.parentNode.appendChild(e.osTemp); }
      sStyle(e.osTemp, 'left', pk.toFixed(1) + '%'); sStyle(e.osTemp, 'width', tk.toFixed(1) + '%');
      if (tk > 0) {
        const tl = G.combat.osTempLeft(), f = 1 + 6 * U.clamp(1 - tl / 5, 0, 1); // (blinks a second at 5 s or more left, 7 a second at the end)
        UI._osPh = ((UI._osPh || 0) + dt * f * Math.PI * 2) % (Math.PI * 2);
        sStyle(e.osTemp, 'opacity', (0.3 + 0.7 * (0.5 + 0.5 * Math.cos(UI._osPh))).toFixed(2));
      } else UI._osPh = 0;
    }
    // low health: the red edge and the heartbeat begin at half health and are plain to see and hear by 30% (0.53 of their full strength there)
    const lowk = UI.lowK(hpk);
    sStyle(e.lowhp, 'opacity', lowk > 0 ? ((0.5 + Math.sin(G.game.time * 6) * 0.25) * lowk).toFixed(3) : 0);
    // (UI.beatAt: when the last beat was heard - the places that heal beat with it, healmark.js)
    if (lowk > 0 && !P.dead) { UI._hb = (UI._hb || 0) - dt; if (UI._hb <= 0) { UI._hb = 0.5 + hpk * 1.6; G.sfx.heartbeat(lowk); UI.beatAt = G.game.time; } }
    // ammo
    const w = P.weapon, ws = G.weapons.curStats;
    const ride = !!(G.EngRobot && G.EngRobot.riding()), H = G.weapons.standIn();
    UI.heatHud(w, !H && !P.meleeMode && !!w && !!ws && !!ws.heat && !G.weapons.rapidLeft()); // (無尽: its heat in place of the rounds)
    if (ride) { // (the gun of the machine: no rounds to count)
      sText(e.ammoMag, '∞'); sText(e.ammoMax, ''); sClass(e.ammo, 'low', false); sClass(e.ammo, 'own', false); sStyle(e.reloadBar, 'opacity', 0);
      const ch = e.crosshair.children, g = Math.round((6 + Math.tan(G.EngRobot.spread) / Math.tan(THREE.MathUtils.degToRad(G.camera.fov) / 2) * window.innerHeight / 2) * 2) / 2;
      sStyle(ch[0], 'top', (-g - 9) + 'px'); sStyle(ch[1], 'top', g + 'px'); sStyle(ch[2], 'left', (-g - 9) + 'px'); sStyle(ch[3], 'left', g + 'px');
      sStyle(e.crosshair, 'opacity', 1); for (const k of ['ads', 'ring', 'nodot']) sClass(e.crosshair, k, false);
    } else if (H) { // (an ability's own arm: what it has left, and it goes where the sights are)
      const n = H.n ? H.n() : Infinity, ch = e.crosshair.children; sText(e.ammoMag, n == null ? '' : n === Infinity ? '∞' : n); sText(e.ammoMax, H.max ? H.max() : '');
      sClass(e.ammo, 'own', false); sClass(e.ammo, 'low', n != null && H.max && n <= H.max() * 0.25); sStyle(e.reloadBar, 'opacity', 0);
      sStyle(ch[0], 'top', '-15px'); sStyle(ch[1], 'top', '6px'); sStyle(ch[2], 'left', '-15px'); sStyle(ch[3], 'left', '6px');
      sStyle(e.crosshair, 'opacity', n == null && !H.cross ? 0 : 1); for (const k of ['ads', 'ring', 'nodot']) sClass(e.crosshair, k, false);
    } else if (P.meleeMode || !w) {
      sText(e.ammoMag, '⚔'); sText(e.ammoMax, '近接');
      sClass(e.ammo, 'low', false); sClass(e.ammo, 'own', false); sStyle(e.reloadBar, 'opacity', 0);
      const ch = e.crosshair.children;
      sStyle(ch[0], 'top', '-13px'); sStyle(ch[1], 'top', '4px'); sStyle(ch[2], 'left', '-13px'); sStyle(ch[3], 'left', '4px');
      sStyle(e.crosshair, 'opacity', P.sprinting ? 0.25 : 0.8); sClass(e.crosshair, 'ads', false); sClass(e.crosshair, 'ring', false);
    } else if (w && ws) {
      const rp = G.weapons.rapidLeft(); // (連続射撃: its rounds in place of the magazine's)
      sText(e.ammoMag, rp ? rp.n : st.infAmmo > 0 ? '∞' : w.mag);
      sText(e.ammoMax, rp ? rp.max : ws.mag);
      sClass(e.ammo, 'own', !!rp);
      sClass(e.ammo, 'low', !rp && !(st.infAmmo > 0) && w.mag <= (ws.mag > 1 ? Math.max(1, ws.mag * 0.25) : 0)); // (∞: never low; a gun of one round: only once it is out)
      sStyle(e.reloadBar, 'opacity', w.reloading ? 1 : 0);
      if (w.reloading) sStyle(e.reloadBar.firstChild, 'width', ((1 - w.reloadT / w.reloadDur) * 100).toFixed(1) + '%');
      // crosshair spread
      // (二重発射: the second round of a pair goes 0.6 deg wider - weapons.js shoot)
      const sp = G.weapons.currentSpread(ws) + (ws.doubleShot > 0 ? 0.6 : 0);
      const vf = THREE.MathUtils.degToRad(G.camera.fov);
      const gap = 6 + Math.tan(THREE.MathUtils.degToRad(sp) / 2) / Math.tan(vf / 2) * window.innerHeight / 2;
      const ch = e.crosshair.children;
      const gq = Math.round(gap * 2) / 2; // half-pixel steps: no style write for sub-pixel jitter
      sStyle(ch[0], 'top', (-gq - 9) + 'px'); sStyle(ch[1], 'top', gq + 'px'); sStyle(ch[2], 'left', (-gq - 9) + 'px'); sStyle(ch[3], 'left', gq + 'px');
      const ads = G.weapons.adsT > 0.6;
      const scoped = !!G.weapons.isScoped;
      // a gun of many pellets (a shotgun; not one loaded with a slug): a ring as wide as the pellets go - gap is the spread's edge and 6 px.
      // Aimed as well: over a dot sight the ring alone, the sight has its own dot
      const ring = (ws.pellets || 1) > 1, dot = !!G.weapons.dotAds;
      sStyle(e.crosshair, 'opacity', P.sprinting ? 0.25 : scoped || (dot && !ring) ? 0 : 1);
      sClass(e.crosshair, 'ads', ads); sClass(e.crosshair, 'ring', ring); sClass(e.crosshair, 'nodot', dot && ring);
      // (ダックビルチョーク: the pellets fly in a cone laid flat, and so does the ring)
      if (ring) { const d = (gq - 6) * 2, k = ws.duck ? G.weapons.DUCK : null; sStyle(ch[5], 'width', Math.max(8, Math.round(d * (k ? k[0] : 1))) + 'px'); sStyle(ch[5], 'height', Math.max(8, Math.round(d * (k ? k[1] : 1))) + 'px'); }
    }
    UI.varioHud(w, ws, P);
    UI.glRound();
    // 反射: the hold-fire mark while the crosshair lies on a foe in the stance (depth.js)
    if (e.mirX) { const mx = G.Depth && G.Depth.mirAim ? G.Depth.mirAim() : 0; sClass(e.mirX, 'warn', mx === 1); sClass(e.mirX, 'on', mx === 2); }
    // abilities (cap: the hall of descent's shorter waits, lobby.js L.cdCap - the rings measure against what the wait is there)
    const cap = G.Lobby && G.Lobby.cdCap ? G.Lobby.cdCap : (m) => m;
    if (UI.abEls.length !== P.skills.length) UI.buildAbilityRow(); // (a different number of slots: an older save resumed)
    for (let i = 0; i < P.skills.length; i++) {
      const sk = P.skills[i], el = UI.abEls[i];
      if (!sk) { sClass(el, 'empty', true); UI.setIc(el, '·'); UI.setEl(el, null); setCd(el, 0, 0, false); sText(el._cnt || (el._cnt = el.querySelector('.cnt')), ''); if (el.hasAttribute('data-tip')) el.removeAttribute('data-tip'); continue; }
      sClass(el, 'empty', false);
      const face = (G.Priest && G.Priest.face(sk)) || (G.Engineer && G.Engineer.face(sk)); // (神聖魔法: the rite chosen)
      UI.setIc(el, face ? face.icon : sk.def.icon); UI.setEl(el, G.Elem.ofSlot(sk));
      const ready = G.abilities.ready(sk);
      const held = !ready && G.abilities.lasting(sk) > 0; // (on you now, its wait not begun: lit, no number)
      sClass(el, 'active-on', held || !!(G.SkillCast && G.SkillCast.ending(sk)) || (sk.id === 'sk_ride' && !!G.Bike && G.Bike.on())); // (its key again: its last blow - skillcast.js)
      const mcd = Math.max(0.01, cap(sk.maxCd));
      const frac = sk.maxCharges ? (sk.charges > 0 ? 0 : sk.cd / mcd) : sk.cd / mcd;
      setCd(el, Math.max(0, Math.min(1, frac)), held || (sk.maxCharges && sk.charges > 0) ? 0 : sk.cd, ready);
      const again = G.SkillCast ? G.SkillCast.left(sk) : null; // (弔いの鐘: the tolls left, and the time for them)
      sHtml(el._cnt || (el._cnt = el.querySelector('.cnt')), (face ? face.n : again ? again.n + '/' + again.of : sk.maxCharges ? sk.charges + '/' + sk.maxCharges : '') + (G.abilities.lvHTML(sk) ? ' ' + G.abilities.lvHTML(sk) : ''));
      const bar = el._bar || (el._bar = el.querySelector('.bar')); sStyle(bar, 'width', again ? (again.t * 100).toFixed(1) + '%' : sk.maxCharges && sk.charges < sk.maxCharges ? ((1 - sk.cd / mcd) * 100).toFixed(1) + '%' : '0');
    }
    const gcd = P.grappleCd, gmax = cap(G.grappleCdOf(st));
    setCd(UI.grEl, gcd / Math.max(0.01, gmax), gcd, gcd <= 0);
    sClass(UI.grEl, 'active-on', P.grapple.state === 'attached');
    { const D = G.Para && G.Para.dash(); sStyle(UI.dsEl, 'display', D ? '' : 'none'); if (D) { setCd(UI.dsEl, D.left / D.cd, D.left, D.left <= 0); sClass(UI.dsEl, 'active-on', P.jet === 4); } }
    const pmax = cap(P.pileCdMax());
    setCd(UI.pileEl, P.pileFree ? 0 : (P.pileCd || 0) / pmax, P.pileFree ? 0 : P.pileCd || 0, P.pileReady());
    sClass(UI.pileEl, 'active-on', !!P.pileState);
    flaskTile(hpk);
    const lv = P.pileLevel(); sText(UI.pileEl._cnt || (UI.pileEl._cnt = UI.pileEl.querySelector('.cnt')), 'Lv' + (lv + 1));
    // items (throttled)
    slowT -= dt;
    if (slowT <= 0 || UI._itemsDirty) {
      slowT = 0.2; UI._itemsDirty = false;
      // (abilities.js grenHave: the 擲弾兵's fragmentation grenades are ∞)
      const gid = P.grenadeSel, gn = G.abilities.grenHave(gid);
      const gi = G.ITEM_BY_ID[gid];
      UI.setIc(UI.gnEl, gi && gn ? gi.icon : '💣'); UI.setEl(UI.gnEl, gi && gn ? gi : null);
      // (written only when they change, the tiles' parts found once: the tiles are made again whole when they change - buildAbilityRow)
      sText(UI.gnEl._cnt || (UI.gnEl._cnt = UI.gnEl.querySelector('.cnt')), gn === Infinity ? '×∞' : gn ? '×' + gn : '');
      UI.gnEl.classList.toggle('empty', !gn); sClass(UI.gnEl, 'noitem', !G.abilities.grenAny());
      const types = G.abilities.grenOwned().length;
      { const gk = G.input.keyName('grenade'); sText(UI.gnEl._key || (UI.gnEl._key = UI.gnEl.querySelector('.key')), types > 1 ? `${gk} (${G.input.keyName('cycleGrenade')})` : gk); }
      G.ITEM_SLOTS.forEach((S, i) => {
        const el = UI.itEls[i], id = P.selItem(S.id), kinds = P.slotItems(S.id).length;
        const cnt = el._cnt || (el._cnt = el.querySelector('.cnt'));
        sClass(el, 'noitem', G.abilities.itemOff());
        if (!id) { el.classList.toggle('empty', true); UI.setIc(el, '·'); sText(cnt, ''); return; }
        el.classList.toggle('empty', false);
        UI.setIc(el, G.ITEM_BY_ID[id].icon); sText(cnt, '×' + P.itemCount(id) + (kinds > 1 ? ` +${kinds - 1}` : ''));
      });
      // buffs grid
      const sig = [...P.buffs].map(([k, n]) => k + n).join();
      if (sig !== UI._bsig) {
        UI._bsig = sig;
        const old = new Set((UI._bids || []));
        e.buffs.innerHTML = [...P.buffs].map(([id, n]) => { const b = G.BUFF_BY_ID[id]; return `<div class="bicon${old.has(id) ? '' : ' new'}" style="--rc:${R(b.rarity)}">${b.icon}${n > 1 ? `<span class="st">${n}</span>` : ''}</div>`; }).join('');
        UI._bids = [...P.buffs.keys()];
        // never clip: add columns when the rows run out
        { const rows = Math.max(3, Math.floor((innerHeight - (UI._bTop || 170) - 230) / 38)); const cols = Math.max(4, Math.ceil(P.buffs.size / rows)); e.buffs.style.gridTemplateColumns = `repeat(${cols}, 34px)`; }
      }
      // temp effects
      sHtml(e.tempfx, [...P.temps].filter(([id, t]) => t.t < 999 && !id.startsWith('regen_')).map(([, t]) => t).map((t) => `<div class="tfx">${t.icon}${t.aura ? '' : `<span>${Math.ceil(t.t)}s</span>`}</div>`).join('') + (P.os > 0 ? `<div class="tfx">💠${UI.hpN(P.os)}</div>` : '') + (G.ArmorSet ? G.ArmorSet.hud() : ''));
      // coins & meta
      sText(e.coinVal, U.fmt(G.game.run.coins));
      const r = G.game.run;
      // (laid out once, then only its figures are written: written whole, the clock's every second made its icons anew - icons.js swaps
      // each icon character for a drawing as it comes into the page)
      { const rm = e.runMeta;
        if (!rm._b || !rm._b[0].isConnected) { rm.innerHTML = '⏱ <b></b>　💀 <b></b>　⚔️ <b></b><br><span style="letter-spacing:2px"></span>'; rm._b = [...rm.querySelectorAll('b')]; rm._rt = rm.querySelector('span:last-child'); rm._rk = null; }
        sText(rm._b[0], U.time(r.playT !== undefined ? r.playT : G.game.time - r.startT)); sText(rm._b[1], String(r.kills)); sText(rm._b[2], U.fmt(Math.round(r.dmgDealt || 0)));
        const rk = (G.game.route || []).slice(-12).map((k) => G.Areas.TYPES[k].icon).join('');
        if (rm._rk !== rk) { rm._rk = rk; rm._rt.innerHTML = rk; } }
      UI.updateObjective();
      // the boon grid always sits just below the top-left panel (objective / run info grow and shrink): its place is read after the
      // page's own layout of the frame (UI.afterLayout), not here, where it laid the page out on the spot
      { const tl = document.getElementById('hud-tl'); if (tl) UI.afterLayout(tl); }
      if (G.HudLay) G.HudLay.adopt();
    }
    // directional damage indicators
    for (let i = UI.dirHits.length - 1; i >= 0; i--) {
      const h = UI.dirHits[i]; h.t -= dt;
      const ang = Math.atan2(h.pos.x - P.pos.x, -(h.pos.z - P.pos.z)) + P.yaw; // (no vector made per frame)
      h.el.style.transform = `rotate(${ang}rad)`;
      h.el.style.opacity = Math.min(1, h.t);
      if (h.t <= 0) { h.el.remove(); UI.dirHits.splice(i, 1); }
    }
    if (UI.tintT > 0) { UI.tintT -= dt; if (UI.tintT <= 0) UI.el.tint.style.opacity = 0; }
    UI.updateCompass();
  };
  let compassT = 0;
  // The strip's marks are spans kept from pass to pass, in the order the old string put them (directions, ticks, exits, chests, the
  // shrine's marks, foes), each only as far as it is in view: a span's class, text, left and font size are written only when they change
  // (it was the whole strip's HTML 30 times a second, parsed again, its emoji drawn again by the icon layer each time)
  const CMP_CARD = [['N', 0], ['E', Math.PI / 2], ['S', Math.PI], ['W', -Math.PI / 2]];
  const cmpPool = []; let cmpN = 0, cmpStrip = null;
  const cmpPut = (a, cls, txt, fs) => {
    if (Math.abs(a) > Math.PI / 2) return;
    const W2 = 230, left = (W2 + a / (Math.PI / 2) * W2).toFixed(1) + 'px';
    let s = cmpPool[cmpN];
    if (!s) s = cmpPool[cmpN] = document.createElement('span');
    if (s._c !== cls) { s._c = cls; s.className = cls; }
    if (s._t !== txt) { s._t = txt; s.textContent = txt; }
    if (s._l !== left) { s._l = left; s.style.left = left; }
    if (s._f !== fs) { s._f = fs; s.style.fontSize = fs; }
    if (s.parentNode !== cmpStrip) cmpStrip.appendChild(s);
    cmpN++;
  };
  UI.updateCompass = function () {
    const nowT = performance.now(); if (nowT - compassT < 33) return; compassT = nowT; // 30 Hz is plenty for a compass strip
    if (document.documentElement.classList.contains('m')) return; // (a phone draws its own: mobilehud.js)
    const strip = UI.el.compass;
    if (cmpStrip !== strip) { cmpStrip = strip; strip.textContent = ''; for (const s of cmpPool) s.remove(); cmpPool.length = 0; }
    cmpN = 0;
    const yawH = -P.yaw; // heading (0 = north/-z)
    for (let i = 0; i < 4; i++) cmpPut(U.wrapAngle(CMP_CARD[i][1] - yawH), 'cdir', CMP_CARD[i][0], '');
    for (let a = -Math.PI; a < Math.PI; a += Math.PI / 4) if (Math.abs(a % (Math.PI / 2)) > 0.1) cmpPut(U.wrapAngle(a - yawH), '', '·', '');
    const w = G.world;
    if (w && w.exits) for (const ex of w.exits) if (ex.open && ex.type) cmpPut(U.wrapAngle(Math.atan2(ex.x - P.pos.x, -(ex.z - P.pos.z)) - yawH), 'mark', G.Areas.TYPES[ex.type].icon, '');
    if (w) for (const it of w.interactables) if (it.type === 'chest' && !it.opened) cmpPut(U.wrapAngle(Math.atan2(it.pos.x - P.pos.x, -(it.pos.z - P.pos.z)) - yawH), 'mark', '📦', '11px');
    // (a shrine of trial, a skill stone on the floor: shrine.js)
    if (w && G.Shrine && G.Shrine.compass) for (const [x, z, ic] of G.Shrine.compass()) cmpPut(U.wrapAngle(Math.atan2(x - P.pos.x, -(z - P.pos.z)) - yawH), 'mark', ic, '12px');
    if (w && G.Arena2) for (const [x, z, ic] of G.Arena2.compass()) cmpPut(U.wrapAngle(Math.atan2(x - P.pos.x, -(z - P.pos.z)) - yawH), 'mark', ic, '13px'); // (a defense's beacons)
    let n = 0;
    for (const e of G.enemies.list) { if (!e.alive || e.noBar || e.boss && !e.showBar || n > 40) continue; n++; cmpPut(U.wrapAngle(Math.atan2(e.pos.x - P.pos.x, -(e.pos.z - P.pos.z)) - yawH), e.hunt ? 'enemy crown' : e.elite ? 'enemy elite' : 'enemy', '', ''); }
    // (the spans past those used this pass leave the strip; they are kept for the next)
    for (let i = cmpN; i < cmpPool.length; i++) if (cmpPool[i].parentNode) cmpPool[i].remove();
  };
  // the frenzy timer: a quiet thin bar with the time left until the foes grow frantic (and, once they have, until the next step)
  UI.enrageGauge = function () {
    const E = G.game.enrage; if (!E || !E.on || !E.grace) return '';
    const fmt = (t) => { t = Math.max(0, Math.ceil(t)); return Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0'); };
    if (E.lv > 0) {
      const into = (E.t - E.grace) % E.step, k = E.lv >= 10 ? 1 : into / E.step;
      return `<div class="en-g hot"><span>🔥 激化 Lv${E.lv}（被ダメージ+${E.lv * 15}% ／ 敵の動き+${E.lv * 3}%）${E.lv < 10 ? ' 次まで ' + fmt(E.step - into) : ''}</span><i><b style="width:${Math.round(k * 100)}%"></b></i></div>`;
    }
    return `<div class="en-g"><span>⏳ 激化まで ${fmt(E.grace - E.t)}</span><i><b style="width:${Math.round(U.clamp(E.t / E.grace, 0, 1) * 100)}%"></b></i></div>`;
  };
  // The task's panel, in parts each written only when it changes (the frenzy's clock changes every second, the rest seldom): its full
  // body (.ob-full) and a one-line form (.ob-line) shown instead when the whole top-left panel would be taller than its bound (UI.layoutCenter
  // measures it: UI._obLong). It opens for a few seconds when the task changes, and while Alt is held.
  const OB_PARTS = ['head', 'sub', 'anom', 'chest', 'en', 'bar'];
  UI.updateObjective = function () {
    const o = G.game.objective; const el = UI.el.objective;
    if (!o) { if (el.style.display !== 'none') el.style.display = 'none'; return; }
    if (el.style.display === 'none') el.style.display = '';
    if (!el._p) {
      el.innerHTML = '<div class="ob-full">' + OB_PARTS.map((k) => `<div class="ob-s ob-${k}"></div>`).join('') + '</div><div class="ob-line"></div>';
      el._p = {}; for (const k of OB_PARTS) el._p[k] = el.querySelector('.ob-' + k); el._p.line = el.querySelector('.ob-line');
    }
    sClass(el, 'done', !!o.done);
    const an = G.Depth && G.Depth.anomText();
    let bar = '', k = -1;
    if (o.done && (o.progress || o.segs)) { bar = '<div class="ob-bar"><div style="width:100%"></div></div>'; k = 1; }
    else if (o.segs) {
      const sg = o.segs(), tot = sg.reduce((s, x) => s + x.w, 0) || 1;
      if (sg.length > 1) { bar = `<div class="ob-segs">${sg.map((x) => `<div class="ob-seg${x.cur ? ' cur' : ''}${x.k >= 1 ? ' full' : ''}${x.ticks ? ' tk' : ''}" style="flex:${x.w / tot}"><div style="width:${Math.round(U.clamp(x.k, 0, 1) * 100)}%"></div>${x.ticks && x.k < 1 ? `<i style="left:${Math.round((x.lock || 0) * 100)}%" class="${x.lock ? 'on' : ''}"></i>` : ''}</div>`).join('')}</div>`; k = sg.reduce((s, x) => s + U.clamp(x.k, 0, 1) * x.w, 0) / tot; }
      else { k = U.clamp(sg[0] ? sg[0].k : 0, 0, 1); bar = `<div class="ob-bar"><div style="width:${Math.round(k * 100)}%"></div></div>`; }
    } else if (o.progress) { k = U.clamp(o.progress(), 0, 1); bar = `<div class="ob-bar"><div style="width:${Math.round(k * 100)}%"></div></div>`; }
    const sub = !o.done && o.sub ? o.sub() : o.done && o.kind ? '✅ 目標達成' : '';
    // chests still shut in this area (a sprung mimic counts as opened)
    const chs = G.world ? G.world.interactables.filter((it) => it.type === 'chest') : [];
    const chLeft = chs.filter((it) => !it.opened).length;
    const chIcons = chs.length <= 10 ? `<span class="ob-chs">${chs.map((it) => `<i class="${it.opened ? 'op' : ''}">📦</i>`).join('')}</span>` : '';
    const txt = o.text(), en = UI.enrageGauge();
    const P = el._p, put = (k2, h) => { if (P[k2]._h !== h) { P[k2]._h = h; P[k2].innerHTML = h; } };
    put('head', `<div class="ob-row"><span class="ob-ic">${o.icon}</span><span>${txt}</span></div>`);
    put('sub', sub ? `<div class="ob-sub">${sub}</div>` : '');
    put('anom', an ? `⚠ 異変：${an}` : '');
    put('chest', chs.length ? `<div class="ob-chest${chLeft ? '' : ' none'}"><span class="ob-ic">📦</span>残りの宝箱 <b>${chLeft}</b><small> / ${chs.length}</small>${chIcons}</div>` : '');
    put('en', en); put('bar', bar);
    // the one line: the task, its progress, the chests left, the frenzy's clock
    const E = G.game.enrage, enT = E && E.on && E.grace ? (E.lv > 0 ? `<span class="obl-x hot">🔥 Lv${E.lv}</span>` : `<span class="obl-x">⏳ ${UI.clock(E.grace - E.t)}</span>`) : '';
    put('line', `<span class="ob-ic">${o.icon}</span><span class="obl-t">${txt}</span>${k >= 0 ? `<i class="obl-bar"><b style="width:${Math.round(k * 100)}%"></b></i>` : ''}${chs.length ? `<span class="obl-x">📦 ${chLeft}</span>` : ''}${an ? '<span class="obl-x hot">⚠</span>' : ''}${enT}`);
    // a new task opens the panel for a while
    const key = String(o.icon) + '|' + String(txt).replace(/[0-9０-９.:]+/g, '#') + '|' + !!o.done;
    const now = performance.now();
    if (el._key !== key) { el._key = key; UI._obOpenUntil = now + 4500; }
    const open = (G.input && G.input.free) || now < (UI._obOpenUntil || 0);
    sClass(el, 'fold', !!UI._obLong && !open);
  };
  UI.clock = (t) => { t = Math.max(0, Math.ceil(t)); return Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0'); };
  // the whole run as a strip of nodes grouped by field: visited areas show what they were, the guardians are marked, "you are here" glows
  const ROUTE_ICON = { combat: '⚔', elite: '💀', cursed: '☠', vault: '🗝', trial: '🎯', shop: '🛒', boss: '👑', event: '？', shrine: '⛩', forge: '⚒', alchemy: '⚗', casino: '🎰', bank: '🏦', auction: '🔨', merc: '🗡', offering: '🕯', dojo: '🤺', arsenal: '🗃' };
  UI.routeHTML = function () {
    const R = G.Run, GM = G.game, n = GM.area || 1, tot = R.areas();
    if (!GM.run || GM.run.lobby) return ''; // (the hall of descent is before the way: lobby.js)
    const segs = [];
    for (let a = 1; a <= tot; a++) {
      const f = R.field(a), last = segs[segs.length - 1];
      if (!last || last.f !== f || R.seg(a) !== last.s) segs.push({ f, s: R.seg(a), nodes: [], cur: false });
      const boss = R.isBoss(a), prep = R.isPrep(a), done = a < n, cur = a === n, kind = (GM.route || [])[a - 1];
      if (cur) segs[segs.length - 1].cur = true; // (the field you are in: the only one shown, but while Alt is held - css/hud.css)
      const nk = boss ? R.bossCount(a) : 1; // (a crown for each guardian that stands in the hall at once)
      segs[segs.length - 1].nodes.push(`<i class="rt-n${boss ? ' boss' : ''}${nk > 1 ? ' m' + nk : ''}${done ? ' done' : ''}${cur ? ' cur' : ''}" title="エリア ${a}${boss ? '（守護者）' : prep ? '（準備の商人）' : ''}">${boss ? '👑'.repeat(nk) : done || cur ? (ROUTE_ICON[kind] || a) : prep ? '🛒' : a}</i>`);
    }
    const nb = Math.min(tot, Math.ceil(n / R.CYCLE) * R.CYCLE), cr = '👑'.repeat(R.bossCount(nb));
    return `<div class="rt-bar">${segs.map((s) => `<div class="rt-seg${s.cur ? ' cur' : ''}"><span class="rt-name">${G.Run.FIELD_NAME[s.f] || s.f}</span><span class="rt-nodes">${s.nodes.join('')}</span></div>`).join('')}</div><div class="rt-next">${n >= tot ? '最後の守護者が待つ' : nb === n ? `${cr} 守護者の間` : `${cr} 守護者まで あと${nb - n}エリア（エリア ${nb}）`}</div>`;
  };
  // the tag's crown: a gold one in a dark edge of its own, drawn here (the emoji's drawing is dark inside, a blot on the blue and the purple)
  const AR_CROWN = '<svg class="ar-crown" viewBox="0 0 26 18" aria-hidden="true"><path d="M3.6 15.4 2 5.2l6.4 4.6L13 2.4l4.6 7.4L24 5.2l-1.6 10.2z"/><circle cx="2" cy="4.6" r="1.5"/><circle cx="13" cy="2.2" r="1.6"/><circle cx="24" cy="4.6" r="1.5"/></svg>';
  UI.setArea = function (title, sub) {
    const lk = G.Run.look(); // (the difficulty's tag: its colours, a crown for each guardian at once, its name: runplan.js R.look)
    UI.el.areaTitle.innerHTML = title + ` <span class="ar-diff${lk.t ? ' x' + lk.t : ''}" style="--dc:${lk.col};--dc2:${lk.col2}">${lk.crowns ? `<span class="ar-cr">${AR_CROWN.repeat(lk.crowns)}</span>` : ''}${lk.label}</span>`;
    UI.el.areaSub.textContent = sub;
    let rb = document.getElementById('route-bar');
    if (!rb) { rb = document.createElement('div'); rb.id = 'route-bar'; UI.el.areaSub.after(rb); }
    rb.innerHTML = UI.routeHTML();
  };
  UI.banner = function (big, sub, boss, hold) {
    // (the anomaly's card holds the middle: the banner's words come as a short line under it instead - UI.layoutCenter)
    if (!boss && !hold && document.getElementById('anom-alert')) { const t = (h) => String(h || '').replace(/<[^>]*>/g, '').replace(/^[\s—-]+|[\s—-]+$/g, '').trim(); UI.toast([t(big), t(sub)].filter(Boolean).join('　')); return; }
    let b = UI.el.banner;
    UI.bannerUntil = performance.now() + 3200; if (hold) UI.bannerHold = UI.bannerUntil - 400;
    // its animation from the start again: a fresh copy of the element (its classes and its place on the screen) takes its place.
    // Reading its size to restart it laid the whole page out on the spot, in the frame of an area's clear.
    if (b.classList.contains('show')) { const nb = b.cloneNode(false); nb._lcTop = b._lcTop; nb._lcOff = b._lcOff; nb._lcSc = b._lcSc; b.replaceWith(nb); if (b._lcRO) UI.unwatch(b); UI.el.banner = b = nb; }
    b.innerHTML = `<div class="bn-big">${big}</div><div class="bn-line"></div><div class="bn-sub">${sub}</div>`;
    b.classList.toggle('boss', !!boss);
    b.classList.add('show');
    // (it holds the middle until its fading has really ended - a heavy frame puts that a little after bannerUntil: UI.layoutCenter)
    b.onanimationend = (ev) => { if (ev.target === b) b.classList.remove('show'); };
  };
  // (late by more than that - the page stood still as it came up, and its fading begins only with the next frame: up as long as it still runs)
  UI.bannerOn = () => { const b = UI.el.banner; return b.classList.contains('show') && (performance.now() < (UI.bannerUntil || 0) + 1500 || !!(b.getAnimations && b.getAnimations().length)); };
  // guardians' displayed level (the boss bar and the codex use the same number)
  UI.bossLv = (lv) => Math.round(lv * 1.6 + 8) + (G.Run ? G.Run.lvOff() : 0); // + the difficulty's level offset, like every other enemy
  // the line of a guardian's name: its level, the element it uses, its name and title, the element on it, 防御ダウン, 災い (b: the guardian)
  UI.bossNameHTML = function (o, bA, noTitle) {
    // guardians wear a higher level than the area (display only; their stats are unchanged)
    const EL = G.Elem, p0 = bA && bA.parts && bA.parts[0];
    const ew = bA && bA.elAtk && EL ? `<span class="boss-el" style="--ec:${EL.BY[bA.elAtk].col}" title="扱う属性">${EL.BY[bA.elAtk].icon}</span>` : '';
    const au = p0 && EL ? EL.auraOf(p0) : null;
    const ea = au ? `<span class="boss-au" style="--ec:${EL.BY[au].col}" title="付いている属性">${EL.BY[au].icon}</span>` : '';
    const dd = p0 && G.combat.defDownOf && G.combat.defDownOf(p0) > 0 && G.enemies.DD_ICON ? `<span class="boss-dd" title="防御ダウン" style="display:inline-block;width:0;height:21px;overflow:visible;white-space:nowrap;vertical-align:-4px;line-height:0;filter:drop-shadow(0 0 1px #000) drop-shadow(0 0 2px #000)">${G.enemies.DD_ICON.replace('width="14" height="16"', 'width="18" height="21" style="margin-left:6px"')}</span>` : '';
    const bn = p0 && p0.st && p0.st.bane > 0 ? '<span class="boss-bane" title="強酸：被ダメージ+40%" style="margin-left:6px">🥀</span>' : '';   // (強酸瓶: combat.js C.bane)
    return `${o.lv ? `<span class="boss-lv">Lv${UI.bossLv(o.lv)}</span>` : ''}${ew}${noTitle ? `<span class="boss-nm">${U.esc(o.name)}</span>` : `${U.esc(o.name)}  —  ${U.esc(o.title)}`}${ea}${dd}${bn}`;
  };
  UI.bossBar = function (o) {
    const e = UI.el;
    // (a group's bars are drawn by UI.bossBars: the fall of one of them takes nothing down)
    if (!o && G.bosses && G.bosses.multiOn && G.bosses.multiOn()) return;
    if (!o) { e.boss.classList.add('hidden'); e.boss.classList.remove('multi'); document.body.classList.remove('boss-on', 'boss-many'); return; }
    e.boss.classList.remove('hidden'); e.boss.classList.remove('multi'); document.body.classList.add('boss-on'); document.body.classList.remove('boss-many');
    const nm = UI.bossNameHTML(o, G.bosses && G.bosses.active);
    if (e.bossName._h !== nm) { e.bossName.innerHTML = nm; e.bossName._h = nm; }
    // multi-boss fights (the twins): one bar per boss, side by side
    let sp = document.getElementById('boss-split');
    if (o.split) {
      if (!sp) { sp = document.createElement('div'); sp.id = 'boss-split'; e.boss.insertBefore(sp, e.boss.querySelector('#boss-shield')); }
      if (!sp.children.length || sp.children.length !== o.split.length) sp.innerHTML = o.split.map((_, i) => `<div class="bs-one ${i ? 'right' : 'left'}"><div class="bs-nm"></div><div class="bs-bar"><div class="bs-trail"></div><div class="bs-fill"></div><span class="bs-st"></span></div></div>`).join('');
      o.split.forEach((b, i) => {
        const el = sp.children[i], k2 = Math.max(0, b.hp) / Math.max(1, b.max);
        el.className = `bs-one ${i ? 'right' : 'left'} ${b.col || ''}${b.down ? ' down' : ''}${b.enraged ? ' enraged' : ''}${b.linked ? ' linked' : ''}`;
        const nm = `${U.esc(b.name)}${b.enraged ? ' 😡' : ''}`;
        if (el._nm !== nm) { el.querySelector('.bs-nm').innerHTML = nm; el._nm = nm; }
        el.querySelector('.bs-fill').style.width = (k2 * 100) + '%'; el.querySelector('.bs-trail').style.width = (k2 * 100) + '%';
        el.querySelector('.bs-st').textContent = b.down ? `膝をついた — 復活まで ${b.down.toFixed(1)}秒` : `${Math.round(k2 * 100)}%`;
      });
      sp.style.display = ''; e.boss.querySelector('#boss-bar').style.display = 'none';
    } else if (sp) { sp.style.display = 'none'; e.boss.querySelector('#boss-bar').style.display = ''; }
    const k = Math.max(0, o.hp) / o.max;
    e.bossFill.style.width = (k * 100) + '%'; e.bossTrail.style.width = (k * 100) + '%';
    e.bossShield.style.display = o.maxShield ? '' : 'none';
    if (o.maxShield) e.bossShieldFill.style.width = (o.shield / o.maxShield * 100) + '%';
    e.bossPhase.textContent = o.phase || '';
  };
  // a group of guardians (multiboss.js): one column each, side by side - its name line, its health, its shield, the duel's white gauge
  // and its hint. Built once for the group; each frame only what changed is written.
  UI.bossBars = function (list) {
    const e = UI.el, box = e.boss;
    if (!list || !list.length) return UI.bossBar(null);
    box.classList.remove('hidden'); box.classList.add('multi'); document.body.classList.add('boss-on', 'boss-many');
    let m = UI._bm;
    if (!m || !m.isConnected) { m = UI._bm = document.createElement('div'); m.id = 'boss-multi'; box.appendChild(m); }
    if (m._n !== list.length) {
      m._n = list.length; m.dataset.n = list.length;
      m.innerHTML = list.map(() => '<div class="bm-one"><div class="bm-nm"></div><div class="bm-bar"><div class="bm-trail"></div><div class="bm-fill"></div></div><div class="bm-sh"><i></i></div><div class="bm-duel"><i></i></div><div class="bm-ph"></div></div>').join('');
      m._els = [...m.children].map((c) => ({ c, nm: c.querySelector('.bm-nm'), fill: c.querySelector('.bm-fill'), trail: c.querySelector('.bm-trail'), sh: c.querySelector('.bm-sh'), shi: c.querySelector('.bm-sh i'), du: c.querySelector('.bm-duel'), dui: c.querySelector('.bm-duel i'), ph: c.querySelector('.bm-ph') }));
    }
    const D = G.Duel;
    list.forEach((b, i) => {
      const r = m._els[i], o = b._barO || { lv: b.level, name: b.def.name, title: b.def.title, hp: b.hp, max: b.maxHp };
      const nm = UI.bossNameHTML(o, b, true);
      if (r.nm._h !== nm) { r.nm.innerHTML = nm; r.nm._h = nm; }
      const k = b.dead ? 0 : Math.max(0, o.hp) / Math.max(1, o.max), w = (k * 100).toFixed(1) + '%';
      if (r._w !== w) { r._w = w; r.fill.style.width = w; r.trail.style.width = w; }
      const cls = 'bm-one' + (b.dead ? ' down' : '') + (D && D.cur && D.cur.b === b ? ' duel' : '') + (b._held ? ' held' : '');
      if (r.c.className !== cls) r.c.className = cls;
      const sh = o.maxShield ? (o.shield / o.maxShield * 100).toFixed(1) + '%' : '';
      if (r._s !== sh) { r._s = sh; r.sh.classList.toggle('on', !!sh); if (sh) r.shi.style.width = sh; }
      const s = b.duelSt, du = s && s.wg > 0 && s.wgMax > 0 && !b.dead ? (s.wg / s.wgMax * 100).toFixed(1) + '%' : '';
      if (r._d !== du) { r._d = du; r.du.classList.toggle('on', !!du); if (du) r.dui.style.width = du; }
      const ph = b.dead ? '' : o.phase || '';
      if (r.ph.textContent !== ph) r.ph.textContent = ph;
    });
  };
  UI.showInteract = function (o) {
    const p = UI.el.interact;
    if (!o) { if (UI._ikey !== null || !p.classList.contains('hidden')) p.classList.add('hidden'); UI._ikey = null; return; }
    if (G.NuTag) return G.NuTag.show(o);
    if (UI._ikey === o.key && !o.force) return;
    UI._ikey = o.key;
    p.classList.remove('hidden');
    p.style.setProperty('--rc', o.rc || 'var(--line)');
    UI.put(p, `<div class="ip-head"><div class="ip-icon${o.kc ? ' ' + o.kc : ''}">${o.icon}${G.Elem.badge(o.el)}</div><div><div class="ip-name">${U.esc(o.name)}</div><div class="ip-cat">${o.cat || ''}${o.el ? ' ' + G.Elem.chip(o.el) : ''}${G.Labels.html(o.offer ? o.offer.obj : o.it ? G.Inv.def(o.it) : G.SKILL_BY_ID[o.sk])}</div></div></div>${o.desc ? `<div class="ip-desc">${U.hpText(o.desc)}</div>` : ''}${o.stats ? `<div class="ip-stats">${o.stats}</div>` : ''}${o.note ? `<div class="ip-note">${o.note}</div>` : ''}<div class="ip-foot"><div class="ip-price ${o.afford === false ? 'no' : ''}">${o.price !== undefined ? '🪙 ' + (typeof o.price === 'string' ? o.price : U.fmt(o.price)) : ''}</div>${o.action === null ? '' : `<div class="ip-key">${G.K('interact')} ${o.action || '購入'}</div>`}</div>`); // (in place: the key pressed with the pointer let out stays)
  };
  // ---- centre-screen hold gauge (ornate chests) ----
  UI.holdRing = function (k, mode, o) { // (mode 'done': the ring full with a tick for a moment; o.label its words, else 開いた！)
    let el = UI._hr;
    if (!el) {
      el = UI._hr = document.createElement('div'); el.id = 'hold-ring';
      el.innerHTML = '<div class="hr-ring"></div><div class="hr-key">E</div><div class="hr-lab"></div>';
      UI.el.hud.appendChild(el);
    }
    const now = performance.now();
    // a hide request in the same game frame as a show (ritual gauge vs. the interaction pass) is ignored
    if (k < 0) { if (now > (UI._hrDone || 0) && UI._hrShownAt !== G.game.time && el.className !== '') el.className = ''; return; }
    UI._hrShownAt = G.game.time;
    if (mode === 'done') {
      UI._hrDone = now + 450;
      el.className = 'on done'; el.style.setProperty('--p', '100%');
      el.querySelector('.hr-key').textContent = '✓'; el.querySelector('.hr-lab').textContent = (o && o.label) || '開いた！';
      return;
    }
    if (now < (UI._hrDone || 0)) return;
    const cn = 'on' + (mode === 'pry' ? ' pry' : '') + (k > 0.75 ? ' near' : '') + (o && o.cls ? ' ' + o.cls : '');
    if (el.className !== cn) el.className = cn;
    const pv = (k * 100).toFixed(1) + '%'; if (el._pv !== pv) { el._pv = pv; el.style.setProperty('--p', pv); }
    const hk = el._hk || (el._hk = el.querySelector('.hr-key')), hl = el._hl || (el._hl = el.querySelector('.hr-lab'));
    const kt = o && o.center ? o.center : k > 0 ? Math.floor(k * 100) + '%' : G.K('interact');
    const lt = o && o.label ? o.label : mode === 'pry' ? 'こじ開け中…' : k > 0 ? `${G.K('interact')} を押し続けて` : `${G.K('interact')} 長押しで開ける`;
    if (hk.textContent !== kt) hk.textContent = kt; if (hl.textContent !== lt) hl.textContent = lt;
  };
  UI.shakeInteract = function () { const p = UI.el.interact; p.classList.remove('shake'); void p.offsetWidth; p.classList.add('shake'); };
  UI.showHud = function (on) { UI.el.hud.classList.toggle('hidden', !on); };
  UI.statusOverlay = function (on, force, compact) {
    const o = UI.el.statusOv, mark = document.documentElement.classList;
    // (while the inventory is only drawn, unseen, the column is its own and is put away with it: invui.js ghost. A pause leaves it be;
    // the status sheet shown for real puts the drawing away first)
    if (!on) { mark.remove('scr-sheet'); if (UI._ghost) return; if (!o._parked) o.classList.add('hidden'); if (G.StatusUI) G.StatusUI.unmount(); UI.tt.style.display = 'none'; return; }
    if (UI._ghost && G.InvUI && G.InvUI.endGhost) G.InvUI.endGhost();
    // holding Tab auto-repeats keydown: only build the sheet once per press, otherwise it keeps jumping back to the top
    if (!o.classList.contains('hidden') && !o._parked && !force) return;
    if (o._inv) { o._inv = false; o._h = null; unplace(o); } // (the inventory's short sheet is replaced: the next inventory opening builds it again)
    const keep = o.scrollTop;
    unpark(o); o.classList.remove('hidden'); mark.add('scr-sheet'); // (what is said comes up over it: style.css #toasts)
    o.innerHTML = UI.statusHTML(compact);
    o.scrollTop = force ? keep : 0;
    if (G.StatusUI) G.StatusUI.mount(o);
  };
  // (not while the inventory is only drawn, not open: invui.js ghost)
  UI.statusOpen = () => !UI.el.statusOv.classList.contains('hidden') && !UI.el.statusOv._parked && !UI._ghost;
  // The inventory's status column (invui.js) lives in the same overlay. It is patched in place (UI.morph: only what changed is
  // rebuilt), and while the inventory is closed - or shows a chest - it is parked instead of hidden: invisible, its contents skipped
  // (content-visibility) so the closing and opening of the inventory neither restyle nor lay it out again. Unparking replays its
  // pop-in, as showing it did.
  const PARK = [['display', 'block', 'important'], ['visibility', 'hidden', ''], ['content-visibility', 'hidden', ''], ['animation', 'none', '']];
  const POS = ['left', 'top', 'width', 'height', 'right', 'bottom'];
  function park(o) { if (o._parked) return; o._parked = true; for (const [k, v, p] of PARK) o.style.setProperty(k, v, p); }
  function unpark(o) { if (!o._parked) return; o._parked = false; for (const [k] of PARK) o.style.removeProperty(k); }
  function unplace(o) { if (!o._pos) return; o._pos = null; for (const k of POS) o.style.removeProperty(k); }
  UI.statusSheet = function (on) {
    const o = UI.el.statusOv;
    if (!on) { if (o._inv && !o.classList.contains('hidden')) park(o); else if (!o._parked) o.classList.add('hidden'); return; }
    if (!o._st) { o._st = 1; o.addEventListener('scroll', () => { o._top = o.scrollTop; }, { passive: true }); }
    if (!o._inv) { o._inv = true; o._h = null; o.textContent = ''; o._top = 0; }
    const html = UI.statusHTML(true), off = o._parked || o.classList.contains('hidden');
    if (o._h !== html) { UI.morph(o, html); o._h = html; }
    unpark(o); o.classList.remove('hidden');
    if (off && o._top) o.scrollTop = 0; // (every opening starts at the top of the sheet, as before)
  };
  // where the status column sits over the inventory's left cell (only written when it moved)
  UI.statusPlace = function (r) {
    const o = UI.el.statusOv, k = r.left + ',' + r.top + ',' + r.width + ',' + r.height;
    if (o._pos === k) return;
    o._pos = k;
    o.style.setProperty('left', r.left + 'px', 'important'); o.style.setProperty('top', r.top + 'px', 'important');
    o.style.setProperty('width', r.width + 'px', 'important'); o.style.setProperty('height', r.height + 'px', 'important');
    o.style.setProperty('right', 'auto', 'important'); o.style.setProperty('bottom', 'auto', 'important');
  };
  // ---- patching markup in place: the new markup is parsed off the page and its icon characters drawn the way the page's icon pass
  // (icons.js) draws them; then only the nodes that differ are changed, so whatever stayed the same keeps its layout, its paint and
  // its listeners. Children with a key (an item cell: data-where + data-uid; a 3D preview: data-pv) are matched by the key.
  const nkey = (n) => (n.nodeType !== 1 ? null : n.hasAttribute('data-uid') ? 'u' + n.getAttribute('data-where') + ':' + n.getAttribute('data-uid') : n.hasAttribute('data-pv') ? 'p' + n.getAttribute('data-pv') : null);
  function syncAttrs(a, b) {
    const ba = b.attributes, aa = a.attributes;
    for (let i = 0; i < ba.length; i++) { const t = ba[i]; if (a.getAttribute(t.name) !== t.value) a.setAttribute(t.name, t.value); }
    if (aa.length !== ba.length) for (let i = aa.length - 1; i >= 0; i--) if (!b.hasAttribute(aa[i].name)) a.removeAttribute(aa[i].name);
  }
  // (UI.put: a field's value and tick are set from the new markup too, as a fresh one would have them - not the one being typed in)
  let formSync = false;
  function syncForm(a, b) {
    if (a === document.activeElement) return;
    if (a.nodeName === 'INPUT') {
      if (a.type === 'checkbox' || a.type === 'radio') { const c = b.hasAttribute('checked'); if (a.checked !== c) a.checked = c; } else { const v = b.getAttribute('value') || ''; if (a.value !== v) a.value = v; }
    } else if (a.nodeName === 'TEXTAREA') { if (a.value !== b.textContent) a.value = b.textContent; }
    else if (a.nodeName === 'SELECT') { const o = Array.from(b.querySelectorAll('option')), i = Math.max(0, o.findIndex((x) => x.hasAttribute('selected'))); if (a.options.length && a.selectedIndex !== i) a.selectedIndex = i; }
  }
  function syncNode(a, b) {
    if (a.nodeType !== 1) { if (a.nodeValue !== b.nodeValue) a.nodeValue = b.nodeValue; return; }
    syncAttrs(a, b);
    if (a.nodeName !== 'CANVAS') syncKids(a, b); // (a canvas keeps what is drawn in it)
    if (formSync && (a.nodeName === 'INPUT' || a.nodeName === 'SELECT' || a.nodeName === 'TEXTAREA')) syncForm(a, b);
  }
  // (UI.put: children without a key are matched by their kind - the tag, the id or the first class - so that a node put in or taken
  // out does not shift the ones after it onto the wrong nodes: a block shown above a button no longer makes the button a new one)
  const soft = (n) => (n.nodeType !== 1 ? n.nodeName : n.id ? n.nodeName + '#' + n.id : n.nodeName + '.' + (n.classList[0] || ''));
  function syncKids(a, b) {
    const nb = Array.from(b.childNodes);
    let want = null, live = null;
    for (const n of nb) { const k = nkey(n); if (k) (want || (want = new Set())).add(k); }
    // keyed children that are gone are taken out first, so the ones that stay keep their order and need no moving
    for (const n of Array.from(a.childNodes)) { const k = nkey(n); if (!k) continue; if (want && want.has(k) && !(live && live.has(k))) (live || (live = new Map())).set(k, n); else a.removeChild(n); }
    // (put: how many of each kind are still to come after the place being matched)
    let rest = null, at = -1;
    if (formSync) { rest = new Map(); for (const n of nb) if (!nkey(n)) { const q = soft(n); rest.set(q, (rest.get(q) || 0) + 1); } }
    for (let i = 0; i < nb.length; i++) {
      const y = nb[i], x = a.childNodes[i] || null, k = nkey(y), m = k && live ? live.get(k) : null;
      if (rest && !k && at !== i) { at = i; const q = soft(y); rest.set(q, rest.get(q) - 1); }
      if (m) { live.delete(k); if (m !== x) a.insertBefore(m, x); syncNode(m, y); continue; }
      if (!x) { a.appendChild(y); continue; }
      if (!k && !nkey(x)) {
        if (rest) {
          const sx = soft(x);
          if (sx !== soft(y)) {
            if (rest.get(sx) > 0) { a.insertBefore(y, x); continue; } // y is new here: x comes later
            a.removeChild(x); i--; continue; // x is gone: this place is matched again
          }
        }
        if (x.nodeType === y.nodeType && x.nodeName === y.nodeName) syncNode(x, y); else a.replaceChild(y, x);
        continue;
      }
      a.insertBefore(y, x);
    }
    while (a.childNodes.length > nb.length) a.removeChild(a.lastChild);
  }
  UI.morph = function (el, html) {
    const t = document.createElement('template'); t.innerHTML = html;
    if (G.Icons && G.Icons.scan) for (const n of Array.from(t.content.childNodes)) G.Icons.scan(n);
    syncKids(el, t.content);
  };
  // UI.put(el, html): what el.innerHTML = html did for a screen's part, without building it again. The nodes that stay are kept (the
  // button being pressed, the scroll, the focus, the hover, an animation under way); like new ones they carry no handlers of the last
  // drawing (on... are taken off: the caller wires them again, as it did after innerHTML) and their fields show the markup's values.
  // Listeners added with addEventListener do stay: a caller that adds them marks the node (el._hv and the like) and adds them once.
  const ON = ['onclick', 'ondblclick', 'oncontextmenu', 'onmousedown', 'onmouseup', 'onmouseenter', 'onmouseleave', 'onmouseover', 'onmouseout', 'onmousemove',
    'onpointerdown', 'onpointerup', 'onpointermove', 'onpointerenter', 'onpointerleave', 'oninput', 'onchange', 'onkeydown', 'onkeyup', 'onwheel', 'onscroll', 'onfocus', 'onblur'];
  const unwire = (n) => { for (const k of ON) if (n[k]) n[k] = null; };
  function putFrom(el, src) {
    for (const n of el.querySelectorAll('*')) unwire(n);
    formSync = true;
    try { syncKids(el, src); } finally { formSync = false; }
  }
  UI.put = function (el, html) {
    if (!el) return;
    const t = document.createElement('template'); t.innerHTML = html;
    if (G.Icons && G.Icons.scan) for (const n of Array.from(t.content.childNodes)) G.Icons.scan(n);
    putFrom(el, t.content);
  };
  UI.statusScroll = function (dy) {
    const o = UI.el.statusOv, step = Math.sign(dy) * Math.min(400, Math.max(40, Math.abs(dy)));
    // scroll the sheet itself, or a scrollable column inside it if the sheet has no room to move
    const before = o.scrollTop; o.scrollTop += step;
    if (o.scrollTop !== before) return;
    for (const el of o.querySelectorAll('*')) if (el.scrollHeight > el.clientHeight + 4 && /auto|scroll/.test(getComputedStyle(el).overflowY)) { el.scrollTop += step; }
  };
  UI.statsTable = function () {
    const st = P.stats;
    const rows = Object.entries(G.STAT_NAMES).map(([k, [ic, nm, t]]) => {
      let v = st[k];
      if (t === 'p') v = (k === 'critChance' || k === 'armor' || k === 'cdr') ? Math.round(v * 100) + '%' : U.pct(v);
      else if (t === 'x') v = '×' + v.toFixed(2);
      else if (t === 'cd') v = Math.round((v - 1) * 100) + '%';
      else v = Math.round(v * 10) / 10;
      return `<div class="si-stat" ${G.statTip(k)}><span>${ic} ${nm}</span><b>${v}</b></div>`;
    });
    return rows.join('');
  };

  // ---------------- a press under way ----------------
  // From a button's pointerdown to its click: a part of a screen drawn again in that time (a timer, a message from the net) takes the
  // pressed button away, and the click never comes (or lands on what took its place). Such redraws wait for the press to end:
  // UI.afterPress(fn) runs fn now, or once the button is let go (after its click). A press held over 2 s waits for nothing.
  let pressT = 0, pressQ = [];
  const pressOn = () => pressT && performance.now() - pressT < 2000;
  const pressEnd = () => {
    if (!pressT) return;
    pressT = 0;
    setTimeout(() => { const q = pressQ; pressQ = []; for (const f of q) { try { f(); } catch (e) { console.error(e); } } }, 0);
  };
  document.addEventListener('pointerdown', (e) => { if (e.button === 0 && !(G.input && G.input.locked)) pressT = performance.now(); }, true);
  for (const t of ['pointerup', 'pointercancel']) window.addEventListener(t, pressEnd, true);
  window.addEventListener('blur', pressEnd);
  UI.pressing = () => !!pressOn();
  UI.afterPress = (f) => { if (!pressOn()) return f(); if (!pressQ.includes(f)) pressQ.push(f); };

  // ---------------- screens ----------------
  // a screen that is rebuilt (a sale, a purchase, a key change...) keeps its scroll position: remembered per scrollable element
  // (by its place in the tree) and put back when the new screen has the same heading. The heading is read without its numbers, its
  // emoji and its spaces: an emoji drawn as a picture (the icon set, glyphs) leaves no text behind, so the same heading read before
  // and after the drawing differed and nothing was kept
  // (a screen whose heading changes with what it shows - a class's branch - names itself: data-sig on its frame)
  const sig = (s) => { const f = s.firstElementChild; if (f && f.hasAttribute('data-sig')) return '#' + f.getAttribute('data-sig'); const h = s.querySelector('h2, .ch-title, .c-title'); return h ? h.textContent.replace(/[\d,.\s]+|\p{Extended_Pictographic}|[\p{M}\p{Cf}]/gu, '') : ''; };
  // (a screen put over it for a moment - a confirmation - and then the screen built again: its place is kept here by its heading until
  // the screens are closed)
  let bySig = new Map();
  const snapScroll = () => {
    const s = UI.el.screens.firstElementChild; if (!s) return null;
    const pos = [], walk = (el, path) => { if (el.scrollTop > 0) pos.push([path, el.scrollTop]); [...el.children].forEach((c, i) => walk(c, path + '/' + i)); };
    walk(s, ''); return { sig: sig(s), pos, t: performance.now() };
  };
  // The same screen drawn again (the same heading, or the same frame and look: a purchase, a tab, a key set, a reroll, a page of the same
  // panel, a timer, a message from the net) is not built again: its nodes are brought to the new markup in place (UI.put), so the
  // pressed button, the scroll, the focus, the hover and an animation under way stay, and nothing blinks. The screen's node is the same one: s._gen counts its
  // drawings (UI.gone(s, gen): a later drawing, or the screen closed). UI._fresh = true before the call builds it anew.
  let screenGen = 0;
  const putScroll = (s, keep) => { for (const [path, top] of keep.pos) { let el = s; for (const i of path.split('/').filter(Boolean)) el = el && el.children[+i]; if (el) el.scrollTop = top; } };
  const frameOf = (s) => { const f = s.firstElementChild; return f ? f.nodeName + '.' + f.className : ''; };
  UI.gone = (s, gen) => !s || !s.isConnected || s._gen !== gen;
  const hover = (s) => s.querySelectorAll('button, .card, .choice, .cx-tab, .cx-item').forEach((b) => { if (!b._hv) { b._hv = 1; b.addEventListener('mouseenter', () => G.sfx.ui('hover')); } });
  UI.screen = function (html, cls) {
    const box = UI.el.screens, old = box.firstElementChild, fresh = UI._fresh; UI._fresh = false;
    if (old && !fresh && box.childElementCount === 1 && old._cls !== undefined) {
      const t = document.createElement('template'); t.innerHTML = `<div class="screen ${cls || ''}">${html}</div>`;
      const nw = t.content.firstElementChild;
      if (G.Icons && G.Icons.scan) G.Icons.scan(nw);
      const k = sig(nw);
      if ((k && k === sig(old)) || (old._cls === (cls || '') && frameOf(nw) === frameOf(old))) {
        const k0 = sig(old), tab = UI._noKeep, page = k !== k0; UI._noKeep = false; UI._scrollKeep = null;
        if (page && k0) { const sn = snapScroll(); if (sn) bySig.set(k0, sn); } // (another page of the panel: this one's place is kept to come back to)
        unwire(old); old.removeAttribute('style');
        old.className = nw.className + ' again'; old._cls = cls || ''; // (it is up already: it does not come in again)
        // (the frame itself is kept even when its class changes - a tab of the bench that is another screen's: its heading and tabs stay)
        const fo = old.firstElementChild, fn = nw.firstElementChild;
        if (fo && fn && old.childNodes.length === 1 && nw.childNodes.length === 1 && fo.nodeName === fn.nodeName) { for (const n of old.querySelectorAll('*')) unwire(n); formSync = true; try { syncNode(fo, fn); } finally { formSync = false; } } else putFrom(old, nw);
        // (a tab change starts from the top; so does another page, unless it was shown before and is come back to)
        if (tab || page) { if (tab) bySig.clear(); for (const el of [old, ...old.querySelectorAll('*')]) if (el.scrollTop) el.scrollTop = 0; if (page && !tab && bySig.has(k)) putScroll(old, bySig.get(k)); }
        old._kept = true; old._put = true; old._gen = ++screenGen;
        hover(old); scrMarks();
        return old;
      }
    }
    const snap = snapScroll(); if (snap && snap.sig) bySig.set(snap.sig, snap);
    let keep = snap || (UI._scrollKeep && performance.now() - UI._scrollKeep.t < 500 ? UI._scrollKeep : null);
    UI._scrollKeep = null; if (UI._noKeep) { keep = null; UI._noKeep = false; bySig.clear(); } // (a tab change starts from the top)
    UI.el.screens.innerHTML = `<div class="screen ${cls || ''}">${html}</div>`;
    const s = UI.el.screens.firstChild;
    // the same screen built again (a purchase, a tab, a key set): it does not come in again. Its fade and its panel's pop from 92 %
    // moved every button under the pointer for a quarter of a second, and a second press in that time missed or took the one beside it
    if (snap && snap.sig && snap.sig === sig(s)) s.classList.add('again');
    if (keep && keep.sig !== sig(s) && bySig.has(sig(s))) keep = bySig.get(sig(s));
    if (keep && keep.pos.length && keep.sig === sig(s)) { s._kept = true; putScroll(s, keep); }
    s._cls = cls || ''; s._put = false; s._gen = ++screenGen;
    hover(s); scrMarks();
    return s;
  };
  UI.clearScreen = function () { UI._scrollKeep = snapScroll(); bySig = new Map(); UI.el.screens.innerHTML = ''; scrMarks(); UI.tt.style.display = 'none'; UI._buffApi = null; };

  // the version shown on the title and the pause screen: when the release was made and its build (index.html; 'dev' in the working tree)
  UI.version = () => { const b = String(window.BUILD || 'dev'), at = String(window.BUILD_AT || ''); return at ? `ver. ${at} · ${b}` : `ver. ${b}`; };
  UI.title = function () {
    // (the records - clears, foes felled, runs - are read in the hall: the codex's 記録 page and the banners of the clears)
    // the run put aside last (the one the hall's lift would go on with: lobby.js L.refreshResume): 続きから, first and largest, straight into it
    // (busy: that run is being played in another tab - said on the button, which waits: tabs.js)
    const rs = G.Lobby && G.Lobby.refreshResume ? G.Lobby.refreshResume() : 0, bs = rs ? 0 : G.save.data.settings.hallSlot | 0, busy = !!bs && G.Tabs.busy(bs), rd = rs ? G.game.loadRun(rs) : null;
    let cont = '', go = busy ? { why: G.Tabs.WHY } : null;
    if (rd) {
      const cl = G.Classes && G.Classes.BY[rd.cls || (rd.run && rd.run.cls)], df = rd.run && rd.run.diff && G.Run.DIFFS[rd.run.diff.id] ? rd.run.diff : null;
      const line = [cl ? `${cl.icon} ${cl.name}` : '', df ? G.Run.label(df) : '', `エリア ${rd.area}`].filter(Boolean).join('・'); go = { line };
      cont = `<button class="btn primary t-cont" id="t-cont"><span class="t-cont-h">▶ 続きから</span><small class="t-cont-s">${U.esc(line)}</small></button>`;
    } else if (busy) cont = `<button class="btn t-cont" id="t-cont" disabled><span class="t-cont-h">▶ 続きから</span><small class="t-cont-s">${G.Tabs.WHY}</small></button>`;
    const s = G.NuMenu ? G.NuMenu.title(go) : UI.screen(`<div class="title-wrap">
      <div class="title-logo">ABYSSAL DESCENT</div>
      <div class="title-jp">深 淵 降 下</div>
      <div class="title-menu${cont ? ' has-cont' : ''}">
        ${cont}
        <button class="btn${rd ? '' : ' primary'}" id="t-enter">⬇️ 入る</button>
        <button class="btn" id="t-settings">⚙️ 設定</button>
        <button class="btn" id="t-quit">🚪 ゲーム終了</button>
      </div>
      <div class="title-foot">ゲーム開始時にマウスカーソルを固定</div>
      <div class="title-ver">${UI.version()}</div>
    </div>`);
    { const b = s.querySelector('#t-cont'); if (b) b.onclick = () => { G.sfx.init(); G.sfx.ui('select'); if (G.game.resumeFromTitle(rs)) b.disabled = true; else UI.title(); }; }
    // in: standing in the hall of descent behind this screen, at once (lobby.js). The difficulty, the records to go on with, the class,
    // the codex, the training and the friends (the bell) are its stations now
    s.querySelector('#t-enter').onclick = () => { G.sfx.init(); G.sfx.ui('select'); if (G.Prologue && G.Prologue.due()) G.Prologue.open(); else if (G.Lobby) G.Lobby.enter(); else G.game.startRun(); }; // (a save never played: the prologue first, prologue.js)
    s.querySelector('#t-settings').onclick = () => { G.sfx.init(); G.sfx.ui('open'); UI.settings(() => UI.title()); };
    s.querySelector('#t-quit').onclick = () => { G.sfx.init(); G.sfx.ui('click'); G.game.quitGame(() => UI.title()); };
  };
  G.on('tabs', () => { if (G.game && G.game.state === 'title' && document.getElementById('t-enter')) UI.title(); });
  // the screen left standing when ゲーム終了 cannot close the window (a plain browser tab: game.js GM.quitGame). back: 戻る
  UI.quitScreen = function (back) {
    const s = G.NuMenu ? G.NuMenu.quit(!!(G.save.refused || G.save.runRefused)) : UI.screen(`<div class="panel quit-panel">${G.HallUI ? G.HallUI.title('power', 'ゲーム終了') : '<h2>ゲーム終了</h2>'}
      <div class="quit-line">${G.save.refused || G.save.runRefused ? '⚠ 記録を保存できなかった<br>ブラウザの保存設定と空き容量を確認' : '記録は保存済み<br>このタブを閉じれば終了'}</div>
      <div class="col"><button class="btn" id="q-back" data-esc>↩ 戻る</button></div></div>`, 'dim');
    s.querySelector('#q-back').onclick = () => back();
  };
  // ---- save slots (three records of a run in progress) ----
  UI.firstUsedSlot = () => { for (let i = 1; i <= G.game.SLOTS; i++) if (G.game.loadRun(i)) return i; return 0; };
  // (who else is in a record: the names kept with a run played with others)
  UI.teamOf = (d) => (d && d.team && typeof d.team === 'object' ? Object.values(d.team).filter((t) => t && t.name).map((t) => U.esc(t.name)).join('・') : '');
  const slotText = (i) => {
    const d = G.game.loadRun(i), n = `スロット${i}`;
    if (!d) return { label: `${n}　空き`, sub: '' };
    const df = d.run && d.run.diff && G.Run.DIFFS[d.run.diff.id] ? G.Run.label(d.run.diff) : '', t = new Date(d.t); // (the extra's own level by its name, as the title's 続きから says it)
    const p2 = (v) => String(v).padStart(2, '0');
    const cl = G.Classes && G.Classes.BY[d.cls || (d.run && d.run.cls)];
    return { label: `${n}　${cl ? cl.icon + ' ' + cl.name + '・' : ''}エリア ${d.area}${df ? '・' + df : ''}`, sub: `最終保存 ${t.getMonth() + 1}/${t.getDate()} ${p2(t.getHours())}:${p2(t.getMinutes())}${UI.teamOf(d) ? '　👥 ' + UI.teamOf(d) : ''}`, cls: cl };
  };
  UI.slotText = slotText; // (the records' own screen: the stele's, js/lobby_stele.js)
  // delete one record after asking; afterwards (deleted or not) back(), to the screen it was asked from
  UI.slotConfirmDelete = function (i, back) {
    const GM = G.game, tx = slotText(i);
    UI.choice('記録を消しますか？', `${tx.label}（${tx.sub}）を消します。元に戻せません。`, [
      { icon: '🗑', label: '消す', gone: true, onPick: () => { GM.clearRun(i); if (GM.slot === i) GM.slot = null; back(); } },
      { icon: '↩', label: 'キャンセル', onPick: back },
    ], back);
  };
  // a slot for a new run: the first free one, or (all three taken) the one the player chooses to replace
  UI.slotForNew = function (cb, cancel) {
    const GM = G.game, free = GM.firstEmptySlot();
    if (free) return cb(free);
    G.input.exitLock(); if (GM.state !== 'title') GM.state = 'modal';
    const opts = [], art = /\p{Extended_Pictographic}\uFE0F?\s*/u;
    for (let i = 1; i <= GM.SLOTS; i++) {
      const tx = slotText(i), ic = (G.NuPick && (art.exec(tx.label) || [''])[0].trim()) || '♻'; if (G.NuPick) tx.label = tx.label.replace(art, ''); // (a PC: the class's drawing at the row's left, not in its words)
      if (G.Tabs.busy(i)) { opts.push({ icon: ic, label: tx.label, sub: G.Tabs.WHY, disabled: true }); continue; }
      opts.push({ icon: ic, label: tx.label, sub: `${tx.sub}　上書きして開始`, onPick: () => UI.choice('この記録を上書きしますか？', `${tx.label}（${tx.sub}）は消えます。`, [{ icon: '⚔️', label: '上書きして始める', onPick: () => cb(i) }, { icon: '↩', label: 'キャンセル', onPick: () => UI.slotForNew(cb, cancel) }], () => UI.slotForNew(cb, cancel)) });
    }
    opts.push({ icon: '↩', label: 'キャンセル', onPick: cancel });
    UI.choice('記録が満杯です', '新しく始めるにはどれか1つを上書きします。', opts, cancel);
  };
  UI.help = function (back) {
    if (G.NuSys) return void G.NuSys.open('help', back); // (the PC's own: js/nuisys.js. So the three below)
    const S = G.save.data.settings;
    const k = (a, b) => `<kbd>${a}</kbd><span>${b}</span>`;
    const s = UI.screen(`<div class="panel help-panel" style="width:min(920px,94vw)">${G.HallUI ? G.HallUI.title('keys', '操作方法') : '<h2>🎮 操作方法</h2>'}
      <div class="keys">
        ${k(['forward', 'left', 'back', 'right'].map(G.K).join(' '), '移動')}${k(G.K('jump'), 'ジャンプ・段差の前で長押しでよじ登り・空中の壁際で壁ジャンプ')}${k('空中で' + G.K('crouch'), 'パイルドライバー')}
        ${k(G.K('sprint'), S.autoSprint ? '押している間 歩く' : S.sprintTap === false ? '押している間 スプリント' : 'スプリント・1回押すと継続')}${k(G.BIND.crouch.map(G.input.codeName).filter((v, i, a) => a.indexOf(v) === i).join(' / '), 'しゃがみ・スプリント中はスライディング')}
        ${k('左クリック', '射撃・近接武器は連撃')}${k('右クリック', 'ADS・近接武器は重撃')}
        ${k(G.K('reload'), 'リロード・近接武器は長押しで近接防御')}${k(G.K('w3'), '近接武器に切り替え')}
        ${k(G.K('grapple'), `グラップル・長押しで巻き取り・${G.K('jump')}で解除`)}${k(G.K('interact'), 'インタラクト')}
        ${k(G.input.skillKey(0), 'アルティメット')}${k(G.input.skillKeys().join(' / '), 'スキル')}
        ${k(G.K('grenade'), '投擲物を構える・左クリックで投げる・長押しで選択ホイール')}${k(G.K('cycleGrenade'), '投擲物の切り替え')}
        ${k(G.K('flask'), `薬瓶を飲む（${G.Flask ? G.Flask.max() : 0}回）・守護者撃破で補充・長押しで薬瓶・救急キット・酒を選択`)}${k(G.K('item1'), '消耗品の使用・長押しで選択ホイール')}${k(['w1', 'w2', 'w3'].map(G.K).join('・') + ' / ホイール', '武器の切り替え')}
        ${k(G.K('status') + ' / ' + G.K('inventory'), 'インベントリ・装備・ステータス')}${k(G.K(G.game.boonKey()), '加護の選択をあとにする・開き直す')}${k('Esc / I', 'ポーズ')}
      </div>
      <h3>流れ</h3>
      <div style="font-size:13.5px;line-height:1.7;color:#ddd3c0">目標を達成すると門が開く・門の上の札が行き先<br>7エリアごとに守護者・その手前はショップ<br>シールドにはEMP・雷・爆発が有効</div>
      <div class="help-ft" style="margin-top:18px;text-align:right"><button class="btn" id="h-back">↩ 戻る</button></div></div>`, 'dim');
    s.querySelector('#h-back').onclick = () => { G.sfx.ui('back'); back(); };
  };
  // words without the picture in front of them (the settings' rows and tabs, the key-binding screen's names)
  const noPic = (t) => String(t).replace(/^(?:[\p{Extended_Pictographic}←-⇿️‍]+\s*)+/u, '');
  UI.noPic = noPic;
  UI.settings = function (back) {
    if (G.NuSys) return void G.NuSys.open('set', back);
    const S = G.save.data.settings;
    if (S.askTutorial === undefined) S.askTutorial = true;
    if (S.motionBlur === undefined) S.motionBlur = true; // (a save from before the setting: on)
    if (S.bright === undefined) S.bright = 1;
    // number settings: [min, max, step, shown as (x100 = percent), unit]; each has a slider and a box to type the value in
    const NUM = { sens: [0.1, 3, 0.001, 1, ''], adsSens: [0.2, 1.5, 0.001, 1, ''], fov: [80, 120, 1, 1, '°'], bright: [0.5, 2, 0.01, 100, '%'], volume: [0, 1, 0.01, 100, '%'], bgm: [0, 1, 0.01, 100, '%'], shake: [0, 1.5, 0.01, 100, '%'], bob: [0, 1.5, 0.01, 100, '%'] };
    const shown = (id, v) => { const [, , st, k] = NUM[id]; return k === 100 ? String(Math.round(v * 100)) : st >= 1 ? String(Math.round(v)) : (+v).toFixed(st < 0.01 ? 3 : 2); };
    // (the rows' words without their old pictures: the screen's heading carries the one drawing)
    const rowR = (id, label) => { label = noPic(label); const [min, max, step, k, unit] = NUM[id]; return `<div class="set-row"><span>${label}</span><input type="range" id="s-${id}" min="${min}" max="${max}" step="${step}" value="${S[id]}"><span class="v" id="v-${id}"><input type="number" class="set-num" id="n-${id}" min="${min * k}" max="${max * k}" step="${step * k}" value="${shown(id, S[id])}"><span class="set-unit">${unit}</span></span></div>`; };
    const rowC = (id, label) => `<div class="set-row"><span>${noPic(label)}</span><input type="checkbox" id="s-${id}" ${S[id] ? 'checked' : ''}><span></span></div>`;
    const head = (t) => `<div class="set-head">${t}</div>`;
    // the tabs and what is on each (the frame-rate cap is put in after the quality row by game.js, the phone's layout button above the tabs by mobile.js)
    const TABS = [
      ['ctrl', '🎮 操作', head('視点') + rowR('sens', '🖱️ マウス感度') + rowR('adsSens', '🎯 ADS感度倍率') + rowC('invertY', '↕️ 上下反転')
        + head('移動') + rowC('crouchToggle', '🧎 しゃがみ切替式') + rowC('autoSprint', `🏃 常に走る・${G.K('sprint')}で歩く`) + rowC('sprintTap', '🏃 スプリント切替式')
        + head('スキル') + rowC('castRelease', '🎯 狙うスキルは押して離すと発動')
        + head('キー') + `<div class="set-row"><span>キー配置</span><button class="btn small" id="s-keys">キー設定を開く</button><span></span></div>`],
      ['view', '🖥️ 映像', head('見え方') + rowR('bright', '☀️ 明るさ') + rowR('fov', '👁️ 水平視野角')
        + head('画質') + `<div class="set-row"><span>画質</span><select id="s-quality"><option value="low">低</option><option value="med">中</option><option value="high">高</option></select><span></span></div>` + rowC('motionBlur', '💨 モーションブラー') + rowC('fullscreen', '⛶ 開始時フルスクリーン')
        + head('揺れ') + rowR('shake', '📳 画面揺れ') + rowR('bob', '🚶 視点の揺れ')],
      ['misc', '🔊 音・その他', head('音') + rowR('volume', '🔊 音量') + rowR('bgm', '🎵 BGM の音量')
        + head('表示') + rowC('dmgNums', '🔢 ダメージ表記') + rowC('showFps', '📈 FPS表示') + rowC('showSpeed', '🏃 移動速度表示')
        + head('ゲーム') + rowC('askTutorial', '案内を出す') + `<div class="set-row"><span>データのリセット</span><button class="btn small" id="s-reset">リセットする…</button><span></span></div>`],
    ];
    const tab0 = TABS.some((t) => t[0] === UI._setTab) ? UI._setTab : 'ctrl';
    const HU = G.HallUI;
    const s = UI.screen(`<div class="panel set-panel">${HU ? HU.title('settings', '設定') : '<h2>⚙️ 設定</h2>'}
      <div class="set-tabs">${TABS.map(([k, t]) => `<button class="set-tab${k === tab0 ? ' on' : ''}" data-tab="${k}">${noPic(t)}</button>`).join('')}</div>
      <div class="set-body">${TABS.map(([k, , h]) => `<div class="set-page" data-page="${k}"${k === tab0 ? '' : ' hidden'}>${h}</div>`).join('')}</div>
      <div class="hs-foot" style="margin-top:18px;text-align:right"><button class="btn" id="s-back">↩ ${HU ? HU.leaveWord(back) : '戻る'}</button></div></div>`, 'dim');
    s.querySelectorAll('.set-tab').forEach((b) => b.onclick = () => {
      G.sfx.ui('click'); UI._setTab = b.dataset.tab;
      s.querySelectorAll('.set-tab').forEach((x) => x.classList.toggle('on', x === b));
      s.querySelectorAll('.set-page').forEach((x) => { x.hidden = x.dataset.page !== b.dataset.tab; });
    });
    s.querySelector('#s-reset').onclick = () => { G.sfx.ui('click'); UI.resetData(() => UI.settings(back)); };
    s.querySelector('#s-quality').value = S.quality;
    s.querySelector('#s-keys').onclick = () => { G.sfx.ui('click'); UI.keyConfig(() => UI.settings(back)); };
    for (const id of Object.keys(NUM)) {
      const [min, max, step, k] = NUM[id], inp = s.querySelector('#s-' + id), num = s.querySelector('#n-' + id);
      // clamp to the range and snap to the step, then show it in both the slider and the box
      const set = (x) => {
        x = +(Math.round(Math.min(max, Math.max(min, x)) / step) * step).toFixed(3);
        S[id] = x; inp.value = x; num.value = shown(id, x);
        if (id === 'volume') G.sfx.setVolume(x);
        if (id === 'bgm' && G.bgm) G.bgm.setVolume(x);
        if (id === 'bright' && G.game.applyBright) G.game.applyBright();
        G.save.write();
      };
      inp.oninput = () => set(+inp.value);
      num.onchange = () => { const x = parseFloat(num.value); if (isFinite(x)) set(x / k); else num.value = shown(id, S[id]); };
      num.onkeydown = (e) => { if (e.key === 'Enter') num.blur(); };
    }
    // (a row that does nothing under another setting is shown off: the toggle sprint while always running, the blur on low quality)
    const offRows = () => { for (const [id, off] of [['sprintTap', !!S.autoSprint], ['motionBlur', S.quality === 'low']]) { const inp = s.querySelector('#s-' + id); if (!inp) continue; inp.disabled = off; const r = inp.closest('.set-row'); if (r) r.style.opacity = off ? '0.45' : ''; } };
    for (const id of ['dmgNums', 'crouchToggle', 'autoSprint', 'sprintTap', 'invertY', 'castRelease', 'fullscreen', 'showFps', 'showSpeed', 'askTutorial', 'motionBlur']) { const inp = s.querySelector('#s-' + id); inp.onchange = () => { S[id] = inp.checked; G.save.write(); offRows(); }; }
    s.querySelector('#s-quality').onchange = (e) => { S.quality = e.target.value; G.save.write(); G.game.applyQuality(); offRows(); };
    offRows();
    s.querySelector('#s-back').onclick = () => { G.sfx.ui('back'); back(); };
  };
  // data reset: choose what, then confirm (nothing can be undone); the page reloads afterwards. What each takes: util.js G.save.reset and
  // meta.js. None of them touches the friends' record (coop/friends.js: the name, the code, the list, what was played with each), so all
  // three say that it stays; a key of the browser's storage that is new: tests/reset_check.js asks which of them it belongs to
  UI.resetData = function (back) {
    if (G.NuSys) return void G.NuSys.open('reset', back);
    const kinds = {
      settings: ['設定のみ', '操作感度・音量・画質・キー配置など全ての設定を初期値に戻します。プレイ進捗とフレンドは残ります。'],
      progress: ['プレイ進捗のみ', '図鑑・記録・クリア履歴・功績と強化・ランの振り返り・中断したランを消します。設定とフレンドは残ります。'],
      all: ['全て', '設定とプレイ進捗を全て消します。名前・フレンドコード・フレンドとその記録は残ります。'],
    };
    const pick = () => {
      const s = UI.screen(`<div class="panel" style="width:min(560px,94vw)">${G.HallUI ? G.HallUI.title('settings', 'データのリセット') : '<h2>🗑️ データのリセット</h2>'}
        <div style="font-size:13.5px;color:#ddd3c0;line-height:1.6;margin-bottom:10px">リセット後にゲームを再読み込みします。</div>
        <div class="col">${Object.entries(kinds).map(([k, [t, d]]) => `<button class="choice" data-k="${k}" style="display:block;width:100%;text-align:left;color:#e8dcc0;font:inherit"><b>${t}</b><div style="font-size:12px;opacity:.8;margin-top:2px">${d}</div></button>`).join('')}</div>
        <div style="margin-top:14px;text-align:right"><button class="btn" id="rs-back">↩ 戻る</button></div></div>`, 'dim');
      s.querySelectorAll('[data-k]').forEach((b) => b.onclick = () => { G.sfx.ui('click'); confirm(b.dataset.k); });
      s.querySelector('#rs-back').onclick = () => { G.sfx.ui('back'); back(); };
    };
    const confirm = (k) => {
      const s = UI.screen(`<div class="panel" style="width:min(520px,94vw);text-align:center">${G.HallUI ? G.HallUI.title('warn', '本当にリセットしますか？') : '<h2>⚠ 本当にリセットしますか？</h2>'}
        <div style="font-size:15px;color:#ecdcb8;margin:8px 0"><b>${kinds[k][0]}</b></div>
        <div style="font-size:13px;color:#ddd3c0;line-height:1.6">${kinds[k][1]}<br><b style="color:#ff8a7a">この操作は元に戻せません。</b>${G.game && G.game.run && G.game.state !== 'title' ? '<br>プレイ中のランはそのまま終了します。' : ''}</div>
        <div style="display:flex;gap:10px;justify-content:center;margin-top:18px"><button class="btn primary" id="rs-yes" style="background:#8a2a2a;color:#fff2e6">リセットする</button><button class="btn" id="rs-no">キャンセル</button></div></div>`, 'dim');
      s.querySelector('#rs-no').onclick = () => { G.sfx.ui('click'); pick(); };
      s.querySelector('#rs-yes').onclick = () => { G.sfx.ui('select'); G.save.reset(k); if (G.game) G.game.state = 'title'; s.querySelector('.panel').innerHTML = '<h2>リセットしました</h2><div style="margin-top:8px">再読み込みします…</div>'; setTimeout(() => location.reload(), 500); };
    };
    pick();
  };
  // key configuration: each action has two slots. Click a slot, press a key / wheel click / side button / wheel (Esc cancels, right-click empties a slot).
  // A key already used by another action is taken away from it.
  UI.keyConfig = function (back) {
    if (G.NuSys) return void G.NuSys.open('keys', back);
    const I = G.input, S = G.save.data.settings;
    let waiting = null; // { a, i }
    const plain = I.bareName; // (an action's name without its signs)
    const snap = () => { S.keys = S.keys || {}; for (const [a] of I.BIND_LIST) if (!Array.isArray(S.keys[a])) S.keys[a] = I.slots(a); };
    const done = () => { I.applyBinds(); G.save.write(); if (UI.buildAbilityRow && G.player && G.player.skills) UI.buildAbilityRow(); if (P && P === G.player && P.weapons && UI.el && UI.el.wSlots) UI.refreshWeapon(); };
    const render = () => {
      I.capturing = !!waiting;
      const rows = I.BIND_LIST.map(([a, label]) => { const sl = I.slots(a); return `<div class="set-row kc-row"><span>${plain(label)}</span><span class="kc-btns">${[0, 1].map((i) => { const w = waiting && waiting.a === a && waiting.i === i; return `<button class="btn small kc-btn${w ? ' wait' : ''}" data-a="${a}" data-i="${i}">${w ? '入力待ち…' : I.codeName(sl[i])}</button>`; }).join('')}</span></div>`; }).join('');
      const s = UI.screen(`<div class="panel" style="width:min(680px,94vw);max-height:90vh">${G.HallUI ? G.HallUI.title('keys', 'キー設定') : '<h2>⌨️ キー設定</h2>'}
        <div class="kc-note">枠をクリックしてキー・ホイール・サイドボタンを入力してください。Esc で取消・右クリックで空にします。ほかの操作で使用中のキーはそちらから外れます。</div>
        <div class="pn-scroll">${rows}</div>
        <div style="margin-top:14px;display:flex;justify-content:space-between;align-items:center"><button class="btn small" id="kc-reset">↺ 初期設定に戻す</button><button class="btn" id="kc-back">↩ 戻る</button></div></div>`, 'dim');
      s.querySelectorAll('.kc-btn').forEach((b) => {
        b.onclick = () => { G.sfx.ui('click'); waiting = { a: b.dataset.a, i: +b.dataset.i }; render(); };
        b.oncontextmenu = (ev) => { ev.preventDefault(); snap(); S.keys[b.dataset.a][+b.dataset.i] = null; waiting = null; done(); G.sfx.ui('click'); render(); };
      });
      s.querySelector('#kc-reset').onclick = () => { G.sfx.ui('click'); S.keys = {}; waiting = null; done(); render(); };
      s.querySelector('#kc-back').onclick = () => { G.sfx.ui('back'); waiting = null; I.capturing = false; window.removeEventListener('keydown', onKey, true); back(); };
    };
    const onKey = (e) => {
      // (the screen left by another way than its back button: the listener goes with it)
      if (!document.getElementById('kc-back')) { window.removeEventListener('keydown', onKey, true); if (UI._kcKey === onKey) UI._kcKey = null; return; }
      if (!waiting) return;
      e.preventDefault(); e.stopPropagation();
      if (e.code === 'Escape') { waiting = null; render(); return; }
      const { a, i } = waiting, code = e.code;
      // (the action's other slot has this key already: both stay as they are)
      if (I.slots(a)[1 - i] === code) { G.sfx.ui('click'); G.ui.toastSmall(`${I.codeName(code)} は割り当て済みです`); waiting = null; render(); return; }
      snap();
      const lost = [];
      for (const [b, label] of I.BIND_LIST) for (let j = 0; j < 2; j++) if (b !== a && S.keys[b][j] === code) { S.keys[b][j] = null; lost.push(plain(label)); }
      S.keys[a][i] = code;
      done(); G.sfx.ui('select');
      if (lost.length) G.ui.toastSmall(`${I.codeName(code)} を「${lost.join('」「')}」から外しました`);
      waiting = null; render();
    };
    if (UI._kcKey) window.removeEventListener('keydown', UI._kcKey, true); // (one listener at a time: the screen opened again)
    UI._kcKey = onKey;
    window.addEventListener('keydown', onKey, true);
    render();
  };
  UI.pause = function () {
    const s = G.NuMenu ? G.NuMenu.pause() : UI.screen(`<div class="panel" style="min-width:340px;text-align:center">${G.HallUI ? G.HallUI.title('pause', 'PAUSED') : '<h2>⏸ PAUSED</h2>'}
      <div class="col">
        <button class="btn primary" id="p-resume">▶ 再開</button>
        <button class="btn" id="p-codex">📖 図鑑</button>
        <button class="btn" id="p-settings">⚙️ 設定</button>
        <button class="btn" id="p-help">🎮 操作方法</button>
        ${G.Dev && G.Dev.on() ? '<button class="btn" id="p-dev">🛠 デバッグ（F9）</button>' : ''}
        ${G.game.canSuspend() ? '<button class="btn" id="p-susp">🏠 中断して降下口へ<small style="display:block;font-size:11px;color:var(--dim);margin-top:2px">ランは保存される</small></button>' : ''}
        <button class="btn" id="p-quit">🏳 諦めて降下口へ</button>
      </div><div style="margin-top:12px;font-size:12px;color:var(--dim)">エリア ${G.game.area}</div><div style="margin-top:4px;font-size:11px;color:var(--dim);opacity:0.7;letter-spacing:0.04em">${UI.version()}</div></div>`, 'dim');
    s.querySelector('#p-resume').onclick = () => G.game.resume();
    s.querySelector('#p-codex').onclick = () => { G.sfx.ui('open'); G.codex.open(() => UI.pause()); };
    s.querySelector('#p-settings').onclick = () => { G.sfx.ui('open'); UI.settings(() => UI.pause()); };
    s.querySelector('#p-help').onclick = () => { G.sfx.ui('open'); UI.help(() => UI.pause()); };
    { const d = s.querySelector('#p-dev'); if (d) d.onclick = () => { G.sfx.ui('open'); G.ui.clearScreen(); G.Dev.open(() => UI.pause()); }; }
    { const b = s.querySelector('#p-susp'); if (b) b.onclick = () => { G.sfx.ui('click'); G.game.suspend(); }; }
    s.querySelector('#p-quit').onclick = () => { G.sfx.ui('click'); UI.choice('本当に諦めますか？', 'このランは終了します。戦績は記録に残り、功績も入ります。', [{ icon: '🏳', label: '諦める', gone: true, onPick: () => G.game.abandon() }], () => UI.pause()); };
  };
  UI.clickToResume = function () {
    const s = G.NuMenu ? G.NuMenu.click() : UI.screen(`<div class="clicklock" id="cl">🖱️ クリックして再開</div>`);
    s.style.pointerEvents = 'auto';
    s.onclick = () => G.game.resume();
  };
  // the player's money in a bold framed box (merchant, pawn shop, vending stone, gambling ...)
  UI.coinBox = (cls) => `<div class="coinbox ${cls || ''}"><span>🪙</span><b>${U.fmt((G.game.run && G.game.run.coins) || 0)}</b><small>所持金</small></div>`;
  // A list that changes under the pointer when one of its rows is pressed (a row sold or sold out goes, the next comes up in its place):
  // the second click of a double click would press that next row. A press of another row within a moment of the last is not taken.
  // k: what the row is (the same row pressed again quickly still counts - buying two of a thing). once: not here - what stands there
  // after the press is dearer, or another thing (a level, a rarity, a re-roll, the next piece to mend), and a double click means one
  let lastPick = null;
  UI.quickGuard = function (k, once) {
    const t = performance.now();
    if (lastPick && (once || lastPick.k !== k) && t - lastPick.t < 350) return false;
    lastPick = { k, t };
    return true;
  };
  // ---- one of a few, for good: a boon, a perk, what a trade gave, the skill given up ----
  // A PC looks with the pointer and takes with the click. A finger does both at once: on a phone what is pressed lights up (another
  // pressed: that one instead) and the button under them all takes what is lit; it cannot be pressed until something is.
  // UI.goBtn: that button, nothing on a PC; UI.goRow: the same in a row of its own.
  UI.goBtn = (label, cls) => (window.G_MOBILE ? `<button class="btn primary pick-go${cls ? ' ' + cls : ''}" disabled>${label || '選ぶ'}</button>` : '');
  UI.goRow = () => (window.G_MOBILE ? `<div class="bs-actions">${UI.goBtn()}</div>` : '');
  // UI.wireCards: els, what is pressed; go, the button (null on a PC: the first is lit, the pointer lights, a click takes); take(k), once
  // it is decided; over(), decided already; ok(k), may it be lit. Returns what the wheel, the arrows and Enter do
  UI.wireCards = function (els, go, take, over, ok) {
    let hl = go ? -1 : 0;
    const n = els.length;
    const paint = () => { els.forEach((el, k) => el.classList.toggle('hl', k === hl)); if (go) go.disabled = hl < 0; };
    const light = (k) => { if (over() || (ok && !ok(k)) || k === hl) return; hl = k; paint(); G.sfx.ui('click'); };
    els.forEach((el, k) => { el.onclick = go ? () => light(k) : () => take(k); if (!go) el.onmouseenter = () => { if (!over()) { hl = k; paint(); } }; });
    if (go) go.onclick = () => { if (hl >= 0 && !over()) take(hl); };
    paint();
    return { move: (d) => { if (over()) return; hl = hl < 0 ? (d > 0 ? 0 : n - 1) : (hl + d + n) % n; paint(); G.sfx.ui('click'); }, confirm: () => { if (hl >= 0) take(hl); } };
  };
  // (opt.pick: one of the rows, for good - see above. opt.note: what turning them all down means, beside the button that does. A row
  // marked out: it only leaves - on a phone it is that button)
  UI.choice = function (title, desc, options, cancel, opt) {
    const two = !!(window.G_MOBILE && opt && opt.pick), last = options[options.length - 1]; let off = 'キャンセル';
    if (two && cancel && options.length > 1 && last.out) { cancel = last.onPick; off = last.label; options = options.slice(0, -1); }
    // (one way back is enough: with the button at the foot, the row that says the same is left out - and the button does what the row did:
    // back to the counter the question was asked at, not out of it)
    if (cancel && options.length > 1 && options[options.length - 1].label === 'キャンセル') { cancel = options[options.length - 1].onPick; options = options.slice(0, -1); }
    // the money is shown once, in the framed box at the top right: a "所持 🪙n" written in the text is taken out of it (opt.coins: the box
    // without one - a counter you come back to shows it always)
    const coins = !!(opt && opt.coins) || /所持 🪙/.test(desc || '');
    if (coins) desc = desc.replace(/所持 🪙[\d,]+[　 ]*/g, '').replace(/(?:<br>|[　 ])+$/, '');
    if (G.NuShop) return G.NuShop.choice(title, desc, options, cancel, { opt, off, coins });
    const nu = G.NuPick, s = nu ? UI.screen(nu.askPage(title, desc, options, { cancel: !!cancel, off, coins }), 'nu-scr dim') : UI.screen(`<div class="panel" style="width:min(520px,94vw);position:relative">${coins ? UI.coinBox('float') : ''}<h2>${title}</h2>${desc ? `<div style="font-size:13.5px;color:#ddd3c0;line-height:1.6">${desc}</div>` : ''}<div class="choice-list">${options.map((o, i) => `<div class="choice${o.disabled ? ' disabled' : ''}" data-i="${i}" ${o.tip ? o.tip : ''}><span class="ci">${o.icon}</span><div style="flex:1"><b>${U.esc(o.label)}</b>${o.sub ? `<div style="font-size:12px;color:var(--dim)">${o.sub}</div>` : ''}</div>${o.aside ? `<button class="choice-aside" data-i="${i}" title="${U.esc(o.aside.tip || '')}"${o.aside.hidden ? ' style="visibility:hidden" tabindex="-1"' : ''}>${o.aside.icon}</button>` : ''}</div>`).join('')}</div>${two ? `<div class="ch-ft">${opt.note ? `<span>${opt.note}</span>` : ''}${cancel ? `<button class="btn" id="c-cancel">${U.esc(off)}</button>` : ''}${UI.goBtn()}</div>` : cancel ? '<div style="margin-top:14px;text-align:right"><button class="btn small" id="c-cancel">キャンセル</button></div>' : ''}</div>`, 'dim');
    s.querySelectorAll('.choice-aside').forEach((el) => el.onclick = (ev) => { ev.stopPropagation(); G.sfx.ui('click'); const a = options[+el.dataset.i].aside; if (a && a.onPick) a.onPick(); });
    const rows = [...s.querySelectorAll('.choice')];
    // unaffordable / unavailable options are greyed out and simply don't respond
    const ok = (k) => { if (!options[k].disabled) return true; const el = rows[k]; G.sfx.ui('deny'); el.classList.remove('nope'); void el.offsetWidth; el.classList.add('nope'); return false; };
    const take = (k) => {
      const o = options[k]; if (!ok(k)) return;
      // (a choice is known by its key, else by its icon and its words without the numbers in them: "残り2" and "残り1" are the same row)
      if (!UI.quickGuard(o.key || o.icon + '|' + String(o.label).replace(/[\d,]+/g, ''), o.once)) return;
      G.sfx.ui('click'); o.onPick();
    };
    if (two) UI.wireCards(rows, s.querySelector('.pick-go'), take, () => false, ok); else rows.forEach((el, k) => { el.onclick = () => take(k); });
    if (cancel) s.querySelector('#c-cancel').onclick = () => { G.sfx.ui('back'); cancel(); };
  };

  // ---------------- a skill coming with no room for it (game.js GM.skillSwap) ----------------
  // The new skill's card beside the ones held, each with its effects and level as the status screen shows them; a held one pressed gives
  // its slot up, the button at the foot keeps them all (Esc presses it: game.js). o: { def, nw (the new skill's slot), slots (indices
  // of P.skills on offer), title, why, keepLabel, keepSub, trade, pick(i), keep() }. Built once: nothing in it changes while it is up
  UI.skillSwap = function (o) {
    if (G.NuPick) { G.NuPick.skillSwap(o); return; }
    const SU = G.StatusUI, esc = U.esc;
    const own = o.slots.map((i) => {
      const sk = P.skills[i], key = G.input.skillKey(i);
      const val = o.trade && G.Pawn ? G.Pawn.tradeText(sk) : '';
      return `<div class="skp-slot" data-i="${i}" style="--rc:${R(sk.def.rarity)}">${SU.skillTip(sk, key)}${window.G_MOBILE ? (val ? `<div class="skp-go"><span>${val}</span></div>` : '') : `<div class="skp-go"><b>[${esc(key)}] と入れ替える</b>${val ? `<span>${val}</span>` : ''}</div>`}</div>`;
    }).join('');
    const s = UI.screen(`<div class="panel skp${o.slots.length < 2 ? ' one' : ''}">
      <h2>${o.title}</h2>${o.why ? `<div class="skp-why">${o.why}</div>` : ''}
      <div class="skp-body">
        <div class="skp-new"><div class="skp-lab">入手する${o.def.ult ? 'アルティメット' : 'スキル'}</div>${SU.skillTip(o.nw, '新')}</div>
        <div class="skp-own"><div class="skp-lab">${o.slots.length > 1 ? '手放す枠を選択' : '今のアルティメット'}</div><div class="skp-list">${own}</div></div>
      </div>
      <div class="skp-act">${o.keepSub ? `<span>${o.keepSub}</span>` : ''}<button class="btn" id="c-cancel">${esc(o.keepLabel || '入れ替えない')}</button>${UI.goBtn('入れ替える')}</div>
    </div>`, 'dim');
    let done = false;
    const slots = [...s.querySelectorAll('.skp-slot')], go = s.querySelector('.pick-go');
    const take = (k) => { if (done) return; done = true; G.sfx.ui('select'); o.pick(+slots[k].dataset.i); };
    if (go) UI.wireCards(slots, go, take, () => done); else slots.forEach((el, k) => { el.onclick = () => take(k); });
    s.querySelector('#c-cancel').onclick = () => { if (done) return; done = true; G.sfx.ui('back'); o.keep(); };
  };

  // ---------------- buff selection ----------------
  // the boon screen's markup (also built by the warm-ups: UI.warmChoice, UI.warmLayout)
  const buffCard = (b, i, n) => `<div class="card" data-i="${i}" style="--rc:${R(b.rarity)};animation-delay:${i * 0.12}s"><div class="c-rar">${G.RARITY[b.rarity].name}</div><div class="c-icon">${b.icon}${G.Elem.badge(b)}</div><div class="c-name">${U.esc(b.name)}</div><div class="c-cat">${UI.catLabel(b.cat)}${b.skill ? ` · <span class="c-own">${G.SKILL_BY_ID[b.skill].icon} ${G.SKILL_BY_ID[b.skill].ult ? 'アルティメット' : 'スキル'}「${G.SKILL_BY_ID[b.skill].name}」専用</span>` : b.cat === 'pile' ? ' · <span class="c-own">🔨 パイルドライバー専用</span>' : ''}</div><div class="c-desc${b.cat === 'curse' ? ' curse' : ''}">${U.descHTML(b.desc)}</div><div class="c-stack">${n ? `所持 ${n} → ${n + 1}${b.max > 1 ? ' / 最大' + b.max : ''}` : b.max > 1 ? `最大 ${b.max} 重ね` : '重ねられない'}</div></div>`;
  // (cards drawn again in place - a reroll, the next offer - are dealt in again, as new cards were)
  UI.redeal = (s) => { if (s._put) for (const el of s.querySelectorAll('.card')) for (const a of el.getAnimations()) if (a.animationName) { a.cancel(); a.play(); } };
  const buffScreen = (cards, n, opts) => {
    const st = P.stats;
    const sideBuffs = [...P.buffs].map(([id, k]) => { const b = G.BUFF_BY_ID[id]; return `<div class="bicon" style="--rc:${R(b.rarity)}" ${UI.tipAttr(b)}>${b.icon}${k > 1 ? `<span class="st">${k}</span>` : ''}</div>`; }).join('');
    return `<div class="bs-wrap">
      <div class="side-info"><h3 style="margin-top:0">❤️ HP <b style="float:right">${UI.hpN(P.hp)} / ${UI.hpN(st.maxHp)}</b></h3><div class="si-stat"><span>🪙 コイン</span><b>${U.fmt(G.game.run ? G.game.run.coins : 0)}</b></div><div class="si-stat"><span>🗺️ エリア</span><b>${G.game.area}</b></div>${UI.statsTable()}<h3>🌟 所持加護（${P.buffs.size}）</h3><div class="si-buffs">${sideBuffs || '<span style="color:var(--dim);font-size:12px;grid-column:1/-1">なし</span>'}</div></div>
      <div class="bs-title">${opts.title || 'CHOOSE A BOON'}</div>
      <div class="bs-sub">${opts.sub || '加護を1つ選べ'}　<span class="bs-keys">クリック：選択 ／ ホイール：切替 → Enter：決定${opts.reroll ? ` ／ ${G.K('reload')}：リロール` : ''} ／ 選択中も${['forward', 'left', 'back', 'right'].map(G.K).join('')}で移動可能</span></div>
      <div class="bs-cards" data-n="${n}"${n > 4 ? ` data-rows="2" style="--cols:${Math.ceil(n / 2)}"` : ''}>${cards}</div>
      <div class="bs-actions">${opts.reroll ? `<button class="btn" ${opts.reroll.afford ? '' : 'disabled'} id="bs-reroll">🎲 リロール（${opts.reroll.free > 0 ? `無料 残り${opts.reroll.free}` : `${U.fmt(opts.reroll.cost)}🪙`}）</button>` : ''}${UI.goBtn()}</div>
      ${UI.peekBtn()}
    </div>`;
  };
  // (opts.head, opts.step: a PC's title, and which of how many - nuipick.js)
  UI.buffSelect = function (choices, opts) {
    opts = opts || {};
    if (G.NuPick) { G.NuPick.boons(choices, opts); return; }
    const cards = choices.map((b, i) => buffCard(b, i, P.buffs.get(b.id) || 0)).join('');
    const s = UI.screen(buffScreen(cards, choices.length, opts), 'live');
    UI.redeal(s);
    // the panel on the left is laid out and its words shaped a frame after the rest (it slides in from nothing over 0.4 s: the same
    // to the eye), so that the frame the screen comes up in does not do all of it (a screen whose scroll was put back: at once)
    const side = !s._kept && s.querySelector('.side-info');
    if (side) { side.style.contentVisibility = 'hidden'; requestAnimationFrame(() => requestAnimationFrame(() => { side.style.contentVisibility = ''; })); }
    let picked = false;
    const pick = (i) => {
      if (picked) return; picked = true;
      G.input.requestLock();
      els.forEach((el, k) => el.classList.add(k === i ? 'picked' : 'unpicked'));
      G.sfx.ui(G.RARITY[choices[i].rarity].tier >= 3 ? 'rare' : 'select');
      setTimeout(() => opts.onPick(choices[i]), 300);
    };
    // (the button gives its focus up: left on it, the Enter that picks the card would press it again too)
    const rr = s.querySelector('#bs-reroll'); if (rr) rr.onclick = () => { rr.blur(); if (picked) return; G.sfx.ui('card'); opts.onReroll(); };
    UI.wirePeek(s, () => picked);
    // keyboard / wheel / click control while the mouse stays locked
    const els = [...s.querySelectorAll('.card')], lit = UI.wireCards(els, s.querySelector('.pick-go'), pick, () => picked);
    UI._buffApi = {
      pick: (i) => { if (i < choices.length) pick(i); },
      move: lit.move,
      confirm: lit.confirm,
      reroll: () => { const r = s.querySelector('#bs-reroll'); if (r && !picked) r.onclick(); },
    };
    UI._buffKeys = null;
    setTimeout(() => G.sfx.ui('card'), 100); setTimeout(() => G.sfx.ui('card'), 220); setTimeout(() => G.sfx.ui('card'), 340);
  };
  // (you walk on behind these screens, and the arrows are the walk's too: one that turns the cards is not also a step to the side)
  window.addEventListener('keydown', (e) => {
    if (!(G.game && G.game.state === 'buff' && UI._buffKeys)) return;
    if (e.code === 'ArrowLeft' || e.code === 'ArrowRight') { G.input.keys[e.code] = false; delete G.input.pressed[e.code]; }
    UI._buffKeys(e.code);
  });

  // ---- the choosing screens, drawn once behind the loading screen (warmup.js bootAsync) ----
  // After the first boon screen of a page came up, the GPU stopped the frames for 80 - 150 ms more, making the programs for the
  // screen's shadows, gradients and glyphs. Here one boon screen (a card of every rarity, one lit as under the cursor), the perk screen
  // in each of its looks (written on the open scroll, on a sheet of its own: tome.js; the plain one) and the clear's and a guardian's
  // banners are drawn for a few frames at 0.2 % over the loading screen (under half a step of 255 on any pixel), their animations held
  // still so that all of it is painted at once. Nothing of it stays. (Their layout is warmed in the run itself: UI.warmLayout.)
  // (each way of painting the browser makes a program of its own for, in one small box each - an icon's bitmap under a filter, faded or
  // cut by a round corner, a gradient faded or cut so, a card turned in depth, a blurred word: found with docs/tools/pipe_trace.js,
  // which lists what a screen still made as it first came up. In a layer with drawn shapes in it (an svg) and in one without: the
  // browser paints the two by different programs)
  const warmKit = (src) => {
    const im = `<img src="${src}" alt="" style="width:40px;height:40px">`, box = (css, html) => `<div style="position:relative;flex:none;width:44px;height:44px;${css}">${html || ''}</div>`;
    const rg = 'background:radial-gradient(ellipse at center, rgba(80,0,0,0) 45%, rgba(110,0,0,0.75) 100%);', mix = 'background:linear-gradient(170deg, color-mix(in srgb, #c86 30%, transparent), rgba(14,11,8,0.9));', lg = 'background:linear-gradient(170deg, rgba(90,63,34,0.9), rgba(14,11,8,0.6));';
    const cut = 'border-radius:9px;overflow:hidden;', sv = '<svg viewBox="0 0 24 24" width="40" height="40"><path d="M4 20 C2 8 9 3 12 3 S22 8 20 20 Z M12 8 A4 4 0 1 0 12.1 8 Z" fill="#c9a86a" stroke="#3a2410" stroke-width="2" fill-rule="evenodd"/></svg>';
    // (a blur is painted by another program for each size of it, up to some 14 px)
    const filt = ['saturate(0.5) brightness(0.8)', 'sepia(0.7) saturate(0.65) brightness(0.8) contrast(1.05)', 'drop-shadow(0 0 2px rgba(0,0,0,0.9)) drop-shadow(0 0 4px rgba(255,190,60,0.5))'];
    for (const r of [0.3, 0.6, 1, 1.5, 2, 3, 4, 6, 8, 10, 14]) filt.push(`blur(${r}px)`, `drop-shadow(0 0 ${r}px #c86)`);
    const sv2 = '<svg viewBox="0 0 24 24" width="40" height="40"><path d="M3 21 L12 3 L21 21 Z" fill="#8a6a3a"/><path d="M5 12 C5 4 19 4 19 12 S5 20 5 12 Z M9 12 L12 9 L15 12 L12 15 Z" fill="#d8c090"/><path d="M2 2 L22 20 M4 18 C8 10 16 10 20 18" fill="none" stroke="#3a2410" stroke-width="1.6" stroke-linecap="round"/></svg>';
    const rest = box('opacity:0.5', im) + box(cut, im) + box(cut + 'opacity:0.5', im) + box(cut, `<div style="opacity:0.5">${im}</div>`) + box(cut, `<div style="filter:${filt[1]}">${im}</div>`)
      + [rg, mix, lg].map((g) => box(g) + box(g + 'opacity:0.5') + box(cut + g, im) + box(cut, `<div style="position:absolute;inset:-6px;${g}"></div>`) + box(cut, `<div style="position:absolute;left:0;top:0;bottom:0;width:60%;${g}"></div>`) + box(cut, `<div style="position:absolute;inset:-6px;opacity:0.5;${g}"></div>`) + box(g + 'border-radius:9px')).join('')
      + box('box-shadow:0 0 14px 3px #c86, inset 0 0 12px #c86') + box(cut, `<div style="position:absolute;inset:4px;box-shadow:0 0 12px #c86"></div>`) + box('font-size:26px', '🎲🪙') + box(cut + 'font-size:26px', '🎲あ') + box(cut, sv);
    // (what follows a filter in a layer is painted by other programs again than what comes before it)
    const set = (shape) => shape + rest + filt.map((f) => box(`filter:${f}`, im) + box(`filter:${f}`, 'あ' + im) + (/blur/.test(f) ? '' : box(`filter:${f};opacity:0.5`, im))).join('') + (shape ? box('', sv2) + box(cut, sv2) + box('', sv) : '') + rest;
    const row = (html, css) => `<div style="position:absolute;left:0;top:0;width:100%;display:flex;flex-wrap:wrap;gap:4px;${css || ''}">${html}</div>`;
    // (and layers of their own: turned in depth, moved, faded, cut by a round corner)
    const own = ['rotateY(24deg)', 'rotate(3deg) scale(1.04)', 'translate(3.4px, 2.7px)'].map((t) => ['', cut].map((c) => ['1', '0.5'].map((o) => `<div style="flex:none;perspective:600px;${c}"><div style="will-change:transform,opacity;transform:${t};opacity:${o};width:120px;height:90px;border-radius:12px;${lg}">${im}あ</div></div>`).join('')).join('')).join('');
    return `<div style="position:absolute;inset:0;will-change:transform">${row(set(''))}</div><div style="position:absolute;inset:0;will-change:transform">${row(set(sv + sv2))}</div><div style="position:absolute;inset:0">${row(own, 'top:50%')}</div>`;
  };
  UI.warmChoice = async function () {
    if (UI._warmed || !P || !P.stats || !document.body) return;
    UI._warmed = true;
    const t0 = performance.now(), frame = () => new Promise((ok) => requestAnimationFrame(() => ok()));
    const CL = G.Classes, BUFFS = (G.BUFFS || []).filter((b) => G.RARITY[b.rarity]);
    const scr = (html) => `<div class="screen live" style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center">${html}</div>`;
    const scrT = (html) => `<div class="screen live tome" style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center;background:radial-gradient(ellipse at 50% 50%, rgba(5,4,3,0) 40%, rgba(5,4,3,0.4) 100%)">${html}</div>`;
    const banner = (big, sub, boss) => `<div id="banner" class="show${boss ? ' boss' : ''}" style="top:${Math.round(innerHeight * 0.26)}px;opacity:1"><div class="bn-big">${big}</div><div class="bn-line" style="width:520px"></div><div class="bn-sub">${sub}</div></div>`;
    let ov = null, sty = null;
    try {
      const rar = Object.keys(G.RARITY), pick = rar.map((r) => BUFFS.find((b) => b.rarity === r)).filter(Boolean).slice(0, 6);
      const cards = pick.map((b, k) => buffCard(b, k, k === 1 ? 1 : 0)).join('').replace('class="card" data-i="0"', 'class="card hl" data-i="0"');
      const c0 = CL && CL.LIST && CL.LIST.find((c) => CL.PERKS && CL.PERKS[c.id]);
      sty = document.createElement('style');
      sty.textContent = '.ui-warm, .ui-warm * { animation: none !important; transition: none !important; pointer-events: none !important; } .ui-warm .card.hl { transform: translateY(-10px) scale(1.04); box-shadow: 0 0 0 2px var(--rc), 0 0 28px var(--rc); }';
      document.head.appendChild(sty);
      ov = document.createElement('div'); ov.className = 'ui-warm';
      // (inside the screens' own box, as a screen is: the scroll's look is written for what is in it. Not a screen of its own - none
      // of the rules for the screen that is up, or for the HUD round it, take it for one)
      ov.style.cssText = 'position:fixed;inset:0;pointer-events:none;overflow:hidden;opacity:0.002;z-index:2147483646';
      const pk = c0 ? (tome) => CL.perkHTML(c0, 1, [CL.PERKS[c0.id][0][0]], tome) : null;
      if (G.NuPick) G.NUI.warm();
      ov.innerHTML = G.NuPick ? G.NuPick.warmHTML(pick, c0) + banner('AREA CLEAR', '— 次の道を選べ —') + banner('FALLEN', '— 守護者は倒れた —', true) : scr(buffScreen(cards, 3, { reroll: { free: 1, cost: 200, afford: true } }))
        + (pk ? scrT(pk(true).replace('<div class="pk-sheet">', `<div class="pk-sheet" style="left:${Math.round(innerWidth * 0.3)}px;top:${Math.round(innerHeight * 0.14)}px;width:${Math.round(innerWidth * 0.4)}px;height:${Math.round(innerHeight * 0.62)}px">`))
          + scrT(pk(true).replace('class="pk-wrap tome"', 'class="pk-wrap tome flat"')) + scr(pk(false)) : '')
        + banner('AREA CLEAR', '— 次の道を選べ —') + banner('FALLEN', '— 守護者は倒れた —', true);
      try {
        const cv = document.createElement('canvas'); cv.width = cv.height = 64;
        const g = cv.getContext('2d'); g.fillStyle = '#d8c090'; g.beginPath(); g.arc(32, 32, 22, 0, Math.PI * 2); g.fill();
        const src = cv.toDataURL('image/png'), im = new Image(); im.src = src; await im.decode();
        const kit = document.createElement('div'); kit.className = 'noicon'; kit.style.cssText = 'position:absolute;inset:0'; kit.innerHTML = warmKit(src); ov.appendChild(kit);
        for (const host of ov.querySelectorAll('.card.hl .c-icon, .pk-ic')) { const i = document.createElement('i'); i.className = 'gx'; i.innerHTML = `<img src="${src}" alt="" draggable="false">`; host.appendChild(i); }
      } catch (e) { /* the first of them shown makes its own */ }
      UI.el.screens.appendChild(ov);
      // (the images of the screen's frames and panels are fetched and decoded only when something first uses them: drawn before they
      // are, the warm-up drew none of them, and the GPU still stopped at the first real screen to make what draws them - 70 - 180 ms)
      // (a url is read whole, quotes and all: the frames are SVG data urls with ' inside and url(%23g) - a gradient of their own - in
      // them, and a looser pattern took that inner '%23g' for an address of the page: a 404, and the frames themselves never decoded)
      const urls = new Set(), grab = (cs) => { for (const k of ['backgroundImage', 'borderImageSource', 'maskImage', 'webkitMaskImage', 'listStyleImage']) { const v = cs[k]; if (v && v !== 'none') for (const m of v.matchAll(/url\(\s*(?:"((?:[^"\\]|\\.)*)"|'((?:[^'\\]|\\.)*)'|([^"'()\s]+))\s*\)/g)) urls.add((m[1] ?? m[2] ?? m[3]).replace(/\\(.)/g, '$1')); } };
      for (const el of ov.querySelectorAll('*')) { grab(getComputedStyle(el)); grab(getComputedStyle(el, '::before')); grab(getComputedStyle(el, '::after')); }
      await Promise.race([Promise.all([...urls].map((u) => { const im = new Image(); im.src = u; return im.decode().catch(() => null); })), new Promise((ok) => setTimeout(ok, 3000))]);
      // (then drawn until the frames come quickly again: the GPU has made what it needed - at most 3 s)
      for (let i = 0, quick = 0, last = 0, tf = 0; i < 6 || quick < 3; i++) { await frame(); const t = performance.now(); if (!tf) tf = t; quick = last && t - last < 30 ? quick + 1 : 0; last = t; if (i >= 5 && t - tf > 3000) break; }
      UI.warmImages = urls.size;
    } catch (e) { console.warn('choice warm-up failed', e); }
    if (ov) ov.remove();
    if (sty) sty.remove();
    UI.warmMs = Math.round(performance.now() - t0);
    if (G.Warm && G.Warm.log) console.log('[warm] choice screens drawn', UI.warmMs + 'ms');
  };
  // the same, laid out only, small and quick, while an area is being prepared behind the black (warmup.js worldAsync): the boon screen
  // as it stands now (the panel on the left with this run's numbers, three cards: a different three each time, from no random draw)
  // and the class's perk screen. The faces of the text are made again now and then in a run (a piece of a face arriving, for words
  // not seen before, undoes what was made from that face), and the first screen after it paid for them again.
  let warmK = 0;
  UI.warmLayout = function () {
    if (!P || !P.stats || !G.game.run || !document.body) return;
    const t0 = performance.now(), BUFFS = G.BUFFS || [], CL = G.Classes;
    let host = null;
    try {
      host = document.createElement('div');
      host.style.cssText = 'position:fixed;inset:0;pointer-events:none;overflow:hidden;visibility:hidden;z-index:-1';
      const pick = [0, 1, 2].map((i) => BUFFS[(warmK * 3 + i * 337) % Math.max(1, BUFFS.length)]).filter((b) => b && G.RARITY[b.rarity]);
      warmK++;
      const scr = (html) => `<div class="screen live" style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center">${html}</div>`;
      const c = CL && CL.perkHTML && CL.PERKS && CL.of && CL.of(P.cls), tier = c && CL.perksOf ? Math.min(1, CL.perksOf(P).length) : 0;
      host.innerHTML = G.NuPick ? G.NuPick.warmHTML(pick, c && CL.PERKS[c.id] ? c : null, tier) : scr(buffScreen(pick.map((b, k) => buffCard(b, k, P.buffs.get(b.id) || 0)).join(''), 3, { reroll: { free: 1, cost: 200, afford: true } }))
        + (c && CL.PERKS[c.id] ? scr(CL.perkHTML(c, tier, CL.perksOf(P).map((id) => CL.PERK[id]), true)) : '');
      UI.el.screens.appendChild(host);
      if (G.Icons && G.Icons.scan) G.Icons.scan(host);
      void host.offsetHeight;
    } catch (e) { /* a warm-up only */ }
    if (host) host.remove();
    UI.warmLayoutMs = Math.round(performance.now() - t0);
    if (G.Warm && G.Warm.log) console.log('[warm] choice screens laid out', UI.warmLayoutMs + 'ms');
  };

  // ---------------- a look at the inventory from a forced choice (boon pick, transmutation result) ----------------
  // the choice screen is only hidden meanwhile (its cards, rerolls and materials stay exactly as they were); Tab / I open it too
  UI.peekBtn = () => (window.G_MOBILE ? '' : `<div class="bs-peek"><button class="btn" id="bs-inv">🎒 インベントリを見る [${G.K('status')}]</button></div>`);
  UI.wirePeek = function (s, done) {
    const b = s.querySelector('#bs-inv'); if (!b) return;
    b.onclick = () => {
      if (done() || G.InvUI.isOpen()) return;
      G.sfx.ui('open');
      s.style.visibility = 'hidden';
      G.InvUI.peek(() => { if (document.body.contains(s)) s.style.visibility = ''; });
    };
  };
  window.addEventListener('keydown', (e) => {
    if (e.repeat || !G.game || !['buff', 'modal'].includes(G.game.state) || G.InvUI.isOpen()) return;
    if (!(G.BIND.status.includes(e.code) || (G.BIND.inventory && G.BIND.inventory.includes(e.code)))) return;
    // (a boon's cards that can be put aside: the bag's second key does that, the first still looks into the bag)
    const aw = G.BIND.status.includes(e.code) || G.ui.over ? null : document.querySelector('#screens #bs-away');
    if (aw) { e.preventDefault(); e.stopImmediatePropagation(); aw.click(); return; }
    const b = document.querySelector('#screens #bs-inv'); if (!b) return;
    e.preventDefault(); e.stopImmediatePropagation(); b.click();
  }, true);

  // ---------------- a forced pick among a few cards, shown like the boon choice (the transmutation result) ----------------
  // options: { icon, label, sub, rar, onPick }; opts: { title, sub, side (html for the left panel), onPick (after the card's own) }
  UI.cardSelect = function (options, opts) {
    opts = opts || {};
    if (G.NuPick) return G.NuPick.results(options, opts);
    const cards = options.map((o, i) => {
      const rr = G.RARITY[o.rar] ? o.rar : 'common';
      return `<div class="card" data-i="${i}" style="--rc:${R(rr)};animation-delay:${i * 0.12}s"><span class="c-key">${i + 1}</span><div class="c-rar">${o.rarName || G.RARITY[rr].name}</div><div class="c-icon">${o.icon}${G.Elem.badge(o.el)}</div><div class="c-name">${U.esc(o.label)}</div>${o.cat ? `<div class="c-cat">${o.cat}</div>` : ''}<div class="c-desc">${o.sub || ''}</div></div>`;
    }).join('');
    const s = UI.screen(`<div class="bs-wrap">
      ${opts.side ? `<div class="side-info">${opts.side}</div>` : ''}
      <div class="bs-title">${opts.title || 'CHOOSE ONE'}</div>
      <div class="bs-sub">${opts.sub || ''}　<span class="bs-keys">クリック／1〜${options.length}：選択 ／ ←→：切替 → Enter：決定</span></div>
      <div class="bs-cards" data-n="${options.length}">${cards}</div>
      ${UI.goRow()}${UI.peekBtn()}
    </div>`, 'dim');
    UI.redeal(s);
    const gen = s._gen, els = [...s.querySelectorAll('.card')];
    let picked = false;
    const onKey = (e) => {
      if (UI.gone(s, gen)) { window.removeEventListener('keydown', onKey, true); return; }
      if (picked || G.InvUI.isOpen()) return;
      const n = /^(?:Digit|Numpad)([1-9])$/.exec(e.code);
      if (n && +n[1] <= options.length) { e.preventDefault(); e.stopImmediatePropagation(); pick(+n[1] - 1); }
      else if (e.code === 'ArrowLeft' || e.code === 'ArrowRight') { e.preventDefault(); lit.move(e.code === 'ArrowLeft' ? -1 : 1); }
      else if (e.code === 'Enter' || e.code === 'NumpadEnter') { e.preventDefault(); e.stopImmediatePropagation(); lit.confirm(); }
    };
    const pick = (i) => {
      if (picked) return; picked = true;
      window.removeEventListener('keydown', onKey, true);
      els.forEach((el, k) => el.classList.add(k === i ? 'picked' : 'unpicked'));
      G.sfx.ui(G.RARITY[options[i].rar] && G.RARITY[options[i].rar].tier >= 3 ? 'rare' : 'select');
      setTimeout(() => { options[i].onPick(); if (opts.onPick) opts.onPick(options[i]); }, 420);
    };
    const lit = UI.wireCards(els, s.querySelector('.pick-go'), pick, () => picked);
    window.addEventListener('keydown', onKey, true);
    UI.wirePeek(s, () => picked);
    setTimeout(() => G.sfx.ui('card'), 100); setTimeout(() => G.sfx.ui('card'), 220); setTimeout(() => G.sfx.ui('card'), 340);
    return s;
  };

  // the same again, from a run's end: on the record it was played on, else on an empty one. Neither (that record taken by a run in another
  // tab, or a run that was not saved, and all three full): back to the hall, whose lift asks which to replace
  const again = (d) => {
    const g = G.game, s = g.slot;
    if ((s && (G.Tabs.mine(s) || !g.loadRun(s))) || g.firstEmptySlot()) return g.startRun(d);
    g.toLobby(); UI.toast('⚠ 記録が満杯です', 'warn');
  };
  UI.victory = function (o) {
    const r = G.game.run, R = G.Run;
    const s = G.NuEnd ? G.NuEnd.victory(o) : UI.screen(`<div class="panel victory-panel" style="width:min(980px,94vw);text-align:center">
      <div class="vic-title">CLEAR</div><div style="color:#e8d8b0;margin-top:-4px;letter-spacing:6px">深 淵 を 制 し た</div>
      <div class="vic-diff${R.look().t ? ' x' + R.look().t : ''}" style="--dc:${R.look().col};--dc2:${R.look().col2}">${R.look().icon} ${R.label()}</div>
      <div class="stats-grid">
        <div class="stat-box"><div class="sv">🗺️ ${G.game.area}/${R.areas()}</div><div class="sl">踏破エリア</div></div>
        <div class="stat-box"><div class="sv">💀 ${r.kills}</div><div class="sl">撃破数</div></div>
        <div class="stat-box"><div class="sv">⚔️ ${U.fmt(Math.round(r.dmgDealt || 0))}</div><div class="sl">与えたダメージ</div></div>
        <div class="stat-box"><div class="sv">🪙 ${U.fmt(r.coinsTotal)}</div><div class="sl">獲得コイン</div></div>
        <div class="stat-box"><div class="sv">⏱ ${U.time(r.playT !== undefined ? r.playT : G.game.time - r.startT)}</div><div class="sl">クリアタイム</div></div>
        <div class="stat-box"><div class="sv">🌟 ${P.buffs.size}</div><div class="sl">入手した加護</div></div>
        <div class="stat-box"><div class="sv">🩸 ${U.fmt(Math.round(r.dmgTaken || 0))}</div><div class="sl">受けたダメージ</div></div>
        <div class="stat-box"><div class="sv">🪔 ${P.revives || 0}</div><div class="sl">残った灯火</div></div>
      </div>
      ${o.unlock ? `<div class="vic-unlock">🔓 ${o.unlock} を解放</div>` : ''}
      <div style="font-size:13px;color:var(--dim)">${o.first ? '<b style="color:var(--gold2)">🏆 初クリア！</b>' : ''}</div>
      ${G.RunLog.html(false, G.Meta ? G.Meta.resultHTML() : '')}
      <div class="end-btns" style="display:flex;gap:10px;justify-content:center;margin-top:20px;flex-wrap:wrap">
        <button class="btn primary" id="v-title">⬇️ 降下口へ戻る</button><button class="btn" id="v-again">🎲 同じ条件でもう一度</button>
      </div></div>`, 'dim');
    s.querySelector('#v-title').onclick = () => { G.sfx.ui('click'); G.game.toLobby(); };
    s.querySelector('#v-again').onclick = () => { G.sfx.ui('select'); again(Object.assign({}, R.cur)); };
  };
  // the six boxes of a run that ended short of the clear (the death screen's, a run given up's): time: the label of the run's time
  const endBoxes = (time) => {
    const r = G.game.run;
    return `<div class="stats-grid">
        <div class="stat-box"><div class="sv">🗺️ ${G.game.area}/${G.Run.areas()}</div><div class="sl">到達エリア（${G.Run.label()}）</div></div>
        <div class="stat-box"><div class="sv">💀 ${r.kills}</div><div class="sl">撃破数</div></div>
        <div class="stat-box"><div class="sv">⚔️ ${U.fmt(Math.round(r.dmgDealt || 0))}</div><div class="sl">与えたダメージ</div></div>
        <div class="stat-box"><div class="sv">🪙 ${U.fmt(r.coinsTotal)}</div><div class="sl">獲得コイン</div></div>
        <div class="stat-box"><div class="sv">⏱ ${U.time(r.playT !== undefined ? r.playT : G.game.time - r.startT)}</div><div class="sl">${time}</div></div>
        <div class="stat-box"><div class="sv">🌟 ${P.buffs.size}</div><div class="sl">入手した加護</div></div>
      </div>`;
  };
  UI.death = function (stats) {
    const s = G.NuEnd ? G.NuEnd.death(stats) : UI.screen(`<div class="panel end-panel" style="width:min(980px,94vw);text-align:center">
      <div class="death-title">YOU DIED</div><div style="color:var(--dim);margin-top:-4px;letter-spacing:6px">力 尽 き た</div>
      ${endBoxes('生存時間')}
      <div style="font-size:13px;color:var(--dim)">${[G.RunLog.told() ? '' : '致命傷：' + U.esc(stats.cause || '不明'), stats.newRecord ? '<b style="color:var(--gold2)">🏆 新記録！</b>' : ''].filter(Boolean).join('　·　')}</div>
      ${G.RunLog.html(true, G.Meta ? G.Meta.resultHTML() : '')}
      <div class="end-btns" style="display:flex;gap:10px;justify-content:center;margin-top:20px;flex-wrap:wrap">
        <button class="btn primary" id="d-title">⬇️ 降下口へ戻る</button><button class="btn" id="d-retry">🔁 同じ条件でもう一度</button>
      </div></div>`, 'dim');
    s.querySelector('#d-retry').onclick = () => { G.sfx.ui('select'); again(); };
    s.querySelector('#d-title').onclick = () => { G.sfx.ui('click'); G.game.toLobby(); };
  };
  // a run given up (game.js GM.abandon): its numbers and its 功績 as the death screen has them, under a heading of its own. Drawn once;
  // the way back to the hall is the game's leaveRun (a shared run's goes out of the room)
  UI.retreat = function (o) {
    o = o || {};
    const s = G.NuEnd ? G.NuEnd.retreat(o) : UI.screen(`<div class="panel end-panel retreat-panel" style="width:min(980px,94vw);text-align:center">
      <div class="death-title quit-title">RETREAT</div><div class="quit-sub">撤 退</div>
      ${endBoxes('経過時間')}
      ${o.newRecord ? '<div style="font-size:13px"><b style="color:var(--gold2)">🏆 新記録！</b></div>' : ''}
      ${G.RunLog.html(false, G.Meta ? G.Meta.resultHTML() : '')}
      <div class="end-btns" style="display:flex;gap:10px;justify-content:center;margin-top:20px;flex-wrap:wrap">
        <button class="btn primary" id="q-title">⬇️ 降下口へ戻る</button><button class="btn" id="q-retry">🔁 同じ条件でもう一度</button>
      </div></div>`, 'dim');
    let gone = false;
    s.querySelector('#q-retry').onclick = () => { if (gone) return; gone = true; G.sfx.ui('select'); again(); };
    s.querySelector('#q-title').onclick = () => { if (gone) return; gone = true; G.sfx.ui('click'); G.game.leaveRun(); };
  };
  UI.revivePrompt = function (left, cause, onRevive, onGiveUp) {
    const tk = G.RunLog.took();
    const s = G.NuEnd ? G.NuEnd.revive(left, cause) : UI.screen(`<div class="panel revive-panel" style="width:min(520px,94vw);text-align:center">
      <div class="death-title" style="font-size:44px">FALLEN</div>${tk ? `<div class="rl-box rl-took rv-took"><div class="rl-h">直前に受けた攻撃</div>${tk.html}</div>` : `<div style="color:var(--dim);margin-top:-2px;letter-spacing:4px">致命傷：${U.esc(cause || '不明')}</div>`}
      <div class="revive-ticket">🪔</div>
      <div style="font-size:15px;color:#ecdcb8">魂の灯火を燃やし、深淵より還りますか？ <b style="color:var(--gold2)">残り ${left} 灯</b></div>
      <div style="font-size:12px;color:var(--dim);margin-top:4px">このエリアの入口から再開します。インベントリ・加護・敵は入った時点に戻り、HPとクールタイムは全回復します。</div>
      <div style="display:flex;gap:10px;justify-content:center;margin-top:20px;flex-wrap:wrap">
        <button class="btn primary" id="rv-yes">🪔 灯火を燃やす${window.G_MOBILE ? '' : ' [Enter]'}</button><button class="btn" id="rv-no">💀 闇に還る</button>
      </div></div>`, 'dim');
    let done = false;
    const yes = () => { if (done) return; done = true; window.removeEventListener('keydown', key); G.sfx.ui('rare'); onRevive(); };
    const no = () => { if (done) return; done = true; window.removeEventListener('keydown', key); G.sfx.ui('click'); onGiveUp(); };
    const key = (e) => { if (e.code === 'Enter' || e.code === 'Space') { e.preventDefault(); if (!e.repeat) yes(); } }; // (repeat: the jump still held from the moment you fell burns no lantern)
    window.addEventListener('keydown', key);
    s.querySelector('#rv-yes').onclick = yes;
    s.querySelector('#rv-no').onclick = no;
    G.sfx.ui('open');
  };
  // info card shown when something new is obtained (so effects are learnable on first sight)
  // big centre-screen "you got X" panel for things that arrive without you choosing a card (events, shrines, chests, gifts);
  // queued so several gains never overlap, non-blocking (the game keeps running underneath)
  const gainQ = []; let gainBusy = false; const gainSeen = new Map();
  UI.gain = function (o, hint, opts) {
    if (!o || (G.game && (G.game._buying || (G.game.quietUntil || 0) > performance.now()))) return; // nothing big in the middle of the screen after a purchase
    const key = (o.kind || '') + ':' + (o.id || o.name), now = performance.now();
    if (gainQ.some((q) => q.key === key) || now - (gainSeen.get(key) || -1e9) < 2500) return;
    gainSeen.set(key, now);
    gainQ.push({ o, hint, key, now: !!(opts && opts.now) }); if (!gainBusy) gainNext(); // now: show over an open dialog instead of waiting for it to close
  };
  // leaving a run: what was still to be shown of it is not shown in the hall or in the next run
  UI.gainClear = function () { gainQ.length = 0; const h = document.getElementById('gain-host'); if (h) h.textContent = ''; };
  function gainKind(o) {
    // [style, tag, family label]: boons (permanent blessings) and gear (things you carry / use) look clearly different
    if (o.kind === 'buff') return o.curse || o.cat === 'curse' ? ['curse', '呪いを受けた', '呪い CURSE'] : o.cat === 'relic' ? ['boon relic', '遺物を獲得', '遺物 RELIC'] : ['boon', '加護を獲得', '加護 BOON'];
    if (o.kind === 'item') return ['gear', o.cat === 'grenade' ? '投擲物を獲得' : 'アイテムを獲得', o.cat === 'grenade' ? '投擲物 THROWABLE' : 'アイテム ITEM'];
    if (o.kind === 'weapon') return ['gear', '武器を獲得', '武器 WEAPON'];
    if (o.kind === 'melee') return ['gear', '近接武器を獲得', '近接武器 MELEE'];
    if (o.kind === 'skill' || o.kind === 'ult') return ['gear skill', o.ult ? 'アルティメットを獲得' : 'スキルを獲得', o.ult ? 'アルティメット ULT' : 'スキル SKILL'];
    if (o.kind === 'attachment') return ['gear', 'アタッチメントを獲得', 'アタッチメント ATTACHMENT'];
    return ['gear', '獲得', ''];
  }
  function gainNext() {
    if (gainQ.length && UI.el.screens.firstChild && !gainQ[0].now) { gainBusy = true; setTimeout(gainNext, 300); return; } // a card / shop screen is up: wait for it
    if (gainQ.length && UI.bigBusy && UI.bigBusy()) { gainBusy = true; setTimeout(gainNext, 250); return; } // the middle's one great card is taken (the anomaly, a banner): after it
    const q = gainQ.shift();
    if (!q) { gainBusy = false; return; }
    gainBusy = true;
    let host = document.getElementById('gain-host');
    if (!host) { host = document.createElement('div'); host.id = 'gain-host'; UI.el.hud.appendChild(host); }
    const o = q.o, [kind, tag, fam] = gainKind(o), rar = G.RARITY[o.rarity];
    const d = document.createElement('div'); d.className = 'gain ' + kind; d.style.setProperty('--rc', R(o.rarity));
    const hold = gainQ.length >= 2 ? 1700 : 3000;
    d.style.setProperty('--hold', hold + 'ms');
    d.innerHTML = `${G.NUI && G.NUI.fx && kind !== 'curse' ? G.NUI.fx(o.rarity, 'gain') : ''}${fam ? `<div class="g-fam">${fam}</div>` : ''}<div class="g-tag">${tag}</div><div class="g-main"><div class="g-ic">${o.icon || ''}</div><div class="g-t"><div class="g-name">${U.esc(o.name)}</div><div class="g-rar">${rar ? rar.name : ''}${o.cat && G.BUFF_CAT && G.BUFF_CAT[o.cat] ? '・' + G.BUFF_CAT[o.cat].name : ''}</div></div></div><div class="g-desc">${U.esc(o.desc || '')}</div>${q.hint && String(q.hint).length > 6 ? `<div class="g-hint">${(UI.hintHTML ? (x) => UI.hintHTML(q.hint) : U.esc)(String(q.hint).replace(/^\[|\]$/g, ''))}</div>` : ''}`;
    host.appendChild(d);
    const tier = rar ? rar.tier : 0;
    G.sfx.ui(kind === 'curse' ? 'deny' : tier >= 3 ? 'rare' : kind.startsWith('gear') ? 'select' : 'level');
    setTimeout(() => { d.classList.add('out'); }, hold);
    setTimeout(() => { d.remove(); gainNext(); }, hold + 450);
  }
  // ---- sizes and places read after the page's own layout of the frame ----
  // Reading a size or a place (offsetHeight, getBoundingClientRect) in the game's frame laid the page out on the spot whenever anything
  // had changed since (a card screen coming up, the clear's banner: 20 - 70 ms), and once more before painting. A ResizeObserver hears
  // of each size right after that layout, and what is put in place from it (UI.layoutCenter, the boon grid) is laid out again, only
  // where it moved, before the frame is painted: what is seen is the same frame for frame.
  const lcH = new WeakMap(), lcW = new WeakMap(); // element -> its height (offsetHeight), its width
  let lcRO = null, lcTl = null, lcAA = null, lcInRO = false;
  const lcPlaceTl = (tl) => {
    // the top-left panel's box (the middle keeps clear of it), and whether its task, written out in full, would make it taller than its
    // bound (UI.updateObjective folds it to one line then). The full body is laid out even while folded (out of sight), so it is measured.
    const r = tl.getBoundingClientRect(); lcTl = { right: r.right, bottom: r.bottom };
    if (document.documentElement.classList.contains('m')) return; // (a phone's task is one line in the middle of the top: mobile.js)
    const ob = UI.el.objective, full = ob && ob._p ? ob.firstChild : null;
    if (!full || ob.style.display === 'none') return;
    const folded = ob.classList.contains('fold'), obH = ob.getBoundingClientRect().height, fullH = full.getBoundingClientRect().height;
    const unf = folded ? r.height - obH + fullH : r.height;
    const lim = Math.min(innerHeight * 0.44, 440);
    const long = unf > lim - (folded ? 12 : 0); // (a little give, so that it does not flicker at the bound)
    // (redrawn before the next frame, not from inside the observer: the panel's new size would be a loop warning)
    if (UI._obLong !== long) { UI._obLong = long; requestAnimationFrame(() => UI.updateObjective()); }
  };
  const lcObs = () => lcRO || (lcRO = new ResizeObserver((ents) => {
    let tl = null;
    for (const en of ents) {
      const t = en.target, b = en.borderBoxSize && en.borderBoxSize[0];
      lcH.set(t, b ? Math.round(b.blockSize) : Math.round(en.contentRect.height)); lcW.set(t, b ? Math.round(b.inlineSize) : Math.round(en.contentRect.width));
      if (t.id === 'hud-tl' || t.classList.contains('ob-full')) tl = document.getElementById('hud-tl');
    }
    if (tl && tl.isConnected) lcPlaceTl(tl);
    lcInRO = true; try { UI.layoutCenter(); } finally { lcInRO = false; }
  }));
  // (never from inside the observer: a box first watched there would be heard of only in the next frame, with a warning)
  const lcWatch = (el) => { if (el && !el._lcRO && !lcInRO) { el._lcRO = true; lcObs().observe(el); } };
  UI.unwatch = (el) => { if (lcRO) lcRO.unobserve(el); el._lcRO = false; };
  // the top-left panel: watched for its size, and read again (once, after the next layout) when asked - every 0.2 s by UI.update,
  // as before, since it can also be moved (the phone's layout editor) without changing its size
  UI.afterLayout = function (tl) {
    const ro = lcObs();
    if (tl._lcRO) ro.unobserve(tl);
    tl._lcRO = true; ro.observe(tl);
    const ob = UI.el.objective; if (ob && ob._p) lcWatch(ob.firstChild);
  };
  // The middle of the screen is one tier, high up, never down to the crosshair: one great card at a time (the anomaly's, else the banner,
  // else the card of a thing got - those that wait are out of sight, UI.gain holds its queue meanwhile), at most two short lines under it
  // (the toasts), then the lines other parts ask for (UI.midLines) and a reminder. A card too tall for the room is drawn smaller.
  // The panel of a thing near you stays under the crosshair, clear of the band at the bottom; the prompts over the band (UI.bandLines,
  // the frost) are stacked up from it.
  const vis = (el) => el && !el.classList.contains('hidden') && (lcH.get(el) || 0) > 0;
  const shown = (el) => el && el.style.display !== 'none' && (lcH.get(el) || 0) > 0;
  // (a phone's pieces are drawn smaller with zoom: mobile.js hudScale; a large screen's larger, css/hud.css --hz). Reading it asks the
  // page for its style there and then: in the middle of the frame, after the HUD was written, that restyled the page every frame (about
  // a millisecond). It is read again twice a second and at once after the window's size changes - the only times it changes
  const zzC = new WeakMap(); let zzT = 0, zzGen = 0;
  addEventListener('resize', () => { zzT = 0; });
  const zz = (el) => {
    const t = performance.now(); if (t - zzT > 500) { zzT = t; zzGen++; }
    const c = zzC.get(el); if (c && c[0] === zzGen) return c[1];
    const z = el.currentCSSZoom || 1; zzC.set(el, [zzGen, z]); return z;
  };
  const lcSmEl = [], lcSmOn = []; // (layoutCenter's short lines under the card, filled again each frame)
  const lcOff = (el, off) => { if (el && el._lcOff !== off) { el._lcOff = off; el.classList.toggle('lc-off', off); } };
  // lines other parts make and ask a place for: under the great card (UI.midLines), over the band at the bottom (UI.bandLines)
  UI.midLines = UI.midLines || []; UI.bandLines = UI.bandLines || [];
  // (a phone's buttons in the way of the middle's lines and of the marks at the edge: read twice a second, as the zoom above)
  let mbC = [], mbGen = -1;
  const mBtns = () => { if (!G.mBtnBoxes) return mbC; if (mbGen !== zzGen) { mbGen = zzGen; mbC = G.mBtnBoxes(); } return mbC; };
  // (what stands free at the left of a phone's middle: the guide's card, the friends' talk. Read at the head of the frame, where the page's
  // layout is clean, at most 5 times a second: UI.markPre)
  const LC_LEFT = ['#guide.on:not(.gd-lent)', '#coop-chat']; let lcLeft = [], lcLeftAt = -1e9;
  const lcReadLeft = (now) => {
    if (now - lcLeftAt < 200) return;
    lcLeftAt = now; lcLeft = [];
    for (const sel of LC_LEFT) { const e = document.querySelector(sel); if (!e || !e.firstChild) continue; const q = e.getBoundingClientRect(); if (q.width > 4 && q.height > 4 && q.left < innerWidth * 0.4) lcLeft.push({ t: q.top, r: q.right, b: q.bottom }); }
  };
  // a short line, or the card of a thing gained, as low as a phone's buttons on the right goes left of them; over the head of what stands at
  // the left it is drawn a little smaller, beside it it goes right of it; and smaller where the two leave it no room (k0: how small it is already).
  // Returns how small it is drawn
  const lcClear = (el, y, zk, cx, k0) => {
    const w = (lcW.get(el) || 0) * zk; let k = k0 || 1, h = (lcH.get(el) || 0) * zk * k, L = -Infinity, R = Infinity; if (!w || !h) return k;
    for (const o of lcLeft) if (o.t < y + h + 3 && o.b > y - 3 && o.r + 4 > cx - w * k / 2) { const v = (o.t - 4 - y) / h; if (v >= 0.7) { k *= v; h *= v; } else L = Math.max(L, o.r + 6); }
    const wk = w * k;
    for (const b of mBtns()) if (b.top > 70 && b.left > cx - w * 0.3 && b.top < y + h + 4 && b.bottom > y - 4) R = Math.min(R, b.left - 6);
    let dx = 0;
    if (cx + wk / 2 > R || cx - wk / 2 < L) {
      const B = (G.HudLay && G.HudLay.box) || { l: 0, r: innerWidth }, l = L > -Infinity ? L : B.l, r = R < Infinity ? R : Math.max(B.r, cx + wk / 2);
      const v = Math.min(wk, Math.max(w * 0.6, r - l)); k = v / w; dx = Math.min(Math.max(cx, l + v / 2), r - v / 2) - cx;
    }
    dx = Math.round(dx / zk);
    if (el._lcDx !== dx) { el._lcDx = dx; el.style.translate = dx ? dx + 'px 0' : ''; }
    setLcScale(el, k);
    return k;
  };
  const setLcScale = (el, k) => { const v = k < 0.995 ? k.toFixed(3) : ''; if (el._lcSc !== v) { el._lcSc = v; el.style.scale = v; } };
  UI.bigBusy = () => !!document.getElementById('anom-alert') || UI.bannerOn();
  UI.layoutCenter = function () {
    const H = innerHeight, tut = document.body.classList.contains('tut-on'), m = document.documentElement.classList.contains('m');
    const setTop = (el, top) => { top = Math.round(top); if (el._lcTop !== top) { el.style.top = top + 'px'; el._lcTop = top; } };
    const setScale = setLcScale;
    // what holds the top: the compass, the guardian's bar, the clocks of a trial
    let top0 = H * (tut ? 0.3 : m ? 0.13 : 0.1);
    const bb = UI.el.boss; lcWatch(bb);
    // (a phone: which way one faces and the task are up there, or, in their place, the guardian's bar - mobile.js #m-top; the clocks come under them)
    let bTop = 56, mTop = 0;
    if (m) {
      const u = UI._mu || 1, mt = document.getElementById('m-top'); lcWatch(mt);
      bTop = 8 * u; mTop = Math.max(26, 7 + (lcH.get(mt) || 0) / u) * u;
      top0 = Math.max(top0, mTop + 8);
      if (vis(bb)) { setTop(bb, bTop / zz(bb)); mTop = Math.max(mTop, bTop + lcH.get(bb) * zz(bb)); }
    }
    if (m) { const lb = document.getElementById('lbar'); if (lb && lb._foot < H * 0.4 && lb.classList.contains('on')) top0 = Math.max(top0, lb._foot + 6); } // (the hall's round buttons, where they are not moved down)
    const lc0 = top0;
    if (vis(bb)) top0 = Math.max(top0, bTop + lcH.get(bb) * zz(bb) + (m ? 10 : 20));
    if (!m && UI.clockTop) top0 = Math.max(top0, UI.clockTop());
    // (the survival clock, survclock.js, is kept hidden between its fights: only while it is up)
    for (const id of ['trial-clock', 'trial-hud', 'ordeal-hud', 'surv-clock', 'vs-bar']) { const t = document.getElementById(id); if (t && (id !== 'surv-clock' || t.classList.contains('on'))) { lcWatch(t); if ((lcH.get(t) || 0) > 0) { if (m) { const z = zz(t); setTop(t, (mTop + 4) / z); top0 = Math.max(top0, mTop + 4 + lcH.get(t) * z * (id === 'trial-hud' ? 0.62 : 1) + 8); } else top0 = Math.max(top0, (UI.clockTop ? UI.clockTop() : 86) + lcH.get(t) + 10); } } }
    { const t = document.getElementById('a2-hud'); if (t && t.classList.contains('on')) { lcWatch(t); const z = zz(t); if ((lcH.get(t) || 0) > 0) { if (m) setTop(t, (mTop + 4) / z); top0 = Math.max(top0, m ? mTop + 4 + lcH.get(t) * z + 8 : UI.clockTop ? UI.clockTop() + lcH.get(t) + 14 : (50 + lcH.get(t)) * z + 14); } } } // (防衛 / 狂宴: arena2.js)
    // (watching another: whom, right under what is up there - js/coop/team.js)
    { const t = document.getElementById('coop-spec'); if (shown(t)) { lcWatch(t); const z = zz(t), y0 = top0 > lc0 ? top0 : m ? mTop + 6 : 54; setTop(t, y0 / z); top0 = Math.max(top0, y0 + lcH.get(t) * z + 8); } else if (t) lcWatch(t); }
    // the great card
    const aa = document.getElementById('anom-alert');
    if (lcAA && lcAA !== aa) { if (lcRO) lcRO.unobserve(lcAA); lcAA._lcRO = false; lcAA = null; }
    if (aa) lcAA = aa;
    const bn = UI.el.banner, bnOn = UI.bannerOn();
    const gh = document.getElementById('gain-host'), ghOn = !!(gh && gh.firstChild);
    const big = aa || (bnOn ? bn : null) || (ghOn ? gh : null);
    // (the three one by one, in the same order: no list made per frame)
    if (aa) { lcWatch(aa); lcOff(aa, aa !== big); }
    if (bn) { lcWatch(bn); lcOff(bn, bnOn && bn !== big); }
    if (gh) { lcWatch(gh); lcOff(gh, ghOn && gh !== big); }
    // the short lines under it
    const tn = document.getElementById('tome-nag');
    // (the lines and whether each is shown, read here once, in two lists kept from frame to frame)
    const smEl = lcSmEl, smOn = lcSmOn; smEl.length = 0; smOn.length = 0;
    smEl.push(UI.el.toasts); smOn.push(UI.el.toasts.childElementCount > 0);
    for (const el of UI.midLines) { smEl.push(el); smOn.push(shown(el)); }
    smEl.push(tn); smOn.push(!!(tn && tn.classList.contains('on')));
    let smallH = 0; for (let i = 0; i < smEl.length; i++) { const el = smEl[i]; if (el) { lcWatch(el); if (smOn[i]) smallH += (lcH.get(el) || 0) * zz(el) + 8; } }
    let lim = H * (tut ? 0.66 : 0.45); // (its foot: over the crosshair)
    // (no room for both the card and two lines under it - a guardian's bar over them on a low screen: the newest line only)
    // (the lines are reckoned as if all were shown - a line's height from those shown now - so that hiding one does not undo the need)
    const kMin = m ? 0.6 : 0.72;
    { const ts = UI.el.toasts, nT = ts.childElementCount; let nS = 0; for (const c of ts.children) if (!c._lcG) nS++;
      const tH = nT ? ((lcH.get(ts) || 0) / Math.max(1, nS)) * nT * zz(ts) : 0, rest = smallH - (nT ? (lcH.get(ts) || 0) * zz(ts) : 0);
      const tight = !!big && nT > 1 && top0 + (lcH.get(big) || 0) * zz(big) * kMin + rest + tH > H * 0.48;
      // (not from inside the observer: the lines' box would change size there - the game's frame calls this again)
      if (!lcInRO) for (let i = 0; i < ts.children.length; i++) { const c = ts.children[i], g = tight && i < ts.children.length - 1; if (c._lcG !== g) { c._lcG = g; c.style.display = g ? 'none' : ''; } } }
    // (a phone: over the head of what stands at the left too, where the card drawn smaller and the lines under it fit there: lcClear)
    if (m && big) {
      let w = (lcW.get(big) || 0) * zz(big); for (let i = 0; i < smEl.length; i++) if (smEl[i] && smOn[i]) w = Math.max(w, (lcW.get(smEl[i]) || 0) * zz(smEl[i]));
      const low = top0 + (lcH.get(big) || 0) * zz(big) * kMin + smallH * 0.8;
      for (const o of lcLeft) if (o.t - 6 < lim && o.t - 6 > low && o.r + 4 > innerWidth * 0.5 - w / 2) lim = o.t - 6;
    }
    let y = top0;
    if (big) {
      const h = lcH.get(big) || 0, zk = zz(big); // (a phone's cards are drawn smaller: mobile.js hudScale)
      let k = h > 0 ? U.clamp((lim - smallH - y) / (h * zk), kMin, 1) : 1;
      setTop(big, y / zk); if (m && big === gh) k = lcClear(big, y, zk, innerWidth * 0.5, k); else setScale(big, k);
      y += h * zk * k + 10;
    }
    for (let i = 0; i < smEl.length; i++) { const el = smEl[i]; if (!el || !smOn[i]) continue; const zk = zz(el); setTop(el, y / zk); if (m) lcClear(el, y, zk, innerWidth * 0.5); y += (lcH.get(el) || 0) * zk + 8; }
    // the panel of a thing near you: under the crosshair, over the band
    const bc = document.getElementById('hud-bc'); lcWatch(bc);
    const band = H - 20 - (bc && !m ? (lcH.get(bc) || 120) * zz(bc) : 60) - 10; // (zz: a large screen draws the row with zoom, css/hud.css)
    const ip = UI.el.interact; lcWatch(ip);
    // (a PC's tag stands beside the crosshair, its middle at the crosshair's height where there is room: nuitag.js)
    if (G.NuTag && vis(ip)) { const h = lcH.get(ip) || 0, t0 = H * 0.13, k = h > 0 ? U.clamp((band - t0) / h, 0.6, 1) : 1; setTop(ip, Math.max(t0, Math.min(H * 0.5 - h * k / 2, band - h * k))); setScale(ip, k); } else if (vis(ip)) {
      const zk = zz(ip), h = (lcH.get(ip) || 0) * zk, nat = H * (m ? 0.4 : 0.56);
      let top = Math.min(nat, band - h); top = Math.max(top, H * (m ? 0.3 : 0.53));
      const k = h > 0 ? U.clamp((band - top) / h, 0.6, 1) : 1;
      setTop(ip, top / zk); setScale(ip, k);
    }
    // the prompts over the band, stacked up from it
    let yb = H - band;
    const nBand = UI.bandLines.length; // (the band's lines, then the frost's: no list made per frame)
    for (let i = 0; i <= nBand; i++) {
      const el = i < nBand ? UI.bandLines[i] : document.getElementById('frz-msg');
      if (!el) continue; lcWatch(el);
      if (!shown(el) || el.style.opacity === '0') continue;
      const v = Math.round(yb) + 'px'; if (el._lcBot !== v) { el._lcBot = v; el.style.bottom = v; }
      yb += (lcH.get(el) || 0) * zz(el) + 8;
    }
  };
  // ---- the wait before a choosing screen comes up of itself (the boon after a clear, the first boon): a thin bar under the middle's card ----
  // Other parts say what they wait for (UI.waits: functions returning { key, label, at: performance.now() ms, total: ms } or null); the
  // soonest is shown, only while the game runs (a screen up, the pause: it goes). One of the middle's short lines (UI.midLines). Its bar is
  // a transform of one element: nothing is rebuilt per frame. While it is up it follows on its own frames (the game's stop when a screen
  // comes up, and it must go then); UI.update only looks whether one has begun.
  UI.waits = UI.waits || [];
  let wg = null, wgOn = false, wgRaf = 0, wgHide = 0, wgKey = '', wgTxt = '';
  const wgEl = () => {
    if (wg) return wg;
    wg = document.createElement('div'); wg.id = 'wait-gauge'; wg.style.display = 'none';
    wg.innerHTML = '<div class="wg-row"><span class="wg-l"></span><span class="wg-s"></span></div><div class="wg-bar"><i></i></div>';
    (UI.el && UI.el.hud || document.body).appendChild(wg);
    UI.midLines.unshift(wg);
    wg._l = wg.querySelector('.wg-l'); wg._s = wg.querySelector('.wg-s'); wg._f = wg.querySelector('.wg-bar i');
    return wg;
  };
  const wgPick = () => {
    const GM = G.game; if (!GM || GM.state !== 'playing' || !P || P.dead || !UI.waits.length) return null;
    let best = null;
    for (const f of UI.waits) { let w = null; try { w = f(); } catch (e) { w = null; } if (w && (!best || w.at < best.at)) best = w; }
    return best;
  };
  const wgFrame = () => {
    wgRaf = 0;
    const w = wgPick(), el = wgEl();
    if (!w) {
      if (wgOn) { wgOn = false; el.classList.remove('on'); clearTimeout(wgHide); wgHide = setTimeout(() => { if (!wgOn) { el.style.display = 'none'; wgKey = ''; } }, 220); }
      return;
    }
    if (!wgOn) {
      wgOn = true; clearTimeout(wgHide);
      // (laid out first, faded in from the next frame: its place is set before it is seen - UI.layoutCenter)
      if (el.style.display === 'none') { el.style.display = ''; requestAnimationFrame(() => { if (wgOn) el.classList.add('on'); }); } else el.classList.add('on');
    }
    if (w.key + '|' + w.label !== wgKey) { wgKey = w.key + '|' + w.label; el._l.textContent = w.label; }
    const left = Math.max(0, w.at - performance.now()), k = w.total > 0 ? Math.min(1, left / w.total) : 0;
    const t = 'scaleX(' + k.toFixed(4) + ')'; if (el._f._t !== t) { el._f._t = t; el._f.style.transform = t; }
    const s = left > 0 ? (left < 10000 ? (Math.ceil(left / 100) / 10).toFixed(1) : String(Math.ceil(left / 1000))) : '';
    if (s !== wgTxt) { wgTxt = s; el._s.textContent = s; }
    wgRaf = requestAnimationFrame(wgFrame);
  };
  UI.waitTick = function () { if (!wgRaf && (wgOn || wgPick())) wgRaf = requestAnimationFrame(wgFrame); };
  // a boon's cards put aside (game.js GM.boonAway): a lit plate under the compass as long as they wait, with the key that brings them back. A
  // phone has a button for it instead (mobile.js)
  let asEl = null, asKey = '';
  UI.asideTick = function () {
    const GM = G.game, n = GM.bout || document.documentElement.classList.contains('m') ? 0 : GM.boonAway().length, k = n ? n + '|' + G.K(GM.boonKey()) : '';
    if (k === asKey) return; asKey = k;
    if (!asEl) { asEl = document.createElement('div'); asEl.id = 'boon-aside'; UI.el.hud.appendChild(asEl); }
    asEl.classList.toggle('on', n > 0);
    if (n) asEl.innerHTML = `<b>加護を選ぶ</b>${n > 1 ? `<s>×${n}</s>` : ''}<kbd>${U.esc(G.K(GM.boonKey()))}</kbd>`;
  };
  // a mark pinned to the screen's edge (a friend, a ping, an altar): kept in the room between the columns and over the band
  // (hudlay.js HL.box). Returns [x, y, off]
  // el (the mark): its layer drawn smaller with zoom on a phone - the place returned is in the layer's own pixels
  const mkZ = new WeakMap(); // layer -> [zoom, read at]
  // A mark pinned to the edge also keeps clear of the middle's cards (the card of a thing gained, the anomaly's card, the wait's bar, the
  // short lines, the guardian's bar, the panel of a thing near you) and of the marks pinned before it in the same frame: it slides along
  // its edge past them, to the nearer side that has room. (The middle's boxes are read at most 5 times a second; a frame is told by the
  // game's clock or a pause between calls)
  let mkObs = [], mkObsAt = -1e9, mkPlaced = [], mkFrameT = -1, mkLast = 0;
  const MK_OBS = ['#gain-host > *', '#anom-alert', '#wait-gauge.on', '#toasts > .toast', '#bossbar:not(.hidden)', '#interact-panel:not(.hidden)', '#tu.on', '#tu-note.on', '#boon-aside.on'];
  UI.markObs = MK_OBS; // (the PC's own screen adds its compass: nuihud.js)
  // (read where the page's layout is still clean - the head of the game's frame, UI.markPre, before the frame writes anything - not in
  // the middle of the frame's writes, where each read laid the page out on the spot. Only a first read after a while is taken at once)
  let mkWant = false;
  function markObstacles(now) {
    if (now - mkObsAt < 200) return mkObs;
    if (now - mkObsAt < 1000) { mkWant = true; return mkObs; }
    mkRead(now);
    return mkObs;
  }
  UI.markPre = function () { const now = performance.now(); if (mkWant) { mkWant = false; mkRead(now); } if (document.documentElement.classList.contains('m')) lcReadLeft(now); };
  function mkRead(now) {
    mkObsAt = now; mkObs = [];
    for (const sel of MK_OBS) for (const e of document.querySelectorAll(sel)) {
      if (!e.isConnected || e.classList.contains('lc-off')) continue;
      const q = e.getBoundingClientRect(); if (q.width < 4 || q.height < 4) continue;
      const cs = getComputedStyle(e); if (cs.visibility === 'hidden' || +cs.opacity < 0.05) continue;
      mkObs.push({ l: q.left, t: q.top, r: q.right, b: q.bottom });
    }
    // (the banner by its words: its own box is as wide as the screen)
    const bn = UI.el.banner; if (bn && UI.bannerOn() && !bn.classList.contains('lc-off')) for (const c of bn.children) { if (!c.textContent.trim()) continue; const rg = document.createRange(); rg.selectNodeContents(c); const q = rg.getBoundingClientRect(); if (q.width > 4 && q.height > 4) mkObs.push({ l: q.left, t: q.top, r: q.right, b: q.bottom }); }
    if (document.documentElement.classList.contains('m')) for (const q of mBtns()) mkObs.push({ l: q.left, t: q.top, r: q.right, b: q.bottom }); // (and of a phone's buttons)
  }
  let mkSeen = []; // (the marks over things in view, of the frame before: a pinned mark keeps clear of them too, whichever was placed first)
  // (a mark over a thing in view is not moved off it: while one of the middle's cards lies over it, it is not drawn - el's mk-under)
  function markAvoid(x, y, hw, hh, l, r, t, b, pinned, el) {
    const now = performance.now(), gt = G.game ? G.game.time : 0;
    if (gt !== mkFrameT || now - mkLast > 6) { mkSeen = mkPlaced.filter((m) => !m.pin); mkPlaced = []; mkFrameT = gt; }
    mkLast = now;
    if (el) el.classList.toggle('mk-under', !pinned && markObstacles(now).some((o) => x + hw > o.l && x - hw < o.r && y + hh > o.t && y - hh < o.b));
    if (!pinned) { mkPlaced.push({ l: x - hw, t: y - hh, r: x + hw, b: y + hh, pin: false }); return [x, y]; }
    const vert = x <= l + 0.5 || x >= r - 0.5; // (pinned to a side: it slides up and down; to the top or the foot: sideways)
    const boxes = markObstacles(now).concat(mkPlaced, mkSeen), gap = 4;
    // (the nearest free place along its edge: just past one of the boxes that lie across it. Pushed off one box after another it went to and fro
    // between two with too little room between them, and was put away with room beyond both)
    const c0 = vert ? y : x, h = vert ? hh : hw, lo = vert ? t : l, hi = vert ? b : r, across = boxes.filter((o) => (vert ? x + hw > o.l && x - hw < o.r : y + hh > o.t && y - hh < o.b)).map((o) => (vert ? [o.t, o.b] : [o.l, o.r]));
    const clear = (c) => c >= lo && c <= hi && !across.some((o) => c + h > o[0] && c - h < o[1]);
    if (!clear(c0)) {
      let best = null;
      for (const o of across) for (const c of [o[0] - h - gap, o[1] + h + gap]) if ((best === null || Math.abs(c - c0) < Math.abs(best - c0)) && clear(c)) best = c;
      if (best !== null) { if (vert) y = best; else x = best; }
    }
    // (a phone with the middle full of cards and marks: no room left along the edge - the mark is put away until there is, not drawn
    // through a card or over another mark)
    if (el && boxes.some((o) => x + hw > o.l && x - hw < o.r && y + hh > o.t && y - hh < o.b)) { el.classList.add('mk-under'); return [x, y]; }
    mkPlaced.push({ l: x - hw, t: y - hh, r: x + hw, b: y + hh, pin: true });
    return [x, y];
  }
  UI.markClamp = function (x, y, padX, padY, el, un) { // (un: the mark itself where el is not given - its layer is not zoomed, or the caller sees to that)
    const B = (G.HudLay && G.HudLay.box) || { l: 0, t: 0, r: innerWidth, b: innerHeight };
    const l = B.l + (padX || 0), r = B.r - (padX || 0), t = B.t + (padY || 0), b = B.b - (padY || 0);
    const off = x < l || x > r || y < t || y > b;
    x = U.clamp(x, l, Math.max(l, r)); y = U.clamp(y, t, Math.max(t, b));
    { const a = markAvoid(x, y, padX || 20, padY || 16, l, Math.max(l, r), t, Math.max(t, b), off, el || un); x = a[0]; y = a[1]; }
    const ly = el && el.parentElement;
    if (ly) {
      const now = performance.now(); let z = mkZ.get(ly);
      if (!z || now - z[1] > 500) { z = [ly.currentCSSZoom || 1, now]; mkZ.set(ly, z); }
      if (z[0] !== 1) { x /= z[0]; y /= z[0]; }
    }
    return [x, y, off];
  };
  UI.itemCard = function (o, keyHint, opts) {
    if (!o) return;
    if (!(opts && opts.noBanner)) UI.gain(o, keyHint, opts);
    let host = document.getElementById('item-cards');
    if (!host) { host = document.createElement('div'); host.id = 'item-cards'; UI.el.hud.appendChild(host); }
    const d = document.createElement('div'); d.className = 'icard'; d.style.setProperty('--rc', R(o.rarity));
    d.innerHTML = `<div class="ic-i">${o.icon}${G.Elem.badge(o)}</div><div><div class="ic-n">${U.esc(o.name)} <span class="ic-k">${keyHint || ''}</span></div><div class="ic-d">${U.esc(o.desc || '')}</div></div>`;
    host.appendChild(d);
    while (host.children.length > 2) host.firstChild.remove();
    setTimeout(() => d.remove(), 6500);
  };
  UI.fps = function (v) { UI.el.fps.textContent = G.save.data.settings.showFps ? Math.round(v) + ' FPS' : ''; };
  // the speed you are really going (settings.showSpeed), over the weapon's panel: the ground covered a second, flat (a fall not counted),
  // smoothed, its figure set 10 times a second. Counted only in play (game.js, every frame: dt 0 when not in play, the figure kept);
  // a jump in place - a new area, being put back from the void, a respawn - is not a pace
  let spdHas = false, spdX = 0, spdZ = 0, spdV = 0, spdT = 0, spdTxt = '';
  UI.speedTick = function (dt) {
    const GM = G.game, P = G.player, el = UI.el.spd; if (!el) return;
    const show = !!(G.save.data.settings.showSpeed && P && GM.run && GM.state !== 'title');
    if (!show) { spdHas = false; spdV = 0; if (spdTxt) { spdTxt = ''; el.textContent = ''; } return; }
    const put = (v) => { const s = (v < 0.05 ? 0 : v).toFixed(1); if (s !== spdTxt) { spdTxt = s; el.innerHTML = '<b>' + s + '</b><small>m/s</small>'; } };
    if (!(dt > 0)) { spdHas = false; if (!spdTxt) put(spdV); return; }
    const x = P.pos.x, z = P.pos.z;
    if (spdHas) { const v = Math.hypot(x - spdX, z - spdZ) / dt; if (v < 80) spdV += (v - spdV) * Math.min(1, dt * 12); }
    spdHas = true; spdX = x; spdZ = z;
    spdT -= dt;
    if (spdT <= 0 || !spdTxt) { spdT = 0.1; put(spdV); }
  };
})();
