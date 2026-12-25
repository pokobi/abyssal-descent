'use strict';
// The PC's title, pause menu and closing screen (a phone keeps ui.js' own). Each function here only draws: it gives the screen with the
// same ids as the older one, and ui.js wires them as ever. The pause menu keeps a .panel with a .col in it as well, since more than one
// hand puts a button there after it is drawn (the friends', a shared game's, the hall's): dress() - once they are all done - gives those the
// looks of the rest. The looks: css/nui_menu.css (every name there starts with nm-).
(function () {
  const N = G.NUI; if (!N || !N.on) return;
  const NM = (G.NuMenu = {}), U = G.U, UI = G.ui, esc = N.esc;
  const EMO = /^[\s\p{Extended_Pictographic}️‍]+/u;

  // how far from the right and the lower edge what is told of a thing under the pointer stops (js/ui.js, #tooltip): where the page's words do
  UI.tipEdge = () => { const w = window.innerWidth, h = window.innerHeight, u = Math.min(2, Math.max(0.5, Math.min(w / 1920, h / 1080))); return [Math.max(10, (w - 1920 * u) / 2 + 96 * u), Math.max(10, 48 * u)]; };

  // ---------------- what the run is so far ----------------
  const KIND = { combat: '⚔', elite: '💀', cursed: '☠', vault: '🗝', trial: '🎯', shop: '🛒', boss: '👑', event: '❔', shrine: '⛩', forge: '⚒', alchemy: '⚗', casino: '🎰', bank: '🏦', auction: '🔨', merc: '🗡', offering: '🕯', dojo: '🤺', arsenal: '🗃' };
  // the way: the areas between two guardians, those behind as what they were, the guardian's crown at the end
  NM.route = function () {
    const R = G.Run, GM = G.game, n = GM.area || 1, tot = R.areas(), C = R.CYCLE, a0 = Math.floor((n - 1) / C) * C + 1, l = [];
    for (let a = a0; a <= Math.min(tot, a0 + C - 1); a++) {
      const boss = R.isBoss(a), kind = (GM.route || [])[a - 1], ic = boss ? KIND.boss : a <= n ? KIND[kind] : R.isPrep(a) ? KIND.shop : '';
      l.push(`<span class="${a === n ? 'on' : a < n ? 'past' : ''}${boss ? ' boss' : ''}">${a === n ? N.LAMP : ''}<i>${ic ? N.icon(ic, 'm') : '<u></u>'}</i><b>${a}</b></span>`);
    }
    const nb = Math.min(tot, Math.ceil(n / C) * C);
    return `<div class="nm-way">${l.join('')}</div><p class="nu-l16 nm-next">${nb === n ? '守護者の間' : `守護者まであと<b>${nb - n}</b>エリア`}</p>`;
  };
  const stat = (l, v) => `<p><span class="nu-l16">${l}</span><b class="nu-n30">${v}</b></p>`;
  NM.stats = (l) => `<div class="nm-stats">${l.map(([a, b]) => stat(a, b)).join('')}</div>`;
  NM.time = () => { const r = G.game.run; return U.time(r.playT !== undefined ? r.playT : G.game.time - r.startT); };
  NM.boons = function (title, most) {
    const P = G.player, l = [...P.buffs].map(([id, n]) => { const b = G.BUFF_BY_ID[id]; return b && { r: b.rarity, icon: G.NuPick.art(b), n: n > 1 ? '×' + n : '', tip: G.NuPick.boonTip(b, n), k: G.NUI.r(b.rarity) }; }).filter(Boolean);
    if (!l.length) return ''; const n = l.length, s = n > (most || 30) ? ' n3' : n > (most || 30) / 2 ? ' n2' : '';
    return `<div class="nm-boons${s}"><div class="nu-hd">${title}<b>${n}</b></div><div class="nu-cells">${l.map((c) => N.cell(Object.assign({ size: 40 }, c))).join('')}</div></div>`;
  };

  // ---------------- the pause menu ----------------
  const b = (id, t, o) => `<button class="btn${o && o.p ? ' primary' : ''}" id="${id}" tabindex="-1">${t}${o && o.sub ? `<small>${o.sub}</small>` : ''}</button>`;
  NM.pause = function () {
    const GM = G.game, R = G.Run, hall = G.Lobby && G.Lobby.active, r = GM.run, c = G.Classes.of(G.player.cls), lk = R.look();
    const now = hall || !r ? `<div class="nm-hall nu-m60">降下口</div><p class="nm-sub"><span>${esc(c.name)}</span><span>${esc(R.label())}</span></p>${NM.stats([['最深エリア', (G.save.data.records.byClass && (G.save.data.records.byClass[c.id] || {}).bestArea) || '—']].concat(G.Meta && G.Meta.got() ? [['功績', U.fmt(G.Meta.pts())]] : []))}`
      : `<div class="nm-area"><b>${GM.area}</b><span>/ ${R.areas()}</span></div><p class="nm-sub"><b class="nu-m30">${esc(R.FIELD_NAME[R.field(GM.area)] || '')}</b><span class="nm-diff" style="--dc:${lk.col}">${esc(lk.label || R.label())}</span></p>${NM.route()}
        ${NM.stats([['時間', NM.time()], ['撃破', U.fmt(r.kills || 0)], ['与ダメージ', U.fmt(Math.round(r.dmgDealt || 0))], ['コイン', U.fmt(r.coins || 0)]])}<div class="nm-team"></div>${NM.boons('加護', 36)}`;
    const s = UI.screen(N.page({ id: 'nm-pause', cls: 'nm-page nm-pause', veil: 'live', title: 'ポーズ',
      body: `<div class="nm-board"></div><div class="panel nm-pz"><div class="col nm-menu">
        ${b('p-resume', '再開', { p: 1 })}${b('p-status', 'ステータス')}${b('p-codex', '図鑑')}${b('p-settings', '設定')}${b('p-help', '操作方法')}${G.Dev && G.Dev.on() ? b('p-dev', 'デバッグ<kbd class="nu-key">F9</kbd>') : ''}<hr class="nu-hr">
        ${GM.canSuspend() ? b('p-susp', '中断して降下口へ', { sub: 'ランを保存' }) : ''}${b('p-quit', '諦めて降下口へ')}</div></div>
        <div class="nm-now">${now}</div><div class="nm-ver">${esc(UI.version())}</div>`,
      foot: [['Esc', '再開']] }), 'nu-scr live');
    queueMicrotask(() => dress(s));
    s.onmousedown = (e) => { if (e.target.closest('button')) e.preventDefault(); };
    return s;
  };
  // the team's part of it, given by a shared game (js/coop): the others' numbers, and that time goes on. h: the keys there are, as words
  NM.team = function (o) {
    const s = document.querySelector('#screens .nm-pause'); if (!s) return false;
    const t = s.querySelector('.nm-team'), f = s.querySelector('.nu-foot');
    if (f && o.keys) for (const w of o.keys.split('　')) { const m = /^(\S+)\s+(.+)$/.exec(w.trim()); if (m && !/長押し/.test(w)) f.insertAdjacentHTML('beforeend', `<span><b>${esc(m[1])}</b>${esc(m[2])}</span>`); else if (w.trim()) f.insertAdjacentHTML('beforeend', `<span>${esc(w.trim())}</span>`); }
    if (o.live) { s.classList.add('with'); s.querySelector('.nu-ttl').insertAdjacentHTML('beforeend', '<small class="nm-live">時間は止まらない</small>'); }
    if (o.rows && t) mates(s, t, o.rows); else if (o.stats && t) t.innerHTML = o.stats;
    return true;
  };
  // Each one's row begins as they stand in the fight (js/nuihud.js: the colour, the name, the health, down or cut off) and follows it, since time
  // goes on: the strip of the others that other screens have over them is not shown here (html.nm-with, css/nui_menu.css).
  // f: gives [the table of numbers, the cards of all - your own first, then the others' in the table's order, the cut off last]
  let each = 0;
  function mates(s, t, f) {
    const box = document.createElement('div'), mark = document.documentElement.classList; box.className = 'nm-tb'; t.prepend(box); let was = '';
    const parse = (h) => { const e = document.createElement('template'); e.innerHTML = h; return e; };
    const draw = () => {
      const [tb, cs] = f(), d = parse(tb), l = [...parse(cs).content.querySelectorAll('.ch-p')], out = (e) => e.classList.contains('away'), here = l.filter((e) => !out(e)), off = l.filter(out);
      const rows = [...d.content.querySelectorAll('tr')].slice(1), name = (e) => e.querySelector('.ch-nm').textContent;
      rows.forEach((r, i) => { const n = r.cells[0], k = i < here.length ? -1 : off.findIndex((e) => n.firstChild && name(e) === n.firstChild.data.trim()), e = i < here.length ? here[i] : off.splice(k, k < 0 ? 0 : 1)[0]; if (e) { n.replaceChildren(e); r.removeAttribute('style'); } });
      if (rows.length) for (const e of off) { const r = document.createElement('tr'), n = document.createElement('td'); n.append(e); r.append(n, document.createElement('td')); r.lastChild.colSpan = 4; rows[0].parentNode.append(r); }
      const h = rows.length ? d.innerHTML : `<div class="nm-ms">${l.map((e) => e.outerHTML).join('')}</div>`; if (h !== was) UI.put(box, was = h);
    };
    draw(); mark.add('nm-with'); clearInterval(each);
    each = setInterval(() => { if (box.isConnected) return draw(); clearInterval(each); mark.remove('nm-with'); }, 150);
  }
  function dress(s) {
    const col = s.querySelector('.nm-menu'); if (!col) return;
    for (const e of col.querySelectorAll('.btn')) {
      const t = [...e.childNodes].find((n) => n.nodeType === 3 && n.data.replace(EMO, '').trim()); if (!t) continue;
      while (e.firstChild && e.firstChild !== t) e.removeChild(e.firstChild);
      t.data = t.data.replace(EMO, ''); e.insertAdjacentHTML('afterbegin', N.LAMP); e.tabIndex = -1;
    }
    // (what they carry: beside the team's numbers, not among the ways out)
    const i = col.querySelector('#insp-pz'), t = s.querySelector('.nm-team'); if (i) { (t || s.querySelector('.nm-now')).appendChild(i); for (const e of i.querySelectorAll('.btn')) e.textContent = e.textContent.replace(EMO, '').replace(/ の装備を見る$/, ''); }
    const last = col.querySelector('hr'), fr = col.querySelector('#p-friends'); if (last && fr && (last.compareDocumentPosition(fr) & 4)) last.before(fr);
  }

  // ---------------- the title: the name of the game, and the way in ----------------
  // cont: { id, line } the run to go on with, or { why } where another tab is playing it
  NM.title = function (cont) {
    const it = (id, t, sub, off, p) => `<button class="nm-t${p ? ' primary on' : ''}${sub ? ' two' : ''}" id="${id}"${off ? ' disabled' : ''} tabindex="-1">${N.LAMP}<b>${t}</b>${sub ? `<small>${sub}</small>` : ''}</button>`;
    const s = UI.screen(`<div class="nu nu-page nm-page nm-title" data-sig="nm-title"><div class="nm-dark"></div><div class="nu-stage"><div class="title-logo">ABYSSAL DESCENT</div><div class="title-jp">深淵降下</div>
      <div class="nm-tm title-menu${cont ? ' has-cont' : ''}">${cont ? it('t-cont', '続きから', cont.why ? esc(cont.why) : esc(N.bare(cont.line)), !!cont.why, !cont.why) : ''}${it('t-enter', '入る', '', false, !cont || !!cont.why)}${it('t-settings', '設定')}${it('t-quit', 'ゲーム終了')}</div>
      <div class="nu-foot">ゲーム開始時にマウスカーソルを固定</div><div class="nm-ver">${esc(UI.version())}</div></div></div>`, 'nu-scr');
    const l = [...s.querySelectorAll('.nm-t')]; for (const e of l) e.onmouseenter = () => { if (!e.disabled) l.forEach((x) => x.classList.toggle('on', x === e)); };
    s.onmousedown = (e) => { if (e.target.closest('button')) e.preventDefault(); };
    return s;
  };

  // ---------------- the window that cannot be closed from here ----------------
  NM.quit = function (bad) {
    return UI.screen(N.page({ id: 'nm-quit', cls: 'nm-page nm-quit', veil: 'still', body: `<div class="nm-mid"><h2 class="nu-m30">ゲーム終了</h2><p class="nu-t20${bad ? ' nu-red' : ''}">${bad ? '記録を保存できませんでした' : '記録は保存済み'}</p><p class="nu-l16">${bad ? 'ブラウザの保存設定と空き容量を確認してください' : 'このタブを閉じれば終了'}</p>${N.btn({ label: '戻る', key: 'Esc', id: 'q-back', tip: 'data-esc' })}</div>` }), 'nu-scr dim');
  };
  // the browser wants a press before it gives the pointer back
  NM.click = () => UI.screen(`<div class="nu nu-page nm-page nm-click clicklock" id="cl" data-sig="nm-click"><div class="nu-veil live"></div><div class="nu-stage"><p>${N.LAMP}クリックして再開</p></div></div>`, 'nu-scr live');
})();
