'use strict';
// Friends (js/coop/friends.js, the knock in core.js, the station in net.js): the code made once and kept; the code box (too short, your
// own, an invite link pasted, typed wide); a request to one not open, sent when it opens; nothing told of you but that it came, until it is
// taken; taken from its notice: friends on both sides, names and all; who is where in the list; a call, and joining from its notice; one
// who is not a friend turned away; another build seen in the list and not joined; the rule of the door - nobody, asked first (refused,
// then let in), a friend's friend vouched for by the friend in the room; the people met kept to ask later; a run under way joined by a
// friend's friend, with the run's state (the gates seen, the enrage, the count of runs once); back after a reload with what it had a moment
// before (coins, the free reroll spent); and a friend's solo run joined from the next area on.
// A friend's own page (friendrec.js): opened from its card and back; what each says of itself, come and shown (and its part not shown
// before it has come); a record of the first form shown as 以前の記録; a run cleared together counted by its difficulty, the latest runs;
// a friend removed takes its record with it.
// Players of their own in one browser (?fid=), on the local test line (cdp.js). Sound off.
//   COOP_PORT=n node tests/coop/friends_test.js            COOP_SHOTS=<folder>: pictures saved there   COOP_CDP=n: the browser's port
const path = require('path'), fs = require('fs');
const { serve, launch, sleep } = require('./cdp');
const ROOT = path.resolve(__dirname, '..', '..');
const PORT = +process.env.COOP_PORT || 8863, ORIGIN = `http://127.0.0.1:${PORT}`;
const SHOTS = process.env.COOP_SHOTS || '';
const fails = [];
const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
const AL = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789', rc = () => Array.from({ length: 8 }, () => AL[Math.floor(Math.random() * AL.length)]).join('');
const show = (c) => c.slice(0, 4) + '-' + c.slice(4);
const wide = (s) => s.replace(/[A-Za-z0-9-]/g, (ch) => (ch === '-' ? '－' : String.fromCharCode(ch.charCodeAt(0) + 0xFEE0)));
const PREP = `try { G.sfx.setVolume && G.sfx.setVolume(0); G.save.data.settings.volume = 0; } catch (e) {}
  G.game.debug = true;
  window.play = () => { if (G.game.state !== 'playing') { G.ui.clearScreen(); G.game.state = 'playing'; } return 1; };
  window.note = (re) => [...document.querySelectorAll('#fr-notes .fr-n')].find((n) => re.test(n.textContent)) || null;
  window.pick = (re, i) => { const n = note(re); if (!n) return 0; n.querySelector('[data-i="' + (i || 0) + '"]').click(); return 1; };
  window.card = (c) => { const e = document.querySelector('.nf-row[data-c="' + c + '"]'); return e ? e.textContent.replace(/\\s+/g, ' ') : ''; };
  window.err = () => (document.getElementById('cl-err') || {}).textContent || ''; 1`;
(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(+process.env.COOP_CDP || PORT + 1000); // (COOP_CDP: the browser's port, when PORT + 1000 is not to be used)
  const pages = [];
  const J = async (p, expr) => JSON.parse(await p.eval(`JSON.stringify((() => { ${expr} })())`));
  // a player of its own, standing in its hall, its station up
  const open = async (fid, extra) => {
    const p = await ch.page(`${ORIGIN}/index.html?hall=1&pc=1&fid=${fid}${extra || ''}`); pages.push(p);
    await p.until(`window.G && G.Coop && G.Lobby && G.Lobby.active && CoopNet.station.state === 'up' && CoopNet.station.id === '${fid}'`, 150000);
    await p.booted(); await p.eval(PREP); return p;
  };
  // a page sent on to another address by the game itself: its new page up (a marker set before is gone)
  const fresh = async (p, cond, ms) => { await p.until(`!window.__old && window.G && G.Coop && G.Lobby && ${cond}`, ms || 120000); await p.booted(); await p.eval(PREP); };
  const shot = async (p, name) => {
    if (!SHOTS) return;
    fs.mkdirSync(SHOTS, { recursive: true });
    await p.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
    await p.frames(6); await sleep(300);
    await p.shot(path.join(SHOTS, name));
    await p.send('Emulation.clearDeviceMetricsOverride'); await p.frames(2);
    console.log('     picture', name);
  };
  const A = rc(), B = rc(), C = rc(), D = rc(), E = rc(), X = rc(), Y = rc();
  try {
    // ---- names, and D and E friends already (their lists kept before either page is up) ----
    const seed = await ch.page(ORIGIN + '/css/style.css');
    await seed.until("document.readyState === 'complete'", 20000);
    await seed.eval(`(() => { const nm = { '${A}': 'アオ', '${B}': 'ベニ', '${C}': 'クロ', '${D}': 'ダイ', '${E}': 'エン', '${X}': 'ゼン' };
      for (const k in nm) localStorage.setItem('abyss_coop_name@' + k, nm[k]);
      const f = (me, o, n) => localStorage.setItem('abyss_friends_v1@' + me, JSON.stringify({ code: me, list: [{ c: o, n, st: 'ok', at: 1 }], pol: 'open', recent: [], block: [] }));
      f('${D}', '${E}', 'エン'); f('${E}', '${D}', 'ダイ');
      // (D: a friend never open, Y, and a record of it in the first form - runs and the deepest area only)
      const d = JSON.parse(localStorage.getItem('abyss_friends_v1@${D}')); d.list.push({ c: '${Y}', n: 'ユウ', st: 'ok', at: 2 }); d.fr = { '${Y}': { n: 3, a: 7, r: 'x:1', t: Date.now() - 864e5 } };
      localStorage.setItem('abyss_friends_v1@${D}', JSON.stringify(d)); return 1; })()`);
    await seed.close();

    // ---- 1. the code: made once, kept ----
    const p0 = await ch.page(`${ORIGIN}/index.html?hall=1`);
    await p0.until("window.G && G.Coop && G.Lobby.active && CoopNet.station.state === 'up'", 150000);
    const c0 = await p0.eval('G.Coop.Friends.code()');
    check(/^[ABCDEFGHJKMNPQRSTUVWXYZ2-9]{8}$/.test(c0) && await p0.eval(`CoopNet.station.id === '${c0}' && JSON.parse(localStorage.getItem('abyss_friends_v1')).code === '${c0}'`), 'a friend code made (8 of letters and digits that cannot be mistaken), the station at it, kept ' + c0);
    // (the hall's address is tidied once it is up: opened again by its own address)
    await p0.eval("window.__old = 1; location.href = '/index.html?hall=1'; 1").catch(() => {});
    await p0.until("!window.__old && window.G && G.Coop && G.Lobby.active && CoopNet.station.state === 'up'", 150000);
    check(await p0.eval('G.Coop.Friends.code()') === c0, 'the page again: the same code');
    await p0.close();

    // ---- 2. the code box ----
    const a = await open(A);
    check(await a.eval("G.Coop.Friends.request('AB2') === '8文字のコードを入力' && G.Coop.Friends.request('" + A + "') === '自分のコード' && G.Coop.Friends.list().length === 0"), 'the code box: too short / your own code, said, nothing kept');
    await a.eval("G.Lobby.open('bell'); 1");
    await a.until("!!document.getElementById('fr-add')", 5000);
    // (an invite link pasted whole, in small letters: its code taken out; B is not open yet)
    await a.eval(`document.getElementById('fr-add').value = 'https://example.org/abyssal-descent/index.html?f=${B.toLowerCase()}'; document.getElementById('fr-req').click(); 1`);
    // (a code typed wide, with its hyphen)
    await a.eval(`document.getElementById('fr-add').value = '${wide(show(C).toLowerCase())}'; document.getElementById('fr-req').click(); 1`);
    await sleep(2200);
    const l0 =await J(a, `return G.Coop.Friends.list().map((e) => e.c + ':' + e.st + ':' + e.n);`);
    check(l0.includes(`${B}:out:`) && l0.includes(`${C}:out:`), 'an invite link pasted and a code typed wide: both asked, kept as asked ' + JSON.stringify(l0));
    check(/開いていない/.test(await a.eval("document.getElementById('toasts').textContent")) && /申請中/.test(await a.eval("document.getElementById('screens').textContent")), 'not open now: said, kept under 申請中 to be sent when it is');
    await shot(a, 'progress_10_friends_asked.png');

    // ---- 3. the request reaches B when B opens: nothing of B told back until taken ----
    const b = await open(B);
    await b.until('!!note(/からフレンド申請/)', 30000).catch(() => {});
    check(await b.eval('!!note(/アオ からフレンド申請/)'), 'B opens: the request waiting for it arrives (its notice: アオ からフレンド申請)');
    await shot(b, 'progress_11_request_notice.png');
    const bl = await J(b, `return G.Coop.Friends.list().map((e) => e.c + ':' + e.st + ':' + e.n);`);
    check(bl.includes(`${A}:in:アオ`), 'B keeps it as a request to answer ' + JSON.stringify(bl));
    check(await a.eval(`(() => { const e = G.Coop.Friends.list().find((x) => x.c === '${B}'); return e && e.st === 'out' && e.n === ''; })()`), 'A knows nothing of B yet (no name, no state): only that it came');
    await b.eval('pick(/からフレンド申請/, 0)');
    await a.until(`(() => { const e = G.Coop.Friends.list().find((x) => x.c === '${B}'); return e && e.st === 'ok' && e.n === 'ベニ'; })()`, 15000).catch(() => {});
    check(await a.eval(`G.Coop.Friends.isFriend('${B}') && G.Coop.Friends.list().find((x) => x.c === '${B}').n === 'ベニ'`) && await b.eval(`G.Coop.Friends.isFriend('${A}')`), 'taken from its notice: friends on both sides, each with the other\'s name');

    // ---- 4. who is where; a call, and joining from it ----
    await a.until(`/降下口にいる/.test(card('${B}'))`, 20000).catch(() => {});
    check(/ベニ/.test(await a.eval(`card('${B}')`)) && /降下口にいる/.test(await a.eval(`card('${B}')`)) && await a.eval(`!!document.querySelector('.nf-row[data-c="${B}"] [data-go]')`), 'A\'s list: ベニ, in its hall, a 参加する button ' + await a.eval(`card('${B}')`));
    await shot(a, 'progress_12_friends_list.png');
    // (what each says of itself came with the asking: A's of B, B's of A)
    await a.until(`!!(G.Coop.FriendRec.raw('${B}') || {}).i`, 20000).catch(() => {});
    await b.until(`!!(G.Coop.FriendRec.raw('${A}') || {}).i`, 20000).catch(() => {});
    check(await a.eval(`!!(G.Coop.FriendRec.raw('${B}') || {}).i`) && await b.eval(`!!(G.Coop.FriendRec.raw('${A}') || {}).i`), 'what each says of itself came with the asking, both ways');
    check(await a.eval(`!!G.Coop.FriendRec.raw('${B}').fs && !!G.Coop.FriendRec.raw('${B}').so`) && await b.eval(`!!G.Coop.FriendRec.raw('${A}').fs`), 'the day they became friends kept on both sides, and when it was last seen open');
    await a.eval(`document.querySelector('.nf-row[data-c="${B}"] .nf-w').click(); 1`);
    await a.until("!!document.querySelector('#nf-one .nf-head b')", 5000).catch(() => {});
    const pg = await J(a, `const v = document.getElementById('nf-one'); return v ? { nm: v.querySelector('.nf-head b').textContent, st: v.querySelector('.nf-head span').textContent, go: !!v.querySelector('[data-go]'), call: !!v.querySelector('[data-call]'), me: /ベニ の記録/.test(v.textContent), sig: document.querySelector('.nf-row.on').dataset.c, rm: !!v.querySelector('[data-rm]'), nums: v.querySelectorAll('.fp-num').length, rows: [...v.querySelectorAll('.fp-tab tbody th')].map((e) => e.textContent) } : null;`);
    check(pg && pg.nm === 'ベニ' && /降下口にいる/.test(pg.st) && pg.go && pg.call && pg.rm && pg.sig === B, 'a line pressed: its record at the right - the name, what it is doing, 参加する / 招待, フレンドから消す ' + JSON.stringify(pg));
    check(pg && pg.me && pg.nums >= 4 && pg.rows.join(',') === 'イージー,ノーマル,ハード', 'on it: the numbers, each difficulty (nothing yet: — ), and what B says of itself ' + JSON.stringify(pg && pg.rows));
    await shot(a, 'progress_12b_friend_page.png');
    check(await a.eval(`!!document.getElementById('fr-body') && !!document.querySelector('.nf-row[data-c="${B}"]') && !!document.getElementById('fr-back')`), 'the list stays beside it');
    await a.eval('G.Coop.Friends.close(); play()');
    await b.eval(`G.Coop.Friends.call('${A}'); 1`);
    await a.until('!!note(/から招待/)', 15000).catch(() => {});
    check(await a.eval('!!note(/ベニ から招待/)'), 'B calls: A gets a notice (ベニ から招待) with 参加する');
    await shot(a, 'progress_13_called.png');
    await a.eval('pick(/から招待/, 0)');
    await a.until("G.Coop.role === 'guest' && G.Coop._inRoom && G.Coop.hall", 60000);
    await b.until('G.Coop.players.size === 2', 15000).catch(() => {});
    check(await b.eval("G.Coop.role === 'host' && G.Coop.players.size === 2 && G.Coop.inRoom()") && await a.eval(`G.Coop.code === '${B}' && G.Coop.players.size === 2`), 'joined from the notice: A in B\'s hall, the room open on B (one press, no code)');
    await a.eval('play()'); await b.eval('play()');
    await shot(b, 'progress_14_two_in_hall.png');

    // ---- 5. one who is not a friend: turned away ----
    const x = await open(X);
    await x.eval(`G.Coop.open('${B}', false, 'ゼン'); 1`);
    await x.until('/フレンドではない/.test(err())', 20000).catch(() => {});
    check(/フレンドではない/.test(await x.eval('err()')) && await b.eval('G.Coop.players.size === 2'), 'a code not a friend\'s knocks: turned away (フレンドではない), the room as it was');
    await shot(x, 'progress_15_not_friend.png');
    await x.close();

    // ---- 6. C: a friend of A only. Its request (asked while it was closed) arrives; another build seen in the list ----
    const c = await open(C);
    await c.until('!!note(/からフレンド申請/)', 50000).catch(() => {});
    await c.eval('pick(/からフレンド申請/, 0)');
    await c.until(`G.Coop.Friends.isFriend('${A}')`, 15000).catch(() => {});
    await a.until(`G.Coop.Friends.isFriend('${C}')`, 15000).catch(() => {});
    check(await c.eval(`G.Coop.Friends.isFriend('${A}')`) && await a.eval(`G.Coop.Friends.isFriend('${C}')`), 'C opens, takes A\'s request: friends');
    await c.eval("window.__build = window.BUILD; window.BUILD = 'other'; G.Lobby.open('bell'); 1");
    await c.until(`/版が違う/.test(card('${A}'))`, 20000).catch(() => {});
    check(/版が違う/.test(await c.eval(`card('${A}')`)) && !(await c.eval(`!!document.querySelector('.nf-row[data-c="${A}"] [data-go]')`)), 'another build: the list says 版が違う, no 参加する ' + await c.eval(`card('${A}')`));
    // (whose is the older, by when each copy was made - window.BUILD_AT, core.js K.bt: C's the newer, then the older)
    await a.eval("window.__bat = window.BUILD_AT; window.BUILD_AT = '2026-12-01 10:00'; 1");
    await c.eval("window.__bat = window.BUILD_AT; window.BUILD_AT = '2026-12-01 12:00'; G.Lobby.open('bell'); 1");
    await c.until(`/相手が古い/.test(card('${A}'))`, 20000).catch(() => {});
    check(/相手が古い/.test(await c.eval(`card('${A}')`)), 'another build, theirs made earlier: 相手が古い ' + await c.eval(`card('${A}')`));
    await c.eval("window.BUILD_AT = '2026-12-01 08:00'; G.Lobby.open('bell'); 1");
    await c.until(`/こちらが古い/.test(card('${A}'))`, 20000).catch(() => {});
    check(/こちらが古い/.test(await c.eval(`card('${A}')`)), 'ours made earlier: こちらが古い ' + await c.eval(`card('${A}')`));
    await a.eval('window.BUILD_AT = window.__bat; 1'); await c.eval('window.BUILD_AT = window.__bat; 1');
    await c.eval("window.BUILD = window.__build; 1");
    await c.until(`/降下口にいる/.test(card('${A}'))`, 20000).catch(() => {});
    check(/降下口にいる\s*2人/.test(await c.eval(`card('${A}')`)), 'the same build again: A in a hall with 2 ' + await c.eval(`card('${A}')`));

    // ---- 7. the rule of the door: B's, for a friend of a friend sent on by A ----
    await b.eval("G.Lobby.open('bell'); 1"); await b.until("!!document.querySelector('[data-pol=closed]')", 5000);
    await b.eval("document.querySelector('[data-pol=closed]').click(); G.Coop.Friends.close(); play()");
    check(await b.eval("G.Coop.Friends.policy() === 'closed'"), 'B sets its door to 入れない');
    await c.eval(`document.querySelector('.nf-row[data-c="${A}"] [data-go]').click(); 1`);
    await c.until('/入れない設定/.test(err())', 30000).catch(() => {});
    check(/入れない設定/.test(await c.eval('err()')) && await b.eval('G.Coop.players.size === 2'), 'C to A (a guest of B\'s): sent on to B, turned away by B\'s rule (今は入れない設定になっている)');
    await shot(c, 'progress_16_door_closed.png');
    await b.eval("G.Coop.Friends.setPolicy('ask'); 1");
    // (asked first: refused)
    const again = async () => { await c.eval(`window.__old = 1; location.href = G.Coop.pageUrl(null, false, '${A}'); 1`); await fresh(c, "!!G.Coop.net && G.Coop.role === 'guest'"); };
    await again();
    await b.until('!!note(/が入りたがっている/)', 30000).catch(() => {});
    check(await b.eval('!!note(/クロ が入りたがっている/) && /仲間のフレンド/.test(note(/入りたがっている/).textContent)'), 'asked first: B gets a notice (クロ が入りたがっている — 仲間のフレンド)');
    check(/承諾を待っている/.test(await c.eval('err()')), 'C is told it waits for the answer ' + await c.eval('err()'));
    await shot(b, 'progress_17_door_ask.png');
    await b.eval('pick(/が入りたがっている/, 1)');
    await c.until('/断られた/.test(err())', 20000).catch(() => {});
    check(/断られた/.test(await c.eval('err()')), 'refused: C is told so (断られた)');
    // (asked first: let in)
    await again();
    await b.until('!!note(/が入りたがっている/)', 30000).catch(() => {});
    await b.eval('pick(/が入りたがっている/, 0)');
    await c.until("G.Coop._inRoom && G.Coop.hall && G.Coop.players.size === 3", 30000).catch(() => {});
    check(await c.eval(`G.Coop._inRoom && G.Coop.code === '${B}' && G.Coop.players.size === 3`) && await b.eval('G.Coop.players.size === 3'), 'let in: C in B\'s hall, three in the room');
    await b.until(`G.Coop.Friends.list && JSON.parse(localStorage.getItem('abyss_friends_v1@${B}')).recent.some((r) => r.c === '${C}')`, 5000).catch(() => {});
    await b.eval("G.Lobby.open('bell'); 1"); await sleep(400);
    check(await b.eval(`/最近一緒に潜った人/.test(document.getElementById('screens').textContent) && !!document.querySelector('[data-add="${C}"]')`), 'B\'s list: クロ among the people met, to ask later');
    await shot(b, 'progress_18_met.png');
    await b.eval("G.Coop.Friends.setPolicy('open'); G.Coop.Friends.close(); play()");

    // ---- 8. a run under way, joined by C (a friend's friend) late; the run's state goes with it ----
    await c.eval('window.__old = 1; G.Coop.quit(); 1');
    await fresh(c, '!G.Coop._inRoom && G.Lobby.active');
    await b.until('G.Coop.players.size === 2', 20000).catch(() => {});
    await b.eval("G.Lobby.setDiff({ id: 'hard', lv: 0 }); G.Coop.begin(); 1");
    await b.running(null, 90000); await a.running(null, 90000);
    for (const p of [a, b]) await p.eval('G.game.dev = { god: true, speed: 1 }; play()');
    // (the host's run state at its height: an enrage, the gates it has offered)
    await b.eval("G.game.enrage.lv = 4; G.game.enrage.dmg = 1.6; G.game.enrage.tm = 1.12; G.game.run.gateSeen = Object.assign({ _from: 1 }, G.game.run.gateSeen || {}, { shrine: 1 }); 1");
    await sleep(800);
    const runs0 = await c.eval('G.save.data.records.runs');
    await c.eval("G.Lobby.open('bell'); 1");
    await c.until(`/ラン中：ハード・エリア 1/.test(card('${A}'))`, 25000).catch(() => {});
    check(/ラン中：ハード・エリア 1/.test(await c.eval(`card('${A}')`)), 'C\'s list: A on a run (ラン中：ハード・エリア 1) ' + await c.eval(`card('${A}')`));
    await c.eval(`document.querySelector('.nf-row[data-c="${A}"] [data-go]').click(); 1`);
    await c.until('!!G.Coop.lateInfo && G.Coop._inRoom && G.Coop.hall', 40000).catch(() => {});
    check(await c.eval('!!G.Coop.lateInfo && G.Coop._inRoom') && await b.eval('G.Coop.pend.size === 1'), 'C into the run under way: in a hall of its own meanwhile, held apart by the host');
    await c.eval('play(); G.Coop.lateEnter(); 1');
    await c.until('G.Coop.live && !!G.game.run && !G.game.run.lobby && G.Coop.fpOk !== undefined', 90000);
    await c.running(null, 90000); await c.eval('G.game.dev = { god: true, speed: 1 }; play()');
    const ls = await J(c, "return { area: G.game.area, fp: G.Coop.fpOk, diff: G.Run.cur.id, en: G.game.enrage.lv + '/' + G.game.enrage.dmg, gs: G.game.run.gateSeen, runs: G.save.data.records.runs };");
    const hs = await J(b, "return { area: G.game.area, en: G.game.enrage.lv + '/' + G.game.enrage.dmg, gs: G.game.run.gateSeen };");
    check(ls.fp && ls.area === hs.area && ls.diff === 'hard', 'C in the same run, the same world, at the host\'s difficulty ' + JSON.stringify([ls.area, hs.area, ls.diff]));
    check(ls.en === hs.en && JSON.stringify(ls.gs) === JSON.stringify(hs.gs), 'the run\'s state came with it: the enrage, the gates seen ' + JSON.stringify([ls.en, hs.en, ls.gs, hs.gs]));
    check(ls.runs === runs0 + 1, `its save counts the run once (${runs0} -> ${ls.runs})`);
    await shot(c, 'progress_19_late_in_run.png');

    // ---- 9. back after a reload: what it had a moment before ----
    // (the host's foes held still meanwhile, as sync_audit does: one that falls in these moments pays C its share, and C comes back with
    // those coins too - rightly. What is compared is what C had as it went, read in the same breath as the reload)
    await b.eval('G.game.dev = Object.assign({}, G.game.dev, { freeze: true }); 1');
    // (what the host's page asks itself five seconds into an area when an encounter is behind the next gates, keepfigs.js: with three here by
    // now, C came back to an area with chests for three, the others' made for two)
    await b.eval('G.Areas.folkN(); 1');
    await c.eval("G.game.run.coins = 777; G.game.run.metaFree = { forge: 1 }; 1");
    await sleep(700);
    const left = JSON.parse(await c.eval("(() => { const r = JSON.stringify({ coins: G.game.run.coins, free: G.game.run.metaFree }); window.__old = 1; G.Coop.rejoin(); return r; })()"));
    await c.until('!window.__old && window.G && G.Coop && G.Coop.live && !!G.game.run && !G.game.run.lobby && G.Coop.fpOk !== undefined', 120000);
    await c.booted(); await c.eval(PREP);
    const rj = await J(c, "return { coins: G.game.run.coins, free: G.game.run.metaFree, runs: G.save.data.records.runs, en: G.game.enrage.lv, gs: G.game.run.gateSeen, fp: G.Coop.fpOk, pc: G.Coop._pcHost, fi: G.Coop.fpInfo() };");
    check(rj.fp && rj.coins === left.coins && rj.free && rj.free.forge === 1, 'back in after a reload: the coins and the free reroll spent as they were a moment before ' + JSON.stringify(rj) + ' (as it went: ' + JSON.stringify(left) + ')');
    await b.eval('G.game.dev = Object.assign({}, G.game.dev, { freeze: false }); 1');
    check(rj.runs === runs0 + 1 && rj.en === 4 && JSON.stringify(rj.gs) === JSON.stringify(hs.gs), 'and the run not counted again, the enrage and the gates seen as the host has them ' + JSON.stringify([rj.runs, rj.en]));
    // ---- a clear together: each counts it with the others there, by its difficulty ----
    await sleep(2500);
    await b.eval('G.game.victory(); 1');
    for (const p of [a, c]) await p.until('G.game.won', 20000).catch(() => {});
    await sleep(800);
    const rb = await J(b, `const s = G.Coop.FriendRec.raw('${A}'); return s && { n: s.n, h: s.b.hard, c: s.c, e: s.h[0] && s.h[0].e, d: s.h[0] && s.h[0].d, y: s.h[0] && s.h[0].y, m: s.h[0] && s.h[0].m, o: s.h[0] && s.h[0].o, t: s.h[0] && s.h[0].t, p: s.p, line: G.Coop.FriendRec.text('${A}') };`);
    check(rb && rb.n === 1 && rb.h && rb.h[0] === 1 && rb.h[2] === 1 && rb.h[3] > 0 && rb.c === 1 && rb.e === 'c' && rb.d === 'hard' && !!rb.y && !!rb.m && rb.o.length === 1 && rb.p > 0,
      'B (the host) has the clear with A: one run, hard - 1 run, 1 clear, its time; the latest run: クリア, the classes of all three, the time together ' + JSON.stringify(rb));
    check(/最深 ハード・エリア 1/.test(rb && rb.line), 'the card\'s line names the difficulty of the deepest area ' + (rb && rb.line));
    const ra = await J(a, `const s = G.Coop.FriendRec.raw('${B}'); return s && { n: s.n, h: s.b.hard, e: s.h[0] && s.h[0].e };`);
    const rc2 = await J(c, `const s = G.Coop.FriendRec.raw('${A}'); return s && { n: s.n, h: s.b.hard, e: s.h[0] && s.h[0].e };`);
    check(ra && ra.n === 1 && ra.h[2] === 1 && ra.e === 'c' && rc2 && rc2.n === 1 && rc2.h[2] === 1 && rc2.e === 'c', 'and the guests too (A of B, C of A, C counted once through its reload) ' + JSON.stringify([ra, rc2]));
    await b.eval(`G.ui.clearScreen(); G.Coop.Friends.plate('${A}'); 1`); await sleep(300);
    check(await b.eval(`/ハード1回エリア11回/.test(document.querySelector('#nf-one .fp-tab').textContent.replace(/\\s+/g, '')) && /クリア/.test(document.querySelector('#nf-one .fp-log').textContent)`), 'on B\'s page of A: ハード 1回 エリア 1 1回, the run in the latest list');
    await shot(b, 'progress_19b_friend_page_after_clear.png');
    // (a friend removed: its record goes with it)
    await c.eval(`G.Coop.Friends.remove('${A}'); 1`);
    check(await c.eval(`!G.Coop.FriendRec.raw('${A}') && !JSON.parse(localStorage.getItem('abyss_friends_v1@${C}')).fr['${A}']`), 'a friend removed: its record gone too');
    for (const p of [a, b, c]) await p.close();

    // ---- 10. a friend's run alone: joined from its next area on ----
    const d = await open(D);
    await d.eval(`G.Lobby.open('bell'); 1`); await sleep(300);
    // (the line in one is a phone's, friendrec.js FR.text; here it stands at the right of the one pressed, js/coop/nuifriends.js)
    const y1 = await J(d, `const e = document.querySelector('.nf-row[data-c="${Y}"]'); if (e) e.querySelector('b').click(); return { t: G.Coop.FriendRec.text('${Y}').replace(/\\s+/g, ' '), nm: (document.querySelector('#nf-one .nf-head b') || {}).textContent, n: [...document.querySelectorAll('#nf-one .fp-num')].map((x) => ['small', 'b', 'em'].map((q) => (x.querySelector(q) || {}).textContent || '').join(' ')) };`);
    check(y1.t === '一緒に 3 回 最深 エリア 7' && y1.nm === 'ユウ' && y1.n.includes('一緒に潜った回数 3 ') && y1.n.includes('最深のエリア 7 '), 'a record of the first form: its line and its numbers as before (no difficulty) ' + JSON.stringify(y1));
    await d.eval(`G.Coop.Friends.plate('${Y}'); 1`); await sleep(300);
    const py = await J(d, `const v = document.getElementById('nf-one'); return { old: (v.querySelector('.fp-tab tr.old') || { textContent: '' }).textContent.replace(/\\s+/g, ''), me: /ユウ の記録/.test(v.textContent), st: v.querySelector('.nf-head span').textContent, n: v.querySelector('.fp-num b').textContent };`);
    check(py.old === '以前の記録3回エリア7' && py.n === '3', 'its page: the runs under 以前の記録 (3回 エリア 7), counted in the whole ' + JSON.stringify(py));
    check(!py.me, 'what Y says of itself never came: that part is not there');
    await shot(d, 'progress_20a_old_record.png');
    await d.eval('G.Coop.Friends.close(); 1');
    const e = await open(E);
    await d.eval("G.Lobby.closeUI && G.Lobby.closeUI(); G.game.startRun({ id: 'normal', lv: 0 }, null); 1");
    await d.running(null, 90000); await d.eval('G.game.dev = { god: true, speed: 1 }; play()');
    check(await d.eval('!G.Coop.live && !G.Coop.net && G.Coop.soloRun()'), 'D on a run alone: solo\'s, nothing of a room');
    await e.eval("G.Lobby.open('bell'); 1");
    await e.until(`/ラン中/.test(card('${D}'))`, 30000).catch(() => {});
    check(/ラン中：ノーマル・エリア 1/.test(await e.eval(`card('${D}')`)), 'E\'s list: D on a run (ラン中：ノーマル・エリア 1)');
    // (what D is told is written down as it is said: a toast is gone again in a few seconds, and E's way in may take longer on a busy machine)
    await d.eval('window.__said = []; const say = G.ui.toastSmall; G.ui.toastSmall = function (h) { window.__said.push(String(h)); return say.apply(this, arguments); }; 1');
    await e.eval(`document.querySelector('.nf-row[data-c="${D}"] [data-go]').click(); 1`);
    await e.until('!!G.Coop.lateInfo && G.Coop._inRoom', 40000).catch(() => {});
    await e.eval('play(); G.Coop.lateEnter(); 1');
    await e.until('G.Coop.lateInfo && G.Coop.lateInfo.w', 20000).catch(() => {});
    check(await e.eval('!!(G.Coop.lateInfo && G.Coop.lateInfo.w)') && /次のエリアから参加する/.test(await d.eval("window.__said.join()")), 'E asks in: told it comes in at the next area; D told so (が次のエリアから参加する)');
    await shot(e, 'progress_20_wait_next_area.png');
    check(await d.eval('!G.Coop.live && G.Coop.soloRun()'), 'D\'s run still its own meanwhile');
    await d.eval("G.ui.clearScreen(); G.game.state = 'playing'; G.game.transitioning = false; G.game.enterArea(2, 'combat'); 1");
    await e.until('G.Coop.live && !!G.game.run && !G.game.run.lobby && G.Coop.fpOk !== undefined', 90000);
    await e.running(null, 90000);
    const sj = await J(e, 'return { area: G.game.area, fp: G.Coop.fpOk, n: G.Coop.players.size };');
    check(sj.fp && sj.area === 2 && await d.eval('G.Coop.live && G.Coop.players.size === 2'), 'D into area 2: E with it there, the same world, the run a shared one now ' + JSON.stringify(sj));
    await shot(e, 'progress_21_joined_solo_run.png');

    const errs = [];
    for (const p of pages) { const es = p.errs.filter((t) => !/peerjs|cdn\.jsdelivr|favicon/i.test(t)); if (es.length) errs.push(es.slice(0, 3).join(' | ')); }
    check(!errs.length, 'no errors on the pages ' + errs.join(' / ').slice(0, 600));
  } catch (e) { console.error(e); fails.push(String(e.message || e)); }
  finally { ch.close(); srv.close(); }
  console.log(fails.length ? `\nFRIENDS TEST FAILED (${fails.length})` : '\nFRIENDS TEST PASSED');
  process.exit(fails.length ? 1 : 0);
})();
