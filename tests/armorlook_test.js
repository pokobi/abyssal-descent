'use strict';
// 防具の見た目 (js/armorlook.js): the armour worn shows on the figure. Every slot in every material puts its pieces on the bones it
// belongs to (and only those), and taking it off leaves the class's clothes as they were; the rarity coats the pieces with its colour
// (each its own), a broken piece is duller, torn and without it; a helm never covers the eyes (rays from each eye, ahead and to the
// sides, meet nothing of it); the letters sent to the others (core.js) put the same armour on their copy of you (body.js), and your
// own arms in first person take the pieces' colours. No errors on the page.
//   node tests/armorlook_test.js            (COOP_PORT=... for another port)
const path = require('path');
const { serve, launch, sleep } = require('./coop/cdp');
const ROOT = path.resolve(__dirname, '..');
const PORT = +process.env.COOP_PORT || 9947;

(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000);
  const fails = [];
  const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
  const J = async (p, js) => JSON.parse(await p.eval(`JSON.stringify((() => { ${js} })())`));
  try {
    const p = await ch.page(`http://127.0.0.1:${PORT}/index.html?pc=1`);
    await p.until("window.G && G.game && G.game.state === 'title'", 90000);
    await p.booted();
    await p.eval("G.save.data.settings.volume = 0; G.save.write(); G.sfx.setVolume && G.sfx.setVolume(0); G.save.data.settings.askTutorial = false; G.game.debug = true; G.game.startRun({ id: 'normal', lv: 0 }, 0); 1");
    await p.until('!!G.game.run && !!G.world', 60000); await sleep(800);
    await p.running();

    // ---- every slot in every material: its pieces on its own bones, none left when taken off, the class's clothes as they were
    const at = await J(p, `const AL = G.ArmorLook, AV = G.avatar, out = { bad: [], none: [], left: [], clothes: [], codes: 0, ms: AL.stats.ms, tris: AL.stats.tris };
      const F = AV.buildFigure(), Jf = F.J; AV.dress(Jf, 'soldier');
      const BONES = { head: [Jf.head, Jf.chest], chest: [Jf.chest, Jf.body, ...Jf.arms.map((a) => a.sh), ...Jf.legs.map((l) => l.hip)], legs: [Jf.body, ...Jf.legs.map((l) => l.hip), ...Jf.legs.map((l) => l.kn)],
        hands: [...Jf.arms.map((a) => a.el), ...Jf.arms.map((a) => a.hand)], feet: Jf.legs.map((l) => l.kn) };
      const bonesAll = new Set(Object.values(BONES).flat());
      const boneOf = (o) => { for (let q = o.parent; q; q = q.parent) if (bonesAll.has(q) || q === Jf.body) return q; return null; };
      const sig = () => { let tri = 0, vis = 0; F.root.traverse((o) => { if (o.isMesh && !(o.userData && o.userData.al) && !(o.parent && o.parent.userData && o.parent.userData.al)) { tri += o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count; if (o.visible) vis++; } }); return tri + '/' + vis; };
      const s0 = sig(), had = new Set(); F.root.traverse((o) => { if (o.userData && o.userData.al) had.add(o); });
      for (const sl of AL.SLOTS) for (const m of AL.MATS) {
        AL.sync(Jf, AL.make([[sl, m]]));
        let n = 0; F.root.traverse((o) => { if (!o.isMesh || !o.userData.alSlot) return; if (o.userData.alSlot !== sl) out.bad.push(sl + ':' + m + ' has ' + o.userData.alSlot); else { n++; if (!o.geometry.index || !o.geometry.index.count) out.bad.push(sl + ':' + m + ' empty ' + o.userData.alRole); if (!BONES[sl].includes(boneOf(o))) out.bad.push(sl + ':' + m + ' ' + o.userData.alRole + ' on another bone'); } });
        if (!n) out.none.push(sl + ':' + m);
        AL.sync(Jf, '-----');
        let left = 0; F.root.traverse((o) => { if (o.userData && o.userData.al && !had.has(o)) left++; }); if (left) out.left.push(sl + ':' + m);
        if (sig() !== s0) out.clothes.push(sl + ':' + m + ' ' + sig() + ' (was ' + s0 + ')');
      }
      // (a whole set on, then off; the letters read back as they were put)
      for (const m of AL.MATS) { AL.sync(Jf, AL.make(AL.SLOTS.map((s, i) => [s, m, AL.RARS[i], i === 2]))); AL.sync(Jf, '-----'); }
      out.clothesAll = sig() === s0;
      for (const m of AL.MATS) for (const r of AL.RARS) for (const b of [false, true]) { const c = AL.make([['chest', m, r, b]]), d = AL.decode(c)[1]; if (d && d.mat === m && d.rar === r && d.broken === b) out.codes++; }
      return out;`);
    check(!at.bad.length, `each slot's pieces lie on its own bones and are not empty${at.bad.length ? ': ' + at.bad.slice(0, 4).join(', ') : ''}`);
    check(!at.none.length, `all 25 pieces put something on the figure${at.none.length ? ' (none: ' + at.none.join(', ') + ')' : ''}`);
    check(!at.left.length, `taken off, nothing of the armour is left${at.left.length ? ' (' + at.left.join(', ') + ')' : ''}`);
    check(!at.clothes.length && at.clothesAll, `taken off, the class's clothes are whole again${at.clothes.length ? ': ' + at.clothes.slice(0, 3).join(', ') : ''}`);
    check(at.codes === 5 * 6 * 2, `the letters carry the material, the rarity and broken (${at.codes}/60)`);
    console.log('      triangles a piece: ' + JSON.stringify(at.tris));
    console.log('      ms to make (once, at loading): ' + JSON.stringify(at.ms));

    // ---- the rarity's colour, each its own and its hue; broken: duller, rougher, torn, without it
    const rr = await J(p, `const AL = G.ArmorLook, AV = G.avatar, out = {};
      const F = AV.buildFigure(); AV.dress(F.J, 'soldier');
      const hue = (c) => { const h = {}; c.getHSL(h); return h; };
      const col = (role, r, b) => AL.matOf(F.J, role, r, b).color.clone();
      out.distinct = {}; for (const role of ['cloth', 'lea', 'mail', 'steel', 'scale', 'trim']) out.distinct[role] = new Set(AL.RARS.map((r) => col(role, r, false).getHexString())).size;
      // (the coat's hue is the rarity's own, on the dyed trim strongly)
      out.hue = AL.RARS.filter((r) => r !== 'common').map((r) => { const a = hue(col('trim', r, false)), t = hue(new THREE.Color(G.RARITY[r].color)); return Math.min(Math.abs(a.h - t.h), 1 - Math.abs(a.h - t.h)); });
      out.brokenSame = ['cloth', 'mail', 'steel', 'trim'].every((role) => col(role, 'mythic', true).getHex() === col(role, 'common', true).getHex());
      const lum = (c) => c.r * 0.2126 + c.g * 0.7152 + c.b * 0.0722;
      out.brokenDull = ['cloth', 'lea', 'mail', 'steel'].every((role) => lum(col(role, 'epic', true)) < lum(col(role, 'epic', false)));
      out.brokenRough = AL.matOf(F.J, 'steel', 'rare', true).roughness > AL.matOf(F.J, 'steel', 'rare', false).roughness;
      // (the shapes: the vertices darker, cloth and mail torn: fewer triangles)
      const meanL = (B) => { let s = 0, n = 0; for (const it of B.list) { const c = it.g.attributes.color; for (let i = 0; i < c.count; i++) { s += c.getX(i) * 0.2126 + c.getY(i) * 0.7152 + c.getZ(i) * 0.0722; n++; } } return s / n; };
      const tris = (B) => B.list.reduce((s, it) => s + it.g.index.count, 0);
      out.dark = AL.MATS.every((m) => meanL(AL.built('chest', m, true)) < meanL(AL.built('chest', m, false)) * 0.85);
      out.torn = ['cloth', 'chain', 'leather'].every((m) => tris(AL.built('chest', m, true)) < tris(AL.built('chest', m, false)) * 0.98);
      // (on a figure: a broken piece stays on)
      AL.sync(F.J, AL.make([['chest', 'chain', 'epic', true]])); let on = 0; F.root.traverse((o) => { if (o.isMesh && o.userData.alSlot === 'chest') on++; }); out.brokenOn = on;
      return out;`);
    check(Object.values(rr.distinct).every((n) => n === 6), `each rarity coats the pieces a colour of its own (${JSON.stringify(rr.distinct)})`);
    check(rr.hue.every((d) => d < 0.06), `the dyed trim takes the rarity's own hue (off by ${rr.hue.map((d) => d.toFixed(3)).join(', ')})`);
    check(rr.brokenSame && rr.brokenDull && rr.brokenRough, `broken: the rarity's colour gone, duller and rougher (${rr.brokenSame}, ${rr.brokenDull}, ${rr.brokenRough})`);
    check(rr.dark && rr.torn, `broken: the pieces darker, cloth, leather and mail torn (${rr.dark}, ${rr.torn})`);
    check(rr.brokenOn > 0, 'a broken piece stays on the figure');

    // ---- a helm never covers the eyes: rays from each eye (10 degrees in to 10 out, 20 down to level: one who stands before the man sees both) meet
    // nothing of the head's armour. A true face lies deeper in a hood than the common one did: its rim stands at the side of the eye from some 15
    // degrees out, and over it from some 5 up (looked at from before him, both eyes are whole: 27 Dec), as a hood's does; how far round each is clear is told
    const ey = await J(p, `const AL = G.ArmorLook, AV = G.avatar, out = { hits: [], rays: 0, eyes: {}, side: {} };
      const ray = new THREE.Raycaster(), dbl = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
      for (const cls of ['soldier', 'assault', 'sniper', 'blade', 'heavy', 'mage', 'grenadier', 'priest', 'para', 'engineer', 'rider']) for (const m of AL.MATS) {
        const F = AV.buildFigure(); AV.dress(F.J, cls); AL.sync(F.J, AL.make([['head', m]]));
        F.J.head.rotation.x = 0.25; F.root.updateMatrixWorld(true);
        const list = []; F.root.traverse((o) => { if (o.isMesh && o.userData.alSlot === 'head') { const q = new THREE.Mesh(o.geometry, dbl); q.matrixWorld.copy(o.matrixWorld); q.matrixAutoUpdate = false; list.push(q); } });
        const E = AV.Men.eyeAt(cls); out.eyes[cls] = [E.x, E.y, E.z].map((v) => +v.toFixed(4)); let hit = 0, low = 99;
        for (const s of [-1, 1]) {
          const o = new THREE.Vector3(s * E.x, E.y, E.z + 0.001).applyMatrix4(F.J.head.matrixWorld);
          for (let h = -20; h <= 45; h += 5) for (let v = -20; v <= 15; v += 5) { const seen = Math.abs(h) <= 10 && v <= 0;
            const H = h * Math.PI / 180, Vv = v * Math.PI / 180, d = new THREE.Vector3(s * Math.sin(H) * Math.cos(Vv), Math.sin(Vv), Math.cos(H) * Math.cos(Vv)).transformDirection(F.J.head.matrixWorld);
            ray.set(o, d); ray.far = 0.6; if (seen) out.rays++;
            if (ray.intersectObjects(list, false).length) { if (seen) { hit++; low = Math.min(low, v); } else if (h > 0 && v <= 0) out.side[m] = Math.min(out.side[m] || 99, h); }
          }
        }
        if (hit) out.hits.push(cls + ':' + m + ' ' + hit + ' (from ' + low + ' deg up)');
      }
      return out;`);
    check(!ey.hits.length && ey.rays > 0, `no helm covers the eyes, every class, looking down too (${ey.rays} rays; a rim at the side from ${JSON.stringify(ey.side)} degrees out${ey.hits.length ? '; hit: ' + ey.hits.join(', ') : ''})`);

    // ---- your own body: what you wear; the arms in first person in the pieces' colours, back as they were when taken off
    const me = await J(p, `const AL = G.ArmorLook, AV = G.avatar, P = G.player, W = G.weapons.mats, out = {};
      const g0 = W.glove.color.getHex(), s0 = W.sleeve.map, m0 = W.glove.metalness;
      P.equip.hands = { id: 'ar_hands_plate_epic', broken: false }; P.equip.chest = { id: 'ar_chest_chain_rare', broken: false };
      AV.update(0.016, P); const Jm = AV._J;
      out.code = Jm.alCode === AL.code(P.equip); let n = 0; Jm.body.parent.traverse((o) => { if (o.isMesh && o.userData.alSlot) n++; }); out.n = n;
      const t = G.GFX.tex('al_mail');
      out.fp = W.glove.color.getHex() !== g0 && W.glove.metalness > 0.6 && W.sleeve.map === t.map;
      P.equip.hands = null; P.equip.chest = null; AV.update(0.016, P);
      out.back = W.glove.color.getHex() === g0 && W.sleeve.map === s0 && W.glove.metalness === m0 && !Jm.alOn;
      // (the class screen's figure: your class in what you wear while in a run; the kit's own outside it)
      P.equip.head = { id: 'ar_head_scale_legendary', broken: false };
      const c = G.Classes.of(P.cls), F = G.Classes.figure(c); out.screen = F.J.alCode === AL.code(P.equip);
      P.equip.head = null;
      return out;`);
    check(me.code && me.n > 0, `your own body wears what you wear (${me.n} pieces)`);
    check(me.fp, 'in first person the glove and the sleeve take the pieces\' colours and surfaces');
    check(me.back, 'taken off, the first-person arms and your body are as they were');
    check(me.screen, 'the class screen\'s figure shows what you wear in a run');

    // ---- the others' copies of you: the letters go out with you (core.js) and their copy (body.js) puts the armour on
    await p.eval("(async () => { for (const f of ['core', 'body']) { const t = await (await fetch('js/coop/' + f + '.js')).text(); (0, eval)(t); } window.__coopIn = 1; })(); 1");
    await p.until('window.__coopIn === 1 && !!(G.Coop && G.Coop.buildBody)', 15000);
    const cb = await J(p, `const K = G.Coop, AL = G.ArmorLook, P = G.player, out = {};
      P.equip.legs = { id: 'ar_legs_scale_uncommon', broken: true }; P.equip.head = { id: 'ar_head_plate_mythic', broken: false };
      let sent = null; const s0 = K.send; K.send = (m) => { sent = m; }; try { K.sendSelf(); } catch (e) { out.err = String(e); } K.send = s0;
      out.sent = sent && sent.ar; out.want = AL.code(P.equip);
      const rp = K.addPlayer(7, 'T'); rp.cls = 'soldier';
      K.handlers.p(Object.assign({}, sent, { i: 7 }));
      K.updateBodies(0.016);
      const B = rp.body; let n = 0, sl = new Set(); if (B) B.root.traverse((o) => { if (o.isMesh && o.userData.alSlot) { n++; sl.add(o.userData.alSlot); } });
      out.n = n; out.slots = [...sl].sort().join(); out.code = B && B.J.alCode;
      // (taken off there too)
      K.handlers.p(Object.assign({}, sent, { i: 7, ar: '-----' })); K.updateBodies(0.016);
      let m = 0; B.root.traverse((o) => { if (o.isMesh && o.userData.alSlot) m++; }); out.off = m;
      G.scene.remove(B.root); K.players.delete(7); P.equip.legs = null; P.equip.head = null;
      return out;`);
    check(!cb.err && cb.sent === cb.want && cb.sent && cb.sent.length === 5, `your armour goes out with you (${cb.sent} ${cb.err || ''})`);
    check(cb.n > 0 && cb.slots === 'head,legs' && cb.code === cb.want, `a team-mate's copy of you wears it (${cb.n} pieces: ${cb.slots})`);
    check(cb.off === 0, 'taken off, it is gone from their copy too');

    check(p.errs.length === 0, 'no errors on the page' + (p.errs.length ? ': ' + p.errs.slice(0, 3).join(' | ') : ''));
  } catch (e) { console.error(e); fails.push(String(e)); }
  finally { await ch.close(); srv.close(); }
  console.log(fails.length ? `\nARMORLOOK TEST FAILED (${fails.length})` : '\nARMORLOOK TEST PASSED');
  process.exit(fails.length ? 1 : 0);
})();
