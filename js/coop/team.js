'use strict';
// Co-op: playing together. Markers for your teammates, picking up a fallen teammate (hold the interact key beside them), watching a teammate while you are out,
// a ping (H) to point at something, chat (Enter), and the team's numbers on the pause menu and the end screens.
// The ping and the chat work alone too, the same way (nothing is sent while nobody is there): core.js installs this when the page starts, and
// again when a room opens - the second time only hooks the team's frame onto the room's loop.
(function () {
  const K = G.Coop;
  const V = G.U.V;
  const U = G.U;
  const COLS = ['#ffd27a', '#7ad0ff', '#ff9ab0', '#9aef8a'];
  const CSS = `
  #coop-marks{position:fixed;inset:0;z-index:700;pointer-events:none;overflow:hidden;font:700 11px 'Noto Sans JP',sans-serif;color:#fff;text-shadow:0 1px 2px #000}
  #coop-marks .cm{position:absolute;left:0;top:0;display:flex;flex-direction:column;align-items:center;gap:1px;white-space:nowrap}
  #coop-marks .cm i{font-style:normal;font-size:14px;line-height:1;color:var(--pc,#ffd27a)}
  #coop-marks .cm b{color:var(--pc,#ffd27a)}#coop-marks .cm span{font-size:10px;color:#d8cdb8}
  #coop-marks .cm.down{gap:2px}
  #coop-marks .cm.down i{position:relative;display:grid;place-items:center;width:26px;height:26px;border-radius:50%;color:#fff2ec;
    background:radial-gradient(circle at 50% 40%,rgba(190,40,28,.92),rgba(96,14,10,.92) 70%);border:1.5px solid #ff6a54;
    box-shadow:0 0 0 1px rgba(0,0,0,.7),0 0 10px rgba(255,70,50,.75)}
  #coop-marks .cm.down i svg{width:14px;height:14px;fill:currentColor;filter:drop-shadow(0 1px 1px rgba(0,0,0,.8))}
  #coop-marks .cm.down i::after{content:'';position:absolute;inset:-3px;border-radius:50%;border:2px solid rgba(255,90,70,.9);animation:cm-down 1.1s ease-out infinite}
  #coop-marks .cm.down b{color:#ffb4a6}#coop-marks .cm.down span{color:#ff8f7e;font-size:11px}
  @keyframes cm-down{0%{transform:scale(1);opacity:.95}100%{transform:scale(2.1);opacity:0}}
  #coop-rv{position:fixed;left:50%;top:61%;transform:translateX(-50%);z-index:8300;width:clamp(320px,30vw,560px);box-sizing:border-box;padding:8px 14px 10px;
    background:rgba(14,11,8,.9);border:1px solid rgba(120,230,140,.6);border-radius:4px;box-shadow:0 0 0 1px rgba(0,0,0,.6),0 3px 14px rgba(0,0,0,.6);
    font:700 15px 'Noto Sans JP',sans-serif;color:#d2f6d8;display:none;pointer-events:none;transition:opacity .3s,box-shadow .2s,border-color .2s}
  #coop-rv .rv-r{display:flex;justify-content:space-between;align-items:baseline;gap:12px;text-shadow:0 1px 2px #000}
  #coop-rv .rv-l{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  #coop-rv .rv-n{font-size:18px;color:#f2fff4;font-variant-numeric:tabular-nums;min-width:3.2em;text-align:right}
  #coop-rv .rv-b{position:relative;height:14px;margin-top:6px;background:rgba(0,0,0,.7);border:1px solid rgba(120,230,140,.3);border-radius:3px;overflow:hidden}
  #coop-rv .rv-f{position:absolute;inset:0;transform-origin:0 50%;transform:scaleX(0);background:linear-gradient(#97f2ad,#3cae5e)}
  #coop-rv.fail{border-color:#ff6a54;color:#ffb8aa}#coop-rv.fail .rv-n{color:#ffd2c8}#coop-rv.fail .rv-f{background:linear-gradient(#ff8f78,#b8301f)}
  #coop-rv.done{border-color:#d8ffe0;box-shadow:0 0 0 1px rgba(0,0,0,.6),0 0 22px rgba(150,255,180,.75)}#coop-rv.done .rv-f{background:linear-gradient(#ffffff,#a6f7bb)}
  #coop-rv.out{opacity:0}
  html.coop-down:not(.watching) #crosshair{visibility:hidden}
  #coop-spec{position:fixed;left:50%;top:54px;transform:translateX(-50%);z-index:8300;padding:6px 46px 7px;white-space:nowrap;font:600 15px/1.45 var(--serif);color:#ece4d2;text-shadow:0 1px 3px #000;display:none;pointer-events:none;text-align:center;
    background:linear-gradient(90deg,transparent,rgba(201,164,92,.75) 22%,rgba(236,212,154,.9) 50%,rgba(201,164,92,.75) 78%,transparent) 0 0/100% 1px no-repeat,linear-gradient(90deg,transparent,rgba(201,164,92,.55) 22%,rgba(201,164,92,.55) 78%,transparent) 0 100%/100% 1px no-repeat,
      linear-gradient(90deg,transparent,rgba(13,11,8,.84) 20%,rgba(13,11,8,.84) 80%,transparent)}
  #coop-spec em{font-style:normal;font-size:13px;letter-spacing:.18em;color:#c9b58a;margin-right:12px}
  #coop-spec b{font-weight:700;font-size:17px;color:var(--pc,#ffe2a0)}
  #coop-spec small{display:block;font-size:12px;font-weight:500;color:#cfc4ac}
  #coop-spec small span{margin:0 7px}
  #coop-spec kbd{display:inline-block;padding:0 6px;margin-right:6px;border:1px solid rgba(201,164,92,.6);border-radius:3px;background:rgba(201,164,92,.12);font:inherit;font-size:11px;line-height:1.45;color:#ecd49a}
  #coop-took{position:fixed;right:18px;top:30%;z-index:8290;width:350px;box-sizing:border-box;padding:7px 12px 8px;background:rgba(14,11,8,.86);border:1px solid rgba(220,190,130,.34);border-radius:4px;
    font:500 13px 'Noto Sans JP',sans-serif;color:#ddd0b4;display:none;pointer-events:none}
  #coop-took .tk-h{display:flex;align-items:baseline;gap:8px;font-weight:700;color:#ffe2a0;margin-bottom:4px}
  #coop-took .tk-h span{flex:1}#coop-took .tk-h b{color:#ff9a86;font-variant-numeric:tabular-nums}
  #coop-took .tk-h small{font-size:11px;font-weight:600;color:#a99d88}#coop-took .tk-h small kbd{font:inherit;color:#ffd27a;margin-right:4px}
  #coop-took.shut{width:auto;background:rgba(14,11,8,.6)}#coop-took.shut .tk-h{margin:0;font-size:12px}
  html.m #coop-took{top:calc(var(--u,1px)*96);right:calc(env(safe-area-inset-right,0px) + var(--u,1px)*12);width:min(300px,38vw);padding:5px 9px;font-size:11px}
  html.m #coop-took .rl-t{font-size:11px;gap:5px;padding:1px 2px 3px}html.m #coop-took.shut{width:auto}
  html.m.watching #coop-took{right:auto;left:calc(env(safe-area-inset-left,0px) + var(--u,1px)*12);top:calc(var(--u,1px)*128);width:min(270px,32vw)}html.m.watching #coop-took.shut{width:auto}
  html.m #coop-took .tk-h{pointer-events:auto;touch-action:none;min-height:calc(var(--u,1px)*30);align-items:center}
  #coop-chat{position:fixed;right:14px;bottom:175px;z-index:790;width:330px;display:flex;flex-direction:column;align-items:flex-end;gap:2px;pointer-events:none;font:600 13px 'Noto Sans JP',sans-serif;color:#f2e6cc;text-shadow:0 1px 2px #000}
  #coop-chat div{padding:1px 6px;background:rgba(10,8,6,.5);border-radius:3px;transition:opacity .5s}
  #coop-chat div.sys{color:#c9bda6;font-size:12px}#coop-chat b{color:var(--pc,#ffd27a)}
  #coop-chat div.cost{color:#ffd9b8;font-size:13px;background:rgba(58,16,10,.72);border-left:3px solid #e0703c}html.m #coop-chat div.cost{font-size:15px}
  #coop-chatin{position:fixed;right:14px;bottom:145px;z-index:9100;width:330px;padding:6px 9px;background:#0c0a08;border:1px solid rgba(255,200,80,.6);border-radius:4px;color:#f2e6cc;font:600 13px 'Noto Sans JP',sans-serif;display:none;outline:none}
  #coop-chat.up{bottom:208px}
  #coop-quick{position:fixed;right:14px;bottom:179px;z-index:9100;display:none;flex-wrap:nowrap;justify-content:flex-end;gap:4px;pointer-events:none;font:600 12px 'Noto Sans JP',sans-serif}
  #coop-quick span{padding:2px 7px;background:rgba(12,10,8,.88);border:1px solid rgba(190,158,94,.45);border-radius:3px;color:#e8d6b0;white-space:nowrap}
  #coop-quick b{color:#ffd27a;margin-right:4px;font-weight:700}
  #coop-qbtn{position:fixed;z-index:9050;display:none;align-items:center;justify-content:center;width:calc(var(--u,1px)*40);height:calc(var(--u,1px)*40);
    right:calc(env(safe-area-inset-right,0px) + var(--pu,1px)*110);top:calc(var(--pu,1px)*26 - var(--u,1px)*20);color:#f4ead2;font-size:calc(var(--u,1px)*19);touch-action:none}
  html.m-play #coop-qbtn.on{display:flex}
  #coop-qbtn svg{height:calc(var(--u,1px)*19);width:auto;fill:none;stroke:currentColor;stroke-width:1.5;stroke-linecap:round;stroke-linejoin:round;overflow:visible;filter:drop-shadow(0 0 2px rgba(0,0,0,.6))}
  html.m-play.coop-qon #hud-tr{right:calc(var(--trR,0px) + var(--u,1px)*42)}
  #coop-qbtn.open{color:#ffe3a0}
  #coop-qmenu{position:fixed;z-index:9060;display:none;flex-direction:column;gap:5px;right:calc(env(safe-area-inset-right,0px) + var(--u,1px)*128);top:calc(var(--u,1px)*52)}
  #coop-qmenu.on{display:flex}
  #coop-qmenu button{min-width:calc(var(--u,1px)*120);min-height:calc(var(--u,1px)*38);padding:0 14px;font:700 calc(var(--u,1px)*15) 'Noto Sans JP',sans-serif;color:#efe2c4;text-align:left;
    background:linear-gradient(180deg,rgba(34,30,25,.95),rgba(15,13,10,.96));border:1px solid rgba(201,164,92,.55);border-radius:3px;box-shadow:0 4px 12px rgba(0,0,0,.6);touch-action:none}
  .coop-stats{margin:10px auto 0;border-collapse:collapse;font:600 12px 'Noto Sans JP',sans-serif;color:#e8d6b0}
  .coop-stats th{font-size:11px;color:#a99d88;font-weight:600;padding:2px 9px;border-bottom:1px solid rgba(220,190,130,.3)}
  .coop-stats td{padding:2px 9px;text-align:right}.coop-stats td:first-child{text-align:left;color:#ffd27a}
  `;
  const el = (tag, id) => { const e = document.createElement(tag); if (id) e.id = id; document.body.appendChild(e); return e; };
  const colOf = (id) => COLS[(K.cols[id] !== undefined ? K.cols[id] : id | 0) % COLS.length]; // (core.js K.cols)
  K.colOf = colOf;

  K.installTeam = function () {
    if (K._teamHook) { K._teamHook(); return; }
    const GM = G.game, P = G.player, I = G.input, FX = G.fx;
    const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    const marks = el('div', 'coop-marks'), rv = el('div', 'coop-rv'), spec = el('div', 'coop-spec'), took = el('div', 'coop-took'), log = el('div', 'coop-chat'), input = el('input', 'coop-chatin'), quick = el('div', 'coop-quick');
    G.mHoldUse = () => rv.style.display === 'block' && rvWho !== null; // (a teammate to get up: the phone's interact button shows, mobile.js)
    // (down with a lantern to burn, past the first moment of the fall: the phone's own button for it, mobile.js - core.js K.lantern)
    G.mLantern = () => (K.live && P.dead && P.revives > 0 && !K.chatting && performance.now() - (K._downAt || 0) >= 1200 ? P.revives : 0);
    // (their places in the HUD: the chat over the left column's foot, getting a friend up over the band - hudlay.js, ui.js)
    if (G.HudLay) G.HudLay.put(log, 'left-foot');
    rv.innerHTML = '<div class="rv-r"><span class="rv-l"></span><b class="rv-n"></b></div><div class="rv-b"><i class="rv-f"></i></div>';
    input.maxLength = 80; input.placeholder = 'Enter 送信・Esc 閉じる・数字 合図';
    // short calls: with the box open and nothing typed, a number key sends one at once
    const QUICK = ['了解', '待って', 'こっちへ', '助けて', 'ありがとう', '先に行く'];
    quick.innerHTML = QUICK.map((q, i) => `<span><b>${i + 1}</b>${q}</span>`).join('');
    const v = V();

    // ---------------- messages ----------------
    // (keep: a marked line (.cost), its seconds: the plain ones do not push it out, and its time runs only while the fight is in view - not
    // under a choice of boons, a menu, the dark between two areas)
    const inView = () => !['buff', 'modal', 'paused', 'title'].includes(GM.state) && !GM.transitioning && !GM._warming;
    K.feed = function (html, sys, id, keep) {
      const d = document.createElement('div'); d.className = (sys ? 'sys' : '') + (keep ? ' cost' : '');
      if (id !== undefined) d.style.setProperty('--pc', colOf(id));
      d.innerHTML = html; log.appendChild(d);
      while (log.children.length > 7) (log.querySelector('div:not(.cost)') || log.firstChild).remove();
      const off = () => { d.style.opacity = '0'; setTimeout(() => d.remove(), 600); };
      if (!keep) { setTimeout(off, 9000); return; }
      let left = keep; const iv = setInterval(() => { if (d.isConnected && inView()) left -= 0.5; if (left <= 0 || !d.isConnected) { clearInterval(iv); off(); } }, 500);
    };
    K.handlers.ch = function (m, from) {
      K.feed(`<b>${U.esc(m.n)}</b> ${U.esc(m.x)}`, false, m.i);
      G.sfx.ui('click');
      if (K.role === 'host') { K.relay(m, from); toPend(m, from); }
    };
    // (the chat reaches those waiting to come into the run too, and theirs reaches the room: core.js PEND_SAYS)
    const toPend = (m, from) => { if (K.role === 'host' && K.net) for (const id of K.pend.keys()) if (id !== from) K.net.send(id, m); };
    const closeChat = () => { K.chatting = false; input.style.display = 'none'; quick.style.display = 'none'; log.classList.remove('up'); input.value = ''; input.blur(); };
    // (your name: the room's, or the one kept for you before any room - core.js K.myName)
    const me = () => K.name || K.myName();
    const say = (x) => { const m = { t: 'ch', n: me(), i: K.id, x }; K.send(m); toPend(m); K.feed(`<b>${U.esc(me())}</b> ${U.esc(x)}`, false, K.id); };
    K.say = say;
    // the training moves its pages on with Enter and the wheel (tutorial.js): there those stay its own
    const tut = () => !!(G.Tutorial && G.Tutorial.active);
    // ---- a phone: the short calls behind one small button at the top (no keys to open the chat with) ----
    if (document.documentElement.classList.contains('m')) {
      const qb = el('div', 'coop-qbtn'), qm = el('div', 'coop-qmenu');
      qb.classList.add('m-avoid'); // (the room's row on the phone keeps clear of it: lobby_bar.js)
      // (a speech bubble in line, like the other buttons' signs: an emoji is drawn by the phone in its own colours)
      qb.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 4.6h16a1.2 1.2 0 0 1 1.2 1.2v9.4a1.2 1.2 0 0 1-1.2 1.2h-9.6l-4.6 3.8v-3.8H4a1.2 1.2 0 0 1-1.2-1.2V5.8A1.2 1.2 0 0 1 4 4.6z"/><path d="M7 9h10M7 12.2h6.6"/></svg>';
      qm.innerHTML = QUICK.map((q, i) => `<button data-q="${i}">${q}</button>`).join('');
      const shut = () => { qm.classList.remove('on'); qb.classList.remove('open'); };
      // (a press here is the button's own: the look and the move under it are not touched)
      for (const e of [qb, qm]) for (const t of ['pointerdown', 'touchstart', 'mousedown']) e.addEventListener(t, (ev) => ev.stopPropagation());
      qb.addEventListener('pointerup', (ev) => { ev.stopPropagation(); const op = !qm.classList.contains('on'); qm.classList.toggle('on', op); qb.classList.toggle('open', op); G.sfx.ui('click'); });
      qm.addEventListener('pointerup', (ev) => { ev.stopPropagation(); const b = ev.target.closest && ev.target.closest('[data-q]'); if (!b) return; say(QUICK[+b.dataset.q]); shut(); });
      // (shown while playing, never over a screen or a window; a tap anywhere else, or the game leaving play, folds the calls away)
      // (the coins at the top right step left of it while it is there)
      setInterval(() => { const ok = GM.state === 'playing' && !G.ui.el.screens.firstChild && !document.querySelector('#coop-lobby.conn-on, #coop-lobby .lb-modal.on'); qb.classList.toggle('on', ok); document.documentElement.classList.toggle('coop-qon', ok); if (!ok) shut(); }, 250);
      window.addEventListener('pointerdown', (ev) => { if (qm.classList.contains('on') && !qm.contains(ev.target) && ev.target !== qb) shut(); }, true);
    }
    window.addEventListener('keydown', (e) => {
      if (K.chatting) {
        e.stopImmediatePropagation();
        if (e.isComposing) return; // (Enter that settles a Japanese conversion is not "send")
        if (e.code === 'Tab') e.preventDefault(); // (the line keeps the keys: gone from it, what is typed next would move you and press things)
        if (document.activeElement !== input) input.focus();
        const qn = /^Digit[1-9]$/.test(e.code) && !input.value ? +e.code.slice(5) : 0;
        if (qn && qn <= QUICK.length) { e.preventDefault(); say(QUICK[qn - 1]); closeChat(); return; }
        if (e.code === 'Enter' || e.code === 'NumpadEnter') {
          e.preventDefault();
          const x = input.value.trim();
          if (x) say(x);
          closeChat();
        } else if (e.code === 'Escape') closeChat();
        return;
      }
      if (e.repeat || GM.state !== 'playing' || tut()) return;
      if (e.code === 'Enter' || e.code === 'NumpadEnter') { e.preventDefault(); e.stopImmediatePropagation(); K.clearKeys(); K.chatting = true; input.style.display = 'block'; quick.style.display = 'flex'; log.classList.add('up'); input.focus(); }
    }, true);
    for (const t of ['keyup', 'keypress']) window.addEventListener(t, (e) => { if (K.chatting) e.stopImmediatePropagation(); }, true);

    // ---------------- ping: a key of its own in the key settings (H and the wheel click by default) ----------------
    // Points at what the crosshair is on: a foe (the mark follows it), an item, a chest, a body, a teammate, or a spot on the ground. Pressed twice quickly: danger.
    I.DEFAULT_BIND.ping = ['KeyH', 'MouseMiddle']; G.BIND.ping = ['KeyH', 'MouseMiddle'];
    if (!I.BIND_LIST.some((b) => b[0] === 'ping')) I.BIND_LIST.push(['ping', '📍 ピン']);
    I.applyBinds();
    const pings = [];
    let pingT = -9;
    const THINGS = { chest: ['📦', '宝箱'], npc: ['❓', '人影'], shrine: ['⛩️', '祭壇'], anvil: ['⚒️', '金床'], cauldron: ['⚗️', '練成の釜'], celldoor: ['🚪', '扉'] };
    function pingAim() {
      // (a phone: at what was tapped - mobile.js pingAt)
      const c = G.camera, d = G.mPingDir ? G.mPingDir.clone() : V(0, 0, -1).applyQuaternion(c.quaternion), o = c.position.clone();
      const hit = G.world.raycast(o, d, 90), t = hit ? hit.t : 40;
      const eh = G.enemies.raycast(o, d, t, 0.45, new Set());
      // (f: the foe itself, which your own mark follows; id: its number, which the others' marks follow)
      if (eh) return { k: 'foe', ic: '⚔', lb: eh.e.def.name, id: eh.e._nid, f: eh.e, p: eh.e.centerPos() };
      // the nearest thing to the line of sight, not behind a wall
      let best = null, bs = 1e9;
      const look = (pos, ic, lb, k) => {
        const to = pos.clone().sub(o), along = to.dot(d); if (along < 0.5 || along > t + 1.5) return;
        const perp = Math.sqrt(Math.max(0, to.lengthSq() - along * along)), lim = Math.max(0.9, along * 0.04);
        if (perp < lim && perp / lim < bs) { bs = perp / lim; best = { k, ic, lb, p: pos.clone() }; }
      };
      const IV = G.Inv;
      for (const g of IV.ground) { const df = IV.def(g.it); if (df) look(g.pos, df.icon, df.name, 'item'); }
      // (one of an encounter's people, near enough for their name to be read: called by it, to say who goes to whom)
      const who = (it) => K.live && G.Areas.isFolk(it) && P.pos.distanceTo(it.pos) < 5;
      for (const it of G.world.interactables) { const T = who(it) ? [it.ev.icon, it.ev.npc] : THINGS[it.type]; if (T && it.pos && !(it.type === 'npc' && it.used) && !(it.type === 'chest' && it.opened && !(it.cont && it.cont.items.length))) look(it.pos, T[0], T[1], 'item'); }
      for (const ex of G.world.exits || []) if (ex.open) look(V(ex.x, 2, ex.z), '🚪', '門', 'item');
      // (a ware on a stand, by its name. In the merchant's hall the shelves are each one's own: said as this one's, with what it costs them)
      if (GM.shop) for (const o of GM.shop.offers) {
        if (o.sold || !o.pos || !o.obj) continue;
        const was = best; look(o.pos.clone().setY(o.pos.y + 0.4), o.obj.icon, o.obj.name, 'item');
        if (best !== was && !GM.shop.mini) { const c = GM.priceLabel(o); best.sh = 1; best.lb += '　' + (/^\d/.test(c) ? c + '🪙' : c); }
      }
      for (const rp of K.players.values()) if (rp.id !== K.id) look(rp.pos.clone().setY(rp.pos.y + 1), '👤', rp.name, 'item');
      return best || { k: 'spot', ic: '📍', lb: '', p: o.addScaledVector(d, t - 0.1) };
    }
    function ping() {
      const now = performance.now(), quick = now - pingT < 420; pingT = now;
      const a = pingAim();
      const m = { t: 'mk', i: K.id, n: me(), p: K.vec(a.p), k: quick ? 'danger' : a.k, ic: quick ? '⚠' : a.ic, lb: quick ? '危険！' : a.lb, id: a.id, sh: quick ? undefined : a.sh };
      if (quick) for (const q of pings.filter((x) => x.who === K.id && performance.now() - x.at < 600)) { q.e.remove(); pings.splice(pings.indexOf(q), 1); }
      K.send(m); putPing(m, a.f);
    }
    function putPing(m, foe) {
      const pos = K.v3(m.p); if (!pos) return;
      const col = parseInt(colOf(m.i).slice(1), 16);
      FX.ring(pos.clone(), m.k === 'danger' ? 2.2 : 1.2, col, 0.7); FX.beam(pos.clone(), pos.clone().setY(pos.y + 7), col, 0.05, 1.2);
      // heard by everyone wherever they stand
      G.sfx.ui(m.k === 'danger' ? 'deny' : 'select'); if (G.sfx.chime) G.sfx.chime(G.camera.position.clone());
      const own = m.sh && m.lb ? 'の棚：' : ''; // (off a shelf of its own hall: another ware stands there on this screen)
      const e = document.createElement('div'); e.className = 'cm'; e.style.setProperty('--pc', colOf(m.i));
      e.innerHTML = `<i>${U.esc(m.ic)}</i><b>${U.esc(m.lb ? (own && m.i !== K.id ? m.n + own : '') + m.lb : m.n)}</b><span></span>`;
      marks.appendChild(e);
      pings.push({ pos, t: m.k === 'foe' ? 10 : 7, e, id: m.id, f: foe || null, who: m.i, at: performance.now() });
      if (m.lb) K.feed(`📍 <b>${U.esc(m.n)}</b>${own || ' '}${U.esc(m.lb)}`, true, m.i);
    }
    K.handlers.mk = function (m, from) { putPing(m); if (K.role === 'host') K.relay(m, from); };
    // a thing you carry, shown to the others from the inventory's menu (invui.js UIV.onShow): the ping's mark over where you stand, with
    // the thing's icon and name (alone it is marked as any ping is)
    K.showItem = function (it) {
      const d = G.Inv.def(it); if (!d) return;
      const ic = typeof d.icon === 'string' && d.icon && !d.icon.includes('<') ? d.icon : '📦';
      const m = { t: 'mk', i: K.id, n: me(), p: K.vec(P.pos.clone().setY(P.pos.y + 2.8)), k: 'item', ic, lb: d.name + ((it.n || 1) > 1 ? ' ×' + it.n : '') };
      K.send(m); putPing(m);
    };
    if (G.InvUI) G.InvUI.onShow = K.showItem;
    // (lift: the mark stands that many pixels above the point instead of on it - over a foe's name and bar)
    const place = (e, pos, keepOnScreen, lift) => {
      v.copy(pos).project(G.camera);
      const W = window.innerWidth, H = window.innerHeight, behind = v.z > 1;
      let x = (v.x * 0.5 + 0.5) * W, y = (-v.y * 0.5 + 0.5) * H;
      if (behind) { x = W - x; y = H - 50; }
      // (kept clear of the HUD's columns and its band: ui.js UI.markClamp)
      let off = behind;
      if (G.ui.markClamp) { const c = G.ui.markClamp(x, y, 38, 24, e); x = c[0]; y = c[1]; off = off || c[2]; }
      else { off = off || x < 40 || x > W - 40 || y < 50 || y > H - 60; x = U.clamp(x, 40, W - 40); y = U.clamp(y, 50, H - 60); }
      e.style.transform = lift && !off ? `translate(calc(${Math.round(x)}px - 50%), calc(${Math.round(y - lift)}px - 100%))` : `translate(calc(${Math.round(x)}px - 50%), calc(${Math.round(y)}px - 50%))`;
      e.style.display = !keepOnScreen && !off ? 'none' : '';
      return off;
    };

    // ---------------- teammates on the screen; getting one back up ----------------
    const REVIVE_OF = (c) => (c === 'priest' ? 3 : 5); // seconds of holding the key
    const TEND_EYE = { back: 0.22, up: 0.52 }; // (the eye over the chest of one being got up: how far back towards where you kneel, how high)
    let rvT = 0, rvWho = null, rvHeld = false, rvBeat = 0, rvGo = false;
    // The bar both of the two see, the same: under the crosshair, what goes on, how far (the number too). Only what changed is written.
    // Let go on the way it goes red for a moment, done it fills and lights up - then it goes (rvEnd: the seconds of that left)
    const rvL = rv.querySelector('.rv-l'), rvN = rv.querySelector('.rv-n'), rvF = rv.querySelector('.rv-f');
    let rvEnd = 0;
    const rvSet = (txt, k, num, cls) => {
      if (rv.style.display !== 'block') rv.style.display = 'block';
      if (rv._t !== txt) { rv._t = txt; if (G.NUI && G.NUI.hud && G.NUI.hud.el) G.NUI.hud.keyed(rvL, txt); else rvL.textContent = txt; }
      const n = num ? Math.floor(k * 100) + '%' : ''; if (rv._n !== n) { rv._n = n; rvN.textContent = n; }
      const sx = Math.max(0, Math.min(1, k)).toFixed(3); if (rv._k !== sx) { rv._k = sx; rvF.style.transform = `scaleX(${sx})`; }
      cls = cls || ''; if (rv._c !== cls) { rv._c = cls; rv.className = cls; }
    };
    // The colour of the world to the one down (post.js Post.set.sat): it drains when you fall - a little, the teammate watched still easy
    // to follow - comes back as a teammate gets you up, falls again if they let go, and is all there the moment you stand
    const SAT_DOWN = 0.35; let satNow = 1;
    const satPut = (v) => {
      satNow = v; const PO = G.Post;
      if (PO && PO.set && PO.set.sat !== v) PO.set.sat = v;
      // (the lowest quality has no after-pass: there the page greys the canvas itself, only while down)
      const cv = G.renderer && G.renderer.domElement, f = (PO && PO.active) || v > 0.995 ? '' : `saturate(${v.toFixed(2)})`;
      if (cv && cv._sat !== f) { cv._sat = f; cv.style.filter = f; }
    };
    // (k: how far a teammate has got you up, 0..1; below 0: standing)
    const satTick = (dt, k) => {
      if (k < 0) { if (satNow !== 1) satPut(1); return; }
      const to = SAT_DOWN + (0.92 - SAT_DOWN) * k;
      satPut(to >= satNow ? to : satNow + (to - satNow) * Math.min(1, dt * 3));
    };
    const rvHide = () => { if (rv.style.display !== 'none') rv.style.display = 'none'; rvEnd = 0; };
    const rvFlash = (txt, k, done) => { rvSet(txt, k, true, done ? 'done' : 'fail'); rvEnd = done ? 0.9 : 0.75; };
    // (an end shown: counted down; it fades over its last moment)
    const rvFlashing = (dt) => { if (rvEnd <= 0) return false; rvEnd -= dt; if (rvEnd <= 0) { rvHide(); return false; } if (rvEnd < 0.3 && rv._c.indexOf('out') < 0) { rv._c += ' out'; rv.className = rv._c; } return true; };
    // (let go on the way: the one on the ground is told at once, not left to find it out from the silence)
    const rvStop = (id, name) => {
      rvGo = false; G.sfx.holdToneEnd(false);
      rvFlash(`${name} の蘇生を中断`, +rv._k || 0, false); // (where the bar stood: the hands may have been taken already, rvT 0)
      if (id !== null && id !== undefined) K.send({ t: 'rvp', to: id, n: K.name, i: K.id, k: 0, x: 1 });
    };
    let helped = null; // (a teammate is getting you up: { i who, n its name, k how far, t when last heard })
    // reviving takes the hands like a reload or a bandage (player.js stopActions): starting it puts those down, and starting one of them
    // puts the revive down (the key has to be let go and held again)
    P.handsHooks = P.handsHooks || {};
    P.handsHooks.revive = { active: () => rvT > 0, stop: () => { rvT = 0; rvHeld = true; P.handsLow = false; tendOff(); }, word: '蘇生を中断' };
    // the motion of it (itemanim.js IA.tend): kneeling at them, hands on their chest pressing at each beat, then pulling them up. Set
    // again each frame while it goes on; let go of, it lapses (the hands go down, the gun comes back)
    const tend = { k: 0, beat: 0, n: 0, at: null, eye: null };
    // (and the eye taken down to where the others see you kneel - beside their chest, body.js K.kneelSpot - looking at the middle of
    // it, the hands on it there: player.js, as far as the body is bent over)
    const tendAim = (rp) => {
      const L = K.layOf && K.layOf(rp), S = L && K.kneelSpot(L, P.pos);
      if (!S) { tend.at = tend.eye = null; return; }
      const d = Math.hypot(L.st.x - S.x, L.st.z - S.z) || 1, k = TEND_EYE.back / d;
      tend.at = (tend.at || L.top.clone()).copy(L.top);
      tend.eye = (tend.eye || L.top.clone()).set(L.top.x + (S.x - L.top.x) * k, L.top.y + TEND_EYE.up, L.top.z + (S.z - L.top.z) * k);
    };
    const tendOff = () => { const IA = G.ItemAnim; if (IA && IA.tend === tend) IA.tend = null; };
    // (the others see you kneeling at them: core.js sendSelf, body.js)
    K.reviving = () => rvT > 0;
    // (while the key is held on them the move keys push nothing - player.js holdsStill - so walking does not take you out of reach and
    // put it down; let go of the key, you move as before)
    P.holdsStill = () => rvT > 0 && I.down('interact') && !P.dead;
    const specOrder = () => [...K.players.values()].filter((p) => p.id !== K.id && !p.dead && (!K.boutOn() || K.boutIn(p.id)));
    let specI = 0, specId = -1; // (how many further on; the one watched)
    window.addEventListener('mousedown', (e) => { if (e.button === 0 && K.live && P.dead && !K.screenUp()) specI++; }); // (a click on a screen is the screen's; the wheel's and the side buttons' are the ping's and other keys')
    // (a phone: the view's finger brings no mouse events - mobile.js prevents them - so a short tap on the view itself, #m-look, switches;
    // the buttons and tiles over it do not)
    let specTap = null;
    window.addEventListener('touchstart', (e) => { const t = e.changedTouches[0]; specTap = K.live && P.dead && t && e.target && e.target.id === 'm-look' ? { id: t.identifier, x: t.clientX, y: t.clientY, t: performance.now() } : null; }, { passive: true });
    window.addEventListener('touchend', (e) => {
      if (!specTap) return;
      const t = [...e.changedTouches].find((q) => q.identifier === specTap.id); if (!t) return;
      if (K.live && P.dead && performance.now() - specTap.t < 300 && Math.hypot(t.clientX - specTap.x, t.clientY - specTap.y) < 14) specI++;
      specTap = null;
    }, { passive: true });
    // the last blows before the fall, beside the view while down: whose, what, how much and what was left (runlog.js RL.took). Folded away and
    // brought back with the reload key (core.js reads it), a phone by a tap on its head; the choice is kept
    const isM = () => document.documentElement.classList.contains('m');
    // (with a screen up it is out of the way, and the key is the screen's: a boon's cards stood under it and R rolled them again as well)
    K.tookFlip = function () { if (K.screenUp()) return; const S = G.save.data.settings; S.downLog = S.downLog === false; G.save.write(); G.sfx.ui('click'); };
    took.addEventListener('touchstart', (e) => { if (e.cancelable) e.preventDefault(); e.stopPropagation(); if (P.dead) K.tookFlip(); }, { passive: false });
    // (the cards of what came in stand at the same side of the view: out of sight while this is up, css/nui_hud.css)
    const tookOn = (on) => { const v = on ? 'block' : 'none'; if (took.style.display !== v) { took.style.display = v; document.documentElement.classList.toggle('co-took', on); } };
    function tookShow() {
      const T = K.screenUp() ? null : G.RunLog.took(); if (!T) { tookOn(false); return; }
      const open = G.save.data.settings.downLog !== false, key = isM() ? '' : `<kbd>${G.K('reload')}</kbd>`;
      const h = `<div class="tk-h"><span>直前に受けた攻撃</span>${open ? `<b>-${U.fmt(T.sum)}</b>` : ''}<small>${key}${open ? '隠す' : '表示'}</small></div>${open ? T.html : ''}`;
      if (took._h !== h) { took._h = h; took.classList.toggle('shut', !open); G.ui.put(took, h); }
      tookOn(true);
    }
    K.specCam = function () {
      tookShow();
      // (with a lantern left you wait too, watching, and the line says the key that burns it: core.js K.lantern)
      // (a phone has a button of its own for it)
      const list = specOrder(), bout = K.boutOn(), lan = P.revives > 0 && !bout, burn = lan && !isM() ? `<span class="lan"><kbd>${G.K('interact')}</kbd>魂の灯火で復活（残り ${P.revives}灯）</span>` : '';
      let h;
      if (!list.length) {
        K.Watch.at(null);
        // (nobody to watch: the view goes back to where you fell - it was left over the teammate watched last)
        G.camera.position.x = P.pos.x; G.camera.position.z = P.pos.z;
        // (everyone down: a lantern burns by itself after a moment, host.js checkWipe - yours by the key before that, or a teammate's)
        const theirs = [...K.players.values()].some((p) => p.id !== K.id && p.rev > 0);
        // (none left anywhere, and one who was up is cut off: whom everyone waits for, and the hold that gives it up - back.js)
        const wait = bout || lan || theirs ? '' : K.downWaitHTML();
        if (bout || (!lan && !theirs && !wait)) { if (spec.style.display !== 'none') spec.style.display = 'none'; return; }
        h = wait || `全員が戦闘不能<small>${burn ? burn + '<br>' : ''}${lan ? 'まもなく灯火の多い人の灯火で自動復活' : 'まもなく仲間の魂の灯火で復活'}</small>`;
      } else {
        const at = Math.max(0, list.findIndex((p) => p.id === specId)), rp = list[(at + specI) % list.length];
        K.Watch.at(rp); K.Watch.cam(rp); // (your own HUD with what they have in it, and the view from behind them: watch.js)
        if (specId !== rp.id) { specId = rp.id; spec.style.setProperty('--pc', K.colOf(rp.id)); }
        const flip = list.length > 1 ? `<span><kbd>${isM() ? 'タップ' : 'クリック'}</kbd>切り替え</span>` : '', sm = [burn, bout ? '' : '<span>仲間の蘇生か次のエリアで復帰</span>', flip].join('');
        h = `<em>観戦中</em><b>${U.esc(rp.name)}</b>${sm ? `<small>${sm}</small>` : ''}`;
      }
      specI = 0;
      if (spec._h !== h) { spec._h = h; G.ui.put(spec, h); }
      if (!list.length) K.downWaitBar(spec);
      { const v = K.screenUp() ? 'none' : 'block'; if (spec.style.display !== v) spec.style.display = v; } // (it lay over a boon screen's heading)
    };
    const pu = P.update;
    let downCls = false;
    P.update = function (dt) {
      if (!K.chatting && GM.state === 'playing' && G.BIND.ping.some((k) => I.pressed[k] && !(k === 'MouseMiddle' && tut()))) ping();
      // the pile driver's landing is seen by the others like a skill
      const big = this.pileState || this.pileLandT > 0;
      if (big) K.own++;
      let r; try { r = pu.call(this, dt); } finally { if (big) K.own--; }
      if (this.dead && K.live) K.specCam(); else { K.Watch.at(null); if (spec.style.display !== 'none') spec.style.display = 'none'; tookOn(false); }
      // (down with nobody to watch: no crosshair)
      const dn = !!(this.dead && K.live); if (downCls !== dn) { downCls = dn; document.documentElement.classList.toggle('coop-down', dn); }
      pingTick(dt);
      return r;
    };
    // the marks of the pings, on the game's clock (alone too)
    function pingTick(dt) {
      for (let i = pings.length - 1; i >= 0; i--) {
        const q = pings[i]; q.t -= dt;
        // a foe that was pointed at carries its mark along, until it falls
        // (its mark over the foe's own name and bar: enemies.js puts those at barPos, or 0.35 m over its head)
        let lift = 0;
        if (q.f || q.id !== undefined) {
          const L = G.enemies.list, f = q.f && L.includes(q.f) ? q.f : q.id !== undefined ? L.find((x) => x._nid === q.id) : null;
          if (f && f.alive) { if (f.barPos) q.pos.copy(f.barPos()); else q.pos.set(f.pos.x, f.pos.y + (f.height || 1.6) + 0.35, f.pos.z); lift = (f.bar && f.bar.el.offsetHeight || 0) + 4; } else q.t = 0;
        }
        place(q.e, q.pos, true, lift);
        q.e.children[2].textContent = Math.round(q.pos.distanceTo(P.pos)) + 'm';
        if (q.t <= 0) { q.e.remove(); pings.splice(i, 1); }
      }
    }

    // ---------------- a teammate down: where it lies is seen from afar ----------------
    const CROSS = '<svg viewBox="0 0 10 10"><path d="M3.9 1h2.2v2.9H9v2.2H6.1V9H3.9V6.1H1V3.9h2.9z"/></svg>';
    // (pictures made here are this page's own: not sent on to the others as one's own effects, fxsync.js)
    const quietFx = (fn) => { K._vxDepth = (K._vxDepth || 0) + 1; try { return fn(); } catch (e) { console.error(e); } finally { K._vxDepth--; } };
    // (the figure of one who is down is seen through walls, its edge lit red: body.js xrayLook)
    // (a mark whose teammate is no longer on the list - however it went - is taken down, once a second)
    let sweepT = 0;
    function sweepMarks(dt) {
      if ((sweepT -= dt) > 0) return; sweepT = 1;
      const mine = new Set(); for (const rp of K.players.values()) if (rp.mk) mine.add(rp.mk);
      for (const q of pings) mine.add(q.e); // (the pings share the class: theirs stay)
      for (const e of [...marks.querySelectorAll(':scope > .cm')]) if (!mine.has(e)) e.remove();
    }
    function team(dt) {
      sweepMarks(dt);
      // (in a bout nobody is marked, told of or got up here: versus.js shows who fights; nor under the screens of a run won - a mark lay over the scores)
      if (K.boutOn() || GM.won) {
        for (const rp of K.players.values()) { if (rp.mk) rp.mk.style.display = 'none'; rp._wd = rp.dead; }
        if (rvT > 0 || rvGo) { rvT = 0; rvGo = false; rvWho = null; P.handsLow = false; tendOff(); G.sfx.holdToneEnd(false); }
        helped = null; rvHide(); satTick(dt, -1);
        return;
      }
      for (const rp of K.players.values()) {
        if (rp.id === K.id) continue;
        // (one standing elsewhere - in the hall while you are in the run, or the other way round - has no mark here)
        if (K.samePlace && !K.samePlace(rp)) { if (rp.mk) rp.mk.style.display = 'none'; continue; }
        if (!rp.mk) { rp.mk = document.createElement('div'); rp.mk.className = 'cm'; rp.mk.style.setProperty('--pc', colOf(rp.id)); rp.mk.innerHTML = '<i></i><b></b><span></span>'; rp.mk.children[1].textContent = rp.name; marks.appendChild(rp.mk); }
        const d = rp.pos.distanceTo(P.pos), m = rp.mk;
        // (down: a red cross in a ring that keeps sending out a pulse, on the edge of the screen when out of sight; changed only as the state does)
        if (m._dn !== rp.dead) { m._dn = rp.dead; m.classList.toggle('down', rp.dead); if (rp.dead) m.children[0].innerHTML = CROSS; else m.children[0].textContent = '▼'; }
        m.children[2].textContent = (rp.dead ? '戦闘不能 ' : '') + Math.round(d) + 'm';
        const near = d < 16 && !rp.dead;
        place(m, v.clone().copy(rp.pos).setY(rp.pos.y + (rp.dead ? 0.7 : 2.6)), !near);
        // (one standing where you stand: no mark pinned to the edge of the screen)
        if (d < 1.2 && !rp.dead) m.style.display = 'none';
        // (a teammate's fall and return are announced once)
        if (rp._wd !== rp.dead) {
          if (rp._wd !== undefined) {
            // (what brought them down, as their own death screen says it - combat.js G.game.lastCause; unknown: only the fall)
            K.feed(`${U.esc(rp.name)} ${!rp.dead ? 'が復活した' : !rp.dc ? 'が戦闘不能' : rp.dc === '奈落' ? 'が奈落に落ちた' : `が${U.esc(rp.dc)}で戦闘不能`}`, true);
            // (the fall heard - its own sound, not the others' - and a ring of red dust thrown out where it fell)
            if (rp.dead) { K.notice('down'); quietFx(() => FX.ring(rp.pos, 2.6, 0xff4a36, 0.7)); }
          }
          rp._wd = rp.dead;
        }
      }
      // a teammate down beside you: hold interact
      let near = null, nd = 2.8;
      if (!P.dead && (GM.state === 'playing')) for (const rp of K.players.values()) if (rp.id !== K.id && rp.dead && (!K.samePlace || K.samePlace(rp))) { const d = rp.pos.distanceTo(P.pos); if (d >= 2.8) continue; if (rvGo && rp.id === rvWho) { near = rp; break; } if (d < nd) { nd = d; near = rp; } } // (two down here: the nearer, as the others see it - body.js kneel - and the one being got up stays the one)
      if (near) {
        if (rvWho !== near.id) { if (rvGo) { const o = K.players.get(rvWho); rvStop(rvWho, o ? o.name : ''); } rvWho = near.id; rvT = 0; }
        if (!I.down('interact')) rvHeld = false;
        const rvOn = I.down('interact') && !rvHeld && !P.handsBlocked();
        if (rvOn && rvT <= 0) { P.beginHands('revive'); rvBeat = 0; }
        if (rvGo && !rvOn) rvStop(near.id, near.name);
        rvGo = rvOn;
        rvT = rvOn ? rvT + dt : 0;
        // (the weapon let down - P.handsLow, itemanim.js - both hands at them, pressing on each beat of a heartbeat that grows; the others
        // see this player kneeling at them, body.js; the one on the ground hears it and sees how far it is, rvp)
        P.handsLow = rvOn;
        if (rvOn) {
          const half = rvBeat > 0.3; rvBeat -= dt;
          if (rvBeat <= 0) {
            rvBeat = 0.6; const bk = Math.min(1, rvT / REVIVE_OF(P.cls));
            try { G.sfx.heartbeat(0.45 + 0.55 * bk); } catch (e) { /* no sound now */ }
            K.send({ t: 'rvp', to: near.id, n: K.name, i: K.id, k: +bk.toFixed(2), h: 1 });
          } else if (half && rvBeat <= 0.3) K.send({ t: 'rvp', to: near.id, n: K.name, i: K.id, k: +Math.min(1, rvT / REVIVE_OF(P.cls)).toFixed(2) }); // (how far, between two beats: the other's bar keeps pace)
          if (G.ItemAnim) { tend.k = Math.min(1, rvT / REVIVE_OF(P.cls)); tend.beat = 0.6 - rvBeat; tend.n = 3; tendAim(near); G.ItemAnim.tend = tend; }
        } else tendOff();
        // (and a high clear tone the whole time, climbing as it goes: audio.js holdTone - the one on the ground hears it too)
        if (rvOn) { rvEnd = 0; rvSet(`${near.name} を蘇生中`, Math.min(1, rvT / REVIVE_OF(P.cls)), true); G.sfx.holdTone(Math.min(1, rvT / REVIVE_OF(P.cls))); }
        else if (!rvFlashing(dt)) rvSet(`${G.K('interact')} 長押しで ${near.name} を蘇生`, 0, false);
        if (rvT >= REVIVE_OF(P.cls)) { rvT = 0; rvGo = false; rvHeld = true; P.handsLow = false; tendOff(); G.sfx.heal(); G.sfx.holdToneEnd(true); rvFlash(`${near.name} を蘇生した`, 1, true); if (K.role !== 'host' || revOk(K.id, near.id)) { K.send({ t: 'rv', to: near.id, n: K.name, i: K.id }); if (K.onGaveRevive) K.onGaveRevive(near.id); } K.feed(`${U.esc(near.name)} を蘇生した`, true); }
      } else if (P.dead && helped && performance.now() - helped.t < 1500) {
        // (down, a teammate at it: the same bar, filling as theirs does - their word comes at each beat, and between two it is carried on
        // at the pace of holding, no further than one beat on)
        P.handsLow = false; rvT = 0; rvWho = null; rvGo = false; tendOff();
        const k = Math.min(1, helped.k + Math.min(0.7, (performance.now() - helped.t) / 1000) / REVIVE_OF(helped.c));
        helped.now = k; rvEnd = 0;
        rvSet(`${helped.n} が蘇生中`, k, true); G.sfx.holdTone(k);
      } else {
        P.handsLow = false; tendOff();
        // (left on the way - walked off: as let go; their word stopped coming: the same. The one on the ground up already - another teammate at
        // them was done first - is nothing broken off)
        if (rvGo) { const o = K.players.get(rvWho); if (o && !o.dead && !P.dead) { rvGo = false; G.sfx.holdToneEnd(false); rvHide(); } else rvStop(rvWho, o ? o.name : ''); }
        if (helped) { if (P.dead) rvFlash(`${helped.n} が蘇生を中断`, helped.now || helped.k, false); helped = null; G.sfx.holdToneEnd(false); }
        rvT = 0; rvWho = null;
        if (!rvFlashing(dt)) rvHide();
      }
      satTick(dt, P.dead && K.live ? (helped ? helped.now || 0 : 0) : -1);
    }
    // (a line for one player goes to that one alone: the host sends it on; another guest who hears it lets it be)
    // (the host's word on it, a guest's or its own: the one at it standing, the one on the ground down, the two near - 2.8 m on the
    // screen it is done on, 4 m here for the lag between)
    const REACH = 4;
    const posOf = (id) => { if (id === K.id) return P.pos; const rp = K.players.get(id); return rp ? rp.to || rp.pos : null; };
    const downOf = (id) => (id === K.id ? !!P.dead : !!(K.players.get(id) || {}).dead);
    const revOk = (by, to, far) => { if (by === to || downOf(by) || !downOf(to)) return false; const a = posOf(by), b = posOf(to); return !!(a && b) && a.distanceTo(b) <= (far ? 28 : REACH); };
    // (奇跡: one down near it is up, with the share of health it gives - js/coop/priestsync.js)
    K.raise = function (rp, f) { if (K.role === 'host' && !revOk(K.id, rp.id, true)) return; K.send({ t: 'rv', to: rp.id, n: K.name, i: K.id, f }); if (K.onGaveRevive) K.onGaveRevive(rp.id); K.feed(`${U.esc(rp.name)} を蘇生した`, true); };
    // The one it is for is the one who acts on these. The host sends them on to everyone (3 or more: the others hear it too, from where
    // the one down lies - its heart coming back at each press, the breath it draws as it is up; nothing for them on the screen)
    const rvHeard = (m, up) => {
      const rp = K.players.get(m.to); if (!rp || !rp.dead || (K.samePlace && !K.samePlace(rp))) return;
      const at = rp.pos.clone(); at.y += 0.3;
      if (at.distanceTo(G.camera.position) > 40) return;
      try { if (up) G.sfx.heal(at); else if (m.h) G.sfx.heartbeat(0.4 + 0.6 * Math.max(0, Math.min(1, +m.k || 0)), at); } catch (e) { /* no sound now */ }
    };
    K.handlers.rv = function (m, from) {
      if (!K.live || K.boutOn()) return; // (a run over - one on its result screen, or back in the hall - is not got up, nor one down in a bout)
      if (K.role === 'host') { if (!revOk(from, m.to, m.f === 0.5)) return; K.relay(m, from); if (m.to !== 0) { rvHeard(m, true); return; } }
      else if (m.to !== undefined && m.to !== K.id) { rvHeard(m, true); return; }
      if (P.dead) { helped = null; K.rise(P.pos, P.stats.maxHp * (m.f === 0.5 ? 0.5 : 0.4), false); if (m.f === 0.5 && G.Priest) G.Priest.risen(); K.msg(`${m.n} に蘇生された`); G.sfx.holdToneEnd(true); rvFlash(`${K.cleanName ? K.cleanName(m.n) : m.n} に蘇生された`, 1, true); }
    };
    // a teammate's hands on you, a beat at a time: how far it is, and the heart coming back
    K.handlers.rvp = function (m, from) {
      if (!K.live) return; // (a run over - one on its result screen, or back in the hall - is not got up)
      if (K.role === 'host') { if (downOf(from) || !downOf(m.to)) return; K.relay(m, from); if (m.to !== 0) { rvHeard(m); return; } }
      else if (m.to !== undefined && m.to !== K.id) { rvHeard(m); return; }
      if (!P.dead) return;
      // (let go on the way: red for a moment)
      // (two teammates at you: the one further on is shown, and only its own letting go ends that)
      const by = K.role === 'host' ? from : m.i, now = performance.now();
      if (m.x) { if (helped && helped.i === by) { rvFlash(`${helped.n} が蘇生を中断`, helped.now || helped.k, false); helped = null; G.sfx.holdToneEnd(false); } return; }
      const k = Math.max(0, Math.min(1, +m.k || 0));
      if (helped && helped.i !== by && now - helped.t < 1500 && helped.k >= k) return;
      helped = { i: by, n: K.cleanName ? K.cleanName(m.n) : String(m.n || ''), k, t: now, c: (K.players.get(by) || {}).cls };
      if (m.h) try { G.sfx.heartbeat(0.4 + 0.6 * helped.k); } catch (e) { /* no sound now */ }
    };

    // ---------------- the team's numbers ----------------
    const myStats = () => { const r = GM.run || {}, O = GM.objective; return { k: r.kills || 0, d: Math.round(r.dmgDealt || 0), t: Math.round(r.dmgTaken || 0), c: r.coinsTotal || 0, tr: O && O.kind === 'trial' ? O.score : undefined }; };
    K.handlers.ts = function (m, from) { const rp = K.players.get(m.i); if (rp) rp.stats = m.s; if (K.role === 'host') K.relay(m, from); };
    K.statsHTML = function () {
      const n0 = { k: 0, d: 0, t: 0, c: 0 }, num = (v) => (+v || 0).toLocaleString();
      const row = (n, s, gone) => `<tr${gone ? ' style="opacity:.6"' : ''}><td>${U.esc(n)}${gone ? ' <small>離脱</small>' : ''}</td><td>${+s.k || 0}</td><td>${num(s.d)}</td><td>${num(s.t)}</td><td>${num(s.c)}</td></tr>`;
      let h = `<table class="coop-stats"><tr><th></th><th>撃破</th><th>与ダメージ</th><th>被ダメージ</th><th>獲得コイン</th></tr>` + row(K.name, myStats());
      for (const rp of K.players.values()) if (rp.id !== K.id) h += row(rp.name, rp.stats || n0);
      // (those who left the run on the way: their numbers as last heard - the host gone included; one back in under its name has its own line)
      for (const o of (GM.run && GM.run._gone) || []) if (![...K.players.values()].some((rp) => rp.name === o.n)) h += row(o.n, o.s || n0, true);
      return h + '</table>';
    };
    const vic = G.ui.victory;
    // (the team's table, while there is a team: one alone has its numbers on the screen already)
    const team2 = () => [...K.players.keys()].some((id) => id !== K.id) || !!(GM.run && GM.run._gone && GM.run._gone.length);
    G.ui.victory = function (o) { vic.call(G.ui, o); const p = document.querySelector('#screens .panel'); const q = p && p.querySelector('.stats-grid'); if (p && team2()) (q || p).insertAdjacentHTML(q ? 'afterend' : 'beforeend', K.statsHTML()); };
    // ---------------- a mercenary (rooms2.js): the one who hired it runs it, everyone else sees it ----------------
    // Its place, facing, blows and being down go out ten times a second, and the others draw the same body there, moving the same way.
    // What it does (its blows, its healing) stays with its owner: its blows reach the host as that player's own.
    // b: the blows it has begun, s: those that have landed and where the last one did, n: how often it has taken the bandage out - each is
    // done here as its number goes up; a: what it is facing up to (0: nobody)
    // f: how often it has reeled under a blow (as b), st: what the foes have left on it (pstatus.js PS.pack), tg: whether a foe may go for
    // it, tn: how far it draws them - the host's foes choose by these (fxsync.js)
    const R2 = G.Rooms2, mercs = new Map(); // owner's id -> { mdl (mercfigs.js), ty, world, to, yaw, down, t }
    const r2 = (v) => Math.round(v * 100) / 100;
    let mcT = 0, mcOn = false;
    function mercOut(dt) {
      mcT -= dt; if (mcT > 0) return; mcT = 0.1;
      const a = R2 && R2.mercAlly, m = GM.run && GM.run.merc;
      if (a && !a.dead && a.ent && m && m.left > 0 && G.combat.allies.includes(a)) {
        const e = a.ent;
        mcOn = true;
        const inf = a.info(); // (for its tag: type, level, HP, this area's downs; d = seconds left down, -1 = out for this area)
        K.send({ t: 'mc', i: K.id, ty: m.type, lv: m.lv, h: r2(a.hp / Math.max(1, inf.maxHp)), dn: inf.downs || 0, p: K.vec(e.pos), y: r2(e.yaw), b: e.blows, s: e.to ? [e.shots, ...K.vec(e.to)] : 0, n: e.tends, a: a.foe ? K.vec(e.aim) : 0, d: a.down === Infinity ? -1 : a.down > 0 ? Math.ceil(a.down) : 0, f: e.flinches, st: inf.ail || undefined, u: R2.upBits(inf.ups || []) || undefined, tg: a.targetable() ? 1 : 0, tn: a.taunt || undefined, ar: GM.area });
      } else if (mcOn) { mcOn = false; K.send({ t: 'mc', i: K.id, x: 1 }); }
    }
    function dropMerc(id) { const s = mercs.get(id); if (!s) return; G.scene.remove(s.mdl.group); s.mdl.fig.dispose(); if (s.fx) s.fx.dispose(); mercs.delete(id); }
    K.handlers.mc = function (m, from) {
      if (K.role === 'host') {
        K.relay(m, from);
        const o = K.players.get(from); if (o && m.i === from) o.mc = m.x ? null : { a: m.ar, k: m.ty, h: +m.h || 0, d: +m.d || 0 }; // (kept with its things: host.js stamp)
      }
      if (m.i === K.id || !G.world) return;
      let s = mercs.get(m.i);
      const MF = G.MercFigs, d = R2.MERCS && Object.prototype.hasOwnProperty.call(R2.MERCS, m.ty) ? R2.MERCS[m.ty] : null;
      if (d) MF.asked.add(m.ty); // (its shapes are cut with the next area, if not here already: warmup.js)
      if (m.x || m.ar !== GM.area || !d || !Array.isArray(m.p) || !m.p.every(Number.isFinite)) { dropMerc(m.i); return; }
      if (!s || s.ty !== m.ty || s.world !== G.world) {
        dropMerc(m.i);
        const mdl = MF.model(m.ty);
        mdl.group.position.set(m.p[0], m.p[1], m.p[2]); G.scene.add(mdl.group);
        s = { mdl, ty: m.ty, world: G.world, to: V(m.p[0], m.p[1], m.p[2]), at: V(m.p[0], m.p[1], m.p[2]), yaw: m.y, vy: m.y, aim: null, dn: 0, dnT: 0, b: m.b, n: m.n, f: m.f, sn: m.s ? m.s[0] : 0, hp: 1 };
        // the same ally outline and tag as its owner sees, the tag in the owner's colour and naming them
        const rp = K.players.get(m.i);
        if (R2.allyFx) {
          s.ml = { lv: m.lv || 1 };
          const who = rp ? rp.name : '仲間';
          s.d = d; s.who = who; s.o = { txt: `${d.icon} ${who}の${d.name} Lv${s.ml.lv}`, col: colOf(m.i) };
          s.fx = R2.allyFx(mdl, d, s.ml, s.o);
          s.a = { ent: { pos: s.at }, get hp() { return s.hp; }, get down() { return s.downT; }, info: () => ({ maxHp: 1, downs: s.dn, ail: s.ail, ups: R2.upList(s.u | 0) }) };
        }
        mercs.set(m.i, s);
      }
      const fig = s.mdl.fig, up = !m.d;
      // (down: its whole seconds come, and are counted on here - it is up on its feet as they run out)
      if (m.d === -1) s.dnT = 99; else if (m.d) { if (!s.down || Math.abs(s.dnT - m.d) > 1.3) s.dnT = m.d; } else s.dnT = 0;
      s.to.set(m.p[0], m.p[1], m.p[2]); s.yaw = +m.y || 0;
      if (s.down === false && m.d) { G.sfx.mercDown(s.at); K.feed(`${U.esc(s.who || '仲間')}の${d.name}が戦闘不能`, true); } else if (s.down && !m.d) G.sfx.mercUp(s.at);
      s.down = !!m.d; s.downT = m.d === -1 ? Infinity : m.d || 0; s.t = performance.now();
      s.aim = Array.isArray(m.a) && m.a.every(Number.isFinite) ? (s.aim || V()).set(m.a[0], m.a[1], m.a[2]) : null;
      if (up && m.f > s.f) fig.flinch(); s.f = m.f;
      s.ail = m.st | 0; s.u = m.u | 0; s.tg = !!m.tg; s.tn = +m.tn || 0;
      if (up && m.b > s.b) fig.blow(); s.b = m.b;
      if (up && m.n > s.n) fig.tend(); s.n = m.n;
      if (Array.isArray(m.s) && m.s.length === 4 && m.s.every(Number.isFinite)) {
        if (m.s[0] > s.sn) { const to = V(m.s[1], m.s[2], m.s[3]); MF.shot(m.ty, fig.tip(V()), to, { r: d.splash || 0, floor: G.world.groundAt(V(to.x, to.y + 0.3, to.z), 0.2, 14) }); }
        s.sn = m.s[0];
      }
      if (s.ml && m.lv && m.lv !== s.ml.lv) { s.ml.lv = m.lv; s.o.txt = `${s.d.icon} ${s.who}の${s.d.name} Lv${m.lv}`; } // levelled up (the tag redraws on its level)
      if (m.h !== undefined) s.hp = m.h; if (m.dn !== undefined) s.dn = m.dn;
    };
    K.mercs = mercs;
    // the medic of one tends the others as well, each a slice of their own HP (rooms2.js): its owner says whom, by what is known of them
    // there, and each heals on their own screen
    const hurtBy = (at) => (K.live && !K.boutOn() ? [...K.players.values()].filter((rp) => !rp.dead && rp.hp > 0 && rp.hp < rp.maxHp * 0.9 && (!K.samePlace || K.samePlace(rp)) && Math.hypot(rp.pos.x - at.x, rp.pos.z - at.z) < R2.MEND_R).map((rp) => rp.id) : []);
    R2.mendHook = { any: (at) => hurtBy(at).length > 0, give: (at) => { const to = hurtBy(at); if (to.length) K.send({ t: 'mdh', i: K.id, to, k: G.combat.healK() }); } }; // (k: 回復力, its hirer's)
    K.handlers.mdh = function (m, from) {
      if (!K.live || K.boutOn()) return;
      if (K.role === 'host') { if (m.i !== from) return; K.relay(m, from); }
      if (m.i === K.id || !m.to.includes(K.id) || P.dead || !(P.hp < P.stats.maxHp)) return;
      const s = mercs.get(m.i), d = s && R2.MERCS[s.ty], now = performance.now(); if (!d || !d.heal || now - (s.mdT || -1e9) < d.healCd * 700) return;
      s.mdT = now; G.combat.heal(P.stats.maxHp * R2.mercMend(d, s.ml ? s.ml.lv : 1), true, m.k >= 0 && m.k < 10 ? m.k : 1); G.MercFigs.mend(P.chestPos()); G.ui.feed(`➕ ${d.name}の回復を受けた`);
    };
    function mercIn(dt) {
      const now = performance.now();
      for (const [id, s] of mercs) {
        const rp = K.players.get(id);
        // (its owner gone, the area left, or nothing heard of it for a while: it goes)
        if (!rp || s.world !== G.world || now - s.t > 2500) { dropMerc(id); continue; }
        const k = Math.min(1, dt * 12), px = s.at.x, pz = s.at.z;
        if (s.at.distanceTo(s.to) > 6) s.at.copy(s.to); else s.at.lerp(s.to, k); // (fetched to its owner's side: not run there)
        const run = Math.hypot(s.at.x - px, s.at.z - pz) / (dt || 1) > 0.3;
        s.vy += U.wrapAngle(s.yaw - s.vy) * k; if (s.down && s.dnT < 50) s.dnT = Math.max(0.05, s.dnT - dt);
        if (!s.aim && !run && !s.down && GM.areaCleared) s.mdl.fig.rest(0.6);
        s.mdl.fig.step(dt, { pos: s.at, yaw: s.vy, foe: s.down ? null : s.aim, run, dn: s.down ? s.dnT : 0 });
        if (s.fx) s.fx.update(dt, s.a);
      }
    }
    let tsT = 0;
    // the room's part, on the room's loop (core.js, hall.js): hooked once a room is open, after the wraps of the room's other parts
    K._teamHook = function () {
      if (!K.net || K._teamOn) return;
      K._teamOn = 1;
      const base = K.onFrame;
      K.onFrame = function (dt) {
        if (base) base(dt);
        if (!K.live && satNow !== 1) satPut(1); // (a run over while down: the colour back)
        if (!(K.live || (K.hall && !!K.net)) || !G.world || !GM.run) return;
        team(dt);
        if (!K.live) return;
        mercOut(dt); mercIn(dt);
        tsT -= dt;
        if (tsT <= 0) { tsT = 2; K.send({ t: 'ts', i: K.id, s: myStats() }); }
      };
    };
    K._teamHook();
  };
})();
