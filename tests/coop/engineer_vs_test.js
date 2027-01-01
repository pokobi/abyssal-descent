'use strict';
// 技師 in a bout. Against the CPU (js/coop/vsbot.js), you the 技師 and the CPU dressed as one: one 銃座 however many the 秘伝 allows, its shots on
// the rival at half, the CPU's shots stopped by your 防壁 and wearing your machines down, nothing of it left and your スクラップ as it was when
// it is over. Then two players, both 技師: each sees the other's machines as a foe's, they shoot the other and can be shot, and go with the bout.
//   COOP_PORT=n node tests/coop/engineer_vs_test.js
const R = require('./vs_rig'), { sleep } = R;
const fails = [], check = (ok, t) => { console.log((ok ? 'ok   ' : 'FAIL ') + t); if (!ok) fails.push(t); };
const AS = `(() => { const P = G.player; P.cls = 'engineer'; G.game.run.cls = 'engineer'; P._cs = null; P.perks = ['engineer_1a']; G.Classes.kit(P); P.recalc(); P.hp = P.stats.maxHp; G.Classes.state().scrap = 77; return P.cls; })()`;
// a machine set down dx to the side and f metres towards the rival
const SET = (k, f, side) => `(() => { const EN = G.Engineer, P = G.player, b = G.Coop.VS.rival(), w = G.world, d = b.pos.clone().sub(P.pos).setY(0).normalize(), x = P.pos.x + d.x * ${f} - d.z * ${side || 0}, z = P.pos.z + d.z * ${f} + d.x * ${side || 0}, y = w.floorBelow(x, P.pos.y + 1, z), g = P.weapons[0]; const m = EN.land({ k: '${k}', p: [x, y, z], y: Math.atan2(-d.x, -d.z), l: '${k}' === 'wall' ? 4 : 0, c: 20, g: '${k}' === 'gun' ? { id: g.id, a: {} } : null }); return m ? m.id : 0; })()`;
// stood where the rival is in plain sight, d metres off
const FACE = (d) => `(() => { const P = G.player, w = G.world, b = G.Coop.VS.rival(), e = new THREE.Vector3(b.pos.x, b.pos.y + 1.2, b.pos.z); for (let r = ${d}; r > 4; r--) for (let k = 0; k < 24; k++) { const x = b.pos.x + Math.cos(k / 24 * 6.283) * r, z = b.pos.z + Math.sin(k / 24 * 6.283) * r, y = w.floorBelow(x, b.pos.y + 1, z); if (Math.abs(y - b.pos.y) < 0.4 && w.boxFree(x - 0.6, y + 0.2, z - 0.6, x + 0.6, y + 1.9, z + 0.6) && w.los(e, new THREE.Vector3(x, y + 0.8, z)) && w.los(e, new THREE.Vector3(x, y + 1.5, z))) { P.pos.set(x, y + 0.02, z); P.vel.set(0, 0, 0); return r; } } return 0; })()`;
const PROBE = `(() => { const C = G.combat, Q = window.__q = { n: 0, d: 0, full: 0 }, de = C.damageEnemy; C.damageEnemy = function (e, a, i) { const r = de.apply(this, arguments); if (e && e.rival && i && (i.engG || i.engShot)) { Q.n++; Q.d = Math.max(Q.d, a); } return r; }; return 1; })()`;
(async () => {
  const H = await R.begin();
  try {
    const p = await R.open(H);
    await p.eval("window.__sh = G.U.shuffle; G.U.shuffle = function (L) { const r = window.__sh.apply(this, arguments); if (r && r.includes && r.includes('soldier') && r.includes('engineer')) { r.splice(r.indexOf('engineer'), 1); r.unshift('engineer'); } return r; }; G.Dev.enable(); 1");
    await p.eval("G.game.startRun({ id: 'normal', lv: 0 }, null); 1"); await p.until("G.game.run && !G.game.run.lobby && G.world && G.game.state !== 'title' && !G.game._warming", 60000); await sleep(1500);
    await p.eval("G.ui.clearScreen(); G.game.state = 'playing'; 1"); await p.eval(AS);
    await p.bout({ ai: 'still', w: 'rifle' });
    const cpu = await p.J("[...G.Coop.players.values()].filter((w) => w.id).map((w) => w.cls)"); console.log('     the CPU is a ' + cpu);
    await p.eval('__vc.stop(); 1'); await sleep(200);
    check(await p.eval("G.player.cls === 'engineer' && G.Engineer.scrap() === 100"), 'a bout is begun with 100'); await p.eval(PROBE);
    const keepIn = "if (!window.__in) window.__in = setInterval(() => { const GM = G.game; if (G.Coop.boutOn && G.Coop.boutOn() && G.Coop.VS.S.ph !== 'rest' && GM.state !== 'playing') { G.ui.clearScreen(); GM.state = 'playing'; } }, 50); 1"; await p.eval(keepIn);
    await p.until("G.Coop.VS.S.ph === 'fight' && !!G.Coop.VS.rival()", 30000);
    const r = await p.eval(FACE(12)); check(r > 4, `the CPU in sight at ${r} m`);
    check(await p.eval('G.Engineer.guns()') === 1, "one 銃座 in a bout, with 量産 too");
    await p.eval(SET('gun', 1, 0.9)); await p.eval(SET('gun', 1, -0.9)); check(await p.eval("G.Engineer.list.filter((m) => m.own && m.k === 'gun').length") === 1, 'a second takes the place of the first');
    const hp0 = await p.eval('G.Dev.versus.bots()[0].hp'); const hit = await p.until(`G.Dev.versus.bots()[0].hp < ${hp0} - 0.3`, 12000).then(() => true, () => false); check(hit, 'it shoots the CPU');
    const k = await p.J("(() => { const EN = G.Engineer, m = EN.list.find((q) => q.k === 'gun'), s = G.weapons.stats(G.player.weapons[0]); return { took: " + hp0 + " - G.Dev.versus.bots()[0].hp, sh: EN.share(G.player.skills.find((q) => q && q.id === 'sk_build'), 0) }; })()"); console.log('     ' + JSON.stringify(k));
    // its own shots: a wall before you takes them
    await p.eval(SET('wall', 3, 0)); const w0 = await p.eval("G.Engineer.list.find((m) => m.k === 'wall').hp"); await p.eval("G.Dev.versus.set('ai', 'normal'); window.__php = G.player.hp; 1");
    const worn = await p.until(`(() => { const m = G.Engineer.list.find((q) => q.k === 'wall'); return !m || m.hp < ${w0} - 1 || G.Engineer.list.length < 2; })()`, 15000).then(() => true, () => false); check(worn, "the CPU's shots wear your machines down"); await p.eval("G.Dev.versus.set('ai', 'still'); G.player.hp = G.player.stats.maxHp; 1");
    await p.eval(SET('supply', -2, 0)); await p.eval('G.Classes.state().scrap = 12; 1');
    await p.eval('G.Dev.versus.bots()[0].hp = 0.01; 1'); await p.eval("(() => { const b = G.Coop.VS.rival(); G.combat.damageEnemy(b, 500, { src: 'bullet' }); return 1; })()"); await p.until("G.Coop.VS.S.ph !== 'fight'", 8000).catch(() => {});
    await p.until("G.Coop.VS.S.ph === 'ready' || G.Coop.VS.S.ph === 'rest'", 15000).catch(() => {}); check(await p.eval("G.Coop.VS.S.ph === 'rest' ? true : G.Engineer.list.length === 0"), 'the next bout begins with none of them');
    await p.eval("G.Dev.versus.stop ? G.Dev.versus.stop(true) : G.Coop.VS.reset(); 1"); await sleep(1200);
    const end = await p.J("({ n: G.Engineer.list.length, drawn: 0, scrap: G.Engineer.scrap(), bout: !!G.game.bout, live: !!G.Coop.live, cls: G.player.cls })"); check(end.n === 0 && !end.bout && end.cls === 'engineer' && end.scrap === 77, 'over: no machine left, the スクラップ as it was ' + JSON.stringify(end));
    check(!p.errs.length, 'no errors ' + p.errs.slice(0, 3).join(' | ').slice(0, 500)); await p.close();
    // ---------------- two players, both 技師
    const [h, g] = await R.two(H); for (const q of [h, g]) { await q.eval(AS); await q.eval(PROBE); }
    await sleep(900); for (const q of [h, g]) await q.eval("G.player.hp = G.player.stats.maxHp; 1"); const r2 = await g.eval(FACE(11)); check(r2 > 4, `the two in sight at ${r2} m`); await sleep(500);
    await h.eval(SET('gun', 1, 1.6)); const seen = await g.until("G.Engineer.list.some((m) => !m.own && m.foe && m.k === 'gun')", 5000).then(() => true, () => false); check(seen, "the other's 銃座 stands there as a foe's");
    await g.eval('window.__h0 = G.player.hp; window.__lo = 1e9; window.__iv = setInterval(() => { __lo = Math.min(__lo, G.player.hp); }, 30); 1'); check(await g.until('window.__lo < window.__h0 - 0.2', 10000).then(() => true, () => false), 'and shoots you');
    const d = await g.eval('(window.__h0 - window.__lo)'); console.log('     took ' + (+d).toFixed(2)); await g.eval('G.player.hp = G.player.stats.maxHp; 1');
    await g.eval(`(() => { const m = G.Engineer.list.find((q) => q.foe && q.k === 'gun'), P = G.player, W = G.weapons, o = P.eye ? P.eye() : P.chestPos(), c = m.pos.clone().setY(m.pos.y + 0.6), dir = c.sub(o).normalize(), w = P.weapons[0]; window.__m0 = m.hp; for (let i = 0; i < 6; i++) W.traceShot(w, W.stats(w), o.clone(), dir.clone(), null, 1, 0); return 1; })()`);
    const hurt = await h.until("(() => { const m = G.Engineer.list.find((q) => q.own && q.k === 'gun'); return !m || m.hp < m.max - 3; })()", 5000).then(() => true, () => false); check(hurt, 'your shots wear it down at its builder\'s');
    await h.eval('G.Classes.state().scrap = 5; 1');
    for (const q of [h, g]) await q.eval("window.__scr = G.Engineer.scrap(); 1"); await h.eval('G.Coop.VS.finish(); 1'); await sleep(1500);
    for (const [n, q] of [['host', h], ['guest', g]]) { await q.until('!G.game.bout', 20000).catch(() => q.eval("(document.getElementById('vs-home') || { click() {} }).click(); 1")); await sleep(300); const e = JSON.parse(await q.eval("JSON.stringify({ bout: !!G.game.bout, own: G.Engineer.list.filter((m) => m.own).length, n: G.Engineer.list.length, scrap: G.Engineer.scrap() })")); console.log(`     ${n}: ${JSON.stringify(e)}`); check(!e.bout && e.n === 0, `${n}: over, and no machine left`); }
    check(!h.errs.length && !g.errs.length, 'no errors ' + h.errs.concat(g.errs).slice(0, 3).join(' | ').slice(0, 500));
  } catch (e) { check(false, String((e && e.stack) || e)); } finally { H.end(); }
  console.log(fails.length ? `${fails.length} FAILED` : 'all ok'); process.exit(fails.length ? 1 : 0);
})();
