'use strict';
// What the guardians of the whirlwind and of the neon streets throw by hand at one who stays up in the air (js/fboss_air.js), and the strong foes of
// those fields (js/foemoves_air.js, js/skyhunt.js), without a browser (a minute).
//   it leaves from the hand that held it, and no mark is drawn for it; missed, it goes on to whatever is behind and ends there; never the same one three times running;
//   cut short, nothing stays in the hand, and it goes with the one who threw it; each of the foes finds its throw and strikes one who hangs there
//   node tests/fieldair_check.js [twister neon]
const H = require('./headless/game.js'), { G, P } = H, C = G.combat, BS = G.bosses, E = G.enemies, A = G.Air, V = G.U.V, DT = 1 / 60;
const OF = {
  twister: { way: (b) => b.junk.filter((c) => c.mode === 'toss').concat(b.shards.filter((h) => h.toss)), held: (b) => b.junk.filter((c) => c.mode === 'held' && !c.home).length + b.shards.filter((h) => h.held).length, hand: (b, a) => b.handEnd(a.kd === 'R' ? 1 : 0), foes: ['ff_windrider', 'ff_scrapdoll'] },
  neon: { way: (b) => [b.sg, ...b.lids].filter((o) => o.mode === 'up'), held: (b) => (b.sg.mode === 'hand' ? 1 : 0) + (b.lid.mode === 'hand' ? 1 : 0), hand: (b) => b.palm(), foes: ['ff_drone', 'ff_bouncer'] },
};
let bad = 0, hits = 0; const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) bad++; }, er = new Set(); G.fault = (k, e) => er.add(k + ' ' + String(e && e.stack).slice(0, 300)); C.damagePlayer = (a) => { if (a > 0) hits++; return a; };
const GM = G.game, tick = (fn) => { GM.time += DT; H.ctx.NOW += DT * 1000; P.vel.set(0, 0, 0); P.grounded = false; P.hp = P.stats.maxHp; P.st = {}; P.invulnT = 0; P.dead = false; P.dragT = 0; try { E.update(DT); BS.update(DT); C.update(DT); G.vfx.update(DT); } catch (e) { er.add(e.stack.slice(0, 300)); } };
for (const f of process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(OF)) {
  const O = OF[f], w = H.area(7, 'boss', f, 7001, {}); H.enter(w); GM.state = 'playing'; GM.bossEngaged = true; const AD = w.arenaD || w.D;
  const start = () => { BS.clear(); E.list.length = 0; C.projectiles.length = 0; A.reset(); BS.startArea(7, w); const b = BS.active; b.state = 'fight'; b.cd = 1; return b; };
  const off = (b, y) => P.pos.set(b.pos.x + 1, y, b.pos.z + (b.pos.z < AD / 2 ? 10 : -10));
  for (const ph of [1, 0.55, 0.25]) {
    const b = start(), cnt = {}, seen = new Map(); let n = 0, hand = 0, marks = 0, row = 0, most = 0, pk = '', last = null, far = 1e9, early = 0, prev = null;
    for (let i = 0; i < 60 * 50; i++) {
      b.hp = b.maxHp * ph; const a0 = b.act; if (!a0) off(b, 8); P.pos.y = a0 && a0.airB && a0.ph >= 1 ? 15 : 8;   // (up and out of its way as it is let go)
      prev = a0 && a0.airB && a0.kd ? O.hand(b, a0) : null; tick(); E.list.length = 0; const a = b.act;
      if (a && a.airB && a.ph === 0) marks = Math.max(marks, A.marks().length);
      if (a && a.airB && a.ph === 1 && last !== a.ts) { last = a.ts; n++; cnt[a.kd] = (cnt[a.kd] || 0) + 1; row = a.kd === pk ? row + 1 : 1; pk = a.kd; most = Math.max(most, row); }
      const now = O.way(b); for (const o of now) { let q = seen.get(o); if (!q) { q = { from: o.p.clone(), at: b.act && b.act.at ? b.act.at.clone() : null }; seen.set(o, q); if (prev) hand = Math.max(hand, q.from.distanceTo(prev)); } q.v = (o.v3 || o.v).clone(); q.end = o.p.clone(); }
      for (const [o, q] of seen) if (!now.includes(o)) { seen.delete(o); if (!q.at) continue; const on = q.end.distanceTo(q.from) - q.at.distanceTo(q.from); far = Math.min(far, on); if (!w.raycast(q.end, q.v.clone().normalize(), q.v.length() * DT * 2 + 0.6) && q.end.y > 1.2 && q.end.x > 1 && q.end.x < w.W - 1 && q.end.z > 1 && q.end.z < AD - 1 && q.end.y < (w.H || 30) - 1) early++; }
    }
    check(n >= 6 && hand < 2.6 && !marks && most <= 2 && far > 0 && !early, `${f} at ${ph * 100}%: ${n} thrown ${JSON.stringify(cnt)}, ${hand.toFixed(2)} m from the hand at the most in the frame they leave, ${marks} marks, ${most} of a kind running; missed, ${far.toFixed(1)} m past at the least, ${early} gone in the open air`);
  }
  for (const how of ['act', 'kill', 'clear']) {
    let got = 0, left = 0; const b = start(); for (let i = 0; i < 2400 && !got; i++) { if (!b.act) off(b, 8); b.hp = b.maxHp; tick(); const a = b.act; if (a && a.airB && a.ph === 0 && (A.clock() - a.ts) / a.W > 0.75 && O.held(b)) got = 1; }
    if (how === 'kill') b.kill(); else if (how === 'clear') BS.clear(); else { b.endAct ? b.endAct(true) : (b.act = null); } for (let i = 0; i < 50; i++) { b.cd = 9; P.pos.y = 0; if (how === 'act') b.act = null; tick(); } left = how === 'clear' ? 0 : O.held(b); check(got && !left && !A.marks().length, `${f}, cut short by ${how}: ${got ? '' : 'never begun; '}${left} left in the hand`);
  }
  BS.clear();
  for (const id of O.foes) {
    const d = G.ENEMY_BY_ID[id]; E.list.length = 0; C.projectiles.length = 0; A.reset(); hits = 0; let n = 0, was = null, marks = 0; const X = w.W / 2, Z = AD / 2; P.pos.set(X, 8, Z + 6); const e = E.spawn(d, 1, V(X, d.flyer ? 3 : 0, Z - 3), {}); if (!E.list.includes(e)) E.list.push(e); e.awake = e.aggro = e.alerted = true;
    for (let i = 0; i < 60 * 30; i++) { e.hp = e.maxHp; P.pos.set(X, 8 + 0.4 * Math.sin(i / 20), Z + 6); tick(); const s = e.attackState; if (s && s !== was) n++; was = s; marks = Math.max(marks, A.marks().length); }
    check(n >= 3 && hits >= 2 && !marks, `${id}: ${n} blows at one 8 m up in half a minute, ${hits} strikes, ${marks} marks`);
  }
}
check(!er.size, 'no error ' + [...er].join(' ')); console.log(bad ? bad + ' FAILED' : 'all fine'); process.exit(bad ? 1 : 0);
