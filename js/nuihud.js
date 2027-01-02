'use strict';
// The HUD of the PC, in the new screens' look (css/nui_hud.css; the parts of the screens: js/nui.js). A phone keeps its own: nothing here
// runs there, and none of the rules is marked for it (they all hang on html.nh, set below).
// The page's own nodes stay the one place each thing is written: the names (#hp-text, #ammo-mag, .ab ...) are what ui.js, the other
// parts, a watched friend's HUD and the tests write and read. This file puts those nodes where the new look has them (UI.init below),
// draws what the look has of its own (the way's line, a reload's bar, the compass, the marks of how often a skill can be used), and takes
// the place of the UI functions whose markup is another. Written each frame: only what has changed.
(function () {
  const N = G.NUI, UI = G.ui; if (!N || !N.on || !UI || G.SP) return; // (a phone's HUD is its own: js/mobilehud.js)
  const U = G.U, H = (N.hud = {}), doc = document.documentElement, $ = (id) => document.getElementById(id);
  const esc = U.esc, bare = N.bare, RAR = (r) => 'var(--r-' + (G.RARITY[r] ? r : 'common') + ')';
  const mk = (cls, parent, tag) => { const d = document.createElement(tag || 'div'); if (cls) d.className = cls; if (parent) parent.appendChild(d); return d; };
  const txt = (el, v) => { v = String(v); if (el._t !== v) { el._t = v; el.textContent = v; } };
  const htm = (el, v) => { if (el._h !== v) { el._h = v; el.innerHTML = v; } };
  const cls = (el, k, on) => { on = !!on; const c = el._k || (el._k = {}); if (c[k] !== on) { c[k] = on; el.classList.toggle(k, on); } };
  const sty = (el, k, v) => { const c = el._y || (el._y = {}); if (c[k] !== v) { c[k] = v; if (k.charCodeAt(0) === 45) el.style.setProperty(k, v); else el.style[k] = v; } };
  // a line at a thing's foot, how much of it is lit (0-1): a transform of one node
  const fill = (el, k) => sty(el, 'transform', 'scaleX(' + Math.max(0, Math.min(1, k)).toFixed(3) + ')');
  const P = () => G.player, GM = () => G.game;
  let E = null; // the nodes made here

  // ---------------- the nodes, put where the look has them ----------------
  const init0 = UI.init;
  UI.init = function () { init0.apply(this, arguments); if (!E) build(); };
  function build() {
    const hud = $('hud'), L = $('hud-L'), R = $('hud-R'), bl = $('hud-bl'), br = $('hud-br'), tl = $('hud-tl'); if (!hud || !L || !R) return;
    E = H.el = { hud };
    if (UI.markObs) UI.markObs.push('#compass', '#coop-chat', 'html.altp #hud-tl', '#hud-bl', '#hud-br', '#item-cards'); // (the cards as one piece: past each by itself a mark went to and fro between two, and was put away)
    // (a mark at the edge is drawn in the design's pixels: as much room kept for it. The columns are as wide as what stands at their foot;
    // the marks go on running down beside what is over it, and keep clear of the two feet)
    const mc0 = UI.markClamp; if (mc0) UI.markClamp = function (x, y, hw, hh) {
      const u = N.u(), k = Math.max(1, u), a = [...arguments]; a[2] = hw * k; a[3] = Math.max(28, hh || 0) * k;
      const B = G.HudLay && G.HudLay.box; if (!B) return mc0.apply(this, a);
      const l = B.l, r = B.r; B.l = Math.min(l, 368 * u); B.r = Math.max(r, innerWidth - 368 * u); const q = mc0.apply(this, a); B.l = l; B.r = r; return q;
    };
    // (where the clocks of a trial begin, css/nui_hud.css: UI.layoutCenter puts the great card under them)
    UI.clockTop = () => (document.body.classList.contains('boss-on') ? 200 : 98) * N.u();
    doc.classList.add('nh');
    // the shade under the words of each corner (no box: a darkness that thins out)
    for (const k of ['tc', 'br', 'bl', 'tr', 'tl']) { const g = document.createElement('div'); g.className = 'nh-g ' + k; hud.insertBefore(g, hud.firstChild); }
    // what came in stands at the right, the friends over the health at the left (hudlay.js puts them the other way round for the old look)
    const lm = $('hud-lmid'), rm = $('hud-rmid');
    R.insertBefore(lm, rm); lm.after($('feed')); L.insertBefore(rm, bl);
    // (how tall the others' rows stand, for the line one types in over them)
    new ResizeObserver(() => { const h = rm.offsetHeight + 'px'; if (E._rm !== h) { E._rm = h; doc.style.setProperty('--rm-h', h); } }).observe(rm);
    // the row under the two lines at the foot: what is used up (left: the flask, the lanterns, what holds off a death; right: what is thrown, what is used)
    E.ul = mk('nh-under l', bl); E.ur = mk('nh-under r', br);
    // what lasts a while: over the health, each with its time as the line at its foot
    E.fx = document.createElement('div'); E.fx.id = 'nh-fx'; bl.insertBefore(E.fx, $('hp-wrap'));
    // (UI.update goes on writing the old list: into a node that is not on the page)
    UI.el.tempfx = document.createElement('div');
    // the way: which area it is, the seven of this stretch, the guardian at their end
    E.ar = document.createElement('div'); E.ar.className = 'nh-ar'; tl.insertBefore(E.ar, tl.firstChild);
    // the weapon: its shape, and the line of a reload under way
    const wi = $('weapon-info');
    E.sil = document.createElement('div'); E.sil.className = 'nh-sil'; wi.insertBefore(E.sil, $('ammo'));
    E.rl = mk('nh-load', wi); E.rlS = mk('', E.rl, 's'); mk('', E.rl, 'u');
    // the health: what beats over it when little is left, and the figure it is going to
    E.hpw = $('hp-wrap'); E.beat = mk('nh-beat', $('hp-bar')); E.fc = document.createElement('span'); E.fc.className = 'nh-fc'; E.fc.innerHTML = '<i></i><b></b>'; E.fcN = E.fc.lastChild;
    // the compass's scale: one drawing, moved
    const cs = $('compass-strip'); cs.textContent = '';
    E.scale = mk('nh-scale', cs); E.scale.innerHTML = scaleSvg();
    E.marks = mk('nh-marks', cs);
    { const rm = UI.el.runMeta; rm.innerHTML = '<p>時間<b></b></p><p>撃破<b></b></p><p>与ダメージ<b></b></p><span></span>'; rm._b = [...rm.querySelectorAll('b')]; rm._rt = rm.lastChild; rm._rk = null; }
    E.tip = mk('nh-tip', hud); hud.addEventListener('mouseover', tipOn); hud.addEventListener('mouseout', tipOff);
    UI.buildAbilityRow();
    H.calmAt = performance.now() + 4000;
  }

  // ---------------- the skills ----------------
  // (a tile's picture: its drawing in one colour, bone; the element's mark stays as it is)
  UI.setIc = (el, v) => {
    const ic = el._ic || (el._ic = el.querySelector('.ic')); v = String(v); if (ic._v === v) return;
    ic._v = v; if (v === '·') { ic.textContent = ''; return; }
    ic.innerHTML = N.icon(v, 'm');
  };
  UI.putIc = (el, v) => { el.innerHTML = N.icon(v, 'm'); };
  UI.cdText = (s) => String(Math.ceil(s)); // (ui.js setCd: whole seconds)
  const row0 = UI.buildAbilityRow;
  UI.buildAbilityRow = function () {
    row0.apply(this, arguments); if (!E) return;
    for (const el of UI.abEls.concat(UI.pileEl)) { el._cg = mk('nh-cg', el); el._cgk = ''; }
    // under the lines: the flask and the lanterns at the left, the throwables and the things to use at the right
    E.fl = document.createElement('span'); E.fl.className = 'nh-fl'; UI.flEl.querySelector('.key').after(E.fl);
    E.ul.querySelectorAll('.flask').forEach((x) => x !== UI.flEl && x.remove()); E.ul.prepend(UI.flEl); E.ur.replaceChildren(UI.gnEl, ...UI.itEls);
  };
  // how often a skill can be used: the line at its foot cut in as many, the one coming back filling (written in steps of a fiftieth)
  function charges() {
    const p = P(), cap = G.Lobby && G.Lobby.cdCap ? G.Lobby.cdCap : (m) => m;
    for (let i = 0; i < p.skills.length; i++) {
      const sk = p.skills[i], el = UI.abEls[i]; if (!el || !el._cg) continue;
      const again = sk && G.SkillCast ? G.SkillCast.left(sk) : null, of = again ? again.of : sk && sk.maxCharges > 1 ? sk.maxCharges : 0, n = again ? again.n : of ? sk.charges : 0;
      const k = !again && of && n < of ? Math.round((1 - sk.cd / Math.max(0.01, cap(sk.maxCd))) * 50) : 0, key = of ? of + ':' + n : '';
      if (el._cgk !== key) { el._cgk = key; cls(el, 'nh-ch', !!of); el._cg.innerHTML = of ? Array.from({ length: of }, (_, j) => `<s${j < n ? ' class="on"' : ''}>${j === n ? '<u></u>' : ''}</s>`).join('') : ''; el._cgu = el._cg.querySelector('u'); }
      if (el._cgu) fill(el._cgu, k / 50);
      cls(el, 'nh-again', !!again);
      if (el._nhe !== el._elT) { el._nhe = el._elT; cls(el, 'nh-el', !!el._elT); if (el._elT) sty(el, '--ec', G.Elem.BY[el._elT].col); } // (one that leaves an element: its picture in that colour)
    }
  }

  // Alt held, the pointer over a skill: its name, its level, its wait, what it does
  function tipOn(e) {
    const el = e.target.closest && e.target.closest('#ability-row .ab'); if (!el || !G.input.free) return; const i = UI.abEls.indexOf(el), sk = P().skills[i], d = sk && sk.def;
    const nm = d ? d.name : el === UI.pileEl ? 'パイルドライバー' : el === UI.grEl ? 'グラップル' : el === UI.dsEl ? '急加速' : '空き枠'; let ds = d ? d.desc : '';
    let live = ''; if (d) { try { live = G.StatusUI.skillFacts(sk).desc; } catch (e) { live = ''; } } // (its numbers as they stand now: level, boons, stats)
    htm(E.tip, `<div class="tp-h"><b>${esc(nm)}</b>${d ? `<small>Lv${(sk.lv || 0) + 1}</small><em>クールタイム ${Math.round(sk.maxCd)}秒${G.abilities.SELF[sk.id] ? '（効果終了後）' : ''}</em>` : ''}</div>${live || ds ? `<p>${live || U.hpText(ds)}</p>` : ''}`);
    const r = el.getBoundingClientRect(); E.tip.style.left = r.left + r.width / 2 + 'px'; cls(E.tip, 'on', true);
  }
  function tipOff(e) { if (E.tip && !(e.relatedTarget && e.relatedTarget.closest && e.relatedTarget.closest('#ability-row .ab'))) cls(E.tip, 'on', false); }

  // ---------------- the weapon ----------------
  // Its shape from the side, in bone: the still picture the bag draws of it (bodyview.js), its colours taken out, kept as a picture. Made
  // once for each weapon as it is fitted out, a little each frame while the game goes on; its drawing stands in for it until then
  const SIL = new Map(); let silQ = [], silGo = 0;
  const attKey = (w) => (w && w.atts ? Object.values(w.atts).filter(Boolean).join('.') : '');
  function sil(w, melee) {
    const d = w && w.def; if (!d) return '';
    const key = d.id + '|' + attKey(w), have = SIL.get(key);
    if (have) return `<img class="nh-si${melee ? ' ml' : ''}" src="${have}" alt="">`;
    if (have === undefined && G.BodyView && G.BodyView.gunHTML && d.id !== (G.BARE_MELEE || 'fists')) {
      SIL.set(key, null); const s = Math.min(2, window.devicePixelRatio || 1);
      const h = G.BodyView.gunHTML(melee ? { kind: 'melee', id: d.id, rar: d.rarity, view: 'side', w: 260 / s, h: 260 / s, ax: 0.5, ay: 0.5, turn: -34 } : { kind: 'gun', id: d.id, atts: w.atts, rar: d.rarity, view: 'side', w: 300 / s, h: 110 / s, ax: 0, ay: 0.5 });
      if (h) { const b = document.createElement('div'); b.innerHTML = h; silQ.push({ key, b, cv: b.firstChild, ml: melee, t: performance.now() }); }
    }
    return `<i class="nh-si ic">${N.icon(d.icon, 'b')}</i>`;
  }
  H.sil = (w) => sil(w, false); // (dualhud.js: the left hand's)
  // (a blade's picture without the empty room round it: it is as long as its place, whichever way it lies)
  function trim(c) {
    const W = c.width, H = c.height, d = c.getContext('2d').getImageData(0, 0, W, H).data; let l = W, r = -1, t = H, b = -1;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (d[(y * W + x) * 4 + 3] > 24) { if (x < l) l = x; if (x > r) r = x; if (y < t) t = y; if (y > b) b = y; }
    if (r < l) return c; const o = document.createElement('canvas'); o.width = r - l + 1; o.height = b - t + 1; o.getContext('2d').drawImage(c, -l, -t); return o;
  }
  // (asked again until each is drawn: looked at five times a second, and only while one is waited for)
  function silTick(now) {
    if (!silQ.length) return; let got = false;
    for (const q of silQ) {
      G.BodyView.fill(q.b); if (!q.cv._bv || q.cv._bv !== q.cv.dataset.bv) { if (now - q.t > 30000) q.off = true; continue; }
      q.off = true; const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = q.cv.width; c.height = q.cv.height;
      g.drawImage(q.cv, 0, 0); g.globalCompositeOperation = 'source-in'; g.fillStyle = '#F4EFE4'; g.fillRect(0, 0, c.width, c.height);
      SIL.set(q.key, (q.ml ? trim(c) : c).toDataURL()); got = true;
    }
    silQ = silQ.filter((q) => !q.off); if (got) UI.refreshWeapon();
  }
  UI.refreshWeapon = function () {
    const p = P(), e = UI.el, w = p.weapon, m = p.melee, md = m && m.def;
    const H = G.weapons.standIn(); cls(E && E.hud, 'nh-stand', !!H); cls(E && E.hud, 'nh-nocount', !!H && !(H.n && H.n() != null && H.max && H.max() !== ''));
    if (H) { cls(E && E.hud, 'nh-broke', false); // (an ability's own arm, weapons.js W.standIn: it, and where the rest of the weapons stand what else it does)
      UI.put(e.wName, `<b class="nh-nm">${H.name()}</b>`); if (E) UI.put(E.sil, H.art ? H.art() : `<i class="nh-si ic">${N.icon(H.icon(), 'b')}</i>`);
      UI.put(e.wSlots, H.slots || ''); return;
    }
    if (!w && !(p.meleeMode && md)) return;
    const cur = p.meleeMode && md ? m : w, d = cur.def, inHand = p.meleeMode && md;
    // (broken: said beside its name, its shape and its line red, here and where it is carried: durability.js)
    const brk = G.weapons.broken(cur); cls(E && E.hud, 'nh-broke', brk);
    UI.put(e.wName, `<b class="nh-nm" style="--rc:${RAR(d.rarity)}">${esc(d.name)}</b>${G.Elem.badge(cur, 'in')}${brk ? '<em class="nh-brk">破損</em>' : ''}`);
    htm(e.wAtts, ''); if (E) UI.put(E.sil, sil(cur, inHand));
    // the others carried, in the order of their keys (js/weapons.js order): shape and key; a slot with nothing in it, its key and a gap
    const o = G.weapons.order(), key = (n) => (n ? esc(G.input.tagName('w' + n)) : 'ホイール');
    let s = '', free = Math.max(0, p.stats.weaponSlots - p.weapons.length);
    const slot = (n, h, act, g, bk) => { s += `<div class="wslot${act ? ' active' : ''}${bk ? ' brk' : ''}"${n ? ` data-w="${n}"` : ''}${g >= 0 ? ` data-g="${g}"` : ''}><b>${key(n)}</b>${h}</div>`; };
    const none = '<span class="nh-none">空き</span>';
    o.forEach((t, i) => {
      if (!t) { if (free > 0) { free--; slot(i < 3 ? i + 1 : 0, none, false); } return; }
      const ml = t === 'm', x = ml ? m : t, xd = ml ? md : t.def; if (!xd) { slot(i < 3 ? i + 1 : 0, '', false, -1); return; }
      slot(i < 3 ? i + 1 : 0, `${sil(x, ml)}<span class="wn">${esc(xd.name)}</span>${G.Elem.badge(x, 'in')}${G.weapons.broken(x) ? '<em class="nh-brk">破損</em>' : ''}`, ml ? p.meleeMode : !p.meleeMode && t === w, ml ? -1 : p.weapons.indexOf(t), G.weapons.broken(x));
    });
    for (; free > 0; free--) slot(0, none, false);
    UI.put(e.wSlots, s); G.Dur.hud();
  };
  // while the gun in hand is being reloaded, and only then: how far it is. One loaded round by round has a cut at each (weapons.js shellsIn).
  // Cut short, the line is gone at once; done, the figure is lit a moment
  let rlW = null, rlM = 0, rlD = 0, stood = null;
  function rounds() {
    const p = P(), w = p.weapon, H = G.weapons.standIn(), ride = !!H, ml = (!!p.meleeMode || !w) && !ride, on = !ml && !ride && !!w.reloading && w.reloadDur > 0;
    if (stood !== (H && H.id)) { stood = H && H.id; UI.refreshWeapon(); }
    cls(E.hud, 'nh-melee', ml); cls(E.rl, 'on', on);
    if (on) {
      if (rlW !== w || rlD !== w.reloadDur) { rlW = w; rlD = w.reloadDur; const n = w.reloadPer > 0 && w.reloadMiss > 1 ? w.reloadMiss : 0; sty(E.rl, '--sw', n ? (w.reloadPer * n / w.reloadDur * 100).toFixed(2) + '%' : '0'); if (n) sty(E.rl, '--st', (100 / n).toFixed(3) + '%'); }
      fill(E.rlS, 1 - w.reloadT / w.reloadDur); rlM = 1 - w.reloadT / w.reloadDur;
    } else if (rlW) { const done = rlW === w && !ml && rlM > 0.9; rlW = null; if (done) UI.el.ammoMag.animate([{ transform: 'scale(1.16)', color: '#FFDA98' }, { transform: 'none' }], { duration: 260, easing: 'ease-out' }); }
  }

  // ---------------- the health's line ----------------
  // An ailment colours it: the gravest of those on you, a second one as a strip under it. First what holds you fast, then what eats the
  // health, then what hinders (pstatus.js PS.DEFS, and what a reaction leaves: element.js). With none it is white; little left, red
  const AILS = [['elfz', (p) => p.elFrozen], ['burn', (p) => p.st.burn], ['poison', (p) => p.st.poison], ['ellk', (p) => p.elLeak], ['shock', (p) => p.st.shock], ['slow', (p) => p.st.slow], ['elbr', (p) => p.elBrittle], ['shellSlow', (p) => p.st.shellSlow]];
  function ailment(p) {
    let a = '', b = ''; if (p.st && !p.dead) for (const [id, f] of AILS) if (f(p) > 0) { if (!a) a = id; else { b = id; break; } }
    const k = a + b; if (E._ail === k) return; E._ail = k;
    if (a) sty(E.hpw, '--ail', 'var(--ai-' + a + ')'); if (b) sty(E.hpw, '--ail2', 'var(--ai-' + b + ')'); cls(E.hpw, 'nh-ail', !!a); cls(E.hpw, 'nh-ail2', !!b);
  }
  // Health on its way back, from whatever gives it over a time (pstatus.js: the flask, the kit, the draughts, one in the hands not yet
  // taken; the skills and ultimates that heal while they last): the figure it is going to, beside the one that is now
  let fcV = 0, rmK = 0;
  // (the figures of the health's row together: with many digits all of them are drawn smaller, so that the row stays as wide as its line)
  const dig = (v) => { const n = UI.hpN(v); return n < 1000 ? 3 : n < 10000 ? 4 : n < 100000 ? 5 : String(n).length; };
  function room(p, to, mx) {
    const os = p.os || 0, c = dig(p.hp), f = to ? dig(to) : 0, m = dig(mx), o = os > 0.5 ? dig(os) + 1 : 0, k = c * 1000 + f * 100 + m * 10 + o; if (k === rmK) return; rmK = k;
    const rest = 22 + (f ? 43 : 0) + (o ? 37 : 0); sty(UI.el.hpText, '--hpz', Math.min(1, (372 - rest) / (30.6 * c + 18.6 * f + 10.8 * m + 12.8 * o)).toFixed(3));
  }
  function coming(p) {
    const mx = p.stats.maxHp, hp = Math.max(0, p.hp); let to = (G.PStatus && G.PStatus.healTo) || 0;
    if (!p.dead) { let t = 0; for (const [id, x] of p.temps) if (x.t > 0 && x.mods && x.mods.hpRegen > 0 && !id.startsWith('regen_')) t += x.t * x.mods.hpRegen; if (t > 0) to = Math.min(mx, Math.max(hp, to) + t * Math.max(0, 1 + (p.stats.healMul || 0))); }
    const on = !p.dead && to > hp + 0.5; cls(E.hpw, 'nh-heal', on); room(p, on ? to : 0, mx); if (!on) { fcV = 0; return; }
    if (Math.abs(to - fcV) >= 1 || to >= mx) fcV = to;
    txt(E.fcN, UI.hpN(fcV));
  }
  // little left: the line and the figure beat with the heart that is heard (UI.beatAt)
  let beatAt = 0;
  function beat(p, hk) {
    if (UI.beatAt === beatAt) return; beatAt = UI.beatAt; if (hk > 0.3 || p.dead || !E.beat.animate) return;
    E.beat.animate([{ opacity: 0.95 }, { opacity: 0 }], { duration: 520, easing: 'ease-out' }); const n = UI.el.hpText._n; if (n) n.cur.animate([{ transform: 'scale(1.09)' }, { transform: 'none' }], { duration: 420, easing: 'ease-out' });
  }

  // ---------------- what lasts a while ----------------
  // (P.temps: { t, max, icon, label }; the ailments are js/pstatus.js's own, beside them in the same row)
  const fxEls = new Map();
  function effects() {
    const p = P(), seen = new Set();
    const put = (key, icon, left, k, word, c) => {
      let el = fxEls.get(key); seen.add(key);
      if (!el) { el = mk('nh-ef', E.fx); el.innerHTML = '<i></i><span></span><b></b><u><s></s></u>'; [el._i, el._w, el._n, el._u] = el.children; el._s = el._u.firstChild; fxEls.set(key, el); }
      if (el._v !== icon) { el._v = icon; el._i.innerHTML = N.icon(icon, 'm'); }
      txt(el._w, word || ''); txt(el._n, left); cls(el, 'set', c === 'set'); cls(el, 'full', c === 'set' && k >= 1);
      fill(el._s, k); cls(el, 'low', c !== 'set' && k < 0.2);
    };
    for (const [id, t] of p.temps) if (t.t < 999 && !id.startsWith('regen_')) put(id, t.icon, t.aura ? '' : String(Math.ceil(t.t)), t.aura ? 1 : t.t / Math.max(0.1, t.max || t.t), G.input.free ? t.label : '');
    // (four pieces of one material: what they have gathered - js/armorset.js)
    const as = G.ArmorSet && G.ArmorSet.hud(); if (as) { const q = as.match(/>([^<]*)<span>([^<]*)</); if (q) put('_set', q[1], q[2], / full"/.test(as) ? 1 : 0, '', 'set'); }
    for (const [k, el] of fxEls) if (!seen.has(k)) { fxEls.delete(k); el.remove(); }
  }

  // ---------------- the way and the task ----------------
  const KIND = { combat: '⚔️', elite: '💀', cursed: '☠️', vault: '🗝️', trial: '🎯', shop: '🛒', boss: '👑', event: '❓', shrine: '⛩️', forge: '⚒️', alchemy: '⚗️', casino: '🎰', bank: '🏦', auction: '🔨', merc: '🗡️', offering: '🕯️', dojo: '🤺', arsenal: '🗃️' };
  const kindIcon = (k) => (G.Areas.TYPES[k] && G.Areas.TYPES[k].icon) || KIND[k] || '';
  // the seven of one stretch (R.CYCLE): gone, here, to come, the merchant's hall there always is before the guardian, the guardian.
  // pics: with what each one was
  H.road = function (from, pics) {
    const R = G.Run, n = GM().area || 1, r = GM().route || []; let s = '';
    for (let a = from; a < from + R.CYCLE && a <= R.areas(); a++) {
      const gd = R.isBoss(a), c = (a < n ? 'dn' : a === n ? 'on' : '') + (gd ? ' gd' : R.isPrep(a) ? ' shp' : ''), k = gd ? 'boss' : a <= n ? r[a - 1] : R.isPrep(a) ? 'shop' : '';
      s += `<i class="${c}" data-n="${a}">${pics && k ? N.icon(kindIcon(k), 'm') : ''}</i>`;
    }
    return s;
  };
  UI.setArea = function (title, sub) {
    const g = GM(), R = G.Run, e = UI.el, n = g.area || 1, hall = !g.run || !/^AREA/.test(String(title));
    H.area = { title: String(title), hall, at: performance.now() }; if (E) cls(E.hud, 'nh-hall', hall);
    if (hall) { htm(E.ar, `<b class="nh-place">${esc(String(title))}</b>`); e.areaTitle.textContent = String(title); htm(e.areaSub, ''); if (E.rb) E.rb.textContent = ''; return; }
    const from = Math.floor((n - 1) / R.CYCLE) * R.CYCLE + 1, gd = Math.min(R.areas(), from + R.CYCLE - 1), left = gd - n;
    htm(E.ar, `<span class="nh-no">エリア<b>${n}</b><small>/ ${R.areas()}</small></span><span class="nh-rd">${H.road(from)}</span><span class="nh-to">${left > 0 ? `あと<b>${left}</b>` : ''}</span>`);
    // (the words of it, for Alt held: the difficulty, the kind of area, the field, its sky)
    const lk = R.look(), bits = String(sub || '').split(' — '), kind = bare(bits[0] || ''), rest = (bits.slice(1).join(' — ') || '').split(' · ');
    Object.assign(H.area, { field: rest[0] || '', kind, icon: (EMO.exec(bits[0] || '') || ['', ''])[1] });
    e.areaTitle.innerHTML = `AREA ${n}<small class="ar-of"> / ${R.areas()}</small> <span class="ar-diff" style="--dc:${lk.col}">${lk.label}</span>`;
    UI.put(e.areaSub, `<b>${esc(rest[0] || '')}</b><span class="nh-no">エリア<b>${n}</b><small>/ ${R.areas()}</small></span><span>${esc(kind)}</span><span class="nh-df" style="--dc:${lk.col}">${lk.label}</span>${rest.length > 2 ? `<span>${esc(bare(rest[rest.length - 1]))}</span>` : ''}`);
    if (!E.rb) { E.rb = $('route-bar') || document.createElement('div'); E.rb.id = 'route-bar'; }
    if (E.rb.parentNode !== e.areaSub.parentNode) e.areaSub.after(E.rb);
    let s = ''; for (let a = 1; a <= R.areas(); a += R.CYCLE) s += `<div class="nh-rl${from === a ? ' on' : ''}"><span>${a <= n || R.field(a) ? esc(R.FIELD_NAME[R.field(a)] || '') : ''}</span><p class="nh-r7">${H.road(a, true)}</p></div>`;
    UI.put(E.rb, s);
  };
  // the task's words into what to do and its figure: '全ての敵を倒せ — 撃破 <b>3/12</b>', '生き延びろ — 残り <b>23</b>秒'
  function task(t) {
    t = String(t).replace(/^[★\s]+/, ''); const m = /^([^<]*?)(?:\s*—\s*|\s+)(?:撃破\s*|残り\s*)?<b>([^<]*)<\/b>(秒?)$/.exec(t); if (!m) return [t, ''];
    const q = m[2].split('/'); return [m[1], `<b>${q[0]}</b>${m[3] ? `<small>${m[3]}</small>` : q[1] ? `<small>/ ${q[1]}</small>` : ''}`];
  }
  // the big clock in the middle, while it counts this very task: what to do, the figure and the line are there, so the panel keeps the rest
  const CLOCKS = { survive: 'surv-clock', defense: 'a2-hud', feast: 'a2-hud', trial: 'trial-clock' };
  const clocked = (o) => { const id = CLOCKS[o.kind], c = id && document.getElementById(id); return !!c && (id === 'trial-clock' || c.classList.contains('on')); };
  const OB = ['head', 'bar', 'sub', 'chest', 'anom', 'en'];
  UI.updateObjective = function () {
    const o = GM().objective, el = UI.el.objective; if (!el) return;
    if (!o) { if (el.style.display !== 'none') el.style.display = 'none'; return; }
    if (el.style.display === 'none') el.style.display = '';
    if (!el._nh) { el.innerHTML = OB.map((k) => `<div class="ob-s ob-${k}"></div>`).join(''); el._nh = {}; for (const k of OB) el._nh[k] = el.querySelector('.ob-' + k); }
    const p = el._nh, put = (k, h) => { const x = p[k]; if (x._h !== h) { x._h = h; UI.put(x, h); } };
    cls(el, 'done', !!o.done);
    const [t, n] = task(o.text());
    const ck = clocked(o);
    put('head', ck ? '' : `<span class="ob-t">${t}</span>${n ? `<span class="ob-n">${n}</span>` : ''}`);
    let bar = '';
    if (ck) bar = '';
    else if (o.done && (o.progress || o.segs)) bar = '<s style="flex:1"><u style="width:100%"></u></s>';
    else if (o.segs) { const sg = o.segs(), tot = sg.reduce((s, x) => s + x.w, 0) || 1; bar = sg.map((x) => `<s class="ob-seg${x.cur ? ' cur' : ''}${x.k >= 1 ? ' full' : ''}" style="flex:${(x.w / tot).toFixed(3)}"><u style="width:${Math.round(U.clamp(x.k, 0, 1) * 100)}%"></u>${x.ticks && x.k < 1 && x.lock ? `<em style="left:${Math.round(x.lock * 100)}%"></em>` : ''}</s>`).join(''); }
    else if (o.progress) bar = `<s style="flex:1"><u style="width:${Math.round(U.clamp(o.progress(), 0, 1) * 100)}%"></u></s>`;
    put('bar', bar);
    // (the waves are the cuts of the line: their words are left out where it has them, and stand on a line of their own where it has not;
    // the seconds the big clock shows are left out too)
    let wv = ''; const wave = (m, a, b) => { if (!o.segs || ck) wv = `<p class="ob-wv">第<b>${a}</b>波<small>/ ${b}</small></p>`; return ''; };
    const sub = o.done ? (o.kind ? '目標達成' : '') : o.sub ? String(o.sub()).replace(/<span class="wv">第(\d+)波\/(\d+)<\/span>\s*/, wave).replace(ck ? /^残り <b>\d+<\/b>秒・/ : /^$/, '').replace(/・(全滅させると次の波|最後の波)/, '') : '';
    put('sub', wv + bare(sub).replace(/^★\s*/, ''));
    const chs = G.world ? G.world.interactables.filter((it) => it.type === 'chest') : [], left = chs.filter((it) => !it.opened).length;
    put('chest', !chs.length ? '' : chs.length <= 8 ? `<span class="ob-chs" title="残りの宝箱">${chs.map((it, i) => `<i class="${i >= left ? 'op' : ''}">${N.icon('📦', 'm')}</i>`).join('')}</span>` : `<span class="ob-chs" title="残りの宝箱"><i>${N.icon('📦', 'm')}</i><b>${left}</b><small>/ ${chs.length}</small></span>`);
    const an = G.Depth && G.Depth.anomText(); put('anom', an ? `<i>${N.icon('⚠️', 'm')}</i>${an}` : '');
    put('en', enrage());
  };
  // the frenzy's clock: how long until the foes grow frantic; once they have, its step in red with the line to the next
  function enrage() {
    const E0 = GM().enrage; if (!E0 || !E0.on || !E0.grace) return '';
    if (!(E0.lv > 0)) return `<span class="en-g">激化まで<b>${UI.clock(E0.grace - E0.t)}</b></span>`;
    const into = (E0.t - E0.grace) % E0.step, k = E0.lv >= 10 ? 1 : into / E0.step;
    return `<span class="en-g hot">激化<b>Lv${E0.lv}</b><small>被ダメージ+${E0.lv * 15}%　敵の動き+${E0.lv * 3}%</small></span><p class="en-l"><u style="width:${Math.round(k * 100)}%"></u></p>`;
  }

  // ---------------- the compass ----------------
  // Three design pixels to a degree, 480 across. The scale is one drawing from -260 to 260 degrees, moved; the marks are kept from pass to pass
  const PPD = 3, HALF = 240;
  function scaleSvg() {
    let s = ''; const W = 520 * PPD, NM = { 0: 'N', 90: 'E', 180: 'S', 270: 'W' };
    for (let a = -255; a <= 255; a += 15) { const x = (a + 260) * PPD, d = ((a % 360) + 360) % 360; s += NM[d] ? `<text x="${x}" y="15" text-anchor="middle">${NM[d]}</text>` : `<path d="M${x - 0.5} ${d % 45 ? 17 : 12}h1v${d % 45 ? 6 : 11}h-1z"/>`; }
    return `<svg viewBox="0 0 ${W} 24" preserveAspectRatio="none">${s}</svg>`;
  }
  const pool = []; let pn = 0, cAt = 0;
  const mark = (a, c, ic) => {
    const x = a / Math.PI * 180 * PPD; if (Math.abs(x) > HALF) return;
    let s = pool[pn]; if (!s) s = pool[pn] = mk('', E.marks, 'i');
    if (s._c !== c) { s._c = c; s.className = c; } if (s._i !== ic) { s._i = ic; s.innerHTML = ic ? N.icon(ic, 'm') : ''; }
    sty(s, '--x', x.toFixed(1)); if (s._off) { s._off = false; s.style.display = ''; } pn++;
  };
  UI.updateCompass = function () {
    const now = performance.now(); if (now - cAt < 33 || !E) return; cAt = now;
    const p = P(), w = G.world, yaw = -p.yaw, wr = U.wrapAngle, at = (x, z) => wr(Math.atan2(x - p.pos.x, -(z - p.pos.z)) - yaw);
    sty(E.scale, '--x', (-wr(yaw) / Math.PI * 180 * PPD).toFixed(1));
    pn = 0;
    if (w) {
      if (w.exits) for (const ex of w.exits) if (ex.open && ex.type) mark(at(ex.x, ex.z), 'mark gate', kindIcon(ex.type));
      for (const it of w.interactables) if (it.type === 'chest' && !it.opened) mark(at(it.pos.x, it.pos.z), 'mark chest', '📦');
      if (G.Shrine && G.Shrine.compass) for (const [x, z, ic] of G.Shrine.compass()) mark(at(x, z), 'mark', ic);
      if (G.Arena2) for (const [x, z, ic] of G.Arena2.compass()) mark(at(x, z), 'mark', ic);
    }
    let n = 0;
    for (const e of G.enemies.list) { if (!e.alive || e.noBar || (e.boss && !e.showBar) || n > 40) continue; n++; mark(at(e.pos.x, e.pos.z), e.hunt ? 'enemy crown' : e.elite ? 'enemy elite' : 'enemy', ''); }
    for (let i = pn; i < pool.length; i++) if (!pool[i]._off) { pool[i]._off = true; pool[i].style.display = 'none'; }
  };

  // ---------------- quiet ----------------
  // Nothing to fight and nothing used for two seconds: the body, the skills and the weapon are drawn a little weaker. Nothing goes away
  const was = { hp: 0, os: 0, mag: -1, w: null, cd: [], gr: 0 };
  function stir(now, slow) {
    const p = P(), w = p.weapon; let hot = false;
    if (p.hp < was.hp - 0.4 || p.os < was.os - 0.4) hot = true; was.hp = p.hp; was.os = p.os;
    if (w && (w.mag !== was.mag || w.reloading) || (p.meleeMode ? 'm' : w) !== was.w) hot = true; was.mag = w ? w.mag : -1; was.w = p.meleeMode ? 'm' : w;
    for (let i = 0; i < p.skills.length; i++) { const c = p.skills[i] ? p.skills[i].cd : 0; if (c > (was.cd[i] || 0) + 0.05) hot = true; was.cd[i] = c; }
    if ((p.grappleCd || 0) > was.gr + 0.05) hot = true; was.gr = p.grappleCd || 0;
    if (!hot && slow) {
      hot = p.dead || p.hp < p.stats.maxHp * 0.5 || !!(G.input && G.input.free) || !!UI._iw || document.body.classList.contains('boss-on') || GM().state !== 'playing';
      if (!hot) for (const e of G.enemies.list) if (e.alive && e.aware && !e.ally && Math.abs(e.pos.x - p.pos.x) < 45 && Math.abs(e.pos.z - p.pos.z) < 45) { hot = true; break; }
    }
    if (hot) H.calmAt = now + 2000;
    cls(E.hud, 'nh-calm', now > H.calmAt);
  }
  H.wake = (ms) => { H.calmAt = Math.max(H.calmAt || 0, performance.now() + (ms || 2000)); };

  // the kit's corner of the flask: its picture in the letters' colour. A worn piece near its end or broken: the piece's own picture
  const VIG = ['st-vig', 'buff-vig', 'invis-vig', 'mood-vig'];
  function kit() { const k = UI.flEl._kc, i = k && k.firstChild; if (!i || !k._ic || (k._nh === k._ic && i.firstChild === k._sv)) return; i.innerHTML = N.icon('item:' + k._ic, 'm'); k._nh = k._ic; k._sv = i.firstChild; }
  // the flask: as many parts of what is in the glass as it can be drunk, those left green, and the figure. (Drawn again only for another
  // number of parts: a draught gone changes the parts' marks and the figure)
  function flask() {
    const F = G.Flask, f = E.fl; if (!F || !f) return; const n = F.count(), mx = Math.max(1, F.max());
    if (f._mx !== mx) {
      f._mx = mx; f._n = -1; const h = 29 / mx, g = mx > 4 ? 1.2 : 2, y = (i) => (i < mx - 1 ? g : 0);
      f.innerHTML = '<svg viewBox="0 0 40 52"><defs><clipPath id="nh-flc"><path d="M7 29Q7 24 12 21.500L28 21.500Q33 24 33 29V45Q33 47.500 30.500 47.500H9.500Q7 47.500 7 45Z"/></clipPath></defs><path class="fl-b" d="M15 8V15Q15 17.500 11 19.500Q3.500 23 3.500 30V45.500Q3.500 50.500 8.500 50.500H31.500Q36.500 50.500 36.500 45.500V30Q36.500 23 29 19.500Q25 17.500 25 15V8Z"/><g clip-path="url(#nh-flc)">'
        + Array.from({ length: mx }, (_, i) => `<rect class="fl-s" x="3" y="${(48.5 - h * (i + 1) + y(i)).toFixed(2)}" width="34" height="${(h - y(i)).toFixed(2)}"/>`).join('') + `</g><rect class="fl-c" x="12.500" y="2" width="15" height="6" rx="1.500"/></svg><b></b><small>/${mx}</small>`;
      f._s = [...f.querySelectorAll('.fl-s')]; f._b = f.querySelector('b');
    }
    if (f._n !== n) { f._n = n; f._s.forEach((r, i) => { r.classList.toggle('on', i < n); r.classList.toggle('last', i === n - 1); }); f._b.textContent = n; }
  }
  function armour() {
    const a = $('arm-hud'); if (!a) return;
    for (const c of a.children) if (!c._nh) { c._nh = true; const s = G.ARMOR_SLOTS.find((x) => x.name === c.firstChild.textContent); if (s) c.insertAdjacentHTML('afterbegin', `<span class="nh-ai">${N.icon(s.icon, 'm')}</span>`); }
  }

  // ================ what comes up over the view ================
  const EMO = /^\s*([\p{Extended_Pictographic}⚠✦★][\u{1F3FB}-\u{1F3FF}\uFE0F\u200D\p{Extended_Pictographic}]*)\s*/u;
  // a line that begins with an emoji: its drawing and the words
  const lead = (s) => { s = String(s == null ? '' : s); const m = EMO.exec(s); if (!m) return ['', s]; const ic = N.icon(m[1].replace(/\uFE0F/g, ''), 'm') || N.icon(m[1], 'm') || ''; return [/<svg/.test(ic) ? ic : '', bare(s)]; };
  const plain = (h) => String(h || '').replace(/<[^>]*>/g, '').replace(/^[\s—-]+|[\s—-]+$/g, '').trim();

  // (a piece of armour that went on by itself stands on the right already, with what it took the place of: not said twice)
  const SWAP = /^🛡 (?:.+ → )?(.+?)(?:（[^（）]*）| を装備した)?$/u;
  UI.toast = function (text, c) {
    const w = SWAP.exec(text);
    if (w) { setTimeout(() => { const h = $('item-cards'); if (!h || !h.textContent.includes(w[1])) toast(text, c); }, 80); return; }
    toast(text, c);
  };
  function toast(text, c) {
    const d = mk('toast ' + (c || ''), UI.el.toasts), [ic, t] = lead(text);
    if (ic) mk('nh-ti', d, 'span').innerHTML = ic; d.appendChild(document.createTextNode(t));
    while (UI.el.toasts.children.length > 2) UI.el.toasts.firstChild.remove();
    setTimeout(() => d.remove(), 3100);
  }
  const feed0 = UI.feed; UI.feed = function (text, c) { return feed0.call(this, bare(text), c); };

  // ---------------- a guardian's bar ----------------
  // Where each one's fight changes, as shares of its health: a field's own guardian says it (b.gates, bosses.js), the old ones carry theirs (S.phases)
  H.cuts = function (b) {
    if (!b || !b.def) return []; if (Array.isArray(b.gates) && b.gates.length) return b.gates;
    const ph = b.S && b.S.phases; if (Array.isArray(ph)) { const l = ph.map((x) => x && x.at).filter((x) => x > 0 && x < 1); if (l.length) return l; }
    return [0.5];
  };
  // (held at one while its phase changes, nothing harms it - b.gated: the line loses its red, and the cut it stands at carries a small mark)
  function cut(bar, b, k) {
    const cs = b && !b.dead ? H.cuts(b) : [], held = !!(cs.length && b.gates && b.gated && b.gated());
    const at = held ? cs.reduce((n, c, i) => (Math.abs(c - k) < Math.abs(cs[n] - k) ? i : n), 0) : -1, key = cs.join() + '|' + cs.map((c, i) => (i === at ? 2 : k < c ? 1 : 0)).join('');
    cls(bar, 'nh-held', held);
    if (bar._ck === key) return; bar._ck = key; for (const x of [...bar.querySelectorAll('.nh-cut')]) x.remove();
    cs.forEach((c, i) => { const s = mk('nh-cut' + (i === at ? ' at' : k < c ? ' gone' : ''), bar, 's'); s.style.left = c * 100 + '%'; });
  }
  // the line of its name: the element it uses at the left, the name, what is on it at the right
  UI.bossNameHTML = function (o, bA) {
    const EL = G.Elem, p0 = bA && bA.parts && bA.parts[0], el = (id, c, t) => !EL.BY[id] ? '' : `<span class="${c}" style="--ec:${EL.BY[id].col}" title="${t}">${N.icon(EL.BY[id].icon, 'm')}</span>`;
    // (onLine: a guardian in two bodies, what is on either)
    const on = bA && bA.onLine ? bA.onLine() : p0 ? [p0] : []; let st = EL ? [...new Set(on.map((p) => EL.auraOf(p)).filter(Boolean))].map((au) => el(au, 'boss-au', '付いている属性')).join('') : '';
    if (p0 && G.combat.defDownOf && G.combat.defDownOf(p0) > 0 && G.enemies.DD_ICON) st += `<span class="boss-dd" title="防御ダウン">${G.enemies.DD_ICON}</span>`;
    if (on.some((p) => p.st && p.st.bane > 0)) st += `<span class="boss-bane" title="強酸：被ダメージ+40%">${N.icon('🥀', 'm')}</span>`;
    return `${bA && bA.elAtk && EL ? el(bA.elAtk, 'boss-el', '扱う属性') : ''}<span class="boss-nm">${esc(o.name)}</span>${st ? `<span class="nh-bst">${st}</span>` : ''}`;
  };
  const wd = (el, k) => sty(el, 'width', (Math.max(0, Math.min(1, k)) * 100).toFixed(1) + '%');
  UI.bossBar = function (o) {
    const e = UI.el, bs = G.bosses;
    if (!o && bs && bs.multiOn && bs.multiOn()) return;
    const bc = document.body.classList;
    if (!o) { e.boss.classList.add('hidden'); e.boss.classList.remove('multi'); bc.remove('boss-on', 'boss-many'); return; }
    if (!bc.contains('boss-on') || e.boss.classList.contains('multi') || e.boss.classList.contains('hidden')) { e.boss.classList.remove('hidden', 'multi'); bc.add('boss-on'); bc.remove('boss-many'); }
    const b = bs && bs.active, bar = E.bb || (E.bb = $('boss-bar')); htm(e.bossName, UI.bossNameHTML(o, b));
    let sp = E.sp;
    if (o.split) {
      if (!sp) { sp = E.sp = document.createElement('div'); sp.id = 'boss-split'; e.boss.insertBefore(sp, $('boss-shield')); }
      if (sp.children.length !== o.split.length) sp.innerHTML = o.split.map((_, i) => `<div class="bs-one ${i ? 'right' : 'left'}"><div class="bs-nm"></div><div class="bs-bar"><div class="bs-trail"></div><div class="bs-fill"></div><span class="bs-st"></span></div></div>`).join('');
      o.split.forEach((q, i) => {
        const el = sp.children[i], k2 = Math.max(0, q.hp) / Math.max(1, q.max), c = `bs-one ${i ? 'right' : 'left'} ${q.col || ''}${q.down ? ' down' : ''}${q.enraged ? ' enraged' : ''}${q.linked ? ' linked' : ''}`;
        if (el.className !== c) el.className = c;
        const [nm, bx] = el.children, [tr, fl, s] = bx.children; txt(nm, q.name); wd(fl, k2); wd(tr, k2);
        txt(s, q.down ? `膝をついた　復活まで${Math.ceil(q.down)}秒` : '');
      });
    }
    if (sp) sty(sp, 'display', o.split ? '' : 'none'); sty(bar, 'display', o.split ? 'none' : ''); sty(e.bossName, 'display', o.split ? 'none' : '');
    const k = Math.max(0, o.hp) / o.max; wd(e.bossFill, k); wd(e.bossTrail, k); if (!o.split) cut(bar, b, k);
    sty(e.bossShield, 'display', o.maxShield ? '' : 'none'); if (o.maxShield) wd(e.bossShieldFill, o.shield / o.maxShield);
    txt(e.bossPhase, words(o.phase));
  };
  // (its words of the moment, without the drawings between them)
  const wordsC = new Map(); const words = (s) => { if (!s) return ''; let v = wordsC.get(s); if (v === undefined) { if (wordsC.size > 200) wordsC.clear(); wordsC.set(s, v = bare(String(s).replace(/[\s　]*[|—][\s　]*/g, '　').replace(/[\p{Extended_Pictographic}\uFE0F]+\s*/gu, '')).trim()); } return v; };
  const bars0 = UI.bossBars;
  UI.bossBars = function (list) {
    // (a hunt's great foes have none here, hunt.js: the rows are still those of the group before them, and may be fewer)
    bars0.apply(this, arguments); const m = UI._bm; if (!m || !list || !list.length || !m._els || m._els.length !== list.length || list.some((b) => b && b.hu)) return;
    list.forEach((b, i) => { const r = m._els[i], o = b._barO || { hp: b.hp, max: b.maxHp }; cut(r.fill.parentNode, b, Math.max(0, o.hp) / Math.max(1, o.max)); const t = words(r.ph.textContent); if (r.ph.textContent !== t) r.ph.textContent = t; });
  };

  // ---------------- the great words ----------------
  // A place entered and a guardian come up: the name down the left side (the field, the kind of room, the guardian), beside it where on
  // the way it is. Cleared, fallen and the like: in the middle. The waves of a task: small
  let evT = 0;
  const LV = ['', 'Ⅰ', 'Ⅱ', 'Ⅲ'];
  const banner0 = UI.banner;
  UI.banner = function (big, sub, boss, hold) {
    const at = UI.bannerUntil; banner0.apply(this, arguments); if (UI.bannerUntil === at || !E) return;
    const b = UI.el.banner, B = plain(big), A = H.area || {}; let S = plain(bare(plain(sub)));
    if (doc.classList.contains('vs-on') && /^\d+ - \d+$/.test(S)) S = ''; // (the count of a duel: the bar right over it has it)
    const bd = guard(B), here = !bd && !boss && performance.now() - (A.at || 0) < 60;
    b.classList.remove('ev', 'lt'); clearTimeout(evT); E.hud.classList.remove('nh-evon');
    if (!bd && !here) {
      b.classList.toggle('lt', /^第\d+波/.test(B)); b.innerHTML = `<div class="bn-big">${esc(B)}</div><div class="bn-line"></div><div class="bn-sub">${esc(S)}</div>`; return;
    }
    A.at = 0; const nm = (bd ? B : /^AREA/.test(B) ? A.field || B : B).replace(/(\S) (?=\S)/g, '$1').replace(/^降下口$/, '降下口');
    b.classList.add('ev'); b.style.setProperty('--fs', `calc(${Math.min(108, Math.floor(640 / (nm.length * 1.04)))}*var(--u))`);
    const g = GM(), R = G.Run, n = g.area || 1, from = Math.floor((n - 1) / R.CYCLE) * R.CYCLE + 1;
    b.innerHTML = `<div class="nh-ev bn-big0">${esc(nm)}</div>` + (bd ? `<div class="nh-en">${esc(bd.title || '')}</div>` : A.hall ? `<div class="nh-ea"><div class="nh-wd">${esc(S)}</div></div>`
      : `<div class="nh-ea"><p>エリア<b>${n}</b><small>/ ${R.areas()}</small>${/^AREA/.test(B) ? `<i>${N.icon(A.icon, 'm')}</i>${esc(A.kind)}` : ''}<em>${esc(R.look().label)}</em></p><div class="nh-r7">${H.road(from, true)}</div><div class="nh-wd"></div></div>`);
    E.hud.classList.add('nh-evon'); evT = setTimeout(() => E.hud.classList.remove('nh-evon'), 2950);
    // (the task is set a line or two after the words come up)
    if (!bd && !A.hall) Promise.resolve().then(() => { const w = b.querySelector('.nh-wd'), o = g.objective; if (w && o) w.textContent = plain(task(o.text())[0]); });
  };
  const guard = (nm) => { const bs = G.bosses || {}, l = (bs.list || []).concat(bs.active || []); for (const b of l) if (b && b.def && b.def.name === nm) return b.def; const d = GM().bossDef; return d && d.name === nm ? d : null; };

  // ---------------- what is near: the key and the word under the crosshair; what has numbers or something told of it, its tag beside it (nuitag.js) ----------------
  UI.showInteract = function (o) {
    const p = UI.el.interact;
    if (!o) { if (UI._ikey !== null || !p.classList.contains('hidden')) p.classList.add('hidden'); UI._ikey = null; return; }
    if (o.stats || o.desc || o.note || o.price !== undefined || o.offer || o.it || o.sk || o.ws || o.ware) return G.NuTag.show(o);
    if (UI._ikey === o.key && !o.force) return;
    UI._ikey = o.key; p.classList.remove('hidden', 'nu', 'nt', 'big'); p.style.marginTop = ''; p.style.setProperty('--rc', o.rc || 'var(--ash)');
    const key = o.action === null ? '' : `<div class="ip-key"><kbd>${esc(G.K('interact'))}</kbd>${o.action || '購入'}</div>`, cat = [String(o.cat || '').replace(/[\p{Extended_Pictographic}\uFE0F]+\s*/gu, '').replace(/ · /g, '　').trim(), o.el ? G.Elem.chip(o.el) : ''].filter(Boolean).join('　');
    const more = cat && cat !== o.action && !o.name.includes(cat) ? `<span class="ip-cat">${cat}</span>` : ''; UI.put(p, `<div class="ip-line"><span class="ip-icon${o.kc ? ' ' + o.kc : ''}">${o.icon}${G.Elem.badge(o.el)}</span><span class="ip-name">${esc(o.name)}</span>${more}</div>${key}`);
  };
  const ring0 = UI.holdRing;
  UI.holdRing = function () { const r = ring0.apply(this, arguments); if (E && UI._hr) cls(E.hud, 'nh-hold', UI._hr.className !== ''); return r; };

  // ---------------- the wheels ----------------
  // (of each part the outer rim alone is drawn as a line; the light in the one pointed at comes in from that rim)
  // (the pictures in them are drawn as the HUD's are, flat and light; but each in its own colours: by these a can is told from a can)
  const inFlat = (d, q) => { for (const e of d.querySelectorAll(q)) { const t = e.textContent; if (!t || e._bn) continue; const h = N.icon(t, 'w'); if (/<svg/.test(h)) { e.innerHTML = h; e._bn = true; } } };
  let wlN = 0;
  function dress(d) {
    inFlat(d, '.iw-it > span');
    const segs = [...d.querySelectorAll('.iw-seg')], n = segs.length, svg = d.querySelector('.iw-svg'); if (!n || !svg) return d; const id = 'nh-wl' + (++wlN % 4) + '-';
    svg.insertAdjacentHTML('afterbegin', '<defs>' + segs.map((_, i) => { const a = -Math.PI / 2 + i * Math.PI * 2 / n; return `<radialGradient id="${id}${i}" gradientUnits="userSpaceOnUse" cx="${(Math.cos(a) * 196).toFixed(1)}" cy="${(Math.sin(a) * 196).toFixed(1)}" r="128"><stop offset="0" stop-color="#EDB45E" stop-opacity=".78"/><stop offset=".55" stop-color="#8A5A24" stop-opacity=".62"/><stop offset="1" stop-color="#17130e" stop-opacity=".84"/></radialGradient>`; }).join('') + '</defs>');
    segs.forEach((s, i) => { s.style.setProperty('--wl', `url(#${id}${i})`); s.style.setProperty('--al', (190 * Math.PI * 2 / n - 12.4).toFixed(1)); });
    return d;
  }
  // what came in: the key's words ('[G で構え→クリックで投擲・長押しで選択]') as keys with what each does, the text a sentence to a line, and a
  // boon in the drawing the cards it was picked from have (nuipick.js: a skill's boon under the skill's own, its own small in the corner)
  const kb = (k, w) => `<span class="nh-kb"><kbd>${esc(k)}</kbd>${esc(w)}</span>`, tidy = (t) => String(t || '').replace(/。[ \u3000]+/g, '。').replace(/(半径|直径|周囲|毎秒|最大|射程)(?=\d)/g, '$1\u2060');
  UI.hintHTML = (h) => {
    const m = /^\[([^\]]*)\]\s*(.*)$/.exec(String(h || '')); if (!m) return esc(h || '');
    const a = m[1], hold = (x) => (x ? kb('長押し', '選択') : ''); let q, r;
    if ((q = /^近接：(.+)$/.exec(a))) r = kb(q[1], '近接');
    else if ((q = /^(.+?) で構え→(.+?)で投擲(・長押しで選択)?$/.exec(a))) r = kb(q[1], '構える') + kb(q[2], '投擲') + hold(q[3]);
    else if ((q = /^(.+?) で(使用|飲む)(・長押しで選択)?$/.exec(a))) r = kb(q[1], q[2]) + hold(q[3]);
    else if ((q = /^(.+?) の長押しで選択$/.exec(a))) r = kb(q[1], '長押しで選択');
    else if ((q = /^(\S+) アルティメット$/.exec(a))) r = kb(q[1], 'アルティメット');
    else r = [0, 1, 2, 3, 4, 5].some((i) => G.input.skillKey(i) === a) ? kb(a, '') : `<span>${esc(a)}</span>`;
    return r + (m[2] ? `<span>${esc(m[2])}</span>` : '');
  };
  const pic = (o) => {
    if (o.kind !== 'buff') return o.icon; const s = o.skill && G.SKILL_BY_ID[o.skill], X = G.NuPick;
    return N.icon(s ? s.icon : X && X.art ? X.art(o) : o.icon) + (s && s.icon !== o.icon ? `<span class="nh-own">${N.icon(o.icon, 'm')}</span>` : '');
  };
  // (a boon's own skill is in its name: not said again at the head of its text, with its picture)
  const said = (o) => { const X = G.NuPick; return tidy(o.kind === 'buff' && X && X.descOf ? X.descOf(o) : o.desc); };
  const gain0 = UI.gain, card0 = UI.itemCard;
  UI.gain = function (o, hint, opts) { return gain0.call(this, o && Object.assign({}, o, { icon: pic(o), desc: said(o) }), hint, opts); };
  UI.itemCard = function (o, hint) {
    card0.apply(this, arguments); const h = $('item-cards'), d = h && h.lastChild; if (!o || !d || d._nh) return; d._nh = true;
    d.querySelector('.ic-k').innerHTML = UI.hintHTML(hint); d.querySelector('.ic-d').innerHTML = said(o).split(/(?<=。)(?![）」]|$)|\n/).map((t) => `<p>${esc(t)}</p>`).join('');
    if (o.kind === 'buff') d.querySelector('.ic-i').innerHTML = pic(o) + G.Elem.badge(o);
  };
  // (the rarer, the more light behind its picture)
  const card1 = UI.itemCard;
  UI.itemCard = function (o) { card1.apply(this, arguments); const h = $('item-cards'), d = h && h.lastChild, i = d && d.querySelector('.ic-i'); if (o && i && o.cat !== 'curse' && !i.querySelector('.nu-fx')) i.insertAdjacentHTML('afterbegin', N.fx(o.rarity, 'icon')); };

  // (the wheel's: what the one looked at does stands under it, whole)
  const move0 = UI.itemWheelMove;
  UI.itemWheelMove = function () { const r = move0.apply(this, arguments), d = UI._iw && UI._iw.el.querySelector('.iw-desc'); if (d) { const t = tidy(d.textContent); if (t !== d.textContent) d.textContent = t; } if (UI._iw) inFlat(UI._iw.el, '.iw-side span'); return r; };
  const wheel0 = UI.itemWheel, whtml0 = UI.wheelHtml;
  UI.itemWheel = function () { const r = wheel0.apply(this, arguments); if (UI._iw) dress(UI._iw.el); H.wake(4000); return r; };
  UI.wheelHtml = function () { const d = document.createElement('div'); d.innerHTML = whtml0.apply(this, arguments); return dress(d).innerHTML; };

  // Alt held: the names of what lies under the lines, written beside their pictures (css: data-nm)
  let nmOn = false;
  function names() {
    const on = !!G.input.free; if (!on && !nmOn) return; nmOn = on; const p = P(), nm = (el, t) => { if (el && el._nm2 !== t) { el._nm2 = t; if (t) el.dataset.nm = t; else el.removeAttribute('data-nm'); } }, it = (id) => (id && G.ITEM_BY_ID[id] ? G.ITEM_BY_ID[id].name : '');
    nm(E.fl, on ? '薬瓶' : ''); { const kc = UI.flEl._kc; nm(kc, !on || !kc ? '' : G.Medkit && kc._ic === G.Medkit.ID ? G.Medkit.NAME : it(kc._ic)); } nm(UI.el.hpText._n && UI.el.hpText._n.rev, on ? '灯火' : ''); nm(UI.gnEl, on ? it(p.grenadeSel) : ''); G.ITEM_SLOTS.forEach((S, i) => nm(UI.itEls[i], on ? it(p.selItem(S.id)) : ''));
    if (on) for (const [id, a] of [['bag', 'status'], ['pause', 'pause']]) { const x = document.querySelector('#lbar .lb-i[data-id=' + id + ']'); if (x && !x.dataset.k) x.dataset.k = id === 'pause' ? 'Esc' : G.K(a); }
  }
  // Alt held: what each picture at the left's foot is - its name, what it does, and how long it lasts or when it is ready again - a line for
  // each over the health. What lasts a while first, then what hinders, then the row under the health, in its order
  const SAY = { moveSpeed: '移動速度', fireRate: '連射速度', reloadSpeed: 'リロード速度', skillDmg: 'スキル威力', explosionDmg: '爆発ダメージ', grenadeDmg: '投擲物ダメージ', jumpPower: 'ジャンプ力', coinMul: 'コイン獲得量', hpRegen: '毎秒HP回復', meleeSpeed: '近接の攻撃速度', bulletSpeed: '弾速' };
  const INT = { maxHp: 1, defense: 1, hpRegen: 1, elMastery: 1 };
  const does = (m) => { const o = []; for (const k in m || {}) { const v = m[k]; if (!v || typeof v !== 'number') continue; if (k === 'armor') { o.push(`被ダメージ${v > 0 ? '-' : '+'}${Math.round(Math.abs(v) * 100)}%`); continue; } const n = SAY[k] || (G.STAT_NAMES[k] || [])[1]; if (n) o.push(`${n}${v > 0 ? '+' : '-'}${INT[k] ? Math.round(Math.abs(v) * 10) / 10 : Math.round(Math.abs(v) * 1000) / 10 + '%'}`); } return o.join('　'); };
  const OTHER = { bard: '吟遊詩人の歌', invis_item: '透明', hush: '透明', item_resist: '状態異常耐性', decoy_cloak: '透明', chrono_fx: 'スローモーション', frost_armor: '氷の鎧', flight_sky: '飛翔' };
  H.tellRows = function () {
    const p = P(), out = [], sec = (t) => `${Math.ceil(t)}秒`, B = G.BUFF_BY_ID, S = G.SKILL_BY_ID, I = G.ITEM_BY_ID;
    { const h = $('arm-hud'); for (const c of h ? h.children : []) { const nm = (c.querySelector('.ah-p') || {}).textContent, q = G.ARMOR_SLOTS.find((x) => x.name === nm), f = c.querySelector('[style*="--f"]'); if (q) out.push({ k: '@' + q.id, icon: q.icon, name: nm + 'の防具', desc: f ? `耐久 ${Math.round(parseFloat(f.style.getPropertyValue('--f')) * 100)}%` : '破損', bad: !f }); } }
    for (const [id, t] of p.temps) { if (t.t >= 999 || id.startsWith('regen_')) continue; const b = B[id] || S[id] || {}, d = does(t.mods) || (t.mods && t.mods.invis ? '敵に見つからない' : b.desc || ''); out.push({ k: id, icon: t.icon, name: OTHER[id] || b.name || t.label || '', desc: d, left: t.aura ? '' : sec(t.t) }); }
    { const D = G.PStatus.DEFS, s = p.st || {}, W = { burn: '継続ダメージ', poison: '継続ダメージ', shock: 'スプリント不可', slow: `移動速度-${Math.round((1 - G.combat.slowK(s)) * 100)}%`, shellSlow: '移動速度低下' }; for (const k in D) if (s[k] > 0) out.push({ k: '!' + k, icon: D[k].icon, name: D[k].name, desc: W[k], left: sec(s[k]), bad: 1 }); }
    if (G.Flask && p.flasks !== 0) out.push({ k: '_flask', icon: '🧪', name: '薬瓶', desc: `HPを${Math.round(G.Flask.amount(p))}回復` });
    if (G.Medkit && G.Medkit.count() > 0) out.push({ k: '_kit', icon: '🧰', name: G.Medkit.NAME, desc: `HPを${Math.round(G.Flask.amount(p))}回復` });
    for (const g of G.HudX.guards()) { const b = B[g.id] || I[g.id]; out.push({ k: g.id, icon: g.icon, name: g.name, desc: g.id === '_lamp' ? '戦闘不能時に復活' : (b && b.desc) || g.note, left: g.cd > 0 ? `あと${sec(g.cd)}` : '', off: !g.ready }); }
    return out;
  };
  const tellEls = new Map();
  function tell() {
    const on = !!G.input.free && !!GM().run && !P().dead; if (!E.tell) { if (!on) return; E.tell = mk('nh-tell', $('hud-L')); }
    cls(E.tell, 'on', on); if (!on) return;
    { const L = $('hud-L').getBoundingClientRect(), r = $('hud-rmid'), h = r && r.offsetHeight ? r.getBoundingClientRect().top : $('hud-bl').getBoundingClientRect().top; sty(E.tell, 'bottom', Math.round(L.bottom - h + 8 * N.u()) + 'px'); }
    const seen = new Set(); let prev = null;
    for (const r of H.tellRows()) {
      let el = tellEls.get(r.k); seen.add(r.k);
      if (!el) { el = mk('nh-tl', E.tell); el.innerHTML = '<u></u><div><b></b><s></s><span></span></div>'; el._i = el.firstChild; [el._n, el._l, el._d] = el.lastChild.children; tellEls.set(r.k, el); }
      if (el._v !== r.icon) { el._v = r.icon; el._i.innerHTML = N.icon(r.icon, 'm'); }
      if (!r.name) { r.name = r.desc; r.desc = ''; } txt(el._n, r.name); txt(el._l, r.left || ''); txt(el._d, r.desc || ''); cls(el, 'bad', r.bad); cls(el, 'off', r.off);
      if (prev ? prev.nextSibling !== el : E.tell.firstChild !== el) { if (prev) prev.after(el); else E.tell.prepend(el); } prev = el;
    }
    for (const [k, el] of tellEls) if (!seen.has(k)) { tellEls.delete(k); el.remove(); }
  }
  // (the wear's line in the new screens' colours: bone, amber under half, red near its end)
  function wear() { const d = E.dur && E.dur.isConnected ? E.dur : (E.dur = $('arm-dur')); if (!d) return; const k = parseFloat(d.style.getPropertyValue('--dk')); sty(d, '--nd', !(k <= 0.5) ? '#DAD4C8' : k > 0.2 ? '#E9B45C' : '#FF5668'); }

  // ---------------- the others ----------------
  // One's row (js/coop/core.js hud): the name by its colour, the health as a line, what holds them there in a word; fallen, the band of red
  // and the lanterns left. The parts keep the names the other screens draw them by (css/nui.css, while one of those is up).
  H.mate = (o) => {
    const tg = o.down ? 'ダウン' : o.tag || '', n = (v) => UI.hpN(Math.round(v)), hp = Math.max(0, o.hp);
    return `<div class="ch-p${o.down ? ' down' : hp / (o.max || 1) < 0.3 ? ' low' : ''}" style="--pc:${o.col}"><div class="ch-top"><div class="ch-ic">${U.esc(o.name.slice(0, 1))}</div><div class="ch-nm">${U.esc(o.name)}</div>${tg ? `<div class="ch-tg">${U.esc(tg)}</div>` : ''}${o.rev === undefined ? '' : `<div class="ch-lv"><i>${N.icon('🪔', 'm')}</i>${o.rev}</div>`}${o.ms ? `<div class="ch-ping">${o.ms}ms</div>` : ''}</div>`
      + `<div class="ch-b"><i style="width:${Math.round(Math.min(1, hp / (o.max || 1)) * 100)}%"></i><b>${n(hp)}<small> / ${n(o.max)}</small></b></div></div>`;
  };
  // a line that begins with the key to hold: the key as a key
  H.keyed = function (el, t) { const k = G.K('interact') + ' '; el.innerHTML = t.startsWith(k) ? `<kbd>${esc(k.trim())}</kbd>${esc(t.slice(k.length))}` : esc(t); };

  // ---------------- over the heads ----------------
  // the line of a key to hold, or of what is being held, stands under the crosshair: a foe's name and bar behind it step back while it is up
  const lineUp = () => { const r = $('coop-rv'), h = $('hold-ring'); return !!(r && r.style.display === 'block') || !!(h && h.classList.contains('on')); };
  if (G.enemies && G.enemies.updateBars) {
    const bars0 = G.enemies.updateBars;
    G.enemies.updateBars = function () {
      const r = bars0.apply(this, arguments); if (!E) return r;
      const on = lineUp(), k = N.u(), cx = innerWidth / 2;
      for (const b of G.enemies.bars) if (b.used) { const y = on ? parseFloat(b.el.style.top) : 0; cls(b.el, 'nh-bh', on && y > 600 * k && y < 720 * k && Math.abs(parseFloat(b.el.style.left) - cx) < 310 * k); }
      return r;
    };
  }
  // a bright field (its haze is light): the letters over the heads take a firm dark edge
  let litW = null;
  function lit() {
    const w = G.world, B = w && w.mats && w.mats.biome; if (!B || w === litW) return; litW = w;
    const c = new THREE.Color(B.fog); cls(document.documentElement, 'nh-lit', c.r * 0.21 + c.g * 0.72 + c.b * 0.07 > 0.2);
  }

  // ---------------- each frame ----------------
  // (a card beside the crosshair reaches up to the lines at the top: they stand left of it while it is there)
  const aside = () => { const c = UI.el.interact.classList; cls(UI.el.toasts, 'side', !c.contains('hidden') && (c.contains('nt') || c.contains('near'))); };
  let slowAt = 0;
  const up0 = UI.update;
  UI.update = function (dt) {
    up0.apply(this, arguments); const p = P(); if (!E || !p || !p.weapons) return;
    const now = performance.now(), slow = now > slowAt; if (slow) slowAt = now + 200;
    rounds(); charges(); stir(now, slow);
    const hk = Math.max(0, p.hp) / p.stats.maxHp; cls(E.hud, 'nh-low', hk <= 0.3); ailment(p); coming(p); beat(p, hk);
    if (!slow) return;
    effects(); silTick(now); names(); tell(); lit(); aside();
    // (the lanterns and what holds off a death, once they have been made: into the row under the health)
    const n = UI.el.hpText._n; if (n && n.rev.parentNode !== E.ul) { n.rev.insertAdjacentHTML('afterbegin', `<i>${N.icon('🪔', 'm')}</i>`); for (const x of [...n.rev.childNodes]) if (x.nodeType === 3) x.remove(); UI.flEl.after(n.rev); }
    if (n && E.fc.parentNode !== UI.el.hpText) n.max.before(E.fc);
    for (const v of VIG) { const x = $(v); if (x && x.parentNode === document.body) $('app').insertBefore(x, E.hud); }
    kit(); flask(); armour(); wear();
    const pg = $('pguard'); if (pg && pg.parentNode !== E.ul) E.ul.appendChild(pg);
  };
})();
