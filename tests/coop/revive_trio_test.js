'use strict';
// Getting a teammate up with three in the run (js/coop/team.js rv / rvp, body.js K.layOf / K.kneelSpot): the third one hears it from
// where the one down lies - the heart at each press, the breath as it is up - whoever of the three is the host; it sees no bar of it.
// The one kneeling is drawn there with its hands on the chest of the one down, on every screen; the one down lies on its back on the
// ground. Let go half way, the third hears nothing more and the one kneeling goes back to where it stands.
//   COOP_PORT=9836 node tests/coop/revive_trio_test.js     (the page on 9836, the browser's port 10836)
const path = require('path');
const { serve, launch, sleep } = require('./cdp');
const ROOT = path.resolve(__dirname, '..', '..');
const PORT = +process.env.COOP_PORT || 9836;
(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000);
  const fails = [];
  const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
  const pages = [];
  try {
    const q = '&local=1&lat=30&jit=10', room = 'R' + Math.random().toString(36).slice(2, 6).toUpperCase();
    const url = (n, host) => `http://127.0.0.1:${PORT}/coop.html?room=${room}${host ? '&host=1' : ''}&name=${n}${q}`;
    const h = await ch.page(url('Host', true)); pages.push(h);
    await h.until('window.G && G.Coop && G.Coop.role === "host" && G.game.state === "title"', 90000);
    await h.booted(420000);
    await sleep(300);
    const a = await ch.page(url('GuestA')); pages.push(a);
    await a.booted(420000); await a.until('window.G && G.Coop && G.Coop.id === 1', 90000);
    const b = await ch.page(url('GuestB')); pages.push(b);
    await b.booted(420000); await b.until('window.G && G.Coop && G.Coop.id === 2', 90000);
    await sleep(800);
    // (drawn: the bodies are posed on every frame; the world is not drawn)
    const off = 'G.renderer.render = () => {}; G.renderer.compile = () => {}; G.Warm = null; G.save.data.settings.volume = 0; G.sfx.setVolume && G.sfx.setVolume(0); 1';
    for (const p of [h, a, b]) await p.eval(off);
    await h.eval('G.Coop.begin(); 1');
    for (const p of [a, b]) await p.until('G.game.run && G.Coop.fpOk !== undefined', 60000);
    for (const p of [h, a, b]) await p.running();
    // (no foe comes after these are gone: one that rams or swings knocks the reviver off the spot, as it does in the game)
    await h.eval('G.game.startWave = () => {}; G.game.spawnEnemy = () => null; 1');
    for (const p of [h, a, b]) await p.eval("G.game.dev = { god: true, speed: 1 }; G.enemies.clear(); G.ui.clearScreen(); G.game.state = 'playing'; try { G.sfx.init(); } catch (e) { /* no sound */ } 1");
    // the sounds counted, with where they were given (none: one's own)
    const rec = "(() => { const S = G.sfx; window.SND = []; for (const fn of ['heartbeat', 'heal']) { const f = S[fn]; S[fn] = function () { const p = fn === 'heal' ? arguments[0] : arguments[1]; SND.push({ fn, p: p && p.isVector3 ? [p.x, p.y, p.z] : null }); return f.apply(S, arguments); }; } return 1; })()";
    for (const p of [h, a, b]) await p.eval(rec);
    // the key held on a page is stood for by window.RVHOLD (a page whose frames stop for a moment lets go of its real keys)
    const hold = "(() => { const I = G.input, od = I.down; I.down = function (k) { return (k === 'interact' && !!window.RVHOLD) || od.apply(this, arguments); }; return 1; })()";
    for (const p of [h, a, b]) await p.eval(hold);
    await sleep(1500);
    const hit = "G.game.dev = { god: false, speed: 1 }; G.game.rewardPending = null; G.ui.clearScreen(); G.game.state = 'playing'; G.player.revives = 0; G.player.invulnT = 0; G.player.stats.dodge = 0; G.player.os = 0; G.player.hp = 1; G.combat.damagePlayer(99999, { src: 'melee', fixed: true }); 1";
    const rvBar = "(() => { const r = document.getElementById('coop-rv'), i = r && r.querySelector('.rv-f'); return i && r.style.display !== 'none' ? (parseFloat((i.style.transform || '').replace('scaleX(', '')) || 0) * 100 : -1; })()";
    const names = ['Host', 'GuestA', 'GuestB'], P = [h, a, b];
    // [helper, down, third]: a guest gets a guest up (the host hears it), the host gets a guest up, a guest gets the host up
    for (const [hi, di, ti] of [[1, 2, 0], [0, 1, 2], [2, 0, 1]]) {
      const H = P[hi], D = P[di], T = P[ti], what = `${names[hi]} gets ${names[di]} up, ${names[ti]} by`;
      await D.eval(hit);
      await D.until('G.player.dead === true', 6000);
      await H.until(`G.Coop.players.get(${di}).dead === true`, 6000); await T.until(`G.Coop.players.get(${di}).dead === true`, 6000);
      // the helper beside the one down, the third some metres off; nobody holding
      await H.eval(`(() => { const P = G.player, rp = G.Coop.players.get(${di}); P.pos.set(rp.pos.x + 1.3, rp.pos.y, rp.pos.z + 0.4); P.vel.set(0, 0, 0); P.invulnT = 9999; G.ui.clearScreen(); G.game.state = 'playing'; return 1; })()`);
      await T.eval(`(() => { const P = G.player, rp = G.Coop.players.get(${di}); P.pos.set(rp.pos.x - 4, rp.pos.y, rp.pos.z + 3); P.vel.set(0, 0, 0); P.invulnT = 9999; G.ui.clearScreen(); G.game.state = 'playing'; return 1; })()`);
      await H.gameFor(0.6);
      for (const p of P) await p.eval('SND.length = 0; 1');
      const dpos = JSON.parse(await T.eval(`JSON.stringify(G.Coop.players.get(${di}).pos.toArray())`));
      // half way, let go
      await H.eval('window.RVHOLD = 1; 1');
      await H.until(`${rvBar} >= 45`, 20000);
      const tb = JSON.parse(await T.eval('JSON.stringify(SND)'));
      const near = (s) => !!s.p && Math.hypot(s.p[0] - dpos[0], s.p[2] - dpos[2]) < 0.6;
      const beats = tb.filter((s) => s.fn === 'heartbeat');
      check(beats.length >= 2 && beats.every(near), `${what}: the third hears the heart at each press, from where the one down lies (${beats.length})`);
      check(await T.eval(rvBar) === -1, `${what}: no bar of it on the third's screen`);
      const db = JSON.parse(await D.eval('JSON.stringify(SND)')).filter((s) => s.fn === 'heartbeat');
      check(db.length >= 2 && db.every((s) => !s.p), `${what}: the one down still hears the heart as its own (${db.length})`);
      // drawn on the third's screen: the one down on its back, the helper kneeling with its hands on the middle of its chest
      const pose = JSON.parse(await T.eval(`(() => { const K = G.Coop, d = K.players.get(${di}), r = K.players.get(${hi}); if (!d.body || !r.body) return 'null'; const L = K.layOf(d); r.body.root.updateMatrixWorld(true); const hs = r.body.J.arms.map((a) => a.hand.getWorldPosition(new THREE.Vector3()).distanceTo(L.top)); return JSON.stringify({ hs, lift: L.lift, rx: d.body.root.rotation.x, off: r.body.kOff ? r.body.kOff.length() : 0 }); })()`));
      check(pose && Math.abs(pose.rx + Math.PI / 2) < 0.7 && pose.hs.every((d) => d < 0.16) && pose.lift >= 0 && pose.lift < 0.3, `${what}: on the third's screen the hands are on the chest of the one lying on its back ${JSON.stringify(pose)}`);
      await H.eval('window.RVHOLD = 0; 1');
      await H.until(`(document.getElementById('coop-rv').className || '').includes('fail')`, 4000);
      await T.gameFor(0.8);
      for (const p of P) await p.eval('SND.length = 0; 1');
      await T.gameFor(1.4);
      check(JSON.parse(await T.eval('JSON.stringify(SND)')).length === 0, `${what}: let go, the third hears nothing more`);
      const back = await T.eval(`(() => { const r = G.Coop.players.get(${hi}); return r.body && r.body.kOff ? r.body.kOff.length() : 0; })()`);
      check(back < 0.1, `${what}: let go, the helper is drawn where it stands again (${(+back).toFixed(2)} m off)`);
      // to the end
      for (const p of P) await p.eval('SND.length = 0; 1');
      await H.eval('window.RVHOLD = 1; 1');
      await D.until('G.player.dead === false', 20000);
      await H.eval('window.RVHOLD = 0; 1');
      await T.gameFor(0.5);
      const ta = JSON.parse(await T.eval('JSON.stringify(SND)')), up = ta.filter((s) => s.fn === 'heal');
      check(up.length === 1 && near(up[0]), `${what}: held to the end, the third hears the one down get up, from there (${JSON.stringify(up)})`);
      const ha = JSON.parse(await H.eval('JSON.stringify(SND)')).filter((s) => s.fn === 'heal');
      check(ha.length >= 1 && ha.every((s) => !s.p), `${what}: the helper's own sound as before`);
      await H.gameFor(1.2);
      for (const p of P) await p.eval("G.game.dev = { god: true, speed: 1 }; G.player.hp = G.player.stats.maxHp; G.ui.clearScreen(); G.game.state = 'playing'; 1");
    }
    const errs = h.errs.concat(a.errs, b.errs);
    check(!errs.length, 'no errors ' + errs.slice(0, 3).join(' | ').slice(0, 500));
  } finally { for (const p of pages) await p.close(); ch.close(); srv.close(); }
  console.log(fails.length ? `\nREVIVE TRIO TEST FAILED (${fails.length})` : '\nREVIVE TRIO TEST PASSED');
  process.exit(fails.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
