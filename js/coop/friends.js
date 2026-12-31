'use strict';
// Friends, without a server of our own. Each player has a friend code (made once, kept in the save of the browser: 8 letters and digits
// with none that look alike) - it is the address of this page's station on the network (net.js). Two players exchange codes (or an invite
// link, ?f=CODE) once; after that each sees the other in a list while both have the game open, and goes to the other in one press.
//   asking after a friend: a short line of kind 'f' to its station - { t: 'q', n: my name, v / bt: my build, rel: 'ok' (a friend) or 'out'
//   (I ask to be one), s: my state (to a friend only), r: when that request was made (with 'out': one turned down is told from one made anew)
//   }. The answer: { t: 'st', n, v, bt, s } from a friend; { t: 'got' } - a request taken, or still waiting for an answer (nothing more is
//   said to one not yet a friend); { t: 'x' } - not known there (removed, refused): a request is over with it.
//   calling a friend: { t: 'call', n, v, s } - a small notice there; taking it goes to the caller.
//   What goes out: the name, the code (the address itself), and the state of play (where: the hall / a run / elsewhere, the difficulty,
//   the area, how many are together, full, the rule of the door). Nothing else of the player, and nothing at all to an unknown code.
// The rule of the door (who may come into your hall or run): 'open' every friend / 'ask' asked first / 'closed' nobody - but a friend you call
// over yourself, for two minutes (letIn). A friend of a friend who is with you (sent on to you by them, core.js) is held to the same rule.
// How often: a friend is asked after every 8 s while this screen is open, 20 s while you stand in the hall, 60 s in a run; 4 lines at most
// at once; 30 friends at most; a line gets 6 s to answer.
(function () {
  const K = G.Coop, U = G.U, esc = U.esc;
  const N = () => window.CoopNet;
  const LB = () => G.Lobby;
  const qs = new URLSearchParams(location.search);
  const F = (K.Friends = {});
  const MAX_F = 30, AT_ONCE = 4, EVERY_OPEN = 8000, EVERY_HALL = 20000, EVERY_RUN = 60000, Q_WAIT = 6000;
  const ALPHA = /[^ABCDEFGHJKMNPQRSTUVWXYZ23456789]/g;
  const wide = (s) => String(s || '').replace(/[Ａ-Ｚａ-ｚ０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xFEE0));
  // a code as typed or pasted (a whole invite link gives its code; a hyphen or spaces are let be)
  const cleanCode = (v) => { let s = wide(v).toUpperCase(); const m = /[?&]F=([A-Z0-9-]+)/.exec(s); if (m) s = m[1]; return s.replace(ALPHA, '').slice(0, 8); };
  const show = (c) => (c && c.length === 8 ? c.slice(0, 4) + '-' + c.slice(4) : c || '');
  const snd = (k, a) => { try { if (G.sfx && G.sfx[k]) G.sfx[k](a); } catch (e) { /* no sound now */ } };
  const sfx = (k) => snd('ui', k);
  // (a page with ?fid= is a test's player of its own: its list and name are kept apart from the browser's own)
  const fid = cleanCode(qs.get('fid') || '').length === 8 ? cleanCode(qs.get('fid')) : '';
  const KEY = 'abyss_friends_v1' + (fid ? '@' + fid : ''), NKEY = 'abyss_coop_name' + (fid ? '@' + fid : '');

  // ---------------- what is kept ----------------
  // { code, list: [{ c, n, st: 'ok' | 'out' (asked by me) | 'in' (asked of me; r: which request, as its maker dates it), at }], pol,
  //   recent: [{ c, n, t }], block: [c], no: [{ c, r, t }] (requests turned down: whose, which, when) }
  let rec = null;
  const load = () => {
    let d = null; try { d = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { d = null; }
    if (!d || typeof d !== 'object') d = {};
    d.code = fid || (typeof d.code === 'string' && cleanCode(d.code).length === 8 ? cleanCode(d.code) : N().code(8));
    d.list = Array.isArray(d.list) ? d.list.filter((e) => e && typeof e.c === 'string' && e.c.length === 8 && /^(ok|out|in)$/.test(e.st)).slice(0, MAX_F * 2) : [];
    d.pol = /^(open|ask|closed)$/.test(d.pol) ? d.pol : 'open';
    d.recent = Array.isArray(d.recent) ? d.recent.filter((r) => r && typeof r.c === 'string').slice(0, 8) : [];
    d.block = Array.isArray(d.block) ? d.block.filter((c) => typeof c === 'string').slice(0, 50) : [];
    d.no = Array.isArray(d.no) ? d.no.filter((x) => x && typeof x.c === 'string').slice(0, 50) : [];
    return d;
  };
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(rec)); } catch (e) { /* no storage: this page's life only */ } };
  const R = () => rec || (rec = load(), save(), rec);
  const entry = (c) => R().list.find((e) => e.c === c);
  // (written by another tab of this browser: read again. This page put its own copy over it at its next save, and what the other had added -
  // a friend asked for from an invite's link opened beside the game, a run counted - was gone)
  window.addEventListener('storage', (e) => { if (e.key === KEY && e.newValue && rec) { rec = null; repaint(); } });
  F.code = () => R().code;
  F.link = () => location.origin + location.pathname + '?f=' + F.code();
  F.isFriend = (c) => { const e = entry(c); return !!(e && e.st === 'ok'); };
  F.blocked = (c) => R().block.includes(c);
  // Is this the request of c's that was turned down here? Its page asks again by itself until it has heard so; one made anew since is another.
  // (r: 0 from a page that does not say which: then, one made before it was turned down is that one)
  const turned = (c, r) => { const x = R().no.find((q) => q.c === c); return !!x && (x.r && r ? r === x.r : !(r > x.t)); };
  F.list = () => R().list.slice();
  F.policy = () => R().pol;
  F.store = () => R(); F.keep = () => save(); // (the kept record and its saving: friendrec.js keeps its own part in it, fr)
  let tempName = '';
  F.name = () => { if (tempName) return tempName; let n = ''; try { n = localStorage.getItem(NKEY) || ''; } catch (e) { /* none */ } return K.cleanName(n); };
  // (temp: for this page only - a test's name in its address)
  F.keepName = function (n) { tempName = ''; try { localStorage.setItem(NKEY, n); } catch (e) { /* no storage */ } };
  F.setName = function (v, temp) {
    const n = K.cleanName(v);
    if (temp) { tempName = n; return n; }
    F.keepName(n);
    // (said to the room at once; in a run, from the next room on)
    if (K.net && K._inRoom && !K.live) K.setName(n);
    return n;
  };

  // ---------------- what friends are doing (heard, not kept) ----------------
  // pres: c -> { on: the game open, s: its state, t: when heard, ver: '' or 'me' / 'you' / '?' (a build unlike ours: whose is the older), x: not known there }
  const pres = new Map();
  const asked = new Map(); // c -> when last asked
  let lines = 0;
  // (on a run only once its first area is in: until then the hall, so the difficulty and the area said with it are the run's own, at once)
  const myState = () => {
    // (K.cpu: a fight against the machine, vsbot.js - alone, whatever the page's state)
    const g = G.game, run = !K.cpu && (K.live || K._post || K.soloRun()) && !!g.run && !g.run.lobby && (g.area | 0) > 0;
    const d = run && g.run.diff && G.Run.DIFFS[g.run.diff.id] ? g.run.diff : G.Run.cur;
    const n = K.inRoom && K.inRoom() ? K.players.size : 1;
    const s = { w: run ? 'run' : (K.live && !K.cpu) || (LB() && LB().active) ? 'hall' : 'menu', d: d.id, lv: d.lv | 0, a: run ? g.area | 0 : 0, n, full: n >= K.MAX ? 1 : 0, pol: R().pol };
    if (G.Tutorial && G.Tutorial.active) s.w = 'menu';
    // (the guide under way alone: the door is shut until it is over - guide.js GD.closed; said so on a friend's list)
    if (G.Guide && G.Guide.closed && G.Guide.closed()) s.g = 1;
    return s;
  };
  // One called over with the door shut may come in all the same, for two minutes from the last call: that one only, known by its station as
  // any friend is (F.admit). Over sooner with the run it was called to and with the room, and at any word on the door (F.setPolicy). Called
  // from the hall: the run begun and the room opened since are what it was called to. (In another's room it is that one's door that counts)
  const LET = 120000, lets = new Map(); // c -> { t: when called, run: the run's number, end: over already then, room: its line }
  const letIn = (c) => {
    const p = lets.get(c); if (!p) return false;
    const run = K.runId(), room = K.role === 'host' ? K.net : null, over = !!run && !!G.game.run._timeEnd;
    if (performance.now() - p.t >= LET || (p.run && p.run !== run) || (p.room && p.room !== room) || (over && !p.end)) { lets.delete(c); return false; }
    p.run = run; p.room = room; return true;
  };
  // (what is said of the door to one called over: open, or its page would show no way in)
  const stateTo = (c) => { const s = myState(); if (s.pol === 'closed' && letIn(c)) s.pol = 'open'; return s; };
  // a state from the other side, kept only in its plain parts
  const takeState = (s) => {
    if (!s || typeof s !== 'object') return null;
    const D = G.Run.DIFFS;
    return { w: /^(run|hall|menu)$/.test(s.w) ? s.w : 'menu', d: D[s.d] ? s.d : 'normal', lv: Math.max(0, Math.min(99, s.lv | 0)), a: Math.max(0, Math.min(999, s.a | 0)), n: Math.max(1, Math.min(8, s.n | 0)), full: s.full ? 1 : 0, pol: /^(open|ask|closed)$/.test(s.pol) ? s.pol : 'open', g: s.g ? 1 : 0 };
  };
  // (whose page is the older, a friend's build time against ours: 'you' = the friend's, 'me' = ours. It was the other way round here -
  // a friend on an older page was told as "ours is the older")
  const olderOf = (bt) => { const mine = K.bt(); if (!bt || !mine || Math.abs(bt - mine) < 60000) return '?'; return bt < mine ? 'you' : 'me'; };
  const heard = (c, m) => {
    const p = pres.get(c) || {};
    p.on = true; p.t = performance.now(); p.x = false; p.miss = 0;
    if (m && m.v !== undefined) p.ver = String(m.v) === K.ver() ? '' : olderOf(+m.bt || 0);
    if (m && m.s) p.s = takeState(m.s);
    pres.set(c, p);
    // (what a friend says of itself - an older page says nothing of it - and when it was last seen open: friendrec.js)
    const FRc = K.FriendRec;
    if (FRc) { try { FRc.seen(c); if (m && m.me) FRc.take(c, m.me); } catch (e) { console.error(e); } }
  };
  // what you say of yourself, put on a line to a friend when it is new to that one (friendrec.js FR.introFor): { m, k } or null
  const introTo = (c) => { try { return K.FriendRec ? K.FriendRec.introFor(c) : null; } catch (e) { return null; } };
  const befriend = (c) => { try { if (K.FriendRec) K.FriendRec.befriend(c); } catch (e) { console.error(e); } };
  const nameOf = (v) => K.cleanName(typeof v === 'string' ? v : '');

  // ---------------- asking ----------------
  // why: '' (the usual look), 'req' (a request just made: its answer is said)
  function ask(c, why) {
    const e = entry(c); if (!e || e.st === 'in') return;
    if (N().station.state !== 'up' || N().station.temp) return;
    asked.set(c, performance.now());
    lines++;
    const l = N().connect(c, 'f');
    let done = false;
    const end = (what) => {
      if (done) return; done = true; lines--;
      try { l.close(); } catch (e2) { /* gone */ }
      // (one line that got no answer - a slow moment of the network, the friend's page busy - does not make a friend who was there a
      // moment ago gone: asked once more at once, and gone at the second)
      if (what === 'none' && why !== 'req' && (pres.get(c) || {}).on && !pres.get(c).x && !pres.get(c).miss) { pres.get(c).miss = 1; asked.set(c, -1e9); }
      else if (what === 'none') { const p = pres.get(c) || {}; p.on = false; p.miss = 0; p.t = performance.now(); pres.set(c, p); if (why === 'req') say(`📨 ${show(c)} は今ゲームを開いていない。開いた時に届ける`); }
      repaint();
    };
    const tm = setTimeout(() => end('none'), Q_WAIT);
    // (r0: which request of ours this line asks for)
    let me = null, r0 = 0;
    l.onopen = () => { const ee = entry(c); if (!ee) { end(); return; } const m = { t: 'q', n: F.name(), v: K.ver(), bt: K.bt(), rel: ee.st === 'ok' ? 'ok' : 'out' }; if (ee.st === 'ok') { m.s = stateTo(c); me = introTo(c); if (me) m.me = me.m; } else m.r = r0 = +ee.at || 0; l.send(m); };
    l.ondata = (m) => {
      if (!m || done) return;
      clearTimeout(tm);
      { const p0 = pres.get(c); if (p0) p0.miss = 0; }
      const ee = entry(c);
      if (m.t === 'st' && ee) {
        if (ee.st === 'out') { ee.st = 'ok'; befriend(c); say(`👥 ${nameOf(m.n)} とフレンドになった`, 'good'); K.notice('ok'); }
        ee.n = nameOf(m.n); save(); heard(c, m);
        if (me && K.FriendRec) K.FriendRec.sent(c, me.k);
      } else if (m.t === 'got' && ee) {
        const p = pres.get(c) || {}; p.on = true; p.t = performance.now(); pres.set(c, p);
        if (why === 'req') say(`📨 ${show(c)} に申請を送った`, 'good');
      } else if (m.t === 'x' && ee && ee.st === 'out') {
        // (a request not taken there: over, whenever the answer comes - one asked while that page was shut stayed as 承諾待ち for good. Not
        // over with it: one made anew while this line was under way)
        if ((+ee.at || 0) === r0) { R().list = R().list.filter((x) => x !== ee); save(); pres.delete(c); say(`📨 ${show(c)} には申請できなかった`); K.notice('out'); }
      } else if (m.t === 'x' && ee) {
        const p = pres.get(c) || {}; p.x = true; p.on = true; p.t = performance.now(); pres.set(c, p);
      }
      end();
    };
    l.onclose = () => { clearTimeout(tm); end(l.na ? 'none' : ''); };
  }
  // who is due to be asked after, now
  function poll() {
    const S = N().station; if (S.state !== 'up' || S.temp) return;
    const now = performance.now(), every = scr() ? EVERY_OPEN : LB() && LB().active ? EVERY_HALL : EVERY_RUN;
    for (const e of R().list) {
      if (lines >= AT_ONCE) break;
      if (e.st === 'in') continue;
      if (now - (asked.get(e.c) || -1e9) >= every) ask(e.c);
    }
  }

  // ---------------- the code taken back ----------------
  // A stand-in address (net.js: the code was held by another tab when this page opened, or the broker still had this page's earlier
  // life after a reload) hides this page from every friend - each side sees the other as not there - and it stayed so until the page
  // was opened again. While no room has been opened here, the code is asked for again every 15 s: once the other tab is closed, or the
  // broker has let go, the station is started anew under the code (as the screen's own もう一度 does). Each try that starts it anew waits
  // twice as long as the one before, up to 2 min (a code open on another machine is never had: the page is not kept busy asking)
  let reT = 0, reN = 0, reBusy = false;
  const reFree = () => { const S = N().station; return S.temp && S.state === 'up' && !K._opens && !K._inRoom && !K.live && !K.net; };
  function reclaim() {
    const now = performance.now();
    if (!reFree()) { reT = now; return; } // (counted from when the stand-in came up)
    if (reBusy || !N().held || now - reT < Math.min(120000, 15000 * Math.pow(2, reN))) return;
    reT = now; reBusy = true;
    N().held(F.code()).then((held) => { reBusy = false; if (!held && reFree()) { reN++; N().stop(); K.station(); } }, () => { reBusy = false; });
  }

  // ---------------- asked ----------------
  let inN = 0, inT = 0;
  function inbound(l) {
    // (a burst of lines from anywhere is let be: forty a minute at most)
    const now = performance.now(); if (now - inT > 60000) { inT = now; inN = 0; }
    if (++inN > 40 || l.kind !== 'f') { l.close(); return; }
    const c = l.id;
    l.ondata = (m) => {
      if (!m || typeof m !== 'object') return;
      const e = entry(c), blocked = R().block.includes(c);
      const reply = (r) => { l.send(r); setTimeout(() => { try { l.close(); } catch (e2) { /* gone */ } }, 3000); };
      if (m.t === 'q') {
        if (blocked || c.length !== 8) { reply({ t: 'x' }); return; }
        if (!e) {
          // a request from a code not known here: kept to be answered, and nothing told back but that it came (one turned down: not kept again)
          if (m.rel !== 'out' || turned(c, +m.r || 0) || R().list.length >= MAX_F * 2) { reply({ t: 'x' }); return; }
          R().no = R().no.filter((x) => x.c !== c);
          R().list.push({ c, n: nameOf(m.n), st: 'in', at: Date.now(), r: +m.r || 0 }); save();
          note({ key: 'req' + c, icon: '📨', text: `${esc(nameOf(m.n))} からフレンド申請`, sub: show(c), acts: [['承諾', () => F.accept(c)], ['あとで', null]], t: 20000 });
          K.notice('come'); repaint();
          reply({ t: 'got' }); return;
        }
        if (e.st === 'in') { e.n = nameOf(m.n); if (+m.r) e.r = +m.r; save(); repaint(); reply({ t: 'got' }); return; }
        if (e.st === 'out') { e.st = 'ok'; befriend(c); say(`👥 ${nameOf(m.n)} とフレンドになった`, 'good'); K.notice('ok'); }
        if (m.rel !== 'ok' && m.rel !== 'out') { reply({ t: 'x' }); return; }
        e.n = nameOf(m.n); save(); heard(c, m); repaint();
        const r = { t: 'st', n: F.name(), v: K.ver(), bt: K.bt(), s: stateTo(c) }, me = introTo(c);
        if (me) { r.me = me.m; K.FriendRec.sent(c, me.k); }
        reply(r);
        return;
      }
      if (m.t === 'call') {
        if (!e || e.st !== 'ok' || blocked) { reply({ t: 'x' }); return; }
        heard(c, m); e.n = nameOf(m.n); save();
        called.set(c, performance.now());
        note({ key: 'call' + c, icon: '🔔', text: `${esc(e.n)} から招待`, sub: stateText(pres.get(c)), acts: [['参加する', () => F.join(c)], ['あとで', null]], t: 30000 });
        K.notice('come'); repaint();
        reply({ t: 'st', n: F.name(), v: K.ver(), bt: K.bt(), s: stateTo(c) });
      }
    };
    setTimeout(() => { try { l.close(); } catch (e) { /* gone */ } }, 10000);
  }
  const called = new Map(); // c -> when it called

  // ---------------- what a player does ----------------
  // a request to the code typed (or the invite's): kept as asked, and sent now - or when that one is next seen
  F.request = function (v) {
    const c = cleanCode(v);
    if (c.length !== 8) return '8文字のコードを入力';
    if (c === F.code()) return '自分のコード';
    const e = entry(c);
    if (e && e.st === 'ok') return 'すでにフレンド';
    if (e && e.st === 'in') { F.accept(c); return ''; }
    if (R().list.filter((x) => x.st !== 'in').length >= MAX_F) return `フレンドは${MAX_F}人まで`;
    R().block = R().block.filter((x) => x !== c); R().no = R().no.filter((x) => x.c !== c);
    // (asked for already and still waiting: made anew, so that it is told of there even if the last one was turned down)
    if (!e) R().list.push({ c, n: '', st: 'out', at: Date.now() }); else e.at = Date.now();
    save(); ask(c, 'req'); repaint();
    return '';
  };
  F.accept = function (c) {
    const e = entry(c); if (!e || e.st !== 'in') return;
    if (R().list.filter((x) => x.st !== 'in').length >= MAX_F) { say(`フレンドは${MAX_F}人まで`); return; }
    e.st = 'ok'; befriend(c); save(); unnote('req' + c); K.notice('ok');
    say(`👥 ${e.n || show(c)} とフレンドになった`, 'good');
    ask(c); repaint();
  };
  F.remove = function (c, block) {
    // (a request turned down: remembered, its page goes on asking until it has heard so)
    const e = entry(c); if (e && e.st === 'in' && !block) R().no = [{ c, r: +e.r || 0, t: Date.now() }].concat(R().no.filter((x) => x.c !== c)).slice(0, 50);
    R().list = R().list.filter((x) => x.c !== c); pres.delete(c); lets.delete(c);
    if (block && !R().block.includes(c)) R().block.push(c);
    save(); unnote('req' + c); repaint();
  };
  F.setPolicy = function (p) { if (/^(open|ask|closed)$/.test(p)) { R().pol = p; lets.clear(); save(); repaint(); } };
  // a friend called over: a small notice on its screen
  const callT = new Map();
  F.call = function (c) {
    const e = entry(c); if (!e || e.st !== 'ok') return;
    if (performance.now() - (callT.get(c) || -1e9) < 15000) { say('🔔 招待したばかり'); return; }
    callT.set(c, performance.now());
    if (R().pol === 'closed' && K.role !== 'guest') lets.set(c, { t: performance.now(), run: K.runId(), end: !!(G.game.run && G.game.run._timeEnd), room: K.role === 'host' ? K.net : null });
    const l = N().connect(c, 'f');
    l.onopen = () => l.send({ t: 'call', n: F.name(), v: K.ver(), bt: K.bt(), s: stateTo(c) });
    l.ondata = (m) => { if (m && m.t === 'st') { heard(c, m); say(`🔔 ${e.n} を招待した${letIn(c) ? '・2分間だけ参加可' : ''}`, 'good'); } else if (m && m.t === 'x') { lets.delete(c); say('🔔 招待できなかった'); } try { l.close(); } catch (e2) { /* gone */ } repaint(); };
    l.onclose = () => { if (l.na) { const p = pres.get(c) || {}; p.on = false; pres.set(c, p); lets.delete(c); say(`🔔 ${e.n} は今ゲームを開いていない`); repaint(); } };
    sfx('select');
  };
  // to a friend: into its hall, or its run under way. Leaving where you are is asked first
  F.join = function (c) {
    const e = entry(c), p = pres.get(c) || {};
    if (!e || e.st !== 'ok') return;
    if (p.ver) { say(p.ver === 'me' ? '版が違う。ページを読み込み直してください' : p.ver === 'you' ? '版が違う。相手のページが古い' : '版が違う'); return; }
    if (withHost(c)) { say('すでに一緒にいる'); return; }
    unnote('call' + c);
    const g = G.game;
    const go = () => {
      if (!K._opens && LB() && LB().active && !K.live) { close(); K.open(c, false, F.name()); return; }
      // (a run left: a solo one kept to go on with where it can be, else ended as giving it up ends it - its records and 功績, once)
      try {
        K._leaving = true; if (K.live) K.sayBye(K.keptRun());
        if (K.soloRun() && g.canSuspend && g.canSuspend()) G.MidSave.tick();
        else if (g.run && !g.run.lobby) { if (g.slot && !K.live) g.clearRun(); if (g.recordRun && !g.run._rec) { g.run._rec = 1; g.recordRun(); } K.payRun('quit'); }
      } catch (e2) { console.error(e2); }
      g.debug = true; location.href = K.pageUrl(null, false, c);
    };
    const title = `${e.n || show(c)} の所へ`;
    const confirm = (html, yes) => {
      if (scr()) { G.ui.choice(esc(title), html, [{ icon: '👥', label: yes, onPick: go }, { icon: '↩', label: 'キャンセル', onPick: () => F.open(back0) }], () => F.open(back0)); return; }
      // (taken from its notice, with this screen not up: asked over whatever is there - a boon to take, the lantern's question, a run's
      // result -, which stays under it as it is and is gone on with when it is turned down. Put in that screen's place, as it was, it
      // took it away for good. A fight stands still for it, the pointer out, as under any other menu)
      const held = g.state === 'playing' || g.state === 'resuming';
      if (held) { g.state = 'modal'; G.input.exitLock(); }
      K.UI.confirm(title, html, yes, go, () => { if (held && g.state === 'modal') g.resume(); });
    };
    if (K.live) { confirm(K.role === 'host' ? (K.keptRun() ? '仲間のランもここで終わる。自分のランは続きから再開できる。' : '仲間のランもここで終わる。') : '今のランから抜けて参加する。', '抜けて参加する'); return; }
    if (K.soloRun()) {
      const keep = g.canSuspend && g.canSuspend();
      confirm(keep ? '今のランを中断する。続きから再開できる。' : '今のランはここで終わる。', '中断して参加する');
      return;
    }
    if (K.inRoom && K.inRoom()) { confirm(K.role === 'host' ? '全員が各自の降下口へ戻る。' : '今の仲間から抜ける。', '参加する'); return; }
    sfx('select'); go();
  };
  // (asked by the knock of one wanting to come in - core.js: friends and those vouched for, by the rule of the door)
  const okUntil = {};
  F.admit = function (k, l, vouched) {
    const c = l.id, e = entry(c);
    if (R().block.includes(c)) return { no: 'nf' };
    if (!(e && e.st === 'ok') && !vouched) return { no: 'nf' };
    // (the guide under way alone shuts the door - one called here by this page in the last two minutes excepted)
    if (G.Guide && G.Guide.closed && G.Guide.closed() && !(performance.now() - (callT.get(c) || -1e9) < 120000)) return { no: 'guide' };
    if (e && e.st === 'ok' && typeof k.n === 'string') { e.n = nameOf(k.n); save(); }
    const pol = R().pol;
    if (pol === 'closed' && !letIn(c)) return { no: 'closed' };
    if (pol === 'ask' && !(okUntil[c] > performance.now())) {
      return new Promise((ok) => {
        let done = false;
        const fin = (yes) => { if (done) return; done = true; if (pending.get(c) && pending.get(c).fin === fin) pending.delete(c); /* (answered: off the list, but never a later knock's) */ unnote('adm' + c); if (yes) okUntil[c] = performance.now() + 120000; ok(yes ? { ok: 1 } : { no: yes === null ? 'time' : 'deny' }); /* (null: nobody answered) */ repaint(); };
        pending.set(c, { n: nameOf(k.n), fin });
        note({ key: 'adm' + c, icon: '🚪', text: `${esc(nameOf(k.n))} が入りたがっている`, sub: vouched && !(e && e.st === 'ok') ? '仲間のフレンド' : '', acts: [['入れる', () => fin(true)], ['断る', () => fin(false)]], t: 30000, onEnd: () => fin(null) });
        K.notice('come'); repaint();
        setTimeout(() => fin(null), 30000);
      });
    }
    return { ok: 1 };
  };
  const pending = new Map(); // c -> { n, fin }: one at the door, waiting for the answer
  // the invite link (?f=CODE): asked first whether to send the request
  F.invited = function (c) {
    if (c.length !== 8 || c === F.code()) return;
    const e = entry(c);
    if (e && e.st === 'ok') { say(`👥 ${e.n || show(c)} はすでにフレンド`, 'good'); return; }
    F.open(null, c);
  };
  // the people met in a room (their station is a friend code: a stand-in of a second tab is not kept)
  function met() {
    if (!K.inRoom || !K.inRoom()) return;
    for (const rp of K.players.values()) {
      const c = rp.addr; if (rp.id === K.id || !c || c.length !== 8 || c === F.code() || rp.name === '…') continue; // (…: a line just open, its page yet to say who it is)
      const r = R().recent.find((x) => x.c === c);
      if (r && r.n === rp.name && Date.now() - r.t < 60000) continue;
      R().recent = [{ c, n: rp.name, t: Date.now() }].concat(R().recent.filter((x) => x.c !== c)).slice(0, 8);
      save();
    }
  }

  // ---------------- notices ----------------
  const CSS = `
  #fr-notes{position:fixed;right:14px;top:96px;z-index:8700;display:flex;flex-direction:column;gap:8px;width:min(300px,80vw);pointer-events:none;font-family:var(--serif)}
  #fr-notes .fr-n{pointer-events:auto;display:grid;grid-template-columns:34px 1fr;gap:4px 10px;align-items:center;padding:10px 12px;color:#efe2c4;border:1px solid #070605;border-radius:2px;
    background:linear-gradient(180deg,rgba(34,30,25,.96),rgba(15,13,10,.97));box-shadow:inset 0 0 0 1px rgba(201,164,92,.45),0 8px 22px rgba(0,0,0,.6);animation:frIn .25s both}
  #fr-notes .fr-n > i{grid-row:span 2;width:34px;height:34px;display:grid;place-items:center;font-style:normal;font-size:17px;border-radius:50%;background:radial-gradient(circle at 50% 40%,rgba(60,48,30,.9),rgba(12,10,7,.95));box-shadow:inset 0 0 0 1px rgba(201,164,92,.5)}
  #fr-notes .fr-n b{font-size:14px;color:#f3e3bd;letter-spacing:.03em}
  #fr-notes .fr-n small{font-size:11px;color:#a99d88}
  #fr-notes .fr-n div{grid-column:2;display:flex;gap:6px;margin-top:4px}
  #fr-notes .fr-n .btn{min-height:30px;padding:3px 12px;font-size:13px}
  @keyframes frIn{from{opacity:0;transform:translateX(16px)}to{opacity:1;transform:none}}
  html.m #fr-notes{top:calc(var(--u,1px)*110);zoom:.8}
  .fr-wrap{width:min(860px,95vw)}
  .fr-me{display:grid;grid-template-columns:1fr auto;gap:10px 16px;align-items:center;padding:12px 14px;background:rgba(10,8,6,.62);border:1px solid rgba(170,138,84,.3);border-radius:3px}
  .fr-code{font:700 26px 'Cinzel',var(--serif);letter-spacing:.18em;color:var(--gold2);text-shadow:0 1px 0 #000,0 0 14px rgba(201,164,92,.25)}
  .fr-code small{display:block;font:500 11px var(--serif);letter-spacing:.1em;color:var(--dim)}
  .fr-row{display:flex;gap:8px;align-items:center;flex-wrap:wrap}
  .fr-in{flex:1;min-width:150px;height:38px;padding:0 10px;font:600 16px var(--serif);color:#f3e3bd;background:rgba(0,0,0,.45);border:1px solid rgba(170,138,84,.4);border-radius:2px;outline:none}
  .fr-in:focus{border-color:var(--gold2)}
  .fr-in.code{font-family:'Cinzel',var(--serif);letter-spacing:.14em;text-transform:uppercase}
  .fr-err{min-height:16px;font-size:12px;color:#f09a7a}
  .fr-list{display:grid;grid-template-columns:repeat(auto-fill,minmax(360px,1fr));gap:8px}
  .fr-card .mt-ic{position:relative}
  .fr-card .mt-ic::after{content:'';position:absolute;right:1px;bottom:1px;width:11px;height:11px;border-radius:50%;background:#4a4238;box-shadow:0 0 0 2px #0c0a07}
  .fr-card.on .mt-ic::after{background:#8fd07a;box-shadow:0 0 0 2px #0c0a07,0 0 8px rgba(143,208,122,.6)}
  .fr-card.run .mt-ic::after{background:#e0b050}
  .fr-card.off{opacity:.72}
  .fr-card .mt-act{flex-direction:row;align-items:center;flex-wrap:wrap;justify-content:flex-end}
  .fr-card .mt-tx small.bad{color:#f0a084}
  .fr-pol{display:flex;gap:6px;flex-wrap:wrap}
  .fr-pol .btn.on{box-shadow:inset 0 0 0 1px var(--gold2),0 0 10px rgba(201,164,92,.3);color:var(--gold2)}
  .fr-note{font-size:12px;color:var(--dim);line-height:1.6}
  html.m .fr-list{grid-template-columns:1fr}
  html.m .fr-me{grid-template-columns:1fr}
  html.m .fr-wrap .btn.small{min-height:54px;padding:6px 18px;font-size:16px}
  html.m .fr-wrap .mt-ref{min-height:52px;min-width:64px;padding:6px 14px;font-size:15px;display:inline-flex;align-items:center;justify-content:center}
  html.m .fr-in{height:56px;font-size:18px}
  html.m #fr-notes .fr-n .btn{min-height:44px;padding:4px 18px}
  html.m #screens .col.p-more{gap:6px}
  html.m #screens .col.p-more > .btn{padding-top:9px;padding-bottom:9px}
  `;
  let notesEl = null;
  const notes = new Map();
  function note(o) {
    if (!notesEl) return;
    unnote(o.key);
    const d = document.createElement('div'); d.className = 'fr-n'; d.style.setProperty('--t', (o.t || 8000) + 'ms');
    d.innerHTML = `<i>${o.icon}</i><b>${o.text}</b><small>${esc(o.sub || '')}</small>${o.acts ? `<div>${o.acts.map(([t], i) => `<button class="btn small${i ? '' : ' primary'}" data-i="${i}">${esc(t)}</button>`).join('')}</div>` : ''}`;
    d.querySelectorAll('[data-i]').forEach((b) => { b.onclick = (ev) => { ev.stopPropagation(); const a = o.acts[+b.dataset.i]; unnote(o.key, true); sfx('click'); if (a && a[1]) a[1](); }; });
    notesEl.appendChild(d);
    const tm = setTimeout(() => unnote(o.key), o.t || 8000);
    notes.set(o.key, { d, tm, onEnd: o.onEnd });
    // (one at the door goes last: pushed off the screen, it was turned away as if nobody had answered)
    while (notesEl.children.length > 3) { const L = [...notes.keys()]; unnote(L.find((k) => !/^adm/.test(k)) || L[0]); }
  }
  function unnote(key, picked) { const n = notes.get(key); if (!n) return; notes.delete(key); clearTimeout(n.tm); n.d.remove(); if (!picked && n.onEnd) n.onEnd(); }
  const say = (t, cls) => { try { G.ui.toast(t, cls || ''); } catch (e) { /* no screen yet */ } };

  // ---------------- the screen (the bell, and the pause menu) ----------------
  let back0 = null, scrEl = null, addFor = '', view = ''; // (view: the code whose own page is up, '' for the list)
  const scr = () => !!(scrEl && scrEl.isConnected);
  const D = (s) => (s && G.Run.DIFFS[s.d] ? G.Run.label({ id: s.d, lv: s.lv }) : '');
  function stateText(p) {
    if (!p) return '確認中…';
    if (p.x) return '相手の一覧にいない';
    if (!p.on) return '開いていない';
    if (p.ver) return p.ver === 'me' ? '版が違う・こちらが古い' : p.ver === 'you' ? '版が違う・相手が古い' : '版が違う';
    const s = p.s; if (!s) return '開いている';
    const who = s.n > 1 ? `　${s.n}人` : '';
    if (s.full) return `満員${who}`;
    if (s.g) return '手引き中・参加不可';
    // (its door shut: why there is no 参加する - canGo)
    const shut = s.pol === 'closed' ? '・入れない設定' : '';
    if (s.w === 'run') return `ラン中：${D(s)}・エリア ${s.a}${who}${shut}`;
    if (s.w === 'hall') return `降下口にいる${who}${shut}`;
    return `開いている${who}${shut}`;
  }
  const canGo = (p) => !!(p && p.on && !p.x && !p.ver && p.s && !p.s.full && !p.s.g && p.s.pol !== 'closed');
  // (in that friend's room now, and it still there: a host gone leaves the room standing on this page until it is left)
  const withHost = (c) => K.role === 'guest' && K.code === c && !!K._inRoom && K.players.has(0);
  // a card's drawing (the hall's line drawings, js/hallui.js; the old picture where that is not loaded)
  const ICN = (id, emo) => (G.HallUI ? G.HallUI.ic(id) : emo);
  function card(e) {
    const p = pres.get(e.c), on = p && p.on && !p.x, run = on && p.s && p.s.w === 'run';
    const bad = p && (p.ver || p.x);
    const here = withHost(e.c), go = canGo(p) && !here;
    const call = called.get(e.c) && performance.now() - called.get(e.c) < 60000;
    return `<div class="mt-card fr-card${on ? ' on' : ' off'}${run ? ' run' : ''}${call ? ' own' : ''}" data-c="${e.c}" data-open="${e.c}"><div class="mt-ic">${ICN('person', '👤')}</div>
      <div class="mt-tx"><b>${esc(e.n || show(e.c))}</b><small class="${bad ? 'bad' : ''}">${here ? '一緒にいる' : call ? '招待あり・' + esc(stateText(p)) : esc(stateText(p))}</small>${K.FriendRec ? K.FriendRec.line(e.c) : ''}</div>
      <div class="mt-act">${go ? `<button class="btn small primary" data-go="${e.c}">参加する</button>` : ''}${on && !p.x && !here ? `<button class="btn small" data-call="${e.c}">招待</button>` : ''}<button class="mt-ref" data-rm="${e.c}">消す</button></div></div>`;
  }
  // the friends in the order shown: those you can go to first, then those open, then the rest - each in the order they were added. Put
  // in order again only when one of them moves from one of these to another (not at every answer: the cards do not jump about)
  let ordSig = '', ord = [];
  const rankOf = (e) => { const p = pres.get(e.c); return canGo(p) && !withHost(e.c) ? 0 : p && p.on && !p.x ? 1 : 2; };
  function order(ok) {
    const sg = ok.map((e) => e.c + rankOf(e)).join(',');
    if (sg !== ordSig) { ordSig = sg; ord = ok.map((e, i) => [e.c, rankOf(e), i]).sort((x, y) => x[1] - y[1] || x[2] - y[2]).map((x) => x[0]); }
    return ord.map((c) => ok.find((e) => e.c === c)).filter(Boolean);
  }
  function body() {
    const L = R().list, ok = L.filter((e) => e.st === 'ok'), inn = L.filter((e) => e.st === 'in'), out = L.filter((e) => e.st === 'out');
    const S = N().station;
    const rec2 = R().recent.filter((r) => !entry(r.c) && !R().block.includes(r.c));
    let h = '';
    if (pending.size) h += `<div class="mt-sec">入りたい人</div><div class="fr-list">${[...pending].map(([c, o]) => `<div class="mt-card own"><div class="mt-ic">${ICN('door', '🚪')}</div><div class="mt-tx"><b>${esc(o.n)}</b><small>${show(c)}</small></div><div class="mt-act fr-row"><button class="btn small primary" data-adm="${c}">入れる</button><button class="btn small" data-deny="${c}">断る</button></div></div>`).join('')}</div>`;
    if (inn.length) h += `<div class="mt-sec">届いた申請</div><div class="fr-list">${inn.map((e) => `<div class="mt-card own"><div class="mt-ic">${ICN('letter', '📨')}</div><div class="mt-tx"><b>${esc(e.n || '？')}</b><small>${show(e.c)}</small></div><div class="mt-act fr-row"><button class="btn small primary" data-acc="${e.c}">承諾</button><button class="mt-ref" data-no="${e.c}">断る</button></div></div>`).join('')}</div>`;
    h += `<div class="mt-sec">フレンド ${ok.length ? ok.length + ' / ' + MAX_F : ''}</div>`;
    h += ok.length ? `<div class="fr-list">${order(ok).map(card).join('')}</div>` : '<div class="fr-note">まだいない</div>';
    if (S.state === 'fail') h += `<div class="fr-note" style="color:#f0a084;margin-top:6px">ネットワークに接続できない <button class="mt-ref" data-retry="1">再試行</button></div>`;
    else if (S.state === 'wait') h += '<div class="fr-note" style="margin-top:6px">接続中…</div>';
    else if (S.temp) h += '<div class="fr-note" style="margin-top:6px">同じコードのゲームが別のタブか別の端末で開いています。そちらを閉じてください。</div>';
    if (out.length) h += `<div class="mt-sec">申請中</div><div class="fr-list">${out.map((e) => { const p = pres.get(e.c); return `<div class="mt-card"><div class="mt-ic">${ICN('hourglass', '⏳')}</div><div class="mt-tx"><b>${show(e.c)}</b><small>${p && p.on ? '承諾待ち' : '相手が開いた時に届ける'}</small></div><div class="mt-act"><button class="mt-ref" data-rm="${e.c}">取り消す</button></div></div>`; }).join('')}</div>`;
    if (rec2.length) h += `<div class="mt-sec">最近一緒に潜った人</div><div class="fr-list">${rec2.map((r) => `<div class="mt-card"${K.FriendRec && K.FriendRec.has(r.c) ? ` data-open="${r.c}"` : ''}><div class="mt-ic">${ICN('candle', '🕯')}</div><div class="mt-tx"><b>${esc(r.n)}</b><small>${show(r.c)}</small>${K.FriendRec ? K.FriendRec.line(r.c) : ''}</div><div class="mt-act"><button class="btn small" data-add="${r.c}">申請する</button></div></div>`).join('')}</div>`;
    return h;
  }
  F.open = function (back, addC) {
    back0 = back || null; addFor = addC || addFor || ''; view = '';
    const g = G.game;
    if (g.state === 'playing') { g.state = 'modal'; G.input.exitLock(); }
    if (K.NuFriends) { scrEl = K.NuFriends.open(addFor); fresh(); return scrEl; } // (the PC's own: js/coop/nuifriends.js)
    const pol = R().pol, P = [['open', 'いつでも入れる'], ['ask', '承諾してから'], ['closed', '入れない']];
    const s = G.ui.screen(`<div class="panel mt-wrap fr-wrap" data-sig="fr">${G.HallUI ? G.HallUI.title('bell', 'フレンド') : '<h2>🔔 フレンド</h2>'}
      <div class="pn-scroll"><div class="mt-sec">自分</div>
      <div class="fr-me"><div class="fr-row"><input class="fr-in" id="fr-name" maxlength="12" value="${esc(F.name())}" autocomplete="off" spellcheck="false" aria-label="名前"><button class="btn small" id="fr-rename">名前を変更</button></div>
        <div class="fr-code" id="fr-code">${show(F.code())}<small>自分のコード</small></div>
        <div class="fr-row"><button class="btn small" id="fr-link">招待リンクをコピー</button><button class="btn small" id="fr-copy">コードをコピー</button></div></div>
      <div class="mt-sec">フレンドを追加</div>
      <div class="fr-row"><input class="fr-in code" id="fr-add" maxlength="64" value="${esc(show(addFor))}" placeholder="相手のコード" autocomplete="off" autocorrect="off" spellcheck="false" autocapitalize="characters"><button class="btn small primary" id="fr-req">申請する</button></div>
      <div class="fr-err" id="fr-err">${addFor ? '招待リンクのコード' : ''}</div>
      <div id="fr-body">${body()}</div>
      <div class="mt-sec">参加の受け付け</div>
      <div class="fr-pol">${P.map(([k, t]) => `<button class="btn small${pol === k ? ' on' : ''}" data-pol="${k}">${t}</button>`).join('')}</div></div>
      <div class="mt-foot"><button class="btn small" id="fr-rules">${ICN('rules', '📜 ')}決まり</button>${K.inRoom && K.inRoom() && K.role === 'guest' && !K.live ? `<button class="btn small" id="fr-leave">${ICN('door', '🚪 ')}抜ける</button>` : ''}<button class="btn" id="fr-back">↩ ${back0 ? '戻る' : '閉じる'}</button></div></div>`, 'dim mt-screen');
    scrEl = s;
    const $ = (q) => s.querySelector(q);
    { const fb = $('#fr-body'); if (fb) fb._h = null; } // (drawn just now with the screen)
    const name = $('#fr-name');
    const rn = () => { const v = K.cleanName(name.value); if (v === F.name()) return; F.setName(v); name.value = F.name(); sfx('select'); say(`名前を ${F.name()} にした`, 'good'); };
    $('#fr-rename').onclick = rn;
    name.onkeydown = (e) => { if (e.key === 'Enter' && !e.isComposing) rn(); e.stopPropagation(); };
    $('#fr-link').onclick = () => K.UI.copyLink($('#fr-link'), F.link());
    $('#fr-copy').onclick = () => K.UI.copyLink($('#fr-copy'), F.code(), 'コード');
    const add = $('#fr-add'), err = $('#fr-err');
    add.onkeydown = (e) => { if (e.key === 'Enter' && !e.isComposing) $('#fr-req').click(); e.stopPropagation(); };
    $('#fr-req').onclick = () => { const why = F.request(add.value); if (why) { err.textContent = why; sfx('deny'); return; } addFor = ''; err.textContent = ''; add.value = ''; sfx('select'); };
    s.querySelectorAll('[data-pol]').forEach((b) => { b.onclick = () => { sfx('click'); F.setPolicy(b.dataset.pol); s.querySelectorAll('[data-pol]').forEach((x) => x.classList.toggle('on', x === b)); }; });
    $('#fr-rules').onclick = () => { sfx('click'); const r = K.lobbyEl; if (r) { r.style.display = ''; r.classList.add('hall'); } const b = back0; K._rulesBack = () => F.open(b); K.UI.rules(); };
    { const lv = $('#fr-leave'); if (lv) lv.onclick = () => { sfx('click'); G.ui.choice('抜けますか？', '自分の降下口へ戻る。', [{ icon: '🚪', label: '抜ける', onPick: () => K.quit() }], () => F.open(back0)); }; }
    $('#fr-back').onclick = () => { sfx('back'); close(); };
    const gen = s._gen; // (the screen drawn again in place is the same node: this drawing's key goes with it)
    const k = (e) => { if (G.ui.gone(s, gen)) { window.removeEventListener('keydown', k, true); return; } if (e.key === 'Escape' && !e.isComposing) { e.preventDefault(); e.stopPropagation(); window.removeEventListener('keydown', k, true); G.game.escCloseT = performance.now(); close(); } }; // (escCloseT: the pointer the browser lets go at that Esc is taken back, no pause menu - as js/hallui.js does. An Esc that only ends a word being composed is the box's)
    window.addEventListener('keydown', k, true);
    wireBody(s);
    fresh();
    return s;
  };
  // (everyone is asked after now: what the list says is fresh)
  function fresh() {
    for (const e of R().list) if (e.st !== 'in' && performance.now() - (asked.get(e.c) || -1e9) > 3000) asked.set(e.c, -1e9);
    if (N().station.state === 'off') K.station();
    poll();
  }
  function wireBody(s) {
    const on = (sel, fn) => s.querySelectorAll(sel).forEach((b) => { b.onclick = (ev) => { ev.stopPropagation(); fn(b); }; });
    on('[data-go]', (b) => F.join(b.dataset.go));
    on('[data-call]', (b) => F.call(b.dataset.call));
    on('[data-rm]', (b) => { const c = b.dataset.rm, e = entry(c); sfx('click'); G.ui.choice(`${esc((e && e.n) || show(c))} を消す`, e && e.st === 'out' ? '申請を取り消す。' : 'この人との記録も消える。相手の一覧には残る。', [{ icon: '🗑', label: '消す', gone: true, onPick: () => { F.remove(c); F.open(back0); } }, { icon: '🚫', label: '消して受け付けない', onPick: () => { F.remove(c, true); F.open(back0); } }], () => F.open(back0)); });
    on('[data-acc]', (b) => F.accept(b.dataset.acc));
    on('[data-no]', (b) => { sfx('click'); F.remove(b.dataset.no); });
    on('[data-add]', (b) => { const why = F.request(b.dataset.add); if (why) say(why); });
    on('[data-adm]', (b) => { const p = pending.get(b.dataset.adm); if (p) p.fin(true); pending.delete(b.dataset.adm); repaint(); });
    on('[data-deny]', (b) => { const p = pending.get(b.dataset.deny); if (p) p.fin(false); pending.delete(b.dataset.deny); repaint(); });
    on('[data-retry]', () => { sfx('click'); N().stop(); K.station(); repaint(); });
    on('[data-open]', (b) => { sfx('click'); F.plate(b.dataset.open); });
  }
  function repaint() {
    if (!scr()) return;
    // (a button of the list being pressed now: drawn once it is let go - drawn under it, the press never became a click)
    if (G.ui.afterPress && G.ui.pressing()) { G.ui.afterPress(repaint); return; }
    if (K.NuFriends) return K.NuFriends.paint();
    if (view) { const v = scrEl.querySelector('#fr-pv'); if (!v) return; const h = plateHTML(view); if (v._h === h) return; v._h = h; G.ui.put(v, h); wirePlate(v, view); return; }
    const b = scrEl.querySelector('#fr-body'); if (!b) return;
    const h = body(); if (b._h === h) return;
    b._h = h; G.ui.put(b, h); wireBody(b); // (in place: the cards that stay are the same nodes)
  }
  F.repaint = repaint;

  // ---------------- a friend's own page (and one met lately, with a record) ----------------
  // its head (the name, the code, what it is doing now, the same 参加する and 招待 as its card), then the record (friendrec.js FR.plate);
  // at the foot フレンドから消す and 戻る (to the list). Drawn in the same frame as the list, in place: going there and back builds nothing
  // anew, and the list comes back scrolled where it was
  const met0 = (c) => R().recent.find((x) => x.c === c);
  function plateHTML(c) {
    const e = entry(c), r = met0(c), friend = !!(e && e.st === 'ok');
    const name = (e && e.n) || (r && r.n) || show(c);
    const p = friend ? pres.get(c) : null, on = !!(p && p.on && !p.x), run = on && p.s && p.s.w === 'run';
    const here = friend && withHost(c), go = friend && canGo(p) && !here;
    const call = friend && called.get(c) && performance.now() - called.get(c) < 60000;
    const since = K.FriendRec ? K.FriendRec.since(c) : '';
    const st = !friend ? (e && e.st === 'out' ? '申請中' : '最近一緒に潜った人') : here ? '一緒にいる' : call ? '招待あり・' + esc(stateText(p)) : esc(stateText(p));
    const acts = friend ? `${go ? `<button class="btn small primary" data-go="${c}">参加する</button>` : ''}${on && !here ? `<button class="btn small" data-call="${c}">招待</button>` : ''}`
      : !e && !R().block.includes(c) ? `<button class="btn small" data-add="${c}">申請する</button>` : '';
    return `<div class="fp-head${on ? ' on' : ''}${run ? ' run' : ''}"><div class="mt-ic">${ICN('person', '👤')}</div>
      <div class="fp-who"><b class="fp-nm">${esc(name)}</b><small class="fp-code">${show(c)}${since ? `<span>フレンドになった日 ${since}</span>` : ''}</small><small class="fp-st${p && (p.ver || p.x) ? ' bad' : ''}">${st}</small></div>
      <div class="fp-act">${acts}</div></div>${K.FriendRec ? K.FriendRec.plate(c, name) : ''}`;
  }
  function wirePlate(v, c) {
    const on = (sel, fn) => v.querySelectorAll(sel).forEach((b) => { b.onclick = (ev) => { ev.stopPropagation(); fn(b); }; });
    on('[data-go]', (b) => F.join(b.dataset.go));
    on('[data-call]', (b) => F.call(b.dataset.call));
    on('[data-add]', (b) => { const why = F.request(b.dataset.add); if (why) say(why); else { sfx('select'); repaint(); } });
  }
  F.plate = function (c) {
    const e = entry(c);
    if (!(e && e.st === 'ok') && !(K.FriendRec && K.FriendRec.has(c))) return null;
    view = c;
    const g = G.game;
    if (g.state === 'playing') { g.state = 'modal'; G.input.exitLock(); }
    if (K.NuFriends) { scrEl = K.NuFriends.show(c); if (e && e.st === 'ok' && performance.now() - (asked.get(c) || -1e9) > 3000) asked.set(c, -1e9); poll(); return scrEl; }
    const h = plateHTML(c), friend = !!(e && e.st === 'ok');
    const s = G.ui.screen(`<div class="panel mt-wrap fr-wrap" data-sig="fr-${c}"><div class="pn-scroll" id="fr-pv">${h}</div>
      <div class="mt-foot">${friend ? `<button class="mt-ref" id="fr-prm">フレンドから消す</button>` : ''}<span class="hs-sp"></span><button class="btn" id="fr-pback">↩ 戻る</button></div></div>`, 'dim mt-screen');
    scrEl = s;
    const $ = (q) => s.querySelector(q), v = $('#fr-pv');
    v._h = h; wirePlate(v, c);
    const back = () => { sfx('back'); F.open(back0); };
    $('#fr-pback').onclick = back;
    { const rm = $('#fr-prm'); if (rm) rm.onclick = () => { sfx('click'); G.ui.choice(`${esc((e && e.n) || show(c))} を消す`, 'この人との記録も消える。相手の一覧には残る。', [{ icon: '🗑', label: '消す', gone: true, onPick: () => { F.remove(c); F.open(back0); } }, { icon: '🚫', label: '消して受け付けない', onPick: () => { F.remove(c, true); F.open(back0); } }], () => F.plate(c)); }; }
    const gen = s._gen;
    const k = (ev) => { if (G.ui.gone(s, gen)) { window.removeEventListener('keydown', k, true); return; } if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); window.removeEventListener('keydown', k, true); G.game.escCloseT = performance.now(); back(); } };
    window.addEventListener('keydown', k, true);
    if (friend && performance.now() - (asked.get(c) || -1e9) > 3000) asked.set(c, -1e9);
    poll();
    return s;
  };
  F.view = () => view;
  function close() {
    scrEl = null; view = '';
    if (back0) { const b = back0; back0 = null; b(); return; }
    G.ui.clearScreen();
    const L = LB(); if (L && L.active) L.closeUI(); else if (G.game.state === 'modal') G.game.resume();
  }
  F.close = close;
  // (what the PC's own screen is drawn from: js/coop/nuifriends.js)
  F.parts = { note, R, entry, show, pres, pending, called, order, stateText, canGo, withHost, met0, wireBody, close, MAX_F, station: () => N().station, get back() { return back0; }, asked() { addFor = ''; },
    rules() { const r = K.lobbyEl; if (r) { r.style.display = ''; r.classList.add('hall'); } const b = back0; K._rulesBack = () => F.open(b); K.UI.rules(); },
    leave() { G.ui.choice('抜けますか？', '自分の降下口へ戻る。', [{ icon: '🚪', label: '抜ける', onPick: () => K.quit() }], () => F.open(back0)); } };

  // ---------------- installed by core.js, once the rest is in ----------------
  F.install = function () {
    R();
    const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    notesEl = document.createElement('div'); notesEl.id = 'fr-notes'; if (K.NuFriends) notesEl.className = 'nu'; document.body.appendChild(notesEl);
    N().oninbound = inbound;
    // (the station is opened as you first stand in the hall; it stays up through runs)
    const H = LB().hooks, en0 = H.onEnter;
    H.onEnter = function () { if (en0) en0.apply(this, arguments); F.boot(); };
    // (a run gone on with straight from the title - 続きから - or come back to by itself after a reload never stands in the hall: the
    // station is opened then too. Without it the page had no address: every friend saw it as not there, and nobody could come in)
    { const g = G.game, c0 = g.continueRun;
      g.continueRun = function () { const r = c0.apply(this, arguments); try { F.boot(); } catch (e) { console.error(e); } return r; };
      if (g.run && !g.run.lobby) F.boot(); }
    // the pause menu: the friends' screen
    const pz = G.ui.pause;
    G.ui.pause = function () {
      pz.apply(this, arguments);
      const col = document.querySelector('#screens .panel .col'), cx = document.querySelector('#p-codex');
      if (!col || document.getElementById('p-friends')) return;
      const b = document.createElement('button'); b.className = 'btn'; b.id = 'p-friends'; b.textContent = '👥 フレンド';
      // (one more button: kept within a phone's screen - the CSS above)
      col.classList.add('p-more');
      if (cx && cx.nextSibling) col.insertBefore(b, cx.nextSibling); else col.appendChild(b);
      b.onclick = () => { sfx('open'); F.open(() => G.ui.pause()); };
    };
    N().onstate = () => repaint();
    setInterval(() => { try { for (const c of [...lets.keys()]) letIn(c); poll(); met(); reclaim(); } catch (e) { console.error(e); } }, 1000);
  };
  F.boot = function () { K.station(); };
})();
