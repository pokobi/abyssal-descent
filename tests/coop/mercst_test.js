'use strict';
// What the foes' blows leave on a mercenary, two pages: a guest's mercenary is gone for by the host's foes, and their element, their web and
// what their hands do are laid on it on the guest's page, by the rule of the player's own; the foes' fields and shots, flown on every page,
// do the same; its marks are seen on the host as on the guest, and the host's mercenary's on the guest; a fireball's fire is on the guest
// it catches; gone on both pages when it falls, and a foe no longer goes for it.
//   COOP_PORT=n [SHOTS=<folder>] node tests/coop/mercst_test.js        About a minute. Sound off.
const path = require('path'), fs = require('fs');
const { serve, launch, sleep } = require('./cdp');
const ROOT = path.resolve(__dirname, '..', '..');
const PORT = +process.env.COOP_PORT || 8913, SHOTS = process.env.SHOTS || '';
const fails = [];
const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(+process.env.CDP_PORT || PORT + 1000);
  const pages = [];
  try {
    const room = 'M' + Math.random().toString(36).slice(2, 6).toUpperCase(), q = '&local=1&lat=40&jit=15';
    const h = await ch.page(`http://127.0.0.1:${PORT}/coop.html?room=${room}&host=1&name=Host${q}`); pages.push(h);
    await h.until('window.G && G.Coop && G.Coop.role === "host" && G.game.state === "title"', 90000); await h.booted(); await sleep(300);
    const g = await ch.page(`http://127.0.0.1:${PORT}/coop.html?room=${room}&name=Guest${q}`); pages.push(g);
    await g.booted(); await g.until('window.G && G.Coop && G.Coop.id === 1', 90000);
    const both = (js) => Promise.all([h.eval(js), g.eval(js)]);
    await both('G.save.data.settings.volume = 0; G.sfx.setVolume && G.sfx.setVolume(0); 1');
    if (!SHOTS) await both('G.renderer.render = (s, c) => { if (c && c.updateMatrixWorld) c.updateMatrixWorld(); }; G.renderer.compile = () => {}; G.Warm = null; 1'); // (drawn only when pictures are wanted)
    await h.eval('G.Coop.begin(); 1');
    await g.until('G.game.run && G.game.state === "playing" && G.Coop.fpOk !== undefined', 180000);
    await Promise.all([h.running(null, 120000), g.running(null, 120000)]);
    await both("G.game.dev = { god: true, speed: 1 }; G.Coop.noBack = true; clearInterval(window.__keep); window.__keep = setInterval(() => { const GM = G.game, P = G.player, a = G.Rooms2.mercAlly; if (GM.state === 'paused' || GM.state === 'modal' || GM.state === 'resuming') { G.ui.clearScreen(); GM.state = 'playing'; } if (!P.dead) P.hp = P.stats.maxHp; if (window.__pin) { P.pos.copy(window.__pin); P.vel.set(0, 0, 0); } if (a && window.__full) a.hp = window.__full; }, 30); 1");
    const J = async (pg, js) => JSON.parse(await pg.eval(`JSON.stringify((() => { ${js} })())`));
    // the area's own foes stand where they are (all gone, the area would be over); a spot with open floor round it for the mercenary, the two of them together 11 m or more off it
    // (and no aim to the area from here on: its first wave comes a second or so after it is entered, and one that came after this would not stand still - the area over, every foe set down here would be swept away)
    await h.eval('for (const e of G.enemies.list) { e.update = function () {}; e.hp = e.maxHp = 1e9; } G.game.objective = null; G.game.waves = null; 1');
    const S = await J(h, `const w = G.world, P = G.player, open = (x, z, y, r) => { for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) { const i = w.navIdx(x + a, z + b, y); if (i < 0 || w.nb[i] || (w.reachMask && !w.reachMask[i]) || Math.abs(w.nf[i] - y) > 0.4) return false; } return true; };
      const L = []; for (let i = 0; i < w.N; i++) { if (w.nb[i] || (w.reachMask && !w.reachMask[i])) continue; const x = (i % w.Wn) - w.xo + 0.5, z = ((i / w.Wn) | 0) - w.zo + 0.5, y = w.nf[i]; if (open(x, z, y, 1)) L.push([x, y, z]); }
      let at = null; for (const r of [6, 5, 4, 3]) { at = L.find((p) => open(p[0], p[2], p[1], r)); if (at) break; }
      const far = at && L.filter((p) => Math.abs(p[1] - at[1]) < 3).map((p) => [Math.hypot(p[0] - at[0], p[2] - at[2]), p]).filter((p) => p[0] > 11).sort((a, b) => a[0] - b[0])[0]; return { at, far: far && far[1] };`);
    if (!S.at || !S.far) throw new Error('no open floor for it: ' + JSON.stringify(S));
    const V = (p) => `new THREE.Vector3(${p.join(', ')})`;
    await h.eval(`window.__pin = ${V(S.far)}; 1`); await g.eval(`window.__pin = ${V([S.far[0] + 0.8, S.far[1], S.far[2]])}; 1`);
    const hire = (type, dx) => `(() => { const GM = G.game, R2 = G.Rooms2; GM.run.merc = { type: '${type}', lv: 1, xp: 0, left: 8, downs: 0, dArea: GM.area }; if (R2.mercAlly) R2.mercAlly.dead = true; G.combat.allies = G.combat.allies.filter((a) => !a.dead); const a = R2.spawnMerc(), at = ${V([S.at[0] + dx, S.at[1], S.at[2]])}, u0 = a.update; a.ent.pos.copy(at); a.update = function (dt) { u0.call(this, dt); this.ent.pos.copy(at); }; window.__full = a.hp; return 1; })()`;
    // (the area looks for a mercenary 0.3 s after it is entered, game.js enterArea: one hired sooner is taken away then, and another, not held to its spot, put in its place)
    await both('new Promise((r) => setTimeout(() => r(1), 400))');
    await g.eval(hire('sword', 0));
    await h.until('G.Coop.mercs && G.Coop.mercs.get(1) && G.Coop.mercs.get(1).tg', 15000);
    await sleep(600);
    { const d = await J(g, `return +G.Rooms2.mercAlly.ent.pos.distanceTo(${V(S.at)}).toFixed(2);`); check(d < 0.1, `the guest's mercenary stands where it was put (${d} m off)`); }
    const mine = (pg) => J(pg, "const a = G.Rooms2.mercAlly; return a ? { n: G.PStatus.pack(a.st), k: G.PStatus.marks(G.PStatus.pack(a.st)).map((q) => q.k + q.rm).join(), down: a.down > 0 } : null;");
    const seen = (pg, id) => J(pg, `const s = G.Coop.mercs.get(${id}); return s ? { n: s.ail | 0, k: G.PStatus.marks(s.ail | 0).map((q) => q.k + q.rm).join(), tg: s.tg } : null;`);
    const clean = () => g.eval('G.Rooms2.mercAlly.st = {}; G.Rooms2.mercAlly.jolt = null; 1');
    // ---- the marks, on both pages
    const lay = (n) => `(() => { const a = G.Rooms2.mercAlly; for (let i = 0; i < ${n}; i++) { a.hurt(0.1, 'poison'); a.hurt(0.1, 'fire'); } a.hurt(0.1, 'shock'); a.lay('slow', 3); return 1; })()`;
    await g.eval(lay(3)); await sleep(450);
    { const a = await mine(g), b = await seen(h, 1); check(b.k.includes('burn') && b.k.includes('poison') && a.k.split(',').slice(0, 2).join() === b.k.split(',').slice(0, 2).join(), `the guest's mercenary bears ${a.k}: the host sees ${b.k}`); }
    if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await h.eval(`(() => { const P = G.player; window.__pin = ${V([S.at[0], S.at[1], S.at[2] + 3.5])}; P.yaw = 0; P.pitch = -0.05; if (G.Coop.backEl) G.Coop.backEl.style.display = 'none'; return 1; })()`); await g.eval(lay(3)); await sleep(700); await h.shot(path.join(SHOTS, 'mercst_host_sees.png')); await h.eval("(() => { const s = G.Coop.mercs.get(1); s.who = '深淵の探索者十二文字'; s.ml.lv = 0; return 1; })()"); await g.eval(lay(1)); await sleep(500); await h.shot(path.join(SHOTS, 'mercst_long_name.png')); await h.eval(`window.__pin = ${V(S.far)}; 1`); await sleep(300); }
    await clean(); await sleep(500);
    check((await seen(h, 1)).n === 0, 'worn off on the guest, off on the host');
    // ---- the host's foes go for it: a bite's element, a web, what a hand does
    for (const [id, k] of [['hound_venom', 'poison'], ['hound_fire', 'burn'], ['hound_storm', 'shock'], ['spider_normal', 'slow'], ['ff_ghoul', 'slow']]) {
      const has = await h.eval(`(() => { const d = G.ENEMY_BY_ID['${id}'] || G.ENEMIES.find((x) => x.id === '${id}'); if (!d) return 0; const e = window.__e = G.enemies.spawn(d, 3, ${V([S.at[0] + 2.5, S.at[1], S.at[2] + 0.5])}, { noSplit: true }); e.hp = e.maxHp = 1e9; e.noReward = true; e.knockback = () => {}; return 1; })()`);
      if (!has) { console.log('      (no ' + id + ' in this build)'); continue; }
      let got = false; const t0 = Date.now();
      while (Date.now() - t0 < 16000 && !got) { got = await g.eval(`G.Rooms2.mercAlly.st.${k} > 0`); if (!got) await sleep(60); }
      const on = await J(g, `return [G.player.st.${k} > 0];`), oh = await J(h, `return [G.player.st.${k} > 0];`);
      check(got && !on[0] && !oh[0], `${id} of the host goes for the guest's mercenary: ${k} on it after ${((Date.now() - t0) / 1000).toFixed(1)} s, on neither player`);
      await h.eval('__e.alive = false; __e.remove(); __e.removed = true; 1'); await both('G.combat.projectiles.length = 0; G.combat.zones.length = 0; 1'); await sleep(300); await clean();
    }
    // ---- a field and shots of theirs: each page's own
    await h.eval(`G.combat.zone(${V(S.at)}, 2.5, 2.5, 'acid', 10, { enemy: true, elem: 'poison' }); 1`); await sleep(1500);
    { const a = await mine(g); check(a.k.includes('poison'), `a field of the host's foes under it: ${a.k}`); }
    await sleep(1500); await clean();
    const shoot = (to, o) => h.eval(`(() => { const to = ${V(to)}; to.y += 1; G.combat.spawnProjectile(Object.assign({ pos: to.clone().add(new THREE.Vector3(0, 0.4, 1.4)), vel: new THREE.Vector3(0, -3, -15), grav: 0, owner: 'enemy', dmg: 4, radius: 0.3, life: 3 }, ${o})); return 1; })()`);
    await shoot(S.at, "{ kind: 'web', elem: 'web', slow: 3 }"); await sleep(700);
    { const a = await J(g, 'return +(G.Rooms2.mercAlly.st.slow || 0).toFixed(2);'); check(a > 1.8 && a <= 3, `a web of the host's foes: slowed for 3 s (${a} left)`); } await clean();
    await shoot(S.at, "{ kind: 'fireball', elem: 'fire', explode: 1.6, info: { elem: 'fire' } }"); await sleep(700);
    { const a = await mine(g); check(a.k.startsWith('burn'), `a fireball of theirs at it: ${a.k}`); } await clean();
    await g.eval('G.game.dev.god = false; G.player.st = {}; 1'); await shoot([S.far[0] + 0.8, S.far[1], S.far[2]], "{ kind: 'fireball', elem: 'fire', explode: 1.6, info: { elem: 'fire' } }"); await sleep(700);
    { const a = await g.eval('G.player.st.burn > 0'); check(a === true, 'a fireball of theirs at the guest: burning, as the host would be'); } await g.eval('G.game.dev.god = true; G.player.st = {}; 1');
    // ---- the host's own mercenary, on the guest's screen
    await h.eval(hire('shield', 3)); await g.until('!!G.Coop.mercs.get(0)', 15000); await h.eval(lay(2)); await sleep(450);
    { const b = await seen(g, 0); check(b && b.k.includes('poison') && b.k.includes('burn'), `the host's mercenary on the guest's screen: ${b && b.k}`); }
    await h.eval("G.game.run.merc = null; if (G.Rooms2.mercAlly) G.Rooms2.mercAlly.dead = true; window.__full = 0; 1");
    // ---- down: nothing left on it, no foe goes for it
    await g.eval(lay(3)); await g.eval('window.__full = 0; G.Rooms2.mercAlly.hurt(1e9); 1'); await sleep(500);
    { const a = await mine(g), b = await seen(h, 1); check(a.down && a.n === 0 && b.n === 0 && !b.tg, `down: nothing left on it on either page, and it is not gone for (${JSON.stringify([a, b])})`); }
    const errs = pages.flatMap((p) => p.errs || []); check(!errs.length, 'no errors ' + JSON.stringify(errs.slice(0, 4)).slice(0, 500));
  } catch (e) { console.error(e); fails.push('threw: ' + e.message);
    // (stopped half way: what each page was at)
    for (const p of pages) console.log('      ' + await p.eval("JSON.stringify((() => { const K = G.Coop, a = G.Rooms2.mercAlly, m = G.game.run && G.game.run.merc; return { role: K.role, live: K.live, state: G.game.state, area: G.game.area, players: [...K.players.keys()], mercs: [...(K.mercs || [])].map(([i, s]) => [i, s.ty]), own: a && [a.dead, a.down, G.combat.allies.includes(a), m && m.left] }; })())").catch((x) => x.message), JSON.stringify((p.errs || []).slice(0, 3)).slice(0, 500));
  } finally { await ch.close(); srv.close(); }
  console.log(fails.length ? `MERCST TEST FAILED (${fails.length})` : 'MERCST TEST PASSED'); process.exit(fails.length ? 1 : 0);
})();
