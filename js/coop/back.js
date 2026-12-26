'use strict';
// Co-op: a run goes on after a line is cut, whoever's it was.
//   a guest cut off (its network, its page loaded again): the host keeps its place for two minutes (K.away) - its card stays among the
//     others' with the time left, no foe goes for it, nobody takes its seat - and its own page waits on a screen (K.cut), asking for the
//     host again and again. Found, the page is loaded afresh and goes straight back into the run, with what it carried (host.js K.saved).
//     The page is loaded again because it was wrapped for the line that is gone: a fresh one has nothing left over from it.
//   the host cut off (its page loaded again, the browser gone down): what it needs to go on is kept (the mark: which record, whose run, who
//     was in it, at what address). Its page comes up again at the same address and waits for the others (K.gather); all back - or the host
//     does not wait - and everyone goes on together from the entrance of the area, out of the host's record.
//   on another day: everyone meets in the hall and the host picks the record at the stele (hall.js): the same way in (host.js K.begin).
//   on the wire: 'bye' says how one goes - back: 1 its page comes back in a moment, end: 1 the host has left the run (k: 1 its record
//     stays); 'aw' the places kept; 'ga' how many are back while the host gathers them, 'gx' that it does not after all; 'go' rs: 1 a
//     record is taken up together. A knock with pr: 1 only asks whether the host is there: 'here', 'busy' (ask again) or 'end'; with gv: 1
//     it says that this one is not coming back. 'dw' whom the run is held for while everyone left is down, 'dg' one gives that up
(function () {
  const K = G.Coop, U = G.U, esc = U.esc;
  const GM = () => G.game, N = () => window.CoopNet, LB = () => G.Lobby;
  const qs = new URLSearchParams(location.search);
  // how long a place is kept, and the others wait for the host (bk: in seconds, for the tests)
  const WAIT = (+qs.get('bk') || 120) * 1000;
  K.BACK_MS = WAIT;
  const mmss = (ms) => { const s = Math.max(0, Math.ceil(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
  const get = (S, k) => { try { return JSON.parse(S.getItem(k) || 'null'); } catch (e) { return null; } };
  const put = (S, k, v) => { try { if (v === null) S.removeItem(k); else S.setItem(k, JSON.stringify(v)); } catch (e) { /* no storage */ } };
  const plainNav = () => !['go', 'join', 'hall', 'coop', 'f'].some((k) => qs.has(k));

  // ---------------- who is who ----------------
  // One who comes back is known by its tab (pid), else by its station's address, else by the code of its save - that one only when a single
  // one of that code is missing
  const find = (list, who) => {
    if (!who) return null;
    const f = who.fc ? list.filter((a) => a.fc === who.fc) : [];
    return (who.pid && list.find((a) => a.pid === who.pid)) || (who.addr && list.find((a) => a.addr === who.addr)) || (f.length === 1 ? f[0] : null);
  };
  const row = (o) => ({ name: o.name, pid: o.pid || '', addr: o.addr || '', fc: o.fc || '', cls: o.cls || '', col: o.col !== undefined ? o.col : K.cols[o.id] });

  // ---------------- the host: the places kept ----------------
  K.away = new Map(); // key (host.js saveKey) -> { name, pid, addr, fc, cls, col, until, led, up, ask }
  K.awList = [];      // a guest's: the same as the host last told it
  K.goAway = function (rp) {
    const g = GM();
    if (K.role !== 'host' || !K.live || g.won || !g.run || !rp.hi) return false;
    // (up: was it on its feet, ar: in which area - of one cut off again on its way in, not heard of since, as it was the first time)
    const o = row(rp), was = rp.first === undefined && rp.wasUp !== undefined, up = was ? rp.wasUp : !rp.dead, ar = was ? rp.wasAr : g.area;
    // (the same one is in already, by a new line: no place to keep. It has yet to come into the run, though, and is waited for as one up -
    // K.holdWipe)
    const same = find([...K.players.values(), ...K.pend.values()].filter((p) => p.id && p !== rp && p.hi), { pid: o.pid, addr: o.addr });
    if (same) { same.wasUp = up; same.wasAr = ar; same.until = Date.now() + WAIT; return false; }
    K.away.set(K.saveKey(rp), Object.assign(o, { until: Date.now() + WAIT, led: rp.led, up, ar }));
    sayAway();
    return true;
  };
  K.backIn = function (rp) {
    const a = find([...K.away.values()], rp); if (!a) return false;
    for (const [k, v] of K.away) if (v === a) K.away.delete(k);
    rp.wasUp = a.up; rp.wasAr = a.ar;
    sayAway();
    return true;
  };
  // One cut off that has found the host again (its knock) is loading its page, or already waits to come in: its place is not let go in the
  // midst of that, LOAD ms past its time at the most - what its own page gives itself for it (toRoom)
  const LOAD = 30000;
  K.askedBack = function (who) { const a = find([...K.away.values()], who); if (a) a.ask = Date.now(); };
  const coming = (a) => Date.now() - (a.ask || 0) < LOAD || !!find([...K.pend.values()], a);
  // one cut off that went back to its own hall instead: nothing to wait for
  K.notBack = function (who) {
    const a = find([...K.away.values()], who); if (!a) return;
    for (const [k, v] of K.away) if (v === a) K.away.delete(k);
    if (K.feed) K.feed(`<b>${esc(a.name)}</b> が抜けた`, true);
    sayAway();
  };
  // (the seats kept, but for the one asking: its own is not in its way)
  K.awaySeats = function (who) { const L = [...K.away.values()], a = find(L, who); return L.filter((x) => x !== a).length; };
  const awRows = (L) => (L || [...K.away.values()]).map((a) => [a.name, a.col, Math.max(0, Math.round((a.until - Date.now()) / 1000)), a.cls]);
  function sayAway(to) { if (K.role === 'host' && K.live) K.send({ t: 'aw', a: awRows() }, to); }
  K.sayAway = sayAway;
  const readRows = (l) => l.filter(Array.isArray).slice(0, 4).map((r) => ({ name: K.cleanName(r[0]), col: r[1], until: Date.now() + (+r[2] || 0) * 1000, cls: r[3] }));
  K.handlers.aw = function (m) { if (K.role !== 'guest') return; K.awList = readRows(m.a); };
  // their cards, under the others' (core.js hud)
  const colHex = (c) => ['#ffd27a', '#7ad0ff', '#ff9ab0', '#9aef8a'][c] || '#c9b88f';
  K.awayCards = function () {
    const L = K.role === 'host' ? [...K.away.values()] : K.awList; let h = '';
    for (const a of L) h += `<div class="ch-p away" style="--pc:${colHex(a.col)}"><div class="ch-top"><div class="ch-ic">${esc((a.name || '?').slice(0, 1))}</div><div class="ch-nm">${esc(a.name)}</div><div class="ch-ping">${mmss(a.until - Date.now())}</div></div><div class="ch-row ch-t"><span class="ch-tag">🔌 切断中</span></div></div>`;
    return h;
  };
  // ---------------- everyone left is down, and one who was up is cut off ----------------
  // With no lantern left that was the end of the run (host.js checkWipe), while the one who could have got the others up was on its way back.
  // The run is held as long as a place is kept for one who was up as its line went (or it is there by a new line, about to come in): until it
  // is back, until its time is out, or until everyone still here has given it up - the interact key held, each for itself: one giving up does
  // not end it for another. One who left by its own will has no place kept; one who was down as its line went could get nobody up. Neither
  // is waited for - unless the others have gone on to another area since: there it comes back on its feet (client.js).
  //   K.downWait, the same on every page: null, or a: whom (as awRows), g: the ids of those who have given up
  const GIVE_MS = 1500;
  K.downWait = null;
  const able = (up, ar) => up || (up === false && ar !== GM().area);
  // (the host, everyone down and no lantern: is the run to be held)
  K.holdWipe = function () {
    const outside = [...K.pend.values()].filter((p) => able(p.wasUp, p.wasAr) && Date.now() < p.until).map((p) => Object.assign(row(p), { until: p.until }));
    const L = [...K.away.values()].filter((a) => able(a.up, a.ar)).concat(outside), ids = [...K.players.keys()], w = K.downWait || { g: [], at: 0 };
    w.a = L; w.g = w.g.filter((id) => ids.includes(id));
    if (!L.length || ids.every((id) => w.g.includes(id))) { K.holdOff(); return false; }
    K.downWait = w;
    const sig = JSON.stringify([L.map((a) => a.name), w.g]), now = Date.now();
    if (w.sig !== sig || now - w.at > 3000) { w.sig = sig; w.at = now; K.send({ t: 'dw', a: awRows(L), g: w.g }); }
    return true;
  };
  K.holdOff = function () { if (!K.downWait) return; K.downWait = null; K.send({ t: 'dw', a: [], g: [] }); };
  // (a guest's is as old as the host's last word of it, which comes every 3 s)
  const held = () => { const w = K.downWait; return w && (K.role === 'host' || Date.now() - w.at < 8000) ? w : null; };
  K.handlers.dw = function (m) {
    if (K.role !== 'guest') return;
    const was = held(), a = readRows(m.a), g = m.g.filter(Number.isInteger);
    if (!a.length) { K.downWait = null; return; }
    // (the time is told in whole seconds: one that is off by no more than that is the one already running)
    for (const r of a) { const o = was && was.a.find((q) => q.name === r.name); if (o && Math.abs(o.until - r.until) < 1600) r.until = o.until; }
    // (the word that this one has given up, lost on its way: said again)
    if (was && was.g.includes(K.id) && !g.includes(K.id)) { g.push(K.id); K.send({ t: 'dg' }); }
    K.downWait = { a, g, at: Date.now() };
  };
  K.handlers.dg = function (m, from) { const w = K.downWait; if (K.role === 'host' && w && K.players.has(from) && !w.g.includes(from)) w.g.push(from); };
  // The hold: from a press made while the wait is on the screen (a key held since the fight is not one) until it is let go (core.js hands
  // over both, read before the keys of one down are taken away). How far it is, 0-1: giveK
  let giveT = 0, giveAt = 0;
  const giveK = () => (giveT ? Math.min(1, (performance.now() - giveT) / GIVE_MS) : 0);
  K.giveHold = function (hit, up) {
    // (not looked at for half a second - a menu over the game, the page put away: whether the key was let go meanwhile is not known)
    const w = held(), now = performance.now(), gap = now - giveAt > 500; giveAt = now;
    if (!w || up || gap || K._cut || K.chatting || document.hidden || K.screenUp() || w.g.includes(K.id)) { giveT = 0; return; }
    if (hit) giveT = now;
    if (giveK() < 1) return;
    giveT = 0; w.g.push(K.id); G.sfx.ui('click');
    if (K.role === 'guest') K.send({ t: 'dg' });
  };
  // What one down reads of it: whom, how long still, the key, who has given up. All its words and parts are made here (#coop-dw, put into
  // #coop-spec by team.js K.specCam); a phone's button for it says the same and fills as it is held (mobile.js, G.mGive)
  const GIVE = '長押しで諦める', phone = () => document.documentElement.classList.contains('m');
  K.downWaitHTML = function () {
    const w = held(); if (!w) return '';
    const who = w.a.map((a) => `<b style="--pc:${colHex(a.col)}">${esc(a.name)}</b>`).join('・'), left = Math.max(...w.a.map((a) => a.until)) - Date.now();
    const key = phone() || w.g.includes(K.id) ? '' : `<span class="dw-k"><kbd>${G.K('interact')}</kbd>${GIVE}<i class="dw-b"><i class="dw-f"></i></i></span>`;
    const gave = w.g.map((id) => K.players.get(id)).filter(Boolean).map((p) => esc(p.name));
    const sm = key + (gave.length ? `<span class="dw-g">諦めた ${gave.length}/${K.players.size}　${gave.join('・')}</span>` : '');
    return `<div id="coop-dw">${who} の接続を待っている<em class="dw-t">${mmss(left)}</em>${sm ? `<small>${sm}</small>` : ''}</div>`;
  };
  // (the bar goes on every frame, the words once a second)
  K.downWaitBar = function (box) { const f = box.querySelector('.dw-f'); if (f) f.style.transform = `scaleX(${giveK().toFixed(3)})`; };

  // one of the run the host has: missing just now, waited for, or with things kept in this run
  K.mateOf = function (who) {
    if (find([...K.away.values()], who)) return true;
    if (K._gather && find(K._gather.d.m, who)) return true;
    const rid = K.runId(), S = K.saved || {};
    return !!rid && !!find(Object.keys(S).filter((k) => S[k] && S[k].r === rid).map((k) => ({ pid: k.slice(0, 2) === 'p:' ? k.slice(2) : '', addr: S[k].addr, fc: S[k].fc })), who);
  };

  // ---------------- the host: the mark ----------------
  // Which record, which run, who is in it: written while others are in the run, so a page that comes up again within the two minutes - the
  // same tab, or another once the browser is back - can call them together. Gone once the run is over or left on purpose
  const MARK = 'abyss_coop_mark';
  const kept = (g) => { try { return !!(g.slot && g.run && !g.run.lobby && !g.run.dev && localStorage.getItem(g.runKey())); } catch (e) { return false; } };
  const mates = () => [...K.players.values()].filter((p) => p.id && p.hi).map(row).concat([...K.away.values()].map(row));
  K.writeMark = function () {
    const g = GM();
    if (K.role !== 'host' || !K.live || K._leaving || g.won || !kept(g)) { K.dropMark(); return false; }
    const m = mates(); if (!m.length) { K.dropMark(); return false; }
    const d = { slot: g.slot, rid: K.runId(), t: Date.now(), id: N().station.id, m };
    put(sessionStorage, MARK, d); put(localStorage, MARK, d); K._marked = 1;
    return true;
  };
  // (another tab's is left alone: only a page that wrote one, or took one up, puts it away)
  K.dropMark = function () { if (!K._marked) return; K._marked = 0; put(sessionStorage, MARK, null); put(localStorage, MARK, null); };
  const readMark = () => {
    if (!plainNav() || K._back || (qs.has('room') && !qs.has('host'))) return null;
    const d = get(sessionStorage, MARK) || get(localStorage, MARK);
    if (!d || !Array.isArray(d.m) || !d.m.length || typeof d.id !== 'string' || !(Date.now() - d.t < WAIT)) return null;
    const r = GM().loadRun(d.slot);
    return r && r.run && r.run.rid && r.run.rid === d.rid ? d : null;
  };

  // (a page that goes back into a room by itself does not make every field first: preload.js)
  if (G.Load) G.Load.ways.push(() => K.byAddr() || !!readMark());

  // The lanterns burnt and who is down, in the area under way, put on the record as they change: taken up from the entrance, a run gives
  // back what was carried in - not the lanterns spent since, nor full health to one who was down
  let ledSig = '', ledA = -1;
  function led() {
    const g = GM(), P = G.player;
    if (K.role !== 'host' || !K.live || g.transitioning || g._warming || g.won || !kept(g)) return;
    const m = { h: [P.revives, P.dead ? 1 : 0] };
    for (const rp of K.players.values()) if (rp.id && rp.hi && rp.first !== undefined && !rp.inHall) m[K.saveKey(rp)] = [rp.rev | 0, rp.dead ? 1 : 0];
    for (const [k, a] of K.away) if (a.led) m[k] = a.led;
    const s = JSON.stringify(m), first = ledA !== g.area; if (s === ledSig && !first) return;
    ledSig = s; ledA = g.area;
    for (const rp of K.players.values()) if (m[K.saveKey(rp)]) rp.led = m[K.saveKey(rp)];
    if (first) return; // (the record was written as this area was entered: it says the same)
    const d = g.loadRun(); if (!d || d.area !== g.area) return;
    d.led = { a: g.area, m };
    try { localStorage.setItem(g.runKey(), JSON.stringify(d)); } catch (e) { /* the record as it was */ }
  }
  // (core.js continueRun: of each one's things as kept, before the run is taken up; and of the host's own, after)
  K.ledOf = (d) => (d && d.led && d.led.a === d.area && d.led.m && typeof d.led.m === 'object' ? d.led.m : null);

  // ---------------- the host is back: the others gathered ----------------
  const box = () => K.backEl;
  // (one place for these screens - the frame over the game that the line cut and the end use: its parts are put in place, so a button being
  // pressed stays the same node while the time under it runs)
  function show(html, act) {
    const b = box(); b.style.display = 'flex'; b.style.cursor = 'default';
    b.onclick = (e) => { const t = e.target.closest && e.target.closest('[data-bk]'); if (!t || t.disabled) return; try { G.sfx.init(); G.sfx.ui('click'); } catch (er) { /* no sound */ } act(t.dataset.bk); };
    if (b._bk !== html) { b._bk = html; G.ui.put(b, html); }
  }
  function hide() { const b = box(); b.style.display = 'none'; b.style.cursor = ''; b.onclick = null; b._bk = ''; b.innerHTML = ''; }
  const btn = (k, t, pri) => `<button class="btn${pri ? ' primary' : ''}" data-bk="${k}">${t}</button>`;
  const frame = (t, s, list, btns, bad) => `<div class="cb-box bk${bad ? ' bad' : ''}"><div class="cb-t">${t}</div><div class="cb-s">${s}</div>${list}<div class="cb-b">${btns}</div></div>`;

  const present = (m) => [...K.players.values()].find((p) => p.id && p.hi && find([m], p)) || null;
  K.gather = function (d) {
    const g = (K._gather = { d, until: d.t + WAIT, all: 0, said: '' });
    const r = GM().loadRun(d.slot);
    g.area = r ? r.area : 0; g.diff = r && r.run ? r.run.diff : null;
    K._marked = 1; K._post = true; K._gaId = d.id; N().stick = g.until + 30000;
    for (const m of d.m) K.knowAgain(m);
    // (the station up under another address meanwhile: put away, the others look for this one)
    if (N().station.state !== 'off' && N().station.id !== d.id) N().stop();
    if (!K.net) K.open(d.id, true, K.myName());
    clearInterval(g.iv); g.iv = setInterval(() => { try { gatherTick(); } catch (e) { console.error(e); } }, 250);
    gatherTick();
  };
  K.gaMsg = () => { const g = K._gather; return g ? { n: g.d.m.filter(present).length, m: g.d.m.length, a: g.area } : undefined; };
  function gatherTick() {
    const g = K._gather; if (!g) return;
    if (N().station.state === 'fail') K.station(); // (its own network not back yet: asked again)
    const now = Date.now(), here = g.d.m.map(present), n = here.filter(Boolean).length, all = n === g.d.m.length, late = now > g.until;
    const ga = K.gaMsg(), s = JSON.stringify(ga); if (s !== g.said) { g.said = s; K.send({ t: 'ga', n: ga.n, m: ga.m, a: ga.a }); }
    const up = !G.Load || G.Load.done; // (not before this page is up itself: its warm-ups and the area's would be made in the midst of each other)
    if (all) { g.all = g.all || now; if (now - g.all > 1200 && up) { resumeAll(); return; } } else g.all = 0;
    if (g.go && up) { resumeAll(); return; }
    const goes = (k) => { if (k !== 'go') { gatherOff(); return; } g.go = 1; gatherTick(); };
    if (K.NuRoom) {
      show(K.NuRoom.wait({ title: all ? '全員そろった' : late && !n ? '仲間が戻らなかった' : '仲間を待っている', bad: late && !n, say: `エリア ${g.area}${g.diff && G.Run.DIFFS[g.diff.id] ? '・' + esc(G.Run.label(g.diff)) : ''} の入口から再開`, left: all || late ? undefined : g.until - now, of: WAIT, busy: !all && !late,
        who: g.d.m.map((m, i) => ({ name: m.name, cls: (here[i] && here[i].cls) || m.cls, col: colHex(m.col), on: !!here[i], say: here[i] ? '戻った' : late ? '不在' : '接続待ち' })),
        acts: [{ k: 'hall', label: '降下口へ戻る' }, { k: 'go', go: 1, off: !!g.go, label: n ? '今すぐ再開' : late ? '一人で再開' : '待たずに再開' }] }), goes);
      return;
    }
    const list = `<div class="bk-l">${g.d.m.map((m, i) => { const C = G.Classes.BY[(here[i] && here[i].cls) || m.cls]; return `<div class="bk-p${here[i] ? ' on' : ''}" style="--pc:${colHex(m.col)}"><i class="bk-g"></i><b>${esc(m.name)}</b><small>${C ? C.icon + ' ' + esc(C.name) : ''}</small><em>${here[i] ? '戻った' : late ? '不在' : '接続待ち'}</em></div>`; }).join('')}</div>`;
    const where = `エリア ${g.area}${g.diff && G.Run.DIFFS[g.diff.id] ? '・' + esc(G.Run.label(g.diff)) : ''} の入口から再開`;
    show(frame(all ? '全員そろった' : late && !n ? '仲間が戻らなかった' : '仲間を待っている', `${where}${all || late ? '' : `<br>あと ${mmss(g.until - now)}`}`, list,
      btn('go', n ? '▶ 今すぐ再開' : late ? '▶ 一人で再開' : '▶ 待たずに再開', true).replace('<button', g.go ? '<button disabled' : '<button') + btn('hall', '⬇️ 降下口へ戻る')), goes);
  }
  function gatherEnd() { const g = K._gather; if (!g) return null; clearInterval(g.iv); K._gather = null; K._post = false; hide(); return g; }
  function resumeAll() {
    const g = gatherEnd(); if (!g) return;
    const miss = g.d.m.filter((m) => !present(m)), left = g.until - Date.now();
    let ok = false;
    try { ok = K.begin(g.d.slot, true); } catch (e) { console.error(e); K.live = false; }
    if (!ok) { K.dropMark(); K.enterHall(); G.ui.toast('⚠ 記録から再開できなかった', ''); return; }
    // (those not back yet keep their places for what is left of the two minutes: they come straight into the run, on their feet as everyone
    // at its entrance)
    if (left > 0) for (const m of miss) K.away.set(m.pid ? 'p:' + m.pid : 'n:' + m.name, Object.assign(row(m), { until: g.until, up: true }));
    sayAway();
  }
  function gatherOff() { if (!gatherEnd()) return; K.dropMark(); K.send({ t: 'gx' }); K.enterHall(); }

  // ---------------- a guest: cut off ----------------
  const RJ = 'abyss_autorj';
  // o: { code, until, boot (the page is a fresh one, nothing of a run on it), title }
  K.cut = function (o) {
    if (K._cut) return;
    const g = GM(), c = (K._cut = { code: o.code, until: o.until || Date.now() + WAIT, title: o.title || 'ホストとの接続が切れた', boot: !!o.boot, note: '', ga: null, over: '' });
    if (!c.boot) {
      closeNet(); K.live = false; K._post = true; if (K.Watch) K.Watch.at(null);
      g.state = 'modal'; G.input.exitLock(); G.ui.clearScreen(); G.ui.statusOverlay(false); if (G.InvUI.isOpen()) G.InvUI.close();
      for (const e of [K.hudEl, K.waitEl, K.msgEl, document.getElementById('coop-gate'), document.getElementById('coop-rv')]) if (e) e.style.display = 'none';
      K.specOff(); K.notice('out');
    }
    c.iv = setInterval(() => { try { cutDraw(); } catch (e) { console.error(e); } }, 250);
    cutDraw(); again(c, c.boot ? 0 : 400);
  };
  // (the line let go of, and what belonged to it)
  function closeNet() {
    const n = K.net; K.net = null; if (n) { try { n.close(); } catch (e) { /* gone */ } }
    K._inRoom = false; K.lateInfo = null; clearInterval(K._ljT); K.awList = [];
    const dp = K.UI && K.UI.departEl; if (dp) { dp._live = false; dp.classList.remove('show', 'on'); }
  }
  const again = (c, ms) => { clearTimeout(c.tm); c.tm = setTimeout(() => { if (K._cut === c && !c.over) go(c); }, ms); };
  function go(c) {
    if (Date.now() >= c.until) { c.over = 'time'; closeNet(); cutDraw(); return; }
    K.station();
    // (a page not wrapped for a room yet goes in by this very line; one that was, only asks - and is loaded afresh once the host answers)
    if (K._inst) probe(c); else if (!K._opens) K.open(c.code, false, K.myName()); else K.dial(c.code);
  }
  const knock = (c, o) => N().guest(c.code, Object.assign({ v: K.ver(), bt: K.bt(), n: K.name, pid: K.pid(), fc: K.Friends ? K.Friends.code() : '', pr: 1 }, o));
  function probe(c) {
    const t = (K.net = knock(c));
    t.onerror = (why, w) => { if (K.net === t) K.cutMiss(why, w); };
  }
  // (going back to the hall instead: the host, where it can still be reached, is told so and waits no longer. then: once it has answered,
  // or after a moment)
  function tellGone(c, then) {
    let done = false; const end = () => { if (done) return; done = true; if (then) then(); };
    setTimeout(end, 1200);
    try { knock(c, { gv: 1 }).onerror = end; } catch (e) { console.error(e); end(); }
  }
  // a try that did not go through (why: net.js N.guest, core.js admit): asked again, or the end of it
  K.cutMiss = function (why, w) {
    const c = K._cut; if (!c || c.over) return;
    closeNet();
    if (why === 'here') { fresh(c); return; }
    if (why === 'ver') {
      // (the host's page is a newer one: this one loaded again is new as well - once)
      let n = 0; try { n = +sessionStorage.getItem('abyss_rjver') || 0; sessionStorage.setItem('abyss_rjver', n ? '0' : '1'); } catch (e) { n = 1; }
      if (!n) { fresh(c, true); return; }
    } else if (why === 'na' || why === 'net' || why === 'time' || why === 'busy') { c.note = why === 'net' ? 'ネットワークに接続できない' : ''; again(c, 1500); return; }
    c.over = why === 'end' ? 'ランは終わった' : K.whyText(why, w); cutDraw();
  };
  // the line was there and is gone again
  K.cutAgain = function () {
    const c = K._cut; if (!c || c.over) return;
    closeNet(); for (const p of K.players.values()) K.dropLook(p); K.players.clear(); c.ga = null; c.until = Date.now() + WAIT; again(c, 1500);
  };
  const BACK_KEY = 'abyss_coop_back';
  // (the page loaded afresh, with where to go back to; the run is paid as far as it went as the page goes - core.js pagehide)
  function fresh(c, rl) {
    // (a line that is found and lost over and over: after four times in three minutes the player is asked)
    const tries = (get(sessionStorage, RJ) || []).filter((t) => Date.now() - t < 180000);
    if (tries.length >= 4 && !c.hand) { c.over = 'hand'; cutDraw(); return; }
    put(sessionStorage, RJ, (c.hand ? [] : tries).concat(Date.now()));
    toRoom(c.code, c.until, rl);
  }
  function toRoom(code, until, rl) {
    put(sessionStorage, BACK_KEY, { c: code, u: Math.max(until || 0, Date.now() + LOAD), r: 1 });
    K._backSet = 1; GM().debug = true;
    const cur = new URLSearchParams(location.search);
    if (rl && !['room', 'go', 'join', 'hall', 'coop', 'f'].some((k) => cur.has(k))) { location.reload(); return; }
    location.href = K.pageUrl(null, false, null, true);
  }
  K.rejoin = function () { toRoom(K.code, Date.now() + WAIT); };
  function cutDraw() {
    const c = K._cut; if (!c) return;
    const now = Date.now(), run = GM().run && !GM().run.lobby, hall = btn('hall', '⬇️ 降下口へ戻る', false);
    if (K.NuRoom) {
      const hb = { k: 'hall', label: '降下口へ戻る' }, bad = !!c.over, time = c.over === 'time', hand = c.over === 'hand', ga = !c.over && c.ga;
      show(K.NuRoom.wait({ title: time ? 'ホストが戻らなかった' : hand ? '接続が安定しない' : c.over ? esc(c.over) : ga ? 'ホストが戻った' : c.title, bad: bad || (!c.boot && !ga),
        say: time ? (run ? 'ここまでの功績を受け取って戻る' : '') : c.over ? '' : ga ? `仲間を待っている　${ga.n | 0} / ${ga.m | 0}　・　エリア ${ga.a | 0} の入口から再開` : c.note || 'つなぎ直している',
        left: c.over || ga ? undefined : c.until - now, of: WAIT, busy: !c.over, acts: [hb].concat(time ? { k: 'wait', go: 1, label: 'もう一度待つ' } : hand ? { k: 'hand', go: 1, label: 'つなぎ直す' } : []) }), cutAct);
      return;
    }
    if (c.over) {
      const w = c.over === 'time' ? ['ホストが戻らなかった', run ? 'ここまでの功績を受け取って戻る' : ''] : c.over === 'hand' ? ['接続が安定しない', ''] : [esc(c.over), ''];
      show(frame(w[0], w[1], '', (c.over === 'time' ? btn('wait', '⏳ もう一度待つ', true) : c.over === 'hand' ? btn('hand', '🔗 つなぎ直す', true) : '') + hall, true), cutAct);
      return;
    }
    if (c.ga) { show(frame('ホストが戻った', `仲間を待っている　${c.ga.n | 0} / ${c.ga.m | 0}<br>エリア ${c.ga.a | 0} の入口から再開`, '', hall), cutAct); return; }
    show(frame(c.title, `${c.note || 'つなぎ直している'}　あと ${mmss(c.until - now)}`, '<div class="bk-w"><i class="bk-g"></i><i class="bk-g"></i><i class="bk-g"></i></div>', hall, !c.boot), cutAct);
  }
  function cutAct(k) {
    const c = K._cut; if (!c) return;
    if (k === 'wait') { c.over = ''; c.note = ''; c.until = Date.now() + WAIT; cutDraw(); again(c, 0); return; }
    if (k === 'hand') { c.over = ''; c.hand = 1; c.until = Date.now() + WAIT; cutDraw(); again(c, 0); return; }
    const run = GM().run && !GM().run.lobby;
    if (K.net) { try { K.net.send(0, { t: 'bye' }); } catch (e) { /* going anyway */ } }
    K.cutEnd(); closeNet(); K._leaving = true; K._byeSaid = 1;
    if (run) { tellGone(c); K.payRun('quit', true); K.outScreen(); return; }
    GM().debug = true; tellGone(c, () => { location.href = K.pageUrl(); });
  }
  K.cutEnd = function () { const c = K._cut; if (!c) return; clearInterval(c.iv); clearTimeout(c.tm); K._cut = null; K._post = false; hide(); };
  // in the host's room again ('room', core.js): the run under way is gone into by itself; the host gathering everyone is waited for; else
  // the run is over, and this is its hall like any other's
  K.cutRoom = function (m) { const c = K._cut; if (!c) return; if (m.live) return; if (m.ga && typeof m.ga === 'object') { c.ga = m.ga; cutDraw(); } else K.cutEnd(); };
  K.handlers.ga = function (m) { const c = K._cut; if (K.role !== 'guest' || !c) return; c.ga = { n: m.n, m: m.m, a: m.a }; cutDraw(); };
  K.handlers.gx = function () { if (K.role !== 'guest' || !K._cut) return; K.cutEnd(); if (K.UI) K.UI.room(); };

  // ---------------- the page coming up ----------------
  // (core.js start, with everything in place: what the last page of this tab left to go on with. true: the page has somewhere to go)
  K.comeBack = function (go) {
    const b = K._back;
    if (b) { K.cut({ code: b.c, until: b.u, boot: true, title: b.r ? 'ランに戻る' : '仲間の降下口に戻る' }); return; }
    const d = readMark(); if (!d) { go(); return; }
    // (another tab has that address: it is the host's page still, this one is not it)
    K._gaWait = 1;
    N().held(d.id).then((h) => { K._gaWait = 0; if (h) go(); else K.gather(d); }).catch((e) => { console.error(e); K._gaWait = 0; go(); });
  };
  // (the hall is not gone into while one of these is up: hall.js)
  K.coming = () => !!(K._cut || K._gather || K._gaWait);

  // ---------------- installed with the rest (core.js start) ----------------
  K.installBack = function () {
    const st = document.createElement('style');
    st.textContent = `
  #coop-hud .ch-p.away{opacity:.72;filter:saturate(.4)}
  #coop-back .cb-box.bk{gap:16px}
  #coop-back .bk-l{display:flex;flex-direction:column;gap:6px;width:100%;max-width:400px}
  #coop-back .bk-p{display:grid;grid-template-columns:10px auto 1fr auto;gap:10px;align-items:center;padding:9px 12px;border-radius:2px;background:rgba(0,0,0,.32);box-shadow:inset 0 0 0 1px rgba(170,138,84,.2);opacity:.72;transition:opacity .3s,box-shadow .3s}
  #coop-back .bk-p > .bk-g{width:9px;height:9px;transform:rotate(45deg);background:var(--pc);box-shadow:0 0 0 2px rgba(0,0,0,.7)}
  #coop-back .bk-p > b{font-size:15px;color:#f3e3bd;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  #coop-back .bk-p > small{font-size:12px;color:#bfb196;text-align:left;white-space:nowrap}
  #coop-back .bk-p > em{font-style:normal;font-size:12px;letter-spacing:.06em;color:#8f846f}
  #coop-back .bk-p.on{opacity:1;box-shadow:inset 0 0 0 1px rgba(236,212,154,.55),0 0 12px rgba(201,164,92,.14)}
  #coop-back .bk-p.on > em{color:var(--gold2)}
  #coop-back .bk-w{display:flex;gap:12px;height:12px;align-items:center}
  #coop-back .bk-w > .bk-g{width:9px;height:9px;transform:rotate(45deg);background:var(--gold2);animation:lbPulse 1.2s ease-in-out infinite}
  #coop-back .bk-w > .bk-g:nth-child(2){animation-delay:.2s}
  #coop-back .bk-w > .bk-g:nth-child(3){animation-delay:.4s}
  #coop-dw .dw-t{margin:0 0 0 14px;font-size:17px;font-weight:700;letter-spacing:.04em;color:#ffe2a0;font-variant-numeric:tabular-nums}
  #coop-dw small{margin-top:3px}
  #coop-dw .dw-b{display:inline-block;position:relative;vertical-align:middle;width:110px;height:7px;margin-left:10px;overflow:hidden;box-sizing:border-box;background:rgba(0,0,0,.7);border:1px solid rgba(201,164,92,.5);border-radius:2px}
  #coop-dw .dw-f{position:absolute;inset:0;transform:scaleX(0);transform-origin:0 50%;background:linear-gradient(#ecd49a,#b8893c)}
  #coop-dw .dw-g{color:#ff9a86}
  `;
    document.head.appendChild(st);
    // (a page whose drawing was lost comes up again by the game's own way, game.js ctxReload: with others in the run it is this one)
    GM().ctxSkip = () => K.writeMark();
    // (a phone's button, where the lantern's is: what it says and how far it is held, null while there is nothing to give up)
    G.mGive = () => { if (!K.live || !G.player.dead || G.player.revives > 0 || K.chatting) return null; const w = held(); return w && !w.g.includes(K.id) ? { say: GIVE, k: giveK() } : null; };
    window.addEventListener('blur', () => { giveT = 0; });
    let t = 0;
    setInterval(() => {
      try {
        if (K.role !== 'host' || !K.live) { if (K._marked && !K._gather && K.role === 'host') K.dropMark(); return; }
        let any = false;
        for (const [k, a] of K.away) if (Date.now() > a.until + (coming(a) ? LOAD : 0)) { K.away.delete(k); any = true; if (K.feed) K.feed(`<b>${esc(a.name)}</b> は戻らなかった`, true); }
        if (any) sayAway();
        led();
        t = (t + 1) % 10; if (t === 1) K.writeMark();
      } catch (e) { console.error(e); }
    }, 500);
  };
})();
