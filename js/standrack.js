'use strict';
// What an ability fires in place of the weapon carried, told where that weapon is told (weapons.js W.standIns), and what is left of it under
// the sights.
//   the things held only as long as they are aimed (skillcast.js) and let go: レールガン, 誘導ミサイル, 迫撃砲, 投網, サッチェルチャージ, 支援砲撃's flare
//   the rack: one small mark for each round left and a thin line for the time, for whoever gives one (an entry's rack: () => ({ n, max, t, T }),
//   n null: the time alone). 爆撃 (js/para.js) and 作業用ロボット (js/engrobot.js) have their own, larger
(function () {
  const W = G.weapons, A = G.abilities, SC = G.SkillCast, U = G.U;
  // ---------------- in the hands while it is aimed, until its motion is over ----------------
  // (what it has to let go; gone as it goes off)
  const HELD = { sk_rail: () => 1, sk_net: () => 1, sk_mortar: (s) => 3 - (s && s.pts ? s.pts.length : 0), ult_satchel: () => 1, sk_missile: (s, sk) => (G.Para && sk ? G.Para.missiles(sk).n : 6) };
  const MOVES = { sk_rail: 'sk_rail', sk_rail_go: 'sk_rail', sk_net: 'sk_net', sk_net_go: 'sk_net', sk_mortar: 'sk_mortar', sk_missile: 'sk_missile', ult_satchel: 'ult_satchel' };
  const at = { f: -1, id: null, s: null };
  function now() {
    const f = G.game.frameN | 0; if (at.f === f) return at; at.f = f; at.id = at.s = null;
    const s = SC.now(); if (s && s.on && HELD[s.sk.id]) { at.id = s.sk.id; at.s = s; return at; }
    if (A.flareHeld && A.flareHeld()) { at.id = 'ult_barrage'; at.s = at; return at; }
    const c = G.CastAnim && G.CastAnim.current ? G.CastAnim.current() : null; if (c && MOVES[c.id]) at.id = MOVES[c.id];
    return at;
  }
  const def = () => G.SKILL_BY_ID[now().id || 'sk_rail'];
  W.standIns.push({ id: 'held', on: () => !!now().id, name: () => (at.id === 'ult_barrage' ? '発煙筒' : def().name), icon: () => def().icon,
    n: () => (!at.s ? 0 : at.id === 'ult_barrage' ? 1 : HELD[at.id](at.s, at.s.sk)), max: () => '' });

  // (連続射撃: its key once more puts the carbine away; its cooldown runs from there)
  SC.set({ sk_rapid: { k: 'finish', on: () => { const r = W.rapidLeft(), t = G.player.temps.get('sk_rapid'); return !!r && !r.pod && !!t && t.max - t.t > 0.4; }, rest: () => { const t = G.player.temps.get('sk_rapid'); return t ? t.t : 0; }, end: () => W.rapidStop() } });

  // ---------------- the rack ----------------
  const ROUND = 'M-3.4 11V-3.5C-3.4 -7.5 -1.6 -10 0 -12C1.6 -10 3.4 -7.5 3.4 -3.5V11Z';
  const row = (n) => { const w = Math.min(13, 150 / n); return Array.from({ length: n }, (q, i) => `<path transform="translate(${((i - (n - 1) / 2) * w).toFixed(1)} 0)" d="${ROUND}"/>`).join(''); };
  const cls = (e, k, on) => { const c = e._c || (e._c = {}); on = !!on; if (c[k] !== on) { c[k] = on; e.classList.toggle(k, on); } };
  let el = null;
  function rack() {
    const H = G.game.state === 'playing' ? W.standIn() : null, r = H && H.rack ? H.rack() : null;
    if (!r) { if (el) cls(el, 'on', false); return; }
    if (!el || !el.isConnected) {
      const hud = document.getElementById('hud'); if (!hud) return;
      el = document.createElement('div'); el.id = 'skrack'; el.innerHTML = '<svg viewBox="-80 -14 160 28"></svg><div><u></u></div>'; hud.appendChild(el); el._row = el.firstChild; el._bar = el.querySelector('u');
    }
    const none = r.n == null, max = none ? 0 : Math.max(r.max, r.n); cls(el, 'bare', none);
    if (el._max !== max) { el._max = max; el._row.innerHTML = max ? row(max) : ''; el._n = -1; }
    if (!none && el._n !== r.n) { el._n = r.n; const L = el._row.children; for (let i = 0; i < L.length; i++) cls(L[i], 'gone', i >= r.n); }
    const k = (U.clamp(r.t / r.T, 0, 1) * 100).toFixed(1) + '%'; if (el._k !== k) { el._k = k; el._bar.style.width = k; }
    cls(el, 'late', r.t <= Math.min(1.5, r.T * 0.3)); cls(el, 'on', true);
  }
  const up0 = W.update; W.update = function () { const v = up0.apply(this, arguments); rack(); return v; };
  W.rackOf = () => el;
})();
