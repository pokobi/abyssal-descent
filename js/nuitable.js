'use strict';
// The PC's 功績の台 (a phone keeps meta.js' own). Two pages under one heading: what every class starts a run with (this file), and each
// class's own (js/nuiclass.js NC.tree, opened as this table's second page). Here: all of them at the left, a drawing, a name and the
// steps taken, no more; the one chosen in the middle, with its steps, the price of the next and the way back; its drawing large at the
// right. It only draws: the rules, the prices and the wiring (data-buy / data-ref / data-mc, #mt-all, #mt-back) are meta.js
// M.openTable's. The looks: css/nui_table.css (every name there starts with nb-).
(function () {
  const N = G.NUI, NC = G.NuClass; if (!N || !N.on || !NC) return;
  const NT = (G.NuTable = {}), U = G.U, UI = G.ui, esc = N.esc;
  // (how many or how much of it stands on the steps: the line says only of what. The others keep meta.js' words)
  const SAY = { boon: '出発時に選べる加護', hp: '最大HP', cd: 'スキル・アルティメットのクールタイム', coins: '出発時のコイン', freeForge: 'エリアごとに無料になる防具のリロール', lantern: '出発時の魂の灯火' };
  const say = (c) => SAY[c.id] || (c.id === 'flask' ? c.desc.replace(/^[^。]*。/, '') : c.desc);
  // a step's word: the number large, what it counts beside it
  const big = (t) => { const x = /^([+-]?[\d,.]+)(.*)$/.exec(t); return x ? `${x[1]}${x[2] ? `<small>${esc(x[2])}</small>` : ''}` : `<u>${esc(t)}</u>`; };
  const steps = (c) => c.steps || [c.id === 'perk1' ? '1つ' : 'あり'];
  // the colour each stands in: its drawing in the list, the light under it at the right
  const HUE = { boon: '#C9A0E8', hp: '#F0787F', flask: '#86CF95', cd: '#83BDEB', coins: '#F0C35E', freeForge: '#EF9A5A', lantern: '#FFB45E', perk1: '#7FD0C0', bounty: '#DDB98A', merc: '#AFC0D6' };
  const hue = (c) => `--hc:${HUE[c.id] || '#DAD4C8'}`;
  let at = '', had = null; // (which is chosen; the steps as last drawn, so that one just bought is seen to light up)

  // ---------------- the switch between the two pages, on both ----------------
  NT.tabs = (on) => `<div class="nb-tabs">${N.tabs([{ id: 'common', label: '共通の強化', on: on === 'common' }, { id: 'cls', label: 'クラスの強化', on: on === 'cls' }], { keys: ['Q', 'E'] })}</div>`;
  // go(): to the other page
  NT.wireTabs = function (s, go) {
    const gen = s._gen;
    s.querySelectorAll('.nb-tabs .nu-tab').forEach((b) => { b.onclick = () => { if (!b.classList.contains('on')) go(); }; });
    const k = (e) => {
      if (UI.gone(s, gen)) { window.removeEventListener('keydown', k, true); return; }
      if (e.repeat || e.ctrlKey || e.altKey || e.metaKey || (e.code !== 'KeyQ' && e.code !== 'KeyE')) return;
      e.preventDefault(); e.stopImmediatePropagation(); go();
    };
    window.addEventListener('keydown', k, true);
  };
  const toClasses = (back) => { G.sfx.ui('click'); G.Meta.openClass(NT.cls || G.Classes.last(), back, { table: true }); };

  // ---------------- the steps of one thing and what the next costs: on both pages ----------------
  // o: names (html), cls (a class each: their rarities), n: how many are reached, free: so many of them come with it, price(i), lit: the
  // last one just bought, undo: attributes of the way back
  NT.ladder = (o) => `<div class="nb-lad n${o.names.length}">${o.names.map((t, i) => { const on = i < o.n, now = i === o.n - 1, nx = i === o.n;
    return `<div class="${on ? 'on' : nx ? 'nx' : ''}${now ? ' now' : ''}${now && o.lit ? ' lit' : ''}${o.cls && o.cls[i] ? ' ' + o.cls[i] : ''}"><em>${now ? '今' : nx ? '次' : ''}</em><b>${t}</b><s></s>${now && o.n > (o.free | 0) ? `<button class="nu-btn nb-undo" ${o.undo} tabindex="-1">払い戻す <b>+${U.fmt(o.price(i))}</b></button>` : `<span>${on ? '' : NC.pts(o.price(i))}</span>`}</div>`; }).join('')}</div>`;
  // (price 0: nothing further)
  NT.deal = function (o) {
    const have = G.Meta.data().pts, ok = have >= o.price; if (!o.price) return '<div class="nb-deal"><p class="nb-max">最大</p></div>';
    return `<div class="nb-deal"><button class="nu-go nb-go${ok ? '' : ' poor'}" ${o.buy} data-price="${o.price}" tabindex="-1">${o.label || '強化する'}<b>${NC.pts(o.price)}</b></button>
        <p class="nb-left"><span>功績</span><b>${U.fmt(have)}</b>${ok ? `<i class="nu-to">${G.BagCard.SV.to}</i><b>${U.fmt(have - o.price)}</b>` : `<span class="nu-red">あと ${U.fmt(o.price - have)}</span>`}</p></div>`;
  };

  NT.draw = function (back) {
    const M = G.Meta, m = M.data(), HU = G.HallUI, L = M.COMMON, again = () => M.openTable(back);
    const num = (c) => Math.min(c.price.length, m.buy[c.id] | 0), can = (c) => { const x = M.nextCommon(c.id); return !!x && m.pts >= x.price; };
    if (!M.COMMON_BY[at]) at = (L.find(can) || L[0]).id;
    const up = had && document.querySelector('#screens .nb-page') ? L.filter((c) => num(c) > (had[c.id] | 0)).map((c) => c.id) : [];
    had = Object.fromEntries(L.map((c) => [c.id, num(c)]));

    // the list: lit steps at the foot, the next one glowing where the points are enough for it
    const tile = (c) => {
      const n = num(c), full = n >= c.price.length;
      return `<button class="nb-it${n ? ' own' : ''}${full ? ' full' : can(c) ? ' can' : ''}${c.id === at ? ' on' : ''}" data-at="${c.id}" style="${hue(c)}" tabindex="-1">${N.LAMP}<i class="nb-ic">${N.icon(c.icon, 'm')}</i><b>${esc(c.name)}</b><span class="nb-tk">${c.price.map((p, i) => `<s class="${i < n ? 'on' : i === n && !full ? 'nx' : ''}${i === n - 1 && up.includes(c.id) ? ' lit' : ''}"></s>`).join('')}</span></button>`;
    };

    // the one chosen: its steps - the one reached, the next with its price
    const c = M.COMMON_BY[at], n = num(c), nx = M.nextCommon(c.id), names = steps(c);
    const ladder = NT.ladder({ names: names.map(big), n, price: (k) => c.price[k], lit: up.includes(c.id), undo: `data-ref="${c.id}"` });
    const deal = NT.deal({ price: nx && nx.price, buy: `data-buy="${c.id}"`, label: n ? '強化する' : '解放する' });
    // who comes along: seen from the first, chosen once bought
    const mercs = () => {
      const MS = G.Rooms2.MERCS, cur = M.mercOf(m), can1 = M.mercKinds(n), d0 = MS[cur];
      return `<div class="nb-mercs${n ? '' : ' shut'}"><div class="nu-hd">連れて行く傭兵</div><div class="nb-mrow">${Object.keys(MS).concat('none').map((k) => {
        const d = MS[k], free = !!n && (!d || can1.includes(k)), on = !!n && cur === k;
        return `<button class="nb-merc${on ? ' on' : ''}${free ? '' : ' off'}"${free && !on ? ` data-mc="${k}"` : ''} ${d ? N.tip(d.name, d.role, U.descHTML(d.desc) + (free || !n ? '' : '<div class="nc-tn">「全5種」で解放</div>')) : ''} tabindex="-1">${N.LAMP}<i class="nb-pi">${d ? N.icon(d.icon, 'm') : '<u class="nc-none"></u>'}</i><b>${d ? esc(d.name.replace('傭兵', '')) : 'なし'}</b></button>`;
      }).join('')}</div><p class="nu-l16">${n && d0 ? `${esc(d0.role)}　${U.descHTML(d0.desc)}` : ''}</p></div>`;
    };
    const used = M.spent(m);
    const s = UI.screen(N.page({ id: 'nb-table', cls: 'nb-page nb-top', title: '功績の台', chips: NC.purse(),
      body: `${NT.tabs('common')}<div class="nb-list">${L.map(tile).join('')}</div>
        <div class="nb-one${nx ? '' : ' full'}" data-id="${c.id}" style="${hue(c)}"><div class="nb-nm">${esc(c.name)}</div><p class="nb-say">${esc(say(c))}</p>${ladder}
          ${deal}${m.got ? '' : `<p class="nu-l16 nb-how">${M.WORDS.how}</p>`}${c.id === 'merc' ? mercs() : ''}</div>
        <div class="nb-art${n ? ' own on' : ''}${nx ? '' : ' full'}" style="${hue(c)};--k:${(n / c.price.length).toFixed(2)}"><u class="nb-glow"></u>${N.emblem(c.icon, { size: 320, tone: n ? 'gold' : 'iron' })}<u class="nb-floor"></u></div>
        <div class="nc-back">${N.btn({ label: HU ? HU.leaveWord(back) : '戻る', key: 'Esc', id: 'mt-back', tip: 'data-esc' })}</div>
        <div class="nu-ops nc-ops">${N.btn({ label: '全て払い戻す', id: 'mt-all', off: !used })}</div>`,
      foot: [['W・A・S・D', '選ぶ']] }), 'nu-scr dim');
    N.bake(s);
    s.onmousedown = (e) => { if (e.target.closest('button')) e.preventDefault(); };
    if (up.length) { const a = s.querySelector('.nb-art'); a.classList.remove('pop'); void a.offsetWidth; a.classList.add('pop'); }
    const pick = (id) => { if (id === at || !M.COMMON_BY[id]) return; at = id; G.sfx.ui('select'); again(); };
    s.querySelectorAll('[data-at]').forEach((b) => { b.onclick = () => pick(b.dataset.at); });
    NT.wireTabs(s, () => toClasses(back));
    // (two in a row)
    const gen = s._gen, STEP = { ArrowUp: -2, KeyW: -2, ArrowDown: 2, KeyS: 2, ArrowLeft: -1, KeyA: -1, ArrowRight: 1, KeyD: 1 };
    const key = (e) => {
      if (UI.gone(s, gen)) { window.removeEventListener('keydown', key, true); return; }
      const d = STEP[e.code]; if (!d || e.ctrlKey || e.altKey || e.metaKey) return;
      e.preventDefault(); e.stopImmediatePropagation(); const i = L.findIndex((x) => x.id === at) + d; if (L[i]) pick(L[i].id);
    };
    window.addEventListener('keydown', key, true);
    return s;
  };
  // a price that cannot be paid: said by a shake (the sound is meta.js')
  NT.nope = function (b) { b.classList.remove('nope'); void b.offsetWidth; b.classList.add('nope'); };
})();
