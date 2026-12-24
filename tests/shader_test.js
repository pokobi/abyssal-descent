'use strict';
// No shader is made in the middle of play: everything the play brings up has its shader programs made by the warm-ups (the boot
// behind the loading screen, an area's black fade), not on the spot. A program made on the spot holds that frame while the driver
// builds it (a tenth of a second to a second, more on a slow driver).
// What is counted: a new WebGLProgram that turns up in a draw outside a warm-up (not while the area's fade is up - G.game._warming -
// and not in renderer.compile). Each is printed with the step, its scene, its material, the objects that use it and its key against
// the nearest program there was (a shadow's: also the shapes casting one made since the fade). The page half: tests/shader_page.js.
// The groups (all by default, some 35 - 50 minutes; one or a few at a time with the first argument):
//   classes   the class screen, a run begun as each class
//   fields    every field (and the blue depths where they come), its foes fought, cleared, the boon; every weather of each
//   guns      a gun of every kind fired, reloaded and aimed; every sight looked through
//   atts      every attachment but the sights, fired with it
//   melee     every melee weapon swung (and its heavy swing)
//   items     every item used
//   grenades  every throwable thrown
//   skills    every skill and ultimate cast
//   foes      every foe brought out and killed (by bullet, fire, ice, volt, blast, blade)
//   bosses    every guardian: its gate, the fight, its fall
//   duel      every guardian that duels: the duel called at 70%, its blows, a parry, the break; the second at 35%, run out; its fall
//   gl      every throwable fired from each grenade launcher
//   status    the player hurt by each element, low, dead and revived
//   anoms     each anomaly of the depths (the darkness: each kind of thing held, used and cast in it, then lifted at the clear)
//   world     chests of each tier, a foe's skills, the skill stone, the 秘伝の書, the shrine of trial and its waves, the rooms
//   ui        the inventory (with guns), the pause menu, the settings, the codex
//   COOP_PORT=9962 node tests/shader_test.js [groups, e.g. fields,bosses]
// SHADER_FOES=^ff_.*_ : of the foes only those whose id fits (that one: the variants of the fields' own; all of them otherwise)
// SHADER_ONLY: of the foes and the guardians only these, by id, a comma between (each in the area it would have had in the whole round)
// SHADER_Q: the graphics step (high unless told; med and low light fewer lamps, and a shader is made for their number)
const path = require('path'), fs = require('fs');
process.env.COOP_W = process.env.COOP_W || '1600'; process.env.COOP_H = process.env.COOP_H || '900';
const { serve, launch, sleep } = require('./coop/cdp');
const ROOT = path.resolve(__dirname, '..');
const PORT = +process.env.COOP_PORT || 9895;
const ALL = ['classes', 'fields', 'guns', 'atts', 'melee', 'items', 'grenades', 'skills', 'foes', 'bosses', 'duel', 'gl', 'status', 'anoms', 'world', 'ui'];
// (always in this order: the class screen draws your class in what it wears, and after a round of areas that is not what a run starts with)
const ASKED = (process.argv[2] || ALL.join(',')).split(',').filter(Boolean), GROUPS = ALL.filter((g) => ASKED.includes(g));
const Q = process.env.SHADER_Q || 'high', ONLY = (process.env.SHADER_ONLY || '').split(',').filter(Boolean), left = (id) => ONLY.length > 0 && !ONLY.includes(id);
const PAGE = fs.readFileSync(path.join(__dirname, 'shader_page.js'), 'utf8');

(async () => {
  for (const g of GROUPS) if (!ALL.includes(g)) { console.log('no such group: ' + g + ' (' + ALL.join(',') + ')'); process.exit(1); }
  const T0 = Date.now();
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000);
  const fails = [], errs = [];
  const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
  let p;
  const J = async (js) => { const r = await p.eval(`(async () => JSON.stringify(await (async () => { ${js} })()))()`); return r === undefined ? undefined : JSON.parse(r); };
  const step = async (ctx, js, wait) => {
    await p.eval(`SW.ctx = ${JSON.stringify(ctx)}; 1`);
    let r; try { r = await p.eval(`(async () => { try { const v = await (async () => { ${js} })(); return v === undefined ? '' : String(v).slice(0, 200); } catch (e) { return 'ERR ' + e.message + ' ' + String(e.stack).split('\\n')[1]; } })()`); } catch (e) { r = 'EVAL ' + e.message.slice(0, 200); }
    if (/^(ERR|EVAL)/.test(r)) { errs.push(ctx + ': ' + r); console.log('      step ' + ctx + ': ' + r.slice(0, 200)); }
    if (wait) await sleep(wait);
    return r;
  };
  const settle = async () => { await p.until('!!G.world && !G.game._warming && !G.game.transitioning', 90000).catch(() => {}); await p.eval('WP.play()'); };
  let areaN = 2;
  const enter = async (field, kind, n) => {
    areaN = n || areaN + 1;
    await p.eval(`(() => { const GM = G.game; G.Run.field = () => '${field}'; GM.area = ${areaN - 1}; GM.transitioning = false; GM.rewardPending = null; G.bosses.clear && G.bosses.clear(); G.ui.clearScreen(); GM.state = 'playing'; GM.enterArea(${areaN}, '${kind || 'combat'}'); return 1; })()`);
    await settle();
  };
  // (what shows the group was really played: each class's run begun, each field entered, each guardian fought ... - a group whose
  // steps came to nothing would make no shader either)
  const seen = (got, want, what) => { const miss = want.filter((x, i) => got[i] !== x); return [miss.length === 0, what + (miss.length ? ' - not: ' + miss.slice(0, 6).join(',') + ' (got ' + got.filter((x, i) => want[i] !== x).slice(0, 6).join(',') + ')' : '')]; };
  const report = async (g, t0, ran) => {
    const hits = JSON.parse(await p.eval(`JSON.stringify(SW.hits.filter((h) => h.at >= ${t0}))`)), play = hits.filter((h) => !h.warm);
    const n = play.reduce((a, h) => a + h.n, 0), warmN = hits.filter((h) => h.warm).reduce((a, h) => a + h.n, 0);
    for (const h of play) {
      console.log(`      [${h.ctx}] x${h.n} ${h.scene} ${h.how} ${h.ms}ms st=${h.st}: ${h.progs.join(' ')}`);
      console.log(`        why: ${h.why.join(' | ')}`);
      for (const w of h.who.slice(0, 3)) console.log('        who: ' + w);
      if (h.since) console.log('        casting a shadow, made since the fade: ' + h.since.join(' | '));
      if (h.plainWhy) console.log('        against the nearest shadow shader: ' + h.plainWhy + '\n        key ' + h.key);
    }
    check(n === 0, `${g}: no shader made in play (${n} made${n ? ' at ' + [...new Set(play.map((h) => h.ctx))].slice(0, 6).join(', ') : ''}; ${warmN} in the warm-ups)`);
    if (ran) check(ran[0], `${g}: played - ${ran[1]}`);
  };
  const times = [];
  try {
    p = await ch.page(`http://127.0.0.1:${PORT}/index.html?pc=1`, `{ const k = 'abyssal_descent_save_v1', d = JSON.parse(localStorage.getItem(k) || '{}'); if (!(d.settings || {}).quality) { d.settings = Object.assign(d.settings || {}, { quality: '${Q}', volume: 0, askTutorial: false }); localStorage.setItem(k, JSON.stringify(d)); } }`);
    await p.until("window.G && G.game && G.game.state === 'title'", 120000);
    await p.eval("G.save.data.settings.volume = 0; G.save.data.settings.askTutorial = false; G.sfx.setVolume && G.sfx.setVolume(0); 1");
    await p.until("document.getElementById('loading').classList.contains('done')", 180000);
    await p.eval(PAGE);
    // (the class screen's figures are made on the title and in the hall, a little at a time: warmup.js W.later)
    if (GROUPS.includes('classes')) { await p.until("!G.Warm.later.left().includes('class screen')", 90000); await p.eval('G.Classes.warmView().then(() => 1)'); }
    // the run: as a player starts it (the class screen's choice)
    await p.eval("G.Classes.remember && G.Classes.remember('soldier'); G.ui.clearScreen(); G.game.debug = true; G.game.startRun({ id: 'normal', lv: 0 }, 0); 1");
    await p.until('!!G.game.run && !!G.world', 60000); await settle(); await sleep(1500);
    await p.eval('Promise.race([G.ui.fontsReady || Promise.resolve(), new Promise((r) => setTimeout(r, 20000))]).then(() => 1)');
    await p.eval("SW.ctx = 'first area'; G.enemies.clear(); G.game.objective = null; G.game.waves = null; WP.play(); 1"); await sleep(2500);
    const info = await J(`return { classes: G.Classes.LIST.map((c) => c.id), fields: [...new Set(G.Run.TIERS.flat().filter((f) => G.Run.isField(f)))], arch: [...new Set(G.WEAPONS.map((w) => w.arch))].map((a) => (G.WEAPONS.find((w) => w.arch === a && w.id !== 'starter') || G.WEAPONS.find((w) => w.arch === a)).id),
      optics: G.ATTACHMENTS.filter((a) => a.slot === 'optic').map((a) => a.id), atts: G.ATTACHMENTS.filter((a) => a.slot !== 'optic').map((a) => a.id), melee: G.MELEE.map((m) => m.id),
      items: G.ITEMS.filter((i) => i.cat !== 'grenade').map((i) => i.id), grens: G.ITEMS.filter((i) => i.cat === 'grenade').map((i) => i.id),
      skills: G.SKILLS.map((s) => s.id), ults: G.ULTS.map((s) => s.id), foes: G.ENEMIES.map((e) => e.id), home: Object.fromEntries(G.ENEMIES.filter((e) => e.fields).map((e) => [e.id, e.fields.find((f) => G.Run.isField(f)) || null])), bosses: Object.keys(G.BOSS_BY_ID), own: Object.fromEntries(Object.entries((G.Run && G.Run.FIELD_BOSS) || {}).map(([f, id]) => [id, f])), duels: G.Duel && G.Duel.STYLE ? Object.keys(G.Duel.STYLE) : [],
      moods: Object.fromEntries(Object.entries(G.Sky.V || {}).map(([f, l]) => [f, l.map((v) => v.id)])), fsk: G.FoeSkill && G.FoeSkill.SK ? Object.keys(G.FoeSkill.SK) : [] };`);
    console.log(`(${info.classes.length} classes, ${info.fields.length} fields, ${info.arch.length} kinds of gun, ${info.melee.length} melee weapons, ${info.foes.length} foes, ${info.bosses.length} guardians)`);

    for (const g of GROUPS) {
      const gt0 = await p.eval('performance.now()'), tg = Date.now();
      let ran = null;
      if (g === 'classes') {
        // the class screen (its figure of every class, turned), then a run begun as each class
        await step('class screen', "G.Classes.select(() => {}, () => {}); return 1", 1500);
        for (let i = 0; i < info.classes.length; i++) await step('class screen ' + i, "window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown' })); return 1", 900);
        await step('class screen close', 'G.ui.clearScreen(); WP.play(); return 1', 400);
        const got = [];
        for (const c of info.classes) {
          await step('run as ' + c, `G.Classes.remember('${c}'); G.ui.clearScreen(); G.game.startRun({ id: 'normal', lv: 0 }, 0); return 1`, 300);
          await p.until('!!G.game.run && !!G.world', 60000); await settle();
          got.push(await step('run as ' + c + ' play', 'G.enemies.clear(); G.game.objective = null; G.game.waves = null; WP.play(); return G.player.cls', 2500));
          await step('run as ' + c + ' tp', 'G.avatar && G.avatar.setTP ? G.avatar.setTP(true) : 0; return 1', 0);
        }
        ran = seen(got, info.classes, `a run as each of the ${info.classes.length} classes`);
      } else if (g === 'fields') {
        let n = 2; const want = [], got = [];
        for (const f of info.fields) {
          for (const blue of [false, true]) {
            if (blue && !/^(grave|catacombs|dusk|castle|mine|frozen)$/.test(f)) continue;
            n = n % 7 === 5 ? n + 3 : n + 1;
            await step(`enter ${f}${blue ? ' blue' : ''}`, `G.Run.blueForce = ${blue}; G.Sky.force = null; return 1`, 0);
            await enter(f, 'combat', n);
            want.push(f); got.push(await step(`in ${f}${blue ? ' blue' : ''}`, 'return G.world.field', 1500));
            // the area's foes come and fight (god mode), then all fall; the clear: the mini shop, the boon screen
            await step(`fight ${f}`, 'G.game.dev = { god: true, speed: 1 }; return G.enemies.list.length', 4500);
            await step(`clear ${f}`, "WP.killAll('bullet'); if (!G.game.areaCleared) G.game.clearArea({}); return 1", 3500);
            await step(`boon ${f}`, "G.ui._buffApi && G.ui._buffApi.pick(0); WP.play(); G.player.hp = G.player.stats.maxHp * 0.3; return 1", 1500);
          }
        }
        await step('blue off', 'G.Run.blueForce = null; return 1', 0);
        // the weathers of each field with a sky (each mood forced, the area entered again)
        let skies = 0;
        for (const f of info.fields) {
          const moods = (info.moods[f] || []).slice(1);
          for (const m of moods) { n = n % 7 === 5 ? n + 3 : n + 1; await step(`sky ${f} ${m}`, `G.Sky.force = '${m}'; return 1`, 0); await enter(f, 'combat', n); want.push(f); got.push(await step(`sky ${f} ${m} play`, 'G.enemies.clear(); return G.world.field', 3500)); skies++; }
        }
        await step('sky off', 'G.Sky.force = null; return 1', 0);
        ran = seen(got, want, `${info.fields.length} fields entered, fought and cleared, and ${skies} weathers`);
      } else if (g === 'guns') {
        await enter('dusk', 'combat', 30); await step('guns setup', 'G.enemies.clear(); G.game.objective = null; G.game.waves = null; WP.inert(WP.foe("brute_normal", 9)); return 1', 600);
        const got = [];
        for (const id of info.arch) {
          got.push(await step('gun ' + id, `WP.gun('${id}'); return G.player.weapon.id`, 600));
          await step('gun ' + id + ' fire', 'G.player.weapon.mag = 99; return WP.hold(0, 900)', 300);
          await step('gun ' + id + ' reload', "G.player.weapon.mag = 0; return WP.key('KeyR', 80)", 2500);
          await step('gun ' + id + ' ads', 'G.input.mouse[2] = true; G.player.weapon.mag = 99; await WP.wait(500); await WP.hold(0, 500); G.input.mouse[2] = false; return 1', 400);
        }
        for (const o of info.optics) {
          await step('optic ' + o, `const d = G.WEAPONS.find((w) => w.id !== 'starter' && G.attOk(G.ATT_BY_ID['${o}'], { def: w, id: w.id })) || G.WEAPON_BY_ID.n_scout; WP.gun(d.id, { optic: '${o}' }); return d.id`, 600);
          await step('optic ' + o + ' ads', 'G.input.mouse[2] = true; G.player.weapon.mag = 99; await WP.wait(700); await WP.hold(0, 300); await WP.wait(400); G.input.mouse[2] = false; return 1', 500);
        }
        ran = seen(got, info.arch, `${info.arch.length} kinds of gun held, and ${info.optics.length} sights`);
      } else if (g === 'atts') {
        await enter('battlefield', 'combat', 31); await step('atts setup', 'G.enemies.clear(); G.game.objective = null; G.game.waves = null; WP.inert(WP.foe("brute_normal", 9)); return 1', 600);
        const got = [];
        for (const a of info.atts) {
          got.push(await step('att ' + a, `const at = G.ATT_BY_ID['${a}']; const d = G.WEAPONS.find((w) => w.id !== 'starter' && G.attOk(at, { def: w, id: w.id })); if (!d) return 'no gun'; WP.gun(d.id, { [at.slot]: '${a}' }); return G.player.weapon.atts[at.slot]`, 500));
          await step('att ' + a + ' fire', 'G.player.weapon.mag = 99; G.input.mouse[2] = true; await WP.wait(400); await WP.hold(0, 500); G.input.mouse[2] = false; return 1', 400);
        }
        ran = seen(got, info.atts, `${info.atts.length} attachments fitted`);
      } else if (g === 'melee') {
        await enter('grave', 'combat', 32); await step('melee setup', 'G.enemies.clear(); G.game.objective = null; G.game.waves = null; WP.inert(WP.foe("brute_normal", 2.2)); return 1', 600);
        const got = [];
        for (const id of info.melee) {
          got.push(await step('melee ' + id, `const P = G.player; P.melee = G.weapons.makeMelee('${id}'); if (P.meleeMode) G.weapons.melee.equip(true); else G.weapons.setMelee(); return P.meleeMode ? P.melee.id : 'not held'`, 700));
          await step('melee ' + id + ' swing', 'await WP.hold(0, 120); await WP.wait(700); await WP.hold(0, 900); await WP.wait(500); await WP.key("KeyR", 600); return 1', 600);
        }
        await step('melee off', "G.player.meleeMode = false; G.weapons.equip(true); return 1", 300);
        ran = seen(got, info.melee, `${info.melee.length} melee weapons held`);
      } else if (g === 'items') {
        await enter('castle', 'combat', 33); await step('items setup', 'G.enemies.clear(); G.game.objective = null; G.game.waves = null; return 1', 300);
        for (const id of info.items) {
          await step('item ' + id, `WP.reset(); const P = G.player; P.hp = P.stats.maxHp * 0.5; G.Inv.give(P, 'item', '${id}', 2); G.abilities.useItemId('${id}'); return G.ItemAnim.busy()`, 3000);
        }
        ran = [info.items.length > 0, `${info.items.length} items used`];
      } else if (g === 'grenades') {
        await enter('hamlet', 'combat', 34); await step('gren setup', 'G.enemies.clear(); G.game.objective = null; G.game.waves = null; return 1', 300);
        const got = [];
        for (const id of info.grens) {
          got.push(await step('gren ' + id, `WP.reset(); WP.foe('brute_normal', 9); const P = G.player; G.Inv.give(P, 'item', '${id}', 3); P.grenadeSel = '${id}'; G.GrenHold.toggle(); await WP.wait(600); const held = G.GrenHold.active(); G.input.mpressed[0] = true; return held ? '${id}' : 'not held'`, 4000));
        }
        ran = seen(got, info.grens, `${info.grens.length} throwables held and thrown`);
      } else if (g === 'skills') {
        await enter('battlefield', 'combat', 35); await step('skills setup', 'G.enemies.clear(); G.game.objective = null; G.game.waves = null; return 1', 300);
        const all = [...info.skills, ...info.ults], got = [];
        for (const id of all) {
          got.push(await step('cast ' + id, `WP.reset(); WP.inert(WP.foe('brute_normal', 8)); WP.foe('imp_normal', 10); await WP.wait(250); return WP.cast('${id}')`, 800));
          await step('cast ' + id + ' go', 'G.input.mpressed[0] = true; return 1', 2600);
        }
        ran = seen(got, all, `${info.skills.length} skills and ${info.ults.length} ultimates cast`);
      } else if (g === 'foes') {
        const at = async (f) => { await enter(f, 'combat', 36); await step('foes setup', 'G.enemies.clear(); G.game.objective = null; G.game.waves = null; return 1', 300); };
        await at('battlefield'); let field = null;
        const srcs = [['bullet'], ['fire', 'fire'], ['ice', 'ice'], ['volt', 'volt'], ['explosion'], ['melee']];
        let k = 0; const got = [];
        // (a field's own foe in its field: its body and its shaders are made with that area's - warmup.js W.later)
        const some = process.env.SHADER_FOES && new RegExp(process.env.SHADER_FOES), order = info.foes.filter((id) => !some || some.test(id)).sort((a, b) => (info.home[a] || '').localeCompare(info.home[b] || ''));
        for (const id of order) {
          if (left(id)) { k++; continue; }
          if (info.home[id] && info.home[id] !== field) await at(field = info.home[id]);
          const [src, el] = srcs[k++ % srcs.length];
          got.push(await step('foe ' + id, `WP.reset(); const e = WP.foe('${id}', 6); return e ? e.def.id : 'none'`, 2600));
          await step('foe ' + id + ' dies', `WP.killAll('${src}', ${el ? `'${el}'` : 'undefined'}); return 1`, 1600);
        }
        { const ran_ = order.filter((id) => !left(id)); ran = seen(got, ran_, `${ran_.length} foes brought out and killed`); }
      } else if (g === 'bosses') {
        let n = 42; const got = [];
        for (const id of info.bosses) {
          if (left(id)) { n += 7; continue; }
          await step('boss ' + id, `G.bosses._fa = G.bosses._fa || G.bosses.forArea; G.bosses.forArea = () => '${id}'; return 1`, 0);
          n += 7; await enter(info.own[id] || 'grave', 'boss', n); // (a field's own guardian in that field: its shaders are made with that area's)
          await step('boss ' + id + ' gate', 'const P = G.player, w = G.world; P.pos.set(w.bossGate ? w.bossGate.x : w.W / 2, P.pos.y, (w.ledgeZ ? w.ledgeZ - 3 : w.arenaD - 5)); return 1', 3200);
          // (on a page whose frames come slowly the guardian takes longer to wake: waited for, up to 15 s)
          got.push(await step('boss ' + id + ' fight', 'for (let i = 0; i < 150 && !G.bosses.active; i++) await new Promise((r) => setTimeout(r, 100)); return G.bosses.active ? G.bosses.active.def.id : "none"', 6000));
          await step('boss ' + id + ' dies', 'const b = G.bosses.active; if (b) { b.hp = 0; } return 1', 5000);
          await step('boss ' + id + ' after', 'G.ui._buffApi && G.ui._buffApi.pick(0); WP.play(); return 1', 1000);
        }
        await step('bosses off', 'if (G.bosses._fa) G.bosses.forArea = G.bosses._fa; return 1', 0);
        ran = seen(got, info.bosses.filter((id) => !left(id)), `${info.bosses.length} guardians fought`);
      } else if (g === 'duel') {
        let n = 300; const got = [];
        for (const id of info.duels) {
          await step('duel ' + id, `G.bosses._fa = G.bosses._fa || G.bosses.forArea; G.bosses.forArea = () => '${id}'; return 1`, 0);
          n += 7; await enter('grave', 'boss', n);
          await step('duel ' + id + ' gate', 'const P = G.player, w = G.world; P.pos.set(w.bossGate ? w.bossGate.x : w.W / 2, P.pos.y, (w.ledgeZ ? w.ledgeZ - 3 : w.arenaD - 5)); return 1', 3200);
          await step('duel ' + id + ' awake', 'for (let i = 0; i < 150 && !G.bosses.active; i++) await new Promise((r) => setTimeout(r, 100)); return G.bosses.active ? G.bosses.active.def.id : "none"', 1500);
          // (the call at 70%: the ring, the banner, the guide; then its fight - the blows flash gold - for a few seconds)
          got.push(await step('duel ' + id + ' called', 'const b = G.bosses.active; if (!b || !b.duelSt) return "none"; b.duelSt.wg = 0; b.hp = b.maxHp * 0.69; for (let i = 0; i < 50 && !G.Duel.cur; i++) await new Promise((r) => setTimeout(r, 100)); return G.Duel.cur ? b.def.id : "no duel"', 9000));
          await step('duel ' + id + ' parry', 'const D = G.Duel, d = D.cur; if (!d) return "none"; for (let i = 0; i < 40 && !d.combo; i++) await new Promise((r) => setTimeout(r, 100)); const s = d.combo && d.combo.list.find((x) => !x.done && !x.parried); if (s) { s.parried = true; D.parried(d, s, true); } return s ? "parried" : "no blow"', 900);
          await step('duel ' + id + ' break', 'if (G.Duel.cur) G.Duel.breakIt(); return 1', 2500);
          // (the second at 35%, left to run out: the gauge stays on as a shield, then is broken through)
          await step('duel ' + id + ' second', 'const b = G.bosses.active; if (b && b.duelSt) { b.duelSt.stunT = 0; b.duelSt.wg = 0; b.hp = b.maxHp * 0.34; } return 1', 3000);
          await step('duel ' + id + ' out', 'if (G.Duel.cur) G.Duel.finish(false); return 1', 1500);
          await step('duel ' + id + ' shield', 'const b = G.bosses.active; if (b && b.duelSt && b.duelSt.wg > 0) b.hp = b.hp - b.duelSt.wg * 10; return 1', 1500);
          await step('duel ' + id + ' dies', 'const b = G.bosses.active; if (b) { if (b.duelSt) b.duelSt.wg = 0; b.hp = 0; } return 1', 5000);
          await step('duel ' + id + ' after', 'G.ui._buffApi && G.ui._buffApi.pick(0); WP.play(); return 1', 1000);
        }
        await step('duels off', 'if (G.bosses._fa) G.bosses.forArea = G.bosses._fa; return 1', 0);
        ran = seen(got, info.duels, `${info.duels.length} duels called, fought, broken and run out`);
      } else if (g === 'gl') {
        await enter('dusk', 'combat', 37); await step('gl setup', 'G.enemies.clear(); G.game.objective = null; G.game.waves = null; return 1', 300);
        let shots = 0, tries = 0;
        for (const gl of ['q_thumper', 'q_frost', 'q_pandemonium']) for (const id of info.grens) {
          tries++;
          const r = await step(`gl ${gl} ${id}`, `WP.reset(); WP.foe('brute_normal', 10); const P = G.player, w = WP.gun('${gl}'); w.glg = true; G.Inv.give(P, 'item', '${id}', 3); P.grenadeSel = '${id}'; await WP.wait(400); w.mag = Math.max(w.mag, 2); const m0 = w.mag; G.weapons.shoot(w, G.weapons.stats(w)); return w.mag < m0 ? 'shot' : 'no shot'`, 3000);
          if (r === 'shot') shots++;
        }
        ran = [shots === tries, `${shots} of ${tries} throwables fired from the 3 grenade launchers`];
      } else if (g === 'status') {
        await enter('catacombs', 'combat', 38); await step('status setup', 'G.enemies.clear(); G.game.objective = null; G.game.waves = null; return 1', 300);
        for (const el of [null, 'fire', 'ice', 'volt', 'water', 'earth', 'poison', 'bleed', 'curse', 'dark']) {
          await step('hurt ' + (el || 'plain'), `WP.reset(); const P = G.player; G.game.dev = { speed: 1 }; P.invulnT = 0; P.os = 0; P.hp = P.stats.maxHp; G.combat.damagePlayer(30, { src: 'melee'${el ? `, el: '${el}'` : ''} }); P.invulnT = 0; G.combat.damagePlayer(30, { src: 'bullet'${el ? `, el: '${el}'` : ''} }); G.game.dev = { god: true, speed: 1 }; return P.hp`, 2200);
        }
        await step('low hp', 'const P = G.player; P.hp = P.stats.maxHp * 0.12; return 1', 2000);
        // (a blow first; what the earlier groups gave can still hold it - 不屈, the phoenix, a guard: then the end of player.js onLethal)
        const died = await step('death', "const P = G.player; P.revives = 1; G.game.dev = { speed: 1 }; P.invulnT = 0; P.os = 0; P.hp = 1; G.combat.damagePlayer(9999, { src: 'melee' }); if (!P.dead) { P.hp = 0; P.dead = true; P.deathT = 0; G.game.playerDied(); } return G.player.dead ? 'down' : G.game.state", 4500);
        await step('revive', "const b = document.querySelector('#screens button.primary, #screens .btn.primary'); if (b) b.click(); return G.game.state", 300);
        await settle(); await step('after revive', 'G.game.dev = { god: true, speed: 1 }; WP.play(); return 1', 1500);
        ran = [died === 'down', 'hurt by 10 elements, then down (' + died + ')'];
      } else if (g === 'anoms') {
        // each anomaly of the depths, the only one there is to draw, in the next area whose seed draws one (0.3: the least chance the depths
        // have, depth.js D.startArea): entered, fought in, the area cleared (the darkness lifts)
        let n = 60; const got = [], want = ['darkness', 'meteor', 'stalker', 'miasma'];
        let dark = '';
        await p.eval('WP.anoms = true; 1');
        for (const id of want) {
          await step('anom ' + id, `const D = G.Depth; D._A = D._A || D.ANOMS; D.ANOMS = D._A.filter((a) => a.id === '${id}'); return 1`, 0);
          n = await p.eval(`(() => { let a = ${n + 1}; while (a < ${n + 80} && new G.RNG((G.game.seed ^ G.U.hashStr('anom' + a + 'combat')) >>> 0).next() >= 0.3) a++; return a; })()`); await enter('grave', 'combat', n);
          got.push(await step('anom ' + id + ' in', "const A = G.Depth.cur; if (A && A.stalkT) A.stalkT = 2; return A ? A.list.join(',') : 'none'", 6000));
          if (id === 'darkness') {
            // (in the dark the hands and what they hold are drawn without the reflections: each kind of thing held once. WP.reset takes
            // the foes away, so the waves ran out and the area cleared itself part way, and the darkness lifted: no objective until the clear)
            await step('dark hold', 'G.game.objective = null; G.game.waves = null; return 1', 0);
            await step('dark gun', "WP.inert(WP.foe('brute_normal', 9)); const w = WP.gun('a_ranger', { optic: 'o_4x' }); w.mag = 99; await WP.hold(0, 500); G.input.mouse[2] = true; await WP.wait(500); G.input.mouse[2] = false; return 1", 800);
            for (const a of info.arch) await step('dark gun ' + a, `WP.gun('${a}'); G.player.weapon.mag = 99; await WP.hold(0, 300); return 1`, 500);
            for (const m of info.melee) await step('dark melee ' + m, `const P = G.player; P.melee = G.weapons.makeMelee('${m}'); if (P.meleeMode) G.weapons.melee.equip(true); else G.weapons.setMelee(); await WP.wait(300); await WP.hold(0, 120); return 1`, 700);
            await step('dark melee off', "G.player.meleeMode = false; G.weapons.equip(true); return 1", 300);
            for (const it of info.items) await step('dark item ' + it, `WP.reset(); WP.anoms = true; const P = G.player; P.hp = P.stats.maxHp * 0.5; G.Inv.give(P, 'item', '${it}', 2); G.abilities.useItemId('${it}'); return 1`, 2600);
            for (const gr of info.grens) await step('dark throw ' + gr, `WP.reset(); const P = G.player; G.Inv.give(P, 'item', '${gr}', 3); P.grenadeSel = '${gr}'; G.GrenHold.toggle(); await WP.wait(500); G.input.mpressed[0] = true; return 1`, 3000);
            for (const sk of [...info.skills, ...info.ults]) { await step('dark cast ' + sk, `WP.reset(); await WP.wait(150); return WP.cast('${sk}')`, 600); await step('dark cast ' + sk + ' go', 'G.input.mpressed[0] = true; return 1', 1600); }
            dark = await step('dark still', "return G.Depth.cur && G.Depth.cur.dark ? 'dark' : 'lifted?'", 300);
          }
          await step('anom ' + id + ' clear', "WP.killAll('bullet'); if (!G.game.areaCleared) G.game.clearArea({}); return 1", 3500);
          await step('anom ' + id + ' boon', 'G.ui._buffApi && G.ui._buffApi.pick(0); WP.play(); return 1', 1200);
        }
        await step('anoms off', 'const D = G.Depth; if (D._A) D.ANOMS = D._A; WP.anoms = false; return 1', 0);
        const s = seen(got.map((x, i) => (String(x).split(',').includes(want[i]) ? want[i] : x)), want, 'the 4 anomalies');
        ran = [s[0] && dark === 'dark', s[1] + ', the darkness still dark after all was held in it (' + dark + ')'];
      } else if (g === 'world') {
        await enter('castle', 'combat', 39); await step('world setup', 'G.enemies.clear(); G.game.objective = null; G.game.waves = null; return 1', 300);
        for (const tier of [0, 1, 2, 3, 4]) await step('chest ' + tier, `const P = G.player, w = G.world, f = WP.fwd(); G.Props.chest(w, P.pos.x + f.x * 2.2, P.pos.z + f.z * 2.2, P.pos.y, Math.atan2(-f.x, -f.z) + Math.PI, ${tier}); const c = w.interactables[w.interactables.length - 1]; for (let j = 0; j < w.deferred.length; j++) w.deferred[j](G.scene); w.deferred.length = 0; await WP.wait(400); if (c && c.cont) G.InvUI.open(c.cont, c); return c && c.type`, 1500);
        await step('chest close', 'G.InvUI.close(); WP.play(); return 1', 500);
        // the foe with a skill (each of its skills, armed and let go)
        for (const id of info.fsk) await step('foeskill ' + id, `WP.reset(); const e = WP.foe('brute_normal', 9); if (e && G.FoeSkill.arm) { G.FoeSkill.arm(e, '${id}'); if (e.fsk) e.fsk.cd = 0; } return e && e.fsk ? e.fsk.id : 'no'`, 3500);
        await step('foeskill drop', `WP.killAll('bullet'); return 1`, 1500);
        // the skill stone: dropped, then taken
        await step('stone', "const P = G.player; const at = P.pos.clone().addScaledVector(WP.fwd(), 2); G.SkillStone.drop('sk_fireball' in G.SKILL_BY_ID ? 'sk_fireball' : G.SKILLS[0].id, at); return 1", 1500);
        const stone = await step('stone take', "const t = (G.SkillStone.list || []).find((x) => x.landed && !x.gone && !x.locked); if (t) G.SkillStone.take(t); return t ? 'taken' : 'none'", 2000);
        // the 秘伝の書 (one owed: as after a guardian): dropped, landed, picked and opened between the hands, its choice taken
        await step('tome', 'const C = G.Classes, R = G.Run; C._pd = C._pd || C.perkDue; C.perkDue = () => 2; R._il = R._il || R.isLast; R.isLast = () => false; G.player.perks = []; const P = G.player; G.Tome.drop(P.pos.clone().addScaledVector(WP.fwd(), 2)); for (let i = 0; i < 40 && !(G.Tome.list || []).some((x) => x.landed && !x.gone); i++) await WP.wait(100); return 1', 300);
        const tome = await step('tome pick', "const t = (G.Tome.list || []).find((x) => x.landed && !x.gone); return t ? (G.Tome.pick(t) ? 'picked' : 'not picked') : 'none'", 3200);
        await step('tome choose', "const a = G.ui._buffApi; if (a) a.pick(0); await WP.wait(1800); const C = G.Classes, R = G.Run; if (C._pd) { C.perkDue = C._pd; C._pd = null; } if (R._il) { R.isLast = R._il; R._il = null; } WP.play(); return 1", 600);
        // the shrine of trial
        await step('shrine', 'G.Shrine._pl = G.Shrine._pl || G.Shrine.planned; G.Shrine.planned = () => true; return 1', 0);
        await enter('grave', 'combat', 40);
        const shrine = await step('shrine near', "const st = G.Shrine.st; if (!st) return 'no shrine'; const P = G.player, c = st.spot.C; P.pos.set(c.x + 2, P.pos.y, c.z + 2); return 'ok'", 1500);
        await step('shrine begin', "G.Shrine.begin(0, G.Shrine.me()); return G.Shrine.st && G.Shrine.st.phase", 6000);
        for (let k = 1; k <= 3; k++) await step('shrine waves ' + k, "WP.killAll('bullet'); return G.Shrine.st && G.Shrine.st.phase", 4000);
        await step('shrine off', 'if (G.Shrine._pl) G.Shrine.planned = G.Shrine._pl; return 1', 0);
        // the merchant's area, a forge, a shrine room
        for (const kind of ['shop', 'forge', 'alchemy', 'shrine', 'event']) { await enter('grave', kind, kind === 'shop' ? 41 + 5 : 41); await step('room ' + kind, 'G.enemies.clear(); return 1', 2500); }
        ran = [stone === 'taken' && tome === 'picked' && shrine === 'ok', `5 chests, ${info.fsk.length} foe skills, the stone ${stone}, the tome ${tome}, the shrine ${shrine}, 5 rooms`];
      } else if (g === 'ui') {
        await enter('grave', 'combat', 47); await step('ui setup', 'G.enemies.clear(); G.game.objective = null; G.game.waves = null; return 1', 300);
        let opened = 0;
        for (let i = 0; i < 3; i++) {
          if (await step('inventory ' + i, 'G.InvUI.open(null); return G.InvUI.isOpen ? (G.InvUI.isOpen() ? "open" : "shut") : "open"', 1500) === 'open') opened++;
          await step('inventory close ' + i, 'G.InvUI.close(); WP.play(); return 1', 600);
        }
        await step('inventory guns', "const P = G.player; P.weapons[0] = G.weapons.make('a_ranger'); P.weapons[0].atts.optic = 'o_4x'; P.weapons[1] = G.weapons.make('g_breacher'); G.InvUI.open(null); return 1", 1500);
        await step('inventory close', 'G.InvUI.close(); WP.play(); return 1', 500);
        await step('pause', 'G.game.state = "paused"; G.ui.pause(); return 1', 1200);
        await step('settings', 'G.ui.settings(() => G.ui.pause()); return 1', 1200);
        await step('codex', 'G.ui.clearScreen(); G.Codex && G.Codex.open(() => G.ui.pause()); return 1', 1500);
        await step('ui close', 'G.ui.clearScreen(); WP.play(); return 1', 600);
        ran = [opened === 3, `the inventory opened ${opened} of 3 times, the pause, the settings, the codex`];
      }
      await report(g, gt0, ran);
      const s = Math.round((Date.now() - tg) / 1000); times.push(g + ' ' + s + 's'); console.log(`      (${g}: ${s} s)`);
    }
    check(!errs.length, 'the steps ran without an error ' + errs.slice(0, 4).join(' | ').slice(0, 400));
    check(!p.errs.length, 'no page errors ' + p.errs.slice(0, 3).join(' | ').slice(0, 400));
  } catch (e) { console.error(e); fails.push(String(e)); }
  finally { await ch.close(); srv.close(); }
  console.log(`\n(time: ${Math.round((Date.now() - T0) / 1000)} s - ${times.join(', ')})`);
  console.log(fails.length ? `SHADER TEST FAILED (${fails.length})` : 'SHADER TEST PASSED');
  process.exit(fails.length ? 1 : 0);
})();
