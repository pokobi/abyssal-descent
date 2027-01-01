'use strict';
// The thin arcs round the sights, one family of them: on the left what guards you (近接防御, 防弾盾), underneath the class's own (連斬, 一点集中,
// 全力疾走), on the right what the gun or the pack runs on (the heat; the fuel is js/para.js's own). css/sights.css, on PC and phone alike.
// make(id, side): the element, hung on the HUD; set(el, k): how full, 0-1; on(el, class, yes): a class, written only when it changes.
(function () {
  const G = window.G, SA = (G.Sights = {});
  const D2 = Math.PI / 180, pt = (r, a) => `${(r * Math.cos(a * D2)).toFixed(1)} ${(r * Math.sin(a * D2)).toFixed(1)}`;
  // (an arc from angle a to b, 0 to the right and 90 down)
  const arc = (r, a, b) => `M${pt(r, a)} A${r} ${r} 0 0 ${b > a ? 1 : 0} ${pt(r, b)}`;
  const SIDE = { left: [150, 210], under: [120, 60], right: [30, -30] };
  const path = (c, d) => `<path class="${c}" d="${d}" pathLength="100"/>`;
  SA.make = function (id, side, o) {
    const el = document.createElement('div'), [a, b] = SIDE[side], d = arc(100, a, b); el.id = id; el.className = 'sga ' + side; o = o || {};
    el.innerHTML = `<svg viewBox="-120 -120 240 240">${path('sa-edge', d) + path('sa-bed', d) + path('sa-fill', d)}${o.mark ? path('sa-mark', d) : ''}${o.thin ? path('sa-thin', arc(110, a, b)) : ''}</svg>${o.text ? '<b></b>' : ''}`;
    el._f = el.querySelector('.sa-fill'); el._th = el.querySelector('.sa-thin'); el._b = el.querySelector('b');
    if (o.mark) el.querySelector('.sa-mark').style.strokeDasharray = `0 ${o.mark * 100 - 0.8} 1.6 200`;
    const hud = document.getElementById('hud'); if (hud) hud.appendChild(el);
    return el;
  };
  const dash = (p, v) => { if (p && p._v !== v) { p._v = v; p.style.strokeDasharray = v; } };
  const pc = (k) => (Math.max(0, Math.min(1, k)) * 100).toFixed(1);
  SA.set = (el, k) => dash(el._f, pc(k) + ' 200');
  // (the hairline outside it: from where the arc begins, or drawing in to its middle)
  SA.thin = (el, k, mid) => { const v = +pc(k); dash(el._th, mid ? `0 ${(50 - v / 2).toFixed(1)} ${v.toFixed(1)} 200` : v + ' 200'); };
  SA.text = (el, s) => { if (el._b && el._b._t !== s) { el._b._t = s; el._b.textContent = s; } };
  SA.on = (el, c, yes) => { const m = el._c || (el._c = {}); yes = !!yes; if (m[c] !== yes) { m[c] = yes; el.classList.toggle(c, yes); } };
})();
