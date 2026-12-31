'use strict';
// ワイヤートラップ, 迫撃砲 and 列車砲 (js/skillnew_a.js) in co-op, two pages: used by the guest and by the host in turn, the foe of the host's takes their
// blows at their right strength, ワイヤートラップ holds it there; what is set and fired is seen on the other's page (VX.shared, js/coop/fxsync.js), once; and
// nothing of one who has left stays standing.
//   COOP_PORT=n node tests/coop/skillnew_a_test.js        Sound off.
const path = require('path');
const { serve, launch, sleep } = require('./cdp');
const ROOT = path.resolve(__dirname, '..', '..');
const PORT = +process.env.COOP_PORT || 9927;
const fails = [];
const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000);
  try {
    const room = 'N' + Math.random().toString(36).slice(2, 6).toUpperCase(), q = '&local=1&lat=40&jit=15';
    const h = await ch.page(`http://127.0.0.1:${PORT}/coop.html?room=${room}&host=1&name=Host${q}`);
    await h.until('window.G && G.Coop && G.Coop.role === "host" && G.game.state === "title"', 90000); await h.booted(); await sleep(300);
    const g = await ch.page(`http://127.0.0.1:${PORT}/coop.html?room=${room}&name=Guest${q}`);
    await g.booted(); await g.until('window.G && G.Coop && G.Coop.id === 1', 90000);
    const both = (js) => Promise.all([h.eval(js), g.eval(js)]), J = async (pg, js) => JSON.parse(await pg.eval(`JSON.stringify((() => { ${js} })())`));
    await both('G.save.data.settings.volume = 0; G.sfx.setVolume && G.sfx.setVolume(0); G.renderer.render = (s, c) => { if (c && c.updateMatrixWorld) c.updateMatrixWorld(); }; G.renderer.compile = () => {}; G.Warm = null; 1');
    await h.eval('G.Coop.begin(); 1');
    await g.until('G.game.run && G.game.state === "playing" && G.Coop.fpOk !== undefined', 180000);
    await Promise.all([h.running(null, 120000), g.running(null, 120000)]);
    await both(`G.game.dev = { god: true, speed: 1 }; G.Coop.noBack = true; window.__keep = setInterval(() => { const GM = G.game; if (GM.state === 'paused' || GM.state === 'modal' || GM.state === 'resuming') { G.ui.clearScreen(); GM.state = 'playing'; } G.player.hp = G.player.stats.maxHp; }, 100);
      window.__s = {}; for (const f of G.vfx.shared) { const o = G.vfx[f]; G.vfx[f] = function () { __s[f] = (__s[f] || 0) + 1; return o.apply(G.vfx, arguments); }; } 1`);
    // (the area's own foes out of the way; one foe with health to spare, that stands where it is put)
    await h.eval(`(() => { for (const e of G.enemies.list.slice()) { e.alive = false; e.remove && e.remove(); e.removed = true; } G.enemies.list.length = 0;
      const P = G.player, w = G.world; let at = null;
      for (let k = 0; k < 16 && !at; k++) { const a = k * Math.PI / 8, d = new THREE.Vector3(Math.sin(a), 0, Math.cos(a)); let ok = true; for (let l = 1; l <= 7; l++) { const y = w.floorBelow(P.pos.x + d.x * l, P.pos.y + 1, P.pos.z + d.z * l); if (Math.abs(y - P.pos.y) > 0.3 || !w.boxFree(P.pos.x + d.x * l - 1.2, P.pos.y + 0.5, P.pos.z + d.z * l - 1.2, P.pos.x + d.x * l + 1.2, P.pos.y + 1.8, P.pos.z + d.z * l + 1.2)) { ok = false; break; } } if (ok) at = P.pos.clone().addScaledVector(d, 5); }
      at = at || P.pos.clone().add(new THREE.Vector3(3, 0, 0)); at.y = w.floorBelow(at.x, at.y + 1, at.z);
      const e = window.__e = G.enemies.spawn(G.ENEMY_BY_ID.skeleton_normal || G.ENEMIES[0], 3, at, { noLoot: true }); e.hp = e.maxHp = 1e8; e.shield = e.maxShield = 0; e.armor = 0; e.elite = false; e.noReward = true; e.update = function () {}; window.__at = at; return 1; })()`);
    const at = await J(h, 'return [__at.x, __at.y, __at.z];'), nid = await h.until('__e._nid', 8000).then(() => h.eval('__e._nid'));
    await g.until(`G.enemies.list.some((x) => x._nid === ${nid})`, 10000);
    await g.eval(`window.__e = G.enemies.list.find((x) => x._nid === ${nid}); window.__at = new THREE.Vector3(${at}); G.player.pos.set(${at[0] + 1.5}, ${at[1] + 0.05}, ${at[2] + 1.5}); 1`);
    await sleep(700);
    const cast = (id, place) => `(() => { const A = G.abilities, P = G.player, V = (x, z) => new THREE.Vector3(__at.x + x, __at.y, __at.z + z); P.stats.critChance = 0; const s = A.makeSlot('${id}'); s.cd = 0; P.skills[${id === 'ult_train' ? 0 : 1}] = s; A.cast(s, { place: ${place} }); return s.cd; })()`;
    const wipe = () => both('G.abilities.clearUltAuras(); G.vfx.clear(); 1').then(() => sleep(250));   // (what the one before had set, out of the next one's figures)
    for (const [me, other, who] of [[g, h, 'guest'], [h, g, 'host']]) {
      await wipe();
      await both('for (const k in __s) delete __s[k]; 1');
      // ワイヤートラップ
      await h.eval('for (const k in __e.st) if (typeof __e.st[k] === "number") __e.st[k] = 0; 1');
      let a = await h.eval('__e.hp'); const cd = await me.eval(cast('sk_wire', '[V(-1.5, 0), V(1.5, 0)]'));
      await h.until('__e.st.root > 0', 4000).catch(() => {}); const root = await h.eval('__e.st.root'); await sleep(700);
      let lost = a - await h.eval('__e.hp'), want = await me.eval("Math.round(G.abilities.power(G.player.skills[1]) * 129)");
      check(cd > 0 && root > 1.2 && root <= 2.01, `ワイヤートラップ of the ${who}: the foe is held on the host (${root && root.toFixed(2)} s)`);
      check(Math.abs(lost - want) < want * 0.05, `and cut once (${Math.round(lost)}, its own ${want})`);
      let s = await J(other, 'return __s;'), m = await J(me, 'return __s;'); check(s.wireSet === 1 && s.wireHit === m.wireHit && s.wireBind === m.wireBind, `seen on the other's page, once each (${JSON.stringify(s)})`);
      // 迫撃砲
      await wipe(); a = await h.eval('__e.hp'); await me.eval(cast('sk_mortar', '[V(0, 0), V(0, 0), V(0, 9)]')); await sleep(2900);
      lost = a - await h.eval('__e.hp'); want = 2 * await me.eval('G.abilities.power(G.player.skills[1]) * 176'); check(lost > want * 0.8 && lost < want * 1.02, `迫撃砲 of the ${who}: the foe under two of the three is struck (${Math.round(lost)}, twice its own ${Math.round(want / 2)})`);
      // 列車砲
      // (six on 36 m from 6 m before the foe: they fall 3 m before it and 3 m beyond it. The field is another each time: a way is taken that has floor at both, open to the foe)
      const way = await me.eval(`(() => { for (let k = 0; k < 32; k++) { const a = k * Math.PI / 16, d = new THREE.Vector3(Math.sin(a), 0, Math.cos(a)), L = G.abilities.trainPts(__at.clone().addScaledVector(d, -6), d, { n: 6, len: 36 }), eye = __at.clone().setY(__at.y + 0.9);
        if (L.slice(0, 2).every((q) => q && Math.abs(q.y - __at.y) < 0.3 && G.world.los(q.clone().setY(q.y + 0.5), eye))) return a; } return null; })()`);
      check(way !== null, 'a way for the six along which two reach the foe');
      const dir = `new THREE.Vector3(${Math.sin(way)}, 0, ${Math.cos(way)})`, from = `V(${-6 * Math.sin(way)}, ${-6 * Math.cos(way)})`;
      a = await h.eval('__e.hp'); await me.eval(cast('ult_train', `[${from}, { at: ${from}, dir: ${dir} }]`)); await sleep(4600);
      const l2 = a - await h.eval('__e.hp'), w2 = 2 * await me.eval('(G.abilities.ultPower ? G.abilities.ultPower(G.player.skills[0]) : 1) * 480') * (1 - 0.5 * (Math.hypot(3, 0.5) - await h.eval('__e.radius')) / 6); check(Math.abs(l2 - w2) < w2 * 0.03, `列車砲 of the ${who}: struck by two (${Math.round(l2)} of ${Math.round(w2)})`);
      s = await J(other, 'return __s;'); m = await J(me, 'return __s;'); check(s.mortarGun === 1 && s.trainCall === 1 && s.trainBlast === m.trainBlast && s.trainBlast > 0, `their guns and blasts on the other's page, once each (${JSON.stringify(s)})`);
    }
    check(!h.errs.length && !g.errs.length, 'no page errors ' + h.errs.concat(g.errs).slice(0, 2).join(' | ').slice(0, 400));
    // one who leaves: the wire that was theirs is gone from the page of the one who stays
    await both('G.vfx.clear(); G.abilities.clearUltAuras(); 1'); await sleep(300); const l0 = await h.eval('G.vfx.liveCount()');
    await g.eval(cast('sk_wire', '[V(6, 0), V(8, 0)]')); await sleep(700); const l1 = await h.eval('G.vfx.liveCount()');
    await h.eval('G.Coop.drop(1); 1'); await sleep(900); const l3 = await h.eval('G.vfx.liveCount()');
    check(l1 > l0 && l3 <= l0, `the guest gone, their wire with them (${l0}, ${l1}, ${l3})`);
  } catch (e) { console.log('crashed', (e && e.stack) || e); fails.push('crashed'); } finally { ch.close(); srv.close(); }
  console.log(fails.length ? `\nCOOP SKILLNEW A TEST FAILED (${fails.length})` : '\nCOOP SKILLNEW A TEST PASSED');
  process.exit(fails.length ? 1 : 0);
})();
