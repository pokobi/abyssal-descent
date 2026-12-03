'use strict';
// The short calls on a wheel (PC): the ping's key (H, the wheel click) held brings up a ring of the six calls, the mouse pushed toward
// one picks it, and letting go sends it (alone, it is written in your own log, as the calls always are). Let go in the middle: nothing.
// A short press is the ping, as before (twice quickly: danger) - sent as the key comes up instead of as it goes down.
// The wheel is drawn as the item wheel is (ui.js wheelHtml) and, like it in a shared game, slows nothing; the view does not turn under it.
// With the pointer let out by Alt (freeptr.js) the pointer itself steers it.
// Also here, for that same Alt: a team-mate's card in a run (#coop-hud) opens their equipment (inspect.js), and the "click to return"
// card (core.js) is not put up while the pointer is out on purpose.
// A phone keeps its call button (team.js).
(function () {
  const K = G.Coop; if (!K) return;
  const doc = document, I = G.input, GM = () => G.game;
  const phone = () => doc.documentElement.classList.contains('m');
  const QUICK = ['了解', '待って', 'こっちへ', '助けて', 'ありがとう', '先に行く'];
  const svg = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
  const ICON = [
    // a tick
    svg('<path d="M5 12.6l4.4 4.4L19 7.4"/>'),
    // an hourglass
    svg('<path d="M7.4 3.6h9.2M7.4 20.4h9.2"/><path d="M8.4 3.6c0 4.6 7.2 5 7.2 8.4s-7.2 3.8-7.2 8.4M15.6 3.6c0 4.6-7.2 5-7.2 8.4s7.2 3.8 7.2 8.4"/>'),
    // an arrow down to a spot
    svg('<path d="M12 3.8v11.6M6.8 10.4 12 15.6l5.2-5.2"/><path d="M5.2 20.2h13.6"/>'),
    // the cross of a field dressing
    svg('<path d="M9.8 4h4.4v5.8H20v4.4h-5.8V20H9.8v-5.8H4V9.8h5.8z"/>'),
    // a heart
    svg('<path d="M12 19.6s-7.2-4.5-7.2-9.8A3.9 3.9 0 0 1 12 7.6a3.9 3.9 0 0 1 7.2 2.2c0 5.3-7.2 9.8-7.2 9.8z"/>'),
    // two chevrons, on ahead
    svg('<path d="M5.4 6.2 11.2 12l-5.8 5.8M12.4 6.2l5.8 5.8-5.8 5.8"/>'),
  ];
  const BUBBLE = svg('<path d="M4 4.6h16a1.2 1.2 0 0 1 1.2 1.2v9.4a1.2 1.2 0 0 1-1.2 1.2h-9.6l-4.6 3.8v-3.8H4a1.2 1.2 0 0 1-1.2-1.2V5.8A1.2 1.2 0 0 1 4 4.6z"/>');
  const CSS = `
  #iwheel.cw .iw-it span{display:grid;place-items:center;width:26px;height:26px;color:#dcc690}
  #iwheel.cw .iw-it svg,#iwheel.cw .iw-center svg{width:24px;height:24px;fill:none;stroke:currentColor;stroke-width:1.5;stroke-linecap:round;stroke-linejoin:round;overflow:visible;filter:drop-shadow(0 1px 1px rgba(0,0,0,.9))}
  #iwheel.cw .iw-it b{font:600 12px/1.1 var(--serif,serif);color:#e8dcc4;margin-top:3px;white-space:nowrap;text-shadow:0 1px 2px #000}
  #iwheel.cw .iw-it.sel span{color:#fff0c8}
  #iwheel.cw .iw-center{color:#cbb682}
  #iwheel.cw .iw-center svg{width:28px;height:28px}
  html.altp #coop-hud .ch-p,html.altp #coop-hall .hl-p:not(.me):not(.empty){pointer-events:auto;cursor:pointer;outline:1px solid rgba(201,164,92,.4);outline-offset:1px}
  html.altp #coop-hud .ch-p:hover,html.altp #coop-hall .hl-p:not(.me):not(.empty):hover{outline-color:rgba(240,216,158,.95);filter:brightness(1.15)}
  #iwheel.cw .iw-name{font:600 15px/1.2 var(--serif,serif);color:#f1e2bd;min-height:18px}
  `;
  const st = doc.createElement('style'); st.textContent = CSS; doc.head.appendChild(st);

  // ---------------- the wheel ----------------
  let cw = null;   // { el, vx, vy, sel }
  let mx = innerWidth / 2, my = innerHeight / 2;
  window.addEventListener('mousemove', (e) => { mx = e.clientX; my = e.clientY; }, true);
  function open() {
    if (cw || !G.ui || !G.ui.wheelHtml) return;
    const d = doc.createElement('div'); d.id = 'iwheel'; d.className = 'cw';
    d.innerHTML = G.ui.wheelHtml(QUICK.length, `<div>${BUBBLE}</div><div>合図</div>`, QUICK.map((q, i) => ({ rc: '#c9a45c', icon: ICON[i], sub: q })));
    G.ui.el.hud.appendChild(d);
    cw = { el: d, vx: 0, vy: 0, sel: -1 };
    try { G.sfx.ui('open'); } catch (e) { /* no sound now */ }
    steer(0, 0);
  }
  function steer(dx, dy) {
    if (!cw) return;
    if (I.free && !I.locked) { cw.vx = Math.max(-160, Math.min(160, mx - innerWidth / 2)); cw.vy = Math.max(-160, Math.min(160, my - innerHeight / 2)); }
    else { cw.vx = Math.max(-160, Math.min(160, cw.vx + dx)); cw.vy = Math.max(-160, Math.min(160, cw.vy + dy)); }
    let sel = -1;
    if (Math.hypot(cw.vx, cw.vy) > 28) { let a = Math.atan2(cw.vy, cw.vx) + Math.PI / 2; if (a < 0) a += Math.PI * 2; sel = Math.round(a / (Math.PI * 2) * QUICK.length) % QUICK.length; }
    if (sel === cw.sel) return;
    cw.sel = sel;
    cw.el.querySelectorAll('.iw-it, .iw-seg').forEach((e) => e.classList.toggle('sel', +e.dataset.i === sel));
    cw.el.querySelector('.iw-name').textContent = sel >= 0 ? QUICK[sel] : '';
  }
  // the call picked, or null (the middle)
  function close() { if (!cw) return null; const w = cw; cw = null; w.el.remove(); return w.sel >= 0 ? QUICK[w.sel] : null; }

  // ---------------- the ping's key: a short press pings, a long one is the wheel ----------------
  const HOLD = 220;
  let pr = null;   // { k: the key, t0 }
  const tut = () => !!(G.Tutorial && G.Tutorial.active);
  function pre() {
    const keys = G.BIND.ping || [];
    if (!keys.length) return;
    if (!pr && !K.chatting) { const k = keys.find((c) => I.pressed[c] && !(c === 'MouseMiddle' && tut())); if (k) pr = { k, t0: performance.now() }; }
    if (!pr) return;
    // (the team's ping, team.js, sees the press only as the key comes up short)
    for (const c of keys) if (!(c === 'MouseMiddle' && tut())) delete I.pressed[c];
    const busy = K.chatting || GM().state !== 'playing' || (G.abilities.wheelOpen && G.abilities.wheelOpen());
    if (I.keys[pr.k] && !busy) {
      if (!cw && !phone() && performance.now() - pr.t0 > HOLD) open();
      // (the mouse steers the wheel, not the view)
      if (cw) { steer(I.mx, I.my); I.mx = 0; I.my = 0; }
      return;
    }
    if (cw) { const q = close(); if (q && !busy && K.say) { K.say(q); try { G.sfx.ui('click'); } catch (e) { /* no sound now */ } } }
    else if (!busy && !I.keys[pr.k]) I.pressed[pr.k] = true;
    pr = null;
  }

  // ---------------- a team-mate's card in a run, with the pointer out ----------------
  function wireCards(el) {
    el.addEventListener('click', (e) => {
      if (!I.free) return;
      const card = e.target.closest && e.target.closest('.ch-p'); if (!card) return;
      const i = [...el.querySelectorAll('.ch-p')].indexOf(card), rp = [...K.players.values()].filter((p) => p.id !== K.id)[i];
      if (!rp || !K.Inspect) return;
      e.stopPropagation(); K.Inspect.open(rp.id);
    });
  }
  // the "click to return" card: not while the pointer is out on purpose
  G.on('freeptr', (on) => { K.noBack = !!on; if (on && K.backEl && K.backEl.style.display === 'flex') K.backEl.style.display = 'none'; });

  // ---------------- installed once the team's part is (core.js start -> team.js installTeam, which wraps the player's update) ----------------
  const boot = () => {
    const P = G.player;
    if (!K._teamHook || !P || !P.update || !K.hudEl) { setTimeout(boot, 200); return; }
    const inner = P.update;
    P.update = function (dt) { try { pre(); } catch (e) { console.error(e); } return inner.call(this, dt); };
    wireCards(K.hudEl);
  };
  boot();
  // (the game left play with the wheel up - a menu, a fall: it goes, sending nothing)
  setInterval(() => { if (cw && GM().state !== 'playing') close(); }, 100);
  K.CallWheel = { QUICK, isOpen: () => !!cw, sel: () => (cw ? cw.sel : -1) };
})();
