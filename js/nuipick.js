'use strict';
// The PC's screens where one of a few things is taken for good, made of the shared parts (nui.js, css/nui.css; what is only theirs:
// css/nui_pick.css): boons, what a transmutation gives, a class's 秘伝, the posters, a skill or a relic for one held, and the short list
// asked in the middle of the screen. Who calls them has not changed: UI.buffSelect, UI.cardSelect, UI.skillSwap, UI.choice (ui.js),
// CL.offerPerks (classes.js), B.ask (bounty.js), GM.relicSwap (game.js). A phone draws its own.
(function () {
  const N = G.NUI; if (!N || !N.on) return;
  const NL = String.fromCharCode(10);
  const NP = (G.NuPick = {});
  const U = G.U, esc = N.esc, K = (a) => G.K(a);
  const cards3 = (n, t0, dt) => { for (let i = 0; i < Math.min(3, n); i++) setTimeout(() => G.sfx.ui('card'), (t0 || 100) + i * (dt || 120)); };
  const moveKeys = () => ['forward', 'left', 'back', 'right'].map(K).join('');
  const foot = (n, live, more) => [[n > 1 ? `1–${n}` : '1', '選択'], ['もう一度', '決定']].concat(live ? [[moveKeys(), '移動']] : [], more || []);
  // a text on a card. What stands in brackets is not broken where it is a remark; a list of three and more numbers in them is a list, a line each.
  // Which number is good and which is bad is judged from the text as it was written (the words before a bracket count, and its commas), then put
  // on the same numbers of the text laid out
  const TONE = /<b class="cd-n(?: up| dn)?">/g;
  const words = (NP.words = (t) => { const was = U.descHTML(String(t || '')).match(TONE) || []; let k = 0; return laid(t).replace(TONE, (m) => was[k++] || m); });
  const laid = (t) => U.descHTML(String(t || '').replace(/（([^（）]*)）(。?)/g, (m, l, end) => {
    const out = [];
    for (const x of l.split(/[・、]/)) { if (out.length && !/\d/.test(out[out.length - 1])) out[out.length - 1] += '\uE000' + x; else out.push(x); }
    return out.length > 2 && out.every((x) => /\d/.test(x)) ? NL + out.join(NL) : m.replace(/・/g, '\uE000').replace(/、/g, '\uE001').replace(/[＋×]/g, '\u2060$&\u2060');
  })).replace(/\uE000/g, '・').replace(/\uE001/g, '、');
  const plainLen = (h) => String(h).replace(/<[^>]+>/g, '').length;
  // how small its words are to be, so that every card's fit on the floor they share
  const longOf = (t) => { const n = plainLen(t); return n > 84 ? 2 : n > 40 ? 1 : 0; };
  const tierOf = (r) => (G.RARITY[r] ? G.RARITY[r].tier : 0);
  const toneOf = (r, bad) => (bad ? 'blood' : tierOf(r) >= 4 ? 'gold' : 'iron');
  // the cards' floor, held while one of them is chosen: as high as the tallest of them stands with none chosen (tall ones: the chosen
  // one's picture does not grow, there is no room for it under the title)
  const floor = (s) => { const b = s.querySelector('.nu-cards'); if (!b) return; b.style.removeProperty('--ch'); b.classList.remove('full'); let h = b.offsetHeight / N.u(); if (!document.documentElement.classList.contains('sp') && h > (b.classList.contains('low') ? 665 : 650) && !b.classList.contains('many')) { b.classList.add('full'); h = b.offsetHeight / N.u(); } b.classList.toggle('tall', h > 540); b.style.setProperty('--ch', `calc(${h.toFixed(1)} * var(--u))`); };
  const up = (s) => { N.redeal(s); floor(s); N.bake(s); N.live(s); };

  // ---------------- a boon as a card ----------------
  // Drawings that say what the boon does better than the emoji its text carries (those stand for several things at once). By name, less
  // the numeral of its step; the names of js/icondata.js
  const ART = {
    'イージス': 'shield', 'HP強化': 'heart-plus', '鎧': 'scale-mail', '板金鎧': 'breastplate', '鉄の皮膚': 'chain-mail', '術の盾': 'round-shield', '魔力障壁': 'shield', '魂の盾': 'shield', '構え': 'fencer', '低姿勢': 'kneeling',
    '光の輪': 'sunbeams', '属性熟練': 'rainbow-star', '魔力': 'wizard-face', 'スキル強化': 'fairy-wand', '諸刃の剣': 'broadsword', '浮かぶ剣': 'crossed-swords', '大薙ぎ': 'scythe', '血の糧': 'heart-bottle', '追撃': 'run',
    '破砕衝撃': 'anvil-impact', '過剰治癒': 'heart-plus', '魂の充電': 'battery-75', '不死鳥': 'eagle-emblem', 'マガジン拡張': 'ammo-box', '大型マガジン': 'ammo-box', '弾薬強奪': 'ammo-box', '鍵師': 'key', '弾除け': 'kevlar-vest',
    '打たれ強さ': 'stone-block', '研ぎ師': 'anvil-impact', '連射狂': 'minigun', 'オーバークロック': 'gears', '駆け足': 'running-shoe', 'タクティカルリロード': 'reload-gun-barrel', '抜刀術': 'katana', '準備万端': 'check-mark',
    '鋼の意志': 'visored-helm', '介錯': 'katana', '処刑人': 'hood', '補給': 'first-aid-kit', '最後の一発': 'revolver', '撃ち始め': 'colt-m1911', '重い弾丸': 'autogun', '貫通': 'arrowhead', '反動利用': 'hook', '弾薬帯': 'grenade',
    '染料': 'bubbling-flask', '壁跳ね': 'ricochet', '炎の心臓': 'flame', '骨の籠手': 'gauntlet', '毒刃': 'bowie-knife', '衛生兵': 'medical-pack', '疾風の理': 'whirlwind', '隠密': 'hooded-figure', '亡霊の弾': 'ghost',
  };
  const split = (n) => { const m = /^(.*)（(.+)）$/.exec(n); return m ? [m[1], m[2]] : [n, '']; };
  const skillOf = (b) => (b.skill && G.SKILL_BY_ID[b.skill]) || null;
  NP.art = function (b) {
    const nm = split(b.name)[0].replace(/\s*[IVⅠⅡⅢⅣⅤ]+$/, ''), a = !b.skill && ART[nm], k = a && G.Icons.use(a);
    return k || b.icon;
  };
  // the skill a boon is for is said beside its kind, not in its name. Its text begins without it where it tells what happens; where it is a
  // figure of the skill (a cooldown, its damage, a radius) the text says whose: "クールタイム-12%" by itself could be anyone's
  NP.nameOf = (b) => split(b.name)[0];
  const ownOf = (b) => { const s = skillOf(b); return s ? s.name : b.cat === 'pile' ? 'パイルドライバー' : ''; };
  // (and which of the two it is: a name alone does not tell)
  const typeOf = (b) => { const s = skillOf(b); return s ? (s.ult ? 'アルティメット' : 'スキル') : ''; };
  // (and which key it is on, where it is carried: '' on a phone, whose buttons have none)
  const keyOf = (b) => { const s = skillOf(b), P = G.player, i = s && P && P.skills ? P.skills.findIndex((q) => q && q.id === s.id) : -1; return i >= 0 && N.key('x') ? G.input.tagName('skill' + (i + 1)) : ''; };
  const FIG = /^[^。、（）+\-＋−\d]{1,14}[+\-＋−]\d/, TOLD = /[にはがへをで]|敵/;
  const whose = (o, d) => {
    if (d.includes(o)) return d;
    if (d.startsWith('付ける')) return o + 'が' + d;
    if (d.includes('この技')) return d.replace('この技', o);
    // ("刃の数+3" of 回転刃, "壁の幅+60%" of 石壁: its first word is out of the skill's own name, that is enough)
    const m = FIG.exec(d), w = m && /^(?:[一-龠々]+|[ァ-ヴー]+)/.exec(d);
    if (w && o.includes(w[0])) return d;
    if (m && !TOLD.test(m[0])) return o + 'の' + d;
    return d.replace(/(^|[^の])クールタイム/, (x, a) => `${a}${o}のクールタイム`);
  };
  NP.descOf = (b) => { const o = ownOf(b), d = String(b.desc || ''); if (!o) return d; const i = d.indexOf(o + '：'); return whose(o, i >= 0 && i <= 6 ? d.slice(i + o.length + 1) : d); };
  const bad = (b) => b.cat === 'trade' || b.cat === 'curse';
  const elOf = (b) => { const L = G.Elem && G.Elem.BY[G.Elem.tagOf(b)]; return L ? `<span class="nu-el"><i class="nu-ei">${N.icon(L.icon)}</i>${L.name}</span>` : ''; };
  const catOf = (b) => { const c = G.BUFF_CAT[b.cat]; return c ? `<span${bad(b) ? ' class="nu-red"' : ''}>${esc(c.name)}</span>` : ''; };
  NP.kindOf = (b) => { const o = ownOf(b), curse = b.cat === 'curse'; return `<b>${N.rarName(b.rarity)}</b>${curse ? '' : o ? `${skillOf(b) ? `<span class="nu-sk">${keyOf(b) ? N.key(keyOf(b)) : ''}${typeOf(b)}</span>` : ''}<span class="nu-own">${esc(o)}専用</span>` : catOf(b)}${elOf(b)}`; };
  // how many are held, and with this one
  const stackOf = (b, n) => {
    if (!(b.max > 1)) return '重ねられない';
    const seg = b.max <= 6 ? Array.from({ length: b.max }, (_, i) => `<s${i < n ? ' class="had"' : i === n ? ' class="add"' : ''}></s>`).join('') : '';
    return `${seg}<b>${n ? `${n} → ${n + 1}` : 1}</b>最大${b.max}`;
  };
  // the skill's own drawing stands large for a boon of a skill, the boon's own small in its corner
  const artOf = (b) => { const s = skillOf(b), v = s ? s.icon : NP.art(b); return N.emblem(v, { cls: 'nu-card-art', tone: toneOf(b.rarity, bad(b)), in: s && b.icon !== s.icon && G.Icons.keyOf(String(b.icon).replace(/\uFE0F/g, '')) ? `<i class="nu-sub">${N.icon(b.icon, 'l')}</i>` : '' }); };
  NP.boonCard = (b, n) => { const d = words(NP.descOf(b)); return { r: b.rarity, cls: b.cat === 'curse' ? 'np-curse' : '', dull: b.cat === 'curse', art: artOf(b), kind: NP.kindOf(b), name: esc(NP.nameOf(b)), desc: d, foot: stackOf(b, n), long: longOf(d), hi: tierOf(b.rarity) >= 4 }; };
  NP.kindWord = (b) => (skillOf(b) ? `${typeOf(b)}${keyOf(b) ? `（${keyOf(b)}）` : ''}「${ownOf(b)}」専用` : ownOf(b) ? ownOf(b) + '専用' : (G.BUFF_CAT[b.cat] || {}).name || '');
  const boonTip = (b, n) => N.tip(NP.nameOf(b), `${N.rarName(b.rarity)}・${esc(NP.kindWord(b))}${n > 1 ? `　×${n}` : ''}`, words(NP.descOf(b)), b.rarity);
  NP.boonTip = boonTip;
  const boonCells = () => [...G.player.buffs].map(([id, n]) => { const b = G.BUFF_BY_ID[id]; return b && { r: b.rarity, icon: NP.art(b), n: n > 1 ? '×' + n : '', tip: boonTip(b, n) }; }).filter(Boolean);

  // ---------------- the boons ----------------
  const HEAD = { 'CHOOSE A BOON': '加護を選ぶ', 'ROYAL BOON': '強大な加護', 'CURSED SPOILS': '呪いの地の報酬', 'OFFERING': '献納の加護' };
  const opsRow = (l) => `<div class="nu-ops">${l.filter(Boolean).join('')}</div>`;
  const awayBtn = () => N.btn({ id: 'bs-away', label: 'あとで選ぶ', key: G.game.boonKey() === 'inventory' ? K('inventory') : '' });
  const peekBtn = () => N.btn({ id: 'bs-inv', label: 'インベントリ', key: K('status') });
  // the reroll: in the middle under the cards, and next to the button that takes one the loudest thing there
  const rollBtn = (r) => `<button class="np-roll${r.free > 0 ? ' free' : ''}" id="bs-reroll"${r.afford ? '' : ' disabled'} tabindex="-1"><i>${N.icon('🎲', 'm')}</i>リロール${r.free > 0 ? `<b>無料</b><em>残り${r.free}回</em>` : `<b>${N.coin()}${U.fmt(r.cost)}</b>`}${N.key(K('reload'))}</button>`;
  // (o: what UI.buffSelect was given. head, step: the title here, and which of how many)
  NP.boonPage = function (choices, o) {
    const P = G.player, n = choices.length, r = o.reroll;
    return N.page({
      id: 'pick-boon', cls: (r ? 'np-rolls' : '') + (o.onAway ? ' np-away' : ''), title: o.head || HEAD[o.title] || (o.title ? o.title : '加護を選ぶ'), sub: o.step && o.step[1] > 1 ? `<b>${o.step[0]}</b> / ${o.step[1]}` : '', chips: N.chips(), veil: 'live',
      body: N.cards(choices.map((b) => NP.boonCard(b, P.buffs.get(b.id) || 0)))
        + N.held('持っている加護', boonCells())
        + (r ? rollBtn(r) : '') + opsRow([o.onAway && awayBtn(), peekBtn()]),
      foot: foot(n, true),
    });
  };
  NP.boons = function (choices, o) {
    const UI = G.ui, s = UI.screen(NP.boonPage(choices, o), 'nu-scr live'); up(s);
    const pk = N.picks(s, { take: ([i]) => {
      G.input.requestLock();
      G.sfx.ui(tierOf(choices[i].rarity) >= 3 ? 'rare' : 'select');
      setTimeout(() => o.onPick(choices[i]), 300);
    } });
    const rr = s.querySelector('#bs-reroll'); if (rr) rr.onclick = () => { if (pk.done()) return; G.sfx.ui('card'); o.onReroll(); };
    const aw = s.querySelector('#bs-away'); if (aw) aw.onclick = () => { if (pk.done() || G.InvUI.isOpen()) return; o.onAway(); };
    UI.wirePeek(s, pk.done);
    UI._buffApi = api(pk, choices.length, () => { if (rr && !pk.done()) rr.onclick(); });
    UI._buffKeys = null;
    cards3(choices.length);
  };
  // what game.js's loop and the tests call: pick(i) takes at once, press(i) is a press; the wheel and Enter are not used on a PC
  const api = (pk, n, reroll) => ({ pick: (i) => { if (i >= 0 && i < n) pk.take(i); }, press: pk.press, sel: pk.sel, move: () => {}, confirm: () => {}, reroll: reroll || (() => {}) });

  // ---------------- what a transmutation gives ----------------
  // (options: { icon, label, sub, rar, rarName, d, inst (a piece of armour as made), dur, onPick }; o: { title, sub, side, mats: [a, b] })
  const kv = (l, v, d) => N.kv(l, v, d === undefined ? '' : d), R0 = (v) => String(Math.round(v));
  const say = (t, cls) => `<span class="np-say${cls ? ' ' + cls : ''}">${t}</span>`;
  // a piece of armour: what its material's set comes to with it on (a phone's narrow card: the effect that comes on, or the next)
  const setLine = (it, worn) => { const h = N.setHave(worn || G.player.equip, it, !!G.SP); return h && `<span class="np-set"><small>セット効果</small>${h}</span>`; };
  function facts(o) {
    const d = o.d, W = G.weapons, P = G.player; if (!d) return null;
    if (o.inst) return { kind: `${G.ARMOR_SLOT_BY_ID[d.slot].name}（${G.ARMOR_MAT_BY_ID[d.mat].name}）`, desc: kv('防御力', d.def) + N.main(o.inst) + (o.inst.ench || []).map((e) => say(N.phr(G.enchantText(e)), 'ench')).join('') + setLine(o.inst, o.worn) };
    if (d.kind === 'melee') {
      const s = W.meleeView({ id: d.id, def: d, atts: {} }), c = P.melee ? W.meleeView(P.melee) : {}, f2 = (v) => v.toFixed(2), f1 = (v) => String(+v.toFixed(1));
      return { kind: esc(d.cat || '近接武器'), desc: kv('ダメージ', R0(s.dmg), N.diff(s.dmg, c.dmg, R0)) + kv('間隔', f2(s.swing) + '<small>秒</small>', N.diff(s.swing, c.swing, f2, true)) + kv('DPS', R0(s.dps), N.diff(s.dps, c.dps, R0)) + kv('リーチ', f1(s.range) + '<small>m</small>', N.diff(s.range, c.range, f1)) + (d.traitDesc ? say(esc(d.traitDesc)) : '') + G.armPoints(d).map((p) => say(esc(p.t))).join('') + (d.desc ? say(esc(d.desc), 'dim') : '') };
    }
    if (d.kind === 'weapon' || d.rpm) {
      const s = W.gunView({ id: d.id, def: d, atts: {}, ver: 0 }), c = P.weapon ? W.gunView(P.weapon) : {}, hot = G.heatGun(d), ch = P.weapon && !G.heatGun(P.weapon) ? c : {}, tr = G.traitInfo(d), f1 = (v) => v.toFixed(1);
      return { kind: esc(d.cat || ''), lb: G.Labels.html(d), desc: kv('ダメージ', R0(s.shot), N.diff(s.shot, c.shot, R0)) + kv('連射', R0(s.rpm), N.diff(s.rpm, c.rpm, R0)) + kv('DPS', R0(s.dps), N.diff(s.dps, c.dps, R0))
        + (hot ? kv('過熱まで', W.heatText().fill) + kv('過熱で停止', W.heatText().lock) : kv('装弾', R0(s.mag), N.diff(s.mag, ch.mag, R0)) + kv('リロード', f1(s.reload) + '<small>秒</small>', N.diff(s.reload, ch.reload, f1, true)))
        + (tr ? say(`<b>${esc(tr.name)}</b>${esc(tr.desc)}`) : '') + G.armPoints(d).map((p) => say(esc(p.t))).join('') + (d.desc ? say(esc(d.desc), 'dim') : '') };
    }
    if (G.ATT_SLOTS[d.slot]) return { kind: esc(G.ATT_SLOTS[d.slot].name), desc: N.onlyLine(d) + String(d.desc || '').split('。').map((t) => t.trim()).filter(Boolean).map((t) => say(words(t))).join('') };
    return { kind: '', desc: words(d.desc || '') };
  }
  // a thing as the bag shows it: a weapon's own picture, the coloured drawing of all else (what is no thing: its sign in metal)
  const BV = () => { const B = G.BodyView; return B && B.ok && B.ok() ? B : null; };
  const armOf = (d) => (!d ? '' : d.kind === 'melee' ? 'melee' : d.kind === 'weapon' || d.rpm ? 'gun' : '');
  const shot = (d, w, h) => { const b = armOf(d) && BV(), u = N.u(), blade = armOf(d) === 'melee'; return b ? b.gunHTML({ kind: armOf(d), id: d.id, rar: d.rarity, view: 'side', w: w * u, h: h * u * (blade ? 1.16 : 1), ax: 0.5, ay: 0.5 }).replace(/^(?=<)/, `<i class="nt-wait">${N.icon(d.icon, 'm')}</i>`) : ''; }; // (nt-wait: its drawing, till the picture is made)
  const thingArt = (x) => { const p = shot(x.d, 236, 118); return p ? `<span class="np-shot nu-card-art">${p}</span>` : N.isThing(x.d) ? `<span class="np-thing nu-card-art">${N.thing(x.d)}</span>` : N.emblem(x.d ? x.d.icon : x.icon, { cls: 'nu-card-art', tone: toneOf(x.rar) }); };
  const matCell = (d) => { const p = shot(d, 108, 44); return N.cell({ r: d.rarity, icon: d.icon, how: '', html: p, size: 52, cls: p ? 'np-wide' : '' }); };
  NP.resultPage = function (options, o) {
    const n = options.length, cs = options.map((x) => {
      const f = facts(x) || { kind: '', desc: x.sub || '' }, big = /nu-kv/.test(f.desc), nm = x.label.replace(/^【[^】]*】/, ''), k = /^【([^】]*)】/.exec(x.label);
      return { r: x.rar, art: thingArt(x), kind: `<b>${esc(x.rarName || N.rarName(x.rar))}</b>${k ? `<span>${k[1]}</span>` : ''}${f.kind ? `<span>${f.kind}</span>` : ''}${f.lb || ''}${x.d && !x.inst ? elOf(x.d) : ''}`, name: esc(nm), desc: f.desc, long: big ? 2 : longOf(f.desc), cls: (big ? 'np-num' : '') + (x.inst ? ' np-arm' : ''), hi: tierOf(x.rar) >= 4 };
    });
    const m = o.mats, against = cs.some((c) => /nu-tri/.test(c.desc)); // (said only where an arrow is shown: nothing in hand, or the same numbers, none)
    return N.page({
      id: 'pick-result', title: o.head || '練成の結果', sub: against ? '矢印は今の武器との差' : '', chips: N.chips(), veil: 'still',
      body: N.cards(cs, { cls: 'low' }) + (m ? `<div class="nu-held"><div class="nu-hd">素材</div><div class="np-mats">${m.map((x) => `<span class="${N.r(x.d.rarity)}">${matCell(x.d)}<b>${esc(x.d.name)}</b></span>`).join('')}</div></div>` : '') + opsRow([peekBtn()]),
      foot: foot(n, false),
    });
  };
  NP.results = function (options, o) {
    const UI = G.ui, s = UI.screen(NP.resultPage(options, o), 'nu-scr dim'); up(s); (G.NuTag || G.SP.NT).fill(s);
    const pk = N.picks(s, { take: ([i]) => {
      G.sfx.ui(tierOf(options[i].rar) >= 3 ? 'rare' : 'select');
      setTimeout(() => { options[i].onPick(); if (o.onPick) o.onPick(options[i]); }, 420);
    } });
    UI.wirePeek(s, pk.done); cards3(options.length);
    s._pick = pk;
    return s;
  };

  // ---------------- a class's 秘伝, before the open scroll ----------------
  const tint = (hex) => { const n = parseInt(String(hex || '#a9a297').replace('#', ''), 16), c = [n >> 16 & 255, n >> 8 & 255, n & 255], m = Math.max(...c, 1); return { rc: hex, rg: c.map((v) => Math.round(v)).join(','), rl: c.map((v) => Math.round(v / m * 104)).join(',') }; };
  const named = (l) => `<div class="np-mats">${l.map((x) => `<span>${N.cell(Object.assign({ size: 52, r: 'common' }, x))}<b>${esc(x.name)}</b></span>`).join('')}</div>`;
  const perkCell = (pk) => ({ icon: pk.icon, name: pk.name, tip: N.tip(pk.name, '秘伝', words(pk.desc)) });
  NP.perkPage = function (c, tier, mine, tome, offer) {
    const CL = G.Classes, pairs = CL.PERKS[c.id], pair = offer || pairs[tier], next = pairs[tier + 1], t = tint(c.col);
    const cs = pair.map((pk) => { const d = words(pk.desc); return { r: 'common', cls: 'nu-pk', art: N.emblem(pk.icon, { cls: 'nu-card-art', tone: 'gold' }), kind: `<b>秘伝</b><span>${CL.TIER[pk.tier - 1]}</span>`, name: esc(pk.name), desc: d, long: longOf(d), hi: true }; });
    const got = mine.length ? `<div class="nu-held"><div class="nu-hd">会得した秘伝</div>${named(mine.map(perkCell))}</div>` : next ? `<div class="nu-held"><div class="nu-hd">次の守護者で<small class="nu-l16">${CL.TIER[tier + 1]}</small></div>${named(next.map(perkCell))}</div>` : '';
    return N.page({
      id: 'pick-perk', cls: 'np-perk' + (tome ? ' tome' : ''), title: `秘伝　${CL.TIER[tier]}`, sub: `<b>${esc(c.name)}</b>　${CL.pasOf(c).map((p) => esc(p.name)).join('・')}`, chips: N.chips(), veil: 'live',
      body: `<div class="np-cc" style="--rc:${t.rc};--rg:${t.rg};--rl:${t.rl}">${N.cards(cs, { cls: 'np-two' })}</div>${got}<div class="np-warn">選び直しはできない</div>${opsRow([peekBtn()])}`,
      foot: foot(pair.length, true),
    });
  };
  NP.perks = function (s, n, take) {
    const UI = G.ui; up(s);
    const pk = N.picks(s, { take: ([i]) => take(i) });
    UI.wirePeek(s, pk.done); UI._buffApi = api(pk, n); UI._buffKeys = null;
    cards3(n, 120, 140);
    return pk;
  };

  // (both, for the warm-ups: ui.js warmChoice, warmLayout. One card chosen, so that its look is made too)
  NP.warmHTML = function (boons, c, tier) {
    const CL = G.Classes, scr = (h) => `<div class="screen nu-scr live" style="position:absolute;inset:0;display:block;background:none">${h.replace('class="nu-card nu-r-', 'class="nu-card on nu-r-').replace(' nu-pickgo none', ' nu-pickgo')}</div>`;
    return scr(NP.boonPage(boons, { reroll: { free: 1, cost: 200, afford: true } })) + (c ? scr(NP.perkPage(c, tier || 0, tier && CL.perksOf ? CL.perksOf(G.player).map((id) => CL.PERK[id]) : [], true)) : '');
  };

  // ---------------- the posters: o.want of them ----------------
  NP.bounty = function (run, ids, want, end) {
    const UI = G.ui, B = G.Bounty;
    const cs = ids.map((id) => { const L = B.BY[id], T = B.TIERS[L.tier]; return { r: 'common', cls: 'np-bty t' + L.tier, art: `<i class="np-pin"></i><span class="np-sheet">手配書</span><i class="np-pic">${N.icon(L.icon, 'm')}</i>`, kind: `<b>${T.name}</b>`, name: esc(L.text), desc: L.note ? esc(L.note) : '', foot: `<small>報酬</small><i class="nu-ei">${N.icon(T.icon, 'm')}</i><b>${T.pay}</b><span class="np-seal">受領</span>` }; });
    const s = UI.screen(N.page({ id: 'pick-bounty', title: '手配書', sub: want > 1 ? `<b>${want}</b>枚を選ぶ` : '', chips: N.chips(), veil: 'live', body: N.cards(cs, { go: '受ける', cls: 'np-post' }), foot: foot(ids.length, true) }), 'nu-scr live'); up(s);
    const go = s.querySelector('.nu-pickgo');
    const pk = N.picks(s, { want, take: (l) => { G.sfx.ui('select'); setTimeout(() => end(l.slice().sort((x, y) => x - y)), 420); }, onSel: () => { if (want > 1 && go) { go.style.left = 'calc(960 * var(--u))'; const c = go.querySelector('kbd'); if (c) c.style.display = 'none'; } } });
    // (as the tests and the bots choose: one after another, and the last of them takes)
    UI._buffApi = { pick: (i) => { if (i < 0 || i >= ids.length || pk.done()) return; if (!pk.sel().includes(i)) pk.press(i); if (pk.sel().length >= want) pk.take(pk.sel()); }, press: pk.press, sel: pk.sel, move: () => {}, confirm: () => {}, reroll: () => {} };
    UI._buffKeys = null; cards3(ids.length);
  };

  // ---------------- one for one of those held: a skill, an ultimate, a relic ----------------
  // o: { title, fresh: card, own: [card], lab (over the new one), go, acts: [button html], take(i) }
  function swapPage(o) {
    const first = Object.assign({}, o.fresh, { cls: (o.fresh.cls || '') + ' np-new' });
    const html = N.cards(o.own, { go: o.go || '入れ替える', cls: 'np-swap low' + (o.own.length > 3 ? ' four' : '') });
    const at = html.indexOf('>') + 1;
    const nw = N.card(first, 0).replace('<button', '<div').replace(/<\/button>$/, '</div>').replace(/<kbd.*?<\/kbd>/, '').replace(' tabindex="-1"', '');
    return N.page({ id: 'pick-swap', title: o.title, sub: o.sub || '', chips: N.chips(), veil: 'still', body: html.slice(0, at) + nw + `<i class="np-to"><svg viewBox="0 0 40 80"><path d="M8 8l24 32L8 72" fill="none" stroke="currentColor" stroke-width="5"/></svg></i>` + html.slice(at) + opsRow(o.acts), foot: foot(o.own.length, false) });
  }
  NP.swap = function (o) {
    const UI = G.ui, s = UI.screen(swapPage(o), 'nu-scr dim'); up(s);
    const pk = N.picks(s, { cards: [...s.querySelectorAll('.nu-card:not(.np-new)')], take: ([i]) => { G.sfx.ui('select'); setTimeout(() => o.take(i), 300); } });
    s._pick = pk; cards3(o.own.length);
    return { s, pk };
  };
  // a skill held, or coming: what the status sheet says of it, its numbers under its words
  const skillCard = function (sk, key, val) {
    const F = G.StatusUI.skillFacts(sk), d = sk.def, L = G.Elem && G.Elem.BY[G.Elem.tagOf(d)];
    const rows = [F.cd].concat(F.list).slice(0, 7).map((f) => N.kv(f.lab, `${f.txt}${f.unit ? `<small>${f.unit}</small>` : ''}`)).join('');
    const augs = F.augs.map(({ id, n }) => { const b = G.BUFF_BY_ID[id]; return N.cell({ r: b.rarity, icon: b.icon, size: 40, n: n > 1 ? '×' + n : '', tip: boonTip(b, n) }); }).join('');
    return { r: d.rarity, art: N.emblem(d.icon, { cls: 'nu-card-art', tone: toneOf(d.rarity) }), kind: `${key ? N.key(key, 'off') : ''}<b>${N.rarName(d.rarity)}</b>${d.ult ? '<span>アルティメット</span>' : ''}${L ? `<span class="nu-el"><i class="nu-ei">${N.icon(L.icon)}</i>${L.name}</span>` : ''}${G.Labels.html(d)}`, name: `${esc(d.name)}<small>${F.lv}</small>`, desc: `<span class="np-d">${F.desc}</span><span class="np-kv">${rows}</span>${augs ? `<span class="np-aug">${augs}</span>` : ''}`, foot: val || '', long: 2, cls: 'np-num' };
  };
  NP.skillSwap = function (o) {
    const P = G.player, ult = !!o.def.ult; let done = false;
    const keep = N.btn({ id: 'c-cancel', label: o.keepLabel || '入れ替えない', key: 'Esc' });
    const r = NP.swap({
      title: ult ? 'アルティメットを入れ替える' : 'スキルを入れ替える', sub: '',
      fresh: Object.assign(skillCard(o.nw, ''), { foot: ult ? '入手するアルティメット' : '入手するスキル' }),
      own: o.slots.map((i) => { const sk = P.skills[i], v = o.trade && G.Pawn ? G.Pawn.tradeText(sk) : ''; return skillCard(sk, G.input.tagName('skill' + (i + 1)), v ? `<span class="nu-gold">${N.bare(v)}</span>` : '手放すと戻らない'); }),
      acts: [o.keepSub ? `<span class="nu-l16">${o.keepSub}</span>` : '', keep],
      take: (k) => { if (done) return; done = true; o.pick(o.slots[k]); },
    });
    r.s.querySelector('#c-cancel').onclick = () => { if (done || r.pk.done()) return; done = true; G.sfx.ui('back'); o.keep(); };
  };
  // o: { owned: [boon], nw: boon, take(i), out: { label, sub, fn }, back: fn or none }
  NP.relicSwap = function (o) {
    let done = false; const once = (f) => () => { if (done || r.pk.done()) return; done = true; G.sfx.ui('click'); f(); };
    const card = (b) => Object.assign(NP.boonCard(b, 0), { foot: '' });
    const r = NP.swap({
      title: '遺物を入れ替える', sub: '遺物は3つまで', fresh: Object.assign(card(o.nw), { foot: '入手する遺物' }), own: o.owned.map(card),
      acts: [o.out.sub ? `<span class="nu-l16">${esc(o.out.sub)}</span>` : '', N.btn({ id: o.back ? 'np-out' : 'c-cancel', label: o.out.label, key: o.back ? '' : 'Esc' }), o.back ? N.btn({ id: 'c-cancel', label: '戻る', key: 'Esc' }) : ''],
      take: (i) => { if (done) return; done = true; o.take(i); },
    });
    r.s.querySelector('#c-cancel').onclick = once(o.back || o.out.fn);
    const x = r.s.querySelector('#np-out'); if (x) x.onclick = once(o.out.fn);
  };

  // ---------------- a few lines to choose from: ui.js UI.choice ----------------
  // (one press takes. The rows keep the names .choice, .disabled, .nope and #c-cancel: the rooms' own marks and the tests find them so)
  const pic = (v) => (/</.test(v || '') ? v : N.icon(v, 'l'));
  NP.askPage = (title, desc, l, o) => N.page({
    id: 'ask-' + String(title).replace(/<[^>]*>|[\d,.\s]+|[\p{Extended_Pictographic}\p{M}\p{Cf}]/gu, ''), chips: o.coins ? `<span class="nu-chip">${N.coin()}<b data-coins>${U.fmt(G.game.run ? G.game.run.coins : 0)}</b></span>` : '', veil: 'still',
    body: `<div class="nu-ask nu-in"><div class="nu-ttl">${N.bare(title)}</div>${desc ? `<div class="nu-say">${desc}</div>` : ''}<div class="nu-list nu-scroll choice-list">${l.map((x, i) => `<div class="nu-row can choice${x.disabled ? ' off disabled' : ''}" data-i="${i}" ${x.tip || ''}>${N.LAMP}<i class="ci">${pic(x.icon)}</i><span class="nu-row-w"><b>${esc(x.label)}</b>${x.sub ? `<span>${x.sub}</span>` : ''}</span>${x.aside ? `<button class="nu-btn choice-aside" data-i="${i}" title="${esc(x.aside.tip || '')}"${x.aside.hidden ? ' style="visibility:hidden"' : ''} tabindex="-1">${x.aside.icon}</button>` : ''}</div>`).join('')}</div>${o.cancel ? `<div class="nu-end">${N.btn({ id: 'c-cancel', label: o.off || 'キャンセル', key: 'Esc' })}</div>` : ''}</div>`,
  });
})();
