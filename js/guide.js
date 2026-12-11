'use strict';
// The guide (手引き): no area of its own and no pages to turn.
//  - In the hall of descent (lobby.js), the first time in, short goals come one card at a time under the objective, each done by doing it
//    (look, move, the firing range, the skills, the rope, the bag, the lift). Where a goal is a place, a ring on the floor and a mark on
//    the screen point at it. The stations and the row at the top right get a short note the first time they are come near (or the row
//    first can be pressed). Any goal can be skipped (Backspace held; the card's buttons with
//    Alt's pointer or on a phone), the whole guide stopped; leaving on the lift ends it. What is done is kept in the save.
//  - In the first run, a short note the first time something is met (the objective, a chest, the boon, the gates, a merchant...): it
//    fades by itself, nothing stops.
//  - The setting askTutorial (its key kept from the old question, so a "never ask" save carries over) is "show the guide": off, nothing shows.
//  - A save with runs in it already does not start either on its own; the hall's 手引き station starts both again (GD.restart).
// Each page has its own guide (a shared game's guest too): nothing here waits on anyone else.
(function () {
  const GD = (G.Guide = {});
  // the objective's hand-off kept from the old training: an objective marked `tutorial` is run by G.Tutorial.update in place of the
  // game's own (game.js updateObjective; a page that takes its objective from elsewhere puts its own update here)
  G.Tutorial = { active: false, update() {} };
  const U = G.U, I = G.input;
  const GM = () => G.game, P = () => G.player;
  const phone = () => document.documentElement.classList.contains('m');
  const pc = (a, b) => (phone() ? b : a);
  const k = (s) => `<kbd>${U.esc(String(s))}</kbd>`;
  const K = (a) => k(G.K(a));

  // ---------------- what is kept ----------------
  // save.data.guide = { hall: { done: [step ids], end: bool }, seen: { note id: 1 }, quiet: bool (a save from before: notes not shown) }
  const SAVE = () => {
    const d = G.save.data;
    if (!d.guide || typeof d.guide !== 'object') {
      // a save that has been played (runs, a run kept, the old question asked): nothing starts by itself
      const r = d.records || {}, S = d.settings || {};
      const old = (r.runs | 0) > 0 || !!S.lobbyAsked || (r.bestArea | 0) > 0;
      d.guide = { hall: { done: [], end: old }, seen: {}, quiet: old };
    }
    const g = d.guide;
    if (!g.hall || typeof g.hall !== 'object') g.hall = { done: [], end: false };
    if (!Array.isArray(g.hall.done)) g.hall.done = [];
    if (!g.seen || typeof g.seen !== 'object') g.seen = {};
    return g;
  };
  GD.on = () => !!(G.save && G.save.data && G.save.data.settings && G.save.data.settings.askTutorial !== false);
  const write = () => { try { G.save.write(); } catch (e) { /* ignore */ } };

  // ---------------- the hall's goals ----------------
  // each: id, title, at (a station's id: lift, stele, armory, merit, codex, range, training, bell - or none), parts [{ t: text, ok(s), need() }],
  // sub: one more line. s: the step's own trackers (begin)
  const WASD = () => ['forward', 'left', 'back', 'right'].map((b) => G.K(b)).join('');
  const CLICK = () => k(pc('左クリック', '射撃'));
  const skillSlots = () => (P().skills || []).slice(1).filter(Boolean);
  const ultSlot = () => (P().skills || [])[0] || null;
  const multiSlot = () => ['g', 'c1'].find((sl) => { try { return P().slotCells(sl).filter((id) => id && (sl !== 'g' || G.abilities.grenHave(id) > 0)).length > 1; } catch (e) { return false; } }) || null;
  const SLOTKEY = { g: 'grenade', c1: 'item1' };
  const gunNow = () => (P().meleeMode ? 'm' : P().weapon);
  const HALL = [
    { id: 'look', title: '見回す・歩く',
      parts: [
        { t: () => pc(`${k('マウス')} で見回す`, `${k('画面の右側')} をドラッグして見回す`), ok: (s) => s.turn > 1.4 },
        { t: () => pc(`${k(WASD())} で歩く`, `${k('左のスティック')} で歩く`), ok: (s) => s.dist > 5 },
      ] },
    { id: 'move', title: '走る・跳ぶ・しゃがむ',
      parts: [
        { t: () => (G.save.data.settings.autoSprint ? '前へ進み続けると走る' : `${K('sprint')} で走る`), ok: (s) => s.runT > 0.5 },
        { t: () => `${K('jump')} で跳ぶ`, ok: (s) => s.jumps > 0 },
        { t: () => `${K('crouch')} でしゃがむ`, ok: (s) => s.crouch },
      ],
      sub: () => '走りながらしゃがむとスライディング。段差の前で跳び続けると、よじ登る。' },
    { id: 'range', title: '試し撃ちの場へ', at: 'range',
      parts: [{ t: () => '東の壁の先、試し撃ちの場へ行く', ok: () => inRange() }] },
    { id: 'shoot', title: '撃つ・構える・弾を込める', at: 'range',
      parts: [
        { t: () => `${CLICK()} で的に当てる`, ok: (s) => s.hit },
        { t: () => pc(`${k('右クリック')} を押している間、構える`, `${k('構え')} で構える`), ok: (s) => s.ads },
        { t: () => `${K('reload')} で弾を込める`, ok: (s) => s.rl },
      ],
      sub: () => '頭に当てると大きなダメージ。的の上の札が、毎秒のダメージ。' },
    { id: 'melee', title: '持ち替える・近接武器',
      parts: [
        { t: () => `${K('w1')} ${K('w2')} で銃を持ち替える`, ok: (s) => s.swap, need: () => (G.weapons.gunSlots ? G.weapons.gunSlots().filter(Boolean).length : 2) > 1 },
        { t: () => `${K('w3')} で近接武器を持ち、${CLICK()} で打つ`, ok: (s) => s.mhit },
        { t: () => `近接武器のまま ${K('reload')} を押している間、防御`, ok: (s) => s.guard },
      ],
      sub: () => pc(`${k('右クリック')} で重い一撃。${k('ホイール')} でも持ち替える。`, `${k('構え')} で重い一撃。`) },
    { id: 'skill', title: 'スキルとアルティメット',
      parts: [
        { t: () => `${skillKeysUsed().map(k).join(' ')} でスキル`, ok: (s) => s.sk, need: () => skillSlots().length > 0 },
        { t: () => `${K('skill1')} でアルティメット`, ok: (s) => s.ult, need: () => !!ultSlot() },
      ],
      sub: () => 'アルティメットは長い待ちのある大技。持って使う物は、もう一度押すとしまえる。ここでは待ちが短い。' },
    { id: 'items', title: '投擲物と消耗品',
      parts: [
        { t: () => `${K('grenade')} で投擲物を構え、${CLICK()} で投げる`, ok: (s) => s.thrown },
        { t: () => `${K(SLOTKEY[multiSlot()] || 'grenade')} を長押しして、種類を選ぶ`, ok: (s) => s.wheel, need: () => !!multiSlot() },
      ],
      sub: () => `${K('flask')} で薬瓶を飲む。${K('item1')} で消耗品を使う。ここでは投擲物が減らない。` },
    { id: 'rope', title: 'グラップルとパイルドライバー',
      parts: [
        { t: () => `${K('grapple')} を押している間、壁や天井へロープを掛ける`, ok: (s) => s.grap },
        { t: () => `ロープで上がった所など、高い宙で ${K('crouch')}：真下へパイルドライバー`, ok: (s) => s.pile },
      ],
      sub: () => `ロープの間に ${K('jump')} で勢いよく跳ぶ。パイルドライバーは高い所からほど強く、低い跳びでは出ない。` },
    { id: 'bag', title: '持ち物',
      parts: [
        { t: () => `${K('status')} で持ち物を開く`, ok: (s) => s.open },
        { t: () => '品を動かすか、⇅ 整理で並べ替える', ok: (s) => s.arranged },
      ],
      sub: () => pc(`${k('R')} で回す。${k('右クリック')} でメニュー。開いている間も時は止まらない。`, '長押しでメニュー。開いている間も時は止まらない。') },
    { id: 'lift', title: '出発', at: 'lift',
      parts: [{ t: () => '昇降機に乗って降りる', ok: () => false }],
      sub: () => '2秒乗ると降りる。この案内は、手引きの台で受け直せる。' },
  ];
  GD.HALL = HALL;
  const skillKeysUsed = () => { const out = []; (P().skills || []).forEach((s, i) => { if (i > 0 && s) out.push(G.input.skillKey(i)); }); return out.length ? out : [G.input.skillKey(1)]; };
  // a station used (lobby.js L.prompt / L.open tell it): kept on the step that is up
  GD.used = function (id) { if (st) (st.used || (st.used = {}))[id] = true; };
  const inRange = () => { const L = G.Lobby; if (!L || !L.LAYOUT) return false; return P().pos.x - L.LAYOUT.origin.x > L.LAYOUT.hall.x1 + 0.3; };

  // ---------------- the hall's run of goals ----------------
  let st = null, cur = -1, doneT = 0, holdT = 0, quitAsk = false;
  const hallOn = () => GD.on() && !SAVE().hall.end && !!G.Lobby && G.Lobby.active;
  const nextIdx = () => { const d = SAVE().hall.done; return HALL.findIndex((s) => !d.includes(s.id)); };
  GD.hallActive = () => cur >= 0 && hallOn();
  GD.state = () => ({ step: cur >= 0 ? HALL[cur].id : null, idx: cur, n: HALL.length, s: st, done: SAVE().hall.done.slice(), end: !!SAVE().hall.end });
  function begin(i) {
    cur = i; doneT = 0; holdT = 0;
    const p = P();
    st = { turn: 0, dist: 0, runT: 0, jumps: 0, yaw: p.yaw, pitch: p.pitch, pos: p.pos.clone(), gr: p.grounded, w0: gunNow(), acts0: G.Inv ? G.Inv.acts || 0 : 0, used: {}, t0: GM().time };
    if (i >= 0) { const sk = skillSlots(); st.sk0 = sk.map((s) => [s.cd || 0, s.charges]); }
    render(true);
  }
  function finish(id, skipped) {
    const g = SAVE();
    if (!g.hall.done.includes(id)) g.hall.done.push(id);
    write();
    if (!skipped) { G.sfx.ui('level'); } else G.sfx.ui('click');
    const n = nextIdx();
    if (n < 0) { g.hall.end = true; write(); stopHall(); return; }
    begin(n);
  }
  function stopHall() { cur = -1; st = null; render(); marker(null); }
  GD.skip = function () { if (cur < 0) return; finish(HALL[cur].id, true); };
  GD.quit = function () { const g = SAVE(); g.hall.end = true; write(); G.sfx.ui('click'); stopHall(); };
  // from the start again: the hall's goals and the first run's notes
  GD.restart = function () {
    const g = SAVE(); g.hall = { done: [], end: false }; g.seen = {}; g.quiet = false;
    G.save.data.settings.askTutorial = true; write();
    notes.length = 0; noteNow = null;
    cur = -1; st = null;
    if (G.Lobby && G.Lobby.active) begin(Math.max(0, nextIdx()));
  };
  // the trackers of the step that is up
  function track(dt) {
    const p = P(), s = st;
    let dy = p.yaw - s.yaw; while (dy > Math.PI) dy -= Math.PI * 2; while (dy < -Math.PI) dy += Math.PI * 2;
    s.turn += Math.abs(dy) + Math.abs(p.pitch - s.pitch); s.yaw = p.yaw; s.pitch = p.pitch;
    const d = Math.hypot(p.pos.x - s.pos.x, p.pos.z - s.pos.z); if (d < 2) s.dist += d; s.pos.copy(p.pos);
    if (p.sprinting) s.runT += dt;
    if (s.gr && !p.grounded && p.vel.y > 2) s.jumps++;
    s.gr = p.grounded;
    if (p.crouching || p.sliding) s.crouch = true;
    const L = G.Lobby;
    if (L && L.dummies && L.dummies().some((t) => t.log && t.log.length)) s.hit = true;
    if (G.weapons.adsT > 0.9 && !p.meleeMode) s.ads = true;
    if (!p.meleeMode && (I.hit('reload') || (p.weapon && p.weapon.reloading))) s.rl = true;
    const g = gunNow(); if (g !== 'm' && s.w0 !== 'm' && g !== s.w0) s.swap = true; if (g !== 'm') s.w0 = g;
    const ms = G.weapons.ms;
    if (p.meleeMode && ms && (ms.ph === 'light' || ms.ph === 'hwind' || ms.ph === 'hrec')) s.mhit = true;
    if (G.weapons.guarding && G.weapons.guarding()) s.guard = true;
    const sk = skillSlots(); sk.forEach((x, i) => { const o = s.sk0[i]; if ((x.cd || 0) > ((o && o[0]) || 0) + 0.01 || (o && x.charges < o[1])) s.sk = true; });
    s.sk0 = sk.map((x) => [x.cd || 0, x.charges]);
    const u = ultSlot(); if (u && (u.cd || 0) > 0.05) s.ult = true;
    if (G.abilities.wheelOpen && G.abilities.wheelOpen()) s.wheel = true;
    if (p.grapple && p.grapple.state === 'attached') s.grap = true;
    if (p.pileState) s.pile = true;
    if ((G.InvUI && G.InvUI.isOpen && G.InvUI.isOpen()) || (G.ui.statusOpen && G.ui.statusOpen())) s.open = true;
    if (s.open && G.Inv && (G.Inv.acts || 0) > s.acts0) s.arranged = true;
    // (the rope's goal: the rope and the drive come back at once, to be tried again)
    if (HALL[cur] && HALL[cur].id === 'rope') { p.pileCd = Math.min(p.pileCd || 0, 0.5); p.grappleCd = Math.min(p.grappleCd || 0, 0.5); }
  }
  const parts = (step) => step.parts.filter((q) => !q.need || q.need());
  function hallTick(dt) {
    if (!hallOn()) { if (cur >= 0) stopHall(); return; }
    const L = G.Lobby;
    // the lift leaves: the hall's guide is over (what is left of it is in the station's list)
    if (L.liftState && L.liftState().going) { SAVE().hall.end = true; write(); stopHall(); return; }
    if (cur < 0) { const n = nextIdx(); if (n < 0) { SAVE().hall.end = true; write(); return; } begin(n); }
    track(dt);
    const step = HALL[cur], ps = parts(step);
    // Backspace held: this goal skipped
    const typing = document.activeElement && /^(INPUT|TEXTAREA)$/.test(document.activeElement.tagName);
    if (!typing && I.keys.Backspace) { holdT += dt; if (holdT >= SKIP_HOLD) { holdT = 0; delete I.keys.Backspace; GD.skip(); return; } } else holdT = 0;
    const all = ps.length === 0 || ps.every((q) => q.ok(st));
    if (all && !doneT) doneT = GM().time;
    if (doneT && GM().time - doneT > 0.9) { finish(step.id, false); return; }
    render();
    marker(step.at || null);
  }
  const SKIP_HOLD = 0.8;
  GD.SKIP_HOLD = SKIP_HOLD;

  // ---------------- the card and the notes (under the objective, at the top left) ----------------
  const CSS = `
  #guide{display:none;margin-top:8px;padding:8px 12px 9px;min-width:240px;max-width:330px;font-size:13.5px;color:#e8dcc0;border-left:3px solid #c9a45c;
    background-image:linear-gradient(90deg,rgba(201,164,92,0),rgba(214,178,106,.7) 18%,rgba(214,178,106,.7) 82%,rgba(201,164,92,0)),linear-gradient(90deg,rgba(201,164,92,0),rgba(214,178,106,.45) 18%,rgba(214,178,106,.45) 82%,rgba(201,164,92,0)),linear-gradient(180deg,rgba(24,21,18,.84),rgba(10,9,7,.86));
    background-size:100% 1px,100% 1px,100% 100%;background-position:0 0,0 100%,0 0;background-repeat:no-repeat;box-shadow:0 3px 14px rgba(0,0,0,.5);border-radius:2px}
  #guide.on{display:block}
  #guide.pop{animation:gdPop .35s ease-out}
  @keyframes gdPop{from{opacity:0;transform:translateX(-8px)}to{opacity:1;transform:none}}
  #guide .gd-h{display:flex;justify-content:space-between;align-items:baseline;font:600 11px/1 var(--display,serif);letter-spacing:.14em;color:#b89a5a;margin-bottom:5px}
  #guide .gd-h b{font-weight:600;color:#9a8a6a;letter-spacing:.06em}
  #guide .gd-t{font:700 15px/1.25 var(--serif,serif);color:#f2e2b8;letter-spacing:.04em;margin-bottom:5px;text-shadow:0 1px 0 #000}
  #guide .gd-p{position:relative;padding-left:20px;line-height:1.55;color:#e6dac0}
  #guide .gd-p::before{content:'';position:absolute;left:3px;top:.48em;width:9px;height:9px;box-sizing:border-box;border:1.5px solid rgba(201,164,92,.75);transform:rotate(45deg)}
  #guide .gd-p.ok{color:#a9c79a}
  #guide .gd-p.ok::before{background:#8fbf72;border-color:#bfe0a6;box-shadow:0 0 6px rgba(143,191,114,.6)}
  #guide .gd-s{margin-top:5px;font-size:12px;line-height:1.5;color:#b8ac94}
  #guide kbd{font:600 11.5px/1 var(--display,sans-serif);padding:2px 5px 1px;margin:0 1px;border-radius:2px;color:#f0dcae;background:linear-gradient(180deg,rgba(48,41,31,.95),rgba(18,15,11,.95));box-shadow:inset 0 0 0 1px rgba(201,164,92,.55),0 1px 0 #000}
  #guide .gd-f{display:flex;align-items:center;gap:8px;margin-top:7px;font-size:11.5px;color:#9e927a}
  #guide .gd-k{position:relative;flex:1;white-space:nowrap}
  #guide .gd-k i{position:absolute;left:0;bottom:-3px;height:2px;width:var(--p,0%);background:#c9a45c}
  #guide button{display:none;pointer-events:auto;cursor:pointer;font:600 12px/1 var(--serif,serif);color:#ead8ac;padding:5px 9px;border-radius:2px;border:1px solid rgba(201,164,92,.6);background:linear-gradient(180deg,rgba(46,39,30,.95),rgba(16,13,10,.95))}
  #guide button:hover{color:#fff3d6;border-color:rgba(236,212,154,.95)}
  html.altp #guide button,html.m #guide button{display:inline-block}
  html.m #guide button{font-size:21px;padding:22px 24px;touch-action:none}
  html.altp #guide .gd-k,html.m #guide .gd-k{display:none}
  #guide.done .gd-t{color:#bfe0a6}
  #guide-note{display:none;margin-top:8px;padding:7px 12px 8px;max-width:330px;font-size:13px;line-height:1.55;color:#eadfc6;border-left:3px solid #8a7a58;
    background:linear-gradient(180deg,rgba(24,21,18,.8),rgba(10,9,7,.82));box-shadow:0 3px 14px rgba(0,0,0,.45);border-radius:2px;transition:opacity .6s}
  #guide-note.on{display:block}
  #guide-note.fade{opacity:0}
  #guide-note b{color:#f2e2b8;font-weight:700}
  #guide-note kbd{font:600 11.5px/1 var(--display,sans-serif);padding:2px 5px 1px;border-radius:2px;color:#f0dcae;background:rgba(30,25,19,.95);box-shadow:inset 0 0 0 1px rgba(201,164,92,.55)}
  #guide-mk{position:fixed;left:0;top:0;pointer-events:none;z-index:5;display:none;flex-direction:column;align-items:center;margin:-16px 0 0 -40px;width:80px;animation:omBob 1.2s ease-in-out infinite alternate}
  #guide-mk.on{display:flex}
  #guide-mk i{width:14px;height:14px;box-sizing:border-box;border:2px solid #e6c680;background:rgba(201,164,92,.25);transform:rotate(45deg);box-shadow:0 0 10px rgba(230,198,128,.7),0 0 2px #000}
  #guide-mk b{margin-top:6px;font:600 11.5px/1.15 var(--serif,serif);color:#f0dcae;text-align:center;text-shadow:0 0 3px #000,0 0 3px #000,0 1px 2px #000;white-space:nowrap}
  #guide-mk.off i{opacity:.8}
  .gd-scr .hs-opts.gd-two{grid-template-columns:repeat(2,minmax(0,1fr))}
  .gd-scr .gd-list{margin:4px 0 0;padding-left:20px;line-height:1.85;font-size:14px;color:#e6dac0}
  .gd-scr .gd-list kbd{font:600 12px/1 var(--display,sans-serif);padding:2px 6px 1px;border-radius:2px;color:#f0dcae;background:rgba(30,25,19,.95);box-shadow:inset 0 0 0 1px rgba(201,164,92,.55)}
  #interact-panel .ip-icon > .gd-ic{display:grid;place-items:center;width:100%;height:100%;color:#dcc690}
  #interact-panel .ip-icon > .gd-ic svg{width:58%;height:58%;fill:none;stroke:currentColor;stroke-width:1.5;stroke-linecap:round;stroke-linejoin:round;overflow:visible;filter:drop-shadow(0 1px 1px rgba(0,0,0,.9))}
  #interact-panel .ip-icon > .gd-ic svg .f{fill:currentColor;stroke:none}
  `;
  { const s = document.createElement('style'); s.textContent = CSS; document.head.appendChild(s); }
  let card = null, note = null, mk = null;
  function els() {
    if (card && card.isConnected) return;
    const tl = document.getElementById('hud-tl') || (G.ui.el && G.ui.el.hud) || document.body;
    card = document.createElement('div'); card.id = 'guide'; tl.appendChild(card);
    note = document.createElement('div'); note.id = 'guide-note'; tl.appendChild(note);
    mk = document.createElement('div'); mk.id = 'guide-mk'; ((G.ui.el && G.ui.el.hud) || document.body).appendChild(mk);
    // the card's buttons: Alt's pointer on a PC, a finger on a phone (the press is the button's own: the look under it is not touched)
    for (const t of ['pointerdown', 'touchstart', 'mousedown']) card.addEventListener(t, (e) => { if (e.target.closest && e.target.closest('button')) e.stopPropagation(); });
    // (a phone acts when the finger lets go on the button, as the hall's row does; a PC on the click)
    const press = (e) => {
      const b = e.target.closest && e.target.closest('button'); if (!b) return;
      e.preventDefault(); e.stopPropagation();
      if (b.dataset.a === 'skip') GD.skip(); else if (b.dataset.a === 'quit') GD.quit();
    };
    card.addEventListener('pointerup', (e) => { if (phone()) press(e); });
    card.addEventListener('click', (e) => { if (!phone()) press(e); else if (e.isTrusted === false) press(e); });
  }
  let lastH = '';
  function render(fresh) {
    els();
    if (cur < 0 || !st) { card.classList.remove('on'); lastH = ''; return; }
    const step = HALL[cur], ps = parts(step);
    const body = ps.map((q) => `<div class="gd-p${q.ok(st) ? ' ok' : ''}">${q.t()}</div>`).join('');
    const sub = step.sub ? step.sub() : '';
    const foot = `<div class="gd-f"><span class="gd-k">${k('Backspace')} 長押しで飛ばす<i style="--p:${Math.round(Math.min(1, holdT / SKIP_HOLD) * 100)}%"></i></span><button data-a="skip">飛ばす</button><button data-a="quit">案内をやめる</button></div>`;
    const html = `<div class="gd-h"><span>手引き</span><b>${cur + 1} / ${HALL.length}</b></div><div class="gd-t">${step.title}</div>${body}${sub ? `<div class="gd-s">${sub}</div>` : ''}${foot}`;
    // (put in place: its 飛ばす / 案内をやめる under a press stay the same nodes, and the press becomes its click)
    if (html !== lastH) { G.ui.put(card, html); lastH = html; }
    card.classList.add('on'); card.classList.toggle('done', !!doneT);
    if (fresh) { card.classList.remove('pop'); void card.offsetWidth; card.classList.add('pop'); }
  }

  // ---------------- where to go: a ring on the floor and a mark on the screen ----------------
  let ring = null, ringW = null;
  function ringFor(w) {
    if (ring && ringW === w) return ring;
    if (ring && ring.parent) ring.parent.remove(ring);
    const m = new THREE.MeshBasicMaterial({ color: 0xe0b060, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
    ring = new THREE.Mesh(new THREE.RingGeometry(0.86, 1.0, 48, 1), m); ring.rotation.x = -Math.PI / 2; ring.renderOrder = 2;
    w.group.add(ring); ringW = w;
    return ring;
  }
  const v3 = new THREE.Vector3();
  function placeOf(id) {
    const L = G.Lobby; if (!L) return null;
    const s = L.stations.find((x) => x.id === id); if (!s) return null;
    const LA = L.LAYOUT, S = LA.stations[id];
    // (before a station, on the side it is used from: the floor ring there, the mark over it)
    const off = { pz: [0, 1.3], nz: [0, -1.3], px: [1.3, 0], nx: [-1.3, 0] }[S && S.face] || [0, 0];
    const y = id === 'lift' ? 0.05 : id === 'range' ? 0.05 : 0.04;
    return { x: s.pos.x + off[0], z: s.pos.z + off[1], y, name: s.name, h: id === 'bell' ? 3.6 : id === 'lift' ? 2.4 : 2.6, sx: s.pos.x, sz: s.pos.z };
  }
  function marker(id) {
    els();
    const w = G.world, at = id && w && w.lobby ? placeOf(id) : null;
    if (!at) { mk.classList.remove('on'); if (ring) ring.visible = false; return; }
    const r = ringFor(w); r.visible = true; r.position.set(at.x, at.y, at.z);
    const t = GM().time; r.material.opacity = 0.35 + 0.2 * Math.sin(t * 3); r.scale.setScalar(1 + 0.06 * Math.sin(t * 3));
    const cam = G.camera; if (!cam) return;
    const W = innerWidth, H = innerHeight;
    v3.set(at.sx, at.h, at.sz).project(cam);
    let x = (v3.x * 0.5 + 0.5) * W, y = (-v3.y * 0.5 + 0.5) * H;
    // (behind: at the side it is nearer to turn to, at mid height; never down on the bars at the bottom)
    const behind = v3.z > 1; if (behind) { x = W - x < W / 2 ? 40 : W - 40; y = H * 0.5; }
    let off = behind || x < 40 || x > W - 40 || y < 70 || y > H - 150;
    if (G.ui.markClamp) { const c = G.ui.markClamp(x, y, 30, 24); x = c[0]; y = c[1]; off = off || c[2]; } // (a mark at the screen's edge stays clear of the HUD's columns and band: ui.js UI.markClamp)
    else { x = U.clamp(x, 40, W - 40); y = U.clamp(y, 70, H - 150); }
    const d = Math.round(Math.hypot(P().pos.x - at.x, P().pos.z - at.z));
    mk.classList.add('on'); mk.classList.toggle('off', off);
    mk.style.transform = `translate(${Math.round(x)}px,${Math.round(y)}px)`;
    const h = `<i></i><b>${U.esc(at.name)}<br>${d}m</b>`;
    if (mk._h !== h) { mk.innerHTML = h; mk._h = h; }
    if (d < 2.2 && id !== 'range') mk.classList.remove('on');
  }

  // ---------------- the first run's notes ----------------
  // each: id, when() -> true the first time it is met, text(). Shown one at a time, each for a few seconds; kept in save.guide.seen
  const AT = (id) => (G.Areas && G.Areas.TYPES && G.Areas.TYPES[id]) || null;
  const ARENA = ['combat', 'elite', 'cursed', 'vault', 'trial'];
  const near = (p, r) => Math.hypot(P().pos.x - p.x, P().pos.z - p.z) < r;
  const foesNear = (r) => G.enemies.list.filter((e) => e.alive && !e.isTarget && !e.lobbyDummy && e.pos && near(e.pos, r));
  const room = (kind, text) => ({ id: 'room_' + kind, when: () => GM().stage === kind && GM().area > 0 && areaT() > 1.2, text });
  const areaT = () => GM().time - (GM().areaStartT || 0);
  const NOTES = [
    { id: 'lift', when: () => !!(G.Arrival && G.Arrival.mine()),
      text: () => '<b>昇降機の間</b>。中にいる間は敵に見つからないが、攻撃もできない。出口の帳を抜けると戦いが始まり、もう戻れない。' },
    { id: 'area', when: () => ARENA.includes(GM().stage) && GM().area > 0 && !GM().areaCleared && areaT() > 1.5,
      text: () => '左上が、このエリアの目標。満たすと奥の門が開く。' },
    { id: 'tele', when: () => areaT() > 4 && foesNear(18).length > 0, text: () => '床に出る<b>赤い円</b>は攻撃の予告。円の外へ。' },
    { id: 'shield', when: () => foesNear(28).some((e) => e.shield > 0), text: () => '敵の<b>青いバー</b>はシールド。爆発と電撃がよく効く。' },
    { id: 'loot', when: () => G.world && G.world.interactables.some((i) => i.type === 'chest' && !i.opened && i.pos && near(i.pos, 4.5)),
      text: () => pc(`宝箱は ${K('interact')} で開ける。中身は飛び出して手元に届く。`, '宝箱は、タップして開ける。中身は飛び出して手元に届く。') },
    { id: 'haul_in', when: () => G.Haul && G.Haul.gotN > 0,
      text: () => '倒した敵の持ち物は、飛んできてバッグに入る。入った品は左に出る。' },
    { id: 'haul', when: () => GM().areaCleared && G.Haul && G.Haul.boxes.some((b) => b.mine && b.cont.items.length),
      text: () => 'バッグに入らなかった品は、門のそばの箱に残る。' + pc(`${K('interact')} で開けると入れ替えられる。`, 'タップして開けると入れ替えられる。') + '開けずに進んでもよい（箱は消える）。' },
    { id: 'att', when: () => { const n = (P().attStash || []).length; const r = n > attN; attN = n; return r; }, text: () => `付属品を拾った。${K('status')} で持ち物を開き、銃の枠へドラッグして付ける。` },
    { id: 'elem', when: () => G.Elem && G.Elem.auraOf && foesNear(28).some((e) => { try { return !!G.Elem.auraOf(e); } catch (er) { return false; } }),
      text: () => '炎・水・氷・雷は敵に残る（体力バーの左の印）。別の属性を当てると<b>反応</b>が起きる。' },
    { id: 'lowhp', when: () => !P().dead && P().hp < P().stats.maxHp * 0.4,
      text: () => `${K('flask')} で薬瓶を飲んで回復（残り${G.Flask ? G.Flask.count() : 0}回。守護者を倒すと満ちる）。` + (P() && P().revives > 0 ? '倒れると<b>魂の灯火</b>を1つ使い、そのエリアの最初から立ち上がる。' : '') },
    { id: 'clear', when: () => GM().areaCleared && ARENA.includes(GM().stage) && GM().area > 0, text: () => '目標を満たした。<b>加護</b>を1つ選ぶ。加護はこのランの間ずっと続く。' },
    { id: 'gate', when: () => GM().areaCleared && !GM().rewardPending && GM().state === 'playing' && G.world && (G.world.exits || []).some((e) => e.open),
      text: () => '奥の<b>門</b>が開いた。門の上の札が行き先。くぐると戻れない。' },
    { id: 'save', when: () => GM().area >= 2 && GM().slot && areaT() > 2, text: () => `進み具合は自動で記録される。${pc(k('Esc'), k('ポーズ'))} から中断すると、後で続きから遊べる。` },
    { id: 'enrage', when: () => { const E = GM().enrage; return !!(E && E.on && E.grace > 0 && E.t > 2); }, text: () => '時間をかけると、敵が<b>激化</b>する。左上の時計が目安。' },
    room('shop', () => `<b>商人の間</b>。コインで武器・スキル・品を買う。品の前で ${pc(K('interact'), k('タップ'))}。入口の脇の<b>癒しの泉</b>は、コインで一度だけ体力を少し戻す。`),
    room('forge', () => '<b>防具工房</b>。エンチャントをリロールする・防具を直す。この部屋での最初のリロールは無料。'),
    room('alchemy', () => '<b>練成所</b>。防具や品を掛け合わせて、別の物にする。'),
    room('shrine', () => '<b>祈りの祠</b>。体力が全て戻り、防具が直り、呪いが解け、強化を1つ選べる。'),
    room('event', () => '<b>邂逅</b>。話しかけると、何をするか選べる。危険もある。'),
    room('trial', () => '<b>射的の試練</b>。時間内に的を撃つ。点が高いほど報酬が多い。'),
    room('vault', () => '<b>宝物庫</b>。宝箱が多い。ミミックに気をつける。'),
    room('elite', () => '<b>精鋭狩り</b>。強い敵が出る。報酬の加護が良い。'),
    room('cursed', () => '<b>呪いの闘技場</b>。敵が強い。加護を2つ選べる。'),
    { id: 'room_other', when: () => { const s = GM().stage, T = AT(s); return GM().area > 0 && areaT() > 1.2 && !!T && !ARENA.includes(s) && !['shop', 'forge', 'alchemy', 'shrine', 'event', 'boss'].includes(s) && !SAVE().seen['k_' + s] && (SAVE().seen['k_' + s] = 1); },
      text: () => { const T = AT(GM().stage); return T ? `<b>${T.name}</b>。${U.esc(T.hint || '')}` : ''; }, again: true },
    { id: 'boss', when: () => GM().stage === 'boss' && GM().area > 0, text: () => '<b>守護者の間</b>。守護者は数エリアごとに待つ。その手前は必ず商人の間。道の脇の<b>癒しの水盆</b>は、コインで一度だけ体力を少し戻す。' },
    { id: 'tome', when: () => GM().stage === 'boss' && GM().areaCleared, text: () => '守護者は<b>秘伝の書</b>を落とす。拾うと、秘伝を1つ選べる。' },
  ];
  GD.NOTES = NOTES;
  // the hall's notes: a station the first time it is come near, the row at the top right once it is the time for it
  const stationNear = (id, r) => { const L = G.Lobby, x = L && L.stations && L.stations.find((q) => q.id === id); return !!(x && x.pos && near(x.pos, r)); };
  const barUp = () => { const b = G.Lobby && G.Lobby.bar && G.Lobby.bar.el; return !!(b && b.classList.contains('on')); };
  const HALL_NOTES = [
    { id: 'h_armory', when: () => stationNear('armory', 4), text: () => '<b>クラス選びの台</b>。クラスを選ぶ。替えると、その場で初期装備が替わる。' },
    { id: 'h_stele', when: () => stationNear('stele', 4.5), text: () => '<b>難易度の碑</b>。昇降機が降りる難易度を選ぶ。途中の記録の続きも、ここから。' },
    { id: 'h_merit', when: () => stationNear('merit', 4), text: () => '<b>功績の台</b>。ランで得た功績で、次の出発を強くする。' },
    { id: 'h_bell', when: () => stationNear('bell', 4), text: () => '<b>フレンドの鐘</b>。フレンドを呼ぶ。フレンドの所へ行く。' },
    // (the row: not over the first goals, which are about the body; once the goals are past the bag, or there are none)
    { id: 'h_bar', when: () => barUp() && hallT > 3 && (cur < 0 || HALL.findIndex((q) => q.id === 'bag') < cur),
      text: () => pc(`${k('Alt')} を押している間、右上の並びを押せる。台の画面を、歩いて行かずに開ける。`, '右上の並びのボタンで、台の画面を、歩いて行かずに開ける。') },
  ];
  GD.HALL_NOTES = HALL_NOTES;
  let hallT = 0;
  let attN = 0, runWas = null;
  const notes = []; let noteNow = null, noteT = 0;
  const notesOn = () => GD.on() && !SAVE().quiet;
  function noteTick(dt, hall) {
    const g = SAVE(), gm = GM();
    if (!hall && (!gm.run || gm.run.lobby)) { attN = (P().attStash || []).length; return; }
    // (a run begun: what is carried from its kit is not something picked up)
    if (!hall && gm.run !== runWas) { runWas = gm.run; attN = (P().attStash || []).length; }
    if (notesOn()) {
      for (const n of (hall ? HALL_NOTES : NOTES)) {
        if (g.seen[n.id] && !n.again) continue;
        if (notes.some((q) => q.id === n.id) || (noteNow && noteNow.id === n.id && !n.again)) continue;
        let hit = false; try { hit = n.when(); } catch (e) { hit = false; }
        if (!hit) continue;
        const t = n.text(); if (!t) continue;
        if (!n.again) g.seen[n.id] = 1;
        notes.push({ id: n.id, t, at: gm.time }); write();
      }
    } else attN = (P().attStash || []).length;
    // one at a time: a few seconds each, longer for more words
    if (noteNow) {
      noteT -= dt;
      if (noteT < 0.6) note.classList.add('fade');
      if (noteT <= 0) { noteNow = null; note.classList.remove('on', 'fade'); }
    }
    // (a note that waited too long behind the others is about what was then: dropped)
    while (notes.length && gm.time - notes[0].at > 25) notes.shift();
    if (!noteNow && notes.length) {
      els();
      noteNow = notes.shift(); noteT = 4 + noteNow.t.replace(/<[^>]+>/g, '').length * 0.07;
      note.innerHTML = noteNow.t; note.classList.remove('fade'); note.classList.add('on');
      G.sfx.ui('click');
    }
  }
  GD.notes = () => ({ now: noteNow ? noteNow.id : null, queue: notes.map((q) => q.id), seen: Object.keys(SAVE().seen) });

  // ---------------- each frame of play (game.js update) ----------------
  let wasHall = null;
  GD.tick = function (dt) {
    try {
      if (!G.save || !P() || !GM()) return;
      const inHall = !!(G.Lobby && G.Lobby.active);
      // (from the hall to a run and back: what was waiting is about the other place)
      if (inHall !== wasHall) { wasHall = inHall; notes.length = 0; noteNow = null; if (note) note.classList.remove('on', 'fade'); hallT = 0; }
      if (inHall) { hallT += dt; hallTick(dt); noteTick(dt, true); return; }
      if (cur >= 0) stopHall();
      noteTick(dt, false);
    } catch (e) { console.warn('guide', e); }
  };
  // what to hide when the game is not being played (title, a run's end): the card follows the hall, the notes the run
  GD.clear = function () { notes.length = 0; noteNow = null; if (note) note.classList.remove('on', 'fade'); if (cur >= 0) stopHall(); };

  // a throw counted for the goal (abilities.js A.releaseGrenade)
  const wrap = () => {
    const A = G.abilities;
    if (A && A.releaseGrenade && !A.releaseGrenade._gd) { const r0 = A.releaseGrenade; A.releaseGrenade = function () { if (st) st.thrown = true; return r0.apply(this, arguments); }; A.releaseGrenade._gd = 1; }
  };
  window.addEventListener('load', wrap);
  setTimeout(wrap, 0);

  // ---------------- the 手引き station (lobby.js): again from the start, or a page of what each thing does ----------------
  const LIST = [
    { name: '動く', lines: () => [pc(`${k('マウス')} 見回す　${k(WASD())} 歩く`, '画面の右側をドラッグ：見回す　左のスティック：歩く'), `${K('sprint')} 走る（止まる・撃つ・構えるまで続く）`, `${K('jump')} 跳ぶ。段差の前で跳び続けると、よじ登る`, `${K('crouch')} しゃがむ。走りながらでスライディング`, `グラップル：${K('grapple')} を押している間、壁や天井へロープを掛けて巻き取る。ロープの間に ${K('jump')} で跳ぶ`, `パイルドライバー：高い宙で ${K('crouch')}。真下へ落ちて周りを叩く（高い所からほど強い）`] },
    { name: '撃つ', lines: () => [`${CLICK()} 撃つ`, pc(`${k('右クリック')} を押している間、構える`, `${k('構え')} 構える（押すたびに入・切）`), `${K('reload')} 弾を込める（空になると自動でも）`, '頭に当てると大きなダメージ', `${K('w1')} ${K('w2')} 銃を持ち替える${pc('（ホイールでも）', '')}`] },
    { name: '近接武器', lines: () => [`${K('w3')} 近接武器を持つ`, `${CLICK()} 連撃　${pc(k('右クリック'), k('構え'))} 重い一撃`, `${K('reload')} を押している間、防御（正面からの攻撃を軽くする）`, '軽い近接武器ほど、持っている間の移動が速い'] },
    { name: 'スキルとアルティメット', lines: () => [`${G.input.skillKeys().map(k).join(' ')} スキル`, `${K('skill1')} アルティメット（待ちが長い大技。持って使う物は、もう一度押すとしまえる）`, 'スキルは商人・邂逅・試練の祠・魔物が落とす刻石で手に入る'] },
    { name: '投擲物と消耗品', lines: () => [`${K('grenade')} 投擲物を構える → ${CLICK()} 投げる・${pc(k('右クリック'), k('構え'))} 転がす`, `${K('flask')} 薬瓶を飲む（${G.Flask ? G.Flask.max() : 0}回。守護者を倒すと満ちる）`, `${K('flask')} を長押し：救急キットを持っている時、薬瓶とどちらを使うか選ぶ`, pc(`救急キットは持ち物の画面で ${k('外へドラッグ')}・${k('右クリック長押し')}：足元に1個落とす。落ちた物は誰でも拾える（${G.Medkit ? G.Medkit.MAX : 3}個まで持てる）`, `救急キットは持ち物の画面で外へドラッグ・長押し→「1個落とす」：足元に1個落とす。落ちた物は誰でも拾える（${G.Medkit ? G.Medkit.MAX : 3}個まで持てる）`), `${K('item1')} 消耗品を使う`, `${K('grenade')} ${K('item1')} を長押し：種類を選ぶ`, '自分の爆発でも、自分は押し飛ばされる'] },
    { name: '持ち物', lines: () => [`${K('status')} 持ち物を開く・閉じる`, pc(`ドラッグで動かす　${k('R')} 回す　${k('右クリック')} メニュー　${k('ダブルクリック')} 使う・付ける`, 'ドラッグで動かす　長押しでメニュー　ダブルタップで使う・付ける'), '枠の外へドラッグで捨てる　⇅ 整理で並べ替える', '倒した敵の持ち物は、自動で入る。入らない品は門のそばの箱へ', '付属品は銃の枠へドラッグして付ける', '開いている間も、時は止まらない'] },
    { name: '属性', lines: () => ['炎・水・氷・雷は、当たった敵に8秒残る（体力バーの左に印）', '残った属性に別の属性を当てると反応が起き、両方消える', '風と地は残らない。風は付いた属性を周りへ広げ、地は結晶にする', '種類と効き目は図鑑の「属性反応」'] },
    { name: 'エリアの流れ', lines: () => ['最初のエリアは昇降機の間から。中では敵に見つからず、攻撃もできない。出口の帳を一度抜けると、もう戻れない', '左上がエリアの目標。満たすと加護を1つ選び、奥の門が開く', '門の上の札が行き先（戦闘・商人・祠など）。くぐると戻れない', '加護は、そのランの間ずっと続く強化', '数エリアごとに守護者。その手前は必ず商人の間', '時間をかけると敵が激化する（左上の時計）', '倒れると魂の灯火を1つ使い、そのエリアの最初から立ち上がる', `進み具合は自動で記録される。${pc(k('Esc'), k('ポーズ'))} から中断できる`] },
    { name: '降下口', lines: () => ['難易度の碑：昇降機が降りる難易度を選ぶ。途中の記録の続きもここから', 'クラス選びの台：クラスを選ぶ。その場で初期装備が替わる', '持ち物は、ここで見たまま降りる。数と弾と耐久は、出発の時に満ちる。防具のエンチャントは、ランから戻るたびに替わる','功績の台：ランで得た功績で、次の出発を強くする', 'フレンドの鐘：フレンドを呼ぶ。フレンドの所へ行く', pc(`${k('Alt')} を押している間、右上の並びを押せる（${k('Alt')}＋数字でも開く）`, '右上の並びのボタンで、台の画面を開ける'), '昇降機に2秒乗ると降りる'] },
  ];
  GD.LIST = LIST;
  // the station's screens, in the hall's manner (js/hallui.js): the heading with its drawing, plain cards, one button that leaves at the
  // foot (閉じる back to play, 戻る back to the screen before; Esc presses it)
  const HU = () => G.HallUI;
  const sheet = (title, lead, body, back) => {
    const H = HU();
    const s = G.ui.screen(`<div class="panel mt-wrap hs-wrap gd-scr">${H.title('guide', title)}${lead ? `<div class="hs-lead">${lead}</div>` : ''}${body}
      <div class="mt-foot"><span class="hs-sp"></span><button class="btn" id="hs-back" data-esc>↩ ${H.leaveWord(back)}</button></div></div>`, 'dim mt-screen');
    s.querySelector('#hs-back').onclick = () => { G.sfx.ui('back'); back(); };
    return s;
  };
  const opt = (a, b, sm) => `<button class="hs-opt" data-a="${a}"><b>${b}</b>${sm ? `<small>${sm}</small>` : ''}</button>`;
  GD.menu = function (close) {
    const going = GD.hallActive();
    const body = `<div class="hs-opts${going ? '' : ' gd-two'}">${opt('restart', '案内を最初から受ける', 'この降下口の案内と、初めて出会った物の案内')}${opt('list', '操作の一覧', '項目を選んで見直す')}${going ? opt('quit', '案内をやめる', '今の案内を終える。この台で受け直せる') : ''}</div>`;
    const s = sheet('手引き', '操作と、ランの流れの手引き。', body, close);
    s.querySelector('[data-a=restart]').onclick = () => { G.sfx.ui('select'); GD.restart(); close(); G.ui.toast('案内を最初から始めた', 'good'); };
    s.querySelector('[data-a=list]').onclick = () => { G.sfx.ui('click'); listMenu(close); };
    const q = s.querySelector('[data-a=quit]'); if (q) q.onclick = () => { G.sfx.ui('click'); GD.quit(); close(); };
  };
  function listMenu(close) {
    const body = `<div class="hs-opts">${LIST.map((it, i) => opt('i' + i, it.name, '')).join('')}</div>`;
    const s = sheet('操作の一覧', '見たい項目を選ぶ。', body, () => GD.menu(close));
    LIST.forEach((it, i) => { s.querySelector(`[data-a=i${i}]`).onclick = () => { G.sfx.ui('click'); page(it, close); }; });
  }
  function page(it, close) {
    const body = `<div class="mt-sec">${it.name}</div><ul class="gd-list">${it.lines().map((x) => `<li>${x}</li>`).join('')}</ul>`;
    sheet('操作の一覧', '', body, () => listMenu(close));
  }
})();
