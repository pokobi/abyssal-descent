'use strict';
// Where your own machines stand (技師): over each its picture and how far it is, at the screen's edge when it is out of view; behind a wall
// its shape shines through, faintly. Near and in plain sight nothing is shown, and round the crosshair the mark gives way.
//   EN.marks()          each frame, from EN.hud
(function () {
  const EN = G.Engineer, U = G.U; if (!EN) return;
  const CFG = (EN.MARK = { near: 7, far: 60, aim: 0.09, top: { gun: 1.9, fence: 1.5, supply: 1.7, jump: 0.9, wall: 1.9, magnet: 2.0 }, col: 0xffc48a, glow: 0.2 });
  let host = null; const v = new THREE.Vector3(), c = new THREE.Vector3();
  const sty = (e, k, x) => { const s = e._s || (e._s = {}); if (s[k] !== x) { s[k] = x; e.style[k] = x; } };
  // its shape through what stands before it: its own meshes again, drawn only where something is nearer
  let skin = null;
  const mat = () => skin || (skin = new THREE.MeshBasicMaterial({ color: CFG.col, transparent: true, opacity: CFG.glow, depthFunc: THREE.GreaterDepth, depthWrite: false, fog: false }));
  function shape(m) {
    const o = m.fx; if (!o || !o.in || o._thru) return o && o._thru; const L = (o._thru = []);
    const src = []; o.in.traverse((q) => { if (q.isMesh && !q.isSkinnedMesh && !q.isInstancedMesh && q.visible && q.material && !q.material.transparent) src.push(q); });
    for (const q of src) { const g = new THREE.Mesh(q.geometry, mat()); g.renderOrder = 9; g.visible = false; g.castShadow = g.receiveShadow = false; g.raycast = () => {}; g._thru = true; q.add(g); L.push(g); }
    return L;
  }
  EN.marks = function (dt) {
    const gm = G.game, P = G.player, cam = G.camera, L = EN.is() && gm.state === 'playing' && !P.dead ? EN.list.filter((m) => m.own && m.world === G.world && !m.gone) : [];
    if (!host) { if (!L.length || !G.ui.el.hud) return; host = document.createElement('div'); host.id = 'eng-marks'; G.ui.el.hud.appendChild(host); }
    while (host.children.length > L.length) host.lastChild.remove();
    const W = innerWidth, H = innerHeight;
    L.forEach((m, i) => {
      let el = host.children[i]; if (!el) { el = document.createElement('div'); el.className = 'em'; el.innerHTML = '<span></span><b></b>'; host.appendChild(el); }
      const y = m.pos.y + (CFG.top[m.k] || 1.7), d = Math.hypot(P.pos.x - m.pos.x, P.pos.y - m.pos.y, P.pos.z - m.pos.z);
      m._seeT = (m._seeT || 0) - dt; if (m._seeT <= 0) { m._seeT = 0.25; c.set(m.pos.x, y - 0.5, m.pos.z); m._hid = !G.world.los(cam.position, c); const S = shape(m); if (S) for (const g of S) g.visible = m._hid; }
      v.set(m.pos.x, y, m.pos.z).project(cam); const back = v.z > 1; let x = (v.x * 0.5 + 0.5) * W, yy = (-v.y * 0.5 + 0.5) * H; if (back) { x = W - x; yy = H - 80; }
      const out = back || x < 30 || x > W - 30 || yy < 60 || yy > H - 60;
      if (!out && !m._hid && d < CFG.near) { sty(el, 'display', 'none'); return; }
      const mid = !out && Math.hypot(x - W / 2, yy - H / 2) < H * CFG.aim;
      { const q = G.ui.markClamp ? G.ui.markClamp(x, yy, 22, 20, null, el) : [U.clamp(x, 40, W - 40), U.clamp(yy, 70, H - 70)]; sty(el, 'display', ''); sty(el, 'transform', `translate(${Math.round(q[0])}px, ${Math.round(q[1])}px)`); }
      sty(el, 'opacity', mid ? '.25' : out ? '.6' : '.85');
      const ic = (EN.BY[m.k] || {}).icon; if (el._ic !== ic) { el._ic = ic; el.firstChild.innerHTML = (G.BagCard && G.BagCard.icon(ic, 'm')) || ic; }
      const t = Math.round(d) + 'm'; if (el._t !== t) { el._t = t; el.lastChild.textContent = t; }
      const bad = m.hp / m.max < 0.35; if (el._bad !== bad) { el._bad = bad; el.classList.toggle('bad', bad); }
    });
  };
  const h0 = EN.hud; EN.hud = function (dt) { h0.apply(this, arguments); EN.marks(dt); };
})();
