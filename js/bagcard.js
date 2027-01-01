'use strict';
// The words and numbers on the left of the bag (PC): what the pointer is on, what was chosen, what is held. Only markup is made here, from
// values; where it goes, when it is changed and what its buttons do is js/invui.js. A design pixel is var(--u) (1920x1080 = 1px); the card's
// own box is 456 x 828 of them, or 456 x 412 beside something being searched (o.low). The looks are css/bag.css.
//   o = { low, acts: [[data-act, words] ...] | null, more: is there a menu }
(function () {
  const BC = (G.BagCard = {});
  const U = G.U, esc = (s) => U.esc(String(s == null ? '' : s));
  const q = (n) => `calc(${n} * var(--u))`;
  // (one design pixel in css pixels: written by the bag's layout, for the pictures that are drawn to a size)
  BC.u = 1;
  const RAR = ['common', 'uncommon', 'rare', 'epic', 'legendary', 'mythic'];
  BC.rar = (r) => 'ib-r-' + (RAR.includes(r) ? r : 'common');
  const rarName = (r) => (G.RARITY[r] || {}).name || '';
  const num = (v, dec) => { const a = Math.abs(v), d = dec === undefined ? (a >= 100 ? 0 : a >= 10 ? 1 : 2) : dec; return (+v.toFixed(d)).toString(); };

  // ---------------- drawings ----------------
  // the game's own drawings without their dark edge, each kept once as a symbol of the page: '' its colours, 'm' one colour (the text's),
  // 'l' lit from below, 'b' the same brighter
  const SYM = {}; let host = null, count = 0;
  const LIT = { l: ['#EFE9DC', '#D9D2C4', '#A89F90'], b: ['#FBF6EA', '#F7E7C4', '#EDB65E'] };
  function soft(h) {
    const n = parseInt(h, 16), c = [n >> 16, (n >> 8) & 255, n & 255].map((x) => x / 255), hi = Math.max(...c), lo = Math.min(...c), d = hi - lo, l = (hi + lo) / 2;
    const hue = !d ? 40 : hi === c[0] ? ((c[1] - c[2]) / d + 6) % 6 * 60 : hi === c[1] ? ((c[2] - c[0]) / d + 2) * 60 : ((c[0] - c[1]) / d + 4) * 60, s = d ? d / (1 - Math.abs(2 * l - 1)) : 0;
    return `hsl(${Math.round(hue)},${Math.round(Math.min(78, 4 + s * 92))}%,${Math.round(30 + 54 * Math.pow(Math.min(1, l), 0.9))}%)`;
  }
  function symbol(key, how) {
    const k0 = how + key; if (SYM[k0]) return SYM[k0];
    let s = G.Icons && G.Icons.svg(key); if (!s) return '';
    s = s.slice(s.indexOf('>') + 1, s.lastIndexOf('</svg>')).replace(/<g fill="#0b0806"[\s\S]*?<\/g>/, '');
    // ('w': in its own colours, but flat and light as the HUD's pictures are - the darkest paint still read on the dark)
    if (how === 'w') s = s.replace(/url\(#gxg([0-9a-fA-F]{6})\)/g, (m, h) => soft(h));
    else if (how) s = s.replace(/fill="url\(#gxg([0-9a-fA-F]{6})\)"/g, (m, h) => { const n = parseInt(h, 16), l = ((n >> 16) * 0.3 + ((n >> 8) & 255) * 0.59 + (n & 255) * 0.11) / 255; return `fill="${how === 'm' ? 'currentColor' : `url(#ibs-${how})`}" fill-opacity="${Math.min(1, 0.45 + 0.75 * l).toFixed(2)}"`; });
    if (!host) {
      host = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); host.setAttribute('aria-hidden', 'true'); host.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden';
      host.innerHTML = '<defs>' + Object.keys(LIT).map((n) => `<linearGradient id="ibs-${n}" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="512"><stop offset="0" stop-color="${LIT[n][0]}"/><stop offset=".6" stop-color="${LIT[n][1]}"/><stop offset="1" stop-color="${LIT[n][2]}"/></linearGradient>`).join('') + '</defs>';
      document.body.appendChild(host);
    }
    const y = document.createElementNS('http://www.w3.org/2000/svg', 'symbol'); y.id = 'ibs' + (++count); y.setAttribute('viewBox', '-20 -20 552 552'); y.innerHTML = s; host.appendChild(y);
    return (SYM[k0] = y.id);
  }
  // an icon's character, its emoji or its key -> the drawing
  BC.icon = function (v, how) {
    const I = G.Icons; if (!I || !v) return '';
    const s = String(v).replace(/\uFE0F/g, ''), key = I.has(s) ? s : I.keyOf(s), id = key && symbol(key, how || '');
    return id ? `<svg class="ib-sv" viewBox="0 0 100 100" aria-hidden="true"><use href="#${id}" width="100" height="100"/></svg>` : `<span class="ib-emo">${esc(v)}</span>`;
  };
  const sv = (d) => `<svg class="ib-sv" viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
  const SV = (BC.SV = {
    lock: sv('<path d="M7.5 10.5V7.6a4.5 4.5 0 0 1 9 0v2.9" fill="none" stroke="currentColor" stroke-width="2.3"/><rect x="4.6" y="10.2" width="14.8" height="11" rx="1.2" fill="currentColor"/><path d="M12 14.2v3.4" stroke="#140f09" stroke-width="2"/>'),
    unlock: sv('<path d="M7.5 10.5V7.6a4.5 4.5 0 0 1 8.7-1.6" fill="none" stroke="currentColor" stroke-width="2.3"/><rect x="4.6" y="10.2" width="14.8" height="11" rx="1.2" fill="none" stroke="currentColor" stroke-width="2"/>'),
    plus: sv('<path d="M10.5 5h3v5.5H19v3h-5.5V19h-3v-5.5H5v-3h5.5z" fill="currentColor"/>'),
    no: sv('<circle cx="12" cy="12" r="8.6" fill="none" stroke="currentColor" stroke-width="2.8"/><path d="M6.2 17.8L17.8 6.2" stroke="currentColor" stroke-width="2.8"/>'),
    sort: sv('<g fill="currentColor"><path d="M3 4h11v3.2H3zM3 10.4h8v3.2H3zM3 16.8h5v3.2H3z"/><path d="M16 3.5v13.5h-3l4.500 4.500 4.500-4.500h-3V3.500z"/></g>'),
    dots: sv('<path d="M4 10.5h3v3H4zM10.5 10.5h3v3h-3zM17 10.5h3v3h-3z" fill="currentColor"/>'),
    star: sv('<path d="M12 2.6l2.9 6 6.5.9-4.7 4.6 1.1 6.5L12 17.5l-5.8 3.1 1.1-6.5L2.6 9.5l6.5-.9z" fill="currentColor"/>'),
    shield: sv('<path d="M12 2l8.5 3v6.500c0 5-3.500 8.700-8.500 10.700-5-2-8.500-5.700-8.500-10.700V5z" fill="currentColor"/>'),
    grip: sv([7, 12, 17].map((y) => `<path d="M7 ${y - 1}h3v2h-3zM14 ${y - 1}h3v2h-3z" fill="currentColor"/>`).join('')),
    to: sv('<path d="M4 12h14M13 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="2.2"/>'),
  });
  const key = (BC.key = (t, cls) => `<kbd class="ib-key${cls ? ' ' + cls : ''}">${esc(t)}</kbd>`);

  // ---------------- the parts ----------------
  // (dy: how far down it goes with the room there is, --air 0..1: invui.js drawLeft)
  const down = (y, dy) => (dy ? `calc((${y} + ${dy} * var(--air, 0)) * var(--u))` : q(y));
  const at = (y, h, cls, st, dy) => `<div class="ib-a${cls ? ' ' + cls : ''}" style="top:${down(y, dy)}${st ? ';' + st : ''}">${h}</div>`;
  // (a name too long for the big type beside what stands at its right is set smaller)
  const ems = (t) => { let e = 0; for (const c of String(t)) e += c.charCodeAt(0) > 0xff ? 1.02 : 0.6; return e; };
  function title(nm, right, o, plain) {
    const big = !o.low && ems(nm) * 30 <= 440 - ems(plain === undefined ? right : plain) * 16;
    // (beside something being searched the rarity stands there too: the two together may be more than the card is wide)
    const px = (n, m) => Math.max(m, n * BC.u), sm = o.low && ems(nm) * px(22, 15) * 1.04 + ems(String(right).replace(/<svg[\s\S]*?<\/svg>/g, '\u3000').replace(/<[^>]+>/g, '')) * px(16, 12) > 440 * BC.u;
    return `<div class="ib-ttl"><b class="ivc-nm ${big ? 'ib-m30' : 'ib-m22'}${sm ? ' sm' : ''}">${esc(nm)}</b><span class="ib-l16">${right}</span></div>`;
  }
  const kind = (r, t, o) => (o.low && r ? `<span class="ib-rt ${BC.rar(r)}">${rarName(r)}</span>　${esc(t)}` : esc(t));
  const band = (r, art, cls, pre) => `<div class="ib-band ${BC.rar(r)}${cls ? ' ' + cls : ''}"><i class="ib-bl"></i><i class="ib-bf"></i><div class="ib-art">${art}</div><span class="ib-rn">${pre || ''}${rarName(r)}</span></div>`;
  const big = (v, how) => `<i class="ib-big">${BC.icon(v, how)}</i>`;
  const gunPic = (o, icon) => { const B = G.BodyView; return (B && B.ok() && B.gunHTML(Object.assign({ view: 'big', w: 456 * BC.u, h: 242 * BC.u, ax: 0, ay: 1 }, o))) || big(icon); };
  // (BC.less: more said than there is room for even set close - the picture lower, a line fewer: all of it moved up. invui.js drawLeft)
  BC.less = false;
  // The places as close as they may stand; what room is left goes between the four parts - the figure, the bars, the rest of its numbers, its
  // effect - (d: the bars' and the flow's way down with it)
  const L = (o) => (BC.less ? (o.low ? { main: 32, bar: [80, 116, 152], flow: 186, fh: 182, btn: 382, d: [12, 18, 24, 46] } : { main: 262, bar: [350, 396, 442], flow: 498, fh: 284, btn: 788, d: [10, 16, 22, 38] }) : o.low ? { main: 36, bar: [88, 128, 168], flow: 208, fh: 158, btn: 382, d: [8, 12, 16, 32] } : { main: 316, bar: [402, 446, 490], flow: 546, fh: 236, btn: 788, d: [12, 19, 26, 42] });
  const main = (o, n, lab, d, note) => at(L(o).main, `<b class="ib-n60">${n}</b><div class="ib-md"><div>${d || ''}</div><div class="ib-t15">${lab}</div></div><span class="ib-l16 ib-note">${note || ''}</span>`, 'ib-main');
  // a difference: amber where it is for the better, the arrow by whether the number went up; from: written as + / − of the thing's own number
  const em = (t, up, good) => `<em class="${good ? 'up' : 'dn'}"><u class="ib-tri${up ? '' : ' d'}"></u>${t}</em>`;
  const own = (f) => (f.diff ? `<em class="${f.good ? '' : 'dn'}">${f.diff}</em>` : '');
  const val = (f) => (f.v == null ? null : f.v * (f.mul || 1));
  // f against the same number of another thing: { t, up, good, rel } or null where they say the same
  function versus(f, g) {
    const a = val(f), b = g && val(g); if (a == null || b == null) return null;
    const d = a - b, t = num(Math.abs(d), f.dec !== undefined ? f.dec : Math.max(Math.abs(a), Math.abs(b)) >= 100 ? 0 : Math.abs(d) >= 10 ? 0 : 1);
    if (!+t) return null;
    return { t, up: d > 0, good: f.lower ? d < 0 : d > 0, rel: Math.abs(d) / Math.max(Math.abs(a), Math.abs(b), 1e-6) };
  }
  const txt = (f) => `${f.txt}${f.unit ? `<small>${f.unit}</small>` : ''}`;
  // a bar: its whole length is a quarter more than the greatest of the two and a middling weapon's
  const REF = { dmg: 28, rpm: 640, range: 75, speed: 40, swing: 0.35, reach: 2.4 };
  function bar(y, f, g, cmp, melee, dy) {
    const v = val(f), w = cmp ? (g ? val(g) : v) : f.own * (f.mul || 1), top = 1.25 * Math.max(v, w, melee && f.k === 'dmg' ? 30 : REF[f.k] || 0) || 1, a = v / top * 100, b = w / top * 100, lo = Math.min(a, b), hi = Math.max(a, b);
    const d = cmp ? versus(f, g) : null;
    return at(y, `<span class="ib-l16">${f.lab}</span><b class="ib-n20">${txt(f)}</b><span class="ib-n20 ib-d">${cmp ? (d ? em(d.t, d.up, d.good) : '') : own(f)}</span><p><s style="width:${lo.toFixed(1)}%"></s>${hi - lo > 0.4 ? `<s class="${a > b && !f.lower ? 'a' : 'm'}" style="left:${lo.toFixed(1)}%;width:${(hi - lo).toFixed(1)}%"></s>` : ''}</p>`, 'ib-bar', '', dy);
  }
  const row = (lab, v, d) => `<div class="ib-kv"><span class="ib-l16">${lab}</span><b class="ib-n20">${v}</b><span class="ib-n20 ib-d">${d || ''}</span></div>`;
  const small = (l) => (l.length ? `<div class="ib-sm">${l.map((x) => `<span>${x}</span>`).join('')}</div>` : '');
  const line = (icon, h, cls) => `<div class="ib-ln${cls ? ' ' + cls : ''}">${icon ? `<i>${icon}</i>` : ''}<span>${h}</span></div>`;
  const grp = (h, cls) => (h ? `<div class="ib-grp${cls ? ' g-' + cls : ''}">${h}</div>` : '');
  const flow = (o, h, y, hh, dy) => { const p = L(o), own = y === undefined, g = own ? p.d[3] : dy || 0; return `<div class="ib-flow" style="top:${down(own ? p.flow : y, g)};height:${down(hh === undefined ? p.fh : hh, -g)}">${h}</div>`; };
  function btns(o) {
    if (!o.acts || !(o.acts.length || o.more)) return '';
    return `<div class="ivc-act ib-acts" style="top:${q(L(o).btn)}">${o.acts.map(([k, t], i) => `<button data-act="${k}" class="${i ? '' : 'main'}">${esc(t)}</button>`).join('')}${o.more ? `<button data-act="more" class="dots" aria-label="メニュー">${SV.dots}</button>` : ''}</div>`;
  }
  BC.btns = btns;
  const elLine = (el) => (el ? line(BC.icon(el.icon), `${el.name}属性${el.dmg ? `　ダメージ+${Math.round(el.dmg * 100)}%` : ''}`) : '');
  const coin = () => BC.icon('🪙');
  const price = (it) => row('売値', `<i class="ib-coin">${coin()}</i>${U.fmt(G.Inv.value(it))}`).replace('ib-kv', 'ib-kv nod');

  // ---------------- a weapon ----------------
  // facts: the list; three of them are bars; what is left goes in rows - the ones that differ first - and the rest on one small line
  function numbers(o, F, G0, bars, cmp, extra, texts) {
    const by = (l, k) => l && l.find((f) => f.k === k), left = F.list.filter((f) => !bars.includes(f.k)), max = (o.low ? (BC.less ? 0 : 2) : 4) - (texts && !o.low ? 2 : 0);
    const rel = (f) => (cmp ? (versus(f, by(G0 && G0.list, f.k)) || { rel: -1 }).rel : f.diff ? 1 : 0), d = (f) => (cmp ? ((x) => (x ? em(x.t, x.up, x.good) : ''))(versus(f, by(G0 && G0.list, f.k))) : own(f));
    const order = left.map((f, i) => ({ f, i, r: rel(f) })).sort((a, b) => b.r - a.r || a.i - b.i).map((x) => x.f), slim = BC.less && o.low, wear = o.wear == null || slim ? '' : row('耐久', Math.round(o.wear * 100) + '<small>%</small>');
    const n = Math.max(0, max - (wear ? 1 : 0));
    return bars.map((k, i) => { const f = by(F.list, k); return f ? bar(L(o).bar[i], f, by(G0 && G0.list, k), cmp, F.fx, L(o).d[i]) : ''; }).join('')
      + flow(o, wear + order.slice(0, n).map((f) => row(f.lab, txt(f), d(f))).join('') + small(order.slice(n).map((f) => `${f.lab} <b>${f.txt}${f.unit}</b>${d(f)}`).concat(extra, slim && o.wear != null ? `耐久 <b>${Math.round(o.wear * 100)}%</b>` : [])) + (texts || ''));
  }
  const note = (o, w) => (o.vs ? `${key(o.vsKey || '')}<span class="ib-cut">${esc(o.vs.def.name)}</span> との差` : o.held !== undefined ? (o.now ? '手に持っている' : key(o.heldKey || '')) : o.free ? `${key(o.free)}空き` : '');
  const dpsD = (o, a, b) => { const d = o.vs ? versus({ v: a, dec: 0 }, { v: b }) : null; return d ? em(d.t, d.up, d.good) : ''; };
  // what is fitted to a gun that is not in hand (in hand the weapon's own places show it): each says what it does under the pointer
  function strip(w) {
    const l = Object.keys(G.ATT_SLOTS).map((s) => w.atts && w.atts[s] && G.ATT_BY_ID[w.atts[s]]).filter(Boolean); if (!l.length) return '';
    return `<div class="ib-strip${l.length > 3 ? ' lo' : ''}">${l.map((a) => `<div class="ib-at ib-it ${BC.rar(a.rarity)}" ${G.ui.tipAttr(a)}>${BC.icon(a.icon)}</div>`).join('')}</div>`;
  }
  BC.gun = function (w, o) {
    const SU = G.StatusUI, d = w.def, F = SU.gunFacts(w), V = o.vs ? SU.gunFacts(o.vs) : null, st = o.held === undefined ? strip(w) : '';
    const LB = G.Labels.html(d), T = (LB ? line('', LB, 'lbs') : '') + (F.trait ? line(BC.icon(F.trait.icon), `<b>${esc(F.trait.name)}</b>　${esc(F.trait.desc)}`) : '') + F.more.map((p) => line(BC.icon(p.i), esc(p.t))).join('') + elLine(F.el) + (F.gl ? line(F.gl.n ? BC.icon(F.gl.icon) : '', F.gl.n ? `${esc(F.gl.name)} ×${F.gl.n === Infinity ? '∞' : F.gl.n}` : '投擲物なし', F.gl.n ? '' : 'no') : '');
    return title(d.name, kind(d.rarity, d.cat || '', o), o, d.cat || '') + (o.low ? '' : band(d.rarity, gunPic({ kind: 'gun', id: d.id, atts: w.atts, rar: d.rarity }, d.icon), 'gun'))
      + main(o, Math.round(F.dps), 'DPS', dpsD(o, F.dps, V && V.dps), note(o, w))
      + numbers(o, F, V, ['dmg', 'rpm', d.proj ? 'speed' : 'range'], !!o.vs, [F.falloff ? '距離減衰あり' : '距離減衰なし'], T || st ? `<div class="ib-fx${/ lo"/.test(st) ? ' lo' : ''}"><div class="ib-fxt">${T}</div>${st}</div>` : '')
      + btns(o);
  };
  BC.melee = function (m, o) {
    const SU = G.StatusUI, d = m.def, F = SU.meleeFacts(m), V = o.vs ? SU.meleeFacts(o.vs) : null;
    // (its element has a line of its own already)
    const own = d.el && G.Elem.BY[d.el] ? `${G.Elem.BY[d.el].icon} ${G.Elem.BY[d.el].name}属性` : null;
    const T = elLine(F.el) + F.fx.filter((x) => !F.el || x !== own).map((x) => line('', esc(String(x).replace(/^✦\s*/, '')))).join('') + (F.desc ? line('', esc(F.desc), 'ash ib-say') : ''); // (ib-say: what goes first where there is no room)
    return title(d.name, kind(d.rarity, d.cat || '', o), o, d.cat || '') + (o.low ? '' : band(d.rarity, gunPic({ kind: 'melee', id: d.id, atts: m.atts || null, rar: d.rarity }, d.icon), 'gun'))
      + main(o, Math.round(F.dps), 'DPS', dpsD(o, F.dps, V && V.dps), note(o, m)) + numbers(o, F, V, ['dmg', 'swing', 'reach'], !!o.vs, [], T ? `<div class="ib-fx"><div class="ib-fxt">${T}</div></div>` : '') + btns(o);
  };

  // ---------------- a piece of armour (worn: what is on that part now, null = bare; the same piece when it is the one worn) ----------------
  BC.armor = function (it, worn, o) {
    const IV = G.Inv, d = IV.def(it), S = G.ARMOR_SLOT_BY_ID[d.slot], M = G.ARMOR_MAT_BY_ID[d.mat], cmp = worn && worn !== it ? worn : null, wd = cmp && IV.def(cmp), f = IV.durFrac(it), k = `${S.name}・${M.name}`;
    const df = cmp ? versus({ v: d.def, dec: 0 }, { v: wd.def }) : null, wt = cmp ? versus({ v: d.weight || 0, lower: true }, { v: wd.weight || 0 }) : null, more = cmp ? IV.diffText(it, cmp) : '';
    const star = (id) => (IV.starred(id) ? `<i class="ib-star">${SV.star}</i>` : '');
    const y = L(o).main + (o.low ? 50 : 70), low = f <= 0.2 ? ' lo' : '', rec = o.rec ? `<span class="iv-recl"><i class="ib-star">${SV.star}</i> おすすめ</span>　` : '';
    return title(d.name, (o.low ? rec : '') + kind(d.rarity, k, o), o, k) + (o.low ? '' : band(d.rarity, big(d.icon), '', rec))
      + main(o, d.def, '防御力' + star('def'), df ? em(df.t, df.up, df.good) : '', worn === it ? '装備中' : cmp ? `<span class="ib-cut">${esc(wd.name)}</span> との差` : `${S.name}は空き`)
      + flow(o, (it.broken ? grp(line('', '破損：修理するまで防御力・メイン・エンチャントなし', 'no')) : '')
        + grp(G.NUI.main(it, it.main ? star(it.main.id) : '') + (it.ench || []).map((e) => line('<u></u>', G.enchantText(e) + star(e.id), G.NUI.wide(G.enchantText(e)) > 11 ? 'en ln' : 'en')).join('') + (it.rr ? line('', `リロール ${it.rr}回`, 'ash') : ''), 'en')
        + (G.ArmorSet ? grp(G.NUI.setOf(G.player.equip, it, BC.less ? 'less' : ''), 'set') : '') + '<div class="g-end">' + grp((more ? `<div class="ib-kv w"><span class="ib-l16">差</span><b class="ib-t16">${esc(more).split('、').map((x, i, l) => `<span class="nu-nb">${x.replace(/([+-][\d.]+%?)/g, (m) => `<em class="${m[0] === '+' ? '' : 'dn'}">${m}</em>`)}${i < l.length - 1 ? '、' : ''}</span>`).join('')}</b></div>` : ''), 'df')
        + grp(row('重さ', (wt ? em(wt.t, wt.up, wt.good) : '') + (d.weight || '—')).replace('ib-kv', 'ib-kv nod') + `<div class="ib-kv nod"><span class="ib-l16">耐久</span><b class="ib-t16 ib-dur${low}">${Math.ceil(IV.durOf(it))} / ${IV.durMax(it)}${f < 0.995 ? `<em>${Math.round(f * 100)}%</em>` : ''}</b></div>` + (o.locked ? line(SV.lock, '自動で替えない', 'ash') : ''), 'wd') + '</div>', y, L(o).btn - (o.low ? (btns(o) ? 4 : -10) : 10) - y, o.low ? 18 : 24)
      + btns(o);
  };

  // ---------------- a part, something used up, a valuable, a tool ----------------
  // the weapons a part goes on: what is in its place now, and the DPS it would come to
  function fits(a, arms) {
    const l = arms.filter((x) => G.attOk(a, x.w)); if (!l.length) return line('', '装着できる武器なし', 'ash');
    return `<div class="ib-l16 ib-sub">装着できる武器</div>` + l.map(({ w, k, melee }) => {
      const W = G.weapons, has = w.atts[a.slot] && G.ATT_BY_ID[w.atts[a.slot]], t = Object.assign({}, w, { atts: Object.assign({}, w.atts, { [a.slot]: a.id }), _sc: null }), dps = (x) => (melee ? W.meleeDps(x) : W.gunDps(x)), n = dps(t), d = versus({ v: n, dec: 0 }, { v: dps(w) });
      return `<div class="ib-fit">${key(k)}<div><b class="ib-t16">${esc(w.def.name)}</b><span class="ib-l16">${has ? (has.id === a.id ? '装着中' : `${esc(has.name)}と入れ替え`) : '空き'}</span></div><b class="ib-n30">${Math.round(n)}</b><small class="ib-t15">DPS</small><span class="ib-n20 ib-d">${d ? em(d.t, d.up, d.good) : ''}</span></div>`;
    }).join('');
  }
  // o.kind: the words at the name's right; o.arms: [{ w, k: key, melee }]
  BC.thing = function (it, o) {
    const IV = G.Inv, d = IV.def(it), val0 = it.type === 'valuable', tg = G.Elem.itemTag(it), E = tg && G.Elem.BY[tg], n = it.n > 1 ? `　×${it.n}` : '';
    const y = o.low ? 40 : val0 ? 416 : 328;
    const el = E && !(BC.less && it.type === 'att'); // (short of room: a core's own words name its element already)
    return title(d.name, kind(d.rarity, o.kind + n, o), o, o.kind + n) + (o.low ? '' : band(d.rarity, big(d.icon)))
      + (val0 && !o.low ? main(o, U.fmt(IV.value(it)), '売値', `<i class="ib-coin">${coin()}</i>`, '') : '')
      + flow(o, (it.type === 'att' ? G.NUI.onlyLine(d) : '') + (G.Labels.html(d) ? line('', G.Labels.html(d), 'lbs') : '') + (d.desc ? `<div class="ib-desc">${esc(U.hpText(d.desc))}</div>` : '') + (el ? line(BC.icon(E.icon), `${E.name}属性`) : '') + (it.type === 'att' && o.arms ? fits(d, o.arms) : '') + (val0 && !o.low ? '' : price(it)), y, L(o).btn - 10 - y) + btns(o);
  };
  BC.kit = function (o) {
    const K = G.Medkit, n = K.count(), y = o.low ? 40 : 328;
    return title(K.NAME, kind('common', `回復　×${n}`, o), o, `回復　×${n}`) + (o.low ? '' : band('common', big(K.icon()))) + flow(o, `<div class="ib-desc">${esc(K.desc())}</div>`, y, L(o).btn - 10 - y);
  };
  // a place for a part: the part in it, or why there is none - and what is carried that would go in
  // S: its slot; why: the words; list: the parts [{ name, icon, rarity }]
  BC.empty = function (S, why, list, o) {
    return title(S.name, esc(why), o, why) + flow(o, (list.length ? '<div class="ib-l16 ib-sub">装着できるアタッチメント</div>' : '') + list.map((a) => line(BC.icon(a.icon), `<b class="ib-rt ${BC.rar(a.rarity)}">${esc(a.name)}</b>`)).join(''), 44, 320);
  };

  // ---------------- skills ----------------
  const wayT = (w) => (w ? line('', `${esc(w[0])}${esc(w[1])}`, 'ash') : '');
  // (a skill's rows come as they are on the status sheet: the unit made small, the difference out of its brackets)
  const skRows = (h) => h.replace(/(<b class="sv[^"]*">[^<]*?[\d∞])([^\d<.]+)<\/b>/g, '$1<small>$2</small></b>').replace(/(<span class="sd[^"]*">)\(([\s\S]*?)\)<\/span>/g, '$1$2</span>');
  const cdRow = (f) => `<span><label>${f.lab}</label><b class="sv">${f.txt}${f.unit ? `<small>${f.unit}</small>` : ''}</b>${f.diff ? `<span class="sd ${f.good ? 'up' : 'dn'}">${f.diff}</span>` : ''}</span>`;
  const skIcon = (sk) => BC.icon(sk.def.icon, 'b');
  BC.skill = function (sk, o) {
    if (!sk) return title('空き', 'スキル', o);
    const F = G.StatusUI.skillFacts(sk), d = sk.def, E = G.Elem.BY[G.Elem.tagOf(d)], y = o.low ? 40 : 332;
    const right = `${F.left ? `<b>${F.left}</b>　` : ''}${d.ult ? 'アルティメット　' : ''}<span class="ib-lv">${F.lv}</span>`;
    return title(d.name, (o.low ? `<span class="ib-rt ${BC.rar(d.rarity)}">${rarName(d.rarity)}</span>　` : '') + right, o, (d.ult ? 'アルティメット　' : '') + (F.left ? F.left + '　' : '') + 'Lv10') + (o.low ? '' : band(d.rarity, `<i class="ib-big sk">${skIcon(sk)}</i>`))
      + flow(o, `${G.Labels.html(d) ? line('', G.Labels.html(d), 'lbs') : ''}<div class="ib-desc">${F.desc}</div>${o.no ? line('', o.no, 'no') : ''}${E ? line(BC.icon(E.icon), `${E.name}属性`) : ''}${wayT(F.way)}<div class="ib-rows">${cdRow(F.cd)}${skRows(F.rows)}</div>${F.augs.length ? `<div class="ib-strip lo l">${F.augs.map(({ id, n }) => { const b = G.BUFF_BY_ID[id]; return `<div class="ib-at ib-it ${BC.rar(b.rarity)}" ${G.ui.tipAttr(b)}>${BC.icon(b.icon)}${n > 1 ? `<b class="iv-n">${n}</b>` : ''}</div>`; }).join('')}</div>` : ''}`, y, (o.acts ? L(o).btn - 8 : o.low ? 404 : 820) - y) + btns(o);
  };
  BC.pile = function (o) {
    const F = G.StatusUI.pileFacts(), y = o.low ? 40 : 332;
    return title('パイルドライバー', `${F.left ? `<b>${F.left}</b>　` : ''}Lv${F.lv}`, o, 'Lv10　10秒') + (o.low ? '' : band('common', `<i class="ib-big sk">${BC.icon('🔨', 'b')}</i>`))
      + flow(o, `<div class="ib-desc">${F.desc}</div>${F.fx.map((x) => line('', x, 'ash')).join('')}<div class="ib-rows">${cdRow(F.cd)}${F.list.map(cdRow).join('')}</div>`, y, (o.low ? 404 : 820) - y);
  };
  // two skills changing keys: the one held, and under it the one that would come back in its place (none yet: null)
  function half(y, sk, a, b, o) {
    const F = sk && G.StatusUI.skillFacts(sk), h = o.low;
    return `<div class="ib-half" style="top:${q(y)}"><div class="ib-ttl"><b class="ivc-nm ${h ? 'ib-m22' : 'ib-m30'}">${sk ? esc(sk.def.name) : '空き'}</b><span class="ib-ft">${key(a, 'off')}${b ? `<i>${SV.to}</i>${key(b, 'on')}` : ''}</span></div>${sk && !h ? band(sk.def.rarity, `<i class="ib-big sk">${skIcon(sk)}</i>`, 'half') : ''}${sk ? `<div class="ib-two" style="top:${q(h ? 40 : 244)}">${cdRow(F.cd)}${skRows(F.rows)}</div>` : ''}</div>`;
  }
  BC.pair = (P, i, j, o) => { const K = (n) => G.input.tagName ? G.input.tagName('skill' + (n + 1)) : G.input.skillKey(n); return half(0, P.skills[i], K(i), j == null ? '' : K(j), o) + (j == null ? '' : half(o.low ? 206 : 488, P.skills[j], K(j), K(i), o)); };

  // a question before something is sold (invui.js askOf): its words, then each answer with what it brings, then no
  BC.ask = (A) => `<div class="ib-ttl"><b class="ivc-nm ib-m22">${A.t}</b></div><div class="ib-ask">${A.h}<div class="ib-ans">${A.go.map(([w, v, , sub], i) => `<button data-pw="a:${i}" class="${i ? '' : 'main'}"><span>${w}${sub ? `<small>${sub}</small>` : ''}</span><b><i class="ib-coin">${coin()}</i>${U.fmt(v)}</b></button>`).join('')}<button data-pw="no" class="no">キャンセル</button></div></div>`;

  // ---------------- lists and the rest ----------------
  BC.html = (h) => `<div class="ib-html">${h}</div>`;
  BC.merc = () => BC.html(G.Rooms2.mercTip());
  BC.noPick = function (list, o) {
    const rows = list.map(([t, id]) => { const d = G.Inv.def({ type: t, id }); return `<div class="iv-npr ${BC.rar(d.rarity)}"><span class="iv-npi">${BC.icon(d.icon)}</span><b>${esc(d.name)}</b>${o.view ? '' : `<button data-npx="${esc(t + ':' + id)}">外す</button>`}</div>`; }).join('');
    return title('拾わないアイテム', String(list.length), o) + `<div class="iv-npl" style="top:${q(44)};max-height:${q(o.low ? 360 : 776)}">${rows}</div>`;
  };
  BC.ops = (l, o) => title('操作一覧', '', o) + `<div class="ib-ops" style="top:${q(52)}">${l.map(([k, t]) => `<div><b>${esc(k)}</b><span>${esc(t)}</span></div>`).join('')}</div>`;
})();
