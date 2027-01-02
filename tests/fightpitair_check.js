'use strict';
// 鎖の双子 (js/fboss_fightpit.js) and what they have for one who stays up in the air (js/fboss_air.js), without a browser (some seconds). Each of them,
// cut short while it is under way - by the change of form, by the end of them, by the hall being cleared:
//   nobody and nothing of theirs leaps from one place to another: who was in the air falls, what was thrown comes back to the hand; no mark stays behind;
//   and the end of the torn chain is where it strikes
// And what is thrown by hand (airK the knives, airW the weight): seven in ten of them all; it leaves from the hand that held it, no mark with it; missed, it goes on to what is
// behind and ends there; it goes with the one who threw it.
//   node tests/fightpitair_check.js
const H = require('./headless/game.js'), { G, P } = H, C = G.combat, BS = G.bosses, A = G.Air, V = G.U.V, DT = 1 / 60, ID = 'fb_fightpit';
const thrown = () => { for (const p of C.projectiles) if (p.life <= 0) p.gone = 1; return C.projectiles.filter((p) => !p.gone && /^fp/.test(p.look || '')).length; };
let bad = 0; const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) bad++; }; const er = new Set(); G.fault = (k, e) => er.add(k + ' ' + String(e && e.stack).slice(0, 300)); C.damagePlayer = (a) => a;
const w = H.area(7, 'boss', 'fightpit', 7001, {}); H.enter(w); const GM = G.game; GM.state = 'playing'; GM.bossEngaged = true; const AD = w.arenaD || w.D, at0 = (o) => o.getWorldPosition(V()), head = (o) => o.localToWorld(V(0, 0, 0.55));
// [share of health, who falls, how high the player is, which, its stage 0 wind-up 1 blow 2 back, how far into it, what cuts it]
for (const [fr, fall, up, key, ph, k, how] of [[1, 0, 8, 'airB', 0, 0.8, 'form'], [1, 1, 8, 'airB', 1, 0.9, 'form'], [1, 0, 8, 'airB', 1, 0.9, 'form'], [1, 0, 8, 'airB', 2, 0.2, 'end'], [1, 0, 8, 'airB', 1, 0.9, 'end'], [1, 0, 8, 'airB', 1, 0.5, 'clear'], [1, 0, 18, 'airH', 1, 0.8, 'form'], [1, 1, 18, 'airH', 1, 0.8, 'end'], [0.45, 0, 18, 'airT', 1, 0.8, 'form'], [0.45, 1, 8, 'airS', 1, 0.8, 'form'], [0.45, 0, 8, 'airS', 1, 0.8, 'end'], [1, 0, 8, 'airK', 0, 0.9, 'form'], [1, 0, 8, 'airK', 1, 0.5, 'end'], [0.45, 1, 8, 'airW', 0, 0.9, 'form'], [0.45, 1, 8, 'airW', 1, 0.5, 'end'], [1, 0, 8, 'airK', 1, 0.5, 'clear']]) {
  BS.clear(); G.enemies.list.length = 0; C.projectiles.length = 0; A.reset(); BS.startArea(7, w); const b = BS.active; b.state = 'fight'; b.cd = 1; b.fallWho = fall; const byHand = key === 'airK' || key === 'airW'; b.airN = { K: byHand ? 0 : 99, o: byHand ? 99 : 0 };
  let pv = null, body = 0, arm = 0, cut = 0, after = 0, left = -1, off = 0; const now = () => { const a = b.act; return a && a.k === key && a.ph === ph && (A.clock() - a.ts) / (ph === 0 ? a.W : ph === 1 ? a.T : 0.35) >= k; };
  for (let i = 0; i < 2400 && after < 140; i++) {
    if (!cut) { b.hp = b.maxHp * fr; P.pos.set(b.pos.x + 1, up, b.pos.z + (b.pos.z < AD / 2 ? 8 : -8)); } else P.pos.set(b.pos.x + 1, 0, b.pos.z + (b.pos.z < AD / 2 ? 12 : -12));
    GM.time += DT; H.ctx.NOW += DT * 1000; P.vel.set(0, 0, 0); P.grounded = !!cut; P.hp = P.stats.maxHp; P.st = {}; P.invulnT = 0; P.dead = false;
    try { G.enemies.update(DT); BS.update(DT); C.update(DT); G.vfx.update(DT); } catch (e) { er.add(e.stack.slice(0, 300)); }
    { const a = b.act; if (a && a.k === 'airS' && a.ph === 1 && a.pp) off = Math.max(off, b.ch.p[b.sv.i ? 0 : 15].distanceTo(a.pp)); }
    const q = [at0(b.J.B[0].hips), at0(b.J.B[1].hips), head(b.J.B[0].wr), head(b.J.B[1].wl)];
    if (cut) { after++; body = Math.max(body, q[0].distanceTo(pv[0]), q[1].distanceTo(pv[1])); arm = Math.max(arm, q[2].distanceTo(pv[2]), q[3].distanceTo(pv[3])); left = A.marks().length; }
    else if (now()) { cut = 1; if (how === 'clear') { BS.clear(); for (let j = 0; j < 15; j++) G.vfx.update(DT); left = A.marks().length; break; } if (how === 'end') b.kill(); else b.hp = b.maxHp * (fr === 1 ? 0.49 : 0.24); }
    pv = q;
  }
  check(cut && body < 0.6 && arm < 1.8 && left === 0 && off < 0.4 && b.W.every((x) => x.y < 0.1 && !x.flung) && (how === 'form' || !thrown()) && (how === 'clear' || !b.J.B[1].kn.visible && !b.J.B[0].wt.visible), `${key} stage ${ph}, cut by the ${how}: ${cut ? '' : 'never begun; '}a body moved ${body.toFixed(2)} m in a frame at the most, a weapon ${arm.toFixed(2)}, ${left} marks left` + (key === 'airS' ? `, the chain's end ${off.toFixed(2)} m off` : ''));
}
// ---- what is thrown by hand
for (const [fr, fall, key, n, HD] of [[1, 0, 'airK', 3, 9], [0.45, 0, 'airK', 3, 9], [0.45, 1, 'airW', 1, 9]]) {
  BS.clear(); C.projectiles.length = 0; A.reset(); BS.startArea(7, w); const b = BS.active; b.state = 'fight'; b.cd = 1; b.fallWho = fall; let all = 0, hand = 0, off = 0, marks = 0, throws = 0, far = 1e9, early = 0, last = null, showed = 0; const seen = new Map(), cnt = { K: 0, o: 0 };
  for (let i = 0; i < 60 * 70; i++) {
    b.hp = b.maxHp * fr; const c = b.pos, a0 = b.act; if (!a0) P.pos.set(c.x + 1, 8, c.z + (c.z < AD / 2 ? HD : -HD)); if (a0 && a0.ph >= 1 && a0.sp.plain) P.pos.y = 14; else P.pos.y = 8;   // (up and out of its way as it is let go)
    GM.time += DT; H.ctx.NOW += DT * 1000; P.vel.set(0, 0, 0); P.grounded = false; P.hp = P.stats.maxHp; P.st = {}; P.invulnT = 0; P.dead = false; const held = at0(key === 'airK' ? b.J.B[1].kn : b.J.B[0].wt);
    try { G.enemies.update(DT); BS.update(DT); } catch (e) { er.add(e.stack.slice(0, 300)); }
    const a = b.act; if (a && a.airB && a.ph === 1 && last !== a.ts) { last = a.ts; cnt[a.sp.plain ? 'K' : 'o']++; } if (a && a.k === key && a.ph === 0) { if (A.marks().length && !cnt.o) marks++; if ((key === 'airK' ? b.J.B[1].kn : b.J.B[0].wt).visible) showed++; }
    for (const p of C.projectiles) if (/^fp/.test(p.look || '') && !seen.has(p) && a && a.k === key) { seen.set(p, { p, at: a.at.clone(), from: p.pos.clone(), end: p.pos.clone(), wall: 0 }); hand = Math.max(hand, p.pos.distanceTo(held)); all++; }
    try { C.update(DT); G.vfx.update(DT); } catch (e) { er.add(e.stack.slice(0, 300)); }
    for (const q of seen.values()) if (C.projectiles.includes(q.p)) q.end.copy(q.p.pos), q.stuck = q.p.stuck;
  }
  for (const q of seen.values()) { if (C.projectiles.includes(q.p) && !q.stuck) continue; const on = q.end.distanceTo(q.from) - q.at.distanceTo(q.from); far = Math.min(far, on); const d = w.raycast(q.end, q.p.vel.clone().normalize(), 1.6); if (!q.stuck && !d && q.end.y > 1.6) early++; }
  const share = cnt.K / (cnt.K + cnt.o); check(all >= n * 6 && hand < 1.1 && !marks && showed > 20 && far > 2 && !early && share > 0.6 && share < 0.8, `${key}${fr < 1 ? ', one alone' : ''}: ${all} thrown, ${hand.toFixed(2)} m from the hand at the most as they leave, ${marks} marks; missed, ${far.toFixed(1)} m past at the least, ${early} gone in the open air; ${cnt.K} by hand to ${cnt.o} of the others`);
}
check(!er.size, 'no error ' + [...er].join(' '));
console.log(bad ? bad + ' FAILED' : 'all fine'); process.exit(bad ? 1 : 0);
