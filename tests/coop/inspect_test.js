'use strict';
// A team-mate's equipment (js/coop/inspect.js) and the runs gone down with each friend (js/coop/friendrec.js).
//   seen: in the hall from the room's list on the left, and in a run from the pause menu; what is shown is the one asked's own - its
//   class, guns (their rarity, trait, parts), melee weapon, the five pieces of armour (rarity, enchantments), skills (levels), ultimate -
//   asked through the host either way; the game goes on while it is open in a run; Esc / 閉じる close it; one that does not answer:
//   said so in a few seconds and closed as always; a message of another shape does nothing; a phone opens and closes it too.
//   counted: a run gone down together once on both sides, with the deepest area reached; once whatever happens in it (counted, reloaded,
//   back in); a clear and its difficulty; the line on the friend's card; a friend removed takes its record; an older save without any.
// Players of their own in one browser (?fid=), on the local test line (cdp.js). Sound off.
//   COOP_PORT=n node tests/coop/inspect_test.js            COOP_SHOTS=<folder>: pictures saved there
const path = require('path'), fs = require('fs');
const { serve, launch, sleep } = require('./cdp');
const ROOT = path.resolve(__dirname, '..', '..');
const PORT = +process.env.COOP_PORT || 8871, ORIGIN = `http://127.0.0.1:${PORT}`;
const SHOTS = process.env.COOP_SHOTS || '';
const fails = [];
const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
const AL = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789', rc = () => Array.from({ length: 8 }, () => AL[Math.floor(Math.random() * AL.length)]).join('');
const PREP = `try { G.sfx.setVolume && G.sfx.setVolume(0); G.save.data.settings.volume = 0; } catch (e) {}
  G.game.debug = true;
  // (the players of this test are pages of one browser, so of one save, and the hall's kit of a class is the save's (hallkit.js): a page
  // takes up the kit another page of the save has written, dealt anew - and only the kit's own pieces, so what dress() put on is gone.
  // Here each page is a player of its own: it keeps what it has in hand)
  if (G.Lobby) G.Lobby.redeal = () => {};
  window.play =() => { if (G.game.state !== 'playing') { G.ui.clearScreen(); G.game.state = 'playing'; } return 1; };
  window.ovText = () => { const s = document.querySelector('#screens .insp-hold .nm'); if (s) { const d = document.createElement('div'); d.innerHTML = [...s.querySelectorAll('[data-tip]')].map((e) => e.dataset.tip).join(' '); return (s.textContent + ' ' + d.textContent).replace(/\\s+/g, ' '); } /* (a PC: what is told of a thing pointed at counts too) */ const o = document.getElementById('status-overlay'); return o && !o.classList.contains('hidden') ? o.textContent.replace(/\\s+/g, ' ') : ''; };
  window.card = (c) => { const e = document.querySelector('.nf-row[data-c="' + c + '"]'); return e ? e.textContent.replace(/\\s+/g, ' ') : ''; };
  // (what a snapshot says, as the ids the other side should see)
  window.ids = (d) => d ? JSON.stringify({ k: d.k, w: d.w.map((x) => x[0] + '|' + x[1].join(',')), m: d.m && d.m[0], a: d.a.map((x) => x ? x[0] + '|' + x[1].map((e) => e[0] + ':' + e[1]).join(',') : '-'), s: d.s.map((x) => x ? x[0] + ':' + x[1] : '-') }) : '';
  window.seen = (o) => o ? JSON.stringify({ k: o.k, w: o.w.map((x) => x.def.id + '|' + Object.keys(G.ATT_SLOTS).map((sl) => x.atts[sl]).filter(Boolean).join(',')), m: o.m && o.m.def.id, a: o.a.map((x) => x ? x.id + '|' + x.ench.map((e) => e.id + ':' + e.v).join(',') : '-'), s: o.s.map((x) => x ? x.def.id + ':' + x.lv : '-') }) : '';
  // (armour of each part, some with enchantments, and a skill raised: something to see)
  window.dress = () => { const P = G.player, pick = (s, r) => G.ARMOR.find((a) => a.slot === s && a.rarity === r) || G.ARMOR.find((a) => a.slot === s);
    const en = G.ENCHANTS.filter((e) => !e.perEl);
    P.equip.head = { type: 'armor', id: pick('head', 'epic').id, ench: [{ id: en[0].id, v: 6 }, { id: en[1].id, v: 4 }, { id: en[2].id, v: 3 }] };
    P.equip.chest = { type: 'armor', id: pick('chest', 'rare').id, ench: [{ id: en[3].id, v: 5 }, { id: en[4].id, v: 2 }], dur: 40 };
    P.equip.feet = { type: 'armor', id: pick('feet', 'uncommon').id, ench: [{ id: en[5].id, v: 7 }], broken: true, dur: 0 };
    P.weapons[1] = G.weapons.make('s_swarm'); // (a legendary whose trait has its own numbers: told on the sheet with them)
    const s = P.skills.find((x, i) => i > 0 && x); if (s) s.lv = 4; return 1; }; 1`;
(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000);
  const pages = [];
  const J = async (p, expr) => JSON.parse(await p.eval(`JSON.stringify((() => { ${expr} })())`));
  const open = async (fid, extra) => {
    const p = await ch.page(`${ORIGIN}/index.html?hall=1&${extra || 'pc=1'}&fid=${fid}`); pages.push(p);
    await p.until(`window.G && G.Coop && G.Lobby && G.Lobby.active && CoopNet.station.state === 'up' && CoopNet.station.id === '${fid}'`, 150000);
    await p.booted(); await p.eval(PREP); return p;
  };
  const shot = async (p, name, w, h, mobile) => {
    if (!SHOTS) return;
    fs.mkdirSync(SHOTS, { recursive: true });
    await p.send('Emulation.setDeviceMetricsOverride', { width: w || 1600, height: h || 900, deviceScaleFactor: 1, mobile: !!mobile });
    await p.frames(8); await sleep(500);
    await p.shot(path.join(SHOTS, name));
    if (!mobile) { await p.send('Emulation.clearDeviceMetricsOverride'); await p.frames(2); }
    console.log('     picture', name);
  };
  const A = rc(), B = rc(), C = rc();
  try {
    // ---- three friends of B's; A's record from before the runs were counted (none), B's a broken one ----
    const seed = await ch.page(ORIGIN + '/css/style.css');
    await seed.until("document.readyState === 'complete'", 20000);
    await seed.eval(`(() => { const nm = { '${A}': 'アオ', '${B}': 'ベニ', '${C}': 'クロ' };
      for (const k in nm) localStorage.setItem('abyss_coop_name@' + k, nm[k]);
      const f = (me, list, more) => localStorage.setItem('abyss_friends_v1@' + me, JSON.stringify(Object.assign({ code: me, list: list.map(([c, n]) => ({ c, n, st: 'ok', at: 1 })), pol: 'open', recent: [], block: [] }, more || {})));
      f('${A}', [['${B}', 'ベニ']]); f('${B}', [['${A}', 'アオ'], ['${C}', 'クロ']], { fr: 'x' }); f('${C}', [['${B}', 'ベニ']]); return 1; })()`);
    await seed.close();
    const b = await open(B), a = await open(A);
    check(await a.eval(`G.Coop.FriendRec.get('${B}') === null && G.Coop.FriendRec.text('${B}') === ''`) && await b.eval(`G.Coop.FriendRec.get('${A}') === null`), 'an older record (none, or of another shape): nothing counted, no line, no error');
    await a.eval(`G.Coop.Friends.join('${B}'); 1`);
    await a.until("G.Coop.role === 'guest' && G.Coop._inRoom && G.Coop.hall", 60000);
    await a.eval(PREP);
    await b.until('G.Coop.players.size === 2', 15000).catch(() => {});
    await b.eval('play(); dress()'); await a.eval('play(); dress()');    await b.until("document.querySelectorAll('#coop-hall .hl-p:not(.empty)').length === 2", 10000).catch(() => {});

    // ---- 1. in the hall: A sees B's, from the room's list ----
    await a.until("document.querySelectorAll('#coop-hall .hl-p:not(.empty)').length === 2", 10000).catch(() => {});
    await a.eval("[...document.querySelectorAll('#coop-hall .hl-p:not(.empty)')].find((r) => !r.classList.contains('me')).click(); 1");
    await a.until('!!G.Coop.Inspect.last', 8000).catch(() => {});
    const want1 = await b.eval('ids(G.Coop.Inspect.snap())'), got1 = await a.eval('seen(G.Coop.Inspect.last)');
    check(want1 && want1 === got1, 'the hall: A asked from the list sees B\'s own equipment (class, guns and parts, melee, armour and enchantments, skills and levels) ' + got1.slice(0, 300));
    const t1 = await a.eval('ovText()'), names1 = await J(b, "const P = G.player; return { w: P.weapons.map((w) => w.def.name), a: Object.values(P.equip).filter(Boolean).map((it) => G.ARMOR_BY_ID[it.id].name), c: G.Classes.of(P.cls).name, u: P.skills[0].def.name };");
    check(names1.w.every((n) => t1.includes(n)) && names1.a.every((n) => t1.includes(n)) && t1.includes(names1.c) && t1.includes(names1.u) && /アルティメット/.test(t1) && /仲間の装備/.test(t1) && /ベニ/.test(t1), 'the sheet names them: guns, armour, class, the ultimate ' + JSON.stringify(names1));
    check(t1.includes(await a.eval("G.traitInfo(G.WEAPON_BY_ID.s_swarm).desc")) && /75%/.test(t1), 'a gun\'s trait is told with its own numbers (蜂の巣: 75%, 4 bounces)');
    check(!/ビルド|ULT\b/.test(t1) && await a.eval("G.game.state === 'modal'"), 'no 「ビルド」 or a shortened アルティメット on it; the hall held under it as its stations hold it');
    await shot(a, 'progress_1_inspect_hall_pc.png');
    await a.eval("window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', key: 'Escape', bubbles: true })); 1");
    await sleep(300);
    check(await a.eval("!G.Coop.Inspect.isOpen() && document.getElementById('status-overlay').classList.contains('hidden') && G.Lobby.active"), 'Esc closes it: back in the hall');
    // (a PC with the pointer out of the view's lock - headless never holds it: a team-mate's line takes a real mouse press, nothing
    // lies over it, and the sheet opens)
    {
      // (a PC's window: the headless default is too low for the list, which stands up from the bottom)
      await a.send('Emulation.setDeviceMetricsOverride', { width: 1600, height: 900, deviceScaleFactor: 1, mobile: false }); await a.frames(4);
      await a.eval('play(); G.Coop.Inspect.last = null; 1'); await sleep(300);
      const pt = await J(a, "const row = [...document.querySelectorAll('#coop-hall .hl-p:not(.empty)')].find((x) => !x.classList.contains('me')), r = row.getBoundingClientRect(), x = Math.round(r.left + r.width / 2), y = Math.round(r.top + r.height / 2), top = document.elementFromPoint(x, y); return { x, y, top: !!top && row.contains(top), pe: getComputedStyle(row).pointerEvents };");
      for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) await a.send('Input.dispatchMouseEvent', { type, x: pt.x, y: pt.y, button: type === 'mouseMoved' ? 'none' : 'left', clickCount: 1 });
      await a.until('!!G.Coop.Inspect.last', 8000).catch(() => {});
      await sleep(300);
      const al = await J(a, "return { open: G.Coop.Inspect.isOpen(), got: !!G.Coop.Inspect.last, st: G.game.state };");
      check(pt.top && pt.pe === 'auto' && al.open && al.got && al.st === 'modal', 'a PC, the pointer out: a team-mate\'s line pressed with the mouse opens the sheet ' + JSON.stringify([pt, al]));
      await a.eval("window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', key: 'Escape', bubbles: true })); 1"); await sleep(300);
      check(await a.eval('!G.Coop.Inspect.isOpen() && G.Lobby.active'), 'and Esc closes it as before');
      await a.send('Emulation.clearDeviceMetricsOverride'); await a.frames(2);
    }

    // ---- 2. a phone: C opens it and closes it with its button ----
    const c = await open(C, 'mobile=1');
    await c.eval(`G.Coop.Friends.join('${B}'); 1`);
    await c.until("G.Coop.role === 'guest' && G.Coop._inRoom && G.Coop.hall", 60000);
    await c.eval(PREP); await c.eval('play()');
    await c.until('G.Coop.players.size === 3', 10000).catch(() => {});
    // (what C is to see is what B carries when C asks: the same as A saw, B having kept it - PREP)
    const wantC = await b.eval('ids(G.Coop.Inspect.snap())');
    await c.eval('G.Coop.Inspect.open(0); 1');
    await c.until('!!G.Coop.Inspect.last', 8000).catch(() => {});
    { const gotC = await c.eval('seen(G.Coop.Inspect.last)');
      check(gotC === wantC && wantC === want1, 'a phone (C) sees the same of B' + (gotC === wantC && wantC === want1 ? '' : ' - B carries ' + wantC + ' / C sees ' + gotC + ' / A saw ' + want1)); }
    await shot(c, 'progress_2_inspect_hall_phone.png', 844, 390, true);
    await c.until("(() => { const b = document.getElementById('insp-close'); return !!b && b.getBoundingClientRect().height > 0; })()", 5000).catch(() => {});
    // (measured on a screen of a phone's size: the page is drawn smaller in a small window)
    await c.send('Emulation.setDeviceMetricsOverride', { width: 844, height: 390, deviceScaleFactor: 1, mobile: true }); await c.frames(6);
    const btn = await J(c, "const b = document.getElementById('insp-close'), r = b ? b.getBoundingClientRect() : {}, o = document.getElementById('status-overlay'); return { w: r.width, h: r.height, in: r.right <= innerWidth && r.bottom <= innerHeight && r.left >= 0 && r.top >= 0, open: G.Coop.Inspect.isOpen(), ov: o.className + ' ' + (o.getAttribute('style') || ''), st: G.game.state, vw: innerWidth + 'x' + innerHeight };");
    check(btn.in && btn.h >= 40 && btn.w >= 44, 'its 閉じる button on the screen, big enough to press ' + JSON.stringify(btn));
    await c.send('Emulation.clearDeviceMetricsOverride'); await c.frames(2);
    await c.eval("document.getElementById('insp-close').click(); 1"); await sleep(300);
    check(await c.eval('!G.Coop.Inspect.isOpen()'), 'the phone closes it with the button');
    // (A asks C through the host: a guest's own answer passed on)
    await a.eval('play(); G.Coop.Inspect.last = null; G.Coop.Inspect.open(2); 1');
    await a.until('!!G.Coop.Inspect.last', 8000).catch(() => {});
    check(await a.eval('seen(G.Coop.Inspect.last)') === await c.eval('ids(G.Coop.Inspect.snap())'), 'a guest asks another guest: passed on by the host, answered by the one asked');
    await a.eval('G.Coop.Inspect.close(); play()');
    await c.eval('G.Coop.quit(); 1').catch(() => {});
    await c.close(); pages.splice(pages.indexOf(c), 1);
    await b.until('G.Coop.players.size === 2', 70000).catch(() => {});

    // ---- 3. one that does not answer; messages of another shape ----
    await b.eval('G.Coop.Inspect.mute = true; 1');
    await a.eval('G.Coop.Inspect.last = null; G.Coop.Inspect.open(0); 1');
    const bad = await J(a, `const H = G.Coop.handlers, I = G.Coop.Inspect; let e = '';
      try { H.ba(null, 0); H.ba({ t: 'ba' }, 0); H.ba({ t: 'ba', q: 'x', d: 5 }, 0); H.bq({ t: 'bq' }, 0); H.bq({ t: 'bq', q: 1, fr: 'z' }, 0);
        const o = I.take({ k: {}, w: [[1, 2, 3], 'x', ['nope']], m: [5], a: 'x', s: [null, [5], ['zz', 'q']], pk: 7 });
        if (!o || o.w.length || o.m || o.s.some(Boolean) || o.a.some(Boolean)) e = 'take kept something: ' + JSON.stringify(o);
        if (I.take('x') !== null || I.take([1]) !== null) e += ' not null';
      } catch (x) { e = String(x); } return e;`);
    check(bad === '', 'messages of another shape: nothing taken, nothing thrown ' + bad);
    await sleep(4600);
    const mt = await a.eval('ovText()');
    check(/見られなかった/.test(mt) && await a.eval('G.Coop.Inspect.isOpen() && !G.Coop.Inspect.last'), 'B does not answer: in a few seconds the sheet says it could not be seen ' + mt.slice(0, 80));
    await a.eval("document.getElementById('insp-close').click(); 1"); await sleep(300);
    check(await a.eval('!G.Coop.Inspect.isOpen() && G.Lobby.active'), 'and it closes as always');
    await b.eval('G.Coop.Inspect.mute = false; 1');

    // ---- 4. a run: B (the host) asks A from the pause menu; the game goes on meanwhile ----
    await b.eval("G.Lobby.setDiff({ id: 'hard', lv: 0 }); G.Coop.begin(); 1");
    await b.running(null, 90000); await a.until("G.Coop.live && !!G.game.run && !G.game.run.lobby && G.Coop.fpOk !== undefined", 90000); await a.running(null, 90000);
    for (const p of [a, b]) await p.eval('G.game.dev = { god: true, speed: 1 }; play()');
    await a.eval('dress(); 1');
    await b.eval('G.game.state = "paused"; G.ui.pause(); 1');
    check(await b.eval("!!document.querySelector('#insp-pz [data-insp=\"1\"]') && /仲間の装備[\\s\\S]*アオ/.test(document.getElementById('insp-pz').textContent)"), 'the pause menu in a run: a button for each team-mate (アオ の装備を見る)');
    await b.eval("G.Coop.Inspect.last = null; document.querySelector('#insp-pz [data-insp=\"1\"]').click(); 1");
    await b.until('!!G.Coop.Inspect.last', 8000).catch(() => {});
    check(await b.eval('seen(G.Coop.Inspect.last)') === await a.eval('ids(G.Coop.Inspect.snap())'), 'the host asks a guest in a run: the guest\'s own equipment');
    const t0 = await b.eval('G.game.time'); await sleep(1500);
    check(await b.eval(`G.game.time > ${t0} + 0.5 && G.game.state === 'modal' && G.Coop.Inspect.isOpen()`), 'the game goes on while it is open (a shared run does not stop)');
    await shot(b, 'progress_3_inspect_run_pc.png');
    await b.eval("window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', key: 'Escape', bubbles: true })); 1"); await sleep(300);
    check(await b.eval("!G.Coop.Inspect.isOpen() && !!document.getElementById('p-resume')"), 'Esc: back to the pause menu it was opened from');
    await b.eval('play()');
    // (the guest asks the host from its pause menu)
    await a.eval("G.game.state = 'paused'; G.ui.pause(); G.Coop.Inspect.last = null; document.querySelector('#insp-pz [data-insp=\"0\"]').click(); 1");
    await a.until('!!G.Coop.Inspect.last', 8000).catch(() => {});
    check(await a.eval('seen(G.Coop.Inspect.last)') === await b.eval('ids(G.Coop.Inspect.snap())'), 'the guest asks the host in a run: the host\'s own');
    await a.eval('G.Coop.Inspect.close(true); play()');
    // (the pause menu's status sheet in a shared run: drawn in its overlay, not in #screens - it stays up, core.js unstick sees it as a screen)
    await a.eval("G.game.state = 'paused'; G.ui.pause(); document.getElementById('p-status').click(); 1");
    const tS = await a.eval('G.game.time'); await sleep(2500);
    const st = await J(a, "return { open: G.ui.statusOpen(), state: G.game.state, back: !!document.getElementById('st-back') };");
    check(st.open && st.state === 'paused' && st.back && await a.eval(`G.game.time > ${tS} + 0.5`), 'the status sheet from the pause menu in a run stays up (the game going on meanwhile) ' + JSON.stringify(st));
    await a.eval("document.getElementById('st-back').click(); 1"); await sleep(300);
    check(await a.eval("!G.ui.statusOpen() && !!document.getElementById('p-resume')"), 'its back button: the pause menu again');
    await a.eval('play()');

    // ---- 5. the runs together: run 1 down to area 2, everyone down ----
    await b.eval("G.ui.clearScreen(); G.game.state = 'playing'; G.game.transitioning = false; G.game.enterArea(2, 'combat'); 1");
    await a.until('G.game.area === 2 && !G.game.transitioning', 90000); await b.running(null, 90000); await a.running(null, 90000);
    for (const p of [a, b]) await p.eval('play()');
    await sleep(2500);
    await b.eval("G.Coop.send({ t: 'wipe' }); G.Coop.ended('全滅', 'テスト'); 1");
    await a.until("!!document.getElementById('coop-tohall')", 20000).catch(() => {});
    const r1a = await a.eval(`JSON.stringify(G.Coop.FriendRec.get('${B}'))`), r1b = await b.eval(`JSON.stringify(G.Coop.FriendRec.get('${A}'))`);
    check(/"n":1,"a":2/.test(r1a) && /"n":1,"a":2/.test(r1b), 'a run gone down together and lost: once on both sides, the deepest area 2 ' + r1a + ' ' + r1b);
    check(await a.eval(`JSON.parse(localStorage.getItem('abyss_friends_v1@${A}')).fr['${B}'].n === 1`), 'kept in the friends\' record of the save');
    // (the result screen's way back, and the hall's leaving of a run: not counted again)
    for (const p of [b, a]) { await p.eval("document.getElementById('coop-tohall').click(); 1"); await p.until('G.Coop.hall && G.Lobby.active', 30000); await p.eval('play()'); }
    check(/"n":1/.test(await a.eval(`JSON.stringify(G.Coop.FriendRec.get('${B}'))`)), 'back in the hall: still once');

    // ---- 6. run 2: counted, then A's page loaded again and back in; cleared ----
    await sleep(1500);
    await b.eval('G.Coop.begin(); 1');
    await b.running(null, 90000); await a.until("G.Coop.live && !!G.game.run && !G.game.run.lobby && G.Coop.fpOk !== undefined", 90000); await a.running(null, 90000);
    for (const p of [a, b]) await p.eval('G.game.dev = { god: true, speed: 1 }; play()');
    await sleep(2500);
    await a.eval('G.Coop.FriendRec.count(); 1');
    check(/"n":2/.test(await a.eval(`JSON.stringify(G.Coop.FriendRec.get('${B}'))`)), 'run 2 counted once it is under way: 2');
    await a.eval('window.__old = 1; G.Coop.rejoin(); 1');
    await a.until('!window.__old && window.G && G.Coop && G.Coop.live && !!G.game.run && !G.game.run.lobby && G.Coop.fpOk !== undefined', 120000);
    await a.booted(); await a.eval(PREP); await a.running(null, 90000); await a.eval('G.game.dev = { god: true, speed: 1 }; play()');
    await sleep(2500);
    const diff = await b.eval('G.Run.cur.id');
    await b.eval('G.game.victory(); 1');
    await a.until('G.game.won', 20000).catch(() => {});
    await sleep(500);
    const r2a = await J(a, `return G.Coop.FriendRec.get('${B}');`), r2b = await J(b, `return G.Coop.FriendRec.get('${A}');`);
    check(r2a && r2a.n === 2 && r2b && r2b.n === 2, 'back in after a reload, then cleared: still 2 on both sides ' + JSON.stringify([r2a, r2b]));
    check(r2a && r2a.d === diff && r2b && r2b.d === diff, 'the clear kept with its difficulty (' + diff + ')');
    for (const p of [a, b]) await p.eval("document.getElementById('v-title') && document.getElementById('v-title').click(); 1");
    await a.until('G.Coop.hall && G.Lobby.active', 30000).catch(() => {});
    await a.eval("play(); G.Lobby.open('bell'); 1");
    await a.until(`/一緒に 2 回/.test(card('${B}'))`, 10000).catch(() => {});
    const line = await a.eval(`card('${B}')`);
    const dn = await a.eval(`G.Run.DIFFS['${diff}'].name`);
    // (the line in one, as a phone's list has it - the deepest area with the difficulty it was reached on: friendrec.js FR.text; here the
    // list says how often, the rest stands at the right, the numbers with their difficulties: js/coop/nuifriends.js)
    const tx = await a.eval(`G.Coop.FriendRec.text('${B}')`);
    const rec = await J(a, `const e = document.querySelector('.nf-row[data-c="${B}"]'); if (e) e.click(); return { nm: (document.querySelector('#nf-one .nf-head b') || {}).textContent, n: [...document.querySelectorAll('#nf-one .fp-num')].map((x) => ['small', 'b', 'em'].map((q) => (x.querySelector(q) || {}).textContent || '').join(' ')) };`);
    check(new RegExp('一緒に 2 回\\s*最深 ' + dn + '・エリア 2\\s*クリア ' + dn).test(tx), 'the friend\'s record in a line: 一緒に 2 回　最深 ' + dn + '・エリア 2　クリア ' + dn + ' — ' + tx);
    check(/ベニ/.test(line) && /一緒に 2 回/.test(line) && rec.nm === 'ベニ' && rec.n.includes('一緒に潜った回数 2 ') && rec.n.includes('一緒にクリア 1 ' + dn) && rec.n.includes('最深のエリア 2 ' + dn), 'the friend\'s card and its record at the right: ' + line + ' — ' + JSON.stringify(rec));
    await shot(a, 'progress_4_friend_record.png', 1600, 900);
    // ---- 7. a friend removed: its record goes ----
    await a.eval(`G.Coop.Friends.remove('${B}'); 1`);
    check(await a.eval(`G.Coop.FriendRec.get('${B}') === null && !(JSON.parse(localStorage.getItem('abyss_friends_v1@${A}')).fr || {})['${B}']`), 'a friend removed: its record removed with it');

    const errs = [];
    for (const p of pages) { const es = p.errs.filter((t) => !/peerjs|cdn\.jsdelivr|favicon/i.test(t)); if (es.length) errs.push(es.slice(0, 3).join(' | ')); }
    check(!errs.length, 'no errors on the pages ' + errs.join(' / ').slice(0, 600));
  } catch (e) { console.error(e); fails.push(String(e.message || e)); }
  finally { ch.close(); srv.close(); }
  console.log(fails.length ? `\nINSPECT TEST FAILED (${fails.length})` : '\nINSPECT TEST PASSED');
  process.exit(fails.length ? 1 : 0);
})();
