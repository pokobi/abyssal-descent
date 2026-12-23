'use strict';
// The people of the rooms and of the encounters (js/keepfigs.js, js/keepfolk.js), solo:
//  - every encounter (areas.js AR.EVENTS) and every room with a keeper has a figure of its own, no foe's body is used for any of them (in the room itself: the next area's foes are made ready meanwhile, out of sight);
//  - each is made in the worker (js/keepwork.js), sound (no broken numbers), no heavier than a mercenary, of a person's height;
//  - in its room: there when the black goes, on the floor it stands on, turned to you when you come near, moving; a deal makes it move
//    otherwise than standing;
//  - gone with the room: the shapes on the card come back to what they were, no more than the few lately met are held;
//  - with no worker to be had they are made all the same, the same shapes;
//  - all this with every script asked for under a release's mark (?v=, as docs/tools/release.sh writes it into index.html): the worker starts, reads its
//    own files under the same mark, and it is from it that the shapes come.
//   COOP_PORT=9973 [SHOTS=<folder>] node tests/keepers_test.js      (about 2 min; the sound off)
const path = require('path'), fs = require('fs');
const { serve, launch } = require('./coop/cdp');
const ROOT = path.resolve(__dirname, '..'), PORT = +process.env.COOP_PORT || 9973, SHOTS = process.env.SHOTS || '';
const ROOMS = [['shop', 'pawn'], ['alchemy', 'alch'], ['bank', 'bank'], ['auction', 'auction'], ['offering', 'offering'], ['casino', 'dealer'], ['forge', 'forge']], STEP = { pawn: 0.12 }; // STEP: the floor drawn inside the counter's ring stands so much over the ground (pawn.js)
(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(+process.env.CDP_PORT || PORT + 1000);
  // (the page as a release has it; what is asked for of js/ is written down)
  const MARK = 'test', asked = [], plain = srv.listeners('request')[0]; srv.removeAllListeners('request');
  srv.on('request', (q, r) => { if (q.url.startsWith('/js/')) asked.push(q.url); if (!q.url.startsWith('/index.html')) return plain(q, r); r.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' }); r.end(fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8').replace(/(<script src="js\/[^"?]+)"/g, `$1?v=${MARK}"`)); });
  const watch = "window.__wk = { urls: [], made: [], bad: [] }; window.Worker = class extends Worker { constructor(u, o) { super(u, o); if (!String(u).includes('keepwork.js')) return; __wk.urls.push(String(u)); this.addEventListener('message', (e) => (e.data && e.data.parts ? __wk.made.push(e.data.t) : __wk.bad.push(String(e.data && e.data.err).slice(0, 200)))); this.addEventListener('error', (e) => __wk.bad.push(String(e.message).slice(0, 200))); } };";
  const fails = [], check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
  try {
    const p = await ch.page(`http://127.0.0.1:${PORT}/index.html?pc=1`, watch);
    await p.until("window.G && G.game && G.game.state === 'title'", 200000); await p.booted(360000);
    const J = async (js) => JSON.parse(await p.eval(`(async () => JSON.stringify(await (async () => { ${js} })()))()`));
    const shot = async (n) => { if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await p.shot(path.join(SHOTS, 'keeper_' + n + '.png')); } };
    await p.eval("window.ABYSS_NOARR = 1; G.save.data.settings.volume = 0; G.save.data.settings.askTutorial = false; G.save.write(); G.sfx.setVolume && G.sfx.setVolume(0); G.ui.clearScreen(); G.game.startRun({ id: 'normal', lv: 0 }, 0); 1");
    await p.until('!!G.game.run && !!G.world && !G.game.transitioning && !G.game._warming', 90000); await p.running(undefined, 120000);
    await J(`const GM = G.game, P = G.player, KF = G.KeepFigs; GM.dev = { god: true, speed: 1 };
      window.__foes = []; const bm = G.enemies.buildModel; G.enemies.buildModel = function (d) { const m = bm.apply(this, arguments); if (GM._warming || GM.transitioning) __foes.push([d && d.id, m && m.group]); return m; };
      window.__run = (secs, each) => { for (let t = 0; t < secs; t += 1 / 30) { if (GM.state !== 'playing') { G.ui.clearScreen(); GM.state = 'playing'; } P.dead = false; if (each) each(t); GM.step(1 / 30, 1); } };
      window.__enter = async (n, kind, seed) => { __foes.length = 0; G.Run.field = () => 'dusk'; GM.seed = seed; GM.area = n - 1; GM.transitioning = false; GM.rewardPending = null; G.ui.clearScreen(); GM.state = 'playing'; GM.enterArea(n, kind); for (let i = 0; i < 1200 && (GM._warming || GM.transitioning); i++) await new Promise((r) => setTimeout(r, 50)); };
      window.__who = () => { const w = G.world, L = [...(w.keepers || []), ...w.interactables.filter((i) => i.model && KF.MAKE[i.model.type]).map((i) => i.model)]; if (G.Casino.dealer && G.Casino.dealer.world === w && !L.includes(G.Casino.dealer)) L.push(G.Casino.dealer); return [...new Set(L)]; };
      window.__sum = (m) => { let meshes = 0, tris = 0, bad = 0; const B = new THREE.Box3(), seen = new Set(); m.group.updateMatrixWorld(true); m.group.traverse((o) => { if (!o.isMesh) return; const g = o.geometry; meshes++; if (seen.has(g)) return; seen.add(g); tris += g.index ? g.index.count / 3 : g.attributes.position.count / 3; for (const k in g.attributes) { const a = g.attributes[k].array; for (let i = 0; i < a.length; i += 7) if (!Number.isFinite(a[i])) bad++; } B.expandByObject(o); }); const s = B.getSize(new THREE.Vector3()); return { meshes, tris: Math.round(tris), bad, h: +s.y.toFixed(2), lo: +(B.min.y - m.group.position.y).toFixed(2) }; };
      window.__bones = (m) => { const o = []; for (const k in m.fig.N) o.push(...m.fig.N[k].quaternion.toArray(), ...m.fig.N[k].position.toArray()); return o; };
      window.__diff = (a, b) => Math.sqrt(a.reduce((s, v, i) => s + (v - b[i]) ** 2, 0)); return 1;`);
    const ids = await J('return G.Areas.EVENTS.map((e) => e.id);'), all = [...ids, ...ROOMS.map((r) => r[1]), 'road'];
    const none = await J(`return ${JSON.stringify(all)}.filter((id) => !G.KeepFigs.MAKE[id]);`); check(!none.length, `a figure of its own for each of the ${all.length}` + (none.length ? ': none for ' + none.join() : ''));
    // ---- the rooms, then the encounters two and three at a time
    const met = new Set(), one = async (kind, n, who) => {
      const r = await J(`const GM = G.game, P = G.player; ${kind === 'event' ? `window.__folk = window.__folk || G.Areas.folkOf; G.Areas.folkOf = () => G.Areas.EVENTS.filter((e) => ${JSON.stringify(who)}.includes(e.id));` : ''} await __enter(${n}, '${kind}', 4242);
        const L = __who(), out = { ready: L.every((m) => !!m.fig), foes: __foes.filter(([, g]) => { for (let o = g; o; o = o.parent) if (o === G.world.group) return true; return false; }).map((f) => f[0]), who: [] };
        for (const m of L) { const g = m.group.position, y = G.world.groundAt(g.clone().setY(g.y + 0.6), 0.1, 3), s = Object.assign({ id: m.type, off: +(g.y - y).toFixed(2) }, __sum(m)); const at = (d) => () => { P.pos.set(g.x + 0.5 * d, g.y, g.z + 0.86 * d); P.vel.set(0, 0, 0); };
          __run(2.5, at(2.6)); const a = __bones(m); const f = m.fig, dx = P.pos.x - g.x, dz = P.pos.z - g.z, hd = new THREE.Vector3(0, 0, 1).applyQuaternion(f.N.head.getWorldQuaternion(new THREE.Quaternion())); s.look = +Math.abs(G.U.wrapAngle(Math.atan2(hd.x, hd.z) - Math.atan2(dx, dz))).toFixed(2); f.doing = null; __run(0.4, at(2.6)); const b = __bones(m); m.act('deal'); let far = 0; for (let i = 0; i < 12; i++) { __run(0.06, at(2.6)); far = Math.max(far, __diff(b, __bones(m))); } s.still = +__diff(a, b).toFixed(3); s.deal = +far.toFixed(3); s.nan = __bones(m).some((v) => !Number.isFinite(v)); out.who.push(s); }
        return out;`);
      for (const s of r.who) { met.add(s.id); check(s.bad === 0 && !s.nan && s.meshes >= 10 && s.meshes <= 60 && s.tris < 95000 && s.h > 0.7 && s.h < 2.6, `${s.id}: sound (${s.meshes} pieces, ${s.tris} faces, ${s.h} m)`); check(Math.abs(s.off - (STEP[s.id] || 0)) < 0.06 && s.lo > -0.12 && s.lo < 0.45, `${s.id}: on its floor (${s.off}, lowest ${s.lo})`); check(s.look < 0.75 && s.deal > 0.02, `${s.id}: looks at you (${s.look}), moves at a deal (${s.deal})`); }
      check(r.ready && r.who.length >= who.length, `${kind}: there when the black goes (${r.who.map((s) => s.id).join()})`); check(!r.foes.length, `${kind}: no foe's body among them ${r.foes.join()}`); await shot(kind + '_' + who.join('_'));
    };
    for (const [kind, id] of ROOMS) await one(kind, 4, [id]);
    for (let i = 0; i < ids.length; i += 2) await one('event', 4, i + 1 < ids.length ? ids.slice(i, i + 2) : [ids[i], ids[0]]); // (two to a room: AR.folkN alone)
    const miss = all.filter((id) => !met.has(id) && id !== 'road'); check(!miss.length, 'every one of them met ' + miss.join());
    // ---- they go with their room
    const mem = await J(`const R = [], KF = G.KeepFigs, GM = G.game, info = G.renderer.info; for (let i = 0; i < 6; i++) { await __enter(2, 'combat', 4242); G.enemies.clear(); __run(1); for (let k = 0; k < 20; k++) await new Promise((r) => requestAnimationFrame(r)); R.push(info.memory.geometries); G.Areas.folkOf = () => G.Areas.EVENTS.slice(i * 2, i * 2 + 2); await __enter(4, 'event', 4242); __run(6); for (let k = 0; k < 20; k++) await new Promise((r) => requestAnimationFrame(r)); } return { R, kits: Object.keys(KF.T.KIT).filter((k) => KF.MAKE[k]).length };`);
    check(mem.R[5] <= mem.R[1] + 30, `the card holds no more after them than before (${mem.R.join(' ')})`); check(mem.kits <= 12, `no more than those lately met are held (${mem.kits})`);
    // ---- without a worker
    const two = await J(`const KF = G.KeepFigs, KIT = KF.T.KIT, n = (K) => Object.keys(K.bones).sort().map((b) => b + Object.keys(K.bones[b]).filter((s) => s !== 'hull').sort().map((s) => s + K.bones[b][s].attributes.position.count).join()).join(' '); delete KIT.bard; KF.want(['bard'], true); for (let i = 0; i < 600 && !KIT.bard; i++) await new Promise((r) => setTimeout(r, 50)); const a = KIT.bard && n(KIT.bard); delete KIT.bard; const b = n(KF.kitOf('bard')); return { a, b };`);
    check(!!two.a && two.a === two.b, 'the same made here as in the worker' + (two.a === two.b ? '' : ': ' + two.a + ' / ' + two.b));
    // ---- under a release's mark
    const wk = await J('return __wk;'), own = asked.filter((u) => u.startsWith('/js/keepwork.js')), bare = asked.filter((u) => !u.includes('v=' + MARK)), twice = ['util.js', 'gfx.js', 'avatar.js', 'mercfigs.js', 'keepfigs.js', 'keepfolk.js'].filter((f) => asked.filter((u) => u === `/js/${f}?v=${MARK}`).length < 2);
    check(wk.urls.length > 0 && !wk.bad.length && own.every((u) => u.startsWith(`/js/keepwork.js?v=${MARK}&three=`)) && !bare.length && !twice.length, `the worker and its files asked for under the release's mark (${wk.urls.length} started)` + [...wk.bad, ...bare, ...twice.map((f) => f + ' not asked for by the worker')].slice(0, 6).map((x) => ' | ' + x).join(''));
    const unmade = [...met].filter((id) => !wk.made.includes(id)); check(!unmade.length && wk.made.includes('bard'), `every one of them came from the worker (${wk.made.length} shapes)` + (unmade.length ? ': not ' + unmade.join() : ''));
    check(!p.errs.length, 'no errors ' + p.errs.slice(0, 3).join(' | '));
  } catch (e) { fails.push(e.message); console.log('FAIL', e.message); } finally { await ch.close(); srv.close(); }
  console.log(fails.length ? `KEEPERS TEST FAILED (${fails.length})` : 'KEEPERS TEST PASSED'); process.exit(fails.length ? 1 : 0);
})();
