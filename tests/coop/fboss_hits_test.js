'use strict';
// The fields' own guardians (js/fboss_*.js) struck by a guest, two pages: the host and a guest. Sound off.
//  1. each guardian, at ease and at what makes it take more or less (staggered, its spade stuck, its shield up, set hard ...): one blow of the
//     host's (solo's own sums) and the same blow of the guest's take the same off it, and the number the guest is shown is what it took;
//  2. from behind: by where the one who struck stands, not the host;
//  3. what is shot to stop it is counted from the guest's blows alone: the standard, the wings, the cold, the crows;
//  4. an arm, a shield arm and the tongue shot off by the guest and grown again: the guest's blows land in full on them again;
//  5. a blow that sets off a second one on the same body is not sent up twice;
//  6. no errors on either page.
// The guardians take turns in one hall, held still by the test but for 3.
//   COOP_PORT=9985 node tests/coop/fboss_hits_test.js      (ROOT=<another copy of the game>; ONLY=gate,mine: some of them)
const path = require('path');
const { serve, launch, sleep } = require('./cdp');
const ROOT = process.env.ROOT ? path.resolve(process.env.ROOT) : path.resolve(__dirname, '..', '..');
const PORT = +process.env.COOP_PORT || 9985, N = 5;
// each case: what it is called, which part, which of its places, what the host's guardian is put to (b the guardian), where the two stand
// ('front' of it, 'back', or 'split': the guest behind and the host before it)
const part = { main: 'b.parts.indexOf(b.main)' };
const P = (js) => `b.parts.indexOf(${js})`;
const CASES = {
  mall: { ease: 'b.stunT = 0; b.bOut = 0', list: [['body', part.main, 'body'], ['leg', part.main, 'limb'], ['zip', part.main, 'zip', '', 'back'], ['bunch', P('b.bunch'), 'core'], ['bared', part.main, 'body', 'b.phase = 3'], ['staggered', part.main, 'body', "b.state = 'stun'; b.stunT = 9"]] },
  twister: { ease: 'b.stunT = 0; b.J.sig2.position.y = 0', list: [['body', part.main, 'body'], ['arm', part.main, 'arm'], ['light', part.main, 'core'], ['light, all thrown apart', part.main, 'core', 'b.J.sig2.position.y = 1'], ['house front', P('b.wall'), 'body'], ['shed', part.main, 'body', 'b.phase = 3'], ['staggered', part.main, 'body', "b.state = 'stun'; b.stunT = 9"]] },
  backroom: { ease: 'b.stunT = 0; b.hid = 0; b.lampOut = 0', list: [['body', part.main, 'body'], ['leg', part.main, 'leg'], ['bared', part.main, 'body', 'b.phase = 3'], ['light', P('b.lamp'), 'core'], ['light, crying out', P('b.lamp'), 'core', "b.act = { k: 'shriek', t: 0, wind: 9 }"], ['staggered', part.main, 'body', "b.state = 'stun'; b.stunT = 9"]] },
  battlefield: { ease: 'b.dazeT = 0', list: [['body', part.main, 'body'], ['body, staggered', part.main, 'body', 'b.dazeT = 9'], ['neck, staggered', part.main, 'head', 'b.dazeT = 9'], ['the standard', part.main, 'flag']] },
  castle: { ease: 'b.windT = 0', list: [['body', part.main, 'body'], ['out of breath', part.main, 'body', 'b.windT = 9']] },
  catacombs: { ease: 'b.lampOpen = 0', list: [['body', part.main, 'body'], ['head', P('b.headP'), 'head'], ['head, fangs open', P('b.headP'), 'head', 'b.lampOpen = 9']] },
  dusk: { ease: 'b.stuck = false', list: [['body', part.main, 'body'], ['bell stuck', part.main, 'body', 'b.stuck = true'], ['back, bell stuck', part.main, 'body', 'b.stuck = true', 'back']] },
  gate: { ease: 'b.stuck = b.wallOn = false', list: [['body', part.main, 'body'], ['ram hauled back', part.main, 'body', 'b.stuck = true'], ['shield wall', part.main, 'body', 'b.wallOn = true'], ['back, shield wall', part.main, 'body', 'b.wallOn = true', 'back'], ['the guest alone behind it', part.main, 'body', 'b.wallOn = true', 'split']] },
  grave: { ease: 'b.stuck = false', list: [['body', part.main, 'body'], ['spade stuck', part.main, 'body', 'b.stuck = true'], ['down', part.main, 'body', "b.state = 'stunned'"], ['coffin, down', P('b.cofP'), 'body', "b.state = 'stunned'"], ['lantern', P('b.lantern'), 'head']] },
  snowpeak: { ease: "b.state = 'fight'; b.downT = 0", list: [['body', part.main, 'body'], ['the crack in its mask', part.main, 'core'], ['its head', part.main, 'head'], ['its head, half the mask gone', part.main, 'head', 'b.J.mask[1].visible = false'], ['ice', part.main, 'ice'], ['the shoulder', part.main, 'plateL'], ['the shoulder, bare', part.main, 'plateL', 'b.J.plates[0].visible = false'], ['leg', part.main, 'leg'], ['the crack, down', part.main, 'core', "b.state = 'down'; b.downT = 9"], ['body, down', part.main, 'body', "b.state = 'down'; b.downT = 9"]] },
  frozen: { ease: '0', list: [['body', part.main, 'body'], ['down', part.main, 'body', "b.state = 'stunned'"], ['heart, down', P('b.heartP'), 'head', "b.state = 'stunned'"], ['ice on its chest', P('b.chestP'), 'head']] },
  mine: { ease: 'b.pc.jaw = 0', list: [['body', part.main, 'body'], ['dazed', part.main, 'body', "b.state = 'dazed'"], ['mouth open', P('b.headP'), 'head', 'b.pc.jaw = 1'], ['sac, dazed', P('b.sacP'), 'body', "b.state = 'dazed'"]] },
  shaft: { ease: 'b.alt = 8.5', list: [['body', part.main, 'body'], ['wing', part.main, 'wing'], ['fallen', part.main, 'body', "b.state = 'down'"], ['on the floor', part.main, 'body', "b.act = { id: 'x', t: 0, ground: true }"]] },
  neon: { ease: 'b.stunT = b.hotT = 0; b.wall = null; b.J.sig.position.y = 0.7', list: [['body', part.main, 'body'], ['cells', part.main, 'cell'], ['cells, on a wall', part.main, 'cell', 'b.wall = {}; b.J.sig.position.y = 1.6'], ['gun', part.main, 'gun'], ['gun, too hot', part.main, 'gun', "b.state = 'hot'; b.hotT = 9"], ['limb', part.main, 'limb'], ['bared', part.main, 'body', 'b.phase = 3'], ['staggered', part.main, 'body', "b.state = 'stun'; b.stunT = 9"]] },
  plant: { ease: '0', list: [['body', part.main, 'body'], ['core, cooling', part.main, 'core', "b.state = 'cool'"], ['transformer, stunned', part.main, 'xfmr', "b.state = 'stun'"], ['leg', part.main, 'leg'], ['bushing', P('b.insul[0]'), 'body']] },
  station: { ease: 'b.stunT = b.coolT = 0; b.A.sh = 0', list: [['body', part.main, 'body'], ['window, shut', part.main, 'eye'], ['window, open', part.main, 'eye', 'b.A.sh = 1'], ['window, overheated', part.main, 'eye', "b.state = 'cool'"], ['body, slack', part.main, 'body', "b.state = 'stun'"], ['arm', part.main, 'arm'], ['radiator', P('b.rads[0]'), 'body']] },
  sanctum: { ease: '0', list: [['body', part.main, 'body'], ['body, a statue', part.main, 'body', "b.state = 'statue'"], ['face, light gathering', part.main, 'core', "b.act = { k: 'radiance', t: 0, wind: 9 }"], ['wing root, stunned', part.main, 'wroot', "b.state = 'stun'"]] },
  pillars: { ease: 'b.stunT = b.revealT = 0; b.tongueHp = 1', list: [['body', part.main, 'body'], ['dazed', part.main, 'body', 'b.stunT = 9'], ['belly, found', P('b.weak'), 'body', 'b.revealT = 9'], ['tongue', P('b.tg'), 'body', TONGUE()]] },
  foundry: { ease: 'b.cooled = false; b.heat = 1', list: [['body', P('b.body'), 'body'], ['body, set hard', P('b.body'), 'body', 'b.cooled = true'], ['a split', P('b.cracks[0].p'), 'body', 'b.cooled = true'], ['heart', P('b.heart'), 'body']] },
  flooded: { ease: 'b.setFlag(0, false); ARM.c3n.visible = true', list: [['body', part.main, 'body'], ['head down', part.main, 'body', 'b.setFlag(0, true)'], ['eye, head down', part.main, 'head', 'b.setFlag(0, true)'], ['arm', P('ARM.part'), 'body'], ['arm lying where it struck', P('ARM.part'), 'body', 'ARM.c3n.visible = false']] },
  halls: { ease: 'b.setFlag(2, false)', list: [['body', part.main, 'body'], ['helm', part.main, 'head'], ['shield arm', P('ARM.part'), 'body'], ['shield arm, shield up', P('ARM.part'), 'body', 'b.setFlag(2, true)'], ['another arm', P("b.arms.find((a) => a.key !== 'D').part"), 'body']] },
  fightpit: { ease: 'for (const w of b.W) w.open = w.stun = 0', list: [['the heavy one', 'b.parts.indexOf(b.W[0].part)', 'body'], ['the quick one', 'b.parts.indexOf(b.W[1].part)', 'body'], ['the shield', 'b.parts.indexOf(b.W[0].part)', 'shield'], ['the quick one, out of breath', 'b.parts.indexOf(b.W[1].part)', 'body', 'b.W[1].open = 9'], ['the heavy one, dazed', 'b.parts.indexOf(b.W[0].part)', 'body', 'b.W[0].stun = 9']] },
  library: { ease: 'b.stunT = 0; b.bookOut = 0', list: [['body', part.main, 'body'], ['head', part.main, 'head'], ['arm', part.main, 'leg'], ['blindfold off', part.main, 'body', 'b.phase = 3'], ['catalogue', P('b.book'), 'core'], ['catalogue, wide open', P('b.book'), 'core', "b.act = { k: 'volley', t: 0, wind: 9 }"], ['staggered', part.main, 'body', "b.state = 'stun'; b.stunT = 9"]] },
  shroom: { ease: "b.state = 'fight'; b.stunT = 0; b.ventT = 0", list: [['body', part.main, 'body'], ['leg', part.main, 'leg'], ['arm', part.main, 'arm'], ['the cap, shut', part.main, 'cap'], ['the heart, open', part.main, 'core', 'b.ventT = 9'], ['hung over', part.main, 'core', "b.state = 'stun'; b.stunT = b.stunN = 9"]] },
  glitch: { ease: "b.state = 'fight'; b.stunT = 0; b.ventT = 0", list: [['body', part.main, 'body'], ['leg', part.main, 'leg'], ['arm', part.main, 'arm'], ['the heart, open', part.main, 'core', 'b.ventT = 9'], ['on its knee', part.main, 'core', "b.state = 'stun'; b.stunT = b.stunN = 9"]] },
  highrise: { ease: 'b.stunT = 0; b.ventT = 0; b.J.sig2.position.x = 0', list: [['body', part.main, 'body'], ['track', part.main, 'track'], ['shear', part.main, 'arm'], ['engine, doors open', part.main, 'core', "b.J.sig2.position.x = 2"], ['ball arm', P('b.armP'), 'body'], ['stopped', part.main, 'core', "b.state = 'stun'; b.stunT = b.stunN = 9; b.J.sig2.position.x = 2"]] },
  hamlet: { ease: '0', list: [['body', part.main, 'body'], ['the split in its chest', part.main, 'heart'], ['a crow', part.main, 'crow']] },
  jukai: { ease: "b.state = 'fight'; b.stuckT = 0", list: [['body', part.main, 'body'], ['the knot in its chest', part.main, 'core'], ['its side', part.main, 'side'], ['its side, torn open', part.main, 'side', 'b.J.flap.visible = false'], ['antler', part.main, 'antler'], ['leg', part.main, 'leg'], ['the knot, its antlers stuck', part.main, 'core', "b.state = 'stuck'; b.stuckT = 9"], ['body, stuck', part.main, 'body', "b.state = 'stuck'; b.stuckT = 9"]] },
};
function TONGUE() { return 'b.tongueHp = 1; b.tg.alive = true; b.J.tongue.forEach((n) => { n.visible = true; })'; }
const ARM = "const ARM = b.arms && (b.arms.find((a) => a.key === 'D') || b.arms.find((a) => !a.well && !a.hidden));";
(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000), t0 = Date.now();
  const fails = [], only = (process.env.ONLY || '').split(',').filter(Boolean), want = (f) => !only.length || only.includes(f);
  const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
  try {
    const q = '&local=1&lat=30&jit=10', room = 'F' + Math.random().toString(36).slice(2, 6).toUpperCase();
    const h = await ch.page(`http://127.0.0.1:${PORT}/coop.html?room=${room}&host=1&name=Host${q}`);
    await h.until('window.G && G.Coop && G.Coop.role === "host" && G.game.state === "title"', 90000); await h.booted(); await sleep(300);
    const g = await ch.page(`http://127.0.0.1:${PORT}/coop.html?room=${room}&name=Guest${q}`);
    await g.booted(); await g.until('window.G && G.Coop && G.Coop.id === 1', 90000);
    const J = async (pg, js) => JSON.parse(await pg.eval(`JSON.stringify((() => { const b = G.bosses.active; ${ARM.replace('b.arms &&', 'b && b.arms &&')} ${js} })())`));
    for (const pg of [h, g]) await pg.eval('G.save.data.settings.volume = 0; G.sfx.setVolume && G.sfx.setVolume(0); G.renderer.render = (s, c) => { if (c && c.updateMatrixWorld) c.updateMatrixWorld(); }; G.renderer.compile = () => {}; G.Warm = null; 1');
    await h.eval('G.Coop.begin(); G.game.dev = { god: true, speed: 1 }; 1');
    await g.until('G.game.run && G.game.state === "playing" && G.Coop.fpOk !== undefined', 180000);
    for (const pg of [h, g]) await pg.running(null, 120000);
    // (kept playing, alive, and where the test wants each of them)
    for (const pg of [h, g]) await pg.eval(`G.game.dev = { god: true, speed: 1 }; G.Coop.noBack = true; window.__at = null; setInterval(() => { const GM = G.game, P = G.player; if (GM.state === 'paused' || GM.state === 'modal' || GM.state === 'resuming') { G.ui.clearScreen(); GM.state = 'playing'; } if (!P.dead) P.hp = P.stats.maxHp; if (__at) { P.pos.set(...__at); P.vel.set(0, 0, 0); } }, 15);
      // one blow on part pi, at its place called part: the number shown for it
      window.__hit = (pi, part, amount, o) => { const b = G.bosses.active, p = b.parts[pi], H = p.hitW.filter((x) => (x.part || 'body') === part), at = (H[(o && o.i) || 0] || p.hitW[0]).w.clone(), dn = G.fx.dmgNum; let num = 0; G.player.stats.critChance = 0;
        G.fx.dmgNum = function (w, v) { const n = parseFloat(v); if (n > 0) num += n; return dn.apply(G.fx, arguments); };
        try { G.combat.damageEnemy(p, amount, Object.assign({ src: 'bullet', part, head: part === 'head', pos: at, dir: new THREE.Vector3(0, 0, -1) }, o)); } finally { G.fx.dmgNum = dn; } return num; }; 1`);
    for (const pg of [h, g]) await pg.eval(`G.Run.field = () => 'castle'; G.bosses.forArea = () => G.Run.fixedBoss('castle'); 1`);
    await h.eval(`G.game.area = ${N} - 1; G.game.rewardPending = null; G.game.transitioning = false; G.ui.clearScreen(); G.game.state = 'playing'; 1`);
    await g.eval('G.Coop.fpOk = undefined; G.ui.clearScreen(); G.game.state = "playing"; 1');
    await h.eval(`G.Coop.go(${N}, 'boss'); 1`);
    await g.until(`G.game.area === ${N} && G.game.stage === 'boss' && G.Coop.fpOk !== undefined`, 90000);
    for (const pg of [h, g]) await pg.running(null, 120000);
    // through the door, the fight begun
    for (const pg of [h, g]) await pg.eval(`(() => { const w = G.world, x = w.bossGate ? w.bossGate.x : w.W / 2, z = (w.ledgeZ && !w.slideDoor ? w.ledgeZ - 1 : w.arenaD - 2) + 6.5; __at = [x, w.floorBelow(x, 6, z) + 0.05, z]; return 1; })()`);
    await h.until('G.world._hallOpen === true', 15000).catch(() => {});
    for (const pg of [h, g]) await pg.eval('(() => { const w = G.world, x = w.arenaCenter.x, z = w.arenaD - 7; __at = [x, Math.max(0, w.floorBelow(x, 6, z)) + 0.05, z]; return 1; })()');
    await h.until('G.bosses.active && G.game.bossEngaged', 40000); await g.until('G.bosses.active && G.game.bossEngaged', 20000);

    // a guardian brought in, held still in the middle of the hall, looking down it (+z): its own update left out
    const put = async (field) => {
      await g.eval('G.bosses.clear(); 1');
      const id = await h.eval(`(() => { const BS = G.bosses; BS.clear(); const id = G.Run.fixedBoss('${field}'); const b = BS.start(id, ${N}, G.world); b.update = () => {}; b.state = 'fight'; b.pos.set(G.world.arenaCenter.x, b.pos.y, G.world.arenaCenter.z); b.yaw = 0; b.root.rotation.y = 0; if (!/flooded|pillars/.test('${field}')) b.root.position.set(b.pos.x, b.root.position.y, b.pos.z); b.updateHits(); return id; })()`);
      await g.until(`!!G.bosses.active && G.bosses.active.def.id === '${id}' && G.bosses.active._kPose.some((x) => x)`, 20000);
      return id;
    };
    const stand = async (where) => {
      const p = await J(h, 'return [b.pos.x, b.pos.z];'), at = (s, dx) => `__at = [${p[0] + dx}, 0.05, ${p[1] + s * 8}]; 1`;
      await h.eval(at(where === 'back' ? -1 : 1, 0.6)); await g.eval(at(where === 'back' || where === 'split' ? -1 : 1, -0.6));
    };
    const ease = (f) => h.eval(`(() => { const b = G.bosses.active; ${ARM} b.state = 'fight'; b.act = null; b.phase = 1; ${CASES[f].ease}; b.updateHits(); return 1; })()`);
    // what a blow takes: off the guardian, and off the part when it has health of its own
    const fill = (pi) => h.eval(`(() => { const b = G.bosses.active, p = b.parts[${pi}]; b.hp = b.maxHp; p.alive = true; p.invuln = false; p.hp = p.maxHp; b.hp = b.maxHp; return 1; })()`);
    const read = (pi) => J(h, `const p = b.parts[${pi}]; return [b.maxHp - b.hp, p.maxHp - p.hp];`);
    const blowH = async (pi, pt, k, o) => { await fill(pi); const n = await h.eval(`__hit(${pi}, '${pt}', G.bosses.active.maxHp * ${k}, ${JSON.stringify(o || {})})`); const r = await read(pi); return { b: r[0], p: r[1], n }; };
    const blowG = async (pi, pt, k, o) => {
      await fill(pi); await sleep(220);
      const n = await g.eval(`__hit(${pi}, '${pt}', G.bosses.active.maxHp * ${k}, ${JSON.stringify(o || {})})`);
      await h.until(`(() => { const b = G.bosses.active, p = b.parts[${pi}]; return b.hp < b.maxHp - 0.5 || p.hp < p.maxHp - 0.5; })()`, 2500).catch(() => {});
      await sleep(220); const r = await read(pi); return { b: r[0], p: r[1], n };
    };
    const f2 = (x) => (Number.isFinite(x) ? x.toFixed(3) : String(x));
    // (the host's number of a blow is what the guest is to be shown for its own: an arm hands on only a share of what it takes)
    const same = (H, G2) => { const x = H.b > 0.01 ? G2.b / H.b : NaN, y = H.p > 0.01 ? G2.p / H.p : NaN, r = Number.isFinite(x) ? x : y; return { r, ok: Math.abs(r - 1) < 0.02 && (!Number.isFinite(x) || !Number.isFinite(y) || Math.abs(y - 1) < 0.02), num: G2.n / H.n }; };
    const K1 = 0.0008;
    const table = [];

    // ================= 1, 2: one blow each =================
    for (const f in CASES) {
      if (!want(f)) continue;
      await put(f); let where = null, base = null;
      for (const [name, pjs, pt, js, at] of CASES[f].list) {
        await ease(f); if (js) await h.eval(`(() => { const b = G.bosses.active; ${ARM} ${js}; b.updateHits(); return 1; })()`);
        if ((at || 'front') !== where) { where = at || 'front'; await stand(where); await sleep(300); }
        await sleep(330);
        const pi = await J(h, `return ${pjs};`);
        const a = await blowH(pi, pt, K1), c = await blowG(pi, pt, K1);
        if (!base) base = a;
        if (at === 'split') { const hb = where; await stand('back'); await sleep(500); const back = await blowH(pi, pt, K1); await stand(hb); check(back.b > a.b * 1.2 && Math.abs(c.b / back.b - 1) < 0.02, `${f}: ${name}: the guest's blow lands as one from behind (x${f2(c.b / back.b)} of it; the host's, before it, x${f2(a.b / back.b)})`); continue; }
        const s = same(a, c); table.push(`${f}/${name} ${f2(s.r)}`);
        check(s.ok, `${f}: ${name}: a guest's blow takes ${f2(s.r)} of the host's (at x${f2(a.n / base.n)} of a plain one)`);
        check(Math.abs(s.num - 1) < 0.03, `${f}: ${name}: and shows ${f2(s.num)} of the host's number`);
      }
      // 4: shot off by the guest, whole again
      if (f === 'flooded' || f === 'halls' || f === 'pillars') {
        await ease(f); if (f === 'pillars') await h.eval(`(() => { const b = G.bosses.active; ${TONGUE()}; return 1; })()`);
        await stand('front'); await sleep(400);
        const pjs = f === 'pillars' ? P('b.tg') : P('ARM.part'), pi = await J(h, `return ${pjs};`), k = await J(h, `return b.parts[${pi}].maxHp / b.maxHp;`);
        await fill(pi); await sleep(250);
        for (let i = 0; i < 8; i++) { await g.eval(`__hit(${pi}, 'body', G.bosses.active.maxHp * ${k * 0.5}, {}); 1`); await sleep(130); if (await J(h, `return !b.parts[${pi}].alive || b.parts[${pi}].hp <= 0;`)) break; }
        const off = await J(h, `const p = b.parts[${pi}]; return !p.alive || p.hp <= 0;`);
        check(off, `${f}: the guest shoots ${f === 'pillars' ? 'the tongue' : 'an arm'} off`);
        await sleep(300);
        if (f === 'flooded') { // (grown again by its own clock)
          await h.eval(`(() => { const b = G.bosses.active, a = b.arms.find((q) => q.part === b.parts[${pi}]); a.regrowT = 0.01; b.hp = b.maxHp; delete b.update; window.__idle = setInterval(() => { b.act = null; b.cd = 9; b.hp = b.maxHp; }, 10); return 1; })()`);
          await h.until(`G.bosses.active.parts[${pi}].alive`, 12000).catch(() => {});
          await h.eval('clearInterval(__idle); G.bosses.active.update = () => {}; G.bosses.active.state = "fight"; 1');
        } else if (f === 'halls') await h.eval(`(() => { const b = G.bosses.active, a = b.arms.find((q) => q.part === b.parts[${pi}]); b.regrow(a); b.setFlag(2, true); return 1; })()`);
        else await h.eval(`(() => { const b = G.bosses.active; b.tg.alive = false; ${TONGUE()}; return 1; })()`);
        await stand('front'); await sleep(700);
        // (not filled up by the test here: whatever each page takes its health to be is what is being looked at)
        const one = async (pg) => { const a = await J(h, `return [b.hp, b.parts[${pi}].hp, b.parts[${pi}].alive];`); await pg.eval(`__hit(${pi}, 'body', G.bosses.active.maxHp * ${K1}, {}); 1`); await sleep(500); const c = await J(h, `return [b.hp, b.parts[${pi}].hp];`); return [a[0] - c[0], a[1] - c[1], a[2]]; };
        const a = await one(h), c = await one(g), c2 = await one(g);
        check(a[2] && a[1] > 1 && Math.abs(c[1] / a[1] - 1) < 0.02 && Math.abs(c2[1] / a[1] - 1) < 0.02, `${f}: whole again, a guest's blows land in full (${f2(c[1] / a[1])}, ${f2(c2[1] / a[1])} of the host's)`);
        if (f !== 'pillars') { // (what it takes is still by its own rule: shield up / lying where it struck)
          const m = await J(h, `const p = b.parts[${pi}]; return typeof p.dmgMul === 'function' ? p.dmgMul({ src: 'x', part: 'body' }) : null;`);
          check(m !== null, `${f}: its own rule of what it takes is still on it (x${m})`);
        }
      }
      // 5: a second cut
      if (f === 'battlefield') {
        await ease(f); await stand('front'); await sleep(400);
        const o = { src: 'melee', forceCrit: true, critSlash: 0.5 }, pi = await J(h, `return ${part.main};`), a = await blowH(pi, 'body', K1, o), c = await blowG(pi, 'body', K1, o), s = same(a, c);
        check(s.ok, `a cut that cuts twice: a guest's takes ${f2(s.r)} of the host's`);
      }
      // ================= 3: what is shot to stop it, by the guest alone =================
      const go = (js) => h.eval(`(() => { const b = G.bosses.active; b.hp = b.maxHp; delete b.update; ${js}; return 1; })()`);
      if (f === 'battlefield') {
        await ease(f); await go("b.cd = 9; b.act = { id: 'banner', k: 'rain', wind: 0.8, t: 0, step: 0 }");
        await h.until('G.bosses.active.act && G.bosses.active.act.init', 3000); await sleep(150);
        const pi = await J(h, `return ${part.main};`), shoot = (n) => g.eval(`(async () => { for (let i = 0; i < ${n}; i++) { __hit(${pi}, 'flag', 20, {}); await new Promise((r) => setTimeout(r, 25)); } return 1; })()`);
        await shoot(10); await sleep(300);
        const a = await J(h, "return { n: b.flagHits, fell: !!(b.act && b.act.fell), id: b.act && b.act.id };");
        check(a.n === 10 && !a.fell, `battlefield: ten of the guest's hits on the standard count as ten (${a.n}), not enough yet for two players`);
        await shoot(8); await h.until('G.bosses.active.dazeT > 0', 1500).catch(() => {});
        const c = await J(h, "return { fell: !!(b.act && b.act.fell), daze: +b.dazeT.toFixed(2), n: b.flagHits };");
        check(c.daze > 0, `battlefield: the guest alone brings the standard down (${JSON.stringify(c)})`);
      }
      if (f === 'shaft') {
        await ease(f); await go("b.alt = 8.5; b.crashCd = 0; b.wingAcc = 0; b.act = null; b.cd = 9");
        const pi = await J(h, `return ${part.main};`); await sleep(300);
        await g.eval(`__hit(${pi}, 'wing', G.bosses.active.maxHp * 0.02, {}); 1`); await sleep(350);
        const a = await J(h, 'return [b.wingAcc / b.maxHp, 1 - b.hp / b.maxHp];');
        check(a[1] > 0.01 && Math.abs(a[0] / a[1] - 1) < 0.02, `shaft: what the guest shoots off a wing counts toward its fall (${f2(a[0])} of ${f2(a[1])})`);
        for (let i = 0; i < 5; i++) { await g.eval(`__hit(${pi}, 'wing', G.bosses.active.maxHp * 0.02, {}); 1`); await sleep(120); }
        await h.until("G.bosses.active.state === 'down'", 2500).catch(() => {});
        check(await h.eval("G.bosses.active.state === 'down'"), 'shaft: the guest alone brings it down');
      }
      if (f === 'frozen' || f === 'grave') { // (what the ice on its chest / the lantern takes is taken off the guardian too, from the first blow on)
        const pi = await J(h, `return ${f === 'frozen' ? P('b.chestP') : P('b.lantern')};`); await put(f); await stand('front');
        await go('window.__idle = setInterval(() => { b.act = null; b.cd = 9; }, 10)'); await sleep(600);
        const a = await J(h, `return [b.hp, b.parts[${pi}].hp];`);
        for (let i = 0; i < 3; i++) { await g.eval(`__hit(${pi}, 'head', G.bosses.active.maxHp * 0.002, {}); 1`); await sleep(150); }
        await sleep(400); const c = await J(h, `return [b.hp, b.parts[${pi}].hp];`), lost = a[1] - c[1];
        check(lost > 1 && Math.abs((a[0] - c[0]) / lost - 1) < 0.02, `${f}: what the guest takes off ${f === 'frozen' ? 'the ice on its chest' : 'the lantern'} comes off the guardian too, from the first blow (${f2((a[0] - c[0]) / lost)})`);
        await h.eval('clearInterval(__idle); 1');
      }
      if (f === 'foundry') {
        await ease(f); const pi = await J(h, `return ${P('b.body')};`), heat = () => J(h, 'return b.heat;');
        const ice = (pg, n, ms) => pg.eval(`(async () => { for (let i = 0; i < ${n}; i++) { __hit(${pi}, 'body', 20, { el: 'ice' }); await new Promise((r) => setTimeout(r, ${ms})); } return 1; })()`);
        await sleep(300); await ice(h, 8, 200); await sleep(300); const a = 1 - (await heat());
        await ease(f); await sleep(300); await ice(g, 8, 200); await sleep(300); const c = 1 - (await heat());
        check(a > 0.2 && c / a > 0.85 && c / a < 1.15, `foundry: the guest's ice cools it as the host's does (${f2(c)} against ${f2(a)} for eight blows)`);
        await go('b.heat = 0.6; window.__idle = setInterval(() => { b.act = null; b.cd = 9; }, 10)');
        await ice(g, 18, 160); await h.until('G.bosses.active.cooled', 1500).catch(() => {});
        check(await h.eval('G.bosses.active.cooled === true'), 'foundry: the guest alone sets it hard'); await h.eval('clearInterval(__idle); 1');
      }
      if (f === 'hamlet') {
        await ease(f); await go("b.act = null; b.cd = 9; b.act = { id: 'crows', k: 'fling', wind: 0.8, t: 0, step: 0 }; window.__shot = 0; const s = b.shootCrow; b.shootCrow = function (at) { const n0 = this.crows.filter((c) => c.on).length; s.call(this, at); __shot += n0 - this.crows.filter((c) => c.on).length; }");
        await h.until('G.bosses.active.crows.filter((c) => c.on).length >= 5', 6000); await sleep(250);
        const pi = await J(h, `return ${part.main};`);
        for (let i = 0; i < 5; i++) { await g.eval(`__hit(${pi}, 'crow', 20, { i: ${i} }); 1`); await sleep(60); }
        await sleep(300); const a = await J(h, 'return { shot: __shot, left: b.crows.filter((c) => c.on).length };');
        check(a.shot === 5, `hamlet: five crows shot by the guest, five fall (${JSON.stringify(a)})`);
      }
      await h.eval('G.bosses.active.update = () => {}; 1');
    }
    console.log('the guest\'s blow over the host\'s: ' + table.join(', '));
    check(!h.errs.length, 'no errors on the host ' + h.errs.slice(0, 2).join(' | ').slice(0, 400));
    check(!g.errs.length, 'no errors on the guest ' + g.errs.slice(0, 2).join(' | ').slice(0, 400));
  } catch (e) { fails.push('the test itself'); console.error(e); } finally { ch.close(); srv.close(); }
  console.log(`${Math.round((Date.now() - t0) / 1000)} s`);
  console.log(fails.length ? `\nGUARDIAN HIT TEST FAILED (${fails.length})\n  ` + fails.join('\n  ') : '\nGUARDIAN HIT TEST PASSED');
  process.exit(fails.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
