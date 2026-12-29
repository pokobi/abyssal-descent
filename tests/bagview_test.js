'use strict';
// The bag of a PC (js/invui.js from pcLayout on, js/bagcard.js, css/bag.css): how it stands, and everything that can be done in it.
//  fit   every class, seven sizes of window, the longest names there are: no word over another or cut, no box over another or out of the window;
//        and every weapon, armour, attachment, item, valuable and skill chosen in turn: all its words in their place
//  a b c every operation of the screen with the browser's own mouse and keys, one after another on the same belongings:
//        a the tabs, the bag itself, the skills, the lock and the stars   b armour, weapons, attachments, kits   c a box or a body searched
//  d     the wear of the weapons (js/durability.js; left out where there is none): its line, the mark, the repair kit on a weapon
//  e     without the body (G.BodyView gone): the screen opens and works all the same
// Lines: "ok   what" / "FAIL what". Run alone, muted: node tests/bagview_test.js [parts, as abc or fit]     (all of it: about five minutes)
const path = require('path');
const { serve, launch, sleep } = require('./coop/cdp');
const ROOT = path.resolve(__dirname, '..'), PORT = +process.env.COOP_PORT || 9958, ARG = process.argv[2] || 'fit,abcde', FIT = /fit/.test(ARG), PART = ARG.replace(/fit,?/, '');
const SIZES = [[1280, 720], [1366, 768], [1600, 900], [1920, 1080], [1920, 1200], [2560, 1080], [2560, 1440]];
const SEED = "(() => { let s = 12345; window.__seed = (n) => { s = n || 12345; }; Math.random = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; })();";
const HELP = `(() => { const P = G.player, IV = G.Inv, GM = G.game;
  const R0 = window.__q = {};
  R0.name = (l, n) => l.find((o) => o.name === n);
  R0.clean = () => { for (const k in P.equip) P.equip[k] = null; P.armLock = {}; P.bag.items = []; for (const k in P.spec) P.spec[k].items = []; IV.ground.length = 0; IV.changed(P.bag); return 1; };
  R0.put = (c, type, id, x, y, n, ex) => { const it = type === 'armor' && !(ex && ex.ench) ? Object.assign(IV.makeArmor(id), ex || {}) : IV.make(type, id, n || 1, Object.assign({}, ex || {})); it.x = x; it.y = y; if (ex && ex.w && IV.size(it)[0] !== ex.w) it.rot = true; c.items.push(it); return it; };
  R0.open = (c, src) => { if (G.InvUI.isOpen()) G.InvUI.close(); G.ui.clearScreen(); GM.state = 'playing'; if (R0.hp) P.hp = R0.hp; P.os = 0; if (P.skills[2]) P.skills[2].cd = R0.cd || 0; G.InvUI.open(c || null, c ? (src || { pos: P.pos.clone() }) : null); return 1; };
  R0.mid = (s, fx, fy) => { const e = typeof s === 'string' ? document.querySelector(s) : s; if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.left + r.width * (fx === undefined ? .5 : fx), y: r.top + r.height * (fy === undefined ? .5 : fy) }; };
  R0.cell = (w, id, fx, fy) => { const c = w === 'bag' ? P.bag : w === 'cont' ? IV.openCont : P.spec[w.slice(5)], it = c.items.find((o) => o.id === id); return it ? R0.mid('#inv-ui .iv-it[data-where="' + w + '"][data-uid="' + it.uid + '"]', fx, fy) : null; };
  // a soldier's belongings, the same every time
  R0.load = () => {
    __seed(777); R0.clean(); P.buffs.clear(); GM.dev = Object.assign(GM.dev || {}, { god: true, speed: 1 });
    const L = G.weapons, a1 = L.make('a_ranger'), a2 = L.make('g_breacher');
    a1.atts = { optic: 'o_reddot', muzzle: 'm_supp', barrel: 'b_long', mag: 'g_ext', under: 'u_vgrip' }; a2.atts = { muzzle: 'm_choke' };
    for (const w of [a1, a2]) for (const k in w.atts) if (!G.ATT_BY_ID[w.atts[k]] || !G.attOk(G.ATT_BY_ID[w.atts[k]], w)) { console.warn('att', w.atts[k]); delete w.atts[k]; }
    P.weapons = [a1, a2]; P.wOrder = null; P.wIdx = 0; P.meleeMode = false; try { P.melee = L.makeMelee ? L.makeMelee('m_basic') : P.melee; } catch (e) {}
    L.switchTo(0);
    const S = (n) => G.SKILLS.find((s) => s.name === n), U0 = G.ULTS ? G.ULTS.find((s) => s.name === '支援砲撃') : { id: 'ult_barrage' };
    P.skills = [G.abilities.makeSlot(U0.id), G.abilities.makeSlot(S('ダッシュ').id), G.abilities.makeSlot(S('タレット').id), G.abilities.makeSlot(S('地雷散布').id), G.abilities.makeSlot(S('狂戦士').id)];
    P.recalc();
    const AR = (n, dur) => { const d = R0.name(G.ARMOR, n); if (!d) { console.warn('armor', n); return; } const it = IV.makeArmor(d.id); it.dur = IV.durMax(it) * dur; IV.equip(P, it, null); };
    AR('鬼の角兜', .92); AR('古びた鱗の鎧', .64); AR('古びた鱗の籠手', .17); AR('鬼のズボン', .88); AR('鬼の長靴', .75); IV.setLock(P, 'head', true);
    const B = P.bag, b = (t, id, x, y, w, ex) => { try { return R0.put(B, t, id, x, y, 1, Object.assign({ w }, ex || {})); } catch (e) { console.warn(t, id, String(e)); } };
    const gv = { atts: { optic: 'o_4x', muzzle: 'm_supp2' } };
    b('gun', 'a_venom', 0, 0, 4, { gun: gv }); b('gun', 'x_striker', 4, 0, 4); b('gun', 'r_judge', 8, 0, 2); b('armor', 'ar_head_leather_rare', 10, 0, 2); b('valuable', 'v_chalice', 12, 0, 2);
    b('gun', 'b_triad', 0, 1, 4); b('gun', 's_wasp', 4, 1, 3); b('melee', 'm_kukri', 7, 1, 1); b('att', 'o_4x', 8, 1, 1); b('att', 'm_supp2', 9, 1, 1);
    const ch = b('armor', 'ar_chest_scale_epic', 0, 2, 2); if (ch) ch.dur = IV.durMax(ch) * .56;
    b('valuable', 'v_crown', 2, 2, 2); b('att', 'b_master', 4, 2, 2); b('att', 'a_explo', 6, 2, 1); b('valuable', 'v_ruby', 8, 2, 1); b('valuable', 'v_ring', 9, 2, 1); b('valuable', 'v_neck', 10, 2, 2); b('valuable', 'v_coinold', 12, 2, 1); b('att', 'k_skel', 4, 3, 2); b('valuable', 'r_keys', 8, 3, 2);
    for (const [k, l] of [['g', [['g_frag', 3], ['g_fire', 2]]], ['c1', [['h_water', 1], ['u_plate', 2], ['u_invis', 1]]], ['h', [['h_brew', 1]]]]) l.forEach(([id, n], i) => { if (G.ITEM_BY_ID[id]) R0.put(P.spec[k], 'item', id, i, 0, n); else console.warn('item', id); });
    for (const k of Object.keys(G.save.data.noPick || {})) delete G.save.data.noPick[k];
    IV.setNoPick('valuable', 'v_ring', true); IV.setNoPick('valuable', 'v_coinold', true);
    for (const id of ['x_myth', 'rx_master', 'd_iron', 'h_echo', 's_elMastery_2', 's_moveSpeed_2', 's_fireRate_2', 's_dmg_1', 's_critChance_1', 's_reloadSpeed_1', 's_magSize_1', 's_armor_1']) if (G.BUFF_BY_ID[id]) P.addBuff(id); else console.warn('buff', id);
    GM.run.coins = 2480; P.kits = 2;
    const K = IV.starKinds(); for (const k of K) if (IV.starred(k.id)) IV.setStar(k.id, false); for (const n of ['会心率', '最大HP']) { const k = K.find((o) => o.name === n); if (k) IV.setStar(k.id, true); }
    P.recalc(); R0.hp = P.hp = Math.round(P.stats.maxHp * 0.73); P.os = 0; IV.changed(P.bag);
    return JSON.stringify({ eq: Object.values(P.equip).map((o) => o && IV.def(o).name), bag: B.items.length, buffs: P.buffs.size, hp: [P.hp, P.stats.maxHp] });
  };
  R0.box = (cols, rows, name, kind) => { __seed(99); const c = IV.container(cols, rows, name || '装飾された宝箱', kind || 'chest'); let x = 0, y = 0;
    const l = [['gun', 'a_venom'], ['armor', 'ar_chest_scale_epic'], ['valuable', 'v_crown'], ['valuable', 'v_ring'], ['att', 'k_skel'], ['item', 'g_frag'], ['valuable', 'v_ruby']]; for (const [t, id] of l) { const it = t === 'armor' ? IV.makeArmor(id) : IV.make(t, id, 1); IV.put(c, it); } return c; };
  R0.merc = (hp) => { GM.run.merc = { type: 'sword', lv: 3, xp: 12, left: 4, downs: 0, dArea: 0 }; return 1; };
  return 1; })()`;
const ST = `(() => { const P = G.player, IV = G.Inv, L = (c) => c ? c.items.map((o) => o.id + '@' + o.x + ',' + o.y + (o.rot ? 'r' : '') + (o.n > 1 ? '*' + o.n : '')).sort().join(' ') : '';
  return { open: G.InvUI.isOpen(), tab: G.InvUI.tab(), bag: L(P.bag), n: P.bag.items.reduce((s, o) => s + (o.n || 1), 0), cont: L(IV.openCont), cn: IV.openCont ? IV.openCont.items.length : -1, g: L(P.spec.g), c1: L(P.spec.c1), h: L(P.spec.h), eq: Object.fromEntries(Object.keys(P.equip).map((k) => [k, P.equip[k] ? P.equip[k].id : ''])), dur: Math.round(Object.values(P.equip).reduce((s, o) => s + (o ? IV.durOf(o) : 0), 0)), w: G.weapons.gunSlots().map((w) => w ? w.id + ':' + Object.values(w.atts).sort().join('+') : '-'), m: P.melee ? P.melee.id : '', ground: IV.ground.length, sk: P.skills.map((s) => s ? s.id : '-').join(), hp: P.hp, kits: P.kits, lock: Object.keys(P.armLock || {}).filter((k) => P.armLock[k]).join(), stars: IV.stars().join(), np: IV.noPickList().length, menu: [...document.querySelectorAll('.iv-menu > div')].map((d) => d.textContent.trim()), hold: document.querySelector('#inv-ui').className, card: (document.querySelector('#inv-ui .iv-card .ivc-nm') || {}).textContent || '', kf: (document.querySelector('#inv-ui .iv-screen') || { dataset: {} }).dataset.kf }; })()`;
const LOOK = `(() => { const R = document.getElementById('inv-ui'), out = [], W = innerWidth, H = innerHeight, T = [], seen = (e) => { const s = getComputedStyle(e); return s.visibility === 'visible' && s.display !== 'none' && e.checkVisibility({ opacityProperty: true }); };
  const w = document.createTreeWalker(R, NodeFilter.SHOW_TEXT); let n;
  while ((n = w.nextNode())) { const t = n.nodeValue.trim(); if (!t) continue; const e = n.parentElement; if (!e || !seen(e)) continue; const r = document.createRange(); r.selectNodeContents(n); for (const b of r.getClientRects()) { if (b.width < 1 || b.height < 1) continue;
    let L = b.left, X = b.right, Y = b.top, Z = b.bottom; for (let a = e; a && a !== R; a = a.parentElement) { const s = getComputedStyle(a); if (s.overflowX !== 'visible' || s.overflowY !== 'visible') { const q = a.getBoundingClientRect(); if (X > q.right + 1.5 && s.textOverflow !== 'ellipsis' && s.overflowX === 'hidden') out.push('cut ' + t.slice(0, 24)); L = Math.max(L, q.left); X = Math.min(X, q.right); Y = Math.max(Y, q.top); Z = Math.min(Z, q.bottom); } } if (X - L < 1 || Z - Y < 1) continue;
    const m = (Z - Y) * .16; T.push({ t: t.slice(0, 22), l: L, r: X, a: Y + m, b: Z - m, e, box: e.closest('.iv-it') }); if (L < -1 || X > W + 1 || Y < -1 || Z > H + 1) out.push('out of window ' + t.slice(0, 24)); } }
  for (let i = 0; i < T.length; i++) for (let j = i + 1; j < T.length; j++) { const p = T[i], q = T[j]; if (p.e.contains(q.e) && p.e === q.e) continue; const x = Math.min(p.r, q.r) - Math.max(p.l, q.l), y = Math.min(p.b, q.b) - Math.max(p.a, q.a); if (x > 1.5 && y > 1.5) out.push('over: ' + p.t + ' / ' + q.t + ' ' + x.toFixed(0) + 'x' + y.toFixed(0)); }
  const B = [...R.querySelectorAll('.iv-grid:not(.iv-kitsp), .iv-wbox, .iv-eq[data-eq], .iv-sk .sb, .iv-footbar, .iv-tabs, .iv-contbody')].filter(seen).map((e) => [e.className.split(' ').slice(0, 2).join('.'), e.getBoundingClientRect(), e]);
  for (let i = 0; i < B.length; i++) { const p = B[i][1]; if (p.width < 1) continue; if (p.left < -1 || p.right > W + 1 || p.top < -1 || p.bottom > H + 1) out.push('box out ' + B[i][0]); for (let j = i + 1; j < B.length; j++) { const q = B[j][1]; if (q.width < 1 || B[i][2].contains(B[j][2]) || B[j][2].contains(B[i][2])) continue; const x = Math.min(p.right, q.right) - Math.max(p.left, q.left), y = Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top); if (x > 1.5 && y > 1.5) out.push('box over ' + B[i][0] + ' / ' + B[j][0]); } }
  const c = R.querySelector('.iv-card'); if (c && seen(c)) for (const f of c.querySelectorAll('.ib-flow')) if (f.scrollHeight > f.clientHeight + 1) out.push('card too long by ' + (f.scrollHeight - f.clientHeight));
  return [...new Set(out)]; })()`;
const CLS = `((id, long) => { const P = G.player, IV = G.Inv, GM = G.game; if (G.InvUI.isOpen()) G.InvUI.close(); __q.load(); const EQ = P.equip, old = P.bag.items.slice(), sp = P.spec;
  P.cls = id; GM.run.cls = id; P._cs = null; IV.setupPlayer(P);
  for (const it of old) { it.rot = false; IV.put(P.bag, it); }
  for (const k in EQ) P.equip[k] = EQ[k]; for (const k in sp) for (const it of sp[k].items) IV.put(P.spec[k], it);
  if (long) { const nm = (L) => L.slice().sort((a, b) => [...b.name].length - [...a.name].length), W = G.weapons, g = nm(G.WEAPONS.filter((w) => w.id !== 'starter')); P.weapons = [W.make(g[0].id), W.make(g[1].id)]; P.melee = W.makeMelee(nm(G.MELEE)[0].id); P.wOrder = null; P.wIdx = 0; W.switchTo(0);
    const s = nm(G.SKILLS.filter((x) => !x.gone)); P.skills = P.skills.map((k, i) => (i === 0 && G.ULTS ? G.abilities.makeSlot(nm(G.ULTS)[0].id) : G.abilities.makeSlot(s[i].id)));
    for (const S of G.ARMOR_SLOTS) { const a = nm(G.ARMOR.filter((x) => x.slot === S.id))[0]; const it = IV.makeArmor(a.id); IV.equip(P, it, null); } }
  P.recalc(); P.hp = P.stats.maxHp * .7; __q.hp = P.hp; __q.merc(); IV.changed(P.bag); __q.open(); return P.bag.cols + 'x' + P.bag.rows + ' ' + P.bag.items.length + ' ' + (G.InvUI.isOpen() ? '' : 'SHUT'); })`;
// every thing there is, its words at the left while it is chosen (its buttons under it), bag alone and looting: is all of it in its place
const CARDS = `(async () => { const P = G.player, IV = G.Inv, W = G.weapons, bad = [], A = []; let n = 0;
  for (const d of G.WEAPONS) A.push(['gun', d.id]); for (const d of G.MELEE) if (d.id !== 'fists') A.push(['melee', d.id]); for (const d of G.ATTACHMENTS) A.push(['att', d.id]); for (const d of G.ITEMS) A.push(['item', d.id]); for (const d of G.VALUABLES) A.push(['valuable', d.id]); for (const d of G.ARMOR) A.push(['armor', d.id]);
  const look = (k) => { n++; const c = document.querySelector('#inv-ui .iv-card'); if (!c.querySelector('.ivc-nm')) { bad.push(k + ' no words'); return; } for (const f of c.querySelectorAll('.ib-flow')) if (f.scrollHeight > f.clientHeight + 1) bad.push(k + ' +' + (f.scrollHeight - f.clientHeight)); const w = c.getBoundingClientRect().right + 2; for (const e of c.querySelectorAll('b, span, small, em')) if (e.childElementCount === 0 && e.textContent && e.getBoundingClientRect().right > w) { bad.push(k + ' wide: ' + e.textContent.slice(0, 20)); break; } };
  const sk0 = P.skills[2];
  for (const loot of [0, 1]) { P.bag.items = []; __q.open(loot ? IV.container(6, 5, 'box', 'chest') : null);
    for (const [t, id] of A) { P.bag.items = []; const it = t === 'armor' ? IV.makeArmor(id) : t === 'gun' ? G.game.gunItem(W.make(id)) : t === 'melee' ? G.game.meleeItem(W.makeMelee(id)) : IV.make(t, id, 1); it.x = 0; it.y = 0; it.rot = false; P.bag.items.push(it); G.InvUI.refresh ? G.InvUI.refresh() : IV.changed(P.bag); await new Promise((r) => setTimeout(r, 0)); G.InvUI.choose('bag', String(it.uid)); look((loot ? 'loot ' : '') + t + ' ' + id); }
    for (const S of G.SKILLS.concat(G.ULTS || [])) { P.skills[2] = G.abilities.makeSlot(S.id); IV.changed(P.bag); await new Promise((r) => setTimeout(r, 0)); G.InvUI.choose('sk:2', '0'); look((loot ? 'loot ' : '') + 'skill ' + S.id); }
    P.skills[2] = sk0; }
  return JSON.stringify({ n, bad }); })()`;
(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000), fails = [];
  const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); }, info = (...a) => console.log('     ', ...a);
  let p;
  try {
    p = await ch.page(`http://127.0.0.1:${PORT}/index.html?pc=1`, SEED);
    await p.send('Emulation.setDeviceMetricsOverride', { width: 1600, height: 900, deviceScaleFactor: 1, mobile: false });
    await p.until("window.G && G.game && G.game.state === 'title'", 120000); await p.booted();
    await p.eval("G.save.data.settings.askTutorial = false; G.save.data.settings.volume = 0; G.save.data.settings.bgm = 0; G.sfx.setVolume && G.sfx.setVolume(0); G.game.startRun({ id: 'normal', lv: 0 }, 0); 1");
    await p.until('!!G.game.run && !!G.world', 60000); await p.running(undefined, 120000);
    await p.eval(HELP);
    const G_DUR = await p.eval('!!G.Dur');
    p.mouse = (type, x, y, button, buttons, mods) => p.send('Input.dispatchMouseEvent', { type, x, y, button: button || 'none', buttons: buttons || 0, clickCount: type === 'mouseMoved' ? 0 : 1, modifiers: mods || 0 });
    p.key = async (k, code, kc, type) => { if (type !== 'keyUp') await p.send('Input.dispatchKeyEvent', { type: 'keyDown', key: k, code, windowsVirtualKeyCode: kc }); if (type !== 'keyDown') await p.send('Input.dispatchKeyEvent', { type: 'keyUp', key: k, code, windowsVirtualKeyCode: kc }); };
    p.hold = async (a, b, n) => { await p.mouse('mouseMoved', a.x, a.y); await p.mouse('mousePressed', a.x, a.y, 'left', 1); n = n || 6; for (let i = 1; i <= n; i++) { await p.mouse('mouseMoved', a.x + (b.x - a.x) * i / n, a.y + (b.y - a.y) * i / n, 'left', 1); await sleep(12); } await p.frames(2); };
    p.drop = async (b) => { await p.mouse('mouseReleased', b.x, b.y, 'left', 0); await p.frames(3); };
    p.click = async (a, btn) => { await p.mouse('mouseMoved', a.x, a.y); await p.mouse('mousePressed', a.x, a.y, btn || 'left', btn === 'right' ? 2 : 1); await p.mouse('mouseReleased', a.x, a.y, btn || 'left', 0); await p.frames(2); };
    if (FIT) {
      const say = async (n) => { const l = await p.eval(LOOK); found.push(...l.map((o) => n + ': ' + o)); if (l.length && process.env.BAG_SHOTS) require('fs').writeFileSync(require('path').join(process.env.BAG_SHOTS, n.replace(/\W+/g, '_') + '.png'), Buffer.from((await p.send('Page.captureScreenshot', { format: 'png' })).data, 'base64')); }; // (BAG_SHOTS=<folder>: a picture of what is found)
      const at = async (js) => { const a = await p.eval(js); if (!a) { found.push('nothing at ' + js.slice(0, 60)); return; } await p.mouse('mouseMoved', a.x, a.y); await p.frames(2); await sleep(320);
        // (a first card can take longer to come than the fades under it: until those are over, two seconds at most)
        const t0 = Date.now(); while (Date.now() - t0 < 2000 && await p.eval("document.getAnimations().some((a) => a.playState === 'running' && a instanceof CSSTransition)")) await sleep(40); if (Date.now() - t0 > 100) console.log('     (waited ' + (Date.now() - t0) + ' ms for a fade: ' + js.slice(0, 40) + ')'); };
      const off = async (W, H) => { await p.mouse('mouseMoved', W - 4, H - 4); await p.frames(2); };
      const states = async (n, W, H, full) => {
        await say(n + ' open');
        for (const [k, js] of [['gun', "__q.cell('bag', 'a_venom', .6, .6)"], ['armour', "__q.cell('bag', 'ar_chest_scale_epic')"], ['held', "__q.mid('#inv-ui [data-wslot=\"0\"]', .6, .4)"], ['blade', "__q.mid('#inv-ui [data-melee]', .6, .4)"], ['skill', "__q.mid('#inv-ui [data-sk=\"2\"] .sb')"]]) { await at(js); await say(n + ' ' + k); }
        if (!full) return;
        for (const t of ['stat', 'boon']) { await off(W, H); await p.eval(`G.InvUI.setTab('${t}'); 1`); await p.frames(3); await say(n + ' ' + t); }
        await p.eval("G.InvUI.setTab('inv'); __q.open(__q.box(8, 12)); 1"); await off(W, H); await say(n + ' loot');
        for (const [k, js] of [['gun', "__q.cell('cont', 'a_venom', .6, .6)"], ['armour', "__q.cell('cont', 'ar_chest_scale_epic')"], ['skill', "__q.mid('#inv-ui [data-sk=\"2\"] .sb')"]]) { await at(js); await say(n + ' loot ' + k); }
      };
      const size = async (W, H) => { await p.send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: false }); await sleep(400); };
      let found = [];
      const tell = (n) => { check(!found.length, `fit: ${n}${found.length ? ' - ' + found.length + ': ' + found.slice(0, 5).join(' | ').slice(0, 600) : ''}`); found = []; };
      await size(1920, 1080);
      const ids = await p.eval('G.Classes.LIST.map((c) => c.id)');
      for (const id of ids) { await p.eval(`(${CLS})('${id}')`); await off(1920, 1080); await p.frames(3); await states(id, 1920, 1080, false); tell('the class ' + id); }
      for (const id of [ids[0], ids[3]]) { await p.eval(`(${CLS})('${id}', 1)`); await off(1920, 1080); await p.frames(3); await states('long ' + id, 1920, 1080, id === ids[0]); tell('the longest names, ' + id); }
      for (const [W, H] of SIZES) { await size(W, H); await p.eval(`(${CLS})('soldier')`); await off(W, H); await p.frames(3); await states(W + 'x' + H, W, H, true); tell(`a window of ${W} x ${H}`); }
      for (const [W, H] of [[1920, 1080], [1280, 720]]) { await size(W, H); await p.eval(`(${CLS})('soldier')`); await off(W, H); await sleep(500); const r = JSON.parse(await p.eval(CARDS)); found = r.bad; tell(`the words of every thing and skill (${r.n}), ${W} x ${H}`); }
      await size(1600, 900);
      await p.eval("(() => { const P = G.player; G.InvUI.close(); P.cls = 'soldier'; G.game.run.cls = 'soldier'; P._cs = null; G.Inv.setupPlayer(P); return 1; })()");
    }
    const st = () => p.eval(ST), away = async () => { await p.mouse('mouseMoved', 1580, 890); await p.frames(1); };
    const bag = (id, a, b) => p.eval(`__q.cell('bag', '${id}', ${a || .5}, ${b || .5})`), mid = (s, a, b) => p.eval(`__q.mid(${JSON.stringify(s)}, ${a || .5}, ${b || .5})`);
    const spot = (g, x, y) => p.eval(`(() => { const e = document.querySelector('#inv-ui [data-grid="${g}"]').getBoundingClientRect(), n = +document.querySelector('#inv-ui [data-grid="${g}"]').dataset.cs; return { x: e.left + n * ${x}, y: e.top + n * ${y} }; })()`);
    const reset = async (c) => { await p.eval(`__q.load(); __q.open(${c || ''}); 1`); await away(); };
    const dbl = async (a) => { await p.mouse('mouseMoved', a.x, a.y); for (const n of [1, 2]) { await p.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: a.x, y: a.y, button: 'left', buttons: 1, clickCount: n }); await p.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: a.x, y: a.y, button: 'left', buttons: 0, clickCount: n }); await sleep(40); } await p.frames(3); };
    const drag = async (a, b) => { if (!a || !b) throw new Error('no place ' + JSON.stringify([a, b])); await p.hold(a, b); await p.drop(b); };
    const pick = async (a, t) => { await p.click(a, 'right'); const m = await p.eval(`(() => { const d = [...document.querySelectorAll('.iv-menu > div')].find((d) => d.textContent.includes(${JSON.stringify(t)})); return __q.mid(d); })()`); if (!m) throw new Error('no row ' + t + ' in ' + (await st()).menu.join('/')); await p.click(m); };
    const t = async (n, prep, f, good) => { try { await reset(prep); const a = await st(), x = await f(), b = await st(), g = good(a, b, x); check(!!g, n + (g ? '' : ' ' + JSON.stringify(Object.keys(a).filter((k) => JSON.stringify(a[k]) !== JSON.stringify(b[k])).map((k) => [k, a[k], b[k]])).slice(0, 700))); } catch (e) { check(false, n + ': ' + String(e.message || e).slice(0, 260)); } };
    const act = (k) => mid(`#inv-ui .ivc-act [data-act="${k}"]`);
    if (/a/.test(PART)) {
      await t('Tab closes it', '', () => p.key('Tab', 'Tab', 9), (a, b) => a.open && !b.open);
      await t('Tab opens it', '', async () => { await p.eval("G.InvUI.close(); 1"); await p.frames(2); await p.key('Tab', 'Tab', 9); await p.frames(3); }, (a, b) => b.open);
      await t('B closes it', '', () => p.key('b', 'KeyB', 66), (a, b) => !b.open);
      await t('Esc closes it', '', () => p.key('Escape', 'Escape', 27), (a, b) => !b.open);
      await t('E: the next tab', '', () => p.key('e', 'KeyE', 69), (a, b) => b.tab === 'stat');
      await t('Q: the tab before', '', () => p.key('q', 'KeyQ', 81), (a, b) => b.tab === 'boon');
      await t('the tabs pressed', '', async () => { await p.click(await mid('#inv-ui .iv-tabs [data-tab="boon"]')); const x = (await st()).tab; await p.click(await mid('#inv-ui .iv-tabs [data-tab="stat"]')); const y = (await st()).tab; await p.click(await mid('#inv-ui .iv-tabs [data-tab="inv"]')); return [x, y]; }, (a, b, x) => x[0] === 'boon' && x[1] === 'stat' && b.tab === 'inv');
      await t('the filter by the key 2', '', () => p.key('2', 'Digit2', 50), (a, b) => b.kf === 'gear');
      await t('the filter pressed', '', async () => { await p.key('1', 'Digit1', 49); await p.click(await mid('#inv-ui .iv-kf [data-kf="val"]')); const x = (await st()).kf; await p.key('1', 'Digit1', 49); return x; }, (a, b, x) => x === 'val' && b.kf === 'all');
      await t('tidied up', '', async () => p.click(await mid('#iv-sort')), (a, b) => a.bag !== b.bag && a.n === b.n);
      await t('a thing moved', '', async () => drag(await bag('b_master'), await spot('bag', 9, 4.5)), (a, b) => a.bag !== b.bag && a.n === b.n && b.ground === a.ground);
      await t('two things swapped', '', async () => drag(await bag('v_ruby'), await bag('v_ring')), (a, b) => a.bag !== b.bag && a.n === b.n);
      await t('turned with R while held', '', async () => { const a = await bag('b_master'), g = await spot('bag', 7, 4.5); await p.hold(a, g); await p.key('r', 'KeyR', 82); await p.frames(2); await p.drop(g); }, (a, b) => /b_master@\d+,\d+r/.test(b.bag) !== /b_master@\d+,\d+r/.test(a.bag));
      await t('the menu: turned', '', async () => pick(await bag('v_neck'), '回転'), (a, b) => a.bag !== b.bag && a.n === b.n);
      await t('let go outside: thrown away', '', async () => { const a = await bag('v_ruby'); await drag(a, await mid('#inv-ui .iv-footbar', .02, .9)); }, (a, b) => b.n === a.n - 1);
      await t('the menu: thrown away', '', async () => pick(await bag('v_ruby'), '捨てる'), (a, b) => b.n === a.n - 1);
      await t('the button at the left: thrown away', '', async () => { await p.click(await bag('v_ruby')); await p.click(await act('drop')); }, (a, b) => b.n === a.n - 1);
      await t('the button of the rest: the menu', '', async () => { await p.click(await bag('v_ruby')); await p.click(await act('more')); }, (a, b) => b.menu.length > 1);
      await t('pressed, its words stay; a press on nothing puts them away', '', async () => { await p.click(await bag('v_ruby')); await away(); const x = (await st()).card; await p.click({ x: 200, y: 700 }); await away(); return [x, (await st()).hold]; }, (a, b, x) => !!x[0] && !/ib-on/.test(x[1]));
      await t('the menu: not picked up any more', '', async () => pick(await bag('v_ruby'), '拾わない'), (a, b) => b.np === a.np + 1);
      await t('the list of those, one taken off it', '', async () => { await p.click(await mid('#inv-ui .iv-npt')); const m = await mid('#inv-ui .iv-npr button'); await p.click(m); }, (a, b) => b.np === a.np - 1);
      await t('two skills swapped', '', async () => drag(await mid('#inv-ui [data-sk="3"] .sb'), await mid('#inv-ui [data-sk="2"] .sb')), (a, b) => { const x = a.sk.split(','), y = b.sk.split(','); return x[2] === y[3] && x[3] === y[2]; });
      await t('the ultimate stays on its key', '', async () => drag(await mid('#inv-ui [data-sk="0"] .sb'), await mid('#inv-ui [data-sk="2"] .sb')), (a, b) => a.sk === b.sk);
      await t('the stats wanted: one taken off', '', async () => { await p.click(await mid('#inv-ui .iv-starb')); const m = await p.eval("__q.mid(document.querySelector('.iv-menu .iv-str.on'))"); await p.click(m); }, (a, b) => a.stars !== b.stars);
      await t('the lock of a worn piece', '', async () => { await p.mouse('mouseMoved', (await mid('#inv-ui [data-eq="body"] .iv-it') || await mid('#inv-ui .iv-eq:nth-child(3) .iv-it')).x, 1); const m = await mid('#inv-ui .iv-eq:nth-child(3) .iv-lk'); await p.click(m); }, (a, b) => a.lock !== b.lock);
    }
    if (/b/.test(PART)) {
      await t('the two guns swapped', '', async () => drag(await mid('#inv-ui [data-wslot="0"]', .4, .4), await mid('#inv-ui [data-wslot="1"]', .4, .4)), (a, b) => a.w[0] === b.w[1] && a.w[1] === b.w[0]);
      await t('armour put on: double click', '', async () => dbl(await bag('ar_chest_scale_epic')), (a, b) => b.eq.chest === 'ar_chest_scale_epic' || Object.values(b.eq).includes('ar_chest_scale_epic'));
      await t('the sets at the foot of the body: what is worn, the effects with two and four, how many are short', '', () => p.eval(`(() => [...document.querySelectorAll('#inv-ui .ib-sets > .nu-set')].map((e) => [e.dataset.set, e.querySelector('.nu-set-n').textContent, e.querySelectorAll('.nu-pip.on').length, [...e.querySelectorAll('.nu-set-t')].map((q) => (q.classList.contains('on') ? 1 : 0) + ':' + (q.textContent.match(/あと\\d部位/) || [''])[0]).join()].join('|')).join(' '))()`), (a, b, x) => x === 'leather|3部位|3|1:,0:あと1部位 scale|2部位|2|1:,0:あと2部位');
      await t('a set under the pointer: its pieces are lit, no other', '', async () => { const m = await mid('#inv-ui .ib-sets > .nu-set[data-set="scale"]'); await p.mouse('mouseMoved', m.x, m.y); await p.frames(3); const x = await p.eval("[[...document.querySelectorAll('#inv-ui .iv-eq.ib-kin')].map((e) => e.dataset.mat).join(), document.querySelectorAll('#inv-ui .iv-it.ib-kin').length, document.getElementById('inv-ui').classList.contains('ib-on')]"); await away(); return x; }, (a, b, x) => x[0] === 'scale,scale' && x[1] === 1 && !x[2]);
      await t('a piece looked at: what comes on and what goes', '', async () => { await p.eval("(() => { const P = G.player, IV = G.Inv, it = IV.makeArmor('ar_hands_leather_epic'); it.x = 9; it.y = 4; P.bag.items.push(it); IV.changed(P.bag); return 1; })()"); await p.frames(3); const m = await bag('ar_hands_leather_epic'); await p.mouse('mouseMoved', m.x, m.y); await p.frames(4); const x = await p.eval("[...document.querySelectorAll('#inv-ui .iv-card .nu-set-v')].map((e) => (e.classList.contains('no') ? '-' : '+') + e.querySelector('b').textContent).join()"); await away(); return x; }, (a, b, x) => x === '+4部位の効果が発動,-鱗の2部位が解除');
      await t('armour put on: dragged', '', async () => drag(await bag('ar_chest_scale_epic'), await mid('#inv-ui .iv-eq:nth-child(3) .ib-f1')), (a, b) => Object.values(b.eq).includes('ar_chest_scale_epic'));
      await t('armour put on: the button at the left', '', async () => { await p.click(await bag('ar_chest_scale_epic')); await p.click(await act('do')); }, (a, b) => Object.values(b.eq).includes('ar_chest_scale_epic'));
      await t('armour taken off: double click', '', async () => dbl(await mid('#inv-ui .iv-eq:nth-child(2) .iv-it')), (a, b) => JSON.stringify(a.eq) !== JSON.stringify(b.eq) && b.n === a.n + 1);
      await t('armour taken off: dragged into the bag', '', async () => drag(await mid('#inv-ui .iv-eq:nth-child(2) .iv-it'), await spot('bag', 7.5, 4.5)), (a, b) => JSON.stringify(a.eq) !== JSON.stringify(b.eq) && b.n === a.n + 1);
      await t('a gun taken up: double click', '', async () => dbl(await bag('a_venom')), (a, b) => b.w.some((w) => w.startsWith('a_venom')));
      await t('a gun taken up: dragged to its place', '', async () => drag(await bag('a_venom'), await mid('#inv-ui [data-wslot="1"]', .4, .4)), (a, b) => b.w[1].startsWith('a_venom'));
      await t('a gun taken up: the button at the left', '', async () => { await p.click(await bag('a_venom')); await p.click(await act('do')); }, (a, b) => b.w.some((w) => w.startsWith('a_venom')));
      await t('a blade taken up: dragged to its place', '', async () => { const id = await p.eval("(G.player.bag.items.find((o) => o.type === 'melee') || {}).id"); await drag(await bag(id), await mid('#inv-ui [data-melee]', .4, .4)); return id; }, (a, b, x) => b.m === x);
      await t('an attachment fitted: dragged', '', async () => drag(await bag('b_master'), await mid('#inv-ui [data-wslot="0"]', .4, .4)), (a, b) => /b_master/.test(b.w[0]));
      await t('an attachment fitted: double click', '', async () => dbl(await bag('b_master')), (a, b) => /b_master/.test(b.w.join()));
      await t('an attachment fitted: the menu, on the other gun', '', async () => { await p.click(await bag('b_master'), 'right'); const m = await p.eval("__q.mid([...document.querySelectorAll('.iv-menu > div')].find((d) => /ブリーチャー/.test(d.textContent)))"); await p.click(m); }, (a, b) => /b_master/.test(b.w[1]));
      await t('an attachment taken off: dragged', '', async () => { const o = await mid('#inv-ui [data-wslot="0"]', .4, .4); await p.mouse('mouseMoved', o.x, o.y); await p.frames(2); await drag(await mid('#inv-ui .iv-as[data-as="0:barrel"] .iv-it'), await spot('bag', 7, 5.5)); }, (a, b) => !/b_long/.test(b.w[0]) && /b_long/.test(b.bag));
      await t('an attachment taken off: double click', '', async () => { const o = await mid('#inv-ui [data-wslot="0"]', .4, .4); await p.mouse('mouseMoved', o.x, o.y); await p.frames(2); await dbl(await mid('#inv-ui .iv-as[data-as="0:optic"] .iv-it')); }, (a, b) => !/o_reddot/.test(b.w[0]));
      await t('an attachment from one gun to the other', '', async () => { const o = await mid('#inv-ui [data-wslot="0"]', .4, .4); await p.mouse('mouseMoved', o.x, o.y); await p.frames(2); await drag(await mid('#inv-ui .iv-as[data-as="0:barrel"] .iv-it'), await mid('#inv-ui [data-wslot="1"]', .4, .4)); }, (a, b) => !/b_long/.test(b.w[0]) && /b_long/.test(b.w[1]));
      await t('a gun put away: dragged into the bag', '', async () => { await p.click(await mid('#iv-sort')); await drag(await mid('#inv-ui [data-wslot="1"]', .4, .4), await spot('bag', 11, 5.5)); }, (a, b) => b.w.length < a.w.length || b.w[1] === '-' || b.w[1] === undefined);
      await t('a gun put away: the button at the left', '', async () => { await p.click(await mid('#iv-sort')); await p.click(await mid('#inv-ui [data-wslot="1"]', .4, .4)); await p.click(await act('do')); }, (a, b) => b.w.filter((x) => x !== '-').length === 1);
      await t('a gun thrown away: let go outside', '', async () => drag(await mid('#inv-ui [data-wslot="1"]', .4, .4), await mid('#inv-ui .iv-footbar', .02, .9)), (a, b) => b.w.filter((x) => x !== '-').length === 1 && b.n === a.n);
      await t('a gun thrown away: the right button held', '', async () => { const m = await mid('#inv-ui [data-wslot="1"]', .4, .4); await p.mouse('mouseMoved', m.x, m.y); await p.mouse('mousePressed', m.x, m.y, 'right', 2); await sleep(1500); await p.mouse('mouseReleased', m.x, m.y, 'right', 0); await p.frames(3); }, (a, b) => b.w.filter((x) => x !== '-').length === 1);
      await t('a gun of the bag thrown away: the right button held', '', async () => { const m = await bag('a_venom'); await p.mouse('mouseMoved', m.x, m.y); await p.mouse('mousePressed', m.x, m.y, 'right', 2); await sleep(1500); await p.mouse('mouseReleased', m.x, m.y, 'right', 0); await p.frames(3); }, (a, b) => b.n === a.n - 1);
      await t('the menu of a gun', '', async () => p.click(await mid('#inv-ui [data-wslot="0"]', .4, .4), 'right'), (a, b) => b.menu.length >= 2);
      await t('a repair kit on armour: dragged', '', async () => { await p.eval("(() => { const P = G.player, d = G.ITEMS.find((x) => x.kit && x.data.repair && !x.data.reroll); __q.put(P.bag, 'item', d.id, 6, 5, 1); window.__a = P.equip.head; __a.dur = G.Inv.durMax(__a) * .3; __q.open(); return 1; })()"); const id = await p.eval("G.player.bag.items.find((o) => G.Inv.isRepairKit(o)).id"), f0 = await p.eval('G.Inv.durFrac(__a)'); await drag(await bag(id), await mid('#inv-ui .iv-eq:nth-child(2) .iv-it')); return [f0, await p.eval('G.Inv.durFrac(__a)')]; }, (a, b, x) => x[1] > x[0]);
      await t('a repair kit: double click', '', async () => { await p.eval("(() => { const P = G.player, d = G.ITEMS.find((x) => x.kit && x.data.repair && !x.data.reroll); __q.put(P.bag, 'item', d.id, 6, 5, 1); window.__a = P.equip.head; __a.dur = G.Inv.durMax(__a) * .3; __q.open(); return 1; })()"); const id = await p.eval("G.player.bag.items.find((o) => G.Inv.isRepairKit(o)).id"), f0 = await p.eval('G.Inv.durFrac(__a)'); const d0 = (await st()).dur; await dbl(await bag(id)); return [d0, (await st()).dur]; }, (a, b, x) => x[1] > x[0]);
      await t('a draught used: double click', '', async () => dbl(await p.eval("__q.cell('spec:h', 'h_brew')")), (a, b) => a.h !== b.h || b.hp > a.hp || !b.open);
      await t('the medkits: the menu', '', async () => p.click(await mid('#inv-ui .iv-kitsp'), 'left'), (a, b) => b.menu.length >= 1);
      await t('a medkit let go outside: laid down', '', async () => drag(await mid('#inv-ui .iv-kitsp'), await mid('#inv-ui .iv-footbar', .02, .9)), (a, b) => b.kits < a.kits);
    }
    if (/c/.test(PART)) {
      const B = '__q.box(6, 5)';
      await t('out of the box: double click', B, async () => dbl(await p.eval("__q.cell('cont', 'v_crown')")), (a, b) => b.cn === a.cn - 1);
      await t('out of the box: dragged', B, async () => drag(await p.eval("__q.cell('cont', 'v_ruby')"), await spot('bag', 7.5, 4.5)), (a, b) => b.cn === a.cn - 1 && b.n === a.n + 1);
      await t('into the box: dragged', B, async () => drag(await bag('v_neck'), await spot('cont', 4.5, 4.5)), (a, b) => b.cn === a.cn + 1 && b.n === a.n - 1);
      await t('Shift drawn over two: both taken', B, async () => { const x = await p.eval("__q.cell('cont', 'v_crown')"), y = await p.eval("__q.cell('cont', 'v_ruby')"); await p.key('Shift', 'ShiftLeft', 16, 'keyDown'); await p.mouse('mouseMoved', x.x, x.y, 'none', 0, 8); await p.mouse('mousePressed', x.x, x.y, 'left', 1, 8); await p.frames(2); for (let i = 1; i <= 6; i++) { await p.mouse('mouseMoved', x.x + (y.x - x.x) * i / 6, x.y + (y.y - x.y) * i / 6, 'left', 1, 8); await sleep(15); } await p.mouse('mouseReleased', y.x, y.y, 'left', 0, 8); await p.key('Shift', 'ShiftLeft', 16, 'keyUp'); await p.frames(2); }, (a, b) => b.cn <= a.cn - 2);
      await t('Shift and a press: taken', B, async () => { const x = await p.eval("__q.cell('cont', 'v_crown')"); await p.key('Shift', 'ShiftLeft', 16, 'keyDown'); await p.mouse('mouseMoved', x.x, x.y, 'none', 0, 8); await p.mouse('mousePressed', x.x, x.y, 'left', 1, 8); await p.mouse('mouseReleased', x.x, x.y, 'left', 0, 8); await p.key('Shift', 'ShiftLeft', 16, 'keyUp'); await p.frames(2); }, (a, b) => b.cn <= a.cn - 1);
      await t('all of it taken: the button', B, async () => p.click(await mid('#iv-all')), (a, b) => b.n > a.n && (b.cn < a.cn));
      await t('E on a chest: all taken, the screen closed', B, () => p.key('e', 'KeyE', 69), (a, b) => !b.open && b.n > a.n);
      await t('E on a body: the screen closed', "__q.box(6, 5, '兵士の亡骸', 'corpse')", () => p.key('e', 'KeyE', 69), (a, b) => !b.open);
      await t('the button at the left: taken', B, async () => { await p.click(await p.eval("__q.cell('cont', 'v_crown')")); await p.click(await act('take')); }, (a, b) => b.cn === a.cn - 1 && b.n === a.n + 1);
      await t('a gun out of the box straight to its place', B, async () => drag(await p.eval("__q.cell('cont', 'a_venom')"), await mid('#inv-ui [data-wslot="1"]', .4, .4)), (a, b) => b.w[1].startsWith('a_venom'));
      await t('no box open: Shift and a press puts armour on', '', async () => { const x = await bag('ar_chest_scale_epic'); await p.key('Shift', 'ShiftLeft', 16, 'keyDown'); await p.mouse('mouseMoved', x.x, x.y, 'none', 0, 8); await p.mouse('mousePressed', x.x, x.y, 'left', 1, 8); await p.mouse('mouseReleased', x.x, x.y, 'left', 0, 8); await p.key('Shift', 'ShiftLeft', 16, 'keyUp'); await p.frames(2); }, (a, b) => Object.values(b.eq).includes('ar_chest_scale_epic'));
      await t('a pile halved', '', async () => { await p.eval("(() => { __q.put(G.player.bag, 'item', 'g_frag', 7, 5, 4); __q.open(); return 1; })()"); await pick(await bag('g_frag'), '半分'); return (await st()).bag; }, (a, b, x) => (x.match(/g_frag/g) || []).length === 2);
      await t('two piles put together', '', async () => { await p.eval("(() => { const c = G.player.bag; __q.put(c, 'item', 'g_frag', 7, 5, 1); __q.put(c, 'item', 'g_frag', 9, 5, 1); __q.open(); return 1; })()"); await drag(await spot('bag', 7.5, 5.5), await spot('bag', 9.5, 5.5)); }, (a, b) => /g_frag@9,5\*2/.test(b.bag));
      await t('out of a pocket into the bag', '', async () => drag(await p.eval("__q.cell('spec:g', 'g_fire')"), await spot('bag', 7.5, 5.5)), (a, b) => /g_fire/.test(b.bag) && !/g_fire/.test(b.g));
      await t('looking only: nothing moves; back', '', async () => { await p.eval("(() => { G.InvUI.close(); window.__back = 0; G.InvUI.peek(() => { window.__back = 1; }); return 1; })()"); await p.frames(3); const x = await st(); await drag(await bag('v_ruby'), await spot('bag', 9, 4.5)); const y = await st(); await p.click(await mid('#iv-peekback')); await p.frames(2); return [x.bag === y.bag, await p.eval('window.__back')]; }, (a, b, x) => x[0] && x[1] === 1);
      await t('Esc with a thing held: nothing lost', '', async () => { const a = await bag('v_ruby'); await p.hold(a, { x: a.x + 80, y: a.y + 60 }); await p.key('Escape', 'Escape', 27); await p.mouse('mouseReleased', a.x, a.y, 'left', 0); await p.frames(2); }, (a, b) => a.n === b.n);
      await t('the cells are the same nodes after a choice and two tabs', '', async () => p.eval("(() => { const q = '#inv-ui .iv-grid[data-grid=\"bag\"] .iv-it'; const a = [...document.querySelectorAll(q)]; G.InvUI.choose('bag', String(G.player.bag.items[0].uid)); G.InvUI.setTab('stat'); G.InvUI.setTab('inv'); const b = [...document.querySelectorAll(q)]; return [a.length, a.filter((n, i) => n === b[i]).length]; })()"), (a, b, x) => x[0] > 0 && x[0] === x[1]);
    }
    if (/d/.test(PART) && G_DUR) {
      // (the wear of the weapons: only where durability.js is)
      const KIT = "(() => { const P = G.player; for (const k in P.equip) if (P.equip[k]) P.equip[k].dur = G.Inv.durMax(P.equip[k]); __q.put(P.bag, 'item', 'u_repair', 6, 5, 1); G.Dur.set(P.weapons[0], .4); G.Dur.set(P.weapons[1], 0); G.Dur.set(P.bag.items.find((o) => o.id === 'a_venom'), .1); __q.open(); return 1; })()";
      const D = "[G.weapons.durOf(G.player.weapons[0]), G.weapons.durOf(G.player.weapons[1]), G.weapons.durOf(G.player.bag.items.find((o) => o.id === 'a_venom')), G.player.bag.items.filter((o) => o.id === 'u_repair').length].map((x) => +x.toFixed(3))";
      const k = (n, f, good) => t(n, '', async () => { await p.eval(KIT); const x = await p.eval(D); await f(); return [x, await p.eval(D)]; }, (a, b, x) => { const g = good(x[0], x[1]); if (!g) info(JSON.stringify(x)); return g; });
      await k('the line of wear and the mark of a broken one', async () => info(JSON.stringify(await p.eval("[...document.querySelectorAll('#inv-ui .iv-wbox, #inv-ui .iv-it.t-gun')].map((e) => [e.dataset.wslot || e.dataset.uid, (e.querySelector('.iv-dur') || { style: { cssText: '-' } }).style.cssText, !!e.querySelector('.iv-brk')])"))), (a, b) => a[1] === 0);
      await k('the wear in the words at the left', async () => { const o = await bag('a_venom'); await p.mouse('mouseMoved', o.x, o.y); await sleep(300); info(await p.eval("document.querySelector('#inv-ui .iv-card').innerText.replace(/\\s+/g, ' ').slice(0, 260)")); }, () => true);
      await k('a repair kit on a gun in hand', async () => drag(await bag('u_repair'), await mid('#inv-ui [data-wslot="0"]', .4, .4)), (a, b) => b[0] > a[0] && b[3] === 0);
      await k('a repair kit on a broken one', async () => drag(await bag('u_repair'), await mid('#inv-ui [data-wslot="1"]', .4, .4)), (a, b) => b[1] > 0 && b[3] === 0);
      await k('a repair kit on a gun of the bag', async () => drag(await bag('u_repair'), await bag('a_venom')), (a, b) => b[2] > a[2] && b[3] === 0);
      await k('a repair kit, all armour whole: double click mends the worst weapon', async () => dbl(await bag('u_repair')), (a, b) => b[1] > 0 && b[3] === 0);
      await k('a repair kit: the menu, a weapon', async () => pick(await bag('u_repair'), '武器を修理'), (a, b) => b[1] > 0 && b[3] === 0);
      await k('a repair kit held: the line by the cursor, what it goes on lit', async () => { const o = await bag('u_repair'); await p.hold(o, { x: o.x + 60, y: o.y + 50 }); info(JSON.stringify(await p.eval("[document.querySelector('.iv-kitguide').textContent, document.querySelectorAll('#inv-ui .iv-glow').length]"))); await p.drop(o); }, (a, b) => b[3] === 1);
    }
    if (/e/.test(PART)) {
      // (a canvas of another size comes out empty: its picture is drawn into it again)
      const guns = "(() => { const l = [...document.querySelectorAll('#inv-ui .iv-wbox canvas.bv-gun')]; return [l.length, l.filter((c) => c.getContext('2d').getImageData(0, 0, c.width, c.height).data.some((v, i) => i % 4 === 3 && v > 8)).length, l.map((c) => c.width).join()]; })()";
      const all = async () => { let g = [0, 0]; for (let i = 0; i < 60 && !(g[0] && g[0] === g[1]); i++) { await sleep(250); g = await p.eval(guns); } return g; };
      await reset(''); await p.eval('__q.open(); 1'); const g0 = await all(), at = await p.eval('[innerWidth, innerHeight]'), to = async (w, h) => { await p.send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false }); await sleep(600); };
      await to(1280, 720); const g1 = await all(); await to(...at); const g2 = await all();
      check(g0[0] > 1 && g0[2] !== g1[2] && g1[0] === g1[1] && g2[0] === g2[1], 'the window made another size with the bag open: the weapons are still drawn ' + JSON.stringify([g0, g1, g2]));
      await p.eval("G.InvUI.close(); window.__bv = G.BodyView; G.BodyView = null; 1");
      await t('no body: a gun swapped, a thing moved', '', async () => { await drag(await mid('#inv-ui [data-wslot="0"]', .4, .4), await mid('#inv-ui [data-wslot="1"]', .4, .4)); await drag(await bag('b_master'), await spot('bag', 9, 4.5)); }, (a, b) => a.w[0] === b.w[1] && a.bag !== b.bag);
      await t('no body: E on a chest', '__q.box(6, 5)', () => p.key('e', 'KeyE', 69), (a, b) => !b.open && b.n > a.n);
      await p.eval('G.InvUI.isOpen() && G.InvUI.close(); G.BodyView = window.__bv; 1');
    }
    check(!p.errs.length, 'no errors' + (p.errs.length ? ': ' + p.errs.slice(-2).join(' | ').slice(0, 300) : ''));
  } catch (e) { check(false, 'crashed: ' + ((e && e.stack) || e)); }
  finally { try { p && p.close(); } catch (e) { /* gone */ } ch.close(); srv.close(); }
  console.log(fails.length ? `\nBAG VIEW TEST FAILED (${fails.length})` : '\nBAG VIEW TEST PASSED');
  process.exit(fails.length ? 1 : 0);
})();
