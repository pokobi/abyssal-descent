'use strict';
// The PC's screens of the hall of descent, made of the shared parts (js/nui.js, css/nui.css; what is only theirs, the row of menus at the
// top right among it: css/nui_hall.css): the firing range. What the targets are and what is kept of it is js/lobby.js's; a phone draws
// js/hallui.js's own.
(function () {
  const L = G.Lobby, N = G.NUI; if (!L || !N || !N.on) return;
  const Z = (G.NuHall = {});
  const U = G.U, esc = N.esc, sfx = (k) => G.sfx.ui(k);
  const pull = () => { if (G.sfx.mech) G.sfx.mech('boltBack', 0, 0.9); else sfx('click'); };

  // ---------------- the hall behind a screen ----------------
  // its signs (the names over the stations, the difficulty over the lift, the board in it) are away while one is up: read through the veil,
  // they lay in that screen's own lists. A sign is a drawing of its own, not lit and not in the fog (js/props.js label, js/lobby.js board)
  let away = [], was = false; const root = document.documentElement.classList;
  const isSign = (m) => { const t = m.visible && m.material && m.material.map; return !!(t && t.isCanvasTexture && t.userData.own && !m.material.toneMapped && !m.material.fog); };
  Z.signs = (up) => { for (const m of away) m.visible = true; away = []; const w = G.world; if (up && w && w.lobby && w.group) w.group.traverse((m) => { if (isSign(m)) away.push(m); }); for (const m of away) m.visible = false; return away.length; };
  new MutationObserver(() => { const up = root.contains('nu-up'); if (up !== was) { was = up; Z.signs(up); } }).observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });

  // ---------------- the firing range ----------------
  // the three targets, drawn: a post and its board of a body, the plates over it, the heart that shines
  const BODY = '<path d="M50 96V74M30 97h40"/><path d="M50 10a9.5 9.5 0 0 1 9.5 9.5c0 4-1.8 6.8-4 8.6l1 3.4c8 1 13.500 5 14.500 11l2.500 26-6 6H32.500l-6-6 2.500-26c1-6 6.500-10 14.500-11l1-3.400c-2.200-1.800-4-4.600-4-8.600A9.500 9.500 0 0 1 50 10z"/>';
  const PIC = {
    plain: `${BODY}<path d="M43 47h14M43 55h14" opacity=".5"/>`,
    armored: `${BODY}<path class="f" d="M34 40l16-5 16 5-2 20-14 8-14-8z"/><path class="f" d="M41 15.500h18v6l-9 4-9-4z"/>`,
    weak: `${BODY}<circle class="g" cx="50" cy="48" r="7.500"/><circle cx="50" cy="48" r="13" opacity=".6"/>`,
  };
  Z.range = function (close) {
    const R = L.RANGE;
    const s = G.ui.screen(N.page({ id: 'range', cls: 'nl', title: '試し撃ちの場', veil: 'still',
      body: `<div class="nl-range nu-in"><h3>的の種類</h3><div class="nl-kinds">${R.KINDS.map((k) => `<button class="nl-kind" data-kind="${k}" tabindex="-1">${N.LAMP}<svg viewBox="0 0 100 100" aria-hidden="true">${PIC[k] || BODY}</svg><b>${esc(R.KIND[k].name)}</b><span>${esc(R.KIND[k].desc)}</span></button>`).join('')}</div>
        <h3>的の強さ</h3><div class="nl-pows">${R.POWERS.map((n) => `<button class="nl-pow" data-pow="${n}" tabindex="-1">${N.LAMP}<small>エリア</small><b>${n}</b><span>HP ${U.fmt(L.dummyHp(n))}</span></button>`).join('')}</div>
        <div class="nl-sws"><button class="nl-sw" data-sw="inf" tabindex="-1">${N.LAMP}<b>弾を減らさない</b><i><s></s></i></button><button class="nl-sw" data-sw="nocd" tabindex="-1">${N.LAMP}<b>クールタイムなし</b><span></span><i><s></s></i></button></div></div>
        ${G.Armory ? `<div class="nl-foot">${N.btn({ id: 'hs-rack', label: '武器棚を開く' })}</div>` : ''}<div class="nl-out">${N.btn({ id: 'hs-back', label: G.HallUI ? G.HallUI.leaveWord(close) : '閉じる', key: 'Esc', tip: 'data-esc' })}</div>` }), 'nu-scr dim');
    const paint = () => {
      const c = L.range();
      for (const b of s.querySelectorAll('.nl-kind')) b.classList.toggle('on', b.dataset.kind === c.kind);
      for (const b of s.querySelectorAll('.nl-pow')) b.classList.toggle('on', +b.dataset.pow === c.power);
      for (const b of s.querySelectorAll('.nl-sw')) b.classList.toggle('set', !!c[b.dataset.sw]);
      const t = c.nocd ? '' : `最大${L.HALL_CD}秒`, e = s.querySelector('[data-sw=nocd] > span'); if (e.textContent !== t) e.textContent = t;
    };
    s.onclick = (e) => {
      const b = e.target.closest('button'); if (!b) return; const c = L.range();
      if (b.dataset.kind) { if (b.dataset.kind === c.kind) return; pull(); L.setRange({ kind: b.dataset.kind }); paint(); }
      else if (b.dataset.pow) { if (+b.dataset.pow === c.power) return; pull(); L.setRange({ power: +b.dataset.pow }); paint(); }
      else if (b.dataset.sw) { pull(); L.setRange({ [b.dataset.sw]: !c[b.dataset.sw] }); paint(); }
      else if (b.id === 'hs-rack') { sfx('click'); G.Armory.open(close); }
      else if (b.id === 'hs-back') { sfx('back'); close(); }
    };
    paint(); return s;
  };
})();
