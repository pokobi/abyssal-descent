'use strict';
// Co-op: the hall of descent (js/lobby.js, G.Lobby) as the room. Alone, the hall is solo's own and nothing here acts (no seam is filled, the
// panel and the lift's lights are not shown). Once a friend has come (or you went to one) everyone stands in the same hall: the others walk
// there in their class's clothes, the gun of their kit in hand, their name over them. The lift is the ready button - all aboard for two
// seconds and the room goes down together; the host may take everyone down at once from the board on the shaft wall. The stele's difficulty
// is the host's (everyone's sign and board follow it); the bench, the codex, the merits and the firing range are each one's own. The bell is
// the friends' (friends.js). After a run - won, wiped, cut off - everyone comes back to this hall, the room still open; from a run won,
// all at once, when each has said so.
// Everything here goes through the hall's seams (G.Lobby.hooks, G.Lobby.STATIONS) and wraps core.js / lobby.js from outside.
//   on the wire: 'p' / 'fx' / 'sh' / 'mk' carry h (1: said from the hall), so what is said in the hall is not drawn in a run and the other
//   way round; 'ls' r and 'lr' rdy mean "aboard the lift"; 'lr' ar is the area of the run under way (for one waiting in its own hall)
(function () {
  const K = G.Coop, U = G.U, esc = U.esc, V = U.V;
  const GM = () => G.game, LB = () => G.Lobby;
  const qs = new URLSearchParams(location.search);
  const COLS = ['#ffd27a', '#7ad0ff', '#ff9ab0', '#9aef8a'];
  const pcol = (id) => (K.colOf ? K.colOf(id) : COLS[id % COLS.length]);
  const snd = (k, a, b, c) => { try { if (G.sfx && G.sfx[k]) G.sfx[k](a, b, c); } catch (e) { /* no sound now */ } };
  const diffName = (d) => G.Run.label(d);
  const clsOf = (id) => (G.Classes.BY[id] ? G.Classes.BY[id] : null);

  // standing in the hall (not in a run, not on a result screen)
  Object.defineProperty(K, 'hall', { get: () => !K.live && !!(G.Lobby && G.Lobby.active), configurable: true });
  // another player is where you are: both in the hall, or both in the run (and heard from at least once)
  K.samePlace = (rp) => rp.first !== undefined && !!rp.inHall === !!K.hall;

  // ---------------- where a message was said ----------------
  const PLACED = { p: 1, fx: 1, sh: 1, mk: 1 };
  const send0 = K.send;
  K.send = function (m, to) { if (m && PLACED[m.t] && m.h === undefined) m.h = K.hall ? 1 : 0; return send0.call(this, m, to); };
  { const hp = K.handlers.p; K.handlers.p = function (m, from) { hp(m, from); const rp = K.players.get(m.i); if (rp && m.i !== K.id) rp.inHall = !!m.h; }; }
  const here = (m) => !!m.h === !!K.hall;

  // ---------------- the look ----------------
  const CSS = `
    #hm-say{font:700 14px 'Noto Sans JP',sans-serif;color:var(--gold2);margin-top:12px;min-height:20px;text-align:center}
  #coop-lobby.hall{background:none}
  #coop-lobby.hall .lb-bg,#coop-lobby.hall section{display:none!important}
  #coop-hall{position:fixed;left:14px;bottom:215px;z-index:800;width:252px;pointer-events:none;font-family:var(--serif);color:#efe2c4;text-shadow:0 1px 2px #000;display:none}
  #coop-hall .hl-box{padding:11px 13px 10px;background-image:linear-gradient(180deg,rgba(30,26,21,.9),rgba(12,10,8,.93));border:1px solid #070605;border-radius:2px;box-shadow:inset 0 0 0 1px rgba(170,138,84,.38),inset 0 0 0 3px rgba(0,0,0,.45),0 8px 22px rgba(0,0,0,.55)}
  #coop-hall .hl-h{display:flex;align-items:baseline;gap:8px;padding-bottom:7px;margin-bottom:8px;background:linear-gradient(90deg,rgba(201,164,92,.7),rgba(201,164,92,.15) 75%,transparent) left bottom/100% 1px no-repeat}
  #coop-hall .hl-h span{font-family:var(--display);font-size:11px;letter-spacing:.28em;color:#a99568}
  #coop-hall .hl-h b{font:700 17px 'Cinzel',var(--serif);letter-spacing:.16em;color:var(--gold2)}
  #coop-hall .hl-h em{margin-left:auto;font:700 13px 'Cinzel',var(--serif);font-style:normal;color:#d8c8a2;letter-spacing:.08em}
  #coop-hall .hl-d{font-size:12px;color:#bfb196;letter-spacing:.04em;margin:-2px 0 8px}
  #coop-hall .hl-d b{font-weight:700}
  #coop-hall .hl-p{position:relative;display:grid;grid-template-columns:10px minmax(0,1fr) auto;gap:2px 9px;align-items:center;padding:6px 8px 6px 9px;margin-top:5px;border-radius:2px;background:rgba(0,0,0,.32);box-shadow:inset 0 0 0 1px rgba(170,138,84,.2);transition:box-shadow .35s,background .35s}
  #coop-hall .hl-p i{width:9px;height:9px;transform:rotate(45deg);background:var(--pc);box-shadow:0 0 0 2px rgba(0,0,0,.7)}
  #coop-hall .hl-p .nm{font-size:13.5px;font-weight:700;color:#f3e3bd;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  #coop-hall .hl-p .nm small{margin-left:6px;font-size:11px;font-weight:600;color:var(--cc,#c9b88f)}
  #coop-hall .hl-p em{font-style:normal;font-size:11px;letter-spacing:.06em;color:#8f846f;white-space:nowrap}
  #coop-hall .hl-p.on{background:linear-gradient(90deg,rgba(201,164,92,.2),rgba(0,0,0,.3) 70%);box-shadow:inset 0 0 0 1px rgba(236,212,154,.55),0 0 12px rgba(201,164,92,.14)}
  #coop-hall .hl-p.on em{color:var(--gold2)}
  #coop-hall .hl-p.me .nm{color:#fff3d6}
  #coop-hall .hl-p.away{opacity:.62}
  #coop-hall .hl-p.empty{grid-template-columns:10px 1fr;box-shadow:inset 0 0 0 1px rgba(170,138,84,.1);background:rgba(0,0,0,.18)}
  #coop-hall .hl-p.empty i{background:none;box-shadow:0 0 0 1px rgba(170,138,84,.4)}
  #coop-hall .hl-p.empty .nm{color:#6f6656;font-weight:500;font-size:12px}
  #coop-hall .hl-f{margin-top:9px;font-size:12px;line-height:1.5;color:#cdbf9f;letter-spacing:.03em}
  #coop-hall .hl-f b{color:var(--gold2)}
  #coop-hall .hl-f.go{color:var(--gold2);animation:hlPulse 1s ease-in-out infinite}
  #coop-hall .hl-late{margin-top:8px;padding:8px 9px;border-radius:2px;background:rgba(120,30,20,.22);box-shadow:inset 0 0 0 1px rgba(220,120,80,.45);font-size:13px;font-weight:700;color:#ffc9a0}
  #coop-hall .hl-late small{display:block;margin-top:2px;font-size:11px;font-weight:500;color:#c9b8a0}
  #coop-hall .hl-alone{font-size:12.5px;line-height:1.6;color:#d6c8a8}
  #coop-hall .hl-alone b{color:var(--gold2)}
  @keyframes hlPulse{0%,100%{opacity:1}50%{opacity:.55}}
  html.m #coop-hall{left:8px;bottom:auto;top:calc(var(--u)*30);zoom:.66}
  `;

  // ---------------- the shell: lobby.js's frame, holding only its dialog and the connection's steps over the hall ----------------
  let connUp = false, bellOpen = false;
  const shell = () => K.lobbyEl;
  function showShell() { const r = shell(); if (!r) return; r.classList.add('hall'); r.classList.remove('leave'); r.style.display = ''; }
  function hideShell() { const r = shell(); if (!r) return; const m = r.querySelector('.lb-modal'); if ((m && m.classList.contains('on')) || r.classList.contains('conn-on')) return; r.style.display = 'none'; }
  // the game held while a screen of ours is up (as the hall's own stations do), given back after
  function holdGame() { const g = GM(); if (g.state === 'playing') { g.state = 'modal'; G.input.exitLock(); } }
  function freeGame() { if (LB().active) LB().closeUI(); }
  const booted = () => { const l = document.getElementById('loading'); return !l || l.classList.contains('done'); };

  // ---------------- into the hall ----------------
  function enterHall() {
    if (K.live) return;
    LB().enter({ noAsk: true, quiet: true });
    // (the lift's seams with it: a room come into before the hall stood - by a link, or into a friend's run - had left them as alone: whoever
    // stepped on first was told to nobody, and the others waited for one who stood on the lift with them)
    syncHooks();
    if (inRoom()) { if (K.role === 'host') LB().setDiff(K.diff); else syncDiff(true); }
    else K.diff = { id: G.Run.cur.id, lv: G.Run.cur.lv };
    hideShell();
    G.ui.banner('降 下 口', inRoom() && K.role === 'guest' ? `— ${esc((K.players.get(0) || {}).name || '')} の降下口 —` : '— 深淵へ降りる縦穴の縁 —');
    chatHint();
    paint(true);
  }
  const chatHint = () => { if (!K._chatSaid && K.feed && !document.documentElement.classList.contains('m')) { K._chatSaid = 1; K.feed(`${esc(G.K('ping'))} ピン　Enter チャット`, true); } };
  K.enterHall = enterHall;
  // the difficulty the host chose, on this hall's sign, board and targets
  function syncDiff(quiet) {
    const c = G.Run.cur, d = K.diff;
    if (!d || !G.Run.DIFFS[d.id] || (c.id === d.id && (c.lv | 0) === (d.lv | 0))) return;
    if (LB().active) LB().setDiff(d); else G.Run.set(d.id, d.lv);
    if (!quiet && K.role === 'guest') { snd('chime', LB().toWorld(LB().LAYOUT.lift.x, 3, LB().LAYOUT.lift.z)); G.ui.toast(`🗿 難易度：${G.Run.look().icon} ${G.Run.label()}`, 'good'); }
  }

  // ---------------- the lift ----------------
  const members = () => [...K.players.values()];
  const myAboard = () => !!(LB().active && LB().liftState().on);
  const aboard = (rp) => (rp.id === K.id ? myAboard() : !!rp.rdy && K.samePlace(rp));
  // in a room with someone (a host alone in its own hall is not: the hall is solo's then)
  const inRoom = () => !!(K.net && K._inRoom && (K.role === 'guest' || K.players.size + K.pend.size > 1));
  K.inRoom = inRoom;
  function canDescend() {
    if (K.lateInfo && K.lateInfo.w) return '仲間が次のエリアへ進むと参加';
    if (K.lateInfo) return true;
    const m = members(), n = m.filter(aboard).length;
    // ('': waited for without a word - the board in view says the same, and who it is that is missing)
    return n === m.length ? true : K.NuRoom && boardSeen() ? '' : `仲間を待っている　${n} / ${m.length}`;
  }
  function setAboard(on) {
    if (!inRoom()) return;
    if (K.lateInfo) return;
    if (K.role === 'guest') K.setReady(on);
    else { const me = K.players.get(K.id); if (me) me.rdy = !!on; K.sendLr(); paint(); }
  }
  // leaving: the iron giving way under you, the shaft's draught, the dark
  function departFx() {
    snd('mech', 'boltFwd', 0, 1.4); snd('rumble', 1.1, 0.8); snd('whoosh', 1.0, 0.7);
    try { G.player.addShake(0.3); } catch (e) { /* no shake */ }
    G.ui.holdRing(1, 'done', { label: '降下！' });
  }
  let goWait = 0;
  // (slot: the record the run is written to, 0 - the first empty one; resume: the run in it is taken up instead of a new one)
  function goDown(slot, resume) {
    departFx();
    setTimeout(() => { if (!K.live && LB().active) K.UI.depart(true); }, 300);
    setTimeout(() => {
      if (K.live || !LB().active) return;
      let ok = false;
      try { ok = K.begin(slot, resume); } catch (e) { console.error(e); }
      if (!ok) { K.live = false; hideDepart(); if (K.hudEl) K.hudEl.style.display = 'none'; LB().resetLift(); freeGame(); } // (a start that failed: not left half begun, under the dark of the departure)
    }, 850);
  }
  // all the host's records taken: which one gives way is asked before the run begins, as alone (js/lobby.js L.descend). The others are told
  // what is waited for ('sl')
  function pickSlot() {
    const say = (on) => K.send({ t: 'sl', on });
    say(1); holdGame();
    G.ui.slotForNew((s) => { say(0); G.ui.clearScreen(); GM().state = 'playing'; goDown(s); }, () => { say(0); freeGame(); LB().resetLift(); });
  }
  let hostPicks = false;
  function descend() {
    goWait = 0;
    if (K.lateInfo) { departFx(); K.lateEnter(); return; }
    if (K.role === 'host') { if (GM().firstEmptySlot()) goDown(0); else pickSlot(); return; }
    // a guest: the host's word starts the run ('go')
    goWait = performance.now();
  }
  // a record of the host's taken up with everyone in the hall (the stele: js/lobby_stele.js resume): who is in it, who is not here and who
  // is new to it are said first. back: to the stele's screen
  function resumeTogether(i, back) {
    const g = GM(), d = g.loadRun(i); if (!d) return;
    const team = d.team && typeof d.team === 'object' ? d.team : {}, taken = new Set(), others = members().filter((rp) => rp.id !== K.id), fresh = [];
    for (const rp of others) { const k = K.keptKey(rp, team, others.filter((o) => o !== rp).map(K.saveKey)); if (k && !taken.has(k)) taken.add(k); else fresh.push(rp.name); }
    const gone = Object.keys(team).filter((k) => !taken.has(k)).map((k) => team[k].name);
    const nm = (L) => L.map((n) => `<b>${esc(n)}</b>`).join('・'), df = d.run && d.run.diff && G.Run.DIFFS[d.run.diff.id] ? G.Run.label(d.run.diff) : '';
    G.ui.choice('📜 全員で続きから', `エリア ${d.area}${df ? '・' + esc(df) : ''} の入口から再開${gone.length ? `<br>${nm(gone)} は不在・インベントリは記録に残る` : ''}${fresh.length ? `<br>${nm(fresh)} は初期装備で参加` : ''}`, [
      { icon: '▶', label: '全員で再開', onPick: () => { G.ui.clearScreen(); goDown(i, true); } },
      { icon: '↩', label: 'キャンセル', onPick: back },
    ], back);
  }
  // the host takes everyone down: asked first
  function allDown() {
    const left = members().filter((rp) => !aboard(rp));
    holdGame(); snd('ui', 'open');
    G.ui.choice('⬇️ 全員で降りる', `<b>${left.map((rp) => esc(rp.name)).join('・')}</b> はまだ昇降機に乗っていない。<br>全員が今のクラスのまま降下する。`, [
      { icon: '⬇️', label: '全員で降りる', sub: G.Run.label(), onPick: () => { G.ui.clearScreen(); const g = GM(); g.state = 'playing'; LB().descend(); } },
      { icon: '↩', label: '待つ', onPick: () => freeGame() },
    ], () => freeGame());
  }

  // ---------------- what the lift and the others look like ----------------
  const vis = { world: null };
  // the PC's own look (js/coop/nuiroom.js): the board on the shaft's wall in view; and it looked at, its way down ready for the key - no
  // panel comes up over it, it says itself what the key does (its last line lit)
  const bq = V(0, 0, 0); let boardT = -1e9;
  const boardSeen = () => { const c = G.camera; if (!vis.at || vis.world !== G.world || !c || !vis.grp || !vis.grp.visible) return false; bq.copy(vis.at).project(c); return bq.z < 1 && Math.abs(bq.x) < 0.8 && Math.abs(bq.y) < 0.9; };
  const boardPrompt = (best, I) => { G.ui.showInteract(null); boardT = performance.now(); if (I.hit('interact')) allDown(); };
  let colTex = null;
  function columnTex() {
    if (colTex) return colTex;
    const c = document.createElement('canvas'); c.width = 64; c.height = 128;
    const x = c.getContext('2d'), gr = x.createLinearGradient(0, 128, 0, 0);
    gr.addColorStop(0, 'rgba(255,255,255,0.9)'); gr.addColorStop(0.25, 'rgba(255,255,255,0.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = gr; x.fillRect(0, 0, 64, 128);
    // (faint rising streaks)
    x.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 64; i += 2) { x.fillStyle = `rgba(0,0,0,${(0.25 + 0.5 * Math.abs(Math.sin(i * 1.7))).toFixed(2)})`; x.fillRect(i, 0, 1, 128); }
    colTex = new THREE.CanvasTexture(c); colTex.colorSpace = THREE.SRGBColorSpace; colTex.wrapS = THREE.RepeatWrapping;
    return colTex;
  }
  const addMat = (o) => new THREE.MeshBasicMaterial(Object.assign({ color: 0xffc860, transparent: true, opacity: 0.1, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }, o));
  function buildVis() {
    const w = G.world; vis.world = w;
    const LA = LB().LAYOUT, lf = LA.lift, O = LA.origin, cx = lf.x + O.x, cz = lf.z + O.z;
    const grp = new THREE.Group(); w.group.add(grp); vis.grp = grp;
    // a place for each one in the room round the ring on the floor, lit in their colour while they stand on it
    vis.pips = [];
    const n = K.MAX, seg = (Math.PI * 2) / n, gap = 0.22;
    for (let i = 0; i < n; i++) {
      const m = new THREE.Mesh(new THREE.RingGeometry(lf.ring + 0.1, lf.ring + 0.32, 40, 1, Math.PI / 2 + i * seg + gap / 2, seg - gap), addMat({ opacity: 0.08 }));
      m.rotation.x = -Math.PI / 2; m.position.set(cx, 0.034, cz); grp.add(m); vis.pips.push(m);
    }
    // a column of light rising off the ring as the lift fills
    const col = new THREE.Mesh(new THREE.CylinderGeometry(lf.ring - 0.05, lf.ring - 0.05, 4.4, 48, 1, true), addMat({ map: columnTex(), opacity: 0, fog: false }));
    col.position.set(cx, 2.2, cz); col.renderOrder = 2; grp.add(col); vis.col = col;
    // the board on the shaft's back wall, before the bars of the cage (js/lobby_look.js: they and their posts reach 0.1 in from the wall):
    // who is aboard (and, for the host, the way to take everyone down)
    const c = document.createElement('canvas'); c.width = 768; c.height = 384;
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.userData.own = true;
    const bm = new THREE.Mesh(new THREE.PlaneGeometry(2.8, 1.4), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, fog: false, toneMapped: false, side: THREE.DoubleSide }));
    // (the PC's: a little smaller and lower, clear of the row of stations at the top of its screen and of the sight in the middle)
    const by = K.NuRoom ? 2.34 : 2.55; if (K.NuRoom) bm.scale.setScalar(0.9);
    bm.position.set(cx, by, lf.z - lf.d / 2 + O.z + 0.13); grp.add(bm);
    vis.board = { c, g: c.getContext('2d'), tex, m: bm, key: '' };
    vis.at = V(cx, by, lf.z - lf.d / 2 + O.z + 0.17);
    vis.allT = 0; vis.n = -1; vis.k = 0;
  }
  function boardDraw(st) {
    const b = vis.board, key = JSON.stringify(st); if (b.key === key) return; b.key = key;
    const x = b.g, W = b.c.width, H = b.c.height;
    x.clearRect(0, 0, W, H);
    // an iron plate, riveted, its edge in old gold
    const gr = x.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, 'rgba(34,29,22,0.94)'); gr.addColorStop(1, 'rgba(13,11,8,0.96)');
    x.fillStyle = gr; x.fillRect(8, 8, W - 16, H - 16);
    x.strokeStyle = 'rgba(201,164,92,0.75)'; x.lineWidth = 4; x.strokeRect(14, 14, W - 28, H - 28);
    x.strokeStyle = 'rgba(0,0,0,0.8)'; x.lineWidth = 3; x.strokeRect(22, 22, W - 44, H - 44);
    x.fillStyle = 'rgba(201,164,92,0.8)'; for (const [rx, ry] of [[30, 30], [W - 30, 30], [30, H - 30], [W - 30, H - 30]]) { x.beginPath(); x.arc(rx, ry, 6, 0, Math.PI * 2); x.fill(); }
    const T = (s, px, py, size, col, wt, al, mw) => { x.font = `${wt || 700} ${size}px 'Shippori Mincho','Noto Serif JP',serif`; x.textAlign = al || 'center'; x.textBaseline = 'middle'; x.lineWidth = Math.max(3, size / 9); x.strokeStyle = 'rgba(0,0,0,0.85)'; x.strokeText(s, px, py, mw); x.fillStyle = col; x.fillText(s, px, py, mw); };
    T('⬇ 昇 降 機', W / 2, 62, 38, '#c9a45c', 700);
    T(`${st.n} / ${st.tot}`, 150, H / 2 + 8, 92, st.all ? '#ffe7a8' : '#ecd49a', 900);
    st.list.forEach((p, i) => { const y = 128 + i * 58; x.fillStyle = p.c; x.save(); x.translate(312, y); x.rotate(Math.PI / 4); x.fillRect(-8, -8, 16, 16); x.restore(); T(p.nm, 340, y, 34, p.on ? '#fff0c8' : '#8f846f', p.on ? 800 : 600, 'left', 280); T(p.on ? '乗った' : '…', W - 56, y, 28, p.on ? '#ecd49a' : '#6f6656', 700, 'right'); });
    if (st.hot) { const g = x.createLinearGradient(W / 2 - 260, 0, W / 2 + 260, 0); g.addColorStop(0, 'rgba(240,182,92,0)'); g.addColorStop(0.5, 'rgba(240,182,92,0.34)'); g.addColorStop(1, 'rgba(240,182,92,0)'); x.fillStyle = g; x.fillRect(W / 2 - 260, H - 74, 520, 48); }
    T(st.foot, W / 2, H - 50, 28, st.all || st.hot ? '#ffe7a8' : '#bfb196', 700);
    b.tex.needsUpdate = true;
  }
  // the mark over a name while its player stands on the lift
  let abTex = null;
  function aboardTex() {
    if (abTex) return abTex;
    const c = document.createElement('canvas'); c.width = 256; c.height = 64; const x = c.getContext('2d');
    x.font = "800 30px 'Shippori Mincho','Noto Serif JP',serif"; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineWidth = 5; x.strokeStyle = '#000';
    x.strokeText('⬇ 昇降機', 128, 34); x.fillStyle = '#ecd49a'; x.fillText('⬇ 昇降機', 128, 34);
    abTex = new THREE.CanvasTexture(c); abTex.colorSpace = THREE.SRGBColorSpace;
    return abTex;
  }
  function aboardMark(b, on, t) {
    if (!b.ab) { if (!on) return; b.ab = new THREE.Sprite(new THREE.SpriteMaterial({ map: aboardTex(), transparent: true, depthTest: false })); b.ab.scale.set(1.1, 0.275, 1); b.ab.position.y = 2.4; b.ab.renderOrder = 6; b.root.add(b.ab); }
    b.ab.visible = on;
    if (on) b.ab.material.opacity = 0.75 + 0.25 * Math.sin(t * 4);
  }
  // the others: seen only where you are; in the hall no health bar, the lift's mark while aboard, a flash when they change clothes
  function applySeen() {
    const t = GM().time;
    for (const rp of K.players.values()) {
      if (rp.id === K.id || !rp.body) continue;
      const b = rp.body, same = K.samePlace(rp), inH = K.hall && same;
      if (!same) b.root.visible = false;
      b.hpFg.visible = b.hpBg.visible = b.hpFg.visible && !inH;
      aboardMark(b, inH && !!rp.rdy, t);
      if (inH && rp.cls && rp._hc !== rp.cls) {
        if (rp._hc) { const C = clsOf(rp.cls), col = C ? parseInt(String(C.col || '#ffd27a').slice(1), 16) || 0xffd27a : 0xffd27a, p = rp.pos.clone(); try { G.fx.ring(p.clone().setY(p.y + 0.05), 1.1, col, 0.6); G.fx.beam(p.clone(), p.clone().setY(p.y + 2.6), col, 0.06, 0.7); } catch (e) { /* no flash */ } snd('mech', 'click', 0, 0.7); }
        rp._hc = rp.cls;
      } else if (!inH) rp._hc = rp.cls;
    }
  }
  // (the hall left: what was put up in it is let go of - through that the whole of it stayed in memory for the run)
  const dropVis = () => { if (vis.world && vis.world !== G.world) { vis.world = vis.grp = vis.col = vis.board = vis.at = null; vis.pips = []; } };
  function liftVis(dt) {
    if (!LB().active) return;
    if (vis.world !== G.world || !vis.grp || !vis.grp.parent) buildVis();
    const m = members(), room = inRoom(), lift = LB().liftState();
    // (alone: the hall as solo has it - no lights round the lift, no board)
    vis.grp.visible = room;
    if (!room) { vis.n = -1; return; }
    const list = m;
    const on = list.filter(aboard), all = !K.lateInfo && list.length > 1 && on.length === list.length;
    // the places round the ring: one per member, in the colour of each one aboard
    vis.pips.forEach((p, i) => {
      const rp = list[i], lit = rp && aboard(rp);
      p.material.color.set(lit ? pcol(rp.id) : '#ffc860');
      const want = !rp ? 0.03 : lit ? (all ? 0.75 + 0.25 * Math.sin(GM().time * 6) : 0.85) : 0.14;
      p.material.opacity += (want - p.material.opacity) * Math.min(1, dt * 8);
    });
    // the column: as full as the lift is, beating once all are aboard
    const k = list.length ? on.length / Math.max(list.length, 2) : lift.on ? 0.25 : 0;
    vis.k += (k - vis.k) * Math.min(1, dt * 3);
    vis.col.material.opacity = vis.k * (all ? 0.32 + 0.12 * Math.sin(GM().time * 5) : 0.22);
    vis.col.material.map.offset.x = (vis.col.material.map.offset.x + dt * 0.03) % 1;
    vis.col.visible = vis.col.material.opacity > 0.005;
    // what is heard: someone else stepping on and off; all aboard: the bell
    const n = on.length;
    if (vis.n >= 0 && n !== vis.n) {
      const me = lift.on !== vis.me;
      if (!me) snd('mech', n > vis.n ? 'click' : 'boltBack', 0, 0.8);
      if (all && !vis.all) { snd('bell'); }
      else if (!all && vis.all && !K.live) G.ui.toastSmall('⬇️ 誰かが昇降機を降りた　出発を中止');
    }
    vis.n = n; vis.me = lift.on; vis.all = all;
    // the board
    const host = K.role === 'host';
    let foot;
    if (K.lateInfo && K.lateInfo.w) foot = '仲間が次のエリアへ進むと参加';
    else if (K.lateInfo) foot = '乗ると降下中の仲間のランに参加';
    else if (all) foot = 'まもなく降下';
    else if (host && list.length > 1) foot = lift.on ? `〔${G.K('interact')}〕全員で降下` : '全員が乗ると2秒で降下';
    else foot = list.length < 2 ? '仲間を待っている' : '全員が乗ると2秒で降下';
    boardDraw({ hot: performance.now() - boardT < 200, n: K.lateInfo ? (lift.on ? 1 : 0) : on.length, tot: K.lateInfo ? 1 : list.length, all, foot, list: list.slice(0, K.MAX).map((rp) => ({ nm: rp.name + (rp.id === K.id ? '（自分）' : ''), c: pcol(rp.id), on: aboard(rp) })) });
    // a guest that counted its two seconds waits for the host's word; one stepping off meanwhile, or no word, gives it up
    if (goWait) {
      if (K.live) goWait = 0;
      else if (hostPicks && canDescend() === true) { goWait = performance.now(); G.ui.holdRing(1, null, { center: '…', label: 'ホストが記録を選択中' }); }
      else if (canDescend() !== true || performance.now() - goWait > 4000) { goWait = 0; LB().resetLift(); G.ui.toastSmall('⬇️ 出発を中止　一度降りて乗り直す'); }
      else G.ui.holdRing(1, null, { center: '…', label: 'ホストの合図を待っている' });
    }
  }

  // ---------------- the panel on the left: the room, its people, what the lift waits for ----------------
  let hallEl = null, paintT = 0;
  function paint(force) {
    if (!hallEl) return;
    const show = K.hall; if (K.NuRoom) K.NuRoom.room(show && inRoom(), hallEl);
    if (!show) { if (hallEl.style.display !== 'none') hallEl.style.display = 'none'; return; }
    hallEl.style.display = 'block';
    let h;
    // (alone: nothing - the hall as solo has it)
    if (!inRoom()) { if (hallEl.style.display !== 'none') hallEl.style.display = 'none'; return; }
    else {
      const m = members(), D = G.Run.look(K.diff), h0 = K.players.get(0);
      const placeOf = (rp, on, away) => (rp.id === K.id ? (on ? '昇降機' : '降下口') : rp.first === undefined ? '接続中…' : away ? (rp.inHall ? '降下口' : 'ラン中') : on ? '昇降機' : '降下口');
      if (K.NuRoom && !G.SP) { // (the PC's own: js/coop/nuiroom.js. Over the game a phone keeps its own)
        const L = K.lateInfo;
        h = K.NuRoom.hall({ host: h0 ? h0.name : '', of: K.MAX, diff: diffName(K.diff), col: D.col, n: m.filter(aboard).length, mine: K.role === 'host', late: L ? { a: L.a | 0, w: L.w } : null,
          who: m.map((rp) => { const me = rp.id === K.id, on = aboard(rp), away = !me && !K.samePlace(rp); return { name: rp.name, host: rp.id === 0, me, on, away, col: pcol(rp.id), cls: clsOf(me ? G.Classes.last() : rp.cls), at: placeOf(rp, on, away) }; }) });
        if (force || hallEl._h !== h) { hallEl._h = h; G.ui.put(hallEl, h); } return;
      }
      h = `<div class="hl-box"><div class="hl-h"><span>降下口</span><b>${esc(h0 ? h0.name : '')}</b><em>${m.length} / ${K.MAX}</em></div>`
        + `<div class="hl-d">難易度　<b style="color:${D.col || '#ecd49a'}">${D.icon || ''} ${esc(diffName(K.diff))}</b></div>`;
      for (const rp of m) {
        const C = clsOf(rp.id === K.id ? G.Classes.last() : rp.cls), on = aboard(rp), me = rp.id === K.id;
        const away = !me && !K.samePlace(rp);
        const where = placeOf(rp, on, away);
        h += `<div class="hl-p${on ? ' on' : ''}${me ? ' me' : ''}${away ? ' away' : ''}" style="--pc:${pcol(rp.id)};--cc:${C ? C.col : '#c9b88f'}"><i></i><div class="nm">${rp.id === 0 ? '👑 ' : ''}${esc(rp.name)}<small>${C ? C.icon + ' ' + esc(C.name) : ''}</small></div><em>${where}</em></div>`;
      }
      for (let i = m.length; i < K.MAX; i++) h += '<div class="hl-p empty"><i></i><div class="nm">空き</div></div>';
      if (K.lateInfo && K.lateInfo.w) h += `<div class="hl-late">仲間は降下中（エリア ${K.lateInfo.a | 0}）<small>仲間が次のエリアへ進むと参加</small></div>`;
      else if (K.lateInfo) h += `<div class="hl-late">仲間は降下中（エリア ${K.lateInfo.a | 0}）<small>昇降機に乗ると参加</small></div>`;
      else {
        const n = m.filter(aboard).length, all = m.length > 1 && n === m.length;
        h += all ? '<div class="hl-f go">全員そろった　まもなく降下</div>'
          : `<div class="hl-f">昇降機に全員が乗ると降下　<b>${n} / ${m.length}</b>${K.role === 'host' ? '<br>昇降機の札から全員で降下できる' : ''}</div>`;
      }
      h += '</div>';
    }
    if (force || hallEl._h !== h) { hallEl._h = h; G.ui.put(hallEl, h); } // (in place: a line being pointed at stays the same node)
  }

  // ---------------- the bell: the friends (friends.js) ----------------
  function bell() { K.notice('ring'); if (K.Friends) K.Friends.open(); }

  // ---------------- alone again: the room closed, or left behind ----------------
  // (a guest: its page is wrapped for the host's world and cannot be unwrapped - it comes up again in its own hall, told why. A host: the
  // others gone, its hall is solo's again)
  function goAlone(msg) {
    if (K.role === 'guest') { try { if (msg) sessionStorage.setItem('abyss_hall_say', msg); } catch (e) { /* not said */ } GM().debug = true; location.href = K.pageUrl(); return; }
    clearInterval(K._ljT); goWait = 0;
    for (const rp of K.players.values()) { if (rp.id === K.id) continue; if (rp.body) { G.scene.remove(rp.body.root); K.shadesOff(rp.body); } if (rp.mk) { rp.mk.remove(); rp.mk = null; } }
    for (const id of [...K.players.keys()]) if (id !== K.id) K.players.delete(id);
    K.pend.clear(); K.lateInfo = null; K.rdy = false;
    hideDepart();
    if (LB().active) LB().resetLift();
    const r = shell(); if (r) { r.classList.remove('conn-on'); hideShell(); }
    if (msg) { K.notice('out'); G.ui.toast('🔔 ' + msg, ''); }
    paint(true);
  }
  function hideDepart() { const dp = K.UI.departEl; if (dp) { dp._live = false; dp.classList.remove('show', 'on'); } }
  const roster = () => K.roster();
  // the host back in the hall: those who waited outside the run come into the room as everyone does
  function absorbPend() {
    if (K.role !== 'host' || !K.net) return;
    for (const [id, rp] of [...K.pend]) { K.pend.delete(id); rp.seen = performance.now(); rp.rdy = false; K.players.set(id, rp); K.send({ t: 'room', id, r: roster(), d: K.diff, cl: K.cols[id] }, id); }
    for (const o of K.players.keys()) if (o) K.send({ t: 'roster', r: roster() }, o);
    K.sendLr();
  }
  // back from a run: everyone into the same hall, the room as it was
  function backToHall(alone) {
    const g = GM(), P = G.player;
    // (the run's 功績, as this player leaves it. Not twice: K.payRun. Nor for the host's own run put aside with a friend waiting for its next
    // area: it is gone on with later, and was written down as given up, and paid, at each time)
    if (!K.keptRun()) K.payRun('quit');
    K.live = false; K._post = false; goWait = 0; if (K.Watch) K.Watch.at(null);
    for (const e of [K.backEl, K.waitEl, K.msgEl, document.getElementById('coop-gate'), document.getElementById('coop-spec'), document.getElementById('coop-rv')]) if (e) e.style.display = 'none';
    if (K.hudEl) K.hudEl.style.display = 'none';
    if (K.clearViz) K.clearViz();
    if (P.dead) { P.dead = false; P.deathT = 0; } g.deathFrozen = false;
    hideDepart();
    // (one that came in late is a member like the others from now on)
    K.rdy = false; K.lateInfo = null; clearInterval(K._ljT); for (const rp of K.players.values()) rp.rdy = false;
    if (alone || shut) goAlone(alone || shut);
    else absorbPend();
    enterHall();
  }

  // ---------------- installed once the rest of js/coop is in (core.js start) ----------------
  K.installHall = function () {
    const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    hallEl = document.createElement('div'); hallEl.id = 'coop-hall'; if (K.NuRoom && !G.SP) K.NuRoom.dress(hallEl); document.body.appendChild(hallEl);
    const UI = K.UI;
    const r = shell(); r.classList.add('hall'); r.style.display = 'none';
    // what was said in the room's record goes to the chat lines
    const log0 = UI.log;
    UI.log = function (html) { log0.call(UI, html); if (K.feed && K.hall && inRoom()) K.feed(html, true); };
    // the room's state changed (in, out, a name, a class, the difficulty): the hall follows
    UI.room = function () {
      if (connUp) { connUp = false; UI.connected(); r.classList.remove('conn-on'); hideShell(); freeGame(); }
      else UI.connected();
      if (K.live || K._post || K.coming()) return;
      if (K.lateInfo && K.byAddr()) return;
      if (!LB().active) { if (booted() && GM().state === 'title') enterHall(); return; }
      // (the first one in: the room starts with the hall's difficulty, the host's)
      if (inRoom() && !K._roomSaid) {
        K._roomSaid = 1; K.notice('ok');
        if (K.role === 'guest') { const h0 = K.players.get(0); G.ui.toast(`🔔 ${h0 ? h0.name : ''} の降下口に入った`, 'good'); }
        chatHint();
        if (K.role === 'host') { K.diff = { id: G.Run.cur.id, lv: G.Run.cur.lv | 0 }; K.send({ t: 'diff', d: K.diff }); }
      }
      // (all gone: the hall is solo's again - the lift as it was)
      if (!inRoom() && K._roomSaid) { K._roomSaid = 0; goWait = 0; if (LB().active) LB().resetLift(); }
      syncHooks();
      if (K.role === 'guest') syncDiff();
      paint();
    };
    UI.closeModal = (function (c0) {
      return function (keep) {
        c0.call(UI);
        bellOpen = false;
        // (the rules opened from the friends' screen: back to it)
        if (K._rulesBack) { const f = K._rulesBack; K._rulesBack = null; const r0 = shell(); if (r0) r0.style.display = 'none'; f(); return; }
        hideShell();
        if (keep !== true) freeGame();
      };
    })(UI.closeModal);
    // a connection that failed (or given up while under way): "back" closes the steps over the hall - as the page is wrapped for that room
    // already, it comes up again in the hall
    const quit0 = K.quit;
    K.quit = function () {
      if (!K._inRoom && !K.live && LB().active && r.classList.contains('conn-on') && K.role === 'guest') {
        const n = K.net; K.net = null; try { if (n) n.close(); } catch (e) { /* gone */ }
        connUp = false; r.classList.remove('conn-on'); hideShell(); freeGame();
        GM().debug = true; location.href = K.pageUrl(); return;
      }
      return quit0.call(K);
    };
    // into a friend's room (from the friends' screen, or by the address): its steps shown over the hall
    const open0 = K.open;
    K.open = function (code, isHost, name) {
      const first = !K._opens;
      if (first && !isHost && LB().active) { showShell(); holdGame(); connUp = true; }
      open0.call(K, code, isHost, name);
      if (first && K._opens) { wireErr(); if (K._inst) wireRoom(); else K.onInstalled = wireRoom; }
      syncHooks();
    };
    // the result of a run: back to the hall from it (the host gone from it: to a hall of its own)
    const ended0 = K.ended;
    K.ended = function (title, sub) {
      ended0.call(K, title, sub);
      K._post = true;
      const cut = /抜けた/.test(title), b = K.backEl.querySelector('.cb-b');
      if (!b) return;
      b.querySelectorAll('.btn.primary').forEach((x) => x.classList.remove('primary'));
      b.insertAdjacentHTML('afterbegin', '<button class="btn primary" id="coop-tohall">⬇️ 降下口へ戻る</button>');
      document.getElementById('coop-tohall').onclick = () => { snd('ui', 'click'); backToHall(cut ? title : null); };
      // (the quit button of a room: out of it, to one's own hall)
      const q = document.getElementById('coop-quit'); if (q) q.textContent = '🚪 抜ける';
    };
    // the clear screen: back to the hall (its "the same again" is solo's own way and is not offered)
    const vic0 = G.ui.victory;
    G.ui.victory = function () { const rr = vic0.apply(this, arguments); if (K.role === 'guest' || K.players.size > 1) { const a = document.getElementById('v-again'); if (a) a.remove(); } HM.r.clear(); HM.say = []; homeDraw(); return rr; };
    // ---------------- the run won: home together ----------------
    // The clear screen's way back (and that of the scores after a fight between players, versus.js) is each one's word that they are done
    // with it: when all who are there have given it, everyone goes back at once. The host counts: 'hmq' a guest's word or its taking back,
    // 'hm' how it stands (r: who has given it, g: now). Whoever leaves the room is not waited for; the host may take
    // everyone back without the rest, as from the lift's board, and a guest kept waiting may leave the room. With nobody else there, or
    // the host gone, it is one's own way back as ever.
    const HM = { r: new Set(), say: [], cast: 0 };
    const there = () => [...K.players.values()].filter((rp) => rp.id === K.id || K.samePlace(rp)).map((rp) => rp.id);
    const atEnd = () => !!(K.live && !K.cpu && GM().won && !GM().bout);
    const together = () => atEnd() && there().length > 1 && (K.role === 'host' || there().includes(0));
    const goHome = () => { HM.r.clear(); HM.say = []; GM().toLobby(); };
    function homeCast(go) {
      HM.cast = performance.now();
      const m = { t: 'hm', r: [...HM.r], g: go ? 1 : 0 };
      K.send(m); K.handlers.hm(m);
    }
    function homeWord(id, on) {
      if (!atEnd() || HM.r.has(id) === on) return;
      if (on) { HM.r.add(id); if (K.VS) K.VS.want(id, false); } else HM.r.delete(id);
      homeCast(false);
    }
    K.handlers.hm = (m) => {
      if (!atEnd()) return;
      const n = HM.say.length; HM.say = m.r;
      if (m.g) { goHome(); return; }
      if (m.r.length > n && !m.r.includes(K.id)) K.notice('come');
      homeDraw();
    };
    K.handlers.hmq = (m, from) => { if (K.role === 'host') homeWord(from, !!m.w); };
    // (one who asks for a fight is not done with it: versus.js)
    K.homeOff = (id) => homeWord(id, false);
    const homePress = () => {
      snd('ui', 'click');
      if (!together()) { goHome(); return; }
      const on = !HM.say.includes(K.id);
      if (K.role === 'host') homeWord(K.id, on); else K.send({ t: 'hmq', w: on ? 1 : 0 });
    };
    const hput = (el, h) => { if (el._h !== h) { el._h = h; G.ui.put(el, h); } };
    function homeDraw() {
      const b = document.querySelector('#screens #v-title, #screens #vs-home'); if (!b) return;
      const box = b.parentNode, tg = together(), L = there(), r = HM.say.filter((id) => L.includes(id)), me = tg && r.includes(K.id);
      if (b.onclick !== homePress) b.onclick = homePress;
      hput(b, !tg ? '⬇️ 降下口へ戻る' : me ? `✅ 確認済み ${r.length}/${L.length}` : `⬇️ 降下口へ戻る ${r.length}/${L.length}`);
      let l = document.getElementById('hm-say'), x = document.getElementById('hm-x');
      if (tg && !l) { l = document.createElement('div'); l.id = 'hm-say'; box.before(l); } else if (!tg && l) { l.remove(); l = null; }
      if (l) hput(l, r.length && r.length < L.length ? `${L.filter((id) => !r.includes(id)).map((id) => esc((K.players.get(id) || {}).name || '')).join('・')} の確認待ち` : '');
      if (me && !x) { x = document.createElement('button'); x.className = 'btn'; x.id = 'hm-x'; b.after(x); } else if (!me && x) { x.remove(); x = null; }
      if (x) {
        hput(x, K.role === 'host' ? '⬇️ 全員で戻る' : '🚪 抜ける');
        x.onclick = () => { snd('ui', 'click'); if (K.role === 'host') homeCast(true); else { K._resShown = 1; K.quit(); } };
      }
    }
    K.homeDraw = homeDraw;
    homeTick = () => {
      const g = GM(); if (!g || !g.won || K.hall) { if (HM.r.size) HM.r.clear(); return; }
      if (g.bout) { HM.say = []; HM.r.clear(); return; }
      if (K.role === 'host') {
        if (!atEnd()) HM.r.clear();
        else {
          const L = there(); for (const id of [...HM.r]) if (!L.includes(id)) HM.r.delete(id);
          if (HM.r.size && L.every((id) => HM.r.has(id))) { homeCast(true); return; }
          if (L.length > 1 && performance.now() - HM.cast > 1000) homeCast(false);
        }
      }
      homeDraw();
    };
    // the pause menu in the hall
    const pz0 = G.ui.pause;
    G.ui.pause = function () {
      pz0.apply(this, arguments);
      if (!K.hall || !inRoom()) return;
      const q = document.querySelector('#p-quit'); if (!q) return;
      q.textContent = '🚪 抜ける';
      q.onclick = () => { snd('ui', 'click'); G.ui.choice('抜けますか？', K.role === 'host' ? '全員が各自の降下口へ戻る。' : '自分の降下口へ戻る。', [{ icon: '🚪', label: '抜ける', onPick: () => K.quit() }], () => G.ui.pause()); };
    };
    // the seams of the hall
    const H = LB().hooks, S = LB().STATIONS;
    // (the lift's seams are filled only while others are here: alone, the lift is solo's - its count, its records to go on with)
    syncHooks = () => {
      const on = inRoom(), late = on && !H.onBoard;
      H.canDescend = on ? canDescend : null;
      H.onBoard = on ? setAboard : null;
      H.descend = on ? descend : null;
      H.canSetDiff = on ? () => K.role === 'host' && !K.lateInfo : null;
      // the stele's screen (js/lobby_stele.js): a guest, or one waiting to come into a run under way, sees it but is told why it is not
      // theirs to change; the host is told the others' stele and sign follow; the host's records are taken up with everyone (resumeTogether)
      H.diffWhy = on ? () => (K.lateInfo ? 'ランの途中からは難易度を変えられない' : `難易度は ${esc((K.players.get(0) || {}).name || '')} が決める`) : null;
      H.diffNote = on ? () => (K.role === 'host' ? '仲間全員の碑と昇降機の札も変わる' : '') : null;
      H.canResume = on ? () => K.role === 'host' && !K.lateInfo : null;
      H.resume = on ? resumeTogether : null;
      if (LB().refreshSign) LB().refreshSign();
      // (on the lift already as someone came in: said now)
      if (late && myAboard()) setAboard(true);
    };
    syncHooks();
    H.onDiff = (d) => {
      const nd = { id: d.id, lv: d.lv | 0 };
      if (K.role === 'host' && inRoom()) { if (nd.id !== K.diff.id || nd.lv !== (K.diff.lv | 0)) K.setDiff(nd); }
      else if (!inRoom()) { K.diff = nd; try { localStorage.setItem('abyss_coop_room', JSON.stringify({ d: nd })); } catch (e) { /* no storage */ } }
      paint();
    };
    H.onClass = (id) => { if (inRoom()) K.setClass(id); paint(); };
    H.bell = bell;
    H.onReturn = () => { if (!K.live && !inRoom()) return false; backToHall(K._hostGone ? '部屋が閉じた' : null); return true; };
    // (the 手引き station is each player's own, alone or with others: left as solo's)
    // the host on the lift, not everyone aboard: the board on the shaft wall takes everyone down
    S.coop_lift = { name: '全員で降りる', icon: '⬇️', info: () => ({ cat: 'ホストのみ', desc: '乗っていない仲間も今のクラスのまま一緒に降下する。', action: '選ぶ' }), use: allDown };
    const cons0 = LB().consider;
    LB().consider = function (consider) {
      cons0.call(LB(), consider);
      if (!LB().active || K.role !== 'host' || !inRoom() || K.lateInfo || !myAboard() || !vis.at) return;
      const m = members(); if (m.length < 2 || m.every(aboard)) return;
      consider(vis.at, 1.6, { type: 'lobby', id: 'coop_lift', prompt: K.NuRoom ? boardPrompt : LB().prompt }, 7);
    };
    // Once the page is up: the title, as solo has it - unless the address (or this tab, a moment ago) says where to go: into the hall (hall=1:
    // back from a room; coop: an old address of the co-op page; a room of a test's, ?room=), on to a friend's room (go=, and an old room link's join=), or a friend's invite (f=,
    // friends.js).
    const ALPHA = /[^ABCDEFGHJKMNPQRSTUVWXYZ23456789]/g;
    // (a friend code is of the codes' own letters; the room of an old link or of a test's address may be any letters and digits - L, O, 0 ...)
    const clean = (v, any) => String(v || '').toUpperCase().replace(any ? /[^A-Z0-9]/g : ALPHA, '').slice(0, 16);
    const go = clean(qs.get('go') || qs.get('join'), true);
    const want = qs.has('room') || qs.has('hall') || qs.has('coop') || !!go || qs.has('f') || !!K._back;
    const boot = setInterval(() => {
      if (K.live || (LB().active && !want)) { clearInterval(boot); return; }
      if (!booted() || GM().state !== 'title' || K._gaWait) return; // (_gaWait: whether a run cut off is this page's to go on with is being asked - back.js)
      clearInterval(boot);
      if (!want && !K.coming()) return;
      // (the address is set back to the page's own: a reload later does not go there again - a test's room stays, it is the way back in)
      if (!qs.has('room')) { try { const p = new URLSearchParams(location.search); for (const k of ['go', 'join', 'hall', 'coop', 'f']) p.delete(k); history.replaceState(null, '', location.pathname + (p.toString() ? '?' + p : '') + location.hash); } catch (e) { /* kept */ } }
      // (a run cut off is being gone back to: its own screen is up - back.js)
      if (K.coming()) { if (K.Friends) K.Friends.boot(); return; }
      if (K.lateInfo && K.byAddr()) return;
      if (!LB().active) enterHall();
      if (K.Friends) K.Friends.boot();
      let say = ''; try { say = sessionStorage.getItem('abyss_hall_say') || ''; sessionStorage.removeItem('abyss_hall_say'); } catch (e) { /* none */ }
      if (say) setTimeout(() => G.ui.toast('🔔 ' + say, ''), 600);
      if (go && !K._opens && !qs.has('room')) K.open(go, false, K.myName());
      if (qs.has('f') && K.Friends) K.Friends.invited(clean(qs.get('f')));
    }, 100);
  };
  let syncHooks = () => {};

  // ---------------- once a room is opened: the messages and the run's own seams ----------------
  // (the room gone while you stand in the hall: alone in it. Wired as the room is asked for, the rest once the game is wrapped for it)
  let erred = false, shut = '';
  const why = (t) => (/閉じ|切れ|応答/.test(t) && K.role === 'guest' ? '部屋が閉じた' : t);
  function wireErr() {
    if (erred) return;
    erred = true;
    const err0 = K.lobbyErr;
    K.lobbyErr = function (t, keep) {
      if (!keep && t && K._inRoom && !K.live && !K._post && LB().active) { goAlone(why(t)); return; }
      // (a guest still at the result of the run as the host goes: the steps of getting in came up over the whole of it, "接続できなかった", and the
      // result was not seen again. Left up; the way back from it is to a hall of one's own, told why)
      if (!keep && t && K.role === 'guest' && K._inRoom && !K.live && K._post && !K._cut && !K._gather) { shut = why(t); return; }
      if (!keep && t) { showShell(); connUp = false; }
      return err0(t, keep);
    };
  }
  function wireRoom() {
    K.onInstalled = null;
    const Hd = K.handlers;
    // what is said in one place is not drawn in the other (the host still passes it on)
    for (const t of ['fx', 'sh', 'mk']) {
      const h = Hd[t]; if (!h) continue;
      Hd[t] = function (m, from) {
        if (here(m)) {
          // (a shot in the hall is not heard by the host's foes - the targets are each one's own)
          if (t === 'sh' && K.hall) { const rs = K.remoteShot; K.remoteShot = null; try { return h(m, from); } finally { K.remoteShot = rs; } }
          return h(m, from);
        }
        if (K.role === 'host' && K.relay) K.relay(m, from);
      };
    }
    // the run starts: one not in the hall (still on a result screen) is brought back to it first, quietly
    const go0 = Hd.go;
    // (rs: a record of the host's is taken up - everyone comes into it by the host's 'late'; one come back after a cut line waits on its own
    // screen, not in the hall - back.js)
    if (go0) Hd.go = function (m, from) {
      goWait = 0; hostPicks = false;
      if (!LB().active && !K._cut) backToHall(null);
      if (LB().active) departFx();
      if (m.rs) { if (!K._inRoom) return; K.lateInfo = { a: m.a | 0, rs: 1 }; K.lateEnter(); return; }
      return go0(m, from);
    };
    Hd.sl = (m) => { if (K.role === 'guest') hostPicks = !!m.on; };
    // the first area: the hall's run is not the run that is entered
    const area0 = Hd.area;
    if (area0) Hd.area = function (m, from) { const g = GM(); if (g.run && g.run.lobby) g.run = null; return area0(m, from); };
    const late0 = Hd.late;
    // (the card says the run's own difficulty and the area it comes into)
    if (late0) Hd.late = function (m, from) { const g = GM(); if (K.lateInfo && m && m.n) K.lateInfo.a = m.n; if (m && m.diff && G.Run.DIFFS[m.diff]) K.diff = { id: m.diff, lv: m.lv | 0 }; if (K.lateInfo && K.lateInfo.w && K.UI.departEl && !K.UI.departEl._live) { K.UI.depart(true); departFx(); } if (g.run && g.run.lobby) g.run = null; return late0(m, from); };
    K.onLateWait = () => { hideDepart(); goWait = 0; if (K._cut) K.cutEnd(); if (LB().active) LB().resetLift(); else if (GM().state === 'title') enterHall(); freeGame(); G.ui.toast('⬇️ 仲間が次のエリアへ進むと参加', 'good'); paint(true); };
    // the area of the run under way, for one waiting in its own hall
    const lr0 = Hd.lr;
    Hd.lr = function (m, from) { if (m && m.ar && K.lateInfo) K.lateInfo.a = m.ar; return lr0(m, from); };
    // taken in as a member (the run it waited for is over): out of the dark, in the hall
    const room0 = Hd.room;
    Hd.room = function (m, from) {
      const wasLate = !!K.lateInfo;
      room0(m, from);
      if (wasLate && !K.lateInfo) { clearInterval(K._ljT); hideDepart(); goWait = 0; if (LB().active) LB().resetLift(); else if (!K.live) enterHall(); G.ui.toast('⬇️ 仲間が降下口に戻ってきた', 'good'); }
    };
    // one who asked to come into a run that has just ended: taken into the room instead (the host's own run alone is not over: it comes in at its next area, core.js)
    const lj0 = Hd.lj;
    Hd.lj = function (m, from) {
      if (K.role === 'host' && !K.live && !K.soloRun() && K.pend.has(from)) { absorbPend(); return; }
      return lj0(m, from);
    };
    // turned away while standing in a room's hall (the run asked for is over): alone in it
    const no0 = Hd.no;
    Hd.no = function (m, from) { if (K._inRoom && !K.live && LB().active && K.net) { goAlone(m && m.why ? String(m.why) : '部屋が閉じた'); return; } return no0(m, from); };
    // the others, seen only where you are (in a run too: one gone back to the hall is not drawn there)
    const of0 = K.onFrame;
    K.onFrame = function (dt) { if (of0) of0(dt); applySeen(); };
  }

  // ---------------- the hall's own loop: the others, the lift, the panel ----------------
  const stopped = (s) => s === 'paused' || s === 'modal' || s === 'resuming';
  let last = performance.now(), netT = 0, homeTick = null;
  function tick(now) {
    const dt = Math.min(0.1, (now - last) / 1000); last = now;
    if (homeTick) { try { homeTick(); } catch (e) { console.error(e); } }
    dropVis();
    if (!K.hall) { if (hallEl && hallEl.style.display !== 'none') paint(); return; }
    const g = GM();
    try {
      // (time does not stop here either while others are here: they are still walking about)
      const room = inRoom();
      if (!g._warming && room && stopped(g.state)) { K.clearKeys(); g.step(Math.min(0.05, dt)); }
      if (room) { netT -= dt; if (netT <= 0) { netT = 0.05; K.sendSelf(); } }
      if (K.updateBodies) K.updateBodies(dt);
      if (K.onFrame) K.onFrame(dt); else applySeen();
      liftVis(dt);
      paintT -= dt; if (paintT <= 0) { paintT = 0.25; paint(); }
    } catch (e) { console.error(e); }
  }
  function loop(now) { requestAnimationFrame(loop); tick(now); }
  requestAnimationFrame(loop);
  // (a page put away gets no frames: the hall still goes on for the others, as a run does - core.js)
  setInterval(() => {
    if (!K.hall || !inRoom()) return;
    const now = performance.now(), el = Math.min(1, (now - last) / 1000);
    if (el < 0.25) return;
    const g = GM();
    if (!g._warming && !stopped(g.state)) { try { K.clearKeys(); g.step(0.05, Math.max(1, Math.round(el / 0.05))); } catch (e) { console.error(e); } }
    tick(now);
  }, 100);
})();
