'use strict';
// The rocket carbine (data_weapons.js ARCH.carbine): a short gun that throws small rockets out of a box magazine. What is its own of
// it is here: its shape and its round's (gfx.js draws and keeps them with the other guns'), and where a round of y_hasso goes on to.
// The rest is the guns' way: weapons.js buildGun and fireProjectile, combat.js explode (proj.rim: a foe struck takes all of a round's
// damage, those round it that share of it, however near they stand).
(function () {
  const CB = (G.Carbine = {});
  const K = G.GFX && G.GFX.gunKit && G.GFX.gunKit();
  if (K) {
    const { GN, SHOT, gpart, tubeZ, bandZ, gripG, stockG, sPost, sRing, tg, tgs } = K, { side, sec, rb, rrect, lathe, prism, circle } = G.GFX._kit, Geo = G.GFX.Geo, HX = Math.PI / 2;
    const slot = (f, y, l, h) => rrect(f, y, l, h, h * 0.48, 4);
    // a launcher's tube as thick as a wrist under three cooling collars, open at a belled mouth where the next rocket's nose is to be seen; a
    // rail over the body alone, so that the tube stands bare before the eye; a deep magazine with a window on each of its rockets, another
    // window in the body on the one that is next; a thin stock set low, out of the line of the sights (a post, a ring on a stem behind)
    GN.carbine = () => {
      const y = 0.03, teeth = [], screws = [];
      for (let i = 0; i < 11; i++) teeth.push(rb(0.0215, 0.0038, 0.0105, 0.0007, 0, 0.0705, -0.105 + i * 0.021));
      for (const s of [-1, 1]) for (const [f, h] of [[0.128, 0.052], [0.128, 0.002], [-0.04, 0.052], [-0.128, 0.004], [-0.02, 0.006], [0.172, -0.012], [0.335, -0.012]]) screws.push(prism(0.0042, 0.003, [s * (f > 0.15 ? 0.0302 : 0.0302), h, -f], [0, 0, HX], 10));
      const rkt = (f, h, k) => [tubeZ([[0.0005, f - 0.04 * k], [0.0145 * k, f - 0.04 * k], [0.0145 * k, f + 0.006 * k]], h, 0, 16), tubeZ([[0.0145 * k, f + 0.006 * k], [0.0152 * k, f + 0.0075 * k], [0.0152 * k, f + 0.0125 * k], [0.0132 * k, f + 0.018 * k], [0.009 * k, f + 0.03 * k], [0.0005, f + 0.037 * k]], h, 0, 16)];
      // the box, a window of its own on each rocket lying in it, nose forward
      const F = 0.075, box = (a, b, t, z) => [[F + a, t], [F + a + 0.004, (t + z) / 2], [F + a + 0.011, z], [F - b + 0.011, z - 0.004], [F - b + 0.004, (t + z) / 2 - 0.002], [F - b, t]];
      const H = [-0.076, -0.108, -0.14], holes = H.map((h, i) => slot(F + 0.003 + i * 0.0024, h, 0.074, 0.0235)), rk = [], rn = [];
      H.forEach((h, i) => { const q = rkt(F + 0.003 + i * 0.0024, h, 0.98); rk.push(q[0]); rn.push(q[1]); });
      // (two more held by clips on the near flank, where whoever carries it has them in sight)
      // (seen from behind: a flat tail with four fins about a brass nozzle, dark within)
      const X = -0.0428, tail = -0.1288, sp = [0.0505, 0.0155].map((h) => rkt(-0.084, h, 1.12).map((g) => { g.translate(X, 0, 0); return g; })), fin = [], noz = [], hol = [];
      for (const h of [0.0505, 0.0155]) {
        fin.push(tubeZ([[0.0085, tail + 0.002], [0.0085, tail - 0.0035], [0.0086, tail - 0.0036], [0.0146, tail - 0.0036], [0.0147, tail - 0.0035], [0.0162, tail - 0.001], [0.0163, tail - 0.0009], [0.0163, tail + 0.004]], h, X, 20));
        for (let i = 0; i < 4; i++) { const a = (i + 0.5) * HX; fin.push(rb(0.0098, 0.0019, 0.021, 0.0004, X + Math.cos(a) * 0.0178, h + Math.sin(a) * 0.0178, tail + 0.005, [0, 0, a])); }
        noz.push(tubeZ([[0.0044, tail + 0.001], [0.0044, tail - 0.003], [0.0062, tail - 0.0085], [0.0063, tail - 0.0086], [0.0078, tail - 0.0086], [0.0079, tail - 0.0085], [0.0066, tail - 0.003], [0.0086, tail - 0.0028]], h, X, 16)); hol.push(tubeZ([[0.0005, tail - 0.0045], [0.0056, tail - 0.0045], [0.0056, tail]], h, X, 14));
      }
      const nx = rkt(0.052, 0.031, 0.95), col = [];
      for (const f of [0.205, 0.262, 0.319]) col.push(tg('brl', tubeZ([[0.034, f - 0.011], [0.0405, f - 0.0095], [0.0405, f + 0.0095], [0.034, f + 0.011]], y, 0, 30)));
      return { parts: [
        gpart('metal', tgs('brl', [tubeZ([[0.0005, 0.13], [0.0335, 0.13], [0.0335, 0.38], [0.0395, 0.386], [0.0395, 0.402], [0.0405, 0.425], [0.0455, 0.452], [0.0455, 0.466], [0.0425, 0.47], [0.0335, 0.468], [0.0285, 0.452], [0.0285, 0.33], [0.0005, 0.33]], y, 0, 32)]).concat(col)),
        gpart('poly', tg('brl', tubeZ([[0.0335, 0.158], [0.0358, 0.16], [0.0358, 0.37], [0.0335, 0.372]], y, 0, 32))),
        gpart('brass', tgs('brl', [bandZ(0.0352, 0.372, 0.383, y, 0.0032), bandZ(0.0452, 0.4555, 0.4625, y, 0.0016)])),
        // (the rocket that is next up the tube, its nose just inside the mouth)
        gpart('brass', tubeZ([[0.0005, 0.37], [0.0225, 0.37], [0.0225, 0.402], [0.0205, 0.416], [0.0135, 0.436], [0.0005, 0.448]], y, 0, 22), 'tip'),
        gpart('poly', [side([[0.358, 0.004], [0.362, -0.004], [0.36, -0.018], [0.345, -0.029], [0.3, -0.025], [0.25, -0.029], [0.2, -0.025], [0.165, -0.029], [0.152, -0.022], [0.152, 0.004]], 0.06, 0.0062, null, 0, 2),
          gripG(0.09, -0.02, -0.122, 0.034)]),
        // (the stock: a strut and a plate for the shoulder, thin and dark)
        gpart('metal', [stockG(0.15, 0.325, 0.024, -0.062, 'carbine')]),
        gpart('metal', [side([[0.162, 0.062], [0.162, -0.012], [0.138, -0.016], [-0.09, -0.014], [-0.15, -0.006], [-0.158, 0.008], [-0.158, 0.03], [-0.128, 0.062]], 0.057, 0.005, [slot(0.055, 0.031, 0.086, 0.0265)], 0, 2),
          side([[0.137, -0.01], [0.139, -0.046], [0.134, -0.052], [0.02, -0.054], [0.0155, -0.048], [0.0165, -0.01]], 0.0585, 0.0032, null, 0, 2),
          rb(0.024, 0.008, 0.25, 0.0014, 0, 0.0655, 0.012)].concat(teeth)),
        gpart('metal', [side([[0.012, -0.012], [0.012, -0.056], [0.004, -0.0635], [-0.05, -0.0635], [-0.062, -0.054], [-0.062, -0.05], [-0.049, -0.0585], [0.003, -0.0585], [0.0072, -0.054], [0.0072, -0.012]], 0.013, 0.0012),
          rb(0.0622, 0.0065, 0.122, 0.0022, 0, -0.049, 0.0775), rb(0.004, 0.012, 0.02, 0.0012, 0.0295, -0.03, 0.026)]),
        gpart('steel', [side([[-0.036, -0.013], [-0.044, -0.013], [-0.048, -0.028], [-0.0455, -0.042], [-0.042, -0.0425], [-0.0432, -0.03]], 0.006, 0.0012)].concat(screws)),
        gpart('steel', [prism(0.0046, 0.02, [0.0365, 0.05, -0.012], [0, 0, HX], 12), rb(0.0062, 0.008, 0.028, 0.0014, 0.0308, 0.05, -0.03)], 'bolt'), gpart('steel', nx[0], 'boltTip'), gpart('brass', nx[1], 'boltTip'),
        gpart('steel', sp.map((q) => q[0]).concat(fin)), gpart('brass', sp.map((q) => q[1]).concat(noz)), gpart('metal', hol),
        gpart('metal', [-0.066, -0.108].map((f) => side([[f + 0.005, 0.069], [f + 0.005, -0.004], [f - 0.005, -0.004], [f - 0.005, 0.069]], 0.034, 0.002, null, -0.043, 1))),
        gpart('metal', [side(box(0.047, 0.047, -0.012, -0.176), 0.0445, 0.0036, holes, 0, 1)], 'mag'),
        gpart('poly', [side([[F + 0.0615, -0.172], [F + 0.063, -0.1815], [F - 0.041, -0.1865], [F - 0.0415, -0.1765]], 0.0482, 0.0022)], 'onmag'),
        gpart('steel', rk, 'magTip'), gpart('brass', rn, 'magTip'),
        gpart('metal', [tg('fs', rb(0.018, 0.02, 0.022, 0.002, 0, 0.071, 0.385)), rb(0.024, 0.0075, 0.02, 0.002, 0, 0.075, -0.092)]),
        gpart('metal', tgs('fs', sPost(0.08, 0.1055, 0.385, 0.0034, 0.0125, 0.005)).concat([sRing(0.0125, 0.0017, 0.1055, -0.092), rb(0.006, 0.0165, 0.005, 0.0012, 0, 0.0855, -0.092)]), 'irons'),
      ], aim: 0.1055 };
    };
    // its round: a hand's length of steel, a blunt nose of brass, four short fins that spring out behind, the nozzle between them
    SHOT.minirocket = () => {
      const fins = [0, 1, 2, 3].map((i) => { const g = new THREE.BoxGeometry(0.0024, 0.03, 0.044); g.translate(0, 0.034, 0.088); g.rotateZ(i * HX); return g; });
      return [{ g: Geo.merge([lathe([[0.0005, -0.1], [0.013, -0.1], [0.019, -0.118], [0.022, -0.112], [0.022, 0.062]], 14)].concat(fins)), m: 'iron' },
        { g: lathe([[0.022, 0.062], [0.0235, 0.064], [0.0235, 0.074], [0.021, 0.08], [0.018, 0.1], [0.01, 0.116], [0.0005, 0.121]], 14), m: 'brass' }];
    };
  }

  // ---- what of its rockets is to be seen: 2 one in the mouth, one in the window behind it and those of its magazine; 1 those of the magazine
  // (a fresh one, pushed home, none let into the tube yet); 0 none. After its last round it is empty to look at until the magazine is changed
  CB.seen = (w) => { if (!w || w.mag > 0) return 2; const k = w.reloading ? 1 - w.reloadT / w.reloadDur : 0; return k > 0.84 ? 2 : k > 0.42 ? 1 : 0; };
  CB.show = (M, n) => { if (M.tips) for (const o of M.tips) o.visible = n > 1; if (M.rnds) for (const o of M.rnds) o.visible = n > 0; };

  // ---- 八艘 (y_hasso): a round that has struck a foe goes on, as another round, to the nearest foe within r of where it burst that none
  // of the same shot has struck and that stands in sight of there; n times at the most, at k of the first one's damage each time.
  // fired: what the first was fired with; rc: the hop this one is ({ n, ex: whom they have struck, fired }), none: the shot itself
  CB.hopFrom = function (at, r, ex) {
    let best = null, bd = 1e9;
    for (const e of G.enemies.inRadius(at, r)) {
      if (!e.alive || e.ally || ex.has(e)) continue;
      const c = e.centerPos(), d = c.distanceTo(at); if (d < bd && G.world.los(at, c)) { bd = d; best = e; }
    }
    return best;
  };
  CB.hop = function (w, s, rc, fired) {
    const T = w.def.tp, n = rc ? rc.n : 0; if (n >= T.n) return null;
    return (p) => {
      if (!p.struck || G.player.dead) return;
      const ex = new Set(rc ? rc.ex : []); ex.add(p.struck);
      const t = CB.hopFrom(p.pos, T.r, ex); if (!t) return;
      const d = t.centerPos().sub(p.pos).normalize(), from = p.pos.clone().addScaledVector(d, 0.2);
      if (G.MythicStage) G.MythicStage.proc('hop', from, d);
      G.weapons.fireProjectile(w, rc ? s : Object.assign({}, s, { dmg: s.dmg * T.k }), from, from, d, { n: n + 1, ex, fired, to: t });
    };
  };
})();
