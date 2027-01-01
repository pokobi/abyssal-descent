'use strict';
// The difficulty stele of the hall of descent: its screen, its card, and the gold laid in its cuts for the depth chosen.
//  the screen: the difficulties in a list (under them the extra's three - extra, nightmare, abyss: runplan.js R.XT / R.look - as three
//  cards side by side, each with its own levels), the one looked at read out beside them, the records of
//  runs under way under both - taken up again or deleted there. Choosing only turns the lift's sign: the lift is how you leave.
//  the card (walking up to it): the difficulty the lift is set to and what it holds; using it opens the screen.
// What can be seen: every difficulty, what is not yet open with what opens it, the extra hidden until hard (or a harder one) is cleared.
// A shared game's guest cannot choose (L.hooks.canSetDiff) and is told why (L.hooks.diffWhy); the records are offered only when
// L.hooks.canResume allows. The screen keeps the hall's manner (js/hallui.js G.HallUI): its heading, one plain button that leaves, Esc.
// The rules (what a difficulty holds, what opens what, what counts as cleared) are runplan.js's; nothing of them is decided here.
(function () {
  const L = G.Lobby; if (!L || !L.STATIONS) return;
  const R = G.Run, U = G.U, doc = document, GM = () => G.game, I = () => G.input;
  const HU = () => G.HallUI;
  const phone = () => doc.documentElement.classList.contains('m');

  // ---------------- line drawings ----------------
  const svg = (d, cls) => `<svg viewBox="0 0 24 24" aria-hidden="true"${cls ? ` class="${cls}"` : ''}>${d}</svg>`;
  // the stele's own marks: one chevron pointing down for each step deeper (as cut into its bands), ten notches over one for the extra
  const chev = (n) => { let d = ''; const h = 3.6, y0 = 12 - (n - 1) * h / 2 - 1.6; for (let i = 0; i < n; i++) { const y = y0 + i * h; d += `<path d="M6.2 ${y.toFixed(2)}l5.8 4.2 5.8-4.2"/>`; } return d; };
  const GLYPH = {
    easy: svg(chev(1)), normal: svg(chev(2)), hard: svg(chev(3)),
    extra: svg('<path d="M5.6 4.6v5.2M8.8 4.6v5.2M12 4.6v5.2M15.2 4.6v5.2M18.4 4.6v5.2" opacity=".8"/><path d="M6.2 13.6l5.8 4.2 5.8-4.2"/><path d="M4.2 20.6h15.6" opacity=".5"/>'),
  };
  const IC = {
    stele: svg('<path d="M7.2 20.2V8.8a4.8 4.8 0 0 1 9.6 0v11.4"/><path d="M4.6 20.4h14.8"/><path d="M9.8 10.4h4.4M9.8 13.3h4.4M9.8 16.2h2.6" opacity=".7"/>'),
    lift: svg('<path d="M5 3.8v16.4M19 3.8v16.4" opacity=".55"/><path d="M12 5.4v10.2"/><path d="M8.2 12l3.8 3.8 3.8-3.8"/><path d="M7.4 19.6h9.2"/>'),
    book: svg('<path d="M6.2 3.6h8.6l3 3v13.8H6.2z"/><path d="M14.8 3.6v3h3"/><path d="M9 10.6h6M9 13.6h6M9 16.6h3.6" opacity=".7"/>'),
    trash: svg('<path d="M4.8 7h14.4"/><path d="M9.6 7V4.8h4.8V7"/><path d="M6.8 7l.9 12.6h8.6L17.2 7"/><path d="M10.2 10.4v6.2M13.8 10.4v6.2" opacity=".7"/>'),
    lock: svg('<rect x="6.2" y="10.6" width="11.6" height="9" rx="1.2"/><path d="M8.6 10.6V8a3.4 3.4 0 0 1 6.8 0v2.6"/>'),
    play: svg('<path d="M8 5.4v13.2l10.4-6.6z"/>'),
  };

  // ---------------- what the stele knows (all of it read from runplan.js / the save) ----------------
  const BASE = ['easy', 'normal', 'hard'];
  const TIER = ['地上', '入口', '中層', '深層'];
  const canExtra = () => R.maxExtra() >= 1; // (hidden until hard, or some level of the extra, counts as cleared)
  const xmax = () => Math.max(1, R.maxExtra());
  const locked = () => !!(L.hooks.canSetDiff && !L.hooks.canSetDiff());
  const why = () => (L.hooks.diffWhy && L.hooks.diffWhy()) || '今は難易度を変更できない';
  const resumable = () => !L.hooks.canResume || !!L.hooks.canResume();
  const same = (a, b) => a.id === b.id && (a.id !== 'extra' || (a.lv | 0) === (b.lv | 0));
  // the extra's level as it would be taken: the one the lift is set to, else the one picked last (save extraLv)
  const xlvOf = () => (R.cur.id === 'extra' ? R.cur.lv : Math.min(xmax(), Math.max(1, (G.save.data.extraLv | 0) || xmax())));
  const D = (d) => R.DIFFS[d.id];
  const label = (d) => R.label(d);
  const look = (d) => R.look(d);
  const crowns = (d) => { const k = look(d).crowns; return k ? `<span class="ls-cr">${'👑'.repeat(k)}</span>` : ''; };
  const keyOf = (d) => (d.id === 'extra' ? 'extra' + d.lv : d.id);
  // what opens extra level lv: the level under it cleared (lv 1: hard)
  const opens = (lv) => `${lv > 1 ? label({ id: 'extra', lv: lv - 1 }) : R.DIFFS.hard.name}をクリアで解放`;
  // how a difficulty stands cleared, as the codex's records show it: times for a real clear, a mark for one a harder clear passed
  function clearOf(d) { const v = R.clearView(), k = keyOf(d); return v[k] ? `クリア ${v[k]} 回` : k in v ? '✓' : 'まだクリアしていない'; }
  const clearCls = (d) => { const v = R.clearView(), k = keyOf(d); return v[k] ? 'clr' : k in v ? 'clr pass' : ''; };
  // the facts of a difficulty, as the run would have them (the foes' health is the firing range's: lobby.js dummyHp)
  function facts(d) {
    const df = D(d), was = R.cur;
    let hp0 = 0, hp1 = 0, rev = 0;
    R.cur = { id: d.id, lv: d.id === 'extra' ? d.lv : 0 };
    try { hp0 = L.dummyHp(1); hp1 = L.dummyHp(df.areas); rev = R.startRevives(); } finally { R.cur = was; }
    const path = []; for (const s of df.segs) { const t = TIER[R.tierOf(s[0])] || ''; if (path[path.length - 1] !== t) path.push(t); }
    const nb = R.bossCount(undefined, d); // (how many guardians stand in a hall at once: runplan.js)
    return [
      ['道のり', path.length > 1 ? path.join(' → ') : path[0] + 'のみ'],
      ['エリア', `全 ${df.areas}　守護者 ${df.areas / R.CYCLE}`],
      ['敵のHP', `${U.fmt(hp0)} 〜 ${U.fmt(hp1)}`],
      ['魂の灯火', rev ? `${rev}${d.id === 'extra' ? '　増えない' : ''}` : '灯らない'],
      ['ドロップ', d.id === 'easy' || d.id === 'normal' ? '深さどおり' : d.id === 'hard' ? '深さより良い　金品は少なめ' : 'さらに良い　金品は少なめ'],
    ].concat(nb > 1 ? [['守護者', `${nb}体同時`]] : []);
  }
  const rows = () => BASE.map((id) => ({ id, lv: 0 })).concat(canExtra() ? [{ id: 'extra', lv: xlvOf() }] : []);
  const factsHTML = (d) => `<dl class="ls-facts">${facts(d).map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl>`;
  // the records of runs under way (game.js loadRun)
  const p2 = (v) => String(v).padStart(2, '0');
  function slots() {
    const gm = GM(), out = [];
    for (let i = 1; i <= gm.SLOTS; i++) {
      const d = gm.loadRun(i); if (!d) { out.push({ i, empty: true }); continue; }
      const df = d.run && d.run.diff && R.DIFFS[d.run.diff.id] ? d.run.diff : null, cl = G.Classes && G.Classes.BY[d.cls || (d.run && d.run.cls)], t = new Date(d.t);
      out.push({ i, busy: G.Tabs.busy(i), cls: cl, area: d.area, diff: df ? label(df) : '', col: df ? look(df).col : '', with: G.ui.teamOf(d), when: `${t.getMonth() + 1}/${t.getDate()} ${p2(t.getHours())}:${p2(t.getMinutes())}` });
    }
    return out;
  }
  const slotLine = (s) => `${s.cls ? s.cls.name + '・' : ''}エリア ${s.area}${s.diff ? `・<span style="color:${s.col}">${s.diff}</span>` : ''}`;

  // ---------------- doing it ----------------
  function hold() { const gm = GM(); if (gm.state === 'playing') { gm.state = 'modal'; I().exitLock(); } G.ui.showInteract(null); }
  function choose(d, quiet) {
    if (locked()) { G.sfx.ui('deny'); return false; }
    if (d.id === 'extra' && !R.unlocked('extra', d.lv)) { G.sfx.ui('deny'); return false; }
    const was = R.key();
    L.setDiff({ id: d.id, lv: d.id === 'extra' ? d.lv : 0 }); L.keepDiff();
    if (d.id === 'extra') { G.save.data.extraLv = d.lv; G.save.write(); }
    if (!quiet && R.key() !== was) {
      if (d.id === 'extra' && G.sfx.hellSting) G.sfx.hellSting(((d.lv | 0) - 1) / (R.XMAX - 1) * 0.6, true); else G.sfx.ui('select');
    }
    glowTick(true);
    return true;
  }
  function resume(i) { if (G.Tabs.busy(i)) { G.sfx.ui('deny'); return; } G.sfx.ui('select'); if (L.hooks.resume) L.hooks.resume(i, () => { hold(); draw(true); }); else GM().continueRun(i); }
  function del(i) { if (G.Tabs.busy(i)) { G.sfx.ui('deny'); return; } G.sfx.ui('click'); G.ui.slotConfirmDelete(i, () => { hold(); draw(true); }); }

  // ---------------- the stele marks the depth chosen: gold laid in the cuts of its band (and in the extra's notches) ----------------
  // (laid over, not added as light: an added glow does not show on the stone where the lamps light it)
  // The stone (lobby_look.js ST.stele): bands at 0.12 / 0.74 / 1.24 / 1.74 / 2.24 m over its foot at 0.38; three chevrons in the band of
  // hard, two in normal's, one in easy's, eleven notches low in the extra's (5 for the extra, 5 for the nightmare, one tall one for the
  // abyss: notchAt, the same as lobby_look.js STELE_NOTCH). Drawn on planes just before its face.
  const SB = { y0: 0.38, b: [0.12, 0.74, 1.24, 1.74, 2.24], z: 0.262, ppm: 420 };
  const glow = { w: null, grp: null, planes: {}, sig: '', t: 0 };
  // where notch lv stands on the stone ([x, half its height, half its width] in m): the extra's five, a gap, the nightmare's five, a gap,
  // the abyss's tall wide one - where lobby_look.js cut them (LL.STELE_NOTCH)
  const notchAt = (lv) => (G.LobbyLook && G.LobbyLook.STELE_NOTCH ? G.LobbyLook.STELE_NOTCH(lv) : lv <= 5 ? [-0.5 + (lv - 1) * 0.072, 0.12, 0.012] : lv <= 10 ? [-0.07 + (lv - 6) * 0.072, 0.12, 0.012] : [0.37, 0.2, 0.03]);
  function bandTex(id, xl, xm) {
    const W = 1.1, H = 0.4, c = doc.createElement('canvas'); c.width = Math.round(W * SB.ppm); c.height = Math.round(H * SB.ppm);
    const g = c.getContext('2d'), k = SB.ppm, X = (x) => (x + W / 2) * k, Y = (y) => (H / 2 - y) * k;
    g.lineCap = 'round'; g.lineJoin = 'round';
    const stroke = (fn, a, w, blur, col) => { g.save(); g.globalAlpha = a; g.lineWidth = w * k; g.shadowColor = col || 'rgba(255,255,255,0.5)'; g.shadowBlur = blur; g.strokeStyle = col || '#ffffff'; g.beginPath(); fn(); g.stroke(); g.restore(); };
    if (id === 'extra') {
      // the notches: lv 1 at the left as you face it; the ones open faint, the one chosen alight, each in its difficulty's colour
      for (let lv = 1; lv <= R.XMAX; lv++) {
        const [x, hh, hw] = notchAt(lv), a = lv === xl ? 1 : lv <= xm ? 0.34 : 0, c = R.look({ id: 'extra', lv }), on = lv === xl, top = lv === R.XMAX;
        if (!a) continue;
        // (the abyss's: red along its sides, gold down its middle)
        if (top) stroke(() => { g.moveTo(X(x), Y(hh - 0.02)); g.lineTo(X(x), Y(-hh + 0.02)); }, a, hw * 1.6, on ? 8 : 3, c.col);
        stroke(() => { g.moveTo(X(x), Y(hh - 0.02)); g.lineTo(X(x), Y(-hh + 0.02)); }, a, top ? hw * 0.7 : 0.012, on ? 6 : 2, on || top ? c.col2 : c.col);
      }
    } else {
      const n = id === 'hard' ? 3 : id === 'normal' ? 2 : 1, xs = n === 3 ? [-0.3, 0, 0.3] : n === 2 ? [-0.16, 0.16] : [0];
      for (const cx of xs) stroke(() => { g.moveTo(X(cx - 0.13), Y(0.07)); g.lineTo(X(cx), Y(-0.05)); g.lineTo(X(cx + 0.13), Y(0.07)); }, 1, 0.012, 5);
    }
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.userData.own = true;
    return tex;
  }
  function glowBuild(w) {
    const st = w.lobbyRefs && w.lobbyRefs.stations && w.lobbyRefs.stations.stele; if (!st) return false;
    glow.w = w; glow.planes = {}; glow.sig = '';
    glow.grp = new THREE.Group(); glow.grp.name = 'stele_glow'; st.add(glow.grp);
    const mid = (i) => SB.y0 + (SB.b[i] + SB.b[i + 1]) / 2;
    const at = { hard: mid(1), normal: mid(2), easy: mid(3), extra: SB.y0 + 0.43 };
    for (const id in at) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.4), new THREE.MeshStandardMaterial({ transparent: true, depthWrite: false, opacity: 0, color: 0xd8b070, roughness: 0.42, metalness: 0.7, emissive: 0x8a4c1c, emissiveIntensity: 0.22, polygonOffset: true, polygonOffsetFactor: -2 }));
      if (id === 'extra') { m.material.color.set(0xffffff); m.material.emissive.set(0x707070); } // (its notches carry their difficulty's colour)
      m.position.set(0, at[id], SB.z + (id === 'extra' ? 0.004 : 0)); m.renderOrder = 3; m.visible = false; glow.grp.add(m); glow.planes[id] = m;
    }
    return true;
  }
  function glowTick(force) {
    const w = G.world, on = L.active && w && w.lobby;
    if (!on) { if (glow.grp) glow.grp.visible = false; return; }
    if (glow.w !== w && !glowBuild(w)) return;
    glow.grp.visible = true;
    const xl = R.cur.id === 'extra' ? R.cur.lv : 0, xm = R.maxExtra(), sig = R.key() + '|' + xm;
    if (sig !== glow.sig || force) {
      glow.sig = sig;
      for (const id in glow.planes) {
        const m = glow.planes[id], show = R.cur.id === id || (id === 'extra' && xm > 0);
        if (m.material.map) { m.material.map.dispose(); m.material.map = null; m.material.emissiveMap = null; }
        if (show) { m.material.map = m.material.emissiveMap = bandTex(id, xl, xm); m.material.needsUpdate = true; }
        m.visible = show; m.userData.k = R.cur.id === id ? 1 : 0.55;
      }
    }
    // a slow breath, like coals
    glow.t += 0.016;
    for (const id in glow.planes) { const m = glow.planes[id]; if (m.visible) m.material.opacity = m.userData.k; m.material.emissiveIntensity = 0.2 + 0.05 * Math.sin(glow.t * 1.7) + 0.03 * Math.sin(glow.t * 4.3); }
  }

  // ---------------- the look ----------------
  const CSS = `
  .ls-ic svg, .ls-gl svg, .ls-btn svg { width: 100%; height: 100%; fill: none; stroke: currentColor; stroke-width: 1.5; stroke-linecap: round; stroke-linejoin: round; overflow: visible; }
  .ls-ic { display: inline-grid; place-items: center; flex: none; }
  .ls-gl { display: grid; place-items: center; flex: none; width: 44px; height: 44px; border-radius: 50%; color: var(--dc, #dcc690);
    background: radial-gradient(circle at 50% 40%, rgba(60, 48, 30, 0.9), rgba(12, 10, 7, 0.95)); box-shadow: inset 0 0 0 1px #070605, inset 0 0 0 2px color-mix(in srgb, var(--dc, #c9a45c) 45%, rgba(201, 164, 92, 0.3)); }
  .ls-gl svg { width: 26px; height: 26px; filter: drop-shadow(0 1px 1px rgba(0, 0, 0, 0.9)); }
  .ls-facts { display: grid; grid-template-columns: auto 1fr; gap: 0; margin: 0; font-size: 13px; }
  .ls-facts dt, .ls-facts dd { margin: 0; padding: 5px 0; border-bottom: 1px solid rgba(170, 138, 84, 0.14); }
  .ls-facts dt { padding-right: 18px; color: #a99d88; letter-spacing: 0.12em; font-size: 12px; white-space: nowrap; }
  .ls-facts dd { color: #e8dcc0; }
  .ls-lv { display: flex; gap: 3px; }
  .ls-lv button, .ls-xb .ls-lvb { pointer-events: auto; cursor: pointer; position: relative; flex: 1; min-width: 0; height: 30px; padding: 0; display: grid; place-items: center; font: 600 12px/1 'Cinzel', var(--serif);
    color: color-mix(in srgb, var(--dc) 70%, #c8c0b0); background: rgba(10, 10, 14, 0.7); border: 1px solid color-mix(in srgb, var(--dc) 32%, transparent); border-radius: 2px; }
  .ls-lv button:hover, .ls-xb:hover .ls-lvb { border-color: color-mix(in srgb, var(--dc) 75%, transparent); color: color-mix(in srgb, var(--dc2) 60%, #fff); }
  .ls-lv button.on, .ls-xb.on .ls-lvb { color: #0d0c10; background: linear-gradient(180deg, var(--dc2), var(--dc)); border-color: color-mix(in srgb, var(--dc2) 70%, #fff); box-shadow: 0 0 10px color-mix(in srgb, var(--dc) 40%, transparent); }
  .ls-lv button.shut { color: #4e5560; border-style: dashed; border-color: rgba(120, 130, 150, 0.25); background: rgba(6, 6, 8, 0.6); }
  .ls-lv button.shut svg { width: 12px; height: 12px; fill: none; stroke: currentColor; stroke-width: 1.8; }
  .ls-lv button.view, .ls-xb.view .ls-lvb { box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--dc2) 80%, transparent); }
  /* (a level cleared: a short line under its number) */
  .ls-lv button.clr::after, .ls-xb.clr .ls-lvb::after { content: ''; position: absolute; left: 32%; right: 32%; bottom: 4px; height: 1px; background: currentColor; opacity: 0.7; }
  .ls-xb .ls-lvb { width: 100%; letter-spacing: 0.3em; }
  /* the extra's three, side by side: crowns, name, levels (the abyss's card is one button) */
  .ls-cr { display: inline-flex; align-items: center; gap: 1px; flex: none; }
  .ls-cr .gx { width: 13px; height: 13px; }
  .ls-xs { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 6px; }
  .ls-xc { position: relative; display: flex; flex-direction: column; gap: 6px; min-width: 0; padding: 7px 7px 8px; text-align: left; font: inherit; color: var(--text);
    background: color-mix(in srgb, var(--dc) 5%, rgba(10, 8, 6, 0.62)); border: 1px solid color-mix(in srgb, var(--dc) 26%, rgba(170, 138, 84, 0.18)); border-radius: 3px; box-shadow: inset 0 0 0 1px rgba(0, 0, 0, 0.6); }
  .ls-xc.on { border-color: color-mix(in srgb, var(--dc) 70%, transparent); background: color-mix(in srgb, var(--dc) 9%, rgba(12, 10, 7, 0.9)); box-shadow: inset 0 0 0 1px rgba(0, 0, 0, 0.6), inset 0 3px 0 var(--dc); }
  .ls-xc.sv:not(.on) { border-color: color-mix(in srgb, var(--dc) 50%, transparent); }
  .ls-xb { pointer-events: auto; cursor: pointer; }
  .ls-xh { display: flex; align-items: center; gap: 6px; min-width: 0; height: 18px; }
  .ls-xh b { font-size: 14px; letter-spacing: 0.08em; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; color: color-mix(in srgb, var(--dc) 60%, #f0dcae); }
  .ls-xc.shut .ls-xh b { color: #6e6658; }
  .ls-xc.shut .ls-cr { opacity: 0.45; }
  .ls-xk { pointer-events: auto; cursor: pointer; display: flex; align-items: center; gap: 6px; height: 30px; padding: 0 6px; min-width: 0; text-align: left; font: inherit; color: #8f8470;
    background: rgba(6, 6, 8, 0.6); border: 1px dashed rgba(120, 130, 150, 0.25); border-radius: 2px; }
  .ls-xk svg { width: 13px; height: 13px; flex: none; fill: none; stroke: currentColor; stroke-width: 1.8; }
  .ls-xk span { display: flex; flex-direction: column; min-width: 0; font-size: 10.5px; line-height: 1.2; white-space: nowrap; }
  .ls-xk.view { box-shadow: inset 0 0 0 1px rgba(200, 190, 170, 0.5); }
  .ls-det-n .ls-cr { margin-right: 8px; vertical-align: 2px; }
  .ls-det-n .ls-cr .gx { width: 20px; height: 20px; }
  .ls-shut { display: flex; align-items: center; gap: 8px; margin-top: 10px; padding: 8px 10px; font-size: 12.5px; color: #b8ac94; background: rgba(8, 7, 5, 0.6); border: 1px dashed rgba(170, 138, 84, 0.32); border-radius: 2px; }
  .ls-shut i { width: 15px; height: 15px; flex: none; color: #9a8466; }
  .ls-shut i svg { width: 100%; height: 100%; fill: none; stroke: currentColor; stroke-width: 1.7; }

  /* ---- the screen ---- */
  .ls-a { width: min(1000px, 95vw); }
  .ls-now { display: flex; align-items: center; justify-content: center; flex-wrap: wrap; gap: 4px 8px; margin: 6px 0 0; font-size: 14px; color: #d8ccb0; }
  .ls-now .ls-ic { width: 18px; height: 18px; color: #cbb682; }
  .ls-now b { font-size: 16px; letter-spacing: 0.06em; }
  .ls-now small { flex-basis: 100%; text-align: center; font-size: 12.5px; color: #a99d88; }
  .ls-why { display: flex; align-items: center; justify-content: center; gap: 8px; margin: 8px auto 0; max-width: 560px; padding: 6px 12px; font-size: 13px; color: #e0bc94;
    background: rgba(40, 22, 10, 0.45); border: 1px solid rgba(200, 130, 80, 0.32); border-radius: 2px; }
  .ls-why .ls-ic { width: 15px; height: 15px; color: #d8a070; }
  .ls-a-main { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.05fr); gap: 18px; align-items: start; }
  .ls-list { display: flex; flex-direction: column; gap: 6px; }
  .ls-row { pointer-events: auto; cursor: pointer; position: relative; display: flex; align-items: center; gap: 12px; width: 100%; padding: 9px 12px; text-align: left; color: var(--text);
    background: rgba(10, 8, 6, 0.62); border: 1px solid rgba(170, 138, 84, 0.22); border-radius: 3px; box-shadow: inset 0 0 0 1px rgba(0, 0, 0, 0.6); font: inherit; }
  .ls-row:hover { background: rgba(26, 21, 15, 0.86); border-color: rgba(201, 164, 92, 0.5); }
  .ls-row.on { border-color: color-mix(in srgb, var(--dc) 70%, transparent); background: color-mix(in srgb, var(--dc) 7%, rgba(12, 10, 7, 0.9)); box-shadow: inset 0 0 0 1px rgba(0, 0, 0, 0.6), inset 3px 0 0 var(--dc); }
  .ls-row .ls-tx { display: flex; flex-direction: column; gap: 2px; min-width: 0; flex: 1; }
  .ls-row .ls-tx b { font-size: 16px; letter-spacing: 0.08em; color: color-mix(in srgb, var(--dc) 55%, #f0dcae); }
  .ls-row .ls-tx small { font-size: 12px; color: #a99d88; }
  .ls-tag { display: flex; align-items: center; gap: 4px; padding: 3px 8px 3px 5px; font-size: 11px; font-style: normal; letter-spacing: 0.12em; color: #1a140c; background: color-mix(in srgb, var(--dc) 70%, #e8d8b0); border-radius: 2px; white-space: nowrap; }
  .ls-tag .ls-ic { width: 13px; height: 13px; }
  .ls-tag .ls-ic svg { stroke-width: 2; }
  .ls-det { position: relative; padding: 14px 16px 12px; background: rgba(8, 7, 5, 0.7); border: 1px solid color-mix(in srgb, var(--dc) 40%, rgba(170, 138, 84, 0.3)); border-radius: 3px;
    box-shadow: inset 0 0 0 1px rgba(0, 0, 0, 0.7), inset 0 0 40px rgba(0, 0, 0, 0.45); }
  .ls-det-h { display: flex; align-items: center; gap: 14px; padding-bottom: 10px; margin-bottom: 8px; border-bottom: 1px solid color-mix(in srgb, var(--dc) 35%, transparent); }
  .ls-det-h .ls-gl { width: 56px; height: 56px; }
  .ls-det-h .ls-gl svg { width: 32px; height: 32px; }
  .ls-det-n { font-size: 24px; font-weight: 700; letter-spacing: 0.12em; color: color-mix(in srgb, var(--dc) 60%, #f6e6c0); text-shadow: 0 1px 0 #000; }
  .ls-det-s { margin-top: 2px; font-size: 12px; color: #a99d88; }
  .ls-det-d { margin: 0 0 8px; font-size: 13.5px; line-height: 1.6; color: #ddd3c0; }
  .ls-recs { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; }
  .ls-rec { display: flex; align-items: stretch; gap: 0; padding: 0; }
  .ls-go { pointer-events: auto; cursor: pointer; flex: 1; min-width: 0; display: flex; align-items: center; gap: 10px; padding: 8px 6px 8px 10px; text-align: left; font: inherit; color: inherit; background: none; border: 0; }
  .ls-rec .mt-ic { width: 34px; height: 34px; flex: none; font-size: 17px; }
  .ls-rec .mt-ic svg { width: 19px; height: 19px; fill: none; stroke: #cbb682; stroke-width: 1.5; stroke-linecap: round; stroke-linejoin: round; }
  .ls-rec.own:hover { background: rgba(30, 24, 16, 0.9); border-color: rgba(236, 212, 154, 0.75); }
  /* (its run is being played in another tab: js/tabs.js) */
  .ls-rec.own.busy, .ls-rec.own.busy:hover { background: rgba(10, 8, 6, 0.62); border-color: rgba(170, 138, 84, 0.22); }
  .ls-rec.busy .ls-go, .ls-rec.busy .ls-btn { cursor: default; }
  .ls-rec.busy .mt-ic, .ls-rec.busy .mt-tx b, .ls-rec.busy .ls-btn { opacity: 0.45; }
  .ls-rec .mt-tx { min-width: 0; }
  .ls-rec .mt-tx b { display: flex; align-items: center; gap: 8px; }
  .ls-goh { display: inline-flex; align-items: center; gap: 3px; margin-left: auto; font-style: normal; font-size: 11px; font-weight: 600; letter-spacing: 0.14em; color: var(--gold2); opacity: 0; transition: opacity .12s; }
  .ls-goh svg { width: 10px; height: 10px; fill: currentColor; stroke: none; }
  .ls-rec.own:hover .ls-goh, .ls-go:focus-visible .ls-goh { opacity: 1; }
  html.m .ls-goh { opacity: 0.9; }
  .ls-rec .ls-btn { align-self: flex-start; margin: 8px 8px 0 0; }
  .ls-rec.none { padding: 8px 10px; gap: 10px; align-items: center; opacity: 0.55; }
  .ls-rec.none .mt-tx b { color: #8a7e68; }
  .ls-btn { pointer-events: auto; cursor: pointer; display: grid; place-items: center; flex: none; width: 30px; height: 30px; padding: 0; color: #a3927a; background: rgba(10, 8, 6, 0.6); border: 1px solid rgba(170, 138, 84, 0.25); border-radius: 2px; }
  .ls-btn svg { width: 16px; height: 16px; }
  .ls-btn:hover { color: #f0d8a0; border-color: rgba(201, 164, 92, 0.7); }
  .ls-hint { font-size: 11.5px; color: #8f826c; letter-spacing: 0.06em; }
  html.m .ls-a { width: calc(100vw / var(--mz, 0.72) - 28px); }
  html.m .ls-a-main { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 12px; }
  html.m .ls-recs { grid-template-columns: 1fr; }
  html.m .ls-lv button, html.m .ls-xb .ls-lvb, html.m .ls-xk { height: 36px; }
  html.m .ls-btn { width: 40px; height: 40px; }
  html.m .ls-hint { display: none; }

  /* ---- the card, walking up to it ---- */
  #interact-panel .ls-cfs { display: grid; grid-template-columns: auto auto auto minmax(0, 1fr); justify-content: start; column-gap: 10px; row-gap: 2px; margin-top: 2px; font-size: 12px; }
  #interact-panel .ls-cf.wide b { grid-column: span 3; }
  #interact-panel .ls-cf:nth-child(2n):not(.wide) span { padding-left: 10px; border-left: 1px solid rgba(170, 138, 84, 0.25); }
  #interact-panel .ls-cf { display: contents; }
  #interact-panel .ls-cf span { color: #a99d88; letter-spacing: 0.08em; white-space: nowrap; }
  #interact-panel .ls-cf b { font-weight: 500; color: #e8dcc0; white-space: nowrap; }
  /* (a phone's card stands under the row of menus: the foes and the lanterns only) */
  html.m #interact-panel .ls-cf.ph { display: none; }
  #interact-panel .ls-cn { display: flex; align-items: center; gap: 6px; font-size: 12px; color: #b8ac94; }
  #interact-panel .ls-cn + .ls-cn { margin-top: 2px; }
  #interact-panel .ls-cn svg { width: 14px; height: 14px; flex: none; fill: none; stroke: #cbb682; stroke-width: 1.6; stroke-linecap: round; stroke-linejoin: round; }
  #interact-panel .ls-cn .ls-cr .gx { width: 13px; height: 13px; }
  #interact-panel .ls-cn.why { color: #e0bc94; }
  #interact-panel .ip-icon > .ls-ic { display: grid; place-items: center; width: 100%; height: 100%; color: #dcc690; }
  #interact-panel .ip-icon > .ls-ic svg { width: 58%; height: 58%; filter: drop-shadow(0 1px 1px rgba(0, 0, 0, 0.9)); }
  `;
  { const st = doc.createElement('style'); st.textContent = CSS; doc.head.appendChild(st); }

  // ---------------- the screen ----------------
  let view = null; // the difficulty read out on the right (null: the lift's)
  function open() { hold(); G.sfx.ui('open'); view = null; draw(true); }
  function rowHTML(d, on, small) {
    const df = D(d), cur = d.id === R.cur.id;
    return `<button class="ls-row${on ? ' on' : ''}" data-d="${d.id}" style="--dc:${df.col}"><i class="ls-gl">${GLYPH[d.id]}</i><span class="ls-tx"><b>${df.name}</b><small>${small}</small></span>${cur ? `<em class="ls-tag"><i class="ls-ic">${IC.lift}</i>昇降機</em>` : ''}</button>`;
  }
  // the extra's three difficulties as cards side by side (v: the extra level looked at, 0 for none). The buttons keep the inner level
  // (data-lv 1 .. R.XMAX); what they show is the level within their difficulty (R.look(d).n)
  function xCards(v) {
    const xm = xmax(), xl = R.cur.id === 'extra' ? R.cur.lv : 0;
    return `<div class="ls-xs">${R.XT.map((X, i) => {
      const t = i + 1, open = X.from <= xm, lift = xl && R.xtOf(xl) === i, seen = v && R.xtOf(v) === i;
      const st = `style="--dc:${X.col};--dc2:${X.col2}"`, cls = `${lift ? ' on' : ''}${seen ? ' sv' : ''}${open ? '' : ' shut'}`;
      const head = `<div class="ls-xh">${crowns({ id: 'extra', lv: X.from })}<b>${X.name}</b></div>`;
      // not open yet: a lock and what opens it (pressed, it reads the difficulty out)
      const shut = `<button class="ls-xk shut${seen ? ' view' : ''}" data-lv="${X.from}" aria-label="${X.name}">${IC.lock}<span><b>${label({ id: 'extra', lv: X.from - 1 })}</b>クリアで解放</span></button>`;
      if (X.to === X.from) { // (the abyss: one level, the card itself the button)
        const d = { id: 'extra', lv: X.from }, c = clearCls(d);
        if (!open) return `<div class="ls-xc${cls}" data-t="${t}" ${st}>${head}${shut}</div>`;
        return `<button class="ls-xc ls-xb${cls}${v === X.from && xl !== X.from ? ' view' : ''}${c ? ' ' + c : ''}" data-t="${t}" data-lv="${X.from}" ${st} aria-label="${X.name}" title="${X.name}：${clearOf(d)}">${head}<span class="ls-lvb">${X.en}</span></button>`;
      }
      let h = '';
      for (let lv = X.from; lv <= X.to; lv++) {
        const ok = lv <= xm, d = { id: 'extra', lv }, c = ok ? clearCls(d) : '', nm = label(d);
        h += `<button data-lv="${lv}" class="${lv === xl ? 'on' : ''}${ok ? '' : ' shut'}${v === lv && lv !== xl ? ' view' : ''}${c ? ' ' + c : ''}" aria-label="${nm}" title="${nm}：${ok ? clearOf(d) : opens(lv)}">${ok ? lv - X.from + 1 : IC.lock}</button>`;
      }
      return `<div class="ls-xc${cls}" data-t="${t}" ${st}>${head}${open ? `<div class="ls-lv">${h}</div>` : shut}</div>`;
    }).join('')}</div>`;
  }
  function detailHTML(d) {
    const lk = look(d), shut = d.id === 'extra' && !R.unlocked('extra', d.lv);
    return `<div class="ls-det-h"><i class="ls-gl">${GLYPH[d.id]}</i><div><div class="ls-det-n">${crowns(d)}${label(d)}</div><div class="ls-det-s">${shut ? '未解放' : clearOf(d)}</div></div></div>
      ${lk.desc ? `<p class="ls-det-d">${lk.desc}</p>` : ''}${factsHTML(d)}
      ${shut ? `<div class="ls-shut"><i>${IC.lock}</i>${opens(d.lv)}</div>` : ''}`;
  }
  function recsHTML() {
    return `<div class="ls-recs">${slots().map((s) => s.empty
      ? `<div class="mt-card ls-rec none"><div class="mt-ic">${IC.book}</div><div class="mt-tx"><b>スロット${s.i}</b><small>空き</small></div></div>`
      : `<div class="mt-card ls-rec own${s.busy ? ' busy' : ''}"><button class="ls-go" data-go="${s.i}"><div class="mt-ic">${s.cls ? s.cls.icon : IC.book}</div><div class="mt-tx"><b>スロット${s.i}${s.busy ? '' : `<em class="ls-goh">${IC.play}再開する</em>`}</b><small>${slotLine(s)}</small><small>${s.busy ? G.Tabs.WHY : `${s.when} に保存${s.with ? '　👥 ' + s.with : ''}`}</small></div></button><button class="ls-btn" data-del="${s.i}" aria-label="この記録を消す" title="この記録を消す">${IC.trash}</button></div>`).join('')}</div>`;
  }
  function body() {
    const lock = locked(), v = view || { id: R.cur.id, lv: R.cur.id === 'extra' ? R.cur.lv : 0 }, note = L.hooks.diffNote && L.hooks.diffNote();
    let list = '';
    for (const d of rows()) {
      if (d.id === 'extra') list += xCards(v.id === 'extra' ? v.lv : 0);
      else list += rowHTML(d, v.id === d.id, clearOf(d));
    }
    const recs = resumable() ? `<div class="mt-sec">記録</div>${recsHTML()}` : '';
    return `<div class="ls-now"><i class="ls-ic">${IC.lift}</i>昇降機は <b style="color:${look().col}">${crowns(R.cur)}${R.label()}</b> で降りる${note ? `<small>${note}</small>` : ''}</div>
      ${lock ? `<div class="ls-why"><i class="ls-ic">${IC.lock}</i>${why()}</div>` : ''}
      <div class="ls-a-main"><div><div class="mt-sec">難易度</div><div class="ls-list">${list}</div></div>
      <div><div class="mt-sec">${same(v, R.cur) ? '選んでいる難易度' : '見ている難易度'}</div><div class="ls-det" style="--dc:${look(v).col}">${detailHTML(v)}</div></div></div>
      ${recs}`;
  }
  // (left / right go through the extra's levels alone: named only while one of them is read out)
  const hint = () => (locked() ? '' : `↑↓ 難易度${(view || R.cur).id === 'extra' ? '　←→ 段' : ''}`);
  function draw(first) {
    if (G.NuStele) return G.NuStele.draw(first); // (the PC's own: js/nuistele.js)
    const b = body();
    if (first || !doc.querySelector('#screens .ls-a')) {
      const H = HU(), head = H ? H.title('stele', '難易度の碑') : '<h2>難易度の碑</h2>';
      const s = G.ui.screen(`<div class="panel mt-wrap ls-a">${head}<div class="ls-a-body">${b}</div>
        <div class="mt-foot"><span class="ls-hint">${hint()}</span><span class="hs-sp"></span><button class="btn" id="ls-close" data-esc>↩ 閉じる</button></div></div>`, 'dim mt-screen');
      wire(s);
    } else {
      G.ui.morph(doc.querySelector('#screens .ls-a-body'), b);
      const h = doc.querySelector('#screens .ls-hint'); if (h && h.textContent !== hint()) h.textContent = hint();
    }
  }
  function wire(s) {
    if (s._lsWired) return; s._lsWired = 1; // (the screen drawn again in place keeps its node and these listeners)
    s.addEventListener('click', (e) => {
      const t = e.target.closest('[data-go], [data-del], [data-lv], [data-d], #ls-close'); if (!t) return;
      if (t.id === 'ls-close') { G.sfx.ui('back'); return L.closeUI(); }
      if (t.dataset.del) return del(+t.dataset.del);
      if (t.dataset.go) return resume(+t.dataset.go);
      if (t.dataset.lv) { const lv = +t.dataset.lv; view = { id: 'extra', lv }; if (R.unlocked('extra', lv) && !locked()) choose(view); else G.sfx.ui(locked() ? 'click' : 'deny'); return draw(); } // (left / right: the inner levels in a row, across the three)
      if (t.dataset.d) { const id = t.dataset.d, d = id === 'extra' ? { id, lv: xlvOf() } : { id, lv: 0 }; view = d; if (locked()) G.sfx.ui('click'); else choose(d); return draw(); }
    });
    keys(s, (k) => {
      const rs = rows(), v = view || R.cur, i = Math.max(0, rs.findIndex((d) => d.id === v.id));
      if (k === 'up' || k === 'down') { const d = rs[(i + (k === 'up' ? rs.length - 1 : 1)) % rs.length]; view = d; if (!locked()) choose(d); draw(); }
      else if ((k === 'left' || k === 'right') && v.id === 'extra') {
        const lv = (v.lv | 0) + (k === 'left' ? -1 : 1);
        if (lv >= 1 && lv <= xmax()) { view = { id: 'extra', lv }; if (!locked()) choose(view); draw(); } else G.sfx.ui('deny');
      }
    });
  }
  // arrows on the screen while it is up (taken off when it goes)
  function keys(s, fn) {
    const K = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', KeyW: 'up', KeyS: 'down', KeyA: 'left', KeyD: 'right' };
    const h = (e) => {
      if (!s.isConnected) return window.removeEventListener('keydown', h, true);
      const k = K[e.code]; if (!k || e.repeat || doc.querySelector('#screens .choice')) return;
      e.preventDefault(); e.stopPropagation(); fn(k);
    };
    window.addEventListener('keydown', h, true);
  }

  // ---------------- the card ----------------
  function info() {
    const d = { id: R.cur.id, lv: R.cur.lv }, lk = look(d), lock = locked(), xm = R.maxExtra(), recs = resumable() ? GM().slotsUsed() : 0;
    // (two to a line: the road and its length, the foes and the lanterns; what is found on its own. On a phone the foes and the lanterns)
    const fs = facts(d).map(([k, v], i) => `<div class="ls-cf${i >= 4 ? ' wide' : ''}${(i >= 2 && i <= 3) || i >= 5 ? '' : ' ph'}"><span>${k}</span><b>${v}</b></div>`).join('');
    const notes = [];
    if (lock) notes.push(`<span class="ls-cn why">${IC.lock}${why()}</span>`);
    else if (d.id === 'extra' && xm < R.XMAX) notes.push(`<span class="ls-cn">${IC.lock}${label({ id: 'extra', lv: xm + 1 })}：${opens(xm + 1)}</span>`);
    if (recs) notes.push(`<span class="ls-cn">${IC.book}記録 ${recs}件</span>`);
    return {
      icon: `<i class="ls-ic">${IC.stele}</i>`, rc: '#d8b070',
      cat: `昇降機：<b style="color:${lk.col}">${crowns(d)}${R.label()}</b>　${clearOf(d)}`,
      desc: lk.desc, stats: `<div class="ls-cfs">${fs}</div>`, note: notes.join(''),
      action: lock ? '見る' : '選ぶ', k: R.key() + '|' + recs + '|' + xm + '|' + lock,
    };
  }

  // the card's key (E 選ぶ) pressed with the pointer while Alt lets it out (js/freeptr.js presses what the HUD marks data-press)
  function markCard() {
    const k = doc.querySelector('#interact-panel:not(.hidden) .ip-key'); if (!k) return;
    const mine = String(G.ui._ikey || '').startsWith('lobby_stele');
    if (mine && k.dataset.press !== 'stele') k.dataset.press = 'stele';
  }
  doc.addEventListener('click', (e) => {
    const k = e.target.closest && e.target.closest('#interact-panel [data-press="stele"]');
    if (!k || !I().free || !L.active || GM().state !== 'playing') return;
    e.preventDefault(); e.stopPropagation(); open();
  }, true);

  // each frame in the hall: the lit band, the card's key made pressable
  const tick0 = L.tick;
  L.tick = function (dt) { tick0.call(this, dt); glowTick(false); markCard(); };
  // (the hall w is left: its glows, and through them the whole of it, are let go of. The next hall's own are built as it is first ticked)
  { const left0 = L.left; L.left = function (w) { left0.call(this, w); if (glow.w === w) { glow.w = glow.grp = null; glow.planes = {}; glow.sig = ''; } }; }
  // (a run taken up or left in another tab while the screen is open: its record drawn again)
  G.on('tabs', () => { if (L.active && doc.querySelector('#screens .ls-a')) draw(); });
  L.stele = { open, info, rows, facts, choose, slots, glow: () => glow };
  // (what the PC's own screen of it is drawn from: js/nuistele.js)
  L.stele.parts = { GLYPH, rows, facts, slots, choose, resume, del, clearOf, clearCls, opens, locked, why, resumable, canExtra, xmax, get view() { return view; }, set view(d) { view = d; } };
})();
