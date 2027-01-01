'use strict';
// The things on the ground, each as the thing it is (js/groundlook.js):
//  - every item there is has a shape (guns bare and with one of everything on them, armour whole and broken in every material and rarity,
//    stacks of one, two and three, what flies from the fallen): no error, nothing empty, six drawings at most, on its floor side up;
//  - the box given out (half) is the box of what is seen, to 5 mm, its middle at the origin, the longest side along x, the thinnest along y;
//    the table kept for what is not made yet (FACTS) says the same to 5 mm - when it does not, the test prints the lines to put in;
//  - the same things put down and taken up two hundred times leave nothing behind: no shape, picture or shader more than before;
//  - shapes past the number kept are let go, those lying in the world stay;
//  - a thing let fall before its shape is ready holds the frame no longer than a moment, and is there soon after.
//   COOP_PORT=9941 node tests/groundlook_test.js
const path = require('path');
const { serve, launch, sleep } = require('./coop/cdp');
const ROOT = path.resolve(__dirname, '..');
const PORT = +process.env.COOP_PORT || 9941;
(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000);
  const fails = [];
  const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
  try {
    const p = await ch.page(`http://127.0.0.1:${PORT}/index.html?pc=1`);
    await p.until("window.G && G.game && G.game.state === 'title'", 240000);
    await p.booted();
    await p.eval("G.save.data.settings.askTutorial = false; G.save.data.settings.volume = 0; G.sfx.setVolume(0); 1");
    const ev = async (js) => JSON.parse(await p.eval(`(async () => JSON.stringify(await (async () => { ${js} })()))()`));
    // the ones that stand for their kinds are made behind the title by themselves
    const R0 = await p.until('G.GroundLook._queue.length === 0 && G.GroundLook._done.size >= 10', 60000).then(() => true, () => false);
    check(R0, 'what stands for each kind is made behind the title');

    // ---- every item
    const A = await ev(`
      const GL = G.GroundLook, IV = G.Inv, out = { n: 0, bad: [], calls: [], facts: [], worst: ['', 0], tris: ['', 0] }, wait = () => new Promise((r) => setTimeout(r, 0));
      const mk = (type, id, x) => Object.assign({ type, id }, type === 'item' ? { n: 1 } : {}, x), L = [];
      for (const d of G.WEAPONS) L.push(mk('gun', d.id));
      const by = {}; for (const a of G.ATTACHMENTS) (by[a.slot] = by[a.slot] || []).push(a.id);
      G.WEAPONS.forEach((d, i) => { const atts = {}; for (const s in by) { const can = by[s].filter((a) => G.attOk(G.ATT_BY_ID[a], { def: d, el: d.el })); if (can.length) atts[s] = can[i % can.length]; } if (i % 3 === 0) L.push(mk('gun', d.id, { gun: { rar: 'epic', atts } })); });
      for (const d of G.MELEE) L.push(mk('melee', d.id));
      for (const d of G.ATTACHMENTS) L.push(mk('att', d.id));
      for (const d of G.ITEMS) for (const n of [1, 2, 3, 9]) L.push(mk('item', d.id, { n }));
      L.push(mk('kit', 'h_medkit'));
      for (const d of G.VALUABLES) L.push(mk('valuable', d.id));
      for (const d of G.ARMOR) for (const broken of [false, true]) L.push(mk('armor', d.id, broken ? { broken } : {}));
      const F = [], had = new Set(), box = new THREE.Box3(), v = new THREE.Vector3();
      for (const it of L) {
        const tag = it.type + ' ' + it.id + (it.n > 1 ? ' x' + it.n : '') + (it.broken ? ' broken' : '') + (it.gun ? ' fitted' : ''); out.n++;
        let r; try { r = GL.of(it, true); } catch (e) { out.bad.push(tag + ': ' + e.message); continue; }
        let n = 0, tri = 0; r.group.updateMatrixWorld(true); box.makeEmpty(); r.group.traverse((o) => { if (o.isMesh) { n++; const g = o.geometry, k = (g.index || g.attributes.position).count / 3; tri += k; if (!o.material || !(k > 0)) out.bad.push(tag + ': an empty piece'); g.computeBoundingBox(); box.union(g.boundingBox.clone().applyMatrix4(o.matrixWorld)); if (g.attributes.position.array.some((x) => !isFinite(x))) out.bad.push(tag + ': a corner that is no number'); } });
        if (!n || !tri) { out.bad.push(tag + ': nothing to see'); continue; }
        if (n > 6) out.calls.push(tag + ' ' + n); if (n > out.worst[1]) out.worst = [tag, n]; if (tri > out.tris[1]) out.tris = [tag, tri];
        const s = box.getSize(v).multiplyScalar(0.5), h = r.half, near = (a, b) => Math.abs(a - b) <= 0.005; if (!near(s.x, h.x) || !near(s.y, h.y) || !near(s.z, h.z)) out.bad.push(tag + ': half ' + h.toArray().map((x) => x.toFixed(3)) + ' seen ' + s.toArray().map((x) => x.toFixed(3)));
        const c = box.getCenter(v); if (c.length() > 0.005) out.bad.push(tag + ': its middle is off by ' + c.length().toFixed(3)); if (h.x < h.z - 1e-3 || h.z < h.y - 1e-3) out.bad.push(tag + ': not lying (half ' + h.toArray().map((x) => x.toFixed(3)) + ')'); if (h.x < 0.0595) out.bad.push(tag + ': too small to find');
        if (!(r.mass > 0) || !['metal', 'leather', 'cloth', 'glass', 'stone', 'wood', 'paper'].includes(r.mat) || typeof r.float !== 'boolean') out.bad.push(tag + ': mass ' + r.mass + ' mat ' + r.mat);
        if (it.type !== 'gun' && it.type !== 'melee') { const k = GL._key(it), f = GL.FACTS[k]; if (!had.has(k)) { had.add(k); if (!f || Math.abs(f[0] / 2000 - h.x) > 0.005 || Math.abs(f[1] / 2000 - h.y) > 0.005 || Math.abs(f[2] / 2000 - h.z) > 0.005) F.push(it); } }
        if (out.n % 12 === 0) await wait();
      }
      out.facts = GL.facts(F); out.err = Object.keys(GL.err); return out;`);
    console.log('     ', A.n, 'things; most drawings', A.worst.join(' '), '; most triangles', A.tris.join(' '));
    for (const b of A.bad.slice(0, 20)) console.log('      ', b);
    check(!A.err.length && !A.bad.length, `every thing has its shape, lying, its box true (${A.bad.length} not, errors ${A.err.join(' ') || 'none'})`);
    check(!A.calls.length, `six drawings at most (${A.calls.slice(0, 6).join(', ') || 'all'})`);
    if (A.facts.length) console.log('      FACTS to put in:\n' + A.facts.join(','));
    check(!A.facts.length, `the table of boxes is true (${A.facts.length} lines are not)`);
    const B = await ev(`
      const GL = G.GroundLook, bad = []; GL.finish();
      for (const s of G.combat.LOOT_SHAPES.concat(['coin', 'orb'])) { const r = GL.loot(s, s === 'coin' ? {} : { color: 0x4d9be6 }); GL.finish(); let n = 0; r.group.traverse((o) => { if (o.isMesh) n++; }); if (!n || n > 7 || !(r.half.x > 0)) bad.push(s + ' ' + n); }
      for (const it of [{ type: 'gun', id: 'n_scout' }, { type: 'valuable', id: 'v_ring' }, { type: 'armor', id: 'ar_chest_plate_epic' }]) { const r = GL.loot(G.combat.lootShapeOf(it), { it, color: 0x4d9be6 }), L = r.half.x * 2; if (L < 0.19 || L > 0.5) bad.push(it.id + ' flies ' + L.toFixed(2) + ' m long'); }
      return bad;`);
    check(!B.length, `what flies from the fallen: every kind, seven drawings at most, neither lost nor in the way (${B.join(', ') || 'all'})`);

    // ---- nothing left behind
    await p.eval("G.save.data.noPick = {}; G.game.startRun({ id: 'normal', lv: 0 }, 0); 1");
    await p.until('!!G.game.run && !!G.world', 60000);
    await p.running(null, 180000);
    await p.eval("setInterval(() => { if (G.game.state === 'paused') { G.ui.clearScreen(); G.game.state = 'playing'; } }, 30); G.game.state = 'playing'; G.game.dev = { god: true, speed: 1 }; G.enemies.clear(); 1");
    await sleep(800);
    const C = await ev(`
      const GL = G.GroundLook, IV = G.Inv, P = G.player, frame = () => new Promise((r) => { let t = 0; const f = () => { if (++t >= 2) r(); else requestAnimationFrame(f); }; requestAnimationFrame(f); }), I = G.renderer.info;
      P.pitch = -0.7; G.enemies.clear();
      const L = [{ type: 'gun', id: 'a_ranger', gun: { rar: 'rare', atts: { optic: 'o_4x' } } }, { type: 'armor', id: 'ar_chest_plate_rare' }, { type: 'armor', id: 'ar_head_chain_common', broken: true }, { type: 'valuable', id: 'v_skull' }, { type: 'item', id: 'h_fairy', n: 2 }, { type: 'melee', id: 'm_axe' }, { type: 'att', id: 'o_reddot' }];
      const round = async () => { const grs = []; for (const it of L) { IV.dropToGround(it, P.pos.clone().addScaledVector(P.forward().setY(0).normalize(), 1.5)); grs.push(IV.ground[IV.ground.length - 1]); } await frame(); for (const g of grs) { g.g.traverse((o) => { if (o.geometry) seen.add(o.geometry); if (o.material) (o === g.star ? stars : mats).add(o.material); }); IV.unground(g); } }, seen = new Set(), mats = new Set(), stars = new Set(), up = new Set(); // (stars: the mark over a piece worth wearing, game.js recMat, comes on a clock of its own - in any round, or none)
      // (made ready first, then every one of them drawn: one that was finished after it had been taken up again would come to the GPU later)
      for (let i = 0; i < 2; i++) await round(); GL.finish(); for (let i = 0; i < 3; i++) await round();
      const a = { g: I.memory.geometries, t: I.memory.textures, p: I.programs.length, d: GL._done.size }; const m0 = mats.size, k0 = new Set(mats), s0 = new Set(seen), when = []; let turn = 0;
      // (three.js listens for a shape's end from the moment it is first drawn: every shape sent to the GPU from here on is told by that)
      const BG = THREE.BufferGeometry.prototype, on = BG.addEventListener; BG.addEventListener = function (t) { if (t === 'dispose') { up.add(this); when.push([turn, this]); } return on.apply(this, arguments); };
      for (turn = 1; turn <= 25; turn++) await round(); await frame(); delete BG.addEventListener; const mine = [...up].filter((g) => seen.has(g)).length;
      const where = {}; for (const g of up) if (!seen.has(g)) { let n = g.type + ' ' + g.attributes.position.count; G.scene.traverse((o) => { if (o.geometry === g) { let q = o; while (q && !q.name && q.parent && q.parent !== G.scene) q = q.parent; n += ' under ' + (q.name || q.type); } }); where[n] = (where[n] || 0) + 1; }
      return { a, b: { g: I.memory.geometries, t: I.memory.textures, p: I.programs.length, d: GL._done.size }, left: IV.ground.length, mine, turns: when.filter((q) => seen.has(q[1])).map((q) => q[0]), fresh: [...seen].filter((g) => !s0.has(g)).length, others: up.size - mine, stars: stars.size, mats: [m0, mats.size], more: [...mats].filter((m) => !k0.has(m)).map((m) => m.type + ' ' + (m.name || (m.color ? m.color.getHexString() : Object.keys(m.uniforms || {}).join(',')))), where };`);
    console.log('     ', JSON.stringify(C));
    // (the area goes on making its own meanwhile - the count of all shapes moves by a few: only those of the things put down are asked about)
    check(!C.mine && !C.fresh && !C.left && C.mats[1] === C.mats[0] && C.stars < 2 && C.b.d <= C.a.d && C.b.t <= C.a.t + 2 && C.b.p <= C.a.p, `two hundred put down and taken up: no shape, material, picture or shader more of theirs (${C.mine} sent again, ${C.fresh} new shapes, ${C.mats[1] - C.mats[0]} materials)`);

    // ---- the shapes kept, and those let go
    const D = await ev(`
      const GL = G.GroundLook, IV = G.Inv, P = G.player; const wait = (ms) => new Promise((r) => setTimeout(r, ms));
      IV.dropToGround({ type: 'valuable', id: 'v_crown' }, P.pos.clone()); const gr = IV.ground[IV.ground.length - 1]; GL.finish();
      for (const T of GL._done.values()) T.t = -1e9; const L = G.VALUABLES.map((d) => ({ type: 'valuable', id: d.id })).concat(G.ATTACHMENTS.map((d) => ({ type: 'att', id: d.id })));
      for (const it of L) { GL.prep([it]); GL.finish(); for (const T of GL._done.values()) if (T.key !== GL._key(it)) T.t = -1e9; } const out = { size: GL._done.size, keep: GL.KEEP, crown: GL._done.has('v_crown') };
      IV.unground(gr); return out;`);
    check(D.size <= D.keep + 1 && D.crown, `past ${D.keep} shapes the longest unseen are let go, one lying there is not (${JSON.stringify(D)})`);

    // ---- one let fall before it is ready
    const E = await ev(`
      const GL = G.GroundLook, IV = G.Inv, P = G.player, out = { t: [], left: 0 }, wait = (ms) => new Promise((r) => setTimeout(r, ms));
      for (const T of GL._done.values()) T.t = -1e9; for (const [k, T] of [...GL._done]) if (!T.hold && !T.live.some((g) => { while (g) { if (g.isScene) return true; g = g.parent; } return false; })) GL._done.delete(k);
      const L = [{ type: 'armor', id: 'ar_chest_leather_common', broken: true }, { type: 'armor', id: 'ar_feet_plate_rare' }, { type: 'valuable', id: 'v_idol' }, { type: 'valuable', id: 'v_skull' }, { type: 'valuable', id: 'v_relic' }, { type: 'armor', id: 'ar_head_cloth_common' }, { type: 'item', id: 'g_frag', n: 3 }, { type: 'att', id: 'g_belt' }];
      const grs = []; const t0 = performance.now(); for (const it of L) { const t = performance.now(); IV.dropToGround(it, P.pos.clone()); out.t.push(+(performance.now() - t).toFixed(1)); grs.push(IV.ground[IV.ground.length - 1]); } out.all = +(performance.now() - t0).toFixed(1);
      const seen = (g) => { let n = 0; g.g.traverse((o) => { if (o.isMesh && o.geometry.userData.shared) n++; }); return n; };
      for (let i = 0; i < 200 && grs.some((g) => !seen(g)); i++) await wait(50); out.ms = +(performance.now() - t0).toFixed(0); out.left = grs.filter((g) => !seen(g)).length; for (const g of grs) IV.unground(g); return out;`);
    console.log('     ', JSON.stringify(E));
    check(E.all < 120 && !E.left, `eight at once, none ready: ${E.all} ms held, all there after ${E.ms} ms`);
    const errs = (p.errs || []).filter((e) => !/pointer ?lock|favicon/i.test(e));
    check(!errs.length, `no errors in the page (${errs.slice(0, 2).join(' | ').slice(0, 300)})`);
  } catch (e) { fails.push(String(e && e.stack || e)); console.log('FAIL ' + (e && e.stack || e)); }
  finally { try { await ch.close(); } catch (e) { /* gone */ } srv.close(); }
  console.log(fails.length ? `\nGROUNDLOOK TEST FAILED (${fails.length})` : '\nGROUNDLOOK TEST PASSED');
  process.exit(fails.length ? 1 : 0);
})();
