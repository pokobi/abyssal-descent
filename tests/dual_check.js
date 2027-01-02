'use strict';
// 両手撃ち (js/dual.js) without a page: every gun in each hand, what the boons are told, how many rounds go out at each frame rate, the kit, the save.
//   node tests/dual_check.js A1 [A2:0/4 ...] B1 ...   (each part by its name; A2 in shares; no names: all but A2, which is long)
// Each line: ok / FAIL, what was looked at. Ends with the number of failures.
const H = require('./headless/game.js'), { G, P, K } = H, W = G.weapons, I = G.input, D = G.Dual, C = G.combat, CL = G.Classes, GM = G.game;
const args = process.argv.slice(2), want = args.length ? args : ['A1', 'A3', 'A4', 'A5', 'B1', 'B2', 'B3', 'B4', 'B5', 'B6', 'B7', 'C1', 'C3', 'D1', 'D2', 'E1', 'E2', 'E3', 'E4'];
{ const Q = H.THREE.Quaternion.prototype; if (!Q.angleTo) Q.angleTo = function (q) { return 2 * Math.acos(Math.min(1, Math.abs(this.x * q.x + this.y * q.y + this.z * q.z + this.w * q.w))); };
  if (!Q.rotateTowards) Q.rotateTowards = function (q, st) { const a = this.angleTo(q); return a ? this.slerp(q, Math.min(1, st / a)) : this; }; }
let fails = 0, oks = 0; const check = (ok, what, more) => { if (ok) oks++; else fails++; console.log((ok ? 'ok   ' : 'FAIL ') + what + (ok || more === undefined ? '' : '  ' + String(more).slice(0, 700))); };
const r5 = (v) => Math.round(v * 1e5) / 1e5, ids = G.WEAPONS.map((w) => w.id);
let sd = 1; const seed = (n) => { sd = n; }; Math.random = () => { sd = (sd * 1664525 + 1013904223) >>> 0; return sd / 4294967296; };
P.cls = 'assault'; H.enter(H.area(1, 'combat', H.keys[0], 7)); GM.state = 'playing'; P.resetRun();
for (const k of ['dressHands', 'ejectCase', 'sightFx']) W[k] = () => {}; W.animate = () => {}; if (W.melee) { W.melee.dressed = true; W.melee.equip = () => {}; }
const real = { trace: W.traceShot, proj: W.fireProjectile };
let ev = { R: [], L: [] }, T = 0;
const fake = () => {
  W.traceShot = (w, s) => ev[D.side()].push([r5(T), r5(s.dmg), w.mag, w.id]); W.fireProjectile = (w, s) => ev[D.side()].push([r5(T), r5(s.dmg), w.mag, w.id]);
};
const ff = W.fireFlame; W.fireFlame = function (w, s) { ev[D.side()].push([r5(T), r5(s.dmg), w.mag, w.id]); return ff.apply(this, arguments); };
const off = () => { I.mouse = [0, 0, 0, 0, 0].map(() => false); I.mpressed = I.mouse.slice(); K.hit.clear(); };
// the hands set: guns (ids), one: held in both hands
function hands(list, one) {
  off(); D.reset(); GM.time = 100; P.dead = false; P.temps.clear(); P.meleeMode = false; P.weapons = list.map((x) => (typeof x === 'string' ? W.make(x) : x)); P.wIdx = 0; P.wOrder = P.weapons.slice(0, 2).concat(P.weapons.length < 2 ? [null] : [], 'm');
  P._cs = {}; if (one) CL.state().one = true; P.recalc(); W.cool = W.trigBuf = W.switchT = W.adsT = 0; W.flameLoop = W.spinLoop = null; P.vel.set(0, 0, 0); P.speedH = 0; P.grounded = true; P.sprinting = false; P.grenades = { g_frag: 99 }; if (GM.run) GM.run.coins = 1e6; W.dirty = true;
  for (const w of P.weapons) w.mag = W.stats(w).mag; const l = D.left(); if (l) l.mag = W.stats(l).mag; ev = { R: [], L: [] }; T = 0; seed(12345); return P.weapons;
}
// a frame; r, l: the triggers held; semi-automatic guns are clicked every `clk` s
let clickR = 0, clickL = 0;
function frame(dt, r, l, clk) {
  T += dt; GM.time += dt; const c = clk || 0.13, a = (w) => { const s = W.stats(w); return s.auto || s.charge || s.flame; };
  const press = (on, was, w, k) => { if (!on) return false; if (!was) return true; if (a(w)) return false; const q = Math.floor(T / c); if (q !== (k ? clickL : clickR)) { if (k) clickL = q; else clickR = q; return true; } return false; };
  const R = D.on() ? 2 : 0, L = 2 - R; I.mpressed[R] = P.weapon ? press(r, I.mouse[R], P.weapon, 0) : r && !I.mouse[R]; I.mpressed[L] = D.left() ? press(l, I.mouse[L], D.left(), 1) : l && !I.mouse[L]; I.mouse[R] = !!r; I.mouse[L] = !!l; // (the left button the left gun, the right one the right gun; one gun: the left one fires)
  W.update(dt); CL.tick(dt); K.hit.clear(); if (W.anim.throwT > 0) W.anim.throwT -= dt; /* (W.animate does it) */ let gone = false; for (const [k, t] of P.temps) if ((t.t -= dt) <= 0) { P.temps.delete(k); gone = true; } if (gone) { P.recalc(); W.dirty = true; }
}
const go = (sec, r, l, dt) => { dt = dt || 1 / 60; for (let i = Math.round(sec / dt); i-- > 0;) frame(dt, r, l); };
const S = {};

// every gun: in the right hand and in the left it fires as it does held in both hands from the hip, at its whole damage, the spread a third wider; its reload the same
S.A1 = () => {
  fake(); const F = 's_wasp', bad = [], RE = [];
  for (const id of ids) {
    const run = (list, one, sides) => { hands(list, one); const w = sides === 'L' ? D.left() : P.weapon, s = W.stats(w), o = { dmg: s.dmg, sp: s.spread, rpm: s.rpm, rl: s.reload, mag: s.mag, rc: s.recoil }; const L = []; let p = false, kick = 0; const ar = P.addRecoil; P.addRecoil = (a, b) => { kick += Math.abs(a) + Math.abs(b || 0); };
      for (let i = 0; i < 360; i++) { frame(1 / 60, sides !== 'L', sides === 'L'); if (w.reloading !== p) { p = w.reloading; L.push([r5(T), p, r5(w.reloadDur), w.mag]); } } P.addRecoil = ar; return Object.assign(o, { ev: ev[sides || 'R'], other: ev[sides === 'L' ? 'R' : 'L'], L, kick }); };
    const b = run([id, F], true, 'R'), r = run([id, F], false, 'R'), l = run([F, id], false, 'L');
    for (const [n, x] of [['R', r], ['L', l]]) {
      const e = []; if (x.other.length) e.push('the other fired');
      if (Math.abs(x.dmg / b.dmg - 1) > 1e-6) e.push('dmg ' + x.dmg / b.dmg); if (Math.abs(x.sp / b.sp - 1.35) > 1e-6 && b.sp > 0) e.push('spread ' + x.sp / b.sp);
      for (const k of ['rpm', 'rl', 'mag']) if (Math.abs(x[k] - b[k]) > 1e-6) e.push(k + ' ' + x[k] + '/' + b[k]);
      // (two guns: an empty one is loaded there and then, not at the next pull of the trigger - up to two frames sooner)
      const late = (t) => (b.L.length && t > b.L[0][0] - 0.02 ? 0.034 * (1 + b.L.filter((q) => q[1] && q[0] <= t).length) : 0.0171);
      if (Math.abs(x.ev.length - b.ev.length) > (b.L.length ? 1 : 0)) e.push('shots ' + x.ev.length + '/' + b.ev.length); else { const i = x.ev.findIndex((q, j) => b.ev[j] && (Math.abs(q[0] - b.ev[j][0]) > late(q[0]) || q[2] !== b.ev[j][2] || Math.abs(q[1] / b.ev[j][1] - 1) > 1e-3)); if (i >= 0) e.push('shot ' + i + ' ' + x.ev[i] + ' | ' + b.ev[i]); }
      if (b.mag > 1 && Math.abs(x.L.length - b.L.length) > 1 || b.mag > 1 && x.L.some((q, j) => b.L[j] && (Math.abs(q[0] - b.L[j][0]) > late(q[0]) || Math.abs(q[2] - b.L[j][2]) > 1e-3 || q[3] !== b.L[j][3]))) e.push('reload ' + JSON.stringify(x.L.slice(0, 3)) + ' | ' + JSON.stringify(b.L.slice(0, 3)));
      if (Math.abs(x.kick / Math.max(1, x.ev.length) - b.kick / Math.max(1, b.ev.length)) > 0.03 * b.kick / Math.max(1, b.ev.length) + 1e-6) e.push('kick ' + x.kick + '/' + b.kick);
      if (!b.ev.length) RE.push(id); if (e.length) bad.push(id + ' ' + n + ': ' + e.join('; '));
    }
  }
  check(!bad.length, `A1 ${ids.length} guns, each in the right hand and in the left: shots, times, rounds, damage x1, spread x1.35, kick, reload as held in both hands`, '\n  ' + bad.slice(0, 30).join('\n  ') + `\n  (${bad.length})`);
  check(!RE.length, 'A1 every gun fired', [...new Set(RE)].join());
};

// every gun with every other (ids x ids, a share of it): both fire as they do alone; neither takes the other's rounds
S.A2 = (part) => {
  fake(); const rnd = Math.random; Math.random = () => 0.5; /* (what goes by chance, the same for all) */ const [a, n] = (part || '0/1').split('/').map(Number), bad = []; let N = 0; const SEC = 1.6;
  const alone = (id, side) => { hands(side === 'R' ? [id, 's_wasp'] : ['s_wasp', id]); go(SEC, side === 'R', side === 'L'); return ev[side]; };
  const AR = {}, AL = {}; for (const id of ids) { AR[id] = alone(id, 'R'); AL[id] = alone(id, 'L'); }
  ids.forEach((x, i) => { if (i % n !== a) return;
    for (const y of ids) { N++; const g = hands([x, y]); let first = 99; const dt = 1 / 60;
      for (let k = 0; k < SEC * 60; k++) { frame(dt, true, true); if (first > 90 && (g[0].reloading || g[1].reloading)) first = T; }
      const e = []; for (const [sd, A, id] of [['R', AR[x], x], ['L', AL[y], y]]) { const u = ev[sd].filter((q) => q[0] < first - 0.02), v = A.filter((q) => q[0] < first - 0.02);
        if (u.some((q) => q[3] !== id)) e.push(sd + ' another gun fired'); if (Math.abs(u.length - v.length) > 1) e.push(`${sd} shots ${u.length}/${v.length}`); else for (let k = 0; k < Math.min(u.length, v.length); k++) if (u[k][2] !== v[k][2] || Math.abs(u[k][1] / v[k][1] - 1) > 1e-3) { e.push(`${sd} shot ${k} ${u[k]} | ${v[k]}`); break; } }
      if (e.length) bad.push(x + ' + ' + y + ': ' + e.join('; ')); } });
  Math.random = rnd;
  check(!bad.length, `A2 ${N} pairs (share ${a + 1} of ${n}): each fires as alone`, '\n  ' + bad.slice(0, 30).join('\n  ') + `\n  (${bad.length})`);
};

// both hands the same gun, and an only gun with its twin: rounds apart
S.A3 = () => {
  fake(); const bad = [];
  for (const id of ids) for (const list of [[id, id], [id]]) {
    const g = hands(list), l = D.left(), m = W.stats(g[0]).mag; if (l === g[0]) { bad.push(id + ' one gun'); continue; }
    go(0.8, true, false); const e = []; if (l.mag !== m) e.push('left spent ' + l.mag + '/' + m); go(0.5, false, false); const rm = g[0].mag; if (!ev.R.length && !W.stats(g[0]).charge && !W.stats(g[0]).spinup) e.push('no shot');
    go(0.8, false, true); if (g[0].mag < rm) e.push('right spent'); if (ev.L.some((q) => q[3] !== id)) e.push('not its gun'); if (e.length) bad.push(list.join('+') + ': ' + e.join('; '));
  }
  check(!bad.length, 'A3 the same gun in both hands, and an only gun with its twin: rounds apart', bad.slice(0, 12).join(' | '));
};

// attachments: every one on every gun that takes it, the left gun's numbers are those of the same gun in the right hand
S.A4 = () => {
  fake(); const bad = []; let n = 0;
  for (const id of ids) for (const a of G.ATTACHMENTS) {
    const g = hands([id, id]); if (!G.attOk(a, g[0])) continue; for (const w of g) { w.atts[a.slot] = a.id; w.ver++; w.kills = 0; } n++; P.recalc();
    const s = W.stats(g[0]), l = D.asLeft(() => W.stats(g[1])); for (const k of Object.keys(s)) if (typeof s[k] === 'number' && Math.abs(s[k] - l[k]) > 1e-9) bad.push(`${id}+${a.id} ${k} ${s[k]}/${l[k]}`);
    g[1].atts = {}; g[1].ver++; W.dirty = true; const b = W.stats(g[1]), q = W.stats(g[0]); if (q.dmg !== s.dmg) bad.push(id + '+' + a.id + ' moved with the other');
    void b;
  }
  check(!bad.length, `A4 ${n} guns with an attachment: the same numbers in either hand, and none from the other's`, bad.slice(0, 8).join(' | '));
  // wear and rarity: each its own; the twin's are its gun's
  let g = hands(['s_wasp', 's_wasp']); g[0].dur = 0; g[0].ver++; g[1].ver++; W.dirty = true; const k0 = W.broken(g[0]), k1 = W.broken(g[1]); check(k0 && !k1, 'A4 one worn out, the other whole');
  g = hands(['s_wasp']); g[0].dur = 0; g[0].atts.optic = 'o_dot'; check(W.broken(D.left()) && D.left().atts.optic === 'o_dot', 'A4 the twin is as worn and as fitted as its gun');
};

S.A5 = () => {
  fake(); let g = hands(['s_wasp']); check(D.on() && D.left().twinOf === g[0], 'A5 one gun: its twin at the left');
  g = hands(['s_wasp', 'a_ranger', 'g_breacher']); check(D.left() === g[1], 'A5 three: the next of the keys'); P.wIdx = 1; check(D.left() === (W.gunsInOrder()[2] || g[0]), 'A5 three, the second in hand: the third'); P.wIdx = 2; check(D.left() === g[0], 'A5 three, the last in hand: the first again');
  g = hands(['s_wasp', 'a_ranger']); P.wIdx = 1; check(D.left() === g[0], 'A5 two: the other one');
  // let go of, sold, broken, none
  GM.gunItem && (G.Inv.toss = () => {}); g = hands(['s_wasp', 's_wasp']); g[0].mag = 3; g[1].mag = 9; go(0.05, false, false);
  const it = GM.releaseGun(g[1]); check(P.weapons.length === 1 && P.weapons[0] === g[0] && P.weapon.mag === 3 && it.gun.mag === 9 && D.left().twinOf === g[0], 'A5 one of two alike let go: the right one of them stays');
  GM.releaseGun(P.weapons[0]); let ok = true; try { W.update(1 / 60); CL.tick(1 / 60); D.st(); } catch (e) { ok = e.stack; } check(ok === true && !D.on(), 'A5 no gun: nothing breaks', ok);
  g = hands(['s_wasp', 'a_ranger']); go(0.4, true, true); P.weapons.splice(1, 1); ok = true; try { go(0.5, true, true); } catch (e) { ok = e.stack; } check(ok === true && D.left().twinOf === g[0], 'A5 the left gun gone while it fires', ok);
  // other classes: nothing of it
  { const mv = (l, one) => { hands(l, one); return D.moveMul ? D.moveMul(W.stats(P.weapon).moveMul) : 0; }, wt = ids.map((id) => [id, mv([id], true)]).sort((x, y) => x[1] - y[1]), hv = wt[0], lt = wt[wt.length - 1]; if (hv[1] < lt[1]) { const a = mv([lt[0], hv[0]]), b = mv([hv[0], lt[0]]); check(Math.abs(a - hv[1]) < 1e-6 && Math.abs(b - hv[1]) < 1e-6, `A5 the speed is the heavier gun's (${hv} ${lt}: ${a} ${b})`); } else check(false, 'A5 no gun is heavier ' + hv + ' ' + lt); }
  for (const c of CL.LIST.map((x) => x.id).filter((x) => x !== 'assault')) { P.cls = c; hands(['s_wasp', 'a_ranger']); if (D.on() || D.left() || P.dual) check(false, 'A5 ' + c + ' has a gun in each hand'); } P.cls = 'assault'; check(true, 'A5 no other class has them');
};

// what the boons are told: a shot, a reload begun and ended once for each, with the gun it was
S.B1 = () => {
  fake(); const e0 = G.buffs.emit; let L = []; G.buffs.emit = function (n, c) { if (/^on(Shoot|Reload|ReloadEnd)$/.test(n)) L.push([n, c.weapon || null, D.side(), P.weapon]); return e0.apply(this, arguments); };
  for (const id of ['s_wasp', 'g_breacher', 'a_ranger', 'n_scout', 'q_thumper', 't_rivet']) {
    const g = hands([id, 'a_ranger']); L = []; go(9, true, true); const sh = (w) => L.filter((q) => q[0] === 'onShoot' && q[1] === w).length, per = (w) => new Set(ev[w === g[0] ? 'R' : 'L'].map((q) => q[0])).size;
    for (const w of g) check(sh(w) > 0 && Math.abs(sh(w) - per(w)) <= 1, `B1 ${id}: ${w === g[0] ? 'right' : 'left'} ${w.id} told of ${sh(w)} shots, fired ${per(w)}`);
    const wrong = L.filter((q) => q[1] && q[1] !== q[3]); check(!wrong.length, `B1 ${id}: the gun in hand is the one that fired`, wrong.length);
    const b = L.filter((q) => q[0] === 'onReload').length, en = L.filter((q) => q[0] === 'onReloadEnd').length; check(b > 0 && Math.abs(b - en) <= 1, `B1 ${id}: reloads begun ${b}, ended ${en}`);
  }
  G.buffs.emit = e0;
};

// what asks for the sights: not with two guns, as ever with one
S.B2 = () => {
  fake(); hands(['s_wasp', 's_wasp']); go(1, false, true); check(W.adsT === 0 && !P.adsActive, 'B2 two guns: never aimed'); hands(['s_wasp', 's_wasp'], true); go(1, false, true); check(W.adsT > 0.9 && P.adsActive && !ev.L.length, 'B2 one gun: aimed, the other silent');
  check(D.flip() && !D.one() && D.on(), 'B2 back to two'); go(0.1, false, true); check(!ev.L.length, 'B2 the button held through the change does not fire'); go(0.6, false, false); go(0.5, false, true); check(ev.L.length > 0, 'B2 pressed again it does'); check(W.adsT < 0.01, 'B2 and the sights are down', W.adsT);
};

// boons and waits that are each gun's own: 撃ち始め, オートリロード, ダッシュリロード, the wait for the next round through a change of guns
S.B6 = () => {
  const boon = (id, list) => { const g = hands(list || ['s_wasp', 's_wasp']); P.addBuff(id); P.recalc(); W.dirty = true; return g; }, drop = () => { P.buffs.clear(); P.buffState = {}; P.recalc(); };
  fake(); let g = boon('h_firstb'); g[1].mag = 0; go(4, false, false); const k = () => [D.first(g[0]).k, D.first(g[1]).k] + ''; check(k() === '0,5', 'B6 撃ち始め: the left one loaded, the first rounds are its own', k());
  const bonus = (w) => { const c = { src: 'bullet', weapon: w, bonus: 0, dist: 9, e: {} }; G.buffs.emit('preHit', c); return r5(c.bonus); };
  check(bonus(g[0]) === 0 && bonus(g[1]) === 0.3, 'B6 and the bonus too', [bonus(g[0]), bonus(g[1])]); const sv = JSON.parse(JSON.stringify(D.keep())); D.first(g[1]).k = 0; D.back(sv); check(k() === '0,5', 'B6 kept with a save', JSON.stringify(sv));
  go(0.4, true, false); check(k() === '0,5' && ev.R.length > 2, 'B6 the right one firing spends none of them', k()); go(1.2, false, true); check(k() === '0,0' && bonus(g[1]) === 0, 'B6 the left one does', k()); drop();
  P.cls = 'soldier'; hands(['s_wasp', 'g_breacher']); P.addBuff('h_firstb'); G.buffs.emit('onReloadEnd', { weapon: P.weapons[1] }); check(P.buffState.h_firstb.k === 5 && bonus(P.weapons[0]) === 0.3, 'B6 another class: as it was'); drop(); P.cls = 'assault';
  const tick = (sec, r, l) => { for (let i = 0; i < sec * 60; i++) { frame(1 / 60, r, l); G.buffs.emit('tick', 1 / 60); } };
  g = boon('s_ammo'); for (const w of g) w.mag = 5; g[0].reloading = true; g[0].reloadT = g[0].reloadDur = 99; tick(4, false, false); check(g[0].mag === 5 && g[1].mag > 10, 'B6 オートリロード: the right one being loaded, the left one fills', g.map((w) => w.mag));
  g = boon('s_ammo'); for (const w of g) w.mag = 5; g[1].reloading = true; g[1].reloadT = g[1].reloadDur = 99; tick(4, false, false); check(g[1].mag === 5 && g[0].mag > 10, 'B6 and the other way', g.map((w) => w.mag));
  g = boon('s_ammo'); for (const w of g) w.mag = 5; GM.time += 10; tick(2, false, false); const M = W.stats(g[0]).mag; check(g.every((w) => Math.abs(w.mag - 5 - M * 0.3) <= 1), 'B6 each at 15% a second, not twice that', g.map((w) => w.mag) + ' of ' + M); drop();
  g = boon('m_sprintreload'); for (const w of g) w.mag = 3; P.sprinting = true; K.hit.add('reload'); go(8, false, false); check(g.every((w) => w.mag === W.stats(w).mag) && P.sprinting, 'B6 ダッシュリロード: the key once on the run, both are loaded', g.map((w) => w.mag)); drop();
  g = hands(['s_wasp', 'n_scout', 's_wasp']); frame(1 / 60, false, true); const c0 = 60 / W.stats(g[1]).rpm, t0 = T; check(ev.L.length === 1, 'B6 the slow one fired in the left hand'); P.wIdx = 2; frame(1 / 60, false, false); frame(1 / 60, false, false); P.wIdx = 0; W.switchT = 0; ev = { R: [], L: [] }; go(c0 + 0.6, false, true); check(ev.L.length && ev.L[0][0] - t0 > c0 - 0.03 && ev.L[0][0] - t0 < c0 + 0.2, 'B6 away and back: it waits what it had left to wait', JSON.stringify(ev.L[0]) + ' ' + t0 + ' ' + c0);
};

// 息切れ知らず: the gauge drains half as fast however it drains, an empty one slows nothing; its filling, its most and the three seconds it holds as ever
S.B7 = () => {
  fake(); const run = CL.runRef(P), pk = (on, one) => { const g = hands(['s_wasp', 's_wasp'], one); P.perks = on ? ['assault_1a'] : []; return g; };
  const at = (on, r, g, sec, o) => { pk(on, o && o.one); const s = CL.state(); s.dash = g; if (o && o.hold) s.dashHold = GM.time + 3; P.sliding = !!(o && o.slide); P.speedH = run * r; go(sec, false, false); P.sliding = false; P.speedH = 0; return CL.dash(); };
  for (const [n, r, o] of [['stopped', 0], ['at a walk', 0.6], ['at a run', 1], ['stopped, one gun in both hands', 0, { one: true }]]) { const a = 0.9 - at(false, r, 0.9, 1, o), b = 0.9 - at(true, r, 0.9, 1, o); check(a > 0.02 && Math.abs(b / a - 0.5) < 0.01, `B7 ${n}: drains half as fast`, a + ' ' + b); }
  for (const [n, r, o] of [['faster than a run', 1.5], ['a slide', 1, { slide: true }], ['held after a kill', 0, { hold: true }]]) { const a = at(false, r, 0.3, 0.5, o), b = at(true, r, 0.3, 0.5, o); check(a >= 0.3 && Math.abs(a - b) < 1e-9, `B7 ${n}: the same as ever`, a + ' ' + b); }
  const adds = (on, d, one) => { pk(on, one); CL.state().dash = d; W.dirty = true; return [CL.fireAdd(), CL.reloadAdd(), CL.spreadMul(0), W.stats(P.weapon).rpm / P.weapon.def.rpm].map(r5); };
  for (const one of [false, true]) { const w = one ? 'one gun' : 'two guns'; check(adds(false, 0, one)[0] === -0.1 && adds(true, 0, one)[0] === 0 && Math.abs(adds(true, 0, one)[3] / adds(false, 0, one)[3] - 1 / 0.9) < 0.01, `B7 ${w}, empty: no slower`, adds(false, 0, one) + ' | ' + adds(true, 0, one)); for (const d of [0.02, 0.5, 1]) check(adds(false, d, one) + '' === adds(true, d, one) + '', `B7 ${w}, at ${d}: nothing more than ever`, adds(false, d, one) + ' | ' + adds(true, d, one)); }
  pk(false); CL.state().dash = 0; const c = CL.BY.assault, h = CL.pasHTML(c, true); check(CL.dashSlow() && CL.minusNow(c) === c.minus && /約5秒/.test(h), 'B7 not learnt: the words as they were'); pk(true); CL.state().dash = 0; const h2 = CL.pasHTML(c, true); check(!CL.dashSlow() && !/全力疾走/.test(CL.minusNow(c)) && /ズーム不可/.test(CL.minusNow(c)) && /約10秒/.test(h2) && !/約5秒/.test(h2) && /約5秒/.test(CL.pasHTML(c)), 'B7 learnt: the status screen says what holds now');
  const t = G.U.descHTML(CL.PERK.assault_1a.desc); check(/class="cd-n up">-50%/.test(t) && !/ dn"/.test(t), 'B7 its number is green', t); check(!D.spin && !D.rof && !D.SPIN && !('spin' in D.st()), 'B7 nothing left of what it was before'); P.perks = [];
};

// 撃ち放題, 全速射撃
S.B3 = () => {
  fake(); P.perks = ['assault_2a']; let g = hands(['s_wasp', 'g_breacher']); P.perks = ['assault_2a']; D.onKill(); P.recalc(); const m = g.map((w) => w.mag); go(3.8, true, true); check(g[0].mag === m[0] && g[1].mag === m[1] && ev.R.length > 20 && ev.L.length > 1, 'B3 free rounds: neither spends any for 4 s', g.map((w) => w.mag)); go(1, true, true); check(g[0].mag < m[0] && g[1].mag < m[1], 'B3 and spends them after');
  D.onKill(); go(2, false, false); D.onKill(); check(D.free() > 3.95, 'B3 another kill: 4 s again, not more', D.free()); check(D.free() <= 4.001, 'B3 never above 4 s');
  P.perks = ['assault_2b']; g = hands(['s_wasp', 's_wasp']); P.perks = ['assault_2b']; P.sprinting = true; go(0.5, true, true); check(P.sprinting && ev.R.length && ev.L.length, 'B3 firing on the run'); P.perks = []; g = hands(['s_wasp', 's_wasp']); P.sprinting = true; frame(1 / 60, false, true); check(!P.sprinting, 'B3 without it the left trigger ends the run too');
  P.perks = ['assault_2b']; g = hands(['s_wasp'], true); P.perks = ['assault_2b']; P.sprinting = true; go(0.5, true, false); check(P.sprinting && ev.R.length > 2, 'B3 and with one gun'); P.perks = [];
};

// the same number of shots a second at 15, 30, 60, 144 frames; with every speed of fire there is on top
S.B4 = () => {
  fake(); for (const id of ['s_wasp', 's_vector', 'a_ranger', 'g_breacher', 'l_mauler'].filter((x) => G.WEAPON_BY_ID[x])) for (const fast of [0, 1]) {
    const N = {}; for (const fps of [15, 30, 60, 144]) { hands([id, id]); P.temps.set('t', { t: 99, max: 99, mods: Object.assign({ infAmmo: 1 }, fast ? { fireRate: 1.5 } : {}) }); P.recalc(); if (fast) CL.state().dash = 1; W.dirty = true; clickR = clickL = -1;
      const sec = 6; for (let i = 0; i < sec * fps; i++) { if (fast) { CL.state().dash = 1; CL.state().dashHold = GM.time + 9; } frame(1 / fps, true, true, 0.001); } N[fps] = [ev.R.length / sec, ev.L.length / sec].map((v) => +v.toFixed(2)); }
    // (a gun goes off once a frame at the most, in any hands: what a frame rate can show of a faster one is that)
    const s = G.WEAPON_BY_ID[id].pellets || 1, a = N[144], q = (f, i) => N[f][i] / Math.min(a[i], f * s), lo = Math.min(...[15, 30, 60].map((f) => Math.min(q(f, 0), q(f, 1)))), hi = Math.max(...[15, 30, 60].map((f) => Math.max(q(f, 0), q(f, 1))));
    check(lo > 0.9 && hi < 1.07, `B4 ${id}${fast ? ' with everything' : ''}: shots a second R/L ${[15, 30, 60, 144].map((f) => f + 'fps ' + N[f].map((v) => (v / s).toFixed(1)).join('/')).join(', ')}`);
  } P.perks = [];
};

// what the screens say of a gun is what it does
S.B5 = () => {
  fake(); const bad = []; for (const id of ids) { const g = hands([id, 's_wasp']), v = W.gunView(g[0]), s = W.stats(g[0]), one = (hands([id, 's_wasp'], true), W.gunView(P.weapon)); if (v.dps && Math.abs(v.dps / one.dps - 1) > 0.02) bad.push(id + ' ' + v.dps / one.dps); void s; }
  check(!bad.length, 'B5 the dps told of a gun in one hand is that of it in both', bad.slice(0, 10).join(' '));
};

// what stops a hand: nothing fires while it lasts, and nothing goes on by itself after the button is let go
S.C1 = () => {
  fake(); const at = { melee: [() => { P.meleeMode = true; }, () => { P.meleeMode = false; }], switch: [() => { W.switchT = 9; }, () => { W.switchT = 0; }], throw: [() => { W.anim.throwT = 9; }, () => { W.anim.throwT = 0; }], mantle: [() => { P.mantle = { t: 0 }; }, () => { P.mantle = null; }], pile: [() => { P.pileState = 'fall'; }, () => { P.pileState = null; }] };
  for (const k in at) { hands(['s_wasp', 's_wasp']); go(0.3, true, true); at[k][0](); ev = { R: [], L: [] }; let ok = true; try { go(0.5, true, true); } catch (e) { ok = e.stack; } check(ok === true && !ev.R.length && !ev.L.length, `C1 ${k}: nothing fires meanwhile`, ok === true ? ev.R.length + '/' + ev.L.length : ok);
    go(0.1, false, false); at[k][1](); ev = { R: [], L: [] }; go(0.5, false, false); check(!ev.R.length && !ev.L.length, `C1 ${k}: let go meanwhile, nothing fires after`); W.switchT = 0; go(0.4, true, true); check(ev.R.length > 1 && ev.L.length > 1, `C1 ${k}: and both fire again`, ev.R.length + '/' + ev.L.length); }
  hands(['s_wasp', 's_wasp']); go(0.3, true, true); I.mouse[0] = I.mouse[2] = false; ev = { R: [], L: [] }; go(0.4, false, false); check(!ev.R.length && !ev.L.length, 'C1 let go: both stop at once');
  for (const [r, l] of [[1, 0], [0, 1]]) { hands(['s_wasp', 's_wasp']); go(0.2, true, true); ev = { R: [], L: [] }; go(0.4, !!r, !!l); check(!!ev.R.length === !!r && !!ev.L.length === !!l, `C1 one let go, the other fires on (${r ? 'right' : 'left'})`); }
};

// reloads: one at a time, the empty first, the other firing on; the key both; a change of hands
S.C3 = () => {
  fake(); let g = hands(['s_wasp', 's_wasp']), both = 0, fired = 0; for (let i = 0; i < 60 * 14; i++) { frame(1 / 60, true, true); if (g[0].reloading && g[1].reloading) both++; if (g[0].reloading || g[1].reloading) fired++; } check(!both && fired > 60, 'C3 never both loaded at once', both);
  g = hands(['s_wasp', 's_wasp']); g[0].mag = 20; g[1].mag = 10; K.hit.add('reload'); frame(1 / 60, false, false); check(g[1].reloading && !g[0].reloading, 'C3 the key: the emptier first'); let n = 0; while ((g[0].mag < 32 || g[1].mag < 32) && n++ < 900) frame(1 / 60, false, false); check(g[0].mag === W.stats(g[0]).mag && g[1].mag === W.stats(g[1]).mag, 'C3 and then the other', g.map((w) => w.mag));
  g = hands(['s_wasp', 's_wasp']); g[0].mag = 0; go(0.3, false, false); check(g[0].reloading, 'C3 an empty one by itself'); ev = { R: [], L: [] }; go(0.4, true, true); check(ev.L.length > 2 && !ev.R.length, 'C3 the other fires on meanwhile');
  const m = g[0].mag; D.flip(); check(!g[0].reloading && g[0].mag === m, 'C3 the hold changed: the reload is given up, no round lost'); go(0.5, false, false); D.flip(); go(0.5, false, false); check(g[0].reloading || g[0].mag > m, 'C3 and begun again');
  g = hands(['s_wasp', 'a_ranger']); g[0].mag = 7; W.switchTo(1); go(0.6, false, false); check(P.weapon === g[1] && D.left() === g[0] && g[0].mag === 7, 'C3 the hands changed over: each keeps its rounds'); for (let i = 0; i < 20; i++) { W.switchTo(i & 1); frame(1 / 60, true, true); } go(1, true, true); check(ev.R.length + ev.L.length > 3, 'C3 changed twenty times in a third of a second: fires on');
};

// what an ability puts in the hands: two guns are not held meanwhile
S.D1 = () => {
  fake(); hands(['s_wasp', 's_wasp']); const si = W.standIn, rl = W.rapidLeft; W.standIn = () => ({ id: 'x' }); check(!D.on(), 'D1 an ability\'s own arm: not two guns'); let ok = true; try { go(0.3, true, true); } catch (e) { ok = e.stack; } check(!ev.L.length, 'D1 the left silent', ok); W.standIn = si; W.rapidLeft = rl; go(0.1, false, false); ev = { R: [], L: [] }; go(0.3, true, true); check(ev.R.length && ev.L.length, 'D1 and both again after');
  const g = hands(['s_wasp', 's_wasp']); for (const w of g) w.mag = 2; C.refill(1); check(g.every((w) => w.mag === 32), 'D1 rounds given by the time or a thing: both', g.map((w) => w.mag)); for (const w of g) w.mag = 2; C.damageEnemy; G.player.handGun = undefined;
};

// the kit: every kind, grade and sight of the class's branch: two of the same, all the same of both
S.E1 = () => {
  const M = G.Meta, c = CL.BY.assault, bad = []; let n = 0; const k0 = M.kitOf; const T = M.TREE ? M.TREE.assault : null, kinds = [].concat(...(M.kindList ? [M.kindList('assault')] : [])).filter((x) => x.t === 'gun'), opts = M.kindList('assault').filter((x) => x.t === 'optic'); void T; void c;
  GM.slot = 1; if (!G.save.data.meta) G.save.data.meta = {}; const data = G.save.data.meta; if (!data.cls) data.cls = {};
  for (let g = 0; g <= 4; g++) for (const gk of kinds) for (const op of opts.length ? opts : [null]) {
    data.cls.assault = { g, k: {}, pick: {} }; for (const x of kinds.concat(opts)) if (x.key) data.cls.assault.k[x.key] = 1; try { M.choose('assault', 'gun', gk.key || null); if (op) M.choose('assault', 'optic', op.key || null); } catch (e) { /* as it is */ }
    const kit = M.kitOf('assault'); P.cls = 'assault'; P.resetRun(); n++; const w = P.weapons, sig = (x) => x.id + '/' + G.armRar(x) + '/' + JSON.stringify(x.atts) + '/' + x.kit;
    if (w.length !== 2 || w[0] === w[1] || sig(w[0]) !== sig(w[1]) || w[0].atts === w[1].atts || w[0].id !== kit.gun || G.armRar(w[0]) !== (kit.gunRar || G.armRar(W.make(kit.gun)))) bad.push(`${g}/${gk.key}/${op && op.key}: ${w.map(sig).join(' + ')} (kit ${kit.gun} ${kit.gunRar})`);
  }
  delete data.cls.assault; M.kitOf = k0; P.resetRun(); check(n > 5 && !bad.length, `E1 ${n} kits of the merit table: two of the same gun, grade, sights`, bad.slice(0, 6).join(' | ')); check(P.weapons.length === 2 && P.weapons[0].id === 's_wasp' && P.weapons[1].id === 's_wasp' && P.stats.weaponSlots >= 2, 'E1 none bought: two of the class\'s own');
  for (const cc of CL.LIST) if (!cc.two) { P.cls = cc.id; P.resetRun(); if (P.weapons.length !== 1) check(false, 'E1 ' + cc.id + ' starts with ' + P.weapons.length); } P.cls = 'assault'; P.resetRun(); check(true, 'E1 the other classes start with one');
};

// kept and brought back, as a run taken up again does it: the two guns, which hand, the hold, the twin's rounds; older saves
S.E2 = () => {
  fake();
  GM.slot = null; const snap = () => JSON.parse(JSON.stringify(G.U.plain(GM.playerSnap(), 'save'))), took = (s) => { let e = null; try { GM.applyPlayerSnap(s); } catch (x) { e = x.stack.split('\n').slice(0, 4).join(' '); } check(!e, 'E2 taken up again', e); };
  let g = hands(['s_wasp', 's_wasp']); g[0].mag = 5; g[1].mag = 11; g[0].atts = { muzzle: 'm_comp' }; g[1].atts = { optic: 'o_reddot' }; g[1].dur = 0.4; P.wIdx = 1; let s = snap(); hands(['a_ranger']); took(s);
  check(P.weapons.length === 2 && P.wIdx === 1 && P.weapon.mag === 11 && P.weapon.atts.optic === 'o_reddot' && Math.abs(P.weapon.dur - 0.4) < 0.02 && D.left().mag === 5 && D.left().atts.muzzle === 'm_comp', 'E2 two of one name: each in its own hand, its rounds, parts, wear', JSON.stringify(P.weapons.map((w) => [w.id, w.mag, w.atts, w.dur]))); check(D.on(), 'E2 and both in the hands');
  g = hands(['s_wasp', 'a_ranger']); g[1].mag = 0; go(0.4, false, false); check(g[1].reloading, 'E2 (the left one being loaded)'); s = snap(); took(s); check(P.weapons[1].mag === 0 && !P.weapons[1].reloading, 'E2 saved in the middle of a reload: empty, not half loaded'); go(4, false, false); check(P.weapons[1].mag > 0, 'E2 and it is loaded after', P.weapons[1].mag);
  g = hands(['s_wasp', 'a_ranger', 'g_breacher']); P.wOrder = [g[2], g[0], 'm', g[1]]; P.wIdx = 2; const l0 = D.left().id; s = snap(); took(s); check(P.weapons.length === 3 && P.weapon.id === 'g_breacher' && D.left().id === l0, 'E2 three guns: the same two in the hands', P.weapon.id + '/' + D.left().id + '/' + l0);
  hands(['a_ranger'], true); s = snap(); took(s); check(D.one() && !D.on(), 'E2 one gun in both hands is kept'); hands(['a_ranger']); D.left().mag = 4; s = snap(); took(s); check(!D.one() && D.left().mag === 4, 'E2 the twin\'s rounds are kept', D.left().mag);
  hands([]); P.meleeMode = true; s = snap(); took(s); check(!D.on(), 'E2 no gun at all');
  // a run from before: one gun, the old secrets, nothing of the hands
  for (const id of ['assault_1a', 'assault_1b', 'assault_2a', 'assault_2b']) { hands(['s_wasp']); P.perks = [id]; s = snap(); delete s.cs; took(s); const ok = P.perks.includes(id) && CL.has(id) && CL.PERK[id].name; let er = null; try { go(1, true, true); D.onKill(); go(1, true, true); } catch (e) { er = e.stack; } check(ok && !er && D.on() && ev.L.length + D.left().mag > 0, `E2 a run from before with ${id} (${CL.PERK[id].name}): one gun and its twin`, er); } P.perks = [];
  // from the melee weapon with both held: either gun fires, nothing to press again
  g = hands(['s_wasp', 's_wasp']); P.meleeMode = true; const um = W.updateMeleeMode; W.updateMeleeMode = () => {}; go(0.3, true, true); check(!ev.R.length && !ev.L.length, 'E2 melee in hand, both held: no gun fires'); P.meleeMode = false; go(0.8, true, true); W.updateMeleeMode = um; check(ev.R.length > 3 && ev.L.length > 3, 'E2 the guns taken up with both held: both fire', ev.R.length + '/' + ev.L.length);
  // a soul lantern, a fall and getting up
  g = hands(['s_wasp', 's_wasp']); P.dead = true; go(0.2, true, true); P.dead = false; off(); go(0.3, false, false); ev = { R: [], L: [] }; go(0.5, true, true); check(ev.R.length && ev.L.length, 'E2 down and up again: both fire', `${ev.R.length}/${ev.L.length} ${D.on()} ${g.map((w) => w.mag + ' ' + w.reloading)} cool ${W.cool} sw ${W.switchT}`);
};

// what is set out at the hall's bench: two guns dealt, as they were set out; a copy from before, with one
S.E4 = () => {
  const HK = G.HallKit; if (!HK) { check(false, 'E4 no G.HallKit'); return; } const deal = () => { P.cls = 'assault'; P.resetRun(); };
  deal(); const sig = HK.sig('assault'); P.weapons[1].atts = {}; P.wIdx = 1; const rec = { sig, snap: JSON.parse(JSON.stringify(HK.snapOf())) }; deal(); HK.apply(P, rec, sig); check(P.weapons.length === 2 && P.weapons.every((w) => w.id === 's_wasp') && P.wIdx === 1 && P.weapons[0] !== P.weapons[1], 'E4 the two are there as set out', P.weapons.map((w) => w.id) + ' ' + P.wIdx);
  const old = JSON.parse(JSON.stringify(rec)); old.snap.weapons.length = 1; old.snap.wIdx = 0; old.snap.wOrder = [0, null, 'm']; deal(); HK.apply(P, old, sig); check(P.weapons.length === 2 && P.weapons.every((w) => w.id === 's_wasp') && W.gunsInOrder().length === 2 && D.on(), 'E4 a copy from before with one gun: the second is added', P.weapons.map((w) => w.id) + ' order ' + W.gunsInOrder().length);
  deal();
};

// every skill and ultimate there is: before, in, after - nothing thrown, the left gun gives way and comes back, no trigger stays down
S.D2 = (part) => {
  const [a, n] = (part || '0/1').split('/').map(Number), A = G.abilities, bad = []; let N = 0, own = 0; range(); const all = G.SKILLS.filter((x, i) => i % n === a && x.id !== 'barrier'); // (石壁 is laid by its preview and its motion: in the page, tests/dual_test.js)
  for (const d of all) { const foe = range(); hands(['s_wasp', 's_wasp']); foe().hp = 1e9; N++; const slot = d.ult ? 0 : 1, sk = A.makeSlot(d.id); P.skills[slot] = sk; P.hp = P.stats.maxHp; let er = null, stand = false; const step = (r, l) => { frame(1 / 60, r, l); try { A.update(1 / 60); C.update(1 / 60); } catch (e) { er = er || e.stack.split('\n').slice(0, 3).join(' '); } if (W.standIn && W.standIn()) stand = true; P.dead = false; P.hp = P.stats.maxHp; };
    try { A.cast(sk); } catch (e) { /* (one that needs the page) */ }
    for (let i = 0; i < 60 * 3; i++) step(i % 40 < 30, i % 50 < 30); if (stand) own++; for (let i = 0; i < 60 * 25 && !D.on(); i++) step(false, false);
    P.temps.clear(); P.recalc(); off(); W.switchT = 0; for (let i = 0; i < 30; i++) step(false, false); for (const w of P.weapons) { W.interruptReload(w); w.mag = W.stats(w).mag; } fake(); ev = { R: [], L: [] }; for (let i = 0; i < 60; i++) step(true, true);
    if (er) bad.push(d.id + ' threw ' + er); if (P.cls === 'assault' && (!ev.R.length || !ev.L.length)) bad.push(`${d.id} ${d.name}: after it ${ev.R.length}/${ev.L.length} shots (on ${D.on()})`); ev = { R: [], L: [] }; for (let i = 0; i < 20; i++) step(false, false); if (ev.R.length + ev.L.length) bad.push(d.id + ' goes on firing'); }
  check(!bad.length, `D2 ${N} skills (${own} with an arm of their own): the two guns are back after each`, '\n  ' + bad.slice(0, 30).join('\n  ') + `\n  (${bad.length})`);
};

// the strength: dps with the reload, one foe in front, every shot home. The gauge empty and full
S.E3 = () => {
  fake(); const sum = (sec) => (ev.R.concat(ev.L).reduce((a, q) => a + q[1], 0)) / sec; const f = (dash, one) => { const g = hands(['s_wasp', 's_wasp'], one); void g; CL.state().dash = dash; let t = 0; for (let i = 0; i < 60 * 40; i++) { CL.state().dash = dash; CL.state().dashHold = GM.time + 9; frame(1 / 60, true, !one); t += 1 / 60; } return sum(t); };
  console.log(`     E3 s_wasp dps with reloads: two guns ${f(0, false).toFixed(1)} (gauge empty) / ${f(1, false).toFixed(1)} (full); one gun ${f(0, true).toFixed(1)} / ${f(1, true).toFixed(1)}`);
  for (const c of CL.LIST) { if (c.id === 'assault') continue; P.cls = c.id; P.resetRun(); const gun = P.weapons[0], id = gun.id; hands([id]); P.weapons[0].atts = Object.assign({}, c.atts || {}); P.weapons[0].ver++; P.recalc(); go(40, true, false); console.log(`     E3 ${c.id} ${id}: ${sum(40).toFixed(1)}`); } P.cls = 'assault'; P.resetRun();
  check(true, 'E3 measured');
};

// ---- with a foe in front and every shot real ----
const E = G.enemies, V3 = H.THREE.Vector3; let foeN = 0;
function range() {
  const w = G.world, at = P.pos.clone(); W.traceShot = real.trace; W.fireProjectile = real.proj; if (G.Arrival) G.Arrival.safe = () => false;
  w.los = () => true; w.boxFree = () => true; w.raycast = () => null; w.interactables = []; w.exits = []; w.query = () => []; P.yaw = 0; P.pitch = 0;
  E.list.length = 0; const foe = () => { const e = E.spawn(G.ENEMY_BY_ID.skeleton_normal, 1, new V3(at.x, at.y, at.z - 8), {}); e.centerRef = e.pos; e.centerPos = () => e.pos.clone().setY(e.pos.y + 1); e.radius = 0.5; e.height = 1.8; e.burrowed = e.untargetable = e.unseen = false; e.shield = 0; e.pos.set(at.x, at.y, at.z - 8); if (!E.list.includes(e)) E.list.push(e); foeN++; return e; };
  E.raycastAll = (o, d, m, ex) => E.list.filter((x) => x.alive && !(ex && ex.has(x))).map((x) => ({ e: x, t: 7.5, part: 'body' })); E.raycast = () => { const e = E.list.find((x) => x.alive); return e ? { e, t: 7.5, part: 'body' } : null; };
  E.inRadius = (p, r) => E.list.filter((x) => x.alive && x.pos.distanceTo(p) < r + 0.5); return foe;
}
// a side firing for some seconds: what it did to the foe, and what its gun came to
function bout(list, side, sec, o) {
  const foe = range(); hands(list, o.one); for (const b of o.boons || []) P.addBuff(b); P.recalc(); W.dirty = true; P.hp = P.stats.maxHp; const g = side === 'L' ? D.left() : P.weapon, other = side === 'L' ? P.weapon : D.left();
  for (const w of [g, other]) if (w) w.mag = W.stats(w).mag; const om = other ? other.mag : 0;
  let e = foe(), dealt = 0, kills = 0, calls = 0; e.maxHp = o.wear ? 3e4 : 1e9; e.hp = o.kill ? 400 : e.maxHp; const d0 = C.damageEnemy; let deep = 0; C.damageEnemy = function (x) { const h = x.hp, top = !deep; deep++; try { if (top) calls++; return d0.apply(this, arguments); } finally { deep--; if (top) dealt += Math.max(0, h - Math.max(0, x.hp)); } };
  ev = { R: [], L: [] }; seed(777);
  try { for (let i = Math.round(sec * 60); i-- > 0;) { frame(1 / 60, o.both || side !== 'L', o.both || side === 'L'); C.update(1 / 60); if (!e.alive) { kills++; E.list.length = 0; e = foe(); e.maxHp = 1e9; e.hp = 400; } } } finally { C.damageEnemy = d0; }
  const r = { dealt, calls, kills, mag: g.mag, om: other ? other.mag - om : 0 }; for (const b of [...P.buffs.keys()]) P.buffs.delete(b); P.recalc(); return r;
}
// every gun with its own trait, every shot real: the left hand does what the right does; the other gun keeps its rounds
S.T1 = (part) => {
  const [a, n] = (part || '0/1').split('/').map(Number), bad = [], none = new Set(); let N = 0; ids.forEach((id, i) => { if (i % n !== a) return; N++;
    for (const kill of [0, 1]) { let r, l; try { r = bout([id, 's_wasp'], 'R', 5, { kill }); l = bout(['s_wasp', id], 'L', 5, { kill }); } catch (e) { bad.push(id + ' threw ' + e.stack.split('\n').slice(0, 4).join(' ')); continue; }
      if (!r.calls && !l.calls) { none.add(id); continue; } // (a round that flies in an arc: not where this stand-in of a foe is. In the page: tests/dual_test.js)
      const q = l.dealt / r.dealt; if (!(Math.abs(q - 1) < (kill ? 0.3 : id === 'y_hive' ? 0.25 : 0.12))) bad.push(`${id}${kill ? ' (kills)' : ''} damage L/R ${q.toFixed(3)} (${Math.round(r.dealt)} ${r.calls} / ${Math.round(l.dealt)} ${l.calls})`); if (r.om || l.om) bad.push(`${id} the other gun's rounds R ${r.om} L ${l.om}`); } });
  check(!bad.length, `T1 ${N} guns on a foe: the left hand does as the right (damage, traits), the other gun keeps its rounds` + (none.size ? ' (not measured: ' + [...none] + ')' : ''), '\n  ' + bad.slice(0, 40).join('\n  ') + `\n  (${bad.length})`);
};
// wear: of two alike, the one that did the blow (a round that flies, a fire it lit: as well)
S.D3 = () => {
  const bad = []; let n = 0; for (const id of ids) for (const side of ['R', 'L']) { const run = GM.run, l0 = run.lobby, b0 = GM.bout; run.lobby = false; GM.bout = null; let r; try { r = wearBout(id, side); } catch (e) { bad.push(id + ' ' + e.stack.split('\n').slice(0, 3).join(' ')); } run.lobby = l0; GM.bout = b0; if (!r || !(r.dealt > 0)) continue; n++;
    const [mine, other] = side === 'R' ? r.d : r.d.slice().reverse(); if (!(mine < 1) || other < 1) bad.push(`${id} fired by ${side}: right ${r.d[0].toFixed(6)} left ${r.d[1].toFixed(6)}`); }
  check(!bad.length, `D3 ${n} bouts with two alike: the one that fired wears, the other does not`, '\n  ' + bad.slice(0, 40).join('\n  ') + `\n  (${bad.length})`);
};
function wearBout(id, side) { W.bees.length = 0; C.clear(); const r = bout([id, id], side, 3, { kill: 0, wear: 1 }); r.d = P.weapons.map((w) => W.durOf(w)); return r; }
// every boon with the class's own gun
S.T2 = (part) => {
  const [a, n] = (part || '0/1').split('/').map(Number), bad = [], L = G.BUFFS.filter((b) => b.cat !== 'relic'); let N = 0, moved = 0; const base = bout(['s_wasp', 's_wasp'], 'R', 4, {}), baseK = bout(['s_wasp', 's_wasp'], 'R', 4, { kill: 1 });
  L.forEach((b, i) => { if (i % n !== a) return; N++; for (const kill of [0, 1]) { let r, l, t; const o = { kill, boons: [b.id] }; try { r = bout(['s_wasp', 's_wasp'], 'R', 4, o); l = bout(['s_wasp', 's_wasp'], 'L', 4, o); t = bout(['s_wasp', 's_wasp'], 'R', 4, Object.assign({ both: 1 }, o)); } catch (e) { bad.push(b.id + ' threw ' + e.stack.split('\n').slice(0, 4).join(' ')); continue; }
    const q = l.dealt / r.dealt, two = t.dealt / (r.dealt + l.dealt), B = kill ? baseK : base; if (Math.abs(r.dealt / B.dealt - 1) > 0.02) moved++;
    if (!(Math.abs(q - 1) < (kill ? 0.3 : 0.12))) bad.push(`${b.id} ${b.name}${kill ? ' (kills)' : ''} L/R ${q.toFixed(3)} (alone ${(r.dealt / B.dealt).toFixed(3)})`); else if (two > 1.35 || two < 0.7) bad.push(`${b.id} ${b.name}${kill ? ' (kills)' : ''} both / (R + L) ${two.toFixed(3)} (alone ${(r.dealt / B.dealt).toFixed(3)})`); } });
  check(!bad.length, `T2 ${N} boons (${moved} of their bouts changed the damage): the left hand gets what the right does, the two together about the sum`, '\n  ' + bad.slice(0, 60).join('\n  ') + `\n  (${bad.length})`);
};

for (const a of want) { const [n, part] = a.split(':'); const t = Date.now(); if (!S[n]) { console.log('no part ' + n); fails++; continue; } try { S[n](part); } catch (e) { check(false, n + ' threw', e.stack); } console.log(`     (${n} ${((Date.now() - t) / 1000).toFixed(1)} s)`); }
console.log(`${oks} ok, ${fails} failed`); process.exit(fails ? 1 : 0);
