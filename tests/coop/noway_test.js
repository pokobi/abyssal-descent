'use strict';
// Areas that could be left without an end, alone and with two (tests/coop/fullrun.js: walked, fought and left by the gate):
//   an elite hunt with no ground for any of its foes, one of whose foes cannot be made, one of whose foes goes uncounted (the last by the net,
//   js/unstuck.js); a hunt whose targets find no ground at first, or are gone without being counted
//   with two: a trial of the shrine won where the guest has every stone that is left at its highest level - its stones stay on the stand, and
//   the area ends and is left all the same
//   with a scroll not picked up, a boon to choose or the bag open in a gate, or a boon to choose before a guardian's door: held as ever, the net at rest
//   COOP_PORT=n node tests/coop/noway_test.js [1|2] [part of a leg's name: that one, after the first]       (some six minutes)
const { run } = require('./fullrun');
const past = (n) => (a, s) => s.every((q) => q.area > n && !q.tr && !q.wm);
const HUNT = (js) => `window.__sp = window.__sp || G.Hunt.spots; window.__st = window.__st || G.bosses.start; window.__fe = window.__fe || G.Hunt.felled; G.Hunt.spots = window.__sp; G.bosses.start = window.__st; G.Hunt.felled = window.__fe; ${js}`;
const hot = (c, i, x) => c.pages[i].eval(x);
const L = (n) => {
  const legs = [
    { name: 'an elite hunt with no ground for any', pre: HUNT('G.Hunt.spots = () => []'), from: 9, kind: 'elite', until: past(9), on: [{ name: 'nobody to hunt, and it is over', when: (a, s) => a.area === 9 && s.every((q) => q.cl), do: async (c) => { const o = await hot(c, 0, 'G.game.objective.placed + "/" + G.bosses.all().length'); if (o !== '0/0') c.fail('foes after all: ' + o); } }] },
    { name: 'an elite hunt, the first of its foes not made', pre: HUNT("{ let k = 0; const f = G.bosses.start; G.bosses.start = function () { if (G.game.stage === 'elite' && !k++) throw new Error('a foe that cannot be made (the test)'); return f.apply(this, arguments); }; }"), from: 16, kind: 'elite', until: past(16), errs: /cannot be made/ },
    // (gone on with from a save, js/midsave.js, its first foe down already: an empty place in the guardians' list, over which the host's page fell every frame)
    { name: 'an elite hunt gone on with, its first foe down before', pre: HUNT("window.__hs = window.__hs || G.Hunt.setup; G.Hunt.setup = function (n) { window.__hs.call(this, n); if (n !== 17 || (G.Coop && G.Coop.role === 'guest')) return; const O = G.game.objective, x = O.save(); x[0][1] = 0; O.load(x); }"), from: 17, kind: 'elite', until: past(17), on: [
      { name: 'the rest of them there', when: (a, s) => a.area === 17 && !a.cl && a.foes > 0, do: async (c) => {
        await c.sleep(1500); const q = await hot(c, 0, "[!!G.bosses.list[0], G.bosses.list.filter(Boolean).length, G.Hunt.plan.list.length].join()"); c.log('     the list: ' + q); if (!/^false,/.test(q)) c.fail('no empty place in the list: ' + q);
        // (they run, at three times the speed here, and a page may be kept waiting for some seconds as an area begins: both are asked at once, again
        // and again for some seconds. The same ones on both from the first; in their places on both once at the least)
        if (n > 1) {
          const at = 'JSON.stringify([Math.round(performance.now()), G.bosses.list.filter(Boolean).map((b) => [b.mbI, Math.round(b.pos.x), Math.round(b.pos.z), b.alive !== false ? 1 : 0])])', far = []; let ok = false, last = null;
          for (let k = 0; k < 30 && !ok; k++) {
            const t = Date.now(), [a, g] = (await Promise.all([hot(c, 0, at), hot(c, 1, at)])).map((x) => JSON.parse(x)[1]); last = [a, g];
            if (a.length !== g.length || a.some((x, i) => x[0] !== g[i][0])) { far.push('others'); await c.sleep(200); continue; }
            const d = Math.max(0, ...a.map((x, i) => Math.hypot(x[1] - g[i][1], x[2] - g[i][2]))); far.push(Math.round(d) + ' in ' + (Date.now() - t) + ' ms'); ok = d <= 6; if (!ok) await c.sleep(200);
          }
          c.log('     on the two pages: ' + JSON.stringify(last) + ', apart by ' + far.join(', ')); if (!ok) c.fail('not the same on the guest: ' + JSON.stringify(last) + ', apart by ' + far.join(', '));
        }
      } }] },
    { name: 'an elite hunt, one of its foes gone uncounted', net: true, pre: HUNT(""), from: 18, kind: 'elite', until: past(18), on: [
      { name: 'one gone', when: (a, s) => a.area === 18 && !a.cl && a.foes > 0, do: async (c) => { await hot(c, 0, "(() => { const e = G.Hunt.plan.list.find((x) => x.b && !x.b.dead), b = e.b; b._fell = true; b.kill(); e.down = false; return 1; })()"); } },
      { name: 'over all the same', when: (a, s) => a.area === 18 && s.every((q) => q.cl), do: async (c) => { const u = await hot(c, 0, 'G.Unstuck.done.filter((x) => /elite foes were gone/.test(x)).length'); if (u !== 1) c.fail('the net at work ' + u + ' time(s)'); } }] },
    { name: 'a hunt whose targets find no ground at first', from: 10, kind: 'combat', pre: HUNT("window.__se = window.__se || G.game.spawnEnemy; { let k = 0; G.game.spawnEnemy = function (o) { if (o && o.mark && k++ < 12) return null; return window.__se.apply(this, arguments); }; } window.__wg = window.__wg || G.RNG.prototype.weighted; G.RNG.prototype.weighted = function (l) { if (Array.isArray(l) && l.includes('hunt') && l.includes('ritual')) return 'hunt'; return window.__wg.apply(this, arguments); }"), until: past(10), on: [
      { name: 'it is a hunt', when: (a) => a.area === 10 && a.kind === 'hunt', do: async () => {} }] },
    { name: 'a hunt whose target is gone uncounted', from: 11, kind: 'combat', pre: 'window.__se && (G.game.spawnEnemy = window.__se)', until: past(11), on: [
      { name: 'one gone', when: (a) => a.area === 11 && a.kind === 'hunt' && !a.cl && a.foes > 0, do: async (c) => { await c.pages[0].until('G.enemies.list.some((e) => e.alive && e.marked)', 60000); await hot(c, 0, "(() => { const e = G.enemies.list.find((q) => q.alive && q.marked); e.marked = false; e.ignoreCount = true; e.hp = 1; return 1; })()"); } }] },
  ];
  if (n > 1) legs.push({ name: 'the shrine, the guest with every stone left at its highest', from: 12, kind: 'combat', pre: 'window.__wg && (G.RNG.prototype.weighted = window.__wg); G.Shrine.planned = () => true; G.FoeSkill.planned = () => false; G.FoeSkill._resetPlan()', until: past(12), on: [
    { name: 'the trial begun by the host', when: (a) => a.area === 12 && a.foes > 0, do: async (c) => {
      if (!(await hot(c, 0, 'G.Shrine.st && G.Shrine.st.phase === "idle" ? 1 : 0'))) { c.fail('no shrine there'); return; }
      await c.pages[1].until('G.Shrine.st && G.Shrine.st.offers', 15000);
      await hot(c, 1, "(() => { const A = G.abilities, P = G.player, o = G.Shrine.st.offers; o.slice(1).forEach((id, k) => { P.skills[k + 1] = A.makeSlot(id); P.skills[k + 1].lv = A.MAXLV; }); window.__off = o.length; return 1; })()");
      for (let i = 0; i < n; i++) await c.opt(i, { hold: true });
      await hot(c, 0, 'G.Shrine.begin(0, G.Shrine.me()); 1');
      for (let i = 0; i < 160 && !/won|lost/.test(await hot(c, 0, 'G.Shrine.st.phase')); i++) { await hot(c, 0, "for (const e of [...G.enemies.list]) if (e.alive && e.ordeal && e.state !== 'spawn') G.combat.killEnemy(e, { src: 'bullet' }, 0); 1"); await c.sleep(250); }
      c.log('     the trial: ' + await hot(c, 0, 'G.Shrine.st.phase'));
    } },
    { name: 'the area ended', when: (a, s) => a.area === 12 && s.every((q) => q.cl), do: async (c) => {
      const st = JSON.parse(await hot(c, 1, "JSON.stringify((() => { const st = G.Shrine.st, P = G.player; return { ph: st.phase, as: st.as, me: G.Shrine.me(), free: st.stones.filter((s) => !s.gone && s.back && !s.hide && !s.crumble).length, max: st.offers.slice(1).every((id) => P.skills.some((k) => k && k.id === id && k.lv >= G.abilities.MAXLV)) }; })())")); c.log('     the guest: ' + JSON.stringify(st));
      if (st.ph !== 'won' || (st.as && st.as[st.me]) || !st.max || st.free < 1) c.fail('not as meant: ' + JSON.stringify(st));
      for (let i = 0; i < n; i++) await c.opt(i, { hold: false });
    } }] });
  // (one's own 秘伝の書 not picked up: the gate keeps that one back, for as long as it stands there. The net has to let it be - with two, the host's,
  // which sees the guest stand in the gate)
  legs.unshift({ name: 'kept back at the gate by a scroll not picked up', from: 8, kind: 'combat', opt: { noTome: true }, until: past(8), on: [
    { name: 'the last player leaves it lying', when: (a) => a.area === 8, do: async (c) => { for (let i = 0; i < n - 1; i++) await c.opt(i, { noTome: false }); } },
    { name: 'kept back', when: (a, s) => a.area === 8 && s.every((q) => q.cl) && /^gate/.test(s[n - 1].goal) && s[n - 1].dist < 7 && (n < 2 || a.here), do: async (c) => {
      const t0 = await hot(c, 0, 'performance.now()'); await c.pages[0].until(`G.game.area !== 8 || performance.now() > ${t0} + 20000`, 60000);
      const r = JSON.parse(await hot(c, 0, 'JSON.stringify([G.game.area, G.Unstuck.done.length, Math.round((G.Unstuck.times.gate || 0) * 10) / 10])')), h = await hot(c, n - 1, 'G.Tome.pending() + "/" + G.Tome.holds');
      c.log('     twenty seconds at the gate: ' + JSON.stringify(r) + ', its scrolls lying / times kept back: ' + h); if (r[0] !== 8 || r[1] || r[2] > 1 || !(parseInt(h, 10) > 0)) c.fail('not let be: ' + JSON.stringify(r) + ' ' + h);
      await c.opt(n - 1, { noTome: false });
    } }] });
  // (the veil of the shrine stands up to the ossuary's vault: a wave come in the meantime stood on the roof, and the area never ended)
  legs.push({ name: 'a wave while the shrine\'s veil stands, under a vault', from: 12, kind: 'combat', seed: 110781255, fields: ['battlefield', 'catacombs', 'mine'], pre: 'G.game.run.ordeal = null; window.__wg && (G.RNG.prototype.weighted = window.__wg); G.Shrine.planned = () => true; G.FoeSkill.planned = () => false; G.FoeSkill._resetPlan()', until: past(12), on: [
    { name: 'the trial begun', when: (a) => a.area === 12 && a.foes > 0, do: async (c) => {
      if (!(await hot(c, 0, 'G.Shrine.st && G.Shrine.st.phase === "idle" ? 1 : 0'))) { c.fail('no shrine there'); return; }
      for (let i = 0; i < n; i++) await c.opt(i, { hold: true });
      await hot(c, 0, 'G.Shrine.begin(0, G.Shrine.me()); 1'); await c.pages[0].until('G.Shrine.st.fence.up', 30000);
      const r = JSON.parse(await hot(c, 0, "JSON.stringify((() => { const w = G.world, m = w.waysFrom(G.Unstuck.standing().map((q) => q.pos)); let n = 0, up = 0, said = 0; for (let i = 0; i < w.nf.length; i++) if (w.reachMask[i] && !w.nb[i] && w.nf[i] > 12) said++; for (let k = 0; k < 40; k++) { const e = G.game.spawnEnemy({ wave: true }); if (!e) continue; n++; if (!e.flyer) { const i = w.navIdx(e.pos.x, e.pos.z, e.pos.y + 0.6); if (!m.some((q) => q[i])) up++; } e.alive = false; e.remove(); e.removed = true; } return { field: w.field, n, up, said }; })())"));
      c.log('     put down while it stands: ' + JSON.stringify(r)); if (r.field !== 'catacombs' || r.n < 30 || r.up || r.said) c.fail('foes where nobody gets: ' + JSON.stringify(r));
      for (let i = 0; i < 160 && !/won|lost/.test(await hot(c, 0, 'G.Shrine.st.phase')); i++) { await hot(c, 0, "for (const e of [...G.enemies.list]) if (e.alive && e.ordeal && e.state !== 'spawn') G.combat.killEnemy(e, { src: 'bullet' }, 0); 1"); await c.sleep(250); }
      c.log('     the trial: ' + await hot(c, 0, 'G.Shrine.st.phase'));
    } },
    { name: 'the area ended', when: (a, s) => a.area === 12 && s.every((q) => q.cl), do: async (c) => { for (let i = 0; i < n; i++) await c.opt(i, { hold: false }); } }] });
  // (a boon to choose, or the bag open: one is not taken on through a gate meanwhile, nor is the last door opened with one of those before it still
  // choosing. A quarter of a minute of each, the net has to let it be)
  const quarter = async (c, what, still) => {
    const t0 = await hot(c, 0, 'performance.now()'); await c.pages[0].until(`!(${still}) || performance.now() > ${t0} + 15000`, 60000);
    const x = await hot(c, 0, `JSON.stringify([!!(${still}), G.Unstuck.done.length, +(G.Unstuck.times.gate || 0).toFixed(1), +(G.Unstuck.times.door || 0).toFixed(1)])`); c.log(`     ${what}: ${x}`); if (x !== '[true,0,0,0]') c.fail(`${what}, not let be: ${x}`);
  };
  if (n === 1) legs.push({ name: 'in the gate with a choice open', from: 13, kind: 'shop', until: past(13), on: [
    { name: 'in it', when: (a) => a.area === 13 && a.cl && a.st === 'playing', do: async (c) => {
      const IN = '(() => { const t = G.world.triggers.find((q) => q.kind === "exit" && q.exit.open), P = G.player; P.pos.set((t.x0 + t.x1) / 2, 0.05, (t.z0 + t.z1) / 2); P.vel.set(0, 0, 0); return 1; })()';
      await c.opt(0, { hold: true, freeze: 'inv' }); await c.sleep(300);
      // (nothing else up as it is opened: over another screen the bag does not hold the game by itself)
      for (let i = 0; i < 40 && await hot(c, 0, 'G.game.state') !== 'playing'; i++) await c.sleep(250);
      c.log('     as the bag is opened: ' + await hot(c, 0, "JSON.stringify([G.game.area, G.game.state, G.InvUI.isOpen()])")); await hot(c, 0, 'G.InvUI.open(); ' + IN); c.log('     and after: ' + await hot(c, 0, "JSON.stringify([G.game.area, G.game.state, G.InvUI.isOpen(), !!G.game.transitioning])")); await quarter(c, 'the bag open', 'G.game.area === 13 && G.game.state === "inv"');
      await c.opt(0, { freeze: 'buff' }); await hot(c, 0, 'G.InvUI.close(); G.game.state = "playing"; G.game.offerBuffs(false, { own: true }); ' + IN); await quarter(c, 'a boon to choose', 'G.game.area === 13 && G.game.state === "buff"');
      await c.opt(0, { hold: false, freeze: null });
    } }] });
  else legs.push({ name: 'before the last door, one of them with a boon to choose', from: 14, kind: 'boss', until: (a, s) => a.area === 14 && s.every((q) => q.eng), on: [
    { name: 'before it', when: (a, s) => a.area === 14 && s.every((q) => q.area === 14 && !q.tr && !q.wm && q.st === 'playing'), do: async (c) => {
      for (let i = 0; i < n; i++) await c.opt(i, { hold: true, holdHall: true, freeze: 'buff' });
      await c.sleep(300); await hot(c, 1, 'G.game.offerBuffs(false, { own: true }); 1');
      for (let i = 0; i < n; i++) await hot(c, i, `(() => { const w = G.world, b = w.bossGate, d = w.slideDoor, x = (d ? d.x : b.x) + ${i} - 0.5, z = (d ? d.z : b.z1) + 4, P = G.player; P.pos.set(x, w.floorBelow(x, 3, z) + 0.05, z); P.vel.set(0, 0, 0); return 1; })()`);
      await c.sleep(1500); const at = await hot(c, 0, 'JSON.stringify([...G.Coop.players.values()].map((p) => [p.at || "", p.bn | 0]))'); c.log('     where the host has them: ' + at); if (at !== '[["hall",0],["",1]]') c.fail('not before the door: ' + at);
      await quarter(c, 'the guest still choosing', 'G.world.hallShut'); for (let i = 0; i < n; i++) await c.opt(i, { hold: false, holdHall: false, freeze: null });
    } }] });
  return legs.map((l, i) => Object.assign({ diff: 'normal', lv: 0, seq: true, max: 8, cont: i > 0 }, l));
};
(async () => {
  let bad = 0; for (const n of process.argv[2] ? [+process.argv[2]] : [1, 2]) { const r = await run({ n, legs: L(n).filter((l, i) => !process.argv[3] || !i || l.name.includes(process.argv[3])), tag: 'noway' + n, still: 90, noNext: true }); bad += r.bad; }
  console.log(bad ? `\nNOWAY TEST: ${bad} problems` : '\nNOWAY TEST PASSED'); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
