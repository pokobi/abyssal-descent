'use strict';
// The wire of the shared game. Each page has one station: its own address on the network, where friends ask after it and rooms are
// reached. The address is the friend code (friends.js), or a stand-in for a second tab of the same browser. Every line to or from the
// station has a kind: 'f' a friend's question (friends.js), 'r' a room's line (core.js).
// Two ways to carry it, one shape:
//   peer: WebRTC through PeerJS (the station's address is its peer id on the public broker). The script comes from a CDN and is fetched
//         only when the station is first wanted; when it cannot be had, the station says 'fail' and the game is played alone as ever.
//   local: the tabs of one browser through a BroadcastChannel, for the tests (lat / jit ms on every message, keeping its order, as a slow
//         reliable line). Chosen by ?local in the address, or window.ABYSS_NET = 'local' (the test tool sets it on every page).
// A room's transport (N.host / N.guest) keeps the shape core.js was written for:
//   t.onpeer(id)  t.onmsg(id, m)  t.onleave(id)  t.onerror(why)  t.onstage(s)  t.onopen()      t.send(id, m)  t.close()
//   (the host sees each guest by a number; a guest sees the host as 0)
(function () {
  const N = (window.CoopNet = {});
  const PREFIX = 'abyssal-descent-coop-';
  const PEERJS = 'https://cdn.jsdelivr.net/npm/peerjs@1.5.4/dist/peerjs.min.js';
  const qs = new URLSearchParams(location.search);
  N.A = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  N.code = function (n) {
    const A = N.A, k = n || 8; let s = '';
    try { const r = crypto.getRandomValues(new Uint32Array(k)); for (let i = 0; i < k; i++) s += A[r[i] % A.length]; } catch (e) { for (let i = 0; i < k; i++) s += A[Math.floor(Math.random() * A.length)]; }
    return s;
  };
  const net = qs.get('net') || window.ABYSS_NET || '';
  N.mode = qs.has('local') ? 'local' : net === 'local' ? 'local' : net === 'off' ? 'off' : 'peer';
  const LAT = +qs.get('lat') || 0, JIT = +qs.get('jit') || 0;
  // how long a room may take to be reached before it is given up, in ms; and, once its host is asked whether to let one in, how long the
  // answer is waited for (friends.js gives the host 30 s)
  N.WAIT = 15000; N.HOLD = 35000;

  // ---------------- the station ----------------
  // state: 'off' (not wanted yet), 'wait' (being set up), 'up', 'fail' (no network, or the script could not be had: why)
  const S = (N.station = { id: null, state: 'off', why: '', temp: false });
  const waiters = [];
  const set = (st, why) => {
    S.state = st; S.why = why || '';
    if (st === 'up' || st === 'fail') { const w = waiters.splice(0); for (const f of w) { try { f(st === 'up'); } catch (e) { console.error(e); } } }
    if (N.onstate) { try { N.onstate(st); } catch (e) { console.error(e); } }
  };
  N.whenUp = function (fn) { if (S.state === 'up') fn(true); else if (S.state === 'fail' || S.state === 'off') fn(false); else waiters.push(fn); };
  // a line that came in: { id (the other station), kind, open, send(m), close(), onopen, ondata, onclose } - core.js / friends.js take it
  N.oninbound = null;
  const inbound = (l) => {
    // (a room's line starts with its knock: who it is and what it asks; core.js says yes or no - N.admit)
    if (l.kind === 'r') { roomIn(l); return; }
    if (N.oninbound) N.oninbound(l); else l.close();
  };
  let impl = null;
  // the same address can be held by another tab of this browser: that one asked first (a second tab takes a stand-in)
  const tabs = (() => { try { return new BroadcastChannel('abyss-tabs'); } catch (e) { return null; } })();
  if (tabs) tabs.onmessage = (ev) => { const d = ev.data || {}; if (d.q && d.q === S.id && (S.state === 'up' || S.state === 'wait')) tabs.postMessage({ a: d.n }); };
  const heldHere = (id) => new Promise((ok) => {
    if (!tabs) { ok(false); return; }
    const n = Math.random().toString(36).slice(2), f = (ev) => { if (ev.data && ev.data.a === n) { tabs.removeEventListener('message', f); ok(true); } };
    tabs.addEventListener('message', f); tabs.postMessage({ q: id, n });
    setTimeout(() => { tabs.removeEventListener('message', f); ok(false); }, 350);
  });
  // start the station under the address id (fixed: no stand-in is taken when it is held elsewhere - an address given in the page's own
  // address, which the tests choose)
  N.start = function (id, fixed) {
    if (S.state === 'wait' || S.state === 'up') return;
    S.id = id; S.temp = false; set('wait');
    if (N.mode === 'off') { set('fail', 'off'); return; }
    const go = () => { impl = N.mode === 'local' ? localStation() : peerStation(); impl.open(S.id); };
    // (a broker that never answers: the station is said to have failed after a while - if it does come up later, it is up)
    const n0 = ++startN;
    setTimeout(() => { if (n0 === startN && S.state === 'wait') set('fail', 'time'); }, 30000);
    if (fixed) { go(); return; }
    heldHere(id).then((held) => { if (held) { S.id = N.code(10); S.temp = true; } go(); });
  };
  let startN = 0;
  // the address was taken (by this page's own earlier life on the broker, gone a moment ago, or another tab): asked again a few times, then a stand-in
  let takenN = 0;
  const taken = () => {
    // (N.stick: till then nothing but this address will do - the others look for the host at it, back.js)
    if ((takenN++ < 4 || Date.now() < (N.stick || 0)) && !S.temp) { setTimeout(() => { if (S.state === 'wait') impl.open(S.id); }, 3000); return; }
    S.id = N.code(10); S.temp = true; takenN = 0; impl.open(S.id);
  };
  N.stop = function () { if (impl) { try { impl.close(); } catch (e) { /* gone */ } } impl = null; set('off'); };
  N.held = (id) => heldHere(id); // (is this address held by another tab of this browser now: friends.js, taking its code back)
  // a line out to another station (kind 'f' or 'r'). Its onclose says why when it never opened: l.na (nobody at that address)
  N.connect = function (to, kind) {
    const l = mkLine(to, kind);
    if (S.state !== 'up' || !impl) { setTimeout(() => { l.na = true; l._end(); }, 0); return l; }
    impl.connect(l);
    return l;
  };
  function mkLine(id, kind) {
    const l = { id, kind, open: false, na: false, onopen() {}, ondata() {}, onclose() {} };
    let done = false;
    l._end = () => { if (done) return; done = true; l.open = false; try { l.onclose(); } catch (e) { console.error(e); } };
    l._open = () => { if (done || l.open) return; l.open = true; try { l.onopen(); } catch (e) { console.error(e); } };
    l._data = (m) => { if (done) return; try { l.ondata(m); } catch (e) { console.error(e); } };
    return l;
  }

  // ---------------- a word too long for the line ----------------
  // PeerJS carries no word of 16300 bytes or more as json (it says 'message-too-big' and sends none of it; the line itself stands). Such a
  // word goes over in pieces, one right after another - { t: '_pc', k: which, n: of how many, d: its part of the text } - and is put together
  // again on the other side before anybody reads it (the line keeps its order). 5000 letters a piece: under the limit whatever they are
  // (three bytes each at most). None longer than PC_MAX pieces is sent or taken; what is broken, or left off halfway, is dropped
  const PC = '_pc', PC_LEN = 5000, PC_MAX = 120;
  N.pieces = function (m) {
    const s = JSON.stringify(m), n = Math.ceil(s.length / PC_LEN), out = [];
    if (n > PC_MAX) { console.warn('coop: a word too long to send', m.t, s.length); return out; }
    for (let k = 0; k < n; k++) out.push({ t: PC, k, n, d: s.slice(k * PC_LEN, (k + 1) * PC_LEN) });
    return out;
  };
  // (one for each line: given all that comes in, it gives back what is to be read, undefined while there is nothing)
  N.joiner = function () {
    let got = null, n = 0;
    return (m) => {
      if (!m || m.t !== PC) { got = null; return m; }
      if (m.k === 0) { got = []; n = m.n; }
      if (!got || m.n !== n || m.k !== got.length || !Number.isInteger(n) || n < 1 || n > PC_MAX || typeof m.d !== 'string' || m.d.length > PC_LEN) { got = null; return undefined; }
      got.push(m.d); if (got.length < n) return undefined;
      const s = got.join(''); got = null;
      try { return JSON.parse(s); } catch (e) { return undefined; }
    };
  };

  // ---------------- PeerJS ----------------
  let peerLoad = null;
  // (the script is marked data-opt: index.html's "the game did not load" notice is not for it)
  const loadPeer = () => peerLoad || (peerLoad = new Promise((ok, no) => {
    if (typeof window.Peer === 'function') { ok(); return; }
    const s = document.createElement('script'); s.src = PEERJS; s.async = true; s.setAttribute('data-opt', '1');
    const tm = setTimeout(() => no(new Error('slow')), 20000);
    s.onload = () => { clearTimeout(tm); if (typeof window.Peer === 'function') ok(); else no(new Error('none')); };
    s.onerror = () => { clearTimeout(tm); peerLoad = null; no(new Error('blocked')); };
    document.head.appendChild(s);
  }));
  // The ways two pages find each other: straight (STUN), and through a relay (TURN) where they cannot - one on IPv4 alone and one whose
  // IPv4 does not hold, a strict router. The broker's own relays are gone (2026-12-21), so a relay of the game's own is named here
  // (Metered's free tier; over UDP, TCP and TLS, so a line that lets only the web through still reaches it)
  const TURN_U = 'ad0a3e8b57a435153929a589', TURN_C = 'YGo+h9lTqIw96YhN';
  const ICE = [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun.relay.metered.ca:80' },
    { urls: 'turn:standard.relay.metered.ca:80', username: TURN_U, credential: TURN_C },
    { urls: 'turn:standard.relay.metered.ca:80?transport=tcp', username: TURN_U, credential: TURN_C },
    { urls: 'turn:standard.relay.metered.ca:443', username: TURN_U, credential: TURN_C },
    { urls: 'turns:standard.relay.metered.ca:443?transport=tcp', username: TURN_U, credential: TURN_C },
  ];
  function peerStation() {
    let peer = null, closed = false;
    const pending = new Map();
    const o = {};
    o.open = (id) => {
      loadPeer().then(() => {
        if (closed) return;
        try { if (peer) peer.destroy(); } catch (e) { /* the old one */ }
        try { peer = new window.Peer(PREFIX + id, { debug: 0, config: { iceServers: ICE } }); } catch (e) { set('fail', 'err'); return; }
        const p = peer;
        p.on('open', () => { if (p === peer) set('up'); });
        p.on('connection', (c) => {
          const md = c.metadata || {}, l = mkLine(String(c.peer || '').slice(PREFIX.length), md.k === 'r' ? 'r' : 'f');
          wire(l, c); c.on('open', () => { l._open(); inbound(l); });
        });
        p.on('error', (e) => {
          if (p !== peer) return;
          const t = e && e.type;
          if (t === 'peer-unavailable') { const m = /peer\s+(\S+)/i.exec(String(e.message || '')), who = m ? m[1].slice(PREFIX.length) : ''; for (const l of [...pending.values()]) if (!who || l.id === who) { l.na = true; pending.delete(l); l._end(); } return; }
          if (t === 'unavailable-id') { if (S.state === 'wait') taken(); return; }
          if (S.state === 'wait') set('fail', t || 'err');
        });
        // (the broker lost: the lines between players stand; asked again a few seconds later, so new ones can find this station)
        p.on('disconnected', () => { setTimeout(() => { try { if (!closed && p === peer && p.disconnected && !p.destroyed) p.reconnect(); } catch (e) { /* tried */ } }, 3000); });
      }, () => { if (!closed) set('fail', 'load'); });
    };
    const wire = (l, c) => {
      // (too long: said by PeerJS within the call itself, so only such a word is ever made into text twice)
      const join = N.joiner(); let big = false;
      l.send = (m) => { if (!l.open) return; big = false; try { c.send(m); if (big) for (const q of N.pieces(m)) c.send(q); } catch (e) { /* the line is going */ } };
      l.close = () => { try { c.close(); } catch (e) { /* gone */ } l._end(); };
      c.on('data', (m) => { const w = join(m); if (w !== undefined) l._data(w); });
      c.on('close', () => { pending.delete(l); l._end(); });
      c.on('error', (e) => { if (e && e.type === 'message-too-big') { big = true; return; } pending.delete(l); l._end(); });
    };
    o.connect = (l) => {
      let c; try { c = peer.connect(PREFIX + l.id, { reliable: true, serialization: 'json', metadata: { k: l.kind } }); } catch (e) { setTimeout(() => { l.na = true; l._end(); }, 0); return; }
      if (!c) { setTimeout(() => { l.na = true; l._end(); }, 0); return; } // (the broker's line is down just now: no way out to anybody)
      pending.set(l, l); wire(l, c);
      c.on('open', () => { pending.delete(l); l._open(); });
      setTimeout(() => { if (!l.open && pending.has(l)) { pending.delete(l); l.na = true; try { c.close(); } catch (e) { /* gone */ } l._end(); } }, 10000);
    };
    o.close = () => { closed = true; try { if (peer) peer.destroy(); } catch (e) { /* gone */ } };
    return o;
  }

  // ---------------- one browser's tabs (the tests) ----------------
  // on the channel: { op: 'claim' | 'taken' | 'open' | 'ok' | 'd' | 'x', to, from, c (the line's own number, from its opener), k, m }
  function localStation() {
    const bc = new BroadcastChannel('abyss-net-local');
    const lines = new Map();
    let me = null, closed = false;
    const o = {};
    const key = (from, c) => from + ':' + c;
    const post = (d) => { if (!closed) bc.postMessage(d); };
    // (each line keeps its own order under the delays: its messages wait in a queue of their own and are let out in turn. A timer each
    // let two due within the same millisecond out the wrong way round - a timer's wait is whole milliseconds)
    const later = (l, fn) => {
      if (!LAT && !JIT) { fn(); return; }
      const when = Math.max(l._at || 0, performance.now() + LAT + Math.random() * JIT); l._at = when;
      (l._q || (l._q = [])).push([when, fn]);
      letOut(l);
    };
    const letOut = (l) => {
      if (l._qt || !l._q.length) return;
      l._qt = setTimeout(() => {
        l._qt = 0;
        const q = l._q, now = performance.now() + 1;
        try { while (q.length && q[0][0] <= now) { const f = q.shift()[1]; if (!closed) f(); } } finally { letOut(l); }
      }, Math.max(0, l._q[0][0] - performance.now()));
    };
    const bind = (l, peerId, c) => {
      lines.set(key(peerId, c), l);
      l.send = (m) => { if (l.open) post({ op: 'd', to: l.id, from: me, c: l._c, m }); };
      l.close = () => { if (l.open || !l._gone) post({ op: 'x', to: l.id, from: me, c: l._c }); lines.delete(key(peerId, c)); l._gone = true; l._end(); };
    };
    bc.onmessage = (ev) => {
      const d = ev.data || {};
      if (d.op === 'claim') { if (me && d.id === me) post({ op: 'taken', n: d.n }); return; }
      if (d.op === 'taken') { if (claimN && d.n === claimN) { claimN = null; clearTimeout(claimT); taken(); } return; }
      if (!me || d.to !== me) return;
      if (d.op === 'open') {
        const l = mkLine(d.from, d.k === 'r' ? 'r' : 'f'); l._c = d.c; bind(l, d.from, d.c);
        post({ op: 'ok', to: d.from, from: me, c: d.c });
        later(l, () => { l._open(); inbound(l); });
        return;
      }
      const l = lines.get(key(d.from, d.c)); if (!l) return;
      if (d.op === 'ok') { clearTimeout(l._tm); later(l, () => l._open()); }
      else if (d.op === 'd') later(l, () => l._data(d.m));
      else if (d.op === 'x') { lines.delete(key(d.from, d.c)); l._gone = true; later(l, () => l._end()); }
    };
    let claimN = null, claimT = 0;
    o.open = (id) => {
      me = null; claimN = Math.random().toString(36).slice(2);
      post({ op: 'claim', id, n: claimN });
      claimT = setTimeout(() => { claimN = null; me = id; set('up'); }, 250);
    };
    o.connect = (l) => {
      l._c = Math.random().toString(36).slice(2, 10); bind(l, l.id, l._c);
      post({ op: 'open', to: l.id, from: me, c: l._c, k: l.kind });
      l._tm = setTimeout(() => { if (!l.open) { lines.delete(key(l.id, l._c)); l.na = true; l._end(); } }, 1500);
    };
    o.close = () => { for (const l of [...lines.values()]) { try { l.close(); } catch (e) { /* gone */ } } closed = true; bc.close(); };
    // (a page closed or loaded again says so to every line it has: the real line tells of it by itself)
    window.addEventListener('pagehide', () => { for (const l of lines.values()) post({ op: 'x', to: l.id, from: me, c: l._c }); });
    return o;
  }

  // ---------------- rooms ----------------
  // A line of kind 'r' says first who it is and what it asks (the knock: { t: 'knock', v: the build, bt: when the page was made, n: the
  // name, pid }). N.admit (core.js) answers: { ok } - it comes in (the room's host transport takes it), { go: id } - this page is a guest:
  // the asker is sent on to that host, { no: why } - turned away. The answer may come later (a host asked to let one in).
  N.admit = null;
  N._host = null;
  function roomIn(l) {
    let knocked = false;
    l.ondata = (m) => {
      if (knocked || !m || m.t !== 'knock') return;
      knocked = true;
      const r = N.admit ? N.admit(m, l) : { ok: 1 };
      // (an answer that waits on the host - asked first whether to let one in: the asker is told to wait on, past its usual wait)
      if (r && typeof r.then === 'function') l.send({ t: 'hold' });
      Promise.resolve(r).then((d) => {
        d = d || {};
        if (!l.open) return;
        if (d.ok && N._host) { N._host.take(l, m); return; }
        l.send(d.go ? { t: 'goto', to: d.go } : { t: 'nope', why: d.no || 'closed', w: d.w });
        setTimeout(() => l.close(), 1500);
      }, (e) => { console.error(e); l.close(); });
    };
    // (a line that says nothing is not kept)
    setTimeout(() => { if (!knocked) l.close(); }, 20000);
  }
  N.host = function () {
    const t = { onpeer() {}, onmsg() {}, onleave() {}, onerror() {} };
    const lines = new Map(); let next = 1, closed = false;
    t.take = (l, k) => {
      const id = next++; lines.set(id, l);
      l.ondata = (m) => { if (!closed) t.onmsg(id, m); };
      l.onclose = () => { if (lines.get(id) === l) { lines.delete(id); if (!closed) t.onleave(id); } };
      l.send({ t: 'in' });
      t.onpeer(id, k, l.id);
    };
    t.send = (id, m) => { const l = lines.get(id); if (l) l.send(m); };
    t.addr = (id) => { const l = lines.get(id); return l ? l.id : ''; };
    t.close = () => { closed = true; for (const l of lines.values()) { try { l.close(); } catch (e) { /* gone */ } } lines.clear(); if (N._host === t) N._host = null; };
    N._host = t;
    setTimeout(() => { if (closed) return; if (t.onstage) t.onstage('open'); if (t.onopen) t.onopen(); }, 0);
    return t;
  };
  // a guest's line to the room at station `to`, saying k. A guest of that room sends it on to its host ('goto', followed twice at most).
  // Its failure (t.onerror) is a word: 'na' nobody there (or not open yet), 'net' no network of our own, 'time', or the host's no:
  // 'ver' (with w: 'me' / 'you' - whose page is the older), 'full', 'closed', 'nf' (not a friend), 'deny', 'busy', 'end'
  N.guest = function (to, k) {
    const t = { onpeer() {}, onmsg() {}, onleave() {}, onerror() {} };
    let line = null, closed = false, up = false, hops = 0, held = false;
    t.to = to;
    const fail = (why, w) => { if (closed || up) return; t.close(); t.onerror(why, w); };
    // the wait for the host's word: only the time this page was itself awake counts (as core.js K.open's own wait). Timed by the wall
    // clock, a page busy loading - a phone, a machine busy with something else, the first frames of the game being made - gave up on
    // a host that had answered at once: its answer waited behind the work, the time ran out, and the player was told the host did
    // not answer (相手から応答がない)
    let waited = 0, lastT = performance.now(), limit = N.WAIT, onOver = () => fail(S.state !== 'up' ? 'net' : line && line.open ? 'time' : 'na');
    const look = setInterval(() => {
      const now = performance.now(), d = now - lastT; lastT = now;
      if (closed || up) { clearInterval(look); return; }
      if (d < 2000) waited += d;
      if (waited > limit) { clearInterval(look); onOver(); }
    }, 250);
    const tm = { stop: () => clearInterval(look), again: (ms, f) => { waited = 0; limit = ms; onOver = f; } };
    const dial = () => {
      if (closed || up) return;
      N.whenUp((ok) => {
        if (closed || up) return;
        if (!ok) { fail('net'); return; }
        if (t.onstage) t.onstage('find');
        const l = (line = N.connect(t.to, 'r'));
        l.onopen = () => { l.send(Object.assign({ t: 'knock' }, k)); if (t.onstage) t.onstage('join'); };
        l.ondata = (m) => {
          if (!m || closed) return;
          if (up) { t.onmsg(0, m); return; }
          if (m.t === 'in') { up = true; tm.stop(); t.onpeer(0); return; }
          if (m.t === 'hold') { tm.again(N.HOLD, () => fail('time')); held = true; if (t.onstage) t.onstage('ask'); return; }
          if (m.t === 'nope') { fail(String(m.why || 'closed'), m.w); return; }
          if (m.t === 'goto' && typeof m.to === 'string' && hops < 2) { hops++; t.to = m.to; k = Object.assign({}, k, { via: l.id }); line = null; l.onclose = () => {}; l.close(); setTimeout(dial, 300); }
        };
        // (a station not there yet - its page still loading, or a moment behind the one who was told of it - is asked for again every 2 s while the wait lasts)
        l.onclose = () => {
          if (closed) return;
          if (up) { t.onleave(0); return; }
          if (line !== l) return;
          if (!held && waited < N.WAIT - 2500) setTimeout(dial, 2000); else fail(l.na ? 'na' : 'time');
        };
      });
    };
    dial();
    t.send = (id, m) => { if (up && line) line.send(m); };
    t.close = () => { closed = true; tm.stop(); if (line) { try { line.close(); } catch (e) { /* gone */ } } };
    return t;
  };
})();
