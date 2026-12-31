'use strict';
// Grenade launchers (js/weapons.js W.glLoad / W.glGiftTick, js/abilities.js A.grenadeEffect, js/ui.js UI.glRound): every class's launcher
// (サンパー GL, 冷凍ランチャー, パンデモニウム) fires the throwable chosen with T, one a shot, and with none to hand clicks and fires nothing;
// the next kind to hand is taken when the chosen one runs out; the round is that kind's (its look, its own effect; damage, radius and
// fuse in the kind's proportion to the fragmentation grenade's); 投擲 boons count once; the first time a launcher is yours it brings
// throwables (once a gun, kept in saves and in the bag); the HUD names the round under the magazine (0 in red).
//   node tests/gl_test.js
const path = require('path');
const { serve, launch, sleep } = require('./coop/cdp');
const ROOT = path.resolve(__dirname, '..');
const PORT = +process.env.COOP_PORT || 9871;

const PAGE = `
window.T = {
  pj: [],
  // a dummy foe dz m ahead that never moves
  mk(dz) {
    const P = G.player, f = new THREE.Vector3(-Math.sin(P.yaw), 0, -Math.cos(P.yaw));
    const pos = P.pos.clone().addScaledVector(f, dz);
    const e = G.enemies.spawn(G.ENEMY_BY_ID.brute_normal, 5, pos, { noSplit: true });
    e.maxHp = e.hp = 1e6; e.shield = e.maxShield = 0; e.update = () => {}; e.state = 'chase';
    e.model.group.position.copy(e.pos); e.updateHits(); e.hasLOS = true;
    return e;
  },
  clean() { for (const e of G.enemies.list.slice()) { e.alive = false; e.remove && e.remove(); } G.enemies.list.length = 0; G.combat.clear(); T.pj.length = 0; },
  // (the area kept a fight: with every foe cleared away it would count as won, and the sweep after a win takes any foe put down later)
  as(cls, perks) { const P = G.player, GM = G.game; GM.areaCleared = false; GM.clearSweep = false; GM.rewardPending = null; G.Classes._offering = false; P.cls = cls; P.resetRun(); P.perks = (perks || []).slice(); P._cs = null; P.recalc(); P.hp = P.stats.maxHp; P.os = 0; P.invulnT = 0; P.stats.critChance = 0; G.game.state = 'playing'; G.game.dev = { speed: 1 }; T.clean(); return P; },
  step(sec) { const n = Math.max(1, Math.round(sec / 0.02)); G.game.step(0.02, n); },
  // a launcher in hand (marked as having given its gift unless gift), these throwables and no others, this one chosen
  gl(id, have, sel, gift) {
    const P = G.player, W = G.weapons, w = W.make(id); w.glg = !gift;
    P.weapons[0] = w; P.wIdx = 0; P.meleeMode = false; W.equip(true);
    G.Inv.clearItems(P, true); for (const k in P.grenades) P.grenades[k] = 0;
    for (const k in have || {}) G.Inv.give(P, 'item', k, have[k]);
    P.grenadeSel = sel || 'g_frag'; G.ui._itemsDirty = true; G.ui.refreshItems();
    return w;
  },
  // one shot through the gun's own path; the options its projectile was made with (null: none)
  fire() { const P = G.player, W = G.weapons, w = P.weapon, n = T.pj.length; w.mag = Math.max(w.mag, 3); W.shoot(w, W.stats(w)); const o = T.pj.length > n ? T.pj[T.pj.length - 1] : null; T.dropPj(); return o; },
  // the real projectiles taken away (each test sets its round off itself, where it wants it)
  dropPj() { const C = G.combat; for (const q of C.projectiles) if (q.mesh && q.mesh.parent) q.mesh.parent.remove(q.mesh); C.projectiles.length = 0; },
  boom(o, at) { o.onDetonate({ pos: at.clone(), dmg: o.dmg, explode: o.explode }); },
};
{ const C = G.combat, sp = C.spawnProjectile; C.spawnProjectile = function (o) { T.pj.push(o); return sp.call(this, o); }; }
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
    await p.eval("G.save.data.settings.volume = 0; G.save.write(); G.sfx.setVolume && G.sfx.setVolume(0); G.renderer.render = () => {}; G.renderer.compile = () => {}; G.Warm = null; G.save.data.settings.askTutorial = false; G.game.debug = true; G.game.startRun({ id: 'normal', lv: 0 }, 0); 1"); // (debug: no pause when the page gets no pointer lock - a test cannot click)
    await p.until('!!G.game.run && !!G.world', 30000); await sleep(800);
    await p.running();
    await p.eval(PAGE);

    // ---- the data
    check(await p.eval("['q_thumper', 'q_frost', 'q_pandemonium'].every((id) => G.WEAPON_BY_ID[id].arch === 'gl' && /投擲物/.test(G.WEAPON_BY_ID[id].desc || ''))"), 'the three launchers say they fire the throwable chosen with T');
    check(await p.eval("JSON.stringify(G.GL_GIFT) === JSON.stringify({ q_thumper: ['g_frag', 12], q_frost: ['g_cryo', 18], q_pandemonium: ['g_frag', 24] })"), 'what each brings the first time: サンパー 12 fragmentation, 霜嵐 18 cryo, パンデモニウム 24 fragmentation');
    check(await p.eval("G.BUFFS.some((b) => b.name === '投擲 I') && !G.BUFFS.some((b) => /^擲弾兵 /.test(b.name || ''))"), "the throwables' damage boon is called 投擲 (no longer 擲弾兵)");

    // ---- the chosen kind, one a shot; damage, radius and fuse in its proportion to the fragmentation grenade's; the GL's flight
    {
      const r = await J(p, `const P = T.as('soldier'); T.gl('q_thumper', { g_fire: 3, g_frag: 2 }, 'g_fire');
        const a = T.fire(), n1 = G.abilities.grenHave('g_fire'); P.grenadeSel = 'g_frag'; const b = T.fire();
        const fr = G.ITEM_BY_ID.g_frag.data, fi = G.ITEM_BY_ID.g_fire.data;
        return { la: a && a.look, lb: b && b.look, n1, nf: G.abilities.grenHave('g_frag'), dr: a.dmg / b.dmg, de: fi.dmg / fr.dmg, rr: a.explode / b.explode, re: (fi.r || fr.r) / fr.r,
          fu: a.fuse / b.fuse, fe: (fi.fuse || fr.fuse) / fr.fuse, sp: Math.hypot(b.vel.x, b.vel.y, b.vel.z), gr: !!(a.info && a.info.grenade), cl: a.cluster };`);
      console.log('      ' + JSON.stringify(r));
      check(r.la === 'gl_g_fire' && r.lb === 'gl_g_frag' && r.n1 === 2 && r.nf === 1, 'サンパー GL fires the chosen kind (incendiary, then fragmentation after T), one used a shot');
      check(Math.abs(r.dr / r.de - 1) < 0.02 && Math.abs(r.rr / r.re - 1) < 0.02 && Math.abs(r.fu / r.fe - 1) < 0.02, 'damage, radius and fuse: the launcher\'s own × the kind\'s / the fragmentation grenade\'s');
      check(r.sp > 30.5 && r.sp < 33.5 && r.gr && !r.cl, 'it flies as the launcher\'s rounds (32 m/s), counts as a throwable, and makes no plain little ones of its own');
    }
    // ---- the chosen one gone: the next to hand; none at all: a click, no shot, no round used
    {
      const r = await J(p, `const P = T.as('soldier'); T.gl('q_thumper', { g_hole: 1 }, 'g_fire'); const a = T.fire(); const left = G.abilities.grenHave('g_hole');
        T.gl('q_thumper', {}, 'g_frag'); const m0 = P.weapon.mag, n0 = T.pj.length; G.input.mpressed[0] = true; T.step(0.04); G.input.mpressed[0] = false;
        return { la: a && a.look, left, pick: G.abilities.grenPick(), mag: P.weapon.mag === m0, none: T.pj.length === n0, clicked: G.weapons.glNoneT !== undefined };`);
      console.log('      ' + JSON.stringify(r));
      check(r.la === 'gl_g_hole' && r.left === 0, 'the chosen kind run out: the launcher takes the next one to hand (a black hole)');
      check(r.pick === null && r.mag && r.none && r.clicked, 'with no throwable at all the trigger clicks: no shot, the magazine untouched, a word on the screen');
    }
    // ---- each kind's own effect when the round goes off
    {
      const r = await J(p, `const P = T.as('soldier'); const out = {};
        for (const it of G.ITEMS.filter((i) => i.cat === 'grenade')) {
          T.clean(); T.gl('q_thumper', { [it.id]: 1 }, it.id); const o = T.fire(); if (!o) { out[it.id] = 'no shot'; continue; }
          const e = T.mk(6), at = e.pos.clone().add(new THREE.Vector3(0, 0.3, 0)), z0 = G.combat.zones.length;
          T.boom(o, at); T.step(0.3);
          const zs = G.combat.zones.slice(z0).map((z) => z.kind), st = Object.keys(e.st).filter((k) => e.st[k] > 0).concat(G.Elem.auraOf(e) ? ['au_' + G.Elem.auraOf(e)] : []);
          out[it.id] = [Math.round(1e6 - e.hp), zs.join('+'), st.join('+')].join('/');
        }
        T.clean(); return out;`);
      console.log('      ' + JSON.stringify(r));
      const ids = Object.keys(r);
      check(ids.length >= 12 && ids.every((k) => r[k] !== 'no shot' && r[k] !== '0//'), `every throwable (${ids.length}) fired from the launcher does something where it goes off`);
      check(/fire/.test(r.g_fire || '') && /gravity/.test(r.g_hole || '') && /(au_ice|frozen)/.test(r.g_cryo || ''), 'incendiary leaves fire, a black hole pulls, cryo chills: the kind\'s own effect');
    }
    // ---- the 投擲 boon counts once
    {
      const r = await J(p, `const P = T.as('soldier'); T.gl('q_thumper', { g_frag: 3 }, 'g_frag'); const dmg = (gd) => { P.stats.grenadeDmg = gd; P.stats.critChance = 0; const o = T.fire(); const e = T.mk(6); T.boom(o, e.pos.clone().add(new THREE.Vector3(0, 0.6, 0))); const d = 1e6 - e.hp; e.alive = false; e.remove(); return d; };
        const a = dmg(0), b = dmg(0.4); T.clean(); return { a: Math.round(a), b: Math.round(b), k: b / a };`);
      console.log('      ' + JSON.stringify(r));
      check(r.a > 0 && Math.abs(r.k - 1.4) < 0.03, '投擲 +40% makes a launcher\'s round 1.4 times as strong: counted once (' + r.k.toFixed(3) + ')');
    }
    // ---- 霜嵐: its cold rides on a kind without an element; パンデモニウム: its little ones (as many as its trait says, data_weapons.js TP_OF) burst out
    {
      const G_PAND_N = await p.eval('G.WEAPON_BY_ID.q_pandemonium.tp.n');
      const r = await J(p, `const P = T.as('soldier'); T.gl('q_frost', { g_frag: 2 }, 'g_frag'); const a = T.fire();
        T.gl('q_pandemonium', { g_frag: 2 }, 'g_frag'); const b = T.fire(); const n0 = T.pj.length; T.boom(b, P.pos.clone().add(new THREE.Vector3(0, 0.3, -8))); const kids = T.pj.slice(n0).filter((o) => o.kind === 'grenade' && !/^gl_/.test(o.look || '')).length;
        T.clean(); return { el: a && a.info && a.info.el, sl: a && a.info && a.info.iceSlow, kids };`);
      console.log('      ' + JSON.stringify(r));
      check(r.el === 'ice' && r.sl === 0.3 && r.kids === G_PAND_N, '冷凍ランチャー still lays its ice, slowing 30% (a fragmentation round), パンデモニウム scatters its little ones (' + r.kids + ', its trait number ' + G_PAND_N + ')');
    }
    // ---- the first time a launcher is yours
    {
      const r = await J(p, `const P = T.as('soldier'); const w = T.gl('q_frost', {}, 'g_frag', true); T.step(0.6); const a = [G.abilities.grenHave('g_cryo'), !!w.glg, P.grenadeSel];
        T.step(0.6); const b = G.abilities.grenHave('g_cryo');
        const snap = G.game.playerSnap(); G.game.applyPlayerSnap(snap); T.step(0.6); const c = [G.abilities.grenHave('g_cryo'), !!P.weapons[0].glg];
        T.gl('q_thumper', {}, 'g_frag', true); T.step(0.6); const d = G.abilities.grenHave('g_frag');
        T.gl('q_pandemonium', {}, 'g_frag', true); T.step(0.6); const e = G.abilities.grenHave('g_frag');
        // (one in the bag, never given yet)
        T.gl('q_thumper', {}, 'g_frag'); const it = G.game.gunItem(G.weapons.make('q_pandemonium')); G.Inv.stow(P, it); T.step(0.6); const f = [G.abilities.grenHave('g_frag'), !!(it.gun && it.gun.glg)];
        T.step(0.6); const g = G.abilities.grenHave('g_frag');
        return { a, b, c, d, e, f, g };`);
      console.log('      ' + JSON.stringify(r));
      check(r.a[0] === 18 && r.a[1] && r.a[2] === 'g_cryo' && r.b === 18, '冷凍ランチャー brings 18 cryo grenades once (chosen, the chosen kind being empty)');
      check(r.c[0] === 18 && r.c[1], 'the mark is kept in a saved run: nothing given twice');
      check(r.d === 12 && r.e === 24, 'サンパー GL brings 12 fragmentation grenades, パンデモニウム 24');
      check(r.f[0] === 24 && r.f[1] && r.g === 24, 'a launcher in the bag brings its own too, once');
    }
    // ---- the HUD: the round under the magazine, 0 in red, gone with another weapon
    {
      const r = await J(p, `const P = T.as('soldier'); T.gl('q_frost', { g_cryo: 5 }, 'g_cryo'); G.ui.update(0.016); const el = document.getElementById('gl-round'); const a = [el && el.style.display !== 'none', el && el.textContent, el && el.classList.contains('none')];
        T.gl('q_frost', {}, 'g_cryo'); G.ui.update(0.016); const b = [el.textContent, el.classList.contains('none'), (() => { const m = getComputedStyle(el.querySelector('.gl-c')).color.match(/[0-9]+/g).map(Number); return m[0] - m[1] > 80; })()];
        P.meleeMode = true; G.ui.update(0.016); const c = el.style.display; P.meleeMode = false; return { a, b, c };`);
      console.log('      ' + JSON.stringify(r));
      check(r.a[0] && /冷凍/.test(r.a[1]) && /×5/.test(r.a[1]) && !r.a[2], 'HUD: the round (cryo ×5) under the magazine');
      check(/投擲物なし/.test(r.b[0]) && /×0/.test(r.b[0]) && r.b[1] && r.b[2] === true && r.c === 'none', 'none to hand: ×0 in red; another weapon in hand: no round shown');
    }
    check(!p.errs.length, 'no errors ' + p.errs.slice(0, 3).join(' | ').slice(0, 500));
  } catch (e) { console.error(e); fails.push(String(e)); }
  finally { await ch.close(); srv.close(); }
  console.log(fails.length ? `\nGL TEST FAILED (${fails.length})` : '\nGL TEST PASSED');
  process.exit(fails.length ? 1 : 0);
})();
