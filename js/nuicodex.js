'use strict';
// The PC's codex, made of the shared parts (nui.js, css/nui.css; what is only its own: css/nui_codex.css): every kind of thing in one
// index at the left, its things a page at a time in the middle (no scrolling: the wheel turns the pages), the one chosen at the right,
// standing on its line. What is listed, in what order and with what numbers is js/codex.js's (CX.parts); a phone draws that file's own.
// The tab, the search and the order are kept there too, so both ways in (the hall's lectern, the pause menu) open where it was left.
(function () {
  const N = G.NUI, P0 = G.codex && G.codex.parts; if (!N || !N.on || !P0) return;
  const X = (G.NuCodex = {});
  const U = G.U, esc = N.esc, UI = G.ui, NP = G.NuPick || {}, V3 = (x, y, z) => new THREE.Vector3(x || 0, y || 0, z || 0);
  const TAB = (id) => P0.TABS.find((t) => t[0] === id), bossy = (t) => t === 'boss' || t === 'hunt', body = (t) => t === 'enemy' || bossy(t), arm = (t) => (t === 'weapon' ? 'gun' : t === 'melee' ? 'melee' : '');
  const tierOf = (r) => (G.RARITY[r] ? G.RARITY[r].tier : 0);
  // how a page of each kind is laid: [columns, rows, the class of its squares]
  const LAY = X.LAY = { tile: [6, 4, 'tile'], gun: [4, 5, 'gun'], face: [5, 4, 'face'], place: [3, 4, 'place'] };
  const layOf = (t) => (arm(t) ? LAY.gun : body(t) ? LAY.face : t === 'stage' ? LAY.place : LAY.tile);
  let scr = null, gen = 0, back = null, page = 0, items = [], sel = null, found = null;
  const at = {}; // (each tab: what was chosen in it)

  // ---------------- the drawings ----------------
  // a boon and a skill are signs (bone, lit from below); a thing is painted in its own colours
  const sign = (t) => t === 'buff' || t === 'skill' || t === 'ult';
  const iconOf = (t, o) => (t === 'buff' && NP.art ? NP.art(o) : String(o.icon).split('\u200d')[0]); // (an emoji made of two: its first)
  // (a piece of armour: as it lies in the bag)
  const armArt = (d) => `<span class="nx-arm">${N.thing(d)}</span>`;
  const nameOf = (t, o) => (t === 'buff' && NP.nameOf ? NP.nameOf(o) : N.bare(o.name));
  const shot = (o, t, w, h, big) => { const B = G.BodyView, u = N.u(), k = arm(t); return k && B && B.ok && B.ok() ? B.gunHTML({ kind: k, id: o.id, rar: o.rarity, view: big ? 'big' : 'side', w: w * u, h: h * u, ax: 0.5, ay: 0.5 }) : ''; };
  // (they are drawn a little each frame, quicker while bodyview.js is told that a page is open; until one is in, its kind's sign stands dim in
  // its place. Looked over until the last page with such pictures is gone)
  let look = 0;
  const seen = () => {
    const l = document.querySelectorAll('#screens canvas.bv-gun'); if (l.length) { for (const c of l) { const on = !!c._bv && c._bv === c.dataset.bv, p = c.parentNode; if (p.classList.contains('nx-in') !== on) p.classList.toggle('nx-in', on); } return; }
    clearInterval(look); look = 0; if (!(G.InvUI && G.InvUI.isOpen())) G.BodyView.run(false);
  };
  const shots = (root) => { const B = G.BodyView; if (!B || !B.fill || !B.ok || !B.ok()) return; B.fill(root); if (!root.querySelector('canvas.bv-gun')) return; B.run(true); seen(); if (!look) look = setInterval(seen, 60); };
  const pic = (o, t, w, h, big) => { const c = shot(o, t, w, h, big); return c ? `${c}<span class="nx-sil">${N.icon(o.icon)}</span>` : N.icon(o.icon); };
  // (a name under a picture folds between its words, never inside one: where katakana meets kanji, and before the second word of a long one)
  const WORDS = 'スコープ|サイト|マガジン|グリップ|ストック|バレル|マズル|ブレーキ|ハイダー|ストップ|チョーク|トリガー|プレート|ブレイカー|キット|バースト|モーション|ナイフ|セイター|ポイント|ゴーレム|ミミック|スケルトン|ハウンド|ドライバー|ピストル|リロード|レーザー|スタビライザー|モーター|スナイパー';
  const FOLD = [new RegExp(`([ァ-ヶー]{2})(?=(?:${WORDS}))`, 'g'), /([ァ-ヶー])(?=(?![化用式型製])[一-龠々])/g, /([一-龠々ぁ-ん])(?=[ァ-ヶ]{2})/g];
  const fold = (s) => FOLD.reduce((a, r) => a.replace(r, '$1<wbr>'), esc(s));
  const painted = (v) => { const I = G.Icons, s = String(v || '').replace(/\uFE0F/g, ''), h = I.svg(I.has(s) ? s : I.keyOf(s)) || ''; return new Set(h.match(/#gxg[0-9a-fA-F]+/g) || []).size > 1; };
  const elOf = (o) => { const L = G.Elem.BY[G.Elem.tagOf(o)]; return L ? `<span class="nu-el"><i class="nu-ei">${N.icon(L.icon)}</i>${L.name}</span>` : ''; };

  // ---------------- the bodies: a small picture of each, made once, one a frame ----------------
  const FACE = new Map(), KEEP = 96, FP = 200; let fview = null, stage = null, fraf = 0; const wait = new Map();
  const faceKey = (t, o) => (bossy(t) ? 'boss:' : 'enemy:') + o.id;
  const faceHTML = (t, o) => `<canvas class="nx-face" data-face="${faceKey(t, o)}" width="${FP}" height="${FP}"></canvas>`;
  function lights(sc) {
    sc.add(new THREE.HemisphereLight(0xcfcac2, 0x54402c, 1.7));
    const add = (c, k, x, y, z) => { const l = new THREE.DirectionalLight(c, k); l.position.set(x, y, z); sc.add(l); };
    add(0xffe6c8, 3.1, 2.4, 3, 3); add(0x9fb2e8, 3.0, -3, 1.8, -2.2); add(0xf0a850, 1.1, 0.4, -2.4, 1.6);
    sc.environment = G.envTex || null;
  }
  // what is drawn of it (hidden parts do not count)
  function boxOf(root) {
    root.updateMatrixWorld(true); const b = new THREE.Box3(), t = new THREE.Box3();
    (function walk(o) { if (!o.visible) return; if (o.isMesh && o.geometry && o.geometry.attributes.position) { if (!o.geometry.boundingBox) o.geometry.computeBoundingBox(); t.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld); if (isFinite(t.min.x) && isFinite(t.max.x)) b.union(t); } for (const c of o.children) walk(c); })(root);
    return b.isEmpty() ? new THREE.Box3(V3(-0.5, -0.5, -0.5), V3(0.5, 0.5, 0.5)) : b;
  }
  // the model of an entry, its middle over the origin and its feet at 0: { g, h, w (its widest turned about), step(t) }
  function modelOf(t, o) {
    let root, m = null;
    if (bossy(t)) { const b = G.bosses.buildModelOnly(o.abyss || o.id, P0.BOSS_REF); if (!b) return null; if (o.abyss) G.BossAbyss.dress(b, o.abyss); root = b.root; }
    else if (t === 'enemy') { m = G.enemies.buildModel(o); root = m.group; if (m.worm) m.J.segs.forEach((sg, i) => sg.position.set(0, 0.8 - i * 0.05, -0.6 * (i + 1))); else if (m.animate) m.animate({ walk: 0.4, mv: 0, atk: 0, wind: 0, flinch: 0, t: 0 }); }
    else root = t === 'melee' ? G.weapons.meleeDisplayModel(o) : G.weapons.displayModel(o);
    const b = boxOf(root), c = b.getCenter(V3()), z = b.getSize(V3()), g = new THREE.Group(); root.position.sub(V3(c.x, b.min.y, c.z)); g.add(root);
    return { g, h: z.y, w: Math.hypot(z.x, z.z), side: Math.max(z.x, z.z), step: m && m.animate && !m.worm ? (s) => m.animate({ walk: s * 6, mv: 1, atk: Math.max(0, Math.sin(s * 1.3)) * 0.6, wind: 0, flinch: 0, t: s }) : null };
  }
  // the lens before it, all of it in the picture and its feet a little over the lower edge
  function frame(cam, m, asp, w, low) {
    const half = Math.tan(cam.fov * Math.PI / 360), h = m.h * (1 + low), d = Math.max(h / (2 * half), w / (2 * half * asp)) * 1.03 + w * 0.22;
    cam.aspect = asp; cam.near = d * 0.02; cam.far = d * 6; cam.position.set(0, m.h * 0.5 + d * 0.13, d); cam.lookAt(0, m.h * (0.5 - low * 0.5), 0); cam.updateProjectionMatrix();
  }
  // the programs of what is newly in a scene, made in the background: a test, true once they are there (or after 8 s: then as they are first
  // drawn). A guardian's are a dozen, and drawn at once the page stood still for seconds
  function making(view, sc, cam, root) {
    const R = G.renderer, end = performance.now() + 8000; let l = [];
    try { G.StatusUI.lend((q) => { q.setRenderTarget(view.rt); q.compile(sc, cam); }); root.traverse((o) => { if (o.isMesh) for (const m of [].concat(o.material)) { const g = m && R.properties.get(m).currentProgram; if (g && g.isReady && !l.includes(g)) l.push(g); } }); } catch (e) { l = []; }
    return () => { l = l.filter((g) => !g.isReady()); return !l.length || performance.now() > end; };
  }
  const putFace = (cv, src) => { const g = cv.getContext('2d'); g.clearRect(0, 0, FP, FP); g.drawImage(src, 0, 0, FP, FP); cv._f = cv.dataset.face; };
  function faces(root) {
    for (const cv of root.querySelectorAll('.nx-face')) {
      const k = cv.dataset.face; if (cv._f === k) continue;
      const c = FACE.get(k); if (c) { FACE.delete(k); FACE.set(k, c); putFace(cv, c); continue; }
      if (cv._f) { cv._f = null; cv.getContext('2d').clearRect(0, 0, FP, FP); } wait.set(k, 1);
    }
    if (wait.size && !fraf) fraf = requestAnimationFrame(nextFace);
  }
  let job = null; // (the one whose programs are being made: { k, m, ready })
  function nextFace() {
    fraf = 0; if (UI.gone(scr, gen)) { wait.clear(); if (job) { stage.s.remove(job.m.g); job = null; } return; }
    if (job) {
      if (!job.ready()) { fraf = requestAnimationFrame(nextFace); return; }
      const { k, m } = job; job = null;
      try {
        const c = document.createElement('canvas'); c.width = c.height = FP; fview.frame([{ ctx: c.getContext('2d'), draw: (R) => R.render(stage.s, stage.c) }], true);
        FACE.set(k, c); while (FACE.size > KEEP) FACE.delete(FACE.keys().next().value); for (const cv of scr.querySelectorAll('.nx-face')) if (cv.dataset.face === k) putFace(cv, c);
      } catch (e) { console.warn('codex face', k, e); } finally { stage.s.remove(m.g); }
      if (wait.size) fraf = requestAnimationFrame(nextFace);
      return;
    }
    const here = (k) => [...scr.querySelectorAll('.nx-face')].filter((c) => c.dataset.face === k);
    for (const k of [...wait.keys()]) {
      wait.delete(k); const cvs = here(k); if (!cvs.length) continue; // (the page was turned before its time came)
      const boss = k.startsWith('boss:'), id = k.slice(k.indexOf(':') + 1), t = boss ? 'boss' : 'enemy', o = boss ? G.BOSS_BY_ID[id] || (G.BossAbyss && G.BossAbyss.entries().find((b) => b.id === id)) : G.ENEMY_BY_ID[id]; if (!o) continue;
      try {
        if (!fview) { fview = G.StatusUI.view(); if (!fview.size(FP, FP)) { fview = null; return; } }
        if (!stage) { stage = { s: new THREE.Scene(), c: new THREE.PerspectiveCamera(24, 1, 0.01, 100) }; lights(stage.s); }
        const m = modelOf(t, o); if (!m) continue; m.g.rotation.y = 0.55; stage.s.add(m.g); frame(stage.c, m, 1, Math.max(m.side * 0.86, m.w * 0.7), 0.02);
        job = { k, m, ready: making(fview, stage.s, stage.c, m.g) };
      } catch (e) { console.warn('codex face', k, e); }
      break;
    }
    if (job || wait.size) fraf = requestAnimationFrame(nextFace);
  }

  // ---------------- the one chosen, turning on its line: held, it is turned by hand ----------------
  let V = null;
  function drop() { if (!V) return; cancelAnimationFrame(V.raf); if (V.view) V.view.dispose(); V = null; }
  function mount(host, t, o) {
    const key = t + ':' + o.id, cv = host.querySelector('canvas'); if (!cv) return;
    const pr = Math.min(1.5, window.devicePixelRatio || 1), w = Math.round(host.clientWidth * pr), h = Math.round(host.clientHeight * pr); if (w < 8 || h < 8) return;
    if (!V) { V = { view: G.StatusUI.view(), sc: new THREE.Scene(), cam: new THREE.PerspectiveCamera(26, 1, 0.01, 100), raf: 0, m: null, key: '' }; lights(V.sc); }
    if (!V.view.size(w, h)) { drop(); host.innerHTML = N.emblem(o.icon, { size: 224, cls: 'nx-emb' }); N.bake(host); return; }
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; } V.cv = cv; V.ctx = cv.getContext('2d');
    if (V.key !== key) {
      if (V.m) V.sc.remove(V.m.g); V.m = null; V.key = key;
      try { V.m = modelOf(t, o); } catch (e) { console.warn('codex model', key, e); }
      if (!V.m) return; V.sc.add(V.m.g); V.yaw = arm(t) ? 1.2 : 0.55; V.t0 = performance.now(); V.free = V.t0 + 1800; V.last = 0; V.ready = null; V.fresh = true; // (its front first; then it turns)
    }
    if (!V.m) return;
    if (arm(t)) frame(V.cam, V.m, w / h, Math.max(V.m.side, V.m.h * 2.1) * 1.06, 0); else frame(V.cam, V.m, w / h, Math.max(V.m.side, V.m.w * 0.86), 0.06);
    if (V.fresh) { V.fresh = false; V.view.drop(); V.ready = making(V.view, V.sc, V.cam, V.m.g); }
    if (!V.ready || V.ready()) { V.ready = null; draw(true); } else V.ctx.clearRect(0, 0, w, h);
    cancelAnimationFrame(V.raf); V.raf = requestAnimationFrame(turn);
    cv.onpointerdown = (e) => { if (e.button) return; e.preventDefault(); cv.setPointerCapture(e.pointerId); V.hold = [e.clientX, V.yaw]; cv.classList.add('hold'); };
    cv.onpointermove = (e) => { if (V && V.hold) V.yaw = V.hold[1] + (e.clientX - V.hold[0]) * 0.011; };
    cv.onpointerup = cv.onpointercancel = () => { if (V) { V.hold = null; V.free = performance.now() + 2500; } cv.classList.remove('hold'); };
  }
  function draw(now) { const m = V.m; m.g.rotation.y = V.yaw; V.view.frame([{ ctx: V.ctx, draw: (R) => R.render(V.sc, V.cam) }], now); }
  function turn(ts) {
    if (!V) return; if (UI.gone(scr, gen) || !V.cv.isConnected) { drop(); return; }
    V.raf = requestAnimationFrame(turn); if (V.ready) { if (!V.ready()) return; V.ready = null; V.t0 = ts; V.free = ts + 1800; V.last = ts; }
    const dt = Math.min(0.05, (ts - (V.last || ts)) / 1000); V.last = ts;
    if (!V.hold && ts > V.free) V.yaw += dt * 0.5; if (V.m.step) V.m.step((ts - V.t0) / 1000); draw();
  }

  // ---------------- the left: every kind, how many of it are met ----------------
  const hits = (t) => { const q = P0.query.toLowerCase(); return q && t[0] !== 'rec' ? t[2]().filter((o) => !P0.secret(t[0], o) && (o.name + (o.desc || '') + (o.cat || '')).toLowerCase().includes(q)).length : -1; };
  const count = () => { found = {}; for (const t of P0.TABS) { const l = t[2](); found[t[0]] = [l.filter((o) => P0.disc(t[0], o)).length, l.length]; } };
  const side = () => P0.GROUPS.map((g) => `<div class="nx-grp" data-g="${g[0]}">${g[2].map((id) => {
    const t = TAB(id), f = found[id], h = hits(t), on = id === P0.tab;
    return `<button class="nx-tab${on ? ' on' : ''}${h === 0 ? ' none' : ''}" data-t="${id}" tabindex="-1">${N.LAMP}<b>${P0.plainName(t[1])}</b>${id === 'rec' ? '' : `<span class="nx-n">${h >= 0 ? `<b>${h}</b>` : `<b>${f[0]}</b> / <span class="nx-of">${f[1]}</span>`}</span>`}</button>`;
  }).join('')}</div>`).join('');

  // ---------------- the middle: a page of them ----------------
  function cell(t, o, i) {
    const L = layOf(t)[2], secret = P0.secret(t, o), met = P0.disc(t, o), on = sel === o, r = o.rarity || 'epic';
    let art, how = '';
    if (secret) art = `<span class="nx-q">?</span>`;
    else if (body(t)) art = faceHTML(t, o);
    else if (arm(t)) art = pic(o, t, 158, t === 'melee' ? 78 : 74);
    else if (t === 'stage') art = placeArt(o);
    else { how = sign(t) ? 'l' : ''; art = o.mat ? armArt(o) : N.icon(iconOf(t, o), how); }
    const own = t === 'buff' && o.skill && G.SKILL_BY_ID[o.skill], el = !secret && met ? G.Elem.BY[G.Elem.tagOf(o)] : null;
    return `<button class="nx-it ${L}${on ? ' on' : ''}${met ? '' : ' unmet'}${secret ? ' secret' : ''}" data-i="${i}" data-id="${esc(o.id)}" tabindex="-1"><span class="nu-cell ${N.r(secret ? 'common' : r)}${on ? ' on' : ''}">${N.LAMP}<i class="nu-cell-i">${art}</i>${!secret && t === 'attachment' ? N.only(o, true) : ''}${el ? `<span class="nu-cell-t"><i class="nu-ei">${N.icon(el.icon)}</i></span>` : ''}</span><span class="nx-nm">${secret ? '？？？' : fold(nameOf(t, o))}${own ? `<small>${fold(own.name)}</small>` : ''}</span></button>`;
  }
  // (a field: a picture of the place itself, asked for as its page is looked at. Its colours stand there until it is in, its sign where there is none)
  const placeArt = (o) => `<span class="nx-place" style="--p1:${tint(o.key)[0]};--p2:${tint(o.key)[1]}">${N.icon(o.icon)}<img src="icons/field/${esc(o.key)}.webp?v=1" alt="" decoding="async" draggable="false" onerror="this.parentNode.classList.add('nopic')"></span>`;
  const hex = (n) => '#' + ('000000' + (n >>> 0).toString(16)).slice(-6);
  const TINT = { grave: ['#2b3a5c', '#7a86a8'], gate: ['#2c3346', '#7d8598'], halls: ['#5a1f0c', '#e0703a'], hamlet: ['#3a4148', '#97a3a8'], dusk: ['#6a2f1a', '#f0a050'], battlefield: ['#3c3f45', '#a2a098'], shaft: ['#1f3038', '#6c97a0'], mine: ['#3d2c18', '#c08a48'], pillars: ['#1c2430', '#5f7c9c'], catacombs: ['#3a3224', '#b7a27c'], castle: ['#4a1218', '#c84a48'], flooded: ['#123a40', '#4fa3a0'], foundry: ['#5e2408', '#ff8a34'], frozen: ['#1d3c56', '#9fd4ee'], sanctum: ['#4a5a78', '#e8ecf4'], ruin: ['#0f2a58', '#58a0ff'], spire: ['#2a2444', '#8f86c8'], plant: ['#2c3820', '#c8d860'], mall: ['#3a4654', '#ffe0b0'], backroom: ['#5a5020', '#e6d878'], twister: ['#4c5450', '#d8d4bc'], station: ['#16263c', '#b8d4ee'] };
  TINT.fightpit = ['#4a1a10', '#d8b070'];
  TINT.snowpeak = ['#31466e', '#e8bd98'];
  TINT.jukai = ['#26402f', '#a9bfae'];
  TINT.shroom = ['#142a44', '#c05a9a'];
  TINT.glitch = ['#2a2468', '#d048b8'];
  TINT.neon = ['#2a1450', '#ff5fb8'];
  TINT.library = ['#2a1a0e', '#6fae84'];
  TINT.highrise = ['#4a4a78', '#f0a070'];
  const tint = (k) => { const T = TINT[k]; if (T) return T; const B = G.Tex.BIOMES[k]; return [hex(B && B.fog ? B.fog : 0x2a2a30), '#a09888']; };
  const pages = () => { const l = layOf(P0.tab); return Math.max(1, Math.ceil(items.length / (l[0] * l[1]))); };
  function drawGrid() {
    const t = P0.tab, l = layOf(t), n = l[0] * l[1], g = scr.querySelector('#nx-grid'); page = Math.max(0, Math.min(pages() - 1, page));
    g.className = 'nx-grid ' + l[2];
    UI.put(g, items.length ? items.slice(page * n, page * n + n).map((o, i) => cell(t, o, page * n + i)).join('') : `<div class="nx-none">見つからない</div>`);
    UI.put(scr.querySelector('#nx-page'), pages() > 1 ? `<button class="nx-pg" data-pg="-1" tabindex="-1"${page ? '' : ' disabled'}><i class="nx-ar l"></i></button><span class="nx-line"><i class="nx-thumb" style="left:${(page / pages() * 100).toFixed(3)}%;width:${(100 / pages()).toFixed(3)}%"></i></span><span class="nx-pn"><b>${page + 1}</b> / ${pages()}</span><button class="nx-pg" data-pg="1" tabindex="-1"${page < pages() - 1 ? '' : ' disabled'}><i class="nx-ar"></i></button>` : '');
    shots(g); faces(g);
  }
  function drawTools() {
    const so = P0.sortsOf(P0.tab), rec = P0.tab === 'rec', h = scr.querySelector('#nx-sort');
    h.classList.remove('open'); scr.querySelector('.nx-tools').classList.toggle('off', rec);
    UI.put(h, so.length > 1 ? `<button class="nx-so" id="nx-so" tabindex="-1">${P0.SORTS[P0.sortMode()][0]}<i class="nx-ar d"></i></button><div class="nx-pop">${so.map((k) => `<button class="nx-op${k === P0.sortMode() ? ' on' : ''}" data-sort="${k}" tabindex="-1">${P0.SORTS[k][0]}</button>`).join('')}</div>` : '');
    scr.querySelector('#nx-x').classList.toggle('none', !P0.query);
  }
  // the keys at the foot: only what there is to do now
  function drawFoot() {
    const f = scr.querySelector('.nu-foot'), t = P0.tab, l = [['Q・E', '分類']]; if (t !== 'rec' && pages() > 1) l.push(['ホイール', 'ページ']); if (scr.querySelector('#cx-3d canvas')) l.push(['ドラッグ', '回す']);
    UI.put(f, l.map(([k, w]) => `<span><b>${k}</b>${w}</span>`).join(''));
  }

  // ---------------- the right: the one chosen ----------------
  // (a number and how far it goes along the most of its kind)
  const st = (label, k, txt) => `<div class="nx-st"><span>${label}</span><b>${txt}</b>${N.bar(k)}</div>`;
  const ln = (label, v, cls) => (v ? `<div class="nx-ln${cls ? ' ' + cls : ''}"><span>${label}</span><b>${v}</b></div>` : '');
  const say = (h, cls) => `<p class="nx-say${cls ? ' ' + cls : ''}">${h}</p>`;
  const words = (t, foe) => U.descHTML(String(t || ''), { foe: !!foe });
  const elName = (id) => (G.Elem.BY[id] ? G.Elem.BY[id].name : '');
  const some = (l) => l.filter(Boolean).join('・');
  const go = (t, o, inner, tip) => (P0.disc(t, o) ? `<button class="nx-go" data-to="${t}:${esc(o.id)}" tabindex="-1" ${tip || N.tip(N.bare(o.name), '', '')}>${inner}</button>` : `<span class="nx-go off">${inner}</span>`);
  const small = (t, o) => `<span class="nu-cell s52 ${N.r(P0.secret(t, o) ? 'common' : o.rarity)}"><i class="nu-cell-i nx-fi">${P0.secret(t, o) ? '<span class="nx-q">?</span>' : faceHTML(t, o)}</i></span>`;
  const FACTS = {
    weapon(s) {
      const hot = G.heatGun(s), ht = hot && G.weapons.heatText(), n = s.pellets || 1, tr = G.traitInfo(s), dps = s.dmg * n * s.rpm / 60;
      return `<div class="nx-sts">${st('ダメージ', s.dmg * n / 320, Math.round(s.dmg) + (n > 1 ? '×' + n : ''))}${st('連射', s.rpm / 1500, Math.round(s.rpm) + '<small>/分</small>')}${st('DPS', dps / 450, Math.round(dps))}`
        + (hot ? st('過熱まで', G.weapons.HEAT.FILL / 15, ht.fill) + st('過熱で停止', (6 - G.weapons.HEAT.LOCK) / 6, ht.lock) : st('装弾数', s.mag / 250, Math.round(s.mag)) + st('リロード', (6 - s.reload) / 6, s.reload.toFixed(1) + '<small>秒</small>'))
        + st('精度', (8 - s.spread) / 8, s.spread.toFixed(1) + '°') + (s.proj ? st('弾速', s.proj.speed / 150, Math.round(s.proj.speed) + '<small>m/秒</small>') : st('射程', s.range / 250, U.n1(s.range) + '<small>m</small>')) + st('ズーム', s.zoom / 4.5, '×' + s.zoom.toFixed(2)) + '</div>'
        + (tr ? say(`<b>${esc(tr.name)}</b>${words(tr.desc)}`, 'trait') : '') + G.armPoints(s).map((p) => say(esc(p.t), 'trait')).join('')
        + ln('撃ち方', some([s.auto ? 'フルオート' : s.burst ? `${s.burst}点バースト` : 'セミオート', s.proj && '投射物', s.element && G.ELEM[s.element] && (s.element === 'shock' ? '雷属性' : `${G.ELEM[s.element].name}付与`)])) + ln('価格', s.price ? N.money(s.price) : '初期装備');
    },
    melee(o) {
      const g = o.guard;
      return `<div class="nx-sts">${st('ダメージ', o.dmg / 110, Math.round(o.dmg))}${st('攻撃間隔', 1 / o.swing / 5, o.swing.toFixed(2) + '<small>秒</small>')}${st('DPS', o.dmg / o.swing / 200, Math.round(o.dmg / o.swing))}${st('リーチ', o.range / 4.5, U.n1(o.range) + '<small>m</small>')}${st('重撃ダメージ', o.dmg * o.heavy[0] / 320, Math.round(o.dmg * o.heavy[0]))}${st('重撃倍率', o.heavy[0] / 3.5, Math.round(o.heavy[0] * 100) + '<small>%</small>')}${st('移動速度', (o.moveMul - 0.6) / 0.4, Math.round(o.moveMul * 100) + '<small>%</small>')}`
        + (g ? st('近接防御率', g[0], Math.round(g[0] * 100) + '<small>%</small>') + st('近接防御量', g[1] / 240, Math.round(g[1])) + st('近接防御範囲', g[2] * 2 / 180, Math.round(g[2] * 2) + '°') : '') + '</div>'
        + (o.traitDesc ? say(words(o.traitDesc), 'trait') : '') + G.armPoints(o).map((p) => say(esc(p.t), 'trait')).join('') + ln('価格', o.price ? N.money(o.price) : '初期装備');
    },
    enemy(o) {
      const E = G.Elem, el = o.auFix || o.el, moves = (G.Blame && G.Blame.moves(o)) || [];
      const res = !el || !E.BY[el] ? '' : o.auFix ? `常に${elName(el)}・${elName(el)}に70%耐性` : `${elName(el)}攻撃・${elName(el)}に${Math.round(((o.elRes && o.elRes[el]) || 0) * 100)}%耐性`;
      return `<div class="nx-sts">${st('HP', o.hp / 900, Math.round(o.hp))}${st('攻撃', o.dmg / 60, Math.round(o.dmg))}${st('移動速度', o.speed / 12, o.speed.toFixed(1))}${st('サイズ', o.size / 1.6, '×' + o.size.toFixed(2))}</div>`
        + ln('攻撃', moves.map((m) => esc(m)).join('・') || P0.ATK[o.attack] || '-') + ln('行動', P0.AI[o.ai] || o.ai) + ln('属性', res)
        + ln('特徴', some([o.shield && `シールド ${Math.round(o.shield * 100)}%`, o.elem && { fire: '炎上', frost: '鈍化', poison: '毒', shock: '感電' }[o.elem] + 'を付与', o.revive && '復活', o.dodge && '回避']))
        + ln('出現', esc(P0.firstSeen(o))) + ln('撃破', U.fmt(G.save.data.codex.kills[o.id] || 0));
    },
    boss(o, t) {
      const s = P0.bossStats(o), hk = t === 'hunt' ? G.Hunt : null, dm = s ? s.dmg * (hk ? hk.dmgK(P0.BOSS_REF) : 1) : 0, sz = s ? s.size * (hk ? hk.kOf(o.id) : 1) : 0;
      const E = G.Elem, b = E.BOSS[o.abyss || o.id], k = o.id === 'abyssking' ? E.KING : o.id === 'twins' ? [['fire', 'ice'], ['ice', 'fire']] : b ? [b] : [], mech = t === 'hunt' ? o.mech.filter((m) => !P0.HUNT_NO.test(m)) : o.mech;
      const uniq = (l) => [...new Set(l.filter(Boolean))].map(elName).join('・');
      return (s ? `<div class="nx-sts">${hk ? '' : st('HP', s.hp / P0.bossHpMax(), U.fmt(s.hp))}${st('攻撃倍率', dm / 3, Math.round(dm * 100) + '<small>%</small>')}${st('サイズ', sz / 14, sz.toFixed(1) + '<small>m</small>')}</div>` : '')
        + `<div class="nx-mech">${mech.map((m) => `<span>${words(m, true)}</span>`).join('')}</div>`
        + ln('部位', s && s.weak.length ? s.weak.map(esc).join('・') : '') + ln('属性', uniq(k.map((x) => x[0])) && `${uniq(k.map((x) => x[0]))}（25%耐性）${o.id === 'abyssking' ? '　段階ごとに炎→氷→雷' : o.id === 'twins' ? '　片方が炎・片方が氷' : ''}`) + ln('弱点', uniq(k.map((x) => x[1])) && `${uniq(k.map((x) => x[1]))}（+25%）`)
        + ln('出現', t === 'hunt' ? '精鋭狩り' : o.id === 'sovereign' || o.abyss ? 'エクストラの最終エリア' : o.id === 'sovereign2' ? '真紅の王冠が砕けた後' : esc(P0.bossWhere(o.id))) + (s ? `<div class="nx-note">${hk ? 'HPはエリアの敵の総量で決まる' : `基準：ノーマル・エリア ${P0.BOSS_REF}`}</div>` : '');
    },
    stage(o) {
      const R = G.Run, bases = R.drawPool ? R.TIERS.map((t) => t[0]).filter((b) => R.drawPool(b).includes(o.key)) : [o.key], fx = R.fixedBoss ? R.fixedBoss(o.key) : null;
      const pool = fx ? [G.BOSS_BY_ID[fx]] : [...new Set(bases.flatMap((b) => (R.bossPool ? R.bossPool(b) : R.BOSS_POOLS[b] || [])))].map((id) => G.BOSS_BY_ID[id]).filter(Boolean);
      const W = new Map(); for (const [e, w] of G.game.enemyPool(13, o.key)) { const d = (e.fieldFoe && G.ENEMY_BY_ID[e.base]) || e; W.set(d, (W.get(d) || 0) + w); }
      const foes = [...W].sort((a, b) => b[1] - a[1]).slice(0, 8).map((x) => x[0]), D = {};
      for (const w of o.where) { const m = /^(.*?) 区分(\d+)$/.exec(w); if (m) (D[m[1]] = D[m[1]] || []).push(m[2]); }
      return ln('出現', Object.keys(D).length ? Object.entries(D).map(([d, n]) => `${d} 区分${n.join('・')}`).join('<br>') : esc(o.where.join('・')) || '—')
        + `<div class="nx-hd">守護者</div><div class="nx-foes">${pool.map((b) => `<span class="nx-who">${go('boss', b, small('boss', b))}<b>${P0.secret('boss', b) ? '？？？' : esc(b.name)}</b></span>`).join('')}</div>`
        + `<div class="nx-hd">よく現れる敵</div><div class="nx-foes">${foes.map((e) => go('enemy', e, small('enemy', e))).join('')}</div>`;
    },
    attachment: (o) => N.onlyLine(o, true) + ln('スロット', G.ATT_SLOTS[o.slot].name) + ln('価格', N.money(o.price)),
    armor(o) {
      const S = G.ARMOR_SLOT_BY_ID[o.slot], M = G.ARMOR_MAT_BY_ID[o.mat], n = G.ENCH_SLOTS[o.rarity] || 0;
      return `<div class="nx-sts">${st('防御力', o.def / 42, o.def)}${st('重さ', o.weight / 2.1, o.weight || 'なし')}</div>` + ln('部位', S.name) + ln('素材', M.name) + ln('総耐久', G.armorMaxDur(o)) + ln('エンチャント枠', n || 'なし') + ln('価格', N.money(o.price))
        + `<div class="nx-hd">メイン（1つ）</div><div class="nx-main">${G.mainPool(o.slot).map((m) => `<span>${esc(G.mainText({ id: o.id, main: { id: m.id } }))}</span>`).join('')}</div>` + (G.ArmorSet ? `<div class="nx-hd">セット効果（${M.name}）</div><div class="nx-set">${N.set(o.mat, null)}</div>` : '');
    },
    valuable: (o) => ln('売値', N.money(o.value)) + ln('大きさ', `${o.size[0]}×${o.size[1]}`) + ln('用途', '売却専用'),
    item(o) {
      const K = (a) => N.key(G.input.tagName(a));
      if (o.kind === 'flask') return ln('使う', K('flask')) + (G.Flask ? ln('回数', G.Flask.BASE + '（神官は1）') : '') + ln('枠', 'インベントリの枠を使わない');
      if (o.kind === 'kit') return ln('使う', `${K('flask')} 長押しで薬瓶と持ち替え`) + ln('枠', 'インベントリの枠を使わない') + ln('入手', '功績の台の「救急キット」でラン開始時に1〜3個所持') + ln('補充', '守護者撃破では補充されない');
      return ln('使う', o.cat === 'grenade' ? `${K('grenade')} 構え・左クリック 投擲・右クリック 下投げ` : o.passive ? '所持するだけで常時発動' : o.kit ? `インベントリで${o.data.chisel ? '武器' : o.data.arm ? (o.data.repair ? '防具か武器' : '武器') : '防具'}へドラッグ` : o.slot === 'heal' ? `${K('flask')} 長押しで選択` : `${K('item1')} で使用`) + ln('価格', N.money(o.price));
    },
    skill(o, t, sp) {
      const ult = t === 'ult', cd = sp ? sp.cd : o.cd, w = G.SkillCast && G.SkillCast.way(o.id, true), c = ult && G.Classes && G.Classes.LIST.find((x) => x.ult === o.id);
      const nums = sp && sp.nums ? sp.nums.slice().sort((a, b) => P0.skRank(a) - P0.skRank(b)) : [], txt = (n) => (n.hi != null ? G.StatusUI.span(n.v, n.hi, n.dec) : +n.v.toFixed(n.dec ?? (Math.abs(n.v) < 10 ? 1 : 0))) + (n.unit ? `<small>${n.unit}</small>` : '');
      return `<div class="nx-sts">${nums.filter((n) => n.k !== 'eff').map((n) => st(n.lab, n.v / P0.skMax(ult, n.k), txt(n))).join('')}${o.own ? '' : st('クールタイム', cd / (ult ? 160 : 35), +cd.toFixed(1) + '<small>秒</small>')}</div>` + (o.own ? ln('消費', G.ownCost(o)) : '')
        + nums.filter((n) => n.k === 'eff').map((n) => ln(n.lab, txt(n))).join('') + ln('キー', ult ? N.key(G.input.tagName('skill1')) : G.input.skillKeys().map((_, i) => N.key(G.input.tagName('skill' + (i + 2)))).join(' ')) + (w ? ln(esc(w[0]), esc(w[1])) : '') + (o.p.charges && !sp ? ln('チャージ', o.p.charges) : '') + (c ? ln('初期装備', esc(c.name)) : '') + (o.own ? ln('クラス', esc(G.Classes.of(o.own).name) + '専用') : ln('価格', N.money(o.price)));
    },
    buff(o) {
      // (the steps of the same boon, I to V: each leads to its own page)
      const base = (b) => (b.skill || '') + '|' + nameOf('buff', b).replace(/\s*[IVⅠⅡⅢⅣⅤ]+$/, ''), num = (b) => (/([IVⅠⅡⅢⅣⅤ]+)$/.exec(nameOf('buff', b)) || [])[1], k = base(o), l = num(o) ? G.BUFFS.filter((b) => num(b) && base(b) === k).sort((a, b) => tierOf(a.rarity) - tierOf(b.rarity)) : [];
      return ln('重複', o.max > 1 ? `最大${o.max}` : '重ねられない') + (l.length > 1 ? ln('段階', `<span class="nx-steps">${l.map((b) => `<button class="nx-step ${N.r(b.rarity)}${b === o ? ' on' : ''}" data-to="buff:${esc(b.id)}" tabindex="-1">${num(b)}</button>`).join('')}</span>`) : '');
    },
  };
  const KIND = { buff: '加護', skill: 'スキル', ult: 'アルティメット', attachment: 'アタッチメント', valuable: '金品', enemy: '敵', hunt: '強敵', boss: '守護者' };
  function kindOf(t, o) {
    if (t === 'buff' && NP.kindOf) return NP.kindOf(o);
    const R = G.RARITY[o.rarity], c = t === 'weapon' ? o.cat : t === 'melee' ? `近接武器・${o.cat}` : t === 'item' ? (o.kind === 'flask' ? '常に持つ' : o.kind === 'kit' ? '功績で持つ' : G.ITEM_CAT[o.cat].name) : t === 'armor' ? '防具' : t === 'depth' || t === 'rx' ? o.cat : t === 'stage' ? 'フィールド' : KIND[t];
    return `${R && !/^(stage|depth|rx)$/.test(t) ? `<b>${R.name}</b>` : ''}<span>${esc(c || '')}</span>${elOf(o)}${G.Labels.html(bossy(t) ? ((P0.bossStats(o) || {}).undead ? ['undead'] : []) : o)}`;
  }
  function detail() {
    const t = P0.tab, o = sel; if (!o) return '';
    const r = o.rarity || 'epic';
    if (P0.secret(t, o)) return `<div class="nx-d nu-r-common"><div class="nx-band"><i class="nx-glow"></i><span class="nx-q big">?</span></div><div class="nx-txt"><div class="nu-kind"><span>未発見</span></div><b class="nx-name">？？？</b></div></div>`;
    let sp = null; if ((t === 'skill' || t === 'ult') && G.StatusUI.skillParts && G.player) { try { sp = G.StatusUI.skillParts(o.id); } catch (e) { console.warn('codex skill', o.id, e); } }
    const tone = o.cat === 'trade' || o.cat === 'curse' ? 'blood' : tierOf(r) >= 4 ? 'gold' : 'iron', v = iconOf(t, o);
    const art = arm(t) || body(t) ? `<div class="nx-3d" id="cx-3d"><canvas></canvas></div>` : t === 'stage' ? placeArt(o) : o.mat ? `<span class="nx-pic">${armArt(o)}</span>` : sign(t) || t === 'depth' || t === 'rx' || !painted(v) ? N.emblem(v, { size: 248, tone, cls: 'nx-emb' }) : `<span class="nx-pic">${N.icon(v)}</span>`;
    const txt = sp ? sp.desc.replace(/([+＋\-−])<b class="sv([^"]*)">/g, '<b class="sv$2">$1').replace(/。(?=.)/g, '。<br>') : words(t === 'buff' && NP.descOf ? NP.descOf(o) : t === 'armor' ? '' : o.desc, body(t)); // (a piece of armour: its figures are all it says)
    const tr = t === 'weapon' ? G.traitInfo(o) : null, strip = /防御ダウン|防御無視/.test((o.desc || '') + (o.traitDesc || '') + (tr ? tr.desc : ''));
    const f = FACTS[bossy(t) ? 'boss' : t === 'ult' ? 'skill' : t], more = f ? f(o, t, sp) : '', len = txt.replace(/<[^>]+>/g, '').length;
    return `<div class="nx-d ${N.r(r)}${len > 60 ? ' long' : ''}" data-kind="${t}"><div class="nx-band on"><i class="nx-glow"></i>${art}</div><div class="nx-txt nu-scroll"><div class="nu-kind">${kindOf(t, o)}${P0.disc(t, o) ? '' : '<span class="nx-un">未発見</span>'}</div><b class="nx-name">${esc(nameOf(t, o))}</b>${txt ? `<div class="nx-desc">${txt}</div>` : ''}${more}${strip ? `<div class="nx-note">${G.codex.DEF_NOTE}</div>` : ''}</div></div>`;
  }
  function drawDetail() {
    const d = scr.querySelector('#nx-detail'), t = P0.tab, k = sel ? t + ':' + sel.id : '', fresh = d._k !== k; d._k = k; UI.put(d, detail());
    const x = d.querySelector('.nx-txt'); if (x && fresh) x.scrollTop = 0; N.bake(d); faces(d);
    const h = d.querySelector('#cx-3d'); if (h && sel && !P0.secret(t, sel)) mount(h, t, sel); else drop(); drawFoot();
  }

  // ---------------- the records: the whole game's, each class's, on one sheet ----------------
  function records() {
    const R = G.Run, S = G.save.data.records, RC = G.RunClock, by = S.byClass || {}, top = R.topExtra(S.clears || {}), ds = ['easy', 'normal', 'hard'].concat(Array.from({ length: top }, (_, i) => 'extra' + (i + 1)));
    const look = (k) => R.look(k.startsWith('extra') ? { id: 'extra', lv: +k.slice(5) } : { id: k }), big = (l, v) => `<div class="nx-big"><b>${v}</b><span>${l}</span></div>`;
    const row = (name, icon, area, clears, cls) => { const v = R.clearView(clears || {}); return `<tr${cls ? '' : ' class="all"'}><th>${icon ? `<i>${N.icon(icon, 'l')}</i>` : ''}${esc(name)}</th><td class="ar">${area || '—'}</td>${ds.map((k) => { const b = RC && RC.best(k, cls || null), on = k in v; return `<td${on ? '' : ' class="no"'}><b>${v[k] ? v[k] : on ? '済' : '—'}</b>${b ? `<small>${U.time(b.t)}</small>` : ''}</td>`; }).join('')}</tr>`; };
    return `<div class="nx-rec"><div class="nx-bigs">${big('挑戦回数', U.fmt(S.runs || 0))}${big('最深エリア', S.bestArea || 0)}${big('一度の最多撃破', U.fmt(S.bestKills || 0))}${big('累計撃破', U.fmt(S.totalKills || 0))}${big('一度の最多獲得コイン', U.fmt(S.bestCoins || 0))}</div>
      <table class="nx-tb${ds.length > 7 ? ' many' : ''}"><thead><tr><th>クリア回数と最速</th><td>最深エリア</td>${ds.map((k) => { const d = look(k); return `<td style="color:color-mix(in srgb, ${d.col} 72%, #fff)">${esc(N.bare(d.label))}</td>`; }).join('')}</tr></thead><tbody>${row('全体', '', S.bestArea, S.clears, null)}${G.Classes ? G.Classes.LIST.map((c) => { const b = by[c.id]; return row(c.name, c.icon, b && b.bestArea, b && b.clears, c.id); }).join('') : ''}</tbody></table></div>`;
  }

  // ---------------- what is done in it ----------------
  // the tab as it is now: its list, the page of what was chosen in it
  function refresh(keep) {
    const t = P0.tab, rec = t === 'rec', n = layOf(t)[0] * layOf(t)[1];
    items = rec ? [] : P0.list(); sel = (keep && items.find((o) => o.id === keep)) || items[0] || null; page = sel ? Math.floor(items.indexOf(sel) / n) : 0; if (sel) at[t] = sel.id;
    scr.querySelector('.nu-stage').classList.toggle('nx-isrec', rec);
    UI.put(scr.querySelector('#nx-side'), side()); drawTools();
    UI.put(scr.querySelector('#nx-rec'), rec ? records() : '');
    if (rec) { drop(); UI.put(scr.querySelector('#nx-grid'), ''); UI.put(scr.querySelector('#nx-page'), ''); UI.put(scr.querySelector('#nx-detail'), ''); scr.querySelector('#nx-detail')._k = ''; drawFoot(); } else { drawGrid(); drawDetail(); }
  }
  const setTab = (t) => { if (t === P0.tab) return; P0.tab = t; G.sfx.ui('click'); refresh(at[t]); };
  const step = (d) => { const l = P0.TABS.map((t) => t[0]), o = P0.GROUPS.flatMap((g) => g[2]).filter((t) => l.includes(t)); setTab(o[(o.indexOf(P0.tab) + d + o.length) % o.length]); };
  function pick(i, quiet) {
    const o = items[i]; if (!o || o === sel) return; const was = sel, n = layOf(P0.tab)[0] * layOf(P0.tab)[1], pg = Math.floor(i / n); sel = o; at[P0.tab] = o.id; G.sfx.ui(quiet ? 'hover' : 'click');
    if (pg !== page) { page = pg; drawGrid(); }
    else for (const e of scr.querySelectorAll('#nx-grid .nx-it')) { const on = +e.dataset.i === i, w = items[+e.dataset.i] === was; if (on || w) { e.classList.toggle('on', on); e.querySelector('.nu-cell').classList.toggle('on', on); } }
    drawDetail();
  }
  // (the line under the page: pressed or dragged along, the pages go with it)
  const slide = (e) => { const l = scr.querySelector('.nx-line'); if (!l) return; const r = l.getBoundingClientRect(), p = Math.max(0, Math.min(pages() - 1, Math.floor((e.clientX - r.left) / r.width * pages()))); if (p !== page) { page = p; drawGrid(); } };
  const flip = (d) => { const p = Math.max(0, Math.min(pages() - 1, page + d)); if (p === page) return; page = p; G.sfx.ui('hover'); drawGrid(); };
  const jump = (to) => { const i = to.indexOf(':'), t = to.slice(0, i), id = to.slice(i + 1); P0.tab = t; P0.query = ''; scr.querySelector('#cx-q').value = ''; G.sfx.ui('click'); refresh(id); };
  const search = () => { const q = scr.querySelector('#cx-q'); P0.query = q.value.trim(); refresh(sel && sel.id); };
  function close(go) { drop(); wait.clear(); if (job) { stage.s.remove(job.m.g); job = null; } window.removeEventListener('keydown', onKey, true); if (fview) { fview.dispose(); fview = null; } go(); }

  X.parts = { shot, shots, pic, fold, FACTS, armArt }; // (the weapon rack's screen shows the same things: js/nuirack.js)

  let wheel = 0, wheelAt = 0;
  function onWheel(e) {
    if (P0.tab === 'rec') return; const x = e.target.closest('.nx-txt'); if (x && x.scrollHeight > x.clientHeight + 2) return;
    e.preventDefault(); const now = performance.now(); if (now - wheelAt > 260) wheel = 0; wheelAt = now; wheel += e.deltaMode ? e.deltaY * 40 : e.deltaY; if (Math.abs(wheel) < 60) return; const d = Math.sign(wheel); wheel = 0; flip(d);
  }
  function onKey(e) {
    if (UI.gone(scr, gen)) { window.removeEventListener('keydown', onKey, true); return; }
    if (e.ctrlKey || e.altKey || e.metaKey || UI.over) return; const f = document.activeElement; if (f && /^(INPUT|TEXTAREA|SELECT)$/.test(f.nodeName)) return;
    const c = layOf(P0.tab)[0], go = { KeyQ: () => step(-1), KeyE: () => step(1), PageUp: () => flip(-1), PageDown: () => flip(1) }[e.code], mv = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -c, ArrowDown: c }[e.code];
    if (!go && !mv) return; e.preventDefault(); e.stopImmediatePropagation(); if (go) { if (!e.repeat || e.code.startsWith('Page')) go(); return; }
    if (sel) pick(Math.max(0, Math.min(items.length - 1, items.indexOf(sel) + mv)), true);
  }
  X.open = function (b) {
    back = b; count(); const HU = G.HallUI, all = Object.entries(found).filter(([k]) => k !== 'rec').reduce((a, [, f]) => [a[0] + f[0], a[1] + f[1]], [0, 0]);
    const s = (scr = UI.screen(N.page({ id: 'codex', cls: 'nx', title: '図鑑', sub: `発見 <b>${U.fmt(all[0])}</b> / ${U.fmt(all[1])}`, veil: 'still',
      chips: `<div class="nx-tools"><div class="nx-sort" id="nx-sort"></div><label class="nx-find"><i><svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2"><circle cx="8.5" cy="8.5" r="5.5"/><path d="M12.7 12.7 18 18"/></svg></i><input id="cx-q" placeholder="検索" value="${esc(P0.query)}" autocomplete="off" spellcheck="false"><button class="nx-x none" id="nx-x" tabindex="-1">×</button></label></div>`,
      body: `<div class="nx-in"><nav id="nx-side" class="nx-side"></nav><div id="nx-grid" class="nx-grid"></div><div id="nx-page" class="nx-page"></div><div id="nx-detail" class="nx-detail"></div><div id="nx-rec"></div></div><div class="nx-out">${N.btn({ id: 'cx-back', label: HU ? HU.leaveWord(b) : '戻る', key: 'Esc' })}</div>`,
      foot: [['Q・E', '分類']] }), 'nu-scr dim'));
    gen = s._gen;
    s.onmousedown = (e) => { if (e.target.closest('button')) e.preventDefault(); if (!e.target.closest('#nx-sort')) s.querySelector('#nx-sort').classList.remove('open'); };
    s.onpointerdown = (e) => { if (e.button || !e.target.closest('.nx-line')) return; e.preventDefault(); slide(e); const mv = (x) => slide(x), end = () => { window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', end); }; window.addEventListener('pointermove', mv); window.addEventListener('pointerup', end); };
    s.onclick = (e) => {
      const q = (c) => e.target.closest(c); let b1;
      if ((b1 = q('.nx-tab'))) setTab(b1.dataset.t); else if ((b1 = q('.nx-it'))) pick(+b1.dataset.i); else if ((b1 = q('.nx-pg'))) { if (!b1.disabled) flip(+b1.dataset.pg); }
      else if (q('#nx-so')) { G.sfx.ui('click'); q('#nx-sort').classList.toggle('open'); } else if ((b1 = q('.nx-op'))) { G.save.data.settings.cxSort = b1.dataset.sort; G.save.write(); G.sfx.ui('click'); refresh(sel && sel.id); }
      else if ((b1 = q('[data-to]'))) jump(b1.dataset.to); else if (q('#nx-x')) { const i = s.querySelector('#cx-q'); i.value = ''; G.sfx.ui('click'); search(); i.focus(); }
    };
    s.onwheel = onWheel;
    s.querySelector('#cx-back').onclick = () => { G.sfx.ui('back'); close(back); };
    const q = s.querySelector('#cx-q'); q.oninput = search;
    q.onkeydown = (e) => {
      if (e.key === 'Escape' && !e.isComposing) return; // (Esc leaves the codex from the box too; one that only ends a word being composed stays here)
      e.stopPropagation(); if (e.key !== 'Enter' || e.isComposing) return; if (q.value.trim().toLowerCase() !== 'dev' || !G.Dev) { q.blur(); return; }
      P0.query = ''; const b2 = back; close(() => { G.Dev.enable(); UI.toast('デバッグモードを有効にしました（F9 でパネル）', 'good'); G.Dev.open(b2); });
    };
    window.removeEventListener('keydown', onKey, true); window.addEventListener('keydown', onKey, true);
    refresh(at[P0.tab]); return s;
  };
})();
