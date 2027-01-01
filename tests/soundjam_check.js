'use strict';
// A fight's worth of sound, and everything that can hold the sound up, with no page and nothing heard (tests/headless/sound.js): js/audio.js must
// never make a silence of its own, and what it holds back must be back at once.
//  - the PC leaves a few tenths of a second of sound out, again and again: nothing is put to sleep, every shot after it is heard;
//  - the audio thread falls behind for a second: it is caught up with in a moment, and half a second after it all is let in as before;
//  - however much is asked for, your own shots, the blows you take and the warnings are never turned away;
//  - what is over is taken off the ways out; the way out gone dead, or something that is no number in it, is mended within a second, and told.
//   node tests/soundjam_check.js     (some 20 s; AUDIO=<another audio.js>)
const path = require('path'), { lab } = require('./headless/sound.js'), ROOT = path.resolve(__dirname, '..');
let bad = 0; const check = (ok, t) => { console.log((ok ? 'ok   ' : 'FAIL ') + t); if (!ok) bad++; };
let seed = 5; Math.random = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
const at = () => ({ x: Math.random() * 24 - 12, y: 1, z: Math.random() * 24 - 12 });
// the fight: a rifle at 10.5 a second and its strikes, eight foes, a blast now and then; k: how much of it
const fight = (L, k) => {
  const A = L.A, S = { own: 0, lost: 0, cues: 0, cuesLost: 0 }, q = [[10.5 * Math.min(k, 3.5), () => { const m = L.made; A.gun('rifle', { id: 'a_ranger', rar: 'common', auto: true }); S.own++; if (L.made === m || !L.out) S.lost++; A.impact(at(), 'stone'); if (Math.random() < 0.5) { A.hitFlesh(at(), false, false); A.hitConfirm(false); } }],
    [4 * k, () => A.monster(at(), ['growl', 'roar', 'snarl'][Math.floor(Math.random() * 3)], 1, 0.8)], [1.2 * k, () => A.explosion(at(), 0.8)], [0.8 * k, () => A.chain(0.5, 0.6)], [0.5 * k, () => A.stoneGrind(at(), 0.8)], [0.8 * k, () => A.fire(at(), true)], [0.4 * k, () => A.shieldBreak(at())],
    [2, () => { for (const f of [() => A.attackWind(at(), true), () => A.hurt(18), () => A.notice('come')]) { const m = L.made; f(); S.cues++; if (L.made === m) S.cuesLost++; } }]].map(([r, f]) => ({ gap: 1000 / r, next: L.now + Math.random() * 1000 / r, f }));
  S.each = (now) => { for (const x of q) if (now >= x.next) { x.next = Math.max(now, x.next + x.gap); x.f(); } }; return S;
};
(async () => {
  const o = { audio: process.env.AUDIO && path.resolve(process.env.AUDIO) }, L = await lab(ROOT, o), A = L.A, late = () => Object.assign({}, A.late);
  // ---- as it is played
  let F = fight(L, 1); L.fresh(); let r0 = A.vstat.refused; await L.run(6000, F.each); const usual = L.cost;
  check(!L.silent && !F.lost && A.vstat.refused - r0 < 6 && A.late.room === 1200, `a plain fight: nothing held back (${F.own} shots, ${A.vstat.refused - r0} turned away, the thread's work ${usual.toFixed(0)})`);
  // ---- the card leaves something out for good
  for (const [slip, ms] of [[0.6, 2500], [0.35, 4000], [1, 700]]) {
    L.fresh(); F = fight(L, 1); await L.run(3000, F.each); L.slip = slip; await L.run(ms, F.each); L.slip = 0; const own = slip * ms / 1000; F = fight(L, 1); let back = -1, t0 = L.now; await L.run(6000, (n) => { F.each(n); if (back < 0 && A.late.room >= 1150) back = n - t0; });
    check(!L.flushes && L.silent - own < 0.15 && F.lost < 2, `the card leaves out ${(slip * ms / 1000).toFixed(1)} s over ${ms / 1000} s: ${(L.silent - own).toFixed(2)} s more of silence by our own doing, ${F.lost}/${F.own} shots unheard after it, put to sleep ${L.flushes} times`);
    check(back >= 0 && back <= 1100, `... all let in again ${back < 0 ? 'never' : (back / 1000).toFixed(2) + ' s'} after it`);
  }
  // ---- the thread falls behind
  for (const [share, ms, page] of [[0.6, 1000, 0], [0.4, 600, 0], [0.5, 1200, 800]]) {
    await L.run(16000); L.fresh(); F = fight(L, 1); await L.run(3000, F.each); L.cap = usual * share; if (page) { L.frozen = true; await L.run(page); L.frozen = false; } await L.run(ms - page, F.each); L.cap = usual * 3; const in0 = L.silent; let back = -1; const t0 = L.now; await L.run(5000, (n) => { F.each(n); if (back < 0 && A.late.room >= 1150 && L.out) back = n - t0; }); L.cap = 0;
    check(!L.flushes && L.silent - in0 < 0.5 && L.most < ms / 1000 + 0.35, `the thread can do ${share * 100}% of it for ${ms / 1000} s${page ? ', the page stands still for ' + page / 1000 + ' s' : ''}: silent ${in0.toFixed(2)} s then and ${(L.silent - in0).toFixed(2)} s after`);
    check(back >= 0 && back <= 1100, `... all let in again ${back < 0 ? 'never' : (back / 1000).toFixed(2) + ' s'} after it`);
  }
  // ---- far too much
  await L.run(16000); F = fight(L, 6); L.fresh(); await L.run(8000, F.each); check(!F.lost && !F.cuesLost, `six fights at once: every shot of yours (${F.own}) and every cue (${F.cues}) is heard; lost ${F.lost} and ${F.cuesLost}`);
  await L.run(16000); L.cap = usual * 1.2; F = fight(L, 3); L.fresh(); await L.run(12000, F.each); L.cap = 0;
  check(!F.cuesLost && L.most < 0.6 && !L.flushes, `more than the PC can do, for 12 s on end: the longest silence ${L.most.toFixed(2)} s (${L.silent.toFixed(1)} s in all, ${F.lost}/${F.own} shots)`);
  // ---- what is over
  await L.run(22000); check(L.parts < 90, `20 s after the last of it ${L.parts} parts hang on the ways out`);
  // ---- the way out gone bad
  const told = () => A.report().filter((l) => /秒前/.test(l)).join(' | ');
  { const b = A.late.built; L.deadOf = L.built; L.dead = true; F = fight(L, 1); const t0 = L.now; let t = -1; await L.run(4000, (n) => { F.each(n); if (t < 0 && A.late.built > b) t = n - t0; }); L.dead = false; check(t > 0 && t < 1000 && /撃っているのに無音/.test(told()), `you shoot and nothing comes out: built anew after ${t} ms, and told`); }
  { await L.run(4000); const b = A.late.built; L.nanOf = L.built; L.nan = L.ctx; const t0 = L.now; let t = -1; await L.run(2000, (n) => { if (t < 0 && A.late.built > b) t = n - t0; }); L.nan = null; check(t > 0 && t < 300 && /数でない値/.test(told()), `something that is no number: built anew after ${t} ms, and told`); }
  { await L.run(4000); const m = A.late.mute; L.stop = true; await L.run(2500); const s = A.late.mute - m; L.stop = false; await L.run(3000); check(s === 1 && L.ctx.state === 'running', 'a clock that stands still is put to sleep and woken'); }
  check(!L.errs.length, 'nothing threw ' + L.errs.slice(0, 2).join(' | ')); void late;
  console.log(bad ? `SOUNDJAM CHECK FAILED (${bad})` : 'SOUNDJAM CHECK PASSED'); process.exit(bad ? 1 : 0);
})().catch((e) => { console.log('FAIL ' + e.stack); process.exit(1); });
