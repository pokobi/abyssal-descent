'use strict';
// A guest's skills set off by their keys (js/skillcast.js), two pages: what is gathered, set down on the floor and ended with a last blow
// lands on the host's foes as hard as the guest's page makes it, on those it was shown to reach and on no other; and the way the guest
// holds it - the step it has gathered to, a spot aimed at, two fists - is on its body on the host's screen (rp.ch, js/coop/body.js
// castArms), gone again when it goes off, is put away, when the guest goes down or its page is gone. The same of the host on the guest's.
//   node tests/coop/skillcast_test.js [id ...]     (none: the ones of SHORT below)     COOP_PORT: the port     Sound off.
const path = require('path');
const { serve, launch, sleep } = require('./cdp');
const ROOT = path.resolve(process.env.CAST_ROOT || path.join(__dirname, '..', '..'));
const PORT = +process.env.COOP_PORT || 9925;
const SHORT = ['spear', 'fireball', 'sk_shieldrush', 'gravity', 'decoy', 'ult_tsunami', 'ult_bladestorm', 'ult_bastion'];
const IDS = process.argv.slice(2).filter((a) => a[0] !== '-');
let fails = 0, n = 0;
const T0 = Date.now(), check = (ok, what) => { n++; console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails++; };

// ---------------- on both pages: a floor high over the area, the keys, the arms of the other one
function stage(at) {
  const P = G.player, I = G.input, A = G.abilities, SC = G.SkillCast, K = G.Coop, S = (window.__s = { at });
  Object.defineProperty(I, 'locked', { get: () => true, set: () => {}, configurable: true });
  G.world.addCollider(at[0] - 34, at[1] - 1, at[2] - 34, at[0] + 34, at[1], at[2] + 34, { surf: 'stone' });
  G.world.sky = null; if (G.Weather && G.Weather.reset) G.Weather.reset();   // (no storm: its bolts and the rain's water find the foes up here too)
  // (no blow of chance: two of them are to be compared)
  const rc = P.recalc; P.recalc = function () { const r = rc.apply(this, arguments); this.stats.critChance = 0; return r; }; P.recalc();
  S.key = (c, d) => { if (d) { if (!I.keys[c]) I.pressed[c] = true; I.keys[c] = true; } else { if (I.keys[c]) I.released[c] = true; I.keys[c] = false; } };
  S.btn = (b, d) => { if (d) { if (!I.mouse[b]) I.mpressed[b] = true; I.mouse[b] = true; } else { if (I.mouse[b]) I.mreleased[b] = true; I.mouse[b] = false; } };
  S.ready = (id, x, z, yaw, pitch) => {
    I.clear(); SC.putAway(); A.clearUltAuras(); P.temps.clear(); P.bladesT = 0; P.leap = P.lunge = null; if (G.game.state !== 'playing') { G.ui.clearScreen(); G.game.state = 'playing'; }
    P.pos.set(at[0] + x, at[1], at[2] + z); P.vel.set(0, 0, 0); P.yaw = yaw || 0; P.pitch = pitch || 0;
    const slot = G.SKILL_BY_ID[id].ult ? 0 : 1; while (P.skills.length < 4) P.skills.push(null); S.sk = P.skills[slot] = A.makeSlot(id); S.sk.cd = 0; S.kc = G.BIND['skill' + (slot + 1)][0]; S.id = id; S.shown = null;
    return 1;
  };
  S.look = () => { const c = SC.now(), sp = c && c.spot; if (sp && sp.at) S.shown = [sp.at.x, sp.at.z]; return c ? { on: !!c.on, lv: c.lv, k: c.kind, at: S.shown } : null; };
  S.arms = (id) => { const rp = K.players.get(id), B = rp && rp.body; if (!B) return null; const L = B.J.arms[0], R = B.J.arms[1], f = (v) => +v.toFixed(2); return { ch: rp.ch | 0, dead: !!rp.dead, L: [f(L.sh.rotation.x), f(L.sh.rotation.z), f(L.el.rotation.x)], R: [f(R.sh.rotation.x), f(R.sh.rotation.z), f(R.el.rotation.x)], k: f(B.chK || 0) }; };
  // (what the other one's body went through: each hold it was told of, in turn, and the arms as they were at the end of it)
  S.rec = (id) => { S.seq = []; S.last = {}; clearInterval(S.recT); S.recT = setInterval(() => { const a = S.arms(id); if (!a) return; if (S.seq[S.seq.length - 1] !== a.ch) S.seq.push(a.ch); S.last[a.ch] = a; }, 20); return 1; };
}
// the host's: foes that stand where they are put, and what the guest's blows took from each
function foes() {
  const E = G.enemies, K = G.Coop, S = window.__s, F = (S.F = []), def = G.ENEMY_BY_ID.skeleton_normal || G.ENEMIES[0]; S.fx = []; S.took = {};
  S.put = (ats) => {
    while (F.length < ats.length) { const e = E.spawn(def, 5, new THREE.Vector3(S.at[0], S.at[1], S.at[2] - 6), { noLoot: true, noSplit: true }); e.update = () => {}; e.noReward = true; F.push({ e, at: new THREE.Vector3() }); }
    F.forEach((f, i) => { const q = ats[i] || [28, -28 + 3 * i], e = f.e; f.at.set(S.at[0] + q[0], S.at[1], S.at[2] - q[1]); e.maxHp = e.hp = 1e7; e.shield = e.maxShield = 0; for (const k in e.st) if (typeof e.st[k] === 'number') e.st[k] = 0; });
    S.took = {}; S.fx.length = 0;
  };
  setInterval(() => { for (const f of F) { f.e.pos.copy(f.at); f.e.vel.set(0, 0, 0); if (f.e.model) f.e.model.group.position.copy(f.at); f.e.updateHits(); } }, 15);
  const hh = K.handlers.hit; K.handlers.hit = function () { const b = F.map((f) => f.e.hp); const r = hh.apply(this, arguments); F.forEach((f, i) => { const d = b[i] - f.e.hp; if (d > 0) S.took[i] = (S.took[i] || 0) + d; }); return r; };
  const fx = K.handlers.fx; K.handlers.fx = function (m) { for (const x of m.e || []) if (Array.isArray(x) && x[1] && x[1].p && ['z', 'd', 'tu'].includes(x[0])) S.fx.push([x[0], x[1].p[0], x[1].p[2]]); return fx.apply(this, arguments); };
}
// the guest's: what its own page takes from its copies of them
function dealt() {
  const C = G.combat, S = window.__s, dm = C.damageEnemy; S.dealt = {}; let deep = 0;
  C.damageEnemy = function (e) { const b = e.hp + (e.shield || 0); deep++; let r; try { r = dm.apply(this, arguments); } finally { deep--; } if (!deep && e._nid) { const d = b - (e.hp + (e.shield || 0)); if (d > 0) S.dealt[e._nid] = (S.dealt[e._nid] || 0) + d; } return r; };
}

(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000), pages = [];
  try {
    const room = 'K' + Math.random().toString(36).slice(2, 6).toUpperCase(), q = '&local=1&lat=40&jit=15';
    const h = await ch.page(`http://127.0.0.1:${PORT}/coop.html?room=${room}&host=1&name=Host${q}`); pages.push(h);
    await h.until('window.G && G.Coop && G.Coop.role === "host" && G.game.state === "title"', 90000); await h.booted(); await sleep(300);
    const g = await ch.page(`http://127.0.0.1:${PORT}/coop.html?room=${room}&name=Guest${q}`); pages.push(g);
    await g.booted(); await g.until('window.G && G.Coop && G.Coop.id === 1', 90000);
    const both = (js) => Promise.all([h.eval(js), g.eval(js)]), J = async (pg, js) => JSON.parse(await pg.eval(`JSON.stringify(${js})`));
    await both('G.save.data.settings.volume = 0; G.sfx.setVolume && G.sfx.setVolume(0); G.save.data.settings.castRelease = false; G.renderer.render = (s, c) => { if (c && c.updateMatrixWorld) c.updateMatrixWorld(); }; G.renderer.compile = () => {}; G.Warm = null; 1');
    await both('if (G.GunLook) G.GunLook.quiet = () => false; 1');   // (nobody stands at ease, weapon let down: the arms are compared with how they hold it)
    await h.eval('G.Coop.begin(); 1');
    await g.until('G.game.run && G.game.state === "playing" && G.Coop.fpOk !== undefined', 180000);
    await Promise.all([h.running(null, 120000), g.running(null, 120000)]);
    // (the area's own foes stand where they are, far below; no more of them come)
    await h.eval('G.game.startWave = () => {}; G.game.spawnEnemy = () => null; for (const e of G.enemies.list) e.update = function () {}; 1');
    await both("G.game.dev = { god: true, speed: 1 }; G.Coop.noBack = true; window.__keep = setInterval(() => { const GM = G.game; if (GM.state === 'paused' || GM.state === 'modal' || GM.state === 'resuming') { G.ui.clearScreen(); GM.state = 'playing'; } if (!G.player.dead && GM.dev) G.player.hp = G.player.stats.maxHp; }, 100); 1");
    const at = await J(h, '(() => { const w = G.world, b = w.bounds || { x0: 0, x1: w.W, z0: 0, z1: w.D }; return [(b.x0 + b.x1) / 2, 120, (b.z0 + b.z1) / 2]; })()');
    await both(`(${stage})(${JSON.stringify(at)}); 1`); await h.eval(`(${foes})(); 1`); await g.eval(`(${dealt})(); 1`);
    const table = await J(g, 'Object.keys(G.SkillCast.T)'), name = await J(g, 'Object.fromEntries(G.SKILLS.concat(G.ULTS).map((s) => [s.id, s.name]))'), kind = await J(g, 'Object.fromEntries(Object.entries(G.SkillCast.T).map(([k, t]) => [k, t.k]))');
    const sum = (o) => Object.values(o).reduce((a, b) => a + b, 0), near = (a, b, k) => Math.abs(a - b) <= k * Math.max(1, Math.abs(a), Math.abs(b)), R = Math.round;
    const key = (pg, d) => pg.eval(`__s.key(__s.kc, ${d}); 1`), fire = async (pg) => { await pg.eval('__s.btn(0, true); 1'); await pg.frames(2); await pg.eval('__s.btn(0, false); 1'); };
    console.log(`     ${R((Date.now() - T0) / 1000)} s: ready`);
    // the guest at its place with a skill, the host's foes at theirs (from the guest: to its right, ahead), both pages knowing it
    let nid = [];
    const set = async (id, ats, pitch) => { await h.eval("__s.ready('spear', 4, 3, 0.9, 0); 1"); await h.eval(`__s.put(${JSON.stringify(ats)}); 1`); await g.eval(`__s.ready(${JSON.stringify(id)}, 0, 0, 0, ${pitch || 0}); 1`); await sleep(650); nid = await J(h, '__s.F.map((f) => f.e._nid)'); await g.eval('__s.dealt = {}; 1'); await h.eval('__s.took = {}; __s.fx.length = 0; 1'); };
    // what was struck once it is over: on the host by the guest's blows, and on the guest's page
    const over = async (s) => { await g.gameFor(s); await sleep(450); const a = await J(h, '__s.took'), b = await J(g, '__s.dealt'); return { host: a, here: Object.fromEntries(Object.entries(b).map(([k, v]) => [nid.indexOf(+k), v])), fx: await J(h, '__s.fx'), cd: await g.eval('__s.sk.cd') }; };
    const same = (r) => { const k = [...new Set(Object.keys(r.host).concat(Object.keys(r.here)))]; return k.length > 0 && k.every((i) => near(r.host[i] || 0, r.here[i] || 0, 0.03)); };
    const txt = (o) => Object.entries(o).map(([k, v]) => `${k}: ${R(v)}`).join(' ') || 'none';

    // (a short press: down and up by the page's own frames. Asked for from here, a word at a time, a busy machine held it to the third step)
    const TAP = '(async () => { const f = () => new Promise((r) => requestAnimationFrame(r)); __s.key(__s.kc, true); await f(); await f(); const s = __s.look(); __s.key(__s.kc, false); return JSON.stringify(s); })()';
    const way = {
      // gathered: a short press, then the third step
      charge: async (id) => {
        const run = id === 'sk_shieldrush' ? [8, 12] : null, ats = run ? [[0, 5], [0, (run[0] + run[1]) / 2 + 1]] : [[0, 6]], K = await J(g, `(() => { const d = G.SKILL_BY_ID[${JSON.stringify(id)}], S = G.SkillCast; return { k: S.T[d.id].dmg === false ? 1 : (d.ult ? S.K.u : S.K.s)[2], t: (d.ult ? S.STEP.u : S.STEP.s)[1] }; })()`), out = [];
        for (const t of [0, K.t + 0.25]) { await set(id, ats, -0.03); let s; if (t) { await key(g, true); await g.gameFor(t); s = await J(g, '__s.look()'); await key(g, false); } else s = JSON.parse(await g.eval(TAP)); const r = await over(2.6); r.lv = s ? s.lv : 1; out.push(r); }
        const [a, b] = out; check(a.lv < 3 && b.lv === 3 && a.cd > 0 && b.cd > 0 && same(a) && same(b), `${id} ${name[id]}: the host's foes lose what the guest's page took (a short press, step ${a.lv}, ${txt(a.host)} / ${txt(a.here)}, the third step ${txt(b.host)} / ${txt(b.here)})`);
        check(near(b.host[0] / a.host[0], K.k, 0.04), `   x${(b.host[0] / a.host[0]).toFixed(2)} at the third step on the host (${K.k})`);
        if (run) check(!a.host[1] && b.host[1] > 0, `   the foe ${ats[1][1]} m on is reached by the third step alone`);
      },
      // shown on the floor, set off there: a foe in the middle of it, one well out of it
      place: async (id) => {
        const band = id === 'ult_tsunami', pitch = band ? -0.1 : -Math.atan(1.62 / 9);
        await set(id, [], pitch); await key(g, true); await g.frames(2); await key(g, false); await g.gameFor(0.3); const s0 = await J(g, '(() => { const s = __s.look(), L = (G.SkillCast.now().spot.loops || [])[0]; return { s, pts: L && L.closed ? L.pts : null }; })()'); await g.eval('G.SkillCast.putAway(); 1');
        const rel = (p) => [p[0] - at[0], at[2] - p[1]], pts = (s0.pts || []).map(rel), x1 = Math.max(2, ...pts.map((p) => p[0])), mid = s0.s.at && !band ? rel(s0.s.at) : [0, 8];
        await set(id, id === 'decoy' ? [] : [[mid[0], mid[1]], [Math.min(27, x1 + (id === 'gravity' ? 4.5 : 2.2)), mid[1]]], pitch);
        await key(g, true); await g.frames(2); await key(g, false); await g.gameFor(0.35); const ch4 = (await J(h, '__s.arms(1)')).ch, s = await J(g, '__s.look()'); await fire(g);
        const r = await over(id === 'decoy' ? 1 : band ? 4 : 5), d = s.at ? r.fx.map((f) => Math.hypot(f[1] - s.at[0], f[2] - s.at[1])) : [];
        check(ch4 === 4 && s.on && r.cd > 0, `${id} ${name[id]}: in the guest's hand (rp.ch ${ch4} on the host), then set off`);
        if (d.length) check(Math.min(...d) <= 0.5, `   on the host it is where the guest was shown it (${Math.min(...d).toFixed(2)} m off, ${r.fx[0][0]})`);
        if (id === 'decoy') { const w = await J(h, 'G.combat.decoys.map((d) => [d.pos.x, d.pos.z])'); check(w.length === 1 && Math.hypot(w[0][0] - s.at[0], w[0][1] - s.at[1]) <= 0.5, `   it stands on the host, where the foes are (${w.length})`); } else check(r.host[0] > 0 && !r.host[1] && same(r), `   the foe in it is struck, the one beside it is not (host ${txt(r.host)}, guest ${txt(r.here)})`);
      },
      // pressed again: the last blow, on the host's foes
      finish: async (id) => {
        await set(id, [[0, 3], [1.4, 2.6]], 0); await key(g, true); await g.frames(2); await key(g, false); await g.gameFor(1.4);
        if (id === 'ult_bastion') await g.eval('G.abilities.bastTook = 1000; 1');
        const on = await g.eval('!!G.SkillCast.T[__s.id].on(__s.sk)'); await sleep(300); const t0 = await J(g, '__s.dealt'), q0 = (await J(h, '__s.took'))[0] || 0;   // (what goes on round you strikes all the while: counted from its cast, never from the middle of it, where a blow may be on its way over)
        await key(g, true); await g.frames(2); await key(g, false); const r = await over(2.4), off = !(await g.eval('!!G.SkillCast.T[__s.id].on(__s.sk)'));
        const last = [0, 1].map((i) => (r.here[i] || 0) - (t0[nid[i]] || 0)); check(on && off && last[0] > 0 && last[1] > 0 && same(r), `${id} ${name[id]}: pressed again, its last blow is on the host's foes, as hard (${last.map(R).join(' and ')}; from its cast on: host ${txt(r.host)}, guest ${txt(r.here)})`);
        if (id === 'ult_bastion') { const w = await g.eval('300 * G.abilities.ultPower(__s.sk)'); check(near(r.host[0] - q0, w, 0.03), `   30% of what it stood up to (${R(r.host[0] - q0)} of 1000)`); }
      },
    };
    for (const id of IDS.length ? IDS : SHORT) { if (!table.includes(id)) { check(false, `${id} is not in the table`); continue; } await way[kind[id]](id); }
    console.log(`     ${R((Date.now() - T0) / 1000)} s: ${sum({ n })} checks`);

    // ---------------- how it is held, on the other's screen
    if (!IDS.length) {
      const arms = (pg, id) => J(pg, `__s.arms(${id})`), D = (a, b) => Math.max(...a.L.map((v, i) => Math.abs(v - b.L[i])), ...a.R.map((v, i) => Math.abs(v - b.R[i]))), say = (a) => (a ? `${a.ch}: ${a.L} / ${a.R}` : 'no body');
      const watch = async (from, to, who, id) => {
        // from: the page that holds it, to: the one that looks at its body
        await from.eval(`__s.ready('spear', ${who ? '0, 0' : '4, 3'}, 0, 0); 1`); await sleep(900); const a0 = await arms(to, id); await to.eval(`__s.rec(${id})`);
        await key(from, true); await from.gameFor(1.3); await sleep(300); const seq = await J(to, '__s.seq'), L = await J(to, '__s.last');
        check(seq.join() === '0,1,2,3', `${who ? "the guest's gathering is on the host's screen" : "the host's is on the guest's"}: the steps ${seq}`);
        const x = L[1] || a0, y = L[3] || a0; check(D(a0, x) > 0.3 && y.L[0] < x.L[0] - 0.2 && Math.abs(y.L[0] + 1.61) < 0.2 && Math.abs(y.L[2] + 1.71) < 0.25, `   the left hand drawn up, higher at the third step (at rest ${say(a0)}; ${say(x)}; ${say(y)})`);
        await key(from, false); await from.gameFor(1.6); await sleep(500); const b = await arms(to, id); check(b.ch === 0 && b.k === 0 && D(a0, b) < 0.2, `   and back once it has gone off (${say(b)})`);
        return a0;
      };
      await set('spear', [], 0); const a0 = await watch(g, h, 1, 1);
      // a spot aimed at, put away by the sights (and looking level again: the gun is held where its player looks); the two fists
      await g.eval("__s.ready('gravity', 0, 0, 0, -0.2); 1"); await key(g, true); await g.frames(2); await key(g, false); await g.gameFor(0.4); await sleep(300); const p4 = await arms(h, 1);
      check(p4.ch === 4 && Math.abs(p4.L[0] + 1.3) < 0.2 && p4.L[2] > -0.45, `a spot aimed at: the left hand put out over it (${say(p4)})`);
      await g.eval('__s.btn(2, true); 1'); await g.frames(2); await g.eval('__s.btn(2, false); G.player.pitch = 0; 1'); await g.gameFor(0.9); await sleep(500); const p5 = await arms(h, 1); check(p5.ch === 0 && p5.k === 0 && D(a0, p5) < 0.2 && (await g.eval('__s.sk.cd')) === 0, `   put away by the sights: the arms go back (${say(p5)})`);
      await g.eval("__s.ready('ult_bandolier', 0, 0, 0, 0); 1"); await key(g, true); await g.gameFor(0.8); await sleep(300); const p6 = await arms(h, 1);
      check(p6.ch === 5 && Math.abs(p6.R[0] + 1.35) < 0.2 && Math.abs(p6.R[1] + 0.95) < 0.25 && Math.abs(p6.L[1] - 0.95) < 0.25, `絨毯爆撃 held: both fists crossed (${say(p6)})`); await g.eval('__s.btn(2, true); 1'); await g.frames(2); await g.eval('__s.btn(2, false); 1'); await key(g, false); await g.gameFor(0.5);
      await watch(h, g, 0, 0);
      // もう一息 (the guest's boon): its fourth step on the host's foes, and its arm drawn further back than at the third
      await g.eval("G.player.buffs.set('sc_fourth', 1); 1");
      for (const id of ['spear', 'fireball']) {
        const out = []; let p7 = null;
        for (const t of [0, 2.3]) { await set(id, [[0, 6]], -0.03); await key(g, true); if (t) { await g.gameFor(t); p7 = await arms(h, 1); } else await g.frames(2); await key(g, false); out.push(await over(2.4)); }
        const [a, b] = out; check(same(a) && same(b) && near(b.host[0] / a.host[0], 2.2, 0.05), `${id} held to its fourth step: x${(b.host[0] / a.host[0]).toFixed(2)} on the host's foe, as much as on the guest's page (${txt(b.host)} / ${txt(b.here)})`);
        check(p7.ch === 6 && p7.L[0] < -1.65, `   its arm on the host's screen (${say(p7)})`);
      }
      await g.eval("G.player.buffs.delete('sc_fourth'); 1");
      // down in the middle of it, and up again
      await g.eval("__s.ready('spear', 0, 0, 0, 0); 1"); await key(g, true); await g.gameFor(1.2); await sleep(250); const d0 = await arms(h, 1);
      await g.eval("G.game.dev = null; G.player.revives = 0; G.player.invulnT = 0; G.player.stats.dodge = 0; G.player.os = 0; G.player.hp = 1; G.combat.damagePlayer(99999, { src: 'melee', fixed: true }); 1"); await g.until('G.player.dead === true', 5000).catch(() => {}); await h.until('G.Coop.players.get(1).dead === true', 5000).catch(() => {}); await sleep(500);
      const d1 = await arms(h, 1), st = await J(g, '({ now: !!G.SkillCast.now(), aim: !!G.player.castAim, cd: __s.sk.cd })'); check(d0.ch === 3 && d1.dead && d1.ch === 0 && !st.now && !st.aim && st.cd === 0, `down while it is held (${d0.ch}): put away, nothing spent (${JSON.stringify(st)}, rp.ch ${d1.ch})`);
      await g.eval('G.game.dev = { god: true, speed: 1 }; G.Coop.rise(G.player.pos, G.player.stats.maxHp, false); 1'); await h.until('G.Coop.players.get(1).dead === false', 6000).catch(() => {}); await g.gameFor(1.6); await sleep(600); const d2 = await arms(h, 1), st2 = await g.eval('!!G.SkillCast.now()');
      check(!d2.dead && d2.ch === 0 && d2.k === 0 && D(a0, d2) < 0.25 && !st2, `   up again with the key still down: the gun held as before (${say(d2)})`); await key(g, false);
      // its page gone in the middle of it
      check(!h.errs.length && !g.errs.length, 'no errors on either page ' + h.errs.concat(g.errs).slice(0, 3).join(' | ').slice(0, 600));
      await g.eval("__s.ready('spear', 0, 0, 0, 0); 1"); await key(g, true); await g.gameFor(1.2); await sleep(250); const e0 = await arms(h, 1); await h.eval('window.__b = G.Coop.players.get(1).body; 1'); await g.close();
      await h.until('G.Coop.players.size === 1', 20000).catch(() => {}); await sleep(300); const e1 = await J(h, '({ n: G.Coop.players.size, shown: (() => { let o = __b.root; while (o.parent) o = o.parent; return o === G.scene; })() })');
      check(e0.ch === 3 && e1.n === 1 && !e1.shown, `its page gone while it is held (${e0.ch}): its body is off the host's screen (${JSON.stringify(e1)})`);
      check(!h.errs.length, 'no errors on the host after it ' + h.errs.slice(0, 3).join(' | ').slice(0, 600));
    } else check(!h.errs.length && !g.errs.length, 'no errors on either page ' + h.errs.concat(g.errs).slice(0, 3).join(' | ').slice(0, 600));
  } catch (e) { fails++; console.log('FAIL threw: ' + (e.stack || e) + pages.map((p) => ' | ' + p.errs.slice(0, 2).join(' | ')).join('').slice(0, 800)); } finally { ch.close(); srv.close(); }
  console.log(`${Math.round((Date.now() - T0) / 1000)}s  ` + (fails ? `COOP SKILLCAST TEST FAILED (${fails})` : `COOP SKILLCAST TEST PASSED (${n})`));
  process.exit(fails ? 1 : 0);
})();
