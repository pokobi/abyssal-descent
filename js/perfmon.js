'use strict';
// ---------------------------------------------------------------------------------------------------------------------------
// Performance monitor - a TEMPORARY diagnostic. It is OFF by default and never shown during normal play.
//   F8 (or opening the page with ?perf=1) toggles the small panel; F7 copies a text report (spikes + averages) to the clipboard.
// It records, for every frame, the real frame interval and how much of it was spent where (game update per system, drawing, HUD,
// the GPU's own time), and logs every "spike" (a frame that took noticeably longer than usual) with its likely cause.
// A spike is the interval from one frame's start to the next: it is laid to the frame that started it (its JS, its GPU time, the
// browser's own record of that frame), not to the frame after it.
//   JS(system) ......... our code in that frame was slow (the game update, the draw calls, a shader made on the spot)
//   GC ................. the JS heap shrank = a garbage-collection pause
//   画面（HTML） ........ the page's style / layout / paint took it (the browser's Long Animation Frames record)
//   GPU ................ the GPU's own work took it (a timer query)
//   ブラウザ待ち ......... none of these: the browser / compositor / the driver / another program held the frame back
// The report also has: every timed part's own time (what it called that is timed itself is taken out of it, so the parts add up),
// and what is left of the frame's JS untimed; the GPU's time for the world, the held weapon and the whole frame (one query at a
// time: the frames take turns); where each shader made on the spot came from; the counts at the start and the end.
// Everything here is put in place by PF.enable and taken away by PF.disable: while it is off, the game calls its own functions.
// Removing this feature later = delete js/perfmon.js and its <script> line (and game.js may call its steps directly again).
// ---------------------------------------------------------------------------------------------------------------------------
(function () {
  const PF = (G.Perf = { on: false, spikes: [], frames: 0 });
  const now = () => performance.now();
  const mem = () => (performance.memory ? performance.memory.usedJSHeapSize : 0);
  const MB = 1048576;
  let panel = null, prevNow = 0, t0 = 0, hist = [], lastHeap = 0, allocB = 0, gcN = 0, longTasks = [], loafs = [];
  let wrapped = [], sinceUi = 0, startT = 0, longObs = null, loafObs = null;
  let cur = null, last = null; // this frame / the one before: { start, js, phases, gpu, calls, tris, sh, shN }
  let lastCalls = 0, lastTris = 0;
  // the shader programs made while measuring: three numbers each program it makes one up from the last, so whatever is past the
  // highest number seen is new. Made in a draw (sh: made on the spot - the page waits for the driver to build it, and on Windows
  // the browser's GPU process translates it to D3D after that) or in a compile (the warm-ups: made ahead, behind a black screen)
  let progMax = -1, progLen = 0, progLast = -1, shLog = [], shPlay = 0, shWarm = 0;
  // the GPU's time (EXT_disjoint_timer_query_webgl2: results come a few frames later). One query can be open at a time, so the frames
  // take turns: the world's pass, the whole frame's drawing (the world, the held weapon and every pass after them), the held weapon
  let gl = null, tq = null, pendingQ = [], gpuHist = [], gpuHistA = [], gpuHistH = [], qOpen = false;
  const Q_TURN = ['world', 'all', 'hand'];

  // ---- the timed parts. Each part's own time: what it calls that is timed itself is taken out of it (a stack of open parts), so the
  // parts of a frame add up to no more than its JS, and "計測外" (JS - their sum) is what no part covers. Timed only between PF.begin
  // and PF.end (a call from an event between frames is not the frame's)
  let inFrame = false, sd = 0, handN = 0;
  const SN = new Array(64), ST = new Float64Array(64), SC = new Float64Array(64);
  function enter(name) { if (!inFrame || sd >= 64) return -1; const i = sd++; SN[i] = name; SC[i] = 0; ST[i] = now(); return i; }
  function leave(i) {
    if (i < 0) return;
    const el = now() - ST[i], name = SN[i];
    sd = i;
    if (cur) cur.phases[name] = (cur.phases[name] || 0) + el - SC[i];
    if (i > 0) SC[i - 1] += el;
  }
  // the measurement's totals: each part's sum and largest in a frame, the frames, their JS, the time covered by parts, the draw counts
  let agg = new Map(), aggF = 0, aggJs = 0, aggCov = 0, outMax = 0, drawSum = [0, 0, 0, 0, 0, 0];

  // which functions to time (wrapped only while the panel is on, so normal play pays nothing)
  function targets() {
    const T = [];
    const add = (name, o, f) => { if (o && typeof o[f] === 'function') T.push([name, o, f]); };
    add('player', G.player, 'update'); add('weapons', G.weapons, 'update'); add('abilities', G.abilities, 'update');
    add('enemies', G.enemies, 'update'); add('bosses', G.bosses, 'update'); add('combat', G.combat, 'update');
    add('fields', G.Fields, 'update'); add('areas', G.Areas, 'update'); add('depth', G.Depth, 'update');
    add('pstatus', G.PStatus, 'update'); add('hudx', G.HudX, 'update'); add('lights', G.LightPool, 'update'); add('fx', G.fx, 'update');
    add('HUD', G.ui, 'update'); add('itemanim', G.ItemAnim, 'update'); add('avatar', G.avatar, 'update'); add('inventoryUI', G.InvUI, 'refresh');
    // (the rest of the frame's steps, in the order game.js calls them)
    const GM = G.game || {}, FS = GM._steps;
    add('runclock', G.RunClock, 'tick'); add('arrival', G.Arrival, 'tick'); add('timeFx', G.ui, 'timeFx'); add('combat.status', G.combat, 'updateStatus');
    add('buffs.emit', G.buffs, 'emit'); add('classes', G.Classes, 'tick'); add('objective', FS, 'updateObjective'); add('enrage', GM, 'updateEnrage');
    add('highFire', FS, 'updateHighFire'); add('weather', G.Weather, 'update'); add('strata', G.Strata, 'update'); add('gim', G.Gim, 'update');
    add('water', G.Water, 'update'); add('graves', G.Graves, 'update'); add('hpguide', G.HpGuide, 'update'); add('rift', G.Rift, 'update');
    add('skillstone', G.SkillStone, 'tick'); add('lobby', G.Lobby, 'tick'); add('guide', G.Guide, 'tick'); add('interaction', FS, 'updateInteraction');
    add('inv.tick', G.Inv, 'tick'); add('haul', G.Haul, 'tick'); add('door', G.FieldGen, 'tickDoor'); add('triggers', FS, 'checkTriggers');
    add('worldFx', FS, 'updateWorldFx'); add('pawn', G.Pawn, 'update'); add('mythic', G.MythicStage, 'tick'); add('sky', G.Sky, 'update');
    add('invUI.tick', G.InvUI, 'tick'); add('fpsText', G.ui, 'fps'); add('coinSync', G.ui, 'coinSync'); add('speedTick', G.ui, 'speedTick');
    add('layoutCenter', G.ui, 'layoutCenter'); add('autoq', G.AutoQ, 'pre'); add('autoq', G.AutoQ, 'post');
    // (inside the HUD's update: its own time is what is left)
    add('HUD:clsHud', G.ui, 'clsHud'); add('HUD:waitTick', G.ui, 'waitTick'); add('HUD:glRound', G.ui, 'glRound');
    add('HUD:objective', G.ui, 'updateObjective'); add('HUD:compass', G.ui, 'updateCompass'); add('HUD:afterLayout', G.ui, 'afterLayout');
    return T;
  }
  // a function wrapped: the same this, arguments, return value and exception; its time while a frame is being measured
  function wrapFn(o, f, orig, body) {
    const w = body; w._pf = orig; o[f] = w; wrapped.push([o, f, orig, w]);
  }
  function wrapAll() {
    for (const [name, o, f] of targets()) {
      const orig = o[f]; if (orig._pf) continue;
      wrapFn(o, f, orig, function () { const i = enter(name); try { return orig.apply(this, arguments); } finally { leave(i); } });
    }
    // the drawing: the frame's draw step (game.js render), the passes after the world (post.js Post.frame: its own time is the
    // passes, the world and the held weapon in it are timed apart), the held weapon (weapons.js render)
    const GM = G.game || {}, FS = GM._steps, Post = G.Post, W = G.weapons;
    if (FS && typeof FS.render === 'function' && !FS.render._pf) {
      const orig = FS.render;
      wrapFn(FS, 'render', orig, function () { const i = enter('描画:準備'), q = qStart('all'); try { return orig.apply(this, arguments); } finally { qEnd(q); leave(i); } });
    }
    if (Post && typeof Post.frame === 'function' && !Post.frame._pf) {
      const orig = Post.frame;
      wrapFn(Post, 'frame', orig, function () { const i = enter('描画:後処理'), q = qStart('all'); try { return orig.apply(this, arguments); } finally { qEnd(q); leave(i); } });
    }
    if (W && typeof W.render === 'function' && !W.render._pf) {
      const orig = W.render;
      wrapFn(W, 'render', orig, function () { const i = enter('描画:viewmodel'), q = qStart('hand'); handN++; try { return orig.apply(this, arguments); } finally { handN--; qEnd(q); leave(i); } });
    }
    // the renderer: its time, the draw calls and triangles of every pass in the frame (the world, the weapon in hand, the passes after)
    const R = G.renderer;
    if (R && !R.render._pf) {
      const orig = R.render;
      try { gl = R.getContext(); tq = gl.getExtension('EXT_disjoint_timer_query_webgl2'); } catch (e) { tq = null; }
      wrapFn(R, 'render', orig, function (sc, cam) {
        const world = sc === G.scene, hand = !world && handN > 0;
        // (a draw of something else with no timed part open round it: its own part, so that it is not laid to nothing)
        const i = world ? enter('描画:world') : sd === 0 ? enter('描画:その他') : -1;
        const q = world ? qStart('world') : null;
        try { return orig.apply(this, arguments); } finally {
          qEnd(q); leave(i);
          if (cur && inFrame) {
            const ri = R.info.render, c = ri.calls, t = ri.triangles; cur.calls += c; cur.tris += t;
            if (world) { cur.dc[0] += c; cur.dc[1] += t; } else if (hand) { cur.dc[2] += c; cur.dc[3] += t; } else { cur.dc[4] += c; cur.dc[5] += t; }
          }
          scanProgs(sc, false);
        }
      });
    }
    // (a compile is a warm-up's: what it makes is counted apart, not laid to the frame that draws next)
    if (R && R.compile && !R.compile._pf) {
      const orig = R.compile;
      wrapFn(R, 'compile', orig, function (sc) { try { return orig.apply(this, arguments); } finally { scanProgs(sc, true); } });
    }
  }
  // (given back only where it is still ours: something that put its own wrapper over ours later keeps it - ours then only passes the call on)
  function unwrapAll() { for (const [o, f, orig, w] of wrapped) if (o[f] === w) o[f] = orig; wrapped = []; for (const [q] of pendingQ) { try { gl.deleteQuery(q); } catch (e) { /* ignore */ } } pendingQ = []; qOpen = false; }
  // a GPU query of this frame's kind, if none is open
  function qStart(kind) {
    if (!tq || qOpen || !inFrame || !cur || cur.q || cur.qk !== kind) return null;
    try { const q = gl.createQuery(); gl.beginQuery(tq.TIME_ELAPSED_EXT, q); cur.q = q; qOpen = true; return [q, cur, kind]; } catch (e) { return null; }
  }
  function qEnd(r) { if (!r) return; qOpen = false; try { gl.endQuery(tq.TIME_ELAPSED_EXT); pendingQ.push(r); } catch (e) { /* ignore */ } }
  // the programs made since the last look (sc: the scene drawn or compiled; ahead: made by a warm-up), told by what they are for:
  // the material's kind and name, else the first named thing that draws with it (looked for only when there are new ones)
  const SHORT = { MeshStandardMaterial: 'Standard', MeshPhysicalMaterial: 'Physical', MeshBasicMaterial: 'Basic', MeshLambertMaterial: 'Lambert', MeshPhongMaterial: 'Phong', ShaderMaterial: 'Shader', RawShaderMaterial: 'Shader', SpriteMaterial: 'Sprite', PointsMaterial: 'Points', LineBasicMaterial: 'Line', MeshDepthMaterial: '影', MeshDistanceMaterial: '影', MeshNormalMaterial: 'Normal' };
  function progName(p, sc) {
    const R = G.renderer, t = SHORT[p.type] || p.type || '?';
    if (p.name) return t + '「' + p.name + '」';
    let who = '';
    if (sc && sc.traverse) { try { sc.traverse((o) => { if (who || !o.material) return; const ms = Array.isArray(o.material) ? o.material : [o.material]; for (const m of ms) { const pr = R.properties.get(m); if (pr && pr.currentProgram === p) { for (let q = o, i = 0; q && i < 6 && !who; q = q.parent, i++) if (q.name) who = q.name; if (!who) who = o.type; break; } } }); } catch (e) { /* not found */ } }
    return t + (who ? '（' + who.slice(0, 24) + '）' : '');
  }
  function scanProgs(sc, ahead) {
    const R = G.renderer, ps = R.info.programs || [], n = ps.length;
    if (n === progLen && (!n || ps[n - 1].id === progLast)) return;
    progLen = n; progLast = n ? ps[n - 1].id : -1;
    const fresh = []; let mx = progMax;
    for (let i = 0; i < n; i++) { const p = ps[i]; if (p.id > progMax) { fresh.push(p); if (p.id > mx) mx = p.id; } }
    progMax = mx;
    // (the programs given back since the last look: a shader made again after its last user was thrown away shows as one of these)
    try { trackGone(ps); } catch (e) { /* the count only */ }
    if (!fresh.length) return;
    // (the names looked up for those made on the spot only, and the first few: a warm-up makes dozens at once, and a look through the
    // whole world for each would hold the page itself)
    const warmNow = ahead || !!(G.game && G.game._warming), names = fresh.slice(0, 6).map((p) => (warmNow ? SHORT[p.type] || p.type || '?' : progName(p, sc)));
    if (warmNow) shWarm += fresh.length; else { shPlay += fresh.length; if (cur) { cur.sh += fresh.length; for (const x of names) if (cur.shN.length < 8) cur.shN.push(x); } }
    shLog.push({ at: now(), n: fresh.length, warm: warmNow, names: names.slice(0, 6) }); if (shLog.length > 200) shLog.shift();
    if (!warmNow) { try { detail(fresh, sc, ps); } catch (e) { /* the lines only */ } }
    for (const p of fresh) if (!known.has(p.id)) { try { known.set(p.id, { type: p.type, nk: nkOf(p, null) }); } catch (e) { /* ignore */ } }
  }
  // "シェーダ 3（Standard（brute）、Shader「sky」…）" - how many were made on the spot in a frame, and what for
  const shTxt = (n, names) => `${n}${names && names.length ? '（' + names.slice(0, 4).join('、') + (n > 4 ? '…' : '') + '）' : ''}`;
  function pollGpu() {
    if (!tq || !pendingQ.length) return;
    let disjoint = false; try { disjoint = gl.getParameter(tq.GPU_DISJOINT_EXT); } catch (e) { /* ignore */ }
    for (let i = 0; i < pendingQ.length; i++) {
      const [q, f, kind] = pendingQ[i];
      let ready = false; try { ready = gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE); } catch (e) { ready = true; }
      if (!ready) continue;
      if (!disjoint) {
        try {
          const ms = gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6, H = kind === 'all' ? gpuHistA : kind === 'hand' ? gpuHistH : gpuHist;
          if (kind === 'all') f.gpuA = ms; else if (kind === 'hand') f.gpuH = ms; else f.gpu = ms;
          H.push(ms); if (H.length > 600) H.shift();
        } catch (e) { /* ignore */ }
      }
      try { gl.deleteQuery(q); } catch (e) { /* ignore */ }
      pendingQ.splice(i--, 1);
    }
  }

  // ---- where a shader made on the spot came from (one line each, the first 40 of the measurement)
  // known: every program there is, by its number: its kind and its key with the shader numbers taken out (nk: the same shader made again
  // has the same nk). gone: those given back while measuring. matStack: the stack where each material made while measuring was made
  let known = new Map(), gone = [], goneNk = new Map(), shDet = [], shDetMore = 0, recentMats = [];
  const matStack = new WeakMap();
  const hsh = (s) => { let h = 0x811c9dc5; s = String(s || ''); for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(16).padStart(8, '0'); };
  const isCustom = (p, m) => /^(Raw)?ShaderMaterial$/.test(p.type || '') || !!(m && (m.isShaderMaterial || m.isRawShaderMaterial));
  // (a ShaderMaterial's key begins with the numbers three gives its vertex and fragment code: a copy of the same code made after the old
  // one was thrown away gets new numbers. They are put back by the code's own hash, where the material is known)
  function nkOf(p, m) {
    const k = String(p.cacheKey || '');
    if (!isCustom(p, m)) return p.type + '|' + k;
    const parts = k.split(','), h = m ? hsh(m.vertexShader) + hsh(m.fragmentShader) : '?' + p.id;
    return p.type + '|' + h + '|' + parts.slice(2).join(',');
  }
  function trackGone(ps) {
    const ids = new Set(); for (const p of ps) ids.add(p.id);
    for (const [id, k] of known) if (!ids.has(id)) {
      known.delete(id);
      gone.push({ at: now(), id, type: k.type, nk: k.nk }); if (gone.length > 400) gone.shift();
      goneNk.set(k.nk, (goneNk.get(k.nk) || 0) + 1);
    }
  }
  // the scenes to look in for the material of a program: the one drawn, the world, the held weapon's
  function scenesFor(sc) { const a = []; for (const s of [sc, G.scene, G.weapons && G.weapons.vmScene]) if (s && s.traverse && a.indexOf(s) < 0) a.push(s); return a; }
  const progsOf = (R, m) => { const pr = R.properties.get(m), out = []; if (pr && pr.programs && pr.programs.values) for (const x of pr.programs.values()) out.push(x); else if (pr && pr.currentProgram) out.push(pr.currentProgram); return out; };
  // material and the thing that draws with it, for each program wanted (by number); materials made while measuring first (they are kept
  // weakly, the newest 200: a short-lived effect may be gone from the scene by the time it is looked for)
  function findMats(want, sc) {
    const R = G.renderer, found = new Map();
    for (let i = recentMats.length - 1; i >= 0 && found.size < want.size; i--) {
      const m = recentMats[i].deref ? recentMats[i].deref() : recentMats[i]; if (!m) continue;
      for (const p of progsOf(R, m)) if (want.has(p.id) && !found.has(p.id)) found.set(p.id, { m, o: null });
    }
    for (const s of scenesFor(sc)) {
      if (found.size >= want.size && [...found.values()].every((f) => f.o)) break;
      s.traverse((o) => {
        if (!o.material) return;
        const ms = Array.isArray(o.material) ? o.material : [o.material];
        for (const m of ms) for (const p of progsOf(R, m)) {
          if (!want.has(p.id)) continue;
          const f = found.get(p.id);
          if (!f) found.set(p.id, { m, o, s }); else if (!f.o && f.m === m) { f.o = o; f.s = s; }
        }
      });
    }
    return found;
  }
  const cut = (s, n) => { s = String(s); return s.length > n ? s.slice(0, n) + '…' : s; };
  const SIDE = ['表', '裏', '両面'];
  // the nearest program of the same kind already there, and where their keys differ
  function keyDiff(p, ps, m) {
    const off = isCustom(p, m) ? 2 : 0, a = String(p.cacheKey || '').split(',');
    let best = null, bn = 1e9;
    for (const q of ps) {
      if (q === p || q.type !== p.type) continue;
      const b = String(q.cacheKey || '').split(','); let d = Math.abs(a.length - b.length);
      for (let i = off, n = Math.min(a.length, b.length); i < n && d < bn; i++) if (a[i] !== b[i]) d++;
      if (d < bn) { bn = d; best = [q, b]; if (!d) break; }
    }
    if (!best) return '同じ種類の既存なし';
    const [q, b] = best, out = [];
    for (let i = off, n = Math.max(a.length, b.length); i < n && out.length < 4; i++) if (a[i] !== b[i]) out.push(`[${i}] ${cut(b[i] === undefined ? '-' : b[i], 18)}→${cut(a[i] === undefined ? '-' : a[i], 18)}`);
    return `近い既存 #${q.id} と ${bn} 項目違い${a.length !== b.length ? `（項目数 ${b.length}→${a.length}）` : ''}${out.length ? ': ' + out.join('; ') : ''}`;
  }
  function detail(fresh, sc, ps) {
    const R = G.renderer, want = new Set();
    for (const p of fresh) if (shDet.length + want.size < 40) want.add(p.id);
    const fm = want.size ? findMats(want, sc) : new Map(), cp = G.camera && G.camera.position, pp = (G.player && G.player.pos) || cp;
    const scName = (s) => (s === G.scene ? '世界' : G.weapons && s === G.weapons.vmScene ? '手元' : s ? '後処理など' : '?');
    for (const p of fresh) {
      if (!want.has(p.id)) { shDetMore++; continue; }
      const f = fm.get(p.id), m = f && f.m, o = f && f.o;
      let nk = '';
      try { nk = nkOf(p, m); known.set(p.id, { type: p.type, nk }); } catch (e) { /* ignore */ }
      const kind = goneNk.get(nk) ? '捨てられた後に同じ物を作り直し' : [...known.entries()].some(([id, k]) => id !== p.id && k.nk === nk) ? '同じ中身が既にある' : '初めての組み合わせ';
      const L = [`#${p.id} ${rel(now()).toFixed(1)}s ${SHORT[p.type] || p.type}${m && m.name ? '「' + cut(m.name, 24) + '」' : ''} ${kind}  描いた所 ${scName(sc)}${f && f.s && f.s !== sc ? '（材質は' + scName(f.s) + 'に）' : ''}`];
      if (o) {
        const path = []; for (let q = o, i = 0; q && i < 6; q = q.parent, i++) path.push(cut(q.name || q.type, 16));
        const ud = Object.keys(o.userData || {}).slice(0, 5).map((k) => { const v = o.userData[k]; return typeof v === 'object' || typeof v === 'function' ? k : k + '=' + cut(v, 10); });
        let wp = null; try { wp = o.getWorldPosition(new THREE.Vector3()); } catch (e) { /* ignore */ }
        L.push(`物体 ${path.join('<')}${ud.length ? ' ud{' + ud.join(',') + '}' : ''}${wp ? ` 位置(${wp.x.toFixed(1)},${wp.y.toFixed(1)},${wp.z.toFixed(1)})${pp ? ' 距離' + wp.distanceTo(pp).toFixed(1) + 'm' : ''}` : ''}${o.visible ? '' : ' 非表示'}`);
      } else L.push(m ? '物体 見つからない（材質だけ）' : '材質・物体 見つからない');
      if (m) {
        const dfs = m.defines ? Object.keys(m.defines).slice(0, 8).map((k) => k + (m.defines[k] === '' || m.defines[k] === true ? '' : '=' + cut(m.defines[k], 8))) : [];
        L.push(`${m.transparent ? '半透明' : '不透明'}・${SIDE[m.side] || m.side}${m.transparent && m.side === 2 && !m.forceSinglePass ? '（裏と表で2個）' : ''} blend${m.blending} depthTest${m.depthTest ? 1 : 0} depthWrite${m.depthWrite ? 1 : 0}${dfs.length ? ' defines{' + dfs.join(',') + '}' : ''}`);
        if (m.isShaderMaterial || m.isRawShaderMaterial) L.push(`uniforms[${Object.keys(m.uniforms || {}).slice(0, 24).join(',')}] frag ${String(m.fragmentShader || '').length}字 #${hsh(m.fragmentShader)} vert #${hsh(m.vertexShader)}`);
        else if (m.onBeforeCompile && String(m.onBeforeCompile).length > 20) L.push(`onBeforeCompile #${hsh(String(m.onBeforeCompile))}`);
        const st = matStack.get(m); if (st) L.push('作った所 ' + st);
      }
      try { L.push(keyDiff(p, ps, m)); } catch (e) { /* ignore */ }
      shDet.push(L.join(' | '));
    }
  }
  // the stack of a material made while measuring: the material is caught by the first thing its constructor does with itself
  // (`this.uuid = ...` in three's Material): a setter on Material.prototype for that one name, there only while measuring. It puts the
  // value on the material itself, as the plain assignment would have; materials made before or after never meet it
  let trapOn = false;
  function stackNow() {
    const s = String(new Error().stack || '').split('\n'), out = [];
    for (const l of s) { if (/perfmon\.js|three(\.min)?\.js/.test(l) || !/\.js/.test(l)) continue; const m = l.match(/at\s+(?:(\S+)\s+\()?.*?([\w.-]+\.js):(\d+)/); if (m) out.push((m[1] ? m[1].replace(/^Object\./, '') + '@' : '') + m[2] + ':' + m[3]); if (out.length >= 4) break; }
    return out.join(' < ');
  }
  function trapSet() {
    try {
      const MP = THREE.Material && THREE.Material.prototype;
      if (!MP || Object.prototype.hasOwnProperty.call(MP, 'uuid')) return;
      Object.defineProperty(MP, 'uuid', {
        configurable: true, enumerable: false,
        get() { return undefined; },
        set(v) {
          Object.defineProperty(this, 'uuid', { value: v, writable: true, enumerable: true, configurable: true });
          try { if (PF.on) { matStack.set(this, stackNow()); recentMats.push(typeof WeakRef === 'function' ? new WeakRef(this) : this); if (recentMats.length > 200) recentMats.shift(); } } catch (e) { /* ignore */ }
        },
      });
      trapOn = true;
    } catch (e) { trapOn = false; }
  }
  function trapClear() { if (!trapOn) return; trapOn = false; try { delete THREE.Material.prototype.uuid; } catch (e) { /* ignore */ } }

  // ---- the counts at the start and at the end of the measurement
  function counts() {
    const c = {};
    try { const R = G.renderer; c.progs = R.info.programs ? R.info.programs.length : 0; c.geoms = R.info.memory.geometries; c.tex = R.info.memory.textures; } catch (e) { /* ignore */ }
    try {
      let objs = 0, vis = 0; const td = new Map();
      for (const s of scenesFor(null)) {
        s.traverse(() => { objs++; });
        s.traverseVisible((o) => { vis++; if (!o.material) return; const ms = Array.isArray(o.material) ? o.material : [o.material]; for (const m of ms) if (m && m.transparent && m.side === 2 && !m.forceSinglePass) td.set(m, (td.get(m) || 0) + 1); });
      }
      c.objs = objs; c.vis = vis; c.td = td.size;
      // (the ones drawn by the most things, by kind and name: what to look at first)
      const byName = new Map(); for (const [m, n] of td) { const k = (SHORT[m.type] || m.type) + (m.name ? '「' + cut(m.name, 16) + '」' : ''); byName.set(k, (byName.get(k) || 0) + n); }
      c.tdTop = [...byName.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([k, n]) => k + '×' + n).join('、');
    } catch (e) { /* ignore */ }
    try { const L = (G.enemies && G.enemies.list) || []; c.el = L.length; c.alive = L.filter((e) => e.alive).length; c.custom = L.filter((e) => e.custom).length; } catch (e) { /* ignore */ }
    return c;
  }
  let c0 = null;

  // free-text events (pointer-lock timing, shader preparation ...) are kept with the spikes so the report shows what happened when
  PF.notes = [];
  PF.note = function (text) { PF.notes.push({ at: now(), text }); if (PF.notes.length > 80) PF.notes.shift(); };
  PF.begin = function (ts) {
    const interval = prevNow ? ts - prevNow : 0; prevNow = ts;
    pollGpu();
    // heap: a drop of more than ~1MB since the last frame = a collection happened in the interval just ended
    const h = mem(); let gc = false;
    if (h && lastHeap) { if (h < lastHeap - MB) { gcN++; gc = true; } else if (h > lastHeap) allocB += h - lastHeap; }
    lastHeap = h;
    // the interval just ended belongs to the frame that started it (cur, about to become `last`)
    if (cur) judge(cur, interval, gc);
    last = cur;
    if (last) { lastCalls = last.calls; lastTris = last.tris; }
    cur = { start: now(), js: 0, phases: {}, gpu: null, calls: 0, tris: 0, q: null, qk: Q_TURN[PF.frames % Q_TURN.length], dc: [0, 0, 0, 0, 0, 0], sh: 0, shN: [] };
    t0 = cur.start; sd = 0; handN = 0; inFrame = true;
  };
  PF.end = function () {
    inFrame = false;
    if (!cur) return;
    cur.js = now() - t0;
    PF.frames++;
    try {
      let cov = 0;
      for (const k in cur.phases) { const v = cur.phases[k]; cov += v; let a = agg.get(k); if (!a) agg.set(k, (a = { sum: 0, max: 0, n: 0 })); a.sum += v; if (v > a.max) a.max = v; a.n++; }
      aggF++; aggJs += cur.js; aggCov += cov; if (cur.js - cov > outMax) outMax = cur.js - cov;
      for (let i = 0; i < 6; i++) drawSum[i] += cur.dc[i];
    } catch (e) { /* ignore */ }
    sinceUi += cur.js;
    if (sinceUi > 0 && now() - (PF._drawT || 0) > 500) { PF._drawT = now(); sinceUi = 0; draw(); }
  };
  function judge(f, iv, gc) {
    if (iv > 0 && iv < 1000) hist.push([iv, f.js]);
    if (hist.length > 600) hist.shift();
    // spike = clearly slower than the recent median, or just slow in absolute terms. (In the first 30 frames there is no median yet:
    // a frame over 50 ms is one all the same. They were all let go, and on a busy machine - frames coming slowly after the measurement
    // was turned on - a stall seconds in was not written down at all)
    if (!(iv > 0)) return;
    const med = hist.length > 30 ? medIv() : 0;
    if (!(iv > Math.max(hist.length > 30 ? 26 : 50, med * 1.7) && iv < 5000)) return;
    let top = '', tv = 0;
    for (const k in f.phases) if (f.phases[k] > tv) { tv = f.phases[k]; top = k; }
    const G_ = G.game;
    // (the shaders made on the spot in that frame, and in the one before it: the driver's build of a program made in one frame can
    // hold back the frame after it, while the page's own script is already done)
    PF.spikes.push({ at: f.start, iv, js: f.js, gc, top, topMs: tv, frame: f, sh: f.sh || 0, shN: f.shN || [], shPrev: last && last !== f ? last.sh || 0 : 0, st: G_ ? G_.state : '', area: G_ ? G_.area : 0, field: G.world ? G.world.field || G.world.biome || '' : '', enemies: G.enemies ? G.enemies.list.filter((e) => e.alive).length : 0 });
    if (PF.spikes.length > 300) PF.spikes.shift();
  }
  // the browser's own record of the frame (Long Animation Frames, Chrome 123+): its script time and its style / layout time
  function loafOf(k) {
    let best = null;
    for (const l of loafs) if (l.end > k.at - 4 && l.start < k.at + k.iv + 4) { if (!best || l.dur > best.dur) best = l; }
    return best;
  }
  function causeOf(k) {
    const fr = k.frame, gpu = fr && fr.gpu, gpuA = fr && fr.gpuA, lf = loafOf(k);
    // (a frame most of which was our own script is that script's, a collection in it or not: the heap is only looked at between frames,
    // so a collection anywhere in the interval marked a frame held by a slow HUD as the collector's)
    if (k.js > k.iv * 0.5) return `JS ${k.top || '?'} ${k.topMs.toFixed(1)}ms${k.gc ? '（GC あり）' : ''}`;
    if (k.gc) return 'GC（メモリ回収）';
    if (lf && lf.styleLayout > Math.max(12, k.iv * 0.3)) return `画面（HTML）の配置・描画 ${Math.round(lf.styleLayout)}ms`;
    if (lf && lf.script > k.iv * 0.5) return `JS（フレームの外）${Math.round(lf.script)}ms ${lf.who || ''}`;
    if (gpu != null && gpu > k.iv * 0.5) return `GPU ${gpu.toFixed(1)}ms`;
    if (gpuA != null && gpuA > k.iv * 0.5) return `GPU（フレーム全体）${gpuA.toFixed(1)}ms`;
    return `ブラウザ待ち（JS ${k.js.toFixed(1)}ms${gpu != null ? '・GPU ' + gpu.toFixed(1) + 'ms' : gpuA != null ? '・GPU全体 ' + gpuA.toFixed(1) + 'ms' : ''}${lf ? '・HTML ' + Math.round(lf.styleLayout) + 'ms' : ''}）`;
  }
  // a slow frame's three largest parts and its untimed rest: "内訳 enemies 7.7・描画:world 4.1・HUD 2.0・計測外 6.3"
  function partsOf(f) {
    if (!f || !f.phases) return '';
    let cov = 0; const a = [];
    for (const k in f.phases) { cov += f.phases[k]; a.push([k, f.phases[k]]); }
    a.sort((x, y) => y[1] - x[1]);
    return '内訳 ' + a.slice(0, 3).map(([k, v]) => `${k} ${v.toFixed(1)}`).concat([`計測外 ${Math.max(0, f.js - cov).toFixed(1)}`]).join('・');
  }

  const median = (a) => { const b = a.slice().sort((x, y) => x - y); return b[b.length >> 1] || 0; };
  // (the same for the recent intervals, every frame: sorted in a buffer kept for it, not in two new arrays of 600 a frame - the measuring
  // was a good part of what it measured as made and collected)
  const medBuf = new Float64Array(608);
  function medIv() { const n = Math.min(hist.length, medBuf.length); for (let i = 0; i < n; i++) medBuf[i] = hist[i][0]; const b = medBuf.subarray(0, n).sort(); return b[n >> 1] || 0; }
  const rel = (at) => (at - startT) / 1000;
  const gpuOf = (H) => { if (!H.length) return null; const s = H.slice().sort((a, b) => a - b); return { avg: s.reduce((a, b) => a + b, 0) / s.length, p95: s[Math.floor(s.length * 0.95)], n: s.length }; };
  function stats() {
    const ivs = hist.map((x) => x[0]).filter((x) => x > 0), n = ivs.length;
    if (!n) return null;
    const sorted = ivs.slice().sort((a, b) => a - b), avg = ivs.reduce((a, b) => a + b, 0) / n;
    const worst1 = sorted.slice(Math.floor(n * 0.99));
    const low1 = 1000 / (worst1.reduce((a, b) => a + b, 0) / worst1.length);
    const R = G.renderer ? G.renderer.info : null;
    const secs = Math.max(1, (now() - startT) / 1000);
    const gs = gpuHist.slice().sort((a, b) => a - b);
    return { fps: 1000 / avg, avg, p50: sorted[n >> 1], p99: sorted[Math.floor(n * 0.99)], max: sorted[n - 1], low1, js: hist.reduce((a, b) => a + b[1], 0) / n, heap: mem() / MB, alloc: allocB / MB / secs, gcPerMin: gcN / (secs / 60), calls: lastCalls, tris: lastTris, geoms: R ? R.memory.geometries : 0, tex: R ? R.memory.textures : 0,
      gpu: gs.length ? gs.reduce((a, b) => a + b, 0) / gs.length : null, gpu95: gs.length ? gs[Math.floor(gs.length * 0.95)] : null, gpuOk: !!tq };
  }
  const gpuTxt = (s) => (s.gpu != null ? `GPU ${s.gpu.toFixed(1)}ms (95%: ${s.gpu95.toFixed(1)})` : s.gpuOk ? 'GPU 計測待ち' : 'GPU 計測不可');
  function draw() {
    if (!panel) return;
    const s = stats(); if (!s) return;
    const col = (v, a, b) => (v < a ? '#7be07b' : v < b ? '#f0c050' : '#ff6a5a');
    const rows = PF.spikes.slice(-6).reverse().map((k) => { const c = causeOf(k); return `<div style="color:${c.startsWith('GC') ? '#9ad' : c.startsWith('JS') ? '#fc8' : c.startsWith('GPU') ? '#c9f' : c.startsWith('画面') ? '#8df' : '#f99'}">${rel(k.at).toFixed(1)}s ${k.iv.toFixed(1)}ms ${c}${k.sh ? ' シェーダ' + k.sh : ''}</div>`; }).join('');
    const capTxt = G.game && G.game.fpsCap && G.game.fpsCap() ? ` (上限${G.game.fpsCap()})` : '';
    const ga = gpuOf(gpuHistA), out = aggF ? (aggJs - aggCov) / aggF : 0;
    panel.innerHTML = `<b style="color:${col(1000 / s.fps, 17, 25)}">${s.fps.toFixed(0)} fps</b>${capTxt}  平均${s.avg.toFixed(1)}ms  中央${s.p50.toFixed(1)}  99%:${s.p99.toFixed(1)}  最大${s.max.toFixed(0)}<br>`
      + `1%low <b style="color:${col(1000 / s.low1, 22, 34)}">${s.low1.toFixed(0)}fps</b>  JS ${s.js.toFixed(1)}ms/frame（計測外 ${out.toFixed(1)}）  ${gpuTxt(s)}${ga ? `  全体 ${ga.avg.toFixed(1)}ms` : ''}<br>`
      + `ヒープ ${s.heap.toFixed(0)}MB  生成 <b style="color:${col(s.alloc, 8, 20)}">${s.alloc.toFixed(1)}MB/s</b>  GC ${s.gcPerMin.toFixed(0)}回/分<br>`
      + `描画 ${s.calls}回  ${(s.tris / 1000).toFixed(0)}k tri（1フレーム全体）  geo${s.geoms} tex${s.tex}  新規シェーダ <b style="color:${shPlay ? '#ff6a5a' : '#7be07b'}">${shPlay}</b><br>`
      + `<span style="opacity:.7">スパイク(${PF.spikes.length}) F7:コピー F8:閉じる</span>${rows}`;
  }
  // the sections added at the end of the report (each in its own try: one that fails is left out, the rest are there)
  function moreLines(L) {
    const sec = (f) => { try { f(); } catch (e) { L.push('（この項目は作れなかった: ' + cut(e && e.message, 60) + '）'); } };
    sec(() => {
      if (!aggF) return;
      const rows = [...agg.entries()].map(([k, a]) => [k, a.sum / aggF, a.max, a.n]).sort((x, y) => y[1] - x[1]);
      L.push('', `--- JS の内訳（計測した ${aggF} フレーム。平均 ms/フレーム・1フレームでの最大 ms・出たフレーム数。区間の中で呼んだ別の区間の時間は引いてある）`);
      for (const r of rows.slice(0, 20)) L.push(`  ${r[0].padEnd(16)} 平均 ${r[1].toFixed(2).padStart(6)}  最大 ${r[2].toFixed(1).padStart(6)}  (${r[3]})`);
      if (rows.length > 20) { const rest = rows.slice(20); L.push(`  ほか ${rest.length} 区間 計 平均 ${rest.reduce((a, r) => a + r[1], 0).toFixed(2)}（${rest.map((r) => r[0]).join('・')}）`); }
      L.push(`  区間の合計 平均 ${(aggCov / aggF).toFixed(2)} ／ js 平均 ${(aggJs / aggF).toFixed(2)} ／ 計測外＝js − 区間の合計 平均 ${((aggJs - aggCov) / aggF).toFixed(2)} 最大 ${outMax.toFixed(1)}`);
    });
    sec(() => {
      if (!tq) { L.push('GPU の内訳: 測れない（この環境に EXT_disjoint_timer_query_webgl2 が無い）'); return; }
      const w = gpuOf(gpuHist), h = gpuOf(gpuHistH), a = gpuOf(gpuHistA), t = (x) => (x ? `平均 ${x.avg.toFixed(1)}ms (95%: ${x.p95.toFixed(1)}, ${x.n}回)` : '-');
      const rest = a && w ? a.avg - w.avg - (h ? h.avg : 0) : null;
      L.push(`GPU の内訳（${Q_TURN.length} フレームで順に1つずつ測る）: 世界 ${t(w)} | 手元 ${t(h)} | フレーム全体 ${t(a)}${rest != null ? ` | 全体 − 世界 − 手元（後処理など）約 ${rest.toFixed(1)}ms` : ''}`);
    });
    sec(() => {
      if (!aggF) return;
      const d = drawSum.map((x) => x / aggF), k = (x) => (x >= 10000 ? (x / 1000).toFixed(0) + 'k' : x.toFixed(0));
      L.push(`描画（1フレームの平均）: 世界 ${k(d[0])}回 ${k(d[1])}tri | 手元 ${k(d[2])}回 ${k(d[3])}tri | 後処理・その他 ${k(d[4])}回 ${k(d[5])}tri`);
    });
    sec(() => {
      const c1 = counts(), a = c0 || {}, ar = (k) => `${a[k] != null ? a[k] : '?'}→${c1[k] != null ? c1[k] : '?'}`;
      L.push(`数（計測の始め→終わり）: プログラム ${ar('progs')}（計測中に消えた ${gone.filter((g) => g.at >= startT).length}） geometries ${ar('geoms')} textures ${ar('tex')} シーンの物体 ${ar('objs')}（表示中 ${ar('vis')}） E.list ${ar('el')}（生きている ${ar('alive')}・custom ${ar('custom')}・残りは亡骸など） 半透明かつ両面で表示中の材質 ${ar('td')}（three は裏と表の2回に分けて描く）`);
      if (c1.tdTop) L.push(`  半透明・両面で表示中の多い物: ${c1.tdTop}`);
    });
    sec(() => {
      const g = gone.filter((x) => x.at >= startT);
      if (g.length) L.push(`計測中に消えたプログラム ${g.length}: ` + g.slice(-20).map((x) => `${rel(x.at).toFixed(1)}s #${x.id} ${SHORT[x.type] || x.type} #${hsh(x.nk)}`).join(' | '));
    });
    sec(() => {
      if (!shDet.length) return;
      L.push('', `--- その場で作られたシェーダの出どころ（${shDet.length} 個${shDetMore ? `、ほか ${shDetMore} 個は省略` : ''}。作った所＝材質を作った時のスタック${trapOn ? '' : '（取れない環境）'}）`);
      for (const x of shDet) L.push('  ' + x);
    });
  }
  PF.report = function () {
    const s = stats();
    const L = [`ABYSSAL DESCENT perf report  ${new Date().toISOString()}`, `UA: ${navigator.userAgent}`, `screen ${innerWidth}x${innerHeight} dpr ${devicePixelRatio} quality ${G.save.data.settings.quality} canvas ${G.renderer ? G.renderer.domElement.width + 'x' + G.renderer.domElement.height : '-'} fps cap ${G.game && G.game.fpsCap ? G.game.fpsCap() || 'screen' : '-'} screen ${G.game && G.game.screenHz ? G.game.screenHz().toFixed(1) + 'Hz' : '-'}`];
    try { const g2 = G.renderer.getContext(), e = g2.getExtension('WEBGL_debug_renderer_info'); if (e) L.push('GPU: ' + g2.getParameter(e.UNMASKED_RENDERER_WEBGL)); } catch (e) { /* ignore */ }
    if (s) L.push(`fps ${s.fps.toFixed(1)} avg ${s.avg.toFixed(1)}ms p50 ${s.p50.toFixed(1)} p99 ${s.p99.toFixed(1)} max ${s.max.toFixed(0)} 1%low ${s.low1.toFixed(0)}fps js ${s.js.toFixed(1)}ms ${s.gpu != null ? `gpu ${s.gpu.toFixed(1)}ms gpu95 ${s.gpu95.toFixed(1)}ms` : s.gpuOk ? 'gpu -' : 'gpu n/a'} heap ${s.heap.toFixed(0)}MB alloc ${s.alloc.toFixed(1)}MB/s gc ${s.gcPerMin.toFixed(0)}/min calls ${s.calls} tris ${s.tris} (whole frame)`);
    L.push(`spikes ${PF.spikes.length}  longtasks ${longTasks.length}  long frames ${loafs.length}${loafObs ? '' : ' (n/a)'}  (time = when the slow frame began, from the start of the measurement)`);
    // (each slow frame says how many shaders were made in it on the spot: 0 = not a shader of the game's; a long "ブラウザ待ち" with
    // shaders made in it or just before is the driver / the browser building them)
    const progN = G.renderer && G.renderer.info.programs ? G.renderer.info.programs.length : 0;
    L.push(`shaders: 計測中にその場で作られた ${shPlay}・先読みで作られた ${shWarm}（今あるシェーダ ${progN}）`);
    // (the gpu in a slow frame's line is the world's pass, the whole frame's (全体) or the held weapon's (手元): one is measured per frame)
    for (const k of PF.spikes.slice(-60)) { const fr = k.frame; L.push(`${rel(k.at).toFixed(1)}s  ${k.iv.toFixed(1)}ms (js ${k.js.toFixed(1)}${fr && fr.gpu != null ? ' gpu ' + fr.gpu.toFixed(1) : ''}${fr && fr.gpuA != null ? ' gpu全体 ' + fr.gpuA.toFixed(1) : ''}${fr && fr.gpuH != null ? ' gpu手元 ' + fr.gpuH.toFixed(1) : ''})  ${causeOf(k)}  state=${k.st} area=${k.area} ${k.field} enemies=${k.enemies}  新規シェーダ ${shTxt(k.sh || 0, k.shN)}${k.shPrev ? `（直前のフレームで ${k.shPrev}）` : ''}  ${partsOf(fr)}`); }
    const shOn = shLog.filter((x) => !x.warm && x.at >= startT);
    if (shOn.length) L.push('shaders made on the spot: ' + shOn.slice(-30).map((x) => `${rel(x.at).toFixed(1)}s ${shTxt(x.n, x.names)}`).join(' | '));
    if (PF.notes.length) L.push('events: ' + PF.notes.slice(-30).map((n) => `${n.at < startT ? '計測前' : rel(n.at).toFixed(1) + 's'} ${n.text}`).join(' | '));
    if (longTasks.length) L.push('long tasks: ' + longTasks.slice(-20).map((x) => `${rel(x.start).toFixed(1)}s:${x.d}ms`).join(' '));
    try { moreLines(L); } catch (e) { /* the report as it was */ }
    try { if (G.sfx && G.sfx.report) L.push('', ...G.sfx.report()); } catch (e) { /* without the sound */ }
    return L.join('\n');
  };
  PF.copy = function () {
    const text = PF.report();
    console.log(text);
    const ok = () => { if (G.ui && G.ui.toastSmall) G.ui.toastSmall('📋 計測レポートをコピーした'); };
    try { navigator.clipboard.writeText(text).then(ok, () => fallback(text)); } catch (e) { fallback(text); }
  };
  function fallback(text) {
    const ta = document.createElement('textarea'); ta.value = text; ta.style.cssText = 'position:fixed;left:-9999px'; document.body.appendChild(ta); ta.select();
    try { document.execCommand('copy'); if (G.ui && G.ui.toastSmall) G.ui.toastSmall('📋 計測レポートをコピーした'); } catch (e) { /* ignore */ }
    ta.remove();
  }
  PF.enable = function () {
    if (PF.on) return;
    PF.on = true; prevNow = 0; hist = []; allocB = 0; gcN = 0; PF.spikes = []; startT = now(); lastHeap = mem(); cur = null; last = null; gpuHist = []; gpuHistA = []; gpuHistH = []; loafs = []; longTasks = [];
    inFrame = false; sd = 0; handN = 0; agg = new Map(); aggF = 0; aggJs = 0; aggCov = 0; outMax = 0; drawSum = [0, 0, 0, 0, 0, 0];
    gone = []; goneNk = new Map(); shDet = []; shDetMore = 0; recentMats = []; known = new Map();
    // (the shaders there are now are the start: only those made from here on are counted)
    { const ps = (G.renderer && G.renderer.info.programs) || []; progMax = -1; for (const p of ps) if (p.id > progMax) progMax = p.id; progLen = ps.length; progLast = ps.length ? ps[ps.length - 1].id : -1; shLog = []; shPlay = 0; shWarm = 0; }
    // (what each program there is now is: its key, with a ShaderMaterial's code hash where its material is in the world or in the hand)
    try {
      const R = G.renderer, ps = (R && R.info.programs) || [], mOf = new Map();
      for (const s of scenesFor(null)) s.traverse((o) => { if (!o.material) return; const ms = Array.isArray(o.material) ? o.material : [o.material]; for (const m of ms) if (m && (m.isShaderMaterial || m.isRawShaderMaterial)) for (const p of progsOf(R, m)) if (!mOf.has(p.id)) mOf.set(p.id, m); });
      for (const p of ps) known.set(p.id, { type: p.type, nk: nkOf(p, mOf.get(p.id) || null) });
    } catch (e) { /* the kinds of new ones are then only told by their keys */ }
    try { c0 = counts(); } catch (e) { c0 = null; }
    trapSet();
    wrapAll();
    if (!panel) {
      panel = document.createElement('div'); panel.id = 'perf-panel';
      panel.style.cssText = 'position:fixed;right:8px;bottom:8px;z-index:9999;font:11px/1.45 ui-monospace,Consolas,monospace;color:#e8e8e8;background:rgba(0,0,0,0.72);border:1px solid rgba(255,255,255,0.18);border-radius:6px;padding:6px 9px;pointer-events:none;white-space:nowrap;max-width:46vw;overflow:hidden';
      document.body.appendChild(panel);
    }
    panel.style.display = ''; panel.textContent = '計測中…';
    try { longObs = new PerformanceObserver((l) => { for (const e of l.getEntries()) longTasks.push({ start: e.startTime, d: Math.round(e.duration) }); if (longTasks.length > 100) longTasks.splice(0, longTasks.length - 100); }); longObs.observe({ entryTypes: ['longtask'] }); } catch (e) { longObs = null; }
    try {
      loafObs = new PerformanceObserver((l) => {
        for (const e of l.getEntries()) {
          const sc = e.scripts || [], top = sc.slice().sort((a, b) => b.duration - a.duration)[0];
          loafs.push({ start: e.startTime, end: e.startTime + e.duration, dur: e.duration, script: sc.reduce((a, x) => a + x.duration, 0), styleLayout: e.styleAndLayoutStart ? e.startTime + e.duration - e.styleAndLayoutStart : 0, who: top ? `${top.invoker || ''} ${top.sourceFunctionName || ''}`.trim() : '' });
        }
        if (loafs.length > 300) loafs.splice(0, loafs.length - 300);
      });
      loafObs.observe({ type: 'long-animation-frame' });
    } catch (e) { loafObs = null; }
  };
  PF.disable = function () {
    if (!PF.on) return;
    PF.on = false; unwrapAll(); trapClear(); if (panel) panel.style.display = 'none';
    if (longObs) { longObs.disconnect(); longObs = null; }
    if (loafObs) { loafObs.disconnect(); loafObs = null; }
    cur = null; last = null; inFrame = false; sd = 0; handN = 0; recentMats = [];
  };
  PF.toggle = () => (PF.on ? PF.disable() : PF.enable());
  window.addEventListener('keydown', (e) => {
    if (e.code === 'F8') { e.preventDefault(); PF.toggle(); }
    else if (e.code === 'F7' && PF.on) { e.preventDefault(); PF.copy(); }
  }, true);
  if (/[?&]perf=1/.test(location.search)) window.addEventListener('load', () => setTimeout(PF.enable, 1500));
})();
