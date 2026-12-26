'use strict';
// The room, the friends and the runs counted with them (js/coop/core.js, hall.js, back.js, friends.js, friendrec.js), with two and three
// players: the real files, a page for each player, on a clock of the test's own, the messages carried by hand; the rest of the game is a
// stand-in. No browser (a few seconds).
//   1 the host goes between a guest's 'hi' and the room's answer: the guest is told at once, not after 45 s
//   2 everyone down, the host still at the result: the guests stay in the room (each in the other's hall), and one who comes in then is in it
//   3 the host's own run left to go on with later: counted with the friend, what was gathered kept; the page closed: the same. Gone on with
//     after another run came between: not a second time, and its end put right
//   4 two tabs of one browser: what one adds to the friends' list is not written over by the other
//   5 one at the door is not turned away because other notices come
//   6 a line just open, its page yet to say who it is: not among those met
//   7 the host's own run put aside with a friend waiting for its next area: not written down as given up; given up: it is
//   8 the host gone while a guest is still at the result of the run: the result stays up, and the way back from it is to a hall of its own
//   node tests/coop/coopread3_check.js            (exit code 0 = all fine)
const fs = require('fs'), vm = require('vm'), path = require('path');
const ROOT = process.env.ROOT || path.join(__dirname, '..', '..');
const FILES = ['core', 'hall', 'back', 'friends', 'friendrec'], SRC = {};
for (const f of FILES) SRC[f] = fs.readFileSync(path.join(ROOT, 'js', 'coop', f + '.js'), 'utf8');
const fails = [], check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
// whatever else the files ask for: something that can be called, read and gone through, and is nothing
const nothing = () => { const p = new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : k === Symbol.iterator ? function* () {} : k === 'then' ? undefined : k in t && k !== 'name' && k !== 'length' ? t[k] : p), set: (t, k, v) => { t[k] = v; return true; }, apply: () => p, construct: () => p }); return p; };
const or = (o) => { const n = nothing(); return new Proxy(o, { get: (t, k) => (k in t || typeof k === 'symbol' ? t[k] : n) }); };
let NOW = 1000; const T0 = 1.7e12;
class V3 { constructor(x, y, z) { this.x = x || 0; this.y = y || 0; this.z = z || 0; } clone() { return new V3(this.x, this.y, this.z); } copy(o) { this.x = o.x; this.y = o.y; this.z = o.z; return this; } set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; } lerp(o) { return this.copy(o); } distanceTo(o) { return Math.hypot(this.x - o.x, this.y - o.y, this.z - o.z); } }
class Clock extends Date { constructor(...a) { if (a.length) super(...a); else super(T0 + NOW); } static now() { return T0 + NOW; } }
const pages = [];
const time = (ms) => { for (const end = NOW + ms; NOW < end;) { NOW = Math.min(end, NOW + 50); for (const p of pages) if (!p.shut) for (const t of p.timers.slice()) while (p.timers.includes(t) && NOW >= t.at) { if (t.every) t.at += Math.max(1, t.ms); else p.timers.splice(p.timers.indexOf(t), 1); t.f(); } } };
// one browser's storage: a write is told to its other tabs
function browser() {
  const m = new Map(), tabs = [];
  return { m, tabs, of: (p) => ({ getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => { v = String(v); if (m.get(k) === v) return; m.set(k, v); for (const q of tabs) if (q !== p && !q.shut) q.fire('storage', { key: k, newValue: v }); }, removeItem: (k) => m.delete(k) }) };
}
const CODES = { H: 'HHHHHHHH', A: 'AAAAAAAA', B: 'BBBBBBBB' };
function page(name, br) {
  const timers = [], errs = [], on = {}, out = [], says = [];
  const kids = () => { const L = []; return L; };
  const node = () => { const q = {}, L = kids(), e = or({ style: or({ setProperty() {} }), dataset: {}, className: '', innerHTML: '', textContent: '', classList: { add() {}, remove() {}, toggle() {}, contains: () => false }, children: L, querySelector: (s) => q[s] || (q[s] = node()), querySelectorAll: () => [], insertAdjacentHTML() {}, remove() { const i = e.up ? e.up.indexOf(e.me) : -1; if (i >= 0) e.up.splice(i, 1); }, appendChild(c) { c.up = L; c.me = c; L.push(c); } }); return e; };
  const byId = {}, doc = or({ readyState: 'complete', hidden: false, createElement: node, getElementById: (id) => (/^(loading|dev-panel|p-friends)$/.test(id) ? null : byId[id] || (byId[id] = node())), documentElement: or({ classList: { contains: () => false, toggle() {}, add() {}, remove() {} } }), querySelector: () => null, querySelectorAll: () => [], body: node(), head: node(), addEventListener() {} });
  const P = or({ pos: new V3(), vel: new V3(), dead: false, revives: 0, hp: 100, cls: 'soldier', stats: { maxHp: 100 }, update() {}, buffs: new Map(), temps: new Map() });
  const DIFFS = { easy: { name: 'easy' }, normal: { name: 'normal' }, hard: { name: 'hard' }, extra: { name: 'extra' } };
  const Run = or({ DIFFS, ORDER: ['easy', 'normal', 'hard'], cur: { id: 'normal', lv: 0 }, set() {}, key: (d) => d.id, label: (d) => (d || {}).id || '', unlocked: () => true, look: () => ({ icon: '' }) });
  const GM = or({ state: 'title', run: null, won: false, transitioning: false, _warming: false, objective: null, area: 0, stage: 'title', time: 0, slot: null, seed: 1, victory() { GM.won = true; }, onBossDefeated() {}, clearArea() {}, playerDied() {}, startRun() {}, saveRun() {}, continueRun() {}, step() {}, resume() {}, runKey: (s) => 'run' + (s || GM.slot), loadRun: () => (GM.slot && GM.kept ? { v: 1 } : null), clearRun() { GM.kept = false; }, recordRun() {}, canSuspend: () => !!(GM.slot && GM.kept), clearScreenFx() {},
    toTitle() { GM.state = 'title'; GM.run = null; Lobby.active = false; }, toLobby() { Lobby.home(); }, leaveRun() { GM.toLobby(); } });
  const Lobby = or({ active: false, hooks: {}, STATIONS: {}, LAYOUT: { lift: { x: 0, z: 0, ring: 1, d: 1 }, origin: { x: 0, z: 0 } }, toWorld: () => new V3(), liftState: () => ({ on: false }), consider() {}, closeUI() {}, resetLift() {}, setDiff() {}, refreshSign() {},
    enter() { GM.toTitle(); Lobby.active = true; GM.area = 0; GM.slot = null; GM.won = false; GM.seed = Math.floor(NOW * 7919) >>> 0; GM.run = { lobby: true }; GM.state = 'playing'; if (Lobby.hooks.onEnter) Lobby.hooks.onEnter(); }, home() { if (Lobby.hooks.onReturn && Lobby.hooks.onReturn()) return; GM.toTitle(); Lobby.enter(); } });
  const paid = [], U = or({ V: (x, y, z) => new V3(x, y, z), clamp: (v, a, b) => Math.max(a, Math.min(b, v)), esc: (s) => String(s) });
  const BY = { soldier: { name: 'soldier' }, medic: { name: 'medic' } };
  const G = or({ U, game: GM, player: P, Run, Lobby, world: or({ group: nothing(), interactables: [], colliders: [] }), ui: or({ put() {}, toast: (t) => says.push(String(t)), midLines: [], pressing: () => false, afterPress: null, victory() {}, pause() {} }), NuEnd: null, NuMenu: null, NUI: null, HudLay: null, Load: { done: true, ways: [] }, Classes: or({ BY, last: () => 'soldier', remember() {} }), Tutorial: { active: false }, Guide: null, MidSave: { tick() {} }, RunClock: { hooks: {}, end: (h) => paid.push(h), diffKey: (d) => d.id }, Meta: { award: (o) => paid.push('m:' + o.end), resultHTML: () => '' }, RunLog: or({ html: () => '', took: () => null }), InvUI: { isOpen: () => false }, SkillCast: null, SkillStone: null, Tome: null, save: { data: { settings: {} }, write() {} }, K: () => 'E', sfx: or({}) });
  const p = { name, G, GM, P, Lobby, timers, errs, out, paid, says, shut: false, fire: (ev, e) => { for (const f of on[ev] || []) f(e || {}); } };
  const add = (f, ms, every) => { const o = { f, at: NOW + (ms || 0), ms: ms || 0, every }; timers.push(o); return o; }, drop = (o) => { const i = timers.indexOf(o); if (i >= 0) timers.splice(i, 1); };
  p.lines = []; const line = () => { const l = { to: '', closed: false, send: (to, m) => out.push([to, JSON.parse(JSON.stringify(m))]), close() { l.closed = true; } }; p.lines.push(l); return l; };
  const Net = { mode: 'local', station: { id: CODES[name], state: 'up', temp: false }, host: line, guest: (to) => { const l = line(); l.to = to; return l; }, connect: () => ({ send() {}, close() {} }), start() {}, stop() {}, code: () => CODES[name], held: () => Promise.resolve(false), whenUp: (f) => f(true) };
  const con = { log() {}, warn() {}, error: (e) => errs.push(e && e.stack ? e.stack.split('\n').slice(0, 4).join(' | ') : String(e)) };
  const store = br || browser(); store.tabs.push(p); const ls = store.of(p), ses = browser().of(null);
  if (!ls.getItem('abyss_friends_v1')) ls.setItem('abyss_friends_v1', JSON.stringify({ code: CODES[name], pol: 'open', list: Object.values(CODES).filter((c) => c !== CODES[name]).map((c) => ({ c, n: c[0], st: 'ok', at: 1 })) }));
  const ctx = { G, CoopNet: Net, document: doc, console: con, performance: { now: () => NOW }, Date: Clock, setTimeout: (f, ms) => add(f, ms), clearTimeout: drop, setInterval: (f, ms) => add(f, ms, true), clearInterval: drop, requestAnimationFrame() {}, addEventListener: (ev, f) => (on[ev] = on[ev] || []).push(f), removeEventListener() {}, getComputedStyle: () => ({}),
    localStorage: ls, sessionStorage: ses, location: { search: '', href: '', origin: '', pathname: '/', hash: '', reload() {} }, URLSearchParams, innerWidth: 1920, innerHeight: 1080, THREE: nothing(), navigator: {}, history: { replaceState() {} } };
  p.at = ctx.location; p.ses = ses; ctx.window = ctx; vm.createContext(ctx);
  // (what the files that are not here would add: called, and nothing)
  vm.runInContext(SRC.core, ctx, { filename: 'core.js' }); const K = (p.K = G.Coop);
  K.UI = nothing(); K.lobbyEl = nothing(); K.Watch = nothing(); K.buildBody = () => nothing();
  for (const k of ['installHost', 'installGuest', 'installSync', 'installFx', 'installToll', 'installTeam', 'installBossObjHost', 'installBossObjGuest', 'installShopWord']) K[k] = () => {};
  for (const f of FILES.slice(1)) vm.runInContext(SRC[f], ctx, { filename: f + '.js' });
  for (const f in SRC) for (const [, k] of SRC[f].matchAll(/\bK\.(\w+)\(/g)) if (!(k in K)) K[k] = () => {};
  for (const k of ['go', 'area', 'late', 'fx', 'sh', 'mk', 'p']) if (!K.handlers[k]) K.handlers[k] = () => {};
  pages.push(p); time(600); return p;
}
// the host's line and a guest's, the one's words brought to the other
function join(h, g, id) {
  if (!h.K.net) { h.K.open(CODES[h.name], true, h.name); h.K.net.onopen(); }
  g.K.open(CODES[h.name], false, g.name);
  g.id = id; h.K.net.onpeer(id, {}, CODES[g.name]); g.K.net.onpeer(0);
}
function carry(h, gs) {
  for (let k = 0; k < 6; k++) { for (const g of gs) for (const [, m] of g.out.splice(0)) h.K.hear(g.id, m); for (const [to, m] of h.out.splice(0)) for (const g of gs) if (g.id === to || to === undefined) { (g.got = g.got || []).push(m); g.K.hear(0, m); } }
}
const go = (h, gs, ms) => { for (let t = 0; t < ms; t += 250) { time(250); carry(h, gs); } };
// a shared run under way on every page (as host.js begins it)
function run(all, o) {
  for (const p of all) {
    p.Lobby.active = false; Object.assign(p.GM, { run: { rid: o.rid, diff: { id: 'normal', lv: 0 }, playT: 0, kills: 0, coinsTotal: 0 }, area: 1, stage: 'combat', state: 'playing', seed: o.seed, won: false, slot: p === all[0] ? 'normal' : null, kept: p === all[0] });
    p.K.started(true); for (const rp of p.K.players.values()) { rp.first = 1; rp.inHall = false; rp.cls = 'medic'; rp.stats = { k: 0, c: 0 }; }
  }
}
const play = (all, sec) => { for (let i = 0; i < sec; i++) { for (const p of all) if (p.GM.run) { p.GM.run.playT += 1; p.GM.run.kills += 2; for (const rp of p.K.players.values()) rp.seen = NOW + 1000; } time(1000); for (const p of all) p.out.length = 0; } };
const rec = (p, c) => { const s = p.K.FriendRec.raw(CODES[c]); return s ? { n: s.n, b: (s.b.normal || [0])[0], h: s.h.map((x) => x.e).join(''), r: s.r, p: Math.round(s.p), e: s.e, c: s.c, w: s.w } : null; };
const clean = (...L) => { for (const p of L) if (p.errs.length) { check(false, p.name + ' threw: ' + p.errs[0].slice(0, 500)); p.errs.length = 0; } };

{ // 1
  const g = page('A'); g.Lobby.enter(); const said = []; g.K.open(CODES.H, false, 'A'); const e0 = g.K.lobbyErr; g.K.lobbyErr = (t, keep) => { if (t && !keep) said.push([NOW, t]); return e0(t, keep); };
  const l = g.K.net; l.onpeer(0); check(g.out.some(([, m]) => m.t === 'hi'), 'the line is up, the guest says who it is'); time(300);
  const t0 = NOW; l.onleave(0); time(1000);
  check(said.length === 1 && said[0][0] === t0 && /切れた/.test(said[0][1]) && !g.K.net && l.closed, `the line gone before the room's answer: told at once (${JSON.stringify(said.map(([t, s]) => [t - t0, s]))})`);
  time(60000); check(said.length === 1, 'and nothing more of it after');
  const b = page('B'); b.Lobby.enter(); const sb = []; b.K.open(CODES.H, false, 'B'); const e1 = b.K.lobbyErr; b.K.lobbyErr = (t, keep) => { if (t && !keep) sb.push(t); return e1(t, keep); };
  b.K.net.onpeer(0); time(300); b.K.hear(0, { t: 'bye' }); check(sb.length === 1 && /閉じた/.test(sb[0]), `the host's page closed then: told so ("${sb[0]}")`);
  clean(g, b); g.shut = b.shut = true;
}
{ // 2
  const h = page('H'), a = page('A'), b = page('B'); for (const p of [h, a, b]) p.Lobby.enter();
  join(h, a, 1); go(h, [a], 500); join(h, b, 2); go(h, [a, b], 1000);
  check([h, a, b].every((p) => p.K.players.size === 3 && p.K._inRoom), 'three in one hall');
  run([h, a, b], { rid: 'r1', seed: 77 }); go(h, [a, b], 1500);
  for (const p of [h, a, b]) { p.P.dead = true; p.GM.kept = false; p.got = []; p.K.ended('全滅', ''); }
  go(h, [a, b], 3000);
  check(h.K.players.size === 3 && h.K.pend.size === 0, `everyone down, the host at the result: the guests are still in the room (${h.K.players.size}, outside ${h.K.pend.size})`);
  check(!a.got.concat(b.got).some((m) => m.t === 'room' && m.live) && !a.K.lateInfo && !b.K.lateInfo, 'none of them is told of a run under way');
  a.GM.toLobby(); b.GM.toLobby(); go(h, [a, b], 2000);
  check(a.Lobby.active && a.K.players.has(2) && b.K.players.has(1), 'back in the hall before the host: each has the other in it');
  b.fire('pagehide'); go(h, [a, b], 300); b.shut = true;
  const c = page('B'); c.Lobby.enter(); join(h, c, 3); go(h, [a, c], 1500);
  check(c.K._inRoom && !c.K.lateInfo && h.K.players.has(3) && a.K.players.has(3), 'one who comes in while the host is there: in the room');
  h.GM.toLobby(); go(h, [a, c], 1500);
  check(h.Lobby.active && [h, a, c].every((p) => p.K.players.size === 3), 'the host back too: three in one hall');
  clean(h, a, b, c); for (const p of [h, a, b, c]) p.shut = true;
}
for (const how of ['bye', 'silence']) { // 8
  const h = page('H'), a = page('A'); for (const p of [h, a]) p.Lobby.enter(); join(h, a, 1); go(h, [a], 1000);
  run([h, a], { rid: 'r1', seed: 78 }); go(h, [a], 1500);
  for (const p of [h, a]) { p.P.dead = true; p.GM.kept = false; p.K.ended('全滅', ''); } go(h, [a], 1000);
  const over = []; a.K.UI.fail = (t) => over.push(t); h.shut = true;
  if (how === 'bye') a.K.hear(0, { t: 'bye', end: 1 }); else a.K.net.onleave(0);
  time(3000); check(!over.length && a.K._post && !a.at.href, `the host gone (${how}), a guest at the result: nothing over it (${over.join()})`);
  a.GM.toLobby(); check(/hall=1/.test(a.at.href) && a.ses.getItem('abyss_hall_say') === '部屋が閉じた', 'back from it: to a hall of its own, told the room is closed (' + a.at.href + ')');
  clean(h, a); a.shut = true;
}
{ // 3
  const H = browser(), h = page('H', H), a = page('A'); for (const p of [h, a]) p.Lobby.enter(); join(h, a, 1); go(h, [a], 1000);
  run([h, a], { rid: 'r1', seed: 501 }); play([h, a], 20);
  check(h.K.keptRun(), "the host's own run, kept to go on with");
  h.GM.leaveRun(); h.fire('pagehide'); h.shut = true;
  a.fire('pagehide'); a.shut = true;
  const h2 = page('H', H); let r = rec(h2, 'A'), q = rec(a, 'H');
  check(!!r && r.n === 1 && r.h === 'q' && r.p >= 18 && r.e > 0, `left by the host: counted, with its time and its foes ${JSON.stringify(r)}`);
  check(!!q && q.n === 1 && q.h === 'q' && q.p >= 18, `a guest's page closed in it: the same ${JSON.stringify(q)}`);
  // another run with the same friend, then the first one gone on with to its end
  const a2 = page('A'); for (const p of [h2, a2]) p.Lobby.enter(); join(h2, a2, 1); go(h2, [a2], 1000);
  run([h2, a2], { rid: 'r2', seed: 502 }); play([h2, a2], 5); h2.GM.kept = false; h2.K.ended('全滅', ''); r = rec(h2, 'A');
  check(r.n === 2 && r.h === 'dq' && r.w === 1, `a second run, all down: two ${JSON.stringify(r)}`);
  h2.GM.toLobby(); go(h2, [a2], 1000);
  run([h2, a2], { rid: 'r1', seed: 501 }); play([h2, a2], 5); h2.GM.victory(); r = rec(h2, 'A');
  check(r.n === 2 && r.b === 2 && r.h === 'dc' && r.c === 1, `the first gone on with, and won: still two, the first one a clear ${JSON.stringify(r)}`);
  h2.fire('pagehide'); r = rec(h2, 'A'); check(r.n === 2 && r.h === 'dc' && r.w === 1 && r.c === 1, 'and the page closed after it: nothing new');
  clean(h, a, h2, a2); for (const p of [h2, a2]) p.shut = true;
}
{ // 4
  const S = browser(), one = page('H', S), two = page('H', S), F1 = one.K.Friends, F2 = two.K.Friends, X = 'XXXXXXXX';
  F1.list(); F2.list(); F2.request(X); F1.setPolicy('ask');
  const d = JSON.parse(S.m.get('abyss_friends_v1'));
  check(d.list.some((e) => e.c === X) && d.pol === 'ask', 'a friend asked for in one tab, a setting changed in the other: both kept');
  check(F1.list().some((e) => e.c === X) && F2.policy() === 'ask', 'and each tab has what the other did');
  two.K.FriendRec.befriend(CODES.A); one.K.FriendRec.befriend(CODES.B); const f = JSON.parse(S.m.get('abyss_friends_v1')).fr;
  check(!!(f[CODES.A] && f[CODES.B]), 'what each keeps of a friend too');
  clean(one, two); one.shut = two.shut = true;
}
(async () => {
  { // 5
    const h = page('H'), F = h.K.Friends; h.Lobby.enter(); F.setPolicy('ask'); let ans = null;
    F.admit({ n: 'A' }, { id: CODES.A }).then((r) => { ans = r; });
    for (let i = 0; i < 4; i++) F.parts.note({ key: 'n' + i, icon: '', text: 'x', t: 20000 });
    time(5000); await null; await null; check(ans === null, `four notices after a knock: it still waits for its answer (${JSON.stringify(ans)})`);
    time(30000); await null; await null; check(!!ans && ans.no === 'time', 'nobody answers: turned away after its time');
    clean(h); h.shut = true;
  }
  { // 6
    const h = page('H'); h.Lobby.enter(); h.K.open(CODES.H, true, 'H'); h.K.net.onopen(); h.K.net.onpeer(1, {}, CODES.A); time(2500);
    check(!h.K.Friends.store().recent.length, 'a line just open: nobody met yet'); h.K.hear(1, { t: 'hi', v: h.K.ver(), name: 'Ann', pid: 'x' }); time(1500);
    check(h.K.Friends.store().recent.map((r) => r.n).join() === 'Ann', 'it has said who it is: met, by its name'); clean(h); h.shut = true;
  }
  for (const [kept, what] of [[true, 'put aside'], [false, 'given up']]) { // 7
    const h = page('H'), a = page('A'); h.Lobby.enter(); a.Lobby.enter();
    h.K.open(CODES.H, true, 'H'); h.K.net.onopen(); h.Lobby.active = false; Object.assign(h.GM, { run: { rid: 's1', diff: { id: 'normal', lv: 0 } }, area: 3, state: 'playing', slot: 'normal', kept: true, seed: 9 });
    join(h, a, 1); go(h, [a], 1500); a.K.lateEnter(); go(h, [a], 1500);
    check(h.K.pend.size === 1 && !h.K.live && a.K.lateInfo && a.K.lateInfo.w === 1, 'a friend waits for the next area of the host alone');
    h.paid.length = 0; h.GM.kept = kept; h.GM.leaveRun(); go(h, [a], 1500);
    check(kept ? !h.paid.length : h.paid.includes('quit'), `the run ${what}: ${kept ? 'not written down as given up' : 'written down so'} (${h.paid.join()})`);
    check(h.Lobby.active && h.K.players.size === 2 && !a.K.lateInfo, 'and the two are in one hall');
    clean(h, a); h.shut = a.shut = true;
  }
  console.log(fails.length ? `${fails.length} FAILED` : 'all ok'); process.exit(fails.length ? 1 : 0);
})();
