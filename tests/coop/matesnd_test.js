'use strict';
// What a friend's gun, blade and flamethrower sound like on your screen: from where they stand (the side, the fall-off), as many as were
// made and at their own pace, and your own as they always were. Looked at where a sound is asked for - the place, the count, the nodes made
// for it - as nothing is to be heard here. Also: a sound written into a take is placed when it is played again; the guardian's are whole
// across its fight; three friends at full fire leave the seats of the foes' guns alone.
//   node tests/coop/matesnd_test.js          (COOP_ROOT=<another copy>: the same on that one)
const path = require('path');
const { serve, launch, sleep } = require('./cdp');
const ROOT = process.env.COOP_ROOT || path.resolve(__dirname, '..', '..');
const PORT = +process.env.COOP_PORT || 10037;
(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000);
  const fails = [];
  const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
  try {
    const q = '&local=1&lat=40&jit=20', room = 'M' + Math.random().toString(36).slice(2, 6).toUpperCase();
    const h = await ch.page(`http://127.0.0.1:${PORT}/coop.html?room=${room}&host=1&name=Host${q}`);
    await h.until('window.G && G.Coop && G.Coop.role === "host" && G.game.state === "title"', 90000);
    await h.booted(); await sleep(300);
    const g = await ch.page(`http://127.0.0.1:${PORT}/coop.html?room=${room}&name=Guest${q}`);
    await g.booted();
    await g.until('window.G && G.Coop && G.Coop.id === 1', 90000);
    for (const p of [h, g]) await p.eval('G.renderer.render = () => {}; G.renderer.compile = () => {}; G.Warm = null; G.save.data.settings.volume = 0; G.sfx.setVolume(0); 1');
    await h.eval('G.Coop.begin(); G.game.dev = { god: true, speed: 1, freeze: true }; 1');
    await g.until('G.game.run && G.game.state === "playing" && G.Coop.fpOk !== undefined', 60000);
    for (const p of [h, g]) { await p.running(); await p.send('Runtime.evaluate', { expression: 'G.sfx.init(); G.sfx.resume(); G.sfx.setVolume(0); 1', userGesture: true }); await p.eval('G.game.dev = { god: true, speed: 1, freeze: true }; 1'); }
    for (const p of [h, g]) await p.until('G.sfx.now() > 0.2', 10000);
    // __R: every sound asked for: its name, what it was given, the place it was put at (A.from), whether another player's word made it, and the
    // nodes made for it - pan, and lv: the stage that holds the fall-off (1 where it has no place). __pin: this player kept there, looking
    // along yaw. __click: the button for one frame, __hold: down
    await Promise.all([h, g].map((p) => p.eval(`(() => {
      const A = G.sfx, P = G.player, I = G.input, R = window.__R = []; let cur = null, nodes = null;
      const BP = BaseAudioContext.prototype;
      for (const m of ['createGain', 'createStereoPanner']) { const f = BP[m]; BP[m] = function () { const n = f.apply(this, arguments); if (nodes) nodes[m === 'createGain' ? 'g' : 'p'].push(n); return n; }; }
      if (A.from) { const f0 = A.from; A.from = function (pos, o, f) { const was = cur; cur = pos ? { pos: [pos.x, pos.y, pos.z], o: Object.assign({}, o) } : null; try { return f0.call(A, pos, o, f); } finally { cur = was; } }; }
      for (const k of ['swing', 'meleeHit', 'melee', 'gun', 'launcher', 'whoosh', 'rumble', 'attackWind', 'zap', 'loop', 'loopFrom', 'chain']) { const f = A[k]; if (!f) continue; A[k] = function () {
        const top = !nodes; if (top) nodes = { g: [], p: [] };
        try { return f.apply(A, arguments); } finally { if (top) { const a = [...arguments].map((v) => (v && Number.isFinite(v.x) ? [v.x, v.y, v.z] : v && typeof v === 'object' ? Object.assign({}, v, v.pos ? { pos: [v.pos.x, v.pos.y, v.pos.z] } : null) : v));
          R.push({ k, a, at: cur, net: !!G.Coop._fxNet, t: Date.now(), pan: nodes.p.length ? nodes.p[0].pan.value : null, lv: nodes.p.length && nodes.g[1] ? nodes.g[1].gain.value : 1, n: nodes.g.length }); nodes = null; } } }; }
      window.__pin = null; window.__click = 0; window.__hold = false; let was = false;
      const pu = P.update; P.update = function (dt) {
        if (window.__click > 0) { window.__click--; I.mouse[0] = true; I.mpressed[0] = true; was = true; } else if (window.__hold) { I.mouse[0] = true; if (!was) I.mpressed[0] = true; was = true; } else if (was) { was = false; I.mouse[0] = false; I.mreleased[0] = true; }
        const r = pu.call(this, dt), p = window.__pin; if (p) { this.pos.set(p[0], p[1], p[2]); this.vel.set(0, 0, 0); this.yaw = p[3] || 0; } return r; };
      setInterval(() => { if (G.game.state !== 'playing' && !G.game.transitioning) { G.ui.clearScreen(); G.game.state = 'playing'; } }, 50);
      return 1; })()`)));
    const J = async (p, e) => JSON.parse(await p.eval(e.startsWith('await ') ? `(${e.slice(6)}).then((v) => JSON.stringify(v))` : `JSON.stringify(${e})`));
    const clear = () => Promise.all([h.eval('__R.length = 0; 1'), g.eval('__R.length = 0; 1')]);
    // (the friend's on this page: by another's word, or a gun with no id of its own)
    const theirs = (p, k) => J(p, `__R.filter((r) => r.k === '${k}' && ('${k}' === 'gun' ? !(r.a[1] || {}).id : r.net))`);
    const ours = (p, k) => J(p, `__R.filter((r) => r.k === '${k}' && ('${k}' === 'gun' ? !!(r.a[1] || {}).id : !r.net))`);
    const at = (r) => (r && ((r.at && r.at.pos) || (r.a[1] && r.a[1].pos))) || null;
    const H0 = await J(h, '[G.player.pos.x, G.player.pos.y, G.player.pos.z]');
    // the host stands there looking along -z; the guest dx to its right, dz before it
    const put = async (dx, dz) => { await h.eval(`window.__pin = [${H0}, 0]; 1`); await g.eval(`window.__pin = [${H0[0] + dx}, ${H0[1]}, ${H0[2] - dz}, 0]; 1`); await sleep(250); };
    const near = (a, x, z) => !!a && Math.hypot(a[0] - x, a[2] - z) < 1.6;
    const falloff = (d) => 1 / (1 + Math.max(0, d - 2) * 0.09);

    // ---------------- the swing: once, from there, quieter with distance, gone at 40 m; the sides
    await g.eval("(() => { const P = G.player; P.meleeMode = true; G.weapons.equip(true); P.weapons.forEach((w) => { if (w) w.mag = 999; }); return 1; })()");
    await sleep(700);
    const swing = async (dx, dz) => {
      await put(dx, dz); await clear(); await g.eval('window.__click = 1; 1'); await sleep(750);
      return { mine: await ours(g, 'swing'), got: await theirs(h, 'swing') };
    };
    const tab = {};
    for (const d of [2, 10, 20, 40]) {
      const s = await swing(d, 0), r = s.got[0]; tab[d] = r && (r.n || d < 30) ? r.lv : 0;
      check(s.mine.length === 1 && !s.mine[0].at, `${d} m: a light swing is one sound on the swinger's own screen, with no place (${s.mine.length})`);
      if (d < 30) check(s.got.length === 1 && near(at(r), H0[0] + d, H0[2]), `${d} m: the first swing of a string is heard once by the friend, from there (${s.got.length}, ${JSON.stringify(at(r))})`);
      else check(s.got.length === 0, `${d} m: not heard at all (${s.got.length})`);
    }
    console.log('      swing, by distance: ' + JSON.stringify(tab));
    check(tab[2] > 0.9 && tab[10] < tab[2] && tab[20] < tab[10] * 0.6 && tab[40] === 0, 'it falls off with distance');
    const R = (await swing(6, 0)).got[0], L = (await swing(-6, 0)).got[0];
    check(!!R && !!L && R.pan > 0.3 && L.pan < -0.3, `on the right it is on the right, on the left on the left (${R && R.pan} / ${L && L.pan})`);

    // ---------------- the blow landing
    const foes = 'G.enemies.list.filter((e) => e.alive && !e.custom && e._nid && e.state !== "spawn" && !e.burrowed && !e.untargetable)';
    await g.until(`${foes}.length >= 1`, 60000);
    let hits = [], mineH = [];
    for (let i = 0; i < 4 && !hits.length; i++) {
      const e = await J(g, `(() => { const e = ${foes}[${i} % ${foes}.length]; if (!e) return null; const c = e.centerPos(); return [c.x, e.pos.y, c.z, e.radius || 0.5]; })()`);
      if (!e) { await sleep(500); continue; }
      await h.eval(`window.__pin = [${e[0] + 5}, ${e[1]}, ${e[2]}, 0]; 1`); await g.eval(`window.__pin = [${e[0]}, ${e[1]}, ${e[2] + e[3] + 0.9}, 0]; G.player.pitch = 0; 1`); await sleep(400);
      await clear(); await g.eval('window.__click = 1; 1'); await sleep(800);
      hits = await theirs(h, 'meleeHit'); mineH = (await ours(g, 'meleeHit')).filter((r) => r.a[0]);
    }
    check(mineH.length >= 1 && hits.length === mineH.length && !!at(hits[0]) && hits[0].lv < 1, `the blow landing is heard by the friend, from there (${mineH.length} made, ${hits.length} heard)`);

    // ---------------- guns
    const arm = (arch) => g.eval(`(() => { const d = Object.values(G.WEAPON_BY_ID).find((x) => x.arch === '${arch}' && !x.mythic), P = G.player; P.meleeMode = false; if (G.weapons.melee) G.weapons.melee.show(false); P.weapons[P.wIdx] = G.weapons.make(d.id); P.weapon.mag = 9999; G.weapons.dirty = true; G.weapons.equip(true); return d.id; })()`);
    const rifle = await arm('rifle'); await sleep(500);
    const gun = {};
    for (const d of [2, 10, 20, 40, 60]) {
      await put(d, 0); await clear();
      await g.eval('(() => { const W = G.weapons, w = G.player.weapon; w.mag = 999; W.shoot(w, W.stats(w)); return 1; })()'); await sleep(350);
      const r = await theirs(h, 'gun'), m = await ours(g, 'gun'); gun[d] = r[0] ? +(r[0].lv).toFixed(3) : 0;
      check(r.length === 1 && near(at(r[0]), H0[0] + d, H0[2]) && r[0].a[1].rid === rifle && Math.abs(r[0].lv - falloff(Math.hypot(d, 0))) < 0.06 && r[0].pan > 0.3 * Math.min(1, d / 4), `${d} m: a shot is heard once, from there, as far down as a foe's (${r.length}, ${gun[d]})`);
      check(m.length === 1 && !m[0].a[1].pos && !m[0].at, `${d} m: and once on the shooter's own screen, as ever`);
    }
    console.log('      shot, by distance: ' + JSON.stringify(gun));

    // ---------------- fast fire: as many as were fired, at the gun's pace, none after it stops
    const smg = await arm('smg'); await put(6, 0); await sleep(500); await clear();
    await h.eval('window.__tr = 0; { const f = G.Coop.handlers.sh; G.Coop.handlers.sh = function () { window.__tr++; return f.apply(this, arguments); }; } 1');
    await g.eval('G.player.weapon.mag = 9999; window.__hold = true; 1'); await sleep(1500); await g.eval('window.__hold = false; window.__t1 = Date.now(); 1'); await sleep(700);
    const mg = await ours(g, 'gun'), hg = await theirs(h, 'gun'), words = await h.eval('window.__tr');
    const gaps = (l) => l.slice(1).map((r, i) => r.t - l[i].t).sort((a, b) => a - b), med = (l) => (l.length ? l[l.length >> 1] : -1);
    console.log(`      ${smg}: fired ${mg.length}, heard ${hg.length}, words ${words}; gap ${med(gaps(mg))} / ${med(gaps(hg))} ms; the last one ${hg.length && mg.length ? hg[hg.length - 1].t - mg[mg.length - 1].t : '-'} ms after`);
    check(mg.length > 12 && Math.abs(hg.length - mg.length) <= mg.length * 0.15, `a submachine gun held for 1.5 s: ${mg.length} shots, ${hg.length} heard`);
    check(Math.abs(med(gaps(hg)) - med(gaps(mg))) < 25, `at its own pace (${med(gaps(mg))} ms between two, heard ${med(gaps(hg))})`);
    check(hg.length > 0 && mg.length > 0 && hg[hg.length - 1].t - mg[mg.length - 1].t < 400, 'none 0.3 s (and the line) after it stopped');
    check(words <= 15, `the lines drawn and the shots the foes hear are no more than before (${words} words)`);
    await clear(); await sleep(300);
    await g.eval('(() => { const W = G.weapons, w = G.player.weapon, s = W.stats(w), f = () => W.shoot(w, s); f(); setTimeout(f, 60); return 1; })()'); await sleep(700);
    check((await theirs(h, 'gun')).length === 2, `two quick shots and no more: two heard (${(await theirs(h, 'gun')).length})`);

    // ---------------- the flamethrower
    await arm('flame'); await put(6, 0); await sleep(500); await clear();
    await g.eval('G.player.weapon.mag = 9999; window.__hold = true; 1'); await sleep(1000);
    const run = await J(h, 'G.sfx.runsNow ? G.sfx.runsNow() : []'); await put(-6, 0); await sleep(400); const run2 = await J(h, 'G.sfx.runsNow ? G.sfx.runsNow() : []');
    await g.eval('window.__hold = false; 1');
    const loops = (await J(g, "__R.filter((r) => r.k === 'loop')")).length;
    check(run.length === 1 && run[0].lv > 0.3 && run[0].lv < 0.8 && run[0].pan > 0.3, `a flamethrower roars from where it is (${JSON.stringify(run)})`);
    check(run2.length === 1 && run2[0].key === run[0].key && run2[0].pan < -0.3, `the same one, moved as its bearer moves (${JSON.stringify(run2)})`);
    check(loops === 1, `and once on its bearer's own screen (${loops})`);
    check(await h.until('!G.sfx.runsNow || G.sfx.runsNow().length === 0', 3000).then(() => run.length > 0, () => false), 'let go, it is put away');

    // ---------------- a take, played in place of the parts, is placed too
    const tk = await J(h, `await (async () => { const A = G.sfx, L = A.listener, y0 = G.player.yaw, P = (x) => new THREE.Vector3(L.x + x, L.y, L.z); if (!A.from) return null; A._crowd = true;
      const one = (x) => { __R.length = 0; A.from(P(x), {}, () => A.chain(0.5, 0.8)); return __R[__R.length - 1]; };
      const live = one(5), p0 = A.takeStat.played; for (let i = 0; i < 100 && A.takeStat.played === p0; i++) { await new Promise((r) => setTimeout(r, 100)); if (i % 5 === 4) one(5); }
      const n0 = A.takeStat.played, r = one(5), l = one(-5), f = one(30), n1 = A.takeStat.played; A._crowd = false; return { live, r, l, f, n: n1 - n0 }; })()`);
    check(!!tk && tk.n === 3 && tk.r.pan > 0.3 && tk.l.pan < -0.3 && Math.abs(tk.r.lv - falloff(5)) < 0.05 && Math.abs(tk.f.lv - falloff(30)) < 0.05, `a sound with a take of it: played from the take, from its place (${tk && JSON.stringify({ n: tk.n, pan: [tk.r.pan, tk.l.pan], lv: [tk.r.lv, tk.f.lv] })})`);

    // ---------------- the guardian's, on the guest's screen
    const bossTab = {};
    for (const d of [5, 14, 25, 40]) {
      await put(d, 0); await clear();
      const said = await h.eval(`(() => { const BS = G.bosses, a0 = BS.active, p = new THREE.Vector3(${H0}); const b = { pos: p, def: { id: 'x' }, st: {}, K: [], clones: [], state: 'fight', update() { G.sfx.whoosh(0.8, 1); G.sfx.rumble(0.6, 0.8); G.sfx.swing(true, 'blade'); G.sfx.attackWind(p.clone().setY(p.y + 1.5), true); } };
        BS.active = b; try { BS.update(0.001); return 'ok'; } catch (e) { return String(e.stack).slice(0, 300); } finally { BS.active = a0; } })()`);
      if (said !== 'ok') console.log('      ' + said);
      await sleep(350);
      const o = {}; for (const k of ['whoosh', 'rumble', 'swing', 'attackWind']) { const r = (await theirs(g, k))[0]; o[k] = r ? +r.lv.toFixed(3) : 0; }
      bossTab[d] = o;
    }
    console.log('      a guardian, by distance: ' + JSON.stringify(bossTab));
    check([5, 14].every((d) => ['whoosh', 'rumble', 'swing'].every((k) => bossTab[d][k] > 0.97)), 'a guardian\'s sounds with no place of their own: whole up to 14 m');
    check(['whoosh', 'rumble', 'swing'].every((k) => bossTab[25][k] > 0.45 && bossTab[40][k] > 0.25), 'and still there across its hall (25 m, 40 m)');
    // a foe's, from the foe
    const foeAt = await J(h, `(() => { const e = G.enemies.list.find((x) => x.alive && !x.custom && x._nid); if (!e) return null; const f = e.animate; const K = G.Coop; const E = G.enemies.Enemy.prototype; __R.length = 0; const s0 = K.src; K.src = e; K.ownS = (K.ownS || 0) + 1; try { G.sfx.whoosh(0.4, 1); } finally { K.ownS--; K.src = s0; } const c = e.centerPos(); return [c.x, c.y, c.z]; })()`);
    await sleep(350); const fw = (await theirs(g, 'whoosh')).pop();
    check(!!foeAt && !!at(fw) && near(at(fw), foeAt[0], foeAt[2]), `a foe's comes from the foe (${JSON.stringify(at(fw))})`);

    // ---------------- three friends at full fire, one's own gun and a foe's: nobody's seat is taken
    const crowd = await J(h, `await (async () => { const A = G.sfx, K = G.Coop, L = A.listener; if (!K.hearGun) return null; const V = (x, z) => new THREE.Vector3(L.x + x, L.y, L.z + z);
      A.vstat.by = {}; A.vstat.load = 0; __R.length = 0; const id = G.WEAPONS.find((w) => w.arch === 'smg').id, t0 = performance.now(); let foe = 0, foeOk = 0, k = 0;
      while (performance.now() - t0 < 2500) { for (const i of [11, 12, 13]) K.hearGun({ i, snd: 'smg', gi: id, gr: 'rare', au: 1, n: 2, g: 69 }, V(i === 11 ? 5 : i === 12 ? -8 : 0, i === 13 ? 12 : 0)); A.gun('smg', { auto: true, id, rar: 'rare' });
        if (k++ % 4 === 0) { foe++; const r0 = A.vstat.by.gun || 0; A.gun('sniper', { pos: V(10, 10) }); if ((A.vstat.by.gun || 0) === r0) foeOk++; } await new Promise((r) => setTimeout(r, 138)); }
      await new Promise((r) => setTimeout(r, 300)); return { by: A.vstat.by, load: Math.round(A.vstat.load), jam: A.late.jam, mates: __R.filter((r) => r.k === 'gun' && r.at).length, foe, foeOk, own: __R.filter((r) => r.k === 'gun' && (r.a[1] || {}).id).length }; })()`);
    console.log('      three at once: ' + JSON.stringify(crowd));
    check(!!crowd && crowd.foeOk === crowd.foe && !(crowd.by.mate > crowd.mates * 0.1) && crowd.load < 1200, 'three friends at full fire: all heard, and every shot of a foe with them');
    check(!h.errs.length, 'no errors on the host ' + h.errs.slice(0, 3).join(' | '));
    check(!g.errs.length, 'no errors on the guest ' + g.errs.slice(0, 3).join(' | '));
  } finally { ch.close(); srv.close(); }
  console.log(fails.length ? `\nMATESND TEST FAILED (${fails.length})` : '\nMATESND TEST PASSED');
  process.exit(fails.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
