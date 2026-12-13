'use strict';
// The hall of descent's screens, in one manner (the friends' screen and the merit table set it): the panel's frame, a heading with the
// station's line drawing (the same drawing as its sign in the row at the top right, js/lobby_bar.js), sections under a fine gold rule,
// plain dark cards, and one button that leaves at the right of the foot - 閉じる when it goes back to play, 戻る when it goes back to
// another screen. Esc presses that button (one step back). On a phone the foot stays in view while the screen scrolls.
// Here too: the firing range's screen, which the hall's station opens (lobby.js rangeMenu).
// Nothing here is of a run, nor changes the shared pieces of the screens (G.ui.choice and the rest): only what is named hs-*.
(function () {
  const L = G.Lobby; if (!L) return;
  const H = (G.HallUI = {});
  const U = G.U, esc = U.esc;
  const sfx = (k) => { if (G.sfx && G.sfx.ui) G.sfx.ui(k); };

  // ---------------- the drawings ----------------
  const svg = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
  const MORE = {
    // one person
    person: svg('<circle cx="12" cy="8" r="3.4"/><path d="M5.2 20.2c.5-4 3.1-6.4 6.8-6.4s6.3 2.4 6.8 6.4"/>'),
    // a letter: its envelope and the fold of its flap
    letter: svg('<rect x="3.6" y="6" width="16.8" height="12.4" rx="1.2"/><path d="M3.9 6.6 12 12.8l8.1-6.2"/>'),
    // an hourglass in its frame
    hourglass: svg('<path d="M6 3.4h12M6 20.6h12"/><path d="M7.4 3.4c0 4.4 4.6 5.6 4.6 8.6s-4.6 4.2-4.6 8.6M16.6 3.4c0 4.4-4.6 5.6-4.6 8.6s4.6 4.2 4.6 8.6"/><path class="f" d="M9.4 19.4c.8-1.9 2.6-2.4 2.6-3.6 0 1.2 1.8 1.7 2.6 3.6z"/>'),
    // the power sign: ゲーム終了
    power: svg('<path d="M12 3.2v8.4"/><path d="M7.3 6.2a7.6 7.6 0 1 0 9.4 0"/>'),
    // a door ajar in its frame
    door: svg('<path d="M5.4 20.6V3.6h13.2v17"/><path d="M5.4 3.6l7.8 1.8v16.6l-7.8-1.4"/><circle cx="11.2" cy="12.6" r=".9" class="f"/><path d="M3.6 20.6h16.8"/>'),
    // a candle on its dish
    candle: svg('<path d="M9.4 9.8h5.2v9H9.4z"/><path d="M6 18.8h12"/><path d="M12 9.8V8.2"/><path class="f" d="M12 3.2c1.2 1.4 1.7 2.4 1.7 3.2a1.7 1.7 0 0 1-3.4 0c0-.8.5-1.8 1.7-3.2z"/>'),
    // a key cap and the rows of a keyboard
    keys: svg('<rect x="2.8" y="6.4" width="18.4" height="11.4" rx="1.4"/><path d="M6 9.6h1.2M9.4 9.6h1.2M12.8 9.6h1.2M16.2 9.6h1.6M6 12.4h1.6M9.6 12.4h1.2M13 12.4h1.2M16.2 12.4h1.6M8 15h8"/>'),
    // a scroll of rules
    rules: svg('<path d="M7.2 4.2h10.4a2 2 0 0 1 0 4H16v10.6a2 2 0 0 1-2 2H5.6a2 2 0 0 1 0-4h1.6z"/><path d="M7.2 16.8V4.2a2 2 0 0 0-2 2v1.2"/><path d="M9.8 9.6h3.8M9.8 12.4h3.8" opacity=".7"/>'),
    // the cut of a warning: a triangle and its mark
    warn: svg('<path d="M12 3.6 21.2 19.6H2.8z"/><path d="M12 9.4v5"/><circle cx="12" cy="17" r=".9" class="f"/>'),
    // the pause menu's: going on (a point to the right)
    play: svg('<path d="M8.2 4.8v14.4L19.4 12z"/>'),
    // one's figures: three bars on a ground line
    status: svg('<path d="M3.8 20.4h16.4"/><path d="M7 17.4v-5.2M12 17.4V6.4M17 17.4V9.6" stroke-width="2.6"/>'),
    // giving up: a flag on its pole
    flag: svg('<path d="M5.8 21.2V3.2"/><path d="M5.8 4.2c2.5-1.5 4.9-1.5 7.1 0s4.6 1.5 6.9 0v8.6c-2.3 1.5-4.6 1.5-6.9 0s-4.6-1.5-7.1 0"/>'),
    // leaving off to come back: a ribbon laid in a book
    bookmark: svg('<path d="M6.8 3.4h10.4v17.4L12 16.6l-5.2 4.2z"/><path d="M9.4 7.4h5.2" opacity=".7"/>'),
    // the tools of the debugger: a spanner
    wrench: svg('<path d="M14.8 3.4a4.8 4.8 0 0 0-4.5 6.4L3.8 16.3a2 2 0 0 0 2.9 2.9l6.5-6.5a4.8 4.8 0 0 0 6.4-4.5l-2.8 2.8-2.6-.6-.6-2.6z"/>'),
  };
  const ICON = () => Object.assign({}, MORE, L.ICON || {});
  H.svg = (id) => ICON()[id] || '';
  // a drawing in a line of text (cls: hs-big for a heading)
  H.ic = (id, cls) => { const s = H.svg(id); return s ? `<span class="hs-ic${cls ? ' ' + cls : ''}">${s}</span>` : ''; };
  // a screen's heading: the drawing and the words
  H.title = (id, text) => `<h2 class="hs-h">${H.ic(id, 'hs-big')}<span>${text}</span></h2>`;
  // what the one button that leaves says: back to play (a function marked by H.closes - the hall's own closing) or to another screen
  H.closes = (fn) => { if (fn) fn.hallCloses = true; return fn; };
  H.leaveWord = (back) => (back && back.hallCloses ? '閉じる' : '戻る');
  H.closes(L.closeUI);

  // ---------------- the look ----------------
  const CSS = `
  .hs-ic{display:inline-grid;place-items:center;width:1.15em;height:1.15em;flex:none;vertical-align:-.2em;color:#dcc690}
  .hs-ic svg{width:100%;height:100%;fill:none;stroke:currentColor;stroke-width:1.5;stroke-linecap:round;stroke-linejoin:round;overflow:visible;filter:drop-shadow(0 1px 1px rgba(0,0,0,.9))}
  .hs-ic svg .f{fill:currentColor;stroke:none}
  .hs-ic.hs-big{width:30px;height:30px;color:#e2cd9c}
  .hs-ic.hs-big svg{stroke-width:1.35}
  .panel h2.hs-h,.cls-wrap h2.hs-h,.cx-head h2.hs-h{display:flex;align-items:center;justify-content:center;gap:12px}
  .btn .hs-ic{width:17px;height:17px;margin-right:6px;vertical-align:-.25em;color:inherit}
  .btn.primary .hs-ic svg{filter:none}
  .mt-ic .hs-ic{width:24px;height:24px}
  .mt-card.own .mt-ic .hs-ic{color:var(--gold2)}
  /* a hall screen of our own: the panel, its lead, its sections of options */
  .hs-wrap{width:min(780px,95vw)}
  .hs-lead{margin:8px auto 2px;max-width:600px;text-align:center;font-size:13.5px;line-height:1.75;color:#d4c9b2}
  .hs-lead b{color:var(--gold2);font-weight:700}
  .hs-opts{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}
  .hs-opts.n4{grid-template-columns:repeat(4,minmax(0,1fr))}
  .hs-opts.n2{grid-template-columns:repeat(2,minmax(0,1fr))}
  .hs-opt{pointer-events:auto;cursor:pointer;position:relative;display:flex;flex-direction:column;align-items:flex-start;gap:4px;min-height:74px;padding:11px 14px 12px;text-align:left;font:inherit;color:var(--text);
    background:rgba(10,8,6,.62);border:1px solid rgba(170,138,84,.22);border-radius:3px;box-shadow:inset 0 0 0 1px rgba(0,0,0,.6);transition:border-color .12s,background .12s}
  .hs-opt:hover{border-color:var(--gold);background:rgba(30,24,16,.86)}
  .hs-opt b{font-size:15px;color:#f0dcae;letter-spacing:.04em}
  .hs-opt.one{justify-content:center;min-height:56px}
  .hs-opt small{font-size:12px;line-height:1.5;color:#b8ac94}
  .hs-opt em{position:absolute;right:10px;top:10px;font-style:normal;font-size:11px;letter-spacing:.16em;color:var(--gold2);opacity:0}
  .hs-opt.on{border-color:rgba(201,164,92,.7);background:linear-gradient(90deg,rgba(201,164,92,.13),rgba(10,8,6,.66) 70%);box-shadow:inset 0 0 0 1px rgba(0,0,0,.6),inset 3px 0 0 var(--gold),0 0 14px rgba(201,164,92,.1)}
  .hs-opt.on em{opacity:1}
  .hs-opt .hs-n{font-family:'Cinzel',var(--serif);font-size:20px;line-height:1.1;color:#f0dcae}
  .hs-note{margin-top:8px;font-size:12px;line-height:1.6;color:var(--dim);text-align:center}
  .mt-foot .hs-sp{margin-left:auto}
  .mt-foot .hs-sp ~ .btn.primary{margin-left:0}
  /* a phone: buttons a finger presses, and the foot kept in view at the bottom while the screen scrolls */
  html.m .hs-opt{min-height:64px}
  html.m :is(.mt-wrap,.mc-wrap,.set-panel) :is(.mt-foot,.hs-foot){position:sticky;bottom:-14px;z-index:3;margin-left:-16px;margin-right:-16px;padding:10px 16px 14px;
    background:linear-gradient(180deg,#1a1712,#110f0c);border-top:1px solid rgba(170,138,84,.32);box-shadow:0 -10px 14px -6px rgba(0,0,0,.7)}
  html.m :is(.mt-foot,.hs-foot) .btn{min-height:46px}
  /* the tabs of one screen (the bench's: its classes, their branches) - words on a rule, the one open lit and underlined in gold */
  .hs-tabs{display:flex;justify-content:center;gap:4px;margin:4px auto 10px;border-bottom:1px solid rgba(170,138,84,.28);width:min(560px,100%)}
  .hs-tab{pointer-events:auto;cursor:pointer;position:relative;flex:1 1 0;padding:9px 14px 10px;font:inherit;font-size:14.5px;font-weight:700;letter-spacing:.1em;color:#a89a7e;background:none;border:0;
    transition:color .12s,background .12s}
  .hs-tab:hover{color:#efdcaa;background:linear-gradient(180deg,rgba(201,164,92,0),rgba(201,164,92,.08))}
  .hs-tab.on{color:#f3e3bd;background:linear-gradient(180deg,rgba(201,164,92,0),rgba(201,164,92,.12))}
  .hs-tab.on::after{content:'';position:absolute;left:12%;right:12%;bottom:-1px;height:2px;background:linear-gradient(90deg,transparent,var(--gold2),transparent)}
  .cls-wrap .hs-tabs{margin-top:0}
  .mc-wrap.hs-tabbed > h2.hs-h{margin-bottom:4px}
  html.m .hs-tab{min-height:44px;font-size:14px}
  /* the pause menu's buttons: the drawing in the row's old gold, the gap of the emoji's space */
  .pz-line .btn .hs-ic.pz-ic{width:20px;height:20px;margin:0 -3px 0 0;color:#dcc690;transition:color .12s}
  .pz-line .btn .hs-ic.pz-ic svg{stroke-width:1.5}
  .pz-line .btn:hover .hs-ic.pz-ic{color:#fff0c8}
  .pz-line .btn.primary .hs-ic.pz-ic{color:inherit}
  `;
  { const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st); }

  // ---------------- Esc: the button that leaves ----------------
  // (a screen marks it data-esc; the screens that keep their own key - the friends', the merit table's - are left to it)
  window.addEventListener('keydown', (e) => {
    if (e.code !== 'Escape' || e.repeat) return;
    const b = document.querySelector('#screens [data-esc]'); if (!b || document.querySelector('#screens .kc-btn.wait')) return;
    e.preventDefault(); e.stopImmediatePropagation();
    if (G.game) G.game.escCloseT = performance.now();
    b.click();
  }, true);

  // ---------------- the bench's two tabs: the classes (classes.js CL.select), their kits and branches (meta.js M.openClass) ----------------
  // go(id, cls): open that tab on that class. The two are one screen: its heading, these tabs, one button that leaves for the hall
  const BENCH = [['select', 'クラスの選択'], ['tree', 'クラスの強化']];
  H.benchTabs = (go) => ({
    go,
    html: (on) => `<div class="hs-tabs" role="tablist">${BENCH.map(([id, t]) => `<button class="hs-tab${id === on ? ' on' : ''}" role="tab" data-hstab="${id}">${t}</button>`).join('')}</div>`,
    // (wired on the screen s: a tab other than the open one, after leave() - the screen's own keys let go)
    wire: (s, on, cls, leave) => s.querySelectorAll('[data-hstab]').forEach((b) => { b.onclick = () => { if (b.dataset.hstab === on) return; if (leave) leave(); sfx('click'); go(b.dataset.hstab, cls()); }; }),
  });

  // ---------------- the pause menu: its buttons in the same line drawings as the row at the top right (its heading: ui.js UI.pause) ----------------
  // (in the hall and in a run). The buttons are put in by more than one hand (ui.js UI.pause, the friends', a shared game's), so the
  // drawings go in once all of them are done: the emoji at the head of each button's words is taken off and the drawing set before them.
  const PZ = { 'p-resume': 'play', 'p-status': 'status', 'p-codex': 'codex', 'p-friends': 'bell', 'p-settings': 'settings', 'p-help': 'keys', 'p-dev': 'wrench', 'p-susp': 'bookmark', 'p-exit': 'power' };
  const EMO = /^[\s\p{Extended_Pictographic}️‍]+/u;
  function pzDraw() {
    const p = document.querySelector('#screens .panel'), h = p && p.querySelector(':scope > h2');
    if (!h || p.classList.contains('pz-line') || !/PAUSED/.test(h.textContent)) return;
    p.classList.add('pz-line');
    p.querySelectorAll('.col .btn').forEach((b) => {
      const id = b.id === 'p-quit' ? (/諦め/.test(b.textContent) ? 'flag' : 'door') : b.dataset.insp ? 'person' : PZ[b.id];
      const t = [...b.childNodes].find((n) => n.nodeType === 3 && n.data.replace(EMO, '').trim()); if (!id || !t) return;
      // (the emoji may already be a drawing of icons.js's by now: whatever stands before the words goes)
      while (b.firstChild && b.firstChild !== t) b.removeChild(b.firstChild);
      t.data = t.data.replace(EMO, '');
      b.insertAdjacentHTML('afterbegin', H.ic(id, 'pz-ic'));
    });
  }
  { const pz0 = G.ui.pause; G.ui.pause = function () { const r = pz0.apply(this, arguments); queueMicrotask(pzDraw); return r; }; }

  // ---------------- the firing range ----------------
  H.range = function (close) {
    const R = L.RANGE, cur = L.range(), Run = G.Run;
    const kinds = R.KINDS.map((k) => `<button class="hs-opt${k === cur.kind ? ' on' : ''}" data-kind="${k}"><em>選択中</em><b>${esc(R.KIND[k].name)}</b><small>${esc(R.KIND[k].desc)}</small></button>`).join('');
    const pows = R.POWERS.map((n) => `<button class="hs-opt${n === cur.power ? ' on' : ''}" data-pow="${n}"><em>選択中</em><small>エリア</small><span class="hs-n">${n}</span><small>HP ${U.fmt(L.dummyHp(n))}</small></button>`).join('');
    // 弾を減らさない: off (as in a run) or on, for your own guns only
    const infs = [[0, '切', '弾薬を消費する'], [1, '入', '弾薬を消費しない']].map(([v, t, d]) => `<button class="hs-opt${!!v === !!cur.inf ? ' on' : ''}" data-inf="${v}"><em>選択中</em><b>${t}</b><small>${d}</small></button>`).join('');
    // クールタイムなし: off (the hall's short waits) or on (none at all), here only
    const ncds = [[0, '切', `クールタイム最大${L.HALL_CD}秒`], [1, '入', 'スキル・アルティメット・グラップル・パイルドライバーのクールタイムなし']].map(([v, t, d]) => `<button class="hs-opt${!!v === !!cur.nocd ? ' on' : ''}" data-ncd="${v}"><em>選択中</em><b>${t}</b><small>${d}</small></button>`).join('');
    const s = G.ui.screen(`<div class="panel mt-wrap hs-wrap">${H.title('range', '試し撃ちの場')}
      <div class="mt-sec">的の種類</div><div class="hs-opts">${kinds}</div>
      <div class="mt-sec">的の強さ</div><div class="hs-opts n4">${pows}</div>
      <div class="hs-note">HPは${esc(Run.label())}の同じエリアの敵に合わせる</div>
      <div class="mt-sec">弾を減らさない</div><div class="hs-opts n2">${infs}</div>
      <div class="mt-sec">クールタイムなし</div><div class="hs-opts n2">${ncds}</div>
      <div class="mt-foot">${G.Armory ? `<button class="btn" id="hs-rack">${H.ic('rack')}武器棚を開く</button>` : ''}<span class="hs-sp"></span><button class="btn" id="hs-back" data-esc>↩ ${H.leaveWord(close)}</button></div></div>`, 'dim mt-screen');
    const pull = () => { if (G.sfx.mech) G.sfx.mech('boltBack', 0, 0.9); else sfx('click'); };
    s.querySelectorAll('[data-kind]').forEach((b) => { b.onclick = () => { if (b.dataset.kind === L.range().kind) return; pull(); L.setRange({ kind: b.dataset.kind }); H.range(close); }; });
    s.querySelectorAll('[data-pow]').forEach((b) => { b.onclick = () => { if (+b.dataset.pow === L.range().power) return; pull(); L.setRange({ power: +b.dataset.pow }); H.range(close); }; });
    s.querySelectorAll('[data-inf]').forEach((b) => { b.onclick = () => { const v = b.dataset.inf === '1'; if (v === !!L.range().inf) return; pull(); L.setRange({ inf: v }); H.range(close); }; });
    s.querySelectorAll('[data-ncd]').forEach((b) => { b.onclick = () => { const v = b.dataset.ncd === '1'; if (v === !!L.range().nocd) return; pull(); L.setRange({ nocd: v }); H.range(close); }; });
    // (the rack, from here too: what the hall's row of menus opens for the range leads on to it - js/armory.js)
    { const r = s.querySelector('#hs-rack'); if (r) r.onclick = () => { sfx('click'); G.Armory.open(close); }; }
    s.querySelector('#hs-back').onclick = () => { sfx('back'); close(); };
    return s;
  };
})();
