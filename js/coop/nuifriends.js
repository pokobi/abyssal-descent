'use strict';
// The PC's screen of the friends, made of the shared parts (js/nui.js, css/nui.css; what is only its own: css/nui_friends.css): yourself
// and the door at the left, everyone in the middle, the one chosen at the right with the record of the two of you - no page of its own to
// go to and come back from. Who is there, what each is doing and what the buttons do is js/coop/friends.js's (F.parts), the record is
// js/coop/friendrec.js's; a phone draws those files' own screens. Drawn in place: what stays the same keeps its node, and a word being
// written, a button being pressed and the place scrolled to are let be.
(function () {
  const K = G.Coop, N = G.NUI, F = K && K.Friends, Q = F && F.parts; if (!N || !N.on || !Q) return;
  const Z = (K.NuFriends = {});
  const esc = N.esc, UI = () => G.ui, sfx = (k) => G.sfx.ui(k), $ = (q) => scr.querySelector(q);
  let scr = null, gen = 0, sel = '';
  Z.up = () => !!scr && !UI().gone(scr, gen) && !!$('#fr-body');

  // ---------------- the list ----------------
  const act = (at, c, label, cls) => `<button class="nu-btn${cls ? ' ' + cls : ''}" data-${at}="${c}" tabindex="-1">${label}</button>`;
  // o: c the code, how: on (its game is open) / run / off, name, sub, more (a line under it), acts, own (waits for an answer), open (pressed, its record is shown)
  const row = (o) => `<div class="nf-row ${o.how || 'off'}${o.more ? ' two' : ''}${o.own ? ' own' : ''}${o.open ? ' can' : ''}${o.open && sel === o.c ? ' on' : ''}" data-c="${o.c}"${o.open ? ` data-open="${o.c}"` : ''}>${N.LAMP}<i class="nf-dot"></i><span class="nf-w"><b>${o.name}</b><small${o.bad ? ' class="bad"' : ''}>${o.sub}</small>${o.more ? `<small class="nf-more">${o.more}</small>` : ''}</span><span class="nf-acts">${o.acts || ''}</span></div>`;
  const text = (c) => (K.FriendRec ? esc(K.FriendRec.text(c)) : '');
  function friend(e) {
    const p = Q.pres.get(e.c), on = !!(p && p.on && !p.x), run = on && p.s && p.s.w === 'run', here = Q.withHost(e.c), go = Q.canGo(p) && !here, t = Q.called.get(e.c), call = t && performance.now() - t < 60000;
    return row({ c: e.c, open: 1, how: run ? 'run' : on ? 'open' : 'off', own: call, name: esc(e.n || Q.show(e.c)), bad: p && (p.ver || p.x), sub: (here ? '一緒にいる' : (call ? '招待あり・' : '') + esc(Q.stateText(p))), more: text(e.c), acts: (go ? act('go', e.c, '参加する', 'hot') : '') + (on && !here ? act('call', e.c, '招待') : '') });
  }
  function listHTML() {
    const R = Q.R(), L = R.list, ok = L.filter((e) => e.st === 'ok'), inn = L.filter((e) => e.st === 'in'), out = L.filter((e) => e.st === 'out'), S = Q.station(), late = R.recent.filter((r) => !Q.entry(r.c) && !R.block.includes(r.c));
    const sec = (t, h, n) => `<section><h3>${t}${n ? `<b>${n}</b>` : ''}</h3>${h}</section>`; let h = '';
    if (Q.pending.size) h += sec('入りたい人', [...Q.pending].map(([c, o]) => row({ c, how: 'open', own: 1, name: esc(o.n), sub: Q.show(c), acts: act('adm', c, '入れる', 'hot') + act('deny', c, '断る') })).join(''));
    if (inn.length) h += sec('届いた申請', inn.map((e) => row({ c: e.c, how: 'open', own: 1, name: esc(e.n || '？'), sub: Q.show(e.c), acts: act('acc', e.c, '承諾', 'hot') + act('no', e.c, '断る') })).join(''));
    const net = S.state === 'fail' ? `<div class="nf-net bad">ネットワークに接続できない${act('retry', '1', '再試行')}</div>` : S.state === 'wait' ? '<div class="nf-net">接続中</div>' : S.temp ? '<div class="nf-net bad">同じコードのゲームが別のタブか端末で開いている</div>' : '';
    h += sec('フレンド', net + (ok.length ? Q.order(ok).map(friend).join('') : '<div class="nf-none">まだいない<small>招待リンクかコードを送ると申請が届く</small></div>'), ok.length ? `${ok.length}<i> / ${Q.MAX_F}</i>` : '');
    if (out.length) h += sec('申請中', out.map((e) => { const p = Q.pres.get(e.c); return row({ c: e.c, name: Q.show(e.c), sub: p && p.on ? '承諾待ち' : '相手が開いた時に届ける', acts: act('rm', e.c, '取り消す') }); }).join(''));
    if (late.length) h += sec('最近一緒に潜った人', late.map((r) => row({ c: r.c, open: K.FriendRec && K.FriendRec.has(r.c), name: esc(r.n), sub: Q.show(r.c), more: text(r.c), acts: act('add', r.c, '申請する') })).join(''));
    return h;
  }

  // ---------------- the one chosen ----------------
  const known = (c) => { const e = Q.entry(c); return !!c && ((e && e.st === 'ok') || !!(K.FriendRec && K.FriendRec.has(c) && !Q.R().block.includes(c))); };
  function pick() { if (known(sel)) return sel; const ok = Q.R().list.filter((e) => e.st === 'ok'), l = Q.order(ok); return (sel = l.length ? l[0].c : ''); }
  function oneHTML() {
    const c = pick(); if (!c) return '';
    const e = Q.entry(c), r = Q.met0(c), fr = !!(e && e.st === 'ok'), name = (e && e.n) || (r && r.n) || Q.show(c), p = fr ? Q.pres.get(c) : null, on = !!(p && p.on && !p.x), here = fr && Q.withHost(c), go = fr && Q.canGo(p) && !here, since = K.FriendRec ? K.FriendRec.since(c) : '';
    const st = !fr ? (e && e.st === 'out' ? '申請中' : '最近一緒に潜った人') : here ? '一緒にいる' : esc(Q.stateText(p));
    return `<div class="nf-head"><b>${esc(name)}</b><span${p && (p.ver || p.x) ? ' class="bad"' : ''}>${st}</span></div><div class="nf-sub"><span>${Q.show(c)}</span>${fr && since ? `<span>${since} からフレンド</span>` : ''}</div>
      <div class="nf-do">${go ? N.go({ label: '参加する', tip: `data-go="${c}"` }) : ''}${on && !here ? act('call', c, '招待') : ''}${!e && !Q.R().block.includes(c) ? act('add', c, '申請する') : ''}${fr ? act('rm', c, 'フレンドから消す', 'nf-far') : ''}</div>
      <div class="nf-rec nu-scroll">${K.FriendRec ? K.FriendRec.plate(c, name) : ''}</div>`;
  }

  // ---------------- the screen ----------------
  const RULE = [['open', 'いつでも入れる'], ['ask', '承諾してから'], ['closed', '入れない']];
  const doorHTML = () => RULE.map(([k, t]) => `<button class="nf-pol${Q.R().pol === k ? ' on' : ''}" data-pol="${k}" tabindex="-1"><i></i>${t}</button>`).join('');
  Z.paint = function () {
    if (!Z.up()) return;
    const put = (id, h) => { const b = $(id); if (b._h === h) return; b._h = h; UI().put(b, h); Q.wireBody(b); };
    pick(); put('#fr-body', listHTML()); put('#nf-one', oneHTML());
  };
  Z.show = function (c) { sel = c; if (!Z.up()) return Z.open(''); Z.paint(); return scr; };
  Z.open = function (add) {
    const back = Q.back, leave = K.inRoom && K.inRoom() && K.role === 'guest' && !K.live;
    const s = (scr = UI().screen(N.page({ id: 'friends', cls: 'nf', title: 'フレンド', veil: 'still',
      body: `<div class="nf-in nu-in"><div class="nf-me"><h3>自分</h3><label class="nf-f"><span>名前</span><input id="fr-name" maxlength="12" value="${esc(F.name())}" autocomplete="off" spellcheck="false"></label>
        <div class="nf-code"><span>コード</span><b id="fr-code">${Q.show(F.code())}</b></div><div class="nf-two">${N.btn({ id: 'fr-link', label: '招待リンクをコピー' })}${N.btn({ id: 'fr-copy', label: 'コードをコピー' })}</div>
        <h3>フレンドを追加</h3><div class="nf-f add"><input id="fr-add" maxlength="64" value="${esc(Q.show(add || ''))}" placeholder="相手のコード" autocomplete="off" autocorrect="off" spellcheck="false" autocapitalize="characters">${N.btn({ id: 'fr-req', label: '申請する' })}</div><div class="nf-err" id="fr-err">${add ? '招待リンクのコード' : ''}</div>
        <h3>参加の受け付け</h3><div class="nf-pols" id="nf-pols">${doorHTML()}</div></div>
        <div class="nf-list nu-scroll" id="fr-body"></div><div class="nf-one" id="nf-one"></div></div>
        <div class="nf-foot">${N.btn({ id: 'fr-rules', label: '仲間と潜る決まり' })}${leave ? N.btn({ id: 'fr-leave', label: '抜ける', cls: 'red' }) : ''}</div><div class="nf-out">${N.btn({ id: 'fr-back', label: back ? '戻る' : '閉じる', key: 'Esc' })}</div>` }), 'nu-scr dim'));
    gen = s._gen; for (const id of ['#fr-body', '#nf-one']) $(id)._h = null;
    s.onmousedown = (e) => { if (e.target.closest('button')) e.preventDefault(); };
    const name = $('#fr-name'), add0 = $('#fr-add'), err = $('#fr-err');
    // (a name is taken with Enter, and as its box is left)
    const rename = () => { const v = K.cleanName(name.value); if (v === F.name()) { name.value = F.name(); return; } F.setName(v); name.value = F.name(); sfx('select'); UI().toast(`名前を ${F.name()} にした`, 'good'); };
    name.onkeydown = (e) => { if (e.key === 'Enter' && !e.isComposing) name.blur(); if (e.key !== 'Escape') e.stopPropagation(); }; name.onblur = () => { if (Z.up()) rename(); };
    const ask = () => { const why = F.request(add0.value); if (why) { err.textContent = why; err.classList.add('bad'); sfx('deny'); return; } Q.asked(); err.textContent = ''; err.classList.remove('bad'); add0.value = ''; sfx('select'); };
    add0.onkeydown = (e) => { if (e.key === 'Enter' && !e.isComposing) ask(); if (e.key !== 'Escape') e.stopPropagation(); }; add0.oninput = () => { err.textContent = ''; err.classList.remove('bad'); };
    $('#fr-req').onclick = ask; $('#fr-link').onclick = () => K.UI.copyLink($('#fr-link'), F.link()); $('#fr-copy').onclick = () => K.UI.copyLink($('#fr-copy'), F.code(), 'コード');
    $('#nf-pols').onclick = (e) => { const b = e.target.closest('[data-pol]'); if (!b) return; sfx('click'); F.setPolicy(b.dataset.pol); for (const x of s.querySelectorAll('.nf-pol')) x.classList.toggle('on', x === b); };
    $('#fr-rules').onclick = () => { sfx('click'); Q.rules(); }; const lv = $('#fr-leave'); if (lv) lv.onclick = () => { sfx('click'); Q.leave(); };
    $('#fr-back').onclick = () => { rename(); sfx('back'); Q.close(); };
    // (as js/hallui.js does: the pointer the browser lets go at that Esc is taken back, no pause menu. An Esc that only ends a word being composed is the box's)
    const my = gen, k = (e) => { if (scr !== s || UI().gone(s, my)) { window.removeEventListener('keydown', k, true); return; } if (e.key !== 'Escape' || e.isComposing) return; e.preventDefault(); e.stopPropagation(); window.removeEventListener('keydown', k, true); G.game.escCloseT = performance.now(); Q.close(); };
    window.addEventListener('keydown', k, true);
    Z.paint(); return s;
  };
})();
