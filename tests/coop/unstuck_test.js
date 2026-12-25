'use strict';
// The net under a run that stands still (js/unstuck.js), in the game itself, alone and with two: a run played on from area 19 to its end
// (tests/coop/fullrun.js) while one thing after another is broken on purpose, as a fault would break it. Each time it has to go on by the
// net and by nothing else, once, for everyone, and say so in the measuring report.
//   a foe under the ground where nobody can get at it; the guest's boon screen that never comes; the word of who stands in a gate (or
//   before the hall's door) lost on the way to the host; the guardian's fall that nothing hears of; the rift that does not open
// (each clock by itself, and all it must let be: tests/unstuck_check.js. That it is never at work in a run nothing is wrong with: every
// other run of fullrun.js fails if it is.)
//   COOP_PORT=n node tests/coop/unstuck_test.js [1|2]       (alone, or the two only; some eight minutes)
const { run } = require('./fullrun');
// (it is held there by its own workings, not put back after them: the game would have it on its floor again in between, and that is what a guest was told)
const BURY = `(() => { const g = G.game, w = G.world, L = G.enemies.list.filter((e) => e.alive && !e.boss && !e.ally && !e.ignoreCount && !e.flyer && e.def.plan !== 'worm'); if (!L.length) return 0; const e = L[0], x = e.pos.x, z = e.pos.z, y = w.floorBelow(x, e.pos.y + 1, z) - 3.4;
  window.__buried = e; const up = e.update; e.update = function (dt) { if (!this.alive || this.dying || G.world !== w) return up.call(this, dt); this.pos.set(x, y, z); if (this.vel) this.vel.set(0, 0, 0); this.model.group.position.copy(this.pos); this.model.group.updateMatrixWorld(true); this.updateHits(); }; e.pos.set(x, y, z);
  { let hp = e.hp; window.__why = []; Object.defineProperty(e, 'hp', { configurable: true, get: () => hp, set: (v) => { if (v < hp) window.__why.push(Math.round(hp) + '>' + Math.round(v) + ' at ' + [e.pos.x, e.pos.y, e.pos.z].map((q) => q.toFixed(1)) + ' ' + String(new Error().stack).split('\\n').slice(2, 9).map((q) => q.trim().replace(/^at |https?:\\/\\/[^/]+\\//g, '')).join(' < ')); hp = v; } }); }
  return JSON.stringify([x, z]); })()`;
const NOTES = "(() => { if (!window.__notes) { window.__notes = []; const n = G.Perf.note; G.Perf.note = function (s) { window.__notes.push(String(s)); return n.apply(this, arguments); }; } return 1; })()";
// (areas cleared, by the game's own word: once each)
const CLEARS = "(() => { if (!window.__cl) { window.__cl = []; let v = G.game.areaCleared; Object.defineProperty(G.game, 'areaCleared', { configurable: true, get: () => v, set: (x) => { if (x && !v && G.game.stage !== 'lobby') window.__cl.push(G.game.area); v = x; } }); } return 1; })()";
// (the first call swallowed, and only that one: a guardian's own workings may put this back in its place after, js/bossabyss.js)
const once = (o, f) => `(() => { const o = ${o}, f = o.${f}; let n = 0; const g = function () { if (n++) return f.apply(this, arguments); window.__lost = (window.__lost || []).concat('${f}'); if (o.${f} === g) o.${f} = f; }; o.${f} = g; return 1; })()`;
const legs = (n) => {
  const done = async (c, i, re, what) => { const L = JSON.parse(await c.pages[i].eval('JSON.stringify(G.Unstuck.done.concat(["|"], window.__notes || []))')), k = L.indexOf('|'), a = L.slice(0, k).filter((x) => re.test(x)).length, b = L.slice(k + 1).filter((x) => /^unstuck: /.test(x) && re.test(x)).length; if (a !== 1 || b !== 1) c.fail(`${what}: at work ${a} time(s), ${b} line(s) in the report (${L.join(' / ').slice(0, 400)})`); else c.log(`     ok   ${what}: by the net, once, told in the report`); };
  const on = [
    { name: 'a foe under the ground' + (n > 1 ? ', the boon screen of the guest lost, the word of the gates lost' : ''), when: (a) => a.area === 19 && !a.cl && a.foes > 0, do: async (c) => {
      for (const p of c.pages) { await p.eval(NOTES); await p.eval(CLEARS); }
      // (a guest draws it on the floor over its head and could hit it there: kept from every one of them)
      const at = await c.pages[0].eval(BURY); if (!at) c.fail('no foe to bury'); else for (let i = 0; i < n; i++) await c.opt(i, { skipAt: JSON.parse(at) });
      if (n > 1) { await c.pages[1].eval(once('G.game', 'giveReward')); await c.pages[0].eval('window.__at0 = G.Coop.handlers.at; G.Coop.handlers.at = () => {}; 1'); } else await c.pages[0].eval(once('G.game', 'giveReward'));
    } },
    { name: 'the area cleared all the same', when: (a, s) => a.area === 19 && s.every((q) => q.cl), do: async (c) => {
      await done(c, 0, /nobody could get at/, 'the foe under the ground');
      if (!/nobody could get at/.test(await c.pages[0].eval('G.Unstuck.done.join()'))) c.log('     who took it: ' + (await c.pages[0].eval('JSON.stringify(window.__why.slice(0, 3).concat(window.__why.slice(-1)))')).slice(0, 2600));
    } },
    { name: 'the next area', when: (a, s) => s.every((q) => q.area === 20), do: async (c) => {
      const i = n - 1; await done(c, i, /boon owed/, 'the boon screen that never came'); if (n > 1) await done(c, 0, /in the open gate.*area 19/, 'the word of the gate lost');
    } },
    { name: 'the last field', when: (a, s) => s.every((q) => q.area === 21), do: async (c) => { if (n > 1) await done(c, 0, /in the open gate.*area 20/, 'the word of the next gate lost'); await c.pages[0].eval(once('G.game', 'onBossDefeated')); await c.pages[0].eval(once('G.Rift', 'open')); } },
    { name: 'the fight', when: (a, s) => s.every((q) => q.area === 21 && q.eng), do: async (c) => { for (let i = 0; i < n; i++) await c.opt(i, { noRift: true }); if (n > 1) { await done(c, 0, /before the shut door/, 'the word at the last door lost'); await c.pages[0].eval('G.Coop.handlers.at = window.__at0; 1'); } } },
    { name: 'the rift', when: (a, s) => s.every((q) => q.area === 21 && q.cl && q.rift), do: async (c) => {
      await done(c, 0, /guardian was down/, 'the guardian\'s fall unheard'); await done(c, 0, /no rift after/, 'the rift that did not open');
      for (let i = 0; i < c.pages.length; i++) { const L = JSON.parse(await c.pages[i].eval('JSON.stringify(window.__cl)')); if (L.join() !== '19,21' && L.join() !== '19,20,21') c.fail(`page ${i}: areas cleared ${L}`); }
      for (let i = 0; i < n; i++) await c.opt(i, { noRift: false });
    } },
  ];
  return [{ name: n === 1 ? 'alone' : 'two', diff: 'extra', lv: 1, from: 19, kind: 'cursed', seed: 81273, fields: ['gate', 'halls', 'backroom'], seq: true, net: true, on, max: 14 }];
};
(async () => {
  let bad = 0; for (const n of process.argv[2] ? [+process.argv[2]] : [1, 2]) { const r = await run({ n, legs: legs(n), tag: 'unstuck' + n, still: 130, noNext: true }); bad += r.bad; }
  console.log(bad ? `\nUNSTUCK TEST: ${bad} problems` : '\nUNSTUCK TEST PASSED'); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
