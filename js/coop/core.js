'use strict';
// Co-op, the part both sides share: the lobby, the other players (position, body, HUD line), what happens when someone falls, and the loop that keeps the world
// running while a menu is open. Everything here wraps the solo game from the outside: nothing in js/*.js knows about any of this, and index.html never loads it.
// One host runs the real game; guests run their own player and a puppet of the host's enemies and guardians (see host.js, client.js).
(function () {
  const K = (G.Coop = { role: null, id: 0, name: '', players: new Map(), swap: null, live: false, MAX: 3 });
  const V = G.U.V;
  const GM = () => G.game;
  const qs = new URLSearchParams(location.search);
  const CSS = `
  #coop-lobby{position:fixed;inset:0;z-index:9000;display:flex;align-items:center;justify-content:center;background:rgba(8,6,4,.86);font-family:'Noto Sans JP',sans-serif;color:#e8d6b0}
  #coop-lobby .cl-box{width:min(440px,92vw);padding:22px 24px;background:rgba(14,11,8,.97);border:1px solid rgba(220,190,130,.34);border-radius:6px;display:flex;flex-direction:column;gap:12px}
  #coop-lobby h2{margin:0;font-family:'Cinzel',serif;letter-spacing:2px;color:#ffd27a;font-size:22px}
  #coop-lobby label{font-size:12px;color:#a99d88;display:flex;flex-direction:column;gap:4px}
  #coop-lobby input{padding:8px 10px;background:#0c0a08;border:1px solid rgba(220,190,130,.34);border-radius:4px;color:#f2e6cc;font:inherit}
  #coop-lobby button{padding:9px 12px;border-radius:4px;font:inherit;font-weight:700;cursor:pointer;background:linear-gradient(180deg,rgba(255,200,80,.2),rgba(14,11,8,.96));border:1px solid rgba(255,200,80,.55);color:#ffe2a0}
  #coop-lobby button:disabled{opacity:.4;cursor:default}
  #coop-lobby .cl-code{font:900 30px 'Cinzel',serif;letter-spacing:6px;color:#ffd27a;text-align:center}
  #coop-lobby .cl-note{font-size:12px;color:#a99d88;line-height:1.5}
  #coop-lobby .cl-err{font-size:13px;color:#ff8a70;min-height:18px}
  #coop-lobby .cl-row{display:flex;gap:8px}#coop-lobby .cl-row>*{flex:1}
  #coop-hud{position:fixed;left:14px;bottom:215px;z-index:800;display:flex;flex-direction:column;gap:7px;pointer-events:none;font:700 12px 'Noto Sans JP',sans-serif;color:#f2e6cc;text-shadow:0 1px 2px #000}
  #coop-hud .ch-p{width:218px;padding:6px 9px 7px;background:linear-gradient(160deg,rgba(32,24,14,.92),rgba(12,9,6,.94));border:1px solid rgba(220,190,130,.42);border-left:3px solid var(--pc,#ffd27a);border-radius:4px;box-shadow:0 2px 10px rgba(0,0,0,.5)}
  #coop-hud .ch-top{display:flex;align-items:center;gap:6px}
  #coop-hud .ch-ic{width:20px;height:20px;border-radius:50%;background:var(--pc,#ffd27a);color:#1a1206;display:flex;align-items:center;justify-content:center;font:900 12px 'Noto Sans JP',sans-serif;flex:none;text-shadow:none}
  #coop-hud .ch-nm{flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-size:13px;color:#ffe6b0}
  #coop-hud .ch-ping{font-size:10px;color:#8f8472;font-weight:600}
  #coop-hud .ch-b{position:relative;height:11px;margin-top:5px;background:rgba(0,0,0,.65);border:1px solid rgba(220,190,130,.3);border-radius:2px;overflow:hidden}
  #coop-hud .ch-b i{display:block;height:100%;background:linear-gradient(180deg,#8be08b,#3f9a3f);transition:width .15s}
  #coop-hud .ch-b b{position:absolute;inset:0;text-align:center;font-size:9.5px;line-height:11px;color:#fff}
  #coop-hud .ch-row{display:flex;gap:8px;align-items:center;margin-top:4px;font-size:11px;color:#b9ad96;font-weight:600}
  #coop-hud .ch-row span{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  #coop-hud .ch-tag{padding:0 5px;border-radius:3px;border:1px solid rgba(220,190,130,.4);font-size:10px;color:#ffd27a;background:rgba(255,210,122,.1)}
  #coop-hud .ch-p.low .ch-b i{background:linear-gradient(180deg,#ffb070,#d0502a)}
  #coop-hud .ch-p.down{border-color:rgba(255,90,60,.6);filter:grayscale(.5)}
  #coop-hud .ch-p.down .ch-b i{background:#7a2a20}#coop-hud .ch-p.down .ch-nm{color:#ff9a80}
  #coop-gate{position:fixed;left:50%;bottom:23%;transform:translateX(-50%);z-index:8300;padding:9px 20px;background:rgba(14,11,8,.92);border:1px solid rgba(255,200,80,.55);border-radius:4px;font:700 15px 'Noto Sans JP',sans-serif;color:#ffe2a0;display:none;pointer-events:none;text-align:center;line-height:1.5}
  #coop-gate small{display:block;font-size:11px;color:#a99d88;font-weight:500}
  html.m #coop-hud{left:50%;right:auto;bottom:auto;top:calc(var(--u)*30);transform:translateX(-50%);flex-direction:row;gap:4px;zoom:.62}
  html.m #coop-hud .ch-p{width:128px;padding:3px 6px 4px}html.m #coop-hud .ch-ic{display:none}html.m #coop-hud .ch-ping{display:none}html.m #coop-hud .ch-row:not(.ch-t){display:none}
  html.m #coop-hud .ch-nm{font-size:12px}html.m #coop-hud .ch-b{margin-top:2px}
  html.m #coop-marks{zoom:.66}html.m #coop-gate,html.m #coop-rv,html.m #coop-msg,html.m #coop-spec{zoom:.7}
  html.m #coop-chat{right:auto;left:50%;transform:translateX(-50%);bottom:auto;top:calc(var(--u)*62);width:48vw;align-items:center;zoom:.7}
  #coop-lobby .cl-diff{display:grid;grid-template-columns:repeat(4,1fr);gap:6px}
  #coop-lobby .cl-diff button{padding:7px 4px;font-size:12px;background:rgba(14,11,8,.96);border:1px solid rgba(220,190,130,.3);color:#c9bda6}
  #coop-lobby .cl-diff button.on{border-color:var(--dc,#ffd27a);color:#fff0c4;background:linear-gradient(180deg,rgba(255,200,80,.22),rgba(14,11,8,.96));box-shadow:0 0 0 1px var(--dc,#ffd27a)}
  #coop-lobby .cl-xl{display:flex;align-items:center;justify-content:center;gap:10px;font-size:13px}
  #coop-lobby .cl-xl button{padding:3px 10px}
  #coop-back{position:fixed;inset:0;z-index:8500;display:none;align-items:center;justify-content:center;background:rgba(8,6,4,.55);font-family:'Noto Sans JP',sans-serif;color:#f2e6cc;cursor:pointer}
  #coop-back .cb-box{display:flex;flex-direction:column;gap:10px;align-items:center;padding:18px 26px;background:rgba(14,11,8,.95);border:1px solid rgba(220,190,130,.34);border-radius:6px}
  #coop-back button{padding:7px 14px;border-radius:4px;font:inherit;cursor:pointer;background:rgba(14,11,8,.96);border:1px solid rgba(220,190,130,.34);color:#e8d6b0}
  #coop-wait{position:fixed;left:50%;top:30%;transform:translateX(-50%);z-index:8400;padding:8px 18px;background:rgba(14,11,8,.92);border:1px solid rgba(255,140,90,.5);border-radius:4px;font:700 14px 'Noto Sans JP',sans-serif;color:#ffb090;display:none;pointer-events:none}
  html.m #coop-wait{zoom:.7}
  #coop-msg{position:fixed;left:50%;top:22%;transform:translateX(-50%);z-index:8400;padding:8px 18px;background:rgba(14,11,8,.9);border:1px solid rgba(220,190,130,.34);border-radius:4px;font:700 15px 'Noto Sans JP',sans-serif;color:#ffd27a;display:none;pointer-events:none}
  `;
  const el = (tag, id, html) => { const e = document.createElement(tag); if (id) e.id = id; if (html) e.innerHTML = html; document.body.appendChild(e); return e; };

  // ---------------- messages ----------------
  K.send = function (m, to) {
    if (!K.net) return;
    if (K.stat) { const c = K.netStat = K.netStat || {}; c[m.t] = (c[m.t] || 0) + JSON.stringify(m).length; }
    if (K.role === 'guest') { K.net.send(0, m); return; }
    if (to !== undefined) { K.net.send(to, m); return; }
    for (const id of K.players.keys()) if (id) K.net.send(id, m);
  };
  K.handlers = {};
  const gone = {}, FROM_HOST = { no: 1, room: 1, roster: 1, left: 1, diff: 1, gone: 1 };
  const onMsg = (from, m) => {
    try {
      if (!m || typeof m !== 'object') return;
      const rp = K.players.get(from);
      if (rp) rp.seen = performance.now();
      // a guest the host let go (it was silent too long: a tab put away, a phone on another app) that still talks on the open line is told so,
      // once a second at most, so it can come back in (K.handlers.gone) instead of playing on alone
      else if (K.role === 'host' && from && K.live && m.t !== 'hi') { const n = performance.now(); if (!gone[from] || n - gone[from] > 1000) { gone[from] = n; K.net.send(from, { t: 'gone' }); } return; }
      // (what only the host says is not taken from a guest, nor the other way round: a guest's 'no' once closed the host's own line, and a 'room' or
      // 'roster' rewrote its list of players - one bad message took the whole room down)
      if (K.role === 'host' ? FROM_HOST[m.t] : m.t === 'hi') return;
      const h = K.handlers[m.t];
      if (!h) return;
      h(m, from);
    } catch (e) { console.error(e); }
  };
  K.msg = function (t) { const b = K.msgEl; b.textContent = t; b.style.display = 'block'; clearTimeout(K._mt); K._mt = setTimeout(() => { b.style.display = 'none'; }, 3500); };

  // ---------------- the people in the room ----------------
  K.addPlayer = function (id, name) {
    const rp = { id, name, pos: V(), vel: V(), to: V(), yaw: 0, pitch: 0, hp: 1, maxHp: 1, dead: false, rev: 0, seen: performance.now(), body: null, w: '', ps: 0, tb: '', mm: 0, gnd: 1, cr: 0, sp: 0, ads: 0, rl: 0, sw: 0, gd: 0, pl: 0, gr: 0, at: null, rtt: 0 };
    K.players.set(id, rp);
    return rp;
  };
  function roster() { return [...K.players.values()].map((p) => [p.id, p.name]); }
  const COLS = ['#ffd27a', '#7ad0ff', '#ff9ab0', '#9aef8a'];
  function updateBodies(dt) {
    for (const rp of K.players.values()) {
      if (rp.id === K.id) continue;
      rp.pos.lerp(rp.to, Math.min(1, dt * 14));
      // (a body is dressed for its class: built again when the class becomes known / changes)
      if (rp.body && rp.cls && rp.body.cls !== rp.cls) { G.scene.remove(rp.body.root); rp.body = null; }
      if (!rp.body) { const C = G.Classes.BY[rp.cls]; rp.body = K.buildBody((C ? C.icon + ' ' : '') + rp.name, C ? C.col : COLS[rp.id % COLS.length], rp.cls); G.scene.add(rp.body.root); }
      else if (rp.body.root.parent !== G.scene) G.scene.add(rp.body.root);
      const b = rp.body;
      b.root.position.copy(rp.pos);
      b.root.rotation.y = rp.yaw + Math.PI;
      b.root.visible = !!G.world;
      K.animBody(b, rp, dt);
    }
  }
  const wname = (rp) => { const d = rp.mm ? G.MELEE_BY_ID[rp.w] : G.WEAPON_BY_ID[rp.w]; return d ? `${d.icon || '🗡'} ${d.name}` : ''; };
  function hud() {
    if (!K.hudEl) return;
    let h = '';
    for (const rp of K.players.values()) {
      if (rp.id === K.id) continue;
      const pct = Math.round(Math.max(0, Math.min(1, rp.hp / (rp.maxHp || 1))) * 100), col = COLS[rp.id % COLS.length];
      const tags = (rp.dead ? '<span class="ch-tag" style="color:#ff9a80;border-color:#ff7a60">戦闘不能</span>' : '') + (rp.at ? '<span class="ch-tag">🚪 門で待機</span>' : '') + (rp.stats && rp.stats.tr !== undefined ? `<span class="ch-tag">🎯 ${rp.stats.tr}</span>` : '');
      h += `<div class="ch-p${rp.dead ? ' down' : pct < 30 ? ' low' : ''}" style="--pc:${col}"><div class="ch-top"><div class="ch-ic">${G.U.esc((rp.name || '?').slice(0, 1))}</div><div class="ch-nm">${G.U.esc(rp.name)}</div><div class="ch-ping">${rp.rtt ? rp.rtt + 'ms' : ''}</div></div>`
        + `<div class="ch-b"><i style="width:${pct}%"></i><b>${Math.max(0, Math.round(rp.hp))} / ${Math.round(rp.maxHp)}</b></div>`
        + `<div class="ch-row"><span style="flex:1;min-width:0">${G.U.esc(wname(rp))}</span><span>🪔×${Math.max(0, rp.rev)}</span></div>${tags ? `<div class="ch-row ch-t">${tags}</div>` : ''}</div>`;
    }
    if (K.hudEl._h !== h) { K.hudEl.innerHTML = h; K.hudEl._h = h; }
  }
  // 不屈の城塞 on a team-mate within 8 m: a quarter off what you suffer (G.Classes.allyGuard, read by C.damagePlayer)
  G.Classes.allyGuard = function () { if (!K.live && !K.players.size) return false; for (const rp of K.players.values()) { if (rp.id === K.id || rp.dead || !rp.bz) continue; if (rp.to.distanceTo(G.player.pos) < 8) return true; } return false; };
  // what the hook is in, once it holds (player.js grapple.anchor): the collider (by its number, the same on every screen) and the point in
  // it - in the drawing that moves with it (1: a sliding door, a falling pillar), or off the collider's corner (0: a moving plate). The
  // others draw the line to that point of their own copy of it, so the line's end goes with it there (body.js K.hookEnd)
  const hookOn = (P) => {
    const gr = P.grapple, a = gr && gr.state === 'attached' && gr.anchor; if (!a || !a.c || a.c.idx === undefined) return 0;
    const v = a.o ? a.local : a.off; return [a.c.idx, a.o ? 1 : 0, +v.x.toFixed(3), +v.y.toFixed(3), +v.z.toFixed(3)];
  };
  K.sendSelf = function () {
    const P = G.player, W = G.weapons, f = (v) => +v.toFixed(2);
    const mm = P.meleeMode && P.melee, w = mm ? P.melee.id : P.weapon ? P.weapon.id : '';
    K.send({ t: 'p', i: K.id, x: f(P.pos.x), y: f(P.pos.y), z: f(P.pos.z), vx: +P.vel.x.toFixed(1), vy: +P.vel.y.toFixed(1), vz: +P.vel.z.toFixed(1), yaw: f(P.yaw), pt: f(P.pitch || 0),
      hp: Math.round(P.hp), mx: Math.round(P.stats.maxHp), d: P.dead ? 1 : 0, r: P.revives,
      g: P.grounded ? 1 : 0, c: P.crouching || P.sliding ? 1 : 0, s: P.sprinting ? 1 : 0, a: Math.round((W.adsT || 0) * 10), w, m: mm ? 1 : 0,
      rl: !mm && P.weapon && P.weapon.reloading ? 1 : 0, sw: mm && W.meleeBusy && W.meleeBusy() ? 1 : 0, gd: mm && W.guarding && W.guarding() ? 1 : 0,
      pl: P.pileState === 'charge' ? 1 : P.pileState === 'fall' ? 2 : 0, gr: P.grapple && (P.grapple.state === 'attached' || P.grapple.state === 'firing') ? 1 : 0,
      bl: (P.buffs.get('z_blades') || 0) * 2 + (P.bladesT > 0 ? P.bladesN || 6 : 0),
      hk: P.grapple && P.grapple.hook && (P.grapple.state === 'attached' || P.grapple.state === 'firing') ? [f(P.grapple.hook.x), f(P.grapple.hook.y), f(P.grapple.hook.z)] : 0,
      ha: hookOn(P),
      ps: (P.st.burn > 0 ? 1 : 0) | (P.st.poison > 0 ? 2 : 0) | (P.st.shock > 0 ? 4 : 0) | (P.st.slow > 0 ? 8 : 0) | (P.invisT > 0 || P.smokeT > 0 ? 16 : 0) | (P.wardT > 0 ? 32 : 0) | (P.elFrozen > 0 ? 64 : 0),
      tb: [...P.temps.values()].filter((t) => t.icon).slice(0, 4).map((t) => t.icon).join(''), k: P.cls, bz: P.temps.has('ult_bastion') ? 1 : 0,
      // (弾帯一斉投擲: 1 while its throw is under way - the others' view of the arms: body.js)
      ub: P.ubT !== undefined && G.game.time - P.ubT >= 0 && G.game.time - P.ubT < 1.3 ? 1 : 0 });
  };
  K.handlers.p = function (m) {
    const rp = K.players.get(m.i); if (!rp || m.i === K.id) return;
    rp.to.set(m.x, m.y, m.z); rp.vel.set(m.vx, m.vy, m.vz); rp.yaw = m.yaw; rp.pitch = m.pt; rp.hp = m.hp; rp.maxHp = m.mx; rp.dead = !!m.d; rp.rev = m.r;
    rp.gnd = m.g; rp.cr = m.c; rp.sp = m.s; rp.ads = m.a / 10; rp.w = m.w; rp.mm = m.m; rp.rl = m.rl; rp.sw = m.sw; rp.gd = m.gd; rp.pl = m.pl; rp.gr = m.gr; rp.ps = m.ps | 0; rp.tb = m.tb || ''; rp.hk = m.hk; rp.ha = m.ha || 0; rp.bl = m.bl | 0; rp.cls = m.k || rp.cls; rp.bz = m.bz | 0;
    rp.ub = m.ub | 0;
    if (rp.first === undefined) { rp.first = 1; rp.pos.copy(rp.to); }
    if (K.role === 'host') for (const o of K.players.keys()) if (o && o !== m.i) K.net.send(o, m);
  };
  // a round trip now and then, shown beside each name
  K.handlers.pg = function (m, from) { K.send({ t: 'pn', ts: m.ts }, from); };
  K.handlers.pn = function (m, from) { const rp = K.players.get(from); if (rp) rp.rtt = Math.round(performance.now() - m.ts); };

  K.handlers.sh = function (m, from) {
    // the host's foes hear a guest's shot (host.js)
    if (K.role === 'host' && K.remoteShot && from) { try { K.remoteShot(m, from); } catch (e) { console.error(e); } }
    if (m.i !== K.id) {
      G.fx.tracer(V(...m.a), V(...m.b), 0xffd080, 0.03, 0.09);
      try {
        // (how far off it is goes as the level: audio.js reads the distance back from it, 0.8 - d / 80, and mixes in the far recording from 12 m. The
        // gun's id goes as rid, not id: an id marks your own gun there, its empties and the rest pulled down. Suppressed or not: m.q, as the foes hear it)
        const d = G.player.pos.distanceTo(V(...m.a)), vol = Math.max(0.05, 0.8 - d / 80);
        if (m.snd) { if (m.pj && m.snd !== 'nail') G.sfx.launcher(m.snd); else G.sfx.gun(m.snd, { vol, suppressed: !!m.q, auto: !!m.au, rid: m.gi, rar: m.gr }); }
      } catch (e) { /* a sound that cannot be played is not worth an error */ }
    }
    if (K.role === 'host') for (const o of K.players.keys()) if (o && o !== m.i) K.net.send(o, m);
  };

  // ---------------- falling ----------------
  // No restart of the area here: a soul lantern brings you back where you stand after a moment; without one you watch until the next area. Everyone down = the run ends.
  K.onDown = function () {
    const P = G.player;
    G.sfx.death();
    G.weapons.hidden(true);
    K.sendSelf();
    if (P.revives > 0) {
      K.msg(`倒れた — 魂の灯火で復活する（残り ${P.revives}灯）`);
      setTimeout(() => { if (P.dead && K.live) K.rise(P.pos, P.stats.maxHp, true); }, 3000);
    } else K.msg('倒れた — 仲間に起こしてもらうか、次のエリアで復帰する');
  };
  K.rise = function (pos, hp, lantern) {
    const P = G.player;
    if (lantern) P.revives--;
    P.dead = false; P.deathT = 0; P.pos.copy(pos); P.pos.y += 0.05; P.vel.set(0, 0, 0); G.world.depenetrate(P.pos, P.hw, P.height);
    P.hp = hp; P.invulnT = 3; P.st = {}; P.grapple.state = 'none'; P.pileState = null;
    GM().state = 'playing'; GM().deathFrozen = false;
    G.weapons.hidden(false);
    G.sfx.heal(); G.ui.showHud(true);
  };
  // (rejoin: a guest cut off is offered the way back into the same room, with what it carried - the host keeps it by name, host.js K.saved)
  K.ended = function (title, sub, rejoin) {
    K.live = false;
    const g = GM();
    g.state = 'modal'; G.input.exitLock();
    if (K.waitEl) K.waitEl.style.display = 'none';
    const b = K.backEl; b.style.display = 'flex'; b.onclick = null;
    const rj = rejoin && K.role === 'guest' && K.code ? '<button id="coop-rejoin">入り直す</button>' : '';
    b.innerHTML = `<div class="cb-box"><b style="font-size:20px;color:#ffd27a">${title}</b><div>${sub || ''}</div>${K.statsHTML ? K.statsHTML() : ''}${rj}<button id="coop-quit">部屋を出る</button></div>`;
    document.getElementById('coop-quit').onclick = () => K.quit();
    if (rj) document.getElementById('coop-rejoin').onclick = () => K.rejoin();
  };
  // the page again, with only the line's own settings of this one (the test line and its delays) and, to go straight into a room, its code and the name
  const pageUrl = (room, host) => {
    const p = new URLSearchParams();
    for (const k of ['local', 'lat', 'jit']) if (qs.has(k)) p.set(k, qs.get(k));
    if (room) { p.set('room', room); if (host) p.set('host', '1'); p.set('name', K.name || ''); }
    return location.pathname + '?' + p.toString();
  };
  // leaving the room: the page is loaded again, without the room in its address - so it is not joined again (the browser's "leave this page?"
  // question is for solo runs, so it is switched off first)
  K.quit = function () { GM().debug = true; location.href = pageUrl(); };
  K.rejoin = function () { GM().debug = true; location.href = pageUrl(K.code, false); };
  // the host let this guest go while it was away
  K.handlers.gone = function () { if (K.role === 'guest' && K.live) K.ended('接続が途切れ、部屋から外れました', '入り直すと、持っていた物はそのままで戻れます', true); };
  // the other side is about to build an area (seconds without a word on a slow machine): it is waited for longer meanwhile
  // (e: the building is over and the usual wait holds again. Over means more than the area made: its shaders made too (_warming) and two frames drawn -
  // the first frames of a new area can hold a page for seconds more on a busy GPU. A page that draws no frames (put away) never says it: the 30 s run out)
  K.handlers.wt = function (m, from) { const rp = K.players.get(from); if (rp) rp.waitT = m.e ? 0 : performance.now() + 30000; };
  K.building = function () {
    if (!K.live || !K.net) return;
    K.send({ t: 'wt' });
    const n = (K._wtN = (K._wtN || 0) + 1), g = GM();
    const done = () => { if (n === K._wtN && K.net) K.send({ t: 'wt', e: 1 }); };
    const look = () => { if (n !== K._wtN) return; if (g._warming || g.transitioning) { setTimeout(look, 250); return; } requestAnimationFrame(() => requestAnimationFrame(done)); };
    setTimeout(look, 0);
  };

  // ---------------- the loop around the game's own ----------------
  // the solo game stops while a menu is open; here the others are still fighting, so the world goes on (without your keys)
  function clearKeys() {
    const I = G.input;
    for (const k of Object.keys(I.keys)) I.keys[k] = false;
    for (const k of Object.keys(I.pressed)) delete I.pressed[k];
    I.mouse = [false, false, false, false, false]; I.mpressed = [false, false, false, false, false]; I.wheel = 0;
  }
  K.clearKeys = clearKeys;
  const stopped = (s) => s === 'paused' || s === 'modal' || s === 'resuming';
  let last = 0, netT = 0, lastWatch = 0;
  function tick(now) {
    const dt = Math.min(0.1, (now - last) / 1000); last = now;
    K._fN = (K._fN || 0) + 1; if (now - (K._fT0 || 0) > 2000) { K.fps = Math.round(K._fN * 1000 / (now - (K._fT0 || now - 2000))); K._fN = 0; K._fT0 = now; }
    if (!K.live) return;
    const g = GM();
    try {
      if (!g._warming && g.run && stopped(g.state)) { clearKeys(); g.step(Math.min(0.05, dt)); }
      // a position gone wrong must not take the player out of the run: back to the last safe ground
      { const P = G.player;
        if (g.run && !Number.isFinite(P.pos.x + P.pos.y + P.pos.z + P.vel.x + P.vel.y + P.vel.z)) {
          console.warn('coop: player position lost', JSON.stringify({ pos: P.pos, vel: P.vel, pullT: P.pullT, pullSpd: P.pullSpd, pullDir: P.pullDir, dragT: P.dragT, liftVy: P.liftVy, safe: P.lastSafe, stage: g.stage, area: g.area }));
          K.lostPos = (K.lostPos || 0) + 1;
          P.pos.copy(Number.isFinite(P.lastSafe.x + P.lastSafe.y + P.lastSafe.z) ? P.lastSafe : G.world.spawn || V(0, 1, 0)); P.vel.set(0, 0, 0);
        } }
      updateBodies(dt);
      netT -= dt;
      if (netT <= 0) {
        netT = 0.05;
        K.sendSelf();
        if (K.onNet) K.onNet(0.05);
      }
      if (K.onFrame) K.onFrame(dt);
      hud();
      updateBack();
      unstick(dt);
      // (once a second of real time: a page whose frames hardly come still looks every second)
      if (performance.now() - lastWatch >= 1000) { watchPeers(); K._pgT = (K._pgT || 0) + 1; if (K._pgT % 2 === 0) K.send({ t: 'pg', ts: performance.now() }); }
    } catch (e) { console.error(e); }
  }
  // Another player can take the area on while a screen of yours is up, so the game's state can end up saying "a screen is open" with nothing on the screen, and then no
  // menu or inventory will open. Whatever the cause, that state does not last.
  let lostT = 0;
  function unstick(dt) {
    const g = GM(), scr = document.querySelector('#screens > *');
    const lost = (g.state === 'buff' && !document.querySelector('#screens .card') && !G.InvUI.isOpen()) || (g.state === 'inv' && !G.InvUI.isOpen()) || ((g.state === 'modal' || g.state === 'paused') && !scr);
    lostT = lost ? lostT + dt : 0;
    if (lostT > 0.8) { lostT = 0; g.state = 'playing'; G.ui.clearScreen(); g.resume(); }
  }
  // (a phone has neither of those keys)
  const coopHint = () => (document.documentElement.classList.contains('m') ? '' : G.K('ping') + ': ピン　Enter: チャット　') + '倒れた仲間の横で ' + G.K('interact') + ' 長押し: 起こす';
  function loop(now) { requestAnimationFrame(loop); tick(now); }
  // a tab that is not on screen gets no animation frames: the host still has to run the world for the others
  setInterval(() => {
    if (!K.live || !GM().run) return;
    const now = performance.now(), el2 = Math.min(1, (now - last) / 1000);
    if (el2 < 0.25) return;
    const g = GM();
    if (!g._warming && !stopped(g.state)) { try { clearKeys(); g.step(0.05, Math.max(1, Math.round(el2 / 0.05))); } catch (e) { console.error(e); } }
    tick(now);
  }, 100);
  function updateBack() {
    const g = GM(), I = G.input;
    const want = K.live && g.state === 'playing' && !I.locked && !K.noBack && !G.InvUI.isOpen();
    const b = K.backEl;
    if (want && b.style.display !== 'flex') {
      b.innerHTML = '<div class="cb-box"><b>クリックで戦闘に戻る</b><button id="coop-quit">部屋を出る</button></div>';
      b.style.display = 'flex';
      b.onclick = (e) => { if (e.target.id === 'coop-quit') { K.quit(); return; } b.style.display = 'none'; I.requestLock(); };
    } else if (!want && b.style.display === 'flex' && K.live) b.style.display = 'none';
  }
  // How long one is heard nothing from before being let go: a guest 8 s (it can come back in with what it carried); the host 20 s, as everyone's
  // run ends with it. 30 s more while the other side said it builds an area (K.building).
  const GUEST_WAIT = 8000, HOST_WAIT = 20000;
  function watchPeers() {
    const now = performance.now();
    // (this page itself did not run for a while - its own area being built, its tab put away, a phone on another app: what came meanwhile is still
    // waiting to be read, so nobody's silence is counted over that time. Without this, a host that built an area for some seconds let go every guest at once)
    if (now - lastWatch > 3000) for (const rp of K.players.values()) rp.seen = Math.max(rp.seen, now);
    lastWatch = now;
    // (a guest only hears the host directly: the other guests come and go by the host's word)
    for (const rp of [...K.players.values()]) {
      if (rp.id === K.id || (K.role !== 'host' && rp.id !== 0)) continue;
      const q = now - rp.seen, lim = (rp.id === 0 ? HOST_WAIT : GUEST_WAIT) + (rp.waitT > now ? 30000 : 0);
      if (q > lim) { console.warn('coop: no word from ' + rp.name + ' for ' + Math.round(q / 1000) + ' s: let go'); K.drop(rp.id); }
    }
    // a guest says so while the host is quiet
    if (K.role === 'guest' && K.waitEl) {
      const h0 = K.players.get(0), q = h0 ? now - h0.seen : 0, show = K.live && q > 3000;
      if (show) K.waitEl.textContent = `ホストからの応答を待っています…（${Math.round(q / 1000)}秒）`;
      K.waitEl.style.display = show ? 'block' : 'none';
    }
  }
  K.drop = function (id) {
    const rp = K.players.get(id); if (!rp) return;
    K.players.delete(id);
    if (rp.body) G.scene.remove(rp.body.root);
    if (K.role === 'guest') {
      if (K.live) K.ended('ホストとの接続が切れました', '周回は終了します', true);
      else { const body = K.lobbyEl.querySelector('#cl-body'); body.innerHTML = '<button id="cl-back">↩ ロビーに戻る</button>'; body.querySelector('#cl-back').onclick = () => K.quit(); K.lobbyErr('ホストとの接続が切れました'); }
      return;
    }
    K.msg(`${rp.name} が抜けた`);
    if (K.onLeave) K.onLeave(rp);
    K.send({ t: 'left', i: id, r: roster() });
    if (!K.live) roomScreen();
  };
  K.handlers.left = function (m) { const rp = K.players.get(m.i); if (rp) { K.players.delete(m.i); if (rp.body) G.scene.remove(rp.body.root); K.msg(`${rp.name} が抜けた`); if (!K.live) roomScreen(); } };

  // ---------------- lobby ----------------
  function lobby() {
    const box = el('div', 'coop-lobby', `<div class="cl-box"><h2>CO-OP</h2><div id="cl-body"></div><div class="cl-err" id="cl-err"></div></div>`);
    K.lobbyEl = box;
    const body = box.querySelector('#cl-body'), err = (t) => { box.querySelector('#cl-err').textContent = t || ''; };
    const join = (qs.get('join') || '').toUpperCase();
    const name0 = (() => { try { return localStorage.getItem('abyss_coop_name') || ''; } catch (e) { return ''; } })();
    body.innerHTML = `<div style="display:flex;flex-direction:column;gap:10px">
      <label>名前<input id="cl-name" maxlength="12" value="${G.U.esc(name0)}" placeholder="名前"></label>
      <button id="cl-host">部屋を作る</button>
      <div class="cl-row"><input id="cl-code" maxlength="5" placeholder="部屋コード" value="${G.U.esc(join)}" style="text-transform:uppercase"><button id="cl-join">参加する</button></div>
      <div class="cl-note">最大${K.MAX}人。ホストのPCで世界が動きます。ソロのセーブデータとは別に動き、途中保存はありません。</div>
      <button id="cl-solo">↩ ソロのタイトルへ戻る</button></div>`;
    const nm = () => { const v = (body.querySelector('#cl-name').value || '').trim() || 'プレイヤー'; try { localStorage.setItem('abyss_coop_name', v); } catch (e) { /* no storage */ } return v; };
    body.querySelector('#cl-solo').onclick = () => { location.href = 'index.html'; };
    body.querySelector('#cl-host').onclick = () => K.open(N().code(), true, nm());
    body.querySelector('#cl-join').onclick = () => { const c = body.querySelector('#cl-code').value.trim().toUpperCase(); if (c.length !== 5) { err('5文字の部屋コードを入れてください'); return; } K.open(c, false, nm()); };
    K.lobbyErr = err;
  }
  const N = () => window.CoopNet;
  // the difficulties on offer are the ones the solo save has unlocked (the host picks; the others see the choice)
  K.diff = { id: 'normal', lv: 0 };
  K.ff = true;
  const diffName = (d) => (d.id === 'extra' ? G.Run.DIFFS.extra.name + d.lv : G.Run.DIFFS[d.id].name);
  function roomScreen() {
    const body = K.lobbyEl.querySelector('#cl-body'), R = G.Run, host = K.role === 'host';
    const names = [...K.players.values()].map((p) => `<div>・${G.U.esc(p.name)}${p.id === 0 ? '（ホスト）' : ''}</div>`).join('');
    const ids = ['easy', 'normal', 'hard'].concat(R.unlocked('extra', 1) ? ['extra'] : []);
    const ffBox = host ? `<label style="flex-direction:row;align-items:center;gap:6px"><input type="checkbox" id="cl-ff"${K.ff ? ' checked' : ''}>仲間の投擲物でダメージを受ける</label>` : `<div class="cl-note">仲間の投擲物のダメージ: ${K.ff ? 'あり' : 'なし'}</div>`;
    const dif = host
      ? `<div class="cl-note">難易度</div><div class="cl-diff" style="grid-template-columns:repeat(${ids.length},1fr)">${ids.map((id) => `<button data-d="${id}" class="${K.diff.id === id ? 'on' : ''}" style="--dc:${R.DIFFS[id].col}">${R.DIFFS[id].icon} ${R.DIFFS[id].name}</button>`).join('')}</div>`
        + (K.diff.id === 'extra' ? `<div class="cl-xl"><button data-x="-1">◀</button><b>エクストラ ${K.diff.lv}</b><button data-x="1">▶</button></div>` : '')
      : `<div class="cl-note">難易度: <b style="color:${R.DIFFS[K.diff.id].col}">${diffName(K.diff)}</b>（ホストが選びます）</div>`;
    body.innerHTML = `<div style="display:flex;flex-direction:column;gap:10px"><div class="cl-note">部屋コード</div><div class="cl-code">${K.code}</div>${host ? '<button id="cl-link">招待リンクをコピー</button>' : ''}<div>${names}</div>${dif}${ffBox}<div class="cl-note">クラス（自分で選びます）</div><div class="cl-diff" style="grid-template-columns:repeat(3,1fr)">${G.Classes.LIST.map((c) => `<button data-k="${c.id}" class="${G.Classes.last() === c.id ? 'on' : ''}" style="--dc:${c.col}">${c.icon} ${c.name}</button>`).join('')}</div>`
      + (host ? `<button id="cl-start"${K.players.size < 2 && !qs.has('solo') ? ' disabled' : ''}>開始する</button>` : '<div class="cl-note">ホストの開始を待っています…</div>') + '</div>';
    const b = body.querySelector('#cl-start');
    if (b) b.onclick = () => K.begin();
    const fb = body.querySelector('#cl-ff');
    if (fb) fb.onchange = () => { K.ff = fb.checked; K.send({ t: 'diff', d: K.diff, ff: K.ff }); };
    const lk = body.querySelector('#cl-link');
    if (lk) lk.onclick = () => { const u = location.origin + location.pathname + '?join=' + K.code; const done = () => { lk.textContent = 'コピーしました'; setTimeout(() => { lk.textContent = '招待リンクをコピー'; }, 1500); }; if (navigator.clipboard) navigator.clipboard.writeText(u).then(done, () => { lk.textContent = u; }); else lk.textContent = u; };
    body.querySelectorAll('[data-k]').forEach((e) => { e.onclick = () => { G.Classes.remember(e.dataset.k); roomScreen(); }; });
    body.querySelectorAll('[data-d]').forEach((e) => { e.onclick = () => { K.diff = { id: e.dataset.d, lv: e.dataset.d === 'extra' ? Math.max(1, Math.min(K.diff.lv || R.maxExtra(), R.maxExtra())) : 0 }; K.send({ t: 'diff', d: K.diff, ff: K.ff }); roomScreen(); }; });
    body.querySelectorAll('[data-x]').forEach((e) => { e.onclick = () => { const n = K.diff.lv + (+e.dataset.x); if (n >= 1 && n <= R.maxExtra()) { K.diff = { id: 'extra', lv: n }; K.send({ t: 'diff', d: K.diff, ff: K.ff }); roomScreen(); } }; });
  }
  K.handlers.diff = function (m) { K.diff = m.d; if (m.ff !== undefined) K.ff = m.ff; roomScreen(); };
  K.open = function (code, isHost, name) {
    // (the game is wrapped for a room once, at the first try: a second try - after a wrong code, a refusal, a broker that did not answer -
    // starts over on a fresh page instead of wrapping it all again)
    if (K._opens) { K.name = name; GM().debug = true; location.href = pageUrl(code, isHost); return; }
    K._opens = 1;
    K.code = code; K.name = name; K.role = isHost ? 'host' : 'guest';
    const lat = +qs.get('lat') || 0, jit = +qs.get('jit') || 0;
    const t = K.net = qs.has('local') ? N().local(code, isHost, { lat, jit }) : N().peer(code, isHost);
    t.onmsg = onMsg;
    // (net.js reports only what keeps the room from being reached; once in, a broker's trouble is no reason to stop - the lines between players stand)
    t.onerror = (m) => { if (K.live) { K.msg('⚠ ' + m); return; } K.lobbyErr(m); };
    if (!isHost) {
      // (a host that never answers - gone, stuck, or a line that opened to nobody)
      setTimeout(() => { if (K.role === 'guest' && !K._inRoom && K.net) { K.lobbyErr('ホストから応答がありません（部屋コードを確かめるか、しばらくしてから試してください）'); try { K.net.close(); } catch (e) { /* gone */ } K.net = null; } }, +qs.get('jw') || 25000);
    }
    t.onleave = (id) => K.drop(id);
    if (isHost) {
      K.id = 0; K.addPlayer(0, name);
      t.onopen = () => roomScreen();
      t.onpeer = (id) => { K.addPlayer(id, '…'); };
      K.installHost();
      K.installBossObjHost();
    } else {
      t.onpeer = () => K.send({ t: 'hi', v: window.COOP_VER, name });
      K.lobbyErr('接続中…');
      K.installGuest();
      K.installBossObjGuest();
    }
    K.installSync();
    K.installFx();
    K.installTeam();
    if (K.installDuel) K.installDuel();
  };
  K.handlers.hi = function (m, from) {
    const rp = K.players.get(from); if (!rp) return;
    if (m.v !== window.COOP_VER) { K.send({ t: 'no', why: 'ゲームのバージョンが違います。ページを再読み込みしてください' }, from); K.players.delete(from); return; }
    // the same name coming in while its old line has gone quiet: the same player back from a reload, not a fourth one (the old place is let go first,
    // or a full room of three turns its own member away until the old line times out). A member that is still talking is never taken for it.
    const old = [...K.players.values()].find((p) => p.id && p.id !== from && p.name === m.name && performance.now() - p.seen > 2000);
    if (old) K.drop(old.id);
    if (K.players.size > K.MAX) { K.send({ t: 'no', why: '部屋が満員です' }, from); K.players.delete(from); return; }
    rp.name = m.name;
    for (const o of K.players.keys()) if (o && o !== from) K.send({ t: 'roster', r: roster() }, o);
    K.send({ t: 'room', id: from, r: roster(), d: K.diff, ff: K.ff }, from);
    if (K.live) { K.feed(`${G.U.esc(m.name)} が参加した`, true); K.lateJoin(from, m.name); } else roomScreen();
  };
  K.handlers.roster = function (m) {
    if (K.live) { for (const [id, nm] of m.r) if (!K.players.has(id)) { K.addPlayer(id, nm); K.feed(`${G.U.esc(nm)} が参加した`, true); } return; }
    K.players.clear(); for (const [id, nm] of m.r) K.addPlayer(id, nm); roomScreen();
  };
  K.handlers.no = function (m) { if (K.live || !K.net) return; K.lobbyErr(m.why); K.net.close(); K.net = null; };
  K.handlers.room = function (m) {
    K.id = m.id; K._inRoom = true; K.diff = m.d || K.diff; if (m.ff !== undefined) K.ff = m.ff;
    K.players.clear();
    for (const [id, nm] of m.r) K.addPlayer(id, nm);
    K.lobbyErr('');
    roomScreen();
  };
  // both sides, when the run begins
  K.started = function () {
    K.lobbyEl.style.display = 'none'; K.live = true;
    for (const rp of K.players.values()) rp.seen = performance.now();
    K.hudEl.style.display = '';
    K.feed && K.feed(coopHint(), true);
  };

  function start() {
    const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    K.hudEl = el('div', 'coop-hud'); K.hudEl.style.display = 'none';
    K.backEl = el('div', 'coop-back');
    K.msgEl = el('div', 'coop-msg');
    K.waitEl = el('div', 'coop-wait');
    // your own falling: the world must not stop behind a death screen
    GM().playerDied = function () { K.onDown(); };
    // the title screens have no place here: back to the title means back to the lobby
    GM().toTitle = function () { K.live = false; K.quit(); };
    // your shots are drawn on the others' screens (a line from you along your aim, a few per second at most)
    const sh = G.weapons.shoot;
    let shotT = 0, heard = null, loud = null;
    // what solo's W.shoot tells the foes of your shot (enemies.js E.heardShot: the muzzle, the kind of gun, suppressed or not) goes out with it, so the
    // host's foes hear a guest's shots too (host.js K.remoteShot). Of the shots between two messages the loudest is sent.
    const hs = G.enemies.heardShot;
    if (hs) G.enemies.heardShot = function (pos, arch, quiet) { if (K.own > 0) heard = { p: pos.clone(), arch, quiet: !!quiet }; return hs.call(this, pos, arch, quiet); };
    G.weapons.shoot = function (w, st) {
      K.own++; heard = null;
      let r; try { r = sh.call(G.weapons, w, st); } finally { K.own--; }
      if (heard && (!loud || (loud.quiet && !heard.quiet))) loud = heard;
      const now = performance.now();
      if (K.live && now - shotT > 110) {
        shotT = now;
        const P = G.player, c = G.camera, d = V(0, 0, -1).applyQuaternion(c.quaternion), a = P.chestPos().add(d.clone().multiplyScalar(0.6)), b = a.clone().addScaledVector(d, st && st.proj ? 12 : 45);
        const m = { t: 'sh', i: K.id, a: K.vec(a), b: K.vec(b), snd: st && st.sound || '', pj: st && st.proj ? 1 : 0 };
        // (the gun, for its own recording on the others' screens: a named one has one of its own; and fast fire)
        if (w && w.def) { m.gi = w.def.id; m.gr = w.def.rarity; }
        if (st && (st.auto || st.autoShot)) m.au = 1;
        if (loud) { m.ar = loud.arch || ''; m.q = loud.quiet ? 1 : 0; m.m = K.vec(loud.p); m.o = K.vec(P.pos); loud = null; }
        K.send(m);
      }
      return r;
    };
    // a menu does not freeze the others: the game's own refusal to hurt you while a screen is up is lifted
    const dp = G.combat.damagePlayer;
    G.combat.damagePlayer = function (a, i) {
      const g = GM(), s0 = g.state;
      if (K.live && (s0 === 'paused' || s0 === 'buff' || s0 === 'resuming' || s0 === 'modal')) { g.state = 'playing'; try { return dp.call(G.combat, a, i); } finally { if (g.state === 'playing') g.state = s0; } }
      return dp.call(G.combat, a, i);
    };
    const up = G.ui.pause;
    G.ui.pause = function () { up.call(G.ui); const p = document.querySelector('#screens .panel'); const q = document.querySelector('#p-quit'); if (q) q.textContent = '🚪 部屋を出る'; if (p) p.insertAdjacentHTML('beforeend', '<div style="margin-top:8px;font-size:11px;color:#c9a070">協力プレイ中は、メニューを開いている間も時間が止まりません。<br>' + coopHint() + '</div>' + (K.statsHTML ? K.statsHTML() : '')); };
    const pu = G.player.update;
    G.player.update = function (dt) { if (this.dead) clearKeys(); return pu.call(this, dt); };
    // the item wheel slows the foes in solo; here the foes are everyone's, so it does not
    const tf = G.ui.timeFx;
    G.ui.timeFx = function (k, dt) {
      const g = GM();
      if (K.live && G.abilities.wheelOpen && G.abilities.wheelOpen()) { const slow = g.chronoT > 0 ? g.chronoSlow || 0 : 0; g.enemyTimeScale = 1 - slow; }
      return tf.call(G.ui, k, dt);
    };
    lobby();
    last = performance.now();
    requestAnimationFrame(loop);
    const auto = qs.get('room');
    if (auto) K.open(auto, qs.has('host'), qs.get('name') || (qs.has('host') ? 'H' : 'G'));
  }
  // (the rest of js/coop and the wire must be in before the lobby opens: a room in the address is opened at once and needs every part)
  const ready = () => window.CoopNet && K.installHost && K.installGuest && K.installSync && K.installFx && K.installTeam && K.installBossObjHost && K.installBossObjGuest && K.buildBody;
  const wait = () => { if (G.game && G.game.state === 'title' && ready()) start(); else setTimeout(wait, 100); };
  // (loaded after the page has finished loading - put in later by a script - it starts at once: the load event is long past)
  if (document.readyState === 'complete') wait(); else window.addEventListener('load', wait);
})();
