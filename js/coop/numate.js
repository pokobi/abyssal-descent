'use strict';
// The PC's looks of what one sees of the others in a shared game, made of the shared parts (js/nui.js, css/nui.css; what is only its own:
// css/nui_mate.css): a team-mate's equipment (their weapons with the sockets, the skills, the armour, the class: js/coop/inspect.js asks
// for it and opens it) and the scores between two bouts of a match (js/coop/versus.js). A phone draws those files' own screens.
(function () {
  const K = G.Coop, N = G.NUI, X = G.NuCodex && G.NuCodex.parts; if (!K || !N || !N.on || !X) return;
  const M = (K.NuMate = {});
  const esc = N.esc, U = G.U, rn = (r) => N.rarName(r), ED = (e) => (e ? G.Elem.BY[e] : null);
  const cell = (o) => `<span class="nu-cell ${N.r(o.r)}${o.no ? ' no' : ''}"><i class="nu-cell-i">${o.art ? o.art : o.icon ? N.icon(o.icon, o.how === undefined ? 'l' : o.how) : ''}</i></span>`;

  // ---------------- a team-mate's equipment ----------------
  // (a weapon's wear: the words of js/durability.js, a line under them)
  const wear = (w) => { const o = { id: w.def.id, dur: w.dur }; if (!G.Dur.wears(o)) return ''; const n = G.weapons.durInfo(o); return `<span class="nm-wear"${n.pct <= 20 ? ' data-low' : ''}>${n.text}</span>${N.bar(n.pct / 100)}`; };
  // (a piece of armour says its wear only once it has any, small and without a line: it is not what the piece is looked up for)
  const wearA = (it) => { const p = Math.ceil(G.Inv.durFrac(it) * 100 - 1e-6); return p >= 100 ? '' : `<span class="nm-wear sm"${p <= 20 ? ' data-low' : ''}>耐久 ${p}%</span>`; };
  const el = (e) => { const L = ED(e); return L ? `<span class="nm-el" style="color:${L.col}"><i>${N.icon(L.icon)}</i>${L.name}</span>` : ''; };
  const sock = (s, a, w) => { const q = a ? null : N.ownCore(w, s); return q ? `<span class="nm-s" ${N.tip(q.name, G.ATT_SLOTS[s].name, q.desc)}><span class="nu-cell nu-own" style="--ec:${q.col}"><i class="nu-cell-i">${q.html}</i></span></span>` : sockOf(s, a); };
  const sockOf = (s, a) => `<span class="nm-s" ${N.tip(a ? a.name : G.ATT_SLOTS[s].name, a ? G.ATT_SLOTS[s].name : '', a ? U.descHTML(a.desc || '') : '', a && a.rarity)}>${cell({ r: a ? a.rarity : 'common', icon: a ? a.icon : G.ATT_SLOTS[s].icon, how: a ? '' : 'l', no: !a })}</span>`;
  // (big: with two weapons or fewer each has the height of one and a half)
  function arm(w, melee, big) {
    const d = w.def, T = !melee && G.traitInfo ? G.traitInfo(d) : null, fx = melee && G.weapons.meleeFx ? G.weapons.meleeFx(d) : [], B = G.BodyView, u = N.u();
    const pic = B && B.ok && B.ok() ? B.gunHTML({ kind: melee ? 'melee' : 'gun', id: d.id, atts: melee ? undefined : w.atts, rar: d.rarity, view: 'side', w: 300 * u, h: (big ? 160 : 104) * u, ax: 0.5, ay: 0.5 }) + `<span class="nx-sil">${N.icon(d.icon || '⚔️')}</span>` : `<i>${N.icon(d.icon || '⚔️')}</i>`;
    const tip = N.tip(d.name, `${rn(d.rarity)}・${esc(d.cat || '')}`, [T && `<b>${esc(N.bare(T.name))}</b><br>${U.descHTML(T.desc)}`].concat(melee ? fx.map((f) => esc(N.bare(f))) : G.armPoints(d).map((p) => esc(p.t))).filter(Boolean).join('<br>') + (d.desc ? `<div style="margin-top:6px">${U.descHTML(d.desc)}</div>` : ''), d.rarity);
    return `<div class="nm-w ${N.r(d.rarity)}" ${tip}><span class="nm-pic">${pic}</span><span class="nm-wt"><b>${esc(d.name)}</b><small><em>${esc(rn(d.rarity))}</em>${esc(d.cat || '')}</small>${T ? `<span class="nm-tr">${esc(N.bare(T.name))}</span>` : fx.length && fx[0].includes('：') ? `<span class="nm-tr">${esc(N.bare(fx[0]).split('：')[0])}</span>` : ''}</span>
      <span class="nm-socks">${melee ? sock('core', w.core, w) : G.attSlots(w).map((s) => sock(s, G.ATT_BY_ID[w.atts[s]], w)).join('')}</span><span class="nm-wr">${el(melee ? w.core && w.core.mods && w.core.mods.el : G.Elem.wEl(w))}<span class="nm-dur">${wear(w)}</span></span></div>`;
  }
  function skill(s) {
    if (!s) return '';
    const d = s.def, lv = s.lv + 1;
    return `<div class="nm-k ${N.r(d.rarity)}${d.ult ? ' ult' : ''}" ${N.tip(d.name, `${rn(d.rarity)}・${d.ult ? 'アルティメット' : 'スキル'}`, U.descHTML(d.desc || ''), d.rarity)}>${cell({ r: d.rarity, icon: d.icon })}<b>${esc(d.name)}</b><small>${d.ult ? 'アルティメット' : `Lv${lv}${s.m ? ` <em class="nu-gold">+${s.m}</em>` : ''}`}</small></div>`;
  }
  // the armour: the pieces worn, then what they come to together (as js/forge.js's own panel adds them up: a broken piece gives nothing)
  function armour(pieces) {
    const eq = {}; G.ARMOR_SLOTS.forEach((S, i) => { if (pieces[i]) eq[S.id] = pieces[i]; });
    const rows = G.ARMOR_SLOTS.map((S, i) => {
      const it = pieces[i], d = it && G.ARMOR_BY_ID[it.id]; if (!d) return `<div class="nm-a none">${cell({ r: 'common', icon: S.icon, no: true })}<b>${S.name}</b><small>なし</small></div>`;
      const en = (it.ench || []).map((e) => esc(G.enchantText(e))).join('<br>'), main = it.main ? G.mainText(it) : '';
      return `<div class="nm-a ${N.r(d.rarity)}${it.broken ? ' brk' : ''}" ${N.tip(d.name, `${rn(d.rarity)}・${S.name}`, (main ? `<b>${esc(main)}</b><br>` : '') + (en || 'エンチャントなし'), d.rarity)}>${cell({ r: d.rarity, art: X.armArt(d) })}<b>${esc(d.name)}</b><small>${it.broken ? '<span class="nu-red">破損</span>' : main ? `<span class="nm-mn">${N.mainCut(it, 'nm-mv')}</span>` : esc(rn(d.rarity))}</small><span class="nm-ad">${it.broken ? '' : wearA(it)}</span></div>`;
    }).join('');
    const sum = new Map(); for (const S of G.ARMOR_SLOTS) { const it = eq[S.id]; if (!it || it.broken) continue; for (const e of it.ench || []) { const E = G.ENCHANT_BY_ID[e.id]; if (!E) continue; const k = E.id + (E.perEl ? ':' + (e.el || 'fire') : ''), s = sum.get(k) || { id: E.id, el: e.el, v: 0 }; s.v += e.v; sum.set(k, s); } }
    const cats = G.ENCHANT_CATS.map((C) => { const l = [...sum.values()].filter((s) => G.ENCHANT_BY_ID[s.id].cat === C.id).sort((a, b) => G.ENCHANTS.indexOf(G.ENCHANT_BY_ID[a.id]) - G.ENCHANTS.indexOf(G.ENCHANT_BY_ID[b.id])); return l.length ? `<div class="nm-c"><b>${esc(C.name)}</b><span>${l.map((s) => `<i>${esc(N.bare(G.enchantText({ id: s.id, el: s.el, v: Math.round(s.v * 10) / 10 })))}</i>`).join('')}</span></div>` : ''; }).join('');
    const sets = N.sets(eq);
    return { rows: `<div class="nm-as${sum.size > 14 ? ' tight' : ''}">${rows}</div>${cats ? `<h3>エンチャントの合計</h3>${cats}` : ''}`, sets: sets ? `<h3>セット効果</h3>${sets}` : '' };
  }
  function klass(cl, pk) {
    const C = G.Classes, got = (pk || []).map((id) => C.PERK[id]).filter((x) => x && x.cls === cl.id);
    return `<h3>クラス</h3>${C.pasOf(cl).map((p) => `<div class="nm-p" ${N.tip(p.name, `${cl.name}の固有効果`, p.rows.map((r) => `${esc(r[0])}　<b>${esc(r[1])}</b>`).join('<br>') + p.notes.map((n) => `<br>${esc(n)}`).join(''))}><i>${N.icon(p.icon, 'l')}</i><b>${esc(p.name)}</b><small>固有効果</small></div>`).join('')}${got.map((o) => `<div class="nm-p" ${N.tip(o.name, '秘伝', U.descHTML(o.desc))}><i>${N.icon(o.icon, 'l')}</i><b>${esc(o.name)}</b><small>秘伝</small></div>`).join('')}`;
  }
  const tabs = (id) => { const l = [...K.players.values()].filter((p) => p.id !== K.id); return l.map((p) => { const C = G.Classes.BY[p.cls]; return `<button class="nm-tab${p.id === id ? ' on' : ''}" data-mate="${p.id}" tabindex="-1" style="--pc:${K.colOf(p.id)}">${N.LAMP}<i>${C ? N.icon(C.icon, 'l') : ''}</i><b>${esc(p.name)}</b></button>`; }).join(''); };
  // (o: what the other page told, inspect.js IN.take; or say: a line in its place - asked for, not given)
  M.html = function (id, name, o, say, bad) {
    const cl = o && o.k ? G.Classes.of(o.k) : null, GM = G.game, hall = !(GM.run && !GM.run.lobby && GM.area > 0);
    const sk = o ? [o.s.find((s) => s && s.def.ult)].concat(o.s.filter((s) => s && !s.def.ult)).filter(Boolean) : [];
    // (three columns that hold the most there can be without a scroll: what the armour gives as a set stands under the class)
    const A = o ? armour(o.a) : null, big = o && o.w.length + (o.m ? 1 : 0) < 3, tight = o && sk.length + (o.pk || []).length > 4;
    const body = !o ? `<div class="nm-say${bad ? ' bad' : ''}">${say}</div>`
      : `<div class="nm-l${big ? ' big' : ''}"><h3>武器</h3>${o.w.map((w) => arm(w, false, big)).join('')}${o.m ? arm(o.m, true, big) : ''}${o.w.length || o.m ? '' : '<div class="nm-no">なし</div>'}</div><div class="nm-m${tight ? ' tight' : ''}"><h3>スキル</h3>${sk.map(skill).join('') || '<div class="nm-no">なし</div>'}${cl ? klass(cl, o.pk) : ''}${A.sets}</div><div class="nm-r nu-scroll"><h3>防具</h3>${A.rows}</div>`;
    return N.page({ id: 'mate', cls: 'nm', title: '仲間の装備', veil: 'still', chips: `${cl ? N.chip('クラス', esc(cl.name)) : ''}${hall ? '' : N.chip('エリア', GM.area)}`,
      body: `<div class="nm-tabs">${tabs(id)}</div>${body}<div class="nm-out">${N.btn({ id: 'insp-close', label: '閉じる', key: 'Esc' })}</div>` });
  };
  M.mount = (root) => { N.bake(root); X.shots(root); };

  // ---------------- between two bouts ----------------
  // o: { ttl (who won), row (how many in a row), next: [a, b] names, left (s), rows: [{ me, name, st: 'ok' | 'watch' | '', win, of, dmg, top }],
  // took (html of the last blows), ready: undefined | false | true, join, cpu, host }
  M.rest = (o) => N.page({ id: 'vsrest', cls: 'nm nv', title: '対戦', veil: 'still',
    body: `<div class="nv-win"><b>${o.ttl || '対戦の準備'}</b>${o.row > 1 ? `<span>${o.row}連勝</span>` : ''}</div>
      <div class="nv-next">${o.next ? `<span>次の対戦</span><b>${o.next[0]}</b><em>対</em><b>${o.next[1]}</b>` : ''}<span class="nv-t">開始まで <b id="vs-t">${o.left}秒</b></span></div>
      <table class="vs-tb nv-tb"><tr><th></th><th></th><th>勝ち</th><th>与ダメージ</th><th>最多与ダメージ</th></tr>${o.rows.map((r) => `<tr class="${r.me ? 'me' : ''}"><td>${r.name}</td><td>${r.st === 'ok' ? '<span class="nu-gold">準備完了</span>' : r.st === 'watch' ? '<span class="nv-w">観戦</span>' : ''}</td><td><b>${r.win}</b> / ${r.of}</td><td>${r.dmg}</td><td>${r.top}</td></tr>`).join('')}</table>
      ${o.took ? `<div class="nv-took"><h3>直前に受けた攻撃</h3>${o.took}</div>` : ''}
      <div class="nv-foot">${o.host ? N.btn({ id: 'vs-end', label: '対戦モードを終了する' }) : ''}${o.cpu ? N.btn({ id: 'vs-dev', label: 'ビルドを変える' }) : ''}</div>
      <div class="nv-out">${N.btn({ id: 'vs-bag', label: 'インベントリ', key: 'Tab' })}${o.join ? N.go({ id: 'vs-in', label: '参加する' }) : ''}${o.ready === undefined ? '' : N.go({ id: 'vs-ok', label: '準備完了', off: o.ready })}</div>` });

  // ---------------- the name and the health over each of the others in the world (their body: js/coop/body.js) ----------------
  // Their name in the letters of the other screens after a stroke of their colour, a thin line under it. Within NEAR metres they grow no
  // larger on the screen: one standing before you had its name across the whole of the view
  const NEAR = 6, FONT = "700 29px 'Saira Condensed','Zen Kaku Gothic New','Noto Sans JP',sans-serif", far = new THREE.Vector3();
  function name(B, nm, col) {
    const c = B.tag.material.map.image, x = c.getContext('2d'); x.clearRect(0, 0, c.width, c.height);
    x.font = FONT; x.textAlign = 'left'; x.textBaseline = 'middle'; x.lineJoin = 'round';
    const w = Math.min(226, x.measureText(nm).width), l = (c.width - w - 12) / 2; x.shadowColor = 'rgba(0,0,0,.9)'; x.shadowBlur = 5;
    x.fillStyle = col; x.fillRect(l, 11, 5, 27); x.lineWidth = 4; x.strokeStyle = 'rgba(8,7,6,.8)'; x.strokeText(nm, l + 12, 26, 226); x.shadowBlur = 0; x.fillStyle = '#f4efe4'; x.fillText(nm, l + 12, 26, 226);
    B.tag.material.map.needsUpdate = true;
  }
  const anim0 = K.animBody;
  if (anim0) K.animBody = function (B, rp, dt) {
    anim0.call(K, B, rp, dt); if (!B.tag || !B.hpFg) return;
    const nm = rp.name || (rp.id === K.id && K.name) || '', col = K.colOf(rp.id), key = nm + col; if (B._nk !== key) { B._nk = key; name(B, nm, col); if (document.fonts && document.fonts.load) document.fonts.load(FONT, nm).then(() => { if (B._nk === key) name(B, nm, col); }).catch(() => {}); }
    const k = Math.min(1, Math.max(0.15, far.copy(B.root.position).setY(B.root.position.y + 2).distanceTo(G.camera.position) / NEAR)), hk = Math.max(0.001, Math.min(1, rp.hp / (rp.maxHp || 1)));
    B.tag.scale.set(1.6 * k, 0.3 * k, 1); B.tag.position.y = 1.93 + 0.17 * k; B.badge.scale.set(1.6 * k, 0.3 * k, 1); B.badge.position.y = 1.93 + 0.45 * k;
    if (B.ab) { B.ab.scale.set(1.1 * k, 0.275 * k, 1); B.ab.position.y = 1.93 + 0.47 * k; } // (hall.js: aboard the lift)
    B.hpBg.scale.set(0.82 * k, 0.045 * k, 1); B.hpFg.scale.set(0.8 * k * hk, 0.026 * k, 1); B.hpFg.material.color.setHex(hk < 0.3 ? 0xf0505a : 0xf4efe4);
  };
})();
