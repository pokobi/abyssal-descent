'use strict';
// The fight against the machine from the developer's panel (js/coop/vsbot.js, js/devmode.js's run tab), one page: begun from the title with the
// panel's own button - a developer's run in a guardian's room, no guardian, no room opened, nothing on the line; the CPU walks about and its shots
// land; yours land on it, it falls, the scores follow, it says it is ready and the next bout begins; every button of what may be laid on you does
// its part; your own build changed between two bouts is there in the next, the clock standing while the panel is up; a bout given up as a draw begins again; ended, the way back to the hall leaves nothing of it: no line, no other player, no figure, no
// number of a saved run or of a record. Without developer mode it does not start.
//   node tests/coop/vsbot_test.js
const path = require('path');
const { serve, launch, sleep } = require('./cdp');
const ROOT = path.resolve(__dirname, '..', '..');
const PORT = +process.env.COOP_PORT || 9941;
(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000);
  const fails = [];
  const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
  try {
    const p = await ch.page(`http://127.0.0.1:${PORT}/index.html?pc=1`);
    await p.until("window.G && G.game && G.game.state === 'title'", 90000);
    await p.booted();
    const J = async (e) => JSON.parse(await p.eval(`JSON.stringify(${e})`));
    const got = (e, ms) => p.until(e, ms || 15000).then(() => true, () => false);
    // (sound off, nothing drawn; no pointer to be had here: kept in play while a bout is on, but for the panel and the pause between two bouts.
    // __vb.fire: aims at the CPU's chest and holds the trigger; __vb.whole: your health kept full)
    await p.eval(`G.renderer.render = () => {}; G.renderer.compile = () => {}; G.Warm = null; G.save.data.settings.volume = 0; G.sfx.setVolume(0); G.save.data.settings.askTutorial = false;
      window.__vb = { fire: false, whole: true, low: 1e9 }; { const st = document.createElement('style'); st.textContent = '#coop-back{display:none!important}'; document.head.appendChild(st); }
      { const P = G.player, I = G.input, pu = P.update; let was = false; P.update = function (dt) { const v = window.__vb, K = G.Coop, GM = G.game, on = K.boutOn && K.boutOn(), R = on ? K.VS.rival() : null;
        if (on && K.VS.S.ph === 'fight') { v.low = Math.min(v.low, this.hp / this.stats.maxHp); if (v.whole && !this.dead) this.hp = this.stats.maxHp; }
        if (v.fire && R && !this.dead) { const t = R.hitW[1].w, dx = t.x - this.pos.x, dz = t.z - this.pos.z; this.yaw = Math.atan2(-dx, -dz); this.pitch = Math.atan2(t.y - this.pos.y - this.eyeH, Math.hypot(dx, dz)); I.mouse[0] = true; if (!was) I.mpressed[0] = true; was = true; }
        else if (was) { was = false; I.mouse[0] = false; I.mreleased[0] = true; }
        return pu.call(this, dt); }; }
      setInterval(() => { const K = G.Coop, GM = G.game; if (K.boutOn && K.boutOn() && K.VS.S.ph !== 'rest' && !document.getElementById('dev-panel') && (GM.state === 'resuming' || GM.state === 'paused')) { G.ui.clearScreen(); GM.state = 'playing'; } }, 50); 1`);
    const phase = (ph, n, ms) => got(`G.Coop.VS && G.Coop.VS.S.ph === '${ph}'${n ? ` && G.Coop.VS.S.n === ${n}` : ''}`, ms || 20000);
    const press = async (id) => { await p.eval("if (!document.getElementById('dev-panel')) G.Dev.open(null); { const t = document.querySelector('#dev-panel .dv-tab[data-t=run]'); if (t && !t.classList.contains('on')) t.click(); } 1"); return p.eval(`(() => { const b = document.querySelector('#dev-panel [data-act="${id}"]'); if (!b) return false; b.click(); return true; })()`); };
    const LEFT = `(() => { const K = G.Coop; return { live: !!K.live, cpu: K.cpu || 0, net: !!K.net, room: !!K._inRoom, role: K.role, players: K.players.size, bout: !!(K.boutOn && K.boutOn()), hud: K.hudEl.style.display !== 'none', bots: G.Dev.versus.bots().length, over: !!G.Dev.bossOverride }; })()`;
    const SAVED = `(() => { const r = Object.assign({}, G.save.data.records); delete r.runs; const o = {}; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (/run|friend|mid/i.test(k)) o[k] = localStorage.getItem(k); } return { r, o }; })()`;

    // ---------------- not without developer mode
    await p.eval("G.Dev.disable(); G.Dev.versus.start(['normal', '0']); 1"); await sleep(400);
    check(!(await p.eval('!!G.Coop.live || !!G.game.run && !!G.game.run.dev')), 'without developer mode nothing begins');
    // ---------------- begun from the title
    await p.eval("G.Dev.enable(); for (const [k, v] of [['ai', 'normal'], ['w', 'rifle'], ['ar', 'same'], ['n', 1], ['at', 'hall']]) G.Dev.versus.set(k, v); 1");
    const s0 = await J(LEFT), save0 = await J(SAVED);
    check(await press('vbGo'), 'the panel has the button');
    check(await phase('ready', 1, 60000), 'the first bout is made ready');
    const o = await J("({ dev: G.game.run.dev, slot: G.game.slot, stage: G.game.stage, foes: G.enemies.list.filter((e) => e.alive && !e.boss).length, room: !!G.Coop._inRoom, line: G.Coop.net.cpu, names: [...G.Coop.players.values()].map((r) => r.name) })");
    check(o.dev === true && o.slot === null && o.stage === 'boss' && !o.room && o.line === 1 && o.names[1] === 'CPU', "a developer's run in a guardian's room, no room opened " + JSON.stringify(o));
    check(await phase('fight', 1), 'three seconds later the fight');
    // ---------------- it walks and shoots
    const a = await J('G.Dev.versus.bots()[0].pos'); await sleep(1500); const b = await J('G.Dev.versus.bots()[0].pos');
    check(Math.hypot(a.x - b.x, a.z - b.z) > 2, `the CPU gets about (${Math.hypot(a.x - b.x, a.z - b.z).toFixed(1)} m in 1.5 s)`);
    check(await got('window.__vb.low < 0.99', 45000), 'its shots land on you'); // (the two begin out of each other's sight, cover.js: it has to come round first)
    // ---------------- yours on it
    await p.eval(`G.Dev.versus.set('ai', 'still'); (() => { const P = G.player, w = G.world, b = G.Dev.versus.bots()[0]; const eye = new THREE.Vector3(b.pos.x, b.pos.y + 1.4, b.pos.z);
      for (let r = 6; r < 14; r += 2) for (let k = 0; k < 16; k++) { const x = b.pos.x + Math.cos(k / 16 * 6.283) * r, z = b.pos.z + Math.sin(k / 16 * 6.283) * r, y = w.floorBelow(x, b.pos.y + 1, z); if (Math.abs(y - b.pos.y) < 0.6 && w.boxFree(x - 0.6, y + 0.1, z - 0.6, x + 0.6, y + 1.9, z + 0.6) && w.los(new THREE.Vector3(x, y + 1.5, z), eye)) { P.pos.set(x, y + 0.02, z); P.vel.set(0, 0, 0); return 1; } } return 0; })()`);
    await sleep(300); const hp0 = await p.eval('G.Dev.versus.bots()[0].hp'); await p.eval('window.__vb.fire = true; 1');
    check(await got(`G.Dev.versus.bots()[0].hp < ${hp0} - 3`, 8000), 'your shots land on it');
    await p.eval('G.Dev.versus.bots()[0].hp = Math.min(2, G.Dev.versus.bots()[0].hp); 1');
    check(await phase('end', 1) && await p.eval('G.Coop.VS.S.wn === 0'), 'it falls: the bout is yours'); await p.eval('window.__vb.fire = false; 1');
    check(await phase('rest', 1) && await got('G.Coop.VS.S.rdy.includes(1)', 6000), 'between the bouts it says it is ready');
    // ---------------- your own build changed there: the clock stands meanwhile, and what was changed is yours in the next bout
    const end0 = await p.eval("(() => { const l = G.Coop.VS.S.end - performance.now(); document.getElementById('vs-dev').click(); return l; })()"); const act = (id) => p.eval(`(() => { const b = document.querySelector('#dev-panel [data-act="${id}"]'); if (!b) return false; b.click(); return true; })()`), page = (k) => p.eval(`document.querySelector('#dev-panel .dv-tab[data-t="${k}"]').click(); 1`);
    check(await p.eval("!!document.querySelector('#dev-panel .dv-tab.on[data-t=gear]') && G.game.state === 'modal'"), 'the scores have the way to it');
    const ids = await J("(() => { const g = G.WEAPONS.find((w) => w.rarity === 'rare' && !w.mythic && w.arch === 'rifle') || G.WEAPONS[3], P = G.player; return { g: g.id, s: G.SKILLS.find((s) => !s.ult && !P.skills.some((q) => q && q.id === s.id)).id, cls: G.Classes.LIST.find((c) => c.id !== P.cls).id }; })()");
    const okA = [await act('g1-' + ids.g)]; okA.push(await act('wr' + await p.eval(`G.player.weapons.findIndex((w) => w.id === '${ids.g}')`) + '-epic'));
    await page('skill'); okA.push(await act('ss2-' + ids.s)); await page('buff'); okA.push(await act('b+s_maxHp_1')); await page('stat'); okA.push(await act('cls_' + ids.cls)); await p.eval('G.game.run.coins = 0; 1'); okA.push(await act('addCoin'));
    const buffs = await p.eval('G.player.buffs.size'); await sleep(1500); check(okA.every(Boolean), 'every button of it there ' + JSON.stringify(okA));
    check(await p.eval("G.Coop.VS.S.ph === 'rest' && G.game.state === 'modal'"), 'nothing goes on behind it');
    await p.eval("document.getElementById('dv-close').click(); 1"); await sleep(200); const end1 = await p.eval('G.Coop.VS.S.end - performance.now()');
    check(Math.abs(end0 - end1) < 1500 && await p.eval("!!document.getElementById('vs-ok') && G.game.state === 'modal'"), `closed: the scores, the time left as it was (${Math.round(end0)} / ${Math.round(end1)})`);
    await p.eval('G.Coop.VS.sayReady(); 1'); check(await phase('ready', 2, 5000) && await phase('fight', 2), 'the next bout');
    const mine = await J(`(() => { const P = G.player, w = G.weapons.gunSlots()[1]; return { gun: w && w.id, rar: w && w.def.rarity, mag: w && w.mag, sk: P.skills[2] && P.skills[2].id, buffs: P.buffs.size, cls: P.cls, rc: G.game.run.cls, coins: G.game.run.coins, full: P.hp >= P.stats.maxHp - 0.01 }; })()`);
    check(mine.gun === ids.g && mine.rar === 'epic' && mine.mag > 0 && mine.sk === ids.s && mine.buffs === buffs && buffs > 0 && mine.cls === ids.cls && mine.rc === ids.cls && mine.coins === 10000, 'the build as it was made ' + JSON.stringify(mine));
    check(await p.eval('(() => { const b = G.Dev.versus.bots()[0]; return b.hp === b.max && !b.dead; })()'), 'the CPU whole again');
    // ---------------- what may be laid on you at once, each by its button
    const seen = {
      st: "(G.Coop.VS.cc.got || [])[0] === 'スタン'", fz: "(G.Coop.VS.cc.got || [])[0] === '凍結'", rt: 'G.Coop.VS.cc.root > 0', sl: 'G.player.st.slow > 0', pl: 'G.player.pos.distanceTo(window.__at) > 1', kn: 'G.player.pos.distanceTo(window.__at) > 1',
      tm: 'G.Coop.VS.cc.slow.length > 0', bn: 'G.player.st.burn > 0', po: 'G.player.st.poison > 0',
    };
    for (const k in seen) {
      await p.eval("Object.assign(G.Coop.VS.cc, { stun: 0, root: 0, grace: 0, slow: [], got: null }); G.player.elFrozen = 0; G.player.frzGrace = 0; G.player.st = {}; G.player.vel.set(0, 0, 0); window.__at = G.player.pos.clone(); 1");
      const there = await press('vb_' + k); check(there && await got(seen[k], 5000), 'the button lays it on you: ' + k); await sleep(150);
    }
    // ---------------- a turret set down by you strikes it, though it is never still (set down where it sees it: each bout is in another room)
    const tq = await J(`(() => { const P = G.player, b = G.Dev.versus.bots()[0]; P.hp = P.stats.maxHp; const w = G.world, eye = new THREE.Vector3(b.pos.x, b.pos.y + 1.2, b.pos.z); let f = P.pos.clone();
      for (let r = 10; r > 3; r -= 2) for (let k = 0; k < 16; k++) { const x = b.pos.x + Math.cos(k / 16 * 6.283) * r, z = b.pos.z + Math.sin(k / 16 * 6.283) * r, y = w.floorBelow(x, b.pos.y + 1, z); if (Math.abs(y - b.pos.y) < 0.6 && w.boxFree(x - 0.4, y + 0.1, z - 0.4, x + 0.4, y + 1.5, z + 0.4) && w.los(new THREE.Vector3(x, y + 1.1, z), eye)) { f.set(x, y, z); r = 0; break; } }
      const C = G.combat, Q = window.__tq = { shots: 0, hits: 0, ph: [], room: G.Coop.Venue && G.Coop.Venue.now ? String(G.Coop.Venue.now()) : '' }, sp = C.spawnProjectile, de = C.damageEnemy; Q.off = () => { C.spawnProjectile = sp; C.damageEnemy = de; };
      C.spawnProjectile = function (o) { if (o && o.info && o.info.src === 'ally') Q.shots++; return sp.apply(this, arguments); }; C.damageEnemy = function (e, a, i) { const r = de.apply(this, arguments); if (i && i.src === 'ally' && r > 0) Q.hits++; return r; };
      Q.t = C.spawnTurret(f, 20, C.scale(30)); return { hp: b.hp, from: f.distanceTo(b.pos) }; })()`);
    const tk = await got(`G.Dev.versus.bots()[0].hp < ${tq.hp} - 0.5`, 14000); await sleep(3000);
    const tz = await J("(() => { const Q = window.__tq; Q.off(); const b = G.Dev.versus.bots()[0]; return { shots: Q.shots, hits: Q.hits, ph: G.Coop.VS.S.ph, n: G.Coop.VS.S.n, left: +Q.t.t.toFixed(1), panel: !!document.getElementById('dev-panel'), state: G.game.state, inv: b.inv > 0, on: G.combat.allies.includes(Q.t), room: Q.room }; })()");
    check(tk && tz.hits > 0, 'your turret strikes the CPU ' + JSON.stringify(Object.assign({ from: +tq.from.toFixed(1) }, tz)));
    // ---------------- given up as a draw, then ended
    await press('vbDraw'); check(await phase('end', 2, 4000) && await p.eval('G.Coop.VS.S.wn === -1') && await phase('ready', 3), 'a draw, and the same again');
    await phase('fight', 3); await press('vbEnd'); check(await got("!!document.getElementById('vs-home')", 8000), 'ended: the scores');
    await p.eval("document.getElementById('vs-home').click(); 1"); check(await got('G.Lobby.active', 40000), 'and back to the hall'); await sleep(600);
    const s1 = await J(LEFT), save1 = await J(SAVED);
    check(JSON.stringify(s0) === JSON.stringify(s1), 'nothing of it left ' + JSON.stringify(s1)); check(!(await p.eval('!!G.game.won || !!G.game.bout')), 'nor of the clear');
    check(JSON.stringify(save0) === JSON.stringify(save1), 'the records and the saved runs as they were');
    check(!p.errs.length, 'no errors ' + p.errs.slice(0, 3).join(' | ').slice(0, 700));
  } finally { ch.close(); srv.close(); }
  console.log(fails.length ? `\nVSBOT TEST FAILED (${fails.length})` : '\nVSBOT TEST PASSED');
  process.exit(fails.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
