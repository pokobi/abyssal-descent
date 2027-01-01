'use strict';
// The magnification while aiming comes from the sight on the gun: a scope gives its own (2x, 2.5x, 3x, 4x, 8x) whatever the gun, a dot sight does not magnify
// (the gun's iron sights stay). No gun comes with a scope: the sniper rifles have iron sights. The sniper class's first rifle comes with the 2x scope.
// Who takes what: handguns, SMGs and shotguns dot sights only, the 8x sniper rifles only. Every sight looks its own (optics.js): the dot sights a big
// window close to the eye (a thin frame round it), the 2x-4x a lens in a thin rim with the world round it in view, the 8x alone black round its eyepiece with a rangefinder.
const path = require('path');
const { serve, launch, sleep } = require('./coop/cdp');
const ROOT = path.resolve(__dirname, '..');
const PORT = +process.env.COOP_PORT || 9995;
(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000);
  const fails = [];
  const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
  try {
    const p = await ch.page(`http://127.0.0.1:${PORT}/index.html?pc=1`);
    await p.until("window.G && G.game && G.game.state === 'title'", 90000);
    await p.booted();
    await p.eval("G.save.data.settings.volume = 0; G.save.write(); G.sfx.setVolume && G.sfx.setVolume(0); G.save.data.settings.askTutorial = false; 1");
    // ---- the numbers
    const zoomOf = (gun, optic) => p.eval(`(() => { const w = G.weapons.make('${gun}'); ${optic ? `w.atts.optic = '${optic}'; w.ver++;` : ''} return Math.round(G.weapons.stats(w).zoom * 100) / 100; })()`);
    const z = {};
    for (const [g, o] of [['n_scout', ''], ['n_scout', 'o_reddot'], ['n_scout', 'o_holo'], ['n_scout', 'o_x2'], ['n_scout', 'o_2x'], ['n_scout', 'o_marksman'], ['n_scout', 'o_4x'], ['n_scout', 'o_8x'],
      ['a_ranger', ''], ['a_ranger', 'o_holo'], ['a_ranger', 'o_x2'], ['a_ranger', 'o_4x']]) z[g + (o ? '+' + o : '')] = await zoomOf(g, o);
    console.log('      ' + JSON.stringify(z));
    check(z.n_scout === 1.6 && z['n_scout+o_reddot'] === 1.6 && z['n_scout+o_holo'] === 1.6, 'a bare sniper rifle aims through iron sights (1.6x); a dot sight does not magnify');
    check(z['n_scout+o_x2'] === 2 && z['n_scout+o_2x'] === 2.5 && z['n_scout+o_marksman'] === 3 && z['n_scout+o_4x'] === 4 && z['n_scout+o_8x'] === 8, 'on a sniper rifle each scope gives its own: 2 / 2.5 / 3 / 4 / 8');
    check(z['a_ranger+o_x2'] === 2 && z['a_ranger+o_4x'] === 4 && z['a_ranger+o_holo'] === z.a_ranger, 'the same scope gives the same on another gun; a dot sight keeps the gun\'s own');
    check(await p.eval("G.ATTACHMENTS.filter((a) => a.mods && a.mods.zoom !== undefined).length === 0"), 'no sight changes the zoom by a factor any more (a scope sets it)');
    check(await p.eval("(() => { const a = G.ATT_BY_ID.o_x2; return !!a && a.slot === 'optic' && a.mods.magnify === 2 && a.rarity === 'common' && /2倍/.test(a.name); })()"), 'the 2x scope exists (common, optic)');
    check(await p.eval("Object.values(G.WEAPON_ARCH || {}).every((a) => !a.zoom || a.zoom <= 1.6)"), 'iron sights magnify 1.6x at most on any gun');
    // ---- who takes what
    const fit = JSON.parse(await p.eval(`(() => { const ok = (a, w) => G.attOk(G.ATT_BY_ID[a], G.WEAPON_BY_ID[w]); const dots = ['o_reddot', 'o_reflex', 'o_holo', 'o_hunter', 'o_seer', 'o_god'], scopes = ['o_x2', 'o_2x', 'o_marksman', 'o_4x', 'o_8x', 'o_vario'];
      const r = {}; for (const w of ['s_wasp', 'starter', 'r_judge', 'g_breacher', 'x_striker']) r[w] = [dots.every((a) => ok(a, w)), scopes.some((a) => ok(a, w))];
      r.scout8 = ok('o_8x', 'n_scout'); r.dmr8 = ok('o_8x', 'd_marksman'); r.rifle8 = ok('o_8x', 'a_ranger'); r.rifle4 = ok('o_4x', 'a_ranger'); r.rifle2 = ok('o_x2', 'a_ranger'); r.dmr3 = ok('o_marksman', 'd_marksman');
      return JSON.stringify(r); })()`));
    console.log('      ' + JSON.stringify(fit));
    check(['s_wasp', 'starter', 'r_judge', 'g_breacher', 'x_striker'].every((w) => fit[w][0] && !fit[w][1]), 'SMG, handgun, revolver, shotguns: every dot sight fits, no scope does');
    check(fit.scout8 && !fit.dmr8 && !fit.rifle8 && fit.rifle4 && fit.rifle2 && fit.dmr3, 'the 8x fits sniper rifles only; the other scopes still fit rifles and marksman rifles');
    check(await p.eval("(() => { const v = G.ATTACHMENTS.filter((a) => a.slot === 'optic').map((a) => a.visual); return v.length === 12 && new Set(v).size === 12; })()"), 'each of the 12 sights has a look of its own');
    check(await p.eval(`(() => { const P = G.player; P.cls = 'soldier'; P.resetRun(); const snap = G.game.playerSnap(); snap.weapons = [{ id: 's_wasp', atts: { optic: 'o_x2', muzzle: 'm_supp' } }]; snap.attStash = []; G.game.applyPlayerSnap(snap);
      const w = P.weapons[0]; return w.id === 's_wasp' && !w.atts.optic && w.atts.muzzle === 'm_supp' && P.attStash.includes('o_x2'); })()`), 'a saved SMG that wore a scope gives the scope back to the stash (the rest stays on)');
    // ---- the sniper class
    check(await p.eval("(() => { const P = G.player; P.cls = 'sniper'; P.resetRun(); const w = P.weapons[0]; return w.id === 'n_scout' && w.atts.optic === G.kitAtt('o_x2') && G.weapons.stats(w).zoom === 2 && G.Pawn.attValue(w.atts.optic) === G.Pawn.attValue('o_x2'); })()"), 'the sniper class starts with its rifle and a 2x scope on it');
    check(await p.eval("(() => { const P = G.player; P.cls = 'soldier'; P.resetRun(); return !P.weapons[0].atts.optic; })()"), 'another class\'s first gun has no scope');
    // ---- the view model: iron sights on a bare rifle, the scope drawn when fitted
    // (the class is put on at the bench of the hall of descent, and the lift takes it down: lobby.js)
    await p.eval("G.game.debug = true; G.save.data.settings.lobbyAsked = true; G.Lobby.enter({ noAsk: true, quiet: true }); G.Lobby.open('armory'); 1"); await sleep(500);
    await p.eval("document.querySelector('.nc-list .nu-row[data-i=\"sniper\"]').click(); document.querySelector('#cls-go').click(); 1"); await sleep(300);
    await p.eval("G.ui.clearScreen(); G.game.state = 'playing'; G.game.debug = false; G.Lobby.descend(); 1");
    await p.until("!!G.game.run && !G.game.run.lobby && !!G.world && !G.world.lobby", 60000);
    // (the first area's shaders are made behind the black screen, and nothing runs until they are (game.js GM._warming): no aiming either.
    // The run starts from the lift's timer, not a click: headless, the pointer cannot be held and the run pauses at once - put back here)
    await p.running(null, 90000); await p.eval("G.ui.clearScreen(); G.game.state = 'playing'; 1"); await sleep(800);
    const vm = (optic) => p.eval(`(() => { const P = G.player; const w = P.weapons[0]; ${optic === null ? 'delete w.atts.optic;' : `w.atts.optic = '${optic}';`} w.ver++; P.meleeMode = false; G.weapons.equip(true); const m = G.weapons.getModel(); return JSON.stringify({ so: !!m.scopeOptic, pip: !!m.pip, sy: m.sightY, kind: m.scopeKind || '', dot: !!m.dotSight, winH: m.winH || 0, spin: (m.spin || []).length, pk: m.pip ? G.weapons.pipMaterial().uniforms.uKind.value : -1 }); })()`).then(JSON.parse);
    const kitVm = await vm('o_x2');
    check(kitVm.so && kitVm.pip && kitVm.kind === 'x2' && kitVm.pk === 0, 'the class rifle shows the 2x scope: a lens with its own reticle ' + JSON.stringify(kitVm));
    const kinds = {};
    for (const o of ['o_x2', 'o_2x', 'o_marksman', 'o_4x', 'o_vario']) kinds[o] = (await vm(o)).pk;
    check(new Set(Object.values(kinds)).size === 5, 'the 2x, 2.5x, 3x, 4x and the one of two powers each draw a reticle of their own ' + JSON.stringify(kinds));
    const flip = JSON.parse(await p.eval(`(() => { const P = G.player, W = G.weapons, w = P.weapons[0]; w.atts.optic = 'o_vario'; w.ver++; W.equip(true); const a = W.stats(w).zoom; W.varioFlip(); const b = W.stats(w).zoom; W.varioFlip(); return JSON.stringify([a, b, W.stats(w).zoom]); })()`));
    check(flip.includes(2) && flip.includes(6) && flip[0] === flip[2], 'the scope of two powers goes from one to the other and back ' + JSON.stringify(flip));
    const dots = {};
    for (const o of ['o_reddot', 'o_reflex', 'o_holo', 'o_hunter', 'o_seer', 'o_god']) dots[o] = await vm(o);
    check(Object.values(dots).every((d) => d.dot && !d.so && d.winH > 0.01), 'the dot sights: a window of their own, no scope');
    check(dots.o_seer.spin === 0 && dots.o_god.spin === 0 && dots.o_hunter.spin === 0, 'the epic and better sights kept plain: nothing on them turns or floats');
    {
      // a dot sight's window covers about 26% of the screen's height while aiming, a scope's lens (2x to 4x) about 60% (0.4 and 0.92 once: too much of the view)
      // (fully aimed: counted by the game's own aiming, not the clock - a busy machine's slow frames take their time)
      await vm('o_reddot'); await p.eval("G.ui.clearScreen(); G.game.state = 'playing'; G.enemies.clear(); G.input.mouse[2] = true; 1");
      // (an area cleared by the clean-up may put a screen up and drop the sights: set it back, as the 8x below does)
      await p.until("(G.game.state !== 'playing' && (G.ui.clearScreen(), G.game.state = 'playing'), G.player.meleeMode = false, G.input.mouse[2] = true, G.weapons.adsT > 0.99)", 30000).catch(() => {}); await p.frames(3);
      const cover = await p.eval("(() => { const m = G.weapons.getModel(); const d = -(m.group.position.z + m.winZ); return Math.round(2 * Math.atan(m.winH / d) * 180 / Math.PI / 50 * 100) / 100; })()");
      await p.eval("G.input.mouse[2] = false; 1"); await sleep(600);
      check(cover > 0.22 && cover < 0.3, 'aiming through a red dot, its window covers about 26% of the screen height (' + cover + ')');
      await vm('o_x2'); await p.eval("G.ui.clearScreen(); G.game.state = 'playing'; G.enemies.clear(); G.input.mouse[2] = true; 1");
      await p.until("(G.game.state !== 'playing' && (G.ui.clearScreen(), G.game.state = 'playing'), G.player.meleeMode = false, G.input.mouse[2] = true, G.weapons.adsT > 0.99)", 30000).catch(() => {}); await p.frames(3);
      const lens = await p.eval("(() => { const m = G.weapons.getModel(); const d = -(m.group.position.z + m.lensZ); return Math.round(2 * Math.atan(m.lensR / d) * 180 / Math.PI / 50 * 100) / 100; })()");
      await p.eval("G.input.mouse[2] = false; 1"); await sleep(600);
      check(lens > 0.6 && lens < 0.72, 'aiming through a 2x scope, its lens covers about 64% of the screen height (' + lens + ')');
    }
    {
      // the 8x: the screen black round its eyepiece, the rangefinder reads a distance
      // (one in-page wait: an area cleared by the clean-up may put a screen up and drop the sights; set it back until the 8x has been up a moment)
      const r = JSON.parse(await p.eval(`(async () => {
        const w = G.player.weapons[0]; w.atts.optic = 'o_8x'; w.ver++; G.weapons.equip(true); G.enemies.clear();
        let up = 0;
        for (let i = 0; i < 200 && up < 6; i++) {
          if (G.game.state !== 'playing') { G.ui.clearScreen(); G.game.state = 'playing'; }
          G.player.meleeMode = false; G.input.mouse[2] = true;
          await new Promise((res) => setTimeout(res, 150));
          up = G.weapons.isScoped && G.weapons.adsT > 0.95 ? up + 1 : 0;
        }
        const el = document.getElementById('scope-overlay'); const t = el.querySelector('.x8rng');
        return JSON.stringify({ on: el.style.opacity === '1', kind: el.dataset.kind, svg: !!el.querySelector('.x8 svg'), txt: t ? t.textContent : '', scoped: !!G.weapons.isScoped, up });
      })()`));
      // lowered, then waited for in the game's own time, not the clock: the first time a sight is raised or lowered the page's next
      // frame can be seconds late on the test machine (the browser's first drawing of what changes on the screen, not the game's
      // frame, which stays short), and a wall-clock wait ended before the gun had come down at all
      await p.eval(`(async () => { G.input.mouse[2] = false; const t0 = G.game.time;
        for (let i = 0; i < 600 && G.game.time - t0 < 0.5; i++) { if (G.game.state !== 'playing') { G.ui.clearScreen(); G.game.state = 'playing'; } G.input.mouse[2] = false; await new Promise((res) => setTimeout(res, 50)); }
        return 1; })()`);
      check(r.on && r.kind === 'x8' && r.svg && r.scoped && /^(\d+ m|--- m)$/.test(r.txt), 'the 8x blacks the screen out round its eyepiece; the rangefinder reads ' + JSON.stringify(r));
      check(await p.eval("document.getElementById('scope-overlay').style.opacity === '0'"), 'and lowering the gun lifts it');
    }
    const bare = await vm(null);
    check(!bare.so && !bare.pip && Math.abs(bare.sy - 0.088) < 0.004, 'with the scope taken off, the rifle shows iron sights, aimed down at their height ' + JSON.stringify(bare));   // (taken from the sights' own shape: the top of the front post)
    const s4 = await vm('o_4x');
    check(s4.pip, 'a 4x scope is drawn as a scope with a lens (picture in picture)');
    // aiming: the camera's zoom follows the scope (the lens does the rest on a pip scope)
    {
      // the sniper's focus gauge fills only while truly aiming: not while reloading, using an item, switching, holding a grenade
      const r = JSON.parse(await p.eval(`(() => { const P = G.player, W = G.weapons, CL = G.Classes; P.cls = 'sniper'; P.resetRun(); P.meleeMode = false; W.equip(true); G.game.state = 'playing';
        const st = CL.state(), w = P.weapon, tick = (n) => { for (let i = 0; i < n; i++) { W.adsT = 1; CL.tick(0.05); } return +st.focus.toFixed(2); };
        const o = {}; st.focus = 0; o.aim = tick(10);
        st.focus = 0; w.reloading = true; o.reload = tick(10); w.reloading = false;
        const ib = G.ItemAnim.busy; G.ItemAnim.busy = () => true; st.focus = 0; o.item = tick(10); G.ItemAnim.busy = ib;
        st.focus = 0; W.switchT = 0.3; o.sw = tick(4); W.switchT = 0;
        const gh = G.GrenHold.active; G.GrenHold.active = () => true; st.focus = 0; o.gren = tick(10); G.GrenHold.active = gh;
        return JSON.stringify(o); })()`));
      check(r.aim > 0.2 && r.reload === 0 && r.item === 0 && r.sw === 0 && r.gren === 0, "the sniper's gauge fills while aiming, not while reloading, using an item, switching or holding a grenade " + JSON.stringify(r));
    }
    const aim = async (optic) => { await vm(optic); return p.eval("(() => { const W = G.weapons; W.adsT = 1; W.curStats = G.weapons.stats(G.player.weapons[0]); return Math.round(W.adsZoom() * 100) / 100 + ':' + Math.round(W.camZoom() * 100) / 100; })()"); };
    const aBare = await aim(null), aX2 = await aim('o_x2'), a8 = await aim('o_8x');
    console.log(`      aim (ads:cam): bare ${aBare}, 2x ${aX2}, 8x ${a8}`);
    check(aBare === '1.6:1.6' && aX2 === '2:2' && a8 === '8:8', 'fully aimed: 1.6x bare; the 2x and the 8x zoom the whole screen by their power (the lens is a window onto it)');
    // ---- a jump, a landing and a slide while aiming: the lens stays where it is, a dot sight all but does; from the hip the gun moves
    {
      const stir = async (optic, a) => { await vm(optic); return +(await p.eval(`(() => { const W = G.weapons, P = G.player, w = P.weapons[0], s = W.stats(w), g = W.getModel().group;
        W.adsT = ${a}; W.curStats = s; const k0 = { gr: P.grounded, sl: P.sliding, ld: P.landDip, eo: P.eyeOff, vy: P.vel.y };
        const at = (o) => { Object.assign(P, { grounded: o.gr, sliding: o.sl, landDip: o.ld, eyeOff: 0 }); P.vel.y = o.vy; for (let i = 0; i < 40; i++) W.animate(1 / 60, s); return [g.position.y, g.rotation.z]; };
        const r = at({ gr: true, sl: false, ld: 0, vy: 0 }), q = at({ gr: false, sl: true, ld: -0.3, vy: 7 });
        Object.assign(P, { grounded: k0.gr, sliding: k0.sl, landDip: k0.ld, eyeOff: k0.eo }); P.vel.y = k0.vy; W.adsT = 0;
        return (Math.abs(q[0] - r[0]) + Math.abs(q[1] - r[1]) * 0.1).toFixed(4); })()`)); };
      const hip = await stir('o_4x', 0), l4 = await stir('o_4x', 1), l8 = await stir('o_8x', 1), dot = await stir('o_reddot', 1);
      check(hip > 0.05 && l4 < 0.004 && l8 < 0.004 && dot < hip * 0.4, `a jump and a slide while aiming: the lens keeps its place, a dot sight nearly (hip ${hip}, 4x ${l4}, 8x ${l8}, dot ${dot})`);
    }
    // ---- 羽根の銃床: a heavy gun is carried as lightly as the plain knife, aiming does not slow it, moving and the air add no spread
    {
      const g = JSON.parse(await p.eval(`(() => { const W = G.weapons, P = G.player; const mk = (att) => { const w = W.make('l_bulwark'); w.atts = att ? { stock: 'k_gale' } : {}; w.ver = (w.ver || 0) + 1; return w; };
        const a = W.stats(mk(false)), b = W.stats(mk(true)); const sp = (s, v, air) => { const v0 = P.speedH, g0 = P.grounded, t0 = W.adsT; P.speedH = v; P.grounded = !air; W.adsT = 0; const x = W.currentSpread(s); P.speedH = v0; P.grounded = g0; W.adsT = t0; return x; };
        return JSON.stringify({ m0: a.moveMul, m1: b.moveMul, knife: (G.MELEE.find((m) => m.id === 'm_basic') || {}).moveMul || null, gm: W.GALE_MOVE, s0: [sp(a, 0), sp(a, 8), sp(a, 8, true)], s1: [sp(b, 0), sp(b, 8), sp(b, 8, true)] }); })()`));
      console.log('      ' + JSON.stringify(g));
      check(g.m0 < 1 && Math.abs(g.m1 - g.gm) < 1e-6 && (g.knife == null || Math.abs(g.knife - g.gm) < 1e-6), `羽根の銃床: a machine gun (x${g.m0}) is carried at the plain knife's speed (x${g.m1})`);
      check(g.s0[1] > g.s0[0] * 1.2 && g.s0[2] > g.s0[1] && Math.abs(g.s1[1] - g.s1[0]) < 1e-6 && Math.abs(g.s1[2] - g.s1[0]) < 1e-6, '羽根の銃床: moving and the air add no spread (without it they do)');
    }
    check(!p.errs.length, 'no page errors ' + p.errs.slice(0, 3).join(' | ').slice(0, 500));
  } catch (e) { console.error(e); fails.push(String(e)); }
  finally { await ch.close(); srv.close(); }
  console.log(fails.length ? `\nSCOPE TEST FAILED (${fails.length})` : '\nSCOPE TEST PASSED');
  process.exit(fails.length ? 1 : 0);
})();
