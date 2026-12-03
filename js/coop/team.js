'use strict';
// Co-op: playing together. Markers for your teammates, picking up a fallen teammate (hold the interact key beside them), watching a teammate while you are out,
// a ping (H) to point at something, chat (Enter), and the team's numbers on the pause menu and the end screens.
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
  #coop-rv{position:fixed;left:50%;bottom:32%;transform:translateX(-50%);z-index:8300;width:260px;padding:7px 12px 9px;background:rgba(14,11,8,.92);border:1px solid rgba(120,230,140,.6);border-radius:4px;font:700 13px 'Noto Sans JP',sans-serif;color:#c8f5cf;text-align:center;display:none;pointer-events:none}
  #coop-rv div{height:5px;margin-top:5px;background:rgba(0,0,0,.6);border-radius:2px;overflow:hidden}#coop-rv div i{display:block;height:100%;width:0;background:#6fe08a}
  #coop-spec{position:fixed;left:50%;top:12%;transform:translateX(-50%);z-index:8300;padding:7px 18px;background:rgba(14,11,8,.9);border:1px solid rgba(220,190,130,.4);border-radius:4px;font:700 14px 'Noto Sans JP',sans-serif;color:#ffe2a0;display:none;pointer-events:none;text-align:center}
  #coop-spec small{display:block;font-size:11px;font-weight:500;color:#a99d88}
  #coop-chat{position:fixed;right:14px;bottom:175px;z-index:790;width:330px;display:flex;flex-direction:column;align-items:flex-end;gap:2px;pointer-events:none;font:600 13px 'Noto Sans JP',sans-serif;color:#f2e6cc;text-shadow:0 1px 2px #000}
  #coop-chat div{padding:1px 6px;background:rgba(10,8,6,.5);border-radius:3px;transition:opacity .5s}
  #coop-chat div.sys{color:#c9bda6;font-size:12px}#coop-chat b{color:var(--pc,#ffd27a)}
  #coop-chatin{position:fixed;right:14px;bottom:145px;z-index:9100;width:330px;padding:6px 9px;background:#0c0a08;border:1px solid rgba(255,200,80,.6);border-radius:4px;color:#f2e6cc;font:600 13px 'Noto Sans JP',sans-serif;display:none;outline:none}
  #coop-chat.up{bottom:208px}
  #coop-quick{position:fixed;right:14px;bottom:179px;z-index:9100;display:none;flex-wrap:nowrap;justify-content:flex-end;gap:4px;pointer-events:none;font:600 12px 'Noto Sans JP',sans-serif}
  #coop-quick span{padding:2px 7px;background:rgba(12,10,8,.88);border:1px solid rgba(190,158,94,.45);border-radius:3px;color:#e8d6b0;white-space:nowrap}
  #coop-quick b{color:#ffd27a;margin-right:4px;font-weight:700}
  #coop-qbtn{position:fixed;z-index:9050;display:none;align-items:center;justify-content:center;width:calc(var(--u,1px)*40);height:calc(var(--u,1px)*40);
    right:calc(env(safe-area-inset-right,0px) + var(--u,1px)*150);top:calc(var(--u,1px)*6);border-radius:50%;color:#e2cd9c;font-size:calc(var(--u,1px)*19);touch-action:none;
    background:radial-gradient(circle at 50% 32%,rgba(40,35,28,.74),rgba(12,10,8,.74) 70%);border:1.5px solid rgba(201,164,92,.62);
    box-shadow:inset 0 0 0 2px rgba(0,0,0,.45),inset 0 0 0 3px rgba(201,164,92,.16),0 2px 8px rgba(0,0,0,.55)}
  html.m-play #coop-qbtn.on{display:flex}
  #coop-qbtn svg{height:calc(var(--u,1px)*19);width:auto;fill:none;stroke:currentColor;stroke-width:1.7;stroke-linecap:round;stroke-linejoin:round;overflow:visible;filter:drop-shadow(0 1px 1px rgba(0,0,0,.9))}
  html.m-play.coop-qon #hud-tr{right:calc(var(--trR,0px) + var(--u,1px)*48)}
  #coop-qbtn.open{color:#1a140c;background:radial-gradient(circle at 50% 35%,rgba(236,212,154,.86),rgba(170,132,66,.8) 72%)}
  #coop-qmenu{position:fixed;z-index:9060;display:none;flex-direction:column;gap:5px;right:calc(env(safe-area-inset-right,0px) + var(--u,1px)*128);top:calc(var(--u,1px)*52)}
  #coop-qmenu.on{display:flex}
  #coop-qmenu button{min-width:calc(var(--u,1px)*120);min-height:calc(var(--u,1px)*38);padding:0 14px;font:700 calc(var(--u,1px)*15) 'Noto Sans JP',sans-serif;color:#efe2c4;text-align:left;
    background:linear-gradient(180deg,rgba(34,30,25,.95),rgba(15,13,10,.96));border:1px solid rgba(201,164,92,.55);border-radius:3px;box-shadow:0 4px 12px rgba(0,0,0,.6);touch-action:none}
  .coop-stats{margin:10px auto 0;border-collapse:collapse;font:600 12px 'Noto Sans JP',sans-serif;color:#e8d6b0}
  .coop-stats th{font-size:11px;color:#a99d88;font-weight:600;padding:2px 9px;border-bottom:1px solid rgba(220,190,130,.3)}
  .coop-stats td{padding:2px 9px;text-align:right}.coop-stats td:first-child{text-align:left;color:#ffd27a}
  `;
  const el = (tag, id) => { const e = document.createElement(tag); if (id) e.id = id; document.body.appendChild(e); return e; };
  const colOf = (id) => COLS[id % COLS.length];
  K.colOf = colOf;

  K.installTeam = function () {
    const GM = G.game, P = G.player, I = G.input, FX = G.fx;
    const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    const marks = el('div', 'coop-marks'), rv = el('div', 'coop-rv'), spec = el('div', 'coop-spec'), log = el('div', 'coop-chat'), input = el('input', 'coop-chatin'), quick = el('div', 'coop-quick');
    rv.innerHTML = '<span></span><div><i></i></div>';
    input.maxLength = 80; input.placeholder = 'Enterで送信・Escで閉じる・数字で合図';
    // short calls: with the box open and nothing typed, a number key sends one at once
    const QUICK = ['了解', '待って', 'こっちへ', '助けて', 'ありがとう', '先に行く'];
    quick.innerHTML = QUICK.map((q, i) => `<span><b>${i + 1}</b>${q}</span>`).join('');
    const v = V();

    // ---------------- messages ----------------
    K.feed = function (html, sys, id) {
      const d = document.createElement('div'); if (sys) d.className = 'sys';
      if (id !== undefined) d.style.setProperty('--pc', colOf(id));
      d.innerHTML = html; log.appendChild(d);
      while (log.children.length > 7) log.firstChild.remove();
      setTimeout(() => { d.style.opacity = '0'; setTimeout(() => d.remove(), 600); }, 9000);
    };
    K.handlers.ch = function (m, from) {
      K.feed(`<b>${U.esc(m.n)}</b> ${U.esc(m.x)}`, false, m.i);
      G.sfx.ui('click');
      if (K.role === 'host') K.relay(m, from);
    };
    const closeChat = () => { K.chatting = false; input.style.display = 'none'; quick.style.display = 'none'; log.classList.remove('up'); input.value = ''; input.blur(); };
    const say = (x) => { K.send({ t: 'ch', n: K.name, i: K.id, x }); K.feed(`<b>${U.esc(K.name)}</b> ${U.esc(x)}`, false, K.id); };
    K.say = say;
    // (in a run, and in the hall of descent while in a room: hall.js)
    const on = () => K.live || (K.hall && !!K.net);
    // ---- a phone: the short calls behind one small button at the top (no keys to open the chat with) ----
    if (document.documentElement.classList.contains('m')) {
      const qb = el('div', 'coop-qbtn'), qm = el('div', 'coop-qmenu');
      // (a speech bubble in line, like the other buttons' signs: an emoji is drawn by the phone in its own colours)
      qb.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 4.6h16a1.2 1.2 0 0 1 1.2 1.2v9.4a1.2 1.2 0 0 1-1.2 1.2h-9.6l-4.6 3.8v-3.8H4a1.2 1.2 0 0 1-1.2-1.2V5.8A1.2 1.2 0 0 1 4 4.6z"/><path d="M7 9h10M7 12.2h6.6"/></svg>';
      qm.innerHTML = QUICK.map((q, i) => `<button data-q="${i}">${q}</button>`).join('');
      const shut = () => { qm.classList.remove('on'); qb.classList.remove('open'); };
      // (a press here is the button's own: the look and the move under it are not touched)
      for (const e of [qb, qm]) for (const t of ['pointerdown', 'touchstart', 'mousedown']) e.addEventListener(t, (ev) => ev.stopPropagation());
      qb.addEventListener('pointerup', (ev) => { ev.stopPropagation(); const op = !qm.classList.contains('on'); qm.classList.toggle('on', op); qb.classList.toggle('open', op); G.sfx.ui('click'); });
      qm.addEventListener('pointerup', (ev) => { ev.stopPropagation(); const b = ev.target.closest && ev.target.closest('[data-q]'); if (!b) return; say(QUICK[+b.dataset.q]); shut(); });
      // (shown while there is someone to call; a tap anywhere else, or the game leaving play, folds the calls away)
      // (the coins at the top right step left of it while it is there)
      setInterval(() => { const ok = on() && GM.state === 'playing'; qb.classList.toggle('on', ok); document.documentElement.classList.toggle('coop-qon', ok); if (!ok) shut(); }, 250);
      window.addEventListener('pointerdown', (ev) => { if (qm.classList.contains('on') && !qm.contains(ev.target) && ev.target !== qb) shut(); }, true);
    }
    window.addEventListener('keydown', (e) => {
      if (!on()) return;
      if (K.chatting) {
        e.stopImmediatePropagation();
        if (e.isComposing) return; // (Enter that settles a Japanese conversion is not "send")
        const qn = /^Digit[1-9]$/.test(e.code) && !input.value ? +e.code.slice(5) : 0;
        if (qn && qn <= QUICK.length) { e.preventDefault(); say(QUICK[qn - 1]); closeChat(); return; }
        if (e.code === 'Enter') {
          e.preventDefault();
          const x = input.value.trim();
          if (x) say(x);
          closeChat();
        } else if (e.code === 'Escape') closeChat();
        return;
      }
      // a boon choice stays up while the others go on: its inventory button also answers to the usual key
      if (GM.state === 'buff' && !e.repeat && (G.BIND.status.includes(e.code) || G.BIND.inventory.includes(e.code))) { const b = document.querySelector('#bs-inv'); if (b) { e.preventDefault(); b.click(); } return; }
      if (e.repeat || GM.state !== 'playing') return;
      if (e.code === 'Enter') { e.preventDefault(); e.stopImmediatePropagation(); K.clearKeys(); K.chatting = true; input.style.display = 'block'; quick.style.display = 'flex'; log.classList.add('up'); input.focus(); }
    }, true);
    for (const t of ['keyup', 'keypress']) window.addEventListener(t, (e) => { if (K.chatting) e.stopImmediatePropagation(); }, true);

    // ---------------- ping: a key of its own in the key settings (H and the wheel click by default) ----------------
    // Points at what the crosshair is on: a foe (the mark follows it), an item, a chest, a body, a teammate, or a spot on the ground. Pressed twice quickly: danger.
    I.DEFAULT_BIND.ping = ['KeyH', 'MouseMiddle']; G.BIND.ping = ['KeyH', 'MouseMiddle'];
    if (!I.BIND_LIST.some((b) => b[0] === 'ping')) I.BIND_LIST.push(['ping', '📍 ピン（協力プレイ）']);
    I.applyBinds();
    const pings = [];
    let pingT = -9;
    const THINGS = { chest: ['📦', '宝箱'], npc: ['❓', '人影'], shrine: ['⛩️', '祭壇'], anvil: ['⚒️', '金床'], cauldron: ['⚗️', '練成釜'], celldoor: ['🚪', '扉'] };
    function pingAim() {
      const c = G.camera, d = V(0, 0, -1).applyQuaternion(c.quaternion), o = c.position.clone();
      const hit = G.world.raycast(o, d, 90), t = hit ? hit.t : 40;
      const eh = G.enemies.raycast(o, d, t, 0.45, new Set());
      if (eh && eh.e._nid !== undefined) return { k: 'foe', ic: '⚔', lb: eh.e.def.name, id: eh.e._nid, p: eh.e.centerPos() };
      if (eh) return { k: 'foe', ic: '⚔', lb: eh.e.def.name, p: eh.e.centerPos() };
      // the nearest thing to the line of sight, not behind a wall
      let best = null, bs = 1e9;
      const look = (pos, ic, lb, k) => {
        const to = pos.clone().sub(o), along = to.dot(d); if (along < 0.5 || along > t + 1.5) return;
        const perp = Math.sqrt(Math.max(0, to.lengthSq() - along * along)), lim = Math.max(0.9, along * 0.04);
        if (perp < lim && perp / lim < bs) { bs = perp / lim; best = { k, ic, lb, p: pos.clone() }; }
      };
      const IV = G.Inv;
      for (const g of IV.ground) { const df = IV.def(g.it); if (df) look(g.pos, df.icon, df.name, 'item'); }
      for (const q of IV.corpses) if (q.e && !q.e.removed && !(q.searched && !q.cont.items.length)) look(q.e.pos.clone().setY(q.e.pos.y + 0.4), '💀', q.e.def.name + 'の亡骸', 'item');
      for (const it of G.world.interactables) { const T = THINGS[it.type]; if (T && it.pos && !(it.type === 'chest' && it.opened && !(it.cont && it.cont.items.length))) look(it.pos, T[0], T[1], 'item'); }
      for (const ex of G.world.exits || []) if (ex.open) look(V(ex.x, 2, ex.z), '🚪', '門', 'item');
      for (const rp of K.players.values()) if (rp.id !== K.id) look(rp.pos.clone().setY(rp.pos.y + 1), '👤', rp.name, 'item');
      return best || { k: 'spot', ic: '📍', lb: '', p: o.addScaledVector(d, t - 0.1) };
    }
    function ping() {
      const now = performance.now(), quick = now - pingT < 420; pingT = now;
      const a = pingAim();
      const m = { t: 'mk', i: K.id, n: K.name, p: K.vec(a.p), k: quick ? 'danger' : a.k, ic: quick ? '⚠' : a.ic, lb: quick ? '危険！' : a.lb, id: a.id };
      if (quick) for (const q of pings.filter((x) => x.who === K.id && performance.now() - x.at < 600)) { q.e.remove(); pings.splice(pings.indexOf(q), 1); }
      K.send(m); putPing(m);
    }
    function putPing(m) {
      const pos = K.v3(m.p); if (!pos) return;
      const col = parseInt(colOf(m.i).slice(1), 16);
      FX.ring(pos.clone(), m.k === 'danger' ? 2.2 : 1.2, col, 0.7); FX.beam(pos.clone(), pos.clone().setY(pos.y + 7), col, 0.05, 1.2);
      // heard by everyone wherever they stand
      G.sfx.ui(m.k === 'danger' ? 'deny' : 'select'); if (G.sfx.chime) G.sfx.chime(G.camera.position.clone());
      const e = document.createElement('div'); e.className = 'cm'; e.style.setProperty('--pc', colOf(m.i));
      e.innerHTML = `<i>${U.esc(m.ic)}</i><b>${U.esc(m.lb ? m.lb : m.n)}</b><span></span>`;
      marks.appendChild(e);
      pings.push({ pos, t: m.k === 'foe' ? 10 : 7, e, id: m.id, who: m.i, at: performance.now() });
      if (m.lb) K.feed(`📍 <b>${U.esc(m.n)}</b> ${U.esc(m.lb)}`, true, m.i);
    }
    K.handlers.mk = function (m, from) { putPing(m); if (K.role === 'host') K.relay(m, from); };
    const place = (e, pos, keepOnScreen) => {
      v.copy(pos).project(G.camera);
      const W = window.innerWidth, H = window.innerHeight, behind = v.z > 1;
      let x = (v.x * 0.5 + 0.5) * W, y = (-v.y * 0.5 + 0.5) * H;
      if (behind) { x = W - x; y = H - 50; }
      const off = behind || x < 40 || x > W - 40 || y < 50 || y > H - 60;
      x = U.clamp(x, 40, W - 40); y = U.clamp(y, 50, H - 60);
      e.style.transform = `translate(calc(${Math.round(x)}px - 50%), calc(${Math.round(y)}px - 50%))`;
      e.style.display = !keepOnScreen && !off ? 'none' : '';
      return off;
    };

    // ---------------- teammates on the screen; getting one back up ----------------
    const REVIVE = 5; // seconds of holding the key
    let rvT = 0, rvWho = null, rvHeld = false;
    // reviving takes the hands like a reload or a bandage (player.js stopActions): starting it puts those down, and starting one of them
    // puts the revive down (the key has to be let go and held again)
    P.handsHooks = P.handsHooks || {};
    P.handsHooks.revive = { active: () => rvT > 0, stop: () => { rvT = 0; rvHeld = true; }, word: '起こすのを中断' };
    const specOrder = () => [...K.players.values()].filter((p) => p.id !== K.id && !p.dead);
    let specI = 0;
    window.addEventListener('mousedown', () => { if (K.live && P.dead && P.revives <= 0) specI++; });
    K.specCam = function () {
      const list = specOrder();
      if (!list.length || P.revives > 0) { if (spec.style.display !== 'none') spec.style.display = 'none'; return; }
      const rp = list[specI % list.length], c = G.camera, yaw = rp.yaw;
      c.position.set(rp.pos.x + Math.sin(yaw) * 3.4, rp.pos.y + 2.5, rp.pos.z + Math.cos(yaw) * 3.4);
      c.lookAt(rp.pos.x, rp.pos.y + 1.3, rp.pos.z);
      const h = `${U.esc(rp.name)} を観戦中<small>起こしてもらうか、次のエリアで復帰します（クリックで切替）</small>`;
      if (spec._h !== h) { spec._h = h; spec.innerHTML = h; }
      spec.style.display = 'block';
    };
    const pu = P.update;
    P.update = function (dt) {
      if (on() && !K.chatting && GM.state === 'playing' && I.hit('ping')) ping();
      // the pile driver's landing is seen by the others like a skill
      const big = this.pileState || this.pileLandT > 0;
      if (big) K.own++;
      let r; try { r = pu.call(this, dt); } finally { if (big) K.own--; }
      if (this.dead && K.live) K.specCam(); else if (spec.style.display !== 'none') spec.style.display = 'none';
      return r;
    };

    function team(dt) {
      for (const rp of K.players.values()) {
        if (rp.id === K.id) continue;
        // (one standing elsewhere - in the hall while you are in the run, or the other way round - has no mark here)
        if (K.samePlace && !K.samePlace(rp)) { if (rp.mk) rp.mk.style.display = 'none'; continue; }
        if (!rp.mk) { rp.mk = document.createElement('div'); rp.mk.className = 'cm'; rp.mk.style.setProperty('--pc', colOf(rp.id)); rp.mk.innerHTML = '<i></i><b></b><span></span>'; rp.mk.children[1].textContent = rp.name; marks.appendChild(rp.mk); }
        const d = rp.pos.distanceTo(P.pos), m = rp.mk;
        m.children[0].textContent = rp.dead ? '💀' : '▼';
        m.children[2].textContent = Math.round(d) + 'm';
        const near = d < 16 && !rp.dead;
        place(m, v.clone().copy(rp.pos).setY(rp.pos.y + (rp.dead ? 0.7 : 2.6)), !near);
        // (one standing where you stand: no mark pinned to the edge of the screen)
        if (d < 1.2 && !rp.dead) m.style.display = 'none';
        // (a teammate's fall and return are announced once)
        if (rp._wd !== rp.dead) { if (rp._wd !== undefined) K.feed(`${U.esc(rp.name)} ${rp.dead ? 'が倒れた' : 'が起き上がった'}`, true); rp._wd = rp.dead; }
      }
      for (let i = pings.length - 1; i >= 0; i--) {
        const q = pings[i]; q.t -= dt;
        // a foe that was pointed at carries its mark along, until it falls
        if (q.id !== undefined) { const f = G.enemies.list.find((x) => x._nid === q.id); if (f && f.alive) q.pos.copy(f.centerPos()).setY(f.pos.y + (f.height || 1.6) + 0.5); else q.t = 0; }
        place(q.e, q.pos, true);
        q.e.children[2].textContent = Math.round(q.pos.distanceTo(P.pos)) + 'm';
        if (q.t <= 0) { q.e.remove(); pings.splice(i, 1); }
      }
      // a teammate down beside you: hold interact
      let near = null;
      if (!P.dead && (GM.state === 'playing')) for (const rp of K.players.values()) if (rp.id !== K.id && rp.dead && rp.pos.distanceTo(P.pos) < 2.8) { near = rp; break; }
      if (near) {
        rv.style.display = 'block';
        rv.children[0].textContent = `${G.K('interact')} 長押しで ${near.name} を起こす`;
        if (rvWho !== near.id) { rvWho = near.id; rvT = 0; }
        if (!I.down('interact')) rvHeld = false;
        const rvOn = I.down('interact') && !rvHeld && !P.handsBlocked();
        if (rvOn && rvT <= 0) P.beginHands('revive');
        rvT = rvOn ? rvT + dt : 0;
        rv.children[1].firstChild.style.width = Math.min(100, rvT / REVIVE * 100) + '%';
        if (rvT >= REVIVE) { rvT = 0; G.sfx.heal(); K.send({ t: 'rv', to: near.id, n: K.name }); K.feed(`${U.esc(near.name)} を起こした`, true); }
      } else if (rv.style.display !== 'none') { rv.style.display = 'none'; rvT = 0; rvWho = null; }
    }
    K.handlers.rv = function (m, from) {
      if (K.role === 'host' && m.to !== 0) { K.send(m, m.to); return; }
      if (P.dead) { K.rise(P.pos, P.stats.maxHp * 0.4, false); K.msg(`${m.n} に起こされた`); }
    };

    // ---------------- the team's numbers ----------------
    const myStats = () => { const r = GM.run || {}, O = GM.objective; return { k: r.kills || 0, d: Math.round(r.dmgDealt || 0), t: Math.round(r.dmgTaken || 0), c: r.coinsTotal || 0, tr: O && O.kind === 'trial' ? O.score : undefined }; };
    K.handlers.ts = function (m, from) { const rp = K.players.get(m.i); if (rp) rp.stats = m.s; if (K.role === 'host') K.relay(m, from); };
    K.statsHTML = function () {
      const n0 = { k: 0, d: 0, t: 0, c: 0 }, num = (v) => (+v || 0).toLocaleString();
      const row = (n, s, gone) => `<tr${gone ? ' style="opacity:.6"' : ''}><td>${U.esc(n)}${gone ? ' <small>（抜けた）</small>' : ''}</td><td>${+s.k || 0}</td><td>${num(s.d)}</td><td>${num(s.t)}</td><td>${num(s.c)}</td></tr>`;
      let h = `<table class="coop-stats"><tr><th></th><th>撃破</th><th>与ダメ</th><th>被ダメ</th><th>獲得コイン</th></tr>` + row(K.name, myStats());
      for (const rp of K.players.values()) if (rp.id !== K.id) h += row(rp.name, rp.stats || n0);
      // (those who left the run on the way: their numbers as last heard - the host gone included; one back in under its name has its own line)
      for (const o of (GM.run && GM.run._gone) || []) if (![...K.players.values()].some((rp) => rp.name === o.n)) h += row(o.n, o.s || n0, true);
      return h + '</table>';
    };
    const vic = G.ui.victory;
    G.ui.victory = function (o) { vic.call(G.ui, o); const p = document.querySelector('#screens .panel'); if (p) p.insertAdjacentHTML('beforeend', K.statsHTML()); };
    // ---------------- a mercenary (rooms2.js): the one who hired it runs it, everyone else sees it ----------------
    // Its place, facing, blows and being down go out ten times a second, and the others draw the same body there, moving the same way.
    // What it does (its blows, its healing) stays with its owner: its blows reach the host as that player's own.
    const R2 = G.Rooms2, mercs = new Map(); // owner's id -> { mdl, df, world, to, yaw, walk, atk, down, t }
    const r2 = (v) => Math.round(v * 100) / 100;
    let mcT = 0, mcOn = false;
    function mercOut(dt) {
      mcT -= dt; if (mcT > 0) return; mcT = 0.1;
      const a = R2 && R2.mercAlly, m = GM.run && GM.run.merc;
      if (a && !a.dead && a.ent && m && m.left > 0 && G.combat.allies.includes(a)) {
        const e = a.ent, df = R2.mercStats(m).d.def;
        mcOn = true;
        const inf = a.info(); // (for its tag: type, level, HP, this area's downs; d = seconds left down, -1 = out for this area)
        K.send({ t: 'mc', i: K.id, df, ty: m.type, lv: m.lv, h: r2(a.hp / Math.max(1, inf.maxHp)), dn: inf.downs || 0, p: K.vec(e.pos), y: r2(e.yaw), k: r2(e.atk || 0), d: a.down === Infinity ? -1 : a.down > 0 ? Math.ceil(a.down) : 0, ar: GM.area });
      } else if (mcOn) { mcOn = false; K.send({ t: 'mc', i: K.id, x: 1 }); }
    }
    function dropMerc(id) { const s = mercs.get(id); if (!s) return; G.scene.remove(s.mdl.group); if (s.fx) s.fx.dispose(); mercs.delete(id); }
    K.handlers.mc = function (m, from) {
      if (K.role === 'host') K.relay(m, from);
      if (m.i === K.id || !G.world) return;
      let s = mercs.get(m.i);
      if (m.x || m.ar !== GM.area) { dropMerc(m.i); return; }
      if (!s || s.df !== m.df || s.world !== G.world) {
        dropMerc(m.i);
        const mdl = G.enemies.buildModel(G.ENEMY_BY_ID[m.df] || G.ENEMIES[0], { ally: true });
        mdl.group.position.set(m.p[0], m.p[1], m.p[2]); mdl.group.rotation.y = m.y; G.scene.add(mdl.group);
        s = { mdl, df: m.df, world: G.world, to: V(m.p[0], m.p[1], m.p[2]), yaw: m.y, walk: 0, atk: 0 };
        // the same ally outline and tag as its owner sees, the tag in the owner's colour and naming them
        const d = R2.MERCS && R2.MERCS[m.ty], rp = K.players.get(m.i);
        if (d && R2.allyFx) {
          s.ml = { lv: m.lv || 1 }; s.hp = 1; s.dn = 0;
          const who = rp ? rp.name : '仲間';
          s.d = d; s.who = who; s.o = { txt: `${d.icon} ${who}の${d.name} Lv${s.ml.lv}`, col: colOf(m.i) };
          s.fx = R2.allyFx(mdl, d, s.ml, s.o);
          s.a = { ent: { pos: mdl.group.position }, get hp() { return s.hp; }, get down() { return s.downT; }, info: () => ({ maxHp: 1, downs: s.dn }) };
        }
        mercs.set(m.i, s);
      }
      s.to.set(m.p[0], m.p[1], m.p[2]); s.yaw = m.y; s.down = !!m.d; s.downT = m.d === -1 ? Infinity : m.d || 0; s.t = performance.now();
      if (s.ml && m.lv && m.lv !== s.ml.lv) { s.ml.lv = m.lv; s.o.txt = `${s.d.icon} ${s.who}の${s.d.name} Lv${m.lv}`; } // levelled up (the tag redraws on its level)
      if (m.h !== undefined) s.hp = m.h; if (m.dn !== undefined) s.dn = m.dn;
      if (m.k > s.atk) s.atk = m.k;
    };
    K.mercs = mercs;
    function mercIn(dt) {
      const now = performance.now();
      for (const [id, s] of mercs) {
        const rp = K.players.get(id);
        // (its owner gone, the area left, or nothing heard of it for a while: it goes)
        if (!rp || s.world !== G.world || now - s.t > 2500) { dropMerc(id); continue; }
        const g = s.mdl.group, k = Math.min(1, dt * 12), px = g.position.x, pz = g.position.z;
        g.position.lerp(s.to, k);
        const moving = Math.hypot(g.position.x - px, g.position.z - pz) / (dt || 1) > 0.3;
        s.walk += moving ? dt * 9 : 0; s.atk = Math.max(0, s.atk - dt);
        if (s.fx) s.fx.update(dt, s.a);
        if (s.down) { g.rotation.set(-1.35, s.yaw, 0); continue; }
        g.rotation.set(0, g.rotation.y + U.wrapAngle(s.yaw - g.rotation.y) * k, 0);
        s.mdl.animate({ walk: s.walk, moving, atk: s.atk > 0 ? 1 - s.atk / 0.4 : 0, t: GM.time, flinch: 0, state: 'chase' });
      }
    }
    let tsT = 0;
    const base = K.onFrame;
    K.onFrame = function (dt) {
      if (base) base(dt);
      if (!on() || !G.world || !GM.run) return;
      team(dt);
      if (!K.live) return;
      mercOut(dt); mercIn(dt);
      tsT -= dt;
      if (tsT <= 0) { tsT = 2; K.send({ t: 'ts', i: K.id, s: myStats() }); }
    };
  };
})();
