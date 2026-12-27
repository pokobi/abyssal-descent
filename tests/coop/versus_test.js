'use strict';
// A fight between two players after a clear (js/coop/versus.js), a host and a guest over a laggy link (COOP_LAT / COOP_JIT, default 40 / 20 ms):
// asked for by both on the clear screen, 10 s later the first bout; a blow lands on the other's own machine at a tenth, through its defence, its
// health shown ten times as large; stuns, freezes, slows, fires, throws and pulls reach it, and jump shortens what holds it; the one who falls has
// lost, the scores follow; the next bout starts whole again (the ultimate at three quarters) with nothing of the last one left, in another room, the
// same for both (the rest of that: vsroom_test.js), its floor whole however long it lasts; the host ends it,
// both see the scores and go back to the hall, the run's own numbers as they were. Then again, with the guest leaving in the middle of a bout.
//   node tests/coop/versus_test.js [boss id]      VS_OUT=folder: pictures of each screen (COOP_W / COOP_H: their size)
const path = require('path'), fs = require('fs');
const { serve, launch, sleep } = require('./cdp');
const ROOT = path.resolve(__dirname, '..', '..');
const PORT = +process.env.COOP_PORT || 9941;
const ID = process.argv[2] || 'madman', OUT = process.env.VS_OUT || '';
(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000);
  const fails = [];
  const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
  const J = async (pg, e) => JSON.parse(await pg.eval(`JSON.stringify(${e})`));
  try {
    const q = `&local=1&lat=${process.env.COOP_LAT || 40}&jit=${process.env.COOP_JIT || 20}`, room = 'V' + Math.random().toString(36).slice(2, 6).toUpperCase();
    const h = await ch.page(`http://127.0.0.1:${PORT}/coop.html?room=${room}&host=1&name=Host${q}`);
    await h.until('window.G && G.Coop && G.Coop.role === "host" && G.game.state === "title"', 90000);
    await h.booted(); await sleep(300);
    const g = await ch.page(`http://127.0.0.1:${PORT}/coop.html?room=${room}&name=Guest${q}`);
    await g.booted();
    await g.until('window.G && G.Coop && G.Coop.id === 1', 180000);
    // (sound off; nothing drawn but for the pictures)
    const off = `G.save.data.settings.volume = 0; G.sfx.setVolume && G.sfx.setVolume(0); ${OUT ? '' : 'G.renderer.render = () => {}; G.renderer.compile = () => {}; G.Warm = null;'} 1`;
    const shot = async (pg, name) => {
      if (!OUT) return; fs.mkdirSync(OUT, { recursive: true });
      await pg.send('Page.bringToFront'); await pg.frames(3); await sleep(250);
      const r = await pg.send('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(path.join(OUT, name + '.png'), Buffer.from(r.result.data, 'base64')); console.log('      picture ' + name);
    };
    // no pointer to be had here, so the page stands paused: put back in play while a bout is on. __vs.fire: aims at the other's chest and holds
    // the trigger (or the blade's); __vs.tap: jump pressed that many times, one a frame
    const rig = `(() => { if (window.__vs) return 1; window.__vs = { fire: false, tap: 0, met: [], raw: 0, feed: [], ban: [] };
      const I = G.input, P = G.player, pu = P.update; let was = false; { const st = document.createElement('style'); st.textContent = '#coop-back{display:none!important}'; document.head.appendChild(st); }
      P.update = function (dt) { const v = window.__vs, R = G.Coop.VS && G.Coop.VS.rival(), GM = G.game;
        if (GM.bout && G.Coop.boutOn() && G.Coop.VS.S.ph !== 'rest' && !v.hold && (GM.state === 'resuming' || GM.state === 'paused' || document.querySelector('#screens .screen'))) { G.ui.clearScreen(); GM.state = 'playing'; }
        if (v.fire && R && !this.dead) { const t = R.hitW[v.head ? 0 : 1].w, y = this.pos.y + (this.eyeH || 1.62), dx = t.x - this.pos.x, dz = t.z - this.pos.z; this.yaw = Math.atan2(-dx, -dz); this.pitch = Math.atan2(t.y - y, Math.hypot(dx, dz)); I.mouse[0] = true; if (!was || v.semi) I.mpressed[0] = true; was = true; }
        else if (was) { was = false; I.mouse[0] = false; I.mreleased[0] = true; }
        if (v.tap > 0) { v.tap--; I.pressed[(G.BIND.jump || ['Space'])[0]] = true; }
        return pu.call(this, dt); };
      const dn = G.fx.dmgNum; G.fx.dmgNum = function (p, t) { if (typeof t === 'string') window.__vs.met.push(t); return dn.apply(this, arguments); };
      const f = G.Coop.feed; G.Coop.feed = function (t) { window.__vs.feed.push(String(t).replace(/<[^>]*>/g, '')); return f.apply(this, arguments); };
      const b = G.ui.banner; G.ui.banner = function (a, c) { window.__vs.ban.push(a + '|' + c); return b.apply(this, arguments); };
      return 1; })()`;
    const settle = async () => { for (const pg of [h, g]) await pg.eval("G.ui.clearScreen(); G.game.state = 'playing'; 1"); };
    // the run begun and won: its last guardian's hall, the guardian gone, the clear screen up on both
    const win = async () => {
      await h.eval('G.Coop.begin(); 1');
      await g.until('G.game.run && !G.game.run.lobby && G.Coop.fpOk !== undefined', 120000);
      for (const pg of [h, g]) { await pg.running(); await pg.eval(off); await pg.eval(rig); }
      await h.eval(`G.bosses.forArea = () => '${ID}'; G.game.area = 4; G.game.transitioning = false; G.ui.clearScreen(); G.game.state = 'playing'; 1`);
      await g.eval(`G.bosses.forArea = () => '${ID}'; G.Coop.fpOk = undefined; G.ui.clearScreen(); G.game.state = 'playing'; 1`);
      await h.eval("G.Coop.go(5, 'boss'); 1");
      await g.until('G.game.stage === "boss" && G.Coop.fpOk !== undefined', 120000);
      for (const pg of [h, g]) await pg.running();
      await sleep(600); await settle();
      for (const pg of [h, g]) await pg.eval('G.bosses.clear(); G.enemies.clear(); G.game.areaCleared = true; 1');
      await h.eval('G.game.victory(); 1');
      for (const pg of [h, g]) await pg.until("G.game.won && !!document.querySelector('#screens .victory-panel')", 20000);
    };
    const phase = (pg, ph, n, ms) => pg.until(`G.Coop.VS.S.ph === '${ph}'${n ? ` && G.Coop.VS.S.n === ${n}` : ''}`, ms || 20000);
    // the guest d metres before the host, both looking at each other, the way between them free
    const face = async (d, back) => { // (back: as many metres open behind the guest too - the hall's cover stands elsewhere each bout. Looked at every half metre: a low block between them is seen over, and stops one who is hauled)
      const at = await J(h, `(() => { const w = G.world, c = w.arenaCenter; for (let r = 0; r < 20; r += 2) for (let a = 0; a < 16; a++) { const x = c.x + Math.cos(a / 16 * 6.283) * r, z = c.z + Math.sin(a / 16 * 6.283) * r, y = w.floorBelow(x, c.y + 3, z); if (y < -40) continue;
        const ok = [${Array.from({ length: 2 * (d + (back || 0)) + 1 }, (_, i) => i / 2).join()}].every((k) => { const f = w.floorBelow(x + k, y + 1, z); return Math.abs(f - y) < 0.1 && w.boxFree(x + k - 0.6, f + 0.1, z - 0.6, x + k + 0.6, f + 1.9, z + 0.6); }); if (ok && w.los(new THREE.Vector3(x, y + 1.4, z), new THREE.Vector3(x + ${d}, y + 1.4, z))) return [x, y, z]; } return null; })()`);
      if (!at) throw new Error('no free ground to face each other on');
      await h.eval(`(() => { const P = G.player; P.pos.set(${at[0]}, ${at[1] + 0.02}, ${at[2]}); P.vel.set(0, 0, 0); P.yaw = -Math.PI / 2; P.pitch = 0; return 1; })()`);
      await g.eval(`(() => { const P = G.player; P.pos.set(${at[0] + d}, ${at[1] + 0.02}, ${at[2]}); P.vel.set(0, 0, 0); P.yaw = Math.PI / 2; P.pitch = 0; return 1; })()`);
      for (const pg of [h, g]) await pg.until(`(() => { const R = G.Coop.VS.rival(); return !!R && Math.abs(R.pos.distanceTo(G.player.pos) - ${d}) < 0.4; })()`, 15000);
    };

    // ---------------- asked for on the clear screen
    await win();
    await h.until("!!document.getElementById('v-duel')", 6000).catch(() => {}); await g.until("!!document.getElementById('v-duel')", 6000).catch(() => {});
    check(await h.eval("!!document.getElementById('v-duel')") && await g.eval("!!document.getElementById('v-duel')"), 'both clear screens offer the fight');
    const run0 = await J(h, '{ d: G.game.run.dmgDealt, t: G.game.run.dmgTaken, k: G.game.run.kills, c: G.game.run.coins, rec: G.save.data.records.totalKills, log: JSON.stringify(G.game.run.log || {}) }');
    const bag0 = await J(g, 'G.Inv.counts(G.player, true)');
    await g.eval("document.getElementById('v-duel').click(); 1");
    await h.until("/Guest が対戦を希望/.test((document.getElementById('vs-call') || {}).textContent || '')", 5000).catch(() => {});
    check(await h.eval("/Guest が対戦を希望/.test((document.getElementById('vs-call') || {}).textContent || '')"), 'the host is told who asked for it');
    check(await h.eval("G.Coop.VS.S.ph === 'off' && !G.Coop.VS.S.end"), 'one alone starts nothing');
    await shot(h, '01_clear_asked');
    await h.eval("document.getElementById('v-duel').click(); 1");
    await g.until("/開始まで/.test((document.getElementById('vs-call') || {}).textContent || '')", 5000).catch(() => {});
    check(await g.eval("/Guest・Host　対戦開始まで/.test((document.getElementById('vs-call') || {}).textContent || '')"), 'two: it counts down, both named');
    await shot(g, '02_clear_count');
    await g.eval("document.getElementById('v-duel').click(); 1");
    await h.until('!G.Coop.VS.S.end', 5000).catch(() => {});
    check(await h.eval('!G.Coop.VS.S.end && G.Coop.VS.S.w.length === 1'), 'taken back: the count stops');
    await g.eval("document.getElementById('v-duel').click(); 1");
    await phase(h, 'ready', 1, 15000); await phase(g, 'ready', 1, 5000);
    // ---------------- the first bout
    const pos = await J(h, '{ sp: G.Coop.VS.S.sp, me: G.player.pos.toArray(), bout: G.game.bout, k: G.ui.hpK, left: G.Coop.VS.left() }');
    const d0 = Math.hypot(pos.sp[0][0] - pos.sp[1][0], pos.sp[0][2] - pos.sp[1][2]);
    console.log('      start', JSON.stringify(pos), 'apart', d0.toFixed(1));
    check(pos.bout && pos.k === 10 && d0 > 12, 'both are set far apart, health shown ten times as large');
    const hold = await J(h, '(() => { const P = G.player, a = P.pos.toArray(); G.input.keys.KeyW = true; return a; })()'); await sleep(500);
    const hold2 = await J(h, "(() => { G.input.keys.KeyW = false; return G.player.pos.toArray().concat(G.Coop.VS.S.ph === 'ready' ? 1 : 0); })()");
    await shot(h, '03_ready');
    check(hold2[3] === 1 && Math.hypot(hold[0] - hold2[0], hold[2] - hold2[2]) < 0.3, 'nobody moves before the count is over');
    await phase(h, 'fight', 1); await phase(g, 'fight', 1);
    check(await h.eval('G.enemies.list.length === 1 && G.enemies.list[0] === G.Coop.VS.rival() && G.Coop.VS.rival().rid === 1') && await g.eval('G.enemies.list.length === 1 && G.Coop.VS.rival().rid === 0'), 'each has the other as its one foe');
    await face(8); await sleep(400);
    await h.until('G.Coop.players.get(1)._vn === 1', 3000);
    // (the figure's own points: the head at the head, the feet on the ground)
    const fig = await J(h, '(() => { const R = G.Coop.VS.rival(), y = R.pos.y; return R.hitW.map((q) => [q.part, +(q.w.y - y).toFixed(2), +Math.hypot(q.w.x - R.pos.x, q.w.z - R.pos.z).toFixed(2)]); })()');
    console.log('      the volumes', JSON.stringify(fig));
    check(fig[0][0] === 'head' && fig[0][1] > 1.45 && fig[0][1] < 1.9 && fig[1][1] > 1.0 && fig[1][1] < 1.5 && fig.slice(4).every((q) => q[1] < 1.0 && q[1] > 0) && fig.every((q) => q[2] < 0.6), 'the volumes stand where the body does');
    // (the edge round the one you fight: on every solid part of it, drawn behind the figure and tested against the world's depth; never on oneself)
    const edge = (pg, id) => J(pg, `(() => { const B = G.Coop.players.get(${id}).body, L = (B && B.edge) || []; let n = 0; if (B) B.root.traverse((o) => { if (o.userData.edge) n++; }); return { n, on: L.length, ok: L.every((e) => e[1].parent === e[0] && e[0].renderOrder === 2 && e[1].renderOrder === 1 && e[1].material.depthTest && !e[1].material.depthWrite), ro: B ? B.root.children.length : 0 }; })()`);
    const ed1 = [await edge(h, 1), await edge(g, 0)];
    check(ed1.every((q) => q.on > 0 && q.n === q.on * 2 && q.ok), 'each sees the other with an edge round it ' + JSON.stringify(ed1));
    const vita = () => J(g, '{ hp: G.player.hp, max: G.player.stats.maxHp, mul: G.combat.defMul(G.player.stats.defense) * (1 - G.player.stats.armor), dead: G.player.dead }');
    // a blow of a known size: a tenth of it, through the defence
    await g.eval('G.player.hp = G.player.stats.maxHp; 1');
    let v0 = await vita();
    const sent = await h.eval("G.combat.damageEnemy(G.Coop.VS.rival(), 200, { src: 'react', rx: 'blast' })");
    await g.until(`G.player.hp < ${v0.hp}`, 5000).catch(() => {});
    let v1 = await vita();
    console.log('      a blow of', sent, 'took', (v0.hp - v1.hp).toFixed(3), 'defence x', v0.mul.toFixed(3));
    check(sent === 200 && Math.abs((v0.hp - v1.hp) - 20 * v0.mul) < 0.15, `a blow of 200 takes 20 x the defence (${v0.mul.toFixed(3)})`);
    await h.until(`Math.abs(G.Coop.VS.rival().hp - ${v1.hp * 10}) < 3`, 4000).catch(() => {});
    check(await h.eval(`Math.abs(G.Coop.VS.rival().hp - ${v1.hp * 10}) < 3`), 'the host reads its health, ten times as large');
    const shown = (hp) => `(document.getElementById('vs-bar').textContent || '').includes(G.ui.hpN(${hp}) + ' / ')`;   // (written a few times a second: waited for)
    check(await h.until(shown(v1.hp), 4000).then(() => true, () => false), 'and shows it over the fight (' + await h.eval("(document.getElementById('vs-bar') || {}).textContent") + ')');
    // the gun
    await h.eval('G.player.meleeMode = false; G.player.hp = G.player.stats.maxHp; { const w = G.player.weapon; w.mag = G.weapons.stats(w).mag; } __vs.met = []; __vs.fire = true; __vs.semi = true; 1');
    await g.until(`G.player.hp < ${v1.hp - 3} || G.player.dead`, 15000).catch(() => {});
    await shot(h, '04_fight_host'); await shot(g, '05_fight_guest');
    await h.eval('__vs.fire = false; 1'); await sleep(500);
    let v2 = await vita();
    check(v2.hp < v1.hp - 3, `the gun hits the other (${v1.hp.toFixed(1)} -> ${v2.hp.toFixed(1)})`);
    check(await g.eval("G.RunLog.hits.length > 0 && G.RunLog.hits[G.RunLog.hits.length - 1].w === 'Host'"), 'the blow is known by whose it was: ' + JSON.stringify(await J(g, 'G.RunLog.hits.slice(-1)')));
    // many at once: each of them lands
    await g.eval('G.player.hp = G.player.stats.maxHp; 1'); await sleep(200); v0 = await vita();
    await h.eval("for (let i = 0; i < 30; i++) G.combat.damageEnemy(G.Coop.VS.rival(), 20, { src: 'react', rx: 'blast', silent: true }); 1");
    await sleep(700); v1 = await vita();
    check(Math.abs((v0.hp - v1.hp) - 60 * v0.mul) < 0.5, `thirty blows in one frame all land (${(v0.hp - v1.hp).toFixed(2)} of ${(60 * v0.mul).toFixed(2)})`);
    // dodged
    await g.eval('G.player.hp = G.player.stats.maxHp; G.player.invulnT = 1.2; 1'); await h.eval('__vs.met = []; 1'); await sleep(60);
    await h.eval("G.combat.damageEnemy(G.Coop.VS.rival(), 200, { src: 'melee', noBuffs: true }); 1");
    await h.until("__vs.met.includes('回避')", 3000).catch(() => {});
    check(await h.eval("__vs.met.includes('回避')") && (await vita()).hp === v0.max, 'a blow dodged takes nothing, and the one who struck is told');
    await sleep(1200);
    // stunned: a tenth of its time, then two seconds of peace
    const heldBy = async (why, sec) => { await g.until('!!G.Coop.VS.cc.got', 3000).catch(() => {}); const q = JSON.parse(await g.eval('JSON.stringify(G.Coop.VS.cc.got || [])')); check(q[0] === why && Math.abs(q[1] - sec) < 0.03, `${why}: a tenth of its time (${q})`); await g.eval('G.Coop.VS.cc.got = null; 1'); };
    await g.eval('G.Coop.VS.cc.got = null; 1'); await h.eval('G.combat.stun(G.Coop.VS.rival(), 2); 1');
    await heldBy('スタン', 0.2); await shot(g, '06_stunned');
    await g.until('G.Coop.VS.cc.stun <= 0', 5000); await h.eval('__vs.met = []; 1'); await sleep(900);
    await h.eval('G.Coop.VS.rival().st.stun = 0; 1'); await sleep(100); await h.eval('G.combat.stun(G.Coop.VS.rival(), 2); 1');
    await h.until("__vs.met.includes('スタン耐性')", 2500).catch(() => {});
    check(await g.eval('!(G.Coop.VS.cc.stun > 0)') && await h.eval("__vs.met.includes('スタン耐性')"), 'nothing stuns it again at once, and the other is told');
    await sleep(2200); await h.eval('for (const k in G.Coop.VS.rival().st) G.Coop.VS.rival().st[k] = 0; 1'); await sleep(150);
    // slowed, on fire, poisoned
    await h.eval('G.combat.slowFor(G.Coop.VS.rival(), 3, 0.4); 1'); await g.until('G.player.st.slow > 0', 3000).catch(() => {});
    const sl = await J(g, '{ s: G.player.st.slow, lv: G.player.st.slowLv, k: G.player.runDrag() }');
    check(sl.s > 1.5 && Math.abs(sl.k - 0.6) < 0.05, 'slowed by 40% ' + JSON.stringify(sl));
    await g.eval('G.player.st = {}; G.player.hp = G.player.stats.maxHp; 1');
    await h.eval("(() => { const R = G.Coop.VS.rival(); G.Elem.setAura(R, 'fire', 4); G.combat.fireLog(R, 100); G.combat.status(R, 'burn', 1); return 1; })()");
    await g.until('G.player.st.burn > 0', 3000).catch(() => {});
    const bu = await J(g, '{ b: G.player.st.burn, by: G.player.st.burnBy, m: G.player.st.burnMul }'); await sleep(1300); const bh = await vita();
    check(bu.b > 0 && bu.by === 'Host' && bh.hp < bh.max, `set alight: it burns there, by the host's hand ${JSON.stringify(bu)} (-${(bh.max - bh.hp).toFixed(2)})`);
    await g.eval('G.player.st = {}; G.player.hp = G.player.stats.maxHp; 1');
    await h.eval("G.combat.status(G.Coop.VS.rival(), 'poison', 2); 1"); await g.until('G.player.st.poison > 0', 3000).catch(() => {}); await sleep(1300);
    const po = await J(g, '{ p: G.player.st.poison, n: G.player.st.poisonStacks, m: G.player.st.poisonMul, lost: G.player.stats.maxHp - G.player.hp }');
    check(po.n === 2 && po.lost > 0, 'poisoned: two stacks ' + JSON.stringify(po));
    await g.eval('G.player.st = {}; G.player.hp = G.player.stats.maxHp; 1');
    // thrown and drawn
    await face(8, 3);
    const p0 = await g.eval('G.player.pos.x'); await h.eval('G.Coop.VS.rival().knockback(new THREE.Vector3(1, 0, 0), 8); 1'); await sleep(700);
    const p1 = await g.eval('G.player.pos.x'); check(p1 > p0 + 0.6, `thrown back (${(p1 - p0).toFixed(2)} m)`);
    await face(8);
    const p2 = await g.eval('G.player.pos.x'); await h.eval('G.Coop.VS.rival().pos.x -= 2; 1'); await sleep(700);
    const p3 = await g.eval('G.player.pos.x'); check(p3 < p2 - 1.5 && p3 > p2 - 2.5, `drawn in (${(p3 - p2).toFixed(2)} m)`);
    // hauled in: set down in front of the one who hauls, not past them (鉄鎖 by its key; a hook)
    const CHAIN = "(() => { const P = G.player, sk = G.abilities.makeSlot('anchorstorm'), c = G.BIND.skill2[0]; sk.cd = 0; window.__sk1 = P.skills[1]; P.skills[1] = sk; G.input.pressed[c] = true; G.input.keys[c] = true; setTimeout(() => { G.input.keys[c] = false; G.input.released[c] = true; }, 60); return 1; })()";
    for (const [what, js, stop, d] of [['a chain', CHAIN, 1.65, 9], ['a chain from near', CHAIN, 1.65, 3], ['a hook', 'G.Coop.VS.rival().haul(2.2, 28); 1', 2.2, 8]]) {
      await face(d); await g.eval("(() => { const P = G.player, h = G.Coop.players.get(0), w = window.__hn = { near: 99, u: P.update }; G.Coop.VS.cc.grace = 0; P.hp = P.stats.maxHp; P.update = function () { const r = w.u.apply(this, arguments); w.near = Math.min(w.near, P.pos.x - h.to.x); return r; }; return 1; })()");
      await h.eval(js); await sleep(2200); const q = await J(g, '[+(G.player.pos.x - G.Coop.players.get(0).to.x).toFixed(2), +window.__hn.near.toFixed(2)]'); await g.eval('G.player.update = window.__hn.u; G.player.hp = G.player.stats.maxHp; 1');
      if (js === CHAIN) await h.eval('G.player.skills[1] = window.__sk1; 1');
      check(Math.abs(q[0] - stop) < 0.35 && q[1] > stop - 0.35, `${what} from ${d} m: set down ${q[0]} m before the host, ${q[1]} at the nearest`);
    }
    await g.eval('G.player.vel.set(0, 0, 0); G.Coop.VS.cc.got = null; 1');
    // frozen (after the peace)
    await g.eval('G.player.frzGrace = 0; G.Coop.VS.cc.grace = 0; 1'); await h.eval('G.Coop.VS.rival().st.frozen = 2; 1');
    await heldBy('凍結', 0.2);
    await g.eval('G.Elem.thawPlayer(true); G.player.frzGrace = 0; G.Coop.VS.cc.grace = 0; 1'); await sleep(900);
    // time: slowed for the other alone, stopped it holds it
    await h.eval('G.game.slowTime(0.5, 1.5); 1'); await g.until('G.game.boutTime < 0.6', 3000).catch(() => {});
    check(await g.eval('G.game.boutTime < 0.6') && await h.eval('G.game.boutTime === 1'), 'time slowed: the other\'s alone'); await g.until('G.game.boutTime === 1', 9000).catch(() => {});
    await h.eval('G.game.slowTime(1, 1.5); 1'); await heldBy('時間停止', 0.15); await g.until('!(G.Coop.VS.cc.stun > 0)', 5000).catch(() => {});
    // the bag used in the bout, and something left lying in the room
    await g.eval("(() => { const P = G.player, k = Object.keys(G.Inv.counts(P, true))[0]; window.__gk = k; window.__gn = G.Inv.counts(P, true)[k]; for (const c of G.Inv.pcs(P)) if (G.Inv.count(c, 'item', k)) { G.Inv.take(c, 'item', k, 1); break; } P.flask = 0; P.skills[0].cd = 0; return 1; })()");
    await h.eval("G.combat.zone(G.player.pos.clone(), 3, 60, 'fire', 10, {}); 1"); await sleep(200);
    // down by the gun
    await face(6); await g.eval("{ const P = G.player, IV = G.Inv; IV.stow(P, IV.make('item', 'h_fairy', 1)); window.__fy = P.itemCount('h_fairy'); P.hp = 1; P.os = 0; P.st = {}; } 1");
    await h.eval('{ const w = G.player.weapon; if (w) { w.mag = G.weapons.stats(w).mag; w.reloading = false; } } __vs.fire = true; 1');
    await phase(h, 'end', 1, 20000); await h.eval('__vs.fire = false; 1'); await phase(g, 'end', 1, 5000);
    const e1 = await J(h, '{ wn: G.Coop.VS.S.wn, sc: G.Coop.VS.S.sc, feed: __vs.feed.slice(-2), ban: __vs.ban.slice(-1), alive: !!(G.Coop.VS.rival() && G.Coop.VS.rival().alive) }'), e1g = await J(g, '{ dead: G.player.dead, feed: __vs.feed.slice(-2), ban: __vs.ban.slice(-1) }');
    console.log('      end', JSON.stringify(e1), JSON.stringify(e1g));
    check(e1.wn === 0 && e1.sc.find((s) => s[0] === 0)[1] === 1 && e1.sc.find((s) => s[0] === 1)[2] === 1, 'the guest down: a win for the host, a bout played for both');
    check(e1g.dead && /Host が Guest を撃破/.test(e1g.feed.join()) && /Host が Guest を撃破/.test(e1.feed.join()), 'both are told who felled whom');
    check(await g.eval("window.__fy > 0 && G.player.itemCount('h_fairy') === window.__fy"), 'the fairy bottle does not work in a bout, and is not used up'); await g.eval("for (let n = G.player.itemCount('h_fairy'); n > 0; n--) G.player.takeItem('h_fairy'); 1");
    await sleep(500); await shot(h, '07_end_host'); await shot(g, '08_end_guest');
    // ---------------- between the bouts
    await phase(h, 'rest', 1, 10000); await phase(g, 'rest', 1, 5000); await sleep(400);
    check(await g.eval("!G.player.dead && G.game.state === 'modal' && !!document.getElementById('vs-ok') && !document.getElementById('vs-end')") && await h.eval("!!document.getElementById('vs-end') && !!document.getElementById('vs-ok')"), 'both up, the scores shown; only the host can end it');
    { const ed2 = [await edge(h, 1), await edge(g, 0)]; check(ed2.every((q) => !q.on && !q.n), 'nothing of the edge is left between the bouts ' + JSON.stringify(ed2)); }
    check(await g.eval("/直前に受けた攻撃/.test(document.querySelector('#screens').textContent)"), 'the one who lost sees the last blows');
    await shot(h, '09_rest_host'); await shot(g, '10_rest_guest');
    await g.eval("document.getElementById('vs-bag').click(); 1"); await sleep(400);
    check(await g.eval("G.InvUI.isOpen() && G.game.state === 'inv'"), 'the bag opens from there'); await shot(g, '11_rest_bag');
    await g.eval('G.InvUI.close(); 1'); await sleep(200);
    check(await g.eval("!G.InvUI.isOpen() && G.game.state === 'modal' && !!document.getElementById('vs-ok')"), 'and closes back onto the scores');
    const l0 = await h.eval('G.Coop.VS.left()');
    await g.eval("document.getElementById('vs-ok').click(); 1"); await h.until("/準備完了/.test(document.querySelector('.vs-tb').textContent)", 4000).catch(() => {});
    check(await h.eval("/準備完了/.test(document.querySelector('.vs-tb').textContent)"), 'who is ready is shown');
    await h.eval("document.getElementById('vs-ok').click(); 1"); await phase(h, 'ready', 2, 4000); await phase(g, 'ready', 2, 4000);
    console.log('      ready with', l0.toFixed(1), 's left');
    // ---------------- the second bout: whole again, nothing of the first one left
    const n2 = await J(g, '{ hp: G.player.hp, max: G.player.stats.maxHp, u: G.player.skills[0] && G.player.skills[0].cd / G.player.skills[0].maxCd, fl: G.player.flask, fm: G.Flask.max(), gr: G.Inv.counts(G.player, true)[__gk], gn: __gn, st: ["burn", "poison", "shock", "slow"].filter((k) => G.player.st[k] > 0), foes: G.enemies.list.length }'), n2h = await J(h, '{ z: G.combat.zones.length, m: G.combat.mines.length, foes: G.enemies.list.length }');
    console.log('      second', JSON.stringify(n2), JSON.stringify(n2h), JSON.stringify(bag0));
    check(n2.hp === n2.max && Math.abs(n2.u - 0.25) < 0.03 && n2.fl === n2.fm && n2.gr >= n2.gn && !n2.st.length, 'whole again: health, the flask, what was thrown; the ultimate at 75%');
    check(n2h.z === 0 && n2h.m === 0 && n2h.foes === 1 && n2.foes === 1, 'nothing of the first bout is left');
    await phase(h, 'fight', 2); await phase(g, 'fight', 2);
    // (the room: another one of the run's guardians', the same for both)
    const ROOM = '[G.Coop.Venue.at(), G.world.field, G.world.W, G.world.bossStyle && G.world.bossStyle.arena, G.world.colliders.length]', rh = await J(h, ROOM), rg = await J(g, ROOM);
    check(rh[0] !== 5 && await h.eval(`G.Run.isBoss(${rh[0]})`) && JSON.stringify(rh.slice(0, 4)) === JSON.stringify(rg.slice(0, 4)), 'in another room, the same for both ' + JSON.stringify([rh, rg]));
    // the blade
    await face(1.6); await g.eval('G.player.hp = 3; 1'); await h.eval('G.player.meleeMode = true; G.weapons.dirty = true; 1'); await sleep(500);
    await h.eval('__vs.fire = true; __vs.semi = true; 1'); await phase(h, 'end', 2, 20000).catch(() => {}); await h.eval('__vs.fire = false; 1');
    const e2 = await J(h, '{ ph: G.Coop.VS.S.ph, wn: G.Coop.VS.S.wn, sc: G.Coop.VS.S.sc, feed: __vs.feed.slice(-1) }'); console.log('      by the blade', JSON.stringify(e2));
    check(e2.wn === 0 && e2.sc.find((s) => s[0] === 0)[1] === 2, 'felled by the blade');
    // both down at once: again, and not counted
    await phase(h, 'rest', 2, 10000); await phase(g, 'rest', 2, 4000); for (const pg of [h, g]) await pg.eval("document.getElementById('vs-ok').click(); 1");
    await phase(h, 'fight', 3, 12000); await phase(g, 'fight', 3);
    await Promise.all([h, g].map((pg) => pg.eval("(() => { const P = G.player; P.hp = 0.5; G.Coop.VS.S; G.combat.damagePlayer(50, { src: 'fall', cause: '落下' }); return 1; })()")));
    await phase(h, 'end', 3, 5000); check(await h.eval("G.Coop.VS.S.wn === -1 && G.Coop.VS.S.sc.every((s) => s[2] === 2)"), 'both down at once: a draw, not counted');
    await phase(h, 'fight', 4, 12000); await phase(g, 'fight', 4); check(await h.eval('G.Coop.VS.S.a === 0 && G.Coop.VS.S.b === 1'), 'and fought again by the same two');
    // ---------------- a bout that lasts: the floor stays as it was, for both
    const grid = '(() => { const w = G.world; let s = ""; for (let z = 2; z < 75; z += 1.5) for (let x = 2; x < 75; x += 1.5) s += w.floorBelow(x, 2.5, z) < -20 ? "." : "#"; return s; })()', f0 = await J(h, grid);
    await h.eval('{ const v = G.Coop.VS, d = (240 - v.fightT()) * 1000; v.H.f0 -= d; v.S.t0 -= d; } 1'); await sleep(1500);
    const fh = await J(h, grid), fg = await J(g, grid); check(fh === f0 && fg === f0 && await h.eval("G.Coop.VS.S.ph === 'fight'"), 'four minutes in, the floor is whole for both');
    // ---------------- the host ends it, from the pause
    await h.eval("__vs.hold = true; G.game.state = 'paused'; G.ui.pause(); 1"); await sleep(200); await shot(h, '12_pause_host');
    check(await h.eval("!!document.getElementById('p-vsend') && !document.getElementById('p-susp')"), 'the host\'s pause offers the end of it');
    await h.eval("document.getElementById('p-vsend').click(); 1"); await sleep(100); await h.eval("document.querySelector('#screens .choice').click(); 1");
    for (const pg of [h, g]) await pg.until("!!document.getElementById('vs-home')", 6000).catch(() => {});
    const ov = []; for (const pg of [h, g]) ov.push(await J(pg, "{ t: (document.querySelector('.vs-tb') || {}).textContent, bout: G.game.bout, k: G.ui.hpK, on: G.Coop.boutOn() }"));
    console.log('      the scores', JSON.stringify(ov));
    check(ov.every((o) => /Host/.test(o.t || '') && /Guest/.test(o.t) && /2 \/ 2/.test(o.t) && /0 \/ 2/.test(o.t) && !o.bout && o.k === 1 && !o.on), 'both see the scores, and nothing of the fight stays on');
    await sleep(300); await shot(h, '13_result_host'); await shot(g, '14_result_guest');
    const run1 = await J(h, '{ d: G.game.run.dmgDealt, t: G.game.run.dmgTaken, k: G.game.run.kills, c: G.game.run.coins, rec: G.save.data.records.totalKills, log: JSON.stringify(G.game.run.log || {}) }');
    check(JSON.stringify(run0) === JSON.stringify(run1), 'the run\'s own numbers are as they were ' + (JSON.stringify(run0) === JSON.stringify(run1) ? '' : JSON.stringify([run0, run1])));
    check(await h.eval('!G.game.slot || !G.game.loadRun()'), 'no saved run comes of it');
    for (const pg of [h, g]) await pg.eval("document.getElementById('vs-home').click(); 1");
    for (const pg of [h, g]) await pg.until('G.Lobby.active && !G.game._warming', 60000).catch(() => {});
    check(await h.eval('G.Lobby.active') && await g.eval('G.Lobby.active'), 'both are back in the hall');
    check(!h.errs.length, 'no errors on the host ' + h.errs.slice(0, 3).join(' | ').slice(0, 700));
    check(!g.errs.length, 'no errors on the guest ' + g.errs.slice(0, 3).join(' | ').slice(0, 700));

    // ---------------- once more, the guest gone in the middle of a bout
    await h.until('G.Coop.players.size === 2', 20000); await sleep(1500);
    await win();
    for (const pg of [h, g]) { await pg.until("!!document.getElementById('v-duel')", 6000); await pg.eval("document.getElementById('v-duel').click(); 1"); }
    const nb = (await h.eval('G.Coop.VS.S.n')) + 1;
    await phase(h, 'fight', nb, 25000); await phase(g, 'fight', nb);
    check(await h.eval('G.Coop.VS.S.sc.every((s) => s[1] === 0 && s[2] === 0)'), 'the scores start anew');
    await h.eval('__vs.hold = false; 1'); await g.eval("__vs.hold = true; G.game.state = 'paused'; G.ui.pause(); document.getElementById('p-quit').click(); 1"); await sleep(200);
    await g.eval("document.querySelector('#screens .choice').click(); 1").catch(() => {});
    await h.until("G.Coop.VS.S.ph === 'end' || G.Coop.VS.S.ph === 'over'", 10000).catch(() => {});
    check(await h.eval("G.Coop.VS.S.wn === 0 || G.Coop.VS.S.ph === 'over'"), 'the guest leaves: the bout is the host\'s');
    await h.until("!!document.getElementById('vs-home')", 10000).catch(() => {});
    check(await h.eval("/1 \\/ 1/.test((document.querySelector('.vs-tb') || {}).textContent || '')"), 'and the scores follow, nobody being left to fight ' + (await h.eval("(document.querySelector('.vs-tb') || {}).textContent || ''")));
    await g.until('window.G && G.Lobby && G.Lobby.active', 120000).catch(() => {});
    check(await g.eval('!!(window.G && G.Lobby && G.Lobby.active)'), 'the one who left stands in its own hall');
    await h.eval("document.getElementById('vs-home').click(); 1"); await h.until('G.Lobby.active', 30000).catch(() => {});
    check(await h.eval('G.Lobby.active && !G.game.bout'), 'and the host goes back to its own');
    check(!h.errs.length, 'no errors on the host ' + h.errs.slice(0, 3).join(' | ').slice(0, 700));
  } finally { ch.close(); srv.close(); }
  console.log(fails.length ? `\nCOOP VERSUS TEST FAILED (${fails.length})` : '\nCOOP VERSUS TEST PASSED');
  process.exit(fails.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
