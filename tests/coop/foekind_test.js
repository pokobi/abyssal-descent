'use strict';
// Three players: what a foe is born with counts for a guest's blows as for the host's (無効化, 鉄面, 衝撃耐性), a foe a guest fells is felled at
// once for what counts kills, one that jumps near whoever hurt it jumps near the guest who did, and time slowed by anyone is slowed on every page.
const path = require('path');
const { serve, launch, sleep } = require('./cdp');
const ROOT = path.resolve(__dirname, '..', '..');
const PORT = +process.env.COOP_PORT || 9927;
(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000);
  const fails = [];
  const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
  try {
    const q = '&local=1&lat=30&jit=10', room = 'K' + Math.random().toString(36).slice(2, 6).toUpperCase();
    const h = await ch.page(`http://127.0.0.1:${PORT}/coop.html?room=${room}&host=1&name=Host${q}`);
    await h.until('window.G && G.Coop && G.Coop.role === "host" && G.game.state === "title"', 90000);
    await h.booted();
    await sleep(300);
    const a = await ch.page(`http://127.0.0.1:${PORT}/coop.html?room=${room}&name=GuestA${q}`);
    await a.booted();
    await a.until('window.G && G.Coop && G.Coop.id === 1', 90000);
    const b = await ch.page(`http://127.0.0.1:${PORT}/coop.html?room=${room}&name=GuestB${q}`);
    await b.booted();
    await b.until('window.G && G.Coop && G.Coop.id === 2', 90000);
    const all = [h, a, b];
    for (const p of all) await p.eval('G.renderer.render = () => {}; G.renderer.compile = () => {}; G.Warm = null; 1');
    await h.eval('G.Coop.begin(); 1');
    for (const p of [a, b]) await p.until('G.game.run && G.Coop.fpOk !== undefined', 60000);
    for (const p of all) await p.running();
    for (const p of all) await p.eval('G.game.dev = { god: true, speed: 1 }; 1');
    await sleep(1500);
    const ph = await Promise.all(all.map((p) => p.eval('G.game.partyHp()')));
    check(ph.every((x) => Math.abs(x - 2.2) < 0.01), `every page counts on the same share of more foes (${ph.join(', ')})`);

    // ---- three foes beside the first guest: one that takes no status and stands firm, one that takes the pile driver's shock, a plain one
    // (held still on the host, and too tough to fall)
    await h.eval('G.game.dev = { god: true, speed: 1, freeze: true }; 1');
    await h.eval(`(() => {
      const d = G.ENEMIES.find((x) => x.ai === 'melee' && !x.frontArmor && !x.shield && !x.flyer && !x.cloak && !x.auFix && !x.el && !x.fieldFoe && !x.revive && !x.split);
      const p = G.Coop.players.get(1).to, put = (dx, o) => { const e = G.enemies.spawn(d, 1, new THREE.Vector3(p.x + dx, p.y, p.z + 1.5), {}); Object.assign(e, { maxHp: 5000, hp: 5000, ignoreCount: true, noReward: true }, o || {}); return e; };
      window.T = { n: put(-1.5, { mut: { nullify: true, ironface: true }, mutT: 99, mutCol: 0xb0b0b0 }), r: put(0, { pileRes: 2 }), x: put(1.5) }; return 1; })()`);
    await sleep(700);
    const ids = JSON.parse(await h.eval('JSON.stringify([T.n._nid, T.r._nid, T.x._nid])'));
    await a.until(`${JSON.stringify(ids)}.every((n) => G.enemies.list.some((e) => e._nid === n && e.alive))`, 8000);
    await a.eval(`window.T = Object.fromEntries(['n', 'r', 'x'].map((k, i) => [k, G.enemies.list.find((e) => e._nid === ${JSON.stringify(ids)}[i])])); 1`);
    const st = JSON.parse(await a.eval(`(() => { const C = G.combat, o = {};
      for (const k of ['n', 'x']) { const e = T[k]; e.au = null; C.status(e, 'slow'); C.stun(e, 2); C.fear(e, 3); G.Elem.give(e, 'ice'); o[k] = [+(e.st.slow || 0) > 0, +(e.st.stun || 0) > 0, G.Elem.auraOf(e) || '', +(e.st.fear || 0) > 0]; }
      return JSON.stringify(o); })()`));
    check(st.x[0] && st.x[1] && st.x[2] === 'ice' && st.x[3], `a plain foe takes a guest's slow, stun, ice and fright (${st.x})`);
    check(!st.n[0] && !st.n[1] && !st.n[2] && !st.n[3], `one with 無効化 takes none of them from a guest (${st.n})`);
    await sleep(400);
    const hs = JSON.parse(await h.eval(`JSON.stringify(['n', 'x'].map((k) => { const e = T[k]; return [+(e.st.slow || 0) > 0, +(e.st.stun || 0) > 0, G.Elem.auraOf(e) || '', +(e.st.fear || 0) > 0]; }))`));
    check(!hs[0][0] && !hs[0][1] && !hs[0][2] && !hs[0][3] && hs[1][0] && hs[1][1] && hs[1][3], `and so it stands on the host (${JSON.stringify(hs)})`);
    const dk = JSON.parse(await a.eval(`(() => { const C = G.combat; return JSON.stringify(['n', 'x'].map((k) => { C.defDown(T[k], 'tst', 0.4, 1, { raw: true }); return C.defK(T[k], {}, 'bullet', false); })); })()`));
    check(dk[0] > 1 && dk[0] < dk[1] - 0.05, `防御ダウン counts for half on 鉄面 for a guest (x${dk.map((v) => v.toFixed(3)).join(' / x')})`);
    const pl = JSON.parse(await a.eval(`(() => { const C = G.combat; return JSON.stringify([T.r.pileRes, ...['r', 'x'].map((k) => { const e = T[k]; e.defDown = null; e.au = null; e.st = {}; return C.damageEnemy(e, 100, { src: 'explosion', pile: true, noBuffs: true, proc: true, silent: true }); })]); })()`));
    check(pl[0] === 2 && Math.abs(pl[1] / pl[2] - 0.45) < 0.02, `衝撃耐性Ⅱ takes a guest's pile driver down to 45% (${pl.map((v) => Math.round(v * 10) / 10)})`);

    // ---- what a skeleton has on (a helmet, a shield) is the same on every page
    const kits = JSON.parse(await h.eval(`(() => { const d = G.ENEMY_BY_ID.skeleton_normal, p = G.Coop.players.get(1).to, l = [0, 1, 2, 3, 0, 1, 2, 3].map((k, i) => { const e = G.enemies.spawn(d, 1, new THREE.Vector3(p.x - 3 + i * 0.8, p.y, p.z + 3), { kit: k }); Object.assign(e, { maxHp: 5000, hp: 5000, ignoreCount: true, noReward: true }); return e; });
      return new Promise((ok) => { const w = () => (l.every((e) => e._nid) ? ok(JSON.stringify(l.map((e) => [e._nid, e.model.kit]))) : setTimeout(w, 20)); w(); }); })()`));
    for (const p of [a, b]) {
      await p.until(`${JSON.stringify(kits)}.every(([n]) => G.enemies.list.some((e) => e._nid === n))`, 8000);
      const got = JSON.parse(await p.eval(`JSON.stringify(${JSON.stringify(kits)}.map(([n]) => [n, G.enemies.list.find((e) => e._nid === n).model.kit]))`));
      check(JSON.stringify(got) === JSON.stringify(kits), `the skeletons wear the same on ${p === a ? 'the first' : 'the second'} guest's page (${got.map((x) => x[1])} / ${kits.map((x) => x[1])})`);
    }
    await h.eval(`for (const [n] of ${JSON.stringify(kits)}) { const e = G.enemies.list.find((q) => q._nid === n); if (e) { e.alive = false; e.remove(); e.removed = true; } } 1`);

    // ---- how used to stuns a foe is, is one count for all the players: two guests stun it by turns
    const sid = await h.eval(`(() => { const d = T.x.def, p = G.Coop.players.get(1).to, e = G.enemies.spawn(d, 1, new THREE.Vector3(p.x + 3, p.y, p.z + 1.5), {}); Object.assign(e, { maxHp: 5000, hp: 5000, ignoreCount: true, noReward: true }); window.S = e; return new Promise((ok) => { const w = () => (e._nid ? ok(e._nid) : setTimeout(w, 20)); w(); }); })()`);
    for (const p of [a, b]) { await p.until(`G.enemies.list.some((e) => e._nid === ${sid} && e.alive)`, 8000); await p.eval(`window.S = G.enemies.list.find((e) => e._nid === ${sid}); 1`); }
    const sNow = (p) => p.eval('JSON.stringify([+(S.st.stun || 0).toFixed(2), +(S.stunRes || 0).toFixed(2), G.combat.stunImmune(S)])').then(JSON.parse);
    await a.eval('G.combat.stun(S, 2); 1');
    await h.until('S.st.stun > 0', 2000).catch(() => {});
    const s1 = await sNow(h);
    check(s1[0] > 1.6 && s1[0] <= 2 && s1[1] > 0.45 && !s1[2], `a guest's first stun of 2 s holds in full on the host, and is counted there (${s1})`);
    check(await b.until('S.stunRes > 0.3', 2000).then(() => true, () => false), `the other guest's page has the count too (${await sNow(b)})`);
    await b.eval('G.combat.stun(S, 2); 1');
    const im = await Promise.all(all.map((p) => p.until('G.combat.stunImmune(S)', 2000).then(() => true, () => false)));
    check(im.every(Boolean), `the second, by the other guest, is the last for a while on every page (${im})`);
    await a.eval('G.combat.stun(S, 9); 1'); await sleep(400);
    const s2n = await sNow(h);
    check(s2n[0] < 2 && s2n[2], `a third, by the first guest, does nothing (${s2n})`);
    const free = await Promise.all(all.map((p) => p.until('!G.combat.stunImmune(S) && !(S.st.stun > 0)', 9000).then(() => true, () => false)));
    check(free.every(Boolean), `and it can be stunned again on every page after that (${free})`);
    await h.eval('G.combat.stun(S, 1); 1');
    check(await a.until('S.stunRes > 0.2', 2000).then(() => true, () => false), `a stun of the host's own counts for the guests (${await sNow(a)})`);

    // ---- the same for ice: how long none holds it after a freeze is one count for all, and ice a guest shatters is gone everywhere
    const ICE = (free) => `(() => { const e = S; e.au = null; ${free ? 'e.freezeImmuneUntil = 0; ' : ''}G.Elem.give(e, 'water'); G.Elem.give(e, 'ice'); return JSON.stringify([+(e.st.frozen || 0).toFixed(2), +(e.st.elSlow || 0).toFixed(2), +((e.freezeImmuneUntil || 0) - G.game.time).toFixed(2)]); })()`;
    const iNow = (p) => p.eval('JSON.stringify([+Math.max(0, S.st.frozen || 0).toFixed(2), +(S.st.elSlow || 0).toFixed(2), +((S.freezeImmuneUntil || 0) - G.game.time).toFixed(2), !!S._elFrozen])').then(JSON.parse);
    await h.eval('S.st = {}; S.au = null; S.freezeImmuneUntil = 0; 1');
    for (const p of [a, b]) await p.until('!(S.st.frozen > 0) && !(S.freezeImmuneUntil > G.game.time)', 4000).catch(() => {});
    const f1 = JSON.parse(await a.eval(ICE()));
    await h.until('S.st.frozen > 0', 2000).catch(() => {});
    const fh = await iNow(h);
    check(f1[0] > 2 && fh[0] > f1[0] - 0.7 && fh[0] <= f1[0] + 0.01 && fh[2] > fh[0] + 3.5 && fh[3], `a guest's freeze holds as long on the host, and is counted there (guest ${f1}, host ${fh})`);
    check(await b.until('S.freezeImmuneUntil > G.game.time + 3', 2000).then(() => true, () => false), `the other guest's page has the count too (${await iNow(b)})`);
    await h.until('!(S.st.frozen > 0)', 9000); await b.until('!(S.st.frozen > 0)', 3000).catch(() => {}); await sleep(300);
    const f2 = JSON.parse(await b.eval(ICE())); await sleep(500);
    const f2h = await iNow(h);
    check(f2[0] === 0 && f2[1] > 1.5 && f2h[0] === 0 && f2h[1] > 0, `a second by the other guest only slows it (guest ${f2}, host ${f2h})`);
    const f3 = JSON.parse(await b.eval(ICE(true))); await sleep(300);
    const f3h = await iNow(h); await sleep(900);
    const f3b = await iNow(b);
    check(f3[0] > 2 && f3h[0] === 0 && f3b[0] === 0 && f3b[2] > 0, `one the guest thought would hold, with the host's count against it, does not (${f3} / host ${f3h} / after ${f3b})`);
    const again = await Promise.all(all.map((p) => p.until('!(S.freezeImmuneUntil > G.game.time) && !(S.st.elSlow > 0)', 9000).then(() => true, () => false)));
    await b.eval(ICE());
    check(again.every(Boolean) && await h.until('S.st.frozen > 0', 2000).then(() => true, () => false), `and it can be frozen again after that (${again})`);
    await a.until('S.st.frozen > 0 && S._elFrozen', 2000).catch(() => {});
    const sh = JSON.parse(await a.eval(`(() => { const n = []; const f = G.Elem.after; G.Elem.after = function (e, id) { if (e === S) n.push(id); return f.apply(this, arguments); };
      const hit = () => { if (S.alive) G.combat.damageEnemy(S, 5, { src: 'melee', heavy: true, pos: S.centerPos() }); };
      return new Promise((ok) => { let i = 0; hit(); const iv = setInterval(() => { hit(); if (++i >= 8) { clearInterval(iv); G.Elem.after = f; ok(JSON.stringify(n.filter((x) => x === 'shatter'))); } }, 60); }); })()`));
    const s4 = await Promise.all(all.map(iNow));
    check(sh.length === 1 && s4.every((v) => v[0] === 0 && !v[3]) && s4[0][2] > 1, `ice a guest shatters breaks once, and the foe is free on every page (${sh.length}: ${JSON.stringify(s4)})`);

    // ---- a kill by the guest
    const fl = JSON.parse(await a.eval(`(() => { const C = G.combat, P = G.player, e = T.x, c0 = P.cls, w0 = G.weapons.adsT; const was = C.felled(e);
      C.damageEnemy(e, 1e6, { src: 'bullet', head: true, pos: e.centerPos() });
      P.cls = 'sniper'; const s = P._cs || (P._cs = { blade: 0, bladeT: 0, focus: 0, ironT: 0 }); s.focus = 0;
      G.Classes.focusHit(e, { head: true }, { focusShot: { head: false, kill: false, full: false, g: 1 } });
      const f = s.focus; P.cls = c0; return JSON.stringify([was, e.alive, C.felled(e), f]); })()`));
    check(!fl[0] && fl[1] && fl[2], `a foe a guest has felled is felled at once, before the host says so (${fl})`);
    check(fl[3] === 1, `a head kill fills the marksman's gauge for a guest too (${fl[3]})`);
    check(await h.until('!T.x.alive', 4000).then(() => true, () => false), 'and it falls on the host');

    // ---- 瞬間移動: hurt by a guest far from the host, it comes near that guest
    const far = JSON.parse(await h.eval(`(() => { const w = G.world, P = G.player; let best = null, bd = 0;
      for (let i = 0; i < 400; i++) { const c = w.randomOpenCell(new G.RNG(i * 7919 + 1), (x, z, k) => !w.reachMask || w.reachMask[k]); if (!c) continue; const d = Math.hypot(c.x - P.pos.x, c.z - P.pos.z); if (d > bd) { bd = d; best = c; } }
      return JSON.stringify([best.x, best.y, best.z, bd]); })()`));
    await a.eval(`G.player.pos.set(${far[0]}, ${far[1]} + 0.02, ${far[2]}); G.player.vel.set(0, 0, 0); 1`);
    await sleep(700);
    await h.eval(`(() => { const p = G.Coop.players.get(1).to, e = T.n; e.mut = { blink: true }; e.pos.set(p.x, p.y, p.z); window.__mr = Math.random; Math.random = () => 0.2; return 1; })()`);
    await sleep(500);
    await a.eval(`G.combat.damageEnemy(T.n, 5, { src: 'bullet', pos: T.n.centerPos() }); 1`);
    await h.until('T.n.blinkT !== undefined', 4000).catch(() => {});
    const bl = JSON.parse(await h.eval(`(() => { Math.random = window.__mr; const p = G.Coop.players.get(1).to, e = T.n, P = G.player; return JSON.stringify([e.blinkT !== undefined, Math.hypot(e.pos.x - p.x, e.pos.z - p.z), Math.hypot(e.pos.x - P.pos.x, e.pos.z - P.pos.z)].map((v) => (v === true || v === false ? v : Math.round(v * 10) / 10))); })()`));
    check(far[3] > 21 && bl[0] && bl[1] < 11 && bl[2] > 10, `瞬間移動 comes near the guest who struck it, not near the host (${bl[1]} m from the guest, ${bl[2]} m from the host, they stood ${Math.round(far[3])} m apart)`);

    // ---- time slowed: by the host, then by one guest
    await h.eval('G.game.dev = { god: true, speed: 1 }; 1');
    await h.eval('G.game.slowTime(0.5, 1.5); 1');
    const sl = await Promise.all([a, b].map((p) => p.until('G.game.enemyTimeScale < 0.6', 1200).then(() => true, () => false)));
    check(sl[0] && sl[1], 'time slowed by the host is slowed on both guests\' pages');
    const ends = await Promise.all(all.map((p) => p.until('G.game.enemyTimeScale > 0.9', 4000).then(() => true, () => false)));
    check(ends.every(Boolean), 'and runs again on all of them');
    await a.eval('G.game.slowTime(0.7, 1.5); 1');
    const s2 = await Promise.all([h, b].map((p) => p.until('G.game.enemyTimeScale < 0.4', 1200).then(() => true, () => false)));
    check(s2[0] && s2[1], 'slowed by one guest, on the host\'s and on the other guest\'s');
    const left = await a.eval('G.game.chronoT');
    check(left <= 1.5 && await a.eval('G.game.slows.length') === 1, `the one who did it is not told of it again (${(+left).toFixed(2)} s left)`);
    await sleep(2200);
    check((await Promise.all(all.map((p) => p.eval('G.game.enemyTimeScale > 0.9')))).every(Boolean), 'and over on all three');
    const errs = all.flatMap((p) => p.errs);
    check(!errs.length, 'no errors ' + errs.slice(0, 3).join(' | ').slice(0, 500));
  } finally { ch.close(); srv.close(); }
  console.log(fails.length ? `\nFOE KIND TEST FAILED (${fails.length})` : '\nFOE KIND TEST PASSED');
  process.exit(fails.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
