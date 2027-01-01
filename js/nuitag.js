'use strict';
// What is said of the thing looked at (E), on a PC: a tag at the right of the sight - a ware on its stand, a thing on the ground, a person,
// a machine. It stands on no board: only the dark it is read against, and the thing on the line at its feet, lit in its rarity's colour.
// UI.showInteract (ui.js) hands it over; the element is the same #interact-panel. What it is given:
//   { key, icon, name, rc, cat, desc, stats, note, price, afford, action, el } as ever, and to say more of it in its own numbers:
//   offer: a shelf's ware (game.js), it: a thing lying about, ws: a workshop ('forge' | 'arms' | 'tome'), sk: a skill's id
// The looks: css/nui_shop.css (nt-). A phone draws its own (ui.js).
(function () {
  const N = G.NUI, NP = G.NuPick; if (!N || !N.on || !NP) return;
  const NT = (G.NuTag = {});
  const U = G.U, esc = N.esc, W = () => G.weapons, P = () => G.player, GM = () => G.game;
  const R0 = (v) => String(Math.round(v)), f1 = (v) => v.toFixed(1), s1 = (v) => String(+v.toFixed(1)), f2 = (v) => v.toFixed(2);
  const sm = (t) => `<small>${t}</small>`;
  // a text of the game on a tag: its lines, a number at the end of one without the full stop after it
  const words = (NT.words = (t) => NP.words(t).replace(/(<b class="cd-n[^"]*">[^<]*<\/b>)。(?=<br>|<\/span>|$)/g, '$1'));
  // ---------------- a weapon's own effect and what is told of it ----------------
  // Many are told the same thing twice: in the effect's line (G.traitInfo, traitDesc) and in the description. Said once here: which
  // sentences of the two stand in the effect's line (t: the effect's own words, 0 1 2: the description's), and which stay under it.
  // Weapons not named: both as they are
  const SAY = {
    y_midas: ['t', ''], y_echo: ['0', ''], y_maw: ['t', ''], y_hive: ['01', ''], y_ruin: ['01', ''], y_eternal: ['t2', ''], y_moon: ['t', ''], y_crown: ['01', ''], y_tide: ['01', ''], y_storm: ['0', ''],
    v_judgement: ['t0', ''], q_frost: ['t', '02'], q_pandemonium: ['t', '02'], s_ghost: ['t', '0'],
    p_ember: ['t', ''], r_thunder: ['t', ''], r_sun: ['t', ''], s_frost: ['t', ''], a_crusader: ['t', ''], a_inferno: ['t', ''], a_venom: ['t', ''], d_glacier: ['t', ''], d_saint: ['t', ''], n_dragon: ['t', ''], g_dragon: ['t', ''], x_maelstrom: ['t', ''], l_siege: ['t', ''], m_hell: ['t', ''], c_venom: ['t', ''], k_cluster: ['t', ''],
    m_kukri: ['t', '0'], m_machete: ['t', '0'], m_katana: ['t', ''], m_hammer: ['t', ''], m_spear: ['t', '0'], m_ember: ['t', '0'], m_venom: ['t', '0'], m_scythe: ['t', ''], m_thunder: ['t', '0'], m_devour: ['t', ''], e_arc: ['', ''], e_zeus: ['t', '1'], v_lance: ['', ''], m_midas: ['t', '0'], m_buckler: ['t', '01'], m_tower: ['t', '01'], m_kusanagi: ['t', '0'], m_abyss: ['12', '0'], m_holy: ['t', '0'], m_ram: ['t', '0'],
  };
  const sent = (t) => (String(t || '').match(/(?:[^。（]|（[^）]*）)+。?/g) || []);
  // -> { name, icon, text (its effect), more (what else its numbers do: G.armPoints), desc (what is left to tell) }
  NT.effect = function (d) {
    const gunT = d.kind === 'melee' ? null : G.traitInfo(d), m = /^([^：。]{1,8})：(.*)$/.exec(d.traitDesc || ''), name = gunT ? gunT.name : m ? m[1] : '', own = gunT ? gunT.desc : m ? m[2] : d.traitDesc || '', S = sent(d.desc), q = SAY[d.id];
    const pick = (l) => [...l].map((c) => (c === 't' ? own.replace(/。?$/, '。') : S[+c] || '')).join('');
    return { name, icon: gunT ? gunT.icon : '', text: (q ? pick(q[0]) : own).replace(/。$/, ''), desc: q ? pick(q[1]) : d.desc || '', more: G.armPoints(d) };
  };
  const BV = (NT.BV = () => { const B = G.BodyView; return B && B.ok && B.ok() ? B : null; });

  // ---------------- the parts ----------------
  // the light behind a thing and the line it stands on
  const band = (r, h, cls) => `<div class="nt-band ${N.r(r)}${cls ? ' ' + cls : ''}"><i class="nt-glow"></i><i class="nt-line"></i>${N.fx(r, 'band')}${h}</div>`;
  // a weapon seen from the side (made in a moment, then kept: bodyview.js); none to be had: its drawing
  const arm = (kind, id, atts, icon, w, h0) => { const b = BV(), u = N.u(), h = b ? b.gunHTML({ kind, id, atts, view: 'side', w: (w || 392) * u, h: (h0 || (kind === 'melee' ? 134 : 122)) * u, ax: 0.5, ay: 1 }) : ''; return h ? `<div class="nt-arm"><i class="nt-wait">${N.icon(icon, 'm')}</i>${h}</div>` : `<div class="nt-pic">${N.icon(icon, '')}</div>`; };
  const pic = (icon, how) => `<div class="nt-pic">${how ? N.icon(icon, how) : N.thing(icon)}</div>`;
  const emb = (icon, r, bad) => N.emblem(icon, { size: 120, cls: 'nt-emb', tone: bad ? 'blood' : G.RARITY[r] && G.RARITY[r].tier >= 4 ? 'gold' : 'iron' });
  const elem = (tg) => { const L = tg && G.Elem.BY[tg]; return L ? `<span class="nu-el"><i class="nu-ei">${N.icon(L.icon)}</i>${L.name}</span>` : ''; };
  // the name, and under it what kind of thing it is: its rarity, its kind, its element
  const head = (o) => `<div class="nt-hd"><b class="nt-nm">${esc(o.name)}</b><div class="nt-kd${o.r ? ' ' + N.r(o.r) : ''}">${o.star ? `<span class="nt-star"><i>${G.BagCard.SV.star}</i>おすすめ</span>` : ''}${o.r ? `<b>${N.rarName(o.r)}</b>` : ''}${(o.kind || []).filter(Boolean).map((t) => `<span>${t}</span>`).join('')}${elem(o.el)}${G.Labels.html(o.d)}</div></div>`;
  const big = (v, unit, diff, side) => `<div class="nt-big"><b>${v}</b><span>${unit}</span>${diff || ''}${side ? `<span class="nt-side">${side}</span>` : ''}</div>`;
  const kv = (l, v, d) => N.kv(l, v, d);
  const kvs = (l) => (l.length ? `<div class="nt-kvs">${l.join('')}</div>` : '');
  const ln = (t, cls, icon) => (t ? `<div class="nt-ln${cls ? ' ' + cls : ''}">${icon ? `<i>${icon}</i>` : ''}<span>${t}</span></div>` : '');
  const desc = (t, dim) => (t ? `<div class="nt-desc${dim ? ' dim' : ''}">${t}</div>` : '');
  const key = (a) => N.key(G.input.tagName ? G.input.tagName(a) : G.K(a));
  const cut = (t) => `<span class="nt-cut">${esc(t)}</span>`;
  // which key a weapon is on
  const slotOf = (w) => { const m = w && w === P().melee, i = m ? 2 : W().gunSlots().indexOf(w); return i < 0 ? '' : key('w' + (i + 1)); };
  const against = (w) => `${slotOf(w)}${cut(w.def.name)}との差`;
  const cellsOf = (l) => `<div class="nu-cells nt-cells">${l.join('')}</div>`;

  // ---------------- a weapon: g one as it would be held ({ id, def, atts }), the one in hand beside it ----------------
  const effect = (tr, lite) => (tr.text ? ln(`${tr.name ? `<b>${esc(tr.name)}</b>` : ''}${esc(tr.text)}`, 'tr', tr.icon ? N.icon(tr.icon) : '<u class="nt-dot"></u>') : '')
    + (lite ? (tr.text ? [] : tr.more.slice(0, 1)) : tr.more).map((p) => ln(esc(p.t), 'tr more', '<u class="nt-dot"></u>')).join('') + desc(words(tr.desc), 1);
  // (o.lite: the one number alone; o.mine: it is one of those in hand - nothing to hold it against)
  function gun(g, o) {
    const d = g.def, w = W(), c = P().weapon && !(o && o.mine) ? w.gunView(P().weapon) : null, s = w.gunView(g), v = (k) => (c ? c[k] : null), hot = G.heatGun(d), was = c && G.heatGun(P().weapon), tr = NT.effect(d), kv = c ? N.kv : (l, x) => N.kv(l, x);
    return big(R0(s.dps), 'DPS', N.diff(s.dps, v('dps'), R0), c ? against(P().weapon) : '')
      + (o && o.lite ? '' : kvs([kv('ダメージ', R0(s.shot), N.diff(s.shot, v('shot'), R0)), kv('連射', R0(s.rpm) + sm('/分'), N.diff(s.rpm, v('rpm'), R0))]
        .concat(hot ? [kv('過熱まで', w.heatText().fill), kv('過熱で停止', w.heatText().lock)] : [kv('装弾数', R0(s.mag), was ? '' : N.diff(s.mag, v('mag'), R0)), kv('リロード', f1(s.reload) + sm('秒'), was ? '' : N.diff(s.reload, v('reload'), f1, true))], [kv('拡散', f1(s.spread) + sm('°'), N.diff(s.spread, v('spread'), f1, true))]))
      + effect(tr, o && o.lite));
  }
  function blade(m, o) {
    const d = m.def, w = W(), h = P().melee, c = h && !(o && o.mine) ? w.meleeView(h) : null, kv = c ? N.kv : (l, x) => N.kv(l, x), s = w.meleeView(m), v = (k) => (c ? c[k] : null), mv = (x) => Math.round((x - 1) * 100), sg = (n) => (n > 0 ? '+' : '') + n;
    return big(R0(s.dps), 'DPS', N.diff(s.dps, v('dps'), R0), c ? against(h) : '')
      + (o && o.lite ? '' : kvs([kv('ダメージ', R0(s.dmg), N.diff(s.dmg, v('dmg'), R0)), kv('攻撃間隔', f2(s.swing) + sm('秒'), N.diff(s.swing, v('swing'), f2, true)), kv('リーチ', s1(s.range) + sm('m'), N.diff(s.range, v('range'), s1)),
        kv('重撃ダメージ', R0(s.heavyDmg), N.diff(s.heavyDmg, v('heavyDmg'), R0)), kv('移動速度', sg(mv(s.moveMul)) + sm('%'), c ? N.diff(mv(s.moveMul), mv(c.moveMul), R0) : '')].concat(w.guardStats(d).slice(0, 2).map(([k, x]) => kv(k, x))))
      + effect(NT.effect(d), o && o.lite));
  }

  // ---------------- a piece of armour: what is on that part now beside it, and what its material comes to with it on ----------------
  function armor(d, inst, o) {
    const p = P(), eq = p.equip, cur = eq[d.slot], cd = cur && G.ARMOR_BY_ID[cur.id], A = G.ArmorSet, broke = cur && cur.broken, was = cd && !broke ? cd.def : cd ? 0 : null;
    const h = big(d.def, '防御力' + (G.Inv.starred('def') ? `<i class="ib-star">${G.BagCard.SV.star}</i>` : ''), cd ? N.diff(d.def, was, R0) : '', cd ? `${cut(cd.name)}との差` : `${G.ARMOR_SLOT_BY_ID[d.slot].name}は空き`);
    const set = (how) => (A ? `<div class="nt-set">${N.setOf(eq, inst || { id: d.id }, how)}</div>` : '');
    const star = (id) => (G.Inv.starred(id) ? `<i class="ib-star">${G.BagCard.SV.star}</i>` : ''), mn = N.main(inst, inst && inst.main ? star(inst.main.id) : '');
    if (o && o.lite) return h + mn + set('short');
    return h + mn + (inst && inst.ench ? inst.ench.map((e) => ln(esc(G.enchantText(e)) + star(e.id), 'ench', '<u class="nt-dot"></u>')).join('') : '')
      + set() + kvs([kv('重さ', d.weight || 'なし', cd ? N.diff(d.weight || 0, cd.weight || 0, s1, true) : '')]);
  }

  // ---------------- a part for a weapon: where it would go ----------------
  function att(a) {
    const p = P(), w = W(), l = p.weapons.concat(a.slot === 'core' && p.melee ? [p.melee] : []).filter((x) => x && G.attOk(a, x));
    if (!l.length) return ln('今の武器には装着できない　インベントリへ', 'red');
    return `<div class="nt-fit">${l.map((x) => {
      const m = x === p.melee, on = x.atts[a.slot], same = on && G.attBase(on) === a.id, dps = (q) => (m ? w.meleeDps(q) : w.gunDps(q)), t = Object.assign({}, x, { atts: Object.assign({}, x.atts, { [a.slot]: a.id }), _sc: null });
      return `<div>${slotOf(x)}<b>${esc(x.def.name)}</b><span>${same ? '装着中' : on ? `${esc((G.ATT_BY_ID[on] || {}).name || '')}と入れ替え` : '空き'}</span><em>${same ? '' : N.diff(dps(t), dps(x), R0) + (Math.abs(dps(t) - dps(x)) < 0.5 ? '' : '<small>DPS</small>')}</em></div>`;
    }).join('')}</div>` + (l.length > 1 ? ln('購入時に装着する武器を選択', 'ash') : l[0].atts[a.slot] ? ln(G.attBase(l[0].atts[a.slot]) === a.id ? '購入後はインベントリへ' : '外したアタッチメントはインベントリへ', 'ash') : '');
  }

  // ---------------- the skills' levels (a tome, the workshop that raises them) ----------------
  const levels = (list) => cellsOf(P().skills.filter(Boolean).map((s) => N.cell({ r: s.def.rarity, icon: s.def.icon, how: 'b', size: 40, n: (s.lv || 0) + 1 })).concat(list.some((x) => x.pile) ? [N.cell({ r: 'common', icon: '🔨', how: 'b', size: 40, n: list.find((x) => x.pile).lv + 1 })] : []));

  // ---------------- a ware on its stand ----------------
  function ware(o, q) {
    const ob = o.obj, r = ob.rarity, p = P(), g = GM(), el = G.Elem.tagOf(ob), d = words(ob.desc || ''), H = (kind, more) => head(Object.assign({ name: ob.name, r, kind, el, d: ob }, more)), free = ln(o.free ? '常連客特典' : '', 'gold');
    if (o.kind === 'weapon') return H([esc(ob.cat)]) + band(r, arm('gun', ob.id, {}, ob.icon), 'gun') + gun({ id: ob.id, def: ob, atts: {}, ver: 0 }) + (!o.bare && p.weapons.length >= p.stats.weaponSlots ? ln('武器枠が満杯　購入時に入れ替える武器を選択', 'ash') : '') + free;
    if (o.kind === 'melee') {
      const tv = p.melee ? G.Pawn.tradeValue(p.melee, true) : 0;
      return H([esc(ob.cat)]) + band(r, arm('melee', ob.id, {}, ob.icon), 'gun') + blade({ id: ob.id, def: ob, atts: {} }) + (!o.bare && p.melee ? ln(`${cut(p.melee.def.name)}と入れ替え${tv > 0 ? `　下取り ${N.coin()} +${U.fmt(tv)}` : ''}`, 'ash') : '') + free;
    }
    if (o.kind === 'armor') return H([`${G.ARMOR_SLOT_BY_ID[ob.slot].name}・${esc(G.ARMOR_MAT_BY_ID[ob.mat].name)}`], { star: o.rec }) + band(r, pic(ob.icon)) + armor(ob, o.inst) + (ob.mythic ? desc(d) : '') + ln('購入後はインベントリへ', 'ash') + free;
    if (o.kind === 'attachment') return H([`アタッチメント（${esc(G.ATT_SLOTS[ob.slot].name)}）`]) + band(r, pic(ob.icon)) + N.onlyLine(ob) + desc(d) + att(ob) + free;
    if (o.kind === 'item') {
      const have = ob.cat === 'grenade' ? p.grenades[ob.id] || 0 : p.itemCount(ob.id), how = ob.cat === 'grenade' ? `${key('grenade')}投げる` : ob.slot === 'c' ? `${key('item1')}使う` : ob.slot === 'heal' ? `${key('flask')}回復` : ob.passive ? '常時発動' : ob.kit ? esc(G.Inv.kitHint(ob)) : '';
      return H([esc(G.ITEM_CAT[ob.cat].name)]) + band(r, pic(ob.icon)) + desc(d) + kvs([kv('所持', have || 0)]) + ln(how, 'ash') + (p.canAddItem(ob.id) ? '' : ln('インベントリに空きがない', 'red')) + free;
    }
    if (o.kind === 'relic') {
      const held = [...p.buffs.keys()].map((id) => G.BUFF_BY_ID[id]).filter((b) => b && b.cat === 'relic'), n = g.relicCount();
      return H(['遺物']) + band(r, emb(NP.art(ob), r)) + desc(d) + `<div class="nt-own"><span>所持遺物</span><b>${n}<small> / 3</small></b>${cellsOf(held.map((b) => N.cell({ r: b.rarity, icon: NP.art(b), size: 40 })))}</div>` + (n >= 3 ? ln('購入時に手持ちの遺物と入れ替え', 'ash') : '') + free;
    }
    if (o.kind === 'revive') return H([]) + band(r, pic(ob.icon)) + desc(d) + kvs([kv('魂の灯火', `${p.revives} → ${p.revives + 1}`)]) + free;
    if (o.kind === 'forge') { const n = g.forgeTargets().length; return head({ name: ob.name, r, kind: ['リロール1回'] }) + band(r, pic(ob.icon)) + desc(d) + (n ? ln(`購入時に防具と枠を選択　防具 ${n}点`, 'ash') : ln('防具がない', 'red')) + free; }
    if (o.kind === 'tome') return head({ name: ob.name, r, kind: ['スキル強化'] }) + band(r, pic(ob.icon)) + desc(d) + `<div class="nt-own"><span>今の Lv</span>${levels(g.tomeTargets())}</div>` + ln('購入時にスキルを選択　値段は Lv で変わる', 'ash') + free;
    if (o.kind === 'ult' || o.kind === 'skill') return skill(ob, o.kind === 'ult', H) + free;
    // (a boon: as its card says it)
    const c = NP.boonCard(ob, p.buffs.get(ob.id) || 0);
    return `<div class="nt-hd"><b class="nt-nm">${c.name}</b><div class="nt-kd nu-kind ${N.r(r)}">${c.kind}</div></div>` + band(r, emb(ob.skill && G.SKILL_BY_ID[ob.skill] ? G.SKILL_BY_ID[ob.skill].icon : NP.art(ob), r, ob.cat === 'curse' || ob.cat === 'trade')) + desc(words(NP.descOf(ob))) + `<div class="nt-stk nu-card-ft">${c.foot}</div>` + ((p.buffs.get(ob.id) || 0) >= ob.max ? ln('これ以上入手できない', 'red') : '') + free;
  }
  function skill(d, ult, H, more) {
    const p = P(), I = G.input, own = p.skills.find((s) => s && s.id === d.id), free = ult ? 0 : p.freeSkill(), cur = p.skills[0], k = (i) => key('skill' + (i + 1));
    return H([ult ? 'アルティメット' : 'スキル']) + band(d.rarity, emb(d.icon, d.rarity)) + desc(words(G.abilities.saysOf(d))) + kvs([d.own ? kv('消費', G.ownCost(d)) : kv('クールタイム', ult ? d.cd + sm('秒') : Math.round(d.cd * G.abilities.SKILL_CD_MUL) + sm('秒'))])
      + (more !== undefined ? more : own ? ln('習得済み', 'red') : ult ? ln(cur ? `${k(0)}${cut(cur.def.name)}と入れ替え` : `${k(0)}に装備`, 'ash') : free ? ln(`${k(free)}に装備`, 'ash') : ln('スキル枠が満杯　購入時に入れ替える枠を選択', 'ash'));
  }

  // ---------------- a thing on the ground: what it is, and the one number that tells whether it is worth it ----------------
  function lying(it) {
    const IV = G.Inv, d = IV.def(it), w = W(), f = IV.durFrac ? IV.durFrac(it) : 1, wear = (it.type === 'gun' || it.type === 'melee' || it.type === 'armor') && f < 0.995 ? `<span>耐久 <b class="${f <= 0.2 ? 'nu-red' : ''}">${Math.round(f * 100)}%</b></span>` : '';
    const kind = it.type === 'armor' ? `${G.ARMOR_SLOT_BY_ID[d.slot].name}・${G.ARMOR_MAT_BY_ID[d.mat].name}` : it.type === 'gun' || it.type === 'melee' ? d.cat : it.type === 'att' ? `アタッチメント（${G.ATT_SLOTS[d.slot].name}）` : it.type === 'item' && G.ITEM_CAT[d.cat] ? G.ITEM_CAT[d.cat].name : it.type === 'valuable' ? '金品' : '';
    const say = it.type === 'gun' ? gun({ id: d.id, def: d, atts: it.atts || {}, ver: 0, dur: it.dur }, { lite: 1 }) : it.type === 'melee' ? blade({ id: d.id, def: d, atts: it.atts || {}, dur: it.dur }, { lite: 1 }) : it.type === 'armor' ? armor(d, it, { lite: 1 }) : it.type === 'valuable' ? `<div class="nt-big"><b>${U.fmt(IV.value(it))}</b><span>売値</span></div>` : it.type === 'att' ? N.onlyLine(d) : '';
    const art = it.type === 'gun' || it.type === 'melee' ? arm(it.type, d.id, it.atts || {}, d.icon) : pic(d.icon);
    return head({ name: d.name + (it.n > 1 ? ` ×${it.n}` : ''), r: d.rarity, kind: [esc(kind), wear].filter(Boolean), el: G.Elem.itemTag(it), d }) + band(d.rarity, art, it.type === 'gun' || it.type === 'melee' ? 'gun' : 'low') + say;
  }

  // ---------------- a person, a machine, a door: its name, what it does ----------------
  const LINE = /<br\s*\/?>/;
  function plain(o) {
    const cat = N.bare(o.cat || ''), parts = String(o.desc || '').split(LINE).filter(Boolean), own = o.icon === '⛲' ? '💧' : String(o.icon || ''), svg = /^\s*</.test(own);
    const art = own ? `<div class="nt-ic${svg ? ' svg' : ''}">${svg ? own : N.icon(own, 'l')}</div>` : '';
    return `<div class="nt-lone">${art}<div class="nt-hd"><b class="nt-nm">${esc(o.name)}</b>${cat ? `<div class="nt-kd"><span>${cat}</span>${elem(o.el)}</div>` : ''}</div></div>`
      + (parts.length ? desc(/</.test(parts[0]) ? parts[0] : words(parts[0])) : '') + parts.slice(1).map((t) => ln(t.replace(/<\/?small>/g, ''), 'ash')).join('') + (o.stats ? `<div class="nt-st">${o.stats}</div>` : '') + (o.note && !o.ws ? String(o.note).split(LINE).map((t) => ln(/^\s*</.test(t) ? t : esc(N.bare(t)), 'ash')).join('') : '');
  }
  const SHOPS = {
    forge: () => { const n = GM().forgeTargets().length; return n ? ln(`防具 ${n}点　リロールのたびに値上がり`, 'ash') : ln('防具がない', 'red'); },
    arms: () => { const p = P(), l = p.weapons.concat(p.melee || []).filter((x) => x && G.Dur.wears(x)); return l.length ? `<div class="nt-wear">${l.map((x) => { const i = W().durInfo(x), k = i.pct / 100; return `<div>${slotOf(x)}<b>${esc(x.def.name)}</b><em class="${k <= 0.2 ? 'nu-red' : ''}">${i.pct}%</em>${N.bar(k, k <= 0.2 ? 'low' : k < 0.5 ? 'add' : '')}</div>`; }).join('')}</div>` : ''; },
    tome: () => { const l = GM().wsTomeTargets(); return l.length ? `<div class="nt-own"><span>今の Lv</span>${levels(l)}</div>` + ln('値段はスキルの Lv で変わる', 'ash') : ln('全て最大レベル', 'red'); },
  };

  // ---------------- its foot: what it costs, and the key ----------------
  // (what it costs is a number, or words for one that is chosen inside: 900 - 2,400, 無料. A workshop opens with too little money all the
  // same: to be looked at)
  function foot(o) {
    let price = o.price, act = o.action; if (price === '—') { price = undefined; if (o.ws !== 'arms') act = null; }
    const free = (o.offer && o.offer.free) || price === 0, num = typeof price === 'number', no = price !== undefined && o.afford === false, by = no && num && GM().run ? price - GM().run.coins : 0;
    const pr = price === undefined ? '' : `<div class="nt-pr${no ? ' no' : ''}">${free ? '<b class="free">無料</b>' : `${N.coin()}<b>${num ? U.fmt(price) : esc(String(price).replace('！', '').replace('~', ' – '))}</b>`}${by > 0 ? `<span>あと ${U.fmt(by)}</span>` : no && !num ? '<span>コインが足りない</span>' : ''}</div>`;
    const go = act === null || (no && !o.ws) ? '' : `<div class="ip-key">${N.key(G.K('interact'))}${esc(no ? '見る' : act || '購入')}</div>`;
    return pr || go ? `<div class="nt-ft"><i class="nu-hr"></i>${pr}${go}</div>` : '';
  }

  // ---------------- shown ----------------
  // a ware, or a thing with its own numbers: its card. The rest: a few lines beside the sight
  NT.html = function (o) {
    let h, big = true;
    if (o.offer) h = ware(o.offer, o); else if (o.it) h = lying(o.it); else if (o.sk && G.SKILL_BY_ID[o.sk]) { const d = G.SKILL_BY_ID[o.sk], rest = String(o.desc || '').split(LINE).slice(1), m = /^(.+?) — [^）]*）(?:・(.*))?$/.exec(o.cat || ''), from = (m ? [m[1], m[2]] : [o.cat]).filter(Boolean).map(esc); h = skill(d, !!d.ult, (k) => head({ name: o.name, r: d.rarity, kind: k.concat(from), el: G.Elem.tagOf(d), d }), rest.map((t) => ln(t.replace(/<\/?small>/g, ''), 'ash')).join('')); }
    else { h = plain(o) + (o.ws && SHOPS[o.ws] ? SHOPS[o.ws]() : ''); big = false; }
    if (o.offer || o.it || o.ware) for (const t of String((o.ware ? '' : o.own) || '').split(LINE)) if (t) h += ln(t, 'ash');
    if (o.it && o.note) h += ln(esc(N.bare(o.note)), 'red'); // (why it cannot be taken up)
    return { big, html: `<div class="nt-in">${h}${foot(o)}</div>` };
  };
  // the weapons on the shelves drawn before they are come up to: one after another, a little each frame, none while one is looked at (its
  // own picture goes first)
  const ahead = document.createElement('div'); let seen = null, todo = [];
  NT.ahead = function () {
    const S = GM() && GM().shop, b = BV(); if (!S || !S.offers || !b || GM().state !== 'playing') return;
    if (S.offers !== seen) { seen = S.offers; todo = S.offers.filter((o) => !o.sold && (o.kind === 'weapon' || o.kind === 'melee')).map((o) => [o.kind === 'melee' ? 'melee' : 'gun', o.obj.id]); }
    if (!todo.length || b.info().left || G.ui._ikey) return;
    const [kind, id] = todo.shift(); ahead.innerHTML = b.gunHTML({ kind, id, atts: {}, view: 'side', w: 8, h: 8 }); b.fill(ahead);
  };
  setInterval(() => { try { NT.ahead(); } catch (e) { todo = []; } }, 250);
  // (until its picture is there, the weapon's drawing in one dim colour stands in its place)
  const drawn = (p) => { let no = null; for (const c of p.querySelectorAll('canvas.bv-gun')) { const ok = !!c._bv && c._bv === c.dataset.bv; c.parentNode.classList.toggle('ok', ok); if (!ok) no = c; } return no; };
  let waits = 0;
  // (under a whole screen nothing is played: the pictures are made at the pace of the open bag, which sets that pace itself while it is up)
  const hurry = (on) => { const b = BV(); if (b && !G.InvUI.isOpen()) b.run(on); };
  NT.fill = function (p) {
    const b = BV(); if (!b) return; b.fill(p); clearInterval(waits); const owed = !!drawn(p); hurry(owed && p !== G.ui.el.interact); if (!owed) return;
    waits = setInterval(() => { if (!p.isConnected || p.classList.contains('hidden') || !drawn(p)) { clearInterval(waits); hurry(false); } }, 60);
  };
  // (what a card of another screen is made of too: nuishop.js)
  NT.parts = { band, arm, pic, emb, head, big, kv, kvs, ln, desc, key, cut, slotOf, gun, blade, armor, att, cellsOf };
  // a tall card in a low window stands higher, clear of the weapons' row at the lower right
  const clear = (p) => {
    p.style.marginTop = ''; const w = document.getElementById('weapon-slots'), b = w && w.getBoundingClientRect(); if (!b || !b.height) return;
    const a = p.getBoundingClientRect(), by = a.bottom + 10 - b.top; if (by > 0 && a.right > b.left) p.style.marginTop = -Math.min(by, Math.max(0, a.top - 64)) + 'px';
  };
  // true: shown (or already as it is). What was up and is still the same thing is only written over (a coin more, a second less)
  NT.show = function (o) {
    const UI = G.ui, p = UI.el.interact;
    if (UI._ikey === o.key && !o.force) return true;
    UI._ikey = o.key; const v = NT.html(o); p.classList.add('nu', 'nt'); p.classList.toggle('big', v.big); p.classList.remove('hidden', 'shake');
    p.style.setProperty('--rc', o.rc || 'var(--rule)');
    UI.put(p, v.html); N.bake(p); clear(p); NT.fill(p);
    if (G.Signs) G.Signs.watch(o.offer && o.offer.mesh);
    return true;
  };
})();
