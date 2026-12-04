'use strict';
// The hall of descent's row of menus, at the top right while you walk the hall: a sign for each screen its stations open (difficulty,
// class, merits, codex, firing range, training, friends) and for the bag and the settings, each with its key, Alt+1 to Alt+9 from the left.
// On a PC, Alt held lets the pointer out of its lock (freeptr.js): the row lights up with its names and is clicked; let go, the view is yours again.
// In a run the row is only there while Alt is held, and holds what a phone has its own buttons for: the bag and the pause menu.
// On a phone the same row is a set of buttons in the hall, put where the phone's own buttons and the HUD leave room.
// Nothing here is of the shared game: the friends' sign opens what the hall's bell opens (lobby.js stations, which a shared game may
// have taken over through its hooks).
(function () {
  const L = G.Lobby; if (!L) return;
  const doc = document, GM = () => G.game, I = G.input;
  const phone = () => doc.documentElement.classList.contains('m');

  // ---------------- the signs: line drawings in the HUD's old gold, as the phone's buttons are drawn (mobile.js) ----------------
  const svg = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
  // a cog: eight square teeth round a rim, and its hub
  const cog = (() => {
    const n = 8, r0 = 6.9, r1 = 9.4, pts = [];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2, w = Math.PI / n;
      for (const [da, r] of [[-w * 0.92, r0], [-w * 0.48, r1], [w * 0.48, r1], [w * 0.92, r0]]) pts.push([12 + Math.cos(a + da) * r, 12 + Math.sin(a + da) * r]);
    }
    return '<path d="M' + pts.map((p) => p[0].toFixed(2) + ' ' + p[1].toFixed(2)).join('L') + 'z"/><circle cx="12" cy="12" r="3"/>';
  })();
  const ICON = {
    // a standing stone: its round head, the step it stands on, the cut lines of its text
    stele: svg('<path d="M7.2 20.2V8.8a4.8 4.8 0 0 1 9.6 0v11.4"/><path d="M4.6 20.4h14.8"/><path d="M9.8 10.4h4.4M9.8 13.3h4.4M9.8 16.2h2.6" opacity=".7"/>'),
    // two swords crossed: blades, guards, grips, pommels
    armory: svg('<path d="M3.6 3.2l3.4.5 9.2 9.2-2.8 2.8-9.2-9.2z"/><path d="M20.4 3.2l-3.4.5-9.2 9.2 2.8 2.8 9.2-9.2z"/><path d="M12.4 17.6l5.2-5.2M11.6 17.6l-5.2-5.2"/><path d="M16.2 16.2l2.6 2.6M7.8 16.2l-2.6 2.6"/><circle cx="19.5" cy="19.5" r="1" class="f"/><circle cx="4.5" cy="19.5" r="1" class="f"/>'),
    // a medal on its ribbon, a star struck in it
    merit: svg('<path d="M8.2 2.8l2.6 6.6M15.8 2.8l-2.6 6.6"/><circle cx="12" cy="15" r="5.7"/><path class="f" d="M12 11.7l1 2.05 2.25.32-1.63 1.58.39 2.24L12 16.84l-2.01 1.05.39-2.24-1.63-1.58 2.25-.32z"/>'),
    // an open book: its two leaves, the spine, a few lines
    codex: svg('<path d="M12 6.6C10 5.2 7 4.8 3.4 5.2v13.2c3.6-.4 6.6 0 8.6 1.4 2-1.4 5-1.8 8.6-1.4V5.2c-3.6-.4-6.6 0-8.6 1.4z"/><path d="M12 6.6v13.2"/><path d="M5.9 8.7c1.4-.1 2.7 0 3.8.4M5.9 11.7c1.4-.1 2.7 0 3.8.4M14.3 9.1c1.1-.4 2.4-.5 3.8-.4M14.3 12.1c1.1-.4 2.4-.5 3.8-.4" opacity=".6"/>'),
    // a round target on its legs, one hole near the middle
    range: svg('<circle cx="12" cy="10.4" r="7.2"/><circle cx="12" cy="10.4" r="3.9"/><circle cx="12.9" cy="9.7" r="1.15" class="f"/><path d="M8.4 16.6l-1.8 4.8M15.6 16.6l1.8 4.8"/>'),
    // a closed book of instructions: its boards, the spine's line, two lines on the cover, a ribbon marker hanging out
    training: svg('<path d="M6 3.4h11.2a1.2 1.2 0 0 1 1.2 1.2v13.2H7.2A1.6 1.6 0 0 0 5.6 19.4V4.8A1.4 1.4 0 0 1 6 3.4z"/><path d="M5.6 19.4a1.6 1.6 0 0 0 1.6 1.6h11.2v-3.2"/><path d="M8.6 3.4v14.4" opacity=".6"/><path d="M11 8h4.8M11 10.8h4.8" opacity=".7"/><path d="M14.2 17.8v4.4l1.3-1 1.3 1v-4.4" class="f"/>'),
    // two people, the one behind a little fainter
    bell: svg('<circle cx="9.2" cy="8.2" r="3.1"/><path d="M3.4 19.8c.4-3.6 2.7-5.7 5.8-5.7s5.4 2.1 5.8 5.7"/><path d="M15.2 5.6a2.7 2.7 0 1 1 1.2 5.2M16.6 13.9c2.4.3 3.9 2.2 4.2 5" opacity=".75"/>'),
    // a satchel: flap, strap, buckle (the phone's bag button)
    bag: svg('<path d="M4.2 9.4h15.6v10.4a1.2 1.2 0 0 1-1.2 1.2H5.4a1.2 1.2 0 0 1-1.2-1.2z"/><path d="M4.2 9.4 6 5.6h12l1.8 3.8"/><path d="M8.6 5.6V3.8h6.8v1.8"/><path d="M10 9.4v3.8h4V9.4"/>'),
    settings: svg(cog),
    // two bars (the phone's pause button)
    pause: svg('<path d="M8.6 5.4v13.2M15.4 5.4v13.2" stroke-width="2.4"/>'),
  };
  // (the guide's station, by the name the hall's screens and its name boards ask for: the same closed book)
  ICON.guide = ICON.training;
  // (the same drawings for the hall's screens: their headings and buttons, js/hallui.js)
  L.ICON = ICON;

  // ---------------- what the row holds ----------------
  const station = (id) => () => { const s = L.stations.find((x) => x.id === id); if (s) s.open(); };
  function openBag() {
    const gm = GM(); if (!G.InvUI || G.InvUI.isOpen()) return;
    if (gm.state !== 'playing') { gm.state = 'playing'; G.ui.clearScreen(); }
    G.InvUI.open(null);
  }
  function openSettings() {
    const gm = GM();
    if (gm.state === 'playing') { gm.state = 'modal'; I.exitLock(); }
    const back = () => { G.sfx.ui('click'); L.closeUI(); }; back.hallCloses = true; // (its button says 閉じる: back to the hall)
    G.sfx.ui('open'); G.ui.settings(back);
  }
  function openPause() {
    const gm = GM(); if (gm.state !== 'playing') return;
    gm.state = 'paused'; I.exitLock(); G.ui.statusOverlay(false); G.ui.pause();
  }
  // run: in a run too (the rest are the hall's stations); hall: false = not in the hall
  const ITEMS = [
    { id: 'stele', name: '難易度' },
    { id: 'armory', name: 'クラス' },
    { id: 'merit', name: '功績', only: () => !!(G.Meta && G.Meta.openTable) },
    { id: 'codex', name: '図鑑' },
    { id: 'range', name: '試し撃ち' },
    { id: 'training', name: '手引き' },
    { id: 'bell', name: 'フレンド' },
    // (a phone has its bag button at the top right already, beside this row)
    { id: 'bag', name: '持ち物', open: openBag, only: () => !phone(), run: true },
    { id: 'settings', name: '設定', open: openSettings },
    { id: 'pause', name: 'ポーズ', open: openPause, run: true, hall: false },
  ];
  const inRun = () => { const gm = GM(); return !!gm && !!gm.run && !L.active && gm.state !== 'title'; };
  const list = () => { const run = inRun(); return ITEMS.filter((it) => (run ? it.run : it.hall !== false) && (!it.only || it.only())).slice(0, 9); };
  const FP = () => G.FreePtr;
  const held = () => !!(FP() && FP().on());

  // ---------------- the look ----------------
  const CSS = `
  #lbar{position:absolute;right:22px;top:14px;display:none;align-items:flex-start;gap:5px;pointer-events:none;font-family:var(--serif);opacity:.5;transition:opacity .16s;z-index:2}
  #lbar.on{display:flex}
  #lbar.alt{opacity:1}
  #lbar::before{content:'';position:absolute;left:-26px;right:-16px;top:-14px;bottom:-14px;z-index:-1;opacity:0;transition:opacity .16s;pointer-events:none;
    background:radial-gradient(ellipse 62% 70% at 58% 42%,rgba(7,6,4,.62),rgba(7,6,4,.3) 62%,rgba(7,6,4,0))}
  #lbar.alt::before{opacity:1}
  #lbar .lb-i{position:relative;width:44px;display:flex;flex-direction:column;align-items:center;cursor:pointer}
  #lbar.alt .lb-i{pointer-events:auto}
  #lbar .lb-ic{box-sizing:border-box;width:40px;height:40px;display:grid;place-items:center;color:#dcc690;
    background-image:var(--t-tl),var(--t-tr),var(--t-br),var(--t-bl),radial-gradient(ellipse at 50% 30%,rgba(54,48,40,.7),rgba(9,8,6,.86));
    background-position:left 1px top 1px,right 1px top 1px,right 1px bottom 1px,left 1px bottom 1px,0 0;background-repeat:no-repeat;background-color:rgba(12,10,8,.88);border-radius:3px;
    box-shadow:inset 0 2px 6px rgba(0,0,0,.8),0 0 0 1px rgba(170,138,84,.46),0 0 0 2px rgba(0,0,0,.6);transition:color .12s,box-shadow .12s}
  #lbar .lb-ic svg{width:24px;height:24px;fill:none;stroke:currentColor;stroke-width:1.45;stroke-linecap:round;stroke-linejoin:round;overflow:visible;filter:drop-shadow(0 1px 1px rgba(0,0,0,.9))}
  #lbar .lb-ic svg .f{fill:currentColor;stroke:none}
  #lbar .lb-k{margin-top:5px;font:600 12px/1 var(--display);color:#cbb682;text-shadow:0 1px 2px #000,0 0 4px #000;white-space:nowrap}
  /* the key held for all of them, once, at the row's left end, as a key cap on the line of the numbers */
  #lbar .lb-alt{display:flex;flex-direction:column;align-items:center;margin-right:3px}
  #lbar .lb-alt::before{content:'';height:42px}
  #lbar .lb-alt b{padding:2px 5px 1px;font:600 12px/1 var(--display);letter-spacing:.08em;color:#cbb682;text-shadow:0 1px 2px #000;border-radius:2px;
    background:linear-gradient(180deg,rgba(40,34,26,.9),rgba(14,12,9,.9));box-shadow:inset 0 0 0 1px rgba(201,164,92,.5),0 1px 0 #000,0 0 0 1px rgba(0,0,0,.6)}
  #lbar.alt .lb-alt b{color:#1b1307;text-shadow:0 1px 0 rgba(255,240,200,.45);background:linear-gradient(180deg,#e6c680,#b68f42 52%,#8c6828);box-shadow:inset 0 0 0 1px rgba(255,246,214,.7),0 1px 0 #2a1c08}
  #lbar .lb-n{margin-top:4px;font:600 12px/1.1 var(--serif);letter-spacing:.02em;color:#efe2c4;text-shadow:0 1px 2px #000,0 0 6px #000;white-space:nowrap;opacity:0;transition:opacity .12s}
  #lbar.alt .lb-n{opacity:.9}
  #lbar.alt .lb-i:hover .lb-n{opacity:1;color:#fff3d6}
  #lbar.alt .lb-i:hover .lb-ic{color:#fff0c8;box-shadow:inset 0 2px 6px rgba(0,0,0,.8),0 0 0 1px rgba(236,212,154,.95),0 0 0 2px rgba(0,0,0,.6),0 0 14px rgba(201,164,92,.35)}
  #lbar.alt .lb-i:active .lb-ic{transform:translateY(1px)}
  #lbar .lb-i.hit .lb-ic{animation:lbHit .24s ease-out}
  @keyframes lbHit{0%{color:#fff;box-shadow:inset 0 2px 6px rgba(0,0,0,.8),0 0 0 1px #fff0c8,0 0 0 2px rgba(0,0,0,.6),0 0 18px rgba(236,212,154,.6)}}
  /* a run: the bag and the pause menu, under the coins and the time, no keys of their own */
  #lbar.run .lb-k,#lbar.run .lb-alt{display:none}
  /* the phone: the phone's own round buttons (mobile.css .mb.sys), placed and sized by place() */
  html.m #lbar{right:auto;left:var(--lbx,0px);top:var(--lby,0px);gap:var(--lbg,4px);opacity:1}
  html.m #lbar::before{display:none}
  html.m #lbar .lb-i{width:var(--lbs,40px);pointer-events:auto;touch-action:none}
  html.m #lbar .lb-ic{width:var(--lbs,40px);height:var(--lbs,40px);border-radius:50%;color:#e2cd9c;
    background:radial-gradient(circle at 50% 32%,rgba(40,35,28,.74),rgba(12,10,8,.74) 70%);border:1.5px solid rgba(201,164,92,.62);
    box-shadow:inset 0 0 0 2px rgba(0,0,0,.45),inset 0 0 0 3px rgba(201,164,92,.16),0 2px 8px rgba(0,0,0,.55)}
  html.m #lbar .lb-ic svg{width:56%;height:56%;stroke-width:1.7}
  html.m #lbar .lb-i.press .lb-ic{background:radial-gradient(circle at 50% 40%,rgba(120,100,64,.62),rgba(30,24,16,.7) 70%);transform:scale(.93)}
  html.m #lbar .lb-k, html.m #lbar .lb-alt{display:none}
  html.m #lbar .lb-n{opacity:.85;margin-top:2px;font-size:var(--lbf,9px)}
  html.m #lbar.nonames .lb-n{display:none}
  `;
  const st = doc.createElement('style'); st.textContent = CSS; doc.head.appendChild(st);

  const bar = doc.createElement('div'); bar.id = 'lbar';
  (doc.getElementById('hud') || doc.body).appendChild(bar);
  let sig = '';
  function build() {
    const ls = list(), s = ls.map((it) => it.id).join();
    if (s === sig) return; sig = s;
    const h = '<div class="lb-alt"><b>Alt</b></div>' + ls.map((it, i) => `<div class="lb-i" data-id="${it.id}"><div class="lb-ic">${ICON[it.id]}</div><div class="lb-k">${i + 1}</div><div class="lb-n">${it.name}</div></div>`).join('');
    if (G.ui && G.ui.put) G.ui.put(bar, h); else bar.innerHTML = h; // (in place: a sign that stays is the same node)
  }
  build();

  // ---------------- using one ----------------
  // the hall in play, standing (not going down the shaft, not the training, not the title)
  const inHall = () => { const gm = GM(); return !!gm && L.active && !gm.transitioning && !(L.liftState && L.liftState().going); };
  function use(id) {
    const it = list().find((x) => x.id === id); if (!it) return false;
    const gm = GM();
    if (gm.state !== 'playing') return false;
    // (the Alt hold ends here: its screen takes over from it, opened as walking up to the station and using it opens it)
    if (held()) FP().end(false);
    (it.open || station(it.id))();
    // (nothing came up over the game: the view back)
    if (gm.state === 'playing' && !I.locked && !phone()) I.requestLock();
    refresh();
    return true;
  }
  bar.addEventListener('click', (e) => {
    if (phone()) return;
    const el = e.target.closest && e.target.closest('.lb-i'); if (!el || !held()) return;
    e.preventDefault();
    el.classList.remove('hit'); void el.offsetWidth; el.classList.add('hit');
    use(el.dataset.id);
  });
  // a phone: the press is the button's own (the look and the stick under it are not touched), and it acts when the finger lets go on it
  for (const t of ['pointerdown', 'touchstart', 'mousedown']) bar.addEventListener(t, (e) => { if (phone()) e.stopPropagation(); });
  bar.addEventListener('pointerdown', (e) => { if (!phone()) return; const el = e.target.closest('.lb-i'); if (el) { el.classList.add('press'); el._pid = e.pointerId; } });
  bar.addEventListener('pointerup', (e) => {
    if (!phone()) return; e.stopPropagation();
    for (const b of bar.querySelectorAll('.lb-i.press')) b.classList.remove('press');
    const el = e.target.closest('.lb-i'); if (!el || el._pid !== e.pointerId) return; el._pid = null;
    if (inHall()) use(el.dataset.id);
  });
  bar.addEventListener('pointercancel', () => { for (const b of bar.querySelectorAll('.lb-i.press')) b.classList.remove('press'); });

  // ---------------- Alt ----------------
  // Alt held is freeptr.js's (the pointer out of its lock, the game going on); here only Alt+1..9 in the hall, each sign from the left.
  window.addEventListener('keydown', (e) => {
    if (phone() || !L.active || !e.altKey) return;
    const m = /^Digit([1-9])$/.exec(e.code); if (!m) return;
    e.preventDefault();
    // (the number is not also a weapon's key: input.js has taken it down already)
    delete I.pressed[e.code]; I.keys[e.code] = false;
    if (e.repeat || !inHall()) return;
    const it = list()[+m[1] - 1]; if (it) use(it.id);
  }, true);

  // ---------------- shown or not, and where ----------------
  function refresh() {
    const gm = GM(), alt = held(), hudOn = !G.ui.el.hud.classList.contains('hidden');
    const portrait = phone() && innerHeight > innerWidth;
    const hall = inHall() && !portrait && (gm.state === 'playing' || alt) && hudOn;
    // a run: only while Alt is held (a phone has its own bag and pause buttons)
    const run = !hall && alt && !phone() && inRun() && hudOn;
    const on = hall || run;
    if (on) build();
    bar.classList.toggle('on', on);
    bar.classList.toggle('alt', alt);
    bar.classList.toggle('run', run);
    // (in a run, under the coins and the time at the top right)
    if (run) { const tr = doc.getElementById('hud-tr'), r = tr && tr.getClientRects().length ? tr.getBoundingClientRect() : null; bar.style.top = Math.round(r && r.height ? r.bottom + 12 : 14) + 'px'; }
    else if (bar.style.top) bar.style.top = '';
    if (on && phone()) place();
  }
  // A phone: the row goes along the top between the HUD's top left (the area's name and the task) and the phone's buttons at the top
  // right; where that is too narrow for buttons a finger can press, it goes on the next line down, left of the weapon panel.
  let placed = '';
  function place() {
    const W = innerWidth, H = innerHeight, n = bar.querySelectorAll('.lb-i').length; if (!n) return;
    const u = parseFloat(getComputedStyle(doc.documentElement).getPropertyValue('--u')) || H / 360;
    const box = (el) => { if (!el || !el.getClientRects().length) return null; const r = el.getBoundingClientRect(); return r.width && r.height ? r : null; };
    const tl = box(doc.getElementById('hud-tl')), safeL = tl ? tl.left - 10 * u : 0, gap = 4 * u, edge = 8 * u, nameH = 12 * u;
    let right = W - edge, topB = 0;
    for (const el of doc.querySelectorAll('#m-btns .mb, #coop-qbtn')) { const r = box(el); if (r && r.top < H * 0.2 && r.left > W * 0.4) { right = Math.min(right, r.left - edge); topB = Math.max(topB, r.bottom); } }
    let left = safeL + 10 * u, tlB = 0;
    for (const id of ['area-title', 'area-sub', 'objective']) { const r = box(doc.getElementById(id)); if (r && r.top < H * 0.25) { left = Math.max(left, r.right + edge); tlB = Math.max(tlB, r.bottom); } }
    const br = box(doc.getElementById('hud-br'));
    const fit = (a, b) => Math.min(40 * u, (b - a - gap * (n - 1)) / n);
    // the top line, its names under the buttons only where they stay clear of the weapon panel
    let y = 5 * u, s = fit(left, right), names = true;
    const clearBr = (x1, yb) => !br || x1 < br.left - 4 || yb < br.top - 2;
    if (s >= 34 * u && !clearBr(right, y + s + nameH)) names = false;
    if (s < 34 * u) {
      // the next line down: under both tops, left of the weapon panel
      y = Math.max(tlB, topB) + 6 * u;
      const r2 = br && br.top < y + s + nameH ? br.left - edge : right;
      s = fit(safeL + 10 * u, r2); right = r2; names = true;
    }
    s = Math.max(28, Math.floor(s));
    const x = Math.round(right - (s * n + gap * (n - 1)));
    const key = [x, y, s, names].join();
    if (key === placed) return; placed = key;
    const st2 = bar.style;
    st2.setProperty('--lbx', x + 'px'); st2.setProperty('--lby', Math.round(y) + 'px'); st2.setProperty('--lbs', s + 'px'); st2.setProperty('--lbg', Math.round(gap) + 'px'); st2.setProperty('--lbf', Math.max(9, Math.round(9 * u)) + 'px');
    bar.classList.toggle('nonames', !names);
  }
  let lastT = 0;
  function loop(t) {
    requestAnimationFrame(loop);
    // (a few times a second is enough to follow the game's state; at once while Alt is held)
    if (!held() && t - lastT < 120) return;
    lastT = t;
    try { refresh(); } catch (e) { console.warn('lobby bar', e); }
  }
  requestAnimationFrame(loop);
  G.on('freeptr', () => { try { refresh(); } catch (e) { console.warn('lobby bar', e); } });
  window.addEventListener('resize', () => { placed = ''; });

  // for the tests and other scripts: the row as it stands, Alt's hold, a sign used as a press of it
  L.bar = { el: bar, list: () => list().map((it, i) => ({ id: it.id, name: it.name, key: 'Alt+' + (i + 1) })), alt: held, use, refresh };
})();
