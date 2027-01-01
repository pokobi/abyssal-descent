'use strict';
// What a small word on a card (labels.js) means in numbers: Alt held, for the card nearest the mouse; the mouse on the word itself; a
// finger on it, on a phone. One box over whatever screen is up. Its lines are LB.SAY; held against the damage by tests/labels_check.js.
(function () {
  const LB = G.Labels, doc = document.documentElement; if (!LB || !document.addEventListener) return;
  const phone = () => doc.classList.contains('m') || doc.classList.contains('sp');
  let box = null, mx = innerWidth / 2, my = innerHeight / 2, alt = false, at = null, tapT = 0;
  const seen = (e) => { const r = e.getBoundingClientRect(); return r.width > 2 && r.height > 2 && r.right > 0 && r.bottom > 0 && r.left < innerWidth && r.top < innerHeight && (!e.checkVisibility || e.checkVisibility({ opacityProperty: true, visibilityProperty: true })); };
  const chips = () => [...document.querySelectorAll('.lb[data-lb]')].filter(seen);
  const shut = () => { at = null; if (box) box.style.display = 'none'; };
  // the words that stand in one row with c, each once
  function open(c) {
    const row = [...c.parentElement.children].filter((e) => e.dataset && e.dataset.lb && LB.SAY[e.dataset.lb]), ks = [...new Set(row.map((e) => e.dataset.lb))]; if (!ks.length) return shut();
    if (!box) { box = document.createElement('div'); box.id = 'lb-note'; document.body.appendChild(box); }
    const id = ks.join(); if (box._id !== id) { box._id = id; box.innerHTML = ks.map((k) => `<div><b>${LB.KIND[k]}</b>${LB.SAY[k].map((t) => `<p>${G.U.descHTML(t)}</p>`).join('')}</div>`).join(''); }
    at = c; box.style.display = 'block';
    const r = row[0].getBoundingClientRect(), b = box.getBoundingClientRect(), gap = 8;
    const x = Math.max(8, Math.min(innerWidth - b.width - 8, r.left)), y = r.bottom + gap + b.height < innerHeight - 8 ? r.bottom + gap : Math.max(8, r.top - gap - b.height);
    box.style.left = Math.round(x) + 'px'; box.style.top = Math.round(y) + 'px';
  }
  function nearest() {
    let best = null, bd = 1e9; for (const c of chips()) { if (!LB.SAY[c.dataset.lb]) continue; const r = c.getBoundingClientRect(), d = Math.hypot(Math.max(r.left - mx, 0, mx - r.right), Math.max(r.top - my, 0, my - r.bottom)); if (d < bd) { bd = d; best = c; } }
    return best;
  }
  LB.noteShut = shut; LB.noteOpen = open;
  const isAlt = (e) => e.code === 'AltLeft' || e.code === 'AltRight';
  // (the card may go, or another come, while it is held)
  function tick() { if (!alt) return; const c = nearest(); if (c) open(c); else shut(); requestAnimationFrame(tick); }
  addEventListener('keydown', (e) => { if (!isAlt(e) || e.repeat || phone() || (e.target && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName))) return; if (!nearest()) return; e.preventDefault(); if (!alt) { alt = true; tick(); } }, true);
  addEventListener('keyup', (e) => { if (isAlt(e) && alt) { e.preventDefault(); alt = false; shut(); } }, true);
  addEventListener('blur', () => { alt = false; shut(); });
  addEventListener('mousemove', (e) => { mx = e.clientX; my = e.clientY; if (alt || phone()) return; const c = e.target && e.target.closest ? e.target.closest('.lb[data-lb]') : null; if (c) { if (c !== at) open(c); } else if (at) shut(); }, { passive: true });
  document.addEventListener('pointerdown', (e) => {
    if (!phone()) return; const c = e.target.closest ? e.target.closest('.lb[data-lb]') : null; if (!c || !LB.SAY[c.dataset.lb]) return shut();
    tapT = performance.now(); const on = at === c; if (on) shut(); else open(c);
  }, true);
  // (the tap was the word's alone, not the card's under it)
  document.addEventListener('click', (e) => { if (phone() && performance.now() - tapT < 500 && e.target.closest && e.target.closest('.lb[data-lb]')) { e.stopPropagation(); e.preventDefault(); } }, true);
})();
