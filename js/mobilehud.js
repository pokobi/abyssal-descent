'use strict';
// ---------------------------------------------------------------------------------------------------------------------------
// What the phone's own controls show (js/mobile.js makes them, places them and hears the fingers; this file only draws). Loaded after it, on a
// touch device only. Everything here is read from the game some 30 times a second and written to the page only where it has changed:
// the skills' wheel and what opens round it, the throwable, the grapple, the rounds on the trigger, the weapon in hand, the line that says what is
// in the hand, the strip that tells which way one faces, and the field's name with the run's time.
// ---------------------------------------------------------------------------------------------------------------------------
(function () {
  const G = window.G, MH = G && G.MHud; if (!window.G_MOBILE || !MH) return;
  const doc = document, U = G.U, els = MH.els, ICON = MH.ICON, loz = MH.loz, layer = MH.layer;
  const $ = (id) => doc.getElementById(id);

  // ---------------- written only when it changes ----------------
  const txt = (el, v) => { v = String(v); if (el._t !== v) { el._t = v; el.textContent = v; } };
  const cls = (el, c, on) => { on = !!on; const m = el._cl || (el._cl = {}); if (m[c] !== on) { m[c] = on; el.classList.toggle(c, on); } };
  const att = (el, k, v) => { v = String(v); const m = el._at || (el._at = {}); if (m[k] !== v) { m[k] = v; el.setAttribute(k, v); } };
  const sty = (el, k, v) => { const m = el._st || (el._st = {}); if (m[k] !== v) { m[k] = v; el.style[k] = v; } };
  const inner = (el, h) => { if (el._h !== h) { el._h = h; el.innerHTML = h; } };
  // an icon (the character a thing is known by) as the flat pale drawing; one that has none is drawn as it is elsewhere
  const pic = (el, v) => {
    v = v ? String(v).replace(/\uFE0F/g, '') : ''; if (el._pc === v) return; el._pc = v;
    const k = v && G.Icons ? G.Icons.keyOf(v) : null, d = k ? G.Icons.flat(k) : '';
    el.style.backgroundImage = d ? `url("${d}")` : ''; el.innerHTML = d || !v ? '' : G.Icons ? G.Icons.of(v) : v;
  };
  const secs = (t) => (t > 0.05 ? String(t < 1 ? Math.ceil(t * 10) / 10 : Math.ceil(t)) : '');
  const cap = (m) => (G.Lobby && G.Lobby.cdCap ? G.Lobby.cdCap(m) : m);
  const SCr = () => G.SkillCast;

  // ---------------- the skills' wheel ----------------
  // a thin arc for each way it can be flicked, filling as that skill comes back; the four signs round it, the fourth skill's in the middle.
  // With one in the hand: its own sign in the middle, and a ring that fills as it gathers, a lozenge for each step reached
  const WAYS = ['up', 'left', 'down', 'right'], MID = [-Math.PI / 2, Math.PI, Math.PI / 2, 0], HALF = 0.63;
  const arcD = (r, a0, a1) => { const q = (a) => [34 + Math.cos(a) * r, 34 + Math.sin(a) * r].map((v) => v.toFixed(2)).join(' '); return `M${q(a0)}A${r} ${r} 0 0 1 ${q(a1)}`; };
  const tech = els.tech.firstChild;
  tech.innerHTML = `<svg class="dial" viewBox="0 0 68 68" fill="none"><g class="ways">${WAYS.map((w, i) => { const d = arcD(32, MID[i] - HALF, MID[i] + HALF); return `<g class="w${i}"><path class="bg" d="${d}"/><path class="pr" d="${d}" pathLength="100"/></g>`; }).join('')}</g>`
    + `<g class="gather"><circle class="bg" cx="34" cy="34" r="31.6"/><circle class="pr" cx="34" cy="34" r="31.6" pathLength="100" transform="rotate(-90 34 34)"/>${loz(34, 2.4, 3.2, 'l2')}${loz(34, 2.4, 3.2, 'l3')}${loz(34, 2.4, 3.2, 'l4')}</g></svg>`
    + `<span class="mid"><i class="pc"></i><b></b><span class="c"></span></span>${WAYS.map((w) => `<span class="sat ${w}"><i class="pc"></i><b></b></span>`).join('')}`;
  const T = { ways: WAYS.map((w, i) => ({ g: tech.querySelector('.w' + i), pr: tech.querySelector('.w' + i + ' .pr'), sat: tech.querySelector('.sat.' + w), ic: tech.querySelector('.sat.' + w + ' .pc'), t: tech.querySelector('.sat.' + w + ' b') })),
    mid: tech.querySelector('.mid'), mic: tech.querySelector('.mid .pc'), mt: tech.querySelector('.mid b'), mc: tech.querySelector('.mid .c'), pr: tech.querySelector('.gather .pr'), l2: tech.querySelector('.l2'), l3: tech.querySelector('.l3'), l4: tech.querySelector('.l4') };
  // (the lozenges stand on the ring where the steps are, f 0..1 of it: two of them, at the half and the end; more, or elsewhere, as it is in the hand)
  const HALVES = [0.5, 1], VC = (lv) => 'v' + (lv > 3 ? 5 : lv);
  const steps = (f) => [T.l2, T.l3, T.l4].forEach((e, i) => { cls(e, 'none', f[i] === undefined); att(e, 'transform', `rotate(${((f[i] || 0) * 360).toFixed(1)} 34 34)`); });
  steps(HALVES);
  // what a slot holds: its skill, the wait left (0: it can be used), how far back it is, its charges, whether a duel or a guardian has locked it
  const slot = (i) => {
    const sk = G.player.skills && G.player.skills[i]; if (!sk) return null;
    const ab = G.ui.abEls && G.ui.abEls[i], has = sk.maxCharges ? sk.charges > 0 : sk.cd <= 0, m = Math.max(0.01, cap(sk.maxCd));
    const again = SCr() ? SCr().left(sk) : null;
    return { sk, ult: i === 0, ok: G.abilities.ready(sk), cd: has || G.abilities.lasting(sk) > 0 ? 0 : sk.cd, k: has ? 1 : U.clamp(1 - sk.cd / m, 0, 1), n: again ? again.n : sk.maxCharges ? sk.charges : faceOf(sk) ? faceOf(sk).n : 0, many: !!(again || sk.maxCharges || faceOf(sk)), lock: !!(ab && ab.classList.contains('locked')) };
  };
  const wayOf = (id) => { const S = SCr(), k = S ? S.kind(id) : 'tap'; return k === 'charge' ? 'charge' : k === 'place' || k === 'peek' ? 'place' : k === 'finish' ? 'finish' : ''; };
  const faceOf = (sk) => (G.Priest && G.Priest.face(sk)) || (G.Engineer && G.Engineer.face(sk)) || null;
  const icOf = (sk) => { const f = faceOf(sk); return f ? f.icon : sk.def.icon; }; // (神聖魔法: the rite chosen)
  function techTick(now) {
    for (let i = 0; i < 4; i++) {
      const s = slot(i), w = T.ways[i]; cls(w.g, 'none', !s); cls(w.sat, 'none', !s); if (!s) continue;
      pic(w.ic, icOf(s.sk)); txt(w.t, secs(s.cd)); cls(w.sat, 'cd', !s.ok || s.lock);
      att(w.pr, 'stroke-dasharray', (s.k * 100).toFixed(0) + ' 200'); cls(w.g, 'full', s.k >= 1); cls(w.g, 'ult', i === 0);
    }
    const hand = now && now.on, at = hand ? now.slot : MH.midSlot(), m = at >= 0 ? slot(at) : null;
    cls(els.tech, 'hand', hand); cls(T.mid, 'none', !m);
    if (m) { pic(T.mic, icOf(m.sk)); txt(T.mt, hand ? '' : secs(m.cd)); cls(T.mid, 'cd', !hand && (!m.ok || m.lock)); txt(T.mc, !hand && m.many ? m.n : ''); }
    if (hand) {
      const ch = now.kind === 'charge', p = ch ? U.clamp(now.a || 0, 0, 1) : 1;
      att(T.pr, 'stroke-dasharray', (p * 100).toFixed(1) + ' 200'); att(T.pr, 'class', 'pr ' + (ch ? VC(now.lv) : 'v4')); steps(ch && now.nt && !now.T.track ? now.nt : HALVES);
      cls(T.l2, 'on', !ch || now.lv >= 2); cls(T.l3, 'on', !ch || now.lv >= 3); cls(T.l4, 'on', ch && now.lv > 3);
    }
  }

  // ---------------- what opens round a button that is flicked ----------------
  const pets = {};
  for (const w of WAYS) {
    const p = doc.createElement('div'); p.className = 'pet ' + w; p.innerHTML = '<i class="pc"></i><b></b><span class="ult">ULT</span><span class="way"></span><em></em>'; layer.appendChild(p);
    pets[w] = { el: p, ic: p.children[0], t: p.children[1], ult: p.children[2], way: p.children[3], nm: p.children[4] };
  }
  const nextGren = () => { const L = G.abilities.grenOwned(), i = L.indexOf(G.player.grenadeSel); return L.length ? L[(i + 1) % L.length] : null; };
  let petOn = null;
  // id: the button (null: none), sel: the way the finger means
  MH.petals = function (id, sel) {
    if (id === null || !G.player) { if (petOn) { for (const w of WAYS) cls(pets[w].el, 'on', false); cls(els[petOn], 'on', false); petOn = null; } cls(layer, 'flicking', false); return; }
    if (petOn && petOn !== id) cls(els[petOn], 'on', false);
    petOn = id; let any = false;
    const b = MH.box(id), u = MH.pu(), R = b.r + 33 * u, W = window.innerWidth, H = window.innerHeight, h = 27 * u;
    WAYS.forEach((w, i) => {
      const P = pets[w], s = id === 'tech' ? slot(i) : null, g = id === 'nade' && w === 'up' ? G.ITEM_BY_ID[nextGren()] : null, on = !!(s || g);
      cls(P.el, 'on', on); if (!on) return; any = true;
      pic(P.ic, s ? s.sk.def.icon : g.icon); txt(P.nm, s ? s.sk.def.name : g.name); txt(P.t, s ? secs(s.cd) : '');
      cls(P.el, 'cd', !!s && (!s.ok || s.lock)); cls(P.el, 'sel', sel === w); cls(P.ult, 'no', !(s && s.ult));
      inner(P.way, s && wayOf(s.sk.id) ? ICON[wayOf(s.sk.id)] : '');
      // (kept on the screen, wherever the button has been put; the name goes above the right one where the screen ends beside it)
      const x = U.clamp(b.cx + (w === 'left' ? -R : w === 'right' ? R : 0), h, W - h), y = U.clamp(b.cy + (w === 'up' ? -R : w === 'down' ? R : 0), h, H - h);
      sty(P.el, 'left', x.toFixed(1) + 'px'); sty(P.el, 'top', y.toFixed(1) + 'px');
      cls(P.el, 'over', w === 'right' ? W - x < 126 * u : w === 'left' ? x < 126 * u : false); cls(P.el, 'under', w === 'up' && y < 60 * u);
    });
    cls(els[id], 'on', any); cls(layer, 'flicking', any);
  };

  // ---------------- what is in the hand, said beside the trigger ----------------
  const hl = doc.createElement('div'); hl.id = 'm-hl'; hl.innerHTML = '<b></b><span class="pips"><u></u><u></u><u></u><u></u></span><small></small>'; layer.appendChild(hl);
  const HL = { nm: hl.children[0], pips: hl.children[1], how: hl.children[2] };
  function handTick(now) {
    const g = G.GrenHold, hand = !!(now && now.on), gr = !hand && !!(g && g.active()), wind = gr && g.winding(), fl = !hand && !gr && MH.ready();
    cls(layer, 'inhand', hand || wind); cls(layer, 'ready', !!fl || (gr && !wind)); cls(hl, 'on', hand || gr || !!fl); cls(els.nade, 'hand', wind);
    if (hand) {
      const ch = now.kind === 'charge', pts = now.T.pts, n = now.pts ? now.pts.length : 0;
      txt(HL.nm, now.T.face ? now.T.face().name : now.sk.def.name); cls(HL.pips, 'no', !ch && !pts);
      const N = pts ? pts.max : now.st ? now.st.length + 1 : 3, on = pts ? n : now.lv;
      for (let i = 0; i < 4; i++) { const d = HL.pips.children[i]; cls(d, 'no', i >= N); att(d, 'class', (i < on ? VC(pts ? 1 : now.lv) : '') + (i >= N ? ' no' : '')); }
      txt(HL.how, ch ? '離すと発動' : pts ? `離すと設置　${n}/${pts.max}` : now.kind === 'peek' ? '離すと終了' : now.T.press ? '射撃で発動' : '動かして狙う　離すと発動');
    } else if (gr) { const it = G.ITEM_BY_ID[G.player.grenadeSel]; txt(HL.nm, it ? it.name : ''); cls(HL.pips, 'no', true); txt(HL.how, wind ? '離すと投げる' : '射撃で投げる'); }
    else if (fl) { txt(HL.nm, fl.def.name); cls(HL.pips, 'no', true); txt(HL.how, fl.wall ? '射撃で置く　構えで向きを変える' : '射撃で投げる　構えで下投げ'); }
  }
  // (what is taken in hand by its flick and let go by the trigger: the flare of the ultimate, ultimates.js; the stone wall, wallaim.js)
  MH.ready = () => {
    const P = G.player, sk = P && P.skills;
    if (!sk) return null;
    if (G.abilities.flareHeld && G.abilities.flareHeld()) return { def: sk[0] ? sk[0].def : { name: '' }, i: 0 };
    if (G.WallAim && G.WallAim.active()) { const i = sk.findIndex((s) => s && s.id === 'barrier'); return { def: i >= 0 ? sk[i].def : { name: '' }, i, wall: true }; }
    return null;
  };

  // ---------------- the other buttons ----------------
  const B = {};
  for (const id of ['fire', 'fireL', 'ads', 'zoom', 'reload', 'crouch', 'jump', 'hook', 'nade', 'end']) { const e = els[id]; B[id] = { el: e, mi: e.querySelector('.mi'), pc: e.querySelector('.pc'), t: e.querySelector('.t'), c: e.querySelector('.c'), n: e.querySelector('.n'), sm: e.querySelector('small'), pr: e.querySelector('.pr') }; }
  const sign = (b, k) => { if (b.k !== k) { b.k = k; b.mi.innerHTML = ICON[k]; } };
  sign(B.fire, 'fire');
  pic(B.hook.pc, '⚓');
  function buttonsTick(now) {
    const P = G.player, W = G.weapons, w = P.weapon, ws = W.curStats, st = P.stats || {}, hand = !!(now && now.on), gr = !!(G.GrenHold && G.GrenHold.active()), H = W.standIn(), ride = !!(G.EngRobot && G.EngRobot.riding()), own = !!H && !ride, bk = G.Bike && G.Bike.on() ? P.bike : null, melee = (!!P.meleeMode || !w) && !ride && !bk;
    // the trigger: the rounds left and what the magazine holds; no rounds to count (a blade, a throwable), its sign
    { const b = B.fire, rd = gr ? null : MH.ready(), rp = G.weapons.rapidLeft(), heat = !H && !melee && !gr && ws && ws.heat && !rp, inf = st.infAmmo > 0, count = H ? !(H.n && H.n() == null) : !melee && !gr && !rd && !!ws, rl = count && !H && !!w.reloading;
      const fk = bk ? (bk.k === 'slide' ? 'bsweep' : bk.aim ? 'bdash' : 'bswing') : melee && !gr && !rd ? 'blade' : 'fire'; sign(b, fk); sign(B.fireL, fk);
      cls(b.el, 'num', count); cls(b.el, 'own', count && !!rp); cls(b.el, 'rl', rl); cls(b.el, 'thr', gr || !!rd);
      if (gr) { const it = G.ITEM_BY_ID[P.grenadeSel]; pic(b.pc, it ? it.icon : ''); } else if (rd) pic(b.pc, rd.def.icon);
      if (count) {
        if (ride) { txt(b.n, '∞'); txt(b.sm, ''); cls(b.el, 'low', false); cls(b.el, 'jp', false); }
        else if (own) { const n = H.n(); txt(b.n, n); txt(b.sm, H.max()); cls(b.el, 'low', n <= H.max() * 0.25); cls(b.el, 'jp', false); }
        else if (heat) { const over = w.overheat > 0; txt(b.n, over ? '過熱' : Math.round(U.clamp(w.heat || 0, 0, 1) * 100)); txt(b.sm, over ? '' : '%'); cls(b.el, 'low', over || w.heat > 0.8); cls(b.el, 'jp', over); }
        else { txt(b.n, rp ? rp.n : inf ? '∞' : w.mag); txt(b.sm, rp ? rp.max : ws.mag); cls(b.el, 'low', !rp && !inf && w.mag <= (ws.mag > 1 ? Math.max(1, ws.mag * 0.25) : 0)); cls(b.el, 'jp', false); }
      } else cls(b.el, 'low', false);
      if (rl) att(b.pr, 'stroke-dasharray', (U.clamp(1 - w.reloadT / w.reloadDur, 0, 1) * 100).toFixed(0) + ' 200'); }
    // the sights: with a blade the heavy blow, with a throwable the low throw, with a skill that can be turned or set at several spots what it does there
    { const T0 = hand ? now.T : null, k = T0 && T0.turn ? 'turn' : T0 && now.pts && now.pts.length ? 'back' : gr ? 'lob' : melee || ride ? 'heavy' : 'ads';
      sign(B.ads, bk ? 'bdash' : k); cls(B.ads.el, 'keep', k === 'turn' || k === 'back'); cls(B.ads.el, 'lit', MH.adsOn() && k === 'ads');
      // (a gun in each hand: the left one's trigger, its rounds on it - dualhud.js)
      const l = k === 'ads' && G.DualHud ? G.DualHud.left() : null, c = l && G.DualHud.count(l, W.stats(l)); cls(B.ads.el, 'lf', !!l);
      if (l) { sign(B.ads, l.reloading ? 'reload' : 'fire'); txt(B.ads.n, c[0]); cls(B.ads.el, 'low', c[2]); cls(B.ads.el, 'rl', !!l.reloading); cls(B.ads.el, 'jp', c[0] === '過熱'); } }
    if (ws && ws.vario) txt(B.zoom.t, ws.zoom + '倍');
    { const idle = !!(W && W.reloadIdle && !melee && W.reloadIdle(w, ws)); sign(B.reload, melee || bk ? 'guard' : 'reload'); cls(B.reload.el, 'idle', idle && !bk); }
    // to crouch; in a run, to slide; in the air, the pile driver (its wait on it)
    { const air = !P.grounded && !P.climbing && !P.swimming, lock = !!(G.ui.pileEl && G.ui.pileEl.classList.contains('locked')), t = air && !P.pileFree && !bk ? P.pileCd || 0 : 0;
      sign(B.crouch, air ? 'pile' : P.sprinting || bk ? 'slide' : 'crouch'); txt(B.crouch.t, secs(t)); cls(B.crouch.el, 'cd', air && !bk && (t > 0 || lock)); cls(B.crouch.el, 'lit2', !!P.pileState || !!P.crouching); }
    // (急加速 is a tap of it in the air: its wait on it)
    { const D = G.Para && !P.grounded ? G.Para.dash() : null, t = D ? D.left : 0; txt(B.jump.t, secs(t)); cls(B.jump.el, 'cd', t > 0); }
    { const cd = P.grappleCd || 0; txt(B.hook.t, secs(cd)); cls(B.hook.el, 'cd', cd > 0); cls(B.hook.el, 'can', cd <= 0 && !!G.ui._grOk); cls(B.hook.el, 'on', P.grapple && P.grapple.state === 'attached'); }
    { const id = P.grenadeSel, n = G.abilities.grenHave(id), it = G.ITEM_BY_ID[id]; pic(B.nade.pc, it ? it.icon : ''); txt(B.nade.c, n === Infinity ? '∞' : n || ''); cls(B.nade.el, 'one', G.abilities.grenOwned().length < 2); cls(B.nade.el, 'hold', gr); cls(B.nade.el, 'noitem', !G.abilities.grenAny()); }
    if (MH.endSlot >= 0) {
      const sk = P.skills[MH.endSlot], left = sk && SCr() ? SCr().left(sk) : null;
      if (sk) { pic(B.end.pc, sk.def.icon); txt(B.end.c, left ? left.n : ''); att(B.end.pr, 'stroke-dasharray', ((left ? U.clamp(left.t, 0, 1) : 1) * 100).toFixed(0) + ' 200'); }
    }
  }

  // ---------------- the weapon in hand, and what a tap takes up ----------------
  const gun = MH.gun, gu = gun.querySelector('u'), gs = gun.querySelector('s'), gi = gun.querySelector('.g'), gn = gun.querySelector('span'), gd = gun.querySelector('.dur-line');
  function gunTick() {
    const H = G.weapons.standIn(); if (H) { cls(gs, 'no', true); cls(gu, 'no', true); pic(gi, H.icon()); txt(gn, H.name()); cls(gd, 'no', true); gd._k = ''; return; }
    const W = G.weapons, L = W.orderList(), cur = W.curTok(), at = L.indexOf(cur); if (!cur) return;
    const info = W.tokInfo(cur);
    const other = (el, t) => { cls(el, 'no', !t || t === cur); if (!t || t === cur) return; pic(el.children[0], W.tokInfo(t).icon); txt(el.children[1], t === 'm' ? '' : (G.player.stats || {}).infAmmo > 0 ? '∞' : t.mag); };
    other(gs, L.length > 1 ? L[(at + 1) % L.length] : null); other(gu, L.length > 2 ? L[(at + 2) % L.length] : null);
    pic(gi, info.icon);
    // (a launcher that fires throwables: which goes out next, and how many are left)
    const nx = cur !== 'm' && W.glNext ? W.glNext() : null, it = nx && nx[1] > 0 ? G.ITEM_BY_ID[nx[0]] : null;
    txt(gn, nx ? (it ? it.name + ' ×' + (nx[1] === Infinity ? '∞' : nx[1]) : '投擲物なし') : info.name);
    // (how worn it is: durability.js)
    { const w = cur === 'm' ? G.player.melee : cur, on = G.Dur.wears(w), d = W.durInfo(w), k = on ? d.k.toFixed(2) + d.col : ''; cls(gd, 'no', !on); if (gd._k !== k) { gd._k = k; gd.style.setProperty('--dk', d.k.toFixed(3)); gd.style.setProperty('--dc', d.col); cls(gd, 'blink', d.blink && !d.broken); cls(gd, 'brk', d.broken); cls(gun, 'brk', on && d.broken); } }
  }

  // ---------------- which way one faces: a strip at the top, with the foes, the ways out and the chests on it ----------------
  const cv = MH.cmp, cx = cv.getContext('2d'); let cvK = 0;
  const DIRS = [['N', 0], ['E', Math.PI / 2], ['S', Math.PI], ['W', -Math.PI / 2]], HW = 110, PER = 104 / (Math.PI / 2);
  MH.fit = () => { cvK = 0; };
  const dia = (x, y, r) => { cx.beginPath(); cx.moveTo(x, y - r); cx.lineTo(x + r, y); cx.lineTo(x, y + r); cx.lineTo(x - r, y); cx.closePath(); cx.fill(); };
  function strip() {
    // (as many dots as the screen draws it with)
    if (!cvK) { const r = cv.getBoundingClientRect(); if (!r.width) return; cvK = Math.max(1, Math.min(4, r.width / 220 * (window.devicePixelRatio || 1))); cv.width = Math.round(220 * cvK); cv.height = Math.round(16 * cvK); }
    const P = G.player, w = G.world, yaw = -P.yaw;
    cx.setTransform(cvK, 0, 0, cvK, HW * cvK, 0); cx.clearRect(-HW, 0, 220, 16);
    cx.shadowColor = 'rgba(0,0,0,.85)'; cx.shadowBlur = 2 * cvK;
    const X = (a) => U.wrapAngle(a - yaw) * PER, fade = (x) => U.clamp((HW - Math.abs(x)) / 26, 0, 1);
    for (let i = 0; i < 24; i++) { if (i % 6 === 0) continue; const x = X(i * Math.PI / 12); if (Math.abs(x) > HW) continue; cx.globalAlpha = fade(x) * (i % 3 === 0 ? 0.75 : 0.42); cx.fillStyle = '#f1e4c4'; cx.fillRect(x - 0.5, i % 3 === 0 ? 5 : 6.5, 1, i % 3 === 0 ? 7 : 4); }
    cx.font = "700 11px Cinzel, Spectral, serif"; cx.textAlign = 'center'; cx.textBaseline = 'alphabetic';
    for (const [n, a] of DIRS) { const x = X(a); if (Math.abs(x) > HW) continue; cx.globalAlpha = fade(x); cx.fillStyle = n === 'N' ? '#ffe3a0' : '#f4ead2'; cx.fillText(n, x, 12.5); }
    const toward = (x, z) => U.clamp(X(Math.atan2(x - P.pos.x, -(z - P.pos.z))), -106, 106);
    if (w) {
      // the ways out: a gate; the chests still shut: a small box
      cx.fillStyle = '#ffe08c';
      for (const e of w.exits || []) if (e.open && e.type) { const x = toward(e.x, e.z); if (Math.abs(x) >= 106) continue; cx.globalAlpha = 1; cx.beginPath(); cx.moveTo(x - 3.4, 13); cx.lineTo(x - 3.4, 6); cx.arc(x, 6, 3.4, Math.PI, 0); cx.lineTo(x + 3.4, 13); cx.closePath(); cx.fill(); }
      cx.fillStyle = '#e8c06a';
      for (const it of w.interactables || []) if (it.type === 'chest' && !it.opened && it.pos) { const x = toward(it.pos.x, it.pos.z); if (Math.abs(x) >= 106) continue; cx.globalAlpha = fade(x) * 0.95; cx.fillRect(x - 3, 8, 6, 4.4); cx.fillRect(x - 3, 5.8, 6, 1.5); }
    }
    cx.globalAlpha = 1;
    let marks = null; try { marks = [...((G.Shrine && G.Shrine.compass && G.Shrine.compass()) || []), ...((G.Arena2 && G.Arena2.compass && G.Arena2.compass()) || [])]; } catch (e) { marks = null; }
    if (marks) { cx.fillStyle = '#8fd0ff'; for (const m of marks) { const x = toward(m[0], m[1]); cx.beginPath(); cx.arc(x, 9, 2.6, 0, 7); cx.fill(); } }
    // the foes: a lozenge; one that is out of the strip's sight, a point at the end it is nearer to
    cx.fillStyle = '#ff7f62'; let left = false, right = false, n = 0;
    for (const e of (G.enemies && G.enemies.list) || []) {
      if (!e.alive || e.noBar || (e.boss && !e.showBar)) continue; if (++n > 40) break;
      const x = toward(e.pos.x, e.pos.z); if (x <= -106) { left = true; continue; } if (x >= 106) { right = true; continue; }
      cx.globalAlpha = 1; dia(x, 9, e.elite || e.hunt || e.boss ? 4 : 2.9);
    }
    if (left) { cx.beginPath(); cx.moveTo(-109, 9); cx.lineTo(-104, 6); cx.lineTo(-104, 12); cx.closePath(); cx.fill(); }
    if (right) { cx.beginPath(); cx.moveTo(109, 9); cx.lineTo(104, 6); cx.lineTo(104, 12); cx.closePath(); cx.fill(); }
    cx.globalAlpha = 1;
  }

  // ---------------- under the area's number: the field's name and the run's time ----------------
  const arl = doc.createElement('div'); arl.id = 'm-arl'; arl.innerHTML = '<span></span><b></b>'; const sub = $('area-sub'); if (sub) sub.after(arl);
  // (the time beside the name is its end; a panel the player has moved is theirs to place. The bar is set in the next frame: it is watched for its size too, and
  // changing it from in here is a ResizeObserver loop, an error on the page)
  if (window.ResizeObserver && MH.nameEnd) { const ro = new ResizeObserver(() => { const tl = $('hud-tl'), r = arl.lastChild.getBoundingClientRect(), q = arl.firstChild.getBoundingClientRect(); const x = tl && !tl.classList.contains('m-moved') ? Math.max(r.right, q.right) : 0; requestAnimationFrame(() => MH.nameEnd(x)); }); for (const e of arl.children) ro.observe(e); }
  function areaTick() {
    const GM = G.game, r = GM.run, hall = !!(G.Lobby && G.Lobby.active); cls(arl, 'no', !r || hall); if (!r || hall) return;
    txt(arl.children[0], G.Run.FIELD_NAME[G.Run.field(GM.area || 1)] || ''); txt(arl.children[1], U.time(r.playT !== undefined ? r.playT : 0));
  }

  // ---------------- its beat ----------------
  let last = 0, slow = 0, was = false;
  MH.fresh = () => { last = 0; slow = 0; }; // (all of it again at the next beat: another is drawn in it from here on, js/coop/watch.js)
  MH.tick = function (play) {
    if (!play || !G.player || !G.player.stats || !G.game || !G.game.run || !G.ui.abEls) { if (was) { was = false; MH.petals(null); cls(hl, 'on', false); cls(layer, 'inhand', false); cls(layer, 'ready', false); } return; }
    const t = performance.now(); if (t - last < 32) return; last = t; was = true;
    const S = SCr(), now = S ? S.now() : null;
    techTick(now); handTick(now); buttonsTick(now); strip();
    if (t - slow > 180) { slow = t; gunTick(); areaTick(); }
  };
})();
