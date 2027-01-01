'use strict';
// The PC's screen of the weapon rack (武器棚), made of the shared parts (js/nui.js, css/nui.css; what is only its own: css/nui_rack.css) and
// of the codex's squares and figures (js/nuicodex.js): the set worn at the left - each gun with its sockets under it, the skills, the
// class's own 秘伝 -, what can go in the place chosen there in the middle, a page at a time, and the one pointed at (else the one worn) at
// the right. What may be worn and the wearing of it is js/armory.js's (AR.parts); a phone draws that file's own.
(function () {
  const N = G.NUI, AR = G.Armory, Q = AR && AR.parts, X = G.NuCodex && G.NuCodex.parts; if (!N || !N.on || !Q || !X) return;
  const Z = (G.NuRack = {});
  const esc = N.esc, UI = G.ui, ui = Q.ui, L = G.Lobby, C = () => G.Classes, P = () => G.player, sfx = (k) => G.sfx.ui(k), $ = (q) => scr.querySelector(q);
  let scr = null, gen = 0, page = 0, items = [], over = null, d = null, kit = null;
  const PER = Z.PER = { gun: 16, tile: 24 };
  // (the keys as the HUD's small tiles name them: a mouse's side button M4)
  const TG = (a) => G.input.tagName(a), WK = (n) => TG('w' + n);

  // ---------------- the place being filled ----------------
  const melee = () => (ui.tab === 'att' ? ui.as : ui.ws) === 'm';
  const wOf = (i) => (i === 'm' ? d.m : d.g[i]), defOf = (i) => { const x = wOf(i), o = x && (i === 'm' ? G.MELEE_BY_ID : G.WEAPON_BY_ID)[x.id]; return o ? G.armAt(o, x.rar) : null; };
  const kind = () => (ui.tab === 'weapon' ? (melee() ? 'melee' : 'weapon') : ui.tab === 'att' ? 'attachment' : ui.tab === 'skill' ? (ui.ss === 0 ? 'ult' : 'skill') : 'perk');
  const all = () => { const k = kind(); return k === 'weapon' ? G.WEAPONS : k === 'melee' ? Q.MELEE() : k === 'attachment' ? G.ATTACHMENTS.filter((a) => a.slot === ui.sock) : k === 'ult' ? G.ULTS : k === 'skill' ? G.SKILLS : []; };
  const RF = () => (ui.tab === 'weapon' ? 'rf' : ui.tab === 'att' ? 'arf' : 'srf');
  const worn = () => { const k = kind(); return k === 'weapon' || k === 'melee' ? (wOf(ui.ws) || {}).id : k === 'attachment' ? (ui.as === 'm' ? d.m && d.m.core : d.g[ui.as] && d.g[ui.as].atts[ui.sock]) : k === 'perk' ? null : d.s[ui.ss]; };
  const byId = (id) => { const k = kind(); return !id ? null : k === 'weapon' ? G.WEAPON_BY_ID[id] : k === 'melee' ? G.MELEE_BY_ID[id] : k === 'attachment' ? G.ATT_BY_ID[id] : k === 'perk' ? C().PERK[id] : G.SKILL_BY_ID[id]; };
  const why = (o) => (ui.tab === 'att' ? AR.why(o, { def: defOf(ui.as) }) : '');
  // (where else of the set it is: the numbers of the guns, the key of the skill)
  const mark = (o) => { const k = kind(); return k === 'weapon' ? [0, 1].filter((i) => d.g[i] && d.g[i].id === o.id).map((i) => WK(i + 1)).join(' ') : k === 'skill' ? (d.s.indexOf(o.id) > 0 ? Q.KEYS()[d.s.indexOf(o.id)] || '' : '') : ''; };

  // ---------------- the left: the set worn ----------------
  const sock = (i, sl) => { const x = wOf(i), id = i === 'm' ? x && x.core : x && x.atts[sl], a = id && G.ATT_BY_ID[id], on = ui.tab === 'att' && ui.as === i && ui.sock === sl, q = a ? null : N.ownCore(defOf(i), sl); return `<button class="nk-s${on ? ' on' : ''}" data-s="att:${i}:${sl}" tabindex="-1"${x ? '' : ' disabled'} ${q ? N.tip(q.name, G.ATT_SLOTS[sl].name, q.desc) : N.tip(a ? a.name : G.ATT_SLOTS[sl].name, a ? G.ATT_SLOTS[sl].name : '', a ? G.U.descHTML(a.desc) : '', a && a.rarity)}><span class="nu-cell s40 ${N.r(a ? a.rarity : 'common')}${on ? ' on' : ''}${q ? ' nu-own' : a ? '' : ' nk-no'}"${q ? ` style="--ec:${q.col}"` : ''}>${N.LAMP}<i class="nu-cell-i">${q ? q.html : N.icon(a ? a.icon : G.ATT_SLOTS[sl].icon, a ? '' : 'l')}</i></span></button>`; };
  function arm(i, n) {
    const o = defOf(i), t = i === 'm' ? 'melee' : 'weapon', on = ui.tab === 'weapon' && ui.ws === i;
    return `<div class="nk-w ${N.r(o ? o.rarity : 'common')}${on ? ' on' : ''}" data-s="weapon:${i}">${N.LAMP}<span class="nk-pic">${o ? X.pic(o, t, 216, 78) : ''}</span><span class="nk-wn">${N.key(WK(n))}<b>${o ? esc(o.name) : 'なし'}</b>${o ? `<small>${esc(Q.rname(o.rarity))}</small>` : ''}</span><span class="nk-socks">${(i === 'm' ? ['core'] : o ? G.attSlots(o) : Object.keys(G.ATT_SLOTS)).map((s) => sock(i, s)).join('')}</span></div>`;
  }
  function setHTML() {
    const K = d.s.map((_, i) => TG('skill' + (i + 1))), c = C().of(P().cls);
    const sk = d.s.map((id, i) => { const o = id && G.SKILL_BY_ID[id], on = ui.tab === 'skill' && ui.ss === i; return `<button class="nk-k${on ? ' on' : ''}" data-s="skill:${i}" tabindex="-1" aria-label="${esc(o ? o.name : i ? 'スキル' : 'アルティメット')}"><span class="nu-cell ${N.r(o ? o.rarity : 'common')}${on ? ' on' : ''}${o ? '' : ' nk-no'}">${N.LAMP}<i class="nu-cell-i">${o ? N.icon(o.icon, 'l') : ''}</i></span><b>${esc(K[i] || '')}</b></button>`; }).join('');
    const pk = d.p.map((id, t) => { const o = id && C().PERK[id]; return `<button class="nk-p${ui.tab === 'perk' ? ' on' : ''}" data-s="perk:${t}" tabindex="-1">${N.LAMP}<i>${N.icon(o ? o.icon : c.icon, 'l')}</i><b>${o ? esc(o.name) : 'なし'}</b><small>${esc(C().TIER[t])}</small></button>`; }).join('');
    return `<h3>武器</h3>${arm(0, 1)}${arm(1, 2)}${arm('m', 3)}<h3>スキル</h3><div class="nk-ks">${sk}</div><h3>秘伝</h3><div class="nk-ps">${pk}</div>`;
  }

  // ---------------- the middle: what can go there ----------------
  const chip = (a, t, on, r) => `<button class="nk-c${on ? ' on' : ''}${r ? ' ' + N.r(r) : ''}" data-a="${a}" tabindex="-1">${t}</button>`;
  function toolsHTML() {
    const k = kind(), l = all(), i = ui.tab === 'att' ? ui.as : ui.ws, key = RF(), rars = [...new Set(l.map((o) => o.rarity))].sort((a, b) => G.RARITY_ORDER.indexOf(a) - G.RARITY_ORDER.indexOf(b));
    const at = k === 'weapon' ? `武器 ${WK(i + 1)}` : k === 'melee' ? '近接武器' : k === 'attachment' ? `${esc(defOf(i) ? defOf(i).name : '')}<small>${esc(G.ATT_SLOTS[ui.sock].name)}</small>` : k === 'ult' ? 'アルティメット' : k === 'skill' ? `スキル ${esc(Q.KEYS()[ui.ss] || '')}` : `${esc(C().of(P().cls).name)}の秘伝`;
    if (k === 'perk') return `<div class="nk-at"><b>${at}</b></div>`;
    const cats = k === 'weapon' || k === 'melee' ? [...new Set(l.map((o) => o.cat))] : [], fam = cats.length > 1 ? `<div class="nx-sort nk-kf" id="nk-kf"><button class="nx-so" data-fam tabindex="-1">${ui.kf === 'all' ? '全ての種類' : esc(ui.kf)}<i class="nx-ar d"></i></button><div class="nx-pop">${chip('kf:all', '全ての種類', ui.kf === 'all') + cats.map((c) => chip('kf:' + c, esc(c), ui.kf === c)).join('')}</div></div>` : '';
    return `<div class="nk-at"><b>${at}</b><span>図鑑 <b>${l.filter((o) => Q.known(k, o, kit)).length}</b> / ${l.length}</span></div>`
      + `<div class="nk-cs">${fam}${chip(key + ':all', '全て', ui[key] === 'all') + rars.map((r) => chip(key + ':' + r, Q.rname(r), ui[key] === r, r)).join('')}</div>`;
  }
  const per = () => (/^(weapon|melee)$/.test(kind()) ? PER.gun : PER.tile), pages = () => Math.max(1, Math.ceil(items.length / per()));
  function cell(o, i) {
    const k = kind(), gun = k === 'weapon' || k === 'melee', met = Q.known(k, o, kit), on = worn() === o.id, no = met && why(o), m = met ? mark(o) : '';
    const art = !met ? '<span class="nx-q">?</span>' : gun ? X.pic(o, k, 158, 74) : N.icon(o.icon, k === 'attachment' ? '' : 'l');
    return `<button class="nx-it ${gun ? 'gun' : 'tile'}${on ? ' on' : ''}${met ? '' : ' unmet secret'}${no ? ' nk-cant' : ''}" data-i="${i}"${met ? ` data-id="${esc(o.id)}"` : ''} tabindex="-1"><span class="nu-cell ${N.r(met ? o.rarity : 'common')}${on ? ' on' : ''}">${N.LAMP}<i class="nu-cell-i">${art}</i>${met && k === 'attachment' ? N.only(o, true) : ''}${m ? `<em class="nk-m">${esc(m)}</em>` : ''}</span><span class="nx-nm">${met ? X.fold(N.bare(o.name)) : '？？？'}</span></button>`;
  }
  function perksHTML() {
    const c = C().of(P().cls);
    return `<div class="nk-perks">${(C().PERKS[c.id] || []).map((pair, t) => `<h3>${esc(C().TIER[t])}</h3><div class="nk-pair">${pair.map((o) => `<button class="nk-perk${d.p[t] === o.id ? ' on' : ''}" data-a="perk:${o.id}" tabindex="-1">${N.LAMP}<i>${N.icon(o.icon, 'l')}</i><b>${esc(o.name)}</b><span>${esc(o.desc).replace(/[+−-]?\d+(\.\d+)?(%|秒|m|枚|回|発|個)?/g, '<b class="cd-n">$&</b>')}</span></button>`).join('')}</div>`).join('')}</div>`;
  }
  function list() {
    const k = kind(), key = RF(), g = $('#nk-grid'); if (k === 'perk') { items = []; g.className = 'nx-grid nk-pg'; UI.put(g, perksHTML()); UI.put($('#nk-page'), ''); return; }
    items = Q.byRar(all().filter((o) => (!/^(weapon|melee)$/.test(k) || ui.kf === 'all' || o.cat === ui.kf) && (ui[key] === 'all' || o.rarity === ui[key])));
    const n = per(); page = Math.max(0, Math.min(pages() - 1, page)); g.className = 'nx-grid ' + (n === PER.gun ? 'gun' : 'tile');
    UI.put(g, items.slice(page * n, page * n + n).map((o, i) => cell(o, page * n + i)).join('') || '<div class="nx-none">該当なし</div>'); X.shots(g);
    UI.put($('#nk-page'), pages() > 1 ? `<button class="nx-pg" data-pg="-1" tabindex="-1"${page ? '' : ' disabled'}><i class="nx-ar l"></i></button><span class="nx-line"><i class="nx-thumb" style="left:${(page / pages() * 100).toFixed(3)}%;width:${(100 / pages()).toFixed(3)}%"></i></span><span class="nx-pn"><b>${page + 1}</b> / ${pages()}</span><button class="nx-pg" data-pg="1" tabindex="-1"${page < pages() - 1 ? '' : ' disabled'}><i class="nx-ar"></i></button>` : '');
  }

  // ---------------- the right: the one pointed at, else the one worn ----------------
  function one() {
    let k = kind(); const e = $('#nk-one'), id = worn(), on = k === 'attachment' && !over && !id, w = on ? defOf(ui.as) : byId(id), o = over || w; if (k === 'perk' || !o) { UI.put(e, ''); return; } if (on) k = ui.as === 'm' ? 'melee' : 'weapon'; // (an empty socket: the weapon it is on)
    const mine = !!w && o === w, gun = k === 'weapon' || k === 'melee', x = gun && mine ? defOf(ui.ws) : o, no = on ? '' : why(o), cur = gun && wOf(ui.ws);
    const art = gun ? X.pic(x, k, 430, 176, true) : `<i>${N.icon(x.icon, k === 'attachment' ? '' : 'l')}</i>`;
    const f = X.FACTS[k === 'ult' ? 'skill' : k], sp = k === 'ult' || k === 'skill' ? (() => { try { return G.StatusUI.skillParts(o.id); } catch (er) { return null; } })() : null;
    UI.put(e, `<div class="nx-d ${N.r(x.rarity)}"><div class="nk-band">${art}</div><div class="nu-kind"><b>${esc(Q.rname(x.rarity))}</b><span>${esc(gun ? x.cat : k === 'attachment' ? G.ATT_SLOTS[o.slot].name : k === 'ult' ? 'アルティメット' : 'スキル')}</span>${G.Labels.html(x)}</div><b class="nx-name">${esc(N.bare(x.name))}</b>
      ${no ? `<div class="nk-why">${esc(no)}</div>` : ''}${gun && mine ? `<div class="nk-rar">${AR.rars(x).map((r) => chip('wr:' + r, Q.rname(r), cur.rar === r, r)).join('')}</div>` : ''}
      <div class="nk-txt nu-scroll">${x.desc ? `<div class="nx-desc">${sp ? sp.desc : G.U.descHTML(x.desc)}</div>` : ''}${f ? f(x, k, sp) : ''}</div>
      ${mine && !(k === 'melee' || k === 'ult') ? `<div class="nk-off">${N.btn({ label: '外す', tip: `data-a="${k === 'weapon' ? 'wclr' : k === 'attachment' ? 'aoff' : 'soff'}"` })}</div>` : ''}</div>`); X.shots(e);
  }

  // ---------------- the screen ----------------
  // (js/armory.js draws it again after each press: what stays the same keeps its node)
  Z.draw = function (first) {
    const back = Q.back; d = AR.cur(); kit = Q.kitIds(P().cls); if (first) { page = 0; over = null; }
    if (ui.tab === 'att' && !wOf(ui.as)) ui.tab = 'weapon'; if (ui.tab === 'att' && ui.as === 'm') ui.sock = 'core';
    const sv = AR.saved(P().cls), same = sv && JSON.stringify(sv) === JSON.stringify(AR.clean(d, P().cls));
    if (!scr || UI.gone(scr, gen) || !scr.querySelector('#nk-grid')) {
      scr = UI.screen(N.page({ id: 'rack', cls: 'nk nx', title: '武器棚', veil: 'still', chips: '<span class="nu-chip" id="nk-st"></span>',
        body: `<div class="nk-set" id="nk-set"></div><div class="nk-tools" id="nk-tools"></div><div class="nx-grid" id="nk-grid"></div><div class="nx-page" id="nk-page"></div><div class="nk-one" id="nk-one"></div><div class="nk-foot" id="nk-foot"></div><div class="nk-out">${N.btn({ id: 'ar-back', label: G.HallUI ? G.HallUI.leaveWord(back) : '閉じる', key: 'Esc', tip: 'data-a="back" data-esc' })}</div>` }), 'nu-scr dim'); gen = scr._gen;
      scr.onclick = press; scr.onmousedown = (e) => { const f = $('#nk-kf'); if (f && !e.target.closest('#nk-kf')) f.classList.remove('open'); }; scr.onwheel = wheel; scr.onmouseover = (e) => { const b = e.target.closest('#nk-grid .nx-it'), o = b ? items[+b.dataset.i] : null, v = o && Q.known(kind(), o, kit) ? o : null; if (b && v !== over) { over = v; one(); } else if (!b && over && !e.target.closest('#nk-one')) { over = null; one(); } };
    }
    const st = $('#nk-st'); UI.put(st, `<b>${L.loaned ? '棚の装備' : 'クラスの初期装備'}</b>`);
    UI.put($('#nk-set'), setHTML()); X.shots($('#nk-set')); UI.put($('#nk-tools'), toolsHTML()); list(); one();
    UI.put($('#nk-foot'), N.btn({ label: '初期装備に戻す', off: !L.loaned, tip: 'data-a="reset"' }) + N.btn({ label: '前の組み合わせを呼び戻す', off: !(sv && !same), tip: 'data-a="recall"' }));
    return scr;
  };
  function press(e) {
    if (e.target.closest('[data-fam]')) { sfx('click'); $('#nk-kf').classList.toggle('open'); return; }
    const s = e.target.closest('[data-s]'), a = e.target.closest('[data-a]'), g = e.target.closest('.nx-pg'), it = e.target.closest('#nk-grid .nx-it'), ln = e.target.closest('.nx-line');
    if (g && !g.disabled) return flip(+g.dataset.pg);
    if (ln) { const r = ln.getBoundingClientRect(), p = Math.floor((e.clientX - r.left) / r.width * pages()); return flip(p - page); }
    if (it) { const o = items[+it.dataset.i], k = kind(); if (!o || !Q.known(k, o, kit)) return; if (why(o)) { sfx('deny'); return; } over = null; Q.act((k === 'attachment' ? 'aput:' : k === 'skill' || k === 'ult' ? 'sput:' : 'wput:') + o.id); return; }
    if (a && !a.disabled) { if (/^(kf|rf|arf|srf):/.test(a.dataset.a)) page = 0; Q.act(a.dataset.a); return; }
    if (!s || s.disabled) return;
    const [t, i, q] = s.dataset.s.split(':'), n = i === 'm' ? 'm' : +i; ui.tab = t; over = null; page = 0; sfx('click');
    if (t === 'weapon') { if ((ui.ws === 'm') !== (n === 'm')) { ui.kf = 'all'; ui.rf = 'all'; } ui.ws = ui.as = n; } else if (t === 'att') { ui.as = ui.ws = n; ui.sock = q; ui.arf = 'all'; } else if (t === 'skill') { if ((ui.ss === 0) !== (n === 0)) ui.srf = 'all'; ui.ss = n; }
    { const id = t === 'perk' ? null : worn(), key = RF(); if (id) { const o = byId(id); if (ui[key] !== 'all' && o && o.rarity !== ui[key]) ui[key] = 'all'; } }
    Z.draw(); const w = items.findIndex((o) => o.id === worn()); if (w >= per()) { page = Math.floor(w / per()); list(); }
  }
  const flip = (v) => { const p = Math.max(0, Math.min(pages() - 1, page + v)); if (p === page) return; page = p; sfx('hover'); list(); };
  let sum = 0, at = 0;
  function wheel(e) { const x = e.target.closest('.nk-txt'); if (x && x.scrollHeight > x.clientHeight + 2) return; e.preventDefault(); const now = performance.now(); if (now - at > 260) sum = 0; at = now; sum += e.deltaMode ? e.deltaY * 40 : e.deltaY; if (Math.abs(sum) < 60) return; const v = Math.sign(sum); sum = 0; flip(v); }
})();
