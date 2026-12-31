'use strict';
// A run put down and taken up again (continueRun) is no way to a better one, and nothing paid for is lost on the way:
//  - a brew's results (areas.js, GM.run.alch) and a re-roll's three candidates (forge.js, GM.run.rrl) stand in the book of the run from the
//    moment they are up, the materials or the coins gone: the same cards come up again, once, and only one of them is ever had
//  - 不屈's wait and the bulletproof shield (classes.js CL.keep) go on from the seconds and the durability left; a soul lantern still makes
//    them new; a save from before this has none of it and reads as ever
//  - a mercenary's HP and the seconds till it is up (rooms2.js R2.mercKeep); an area's start and one just hired: whole
//  - the waits of the boons (命綱, 緊急障壁, 踏みとどまり), the skills, the grapple and the pile driver (game.js playerSnap, abilities.js A.cdBack)
//  - the skill in the peddler's box, every slot full (areas.js, GM.run.bx): as a brew's results; the box of an area is the same each time
//   node tests/contsave_test.js   (ONLY=alch|forge|heavy|merc|wait|box: that part alone)
const path = require('path');
const { serve, launch, sleep } = require('./coop/cdp');
const ROOT = path.resolve(__dirname, '..');
const PORT = +process.env.COOP_PORT || 9847;
const ONLY = process.env.ONLY || '';

const PAGE = `
window.T = {
  wait: (ms) => new Promise((r) => setTimeout(r, ms)),
  // nothing carried, nothing owed
  bare() {
    const P = G.player, r = G.game.run; for (const k of ['alch', 'rrl', 'bx']) if (r[k]) r[k] = null;
    G.ui.clearScreen(); G.game.state = 'playing';
    for (const c of G.Inv.pcs(P)) c.items.length = 0;
    for (const k in (P.equip || {})) P.equip[k] = null;
    P.weapons = []; P.wIdx = 0; G.Inv.changed(P.bag); P.recalc(); G.weapons.setMelee();
  },
  // everything carried, by id
  all() {
    const P = G.player, o = [];
    for (const c of G.Inv.pcs(P)) for (const x of c.items) o.push(x.id + (x.n > 1 ? 'x' + x.n : ''));
    for (const x of Object.values(P.equip || {})) if (x) o.push(x.id);
    for (const w of P.weapons) o.push(w.id);
    for (const g of G.Inv.ground) o.push('ground:' + g.it.id);
    return o.sort();
  },
  // the hall's screen: the two materials whose rows begin so, laid in, brewed (the warning before it said yes to)
  async brew(tab, pre) {
    const cz = G.world.interactables.find((i) => i.type === 'cauldron'); if (cz.used >= 2) { cz.used = 0; cz.dead = false; }
    G.Areas.useAlchemy(); await T.wait(250);
    const tb = document.querySelector('.ns-kinds [data-tab="' + tab + '"]'); if (tb) { tb.click(); await T.wait(150); }
    for (let k = 0; k < 2; k++) { const b = [...document.querySelectorAll('.ns-tile')].filter((x) => x.dataset.i.indexOf(pre) === 0 && !x.classList.contains('on') && !x.classList.contains('off'))[0]; if (b) { b.click(); await T.wait(120); } }
    const go = document.getElementById('alch-go'); if (!go || go.disabled) return null;
    go.click(); await T.wait(200);
    if (!document.querySelector('#screens :is(.card, .nu-card)') && document.querySelector('.ns-q')) { await T.wait(200); document.getElementById('alch-go').click(); await T.wait(450); }
    return T.cards();
  },
  cards: () => [...document.querySelectorAll('#screens :is(.card, .nu-card)')].map((c) => (c.querySelector('.c-name, .nu-name') || {}).textContent + ' | ' + (c.querySelector('.c-desc, .nu-desc') || {}).textContent.replace(/\\s+/g, ' ')),
  async pick(n) { const c = document.querySelectorAll('#screens :is(.card, .nu-card)')[n || 0]; if (!c) return false; c.click(); if (c.classList.contains('nu-card')) c.click(); await T.wait(900); return true; },
  // the screen up within so long
  async see(q, ms) { const t = performance.now(); while (performance.now() - t < ms) { if (document.querySelector(q)) return true; await T.wait(100); } return false; },
  // (what a stored inventory holds, by id: the bag, the pouches, what is worn)
  kept: (v) => v.bag.concat(...Object.values(v.spec || {}), Object.values(v.equip || {}).filter(Boolean)).map((o) => o.id).sort(),
  stored: () => { const d = G.game.loadRun(); return d && d.mid ? d.mid : null; },
  // the page put away as a browser does it, and the run taken up again from what was stored
  async again() {
    window.dispatchEvent(new Event('pagehide')); G.ui.clearScreen(); G.game.toTitle(); await T.wait(300);
    G.game.continueRun(1); return true;
  },
  // the same from the area's checkpoint alone (what a run shared with others is taken up from)
  async entrance() {
    const k = G.game.runKey(1), d = JSON.parse(localStorage.getItem(k)); delete d.mid; G.ui.clearScreen(); G.game.toTitle(); localStorage.setItem(k, JSON.stringify(d)); await T.wait(300);
    G.game.continueRun(1); return true;
  },
};
1`;

(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000);
  const fails = [];
  const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
  const J = async (p, js) => JSON.parse(await p.eval(`(async () => JSON.stringify(await (async () => { const GM = G.game, P = G.player, R2 = G.Rooms2; ${js} })() ?? null))()`));
  const S = (v) => JSON.stringify(v).slice(0, 420);
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  try {
    const p = await ch.page(`http://127.0.0.1:${PORT}/index.html?pc=1`);
    const ready = async () => {
      await p.until("window.G && G.game && G.game.state === 'title'", 90000); await p.booted();
      await p.eval("G.game.debug = true; G.save.data.settings.volume = 0; G.save.data.settings.askTutorial = false; G.save.write(); G.sfx.setVolume && G.sfx.setVolume(0); G.renderer.render = () => {}; G.renderer.compile = () => {}; G.Warm = null; 1");
      await p.eval(PAGE);
    };
    // (up and in play. A page with no hand on it is not given the mouse, and stands at 'click to go on': gone on with here, as that click does -
    // what is owed comes up in play, never over that screen)
    const run = async () => {
      await p.running(null, 90000); await sleep(600);
      await p.eval("G.game.dev = null; if (G.game.state === 'resuming' || G.game.state === 'paused') { G.game.state = 'playing'; G.ui.clearScreen(); } 1");
    };
    const into = async (n, kind) => {
      await p.eval(`G.ui.clearScreen(); G.game.state = 'playing'; G.game.transitioning = false; G.game.rewardPending = null; G.game._boonUp = null; G.game.enterArea(${n}, '${kind}'); 1`);
      await p.until(`G.game.stage === '${kind}' && G.game.area === ${n}`, 30000); await run(); await sleep(700);
      await p.eval("G.ui.clearScreen(); G.game.state = 'playing'; G.game.run.metaBoon = 0; G.game.run.metaTome = 0; 1");
    };
    const again = async (how) => { await J(p, `await T.${how || 'again'}(); return 1;`); await run(); };
    await ready();
    await p.eval("G.ui.clearScreen(); G.game.startRun({ id: 'normal', lv: 0 }, 1); 1"); await run(); await sleep(500);

    if (!ONLY || ONLY === 'alch') {
      // ---------------- a brew, the page itself closed on its results ----------------
      await into(4, 'alchemy');
      const GIVE = "T.bare(); for (const d of G.ARMOR.filter((x) => x.rarity === 'epic').slice(0, 2)) G.Inv.give(P, 'armor', d.id, 1); G.Inv.give(P, 'item', 'u_plate', 1);";
      const had = await J(p, `${GIVE} return T.all();`), c1 = await J(p, "return await T.brew('armor', '');"), l1 = await J(p, 'return { all: T.all(), st: !!(T.stored() && T.stored().run.alch), st0: T.stored() ? T.kept(T.stored().player.invGrid) : null };');
      check(c1 && c1.length === 3 && l1.all.join() === 'u_plate', `two epic pieces brewed (${had.join(' ')}): three results up, the two gone from what is carried (${l1.all.join(' ')})`);
      check(l1.st && l1.st0.join() === 'u_plate', `stored at once: the results owed, the two no longer in the bag (${S([l1.st, l1.st0])})`);
      await p.eval('setTimeout(() => location.reload(), 30); 1'); await sleep(2500); await ready();
      await p.eval('G.game.continueRun(1); 1'); await run();
      const up = await J(p, "return await T.see('#screens :is(.card, .nu-card)', 9000);"), c2 = await J(p, 'return { c: T.cards(), all: T.all() };');
      check(up && same(c1, c2.c), `the page loaded again: the same three come up by themselves (${S(c2.c.map((x) => x.split(' | ')[0]))})${up && same(c1, c2.c) ? '' : ' ' + S(c1) + ' / ' + S(c2.c)}`);
      check(c2.all.join() === 'u_plate', `and the materials are not back (${c2.all.join(' ')})`);
      const t1 = await J(p, 'await T.pick(1); const it = Object.values(P.equip).find(Boolean) || G.Inv.pcs(P).flatMap((c) => c.items).find((o) => o.type === "armor"); return { all: T.all(), owed: GM.run.alch || null, nm: it && G.ARMOR_BY_ID[it.id].name, main: it && G.mainText(it), en: it && it.ench.map(G.enchantText), used: G.world.interactables.find((i) => i.type === "cauldron").used, panel: !!document.getElementById("alch-close") };');
      check(t1.all.length === 2 && !t1.owed && c2.c[1] && c2.c[1].indexOf(t1.nm) === 0 && t1.en.every((e) => c2.c[1].includes(e)), `the second taken: that one, as its card said, and nothing more (${S(t1)})`);
      check(t1.used === 1 && t1.panel, 'one of the two brews of the hall used, the panel back for the other');
      await again(); const no1 = await J(p, "return { up: await T.see('#screens :is(.card, .nu-card)', 4000), all: T.all(), owed: GM.run.alch || null };");
      check(!no1.up && !no1.owed && same(no1.all, t1.all), `taken up again after that: no cards, the same things (${S(no1)})`);

      // ---------------- guns, one of them in the hands; the same two from the area's entrance ----------------
      await into(5, 'alchemy');
      await J(p, "T.bare(); const L = G.WEAPONS.filter((x) => x.rarity === 'epic').slice(0, 2); P.weapons = L.map((d) => G.weapons.make(d.id)); G.Dur.set(P.weapons[0], 0.4); G.Dur.set(P.weapons[1], 0.8); P.wIdx = 0; P.meleeMode = false; G.weapons.equip(true); G.game.saveRun(5, 'alchemy'); return 1;");
      const g1 = await J(p, "return await T.brew('weapon', 'wep:');"), g1a = await J(p, 'return { w: P.weapons.length, m: P.meleeMode };');
      check(g1 && g1.length === 3 && g1a.w === 0 && g1a.m, `two guns brewed, the one in the hands with them: none held, the melee weapon out (${S(g1a)})`);
      await again('entrance');
      const g2 = await J(p, "return { owed: GM.run.alch || null, w: P.weapons.length, c: await T.brew('weapon', 'wep:') };");
      check(!g2.owed && g2.w === 2 && same(g1, g2.c), `from the entrance the two are back, and the same two bring the same three (${S((g2.c || []).map((x) => x.split(' | ')[0]))} / ${S((g1 || []).map((x) => x.split(' | ')[0]))})`);
      const g3 = await J(p, 'const cd = T.cards(); await T.pick(0); const a = P.weapons[0] || P.melee; return { n: P.weapons.length, dur: G.weapons.durOf(a), nm: a.def.name, c: cd[0], owed: GM.run.alch || null };');
      check(!g3.owed && g3.dur === 1 && g3.c.indexOf(g3.nm) === 0, `the first taken, whole though the two were worn (${S([g3.nm, g3.n, g3.dur])})`);

      // ---------------- gone through the gate with the cards up: a fight first, the cards when it is over; the checkpoint has them too ----------------
      await into(6, 'alchemy');
      await J(p, `${GIVE} return 1;`); const h1 = await J(p, "return await T.brew('armor', '');");
      await into(7, 'combat');
      const h2 = await J(p, "P.hp = P.stats.maxHp; const f = await T.see('#screens :is(.card, .nu-card)', 3500); return { f, clear: !!GM.areaCleared, owed: !!GM.run.alch, all: T.all() };");
      check(!h2.f && !h2.clear && h2.owed, `in a fight they stay away, owed still (${S(h2)})`);
      await J(p, 'for (const e of G.enemies.list.slice()) { e.noReward = true; e.alive = false; e.remove && e.remove(); } GM.areaCleared = true; return 1;');
      const h3 = await J(p, "const f = await T.see('#screens :is(.card, .nu-card)', 5000); const c = T.cards(); await T.pick(2); return { f, c, all: T.all(), owed: GM.run.alch || null, st: GM.state };");
      check(h3.f && same(h1, h3.c) && !h3.owed && h3.all.length === 2, `over, the same three; one taken (${S([h3.all, h3.st])})`);
      check(!!(await J(p, 'const d = GM.loadRun(); return !!(d && d.run.alch);')), "(this area's checkpoint was written with them owed)");
      await J(p, "G.ui.clearScreen(); GM.state = 'playing'; return 1;"); await again();
      const h4 = await J(p, "GM.areaCleared = true; return { f: await T.see('#screens :is(.card, .nu-card)', 4000), all: T.all(), owed: GM.run.alch || null };");
      check(!h4.f && !h4.owed && same(h4.all, h3.all), `taken up again there: not a second time (${S(h4)})`);

      // ---------------- its results in the game no longer: the materials back ----------------
      await into(8, 'alchemy');
      const k0 = await J(p, `${GIVE} return T.all();`); await J(p, "await T.brew('armor', ''); G.ui.clearScreen(); GM.state = 'playing'; for (const o of GM.run.alch.o) o.id = 'no_such'; return 1;"); await sleep(2500);
      const k1 = await J(p, 'return { all: T.all(), owed: GM.run.alch || null };');
      check(!k1.owed && same(k0, k1.all), `results no longer in the game: the two are given back (${S(k1.all)})`);
      // (a save from before this: nothing owed in it, read as ever)
      await J(p, "const k = GM.runKey(1); G.MidSave.tick(); const d = JSON.parse(localStorage.getItem(k)); delete d.run.alch; delete d.run.rrl; delete d.mid.run.alch; delete d.mid.run.rrl; delete d.cs; delete d.mid.player.cs; delete d.mid.player.mc; GM.toTitle(); localStorage.setItem(k, JSON.stringify(d)); await T.wait(300); GM.continueRun(1); return 1;"); await run(); await sleep(1500);
      const o1 = await J(p, 'return { all: T.all(), area: GM.area, st: GM.state };');
      check(same(o1.all, k0) && o1.area === 8 && o1.st === 'playing', `a save with none of it is read as ever (${S(o1)})`);
    }

    if (!ONLY || ONLY === 'forge') {
      // ---------------- a re-roll's candidates ----------------
      await into(9, 'forge');
      const OPEN = "const l = [...document.querySelectorAll('#screens .ns-tile')]; const b = l.find((x) => x.querySelector('.ns-dots u')); if (b && !b.classList.contains('on')) b.click(); document.querySelector('#screens [data-slot=\"0\"]').click(); document.querySelector('#fg-roll').click();";
      const CANDS = "[...document.querySelectorAll('#screens .ns-cand')].map((b) => b.querySelector('.ns-cl > b').textContent)";
      const PIECE = "FGP()"; await p.eval("window.FGP = () => { const it = G.Forge.pieces()[0]; return { en: it.ench.map(G.enchantText), rr: it.rr | 0 }; }; 1");
      await J(p, "T.bare(); const d = G.ARMOR.find((x) => x.rarity === 'legendary'); G.Inv.give(P, 'armor', d.id, 1); GM.run.coins = 9000; GM.run.metaFree = { forge: GM.area, forgeN: 9 }; GM.saveRun(9, 'forge'); return 1;");
      const f0 = await J(p, `return ${PIECE};`), f1 = await J(p, `G.Forge.open('ench'); ${OPEN} await T.wait(100); return { c: ${CANDS}, coins: GM.run.coins, st: T.stored() ? [T.stored().run.coins, !!T.stored().run.rrl] : null };`);
      check(f1.c.length === 4 && f1.coins < 9000 && f1.st && f1.st[0] === f1.coins && f1.st[1], `a re-roll paid (${f1.coins} left), its three up, stored so at once (${S(f1.st)})`);
      await p.eval('setTimeout(() => location.reload(), 30); 1'); await sleep(2500); await ready();
      await p.eval("window.FGP = () => { const it = G.Forge.pieces()[0]; return { en: it.ench.map(G.enchantText), rr: it.rr | 0 }; }; G.game.continueRun(1); 1"); await run();
      const f2 = await J(p, `const f = await T.see('#screens .ns-cand', 9000); return { f, c: ${CANDS}, coins: GM.run.coins, pc: ${PIECE} };`);
      check(f2.f && same(f1.c, f2.c) && f2.coins === f1.coins && same(f2.pc.en, f0.en), `the page loaded again: the same three, the coins stay paid (${f2.coins}) (${S(f2.c)})`);
      const f3 = await J(p, `{ const k = document.querySelectorAll('#screens .ns-cand')[1]; k.click(); k.click(); } await T.wait(300); return { pc: ${PIECE}, st: GM.state, owed: GM.run.rrl || null, open: G.Forge.isOpen() };`);
      check(f2.c[1].includes(f3.pc.en[0]) && !f3.owed && !f3.open && f3.pc.rr === f0.rr + 1, `the second taken, the screen shut (${S(f3)})`);
      await again(); const f4 = await J(p, `return { f: await T.see('#screens .ns-cand', 4000), pc: ${PIECE}, coins: GM.run.coins };`);
      check(!f4.f && same(f4.pc, f3.pc) && f4.coins === f3.coins || !f4.f && same(f4.pc, f3.pc) && f4.coins === f1.coins, `taken up again: nothing more (${S(f4)})`);
      // left with the candidates up: the piece as it was, the price paid, as ever
      const f5 = await J(p, `G.Forge.open('ench'); ${OPEN} await T.wait(100); const c = ${CANDS}; document.querySelector('#screens #c-cancel').click(); await T.wait(300); return { n: c.length, owed: GM.run.rrl || null, pc: ${PIECE}, st: GM.state };`);
      await sleep(2500); const f6 = await J(p, 'return !!document.querySelector("#screens .ns-cand");');
      check(f5.n === 4 && !f5.owed && same(f5.pc.en, f3.pc.en) && !f6, `walked away with the three up: the piece as it was, they do not come back (${S(f5)})`);
      // from the entrance: the coins back, the same three of the same piece
      await again('entrance'); const f7 = await J(p, `const c0 = GM.run.coins; G.Forge.open('ench'); ${OPEN} await T.wait(100); return { c0, c: ${CANDS} };`);
      check(f7.c0 === 9000 && same(f7.c, f1.c), `from the entrance the coins are back, and the same piece brings the same three (${S(f7)})`);
      await J(p, "document.querySelector('#screens #c-cancel').click(); return 1;");
    }

    if (!ONLY || ONLY === 'heavy') {
      // ---------------- 不屈, the bulletproof shield ----------------
      await into(3, 'event');
      const HV = "P.cls = 'heavy'; GM.run.cls = 'heavy'; P.perks = ['heavy_2a', 'heavy_2b']; P._cs = null; P.recalc(); P.hp = P.stats.maxHp; const CL = G.Classes, cs = CL.state();";
      const now = "const CL = G.Classes, cs = CL.state(); return { grit: +CL.gritLeft().toFixed(1), sh: +((cs.shHp == null ? CL.shMax() : cs.shHp) / CL.shMax()).toFixed(3), broke: +Math.max(0, (cs.shBrokeT || 0) - GM.time).toFixed(1) };";
      const a0 = await J(p, `${HV} CL.lethal(1e6); cs.gritT -= 30; cs.shHp = CL.shMax() * 0.3; cs.shUpT = GM.time; GM.state = 'modal'; ${now.replace('const CL = G.Classes, cs = CL.state();', '')}`);
      await again(); const a1 = await J(p, now);
      check(a0.grit > 58 && a1.grit > 40 && a1.grit <= a0.grit, `不屈 used 30 s ago: ${a0.grit} s left as the run is put down, ${a1.grit} s as it is taken up`);
      check(a0.sh < 0.31 && a1.sh < 0.95 && a1.sh >= a0.sh, `the shield at ${Math.round(a0.sh * 100)}%: ${Math.round(a1.sh * 100)}% (it mends by itself from there)`);
      const b0 = await J(p, `${HV} cs.shHp = 0; cs.shBrokeT = GM.time + 18; GM.state = 'modal'; ${now.replace('const CL = G.Classes, cs = CL.state();', '')}`);
      await again(); const b1 = await J(p, now);
      check(b0.broke > 17 && b1.broke > 4 && b1.broke <= b0.broke && b1.sh === 0, `the shield broken: ${b0.broke} s left, ${b1.broke} s as it is taken up`);
      // the next area's checkpoint has it as well; a soul lantern begins the area with them new, as its rule is
      await J(p, `${HV} cs.gritT = GM.time + 80; return 1;`); await into(4, 'event'); await again('entrance');
      const d1 = await J(p, now); check(d1.grit > 40 && d1.grit <= 80, `carried through a gate and taken up from the entrance: ${d1.grit} s`);
      await J(p, "P.revives = 2; const d = GM.loadRun(); d.revives = 2; localStorage.setItem(GM.runKey(), JSON.stringify(d)); GM.revive(); return 1;"); await run();
      const d2 = await J(p, now); check(d2.grit === 0 && d2.sh === 1, `a soul lantern burned: both new, as ever (${S(d2)})`);
      await J(p, `${HV} return 1;`); await again(); const d3 = await J(p, now); check(d3.grit === 0 && d3.sh === 1 && d3.broke === 0, `nothing used: nothing held back (${S(d3)})`);
    }

    if (!ONLY || ONLY === 'merc') {
      // ---------------- the mercenary ----------------
      await into(3, 'event');
      const M = "const a = R2.mercAlly, s = GM.run.merc && R2.mercStats(GM.run.merc); return a && s ? { h: +(a.hp / s.full).toFixed(3), cap: +(s.cap / s.full).toFixed(3), down: a.down === Infinity ? -1 : +a.down.toFixed(1), downs: s.downs } : null;";
      const kind = await J(p, 'return Object.keys(R2.MERCS)[0];');
      const HIRE = `GM.run.merc = { type: '${kind}', lv: 1, xp: 0, v: 2, left: 8, downs: 0, dArea: 0 }; R2.spawnMerc();`;
      const m0 = await J(p, `${HIRE} ${M}`); check(m0 && m0.h === 1 && m0.down === 0, `one just hired is whole (${S(m0)})`);
      const m1 = await J(p, `const al = R2.mercAlly; al.hp = R2.mercStats(GM.run.merc).full * 0.3; al.lastHurt = GM.time; GM.state = 'modal'; ${M}`);
      await again(); await p.until('!!G.Rooms2.mercAlly', 5000); const m2 = await J(p, M);
      check(m1.h === 0.3 && m2.h >= 0.3 && m2.h < 0.6 && m2.down === 0, `at ${m1.h * 100}% of its HP: ${Math.round(m2.h * 100)}% as the run is taken up`);
      const m3 = await J(p, `const al = R2.mercAlly; al.hurt(1e9); al.down = 6; GM.state = 'modal'; ${M}`);
      await again(); await p.until('!!G.Rooms2.mercAlly', 5000); const m4 = await J(p, M);
      check(m3.down === 6 && m4.down > 0 && m4.down <= 6 && m4.h === 0 && m4.downs === 1, `down, up again in 6 s: ${m4.down} s left (${S(m4)})`);
      const m5 = await J(p, `const al = R2.mercAlly; al.down = 0.01; await T.wait(500); GM.run.merc.downs = 3; R2.mercAlly.hurt(1e9); GM.state = 'modal'; ${M}`);
      await again(); await p.until('!!G.Rooms2.mercAlly', 5000); const m6 = await J(p, M);
      check(m5.down === -1 && m6.down === -1, `out for this area: out still (${S(m6)})`);
      await into(4, 'event'); await p.until('!!G.Rooms2.mercAlly', 5000); const m7 = await J(p, M);
      check(m7.h === 1 && m7.down === 0 && m7.downs === 0, `the next area: whole (${S(m7)})`);
      await J(p, 'R2.mercAlly.hp *= 0.2; R2.mercAlly.lastHurt = GM.time; return 1;'); await again('entrance'); await p.until('!!G.Rooms2.mercAlly', 5000); const m8 = await J(p, M);
      check(m8.h === 1, `from the entrance: as it was at the entrance, whole (${S(m8)})`);
      const m9 = await J(p, `R2.mercAlly.hp *= 0.2; GM.run.merc = null; ${HIRE} ${M}`); check(m9.h === 1, `another hired: whole (${S(m9)})`);
    }

    if (!ONLY || ONLY === 'wait') {
      // ---------------- what waits: boons, skills, the grapple, the pile driver ----------------
      await into(3, 'event');
      const W = "const left = (id, s) => +Math.max(0, s - (GM.time - ((P.buffState[id] || {}).last ?? -99))).toFixed(1); return { line: left('d_lifeline', 40), em: left('d_emergency', 15), grit: +Math.max(0, 45 - (GM.time - (P.lastGuardT ?? -99))).toFixed(1), sk: P.skills.filter(Boolean).map((s) => [+s.cd.toFixed(1), s.maxCharges ? s.charges : -1]), gr: +P.grappleCd.toFixed(1), pile: +(P.pileCd || 0).toFixed(1) };";
      // (the clock well on, as an hour into a run has it: a moment of the page before is later than all of this one's)
      const USE = "GM.time = 1000; for (const id of ['d_lifeline', 'd_emergency', 'd_grit']) if (!P.buffs.get(id)) P.addBuff(id); for (const id of ['d_lifeline', 'd_emergency']) (P.buffState[id] = P.buffState[id] || {}).last = 1000; P.lastGuardT = 1000; const ch = G.SKILLS.find((s) => !s.ult && s.p.charges > 1); P.skills[1] = G.abilities.makeSlot(ch.id); G.abilities.update(0); for (const s of P.skills) if (s) { s.maxCd = G.abilities.cdOf(s); s.cd = 30; if (s.maxCharges) s.charges = 0; } P.grappleCd = 14; P.pileCd = 12; GM.state = 'modal';";
      // (some seconds of the page getting up are played: never more than was left, and not much less)
      const held = (a, b, k) => b[k] > 0.05 && b[k] <= a[k] + 0.05 && a[k] - b[k] < 9;
      const skOk = (a, b) => a.sk.length === b.sk.length && a.sk.every((s, i) => s[0] <= 0 || b.sk[i][0] > s[0] - 9 && b.sk[i][0] <= s[0] + 0.05 && b.sk[i][1] === s[1]);
      const w0 = await J(p, `${USE} ${W}`); await again(); const w1 = await J(p, W);
      check(w0.line === 40 && w0.em === 15 && w0.grit === 45 && ['line', 'em', 'grit'].every((k) => held(w0, w1, k)), `命綱, 緊急障壁, 踏みとどまり just used: held back still as the run is taken up (${S([w0.line, w0.em, w0.grit])} -> ${S([w1.line, w1.em, w1.grit])})`);
      check(skOk(w0, w1) && held(w0, w1, 'gr') && held(w0, w1, 'pile'), `the skills, the grapple and the pile driver as well (${S([w0.sk, w0.gr, w0.pile])} -> ${S([w1.sk, w1.gr, w1.pile])})`);
      // 命綱 itself, a blow at a tenth of the HP: not before its time, and once it is there
      const BLOW = "const fire = (at) => { GM.time = at; const s = P.buffState.d_lifeline, l0 = s.last; P.hp = P.stats.maxHp * 0.1; G.buffs.emit('onDamaged', { amount: 1 }); return s.last !== l0; }; const end = P.buffState.d_lifeline.last + 40; const r = [fire(end - 0.5), fire(end + 0.5)]; P.hp = P.stats.maxHp; return r;";
      check(same(await J(p, BLOW), [false, true]), '命綱 does not go off before its 40 s are over, and does after');
      // through a gate, and from the entrance: the grapple is ready at an area's start, the rest runs on
      await J(p, `${USE} GM.state = 'playing'; return 1;`); await into(4, 'event'); const e0 = await J(p, "const d = GM.loadRun(); return { sk: d.skillCd, lg: d.lg, clk: d.clk };");
      await again('entrance'); const e1 = await J(p, W);
      check(e1.line > 20 && e1.line <= 40 && e1.grit > 25 && e1.grit <= 45 && e1.sk[0][0] > 14 && e1.sk[0][0] <= 30 && e1.gr === 0, `carried through a gate and taken up from the entrance (${S(e1)} / ${S(e0).slice(0, 160)})`);
      await again('entrance'); const e2 = await J(p, W);
      check(e2.line > 20 && e2.sk[0][0] > 14, `again and again: no way round them (${S(e2)})`);
      // a soul lantern: the skills new, as its rule is; the boons' run on, the page closed on its prompt or not
      const l0 = await J(p, "P.revives = 2; const d = GM.loadRun(); d.revives = 2; localStorage.setItem(GM.runKey(), JSON.stringify(d)); const left = +(40 - (GM.time - P.buffState.d_lifeline.last)).toFixed(1); GM.revive(); return left;"); await run();
      const l1 = await J(p, W); check(l1.sk.every((s) => s[0] === 0) && l1.line > 0 && l1.line <= l0, `a soul lantern burned: the skills ready, 命綱 as it was (${l0} -> ${S(l1)})`);
      // a save from before this: read as ever
      await J(p, `${USE} G.MidSave.tick(); const k = GM.runKey(1), d = JSON.parse(localStorage.getItem(k)); for (const o of [d, d.mid.player]) { delete o.clk; delete o.lg; } delete d.skillCd; delete d.grappleCd; delete d.pileCd; GM.toTitle(); localStorage.setItem(k, JSON.stringify(d)); await T.wait(300); GM.continueRun(1); return 1;`); await run();
      const o2 = await J(p, W); check(o2.line === 0 && o2.em === 0 && o2.grit === 0 && o2.sk[0][0] > 14 && o2.sk[0][0] <= 30, `a save with none of it is read as ever (${S(o2)})`);
      await J(p, "for (const id of ['d_lifeline', 'd_emergency', 'd_grit']) { P.buffs.delete(id); delete P.buffState[id]; } P.recalc(); return 1;");
    }

    if (!ONLY || ONLY === 'box') {
      // ---------------- the peddler's box ----------------
      await into(8, 'event');
      const FULL = "for (const s of G.SKILLS) { const i = P.freeSkill(); if (i === undefined || i > 4) break; if (!s.ult && !P.skills.some((x) => x && x.id === s.id)) P.skills[i] = G.abilities.makeSlot(s.id); } GM.run.coins = 5000; G.world.folk[0].ev = G.Areas.EVENTS.find((e) => e.id === 'peddler'); G.world.folk[0].used = false;";
      // (the draw held to a skill)
      const BUY = "const r0 = Math.random, b0 = G.Areas.boxRnd; Math.random = () => 0.3; G.Areas.boxRnd = () => () => 0.3; try { G.Areas.runEvent(G.world.folk[0]); { const c = document.querySelector('#screens .choice'); c.click(); if (c.isConnected && c.classList.contains('on')) c.click(); } const go = document.querySelector('#screens .pick-go'); if (go) go.click(); } finally { Math.random = r0; G.Areas.boxRnd = b0; }";
      const BOX = "return { up: !!document.querySelector('#screens :is(.skp, [data-sig=pick-swap])'), nm: (document.querySelector('#screens :is(.skp-new .nm, [data-sig=pick-swap] .np-new .nu-name)') || {}).textContent || '', coins: GM.run.coins, ids: P.skills.map((s) => s && s.id), owed: GM.run.bx || null };";
      const TAKE = "{ const c = document.querySelector('#screens :is(.skp-slot, [data-sig=pick-swap] .nu-card:not(.np-new))'); c.click(); if (c.classList.contains('nu-card')) c.click(); const go = document.querySelector('#screens .pick-go'); if (go) go.click(); } await T.wait(900);";
      await J(p, `${FULL} GM.saveRun(8, 'event'); return 1;`);
      const x0 = await J(p, `${BUY} await T.see('#screens :is(.skp, [data-sig=pick-swap])', 3000); ${BOX}`), xs = await J(p, 'const m = (G.MidSave.tick(), T.stored()); return m ? { coins: m.run.coins, bx: m.run.bx || null } : null;');
      check(x0.up && x0.coins < 5000 && x0.owed && xs && xs.coins === x0.coins && xs.bx && xs.bx.id === x0.owed.id, `every slot full: which to give up is asked, the box paid for and stored so (${S([x0.nm, x0.coins, xs])})`);
      await p.eval('setTimeout(() => location.reload(), 30); 1'); await sleep(2500); await ready();
      await p.eval('G.game.continueRun(1); 1'); await run();
      const x1 = await J(p, `await T.see('#screens :is(.skp, [data-sig=pick-swap])', 9000); ${BOX}`);
      check(x1.up && x1.nm === x0.nm && x1.coins === x0.coins && same(x1.ids, x0.ids), `the page loaded again: the same skill asked for again, the price paid once (${S([x1.nm, x1.coins])})`);
      const x2 = await J(p, `${TAKE} ${BOX}`);
      check(!x2.up && !x2.owed && x2.ids[1] === x0.owed.id && x2.ids.slice(2).join() === x0.ids.slice(2).join(), `a slot given up for it: that one, once (${S(x2)})`);
      await again(); const x3 = await J(p, `await T.see('#screens :is(.skp, [data-sig=pick-swap])', 4000); ${BOX}`);
      check(!x3.up && !x3.owed && same(x3.ids, x2.ids), `taken up again after that: not a second time (${S(x3)})`);
      // handed back after a reload: the price back, once
      await into(9, 'event'); const y0 = await J(p, `${FULL} ${BUY} await T.see('#screens :is(.skp, [data-sig=pick-swap])', 3000); ${BOX}`); await again();
      const y1 = await J(p, `await T.see('#screens :is(.skp, [data-sig=pick-swap])', 9000); document.querySelector('#screens #c-cancel').click(); await T.wait(400); ${BOX}`);
      check(y0.up && y0.coins < 5000 && !y1.up && !y1.owed && y1.coins === 5000 && same(y1.ids, y0.ids), `handed back after it: the price back, the skills as they were (${S([y0.coins, y1.coins])})`);
      await again(); const y2 = await J(p, `await T.see('#screens :is(.skp, [data-sig=pick-swap])', 4000); ${BOX}`); check(!y2.up && y2.coins === 5000, `and once only (${y2.coins})`);
      // left unsettled as the run goes on: a fight first, then asked
      await into(10, 'event'); const z0 = await J(p, `${FULL} ${BUY} await T.see('#screens :is(.skp, [data-sig=pick-swap])', 3000); ${BOX}`); await into(11, 'combat');
      const z1 = await J(p, `P.hp = P.stats.maxHp; await T.see('#screens :is(.skp, [data-sig=pick-swap])', 3500); ${BOX}`);
      await J(p, 'for (const e of G.enemies.list.slice()) { e.noReward = true; e.alive = false; e.remove && e.remove(); } GM.areaCleared = true; return 1;');
      const z2 = await J(p, `await T.see('#screens :is(.skp, [data-sig=pick-swap])', 5000); ${BOX}`);
      check(z0.up && !z1.up && z1.owed && z2.up && z2.nm === z0.nm, `gone on through the gate with it up: not in the fight, asked for once it is over (${S([z0.nm, z1.up, z2.nm])})`);
      await J(p, `${TAKE} return 1;`);
      // the box of an area is one and the same, however often the area is begun again
      await into(12, 'event'); await J(p, `${FULL} GM.saveRun(12, 'event'); return 1;`);
      const got = []; for (let i = 0; i < 3; i++) { await again('entrance'); got.push(await J(p, "GM.run.coins = 5000; const r = G.Areas.EVENTS.find((e) => e.id === 'peddler').opts()[0].run(); const n = GM.run.bx ? GM.run.bx.id : r.got && r.got.id; GM.run.bx = null; return n;")); }
      check(got[0] && got.every((x) => x === got[0]), `the area begun again and again: the same box (${got.join(', ')})`);
    }
    check(!(await J(p, 'return G.U.plainBad.length;')), 'nothing but plain data went into the saves');
    check(!p.errs.length, 'no page errors ' + p.errs.slice(0, 3).join(' | ').slice(0, 500));
  } catch (e) { console.error(e); fails.push(String(e)); }
  finally { await ch.close(); srv.close(); }
  console.log(fails.length ? `\nCONTSAVE TEST FAILED (${fails.length})` : '\nCONTSAVE TEST PASSED');
  process.exit(fails.length ? 1 : 0);
})();
