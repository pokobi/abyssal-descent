'use strict';
// 技師 in co-op (js/engineer.js, js/coop/engsync.js): a machine stands on both pages with its gun, fires at the foes from its builder's page and is seen to,
// helps the team-mate, is worn down by a foe on the host's page and put right by the other's wrench, and goes when it is taken up.
//   node tests/coop/engineer_test.js          (ENG_SHOT=<dir>: drawn, with pictures of the host's page there)
const path = require('path');
const { serve, launch, sleep } = require('./cdp');
const ROOT = path.resolve(__dirname, '..', '..');
const PORT = +process.env.COOP_PORT || 9716, SHOT = process.env.ENG_SHOT || '';
(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000);
  const fails = [];
  const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
  try {
    const q = '&local=1&lat=30&jit=10', room = 'K' + Math.random().toString(36).slice(2, 6).toUpperCase();
    const h = await ch.page(`http://127.0.0.1:${PORT}/coop.html?room=${room}&host=1&name=Host${q}`);
    await h.until('window.G && G.Coop && G.Coop.role === "host" && G.game.state === "title"', 90000); await h.booted(); await sleep(300);
    const g = await ch.page(`http://127.0.0.1:${PORT}/coop.html?room=${room}&name=Guest${q}`);
    await g.booted(); await g.until('window.G && G.Coop && G.Coop.id === 1', 90000);
    const off = `G.save.data.settings.volume = 0; G.sfx.setVolume && G.sfx.setVolume(0); ${SHOT ? '' : 'G.renderer.render = () => {}; G.renderer.compile = () => {}; G.Warm = null;'} G.game.debug = true; 1`;
    await h.eval(off); await g.eval(off);
    await h.eval('G.Coop.begin(); 1');
    await g.until('G.game.run && G.game.state === "playing" && G.Coop.fpOk !== undefined', 60000);
    for (const pg of [h, g]) await pg.running();
    await sleep(2500);
    const god = (v) => `G.game.dev = { god: ${v}, speed: 1 }; 1`; await h.eval(god(true)); await g.eval(god(true));
    // (the area is never cleared: with its foes put away it would be, and the pick of a boon stops the game)
    const open = 'G.game.objective = null; 1'; await h.eval(open); await g.eval(open);
    const as = `(() => { const P = G.player; P.cls = 'engineer'; G.game.run.cls = 'engineer'; P._cs = null; P.perks = []; G.Classes.kit(P); P.recalc(); P.hp = P.stats.maxHp; return 1; })()`;
    const waitJs = async (pg, js, ms) => { const t0 = Date.now(); while (Date.now() - t0 < (ms || 6000)) { if (await pg.eval(js)) return true; await sleep(100); } return false; };
    const spot = JSON.parse(await h.eval('JSON.stringify(G.player.pos.toArray())'));
    const build = (k, dx, dz) => `(() => { const P = G.player, EN = G.Engineer, w = G.world, x = ${spot[0]} + ${dx}, z = ${spot[2]} + ${dz}, y = w.floorBelow(x, ${spot[1]} + 1, z), g = P.weapons[0]; G.EngFx.act(P, 'set'); EN.tell('act', null, 'set'); const m = EN.land({ k: '${k}', p: [x, y, z], y: 0, l: ${k === 'wall' ? 4 : 0}, c: EN.cost('${k}'), g: '${k}' === 'gun' ? { id: g.id, a: {} } : null }); return !!m; })()`.replace("${k === 'wall' ? 4 : 0}", k === 'wall' ? 4 : 0);
    for (const [A, B, who] of [[g, h, 'guest builds'], [h, g, 'host builds']]) {
      await A.eval(as); await B.eval(as);
      const at = (dx, dz) => `G.player.pos.set(${spot[0]} + ${dx}, ${spot[1]}, ${spot[2]} + ${dz}); G.player.vel.set(0, 0, 0); 1`;
      await A.eval(at(1.6, -1.5)); await B.eval(at(0, 1.6)); await sleep(700);
      const theirs = (k) => `G.Engineer.list.find((m) => !m.own && m.k === '${k}')`, mine = (k) => `G.Engineer.list.find((m) => m.own && m.k === '${k}')`;
      check(await A.eval(build('gun', 0, -2)) && await waitJs(B, `!!${theirs('gun')} && ${theirs('gun')}.w.id === ${JSON.stringify('X')}`.replace('"X"', `'${await A.eval('G.player.weapons[0].id')}'`)), `${who}: a 銃座 stands on the other page with its gun`);
      if (SHOT && B === h) { await B.eval(`{ const c = document.createElement('style'); c.textContent = 'body, body * { visibility: hidden !important } canvas { visibility: visible !important }'; document.head.appendChild(c); } for (const e of G.enemies.list.slice()) { e.alive = false; e.remove(); } 1`); await sleep(400); await B.eval(`G.player.yaw = 0; G.player.pitch = -0.12; 1`); await A.eval(`G.player.yaw = 0.7; G.EngFx.act(G.player, 'set'); G.Engineer.tell('act', null, 'set'); 1`); await sleep(330); await B.shot(SHOT + '/co_set.png'); await sleep(700); await A.eval(`G.player.yaw = 1.27; G.player.pitch = -0.5; 1`);
        // (from its side, near: the hand at work)
        for (const [n, dx, dz, yaw, ms] of [['1', 1.2, 0.9, 0.17, 190], ['2', 1.2, 0.9, 0.17, 310], ['3', -0.6, 0.6, -0.8, 450], ['4', -0.6, 0.6, -0.8, 570]]) { await B.eval(at(dx, dz) + `; G.player.yaw = ${yaw}; G.player.pitch = -0.3; 1`); await sleep(500); await A.eval(`G.Engineer.tell('act', null, 'fix'); 1`); await B.until("[...G.Coop.players.values()].some((w) => w._enP && w._enP.id === 'fix')", 3000); await B.until(`[...G.Coop.players.values()].some((w) => w._enP && G.game.time - w._enP.at > ${ms / 1000})`, 3000).catch(() => {}); await B.shot(SHOT + '/co_fix' + n + '.png'); }
        await B.eval(at(0, 1.6)); }
      // a foe for it, in its sight: made by the host
      const nid = await h.eval(`(() => { G.game.waves = null; for (const q of G.enemies.list.slice()) { q.alive = false; q.remove(); } const e = G.enemies.spawn(G.ENEMY_BY_ID.skeleton_normal, 1, new THREE.Vector3(${spot[0]}, ${spot[1]}, ${spot[2] - 7}), {}); e.maxHp = e.hp = 4000; window.__e = e; return 1; })()`);
      check(!!nid && await waitJs(h, '__e.hp < 3990', 8000), `${who}: it shoots the foes and the host counts it`);
      check(await waitJs(B, `(${theirs('gun')} || {}).shots === undefined && (${theirs('gun')} || {}).kick !== undefined`, 6000), `${who}: its shots are seen on the other page`);
      if (SHOT && B === h) { await sleep(300); await B.shot(SHOT + '/co_fire.png'); }
      await h.eval('__e.hp = 0; __e.alive && G.combat.killEnemy(__e, { src: "clear" }); 1');
      await A.eval(build('supply', 1.4, 0)); check(await waitJs(B, 'G.player.temps.has("en_supply")', 5000), `${who}: a 補給機 helps the team-mate`);
      const hp0 = await A.eval(`${mine('gun')}.hp`); await h.eval(`G.combat.explode(new THREE.Vector3(${spot[0]}, ${spot[1]} + 0.6, ${spot[2] - 2}), 2, 30 / (G.combat.ENEMY_DMG || 1), { enemy: true, src: 'aoe' }); 1`);
      check(await waitJs(A, `${mine('gun')}.hp < ${hp0} - 5`, 4000), `${who}: a foe's blast wears it down at its builder's`); const hp1 = await A.eval(`${mine('gun')}.hp`);
      check(await waitJs(B, `Math.abs(${theirs('gun')}.hp - ${Math.ceil(hp1)}) < 2`, 3000), `${who}: and both pages show the same health`);
      await B.eval(`(() => { const m = ${theirs('gun')}, P = G.player; const f = m.pos.clone().sub(P.pos).setY(0).normalize(); return G.Engineer.wrench(m.pos.clone().addScaledVector(f, -1), f, 2, true); })()`); check(await waitJs(A, `${mine('gun')}.hp > ${hp1} + 5`, 3000), `${who}: the other's wrench puts it right`);
      await A.eval(`G.Engineer.upgrade(${mine('gun')}, true); 1`); check(await waitJs(B, `(${theirs('gun')} || {}).up === 1`, 3000), `${who}: made better on both`);
      // a foe that strikes a 電気柵: its builder's page gives it back, seen on the other
      await A.eval(build('fence', -2, -3).replace('l: 0', 'l: 4')); await waitJs(B, `!!${theirs('fence')}`, 4000); await B.eval("window.__z = 0; if (!window.__zf) { window.__zf = G.EngFx.zap; G.EngFx.zap = function () { window.__z++; return window.__zf.apply(this, arguments); }; } 1");
      await h.eval(`(() => { for (const e of G.enemies.list.slice()) { e.alive = false; e.remove(); } const e = window.__e = G.enemies.spawn(G.ENEMY_BY_ID.skeleton_normal, 1, new THREE.Vector3(${spot[0]} - 2, ${spot[1]}, ${spot[2]} - 5), {}); e.maxHp = e.hp = 4000; e.stunT = 9; return 1; })()`); await sleep(900);
      const fh = await h.eval("__e.hp"); await h.eval("(() => { const m = G.Engineer.list.find((q) => q.k === 'fence'); window.__log = []; const de = G.combat.damageEnemy; G.Engineer.bitten(m, __e); return 1; })()");
      check(await waitJs(h, `__e.hp <= ${fh} - 50`, 3000), `${who}: a foe that strikes the 電気柵 has it back`); check(await waitJs(B, 'window.__z > 0', 3000), `${who}: and its sparks on the other page`);
      await A.eval(`for (const m of G.Engineer.list.filter((m) => m.own)) G.Engineer.recover(m); 1`); check(await waitJs(B, 'G.Engineer.list.length === 0', 3000), `${who}: taken up on both`);
    }
    // ---- one who comes in late: what stands there is there for them too, each with its gun, its health and what it became; worn down, broken, and gone with its builder
    { const at = (pg, dx, dz) => pg.eval(`G.player.pos.set(${spot[0]} + ${dx}, ${spot[1]}, ${spot[2]} + ${dz}); G.player.vel.set(0, 0, 0); 1`); await at(h, 1.6, -1.5); await at(g, 0, 1.6);
      await h.eval('for (const e of G.enemies.list.slice()) { e.alive = false; e.remove(); } 1'); // (none left to be drawn to the magnet and break it)
      await h.eval(build('gun', 0, -2)); await h.eval(`G.Engineer.upgrade(G.Engineer.list.find((m) => m.own && m.k === 'gun'), true); G.Engineer.list.find((m) => m.own && m.k === 'gun').hp = 61; 1`); await h.eval(build('supply', 1.4, 0)); await g.eval(build('magnet', -1.8, 0)); await sleep(500);
      const c = await ch.page(`http://127.0.0.1:${PORT}/coop.html?room=${room}&name=Late${q}`); await c.until('window.G && G.Coop && G.Coop.id >= 2 && G.game.run && G.Coop.fpOk !== undefined', 120000); await c.eval(off); await c.running(); await c.eval(god(true)); await c.eval("setInterval(() => { if (G.game.state !== 'playing' && G.game.state !== 'dead') { G.ui.clearScreen(); G.game.state = 'playing'; } }, 100); 1");
      const L = "G.Engineer.list.map((m) => [m.who, m.k, m.up, Math.round(m.hp), m.w ? m.w.id : '', m.own ? 1 : 0].join(':')).sort().join(' ')", gid = await h.eval('G.player.weapons[0].id');
      check(await waitJs(c, 'G.Engineer.list.length === 3', 9000), `come in late: the three machines stand there (${await c.eval(L)})`); check((await c.eval(L)).includes(`0:gun:1:`) && (await c.eval(L)).includes(`:${gid}:0`) && await waitJs(c, `Math.abs(G.Engineer.list.find((m) => m.k === 'gun').hp - ${await h.eval("G.Engineer.list.find((m) => m.own && m.k === 'gun').hp")}) < 25`, 3000), 'the 銃座 with its gun, made better, as worn as it is');
      await c.eval(`G.player.pos.set(${spot[0]} + 1.2, ${spot[1]}, ${spot[2]} + 0.8); 1`); check(await waitJs(c, 'G.player.temps.has("en_supply")', 5000), 'and the 補給機 helps them');
      check(await c.eval("(() => { const T = G.player.temps.get('en_supply'); return !!T && !!T.aura && ![...document.querySelectorAll('.nh-ef, .tfx')].some((e) => /^[^0-9]*1s?$/.test(e.textContent.trim())); })()"), 'its sign has no seconds to it');
      await c.eval("window.__g = G.Engineer.list.find((m) => m.k === 'gun'); 1"); await h.eval(`G.combat.explode(new THREE.Vector3(${spot[0]}, ${spot[1]} + 0.6, ${spot[2] - 2}), 1.3, 900 / (G.combat.ENEMY_DMG || 1), { enemy: true, src: 'aoe' }); 1`);
      check(await waitJs(c, "__g.gone === 'break' && !G.Engineer.list.includes(__g)", 5000), 'broken by a foe: it breaks on their page');
      await g.close(); check(await waitJs(c, "!G.Engineer.list.some((m) => m.k === 'magnet')", 15000) && await c.eval("G.Engineer.list.some((m) => m.k === 'supply')"), 'its builder gone: that one is gone, the rest stands'); check(!c.errs.length, 'no errors on the late one ' + c.errs.slice(0, 3).join(' | ').slice(0, 400)); }
    const errs = [...(h.errors || []), ...(g.errors || [])]; check(!errs.length, 'no errors ' + errs.slice(0, 3).join(' | '));
  } catch (e) { check(false, String(e && e.stack || e)); }
  finally { console.log(fails.length ? `${fails.length} failed` : 'all ok'); try { await ch.close(); } catch (e) { /* gone */ } srv.close && srv.close(); process.exit(fails.length ? 1 : 0); }
})();
