'use strict';
// The places where things are bettered on a PC: the workbench (durability.js), the armour forge (forge.js) and the like (the buying counter is
// the bag's own screen: pawn.js, invui.js). What can be done there, for how much, and the doing of it stay in those files; here is only the screen of each. One shape for all of them: the thing
// chosen at the left, large, with its numbers and what is to be done with it; everything there is to choose from at the right.
// The parts: nui.js (N), nuitag.js (T); the looks: css/nui_shop.css (ns-, and nt- for a card's own lines). A phone draws its own.
(function () {
  const N = G.NUI, NT = G.NuTag; if (!NT) return;
  const NS = (G.NuShop = {});
  const U = G.U, T = NT.parts, esc = N.esc, fmt = (n) => U.fmt(n), P = () => G.player, GM = () => G.game, W = () => G.weapons;
  const R0 = (v) => String(Math.round(v)), dim = (icon) => `<i class="nt-wait">${N.icon(icon, 'm')}</i>`; // (dim: a weapon's drawing while its picture is made)
  const dif = (a, b, f, low) => { const n = (v) => +String(f(v)).replace(/,/g, ''); return N.diff(n(a), n(b), f, low); }; // (by the two figures shown, not by what they were rounded from)

  // ---------------- what they share ----------------
  // one key for each screen: hears(e) says whether it was its own
  let hears = null;
  window.addEventListener('keydown', (e) => {
    if (!hears || e.repeat || e.ctrlKey || e.altKey || e.metaKey) return;
    if (!document.querySelector('#screens .ns-page')) { hears = null; return; }
    if (G.InvUI.isOpen() || G.ui.over || G.input.typing(e.target)) return;
    if (hears(e)) { e.preventDefault(); e.stopImmediatePropagation(); }
  }, true);
  const isUp = (id) => !!document.querySelector(`#screens .ns-page[data-sig="${id}"]`);
  // o: { title, sub, body, foot, cls, close (its words, null: none), key(e), click(e, s) } -> the screen
  NS.page = function (id, o) {
    const g = GM(); g.state = 'modal'; g._keepModal = false; G.input.exitLock();
    const s = G.ui.screen(N.page({ id, title: o.title, sub: o.sub, chips: N.chips(), cls: 'ns-page' + (o.cls ? ' ' + o.cls : ''), veil: 'still', body: o.body + (o.close === null ? '' : `<div class="ns-out">${N.btn({ id: o.closeId || 'pw-close', label: o.close || '閉じる', key: 'Esc' })}</div>`), foot: o.foot }), 'nu-scr dim');
    const x = s.querySelector('.ns-out > button'); if (x) x.onclick = () => { G.sfx.ui('back'); (o.leave || NS.leave)(); };
    s.onmousedown = (e) => { if (e.target.closest('button')) e.preventDefault(); };
    s.onclick = (e) => { if (!e.target.closest('.ns-out')) o.click(e, s); };
    hears = o.key || null;
    N.live(s); N.bake(s); NT.fill(s);
    return s;
  };
  NS.leave = () => { const g = GM(); g._keepModal = false; g.resume(); };
  const enter = (e) => e.code === 'Enter' || e.code === 'NumpadEnter';
  // the money before and after
  const purse = (v) => { const c = GM().run ? GM().run.coins : 0; return c + v < 0 ? `<span class="ns-purse no">あと ${N.coin()}<b>${fmt(-(c + v))}</b></span>` : `<span class="ns-purse">所持金 ${fmt(c)}<i class="nu-to">${G.BagCard.SV.to}</i>${N.coin()}<b>${fmt(c + v)}</b></span>`; };

  // ================ the workbench ================
  // DU.arms(): each { key, kind, where, def, w, it }. Mended whole, or raised to the next rarity (and whole with it)
  let bench = { sel: '' };
  NS.bench = function () {
    const DU = G.Dur, A = DU.arms(), k = (t) => W().durOf(t.it || t.w), own = A.filter((t) => !t.it), bag = A.filter((t) => t.it), u = N.u(), b = NT.BV();
    if (!isUp('bench')) bench = { sel: '' };
    const t = A.find((x) => x.key === bench.sel) || own.concat(bag).filter((x) => k(x) < 0.995).sort((x, y) => k(x) - k(y))[0] || own[0] || A[0]; if (t) bench.sel = t.key;
    const dps = (x) => (x.kind === 'melee' ? W().meleeView(x.w) : W().gunView(x.w)), coins = GM().run.coins;
    const one = (x, i, w, h) => {
      const n = W().durInfo(x.it || x.w), f = DU.fixCost(x.it || x.w, x.def), pic = b ? b.gunHTML({ kind: x.kind === 'melee' ? 'melee' : 'gun', id: x.def.id, atts: x.w.atts, of: x.it ? undefined : x.w, view: 'side', w: (w - 96) * u, h: h * u, ax: 0, ay: 1 }) : '';
      return `<div class="ns-bw ${N.r(x.def.rarity)}${x === t ? ' on' : ''}${n.broken ? ' brk' : ''}" data-i="${i}" ${N.tip(x.def.name, `${N.rarName(x.def.rarity)}・${esc(x.def.cat || '近接武器')}・${n.text}`, '', x.def.rarity)}>${N.LAMP}<div class="ns-hh">${x.it ? '' : T.slotOf(x.w)}<b>${esc(x.def.name)}</b></div><i class="ns-hg" style="height:calc(${h}*var(--u))">${pic ? dim(x.def.icon) + pic : N.icon(x.def.icon)}</i><em>${R0(dps(x).dps)}</em><s style="--k:${n.k.toFixed(3)}" class="${n.k <= 0.2 ? 'low' : ''}"></s><span class="${n.k <= 0.2 ? 'nu-red' : ''}">${n.broken ? '破損' : n.pct + '%'}</span>${f ? `<span class="r">修理 ${N.coin()}<b>${fmt(f)}</b></span>` : ''}</div>`;
    };
    let card = '<div class="ns-none">武器がない</div>';
    if (t) {
      const o = t.it || t.w, n = W().durInfo(o), f = DU.fixCost(o, t.def), to = G.Chisel.toOf(t.def), c = to ? DU.upCost(t) : 0, s0 = dps(t), t1 = to && Object.assign({}, t, { w: Object.assign({}, t.w, { def: G.armAt(t.def, to), dur: 1, _sc: null }) }), s1 = t1 && dps(t1), sf = n.broken && dps(Object.assign({}, t, { w: Object.assign({}, t.w, { dur: 1, _sc: null }) })), m = t.kind === 'melee';
      const step = (l, v0, v1, d) => `<div class="ns-step"><span>${l}</span><i>${v0}</i><i class="nu-to">${G.BagCard.SV.to}</i><b>${v1}</b><em>${d}</em></div>`;
      const go = (act, label, cost, first) => `<div class="ns-act">${N.go({ label, act, off: cost > coins, cls: first ? 'pay' : 'pay alt' }).replace('</button>', `${N.coin()}<b>${fmt(cost)}</b></button>`)}${purse(-cost)}</div>`;
      card = T.head({ name: t.def.name, r: t.def.rarity, kind: [esc(t.def.cat || '近接武器'), t.it ? 'インベントリ' : ''], el: G.Elem.tagOf(t.w) }) + T.band(t.def.rarity, T.arm(m ? 'melee' : 'gun', t.def.id, t.w.atts, t.def.icon, 440, 206), 'gun')
        + (f ? `<div class="ns-job"><div class="ns-jh">修理</div>${step('耐久', `<span class="${n.k <= 0.2 ? 'nu-red' : ''}">${n.broken ? '破損' : n.pct + '%'}</span>`, '100%', '') + `<div class="ns-two"><s style="width:100%"></s><s class="${n.k <= 0.2 ? 'low' : 'was'}" style="width:${n.pct}%"></s></div>` + (sf ? step('DPS', R0(s0.dps), R0(sf.dps), dif(sf.dps, s0.dps, R0)) : '') + go('fix', '修理する', f, 1)}</div>` : `<div class="ns-whole">${step('耐久', '', `${n.pct}%`, '')}</div>`)
        + `<div class="ns-job ${to ? N.r(to) : ''}"><div class="ns-jh">${to ? `<b>${N.rarName(to)}</b>に上げる` : 'これ以上は上げられない'}</div>${to ? step('DPS', R0(s0.dps), R0(s1.dps), dif(s1.dps, s0.dps, R0)) + `<div class="ns-two"><s style="width:100%"></s><s class="was" style="width:${(s0.dps / Math.max(1, s1.dps) * 100).toFixed(1)}%"></s></div>` + step('ダメージ', m ? R0(s0.dmg) : +s0.shot.toFixed(1), m ? R0(s1.dmg) : +s1.shot.toFixed(1), m ? dif(s1.dmg, s0.dmg, R0) : dif(s1.shot, s0.shot, (v) => String(+v.toFixed(1)))) + (n.k < 0.995 ? step('耐久', '', '全回復', '') : '') + go('up', '上げる', c, !f) : ''}</div>`;
    }
    NS.page('bench', {
      title: '修理台', foot: [['クリック', '選択']],
      body: `<div class="ns-card nt nu-in">${card}</div><div class="ns-side ns-bench"><div class="ns-bs own"><span class="nu-l16">装備中</span><div>${own.map((x) => one(x, A.indexOf(x), 336, 92)).join('')}</div></div>${bag.length ? `<div class="ns-bs bag"><span class="nu-l16">インベントリ</span><div class="nu-scroll">${bag.map((x) => one(x, A.indexOf(x), 336, 80)).join('')}</div></div>` : ''}</div>`,
      click(e) {
        const a = e.target.closest('[data-act]'), i = e.target.closest('[data-i]');
        if (a) { if (!a.disabled && t && G.ui.quickGuard(a.dataset.act + t.key, 1) && (a.dataset.act === 'fix' ? DU.fix(t) : DU.up(t))) NS.bench(); return; }
        const x = i && A[+i.dataset.i]; if (!x || x === t) return; bench.sel = x.key; G.sfx.ui('click'); NS.bench();
      },
    });
  };

  // ---------------- a thing on a list: its square, its name, two lines of what it has ----------------
  // o: { i, r, icon | pic (made markup, wide: a weapon's), name, a, b, on, off, mark (a corner's words), n (chosen as the n-th), tip }
  const tile = (o) => `<button class="ns-tile ${N.r(o.r)}${o.on ? ' on' : ''}${o.off ? ' off' : ''}${o.pic ? ' wide' : ''}${o.pic && [...o.name].reduce((n, c) => n + (c > '\u2000' ? 1 : 0.55), 0) > 8.6 ? ' long' : ''}" data-i="${o.i}"${o.tip ? ' ' + o.tip : ''} tabindex="-1"><span class="ns-tc">${N.LAMP}${o.pic ? `<i class="ns-g">${dim(o.icon || '🔫')}${o.pic}</i>` : `<i class="ns-p one">${N.thing(o.icon)}</i>`}${o.n ? `<b class="ns-n">${o.n}</b>` : ''}</span><span class="ns-tw"><b>${esc(o.name)}</b><span>${o.a || ''}</span><span>${o.b || ''}</span></span></button>`;
  const armPic = (kind, id, atts, w, h) => { const b = NT.BV(), u = N.u(); return b ? b.gunHTML({ kind, id, atts, view: 'side', w: w * u, h: h * u, ax: 0.5, ay: 0.5, turn: kind === 'melee' ? -34 : 0 }) : ''; };
  // a piece's main in a tile of a list (a long one: smaller, and on two lines where the tile is too narrow for it)
  const mainB = (it) => { const t = G.mainText(it); return `<b class="nu-gold${N.wide(t) > 12 ? ' ln' : ''}">${N.phr(t)}</b>`; };
  // a piece in a list, at the pointer: its numbers, and what its material's set comes to with it on
  const armTip = (it) => { const d = !G.SP && it && G.ARMOR_BY_ID[it.id]; return d ? N.tip(d.name, `${N.rarName(d.rarity)}・${G.ARMOR_SLOT_BY_ID[d.slot].name}・${esc(G.ARMOR_MAT_BY_ID[d.mat].name)}`, `<div>防御力 ${d.def}</div>${it.main ? `<div class="nu-gold">${N.phr(G.mainText(it))}</div>` : ''}${(it.ench || []).map((e) => `<div class="ns-te">${N.phr(G.enchantText(e))}</div>`).join('')}<div class="ns-ts">${N.setOf(G.player.equip, it)}</div>`, d.rarity) : ''; };
  const dots = (n) => (n ? `<span class="ns-dots">${'<u></u>'.repeat(n)}</span>` : '');

  // ================ the armour's workshop: a main or an enchantment drawn again, and (at the forge on the way) mending ================
  // S: forge.js's own state { tab: 'ench' | 'fix', sel: the piece, slot: 'm' | 0.. | -1, cands, once, ws }; A: what can be done (PCS there)
  let forgeOn = null;
  // (the main as it was before it was last drawn again, for as long as its piece stays on the screen)
  let was = {};
  NS.forge = function (S, A) {
    const FG = G.Forge, IV = G.Inv, fix = S.tab === 'fix', list = fix ? FG.damagedList() : S.once && S.once.it ? [S.once.it] : FG.rerollTargets(), coins = GM().run.coins, back = S.once && S.once.back;
    if (!list.includes(S.sel)) { S.sel = list[0] || null; S.cands = S.pick = null; S.slot = -1; }
    const it = S.sel, d = it && G.ARMOR_BY_ID[it.id], en = (it && it.ench) || [], cur = S.cands && en[S.slot];
    // (its main is ready to be drawn again: nothing to be pressed only to see its price)
    if (it && !fix && S.slot === -1 && !S.cands) S.slot = 'm';
    { const now = it && !fix ? G.mainText(it) : ''; if (!now || was.it !== it || !isUp('forge')) was = { it, now, old: '' }; else if (was.now !== now) was = { it, now, old: was.now }; }
    // (an enchantment's name without its number: what the button draws again)
    const aim = (e) => (e ? N.bare(G.enchantText(e)).replace(/\+[\d.]+%?$/, '') : '');
    const line = (e) => { const q = U.clamp(G.enchantQ(e), 0, 1); return `<b>${esc(G.enchantText(e))}</b><em>${A.range(e, d)}</em><span class="ns-q2"><s style="width:${Math.round(q * 100)}%"></s></span>`; };
    let card = `<div class="ns-none">${fix ? '傷んでいる防具はない' : '防具がない'}</div>`;
    if (it) {
      const f = IV.durFrac(it), worn1 = A.isWorn(it), locked = A.locked(it), M = G.ARMOR_MAT_BY_ID[d.mat];
      card = T.head({ name: d.name, r: d.rarity, kind: [`${G.ARMOR_SLOT_BY_ID[d.slot].name}・${esc(M.name)}`, worn1 ? '装備中' : 'インベントリ'] }) + T.band(d.rarity, T.pic(d.icon) + (worn1 && !fix ? `<button class="ns-lock${locked ? ' on' : S.hot === it ? ' hot' : ''}" id="fg-lk" data-act="lock" tabindex="-1"><i>${G.InvUI.lockSvg(locked)}</i>${locked ? 'ロック中' : 'ロック'}</button>` : ''), 'low');
      const duo = fix ? T.kvs([N.kv('防御力', d.def)]) : `<div class="ns-duo sm">${N.kv('防御力', d.def)}${N.kv('耐久', it.broken ? '<span class="nu-red">破損</span>' : `<span class="${f <= 0.2 ? 'nu-red' : ''}">${Math.round(f * 100)}<small>%</small></span>`)}</div>`;
      if (fix) {
        const c = FG.repairPrice(it), all = FG.repairTotal(list);
        card += duo + `<div class="ns-job"><div class="ns-jh">修理</div><div class="ns-step"><span>耐久</span><i class="${f <= 0.2 ? 'nu-red' : ''}">${Math.round(f * 100)}%</i><i class="nu-to">${G.BagCard.SV.to}</i><b>100%</b></div><div class="ns-two"><s style="width:100%"></s><s class="${f <= 0.2 ? 'low' : 'was'}" style="width:${(f * 100).toFixed(1)}%"></s></div>${it.broken ? T.ln('修理するまで防御力・メイン・エンチャントなし', 'red') : ''}</div>`
          + `<div class="ns-act">${N.go({ label: '修理する', id: 'fg-fix1', act: 'fix', off: c > coins, cls: 'pay' }).replace('</button>', `${N.coin()}<b>${fmt(c)}</b></button>`)}${purse(-c)}</div>${list.length > 1 ? `<div class="ns-act more">${N.btn({ label: `全て修理（${list.length}点）`, id: 'fg-fixall', act: 'fixall', val: N.coin() + fmt(all), off: all > coins })}</div>` : ''}`;
      } else {
        const mine = !!(S.once && S.once.box), kits = mine || S.pick ? 0 : GM().run && G.player.bag ? IV.count(G.player.bag, 'item', 'u_toolbox') : 0;
        const m = S.slot === 'm', c = A.cost(it), free = S.once && S.once.o.free ? 0 : G.Meta ? G.Meta.freeLeft('forge') : 0;
        const slot = (k, h, tip) => `<button class="ns-slot${k === 'm' ? ' ns-main' : ''}${S.slot === k ? ' on' : S.slot !== -1 ? S.cands || S.pick ? ' dim far' : ' dim' : ''}" data-slot="${k}"${tip || ''} tabindex="-1">${N.LAMP}${h}</button>`;
        const big = N.mainCut(it, 'ns-mv');
        card += `${slot('m', `<span class="ns-mh"><u class="nt-dia"></u>メイン<em>${G.mainPool(d.slot).length - 1}種から</em></span><b class="nu-gold">${big}</b>${was.old ? `<span class="ns-mw">リロール前<b>${esc(was.old)}</b></span>` : ''}`, ` data-nu="1" data-tip="${A.mainTip(it, d).replace(/"/g, '&quot;')}"`)}`
          + duo + `<div class="ns-mid nu-scroll"><div class="ns-sh">エンチャント<em>${it.rr ? `リロール ${it.rr}回` : ''}</em></div>${en.map((e, i) => slot(i, '<u class="nt-dot"></u>' + line(e))).join('')}</div>`
          + (S.cands ? `<div class="ns-act">${N.go({ label: '選ぶ', act: 'take', key: ' ', off: true })}</div>`
            : S.pick ? T.ln(m ? 'すぐに変わり元に戻せない' : '数値は表示の範囲から抽選', 'ash') + `<div class="ns-act">${N.go({ label: '決定する', act: 'take', key: ' ', off: true })}</div>`
            : mine ? T.ln('好きな能力を1つ指定　リロールは1回のみ', 'ash') + `<div class="ns-act col">${N.go({ label: '能力を指定', id: 'fg-roll', act: 'aim', cls: 'pay' }).replace('</button>', '<b>無料</b></button>')}</div>`
            : T.ln(m ? '今の種類以外から1つ　すぐに変わり元に戻せない' : '候補3つから選択　元のままも可', 'ash') + T.ln(`リロールのたびにこの防具の代金+50%${S.once ? '　リロールは1回のみ' : ''}`, 'ash') + (free && !(kits && G.SP) ? T.ln(`あと${free}回リロール無料`, 'gold') : '')
              + `<div class="ns-act col">${N.go({ label: (m ? 'メイン' : aim(en[S.slot])) + 'をリロール', id: 'fg-roll', act: 'roll', off: c > coins, cls: 'pay' }).replace('</button>', c ? `${N.coin()}<b>${fmt(c)}</b></button>` : '<b>無料</b></button>')}${c && !(kits && G.SP) ? purse(-c) : ''}${kits ? N.btn({ label: G.SP ? '能力を指定' : '工具箱で能力を指定（無料）', id: 'fg-aim', act: 'aim', cls: 'ns-kit', val: '×' + kits }) : ''}</div>`);
      }
    }
    const row = (x, i) => { const q = G.ARMOR_BY_ID[x.id], f = IV.durFrac(x), n = (x.ench || []).length; return tile({ i, r: q.rarity, icon: q.icon, name: q.name, tip: armTip(x), on: x === it, a: fix ? (x.broken ? '<b class="nu-red">破損</b>' : `耐久 <b class="${f <= 0.2 ? 'nu-red' : ''}">${Math.round(f * 100)}%</b>`) : mainB(x), b: fix ? `${N.coin()} <b>${fmt(FG.repairPrice(x))}</b>` : dots(n) + (x.rr ? `リロール ${x.rr}回` : '') }); };
    const own = list.filter((x) => A.isWorn(x)), bag = list.filter((x) => !A.isWorn(x)), part = (n, l) => (l.length ? `<div class="ns-sh">${n}</div><div class="ns-tiles">${l.map((x) => row(x, list.indexOf(x))).join('')}</div>` : '');
    const cand = (e, k, n) => `<button class="ns-cand${n ? ' keep' : ''}" data-cand="${k}" tabindex="-1">${N.LAMP}${N.key(n ? S.cands.length + 1 : k + 1)}<span><small>${n ? '元のまま' : 'エンチャント'}</small><span class="ns-cl">${line(e)}</span></span></button>`;
    const nFix = FG.damagedList().length, tabs = S.once || S.ws || S.cands || S.pick ? '' : `<div class="ns-top">${N.tabs([{ id: 'ench', label: 'リロール', on: !fix }, { id: 'fix', label: '修理', n: nFix || '', on: fix }], { small: 1 })}</div>`;
    const opt = (q, k) => `<button class="ns-cand" data-aim="${k}" tabindex="-1">${N.LAMP}${k < 9 ? N.key(k + 1) : ''}<b>${N.phr(q.name)}</b><em>${esc(q.txt)}</em></button>`;
    const s = NS.page('forge', {
      title: S.once || S.ws ? 'エンチャントのリロール' : '防具工房', sub: S.once && !S.cands && !S.pick ? 'リロール1回' : '', close: S.pick ? '戻る' : back ? 'インベントリに戻る' : S.cands ? '元のまま閉じる' : '閉じる', leave: S.pick ? A.unaim : A.close, closeId: 'c-cancel',
      foot: S.pick ? [['クリック', '選択'], ['もう一度', '決定']] : S.cands ? [['1–' + (S.cands.length + 1), '選択'], ['もう一度', '決定']] : [['クリック', '選択']],
      body: `<div class="ns-card nt nu-in">${card}</div><div class="ns-right${tabs ? ' tabbed' : ''}">${tabs}${S.pick ? `<div class="ns-cands"><div class="nu-hd ns-aim"><b>${S.slot === 'm' ? 'メイン' : N.phr(N.bare(G.enchantText(en[S.slot])))}</b>をリロール<small>付ける能力を選択</small></div><div class="ns-opts2">${S.pick.map(opt).join('')}</div></div>` : S.cands ? `<div class="ns-cands"><div class="nu-hd ns-aim"><b>${N.phr(N.bare(G.enchantText(cur)))}</b>をリロール<small>候補を選択</small></div>${S.cands.map((e, k) => cand(e, k)).join('')}${cand(cur, -1, 1)}</div>` : `<div class="ns-lists nu-scroll${fix ? '' : ' mains'}">${part('装備中', own)}${part('インベントリ', bag)}</div>`}</div>`,
      click(e) {
        const q = (l) => e.target.closest(l), a = q('[data-act]'), t = q('[data-tab]'), z = q('[data-slot]'), i = q('[data-i]');
        if (a) { if (a.disabled) return; const w = a.dataset.act; if (w === 'lock') A.lockIt(); else if (w === 'aim') A.aim(); else if (w === 'fix' || w === 'fixall' || w === 'roll') { if (G.ui.quickGuard(w, 1)) A[w === 'fix' ? 'fixOne' : w === 'fixall' ? 'fixAll' : 'roll'](); } else if (w === 'take' && forgeOn) { const k = forgeOn.sel()[0]; if (k !== undefined) forgeOn.press(k); } return; }
        if (S.pick) { if (z || i) A.deny('能力を選択'); return; }
        if (S.cands) { if (z || i) A.deny('候補を選択'); return; }
        if (t) { if (S.tab === t.dataset.tab) return; S.tab = t.dataset.tab; S.sel = null; S.slot = -1; G.sfx.ui('click'); NS.forge(S, A); return; }
        if (z) { S.slot = z.dataset.slot === 'm' ? 'm' : +z.dataset.slot; G.sfx.ui('click'); NS.forge(S, A); return; }
        const x = i && list[+i.dataset.i]; if (x && x !== S.sel) { S.sel = x; S.slot = -1; S.hot = null; G.sfx.ui('click'); NS.forge(S, A); }
      },
    });
    S.root = s; forgeOn = null;
    if (S.cands || S.pick) {
      const el = [...s.querySelectorAll('.ns-cand')], go = s.querySelector('[data-act="take"]');
      forgeOn = N.picks(s, { cards: el, take: (l) => { forgeOn = null; const b = el[l[0]].dataset; if (b.aim !== undefined) A.aimed(+b.aim); else A.take(+b.cand); }, onSel: (l) => { if (go) { go.disabled = !l.length; const k = go.querySelector('kbd'); if (k) { k.textContent = l.length ? l[0] + 1 : ' '; k.style.display = l[0] > 8 ? 'none' : ''; } } } });
    }
    return s;
  };

  // ================ a level for a skill: the workshop's book, the stand's, the stele in the training hall ================
  // l: each { pile | s (the skill) with i (its place), lv (0: Lv 1), cost (null: at the top) }, run(k): the k-th one a level more; o: { title, sub,
  // free, note, again (the screen once more after it), leave }
  let lift = '';
  NS.raise = function (l, run, o) {
    const p = P(), A = G.abilities, coins = GM().run.coins, id = (x) => (x.pile ? 'pile' : 's' + x.i), can = (x) => x.cost != null && (o.free || coins >= x.cost);
    if (!isUp('raise')) lift = '';
    let at = l.findIndex((x) => id(x) === lift); if (at < 0) at = Math.max(0, l.findIndex(can)); const x = l[at]; lift = x ? id(x) : '';
    const face = (q) => (q.pile ? { icon: '🔨', name: 'パイルドライバー', r: 'common', key: G.input.keyName('crouch'), desc: '' } : { icon: q.s.def.icon, name: q.s.def.name, r: q.s.def.rarity, key: G.input.tagName('skill' + (q.i + 1)), desc: q === x ? G.StatusUI.skillFacts(q.s).desc : '', ult: q.s.def.ult });
    const price = (q) => (q.cost == null ? '<span class="max">最大レベル</span>' : o.free || !q.cost ? '<b class="nu-gold">無料</b>' : `${N.coin()} <b class="${coins < q.cost ? 'nu-red' : ''}">${fmt(q.cost)}</b>`);
    const lv = (q) => (q.cost == null ? `Lv${A.dispLv(q.lv)}` : `Lv${A.dispLv(q.lv)}<i class="nu-to">${G.BagCard.SV.to}</i><b>Lv${A.dispLv(q.lv + 1)}</b>`);
    const left = l.map((q, i) => { const f = face(q); return `<button class="ns-lift ${N.r(f.r)}${i === at ? ' on' : ''}${can(q) ? '' : ' no'}" data-i="${i}" tabindex="-1">${N.LAMP}${N.cell({ r: f.r, icon: f.icon, how: 'l' })}<span class="ns-lw"><b>${esc(f.name)}</b><span>${N.key(f.key)}${f.ult ? 'アルティメット' : f.r === 'common' && q.pile ? '' : 'スキル'}</span></span><span class="ns-lv"><span>${lv(q)}</span><span>${price(q)}</span></span></button>`; }).join('');
    let right = '';
    if (x) {
      const f = face(x), num = (v, dec) => (dec ? (+v).toFixed(dec) : fmt(Math.round(v))), rows = x.cost == null ? [] : (x.pile ? G.Rooms3.pileRows() : G.Rooms3.skillRows(x.s)).filter((r) => num(r[1], r[4]) !== num(r[2], r[4]));
      right = `<div class="ns-lc nt nu-in">${T.head({ name: f.name, r: x.pile ? '' : f.r, kind: [x.pile ? '' : f.ult ? 'アルティメット' : 'スキル'], el: x.pile ? '' : G.Elem.tagOf(x.s.def) })}${T.band(f.r, T.emb(f.icon, f.r))}<div class="ns-mid nu-scroll">${T.desc(f.desc, 1)}<div class="ns-lh">${lv(x)}</div>`
        + `<div class="ns-steps">${rows.map((r) => `<div class="ns-step"><span>${r[0]}</span><i>${num(r[1], r[4])}<small>${r[3]}</small></i><i class="nu-to">${G.BagCard.SV.to}</i><b>${num(r[2], r[4])}<small>${r[3]}</small></b><em>${dif(r[2], r[1], (v) => num(v, r[4]), r[5])}</em></div>`).join('')}</div></div>`
        + `<div class="ns-act">${N.go({ label: x.cost == null ? '最大レベル' : '強化する', act: 'go', off: !can(x), cls: 'pay' }).replace('</button>', x.cost == null ? '</button>' : o.free || !x.cost ? '<b>無料</b></button>' : `${N.coin()}<b>${fmt(x.cost)}</b></button>`)}${x.cost && !o.free ? purse(-x.cost) : ''}</div></div>`;
    }
    NS.page('raise', {
      title: o.title || 'スキル強化', sub: o.sub, close: o.close, leave: o.leave, foot: [['クリック', '選択'], ['もう一度クリック', '強化する']],
      body: `<div class="ns-lifts nu-scroll">${left}</div>${right}`,
      click(e) {
        const a = e.target.closest('[data-act]'), i = e.target.closest('[data-i]'), k = i ? +i.dataset.i : -1;
        if (a ? a.disabled : k < 0) return;
        if (a || k === at) { if (!x || !can(x)) { G.sfx.ui('deny'); return; } if (!G.ui.quickGuard('raise' + lift, 1)) return; run(at); return; }
        lift = id(l[k]); G.sfx.ui('click'); NS.raise(l, run, o);
      },
    });
  };

  // ================ the cauldron: two of a kind and a rarity, one better ================
  // d: areas.js AR.useAlchemy's { items: [{ uid, cat, rarity, tier, icon, name, badge, sub, d, it, w, gun }], pair (the uids that have a match), left,
  // max, cats, dead(a, b), result(a, b), keep }
  let brew = { tab: 'all', sel: [], ask: false };
  NS.alchemy = function (d) {
    if (!isUp('alchemy')) brew = { tab: d.keep ? d.keep.tab : 'all', sel: d.keep && d.keep.selUids ? d.keep.selUids.slice() : [], ask: false };
    const by = (u) => d.items.find((x) => x.uid === u), sel = brew.sel.map(by).filter(Boolean), [a, b] = sel, RO = G.RARITY_ORDER, again = () => NS.alchemy(d); brew.sel = sel.map((x) => x.uid);
    const fits = (x) => (a ? x !== a && x.cat === a.cat && x.rarity === a.rarity && !d.dead(a, x) : d.pair.has(x.uid)), ORD = { armor: 0, weapon: 1, att: 2, item: 3, valuable: 4 };
    const pic = (x) => (x.cat === 'weapon' ? armPic(x.gun ? 'gun' : 'melee', x.d.id, x.w ? x.w.atts : x.it && x.it.gun && x.it.gun.atts, 128, 58) : '');
    const shown = d.items.filter((x) => brew.tab === 'all' || x.cat === brew.tab).sort((x, y) => (d.pair.has(x.uid) ? 0 : 1) - (d.pair.has(y.uid) ? 0 : 1) || ORD[x.cat] - ORD[y.cat] || y.tier - x.tier || String(x.d.id || x.name).localeCompare(String(y.d.id || y.name)));
    const row = (x) => { const k = sel.indexOf(x), n = x.it && x.it.ench ? x.it.ench.length : 0; return tile({ i: x.uid, r: x.rarity, icon: x.d.icon, pic: pic(x), name: x.name, on: k >= 0, n: k >= 0 ? k + 1 : 0, off: k < 0 && (b || !fits(x)), tip: x.cat === 'armor' ? armTip(x.it) : N.tip(x.name, N.rarName(x.rarity), NT.words(U.hpText ? U.hpText(x.d.desc || '') : x.d.desc || ''), x.rarity), a: x.cat === 'armor' && x.it && x.it.main ? mainB(x.it) : x.cat === 'item' ? (G.ITEM_CAT[x.d.cat] || {}).name || '' : esc(x.sub.split(' — ')[0].replace(/^銃（(.+)）$/, '$1')), b: `${x.badge ? '<b>装備中</b>' : ''}${dots(n)}` }); };
    const slot = (x, n) => (x ? `<button class="ns-mat" data-off="${n}" tabindex="-1" ${(x.cat === 'armor' && armTip(x.it)) || N.tip(x.name, `${N.rarName(x.rarity)}・${esc(x.sub)}`, '', x.rarity)}><i>${x.cat === 'weapon' ? T.arm(x.gun ? 'gun' : 'melee', x.d.id, x.w ? x.w.atts : {}, x.icon, 196, 120) : N.thing(x.d)}</i><b>${esc(x.name)}</b></button>` : `<span class="ns-mat none"><i></i><b>${n ? '2つ目' : '1つ目'}</b></span>`);
    const dead = a && b && d.dead(a, b), re = a && a.tier >= 5, to = a ? RO[re ? a.tier : a.tier + 1] : 'common', what = a ? (a.cat === 'valuable' ? '防具・アタッチメント・消耗品' : d.cats[a.cat].short) : '';
    const card = `<div class="ns-bh">素材</div><div class="nt-band ns-mats ${N.r(a ? a.rarity : 'common')}${a ? '' : ' none'}"><i class="nt-glow"></i><i class="nt-line"></i>${slot(a, 0)}${slot(b, 1)}</div><div class="ns-down">${G.BagCard.SV.to}</div>`
      + `<div class="ns-bh">練成</div><div class="nt-band ns-made ${N.r(to)}${a ? '' : ' none'}"><i class="nt-glow"></i><i class="nt-line"></i>${a ? T.emb({ armor: '🛡️', weapon: '🔫', att: '🔩', item: '🧪', valuable: '💎' }[a.cat], to) : ''}</div>`
      + (a ? `<div class="ns-res ${N.r(to)}"><b>${N.rarName(to)}</b>の${what}</div>${re ? T.ln(`${N.rarName(to)}同士ではレアリティは上がらない`, 'red') : ''}${T.ln('候補から1つを選択', 'ash')}` : T.ln('同じ種類・同じレアリティの素材を2つ選択', 'ash') + T.ln('1段階上のレアリティの候補から選択', 'ash'))
      + (brew.ask ? `<div class="ns-q">作り変えますか？</div>${T.ln(`素材2つを消費して別の${N.rarName(to)}に作り変えます。`, 'ash')}` : '')
      + `<div class="ns-act">${N.go({ label: brew.ask ? '作り変える' : '練成する', id: 'alch-go', act: 'go', key: 'Enter', off: !(a && b) || dead })}${brew.ask ? N.btn({ id: 'c-cancel', label: 'キャンセル', key: 'Esc' }) : ''}</div>`;
    const no = (t) => { G.sfx.ui('deny'); if (t) G.ui.toastSmall(t); };
    const go = () => { if (!a || !b || dead) return no(); if (re && !brew.ask) { brew.ask = true; brew.t = performance.now(); G.sfx.ui('click'); return again(); } if (brew.ask && performance.now() - brew.t < 300) return; G.sfx.ui('select'); brew.ask = false; d.result(a, b); };
    NS.page('alchemy', {
      title: '練成所', closeId: 'alch-close', sub: `残り <b>${d.left}</b> / ${d.max}回`, cls: brew.ask ? 'asks' : '', close: brew.ask ? null : '閉じる', foot: [['クリック', '選択・解除'], ['Enter', '練成する']],
      body: `<div class="ns-card nt nu-in">${card}</div><div class="ns-side"><div class="ns-kinds">${[['all', '全て']].concat(Object.entries(d.cats).map(([k, c]) => [k, c.short])).map(([k, n]) => { const q = k === 'all' ? d.items.length : d.items.filter((x) => x.cat === k).length; return `<button class="${brew.tab === k ? 'on' : ''}${q ? '' : ' none'}" data-tab="${k}" tabindex="-1">${N.LAMP}${n}<b>${q}</b></button>`; }).join('')}</div>`
        + `<div class="ns-lists far2 nu-scroll">${shown.length ? `<div class="ns-tiles two">${shown.map(row).join('')}</div>` : '<div class="ns-none">練成できるアイテムがない</div>'}</div></div>`,
      click(e, s) {
        const q = (l) => e.target.closest(l), t = q('[data-tab]'), m = q('[data-off]'), i = q('[data-i]');
        if (q('#c-cancel')) { brew.ask = false; G.sfx.ui('back'); again(); return; }
        if (q('[data-act]')) { if (!q('[data-act]').disabled) go(); return; }
        if (brew.ask) return;
        if (t) { brew.tab = t.dataset.tab; G.sfx.ui('click'); again(); const y = s.querySelector('.ns-lists'); if (y) y.scrollTop = 0; return; }
        if (m) { brew.sel.splice(+m.dataset.off, 1); G.sfx.ui('click'); again(); return; }
        const x = i && by(i.dataset.i); if (!x) return; const k = sel.indexOf(x);
        if (k >= 0) { brew.sel.splice(k, 1); G.sfx.ui('click'); again(); return; }
        if (b) return no();
        if (!a) { if (!d.pair.has(x.uid)) return no(d.items.some((y) => y !== x && y.cat === x.cat && y.rarity === x.rarity) ? '素材と同じアイテムしか出ない組み合わせ' : '同じ種類・同じレアリティの素材がない'); } else if (x.cat !== a.cat || x.rarity !== a.rarity) return no(`${N.rarName(a.rarity)}の${d.cats[a.cat].short}のみ`); else if (d.dead(a, x)) return no('素材と同じアイテムしか出ない組み合わせ');
        brew.sel.push(x.uid); G.sfx.ui('click'); again();
      },
      key: (e) => { if (!enter(e)) return false; go(); return true; },
    });
  };

  // ================ a few lines to choose from: a person met, a shrine, which weapon goes, are you sure (ui.js UI.choice) ================
  // A plate in the middle, the game dark behind it, wherever it is asked (o.opt.play: game.js's own windows, met on the way).
  // A press chooses a line, the same one again (or its number, twice) takes it. A question with one answer to it (not one
  // for good: opt.pick) is two buttons.
  // l: each { icon, label, sub (brief: a shorter one for here), pay and get (what it costs and what it brings, one or several: said in red and
  // green in place of sub), terms (what holds for several: said once, above), disabled, tip, aside, key, arm (a weapon: drawn, with its
  // numbers), onPick }; o: { opt, off (the words of leaving), coins }
  let said = { id: '', at: -1 };
  const coined = (t) => String(t || '').replace(/(?<![\d,.])\d{4,}(?=\s*🪙)|(?<=🪙\s*)\d{4,}(?![\d,])/g, (n) => fmt(+n)).replace(/([+\-]?\d[\d,]*)\s*🪙/g, (m, n) => `<span class="ns-c">${N.coin()}${n}</span>`).replace(/🪙\s*(\d[\d,]*)/g, (m, n) => `<span class="ns-c">${N.coin()}${n}</span>`).replace(/🪙/g, N.coin());
  // (a name and its number stay on one line)
  const kept = (t) => String(t || '').replace(/[^（）・／、。\s<>"=;]{2,14}[+-][\d.]+%?/g, (m) => `<span class="ns-nw">${m}</span>`);
  // what is paid and what is got
  const deal = (x) => { const l = (v, c) => [].concat(v || []).filter(Boolean).map((t) => `<em class="${c}"><u class="nu-tri${c === 'pay' ? ' d' : ''}"></u><span>${coined(kept(t))}</span></em>`).join(''); return x.pay || x.get ? `<span class="ns-deal">${l(x.pay, 'pay')}${l(x.get, 'get')}</span>` : ''; };
  // the one spoken to, or what is asked about: the picture its title starts with, in its own colour, which tints the plate (a grey one: not)
  const facing = (title) => {
    const m = /^\s*(\p{Extended_Pictographic}[\p{M}\p{Cf}]*)/u.exec(title), k = m && G.Icons.keyOf(m[1].replace(/\uFE0F/g, '')); if (!k) return { h: '', t: '' };
    const c = [...String(G.Icons.svg(k)).matchAll(/gxg([0-9a-fA-F]{6})/g)].map((x) => { const n = parseInt(x[1], 16); return [n >> 16, n >> 8 & 255, n & 255]; }).find((x) => Math.max(...x) > 110 && Math.max(...x) - Math.min(...x) > 48);
    return { h: `<i class="ns-who">${N.icon(m[1], '')}</i>`, t: c ? c.map((v) => Math.round(v + (255 - v) * .12)).join() : '' };
  };
  NS.choice = function (title, desc, l, cancel, o) {
    const g = GM(), opt = o.opt || {}, play = !!opt.play, last = l[l.length - 1]; let off = o.off || 'キャンセル';
    if (cancel && l.length > 1 && last.out) { cancel = last.onPick; off = last.label; l = l.slice(0, -1); }
    else if (l.length === 1 && last.icon === '↩' && !opt.pick) { cancel = last.onPick; off = last.label; l = []; }
    l = l.map((x) => (x.brief ? Object.assign({}, x, { sub: x.brief }) : x)); const terms = [...new Set(l.map((x) => x.terms).filter(Boolean))];
    const id = 'ask-' + String(title).replace(/<[^>]*>|[\d,.\s]+|[\p{Extended_Pictographic}\p{M}\p{Cf}]/gu, ''), many = l.length > 1 || !!opt.pick, lone = !many && l[0], fresh = !isUp(id), w = W(); hears = null;
    const tell = (x, i) => {
      const cost = (n) => `<span class="${+String(n).replace(/\D/g, '') > (g.run ? g.run.coins : 0) ? 'nu-red' : ''}">${N.coin()} ${n}</span>`;
      let t = String(x.label).replace(/(?<![\d,.])\d{4,}(?=🪙)/g, (n) => fmt(+n)), v = '', k = '', m;
      if ((m = /^\[([^\]]+)\]\s*/.exec(t))) { k = x.arm && m[1] === String(i + 1) ? '' : N.key(({ 'サイド1': 'M4', 'サイド2': 'M5', 'ホイールクリック': 'M3' })[m[1]] || m[1], 'off'); t = t.slice(m[0].length); }
      if ((m = /（(無料|[\d,]+🪙〜?)）$/.exec(t))) { v = m[1] === '無料' ? '<b class="nu-gold">無料</b>' : cost(m[1].replace('🪙', '')); t = t.slice(0, -m[0].length); } else if ((m = /　入札 ([\d,]+)🪙$/.exec(t))) { v = `<small>入札</small>${cost(m[1])}`; t = t.slice(0, -m[0].length); } else if ((m = /^([\d,]+)🪙 (施す|賭ける)$/.exec(t))) { v = cost(m[1]); t = m[2]; } else if ((m = /　→ 下取り (\+[\d,]+)🪙$/.exec(t))) { v = `<small>下取り</small>${N.coin()} ${m[1]}`; t = t.slice(0, -m[0].length); }
      return { t, v, k };
    };
    const row = (x, i) => {
      const { t, v, k } = tell(x, i);
      const a = x.arm, pic = a ? armPic(a === P().melee ? 'melee' : 'gun', a.id, a.atts, 150, 60) : '', dps = a ? Math.round(a === P().melee ? w.meleeDps(a) : w.gunDps(a)) : 0;
      return `<div class="nu-row can choice${x.disabled ? ' off disabled' : ''}${a ? ' arm' : ''}" data-i="${i}" ${x.tip || ''}>${N.LAMP}${many ? N.key(i + 1) : ''}${pic ? `<i class="ns-ca">${dim(x.icon)}${pic}</i>` : `<i class="ci">${/</.test(x.icon || '') ? x.icon : N.icon(x.icon, '')}</i>`}<span class="nu-row-w"><b>${k}<span>${coined(esc(t))}</span>${x.nums ? `<span class="ns-nums">${x.nums.map(([a1, b1]) => `<i>${a1} <b>${b1}</b></i>`).join('')}</span>` : ''}</b>${deal(x) || (x.sub || a ? `<span>${a ? `DPS <b>${dps}</b>　` : ''}${coined(kept(x.sub))}</span>` : '')}</span>${v ? `<span class="nu-row-v">${v}</span>` : ''}${x.aside ? `<button class="nu-btn choice-aside" data-i="${i}" title="${esc(x.aside.tip || '')}"${x.aside.hidden ? ' style="visibility:hidden"' : ''} tabindex="-1">${x.aside.icon}</button>` : ''}</div>`;
    };
    const sum = lone && (/（[\d,]+🪙）$/.exec(lone.label) || [])[0], lines = String((sum ? String(desc || '').replace(sum, '') : desc) || '').split(/<br\s*\/?>|\n/).filter((t) => t.trim()), quote = (t) => /^「/.test(t.trim()), who = facing(title);
    const s = G.ui.screen(N.page({
      id, cls: `ns-page ns-ask${play ? ' play' : ''}`, veil: 'still', chips: play ? N.chips() : o.coins ? `<span class="nu-chip">${N.coin()}<b data-coins>${fmt(g.run ? g.run.coins : 0)}</b></span>` : '',
      body: `<div class="ns-talk"><div class="ns-plate nu-in"${who.t ? ` style="--tk:${who.t}"` : ''}><div class="ns-hd">${who.h}<div><div class="nu-ttl">${N.bare(title)}</div>${lines.length || terms.length ? `<div class="ns-says">${lines.concat(terms).map((t) => `<p${quote(t) ? ' class="q"' : ''}>${coined(t)}</p>`).join('')}</div>` : ''}${lone ? deal(lone) || (lone.sub ? `<div class="ns-says"><p>${coined(lone.sub)}</p></div>` : '') : ''}</div></div>${lone ? '' : l.length ? `<div class="nu-list nu-scroll choice-list${l.length > 6 ? ' many' : ''}">${l.map(row).join('')}</div>` : ''}`
        + `<div class="ns-act">${many ? N.go({ label: opt.go || '選ぶ', act: 'take', key: ' ', off: true }) : lone ? (sum ? N.go({ label: lone.label.slice(0, -sum.length), cls: 'choice pay', off: lone.disabled }).replace('</button>', `${N.coin()}<b>${sum.slice(1, -3).replace(/^\d{4,}$/, (n) => fmt(+n))}</b></button>`) : N.go({ label: lone.label, cls: 'choice' + (lone.gone ? ' gone' : ''), off: lone.disabled })) : ''}${cancel ? N.btn({ id: 'c-cancel', label: off, key: 'Esc' }) : ''}</div>${opt.note ? `<div class="ns-note">${opt.note}</div>` : ''}</div></div>`,
    }), 'nu-scr dim');
    const rows = [...s.querySelectorAll('.choice')], go = s.querySelector('[data-act="take"]'), gen = s._gen; let pk = null;
    s.querySelectorAll('.choice-aside').forEach((el) => { el.onclick = (e) => { e.stopPropagation(); G.sfx.ui('click'); const a = l[+el.dataset.i].aside; if (a && a.onPick) a.onPick(); }; });
    const ok = (k) => { if (!l[k].disabled) return true; const el = rows[k]; el.classList.remove('nope'); void el.offsetWidth; el.classList.add('nope'); return false; };
    const take = (k) => { const x = l[k]; if (!G.ui.quickGuard(x.key || x.icon + '|' + String(x.label).replace(/[\d,]+/g, ''), x.once)) { wire(); return; } said = { id, at: k }; try { x.onPick(); } catch (e) { G.fault('選択', e); if (!G.ui.gone(s, gen)) wire(); } }; // (a deal that broke leaves the page to be used)
    const wire = () => {
      pk = N.picks(s, { cards: rows, ok, take: (q) => { G.sfx.ui('click'); take(q[0]); }, onSel: (q) => { if (!go) return; go.disabled = !q.length; const c = go.querySelector('kbd'); if (c) c.textContent = q.length ? q[0] + 1 : ' '; } });
      if (!many) rows.forEach((el, k) => { el.onclick = () => { if (ok(k)) pk.take(k); else G.sfx.ui('deny'); }; });
    };
    wire();
    if (go) go.onclick = () => { const k = pk.sel()[0]; if (k !== undefined) pk.press(k); };
    // (a counter that comes back after each deal: what was just taken is still the one chosen)
    if (!fresh && many && said.id === id && l[said.at] && !l[said.at].disabled) pk.press(said.at); said = { id: '', at: -1 };
    if (cancel) s.querySelector('#c-cancel').onclick = () => { if (pk.done()) return; G.sfx.ui('back'); cancel(); };
    if (play || o.coins) N.live(s); NT.fill(s);
    return s;
  };
})();
