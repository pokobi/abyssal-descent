// The words and pictures that hang in the world - a shop's boards, what stands over its stands and its price, the gates' signs (their
// textures say userData.sign: textures.js, props.js, areas.js; 2: a companion's name, the hall's own boards) - kept from under the words of the screen. A computer's only.
// - a whole screen is up (html.nu-up, the bag's html.inv-up): none of them is drawn. They are taken off the layer the camera sees and not
//   made invisible: the game shows and hides them itself
// - the card of what is looked at is up (nuitag.js): its own picture and price go (the card has them), those behind the card go faint,
//   and with each the others over the same stand
// - in a shop, what comes under the aim at the upper left or the coins at the upper right goes faint too
(function () {
  const G = window.G, root = document.documentElement.classList, phone = () => root.contains('m');
  const S = (G.Signs = {}), isSign = (o) => (o.isSprite || o.isMesh) && !!o.material && !!o.material.map && !!(o.material.map.userData || 0).sign;

  // ---------------- a whole screen ----------------
  let up = false, off = [], again = 0;
  const hide = () => { if (G.scene) G.scene.traverse((o) => { if (isSign(o) && o.layers.mask & 1) { o.layers.disable(0); off.push(o); } }); };
  const mark = () => {
    const now = !phone() && (root.contains('nu-up') || root.contains('inv-up')); if (now === up) return;
    up = now; clearInterval(again);
    if (up) { hide(); again = setInterval(hide, 700); return; } // (and those hung meanwhile: the gates open under a screen, an area is built)
    for (const o of off) o.layers.enable(0);
    off = [];
  };
  new MutationObserver(mark).observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });

  // ---------------- the card of what is looked at ----------------
  // (faint: material -> { base: as the game has it, set: as written here, k, want, n: how often the game wrote over it }; hard: signs taken
  // off the camera's layer instead - one drawing shared with signs that stay, or one whose strength the game writes every frame)
  const FAINT = 0.1, UP = 60, SIDE = 40, faint = new Map(), hard = new Set();
  let list = [], listed = 0, looked = 0, last = 0, run = 0, v = null, f = null, own = null, tops = [];
  const len = (e, i) => Math.hypot(e[i], e[i + 1], e[i + 2]);
  // does it stand behind the card r (a little above it and beside it counts too)?
  const behind = (o, r, up2, side) => {
    const cam = G.camera, m = o.matrixWorld.elements, g = o.isMesh && o.geometry.parameters;
    v.set(m[12], m[13], m[14]).applyMatrix4(cam.matrixWorldInverse); const far = -v.z; if (far < 0.1) return false;
    const px = innerHeight / 2 * cam.projectionMatrix.elements[5] / far; v.applyMatrix4(cam.projectionMatrix);
    const x = (v.x + 1) / 2 * innerWidth, y = (1 - v.y) / 2 * innerHeight, w = len(m, 0) * ((g && g.width) || 1) * px * 0.4, h = len(m, 4) * ((g && g.height) || 1) * px * 0.4;
    return x + w > r.left && x - w < r.right + side && y + h > r.top - up2 && y - h < r.bottom;
  };
  // the stand looked at, where the card does not say (a workshop's stand, a chest): the nearest one with a picture over it
  const near = (of, W) => {
    const c = G.camera; c.getWorldDirection(f); const l = Math.hypot(f.x, f.z) || 1, x = c.position.x + f.x / l * 1.6, z = c.position.z + f.z / l * 1.6; let b = null, d = 1.4;
    for (const o of list) { const g = of(o); if (!o.isSprite || g === o || !o.visible || o.material.map.userData.sign !== 1) continue; const m = o.matrixWorld.elements, q = Math.hypot(m[12] - x, m[14] - z); if (q < d) { d = q; b = g; } }
    return b;
  };
  const back = (o) => { hard.delete(o); if (up) off.push(o); else o.layers.enable(0); };
  const look = (p) => {
    const t = performance.now(), W = G.world && G.world.group;
    if (t - listed > 800) {
      listed = t; list = []; G.scene.traverse((o) => { if (isSign(o)) list.push(o); });
      tops = ['area-title', 'objective', 'coins'].map((id) => document.getElementById(id)).filter(Boolean).map((e) => e.getBoundingClientRect()).filter((r) => r.width > 0 && r.height > 0);
    }
    const r = p && p.getBoundingClientRect(), u = innerHeight / 1080, of = (o) => (o.parent && o.parent !== W && o.parent !== G.scene ? o.parent : o), hit = new Set(), mine = p ? own || near(of, W) : null;
    for (const o of list) if (o.visible && !hit.has(of(o)) && ((r && behind(o, r, UP * u, SIDE * u)) || tops.some((q) => behind(o, q, 4 * u, 4 * u)))) hit.add(of(o));
    if (mine) hit.add(mine);
    const on = new Map(), stay = new Set(), gone = new Set();
    for (const o of list) if (hit.has(of(o))) on.set(o.material, of(o) === mine ? 0 : FAINT); else if (o.visible) stay.add(o.material);
    for (const o of list) if (hit.has(of(o)) && (stay.has(o.material) || (faint.has(o.material) && faint.get(o.material).n > 3))) gone.add(o);
    for (const o of gone) { if (!hard.has(o) && o.layers.mask & 1) { o.layers.disable(0); hard.add(o); } if (stay.has(o.material)) on.delete(o.material); }
    for (const o of [...hard]) if (!gone.has(o)) back(o);
    for (const m of on.keys()) if (!faint.has(m)) faint.set(m, { base: m.opacity, set: m.opacity, k: 1, want: 1, n: 0 });
    for (const [m, e] of faint) e.want = on.has(m) ? on.get(m) : 1;
  };
  const tick = (now) => {
    const e0 = G.ui && G.ui.el && G.ui.el.interact, live = !up && !phone() && !!G.world, p = live && e0 && e0.classList.contains('nt') && !e0.classList.contains('hidden') ? e0 : null, on = !!p || (live && shops());
    if (!on && !faint.size && !hard.size) { run = 0; list = []; listed = 0; own = null; return; }
    run = requestAnimationFrame(tick); const dt = Math.min(0.1, (now - last) / 1000 || 0); last = now;
    if (!on) { for (const e of faint.values()) e.want = 1; for (const o of [...hard]) back(o); } else if (now - looked > 80) { looked = now; look(p); }
    for (const [m, e] of faint) {
      if (m.opacity !== e.set) { e.base = m.opacity; e.n++; } // (the game has written it since)
      e.k += (e.want - e.k) * Math.min(1, dt * 16);
      if (e.want === 1 && e.k > 0.98) { m.opacity = e.base; faint.delete(m); } else m.opacity = e.set = e.base * e.k;
    }
  };
  const shops = () => { const g = G.game; return !!g && !!g.shop && g.state === 'playing'; };
  // of: the stand of the ware the card is about (none: found by where one looks)
  S.watch = (of) => { own = of || null; looked = 0; if (run || phone() || !G.camera) return; v = v || new THREE.Vector3(); f = f || new THREE.Vector3(); last = performance.now(); run = requestAnimationFrame(tick); };
  setInterval(() => { if (!run && !up && shops()) S.watch(null); }, 500);
})();
