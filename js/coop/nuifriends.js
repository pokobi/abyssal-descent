'use strict';
// The PC's screen of the friends, made of the shared parts (js/nui.js, css/nui.css; what is only its own: css/nui_friends.css). Along the
// top yourself, as one band: the name, the code to give, who may come in, a code to ask. Under it everyone, by what can be done now: those
// at the door and the requests, those you can go to (large, in the colour of what they are doing), those who are there but cannot be
// joined, and small at the foot those whose game is not open. At the right the one chosen, with the record of the two of you, a page at a
// time. With nobody yet the band stands alone in the middle. Who is there, what each is doing and what the buttons do is
// js/coop/friends.js's (F.parts), the record is js/coop/friendrec.js's; a phone draws those files' own screens. Drawn in place: what stays
// the same keeps its node, and a word being written, a button being pressed and the place scrolled to are let be.
(function () {
  const K = G.Coop, N = G.NUI, F = K && K.Friends, Q = F && F.parts; if (!N || !N.on || !Q) return;
  const Z = (K.NuFriends = {});
  const esc = N.esc, UI = () => G.ui, FR = () => K.FriendRec, sfx = (k) => G.sfx.ui(k), $ = (q) => scr.querySelector(q);
  let scr = null, gen = 0, sel = '', page = 'two';
  Z.up = () => !!scr && !UI().gone(scr, gen) && !!$('#fr-body');

  // ---------------- what one is doing ----------------
  const there = (p) => !!(p && p.on && !p.x);
  // its colour: here (with you) / run / open (in its hall) / shut (there, not to be gone to) / wait (asked after) / off
  const how = (c, p) => (Q.withHost(c) ? 'here' : there(p) ? (Q.canGo(p) ? (p.s.w === 'run' ? 'run' : 'open') : 'shut') : p ? 'off' : 'wait');
  // the words of friends.js, what it is doing in that colour, the difficulty in its own
  function words(c, p) {
    if (Q.withHost(c)) return '<em>一緒にいる</em>';
    const t = Q.stateText(p), s = p && p.s, x = /^(ラン中)：(.+?)(・エリア .*)$/.exec(t);
    if (x && s && G.Run.DIFFS[s.d]) return `<em>${x[1]}</em>：<span style="color:${G.Run.DIFFS[s.d].col}">${esc(x[2])}</span>${esc(x[3])}`;
    const y = /^([^・　]+)(.*)$/.exec(t); return there(p) && !p.ver && y ? `<em>${esc(y[1])}</em>${esc(y[2])}` : esc(t);
  }
  const calls = (c) => { const t = Q.called.get(c); return !!t && performance.now() - t < 60000; };
  const bad = (p) => !!(p && (p.ver || p.x));

  // ---------------- everyone ----------------
  const act = (at, c, label, cls) => `<button class="nu-btn${cls ? ' ' + cls : ''}" data-${at}="${c}" tabindex="-1">${label}</button>`;
  // o: c the code, how (above), name, sub, side (small, at the name's right), acts, own (waits for an answer), open (pressed, its record is shown)
  const row = (o) => `<div class="nf-row ${o.how || 'off'}${o.own ? ' own' : ''}${o.open ? ' can' : ''}${o.open && sel === o.c ? ' on' : ''}" data-c="${o.c}"${o.open ? ` data-open="${o.c}"` : ''}>${N.LAMP}<u class="nf-bar"></u><span class="nf-w"><b${o.long ? ' class="lg"' : ''}>${o.name}</b><small${o.bad ? ' class="bad"' : ''}>${o.sub}</small></span>${o.side ? `<span class="nf-side">${o.side}</span>` : ''}${o.acts ? `<span class="nf-acts">${o.acts}</span>` : ''}</div>`;
  function friend(e, large) {
    const c = e.c, p = Q.pres.get(c), h = how(c, p), call = calls(c) && h !== 'here', n = large && FR() && FR().get(c);
    return row({ c, open: 1, how: h, own: call, name: esc(e.n || Q.show(c)), long: large && [...(e.n || '')].reduce((s, x) => s + (x < '\u0080' ? 0.6 : 1), 0) > 11, bad: bad(p), side: n ? `一緒に ${n.n} 回` : '',
      sub: (call ? '<em class="nf-call">招待あり</em>' : '') + (h === 'off' && !p.x && FR() && FR().ago(c) ? FR().ago(c) : words(c, p)),
      acts: (h === 'run' || h === 'open' ? act('go', c, '参加する', 'hot') : '') + (there(p) && h !== 'here' ? act('call', c, '招待') : '') });
  }
  // (nobody: neither friends nor anyone waiting, asked or met)
  const lone = () => { const R = Q.R(); return !R.list.length && !Q.pending.size && !late(R).length; };
  const late = (R) => R.recent.filter((r) => !Q.entry(r.c) && !R.block.includes(r.c));
  function listHTML() {
    const R = Q.R(), L = R.list, ok = L.filter((e) => e.st === 'ok'), inn = L.filter((e) => e.st === 'in'), out = L.filter((e) => e.st === 'out'), S = Q.station(), met = late(R);
    const sec = (k, t, l, cls) => (l.length ? `<section class="s-${k}"><h3>${t}<b>${l.length}</b></h3><div class="nf-g ${cls || 'g2'}">${l.join('')}</div></section>` : '');
    const net = S.state === 'fail' ? `<div class="nf-net bad">ネットワークに接続できない${act('retry', '1', '再試行')}</div>` : S.state === 'wait' ? '<div class="nf-net">接続中</div>' : S.temp ? '<div class="nf-net bad">同じコードのゲームが別のタブか端末で開いている</div>' : '';
    const g = { here: [], go: [], shut: [], wait: [], off: [] };
    for (const e of Q.order(ok)) { const h = how(e.c, Q.pres.get(e.c)); g[h === 'run' || h === 'open' ? 'go' : h].push(e); }
    const few = g.here.length + g.go.length <= 4, big = few ? (g.go.length === 1 && !g.here.length ? 'g1 big' : 'g2 big') : 'g2';
    return net + sec('ask', '入りたい人', [...Q.pending].map(([c, o]) => row({ c, how: 'ask', own: 1, name: esc(o.n), sub: Q.show(c), acts: act('adm', c, '入れる', 'hot') + act('deny', c, '断る') })))
      + sec('in', '届いた申請', inn.map((e) => row({ c: e.c, how: 'ask', own: 1, name: esc(e.n || '？'), sub: Q.show(e.c), acts: act('acc', e.c, '承諾', 'hot') + act('no', e.c, '断る') })))
      + sec('here', '一緒にいる', g.here.map((e) => friend(e, few)), few ? 'g2 big' : 'g2') + sec('go', '参加できる', g.go.map((e) => friend(e, few)), big) + sec('shut', 'オンライン', g.shut.map((e) => friend(e)))
      + sec('wait', '確認中', g.wait.map((e) => friend(e)), 'g4') + sec('off', 'オフライン', g.off.map((e) => friend(e)), 'g4')
      + (ok.length ? '' : '<div class="nf-none">フレンドはまだいない<small>招待リンクかコードを送ると申請が届く</small></div>')
      + sec('out', '申請中', out.map((e) => { const p = Q.pres.get(e.c); return row({ c: e.c, how: 'wait', name: Q.show(e.c), sub: p && p.on ? '承諾待ち' : '相手が開いた時に届ける', acts: act('rm', e.c, '取り消す', 'nf-far') }); }))
      + sec('met', '最近一緒に潜った人', met.map((r) => row({ c: r.c, how: 'wait', open: FR() && FR().has(r.c), name: esc(r.n), sub: (FR() && esc(FR().text(r.c))) || Q.show(r.c), acts: act('add', r.c, '申請する') })));
  }

  // ---------------- the one chosen ----------------
  const known = (c) => { const e = Q.entry(c); return !!c && ((e && e.st === 'ok') || !!(FR() && FR().has(c) && !Q.R().block.includes(c))); };
  function pick() { if (known(sel)) return sel; const ok = Q.R().list.filter((e) => e.st === 'ok'), l = Q.order(ok); return (sel = l.length ? l[0].c : ''); }
  function oneHTML() {
    const c = pick(); if (!c) return '';
    const e = Q.entry(c), r = Q.met0(c), fr = !!(e && e.st === 'ok'), name = (e && e.n) || (r && r.n) || Q.show(c), p = fr ? Q.pres.get(c) : null, h = fr ? how(c, p) : 'wait', since = FR() ? FR().since(c) : '';
    const st = !fr ? (e && e.st === 'out' ? '申請中' : '最近一緒に潜った人') : words(c, p);
    const o = FR() ? FR().parts(c, name) : null; if (o && o.clear) o.nums[1][2] = o.clear;
    const P = !o ? [] : [['two', '二人の記録', `<div class="fp-rows">${o.two}</div>`], ['tab', '難易度', o.tab], ['log', '最近のラン', `<div class="fp-log">${o.log}</div>`]].concat(o.me ? [['me', '相手の記録', o.me]] : []), at = P.some((x) => x[0] === page) ? page : 'two';
    const does = `${h === 'run' || h === 'open' ? N.go({ label: '参加する', tip: `data-go="${c}"` }) : ''}${there(p) && h !== 'here' ? act('call', c, '招待') : ''}${!e && !Q.R().block.includes(c) ? act('add', c, '申請する') : ''}${fr ? act('rm', c, 'フレンドから消す', 'nf-far') : ''}`;
    return `<div class="nf-head ${h}"><b>${esc(name)}</b><span${bad(p) ? ' class="bad"' : ''}>${st}</span><u class="nf-bar"></u></div><div class="nf-sub"><span>${Q.show(c)}</span>${fr && since ? `<span>${since} からフレンド</span>` : ''}</div>
      <div class="nf-do">${does}</div>${o ? `<div class="fp-nums">${o.nums.map(FR().num).join('')}</div>
      <div class="nf-pgs">${P.map(([k, t]) => `<button class="nf-pt${k === at ? ' on' : ''}" data-pg="${k}" tabindex="-1">${N.LAMP}${t}</button>`).join('')}</div>
      <div class="nf-rec nu-scroll">${P.map(([k, t, x]) => `<div class="nf-pg${k === at ? ' on' : ''}" data-p="${k}">${x}</div>`).join('')}</div>` : ''}`;
  }

  // ---------------- the screen ----------------
  const RULE = [['open', 'いつでも入れる'], ['ask', '承諾してから'], ['closed', '入れない']];
  const doorHTML = () => RULE.map(([k, t]) => `<button class="nf-pol p-${k}${Q.R().pol === k ? ' on' : ''}" data-pol="${k}" tabindex="-1"><i></i>${t}</button>`).join('');
  const countHTML = () => { const n = Q.R().list.filter((e) => e.st === 'ok').length; return n ? `<b>${n}</b> / ${Q.MAX_F}人` : ''; };
  Z.paint = function () {
    if (!Z.up()) return;
    const put = (id, h) => { const b = $(id); if (b._h === h) return false; b._h = h; UI().put(b, h); Q.wireBody(b); return true; };
    pick(); $('.nf-in').classList.toggle('solo', lone()); put('#nf-n', countHTML()); put('#fr-body', listHTML());
    if (put('#nf-one', oneHTML())) $('#nf-one').querySelectorAll('[data-pg]').forEach((b) => { b.onclick = () => { if (page === b.dataset.pg) return; page = b.dataset.pg; sfx('click'); $('.nf-rec').scrollTop = 0; Z.paint(); }; });
  };
  Z.show = function (c) { sel = c; if (!Z.up()) return Z.open(''); Z.paint(); return scr; };
  Z.open = function (add) {
    const back = Q.back, leave = K.inRoom && K.inRoom() && K.role === 'guest' && !K.live;
    const s = (scr = UI().screen(N.page({ id: 'friends', cls: 'nf', title: 'フレンド', sub: '<span id="nf-n"></span>', veil: 'still',
      body: `<div class="nf-in nu-in${lone() ? ' solo' : ''}"><div class="nf-me"><label class="nf-f"><span>名前</span><input id="fr-name" maxlength="12" value="${esc(F.name())}" autocomplete="off" spellcheck="false"></label>
        <div class="nf-code"><span>コード</span><div><b id="fr-code">${Q.show(F.code())}</b>${N.btn({ id: 'fr-copy', label: 'コードをコピー' })}${N.btn({ id: 'fr-link', label: '招待リンクをコピー', cls: 'hot' })}</div></div>
        <div class="nf-door"><span>参加の受け付け</span><div class="nf-pols" id="nf-pols">${doorHTML()}</div></div>
        <div class="nf-f add"><span>フレンドを追加</span><div><input id="fr-add" maxlength="64" value="${esc(Q.show(add || ''))}" placeholder="相手のコード" autocomplete="off" autocorrect="off" spellcheck="false" autocapitalize="characters">${N.btn({ id: 'fr-req', label: '申請する' })}</div><div class="nf-err" id="fr-err">${add ? '招待リンクのコード' : ''}</div></div></div>
        <div class="nf-list nu-scroll" id="fr-body"></div><div class="nf-one" id="nf-one"></div></div>
        <div class="nf-foot">${N.btn({ id: 'fr-rules', label: '仲間と潜る決まり' })}${leave ? N.btn({ id: 'fr-leave', label: '抜ける', cls: 'red' }) : ''}</div><div class="nf-out">${N.btn({ id: 'fr-back', label: back ? '戻る' : '閉じる', key: 'Esc' })}</div>` }), 'nu-scr dim'));
    gen = s._gen; for (const id of ['#fr-body', '#nf-one', '#nf-n']) $(id)._h = null;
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
    const my = gen, k = (e) => { if (scr !== s || UI().gone(s, my)) { window.removeEventListener('keydown', k, true); return; } if (e.key !== 'Escape' || e.isComposing) return; e.preventDefault(); e.stopPropagation(); window.removeEventListener('keydown', k, true); rename(); G.game.escCloseT = performance.now(); Q.close(); };
    window.addEventListener('keydown', k, true);
    Z.paint(); return s;
  };
})();
