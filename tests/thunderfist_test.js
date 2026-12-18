'use strict';
// 神器「雷鳴の拳」(js/thunderfist.js): a light blow that lands brands the foe once, a heavy one twice; the fifth brand spends them all on a
// bolt - the branded foe takes 10x the fist's blow, the others within 5 m 5x, 雷, stunned 0.6 s but a guardian (an elite hunt's guardian
// is stunned); the brands fade 6 s after the last blow; no coin comes or goes. SHOT=<folder>: three pictures as well (the fists, a
// branded foe, the bolt).
//   node tests/thunderfist_test.js
const path = require('path');
const SHOT = process.env.SHOT || '';
if (SHOT) { process.env.COOP_W = process.env.COOP_W || '1280'; process.env.COOP_H = process.env.COOP_H || '720'; }
const { serve, launch, sleep } = require('./coop/cdp');
const ROOT = path.resolve(__dirname, '..');
const PORT = +process.env.COOP_PORT || 9898;

const PAGE = `
window.T = {
  mk(dz, side, hp) {
    const P = G.player, f = new THREE.Vector3(-Math.sin(T.yaw), 0, -Math.cos(T.yaw)), r = new THREE.Vector3(-f.z, 0, f.x);
    const pos = P.pos.clone().addScaledVector(f, dz).addScaledVector(r, side || 0);
    const e = G.enemies.spawn(G.ENEMY_BY_ID.brute_normal, 5, pos, { noSplit: true });
    e.maxHp = e.hp = hp || 1e7; e.shield = e.maxShield = 0; const up = e.update; e.update = function (dt) { if (this.dying) return up.call(this, dt); }; e.state = 'chase';
    e.yaw = Math.atan2(P.pos.x - pos.x, P.pos.z - pos.z); e.model.group.rotation.y = e.yaw;
    e.model.group.position.copy(e.pos); e.updateHits(); e.hasLOS = true;
    return e;
  },
  clean() { for (const e of G.enemies.list.slice()) { e.alive = false; e.remove && e.remove(); } G.enemies.list.length = 0; G.combat.clear(); },
  face() {
    const P = G.player, o = P.pos.clone().add(new THREE.Vector3(0, 1.6, 0)); let best = -1, by = 0;
    for (let k = 0; k < 16; k++) { const y = k * Math.PI / 8, h = G.world.raycast(o, new THREE.Vector3(-Math.sin(y), 0, -Math.cos(y)), 40), t = h ? h.t : 40; if (t > best) { best = t; by = y; } }
    T.yaw = P.yaw = by; P.pitch = 0; return best;
  },
  step(sec) { const n = Math.max(1, Math.round(sec / 0.02)); G.game.step(0.02, n); },
  melee(id) { const P = G.player; P.melee = G.weapons.makeMelee(id); G.weapons.setMelee(); P.meleeMode = true; G.weapons.ms.draw = null; return P.melee; },
  swing(heavy) {
    const I = G.input, P = G.player; P.yaw = T.yaw; P.pitch = -0.12;
    if (heavy) { I.mpressed[2] = true; T.step(0.02); I.mpressed[2] = false; T.step(0.95); }
    else { I.mouse[0] = true; T.step(0.02); I.mouse[0] = false; T.step(0.45); }
  },
  rec() { const C = G.combat, d0 = C.damageEnemy, log = []; C.damageEnemy = function (e, a, info) { if (info && info.el === 'volt' && info.proc) log.push({ id: e._tfid, a, src: info.src }); return d0.apply(this, arguments); }; return () => { C.damageEnemy = d0; return log; }; },
  base() { return G.weapons.meleeStats(G.player.melee).dmg; },
};
1;`;

(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000);
  const fails = [];
  const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
  const J = async (p, js) => JSON.parse(await p.eval(`JSON.stringify((() => { ${js} })())`));
  try {
    const p = await ch.page(`http://127.0.0.1:${PORT}/index.html?pc=1`);
    await p.until("window.G && G.game && G.game.state === 'title'", 90000);
    await p.booted();
    await p.eval("G.save.data.settings.volume = 0; G.save.write(); G.sfx.setVolume && G.sfx.setVolume(0); G.save.data.settings.askTutorial = false; G.game.startRun({ id: 'normal', lv: 0 }, 0); 1");
    await p.until('!!G.game.run && !!G.world', 30000); await sleep(800);
    await p.eval(PAGE);
    check(await J(p, `return !!G.Thunderfist && G.MELEE_BY_ID.m_midas.name === '神器「雷鳴の拳」' && G.MELEE_BY_ID.m_midas.trait === 'stormfist';`), 'loaded: 神器「雷鳴の拳」 (m_midas), trait stormfist');
    await J(p, `const GM = G.game; GM.state = 'playing'; GM.dev = { god: true, speed: 1 }; T.face(); T.clean(); T.melee('m_midas'); T.step(0.5); GM.run.coins = 500; return 1;`);

    // ---------------- brands: a light blow 1, a heavy one 2; the fifth a bolt
    const a = await J(p, `const TF = G.Thunderfist, e = T.mk(1.8); e._tfid = 'main'; const near = T.mk(1.8, 3); near._tfid = 'near'; const far = T.mk(1.8, 7.5); far._tfid = 'far';
      const out = {}; T.swing(false); out.n1 = TF.count(e); T.swing(true); out.n3 = TF.count(e);
      out.drawn = TF.state().drawn;
      T.step(0.7); T.swing(false); out.n4 = TF.count(e);
      const f0 = TF.stats.fires, stop = T.rec(); near.stunRes = 0; near.stunImmuneUntil = 0; e.st.stun = 0;
      T.swing(false); const log = stop(); out.n5 = TF.count(e); out.fired = TF.stats.fires - f0; out.log = log; out.base = T.base();
      out.stunMain = e.st.stun || 0; out.stunNear = near.st.stun || 0; out.stunFar = far.st.stun || 0; out.ring = TF.state().rings; out.coins = G.game.run.coins;
      return out;`);
    check(a.n1 === 1 && a.n3 === 3 && a.n4 === 4, `a light blow brands once, a heavy one twice (${a.n1}, ${a.n3}, ${a.n4})`);
    check(a.drawn >= 1, `the brand is drawn on the foe (${a.drawn})`);
    check(a.fired === 1 && a.n5 === 0, `the fifth brand calls the bolt and spends them all (${a.fired} bolt, ${a.n5} left)`);
    const main = a.log.filter((x) => x.id === 'main'), near = a.log.filter((x) => x.id === 'near'), far = a.log.filter((x) => x.id === 'far');
    check(main.length === 1 && Math.abs(main[0].a - a.base * 10) < 1e-6 && main[0].src === 'melee', `the branded foe: 10x the fist's blow, 雷 (${JSON.stringify(main)} vs ${a.base})`);
    check(near.length === 1 && Math.abs(near[0].a - a.base * 5) < 1e-6, `a foe 3 m off: 5x (${JSON.stringify(near)})`);
    check(far.length === 0, `a foe 7.5 m off: nothing (${JSON.stringify(far)})`);
    check(a.stunMain > 0 && a.stunNear > 0 && !(a.stunFar > 0), `stunned, the two struck (${a.stunMain.toFixed(2)}, ${a.stunNear.toFixed(2)}, far ${a.stunFar})`);
    check(a.ring >= 1, `the 5 m ring shown on the ground (${a.ring})`);
    check(a.coins === 500, `no coin comes or goes (${a.coins})`);

    // ---------------- a guardian: branded and struck, not stunned; an elite hunt's guardian is stunned
    const b = await J(p, `T.clean(); T.step(0.2); const TF = G.Thunderfist, C = G.combat;
      const g = T.mk(1.8); g.boss = true; const h = T.mk(1.8, 2.5); h.boss = true; h.huCC = true;
      const hp0 = g.hp; TF.add(g, 4, T.base(), null); TF.add(g, 1, T.base(), null);
      return { hit: hp0 - g.hp, stunG: g.st.stun || 0, stunH: h.st.stun || 0, ccG: C.ccBoss(g), ccH: C.ccBoss(h) };`);
    check(b.hit > 0 && !(b.stunG > 0) && b.ccG, `a guardian: struck (${Math.round(b.hit)}), not stunned (${b.stunG})`);
    check(b.stunH > 0 && !b.ccH, `an elite hunt's guardian: stunned as a foe is (${b.stunH})`);

    // ---------------- the brands fade 6 s after the last blow
    const c = await J(p, `T.clean(); T.step(0.2); const TF = G.Thunderfist, e = T.mk(1.8);
      T.swing(false); T.step(3.5); T.swing(false); T.step(3.5); const kept = TF.count(e); T.step(3); return { kept, gone: TF.count(e), drawn: TF.state().drawn };`);
    check(c.kept === 2 && c.gone === 0 && c.drawn === 0, `a blow keeps them on, 6 s without one takes them off (${c.kept} -> ${c.gone}, drawn ${c.drawn})`);
    check(await J(p, `return G.game.run.coins;`) === 500, 'still no coin');

    // ---------------- pictures (SHOT=<folder>): the fists aimed at a foe one blow short, a foe with three brands, the bolt
    if (SHOT) {
      require('fs').mkdirSync(SHOT, { recursive: true });
      await J(p, `T.clean(); T.step(0.2); const e = T.mk(2.0); G.Thunderfist.add(e, 4, T.base(), null); G.player.yaw = T.yaw; G.player.pitch = -0.08; G.ui.showHud && G.ui.showHud(true); return 1;`);
      await sleep(600); await p.frames(4); await p.shot(path.join(SHOT, 'fist_hands.png'));
      await J(p, `T.clean(); T.step(0.2); const e = T.mk(4.5); G.Thunderfist.add(e, 3, T.base(), null); G.player.meleeMode = true; G.player.pitch = -0.05; return 1;`);
      await sleep(300); await p.frames(3); await p.shot(path.join(SHOT, 'fist_brand3.png'));
      await J(p, `T.clean(); T.step(0.2); const e = T.mk(7); T.mk(7, 3); G.player.pitch = 0.12; G.Thunderfist.add(e, 5, T.base(), null); return 1;`);
      await p.frames(2); await p.shot(path.join(SHOT, 'fist_bolt.png'));
      console.log('shots in ' + SHOT);
    }

    await sleep(300);
    check(!p.errs.length, 'no page errors ' + p.errs.slice(0, 3).join(' | ').slice(0, 500));
  } catch (e) { console.error(e); fails.push(String(e)); }
  finally { await ch.close(); srv.close(); }
  console.log(fails.length ? `\nTHUNDERFIST TEST FAILED (${fails.length})` : '\nTHUNDERFIST TEST PASSED');
  process.exit(fails.length ? 1 : 0);
})();
