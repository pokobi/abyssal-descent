'use strict';
// A field's own guardian (runplan.js R.FIELD_BOSS / R.fixedBoss, multiboss.js, bosses.js setVariant, game.js R.resumeBoss), solo:
//  0. with nothing registered the draw is the very one it was (the old R.bossSetFor, copied below, over many seeds and difficulties)
//  a. a guardian's hall on a registered field always holds its guardian (3 difficulties x 5 seeds, every guardian's area)
//  b. a field with none draws as before
//  c. extra's nightmare / abyss: the same guardian two / three times, each told its place (setVariant(i)), its bars numbered
//  d. every attack of it once, no error
//  e. felled: the area is cleared
//  f. a run saved in its hall comes back to it; a save from before the fields' own guardians comes back to the guardian it had
// With no guardian registered yet, one of the old ones stands in for the test only (TEMP below; nothing is left in the game).
//   node tests/fboss_test.js [fb_<field> ...]
const path = require('path');
const { serve, launch, sleep } = require('./coop/cdp');
const ROOT = path.resolve(__dirname, '..');
const PORT = +process.env.COOP_PORT || 9571;
const ONLY = process.argv.slice(2);
const TEMP = { plant: 'warden' }; // (the stand-in while no field has its own guardian)
// the draw as it was before the fields' own guardians (runplan.js, 2026-12-18), for check 0 / b
const OLD = `(function (R, n) {
    const isSmall = (id) => !!(G.BOSS_BY_ID[id] && G.BOSS_BY_ID[id].small);
    const used = new Set(), draw = (m) => {
      const k = R.bossCount(m), multiOk = (id) => !G.bosses.multiOk || G.bosses.multiOk(id);
      let pool = R.bossPool(R.segBase(m)).filter((id) => G.BOSS_BY_ID[id] && G.bosses.has(id));
      if (k > 1 && pool.some(multiOk)) pool = pool.filter(multiOk);
      if (!pool.length) return null;
      const fresh = pool.filter((id) => !used.has(id)), c = fresh.length ? fresh : pool;
      const rng = new G.RNG(((G.game.seed || 1) ^ G.U.hashStr('boss' + m)) >>> 0);
      const pick = (list) => {
        const ns = list.filter(isSmall).length, nb = list.length - ns;
        const ws = ns && nb ? R.SMALL_SHARE * nb / ((1 - R.SMALL_SHARE) * ns) : 1, wt = (id) => (isSmall(id) ? ws : 1);
        let x = rng.next() * list.reduce((s, id) => s + wt(id), 0), id = list[list.length - 1];
        for (const q of list) { x -= wt(q); if (x <= 0) { id = q; break; } }
        return id;
      };
      const out = [pick(c)];
      if (k > 1) {
        if (rng.next() < R.SAME_SHARE) while (out.length < k) out.push(out[0]);
        else while (out.length < k) {
          const ok = (id) => !out.includes(id) && !out.some((o) => R.apart(o, id));
          const fr = c.filter(ok), all = pool.filter(ok), from = fr.length ? fr : all;
          out.push(from.length ? pick(from) : out[0]);
        }
      }
      for (const id of out) used.add(id);
      return out;
    };
    for (let m = R.CYCLE; m < n; m += R.CYCLE) draw(m);
    return draw(n) || [];
  })`;
(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000);
  const fails = [];
  const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
  const J = async (p, code) => JSON.parse(await p.eval('JSON.stringify(' + code + ')'));
  try {
    const p = await ch.page(`http://127.0.0.1:${PORT}/index.html?pc=1`);
    await p.until("window.G && G.game && G.game.state === 'title'", 90000);
    await p.booted();
    await p.eval("G.save.data.settings.volume = 0; G.save.write(); G.sfx.setVolume && G.sfx.setVolume(0); G.renderer.render = () => {}; G.renderer.compile = () => {}; G.Warm = null; G.save.data.settings.askTutorial = false; G.game.startRun({ id: 'normal', lv: 0 }, 3); 1");
    await p.until('!!G.game.run && !!G.world', 30000);
    await p.running();
    await sleep(400);
    await p.eval(`window.__oldDraw = ${OLD}; 1`);

    // ---------------- 0. nothing registered: the draw unchanged ----------------
    const reg0 = await J(p, 'Object.assign({}, G.Run.FIELD_BOSS)');
    const same0 = await J(p, `(() => { const R = G.Run, GM = G.game, s0 = GM.seed, cur = R.cur, keep = R.FIELD_BOSS; let n = 0, bad = [];
      R.FIELD_BOSS = {};
      try {
        for (const d of [{ id: 'easy', lv: 0 }, { id: 'normal', lv: 0 }, { id: 'hard', lv: 0 }, { id: 'extra', lv: 1 }, { id: 'extra', lv: 6 }, { id: 'extra', lv: 11 }]) { R.cur = d;
          for (let s = 1; s <= 150; s++) { GM.seed = s * 104729 + d.lv;
            for (let a = R.CYCLE; a <= R.areas(); a += R.CYCLE) { n++; const x = R.bossSetFor(a).join(), y = __oldDraw(R, a).join(); if (x !== y && bad.length < 4) bad.push(d.id + d.lv + '/' + s + '/' + a + ': ' + x + ' vs ' + y); }
          } }
      } finally { GM.seed = s0; R.cur = cur; R.FIELD_BOSS = keep; }
      return { n, bad }; })()`);
    check(same0.n > 1000 && !same0.bad.length, `0. nothing registered: the draw is the old one (${same0.n} halls) ${same0.bad.join(' | ')}`);

    // the guardians to test: the registered ones (or the stand-in)
    let reg = reg0;
    if (!Object.keys(reg).length) { reg = TEMP; await p.eval(`Object.assign(G.Run.FIELD_BOSS, ${JSON.stringify(TEMP)}); 1`); console.log('      (no field has its own guardian yet: stand-in ' + JSON.stringify(TEMP) + ')'); }
    let list = Object.keys(reg).map((f) => [f, reg[f]]);
    if (ONLY.length) list = list.filter(([f, id]) => ONLY.includes(id) || ONLY.includes(f));
    const okReg = await J(p, `${JSON.stringify(list)}.map(([f, id]) => [f, id, G.Run.fixedBoss(f) === id])`);
    for (const [f, id, ok] of okReg) check(ok, `${id} is registered for ${f} and exists (G.BOSS_BY_ID, BS.CLS)`);
    list = list.filter(([f]) => okReg.find((r) => r[0] === f && r[2]));

    // ---------------- a / b / c on paper ----------------
    const paper = await J(p, `(() => { const R = G.Run, GM = G.game, s0 = GM.seed, cur = R.cur, f0 = R.field, reg = ${JSON.stringify(list)}, o = { a: [], b: [], c: [] };
      const free = R.TIERS.flat().filter((f) => !R.FIELD_BOSS[f]);
      try {
        for (const [f, id] of reg) {
          R.field = () => f;
          for (const d of [{ id: 'normal', lv: 0 }, { id: 'hard', lv: 0 }, { id: 'extra', lv: 1 }]) { R.cur = d;
            for (let s = 1; s <= 5; s++) { GM.seed = s * 7919 + 3;
              for (let a = R.CYCLE; a <= R.areas(); a += R.CYCLE) { const g = R.bossSetFor(a), bs = G.bosses.setFor(a); if (g.length !== 1 || g[0] !== id || bs.join() !== id) o.a.push(d.id + '/' + s + '/' + a + ':' + g.join() + '|' + bs.join()); }
            } }
          for (const [lv, k] of [[6, 2], [11, 3]]) { R.cur = { id: 'extra', lv };
            for (let s = 1; s <= 5; s++) { GM.seed = s * 31 + lv;
              for (let a = R.CYCLE; a <= R.areas(); a += R.CYCLE) { const g = G.bosses.setFor(a); if (g.length !== k || g.some((x) => x !== id)) o.c.push(lv + '/' + s + '/' + a + ':' + g.join()); }
            } }
        }
        // b: a field with none - with every guardian's hall on such a field, the old draw
        if (free.length) { R.field = () => free[0];
          for (const d of [{ id: 'normal', lv: 0 }, { id: 'hard', lv: 0 }, { id: 'extra', lv: 6 }]) { R.cur = d;
            for (let s = 1; s <= 40; s++) { GM.seed = s * 6007 + 1;
              for (let a = R.CYCLE; a <= R.areas(); a += R.CYCLE) { const x = R.bossSetFor(a).join(), y = __oldDraw(R, a).join(); if (x !== y) o.b.push(d.id + '/' + s + '/' + a + ':' + x + ' vs ' + y); }
            } } }
      } finally { GM.seed = s0; R.cur = cur; R.field = f0; }
      o.free = free[0]; return o; })()`);
    check(!paper.a.length, 'a. a registered field\'s hall always holds its guardian (normal, hard, extra; 5 seeds) ' + paper.a.slice(0, 3).join(' | '));
    check(!paper.b.length, `b. a field with none (${paper.free}) draws as before ` + paper.b.slice(0, 3).join(' | '));
    check(!paper.c.length, 'c. nightmare two of it, abyss three of it ' + paper.c.slice(0, 3).join(' | '));

    // ---------------- in the hall ----------------
    const enter = async (f, d, n, k) => {
      await p.eval(`(() => { const R = G.Run; R.__f0 = R.__f0 || R.field; R.field = () => ${JSON.stringify(f)}; R.set(${JSON.stringify(d.id)}, ${d.lv}); R.keepBoss = null;
        G.bosses.forceSet = null; G.bosses.clear(); G.game.transitioning = false; G.ui.clearScreen(); G.game.state = 'playing'; G.game.area = ${n}; G.game.enterArea(${n}, 'boss'); return 1; })()`);
      await p.until("G.game.stage === 'boss' && !!G.world.arenaCenter", 30000);
      await sleep(400);
      await p.eval("(() => { const w = G.world, P = G.player; G.ui.clearScreen(); G.game.state = 'playing'; P.pos.set(w.arenaCenter.x, (w.roadFloorY ? 0 : P.pos.y) + 0.1, w.ledgeZ ? w.ledgeZ - 4 : w.arenaD - 6); P.vel.set(0, 0, 0); return 1; })()");
      await p.until(`G.bosses.all().length === ${k} && !G.bosses.all().some((b) => b._intro)`, 30000);
      await sleep(300);
    };
    const unstub = "(() => { const R = G.Run; if (R.__f0) { R.field = R.__f0; R.__f0 = null; } return 1; })()";
    await p.eval("G.game.dev = { god: true, speed: 1 }; G.combat.damagePlayer = function () { return 0; }; 1");
    for (const [f, id] of list) {
      console.log(`  --- ${id} (${f})`);
      const e0 = p.errs.length;
      // d. every attack once (a data-driven guardian: its list S.attacks; one of its own: b.attackList() / b.forceAttack(i); else 40 s of fight)
      await enter(f, { id: 'normal', lv: 0 }, 7, 1);
      const one = await J(p, "(() => { const b = G.bosses.active; return { id: b.def.id, mode: b.S && b.S.attacks ? 'S' : b.attackList && b.forceAttack ? 'own' : 'fight', n: b.S && b.S.attacks ? b.S.attacks.length : b.attackList ? b.attackList().length : 0 }; })()");
      check(one.id === id, `in the hall: ${one.id}`);
      const moves = await J(p, `(() => { const GM = G.game, P = G.player, b = G.bosses.active, out = [];
        const hold = () => { P.hp = P.stats.maxHp; P.invulnT = 0; P.pos.x = b.pos.x + 7; P.pos.z = b.pos.z + 3; P.pos.y = Math.max(P.pos.y, 0.05); };
        const run = (name) => { let t = 0; while (b.act && t < 14) { hold(); GM.step(0.05, 1); t += 0.05; } out.push(name + (b.act ? ' (STUCK)' : '') + ':' + t.toFixed(1)); if (b.act) { b.act = null; b.cd = 1; } };
        if ('${one.mode}' === 'S') b.S.attacks.forEach((a) => { b.act = Object.assign({ t: 0, step: 0 }, a); b.pose = { n: a.pose || null, k: 0, head: a.head }; run(a.k || a.id); });
        else if ('${one.mode}' === 'own') b.attackList().forEach((nm, i) => { b.forceAttack(i); run(nm); });
        else { for (let t = 0; t < 40; t += 0.05) { hold(); GM.step(0.05, 1); } out.push('40 s of fight'); }
        return out; })()`);
      console.log('      ' + moves.join('  '));
      check(!moves.some((m) => /STUCK/.test(m)), `d. every attack of it ends (${one.mode}, ${one.n})`);
      // e. felled: the area is cleared
      await p.eval("(() => { for (const b of G.bosses.all()) { for (const q of b.parts) q.hp = 0; b.hp = 0; b.kill(); } return 1; })()");
      await p.until('G.game.areaCleared', 20000).catch(() => {});
      check(await p.eval('!!G.game.areaCleared'), 'e. felled: the area is cleared');
      // c. the nightmare's pair and the abyss's trio, each told its place; without setVariant first, then with one
      for (const [lv, k] of [[6, 2], [11, 3]]) {
        const spy = lv === 11;
        if (spy) await p.eval(`(() => { const C = G.bosses.CLS['${id}'].prototype; window.__sv0 = Object.prototype.hasOwnProperty.call(C, 'setVariant') ? C.setVariant : undefined; const own = C.setVariant; C.setVariant = function (i) { this.__tv = i; if (own) return own.apply(this, arguments); }; return 1; })()`);
        try {
          await enter(f, { id: 'extra', lv }, 7, k);
          const g = await J(p, "(() => { const L = G.bosses.all(), m = document.getElementById('boss-multi'); return { ids: L.map((b) => b.def.id), i: L.map((b) => b.mbI), tv: L.map((b) => b.__tv), nid: L.map((b) => b.parts[0] && b.parts[0]._nid), names: m ? [...m.querySelectorAll('.bm-nm')].map((e) => e.textContent) : [] }; })()");
          console.log('      ' + JSON.stringify(g));
          check(g.ids.length === k && g.ids.every((x) => x === id), `c. extra ${lv}: ${k} of it in the hall`);
          check(new Set(g.i).size === k && new Set(g.names).size === k, `c. extra ${lv}: each its own place and its own name on its bar ${JSON.stringify(g.names)}`);
          if (spy) check(g.tv.join() === [0, 1, 2].slice(0, k).join(), `c. setVariant(i) called with each one's place (${g.tv.join()})`);
          await p.eval("(() => { for (const b of G.bosses.all()) { for (const q of b.parts) q.hp = 0; b.hp = 0; b.kill(); } return 1; })()");
          await p.until('G.game.areaCleared', 20000).catch(() => {});
          check(await p.eval('!!G.game.areaCleared'), `e. extra ${lv}: all felled, the area is cleared`);
        } finally {
          if (spy) await p.eval(`(() => { const C = G.bosses.CLS['${id}'].prototype; if (window.__sv0) C.setVariant = __sv0; else delete C.setVariant; return 1; })()`);
        }
      }
      // extra's last area on its field: it, in its deep form (bossabyss.js), unless it keeps its own form there (BossAbyss.PLAIN)
      if (await p.eval(`G.BossAbyss.can('${id}')`)) {
        await enter(f, { id: 'extra', lv: 1 }, 21, 1);
        const ab = await J(p, "(() => { const b = G.bosses.active; return { id: b.def.id, name: b.def.name, deep: !!b.aby, w: G.world.abyss }; })()");
        check(ab.id === id && ab.deep && ab.w === id, 'extra\'s last area: it, in its deep form ' + JSON.stringify(ab));
        await p.eval("(() => { for (const b of G.bosses.all()) { for (const q of b.parts) q.hp = 0; b.hp = 0; b.kill(); } return 1; })()");
        await p.until('G.game.areaCleared', 20000).catch(() => {});
      } else console.log('      (it keeps its own form in extra\'s last area: BossAbyss.PLAIN)');
      // f. a run saved in its hall, resumed: its guardian again; a save made before the fields' own guardians: the guardian it had
      await p.eval("G.game.dev = null; 1");
      await enter(f, { id: 'normal', lv: 0 }, 7, 1);
      const sv = await J(p, "(() => { const d = G.game.loadRun(); return d ? { area: d.area, kind: d.kind, ids: d.bossIds } : null; })()");
      check(sv && sv.kind === 'boss' && sv.area === 7 && sv.ids && sv.ids.join() === id, 'f. the save of its hall names it ' + JSON.stringify(sv));
      await p.eval("G.bosses.clear(); G.game.continueRun(); 1");
      await p.until("G.game.stage === 'boss' && !!G.world.arenaCenter", 30000);
      await sleep(400);
      const back = await J(p, "(() => { const ids = G.bosses.setFor(7); return { ids, keep: G.Run.keepBoss }; })()");
      check(back.ids.join() === id, 'f. resumed: the same guardian ' + JSON.stringify(back.ids));
      await p.eval("(() => { const d = G.game.loadRun(); delete d.bossIds; d.mid = null; localStorage.setItem(G.game.runKey(), JSON.stringify(d)); return 1; })()");
      await p.eval("G.bosses.clear(); G.game.continueRun(); 1");
      await p.until("G.game.stage === 'boss' && !!G.world.arenaCenter", 30000);
      await sleep(400);
      const leg = await J(p, "({ ids: G.bosses.setFor(7), old: __oldDraw(G.Run, 7) })");
      check(leg.ids.join() === leg.old.join(), `f. an older save: the guardian of the old draw (${leg.ids.join()} / ${leg.old.join()})`);
      await p.eval("G.Run.keepBoss = null; G.game.dev = { god: true, speed: 1 }; G.combat.damagePlayer = function () { return 0; }; 1");
      const errs = p.errs.slice(e0).filter((e) => !/favicon|404/.test(e));
      check(!errs.length, `no error with ${id} ` + errs.slice(0, 3).join(' | '));
    }
    await p.eval(unstub);
    // the codex: its page lists it
    const cdx = await J(p, `${JSON.stringify(list)}.map(([f, id]) => !!G.BOSSES.find((b) => b.id === id))`);
    check(cdx.every(Boolean), 'the codex\'s list of guardians holds each (G.BOSSES)');
  } catch (e) { console.error(e); fails.push('exception: ' + e.message); }
  finally { await ch.close(); srv.close(); }
  console.log(fails.length ? `\nFBOSS FAILED (${fails.length})` : '\nFBOSS PASSED');
  process.exit(fails.length ? 1 : 0);
})();
