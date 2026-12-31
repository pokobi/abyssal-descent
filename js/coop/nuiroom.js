'use strict';
// The PC's looks of what the room of a shared game says over the game, made of the shared parts (js/nui.js, css/nui.css; what is only its
// own: css/nui_room.css): the rules of playing together, everyone gathered again after the host's page went, a guest's line cut, the one
// line of a view let go, the dark before the first area. The steps of a connection and a question keep the markup of js/coop/lobby.js: only
// their rules are new. What is said and done is lobby.js's, back.js's and core.js's; a phone draws those files' own screens.
(function () {
  const K = G.Coop, N = G.NUI, UI = K && K.UI; if (!N || !N.on || !UI) return;
  const R = (K.NuRoom = {});
  const esc = N.esc;
  // (the frames these screens are drawn in are made by core.js and lobby.js, once: each is told it is in the new look)
  R.dress = function (...els) { for (const e of els) if (e) e.classList.add('nu'); watch(); };
  // html.nr-up: one of them covers the game - a connection, a question, a cut line or a wait, the way down. What is written under it (the
  // HUD, the hall's panel, the marks, the line of a view let go, a screen's own words) is put away as long: it was read through the veil
  let ob = null; const seen = new Set();
  const over = () => { const L = K.lobbyEl, B = K.backEl, D = UI.departEl; return !!((L && L.style.display !== 'none' && !L.classList.contains('leave') && (L.classList.contains('conn-on') || L.querySelector('.lb-modal.on'))) || (D && D.classList.contains('on')) || (B && B.style.display === 'flex' && B.querySelector('.nr-wait'))); };
  function watch() {
    ob = ob || new MutationObserver(() => { const h = document.documentElement.classList, up = over(); if (h.contains('nr-up') !== up) h.toggle('nr-up', up); });
    for (const e of [K.lobbyEl, K.backEl, UI.departEl]) if (e && !seen.has(e)) { seen.add(e); ob.observe(e, { attributes: true, attributeFilter: ['class', 'style'], childList: true, subtree: true }); }
  }

  // ---------------- the rules of playing together: the headings at the left, one's lines at the right ----------------
  let at = 0;
  R.rules = function (m, items, close) {
    const list = () => items.map(([ic, t], i) => `<button class="nr-h${i === at ? ' on' : ''}" data-r="${i}" tabindex="-1">${N.LAMP}<i>${N.icon(ic, 'l')}</i><b>${esc(t)}</b></button>`).join('');
    const right = () => `<h3>${esc(items[at][1])}</h3><ul>${items[at][2].map((x) => `<li>${x}</li>`).join('')}</ul>`;
    at = Math.min(at, items.length - 1);
    G.ui.put(m, `<div class="nu-veil still"></div><div class="nu-stage nr-rules"><div class="nu-top"><div class="nu-ttl">仲間と潜る決まり</div></div><div class="nr-list">${list()}</div><div class="nr-say" id="nr-say">${right()}</div>
      <div class="nr-out">${N.btn({ tip: 'data-n="1"', id: 'nr-back', label: K._rulesBack ? '戻る' : '閉じる', key: 'Esc' })}</div></div>`);
    N.bake(m);
    const go = (i) => { at = (i + items.length) % items.length; G.sfx.ui('click'); for (const b of m.querySelectorAll('.nr-h')) b.classList.toggle('on', +b.dataset.r === at); G.ui.put(m.querySelector('#nr-say'), right()); };
    for (const b of m.querySelectorAll('.nr-h')) b.onclick = () => go(+b.dataset.r);
    m.querySelector('#nr-back').onclick = close;
    if (G.SP) G.ui.put(m.querySelector('#nr-say'), right()); // (a phone's lines go on pages: js/nuisp2.js)
  };

  // ---------------- gathered again, cut off ----------------
  const act = (b) => (b.go ? N.go({ label: b.label, off: b.off, tip: `data-bk="${b.k}"` }) : `<button class="nu-btn" data-bk="${b.k}" tabindex="-1">${b.label}</button>`);
  // o: title, bad (it did not go), say: a line under it, left: ms still waited of `of` (the big time, and the line under it that runs
  // down), busy: a light runs along that line, who: [{ name, cls, col, on, say }], acts: [{ k, label, go, off }]
  R.wait = function (o) {
    const t = o.left === undefined ? null : Math.max(0, Math.ceil(o.left / 1000)), who = o.who || [];
    return `<div class="nu nr-wait${o.bad ? ' bad' : ''}${who.length ? ' full' : ''}"><div class="nu-veil still"></div><div class="nu-stage"><div class="nr-top"><b>${o.title}</b>${t === null ? '' : `<span class="nr-t"><small>あと </small>${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}</span>`}</div>
      <div class="nr-line${o.busy ? ' busy' : ''}"><i style="transform:scaleX(${t === null ? 1 : Math.min(1, o.left / o.of).toFixed(3)})"></i><s></s></div><div class="nr-sub">${o.say || ''}</div>
      ${who.length ? `<div class="nr-who">${who.map((p) => { const C = G.Classes.BY[p.cls]; return `<div class="nr-p${p.on ? ' on' : ''}" style="--pc:${p.col}"><i>${C ? N.icon(C.icon, 'l') : ''}</i><b>${esc(p.name)}</b><span>${C ? esc(C.name) : ''}</span><em>${p.say}</em></div>`; }).join('')}</div>` : ''}
      <div class="nr-acts">${o.acts.map(act).join('')}</div></div></div>`;
  };

  // ---------------- the view let go in the middle of a shared run ----------------
  R.mini = () => `<div class="nu nr-mini"><b>${window.G_MOBILE ? 'タップ' : 'クリック'}で戦闘に戻る</b><span>仲間といる間は時間が止まらない</span><button class="nu-btn" id="coop-quit" tabindex="-1">抜ける</button></div>`;
  R.askQuit = () => UI.confirm('抜けますか？', '自分の降下口へ戻る', '抜ける', () => K.quit(), null, 'キャンセル');

  // ---------------- the room, at the left of the hall: its people, where each one is, what the lift waits for ----------------
  // The panel up (html.nr-room, nui_room.css: the task's line at the top left, which is of one going down alone, is put away) or not; and
  // where it stands, for the names over the stations to keep off it (js/lobby_look.js LL.keepOff)
  let up = false, box = null, boxT = 0;
  R.room = (on, el) => {
    if (on !== up) { up = on; document.documentElement.classList.toggle('nr-room', on); boxT = 0; if (G.LobbyLook) G.LobbyLook.keepOff = on ? () => box : null; }
    if (on && performance.now() - boxT > 1000) { boxT = performance.now(); const r = el.getBoundingClientRect(); box = r.width ? r : null; }
  };
  // o: host (whose hall), of (places), diff, col, n (on the lift), mine (you are the host), late: { a, w } (the others are down there
  // already), who: [{ name, host, me, on, away, col, cls, at }]. The rows keep .hl-p (.me .on .away .empty): js/coop/inspect.js opens one pressed
  R.hall = (o) => { const m = o.who.length, all = m > 1 && o.n === m;
    return `<div class="nr-hh"><b>${esc(o.host)}</b><span>の降下口</span><em><b>${m}</b> / ${o.of}</em></div><div class="nr-hd">難易度<b${o.col ? ` style="color:${o.col}"` : ''}>${esc(o.diff)}</b></div>`
      + o.who.map((p) => `<div class="hl-p${p.on ? ' on' : ''}${p.me ? ' me' : ''}${p.away ? ' away' : ''}" style="--pc:${p.col}">${N.LAMP}<i class="nr-hc">${p.cls ? N.icon(p.cls.icon, 'l') : ''}</i><span class="nm">${esc(p.name)}</span><small>${p.host ? 'ホスト　' : ''}${p.cls ? esc(p.cls.name) : ''}</small><em>${p.at}</em></div>`).join('')
      + Array.from({ length: Math.max(0, o.of - m) }, () => '<div class="hl-p empty"><span class="nm">空き</span></div>').join('')
      + (o.late ? `<div class="nr-hf late"><b>仲間は降下中（エリア ${o.late.a}）</b><small>${o.late.w ? '仲間が次のエリアへ進むと参加' : '昇降機に乗ると参加'}</small></div>`
        : all ? '<div class="nr-hf go"><b>全員そろった　まもなく降下</b></div>' : `<div class="nr-hf"><b>昇降機に全員が乗ると降下<em>${o.n} / ${m}</em></b>${o.mine ? '<small>昇降機の札から全員で降下できる</small>' : ''}</div>`); };

  // ---------------- the dark before the first area ----------------
  R.depart = (o) => `<div class="nu-stage"><div class="nr-dp"><b class="dp-t">${o.title}</b><span class="dp-d">${o.sub}</span></div><div class="nr-crew dp-team">${o.team.map((p) => `<span style="--pc:${p.col}"><i>${N.icon(p.icon, 'l')}</i><b>${esc(p.name)}</b><small>${esc(p.cls)}</small></span>`).join('')}</div></div><div class="dp-bar"><i></i></div><div class="nr-dl"><span class="dp-s">エリアを生成中</span><b></b></div>`;
})();
