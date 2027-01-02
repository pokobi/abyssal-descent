'use strict';
// The buyer's counter on a PC (js/pawn.js, js/invui.js): the bag's own screen with a table at its right. Whatever is laid on it - out of the
// bag, off the body, out of the hands, off a weapon - is only set down until it is sold: taken back, the screen closed, the area left or the
// run saved meanwhile, all of it is still there and where it was. Sold together, it brings what the table said; a weapon in it is asked about
// once, and what is fitted to it can be kept. With a real mouse: dragged there, dragged back, the right button's menu.
const path = require('path');
const { serve, launch, sleep } = require('./coop/cdp');
const ROOT = path.resolve(__dirname, '..');
const PORT = +process.env.COOP_PORT || 9995;
(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000);
  const fails = [];
  const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
  try {
    const p = await ch.page(`http://127.0.0.1:${PORT}/index.html?pc=1`);
    await p.send('Emulation.setDeviceMetricsOverride', { width: 1600, height: 900, deviceScaleFactor: 1, mobile: false });
    await p.until("window.G && G.game && G.game.state === 'title'", 90000);
    await p.booted();
    await p.eval("G.renderer.render = () => {}; G.renderer.compile = () => {}; G.Warm = null; G.save.data.settings.askTutorial = false; G.save.data.settings.volume = 0; G.sfx.setVolume(0); G.game.startRun({ id: 'normal', lv: 0 }, 0); G.game.dev = { god: true, speed: 1 }; 1");
    await p.until('!!G.game.run && !!G.world', 30000);
    await p.running();
    await sleep(600);
    const J = async (js) => JSON.parse(await p.eval(`JSON.stringify((() => { const P = G.player, GM = G.game, IV = G.Inv, PW = G.Pawn, W = G.weapons; ${js} })())`));
    // the kit: two guns with parts, a blade, armour worn (one piece locked), the bag with a little of everything
    await p.eval(`window.SEEN = () => { const P = G.player, IV = G.Inv; return JSON.stringify({
        bag: P.bag.items.map((o) => [o.type, o.id, o.n, o.x, o.y, o.rot ? 1 : 0].join()).sort(), spec: Object.values(P.spec || {}).map((c) => c.items.map((o) => [o.id, o.n, o.x, o.y].join()).sort()),
        eq: Object.entries(P.equip).map(([s, o]) => s + ':' + (o ? o.id : '')).sort(), guns: G.weapons.gunSlots().map((w) => w && [w.id, w.def.rarity, JSON.stringify(Object.entries(w.atts).sort())].join()), melee: [P.melee.id, JSON.stringify(P.melee.atts || {})].join(), cur: P.meleeMode ? 'm' : P.weapon && P.weapon.id }); };
      window.OWN = () => { const P = G.player, IV = G.Inv, n = {}, add = (k, c) => { n[k] = (n[k] || 0) + c; }, one = (o) => { add(o.type + ':' + o.id, o.n || 1); for (const a of Object.values((o.gun && o.gun.atts) || {})) if (a) add('att:' + a, 1); }, arm = (k, w) => { add(k + ':' + w.id, 1); for (const a of Object.values(w.atts || {})) if (a) add('att:' + a, 1); };
        for (const c of IV.pcs(P)) c.items.forEach(one); (P.over || []).forEach(one); G.Pawn.laid().forEach(one); Object.values(P.equip).forEach((o) => o && one(o)); P.weapons.forEach((w) => arm('gun', w)); if (P.melee && P.melee.id !== (G.BARE_MELEE || 'fists')) arm('melee', P.melee); return JSON.stringify(Object.entries(n).sort()); };
      window.KIT = () => { const P = G.player, GM = G.game, IV = G.Inv, W = G.weapons; G.InvUI.close(); G.ui.clearScreen(); GM.state = 'playing'; P.bag.items = []; for (const c of Object.values(P.spec || {})) c.items = []; P.armLock = {}; for (const s of Object.keys(P.equip)) P.equip[s] = null;
        const g = G.WEAPONS.filter((d) => d.rarity === 'rare' && !d.mythic && d.slot !== 'pistol').slice(0, 2); P.weapons = g.map((d) => { const w = W.make(d.id); w.atts = {}; for (const a of G.ATTACHMENTS) if (!w.atts[a.slot] && a.slot !== 'core' && Object.keys(w.atts).length < 2 && G.attOk(a, w) && G.Pawn.attValue(a.id) > 0) w.atts[a.slot] = a.id; w.ver++; GM.capMag(w); return w; });
        P.melee = W.makeMelee('m_katana'); P.wOrder = null; P.meleeMode = false; P.wIdx = 0; W.order(); W.equip(true);
        for (const s of G.ARMOR_SLOTS) { const d = G.ARMOR.find((x) => x.slot === s.id && x.rarity === 'uncommon'); if (d) IV.equip(P, IV.make('armor', d.id, 1), null); }
        for (const id of ['v_ring', 'v_chalice', 'v_scepter', 'r_chain']) IV.put(P.bag, IV.make('valuable', id, 1));
        IV.put(P.bag, IV.make('armor', G.ARMOR.find((x) => x.rarity === 'rare').id, 1)); IV.put(P.bag, IV.make('att', G.ATTACHMENTS.find((a) => a.slot === 'mag').id, 1)); IV.put(P.bag, IV.make('item', G.ITEMS.find((i) => i.cat !== 'grenade' && IV.maxStack(IV.make('item', i.id, 1)) >= 3).id, 3));
        IV.changed(P.bag); GM.run.coins = 500; return 1; };
      1`);
    const kit = async () => { await p.eval('KIT()'); await sleep(150); return p.eval('SEEN()'); };
    const LAY = "const all = () => { for (const c of IV.pcs(P)) for (const it of c.items.slice()) PW.lay({ it, from: c }); for (const w of W.gunSlots()) if (w) { for (const sl of Object.keys(w.atts).slice(0, 1)) PW.lay({ as: { w, sl } }); PW.lay({ w }); } PW.lay({ melee: true }); for (const s of Object.keys(P.equip)) if (P.equip[s]) PW.lay({ eq: s }); };";

    // 1. everything laid down, and all of it back where it was: by the button's call, by the screen closed
    const s0 = await kit();
    const a = await J(`PW.open(); ${LAY} all(); IV.changed(P.bag); return { n: PW.laid().length, bag: IV.pcs(P).reduce((n, c) => n + c.items.length, 0), guns: P.weapons.length, bare: P.melee.id, worn: Object.values(P.equip).filter(Boolean).length, over: PW.laid().some((x, i) => PW.laid().some((y, j) => j > i && IV.cellsOf(x).some(([a, b]) => IV.cellsOf(y).some(([c, d]) => x.x + a === y.x + c && x.y + b === y.y + d)))), rows: PW.table().rows };`);
    await sleep(200); const b = await J('const n = PW.back(); IV.changed(P.bag); return n;'), s1 = await p.eval('SEEN()');
    check(a.n > 12 && !a.bag && !a.guns && a.bare === (await p.eval("G.BARE_MELEE || 'fists'")) && !a.worn && !a.over && b === a.n && s1 === s0, `everything laid down (${a.n}, ${a.rows} rows) and taken back: as it was ${s1 === s0 ? '' : '\n  ' + s0 + '\n  ' + s1}`);
    const s2 = await kit(); await p.eval(`(() => { const P = G.player, IV = G.Inv, PW = G.Pawn, W = G.weapons; PW.open(); ${LAY} all(); IV.changed(P.bag); })(); 1`); await sleep(200);
    await p.eval('G.InvUI.close(); 1'); await sleep(200); const s3 = await p.eval('SEEN()');
    check(s3 === s2 && await p.eval('!G.Pawn.laid().length && G.game.run.coins === 500'), 'the screen closed: all of it is back where it was, nothing paid' + (s3 === s2 ? '' : '\n  ' + s2 + '\n  ' + s3));

    // (the blade in the hand, a core on it: taken off, both laid down: the core is on it again and it is still the blade that is held)
    await kit(); const co = await J(`const id = (G.ATTACHMENTS.find((a) => a.slot === 'core' && G.attOk(a, P.melee)) || {}).id; if (!id) return null; P.melee.atts = { core: id }; W.setMelee(); const a = SEEN(); PW.open(); PW.lay({ as: { w: P.melee, sl: 'core' } }); for (const w of W.gunSlots()) if (w) PW.lay({ w }); PW.lay({ melee: true }); const n = PW.laid().length; PW.back(); return { n, a, b: SEEN() };`);
    check(!!co && co.n === 4 && co.a === co.b && /"cur":"m"/.test(co.b), 'the blade held, its core laid down apart from it: fitted again, the blade in the hand' + (co && co.a === co.b ? '' : '\n  ' + JSON.stringify(co)));

    // 2. a save made while it lies there holds it; the area left takes it back
    await kit(); const own0 = await p.eval('OWN()');
    const sv = await J(`PW.open(); ${LAY} all(); const laid = PW.laid().length, own = OWN(), s = JSON.parse(JSON.stringify(G.game.playerSnap())); GM.applyPlayerSnap(s); const left = PW.laid().length, read = OWN(); G.InvUI.close(); return { laid, left, own, read, shut: OWN() };`);
    check(sv.laid > 12 && !sv.left && sv.own === own0 && sv.read === own0 && sv.shut === own0, `a save made with it all on the table and read again: each thing once, the table empty (${sv.laid} laid)` + (sv.read === own0 && sv.shut === own0 ? '' : '\n  ' + own0 + '\n  ' + sv.read + '\n  ' + sv.shut));
    const s4 = await kit();
    await p.eval(`(() => { const P = G.player, IV = G.Inv, PW = G.Pawn; PW.open(); PW.layKind('valuable'); PW.lay({ eq: Object.keys(P.equip).find((s) => P.equip[s]) }); IV.changed(P.bag); G.game.transitioning = false; G.game.enterArea(G.game.area, 'shop'); })(); 1`); await sleep(1500); await p.eval('G.InvUI.close(); 1');
    const s5 = await p.eval('SEEN()'); check(JSON.parse(s5).bag.join() === JSON.parse(s4).bag.join() && JSON.parse(s5).eq.join() === JSON.parse(s4).eq.join(), 'the next area entered with things on the table: they are with you');

    // 2b. another box opened over it (its answer came from the host late): the table is let go of first
    const s8 = await kit(); const ob = await J(`PW.open(); ${LAY} all(); IV.changed(P.bag); const n = PW.laid().length, box = IV.container(4, 3, 'box', 'chest'); G.InvUI.open(box, { pos: P.pos.clone() }); return { n, left: PW.laid().length, box: IV.openCont === box, held: box.items.length, up: G.InvUI.isOpen() };`);
    const s9 = await p.eval('SEEN()'); await p.eval('G.InvUI.close(); 1'); const s10 = await p.eval('SEEN()');
    check(ob.n > 12 && !ob.left && ob.box && ob.up && !ob.held && s9 === s8 && s10 === s8, `another box opened with the table up: all of it back where it was, the box open (${JSON.stringify(ob)})` + (s9 === s8 ? '' : '\n  ' + s8 + '\n  ' + s9));

    // 2c. a new run begun with things on the table: what a new run has, no more (and nothing of the last one comes out of the table later)
    const begin = async () => { await p.eval("G.ui.clearScreen(); G.game.transitioning = false; G.game.startRun({ id: 'normal', lv: 0 }, 0); G.game.dev = { god: true, speed: 1 }; 1"); await p.running(); await sleep(400); };
    await kit(); await p.eval('G.InvUI.close(); 1'); await begin(); const n0 = JSON.parse(await p.eval('OWN()'));
    await kit(); const old = await J(`PW.open(); ${LAY} all(); IV.changed(P.bag); return PW.laid().map((o) => o.uid);`); await begin();
    const nr = await J(`const has = () => [...IV.pcs(P).flatMap((c) => c.items), ...(P.over || []), ...Object.values(P.equip).filter(Boolean)].map((o) => o.uid), left = PW.laid().length, a = has(); PW.open(); const again = PW.laid().length; G.InvUI.close(); return { left, again, a, b: has(), coins: GM.run.coins };`), nw = JSON.parse(await p.eval('OWN()'));
    const count = (L) => L.reduce((s, e) => s + e[1], 0);
    check(old.length > 12 && !nr.left && !nr.again && !old.some((u) => nr.a.includes(u) || nr.b.includes(u)) && count(nw) === count(n0), `a new run begun with ${old.length} things on the table: none of them in it (${count(n0)} things / ${count(nw)}, ${JSON.stringify([nr.left, nr.again])})`);

    // 3. what cannot be laid down says why: a locked piece, bare hands. A class's own ultimate is not for sale
    await kit(); const no = await J("const s = Object.keys(P.equip).find((k) => P.equip[k]); IV.setLock(P, s, true); const m = P.melee; P.melee = W.makeMelee(G.BARE_MELEE || 'fists'); const r = [PW.why({ eq: s }), PW.lay({ eq: s }), !!P.equip[s], PW.why({ melee: true }), PW.lay({ melee: true }), PW.skillOk(0)]; P.melee = m; return r;");
    check(/ロック/.test(no[0]) && !no[1] && no[2] && /素手/.test(no[3]) && !no[4] && no[5] === false, 'a locked piece, bare hands and the class ultimate stay ' + JSON.stringify(no));

    // 3b. a skill's price at the counter is written whole, never 3.1k
    await kit(); await p.eval("(() => { const P = G.player, L = G.SKILLS.filter((s) => !s.ult && G.Pawn.skillValue(G.abilities.makeSlot(s.id)) >= 1000).slice(0, 2); L.forEach((s, i) => { P.skills[i + 1] = G.abilities.makeSlot(s.id); }); G.Pawn.open(); })(); 1"); await sleep(300);
    const sp = await J("return { want: [1, 2].map((i) => P.skills[i] && PW.skillValue(P.skills[i]).toLocaleString('en-US')), said: [1, 2].map((i) => { const e = document.querySelector(`#inv-ui .iv-sk[data-sk='${i}'] .sst`), b = e && e.closest('.sb').getBoundingClientRect(), r = e && e.getBoundingClientRect(); return e ? [e.textContent.trim(), r.left >= b.left && r.right <= b.right] : null; }) };");
    check(sp.said.every((e, i) => e && e[0] === sp.want[i] && e[1]) && sp.want.some((v) => /,/.test(v || '')), 'a skill of a thousand and more: its price whole, inside its cell ' + JSON.stringify(sp));

    // 4. sold: the sum said is the sum paid; a weapon asks once, and its parts can be kept
    await kit(); await p.eval("(() => { const PW = G.Pawn, P = G.player; PW.open(); PW.layKind('valuable'); PW.lay({ w: G.weapons.gunSlots()[1] }); G.Inv.changed(P.bag); })(); 1"); await sleep(250);
    const m0 = await J("const S = PW.sum(); return { v: S.v, attV: S.attV, atts: S.atts.length, said: document.querySelector('#inv-ui .ib-tot > p b').textContent, parts: P.bag.items.filter((o) => o.type === 'att').length };");
    await p.eval("document.querySelector('#inv-ui [data-pw=sell]').click(); 1"); await sleep(120);
    const m1 = await J("const q = document.querySelector('#inv-ui .iv-card .ib-ask'); return { q: !!q, btn: q ? [...q.querySelectorAll('[data-pw]')].map((e) => e.dataset.pw).join() : '', coins: GM.run.coins };");
    await p.eval("document.querySelector('#inv-ui [data-pw=no]').click(); 1"); await sleep(200); const m2 = await J("return { q: !!document.querySelector('#inv-ui .ib-ask'), n: PW.laid().length, coins: GM.run.coins };");
    await p.eval("document.querySelector('#inv-ui [data-pw=sell]').click(); 1"); await sleep(450); await p.eval("document.querySelector('#inv-ui [data-pw=\"a:0\"]').click(); 1"); await sleep(300);
    const m3 = await J("return { coins: GM.run.coins, n: PW.laid().length, guns: P.weapons.length, parts: P.bag.items.filter((o) => o.type === 'att').length };");
    check(m0.said === m0.v.toLocaleString('en-US') && m0.atts > 0 && m1.q && m1.btn === 'a:0,a:1,no' && m1.coins === 500 && !m2.q && m2.n === 5 && m2.coins === 500 && m3.coins === 500 + m0.v - m0.attV && !m3.n && m3.guns === 1 && m3.parts === m0.parts + m0.atts, `sold with a weapon in it: asked once, turned down, then the weapon alone, its parts kept ${JSON.stringify([m0, m1, m2, m3])}`);

    // 5. with the mouse: a thing out of the bag, a worn piece and a gun dragged onto the table; one dragged back onto a cell; the right button's menu
    const s6 = await kit(); await p.eval('G.Pawn.open(); 1'); await sleep(500);
    const mid = (sel, fx, fy) => J(`const e = document.querySelector(${JSON.stringify(sel)}); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.left + r.width * ${fx || 0.5}, y: r.top + r.height * ${fy || 0.5} };`);
    const M = (type, at, o) => p.send('Input.dispatchMouseEvent', Object.assign({ type, x: at.x, y: at.y, button: 'left', buttons: 1, clickCount: 1 }, o));
    const drag = async (from, to) => { const A = await mid(...from), B = await mid(...to); if (!A || !B) return false; await M('mouseMoved', A, { button: 'none', buttons: 0 }); await M('mousePressed', A); for (let i = 1; i <= 8; i++) { await M('mouseMoved', { x: A.x + (B.x - A.x) * i / 8, y: A.y + (B.y - A.y) * i / 8 }); await sleep(16); } await M('mouseReleased', B, { buttons: 0 }); await sleep(350); return true; };
    const ring = await p.eval("G.player.bag.items.find((o) => o.id === 'v_ring').uid"), slot = await p.eval("Object.keys(G.player.equip).find((k) => G.player.equip[k])");
    const d1 = await drag([`#inv-ui .iv-it[data-uid="${ring}"]`], ['#inv-ui .iv-contbody', 0.6, 0.3]), n1 = await p.eval('G.Pawn.laid().length');
    const d2 = await drag([`#inv-ui .iv-eq[data-eq="${slot}"]`, 0.5, 0.35], ['#inv-ui .iv-contbody', 0.5, 0.6]), n2 = await p.eval('G.Pawn.laid().length');
    const d3 = await drag(['#inv-ui .iv-wbox[data-wslot="1"]', 0.4, 0.5], ['#inv-ui .ib-sum', 0.4, 0.5]), n3 = await p.eval('G.Pawn.laid().length');
    check(d1 && d2 && d3 && n1 === 1 && n2 === 2 && n3 === 3, `dragged onto the table: a ring, a worn piece, a gun let go on its frame (${n1}, ${n2}, ${n3})`);
    await p.shot('E:/dev-work/abyssal-descent/out/pawn_table.png').catch(() => 0);
    const d4 = await drag([`#inv-ui .iv-contbody .iv-it[data-uid="${ring}"]`], ['#inv-ui .iv-grid[data-grid="bag"]', 0.93, 0.9]), r4 = await J(`const o = P.bag.items.find((x) => x.uid === ${ring}); return o ? [o.x, o.y, P.bag.cols, P.bag.rows] : null;`);
    check(d4 && !!r4 && r4[0] >= r4[2] - 3, `dragged back onto the bag, where it was let go (${JSON.stringify(r4)})`);
    const at = await mid(`#inv-ui .iv-it[data-uid="${ring}"]`); await M('mouseMoved', at, { button: 'none', buttons: 0 }); await M('mousePressed', at, { button: 'right', buttons: 2 }); await M('mouseReleased', at, { button: 'right', buttons: 0 }); await sleep(350);
    const menu = await J("const m = document.querySelector('.iv-menu'); return m ? [...m.querySelectorAll('[data-i]')].map((e) => e.textContent.trim()) : null;");
    check(!!menu && menu.some((t) => /置く/.test(t)), 'the right button: 置く is in the menu ' + JSON.stringify(menu));
    await p.eval("G.InvUI.close(); 1"); await sleep(200); const s7 = JSON.parse(await p.eval('SEEN()')), s6o = JSON.parse(s6);
    check(s7.eq.join() === s6o.eq.join() && s7.guns.join() === s6o.guns.join() && s7.bag.length === s6o.bag.length && s7.cur === s6o.cur, 'closed: the piece is worn again, the gun is on its key, the bag has all of its things');

    check(!p.errs.length, 'no errors' + (p.errs.length ? ': ' + p.errs.slice(-2).join(' | ').slice(0, 300) : ''));
  } catch (e) { check(false, 'crashed: ' + (e && e.message || e)); }
  finally { ch.close(); srv.close(); }
  console.log(fails.length ? `\nPAWN TABLE TEST FAILED (${fails.length})` : '\nPAWN TABLE TEST PASSED');
  process.exit(fails.length ? 1 : 0);
})();
