'use strict';
// Everyone left is down with no lantern, and the one who was still up is only cut off (js/coop/back.js K.holdWipe, host.js checkWipe): the run is
// held for the two minutes its place is kept. The real core.js, host.js, client.js, team.js and back.js, started as a page starts them, a page
// for each player, on a clock of the test's own, the messages carried by hand; the rest of the game is a stand-in. No browser (some seconds).
//   1 the last one up cut off: no end of the run, on every screen whom it waits for and how long still
//   2 it comes back: the run goes on, and falling again ends it as ever; its old line not yet missed when the new one comes in: the same
//   3 two minutes without it: the end; one on its way in as they run out is not shut out, half a minute more at the most
//   4 giving up is a hold of the key, each for itself: with two left it takes both, and each reads who has
//   5 one who left by its own will, or was down as its line went, is not waited for; nor one who goes back to its hall after all
//   6 a lantern left anywhere, or a bout between players: as ever
//   7 the host the one cut off, its guests down: they wait on the screen of a cut line instead, and the host's own page plays on
//   node tests/coop/cutwait_check.js            (exit code 0 = all fine)
const fs = require('fs'), vm = require('vm'), path = require('path');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', '..', 'js', 'coop', f + '.js'), 'utf8');
const SRC = {}; for (const f of ['core', 'host', 'client', 'team', 'back']) SRC[f] = read(f);
const fails = [], check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
// whatever else the files ask for: something that can be called, read and gone through, and is nothing
const nothing = () => { const p = new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : k === Symbol.iterator ? function* () {} : k === 'then' ? undefined : k in t && k !== 'name' && k !== 'length' ? t[k] : p), set: (t, k, v) => { t[k] = v; return true; }, apply: () => p, construct: () => p }); return p; };
const or = (o) => { const n = nothing(); return new Proxy(o, { get: (t, k) => (k in t || typeof k === 'symbol' ? t[k] : n) }); };
let NOW = 1000; const T0 = 1.7e12;
class V3 { constructor(x, y, z) { this.x = x || 0; this.y = y || 0; this.z = z || 0; } clone() { return new V3(this.x, this.y, this.z); } copy(o) { this.x = o.x; this.y = o.y; this.z = o.z; return this; } set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; } lerp(o) { return this.copy(o); } distanceTo(o) { return Math.hypot(this.x - o.x, this.y - o.y, this.z - o.z); } }
class Clock extends Date { constructor(...a) { if (a.length) super(...a); else super(T0 + NOW); } static now() { return T0 + NOW; } }
function page(name, search) {
  const els = [], out = [], timers = [], errs = [], said = [], pressed = new Set(), released = new Set();
  const node = () => { const q = {}, e = or({ style: or({ setProperty() {} }), className: '', innerHTML: '', textContent: '', querySelector: (s) => q[s] || (q[s] = node()), querySelectorAll: () => [], remove() {}, appendChild() {} }); els.push(e); return e; };
  const box = or({ appendChild() {} }), byId = (id) => els.find((e) => e.id === id) || (/^coop-(quit|set)$/.test(id) ? node() : null);
  const doc = or({ readyState: 'complete', hidden: false, createElement: node, getElementById: byId, documentElement: or({ classList: { contains: () => false, toggle() {}, add() {}, remove() {} } }), querySelector: () => null, querySelectorAll: () => [], body: box, head: box });
  const P = or({ pos: new V3(), vel: new V3(), dead: false, revives: 0, hp: 100, stats: { maxHp: 100 }, update() {}, handsHooks: {}, buffs: new Map(), temps: new Map() });
  const GM = or({ state: 'title', run: null, won: false, transitioning: false, _warming: false, objective: null, area: 3, stage: 'combat', time: 0, slot: 0, enrage: { lv: 0, t: 0, on: true, ar: 3 }, updateEnrage(dt) { this.enrage.t += dt; }, enrageWarn() {}, areaCleared: false, bossEngaged: false, playerDied() {} });
  const U = or({ V: (x, y, z) => new V3(x, y, z), clamp: (v, a, b) => Math.max(a, Math.min(b, v)), esc: (s) => String(s) });
  const store = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; };
  const G = or({ U, game: GM, player: P, world: or({ ndist: null, colliders: [], interactables: [] }), input: or({ hit: (a) => pressed.has(a), up: (a) => released.has(a), down: () => false, keys: {}, pressed: {}, mouse: [], mpressed: [] }),
    ui: or({ put() {}, el: null, midLines: [], over: null, statusOpen: () => false }), BIND: { ping: [], interact: ['KeyE'] }, K: () => 'E', Post: null, ItemAnim: null, HudLay: null, renderer: null, Load: { done: true, ways: [] }, Classes: or({ BY: {}, last: () => '' }),
    save: { data: { settings: {} }, write() {} }, RunLog: or({ took: () => null, html: () => '' }), Meta: null, MidSave: null, Tutorial: { active: false }, InvUI: { isOpen: () => false }, SkillCast: null, Arrival: null, Lobby: null });
  // (a cut-off guest's knock at the host's door: nobody there)
  const p0 = {}, line = { send: (to, m) => out.push([to, JSON.parse(JSON.stringify(m))]), close() {} }, knocks = [];
  const net = { mode: 'local', station: { id: name + '-st', state: 'up' }, host: () => line, guest: (to, k) => { if (k.pr) { const t = {}; knocks.push([k, t]); add(() => t.onerror && t.onerror('na'), 800); return t; } return line; }, start() {}, held: () => Promise.resolve(false), whenUp: (f) => f(true), code: () => 'ROOM' };
  const add = (f, ms, every) => { const o = { f, at: NOW + ms, ms, every }; timers.push(o); return o; }, drop = (o) => { const i = timers.indexOf(o); if (i >= 0) timers.splice(i, 1); };
  const con = { log() {}, warn() {}, error: (e) => errs.push(e && e.stack ? e.stack.split('\n').slice(0, 3).join(' | ') : String(e)) };
  const ctx = { G, CoopNet: net, document: doc, console: con, performance: { now: () => NOW }, Date: Clock, setTimeout: (f, ms) => add(f, ms || 0), clearTimeout: drop, setInterval: (f, ms) => add(f, ms, true), clearInterval: drop, requestAnimationFrame() {}, addEventListener() {}, removeEventListener() {},
    localStorage: store(), sessionStorage: store(), location: { search, href: '', reload() {} }, URLSearchParams, innerWidth: 1920, innerHeight: 1080, THREE: nothing(), navigator: {}, history: { replaceState() {} } };
  ctx.window = ctx; vm.createContext(ctx);
  for (const f of ['core', 'host', 'client', 'team', 'back']) vm.runInContext(SRC[f], ctx, { filename: f + '.js' });
  const K = G.Coop; K.UI = nothing(); K.lobbyEl = nothing(); K.Watch = nothing(); K.Friends = or({ code: () => '', name: () => name, keepName() {}, setName() {}, install() {} });
  for (const k of ['installHall', 'installSync', 'installFx', 'installToll', 'installBossObjHost', 'installBossObjGuest']) K[k] = () => {};
  K.buildBody = () => nothing();
  // (what the files that are not here would add: called, and nothing)
  p0.rest = () => { for (const f in SRC) for (const [, k] of SRC[f].matchAll(/\bK\.(\w+)\(/g)) if (K[k] === undefined) K[k] = () => {}; };
  const p = Object.assign(p0, { name, G, K, P, GM, out, timers, errs, said, pressed, released, knocks, net, box: () => K.backEl, over: null });
  // what stands over the view of the one down, its words only; '' nothing
  p.sees = () => { const e = byId('coop-spec'); return e && e.style.display === 'block' ? String(e._h).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim() : ''; };
  p.bar = () => { const f = byId('coop-spec').querySelector('.dw-f'); return parseFloat(String(f.style.transform).replace('scaleX(', '')) || 0; };
  return p;
}
// the host and its guests in a run; down: the ids of those who lie there
function room(n, down, look) {
  const H = page('Host', '?room=T&host=1&local=1'), all = [H]; for (let i = 1; i < n; i++) all.push(page('G' + i, '?room=T&local=1'));
  const R = { H, all, ends: 0 }, on = new Map([[0, H]]);
  const time = (ms) => { NOW += ms; for (const p of all) for (const t of p.timers.slice()) while (p.timers.includes(t) && NOW >= t.at) { if (t.every) t.at += t.ms; else p.timers.splice(p.timers.indexOf(t), 1); t.f(); } };
  time(250); for (const p of all) p.rest();
  for (const p of all.slice(1)) { p.K.net.onpeer(0); p.out.length = 0; }
  all.forEach((p, i) => {
    p.K.id = i; p.K.players.clear();
    for (let j = 0; j < n; j++) Object.assign(p.K.addPlayer(j, all[j].name), { hi: 1, first: 1, pid: 'pid' + j, addr: 'st' + j });
    p.K.live = p.K._inRoom = true; p.GM.state = 'playing'; p.GM.run = { rid: 'r1' }; p.P.dead = down.includes(i); p.P.revives = 0; p.id = i;
    const e0 = p.K.ended; p.K.ended = function (t) { p.over = t; if (!i) R.ends++; return e0.apply(this, arguments); };
    if (i) on.set(i, p);
  });
  R.gone = new Set();
  R.carry = () => {
    for (const [id, p] of on) if (id) for (const [, m] of p.out.splice(0)) if (!R.gone.has(id)) H.K.hear(id, m);
    for (const [to, m] of H.out.splice(0)) { if (on.has(to) && !R.gone.has(to)) on.get(to).K.hear(0, m); }
    // (what each says of itself 20 times a second)
    for (const [, p] of on) if (p.K.live) for (const [id, rp] of p.K.players) { rp.seen = NOW; if (on.has(id)) { rp.dead = !!on.get(id).P.dead; rp.rev = on.get(id).P.revives; } }
  };
  R.run = (sec, each) => { for (let t = 0; t < sec - 1e-9; t += 0.05) { time(50); if (H.K.live) H.K.onNet(0.05); for (const [id, p] of on) { if (!R.gone.has(id) && p.K.live) p.P.update(0.05); p.pressed.clear(); p.released.clear(); } R.carry(); if (each) each(); } };
  R.cut = (id) => { R.gone.add(id); H.K.drop(id); R.carry(); };
  // a page of player `was` comes in by a new line `id`, as far as waiting outside the run; then into it (it stands, unless down)
  R.knock = (was, k) => H.net.admit(Object.assign({ v: H.K.ver(), pid: 'pid' + was }, k), { id: 'st' + was });
  R.outside = (id, was) => { H.K.net.onpeer(id, {}, 'st' + was); H.K.hear(id, { t: 'hi', v: H.K.ver(), name: 'G' + was, pid: 'pid' + was }); H.out.length = 0; };
  R.inside = (id) => { H.K.hear(id, { t: 'lj', k: '' }); const rp = H.K.players.get(id); if (rp) rp.first = 1; R.carry(); };
  R.idle = (sec) => time(sec * 1000); // (nothing looked at meanwhile: a menu over the game)
  R.on = () => H.K.live && !R.ends;
  R.hold = (id, sec) => { on.get(id).pressed.add('interact'); R.run(sec); on.get(id).released.add('interact'); R.run(0.05); };
  R.run(0.5); if (look) look(R);
  return R;
}
const secs = (s) => { const m = /(\d):(\d\d)/.exec(s); return m ? +m[1] * 60 + +m[2] : -1; };
const rooms = [], made = (...a) => { const R = room(...a); rooms.push(R); return R; };
{ // 1, 2
  const R = made(2, [0]); R.cut(1); R.run(10);
  check(R.on(), 'the last one up cut off: the run is not over');
  const s = R.H.sees(); check(/^G1 の接続を待っている/.test(s) && Math.abs(secs(s) - 110) <= 1 && /E 長押しで諦める/.test(s), `on the screen: whom, how long still, the key ("${s}")`);
  const seen = []; R.run(3, () => { const q = secs(R.H.sees()); if (seen[seen.length - 1] !== q) seen.push(q); }); check(seen.length >= 3 && seen.every((v, i) => !i || v === seen[i - 1] - 1), `the time goes down second by second (${seen.join(' ')})`);
  R.outside(7, 1); R.run(2); check(R.on(), 'back outside the run, its page still loading: held on'); R.inside(7); R.run(1);
  check(R.on() && R.H.K.players.get(7) && !R.H.K.away.size && /^観戦中 G1/.test(R.H.sees()), `it is back: the run goes on, and it is watched ("${R.H.sees()}")`);
  R.H.P.dead = false; R.run(5); check(R.on(), 'got up by it: the run goes on');
  R.H.P.dead = true; R.H.K.players.get(7) && (R.H.K.players.get(7).dead = true); R.run(1); check(R.ends === 1 && /全滅/.test(R.H.over), 'both down later: the end, as ever');
}
{ // the foes' frenzy: its clock stands while the run is held, on both screens, and goes on after
  const R = made(3, [0, 1]), H = R.H.GM, g = R.all[1], tick = (sec) => R.run(sec, () => { H.updateEnrage(0.05); g.GM.updateEnrage(0.05); });
  g.K.hear(0, { t: 'en', lv: 0, d: 1, tm: 1, on: 1, et: 40, g: 240, st: 25, ar: 3 }); H.enrage.t = 40; tick(2);
  check(Math.abs(H.enrage.t - 42) < 0.1 && Math.abs(g.GM.enrage.t - 42) < 0.3, `one still up: the frenzy's clock runs (${H.enrage.t.toFixed(1)} / ${g.GM.enrage.t.toFixed(1)})`);
  R.cut(2); R.run(0.2); const h0 = H.enrage.t, g0 = g.GM.enrage.t; tick(20); check(R.on() && H.enrage.t === h0 && Math.abs(g.GM.enrage.t - g0) < 0.3, `held: it stands (${H.enrage.t.toFixed(1)} / ${g.GM.enrage.t.toFixed(1)})`);
  R.outside(7, 2); R.inside(7); R.run(0.3); const h1 = H.enrage.t; tick(3); check(Math.abs(H.enrage.t - h1 - 3) < 0.1, `back: it runs on from there (${H.enrage.t.toFixed(1)} / ${g.GM.enrage.t.toFixed(1)})`);
}
{ // back, but down (a state its own page says a moment later)
  const R = made(2, [0]); R.cut(1); R.run(5); R.outside(7, 1); R.inside(7); R.run(0.5); if (R.H.K.players.has(7)) R.H.K.players.get(7).dead = true; R.run(1);
  check(R.ends === 1, 'back, and down itself: the end');
}
{ // its page loaded again before the host missed it: the new line takes the old one's place
  const R = made(2, [0]); R.gone.add(1); R.outside(7, 1); R.run(8); check(R.on() && /^G1 の接続を待っている/.test(R.H.sees()), `its old line not missed yet as the new one comes: held as well ("${R.H.sees()}")`);
  R.inside(7); R.run(1); check(R.on() && /^観戦中 G1/.test(R.H.sees()), 'and it is in');
}
{ // the other falls only after the line went
  const R = made(3, [0]); R.cut(2); R.run(20); check(R.on() && !/接続を待/.test(R.H.sees()), 'one still up: nothing is waited for');
  R.all[1].P.dead = true; R.run(1); check(R.on() && /^G2 の接続を待っている 1:39/.test(R.H.sees()) && /^G2 の接続を待っている 1:(40|39|38)/.test(R.all[1].sees()), `the last one here falls 20 s later: held for what is left, on both screens ("${R.H.sees()}" / "${R.all[1].sees()}")`);
}
{ // 3
  const R = made(2, [0]); R.cut(1); R.run(119); check(R.on(), '119 s: still held'); R.run(3); check(R.ends === 1 && /全滅/.test(R.H.over), 'two minutes: the end');
  const Q = made(2, [0]); Q.cut(1); Q.run(118); const a = Q.knock(1, { pr: 1 }); Q.run(10); check(a.no === 'here' && Q.on(), 'found the host in the last seconds, its page loading: not shut out');
  Q.outside(7, 1); Q.run(5); Q.inside(7); Q.run(1); check(Q.on() && Q.H.K.players.has(7), 'and it comes in');
  const S = made(2, [0]); S.cut(1); S.run(118); S.outside(7, 1); S.run(31); check(S.on(), 'waiting to come in: held'); S.run(3); check(S.ends === 1, 'but half a minute past its time at the most');
}
{ // 4
  const R = made(2, [0]); R.cut(1); R.run(2); R.hold(0, 0.8); check(R.on() && R.H.bar() === 0, 'a short press gives up nothing');
  R.H.pressed.add('interact'); R.run(0.3); R.idle(3); R.run(1); check(R.on() && R.H.bar() === 0, 'the key down as a menu comes over the game: nothing given up as it goes');
  R.H.pressed.add('interact'); R.run(0.8); const b = R.H.bar(); check(b > 0.4 && b < 0.7, `the bar fills as the key is held (${b})`); R.run(1.3); check(R.ends === 1, 'held to the end, the only one left: the end');
  const Q = made(3, [0, 1]); Q.cut(2); Q.run(2);
  check(/^G2 の接続を待っている/.test(Q.all[1].sees()) && /長押し/.test(Q.all[1].sees()), `a guest reads the same ("${Q.all[1].sees()}")`);
  Q.hold(1, 1.7); Q.run(1);
  check(Q.on() && /諦めた 1\/2 G1$/.test(Q.H.sees()) && /長押し/.test(Q.H.sees()), `one of two gives up: the run stands, and the other reads who ("${Q.H.sees()}")`);
  check(/諦めた 1\/2 G1$/.test(Q.all[1].sees()) && !/長押し/.test(Q.all[1].sees()), `and the one who did has nothing left to hold ("${Q.all[1].sees()}")`);
  Q.run(10); check(Q.on(), 'the other goes on waiting'); Q.hold(0, 1.7); Q.run(1); check(Q.ends === 1 && /全滅/.test(Q.H.over) && /全滅/.test(Q.all[1].over), `both gave up: the end, for both (${Q.H.over} / ${Q.all[1].over})`);
  const S = made(3, [0, 1]); S.cut(2); S.run(2); S.hold(0, 1.7); S.run(1); S.outside(7, 2); S.inside(7); S.run(1); check(S.on(), 'one gave up and it came back all the same: the run goes on');
  S.cut(7); S.run(1); check(S.on() && !/諦めた/.test(S.H.sees()), 'cut off again: asked anew');
  S.hold(1, 1.7); S.run(1); S.cut(1); S.run(1); check(S.on(), 'the one who gave up is cut off as well: the other still waits');
}
{ // 5
  const R = made(2, [0]); R.H.K.hear(1, { t: 'bye' }); R.run(0.5); check(R.ends === 1, 'the last one up left by its own will: the end at once');
  const B = made(2, [0]); B.gone.add(1); B.H.K.hear(1, { t: 'bye', back: 1 }); B.run(5); check(B.on(), 'its page loaded again (bye, back): held');
  const Q = made(3, [0, 1]); Q.cut(1); Q.run(3); Q.all[2].P.dead = true; Q.run(1); check(Q.ends === 1, 'one who was down as its line went is not waited for');
  const S = made(2, [0]); S.cut(1); S.run(5); S.knock(1, { pr: 1, gv: 1 }); S.run(0.5); check(S.ends === 1, 'cut off, and gone back to its hall instead: the end');
  const T = made(2, [0]); T.cut(1); T.run(5); T.outside(7, 1); T.H.K.hear(7, { t: 'bye' }); T.run(0.5); check(T.ends === 1, 'the same from outside the run');
  const W = made(2, [0]); W.cut(1); W.run(5); W.outside(7, 1); W.H.K.drop(7); W.run(5); check(W.on(), 'cut off once more on its way in: held on');
  // (its own page: back to the hall from the screen of the cut line says so to the host)
  const X = made(2, [0]), g = X.all[1]; g.K.drop(0); X.run(0.1);
  if (g.box().onclick) { g.box().onclick({ target: { closest: () => ({ dataset: { bk: 'hall' } }) } }); check(g.knocks.some(([k]) => k.pr && k.gv && k.pid), 'its own page tells the host as it goes back to the hall'); } else check(false, 'the screen of a cut line is up');
}
{ // 6
  const R = made(2, [0]); R.H.P.revives = 1; let forced = 0; const l0 = R.H.K.lantern; R.H.K.lantern = (f) => { if (f) forced++; return l0(f); };
  R.cut(1); R.run(3); check(!forced && /灯火/.test(R.H.sees()) && !/接続を待/.test(R.H.sees()), `a lantern left: its own words ("${R.H.sees()}")`); R.run(2.5); check(forced === 1 && R.on(), 'and it burns by itself after 4 s, as ever');
  const Q = made(3, [0, 1]); let told = 0; Q.all[1].K.handlers.lan = () => { told++; }; Q.all[1].P.revives = 1; Q.run(0.2); Q.cut(2); Q.run(5); check(told >= 1 && Q.on() && !/接続を待/.test(Q.H.sees()), "a team-mate's lantern the same");
  const B = made(2, [0]); B.H.K.boutOn = () => true; B.cut(1); B.run(130); check(B.on() && !B.H.K.downWait, 'a bout between players: none of this');
}
{ // 7
  const R = made(3, [1, 2]), [H, a, b] = R.all, cut = (p) => String(p.box()._bk).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
  for (const p of [a, b]) { R.gone.add(p.id); H.K.drop(p.id); p.K.drop(0); } R.run(10);
  check(R.on() && !H.K.downWait && H.K.away.size === 2, 'the host, up, loses its line: its own page plays on, both places kept');
  check([a, b].every((p) => !p.over && /つなぎ直している あと 1:(49|50|51)/.test(cut(p)) && /降下口へ戻る/.test(cut(p))), `the guests, both down: no end of the run, the time and the way home ("${cut(a)}")`);
  a.box().onclick({ target: { closest: () => ({ dataset: { bk: 'hall' } }) } }); R.run(5); check(/つなぎ直している/.test(cut(b)) && !b.over, 'one goes home: the other goes on waiting');
  R.run(110); check(/ホストが戻らなかった/.test(cut(b)) && /もう一度待つ/.test(cut(b)) && !/全滅/.test(String(b.over)), `two minutes: asked, not wiped out ("${cut(b)}")`);
  const Q = made(2, [1]), g = Q.all[1]; g.K.hear(0, { t: 'bye', end: 1, k: 1 }); check(/抜けた/.test(g.over), `a host that leaves by its own will is not waited for (${g.over})`);
}
{ const e = rooms.flatMap((R) => R.all.flatMap((p) => p.errs)); check(!e.length, `no error on any page${e.length ? `: ${e.length}, ${e[0]}` : ''}`); }
console.log(fails.length ? `NG ${fails.length}` : 'all fine');
process.exit(fails.length ? 1 : 0);
