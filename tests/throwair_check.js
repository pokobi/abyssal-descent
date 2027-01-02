'use strict';
// 代役 (js/fboss_glitch.js) and 現場監督 (js/fboss_highrise.js): what they throw at one who stays up in the air (js/fboss_air.js, the ways named K, M and G),
// without a browser (some ten seconds). Of each way: it is held in the hand as it is drawn back, leaves from there, no mark with it; missed, it goes on past
// where it was aimed to what is behind, and ends there; nothing stays in the hand, or in the air, once it is broken off or the hall is cleared. Of them
// all: seven in ten are thrown.
//   node tests/throwair_check.js [fb_id ...]
const H = require('./headless/game.js'), { G, P } = H, C = G.combat, BS = G.bosses, A = G.Air, V = G.U.V, DT = 1 / 60;
{ const q = H.THREE.Vector3.prototype; if (!q.clampLength) q.clampLength = function (a, b) { const l = this.length() || 1; return this.multiplyScalar(Math.max(a, Math.min(b, l)) / l); }; }
const LOOK = /^(glump|hjunk|hbeam)/, want = process.argv.slice(2);
let bad = 0; const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) bad++; }; const er = new Set(); G.fault = (k, e) => er.add(k + ' ' + String(e && e.stack).slice(0, 300)); C.damagePlayer = (a) => a;
const flying = () => C.projectiles.filter((p) => p.life > 0 && LOOK.test(p.kind || '')).length;
// what it holds: where, or nothing
const held = (b) => { const c = b.junk.find((q) => q.mode === 'hand'); return c ? c.p.clone() : b.hold ? b.jawW(V()) : null; };
const ready = { fb_glitch: (b, way) => { if (way === 'M') { b.on.R = 'mo'; } }, fb_highrise: (b, way) => { if (way === 'G') { b.armP.hp = 0; } } };
for (const [id, field, ways] of [['fb_glitch', 'glitch', ['K', 'M']], ['fb_highrise', 'highrise', ['K', 'G']]]) {
  if ((want.length && !want.includes(id)) || !BS.CLS[id]) continue;
  const w = H.area(7, 'boss', field, 7001, {}); H.enter(w); const GM = G.game; GM.state = 'playing'; GM.bossEngaged = true; const AD = w.arenaD || w.D;
  const start = (way) => { BS.clear(); G.enemies.list.length = 0; C.projectiles.length = 0; A.reset(); BS.startArea(7, w); const b = BS.active; b.state = 'fight'; b.cd = 1; if (way) ready[id](b, way); return b; };
  const step = (b, up, far) => { b.hp = b.maxHp; GM.time += DT; H.ctx.NOW += DT * 1000; const c = b.pos; if (!b.act) P.pos.set(c.x + 1, up, c.z + (c.z < AD / 2 ? far : -far)); else P.pos.y = b.act.ph >= 1 && b.act.sp.plain ? up + 6 : up; if (!b.act && flying()) P.pos.y = up + 6; P.vel.set(0, 0, 0); P.grounded = false; P.hp = P.stats.maxHp; P.st = {}; P.invulnT = 0; P.dead = false;
    try { G.enemies.update(DT); BS.update(DT); } catch (e) { er.add(e.stack.slice(0, 400)); } };
  const rest = () => { try { C.update(DT); G.vfx.update(DT); } catch (e) { er.add(e.stack.slice(0, 400)); } };
  for (const way of ways) {
    const b = start(way), key = 'air' + way, seen = new Map(); let hand = 0, marks = 0, inH = 0, n = 0;
    for (let i = 0; i < 60 * 60 && n < 8; i++) {
      const h0 = held(b); step(b, 9, 10); const a = b.act; if (a && a.k === key && a.ph === 0) { if (A.marks().length) marks++; if (held(b)) inH++; }
      for (const p of C.projectiles) if (LOOK.test(p.kind || '') && !seen.has(p) && a && a.k === key) { n++; seen.set(p, { p, at: a.at.clone(), from: p.pos.clone(), end: p.pos.clone() }); if (way !== 'M') hand = Math.max(hand, h0 ? p.pos.distanceTo(h0) : 99); }
      rest(); for (const q of seen.values()) if (C.projectiles.includes(q.p)) q.end.copy(q.p.pos);
    }
    P.pos.y = 15; for (let i = 0; i < 240; i++) { rest(); for (const q of seen.values()) if (C.projectiles.includes(q.p)) q.end.copy(q.p.pos); }
    let on = 1e9, early = 0; for (const q of seen.values()) { on = Math.min(on, q.end.distanceTo(q.from) - q.at.distanceTo(q.from)); if (!w.raycast(q.end, q.p.vel.clone().normalize(), 2.4) && !w.raycast(q.end, V(0, -1, 0), 2)) early++; }
    check(n >= 4 && hand < 1.6 && !marks && (way === 'M' || inH > 20) && on > 1.5 && !early, `${id} ${way}: ${n} thrown, ${hand.toFixed(2)} m from the hand at the most, ${marks} marks, held ${inH} frames, ${on.toFixed(1)} m past its aim at the least, ${early} ended in nothing`);
    // broken off while it is held: by the change of form, its end, the hall cleared
    for (const how of ['form', 'end', 'clear']) {
      const c = start(way); let cut = 0; for (let i = 0; i < 60 * 30 && !cut; i++) { step(c, 9, 10); rest(); const a = c.act; if (a && a.k === key && a.ph === 0 && (way === 'M' || held(c))) cut = 1; }
      if (how === 'form') c.beginShift ? c.beginShift(2) : c.endAct(true); else if (how === 'end') c.kill(); else BS.clear();
      const left = c.junk.filter((q) => q.mode === 'hand').length + flying(); check(cut && !left && !A.marks().length, `${id} ${way}, broken off by the ${how}: ${cut ? '' : 'never begun; '}${left} left`);
    }
  }
  const b = start(), cnt = { K: 0, o: 0 }; let last = null; for (let i = 0; i < 60 * 110; i++) { step(b, 8, 6); rest(); const a = b.act; if (a && a.airB && a.ph === 1 && last !== a.ts) { last = a.ts; cnt[a.sp.plain ? 'K' : 'o']++; } }
  const s = cnt.K / (cnt.K + cnt.o); check(cnt.K + cnt.o >= 12 && s > 0.6 && s < 0.82, `${id}: ${cnt.K} thrown, ${cnt.o} otherwise`);
}
check(!er.size, 'no error ' + [...er].join(' ')); console.log(bad ? bad + ' FAILED' : 'all fine'); process.exit(bad ? 1 : 0);
