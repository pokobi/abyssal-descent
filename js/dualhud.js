'use strict';
// 両手撃ち on the HUD (js/dual.js): the gun of the left hand stands at the left of the right one's place, everything of it there (its name in
// its rarity, its shape on the line of its wear, its rounds, its reload), and each has its hand written before its name. The crosshair is a
// pair of arcs: the left one as wide as the left gun's spread, the right one as the right one's; of many pellets, half a ring.
// css/dual.css. UI.refreshWeapon and UI.update are wrapped, so it goes with every HUD there is (a phone: js/mobilehud.js, its left button).
(function () {
  const UI = G.ui, D = G.Dual, U = G.U, W = G.weapons, H = (G.DualHud = {}), N = () => G.NUI, $ = (id) => document.getElementById(id);
  const esc = (s) => U.esc(String(s));
  const cls = (el, c, on) => { const k = '_h' + c; if (el[k] !== on) { el[k] = on; el.classList.toggle(c, on); } };
  const txt = (el, v) => { v = String(v); if (el._t !== v) { el._t = v; el.textContent = v; } };
  const sty = (el, p, v) => { const k = '_s' + p; if (el[k] !== v) { el[k] = v; el.style.setProperty(p, v); } };
  let E = null, X = null, was = false;
  const mk = (c, p, t) => { const e = document.createElement(t || 'div'); e.className = c; p.appendChild(e); return e; };
  function build() {
    const wi = $('weapon-info'); if (!wi || E) return; E = { wi, hud: $('hud') };
    const L = (E.L = mk('nd-l', wi)); E.nm = mk('nd-n', L); E.sil = mk('nh-sil', L); E.dur = mk('nd-dur', L); E.df = mk('', E.dur, 'u');
    E.am = mk('nd-am', L); E.n = mk('', E.am, 'b'); E.mx = mk('', E.am, 'small'); E.rl = mk('nh-load', L); E.rs = mk('', E.rl, 's'); mk('', E.rl, 'u');
    E.R = mk('nd-hand', wi); E.R.textContent = '右';
    const ch = $('crosshair'); X = { ch, el: mk('dx', ch, 'span') }; for (const k of ['L', 'R']) X[k] = mk('dx-' + k.toLowerCase(), X.el, 's');
  }
  // the numbers of a gun's rounds: [figure, of how many, low]
  H.count = function (w, s) {
    if (s.heat) { const o = w.overheat > 0; return [o ? '過熱' : Math.round(U.clamp(w.heat || 0, 0, 1) * 100), o ? '' : '%', o || w.heat > 0.8]; }
    const inf = G.player.stats.infAmmo > 0; return [inf ? '∞' : w.mag, s.mag, !inf && w.mag <= (s.mag > 1 ? Math.max(1, s.mag * 0.25) : 0)];
  };
  H.left = () => (D.on() ? D.left() : null);
  const rf0 = UI.refreshWeapon;
  UI.refreshWeapon = function () {
    rf0.apply(this, arguments); if (!E) build(); if (!E) return;
    const l = H.left(); cls(E.hud, 'nh-dual', !!l); if (!l) return;
    const d = l.def, brk = W.broken(l), nh = N() && N().hud, rar = G.RARITY[d.rarity];
    UI.put(E.nm, `<em class="nd-h">左</em><b class="nh-nm" style="--rc:${rar ? rar.color : '#ccc'}">${esc(d.name)}</b>${G.Elem.badge(l, 'in')}${brk ? '<em class="nh-brk">破損</em>' : ''}`);
    if (nh && nh.sil) UI.put(E.sil, nh.sil(l)); cls(E.L, 'brk', brk);
    // (it is not one of those put away)
    const i = G.player.weapons.indexOf(l), box = UI.el.wSlots; if (box) for (const b of box.querySelectorAll('.wslot')) b.classList.toggle('dl', i >= 0 && b.dataset.g === String(i));
  };
  let rlW = null, rlD = 0;
  H.tick = function () {
    const l = H.left(); if (!!l !== was || (l && l !== H._l) || (l && H._r !== G.player.weapon)) { was = !!l; H._l = l; H._r = G.player.weapon; UI.refreshWeapon(); }
    if (!E) return; cross(l); if (!l) return;
    const s = W.stats(l), c = H.count(l, s), on = l.reloading && l.reloadDur > 0;
    txt(E.n, c[0]); txt(E.mx, c[1] === '' ? '' : c[1] === '%' ? '%' : '/' + c[1]); cls(E.am, 'low', c[2]); cls(E.am, 'jp', c[0] === '過熱');
    cls(E.rl, 'on', !!on);
    if (on) {
      if (rlW !== l || rlD !== l.reloadDur) { rlW = l; rlD = l.reloadDur; const n = l.reloadPer > 0 && l.reloadMiss > 1 ? l.reloadMiss : 0; sty(E.rl, '--sw', n ? (l.reloadPer * n / l.reloadDur * 100).toFixed(2) + '%' : '0'); if (n) sty(E.rl, '--st', (100 / n).toFixed(3) + '%'); }
      sty(E.rs, 'transform', `scaleX(${U.clamp(1 - l.reloadT / l.reloadDur, 0, 1).toFixed(3)})`);
    } else rlW = null;
    const w = G.Dur.wears(l); cls(E.dur, 'off', !w); if (w) { const n = W.durInfo(l); sty(E.df, 'width', (n.k * 100).toFixed(1) + '%'); sty(E.df, '--nd', n.k > 0.5 ? '#DAD4C8' : n.k > 0.2 ? '#E9B45C' : '#FF5668'); }
  };
  // the two arcs. Each dims while its gun is loaded and is red while it is empty
  function cross(l) {
    cls(X.ch, 'dual', !!l); if (!l) return;
    const P = G.player, vf = Math.tan(THREE.MathUtils.degToRad(G.camera.fov) / 2), h = window.innerHeight / 2;
    for (const k of ['L', 'R']) {
      const w = k === 'L' ? l : P.weapon, s = W.stats(w), el = X[k], sp = D.spread(k) + (s.doubleShot > 0 ? 0.6 : 0);
      const r = Math.max(7, Math.round(6 + Math.tan(THREE.MathUtils.degToRad(sp) / 2) / vf * h)), many = (s.pellets || 1) > 1, q = many && s.duck ? W.DUCK : null;
      sty(el, '--r', Math.round(r * (q ? q[0] : 1)) + 'px'); sty(el, '--q', Math.round(r * (q ? q[1] : 1)) + 'px');
      cls(el, 'many', many); cls(el, 'rl', !!w.reloading); cls(el, 'out', !w.reloading && w.mag <= 0 && !s.heat || w.overheat > 0);
    }
    const o = P.sprinting && !D.runFire() ? 0.25 : 1; if (X.ch._op !== o) X.ch._op = o; X.ch.style.opacity = o;
  }
  const up0 = UI.update;
  UI.update = function () { const r = up0.apply(this, arguments); if (G.player && G.player.weapons && (was || D.can())) H.tick(); return r; };
})();
