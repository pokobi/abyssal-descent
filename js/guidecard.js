'use strict';
// What the guide draws in the world and over the screen, but for the words and the keys (js/tutprompt.js); guide.js says when.
//  - The spotlight (#guide-iris): while time stands still, all is dimmed but the one thing taught, a round hole closing in on it with a thin
//    ring round its edge. A piece of the screen (a box) or a thing in the world (a point and a radius, put on the screen).
//  - Where to go (GC.mark): a thin line of light on the floor from before your feet to the place, a slow glow running along it, the place
//    itself a little brighter, and its name with the distance over it (an arrow at the screen's edge while it is out of view). All of it
//    thins out as you come near and is gone at the place: nothing stands in front of what you came to see.
//  - The drawings of a phone's buttons and of the mouse, small, for a line of text (GC.btn, GC.mouse, GC.k).
// Its look on the screen: css/nui_prompt.css.
(function () {
  const GC = (G.GuideCard = {});
  const CFG = (GC.CFG = {
    iris: { pad: 12, padPhone: 6, dim: 0.74, close: 0.42, minR: 34 },
    // the way: from how far off it begins to thin, and where it is gone (m); how strong; how often it is laid anew (ms)
    way: { from: 6, to: 2.5, name: [9, 13], k: 0.78, half: 0.26, start: 1.3, every: 110 },
    // the light on the place itself (w.addLight's own kind), and what is left of it at the place
    glow: { intensity: 5.5, range: 6.5, near: 0.45, up: 2.1 },
  });
  const U = G.U;
  const phone = () => document.documentElement.classList.contains('m');

  // ---------------- the elements: made once ----------------
  let iris = null, hole = null, ring = null, mk = null, mkA = null, mkT = null, mkD = null;
  GC.els = function () {
    if (iris) return iris;
    const hud = document.getElementById('hud') || document.body, scr = document.getElementById('screens');
    iris = document.createElement('div'); iris.id = 'guide-iris'; iris.innerHTML = '<i class="gi-hole"></i><i class="gi-ring"></i>';
    hole = iris.children[0]; ring = iris.children[1]; scr.after(iris); // (over the screens too: the class screen's own parts are lit)
    mk = document.createElement('div'); mk.id = 'guide-mk'; mk.className = 'tu'; mk.innerHTML = '<s></s><u></u><b></b><em></em>';
    mkA = mk.children[0]; mkT = mk.children[2]; mkD = mk.children[3]; hud.appendChild(mk);
    iris.style.setProperty('--gi-dim', CFG.iris.dim); iris.style.setProperty('--gi-close', CFG.iris.close + 's');
    // while time stands still, a press anywhere goes on
    iris.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); if (GC.onNext) GC.onNext('tap'); });
    return iris;
  };

  // ---------------- drawings for a line of text ----------------
  GC.k = (s) => `<kbd>${U.esc(String(s))}</kbd>`;
  // a phone's button for an action, drawn as it is on the screen (its line drawing or its tile's icon); a key as a keycap where there is none
  const RB = { fire: 'fire', ads: 'ads', jump: 'jump', crouch: 'crouch', pile: 'crouch', reload: 'reload', interact: 'use', status: 'bag', inventory: 'bag', pause: 'pause', ping: 'ping', off: 'off' };
  const tileOf = (a) => { const u = G.ui || {}; return { flask: u.flEl, item1: u.itEls && u.itEls[0] }[a] || null; };
  // (a skill: its picture with a mark on the side its button is flicked to; the throwable, the grapple, the weapon in hand: their pictures)
  const picOf = (a) => {
    const P = G.player || {}, m = /^skill(\d)$/.exec(a), it = (id) => { const d = id && G.ITEM_BY_ID[id]; return d ? d.icon : ''; };
    if (m) { const s = P.skills && P.skills[+m[1] - 1]; return s ? [s.def.icon, ['up', 'left', 'down', 'right', ''][+m[1] - 1]] : null; }
    return a === 'grenade' ? [it(P.grenadeSel) || '💣', ''] : a === 'grapple' ? ['⚓', ''] : null;
  };
  GC.btn = function (a) {
    if (RB[a]) { const e = document.querySelector(`#m-btns .mb[data-id="${RB[a]}"] .mi`); if (e) return `<span class="gd-bt${a === 'fire' ? ' fire' : ''}">${e.innerHTML}</span>`; }
    // (the weapon in hand: as its plate on the screen shows it)
    if (/^(gun|w\d)$/.test(a)) { const e = document.querySelector('#m-gun .g'); return `<span class="gd-bt tile"><i class="gd-pc" style="${e ? U.esc(e.getAttribute('style') || '') : ''}">${e ? e.innerHTML : ''}</i></span>`; }
    const pc = picOf(a);
    if (pc) { const ky = G.Icons && G.Icons.keyOf(String(pc[0]).replace(/\uFE0F/g, '')), d = ky ? G.Icons.flat(ky) : ''; return `<span class="gd-bt${pc[1] ? ' w-' + pc[1] : ''}${a === 'skill1' ? ' ult' : ''}"><i class="gd-pc"${d ? ` style="background-image:url(&quot;${U.esc(d)}&quot;)"` : ''}>${d ? '' : G.Icons ? G.Icons.of(pc[0]) : pc[0]}</i></span>`; }
    const t = tileOf(a);
    if (t) {
      // (the flask's tile draws its bottle; the others carry an icon)
      const gl = a === 'flask' && t.querySelector('.fl-glass'), ic = t.querySelector('.ic');
      const inner = gl ? gl.innerHTML : ic ? ic.innerHTML : '';
      if (gl || (ic && (ic.children.length || !/^\s*·?\s*$/.test(ic.textContent)))) return `<span class="gd-bt tile${a === 'skill1' ? ' ult' : ''}">${inner}</span>`;
    }
    return GC.k(G.K(a));
  };
  // the mouse: l / r its button lit, w its wheel
  GC.mouse = (b) => `<span class="gd-ms"><svg viewBox="0 0 14 22"><rect x="1" y="1" width="12" height="20" rx="6"/><path d="M7 1v8M1 9h12"/>${b === 'l' ? '<path class="on" d="M7 1.6A5.4 5.4 0 0 0 1.6 7v1.4H7z"/>' : b === 'r' ? '<path class="on" d="M7 1.6A5.4 5.4 0 0 1 12.4 7v1.4H7z"/>' : b === 'w' ? '<rect class="on" x="6" y="3.4" width="2" height="4" rx="1"/>' : ''}</svg></span>`;

  // ---------------- the spotlight ----------------
  // t: { el: an element or a list of them (their boxes as one), or rect: { l, t, r, b }, or world: { p: Vector3, r: metres }, also: elements }
  let irisOn = false, holeBox = null;
  const v3 = new THREE.Vector3(), v3b = new THREE.Vector3(), RT = new THREE.Vector3();
  const boxOf = (t) => {
    if (!t) return null;
    if (t.rect) return t.rect;
    // (a thing in the world and pieces of the HUD over it as one box - a foe and its bar)
    if (t.world && t.also) {
      const a = boxOf({ world: t.world }), b = boxOf({ el: t.also });
      if (!a || a.off) return a; if (!b) return a;
      return { l: Math.min(a.l, b.l), t: Math.min(a.t, b.t), r: Math.max(a.r, b.r), b: Math.max(a.b, b.b) };
    }
    if (t.el) {
      let u = null;
      for (const e of [].concat(t.el)) { if (!e || !e.isConnected) continue; const r = e.getBoundingClientRect(); if (r.width < 2 || r.height < 2) continue; u = u ? { l: Math.min(u.l, r.left), t: Math.min(u.t, r.top), r: Math.max(u.r, r.right), b: Math.max(u.b, r.bottom) } : { l: r.left, t: r.top, r: r.right, b: r.bottom }; }
      return u;
    }
    if (t.world && G.camera) {
      const cam = G.camera, W = innerWidth, H = innerHeight;
      v3.copy(t.world.p).project(cam); if (v3.z > 1) return { off: true };
      const x = (v3.x * 0.5 + 0.5) * W, y = (-v3.y * 0.5 + 0.5) * H;
      // (its radius on the screen: a point r metres to the side of it, put on the screen too)
      v3b.copy(t.world.p).addScaledVector(RT.set(1, 0, 0).applyQuaternion(cam.quaternion), t.world.r || 1).project(cam);
      const rp = Math.max(CFG.iris.minR, Math.abs((v3b.x * 0.5 + 0.5) * W - x));
      if (x < -rp || x > W + rp || y < -rp || y > H + rp) return { off: true, x, y };
      return { l: x - rp, t: y - rp, r: x + rp, b: y + rp, round: true };
    }
    return null;
  };
  // put on: the hole closes in from all of the screen to the target; null: taken away
  let shutT = 0;
  GC.spotlight = function (t) {
    GC.els(); clearTimeout(shutT);
    if (!t) { irisOn = false; holeBox = null; iris.classList.remove('on', 'shut'); return null; }
    const b = boxOf(t), W = innerWidth, H = innerHeight;
    if (!b || b.off) {
      // (nothing to show on the screen: all of it dimmed, the words alone)
      iris.classList.add('on'); iris.classList.remove('shut');
      Object.assign(hole.style, { left: W / 2 + 'px', top: H / 2 + 'px', width: '0px', height: '0px' });
      holeBox = null; irisOn = true; return b;
    }
    const pad = phone() ? CFG.iris.padPhone : CFG.iris.pad;
    let l = b.l - pad, tp = b.t - pad, w = b.r - b.l + pad * 2, h = b.b - b.t + pad * 2;
    // (a thing in the world gets a circle round it; a part of a screen its own box, squared as the screens are)
    const round = b.round || (Math.max(w, h) / Math.min(w, h) < 1.3 && Math.max(w, h) < H * 0.3);
    if (round && !b.round) { const d = Math.hypot(w, h); l -= (d - w) / 2; tp -= (d - h) / 2; w = h = d; }
    const rad = round ? '50%' : '0px';
    holeBox = { l, t: tp, r: l + w, b: tp + h };
    // (the closing: from a hole wider than the screen to the target)
    if (!irisOn) {
      const D = Math.hypot(W, H) * 2.2, cx = l + w / 2, cy = tp + h / 2;
      iris.classList.add('fast', 'on'); iris.classList.remove('shut');
      Object.assign(hole.style, { left: cx - D / 2 + 'px', top: cy - D / 2 + 'px', width: D + 'px', height: D + 'px', borderRadius: rad });
      void hole.offsetWidth; iris.classList.remove('fast');
      shutT = setTimeout(() => { if (irisOn) iris.classList.add('shut'); }, CFG.iris.close * 1000);
    } else iris.classList.add('shut');
    const box = { left: l + 'px', top: tp + 'px', width: w + 'px', height: h + 'px', borderRadius: rad };
    Object.assign(hole.style, box); Object.assign(ring.style, box);
    irisOn = true; return b;
  };
  GC.irisOn = () => irisOn;
  GC.holeBox = () => holeBox;

  // ---------------- where to go: the line on the floor ----------------
  // (one ribbon of N points, laid anew as you move; made once a world is there and kept, drawn unseen at once so that its look is ready)
  const N = 60; let way = null, inW = null, lamp = null, lampW = null;
  const WAY = {
    vertexShader: 'attribute vec2 q; varying vec2 v; void main(){ v = q; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `uniform float t, k, len; uniform vec3 col; varying vec2 v;
      void main(){ float s = abs(v.y), d = v.x, left = len - d;
        float core = exp(-s * s * 90.), glow = exp(-s * s * 7.) * .22 * (1. - s);
        float ends = smoothstep(0., 2.2, d) * smoothstep(0., 1.1, left) * (1. - .3 * smoothstep(8., 30., d));
        float run = pow(.5 + .5 * cos(6.2832 * (left / 9. + t * .42)), 9.);
        float a = (core * (.42 + .9 * run) + glow * (.6 + 1.1 * run)) * ends * k;
        gl_FragColor = vec4(col * a, 1.); }`,
  };
  function ribbon(w) {
    if (!way) {
      const g = new THREE.BufferGeometry(), ix = [];
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 6), 3).setUsage(THREE.DynamicDrawUsage));
      g.setAttribute('q', new THREE.BufferAttribute(new Float32Array(N * 4), 2).setUsage(THREE.DynamicDrawUsage));
      for (let i = 0; i < N - 1; i++) { const a = i * 2; ix.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); }
      g.setIndex(ix); g.userData.shared = true; // (kept from world to world: a world let go leaves it be - world.js dispose)
      const m = new THREE.ShaderMaterial(Object.assign({ uniforms: { t: { value: 0 }, k: { value: 0 }, len: { value: 1 }, col: { value: new THREE.Color(0xe9b45c) } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false }, WAY));
      way = new THREE.Mesh(g, m); way.frustumCulled = false; way.renderOrder = 2;
    }
    if (inW !== w) { if (way.parent) way.parent.remove(way); w.group.add(way); inW = w; way.visible = true; way.material.uniforms.k.value = 0; }
    return way;
  }
  // from a to b, bent round what stands on the straight line (keep: [{ x, z, r }]), its corners rounded
  function bend(a, b, keep) {
    let p = [a, b];
    for (let n = 0; n < 6; n++) {
      let at = -1, q = null;
      for (let i = 0; i < p.length - 1 && !q; i++) {
        const A = p[i], B = p[i + 1], dx = B.x - A.x, dz = B.z - A.z, l2 = dx * dx + dz * dz; if (l2 < 0.5) continue;
        for (const o of keep) {
          const k = ((o.x - A.x) * dx + (o.z - A.z) * dz) / l2; if (k <= 0.02 || k >= 0.98) continue;
          let ex = A.x + dx * k - o.x, ez = A.z + dz * k - o.z, e = Math.hypot(ex, ez); if (e >= o.r - 0.05) continue;
          if (e < 0.01) { ex = -dz; ez = dx; e = Math.hypot(ex, ez); }
          at = i; q = { x: o.x + ex / e * (o.r + 0.1), z: o.z + ez / e * (o.r + 0.1) }; break;
        }
      }
      if (!q) break; p.splice(at + 1, 0, q);
    }
    for (let n = 0; n < 3 && p.length > 2; n++) { const o = [p[0]]; for (let i = 0; i < p.length - 1; i++) { const A = p[i], B = p[i + 1]; if (i) o.push({ x: A.x * 0.75 + B.x * 0.25, z: A.z * 0.75 + B.z * 0.25 }); if (i < p.length - 2) o.push({ x: A.x * 0.25 + B.x * 0.75, z: A.z * 0.25 + B.z * 0.75 }); } o.push(p[p.length - 1]); p = o; }
    return p;
  }
  function lay(w, from, at) {
    const p = bend({ x: from.x, z: from.z }, { x: at.x, z: at.z }, at.keep || []), L = [0]; for (let i = 1; i < p.length; i++) L.push(L[i - 1] + Math.hypot(p[i].x - p[i - 1].x, p[i].z - p[i - 1].z));
    const len = L[L.length - 1], pos = way.geometry.attributes.position, q = way.geometry.attributes.q, s0 = Math.min(CFG.way.start, len * 0.3), h = CFG.way.half; let j = 1, y = from.y;
    for (let i = 0; i < N; i++) {
      // (closer together near your feet, where the bends of the line are seen)
      const f = i / (N - 1), d = s0 + (len - s0) * (0.55 * f + 0.45 * f * f); while (j < L.length - 1 && L[j] < d) j++;
      const A = p[j - 1], B = p[j], g = Math.max(1e-4, L[j] - L[j - 1]), k = U.clamp((d - L[j - 1]) / g, 0, 1), x = A.x + (B.x - A.x) * k, z = A.z + (B.z - A.z) * k, nx = -(B.z - A.z) / g, nz = (B.x - A.x) / g;
      const fy = w.floorBelow ? w.floorBelow(x, y + 1.3, z) : y; if (fy > -50) y = fy;
      pos.setXYZ(i * 2, x + nx * h, y + 0.035, z + nz * h); pos.setXYZ(i * 2 + 1, x - nx * h, y + 0.035, z - nz * h);
      q.setXY(i * 2, d - s0, 1); q.setXY(i * 2 + 1, d - s0, -1);
    }
    pos.needsUpdate = q.needsUpdate = true; way.material.uniforms.len.value = len - s0;
  }
  // the light on the place (one of the world's own lights, dark until it is asked for)
  function glow(w, at, k) {
    if (lampW !== w) { lampW = w; lamp = null; }
    if (!lamp) { if (!at || !w.addLight || !w.lightSources) return; w.addLight(at.sx, at.y + CFG.glow.up, at.sz, { flame: 0, emit: false, steady: true, color: '#ffce8a', intensity: 0, range: CFG.glow.range, prio: 1.4 }); lamp = w.lightSources[w.lightSources.length - 1]; }
    if (at) lamp.pos.set((at.x + at.sx) / 2, at.y + CFG.glow.up, (at.z + at.sz) / 2);
    lamp.intensity = CFG.glow.intensity * k;
  }

  // ---------------- where to go: the name over it ----------------
  // at: { x, y, z (where you stand to use it, on the floor), sx, sz (the thing itself), h (the name's height), name, keep } or null
  const sm = (a, b, x) => { x = U.clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
  let laid = 0, lx = 0, lz = 0, lat = '';
  const put = (el, k, v) => { if (el['_' + k] !== v) { el['_' + k] = v; if (k === 'o') el.style.opacity = v; else if (k === 'tr') el.style.transform = v; else el.textContent = v; } };
  GC.mark = function (at, t) {
    GC.els(); const w = G.world, cam = G.camera, P = G.player;
    if (!at || !w || !w.group || !cam || !P) { mk.classList.remove('on'); if (w && w.group) { ribbon(w).material.uniforms.k.value = 0; if (lamp && lampW === w && lamp.intensity) lamp.intensity = 0; } lat = ''; return; }
    const d = Math.hypot(P.pos.x - at.x, P.pos.z - at.z), C = CFG.way, k = sm(C.to, C.from, d), now = performance.now(), key = at.x.toFixed(1) + ',' + at.z.toFixed(1);
    const m = ribbon(w).material.uniforms; m.t.value = t; m.k.value += (C.k * k - m.k.value) * 0.12;
    if (key !== lat || (now - laid > C.every && Math.hypot(P.pos.x - lx, P.pos.z - lz) > 0.06)) { lat = key; laid = now; lx = P.pos.x; lz = P.pos.z; if (d > 0.5) lay(w, P.pos, at); }
    glow(w, at, CFG.glow.near + (1 - CFG.glow.near) * k);
    const W = innerWidth, H = innerHeight; v3.set(at.sx, at.y + at.h, at.sz).project(cam);
    let x = (v3.x * 0.5 + 0.5) * W, y = (-v3.y * 0.5 + 0.5) * H, off = v3.z > 1 || x < 60 || x > W - 60 || y < H * 0.09 || y > H * 0.86, ang = 0;
    if (off) {
      // (out of view: at the edge along the way to it, an arrow turned toward it - the angle as the foes' edge marks reckon it, enemies.js)
      ang = Math.atan2(at.sx - P.pos.x, -(at.sz - P.pos.z)) + P.yaw;
      const sx = Math.sin(ang), sy = -Math.cos(ang), kk = Math.min((W / 2 - 90) / Math.max(0.001, Math.abs(sx)), H * 0.32 / Math.max(0.001, Math.abs(sy)));
      x = W / 2 + sx * kk; y = H / 2 + sy * kk;
    }
    if (G.ui.markClamp) { const c = G.ui.markClamp(x, y, 60, 30, mk); x = c[0]; y = c[1]; off = off || c[2]; }
    const kn = off ? Math.min(1, k * 3) : sm(C.name[0], C.name[1], d); // (in view and near: the light alone says where)
    mk.classList.toggle('on', kn > 0.02); mk.classList.toggle('off', off);
    put(mk, 'o', kn.toFixed(2)); put(mk, 'tr', `translate(${Math.round(x)}px,${Math.round(y)}px)`);
    put(mkA, 'tr', off ? `rotate(${ang.toFixed(2)}rad)` : ''); put(mkT, 't', off ? at.name || '' : ''); put(mkD, 't', Math.round(d) + 'm');
  };
  // (game.js calls it at the head of each frame)
  GC.pre = function () {};
  GC.markOn = () => !!(mk && mk.classList.contains('on'));

  // made at once (no frame waits on them the first time they are wanted)
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', GC.els); else GC.els();
})();
