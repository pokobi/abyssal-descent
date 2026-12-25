'use strict';
// What a foe or a thing does to several players at once, two pages: a blast of a foe that goes for the guest takes the host in it too, each
// once; a stun runs out while a guest keeps the foe burning; a poison a guest spends at one blow is spent on the host; the 30% slow of a
// guest's cold gun is 30% there; a thing on the ground two reach for at once comes to one of them, never both, and one it has no room for
// lies there still; a cursed area's second boon goes along into the next area, and an event's boon comes up again with the same cards.
//   COOP_PORT=n node tests/coop/hits_test.js        Sound off.
const path = require('path');
const { serve, launch, sleep } = require('./cdp');
const ROOT = path.resolve(__dirname, '..', '..');
const PORT = +process.env.COOP_PORT || 8911;
const fails = [];
const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000);
  const pages = [];
  try {
    const room = 'H' + Math.random().toString(36).slice(2, 6).toUpperCase(), q = '&local=1&lat=40&jit=15';
    const h = await ch.page(`http://127.0.0.1:${PORT}/coop.html?room=${room}&host=1&name=Host${q}`); pages.push(h);
    await h.until('window.G && G.Coop && G.Coop.role === "host" && G.game.state === "title"', 90000); await h.booted(); await sleep(300);
    const g = await ch.page(`http://127.0.0.1:${PORT}/coop.html?room=${room}&name=Guest${q}`); pages.push(g);
    await g.booted(); await g.until('window.G && G.Coop && G.Coop.id === 1', 90000);
    const both = (js) => Promise.all([h.eval(js), g.eval(js)]);
    await both('G.save.data.settings.volume = 0; G.sfx.setVolume && G.sfx.setVolume(0); G.renderer.render = (s, c) => { if (c && c.updateMatrixWorld) c.updateMatrixWorld(); }; G.renderer.compile = () => {}; G.Warm = null; 1');
    await h.eval('G.Coop.begin(); 1');
    await g.until('G.game.run && G.game.state === "playing" && G.Coop.fpOk !== undefined', 180000);
    await Promise.all([h.running(null, 120000), g.running(null, 120000)]);
    const KEEP = "G.game.dev = { god: true, speed: 1 }; G.Coop.noBack = true; clearInterval(window.__keep); window.__keep = setInterval(() => { const GM = G.game; if (GM.state === 'paused' || GM.state === 'modal' || GM.state === 'resuming') { G.ui.clearScreen(); GM.state = 'playing'; } if (!G.player.dead) G.player.hp = G.player.stats.maxHp; }, 100); 1";
    await both(KEEP);
    const J = async (pg, js) => JSON.parse(await pg.eval(`JSON.stringify((() => { ${js} })())`));
    // (the area's own foes stand where they are; the two stand still, a little apart)
    await h.eval('for (const e of G.enemies.list) e.update = function () {}; 1');
    const at = await J(h, 'const P = G.player; return [P.pos.x, P.pos.y, P.pos.z];');
    await g.eval(`(() => { clearInterval(window.__p); window.__p = setInterval(() => { G.player.pos.set(${at[0] + 1.2}, ${at[1]}, ${at[2]}); G.player.vel.set(0, 0, 0); }, 30); return 1; })()`);
    await sleep(700);
    // ---- a blast by a foe that goes for the guest ----
    await both("window.__d = []; (() => { const C = G.combat, o = C.damagePlayer; C.damagePlayer = function (a, i) { if (!(G.Coop.swap) && i && i.src === 'explosion') __d.push(+a.toFixed(1)); return o.apply(C, arguments); }; })(); 1");
    const who = await h.eval(`(() => { const P = G.player, e = G.enemies.spawn(G.ENEMY_BY_ID.brute_normal || G.ENEMIES[0], 3, P.pos.clone().add(new THREE.Vector3(3.2, 0, 0)), {}); window.__e = e; e.hp = e.maxHp = 1e7; e.noReward = true; window.__sw = null;
      // (asked for its target in the middle of its own turn: there the guest stands in for the player)
      let n = 0; const tg = e.target; e.st.root = 99; e.target = function () { if (G.Coop.swap && ++n > 30 && window.__sw === null) { window.__sw = G.Coop.swap.id; G.combat.explode(P.pos.clone().add(new THREE.Vector3(0, 0.5, 0)), 5, 20, { enemy: true, attacker: this }); } return tg.apply(this, arguments); };
      return 1; })()`);
    await h.until('window.__sw !== null', 15000).catch(() => {});
    await sleep(900);
    const dh = await J(h, 'return __d;'), dg = await J(g, 'return __d;');
    check(await h.eval('window.__sw') === 1 && dh.length === 1 && dg.length === 1 && dh[0] > 5 && dg[0] > 5, `a blast gone off for the guest: the host in it takes it too, each once (host ${JSON.stringify(dh)}, guest ${JSON.stringify(dg)})`);
    await h.eval('delete __e.target; 1');
    // ---- the stun, the guest burning the foe all the while ----
    const nid = await h.eval('__e._nid'); await g.until(`G.enemies.list.some((x) => x._nid === ${nid})`, 8000).catch(() => {});
    await g.eval(`window.__r = G.enemies.list.find((x) => x._nid === ${nid}); 1`);
    if (!(await g.eval('!!__r'))) throw new Error('the foe is not on the guest\'s page: ' + await h.eval('JSON.stringify([__e._nid, __e.alive, !!__e.removed, __e.state, __e.pos])'));
    await h.eval('for (const k in __e.st) if (typeof __e.st[k] === "number") __e.st[k] = 0; __e.stunImmuneUntil = 0; __e.stunRes = 0; 1');
    await g.eval("window.__b = setInterval(() => G.combat.status(__r, 'burn', 1), 120); 1"); await sleep(400);
    await h.eval('G.combat.stun(__e, 1.5); window.__t0 = performance.now(); window.__end = 0; window.__iv = setInterval(() => { if (!__end && !(__e.st.stun > 0)) __end = performance.now() - __t0; }, 20); 1');
    await sleep(3600); await g.eval('clearInterval(__b); 1');
    const end = Math.round(await h.eval('clearInterval(__iv); __end'));
    check(end > 1200 && end < 2300, `a stun of 1.5 s runs out while a guest burns the foe (${end} ms)`);
    // ---- the poison spent at one blow ----
    await h.eval('for (const k in __e.st) if (typeof __e.st[k] === "number") __e.st[k] = 0; 1'); await sleep(900);
    await g.eval("G.combat.status(__r, 'poison', 5); 1"); await sleep(600);
    const p0 = await J(h, 'return [__e.st.poisonStacks || 0, +(__e.st.poison || 0).toFixed(1)];');
    await g.eval("G.combat.burstPoison(__r); 1"); await sleep(1300);
    const p1 = await J(h, 'return [__e.st.poisonStacks || 0, __e.st.poison > 0];'), pg = await J(g, 'return [__r.st.poisonStacks || 0, __r.st.poison > 0];');
    check(p0[0] === 5 && p0[1] > 0 && p1[0] === 0 && !p1[1] && pg[0] === 0 && !pg[1], `毒抜き by the guest: its 5 stacks on the host (${JSON.stringify(p0)}) are gone there too (${JSON.stringify(p1)}), and on the guest's page (${JSON.stringify(pg)})`);
    await g.eval("G.combat.status(__r, 'poison', 3); 1"); await sleep(500);
    check(await h.eval('__e.st.poisonStacks') === 3, 'poison put on anew counts from there (3)');
    // ---- the ice of a cold gun ----
    // (whatever else lays an element on it meanwhile is written down, on both pages)
    await both("window.__au = []; (() => { const EL = G.Elem, o = EL.setAura; EL.setAura = function (e, el) { if (e === window.__e || e === window.__r) __au.push([el || 0, +G.game.time.toFixed(1), String(new Error().stack).split('\\n').slice(2, 5).map((l) => (l.match(/(\\w+\\.js:\\d+)/) || [])[1]).join('<')]); return o.apply(EL, arguments); }; })(); 1");
    await g.eval("G.Elem.setAura(__r, 'ice', 6, 0.3); 1"); await sleep(400);
    const s1 = await h.eval('G.Elem.slowOf(__e)'); await sleep(700);
    await g.eval("G.Elem.setAura(__r, 'ice', 6); 1"); await sleep(400);
    const s2 = await h.eval('G.Elem.slowOf(__e)');
    check(Math.abs(s1 - 0.3) < 0.001 && Math.abs(s2 - 0.3) < 0.001, `ice of 30% laid by the guest slows by 30% on the host, and other ice over it leaves it (${s1}, ${s2})` + (Math.abs(s2 - 0.3) < 0.001 ? '' : ` host ${await h.eval('JSON.stringify([__e.au, G.game.time, __e.alive, __au.slice(-6)])')} guest ${await g.eval('JSON.stringify([__r.au, G.game.time, __r.alive, __au.slice(-6)])')}`));
    // ---- a blow that sets off another on the same foe before it is done ----
    { await sleep(1500);
      const a = await h.eval('__e.hp + (__e.shield || 0)');
      const seen = await g.eval("(() => { const C = G.combat, E = G.enemies, o = E.onDamaged; let n = 0; const b = __r.hp + (__r.shield || 0); E.onDamaged = function (e, i) { const r = o.apply(E, arguments); if (e === __r && n++ < 1) C.damageEnemy(e, 5000, { src: 'skill', proc: true, noMarker: true }); return r; }; try { C.damageEnemy(__r, 10000, { src: 'bullet', pos: __r.centerPos(), noMarker: true }); } finally { E.onDamaged = o; } return b - (__r.hp + (__r.shield || 0)); })()");
      await sleep(900); const lost = a - await h.eval('__e.hp + (__e.shield || 0)');
      check(seen > 5000 && Math.abs(lost / seen - 1) < 0.02, `a blow that sets off another on the same foe: each counted once on the host (${Math.round(lost)} taken, ${Math.round(seen)} on the guest's page)`); }
    await h.eval('__e.alive = false; __e.remove(); __e.removed = true; 1');
    // ---- one thing, two hands ----
    await both('G.player.bag.items = []; G.Inv.changed(G.player.bag); 1');
    const vid = await h.eval('G.VALUABLES.slice().sort((x, y) => x.size[0] * x.size[1] - y.size[0] * y.size[1])[0].id');
    const count = (pg) => pg.eval(`G.player.bag.items.filter((x) => x.type === 'valuable').reduce((a, x) => a + (x.n || 1), 0)`);
    const N = 6;
    for (let i = 0; i < N; i++) {
      await (i % 2 ? g : h).eval(`G.Inv.dropToGround(G.Inv.make('valuable', '${vid}', 1), G.player.pos.clone()); 1`); await sleep(250);
      await both('(() => { const x = G.Inv.ground.find((o) => o.gid); if (x) G.Inv.pickUp(x); return 1; })()'); await sleep(350);
    }
    await sleep(500);
    const nh = await count(h), ng = await count(g), lh = await h.eval('G.Inv.ground.filter((o) => o.gid).length'), lg = await g.eval('G.Inv.ground.filter((o) => o.gid).length');
    check(nh + ng === N && lh === 0 && lg === 0, `${N} things, both reaching for each at once: ${nh} + ${ng}, none twice, none left (${lh}, ${lg})`);
    await h.eval(`G.Inv.dropToGround(G.Inv.make('valuable', '${vid}', 1), G.player.pos.clone()); 1`); await sleep(300);
    await g.eval("window.__put = G.Inv.stow; G.Inv.stow = (P, it) => it.n || 1; G.Inv.pickUp(G.Inv.ground.find((o) => o.gid)); 1"); await sleep(500);
    const still = [await h.eval('G.Inv.ground.filter((o) => o.gid).length'), await g.eval('G.Inv.ground.filter((o) => o.gid).length')];
    await g.eval('G.Inv.stow = __put; 1');
    await h.eval('G.Inv.pickUp(G.Inv.ground.find((o) => o.gid)); 1'); await sleep(400);
    check(still[0] === 1 && still[1] === 1 && await count(h) === nh + 1 && await g.eval('G.Inv.ground.filter((o) => o.gid).length') === 0, `no room for it: it lies there still on both pages (${still}), and the other can take it`);
    // (and one only the guest reaches for is the guest's: with the host taking every one of them above, that a guest gets nothing went unseen)
    for (const [who, pg] of [['the host', h], ['the guest', g]]) {
      await pg.eval(`G.Inv.dropToGround(G.Inv.make('valuable', '${vid}', 1), G.player.pos.clone()); 1`); await sleep(300);
      const n0 = await count(g); await g.eval('(() => { const x = G.Inv.ground.find((o) => o.gid); if (x) G.Inv.pickUp(x); return 1; })()'); await sleep(500);
      const l = [await h.eval('G.Inv.ground.filter((o) => o.gid).length'), await g.eval('G.Inv.ground.filter((o) => o.gid).length')], got = await count(g) - n0;
      check(got === 1 && !l[0] && !l[1], `one laid down by ${who}, the guest alone reaching for it: the guest has it (${got}), gone on both pages (${l})`);
    }
    // ---- the boons left to choose ----
    const cards = (pg) => J(pg, "return { st: G.game.state, t: ((document.querySelector('#screens') || {}).textContent.match(/(CURSED SPOILS|OFFERING|呪いの地の報酬|献納の加護)[^\\\\n]{0,6}/) || [''])[0], rp: G.game.rewardPending, bn: G.game.run.boonN | 0, nm: [...document.querySelectorAll('#screens :is(.card, .nu-card)')].map((c) => c.textContent.replace(/\\\\s+/g, ' ').slice(0, 30)) };");
    const one = "(() => { const c = document.querySelector('#screens :is(.card, .nu-card)'); if (!c) return 0; c.click(); c.click(); return 1; })()";
    await both('clearInterval(window.__p); 1');
    await g.eval("clearInterval(__keep); G.game.run.metaBoon = 2; G.ui.clearScreen(); G.game.state = 'playing'; G.game.areaCleared = true; G.game.rewardPending = { reward: 'double', boss: false, n: 1 }; G.game.giveReward(G.game.rewardPending); 1");
    await h.eval('G.game.run.metaBoon = 2; 1');
    await g.until("G.game.state === 'buff'", 8000).catch(() => {});
    const c1 = await cards(g); await g.eval(one); await sleep(1500);
    const c2 = await cards(g);
    check(c1.st === 'buff' && c2.bn === c1.bn + 1 && c2.rp && c2.rp.got === 1, `the first of two chosen, the second still owed (${JSON.stringify(c2.rp)})`);
    check((await J(h, 'return (G.Coop.players.get(1) || {}).bn || 0;')) === 1, 'the host knows that guest is choosing');
    await h.eval("G.game.transitioning = false; G.Coop.go(2, 'combat'); 1");
    await g.until('G.game.area === 2', 60000); await g.until("G.game.state === 'buff'", 15000).catch(() => {});
    const c3 = await cards(g); await g.eval(one); await sleep(1200);
    const c4 = await cards(g);
    check(c3.st === 'buff' && c4.bn === c1.bn + 2 && !c4.rp, `gone on meanwhile: the second comes up in the next area, chosen there (${c3.st}, ${c4.bn - c1.bn} of 2)`);
    await g.eval("G.ui.clearScreen(); G.game.state = 'playing'; G.game.offerBuffs(true, { title: 'OFFERING' }); 1");
    const e0 = await cards(g);
    await h.eval("G.game.transitioning = false; G.game.state = 'playing'; G.Coop.go(3, 'combat'); 1");
    await g.until('G.game.area === 3', 60000); await g.until("G.game.state === 'buff'", 15000).catch(() => {});
    const e1 = await cards(g);
    check(e1.st === 'buff' && e0.nm.length > 0 && JSON.stringify(e0.nm) === JSON.stringify(e1.nm), `an event's boon comes up again with the same cards (${JSON.stringify(e0.nm)} / ${JSON.stringify(e1.nm)})`);
    const errs = pages.flatMap((p) => p.errs || []); check(!errs.length, 'no errors ' + JSON.stringify(errs.slice(0, 4)).slice(0, 500));
  } catch (e) { console.error(e); fails.push('threw: ' + e.message);
    // (stopped half way: what each page was at)
    for (const p of pages) console.log('      ' + await p.eval(`JSON.stringify((() => { const K = G.Coop, b = G.bosses.active; return { role: K.role, id: K.id, live: K.live, state: G.game.state, area: G.game.area, stage: G.game.stage, engaged: !!G.game.bossEngaged, hall: G.world && G.world._hallOpen, players: [...K.players.keys()], pend: K.pend.size, boss: b ? [b.def.id, b.state, !!(b.J && b.J.rings)] : null, foes: G.enemies.list.filter((e) => e.alive).map((e) => [e._nid, e.def.id, Math.round(e.maxHp)]).slice(0, 6), at: G.player.pos.toArray().map((v) => +v.toFixed(1)) }; })())`).catch((x) => String(x)), JSON.stringify((p.errs || []).slice(0, 3)).slice(0, 700));
  }
  console.log(fails.length ? `HITS TEST FAILED (${fails.length})` : 'HITS TEST PASSED');
  try { await ch.close(); } catch (e) { /* gone */ } srv.close();
  setTimeout(() => process.exit(fails.length ? 1 : 0), 300);
})();
