'use strict';
// 降下口 (the hall of descent): the room you stand in between runs, solo side (docs/game_rework_spec.md 13).
// Built as area 0 of its own (no foes, no saving): a hall with its stations (the difficulty stele, the class bench, the merit table, the
// codex lectern, the guide's board (手引き: guide.js), the gathering bell), the lift down in the north and the firing range off the east wall.
// What it looks like may be drawn by G.LobbyLook (its build / station / dummy); what stops you is always made here, from LAYOUT.
// The shared game is laid over it from outside through L.hooks (all null here); nothing of it is written in this file.
(function () {
  const L = (G.Lobby = {});
  const U = G.U;
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const GM = () => G.game, P = () => G.player;

  // ---------------- the layout ----------------
  // metres; the hall's middle on the floor is (0, 0, 0), the floor is y = 0, north is -z. The world itself starts at 0 (world.js hashes and
  // casts rays from there), so everything stands at its place + origin in the world: L.toWorld.
  L.LAYOUT = {
    origin: { x: 21, z: 26 },
    W: 118, D: 44,
    wall: 0.6,
    hall: { x0: -18, x1: 18, z0: -14, z1: 14, h: 11 },
    // the lift: its floor 6 x 6 m, reached through the gap in the north wall; the shaft over it rises to y 16
    lift: { x: 0, z: -17.5, w: 6, d: 6, gap: { x0: -3, x1: 3, h: 5 }, shaftH: 16, sign: { x: 0, y: 6, z: -13.93, w: 4.4 }, ring: 2.35 },
    // the stations: where they stand, their footprint (w along x, d along z), height, and the way they face. span: how far along its
    // face it reaches each way (where it may be used from: L.consider)
    stations: {
      stele: { x: -6.5, z: -11.5, w: 1.8, d: 0.8, h: 2.8, face: 'pz', name: '難易度の碑', icon: '🗿' },
      armory: { x: -16.5, z: -2, w: 1.2, d: 8.7, h: 2.2, face: 'px', name: 'クラス選びの台', icon: '⚔️', span: 3.4 },
      merit: { x: -16.5, z: 7, w: 1.4, d: 1.4, h: 1.2, face: 'px', name: '功績の台', icon: '🏅' },
      codex: { x: 16.5, z: 7.5, w: 1.0, d: 1.0, h: 1.25, face: 'nx', name: '図鑑の書見台', icon: '📖' },
      training: { x: -10, z: 14, w: 2.6, d: 0.6, h: 3.0, face: 'nz', name: '手引きの台', icon: '📘' },
      bell: { x: 9.5, z: 10.5, w: 2.2, d: 1.0, h: 3.4, face: 'nz', name: 'フレンドの鐘', icon: '🔔' },
    },
    entry: { x: 0, z: 10, yaw: 0 },
    pillars: [[-9, -5.5], [9, -5.5], [-9, 5.5], [9, 5.5]], pillarS: 1.4,
    // the firing range: a long gallery of its own through the gap in the east wall. The booths' counters at the line (x = 24.5), four
    // targets standing 10 / 25 / 40 / 60 m beyond it (form: the sack man, a big one, a small one) and three that move (movers: one sliding
    // across on a rail, one coming at the line on a rail, one hung from the rail under the roof, flying to and fro)
    range: {
      x0: 18, x1: 92, z0: -13, z1: 3, h: 8.5, gap: { z0: -8, z1: -2, h: 4.6 }, line: 24.5,
      targets: [{ x: 34.5, z: -3, form: 'man' }, { x: 49.5, z: -9, form: 'big' }, { x: 64.5, z: -4.5, form: 'small' }, { x: 84.5, z: -7, form: 'man' }],
      movers: [
        { kind: 'slide', form: 'cart', x: 42, z0: -9.5, z1: 1.5, T: 7 },
        { kind: 'come', form: 'cart', z: -11.4, x0: 79, x1: 31, v: 3.2, back: 9, rest: 1.6 },
        { kind: 'fly', form: 'fly', z: -5.5, x0: 40, x1: 77, y: 5.9, T: 16 },
      ],
      // the booths at the line: their counters (z0..z1 each: a way through between each two), the screens between them behind you
      booths: { x0: 24.5, x1: 25.1, h: 1.0, at: [[-12.6, -9.7], [-8.3, -5.7], [-4.3, -1.7], [-0.3, 2.6]], walls: [-9, -1], wx0: 21.6, wx1: 23.2, wh: 1.9 },
      trusses: [22.6, 28, 34, 40, 46, 52, 58, 64, 70, 76, 82, 88],
      levers: { kind: { x: 20.2, z: -9.75, face: 'pz' }, power: { x: 20.2, z: -0.25, face: 'nz' } },
      board: { x: 31, y: 4.5, z: -5, w: 4.8 },
      // the rack (武器棚): a small armoury let into the south wall beside the way in, clear of the walk from the mouth to the line. Inside
      // x0..x1 and back to z1 (behind the wall's face at the range's z1), its roof at h; the way into it through the wall: ox0..ox1, under
      // a lintel at oh. js/armory.js is what it opens; its look is G.LobbyLook's
      rack: { x0: 19, x1: 22.3, z1: 6.4, h: 3.2, ox0: 19.35, ox1: 22, oh: 2.75 },
    },
  };
  const LA = L.LAYOUT, O = LA.origin;
  L.toWorld = (x, y, z) => V(x + O.x, y, z + O.z);
  const FACE = { pz: 0, nz: Math.PI, px: Math.PI / 2, nx: -Math.PI / 2 };

  // the seams the shared game fills in (js/coop): null in solo
  //  canDescend() -> true | false | a reason (string; '': waited for, nothing said): may the lift leave now; onBoard(on): you stepped on / off the lift; descend(): leave
  //  (instead of solo's start); canSetDiff() -> bool: may the difficulty be changed here; onDiff(d): it was; onClass(id): you changed class;
  //  bell(): the gathering bell rung; onEnter(): you stand in the hall; onReturn() -> true when it took the way back from a run over itself;
  //  the stele's screen (js/lobby_stele.js): diffWhy() -> the line saying why the difficulty cannot be changed; diffNote() -> a line under
  //  the lift's difficulty; canResume() -> bool: are the records of runs under way offered
  L.hooks = { canDescend: null, onBoard: null, descend: null, canSetDiff: null, onDiff: null, onClass: null, bell: null, onEnter: null, onReturn: null, diffWhy: null, diffNote: null, canResume: null, resume: null };

  // the HUD in the hall: nothing of money or of a run's clock (body.in-lobby: game.js setWorld)
  { const st = document.createElement('style'); st.textContent = 'body.in-lobby #coins, body.in-lobby #coin-pops, body.in-lobby #run-meta { display: none !important; }'; document.head.appendChild(st); }
  // in the hall and playing (paused or behind one of its screens included): what the hall's rules hang on
  Object.defineProperty(L, 'active', { get: () => !!(G.world && G.world.lobby && GM() && GM().stage === 'lobby') });

  // the hall's own stone: dark, iron and old gold, lamp-lit (textures.js materials)
  if (G.Tex && G.Tex.BIOMES && G.Tex.BIOMES.gate) {
    G.Tex.BIOMES.lobby = Object.assign({}, G.Tex.BIOMES.gate, {
      name: '降下口', stone: '#7a746b', stone2: '#666058', floor: '#5c564e', trim: '#a08c66', rock: '#48433d', wood: '#5a4634',
      fog: '#16130f', fogD: 0.0095, hemiS: '#807a7e', hemiG: '#4a3e32', amb: 0.84, moon: '#d8b888', moonI: 0.55, torch: '#ffa050', cloth: '#4a1a16', grates: false,
    });
  }

  // ---------------- the targets: kinds and strengths ----------------
  const KINDS = ['plain', 'armored', 'weak'];
  const KIND = {
    plain: { name: 'ふつう', desc: '体と頭だけの的' },
    armored: { name: '装甲つき', desc: '正面からの攻撃を軽減する装甲・シールド' },
    weak: { name: '弱点つき', desc: '胸に光る弱点・頭と同じダメージ倍率' },
  };
  const POWERS = [1, 7, 14, 21];
  const DUMMY_BASE = 100; // (the hp of an ordinary foe of the first area before the depth's growth: between a skeleton and a beetle)
  // inf: the range's 弾を減らさない (off by default: the hall's guns run dry and reload as in a run); nocd: its クールタイムなし (off by default:
  // on, every wait after a use is HALL_CD at most; off, each is as long as in a run: rules() below). All of it is as it was
  // left the last time (RKEY)
  const range = { kind: 'plain', power: 1, inf: false, nocd: false }, RKEY = 'abyss_range';
  const rangeTo = (o) => {
    if (o.kind && Object.prototype.hasOwnProperty.call(KIND, o.kind)) range.kind = o.kind;
    if (o.power && POWERS.includes(o.power)) range.power = o.power;
    if (o.inf !== undefined) range.inf = !!o.inf;
    if (o.nocd !== undefined) range.nocd = !!o.nocd;
  };
  try { rangeTo(JSON.parse(localStorage.getItem(RKEY) || 'null') || {}); } catch (e) { /* no storage, or nothing that can be read: as it is above */ }
  // what a foe of area n of the chosen difficulty has (enemies.js: level growth, runplan.js hpMul, game.js setupObjective's toughness)
  L.dummyHp = function (n) {
    const R = G.Run, lv = R.enemyLv(n) - 1, f = (1 + 0.11 * lv) * Math.pow(1.015, lv), tough = Math.min(1.3, 1.14 + n * 0.006);
    return Math.max(1, Math.round(DUMMY_BASE * f * R.hpMul(n) * tough));
  };

  // ---------------- building the hall (area 0) ----------------
  let PLANE = null;
  const plane = () => { if (!PLANE) { PLANE = new THREE.PlaneGeometry(1, 1); PLANE.userData.shared = true; } return PLANE; };
  // a drawn board of text: a canvas on a plane (or a sprite, always turned to you)
  function board(w, wm, hm, pxW, pxH, sprite) {
    const c = document.createElement('canvas'); c.width = pxW; c.height = pxH;
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.userData.own = true; tex.userData.sign = 2;
    const o = { transparent: true, depthWrite: false, fog: false, toneMapped: false, map: tex };
    const m = sprite ? new THREE.Sprite(new THREE.SpriteMaterial(o)) : new THREE.Mesh(plane(), new THREE.MeshBasicMaterial(Object.assign(o, { side: THREE.DoubleSide })));
    m.scale.set(wm, hm, 1);
    w.group.add(m);
    return { c, g: c.getContext('2d'), tex, m, sig: '' };
  }
  const FONT = '"Noto Sans JP","Segoe UI Emoji",sans-serif';
  function plate(b, col) {
    const { g, c } = b; g.clearRect(0, 0, c.width, c.height);
    g.fillStyle = 'rgba(10,8,6,0.72)'; g.beginPath(); if (g.roundRect) g.roundRect(4, 4, c.width - 8, c.height - 8, 18); else g.rect(4, 4, c.width - 8, c.height - 8); g.fill();
    g.strokeStyle = col || '#b89a5a'; g.globalAlpha = 0.65; g.lineWidth = 3; g.stroke(); g.globalAlpha = 1;
    g.textAlign = 'center'; g.textBaseline = 'middle';
  }
  function text(b, s, x, y, size, col, weight) {
    const g = b.g, f = (z) => (weight || 800) + ' ' + z + 'px ' + FONT, room = b.c.width - 56;
    g.font = f(size);
    const wd = g.measureText(s).width; if (wd > room) g.font = f(Math.floor(size * room / wd));
    g.fillStyle = col; g.shadowColor = col; g.shadowBlur = 10;
    if (G.Icons && G.Icons.fillText) G.Icons.fillText(g, s, x, y); else g.fillText(s, x, y);
    g.shadowBlur = 0;
  }

  L.build = function () {
    const w = new G.World(LA.W, LA.D, 'lobby');
    w.lobby = true;
    const look = G.LobbyLook && G.LobbyLook.build ? G.LobbyLook : null;
    const refs = (w.lobbyRefs = { stations: {}, levers: {}, ring: null, ringBack: null, sign: null, board: null });
    const sh = (a) => [a[0] + O.x, a[1], a[2] + O.z, a[3] + O.x, a[4], a[5] + O.z];
    // what stops you: always a collider of the layout; drawn by this file only when there is no look
    const solid = (mk, x0, y0, z0, x1, y1, z1, o) => {
      const a = sh([x0, y0, z0, x1, y1, z1]);
      if (!look) return w.solid(mk, ...a, o);
      const c = w.addCollider(...a, { surf: mk === 'iron' ? 'metal' : mk.startsWith('wood') ? 'wood' : 'stone' });
      c.vis = true; c.mk = mk; return c;
    };
    const vis = (mk, x0, y0, z0, x1, y1, z1, o) => { if (!look) w.visual(mk, ...sh([x0, y0, z0, x1, y1, z1]), o); };
    const H = LA.hall, t = LA.wall, lf = LA.lift, rg = LA.range, sH = lf.shaftH;
    // floors (and a slab under all of them: nothing falls out of the hall)
    w.addCollider(H.x0 - 2 + O.x, -3, lf.z - lf.d / 2 - 2 + O.z, rg.x1 + 2 + O.x, -0.4, H.z1 + 2 + O.z);
    solid('floor', H.x0, -0.4, H.z0, H.x1, 0, H.z1, { uv: 2.5 });
    solid('floor', lf.gap.x0, -0.4, H.z0 - t, lf.gap.x1, 0, H.z0, { uv: 2.5 });
    solid('iron', lf.x - lf.w / 2, -0.4, lf.z - lf.d / 2, lf.x + lf.w / 2, 0, H.z0 - t, { uv: 1.5 });
    solid('floor', H.x1, -0.4, rg.gap.z0, H.x1 + t, 0, rg.gap.z1, { uv: 2.5 });
    solid('cobble', H.x1 + t, -0.4, rg.z0, rg.x1, 0, rg.z1, { uv: 2.5 });
    // the hall's walls, the gaps to the lift (north) and to the range (east), the ceiling
    solid('wall', H.x0 - t, 0, H.z0 - t, H.x0, H.h, H.z1 + t, { uv: 3 });
    solid('wall', H.x0 - t, 0, H.z1, H.x1 + t, H.h, H.z1 + t, { uv: 3 });
    solid('wall', H.x0 - t, 0, H.z0 - t, lf.gap.x0, H.h, H.z0, { uv: 3 });
    solid('wall', lf.gap.x1, 0, H.z0 - t, H.x1 + t, H.h, H.z0, { uv: 3 });
    solid('wall', lf.gap.x0, lf.gap.h, H.z0 - t, lf.gap.x1, H.h, H.z0, { uv: 3 });
    solid('wall', H.x1, 0, H.z0 - t, H.x1 + t, H.h, rg.gap.z0, { uv: 3 });
    solid('wall', H.x1, 0, rg.gap.z1, H.x1 + t, H.h, H.z1 + t, { uv: 3 });
    solid('wall', H.x1, rg.gap.h, rg.gap.z0, H.x1 + t, H.h, rg.gap.z1, { uv: 3 });
    solid('block', H.x0 - t, H.h, H.z0 - t, H.x1 + t, H.h + 0.6, H.z1 + t, { uv: 3 });
    // the shaft round the lift
    const lx0 = lf.x - lf.w / 2, lx1 = lf.x + lf.w / 2, lz0 = lf.z - lf.d / 2;
    // (drawn by the look, what stands there is the cage's barred sides, the rock well back: a grate, the way bars are)
    for (const c of [solid('rock', lx0 - t, 0, lz0 - t, lx0, sH, H.z0 - t, { uv: 3 }), solid('rock', lx1, 0, lz0 - t, lx1 + t, sH, H.z0 - t, { uv: 3 }),
      solid('rock', lx0 - t, 0, lz0 - t, lx1 + t, sH, lz0, { uv: 3 })]) if (look && c) c.tag = 'grate';
    solid('rock', lx0 - t, sH, lz0 - t, lx1 + t, sH + 0.5, H.z0 - t, { uv: 3 });
    // (and its south side from the hall's ceiling up: the hall's own wall ends there)
    { const c = solid('rock', lx0 - t, H.h, H.z0 - t, lx1 + t, sH + 0.5, H.z0, { uv: 3 }); if (look && c) c.tag = 'grate'; }
    // the range: its walls and roof
    solid('wall', H.x1 + t, 0, rg.z0 - t, rg.x1 + t, rg.h, rg.z0, { uv: 3 });
    { const ra = rg.rack, z1 = rg.z1 + t;
      solid('wall', H.x1 + t, 0, rg.z1, ra.ox0, rg.h, z1, { uv: 3 });
      solid('wall', ra.ox1, 0, rg.z1, rg.x1 + t, rg.h, z1, { uv: 3 });
      solid('wall', ra.ox0, ra.oh, rg.z1, ra.ox1, rg.h, z1, { uv: 3 });
      // (the rack: its floor, its sides, its back and its roof)
      solid('floor', ra.ox0, -0.4, rg.z1, ra.ox1, 0, z1, { uv: 2.5 });
      solid('floor', ra.x0, -0.4, z1, ra.x1, 0, ra.z1, { uv: 2.5 });
      solid('wall', ra.x0 - t, 0, z1, ra.x0, ra.h + 0.5, ra.z1 + t, { uv: 3 });
      solid('wall', ra.x1, 0, z1, ra.x1 + t, ra.h + 0.5, ra.z1 + t, { uv: 3 });
      solid('wall', ra.x0, 0, ra.z1, ra.x1, ra.h + 0.5, ra.z1 + t, { uv: 3 });
      solid('block', ra.x0, ra.h, z1, ra.x1, ra.h + 0.5, ra.z1, { uv: 3 }); }
    solid('wall', rg.x1, 0, rg.z0, rg.x1 + t, rg.h, rg.z1, { uv: 3 });
    solid('block', H.x1 + t, rg.h, rg.z0 - t, rg.x1 + t, rg.h + 0.5, rg.z1 + t, { uv: 3 });
    // the pillars, the stations and the levers. Drawn by the look, they stand as it draws them (its solids(): with them the winch,
    // the stores, the benches, the berms, the backstop and what stands out of the walls); else the layout's footprints
    const merit = !!(G.Meta && G.Meta.openTable);
    let fit = null;
    if (look && look.solids) { try { fit = look.solids(LA); } catch (e) { console.warn('lobby solids', e); } }
    if (fit && fit.length) {
      // (the masonry - pillars, buttresses, jambs - is a drawn face, and takes the marks laid along drawn faces; the things are not)
      const WOOD = /^(armory|codex|training|winch|crates?|barrels?|bench|backstop|range_crate|range_board|booth|screen|truss|beam|rack)$/, METAL = /^(bell|lever_|rail)/, MASON = /^(pillar|buttress|corbel|pier|\w+_jamb)$/;
      for (const b of fit) {
        const n = String(b[6] || ''); if (n === 'merit' && !merit) continue;
        const c = w.addCollider(b[0] + O.x, b[1], b[2] + O.z, b[3] + O.x, b[4], b[5] + O.z, { surf: WOOD.test(n) ? 'wood' : METAL.test(n) ? 'metal' : 'stone' });
        if (MASON.test(n)) { c.vis = true; c.mk = 'block'; }
      }
    } else {
      const ps = LA.pillarS / 2;
      for (const [x, z] of LA.pillars) {
        const c = w.addCollider(x - ps + O.x, 0, z - ps + O.z, x + ps + O.x, H.h, z + ps + O.z); c.vis = true; c.mk = 'block';
        if (!look) G.Props.pillarSquare(w, x + O.x, z + O.z, 0, H.h, LA.pillarS - 0.3, 'block');
      }
      for (const id in LA.stations) {
        const s = LA.stations[id]; if (id === 'merit' && !merit) continue;
        // (the guide's board stands against the south wall: its footprint is before the wall's face)
        const z0 = id === 'training' ? s.z - s.d : s.z - s.d / 2, z1 = id === 'training' ? s.z : s.z + s.d / 2;
        const c = w.addCollider(s.x - s.w / 2 + O.x, 0, z0 + O.z, s.x + s.w / 2 + O.x, s.h, z1 + O.z); c.vis = true; c.mk = 'block';
      }
      for (const k in rg.levers) { const v = rg.levers[k]; w.addCollider(v.x - 0.2 + O.x, 0, v.z - 0.2 + O.z, v.x + 0.2 + O.x, 1.15, v.z + 0.2 + O.z, { surf: 'metal' }); }
      // the range's booths: their counters at the line and the screens behind them
      const bo = rg.booths;
      if (bo) {
        for (const [z0, z1] of bo.at) solid('woodDark', bo.x0, 0, z0, bo.x1, bo.h, z1, { uv: 1.2 });
        for (const z of bo.walls) solid('woodDark', bo.wx0, 0, z - 0.06, bo.wx1, bo.wh, z + 0.06, { uv: 1.2 });
      }
    }
    if (look) {
      try { look.build(w, LA); } catch (e) { console.warn('lobby look failed', e); }
      if (!w.lightSources.length) {
        for (const [x, y, z, i, r] of [[0, 6.5, 0, 16, 24], [-11, 5, -9, 10, 16], [11, 5, -9, 10, 16], [-11, 5, 9, 10, 16], [11, 5, 9, 10, 16], [0, 5, lf.z, 10, 12], [30, 5, -5, 10, 18], [55, 5, -5, 10, 18], [80, 5, -5, 10, 18]]) w.addLight(x + O.x, y, z + O.z, { flame: 0, emit: false, intensity: i, range: r });
      }
    } else dress(w);
    // the stations drawn: the look's own, else plain ones (dress); their names hung over them
    for (const id in LA.stations) {
      const s = LA.stations[id]; if (id === 'merit' && !merit) continue;
      let o = null;
      if (G.LobbyLook && G.LobbyLook.station) { try { o = G.LobbyLook.station(id); } catch (e) { console.warn('lobby station', id, e); } }
      if (o) { o.position.set(s.x + O.x, 0, s.z + O.z); o.rotation.y = FACE[s.face] || 0; w.group.add(o); refs.stations[id] = o; }
      else if (!look) station(w, id, s);
      if (!(G.LobbyLook && G.LobbyLook.noLabels)) G.Props.label(w, `${s.icon} ${s.name}`, s.x + O.x, s.h + 0.75, s.z + O.z + (s.face === 'nz' ? -0.4 : 0), FACE[s.face] || 0, 2.4, { size: 70 });
    }
    for (const k in rg.levers) { const v = rg.levers[k]; refs.levers[k] = lever(w, v); }
    // the line to shoot from
    vis('trim', rg.line - 0.08, 0, rg.z0, rg.line + 0.08, 0.015, rg.z1, { uv: 1 });
    // the lift: a ring on its floor that fills while you stand on it, and the sign of the difficulty it goes down to
    {
      const R0 = lf.ring, mk = (op) => new THREE.MeshBasicMaterial({ color: 0xffc860, transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
      const back = new THREE.Mesh(new THREE.RingGeometry(R0 - 0.16, R0, 64, 1), mk(0.12)); back.rotation.x = -Math.PI / 2; back.position.set(lf.x + O.x, 0.025, lf.z + O.z); w.group.add(back);
      const ring = new THREE.Mesh(new THREE.RingGeometry(R0 - 0.16, R0, 64, 1, Math.PI / 2, -Math.PI * 2), mk(0.85)); ring.rotation.x = -Math.PI / 2; ring.position.set(lf.x + O.x, 0.03, lf.z + O.z);
      ring.geometry.setDrawRange(0, 0); w.group.add(ring);
      refs.ring = ring; refs.ringBack = back;
      const sg = lf.sign; refs.sign = board(w, sg.w, sg.w * 0.25, 1024, 256, false); refs.sign.m.position.set(sg.x + O.x, sg.y, sg.z + O.z);
      const bd = rg.board; refs.board = board(w, bd.w, bd.w * 0.19, 1024, 196, false); refs.board.m.position.set(bd.x + O.x, bd.y, bd.z + O.z); refs.board.m.rotation.y = -Math.PI / 2;
    }
    // nothing in the hall burns you (a brazier's flames are only light here)
    w.fireSpots = [];
    w.spawn = { x: LA.entry.x + O.x, y: 0, z: LA.entry.z + O.z, yaw: LA.entry.yaw };
    w.buildNav();
    // the title's camera: drifting slowly in the south-west of the hall, looking at the lift
    w.titleCam = (cam, tt) => {
      cam.position.set(O.x - 7 + Math.sin(tt * 0.05) * 4, 3.4 + Math.sin(tt * 0.09) * 0.4, O.z + 9 + Math.cos(tt * 0.04) * 1.4);
      cam.lookAt(O.x + Math.sin(tt * 0.03) * 1.5, 2.6, O.z + lf.z + 2);
    };
    drawSign(w); drawBoard(w);
    return w;
  };

  // the plain look of the hall, when there is no other (the lamps, the chandeliers, the banners of the difficulties cleared)
  function dress(w) {
    const PR = G.Props, H = LA.hall, rg = LA.range, lf = LA.lift, X = (x) => x + O.x, Z = (z) => z + O.z;
    // trim along the foot and the top of the walls, beams under the ceiling
    for (const [x0, z0, x1, z1] of [[H.x0, H.z0, H.x0 + 0.12, H.z1], [H.x1 - 0.12, H.z0, H.x1, H.z1], [H.x0, H.z1 - 0.12, H.x1, H.z1], [H.x0, H.z0, H.x1, H.z0 + 0.12]]) {
      w.visual('trim', X(x0), 0, Z(z0), X(x1), 0.35, Z(z1), { uv: 1 });
      w.visual('trim', X(x0), H.h - 0.4, Z(z0), X(x1), H.h - 0.2, Z(z1), { uv: 1 });
    }
    for (let z = H.z0 + 3; z < H.z1; z += 6) w.visual('woodDark', X(H.x0), H.h - 0.7, Z(z - 0.3), X(H.x1), H.h, Z(z + 0.3), { uv: 2 });
    // a runner of old red from the entry to the lift
    PR.rug(w, X(0), Z((H.z0 + LA.entry.z) / 2), 0.01, 3, LA.entry.z - H.z0, [0.36, 0.1, 0.08]);
    // the lift: an iron rim, chains up into the shaft, a winch over it
    for (const [x0, z0, x1, z1] of [[lf.x - lf.w / 2, lf.z - lf.d / 2, lf.x - lf.w / 2 + 0.2, H.z0 - 0.6], [lf.x + lf.w / 2 - 0.2, lf.z - lf.d / 2, lf.x + lf.w / 2, H.z0 - 0.6], [lf.x - lf.w / 2, lf.z - lf.d / 2, lf.x + lf.w / 2, lf.z - lf.d / 2 + 0.2]]) w.visual('brass', X(x0), 0, Z(z0), X(x1), 0.06, Z(z1), { uv: 1 });
    for (const [x, z] of [[-2.7, lf.z - 2.7], [2.7, lf.z - 2.7], [-2.7, lf.z + 2.6], [2.7, lf.z + 2.6]]) PR.chain(w, X(x), 0.05, Z(z), lf.shaftH - 0.4);
    w.visual('iron', X(-3), lf.shaftH - 1.4, Z(lf.z - 0.8), X(3), lf.shaftH - 0.8, Z(lf.z + 0.8), { uv: 1 });
    w.visual('woodDark', X(-3), lf.shaftH - 0.8, Z(lf.z - 3), X(3), lf.shaftH - 0.4, Z(lf.z + 2.9), { uv: 2 });
    // light: chandeliers over the hall, lamps on the walls, braziers at the lift's mouth, lamps down the range
    PR.chandelier(w, X(0), 4.7, Z(-2), H.h);
    PR.chandelier(w, X(0), 4.9, Z(7), H.h);
    for (const z of [-8, 0, 8]) PR.torch(w, X(H.x0), 2.9, Z(z), 'px');
    for (const z of [-9, 1, 10]) PR.torch(w, X(H.x1), 2.9, Z(z), 'nx');
    for (const x of [-3.5, 3.5, 12]) PR.torch(w, X(x), 2.9, Z(H.z1), 'nz');
    for (const x of [-10, 10]) PR.torch(w, X(x), 2.9, Z(H.z0), 'pz');
    PR.torch(w, X(lf.x - lf.w / 2), 3.2, Z(lf.z), 'px'); PR.torch(w, X(lf.x + lf.w / 2), 3.2, Z(lf.z), 'nx');
    for (const x of [-4.6, 4.6]) PR.brazier(w, X(x), 0, Z(H.z0 + 1.4), 1, false);
    for (const x of [24, 38, 52]) PR.torch(w, X(x), 3, Z(rg.z0), 'pz');
    for (const x of [31, 45]) PR.torch(w, X(x), 3, Z(rg.z1), 'nz');
    // the banners of the difficulties cleared, on the north wall (extra, nightmare and abyss: one each, with the highest of its own levels cleared)
    const D = G.Run.DIFFS, ex = G.Run.topExtra();
    const flags = ['easy', 'normal', 'hard'].filter((k) => G.Run.cleared(k)).map((k) => [D[k].col, D[k].name]);
    for (const [from, to] of [[1, 5], [6, 10], [11, 99]]) if (ex >= from) { const lk = G.Run.look({ id: 'extra', lv: Math.min(ex, to) }); flags.push([lk.col, lk.label]); }
    flags.forEach(([col, name], i) => {
      const x = H.x0 + 2 + i * 2.2;
      PR.banner(w, X(x), 6.2, Z(H.z0), 'pz', 2.8, col);
      PR.label(w, name, X(x), 3.05, Z(H.z0 + 0.25), 0, 1.6, { size: 64, color: col });
    });
  }
  // a station drawn plainly (no look)
  function station(w, id, s) {
    const X = (x) => x + s.x + O.x, Z = (z) => z + s.z + O.z, ry = FACE[s.face] || 0;
    const box = (mk, x0, y0, z0, x1, y1, z1, o) => w.visual(mk, X(x0), y0, Z(z0), X(x1), y1, Z(z1), o || { uv: 1 });
    if (id === 'stele') {
      box('trim', -0.9, 0, -0.4, 0.9, 0.3, 0.4);
      box('block', -0.7, 0.3, -0.25, 0.7, 2.6, 0.25, { uv: 1.2 });
      box('gold', -0.75, 2.6, -0.3, 0.75, 2.8, 0.3);
      box('gold', -0.5, 1.4, 0.25, 0.5, 1.45, 0.27);
    } else if (id === 'armory') {
      G.Props.weaponRack(w, X(0), Z(0), 0, false);
      box('woodDark', -0.5, 0, -1.6, 0.5, 0.12, 1.6);
    } else if (id === 'merit') {
      box('trim', -0.7, 0, -0.7, 0.7, 0.25, 0.7);
      box('block', -0.55, 0.25, -0.55, 0.55, 1.0, 0.55);
      box('brass', -0.6, 1.0, -0.6, 0.6, 1.2, 0.6);
    } else if (id === 'codex') {
      box('woodDark', -0.12, 0, -0.12, 0.12, 1.05, 0.12);
      box('woodDark', -0.45, 1.05, -0.4, 0.45, 1.15, 0.4);
      box('cloth', -0.32, 1.15, -0.25, 0.32, 1.22, 0.25);
    } else if (id === 'training') {
      for (const x of [-1.2, 1.1]) box('woodDark', x, 0, -0.5, x + 0.1, 2.9, -0.4);
      box('woodDark', -1.1, 1.0, -0.5, 1.1, 2.6, -0.44, { uv: 1.5 });
      box('cloth', -0.8, 1.3, -0.52, 0.8, 2.3, -0.5);
    } else if (id === 'bell') {
      for (const x of [-1.0, 1.0]) box('woodDark', x - 0.12, 0, -0.12, x + 0.12, 3.2, 0.12);
      box('woodDark', -1.2, 3.2, -0.15, 1.2, 3.45, 0.15);
      box('iron', -0.08, 2.95, -0.08, 0.08, 3.2, 0.08);
      w.deferred.push((grp) => {
        // a cast bell: crown, waist, the flared sound bow and its lip (turned from one profile, its inside hollow), a clapper hanging in it
        const pr = [[0, 0.64], [0.14, 0.63], [0.2, 0.58], [0.23, 0.46], [0.25, 0.32], [0.29, 0.18], [0.37, 0.07], [0.45, 0], [0.44, -0.03], [0.36, 0.02], [0.27, 0.14], [0.22, 0.3], [0.2, 0.46], [0.15, 0.56], [0, 0.58]];
        const b = new THREE.Mesh(new THREE.LatheGeometry(pr.map(([r, y]) => new THREE.Vector2(r, y)), 32), w.mats.brass);
        b.scale.setScalar(1.45); b.position.set(X(0), 2.02, Z(0)); grp.add(b);
        const cl = new THREE.Mesh(G.Props.PG.sph || new THREE.SphereGeometry(1, 12, 8), w.mats.iron); cl.scale.setScalar(0.09); cl.position.set(X(0), 2.12, Z(0)); grp.add(cl);
      });
    }
    void ry;
  }
  // a lever on its post: the handle swings to one notch per setting (refs.levers.kind / .power: { arm, n })
  function lever(w, v) {
    const g = new THREE.Group(); g.position.set(v.x + O.x, 0, v.z + O.z); g.rotation.y = FACE[v.face] || 0;
    const M = w.mats, PG = G.Props.PG;
    let o = null;
    if (G.LobbyLook && G.LobbyLook.lever) { try { o = G.LobbyLook.lever(); } catch (e) { console.warn('lobby lever', e); } }
    if (o) g.add(o);
    else {
      const post = new THREE.Mesh(PG.box, M.iron); post.scale.set(0.34, 1.0, 0.24); post.position.y = 0.5; g.add(post);
      const head = new THREE.Mesh(PG.box, M.brass); head.scale.set(0.42, 0.14, 0.3); head.position.y = 1.05; g.add(head);
    }
    const arm = new THREE.Group(); arm.position.set(0, 1.08, 0.12); g.add(arm);
    const rod = new THREE.Mesh(PG.cyl8, M.iron); rod.scale.set(0.03, 0.5, 0.03); rod.position.y = 0.25; arm.add(rod);
    const knob = new THREE.Mesh(PG.sph, M.brass); knob.scale.setScalar(0.07); knob.position.y = 0.52; arm.add(knob);
    w.group.add(g);
    return { g, arm };
  }

  // ---------------- the signs ----------------
  // the lift's mark, drawn as the hall's other signs are (line drawings on a 24 grid, js/lobby_bar.js): the cage on its cable, the way down
  const LIFT_ICON = ['M6.2 21V7.2h11.6V21', 'M4.4 21h15.2', 'M12 2.6v4.6', 'M12 10.2v7.2', 'M9.1 14.5 12 17.4l2.9-2.9'];
  function liftLine(b, s, y, size, col) {
    const g = b.g, W = b.c.width, IS = size * 1.12, GAP = size * 0.22, f = (z) => '900 ' + z + 'px ' + FONT;
    g.font = f(size); let wd = g.measureText(s).width; const room = W - 56 - IS - GAP;
    if (wd > room) { g.font = f(Math.floor(size * room / wd)); wd = g.measureText(s).width; }
    const x0 = (W - IS - GAP - wd) / 2;
    g.save(); g.translate(x0, y - IS / 2); g.scale(IS / 24, IS / 24);
    g.lineCap = 'round'; g.lineJoin = 'round'; g.shadowColor = col; g.shadowBlur = 10;
    for (const [c, lw] of [['rgba(8,6,4,0.9)', 3.6], [col, 2.1]]) { g.strokeStyle = c; g.lineWidth = lw; for (const d of LIFT_ICON) g.stroke(new Path2D(d)); g.shadowBlur = 0; }
    g.restore();
    g.textAlign = 'left'; g.fillStyle = col; g.shadowColor = col; g.shadowBlur = 10; g.fillText(s, x0 + IS + GAP, y); g.shadowBlur = 0; g.textAlign = 'center';
  }
  function drawSign(w) {
    const b = w && w.lobbyRefs && w.lobbyRefs.sign; if (!b) return;
    const R = G.Run, rd = resumeN && resumeD ? resumeD : null, D = rd ? R.DIFFS[rd.diff.id] : R.def(), col = R.look(rd ? rd.diff : null).col, sig = rd ? 'resume' + resumeN + ':' + rd.area + R.key(rd.diff) : R.key();
    if (b.sig === sig) return; b.sig = sig;
    plate(b, col);
    liftLine(b, rd ? `昇降機 — 続きから` : `昇降機 — ${R.label()}`, b.c.height * 0.42, 96, col);
    text(b, rd ? `${R.label(rd.diff)}　エリア ${rd.area}　乗って ${LIFT_T}秒で降下` : `乗って ${LIFT_T}秒で降下　全 ${D.areas} エリア`, b.c.width / 2, b.c.height * 0.78, 40, '#d8c8a8', 700);
    b.tex.needsUpdate = true;
  }
  function drawBoard(w) {
    const b = w && w.lobbyRefs && w.lobbyRefs.board; if (!b) return;
    const R = G.Run, hp = L.dummyHp(range.power), sig = range.kind + range.power + R.key();
    if (b.sig === sig) return; b.sig = sig;
    plate(b);
    text(b, `的：${KIND[range.kind].name}　強さ：エリア ${range.power} 相当（${R.label()}）`, b.c.width / 2, b.c.height * 0.38, 54, '#f0d890', 900);
    text(b, `HP ${U.fmt(hp)}${range.kind === 'armored' ? `　シールド ${U.fmt(Math.round(hp * ARMOR_SHIELD))}` : ''}　—　${KIND[range.kind].desc}`, b.c.width / 2, b.c.height * 0.74, 34, '#d8c8a8', 700);
    b.tex.needsUpdate = true;
  }

  // ---------------- the targets ----------------
  const ARMOR_FRONT = 0.6, ARMOR_SHIELD = 0.3;
  let dmats = null;
  const dmat = () => dmats || (dmats = {
    straw: new THREE.MeshStandardMaterial({ color: 0xb09a6a, roughness: 0.95 }),
    rope: new THREE.MeshStandardMaterial({ color: 0x6a5434, roughness: 0.9 }),
    plate: new THREE.MeshStandardMaterial({ color: 0x8a8a8e, roughness: 0.45, metalness: 0.8 }),
    weak: new THREE.MeshStandardMaterial({ color: 0x401008, emissive: 0xff5a20, emissiveIntensity: 1.6, roughness: 0.4 }),
  });
  // the forms a target is made in: its size (the sack man as he is, a big one, a small one; the one that flies hangs from the rail)
  const FORM = { man: 1, big: 1.35, small: 0.68, fly: 1, cart: 1 };
  // a target's body, facing +z (it is turned toward the line): userData.head = the middle of its head, userData.h = its height (both
  // before its size, userData.s); userData.body: the group its body is drawn in, when it is not the root (the one hung from the rail:
  // userData.hang, the joint it swings from, at the root)
  function dummyModel(kind, form) {
    if (G.LobbyLook && G.LobbyLook.dummy) { try { const o = G.LobbyLook.dummy(kind, form); if (o) return o; } catch (e) { console.warn('lobby dummy', e); } }
    const g = new THREE.Group(), PG = G.Props.PG, M = G.world.mats, D = dmat(), s = FORM[form] || 1;
    const add = (geo, mat, x, y, z, sx, sy, sz, rx) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.scale.set(sx, sy, sz); if (rx) m.rotation.x = rx; m.castShadow = true; m.receiveShadow = true; g.add(m); return m; };
    add(PG.cyl, M.iron, 0, 0.05, 0, 0.42, 0.1, 0.42);
    add(PG.cyl8, M.woodDark, 0, 0.45, 0, 0.06, 0.8, 0.06);
    add(PG.cyl, D.straw, 0, 1.1, 0, 0.34, 0.86, 0.28);
    add(PG.cyl8, M.woodDark, 0, 1.28, 0, 0.05, 0.05, 0.05).scale.set(0.95, 0.05, 0.05);
    for (const y of [0.82, 1.38]) add(PG.torus, D.rope, 0, y, 0, 0.35, 0.29, 0.6, Math.PI / 2);
    add(PG.sph, D.straw, 0, 1.68, 0, 0.19, 0.2, 0.19);
    if (kind === 'armored') {
      add(PG.box, D.plate, 0, 1.12, 0.27, 0.62, 0.72, 0.05);
      add(PG.box, D.plate, 0, 1.7, 0.17, 0.34, 0.16, 0.05);
    }
    if (kind === 'weak') { const q = add(PG.sph, D.weak, 0, 1.15, 0.27, 0.13, 0.13, 0.06); g.userData.weakMesh = q; g.userData.weak = V(0, 1.15, 0.3); }
    g.scale.setScalar(s);
    const ud = { head: 1.68, h: 1.9, s, weak: g.userData.weak, weakMesh: g.userData.weakMesh };
    if (form !== 'fly') { g.userData = ud; return g; }
    // (hung: the root at the rail, the body a chain's length under it)
    const root = new THREE.Group(), hang = new THREE.Group(); root.add(hang); hang.add(g); g.position.y = -(1.0 + ud.h);
    root.userData = Object.assign(ud, { body: g, hang });
    return root;
  }
  const dummies = [];
  function clearDummies() {
    for (const d of dummies) { d.alive = false; d.removed = true; if (d.holder.parent) d.holder.parent.remove(d.holder); d.shed(); }
    const el = G.enemies.list; for (let i = el.length - 1; i >= 0; i--) if (el[i].lobbyDummy) el.splice(i, 1);
    dummies.length = 0;
  }
  function spawnDummies() {
    clearDummies();
    const w = G.world; if (!w || !w.lobby) return;
    const rg = LA.range;
    rg.targets.forEach((s) => dummies.push(makeDummy(w, s, dummies.length)));
    (rg.movers || []).forEach((m) => dummies.push(makeDummy(w, m, dummies.length)));
  }
  // where a target that moves is at the time t (from when the targets were set up): x, z on the floor (the one that flies: its rail's
  // point, y the rail's height), and how it swings (the hung one: about x and z)
  function moverAt(m, t, o) {
    o.y = 0; o.rx = 0; o.rz = 0;
    if (m.kind === 'slide') { o.x = m.x; o.z = (m.z0 + m.z1) / 2 + (m.z1 - m.z0) / 2 * Math.sin(t * Math.PI * 2 / m.T); }
    else if (m.kind === 'come') {
      // (toward the line at its pace, a rest, back to the far end quicker, a rest)
      const L0 = Math.abs(m.x0 - m.x1), a = L0 / m.v, b = L0 / m.back, r = m.rest, n = a + b + 2 * r, c = ((t % n) + n) % n;
      const k = c < a ? c / a : c < a + r ? 1 : c < a + r + b ? 1 - (c - a - r) / b : 0, e = k * k * (3 - 2 * k);
      o.x = m.x0 + (m.x1 - m.x0) * (c < a ? k : e); o.z = m.z;
    } else {
      // (along the rail and back, easing at its ends; swung out by how it is pulled, and swaying across)
      const ph = t * Math.PI * 2 / m.T, u = Math.sin(ph);
      o.x = (m.x0 + m.x1) / 2 + (m.x1 - m.x0) / 2 * u; o.z = m.z; o.y = m.y;
      o.rz = -0.3 * Math.sin(ph * 2) + 0.05 * Math.sin(t * 1.7); o.rx = 0.22 * Math.sin(t * 0.9 + 0.6);
    }
    return o;
  }
  // (shared by every target: blowT, when you last struck one yourself, is kept on it by combat.js)
  const DUMMY_DEF = [0, ARMOR_FRONT].map((a) => ({ id: 'lobby_dummy', name: '練習用の的', plan: 'target', frontArmor: a }));
  const CHAIN_T = 8, BACK = 1.5;
  function makeDummy(w, s, i) {
    const kind = range.kind, form = s.form || 'man', mover = s.kind ? s : null, model = dummyModel(kind, form), ud = model.userData, sc = ud.s || 1;
    const hd = ud.head || 1.68, ht = ud.h || 1.9, hT = ht * sc, yaw = -Math.PI / 2;
    const at0 = mover ? moverAt(mover, 0, {}) : { x: s.x, z: s.z, y: 0 };
    const pos = V(at0.x + O.x, 0, at0.z + O.z), pos0 = pos.clone();
    const holder = new THREE.Group(); holder.position.set(pos.x, at0.y || 0, pos.z); holder.rotation.y = yaw; holder.add(model); w.group.add(holder);
    const hp = L.dummyHp(range.power), shield = kind === 'armored' ? Math.round(hp * ARMOR_SHIELD) : 0;
    // (the body's points in the frame of the group it is drawn in - its size in that frame, or not when the frame is the holder's - moved
    // with it every frame)
    // (y0: how high the body stands over the holder's foot - on a cart's bed)
    const body = ud.body || holder, inBody = !!ud.body, k = inBody ? 1 : sc, y0 = inBody ? 0 : ud.y0 || 0;
    const hl = [{ p: V(0, ht * 0.29 * k + y0, 0), r: 0.36 * sc, part: 'body' }, { p: V(0, ht * 0.58 * k + y0, 0), r: 0.4 * sc, part: 'body' }, { p: V(0, hd * k + y0, 0), r: 0.2 * sc, part: 'head' }];
    if (kind === 'weak') { const q = ud.weak || V(0, hd - 0.53, 0.3); hl.push({ p: q.clone().multiplyScalar(k).add(V(0, y0, 0)), r: 0.14 * sc, part: 'head' }); }
    const hitW = hl.map((h) => ({ w: V(), r: h.r, part: h.part, lp: h.p }));
    // (its body as a foe's is held: what a condition colours, coats and sways, what a sight or a mark lights through a wall. Its own
    // materials, or a fire on one would show on all)
    const EP = G.enemies.Enemy.prototype, skin = ud.pivot || body, own = new Map();
    skin.traverse((o) => { if (!o.isMesh || !o.material || Array.isArray(o.material)) return; let m = own.get(o.material); if (!m) { const k = o.material; m = k.clone(); m.onBeforeCompile = k.onBeforeCompile; m.customProgramCacheKey = k.customProgramCacheKey; own.set(k, m); } o.material = m; });
    const body3 = { group: skin, inner: (ud.pivot && ud.pivot.children[0]) || null, M: { all: [...own.values()] } };
    { const q = hitW.find((h) => h.part === 'head'), n = new THREE.Object3D(); n.position.copy(q.lp); body.add(n); q.n = n; }
    const T = {
      isEnemy: true, custom: true, alive: true, noBar: true, ignoreCount: true, noReward: true, isTarget: true, lobbyDummy: true,
      def: DUMMY_DEF[kind === 'armored' ? 1 : 0],
      st: {}, level: G.Run.enemyLv(range.power), hp, maxHp: hp, shield, maxShield: shield, radius: 0.45 * sc, height: hT, pos, vel: V(), yaw,
      centerRef: V(pos.x, hT * 0.55, pos.z), hitW, bloodColor: 0xc8b070, lastHitT: -10, flinch: 0, elRes: null,
      holder, figure: ud.body || model, model: body3, barToo: true, barNote: '', barLOS: false, seeT: i * 0.02, clk: 0, log: [], last: hp + shield, fallT: 0, idx: i, drawT: 0, mover, form, at: {},
      coat: EP.coat, condLook: EP.condLook, updateAura: EP.updateAura, pose: EP.pose, state: 'chase',
      centerPos() { return this.centerRef.clone(); }, knockback() {},
      remove() { this.removed = true; },
      take(n) { if (n > 0) this.log.push([GM().time, n]); },
      // where the body now is: its points, its middle, the board over it (under the one that flies)
      place() {
        const m = this.mover;
        if (m) {
          const a = moverAt(m, this.clk, this.at);
          holder.position.set(a.x + O.x, a.y, a.z + O.z);
          if (ud.hang) ud.hang.rotation.set(a.rx, 0, a.rz);
        }
        const px = this.pos.x, pz = this.pos.z;
        holder.updateMatrixWorld(true);
        for (const h of hitW) h.w.copy(h.lp).applyMatrix4(body.matrixWorld);
        if (inBody) this.pos.set(hitW[0].w.x, Math.max(0, hitW[0].w.y - ht * 0.29), hitW[0].w.z); else this.pos.set(holder.position.x, 0, holder.position.z);
        if (m) this.vel.set((this.pos.x - px) * 60, 0, (this.pos.z - pz) * 60);
        this.centerRef.copy(hitW[1].w).lerp(hitW[0].w, 0.3);
      },
      // one that stands, drawn or thrown somewhere as a foe is: all of it goes along - what is seen, what is hit, its bar -, and BACK s after
      // the last of it, it slides home again. (One on rails or a chain is held by it)
      hauled(dt) {
        const at = holder.position, dx = this.pos.x - this.lx, dz = this.pos.z - this.lz;
        if (Math.abs(dx) + Math.abs(dz) > 1e-4) { at.x += dx; at.z += dz; this.backT = BACK; }
        else if (this.backT > 0) { this.backT -= dt; return; }
        else {
          const hx = pos0.x - at.x, hz = pos0.z - at.z, l = Math.hypot(hx, hz); if (l < 1e-4) return;
          const q = Math.min(1, 5 * dt / l); at.x += hx * q; at.z += hz * q;
        }
        this.place(); this.lx = this.pos.x; this.lz = this.pos.z;
      },
      // what it has in the scene and on the screen, given back
      shed() {
        if (this._coatK) this.coat(null); if (this._daub) { G.scene.remove(this._daub); this._daub = null; }
        if (this.bar) { this.bar.el.style.display = 'none'; if (this.bar.el._s) this.bar.el._s.display = 'none'; this.bar.used = false; this.bar = null; }
        for (const m of body3.M.all) m.dispose();
      },
      update(dt) {
        if (this.removed) return;
        this.alive = true;
        G.combat.updateStatus(this, dt);
        // (one that moves does so as a foe would: held while stunned or frozen, slower while slowed, still while time stands)
        { const ts = GM().enemyTimeScale; if (this.mover) this.clk += dt * (ts === undefined ? 1 : ts) * G.combat.speedMul(this); }
        if ((this.seeT -= dt) <= 0) { this.seeT = 0.2; const P = G.player; this.barLOS = !!(P && G.world.los(P.eyePos ? P.eyePos() : V(P.pos.x, P.pos.y + 1.6, P.pos.z), this.centerRef)); }
        const tot = Math.max(0, this.hp) + this.shield;
        if (tot < this.last - 1e-6) this.take(this.last - tot);
        this.last = tot;
        const now = GM().time; while (this.log.length && now - this.log[0][0] > 5) this.log.shift();
        // knocked over: back, and up again
        if (this.fallT > 0) { this.fallT = Math.max(0, this.fallT - dt); const q = this.fallT > 0.55 ? (0.9 - this.fallT) / 0.35 : this.fallT / 0.55; this.figure.rotation.x = -1.2 * Math.sin(Math.min(1, q) * Math.PI / 2); }
        else this.figure.rotation.x = Math.sin(now * 30) * 0.04 * this.flinch;
        this.flinch = Math.max(0, this.flinch - dt * 3);
        if (ud.weakMesh) ud.weakMesh.material.emissiveIntensity = 1.3 + Math.sin(now * 4) * 0.5;
        if (this.mover) this.place(); else this.hauled(dt);
        this.condLook(dt); this.pose(dt);
        this.drawT -= dt; if (this.drawT <= 0) { this.drawT = 0.15; drawDps(this); }
      },
      // it takes the blow that would have killed it, goes over and stands again full: down for that frame, so that all a kill sets off
      // goes off (combat.js killEnemy: no reward, no count, no record). What those effects kill in turn sets theirs off only within
      // CHAIN_T s of a blow of your own - the targets never run out, so a blast or a fire would hand itself on for ever
      die() {
        this.take(this.last - this.shield);
        this.hp = this.maxHp; this.shield = this.maxShield; this.last = this.hp + this.shield; this.fallT = 0.9;
        G.fx.dmgNum(this.centerPos().add(V(0, 0.9, 0)), '撃破', 'shield');
        G.sfx.impact && G.sfx.impact(this.centerPos(), 'wood');
        if (GM().time - Math.max(DUMMY_DEF[0].blowT || -99, DUMMY_DEF[1].blowT || -99) > CHAIN_T) { if (G.Priest && G.Priest.is()) G.Priest.onKill(); if (G.Engineer && G.Engineer.is()) G.Engineer.gain(G.Engineer.killGain()); return false; } // (信仰 hands nothing on: every fall gives it)
        this.alive = false;
        return true;
      },
    };
    T.place(); T.lx = T.pos.x; T.lz = T.pos.z; T.backT = 0;
    G.enemies.add(T);
    drawDps(T);
    return T;
  }
  function dps(T) {
    if (!T.log.length) return { dps: 0, sum: 0 };
    const now = GM().time, sum = T.log.reduce((a, e) => a + e[1], 0), span = Math.min(5, Math.max(1, now - T.log[0][0]));
    return { dps: sum / span, sum };
  }
  // (over its bar, while there is anything to tell)
  function drawDps(T) { const d = dps(T); T.barNote = d.sum > 0 ? `毎秒 ${U.fmt(d.dps)}　5秒の合計 ${U.fmt(d.sum)}` : ''; }
  L.dummies = () => dummies;
  L.dps = dps; // (what a target's board shows: per second over the last 5 s, and their sum)
  L.range = () => Object.assign({}, range);
  L.setRange = function (o) {
    rangeTo(o); if (Object.keys(o).length) { try { localStorage.setItem(RKEY, JSON.stringify(range)); } catch (e) { /* no storage: for this page only */ } }
    const w = G.world; if (!L.active) return;
    ammoRule();
    const lv = w.lobbyRefs.levers;
    if (lv.kind) lv.kind.arm.rotation.x = -0.6 + KINDS.indexOf(range.kind) * 0.6;
    if (lv.power) lv.power.arm.rotation.x = -0.9 + POWERS.indexOf(range.power) * 0.6;
    drawBoard(w); spawnDummies();
  };

  // ---------------- the lift ----------------
  const LIFT_T = 2;
  // the run left part-way (the record last played, while it is still under way): the lift goes on with it, until a depth is chosen at
  // the stele (L.setDiff) - then it starts a new run. Not in a shared game.
  let resumeN = 0, resumeD = null;
  const resumeText = () => (resumeD ? `${G.Run.label(resumeD.diff)}・エリア ${resumeD.area}` : '');
  L.refreshResume = function () {
    resumeN = 0; resumeD = null;
    if (L.hooks.descend || (L.hooks.canResume && !L.hooks.canResume())) return 0;
    const s = G.save.data.settings, n = s ? s.hallSlot | 0 : 0, d = n && !G.Tabs.busy(n) ? GM().loadRun(n) : null; // (one being played in another tab: not gone on with here, tabs.js)
    if (d) { const df = d.run && d.run.diff && G.Run.DIFFS[d.run.diff.id] ? d.run.diff : { id: 'normal', lv: 0 }; resumeN = n; resumeD = { area: d.area, diff: df }; }
    return resumeN;
  };
  L.resumeSlot = () => resumeN;
  // (again after what may be gone on with has changed - the seams of a game with others set or let go: the sign painted anew if so)
  L.refreshSign = function () { const n = resumeN; L.refreshResume(); if (L.active && n !== resumeN) drawSign(G.world); };
  G.on('tabs', () => L.refreshSign());
  // a depth chosen by hand at the stele (lobby_stele.js): kept for the next time in the hall, and it means a new run, not the one left
  // part-way (a shared game's depth, set from the room, is not kept so)
  L.keepDiff = function () {
    const s = G.save.data.settings; if (!s) return;
    s.hallDiff = { id: G.Run.cur.id, lv: G.Run.cur.lv }; if (!L.hooks.descend) s.hallSlot = 0; G.save.write();
    resumeN = 0; resumeD = null; if (L.active) drawSign(G.world);
  };
  const lift = { on: false, t: 0, going: false, hold: false, msg: '', notch: 0 };
  const onLift = () => {
    const p = P().pos, lf = LA.lift, x = p.x - O.x, z = p.z - O.z;
    return Math.abs(x - lf.x) < lf.w / 2 - 0.2 && z > lf.z - lf.d / 2 + 0.2 && z < LA.hall.z0 - LA.wall - 0.1 && p.y < 1.2;
  };
  // the count heard as the winch taking up its chain (audio.js A.lift): a notch each eighth of the way after the first, a little higher
  // each time; full, the brake's catch; the count let go part-way (stepped off, or - in a shared game - waiting on the others again), the
  // drum running back. lift.notch: the last notch heard (0: none)
  const liftSnd = (kind, i) => { if (G.sfx.lift) G.sfx.lift(kind, i); };
  function liftTick(dt) {
    const on = onLift();
    if (on !== lift.on) { lift.on = on; lift.t = 0; lift.hold = false; if (L.hooks.onBoard) L.hooks.onBoard(on); if (on) G.sfx.ui('click'); }
    let k = 0;
    if (on && !lift.going && !lift.hold) {
      const ok = L.hooks.canDescend ? L.hooks.canDescend() : true;
      if (ok === true) {
        lift.t += dt; k = Math.min(1, lift.t / LIFT_T);
        G.ui.holdRing(k, null, { center: Math.max(0, LIFT_T - lift.t).toFixed(1), label: resumeN ? `続きから降下まで — ${resumeText()}` : `降下まで — ${G.Run.label()}` });
        const n = Math.min(7, Math.floor(k * 8));
        if (n > lift.notch && lift.t < LIFT_T) { lift.notch = n; liftSnd('tick', n); }
        if (lift.t >= LIFT_T) { lift.notch = 0; liftSnd('full'); L.descend(); }
      } else { lift.t = 0; if (ok !== '') G.ui.holdRing(0, null, { center: '…', label: typeof ok === 'string' ? ok : '出発待ち' }); }
    } else if (on && lift.hold) G.ui.holdRing(0, null, { center: '↩', label: '降りるとカウントをリセット' });
    if (lift.notch && !lift.going && lift.t === 0) { lift.notch = 0; liftSnd('back'); }
    if (lift.going) { k = 1; lift.notch = 0; }
    const r = G.world.lobbyRefs.ring; if (r) { const n = r.geometry.index ? r.geometry.index.count : 0; r.geometry.setDrawRange(0, Math.floor(n * k / 6) * 6); }
  }
  // leave now (the lift's count ran out; also what a shared game's "all go down" may call)
  L.descend = function () {
    if (lift.going) return;
    noteOrder();
    if (L.hooks.descend) { lift.going = true; L.hooks.descend(); return; }
    const gm = GM(), free = gm.firstEmptySlot();
    L.refreshResume();
    if (resumeN) return depart(resumeN, true); // (the run left part-way: the lift goes on with it)
    if (free) return depart(free);
    // all three records are taken: asked now, which gives way (13.5)
    lift.going = true;
    openUI(() => G.ui.slotForNew((s) => { G.ui.clearScreen(); gm.state = 'playing'; lift.going = false; depart(s); }, () => { lift.going = false; lift.hold = true; closeUI(); }));
  };
  L.liftState = () => ({ on: lift.on, t: lift.t, going: lift.going });
  // (the hall is left, whichever way: game.js setWorld)
  L.left = function (w) { clearDummies(); if (G.LobbyLook && G.LobbyLook.leave) G.LobbyLook.leave(w); };
  L.resetLift = function () { lift.going = false; lift.t = 0; lift.hold = lift.on; };
  function depart(slot, resume) {
    const gm = GM(), fade = document.getElementById('fade');
    lift.going = true; gm.transitioning = true;
    G.ui.holdRing(1, 'done', { label: '降下！' });
    if (G.sfx.mech) G.sfx.mech('boltFwd', 0, 1.4);
    if (G.sfx.rumble) G.sfx.rumble(1, 0.8);
    if (G.sfx.whoosh) G.sfx.whoosh(1.0, 0.7);
    P().addShake(0.3);
    fade.classList.add('on');
    setTimeout(() => {
      gm.transitioning = false;
      if (!L.active) { fade.classList.remove('on'); lift.going = false; return; }
      clearDummies(); noteOrder();
      if (resume && gm.loadRun(slot)) gm.continueRun(slot); else gm.startRun(Object.assign({}, G.Run.cur), slot);
      gm.transitioning = true;
      (gm._warmP || Promise.resolve()).then(() => { gm.transitioning = false; fade.classList.remove('on'); });
    }, 700);
  }

  // ---------------- the stations ----------------
  const RC = '#d8b070';
  function openUI(fn) { const gm = GM(); if (gm.state === 'playing') { gm.state = 'modal'; G.input.exitLock(); } G.sfx.ui('open'); fn(); }
  function closeUI() { G.ui.clearScreen(); refog(); L.refreshKit(); if (L.active) { L.refreshResume(); drawSign(G.world); } const gm = GM(); if (L.active && gm.state !== 'playing') gm.resume(); }
  // the fog as the hall has it (the difficulty screen's hidden mode thickens it: ui.js applyLevel)
  function refog() {
    const gm = GM(), f = G.scene && G.scene.fog; if (!f || gm._fogBase === undefined) return;
    const q = (gm.QP && (gm.QP[G.save.data.settings.quality] || gm.QP.high)) || { fogK: 1 };
    f.density = gm._fogBase * q.fogK; f._b = undefined;
  }
  L.closeUI = closeUI;
  const ST = {
    // (its screen and its card: js/lobby_stele.js)
    stele: {
      info: () => L.stele.info(),
      use: () => L.stele.open(),
    },
    armory: {
      info: () => { const c = G.Classes && G.Classes.of(P().cls); return { cat: c ? `今のクラス：${c.icon} ${c.name}` : '', desc: 'クラスを変更する', action: '開く' }; },
      use: () => openUI(armory),
    },
    merit: {
      info: () => ({ cat: '功績', desc: '次の出発を強化', action: '開く' }),
      use: () => openUI(() => G.Meta.openTable(closeUI)),
    },
    codex: {
      info: () => ({ cat: '図鑑と記録', desc: '', action: '読む' }),
      use: () => openUI(() => G.codex.open(closeUI)),
    },
    training: {
      info: () => ({ icon: L.ICON && L.ICON.guide ? `<i class="gd-ic">${L.ICON.guide}</i>` : undefined, cat: '手引き', desc: '操作とランの流れを見直す', action: '読む' }),
      use: () => openUI(() => G.Guide.menu(closeUI)),
    },
    bell: {
      info: () => ({ cat: 'フレンド', desc: 'フレンドへの参加・招待・名前の変更', action: '鳴らす' }),
      use: () => { if (L.hooks.bell) return L.hooks.bell(); openUI(bellMenu); },
    },
    lever_kind: {
      name: '的の種類のレバー', icon: '🎯',
      info: () => { const n = KINDS[(KINDS.indexOf(range.kind) + 1) % KINDS.length]; return { cat: `今：${KIND[range.kind].name}`, desc: KINDS.map((k) => `${k === range.kind ? '▶ ' : '・'}${KIND[k].name}：${KIND[k].desc}`).join('<br>'), action: `${KIND[n].name}にする`, k: range.kind }; },
      use: () => { pull('kind'); L.setRange({ kind: KINDS[(KINDS.indexOf(range.kind) + 1) % KINDS.length] }); },
    },
    lever_power: {
      name: '的の強さのレバー', icon: '💪',
      info: () => { const n = POWERS[(POWERS.indexOf(range.power) + 1) % POWERS.length]; return { cat: `今：エリア ${range.power} 相当（HP ${U.fmt(L.dummyHp(range.power))}）`, desc: '', action: `エリア ${n} 相当にする`, k: range.power + G.Run.key() }; },
      use: () => { pull('power'); L.setRange({ power: POWERS[(POWERS.indexOf(range.power) + 1) % POWERS.length] }); },
    },
  };
  // the firing range as one screen (both levers' settings at once; also what the list's 'range' opens)
  ST.range = {
    name: '試し撃ちの場', icon: '🎯',
    info: () => ({ cat: `的：${KIND[range.kind].name}／エリア ${range.power} 相当`, desc: '', action: '選ぶ' }),
    use: () => openUI(rangeMenu),
  };
  L.RANGE = { KINDS, KIND, POWERS }; // (the hall's screen of it: js/hallui.js)
  // the rack (武器棚): what the codex holds, worn here only (js/armory.js). L.loaned: the kit in hand is the rack's, not the class's own -
  // nothing of it is kept for the run (hallkit.js, the order above), and the next kit dealt ends it
  L.loaned = false;
  ST.rack = {
    name: '武器棚', icon: '🗄️',
    info: () => ({ cat: L.loaned ? '棚の装備で試している' : '図鑑の装備を試す', desc: '降下時に初期装備へ戻る', action: '開く', k: L.loaned ? 1 : 0 }),
    use: () => openUI(() => { if (G.Armory) G.Armory.open(closeUI); else closeUI(); }),
  };
  function rangeMenu() {
    if (G.HallUI) return G.HallUI.range(closeUI);
    const kinds = KINDS.map((k) => ({ icon: k === range.kind ? '▶' : '🎯', label: `的：${KIND[k].name}`, sub: KIND[k].desc, onPick: () => { pull(); L.setRange({ kind: k }); rangeMenu(); } }));
    const pows = POWERS.map((n) => ({ icon: n === range.power ? '▶' : '💪', label: `強さ：エリア ${n} 相当`, sub: `HP ${U.fmt(L.dummyHp(n))}（${G.Run.label()}）`, onPick: () => { pull(); L.setRange({ power: n }); rangeMenu(); } }));
    G.ui.choice('🎯 試し撃ちの場', '', kinds.concat(pows), closeUI);
  }
  function pull() { if (G.sfx.mech) G.sfx.mech('boltBack', 0, 0.9); else G.sfx.ui('click'); }
  L.STATIONS = ST;
  // the stations as a list: { id, name, icon, pos (in the world, on the floor), open() } - lift, stele, armory, merit (only with a table to
  // open), codex, range, training, bell. open() does what using it does: the lift leaves, the others open their screens
  Object.defineProperty(L, 'stations', { get: () => {
    const lf = LA.lift, rg = LA.range, S = LA.stations, out = [];
    const st = (id) => ({ id, name: S[id].name, icon: S[id].icon, pos: L.toWorld(S[id].x, 0, S[id].z), open: () => L.open(id) });
    out.push({ id: 'lift', name: '昇降機', icon: '⬇️', pos: L.toWorld(lf.x, 0, lf.z), open: () => { if (L.active) L.descend(); } });
    out.push(st('stele'), st('armory'));
    if (G.Meta && G.Meta.openTable) out.push(st('merit'));
    out.push(st('codex'));
    out.push({ id: 'range', name: ST.range.name, icon: ST.range.icon, pos: L.toWorld(rg.line, 0, (rg.z0 + rg.z1) / 2), open: () => L.open('range') });
    out.push({ id: 'rack', name: ST.rack.name, icon: ST.rack.icon, pos: L.toWorld((rg.rack.x0 + rg.rack.x1) / 2, 0, rg.rack.z1 - 1), open: () => L.open('rack') });
    out.push(st('training'), st('bell'));
    return out;
  } });
  // the candidates for the "use" prompt (game.js updateInteraction)
  L.consider = function (consider) {
    if (!L.active || lift.going) return;
    for (const id in LA.stations) {
      const s = LA.stations[id]; if (id === 'merit' && !(G.Meta && G.Meta.openTable)) continue;
      const y = id === 'training' ? 1.7 : id === 'bell' ? 2.2 : Math.min(1.4, s.h * 0.75);
      const z = id === 'training' ? s.z - 0.55 : s.z;
      // (a long one, from anywhere along its face: points along it, as far as its span)
      const along = s.span ? [-s.span, 0, s.span] : [0], ax = s.face === 'px' || s.face === 'nx';
      for (const a of along) consider(V(s.x + (ax ? 0 : a) + O.x, y, z + (ax ? a : 0) + O.z), id === 'training' || id === 'bell' ? 1.3 : 1.0, { type: 'lobby', id, prompt: L.prompt }, 3.8);
    }
    const lv = LA.range.levers;
    consider(V(lv.kind.x + O.x, 1.1, lv.kind.z + O.z), 0.55, { type: 'lobby', id: 'lever_kind', prompt: L.prompt }, 3.2);
    consider(V(lv.power.x + O.x, 1.1, lv.power.z + O.z), 0.55, { type: 'lobby', id: 'lever_power', prompt: L.prompt }, 3.2);
    // (the rack: the guns hung on its back wall)
    const ra = LA.range.rack; consider(V((ra.x0 + ra.x1) / 2 + O.x, 1.55, ra.z1 - 0.25 + O.z), 1.5, { type: 'lobby', id: 'rack', prompt: L.prompt }, 4.2);
  };
  L.prompt = function (best, I) {
    const id = best.id, st = ST[id], s = LA.stations[id] || st, inf = st.info();
    G.ui.showInteract({ key: 'lobby_' + id + (inf.k || '') + inf.cat, icon: inf.icon || s.icon, name: s.name, rc: inf.rc || RC, cat: inf.cat, desc: inf.desc, stats: inf.stats, note: inf.note, action: inf.action });
    if (I.hit('interact')) { if (G.Guide) G.Guide.used(id); st.use(); }
  };
  L.open = function (id) { const st = ST[id]; if (st && L.active) { if (G.Guide) G.Guide.used(id); st.use(); } };

  // the difficulty the lift goes down to (also how a shared game sets the host's)
  L.setDiff = function (d) {
    G.Run.set(d.id, d.lv);
    const gm = GM(); if (gm.run && L.active) gm.run.diff = Object.assign({}, G.Run.cur);
    if (L.active) { drawSign(G.world); drawBoard(G.world); spawnDummies(); G.ui.setArea('降下口', AREA_SUB); if (P() && G.Flask) P().flask = G.Flask.max(); } // (the flask full in the hall, whatever is set)
    if (L.hooks.onDiff) L.hooks.onDiff(Object.assign({}, G.Run.cur));
  };
  // the bench: one screen, two tabs (js/hallui.js) - the classes, their kits and branches
  function armory(cur) {
    const meta = G.Meta && G.Meta.openClass;
    const tabs = meta && G.HallUI ? G.HallUI.benchTabs((id, c) => (id === 'tree' ? G.Meta.openClass(c, closeUI, { tabs }) : armory(c))) : null;
    const ex = meta && !tabs ? { label: 'クラスの強化', onClick: (c) => G.Meta.openClass(c, armory) } : null;
    G.Classes.select((id) => { L.setClass(id); closeUI(); const c = G.Classes.of(id); G.ui.toast(`${c.icon} ${c.name}の初期装備に変更`, 'good'); }, closeUI, { look: 'solid', goText: 'にする', extra: ex, tabs, cur: typeof cur === 'string' ? cur : null });
  }
  function bellMenu() {
    G.ui.choice('🔔 フレンドの鐘', '鐘は鳴らない。', [{ icon: '↩', label: '戻る', onPick: closeUI }], closeUI);
  }

  // ---------------- your class (and what you carry) ----------------
  // the kit as the run will start with it: the class's, and what the merit table adds to it (meta.js M.kit; its once-a-run gifts - the
  // coins, the first boon - are the run's, not given here). kitSig: what it was dealt from, to deal it again when that changes
  const kitSig = () => { const M = G.Meta; return JSON.stringify([P().cls, M && M.kitOf ? M.kitOf(P().cls) : 0]); };
  let kitWas = '';
  function kit() {
    const Pl = P();
    L.loaned = false; // (what the rack lent is given back: js/armory.js)
    Pl.resetRun();
    if (G.Meta && G.Meta.kit) G.Meta.kit(Pl, { hall: true });
    // (the class's kit as it was kept since its last run - the armour's enchantments, where things lie - or dealt now and kept: hallkit.js)
    if (G.HallKit) G.HallKit.dress(Pl);
    L.applyOrder(Pl); orderDealt();
    kitWas = kitSig();
    Pl.devMods = range.inf ? { infAmmo: 1 } : {};
    Pl.recalc(); Pl.hp = Pl.stats.maxHp;
    // (the class's stand at the bench marked as the one worn)
    { const so = G.world && G.world.lobbyRefs && G.world.lobbyRefs.stations.armory; if (so && so.userData.setCur) so.userData.setCur(Pl.cls); }
    if (G.abilities.clearUltAuras) G.abilities.clearUltAuras();
    G.combat.clearLaid();
    for (const s of Pl.skills) if (s) { s.cd = G.abilities.isUlt && G.abilities.isUlt(s) ? Math.min(s.cd || 0, HALL_CD) : 0; if (s.maxCharges) s.charges = s.maxCharges; }
    G.weapons.dirty = true;
  }
  L.setClass = function (id) {
    if (!G.Classes || !G.Classes.BY[id]) return;
    const Pl = P(), gm = GM();
    if (L.active && G.HallKit) G.HallKit.keep(); // (what the class put away carried, kept for it: hallkit.js)
    Pl.cls = id; G.Classes.remember(id);
    if (L.active) {
      if (gm.run) gm.run.cls = id;
      kitInHand();
    }
    if (L.hooks.onClass) L.hooks.onClass(id);
  };
  function kitInHand() {
    kit();
    G.weapons.equip(true); G.weapons.hidden(false);
    G.ui.refreshWeapon(); G.ui.refreshItems(); if (G.ui.buildAbilityRow) G.ui.buildAbilityRow();
  }
  // the kit dealt again when what it is made from changed (a purchase or a choice at the merit table or the bench's kit screen): spec 13.6
  L.refreshKit = function () { if (L.active && kitSig() !== kitWas) kitInHand(); };
  // the kit put on again from what is kept (another page of the same save changed it: hallkit.js)
  L.redeal = function () { if (L.active) kitInHand(); };

  // ---------------- the order you set out here, kept for the run ----------------
  // Which skill sits in which slot and which gun on which key, as last set out here, is kept for each class (save lobbyOrder) and given
  // to the run's first kit (game.js GM.startRun) and to the kit dealt here. Only the order: what you hold is the kit. Only what is set out
  // here is kept (the kit as dealt, rearranged): a swap made in a run is not.
  const ordData = () => { const d = G.save.data; const o = d.lobbyOrder; return o && typeof o === 'object' && !Array.isArray(o) ? o : (d.lobbyOrder = {}); };
  const arrOf = (Pl) => ({ s: Pl.skills.slice(1).map((s) => (s ? s.id : null)), w: G.weapons.gunSlots().map((t) => (t ? t.id : null)) });
  const setOf = (a) => [a.s.filter(Boolean).sort().join(), a.w.filter(Boolean).sort().join()].join('|');
  let ordWas = '', ordSet = '';
  L.applyOrder = function (Pl) {
    const o = Pl && ordData()[Pl.cls]; if (!o) return;
    if (Array.isArray(o.s)) {
      const sk = Pl.skills, n = sk.length, held = sk.slice(1), out = new Array(n - 1).fill(null);
      // the remembered skills held now, each into its slot; the rest into its own slot of the kit if that is free, else the first free one
      o.s.forEach((id, i) => { if (!id || i >= n - 1) return; const k = held.findIndex((s) => s && s.id === id); if (k >= 0) { out[i] = held[k]; held[k] = null; } });
      held.forEach((s, i) => { if (!s) return; if (!out[i]) { out[i] = s; held[i] = null; } });
      for (const s of held) { if (!s) continue; const f = out.indexOf(null); if (f >= 0) out[f] = s; }
      for (let i = 1; i < n; i++) sk[i] = out[i - 1];
    }
    if (Array.isArray(o.w)) {
      const left = Pl.weapons.slice(), g = [0, 1].map((k) => { const id = o.w[k]; const j = id ? left.findIndex((w) => w.id === id) : -1; return j >= 0 ? left.splice(j, 1)[0] : null; });
      Pl.wOrder = [g[0], g[1], 'm'];
      const o2 = G.weapons.order(), first = o2[0] && o2[0] !== 'm' ? o2[0] : null;
      if (first && Pl.weapons.indexOf(first) >= 0) Pl.wIdx = Pl.weapons.indexOf(first);
    }
  };
  // the order as it stands, kept when it is the kit as dealt set out anew (not while something of it is put away or swapped for another)
  function noteOrder() {
    if (!L.active || L.loaned) return; // (not what the rack lent: js/armory.js)
    const a = arrOf(P()), j = JSON.stringify(a);
    if (j === ordWas || setOf(a) !== ordSet) return;
    ordWas = j;
    ordData()[P().cls] = a; G.save.write();
  }
  function orderDealt() { const a = arrOf(P()); ordWas = JSON.stringify(a); ordSet = setOf(a); }

  // ---------------- the rules of the hall (13.8) ----------------
  // With the range's クールタイムなし (off by default) every wait after a use is HALL_CD seconds at most here: the skills (a charge skill gets one charge back a second), the ultimate, the
  // grapple, the pile driver, the guard's gauge (full again once nothing has been blocked for that long). Shorter ones are left as they are.
  // The HUD's rings measure against it too (ui.js L.cdCap). The run starts from nothing of it: Player.resetRun (game.js startRun)
  const HALL_CD = 1;
  L.HALL_CD = HALL_CD;
  L.cdCap = (max) => (L.active && range.nocd ? Math.min(max, HALL_CD) : max);
  // the guns: as in a run, unless the range's 弾を減らさない is on
  function ammoRule() {
    const Pl = P(), on = !!(Pl.devMods && Pl.devMods.infAmmo);
    if (on === range.inf) return;
    const m = Object.assign({}, Pl.devMods); if (range.inf) m.infAmmo = 1; else delete m.infAmmo;
    Pl.devMods = m; Pl.recalc();
  }
  function rules() {
    const Pl = P();
    if (Pl.hp < Pl.stats.maxHp) Pl.hp = Pl.stats.maxHp;
    ammoRule();
    if (!range.nocd) return;
    for (const s of Pl.skills) if (s && s.cd > HALL_CD) s.cd = HALL_CD;
    if (Pl.grappleCd > HALL_CD) Pl.grappleCd = HALL_CD;
    if (Pl.pileCd > HALL_CD) Pl.pileCd = HALL_CD;
    const gd = G.weapons.gd; if (gd && gd.g < 1 && gd.rest > HALL_CD) gd.g = 1;
  }
  // the throwables are not used up here (abilities.js A.grenSpend)
  { const A = G.abilities, gs = A && A.grenSpend; if (gs) A.grenSpend = function (id) { if (L.active) return; return gs.call(this, id); }; }
  // nothing done here is written into the codex (a reaction set off on a target, the kit put on at the bench: util.js save.mark)
  { const sv = G.save, mk = sv.mark; sv.mark = function () { if (L.active) return; return mk.apply(this, arguments); }; }
  // the pause menu here: to the title (nothing to give up), and the hall's name where the area's number is
  { const up = G.ui.pause; G.ui.pause = function () {
    up.apply(this, arguments);
    if (!L.active) return;
    const q = document.querySelector('#p-quit'); if (q) { q.textContent = 'タイトルへ'; q.onclick = () => { G.sfx.ui('click'); GM().toTitle(); }; }
    // ゲーム終了 under it (game.js GM.quitGame: the window closed where it may be, else the closing screen; 戻る comes back here)
    if (q && !document.querySelector('#p-exit')) { q.insertAdjacentHTML('afterend', '<button class="btn" id="p-exit">🚪 ゲーム終了</button>'); document.querySelector('#p-exit').onclick = () => { G.sfx.ui('click'); GM().quitGame(() => G.ui.pause()); }; }
    const ft = [...document.querySelectorAll('#screens .panel > div')].find((d) => /^エリア /.test(d.textContent)); if (ft) ft.textContent = '降下口';
  }; }

  // ---------------- the shaders of the run, made while you stand here ----------------
  // One field of the first segment at a time: every surface of it on a small box, parked far under the hall, compiled without holding
  // the page (warmup.js worldAsync). The first area's own warm-up behind its fade has less left to do.
  const warm = { t: 0, busy: false, done: new Set() };
  L.warmed = () => [...warm.done]; // (the fields made so far)
  function warmTick(dt) {
    const W = G.Warm; if (warm.busy || !W || !W.field || (G.Load && G.Load.times.field)) return; // (all of them made behind the loading screen: preload.js)
    warm.t += dt; if (warm.t < 3) return;
    warm.t = 0;
    const gm = GM();
    if (!gm._uiWarmed && W.ui) { gm._uiWarmed = true; try { W.ui(); } catch (e) { console.warn('lobby warm ui', e); } return; }
    const f = W.later.first().find((x) => !warm.done.has(x) && G.Tex.BIOMES[x]); if (!f) return;
    warm.done.add(f); warm.busy = true;
    W.field(f, { noDraw: true }).catch((e) => console.warn('lobby warm', f, e)).then(() => { warm.busy = false; });
  }

  // ---------------- in and out ----------------
  const AREA_SUB = '⬇️ 深淵へ降りる縦穴の縁';
  // stand in the hall: from the title (its world is the hall already: nothing is loaded), or from anywhere else through the title.
  // o.paused: come in on the pause menu (the page was reloaded under you: game.js ctxAfterBoot)
  L.enter = function (o) {
    o = o || {};
    const gm = GM(), Pl = P();
    if (!(G.world && G.world.lobby) || gm.state !== 'title') gm.toTitle();
    const w = G.world;
    G.sfx.init();
    G.ui.clearScreen(); gm.clearScreenFx();
    if (G.Elem) G.Elem.clear();
    gm.stage = 'lobby'; gm.area = 0; gm.slot = null; gm.won = false; gm.route = []; gm.rewardPending = null; gm.transitioning = false;
    gm.seed = (Math.random() * 999999999) >>> 0; gm.rng = new G.RNG(gm.seed); gm.arng = new G.RNG(gm.seed ^ 0x51ed);
    // (the depth chosen the last time in the hall: kept with the save)
    { const s = G.save.data.settings, d = s && s.hallDiff; if (d && G.Run.DIFFS[d.id] && (!L.hooks.canSetDiff || L.hooks.canSetDiff()) && (d.id !== 'extra' || G.Run.unlocked('extra', d.lv))) G.Run.set(d.id, d.lv); }
    L.refreshResume(); drawSign(w); // (the sign was painted when the hall was built, before the kept depth and the run left part-way were known)
    gm.run = { lobby: true, dev: true, coins: 0, coinsTotal: 0, kills: 0, headshots: 0, combo: 0, lastKillT: -10, multi: 0, multiT: -10, dmgTaken: 0, destroyed: 0, startT: gm.time, areasCleared: 0, shopVisits: 0, diff: Object.assign({}, G.Run.cur) };
    Pl.cls = G.Classes ? G.Classes.last() : 'soldier'; gm.run.cls = Pl.cls;
    kit();
    Pl.spawnAt(w);
    G.weapons.equip(true); G.weapons.hidden(false);
    gm.areaCleared = true; gm.areaDamage = 0; gm.areaStartT = gm.time; gm.areaKills = 0; if (gm.enrageReset) gm.enrageReset();
    gm.objective = { icon: '⬇️', text: () => (resumeN ? `昇降機に ${LIFT_T}秒乗ると続きから降下 — ${resumeText()}・新規は難易度の碑で選択` : `昇降機に ${LIFT_T}秒乗ると降下 — ${G.Run.label()}`), done: true };
    gm.waves = null; gm.shop = null; if (gm.clearMarkers) gm.clearMarkers(); gm.mimic = null; gm.mimicT = -1; gm.ambushReward = false; gm.areaMods = { hp: 1, dmg: 1 };
    G.ui.showHud(true); G.ui.bossBar(null);
    G.ui.setArea('降下口', AREA_SUB);
    G.ui.refreshWeapon(); G.ui.refreshItems(); if (G.ui.buildAbilityRow) G.ui.buildAbilityRow();
    lift.on = false; lift.t = 0; lift.going = false; lift.hold = false; lift.notch = 0; warm.t = 0;
    gm.state = 'playing';
    if (G.sfx.setAmbience) G.sfx.setAmbience(0.7);
    L.setRange({});
    if (L.hooks.onEnter) L.hooks.onEnter();
    if (o.paused) { gm.state = 'paused'; G.input.exitLock(); G.ui.pause(); return; }
    // (the first time in, the guide's goals begin of themselves: guide.js)
    G.input.requestLock();
    if (!o.quiet) G.ui.banner('降 下 口', '— 深淵へ降りる縦穴の縁 —');
  };
  // back from a run (the result screens): into the hall, standing (unless onReturn took the way back over)
  L.home = function () {
    const gm = GM();
    if (L.hooks.onReturn && L.hooks.onReturn()) return;
    gm.toTitle();
    L.enter();
  };
  // each frame of play in the hall (game.js update); what is carried here is kept every second and a half (hallkit.js)
  let keepT = 0;
  L.tick = function (dt) {
    if (!L.active) return;
    rules();
    noteOrder();
    keepT += dt; if (keepT > 1.5) { keepT = 0; if (G.HallKit) G.HallKit.keep(); }
    liftTick(dt);
    warmTick(dt);
  };
})();
