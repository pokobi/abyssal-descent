'use strict';
// No shader is made in the middle of play: everything the play brings up - every kind of gun held, fired, reloaded and aimed, every
// sight looked through, every melee weapon swung, every item and throwable used (the invisibility draught's see-through hands too),
// every grenade fired from a launcher, every skill and ultimate cast, the inventory opened, the darkness lifting at the clear, a
// guardian fought - has its shader programs made by the warm-ups (the boot behind the loading screen, an area's black fade), not on
// the spot. A program made on the spot holds that frame while the driver builds it (a tenth of a second to half a second).
// What is counted: a new WebGLProgram that turns up in a draw outside a warm-up (not while the area's fade is up - G.game._warming -
// and not in renderer.compile). Each is printed with the scene step, its material and the objects that use it.
//   node tests/shader_test.js [groups, default ui,guns,melee,items,grenades,gl,skills,anoms,world,boss]
const path = require('path');
const { serve, launch, sleep } = require('./coop/cdp');
const ROOT = path.resolve(__dirname, '..');
const PORT = +process.env.COOP_PORT || 9895;
const ALL = ['ui', 'guns', 'melee', 'items', 'grenades', 'gl', 'skills', 'anoms', 'world', 'boss'];
const GROUPS = (process.argv[2] || ALL.join(',')).split(',').filter(Boolean);

// the watcher: every program the renderer has is known by its id (ids only grow); one not known after a draw is new
const PAGE = `
(() => {
  if (window.ST) return 1;
  const R = G.renderer, ST = (window.ST = { hits: [], ctx: 'start', depth: 0 });
  const known = new Set(R.info.programs.map((p) => p.id));
  const pathOf = (o) => { const a = []; for (let q = o, i = 0; q && i < 4; q = q.parent, i++) a.push(q.name || q.type); return a.join('<'); };
  const scan = (sc, ms) => {
    const fresh = R.info.programs.filter((p) => !known.has(p.id)); if (!fresh.length) return;
    for (const p of fresh) known.add(p.id);
    if (ST.depth > 0 || G.game._warming) return;
    const set = new Set(fresh), who = [];
    for (const root of [sc, G.scene, G.weapons && G.weapons.vmScene]) if (root && root.traverse) root.traverse((o) => {
      if (who.length >= 4 || !o.material) return;
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) { const pr = R.properties.get(m); if (pr && set.has(pr.currentProgram)) who.push(o.type + ' ' + m.type + (m.name ? '"' + m.name + '"' : '') + (m.transparent ? ' see-through' : '') + ' @' + pathOf(o)); }
    });
    ST.hits.push({ ctx: ST.ctx, n: fresh.length, ms: Math.round(ms), progs: fresh.map((p) => p.type + (p.name ? ':' + p.name : '')), who: [...new Set(who)] });
  };
  const ro = R.render;
  R.render = function (sc) { const t = performance.now(); try { return ro.apply(this, arguments); } finally { scan(sc, performance.now() - t); } };
  const rc = R.compile;
  R.compile = function (sc) { ST.depth++; try { return rc.apply(this, arguments); } finally { scan(sc, 0); ST.depth--; } };
  const GM = G.game, W = G.weapons, I = G.input, P = () => G.player, V = (x, y, z) => new THREE.Vector3(x, y, z);
  ST.fwd = () => { const p = P(); return V(-Math.sin(p.yaw), 0, -Math.cos(p.yaw)); };
  ST.play = () => { G.ui.clearScreen(); GM.state = 'playing'; GM.dev = { god: true, speed: 1 }; GM.debug = true; return 1; };
  ST.reset = () => {
    const p = P();
    try { G.CastAnim && G.CastAnim.stop && G.CastAnim.stop(); } catch (e) { /* none */ }
    try { if (G.GrenHold.active()) G.GrenHold.putAway(true); } catch (e) { /* none */ }
    try { G.ItemAnim.abort(); } catch (e) { /* none */ }
    try { G.enemies.clear(); G.combat.clear(); } catch (e) { /* none */ }
    p.hp = p.stats.maxHp; p.invulnT = 0; p.dead = false; for (const s of p.skills || []) if (s) s.cd = 0;
    I.mouse[0] = I.mouse[2] = false;
    return ST.play();
  };
  ST.wait = (ms) => new Promise((ok) => setTimeout(() => ok(1), ms));
  ST.ahead = (d) => { const p = P(), w = G.world; for (const k of [d, d * 0.7, d * 0.45, 3]) { const q = p.pos.clone().addScaledVector(ST.fwd(), k); try { if (!w.isOpen || w.isOpen(q.x, q.z)) return q; } catch (e) { return q; } } return p.pos.clone().addScaledVector(ST.fwd(), 3); };
  ST.foe = (id, dist) => { const def = G.ENEMY_BY_ID[id]; return def ? G.enemies.spawn(def, 5, ST.ahead(dist || 7), { noSplit: true }) : null; };
  ST.inert = (e) => { if (!e) return e; e.update = () => {}; e.state = 'chase'; e.spawnT = 0; e.speed = 0; e.atkCd = 99; e.shield = e.maxShield = 0; e.maxHp = e.hp = 1e5; return e; };
  ST.killAll = () => { for (const e of G.enemies.list.slice()) if (e.alive) { e.hp = 0; try { G.combat.killEnemy(e, { src: 'bullet' }); } catch (x) { /* gone */ } } return 1; };
  ST.gun = (id, atts) => { const p = P(), w = W.make(id); Object.assign(w.atts, atts || {}); w.ver = (w.ver || 0) + 1; p.weapons[0] = w; p.wIdx = 0; p.meleeMode = false; W.equip(true); return w; };
  ST.hold = (btn, ms) => new Promise((ok) => { I.mouse[btn] = true; I.mpressed[btn] = true; setTimeout(() => { I.mouse[btn] = false; ok(1); }, ms); });
  ST.key = (code, ms) => new Promise((ok) => { I.keys[code] = true; I.pressed[code] = true; setTimeout(() => { I.keys[code] = false; ok(1); }, ms || 60); });
  ST.cast = (id) => { const p = P(), ult = !!(G.ULTS || []).find((u) => u.id === id), slot = ult ? 0 : 1; p.skills[slot] = G.abilities.makeSlot(id); p.skills[slot].cd = 0; G.abilities.cast(p.skills[slot]); return id; };
  // (the depths' anomalies only where asked for (ST.anoms): the areas here are deep, and a darkness rolled at random would be counted
  // in another group)
  ST.anoms = false;
  { const D = G.Depth, sa = D.startArea; D.startArea = function () { const dA = G.Run.depthArea; if (!ST.anoms) G.Run.depthArea = () => 0; try { return sa.apply(this, arguments); } finally { G.Run.depthArea = dA; } }; }
  // (headless: no pointer lock - a pause or the click-to-resume wait is put back to play)
  setInterval(() => { if (GM.state === 'paused' || GM.state === 'resuming') { GM.state = 'playing'; G.ui.clearScreen(); } }, 100);
  return 1;
})();
1;`;

(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000);
  const fails = [];
  const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
  let p;
  const errs = [];
  const step = async (ctx, js, wait) => {
    await p.eval(`ST.ctx = ${JSON.stringify(ctx)}; 1`);
    const r = await p.eval(`(async () => { try { const v = await (async () => { ${js} })(); return v === undefined ? '' : String(v).slice(0, 120); } catch (e) { return 'ERR ' + e.message; } })()`);
    if (/^ERR/.test(String(r))) errs.push(ctx + ': ' + r);
    if (wait) await sleep(wait);
    return r;
  };
  const settle = async () => { await p.until('!!G.world && !G.game._warming && !G.game.transitioning', 90000).catch(() => {}); await p.eval('ST.play()'); };
  let areaN = 2;
  const enter = async (field, kind, n) => {
    areaN = n || areaN + 1;
    await p.eval(`(() => { const GM = G.game; G.Run.field = () => '${field}'; GM.area = ${areaN - 1}; GM.transitioning = false; GM.rewardPending = null; G.bosses.clear && G.bosses.clear(); G.ui.clearScreen(); GM.state = 'playing'; GM.enterArea(${areaN}, '${kind}'); return 1; })()`);
    await settle();
    await step('settle', 'G.enemies.clear(); G.game.objective = null; G.game.waves = null; G.game.spawnT = 1e9; return 1', 1200);
  };
  const result = async (g, from) => {
    const hits = JSON.parse(await p.eval(`JSON.stringify(ST.hits.slice(${from}))`));
    for (const h of hits) console.log(`      new shader x${h.n} (${h.ms} ms) at "${h.ctx}": ${h.progs.join(' ')} | ${h.who.join(' | ')}`);
    const n = hits.reduce((a, h) => a + h.n, 0);
    check(n === 0, `${g}: no shader made in play (${n} made${n ? ' at ' + [...new Set(hits.map((h) => h.ctx))].slice(0, 6).join(', ') : ''})`);
  };
  try {
    p = await ch.page(`http://127.0.0.1:${PORT}/index.html?pc=1`);
    await p.send('Emulation.setDeviceMetricsOverride', { width: 1600, height: 900, deviceScaleFactor: 1, mobile: false });
    await p.until("window.G && G.game && G.game.state === 'title'", 120000);
    await p.eval("G.save.data.settings.volume = 0; G.sfx.setVolume && G.sfx.setVolume(0); G.save.data.settings.askTutorial = false; G.save.data.settings.quality = 'high'; 1");
    await p.until("document.getElementById('loading').classList.contains('done')", 180000);
    await p.eval("G.Classes.remember && G.Classes.remember('soldier'); G.ui.clearScreen(); G.Run.field = () => 'dusk'; G.game.startRun({ id: 'normal', lv: 0 }, 0); 1");
    await p.until('!!G.game.run && !!G.world', 60000); await settle(); await sleep(1500);
    await p.eval(PAGE);
    await p.eval("G.enemies.clear(); G.game.objective = null; G.game.waves = null; G.game.spawnT = 1e9; ST.play(); 1"); await sleep(2500);
    const info = JSON.parse(await p.eval(`JSON.stringify({ arch: [...new Set(G.WEAPONS.map((w) => w.arch))].map((a) => G.WEAPONS.find((w) => w.arch === a && w.id !== 'starter') || G.WEAPONS.find((w) => w.arch === a)).map((w) => w.id),
      optics: G.ATTACHMENTS.filter((a) => a.slot === 'optic').map((a) => a.id), melee: [...new Set(G.MELEE.map((m) => m.model))].map((md) => G.MELEE.find((m) => m.model === md).id),
      items: G.ITEMS.filter((i) => i.cat !== 'grenade').map((i) => i.id), grens: G.ITEMS.filter((i) => i.cat === 'grenade').map((i) => i.id), skills: G.SKILLS.map((s) => s.id), ults: G.ULTS.map((s) => s.id) })`));
    for (const g of GROUPS) {
      const from = await p.eval('ST.hits.length');
      if (g === 'ui') {
        // the inventory (Tab) with a gun with a sight, opened twice and again after a gun changed; the pause menu
        await step('ui setup', "const P = G.player; P.weapons[0] = G.weapons.make('a_ranger'); P.weapons[0].atts.optic = 'o_4x'; G.weapons.equip(true); return 1", 800);
        for (let i = 0; i < 2; i++) { await step('inventory ' + i, 'G.InvUI.open(null); return 1', 1500); await step('inventory close ' + i, 'G.InvUI.close(); ST.play(); return 1', 600); }
        await step('inventory, a gun changed', "G.player.weapons[1] = G.weapons.make('g_breacher'); G.InvUI.open(null); return 1", 1500);
        await step('inventory close', 'G.InvUI.close(); ST.play(); return 1', 500);
        await step('pause', 'G.game.state = "paused"; G.ui.pause(); return 1', 1000);
        await step('pause close', 'ST.play(); return 1', 400);
      } else if (g === 'guns') {
        await enter('dusk', 'combat', 30); await step('guns foe', 'ST.inert(ST.foe("brute_normal", 9)); return 1', 400);
        for (const id of info.arch) {
          await step('gun ' + id, `ST.gun('${id}'); return 1`, 500);
          await step('gun ' + id + ' fire', 'G.player.weapon.mag = 99; return ST.hold(0, 700)', 200);
          await step('gun ' + id + ' reload', "G.player.weapon.mag = 0; return ST.key('KeyR', 80)", 2200);
          await step('gun ' + id + ' aim', 'G.input.mouse[2] = true; G.player.weapon.mag = 99; await ST.wait(450); await ST.hold(0, 400); G.input.mouse[2] = false; return 1', 300);
        }
        for (const o of info.optics) {
          await step('sight ' + o, `const d = G.WEAPONS.find((w) => w.id !== 'starter' && G.attOk(G.ATT_BY_ID['${o}'], { def: w, id: w.id })) || G.WEAPON_BY_ID.n_scout; ST.gun(d.id, { optic: '${o}' }); return d.id`, 500);
          await step('sight ' + o + ' aim', 'G.input.mouse[2] = true; G.player.weapon.mag = 99; await ST.wait(650); await ST.hold(0, 250); await ST.wait(300); G.input.mouse[2] = false; return 1', 400);
        }
      } else if (g === 'melee') {
        await enter('grave', 'combat', 32); await step('melee foe', 'ST.inert(ST.foe("brute_normal", 2.2)); return 1', 400);
        for (const id of info.melee) {
          await step('melee ' + id, `const P = G.player; P.melee = G.weapons.makeMelee('${id}'); if (P.meleeMode) G.weapons.melee.equip(true); else G.weapons.setMelee(); return 1`, 600);
          await step('melee ' + id + ' swing', 'await ST.hold(0, 120); await ST.wait(650); await ST.hold(0, 800); await ST.wait(400); return 1', 400);
        }
        await step('melee off', 'G.player.meleeMode = false; G.weapons.equip(true); return 1', 300);
      } else if (g === 'items') {
        await enter('castle', 'combat', 33);
        for (const id of info.items) await step('item ' + id, `ST.reset(); const P = G.player; P.hp = P.stats.maxHp * 0.5; G.Inv.give(P, 'item', '${id}', 2); G.abilities.useItemId('${id}'); return 1`, 2800);
        // (unseen with a sight fitted, and with a melee weapon in hand: their see-through copies)
        await step('unseen with a sight', "ST.reset(); ST.gun('a_ranger', { optic: 'o_holo' }); G.Inv.give(G.player, 'item', 'u_invis', 1); G.abilities.useItemId('u_invis'); return 1", 3500);
        await step('unseen with a blade', "const P = G.player; P.melee = G.weapons.makeMelee(G.MELEE[3] ? G.MELEE[3].id : G.MELEE[0].id); G.weapons.setMelee(); return 1", 1500);
        await step('unseen off', "G.player.meleeMode = false; G.weapons.equip(true); return 1", 6000);
      } else if (g === 'grenades') {
        await enter('hamlet', 'combat', 34);
        for (const id of info.grens) await step('throw ' + id, `ST.reset(); ST.foe('brute_normal', 9); const P = G.player; G.Inv.give(P, 'item', '${id}', 3); P.grenadeSel = '${id}'; G.GrenHold.toggle(); await ST.wait(550); G.input.mpressed[0] = true; return 1`, 3800);
      } else if (g === 'gl') {
        await enter('dusk', 'combat', 37);
        for (const gl of ['q_thumper', 'q_frost', 'q_pandemonium']) for (const id of info.grens) {
          await step(`launcher ${gl} ${id}`, `ST.reset(); ST.foe('brute_normal', 10); const P = G.player, w = ST.gun('${gl}'); G.Inv.give(P, 'item', '${id}', 3); P.grenadeSel = '${id}'; await ST.wait(350); w.mag = Math.max(w.mag, 2); G.weapons.shoot(w, G.weapons.stats(w)); return 1`, 2600);
        }
      } else if (g === 'skills') {
        await enter('battlefield', 'combat', 35);
        for (const id of [...info.skills, ...info.ults]) {
          await step('cast ' + id, `ST.reset(); ST.inert(ST.foe('brute_normal', 8)); ST.foe('imp_normal', 10); await ST.wait(200); return ST.cast('${id}')`, 700);
          await step('cast ' + id + ' go', 'G.input.mpressed[0] = true; return 1', 2400);
        }
      } else if (g === 'anoms') {
        // the darkness of the depths (made certain), fought in, then lifted at the clear
        await step('darkness', "const D = G.Depth; D._A = D._A || D.ANOMS; D.ANOMS = D._A.filter((a) => a.id === 'darkness'); const P = G.player; P._h = P._h || P.has; P.has = function (k) { return k === 'pact_anomaly' || P._h.call(this, k); }; return 1", 0);
        await p.eval('ST.anoms = true; 1');
        await enter('grave', 'combat', 61);
        await step('darkness in', "return G.Depth.cur ? G.Depth.cur.list.join(',') : 'none'", 3000);
        // (in the dark the hands and what they hold are drawn without the reflections: a gun with a sight, others, a melee weapon, an
        // item, a throwable, a skill)
        await step('dark gun', "ST.inert(ST.foe('brute_normal', 9)); const w = ST.gun('a_ranger', { optic: 'o_4x' }); w.mag = 99; await ST.hold(0, 400); G.input.mouse[2] = true; await ST.wait(450); G.input.mouse[2] = false; return 1", 600);
        for (const a of info.arch.slice(0, 4)) await step('dark gun ' + a, `ST.gun('${a}'); G.player.weapon.mag = 99; await ST.hold(0, 300); return 1`, 400);
        for (const m of info.melee.slice(0, 3)) await step('dark melee ' + m, `const P = G.player; P.melee = G.weapons.makeMelee('${m}'); if (P.meleeMode) G.weapons.melee.equip(true); else G.weapons.setMelee(); await ST.wait(300); await ST.hold(0, 120); return 1`, 600);
        await step('dark melee off', 'G.player.meleeMode = false; G.weapons.equip(true); return 1', 300);
        await step('dark item', "ST.reset(); const P = G.player; P.hp = P.stats.maxHp * 0.5; G.Inv.give(P, 'item', 'h_bandage', 2); G.abilities.useItemId('h_bandage'); return 1", 2600);
        await step('dark throw', "ST.reset(); const P = G.player; G.Inv.give(P, 'item', 'g_frag', 3); P.grenadeSel = 'g_frag'; G.GrenHold.toggle(); await ST.wait(500); G.input.mpressed[0] = true; return 1", 3000);
        await step('dark cast', `ST.reset(); await ST.wait(150); return ST.cast('${info.skills[0]}')`, 600); await step('dark cast go', 'G.input.mpressed[0] = true; return 1', 1800);
        await step('dark still', "return G.Depth.cur && G.Depth.cur.dark ? 'dark' : 'lifted'", 200);
        await step('darkness lifts', "ST.killAll(); if (!G.game.areaCleared) G.game.clearArea({}); return 1", 3500);
        await step('darkness boon', 'G.ui._buffApi && G.ui._buffApi.pick(0); ST.play(); return 1', 1000);
        await step('darkness off', 'const D = G.Depth, P = G.player; if (D._A) D.ANOMS = D._A; if (P._h) { P.has = P._h; P._h = null; } ST.anoms = false; return 1', 0);
      } else if (g === 'world') {
        // a chest opened, a skill stone dropped and taken, the 秘伝の書 fallen and picked, the shrine of trial and its three waves
        await enter('castle', 'combat', 39);
        await step('chest', "const P = G.player, w = G.world, f = ST.fwd(); G.Props.chest(w, P.pos.x + f.x * 2.2, P.pos.z + f.z * 2.2, P.pos.y, Math.atan2(-f.x, -f.z) + Math.PI, 3); const c = w.interactables[w.interactables.length - 1]; for (let j = 0; j < w.deferred.length; j++) w.deferred[j](G.scene); w.deferred.length = 0; await ST.wait(400); if (c && c.cont) G.InvUI.open(c.cont, c); return 1", 1500);
        await step('chest close', 'G.InvUI.close(); ST.play(); return 1', 500);
        await step('stone', "G.SkillStone.drop(G.SKILLS[0].id, G.player.pos.clone().addScaledVector(ST.fwd(), 2)); return 1", 1500);
        await step('stone take', "const t = (G.world.interactables || []).find((i) => /stone/.test(i.type)); if (t) G.SkillStone.take(t); return 1", 1800);
        await step('tome', 'G.Tome.drop(G.player.pos.clone().addScaledVector(ST.fwd(), 2)); return 1', 1800);
        await step('tome pick', "const t = (G.world.interactables || []).find((i) => /tome/.test(i.type)); if (t && G.Tome.pick) G.Tome.pick(t); return 1", 2500);
        await step('tome choose', "const b = document.querySelector('#screens .card, #screens button.primary'); if (b) b.click(); ST.play(); return 1", 1500);
        await step('shrine', 'G.Shrine._pl = G.Shrine._pl || G.Shrine.planned; G.Shrine.planned = () => true; return 1', 0);
        await enter('grave', 'combat', 40);
        await step('shrine near', "const st = G.Shrine.st; if (!st) return 'ERR no shrine'; const P = G.player, c = st.spot.C; P.pos.set(c.x + 2, P.pos.y, c.z + 2); return 1", 1500);
        await step('shrine begin', 'G.Shrine.begin(0, G.Shrine.me()); return 1', 5000);
        for (let k = 1; k <= 3; k++) await step('shrine wave ' + k, 'ST.killAll(); return 1', 3500);
        await step('shrine off', 'if (G.Shrine._pl) G.Shrine.planned = G.Shrine._pl; return 1', 0);
      } else if (g === 'boss') {
        // a guardian's area: its gate, the fight, its fall
        await enter('grave', 'boss', 7);
        await step('boss gate', 'const P = G.player, w = G.world; P.pos.set(w.bossGate ? w.bossGate.x : w.W / 2, P.pos.y, (w.ledgeZ ? w.ledgeZ - 3 : w.arenaD - 5)); return 1', 3200);
        await step('boss fight', 'return G.bosses.active ? G.bosses.active.def.id : "none"', 5000);
        await step('boss falls', 'const b = G.bosses.active; if (b) b.hp = 0; return 1', 5000);
        await step('boss after', 'G.ui._buffApi && G.ui._buffApi.pick(0); ST.play(); return 1', 800);
      }
      await result(g, from);
    }
    check(!errs.length, 'the steps ran ' + errs.slice(0, 4).join(' | ').slice(0, 400));
    check(!p.errs.length, 'no page errors ' + p.errs.slice(0, 3).join(' | ').slice(0, 400));
  } catch (e) { console.error(e); fails.push(String(e)); }
  finally { await ch.close(); srv.close(); }
  console.log(fails.length ? `\nSHADER TEST FAILED (${fails.length})` : '\nSHADER TEST PASSED');
  process.exit(fails.length ? 1 : 0);
})();
