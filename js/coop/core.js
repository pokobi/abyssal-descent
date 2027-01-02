'use strict';
// Co-op, the part both sides share: the room, the other players (position, body, HUD line), what happens when someone falls, and the loop that keeps the world
// running while a menu is open. Everything here wraps the solo game from the outside: nothing in js/*.js knows about any of this. The page loads it always,
// and until a friend comes (or you go to one) none of it acts: alone, the game is the solo game. The room is opened at the first friend's knock
// (CoopNet.admit, below) and its wraps are put on then; most of them act only while a shared run is under way (K.live).
// One host runs the real game; guests run their own player and a puppet of the host's enemies and guardians (see host.js, client.js).
(function () {
  const K = (G.Coop = { role: null, id: 0, name: '', players: new Map(), pend: new Map(), swap: null, live: false, MAX: 3, rdy: false, lateInfo: null, own: 0 });
  K.FOLLOW = 14; // (how quickly a player is drawn up to where they were last told to be: of the way that is left, a second)
  const V = G.U.V;
  const GM = () => G.game;
  const qs = new URLSearchParams(location.search);
  // (the lobby's own look, and that of the screens over the game - back to the fight, the line cut, the end: lobby.js)
  const CSS = `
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
  html.m #hud-L #coop-hud{position:static;gap:9px;margin-top:calc(var(--pu)*10);zoom:calc(var(--pu)/1px)}
  html.m #coop-hud .ch-p{width:104px;padding:0;background:none;border:0;box-shadow:none}html.m #coop-hud .ch-ic,html.m #coop-hud .ch-ping,html.m #coop-hud .ch-b b,html.m #coop-hud .ch-row:not(.ch-t){display:none}
  html.m #coop-hud .ch-nm{font:500 11.5px/1.2 var(--serif);color:#ece4d2}html.m #coop-hud .ch-b{height:3.5px;margin-top:3px;border:0;border-radius:2px;background:rgba(255,248,232,.22)}
  html.m #coop-hud .ch-b i{background:#9fd18a}html.m #coop-hud .ch-p.low .ch-b i{background:#ee6f5a}html.m #coop-hud .ch-row{margin-top:3px;font-size:10.5px}
  html.m #coop-marks{zoom:.66}html.m #coop-gate,html.m #coop-rv,html.m #coop-msg,html.m #coop-spec{zoom:.7}
  html.m #coop-chat{right:auto;left:50%;transform:translateX(-50%);bottom:auto;top:calc(var(--u)*62);width:48vw;align-items:center;zoom:.7}
  #interact-panel .ip-note .coop-own{color:#b9ad93;font-weight:500}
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
  // players are against each other just now (versus.js, which sets it): what one gives a team-mate is not given
  K.boutOn = () => false;
  // (lr: the room's classes and who is ready, before the run - K.lobbyTick)
  const gone = {}, FROM_HOST = { no: 1, room: 1, roster: 1, left: 1, diff: 1, gone: 1, lr: 1, ar: 1, sg: 1, aw: 1, dw: 1, ga: 1, gx: 1, sl: 1, vsg: 1, hm: 1, tv: 1, csa: 1, evk: 1, evt: 1, evl: 1, crs: 1, bch: 1, bleft: 1, chpay: 1, bfl: 1, grs: 1 }; // (bch: the guardian's chests and whose each is, bleft: what a fallen one left in its hall, chpay: a chest's coins still owed to you, grs: the graves still shut, sync.js; bfl: how the last field stands, client.js; evk / evt / evl: the people of an encounter, event.js; csa: whose boons lie on the foes and the areas, toll.js; ar: the lift chamber's state, coop/arrival.js; sg: a fight against the clock, coop/arena2.js; aw / ga / gx: the way back after a cut line, dw: whom everyone down waits for, coop/back.js; sl: the host picks a record, hall.js; vsg: the bouts between players, versus.js; tv: the warnings on the floor as they move, fxsync.js)
  // what one waiting to come into a run under way may say: its class, that it comes in, that it goes (K.pend)
  const PEND_SAYS = { ls: 1, lj: 1, bye: 1, ch: 1 }; // (ch: the chat goes both ways while it waits - team.js)
  // What some kinds cannot do without, and what it must be (a: a list, o: an object, s: a word, n: a number): a message without it is let be
  // quietly - a page of another make, or a message cut short, is no reason for an error
  const SHAPE = { hit: { h: 'a' }, prr: { d: 'o' }, eng: { k: 's' }, mdh: { to: 'a' }, tsu: { a: 'a' }, rel: { n: 'n' }, cr: { s: 'n', d: 'n' }, crs: { s: 'n', d: 'n' }, dd: { a: 'a' }, mvx: { g: 'a' }, ss: { a: 'a' }, ps: { a: 'a' }, sn: { a: 'a' }, xs: { a: 'a' }, ax: { a: 'a' }, gtq: { gid: 'n' }, gy: { gid: 'n' }, gf: { gid: 'n', n: 'n' }, es: { a: 'a' }, s: { e: 'a' }, kick: { v: 'a' }, pfx: { o: 'o' },
    zn: { a: 'a' }, bm: { a: 'a' }, tg: { a: 'a' }, tl: { a: 'a' }, tv: { m: 'a', e: 'a' }, bleft: { a: 'a' }, chpay: { l: 'a' }, mc: { i: 'n' }, bstart: { id: 's' }, bo: { d: 'o' }, bn: { r: 'a' }, copen: { id: 's' }, ctake: { id: 's' }, cgive: { id: 's', it: 'a' }, cs: { id: 's', d: 'o' },
    cset: { id: 's', d: 'o' }, ar: { o: 'a' }, sh: { a: 'a', b: 'a' }, fx: { e: 'a' }, dmg: { a: 'n' }, gd: { p: 'a' }, gw: { gid: 'n' }, mk: { p: 'a' }, wv: { w: 'n', n: 'n' }, dcr: { a: 'n' }, aw: { a: 'a' }, dw: { a: 'a', g: 'a' }, ga: { n: 'n', m: 'n' }, czp: { d: 'o' },
    vsg: { ph: 's', n: 'n', w: 'a' }, vsh: { n: 'n', to: 'n', h: 'a', c: 'a' }, vsr: { n: 'n', to: 'n', h: 'a' }, vsd: { n: 'n', i: 'n' }, vst: { i: 'n', d: 'n' }, spv: { i: 'n', n: 'n', d: 'o', e: 'o' }, spq: { i: 'n', w: 'n' }, hm: { r: 'a' }, hmq: { w: 'n' }, vsq: { w: 'n' }, vsy: { n: 'n' }, vsw: { n: 'n', v: 'n' }, vsc: { n: 'n', to: 'n', c: 'a', l: 'n' }, vsp: { i: 'n', n: 'n', h: 'n', m: 'n' }, skb: { k: 'n', a: 'a', v: 'n' }, skw: { n: 'n', d: 'a', l: 'n' }, lnk: { a: 'a' }, udt: { n: 'a', o: 'a', d: 'a' }, cst: { b: 'o' }, csa: { a: 'a' }, evq: { i: 'n' }, evk: { i: 'n' }, evd: { i: 'n', r: 'n' }, evl: { i: 'n', l: 's' }, evt: { h: 'a', u: 'a', c: 'a' }, bch: { l: 'a' }, bfl: { a: 'n', tl: 'a', sg: 'a', sk: 'n' }, grs: { l: 'a' } };
  const IS = { a: Array.isArray, o: (v) => !!v && typeof v === 'object' && !Array.isArray(v), s: (v) => typeof v === 'string' && v.length > 0, n: (v) => Number.isFinite(v) };
  const fits = (m) => { const sh = SHAPE[m.t]; if (!sh) return true; for (const k in sh) if (!IS[sh[k]](m[k])) return false; return true; };
  const onMsg = (from, m) => {
    try {
      if (!m || typeof m !== 'object') return;
      const rp = K.players.get(from), pp = !rp && K.role === 'host' && K.pend.get(from);
      if (rp) rp.seen = performance.now();
      else if (pp) { pp.seen = performance.now(); if (!PEND_SAYS[m.t]) return; }
      // a guest the host let go (it was silent too long: a tab put away, a phone on another app) that still talks on the open line is told so,
      // once a second at most, so it can come back in (K.handlers.gone) instead of playing on alone
      else if (K.role === 'host' && from && K.live && m.t !== 'hi') { const n = performance.now(); if (!gone[from] || n - gone[from] > 1000) { gone[from] = n; K.net.send(from, { t: 'gone' }); } return; }
      // (what only the host says is not taken from a guest, nor the other way round: a guest's 'no' once closed the host's own line, and a 'room' or
      // 'roster' rewrote its list of players - one bad message took the whole room down)
      if (K.role === 'host' ? FROM_HOST[m.t] : m.t === 'hi') return;
      const h = K.handlers[m.t];
      if (!h || !fits(m)) return;
      h(m, from);
    } catch (e) { console.error(e); }
  };
  // (a word said within this page, as if it had come over the line: vsbot.js)
  K.hear = onMsg;
  // (with the HUD up, the word goes into the same short lines as the game's own toasts - the middle is one tier, ui.js UI.layoutCenter;
  // its box keeps the words all the same, and shows them itself where there is no HUD)
  K.msg = function (t) {
    const b = K.msgEl; b.textContent = t; clearTimeout(K._mt);
    const hud = G.ui && G.ui.el && G.ui.el.hud;
    if (hud && !hud.classList.contains('hidden') && G.ui.toast) { b.style.display = 'none'; G.ui.toast(t, 'coop'); return; }
    b.style.display = 'block'; K._mt = setTimeout(() => { b.style.display = 'none'; }, 3500);
  };

  // word from another player, heard (audio.js A.notice): 'come' asked of you, 'ok' it went through / one come in, 'out' one gone / turned
  // down, 'ring' the hall's bell of friends. The same kind twice within 0.6 s is heard once (one coming in is told by more than one line)
  const ntT = {};
  K.notice = function (kind) {
    const now = performance.now(); if (now - (ntT[kind] || -1e9) < 600) return; ntT[kind] = now;
    try { if (G.sfx && G.sfx.notice) G.sfx.notice(kind); } catch (e) { /* no sound now */ }
  };

  // ---------------- the people in the room ----------------
  K.addPlayer = function (id, name) {
    const rp = { id, name, pos: V(), vel: V(), to: V(), yaw: 0, pitch: 0, hp: 1, maxHp: 1, dead: false, rev: 0, seen: performance.now(), body: null, w: '', ps: 0, tb: '', mm: 0, gnd: 1, cr: 0, sp: 0, ads: 0, rl: 0, sw: 0, gd: 0, pl: 0, gr: 0, at: null, rtt: 0 };
    K.players.set(id, rp);
    return rp;
  };
  // Each one's colour goes by a place the host gives (K.cols: id -> 0 the host, 1-3 the guests, told with the list of names), not by the
  // number of the line: those only grow, and one who had come back a few times came in the host's own colour. A place is free again once
  // its player is gone; one who comes back takes its own again while it is free
  K.cols = { 0: 0 };
  const colWas = {};
  const colKey = (rp) => rp.addr || rp.pid || '';
  const colFree = (id, c) => c > 0 && ![...K.players.keys(), ...K.pend.keys()].some((o) => o && o !== id && K.cols[o] === c);
  function giveCol(rp) {
    const w = colWas[colKey(rp)];
    if (colFree(rp.id, w)) K.cols[rp.id] = w;
    else if (!colFree(rp.id, K.cols[rp.id])) K.cols[rp.id] = [1, 2, 3].find((c) => colFree(rp.id, c)) || (rp.id - 1) % 3 + 1;
    if (colKey(rp)) colWas[colKey(rp)] = K.cols[rp.id];
  }
  const readCol = (id, c) => { if (Number.isInteger(c) && c >= 0 && c <= 3) K.cols[id] = c; };
  // your own body while you are down: avatar.js draws none then, and you watch a teammate (team.js K.specCam) - it lies where you fell
  // as the others see it (body.js), a figure of its own
  let me = null;
  function myBody(dt) {
    const P = G.player, on = !!(K.live && P && P.dead && G.world && !(K.boutOn() && !K.boutIn(K.id))); // (one who only watches a bout has none in the room)
    if (!on) { if (me && me.body) me.body.root.visible = false; return; }
    if (!me) me = { id: K.id, name: '', pos: V(), vel: V(), to: V(), yaw: 0, pitch: 0, hp: 0, maxHp: 1, dead: true, rev: 0, body: null, w: '', ps: 0, tb: '', mm: 0, gnd: 1, cr: 0, sp: 0, ads: 0, rl: 0, sw: 0, gd: 0, pl: 0, gr: 0, at: null, rtt: 0 };
    me.id = K.id; me.pos.copy(P.pos); me.to.copy(P.pos); me.yaw = P.yaw; me.cls = P.cls; me.ar = G.ArmorLook ? G.ArmorLook.code(P.equip) : '';
    if (me.body && me.body.cls !== me.cls) { G.scene.remove(me.body.root); K.freeBody(me.body); me.body = null; }
    if (!me.body) { const C = G.Classes.BY[me.cls]; me.body = K.buildBody((C ? C.icon + ' ' : '') + (K.name || ''), C ? C.col : K.colOf(K.id), me.cls); }
    const b = me.body;
    if (b.root.parent !== G.scene) G.scene.add(b.root);
    b.root.position.copy(me.pos); b.root.rotation.y = me.yaw + Math.PI; b.root.scale.setScalar(1); b.root.visible = true;
    K.animBody(b, me, dt);
  }
  function updateBodies(dt) {
    myBody(dt);
    for (const rp of K.players.values()) {
      if (rp.id === K.id) continue;
      rp.pos.lerp(rp.to, Math.min(1, dt * K.FOLLOW));
      // (a body is dressed for its class: built again when the class becomes known / changes)
      if (rp.body && rp.cls && rp.body.cls !== rp.cls) { G.scene.remove(rp.body.root); K.freeBody(rp.body); rp.body = null; }
      if (!rp.body) { const C = G.Classes.BY[rp.cls]; rp.body = K.buildBody((C ? C.icon + ' ' : '') + rp.name, C ? C.col : K.colOf(rp.id), rp.cls); G.scene.add(rp.body.root); }
      else if (rp.body.root.parent !== G.scene) G.scene.add(rp.body.root);
      const b = rp.body;
      b.root.position.copy(rp.pos);
      rp.szv = G.U.damp(rp.szv || 1, rp.dead ? 1 : rp.sz || 1, 10, dt); if (Math.abs(rp.szv - 1) < 0.002 && !(rp.sz > 1)) rp.szv = 1; b.root.scale.setScalar(rp.szv);
      b.root.rotation.y = rp.yaw + Math.PI;
      // (one standing where you stand - both just come in at the same entrance - is not drawn around your eyes; one lying down is: your
      // eye comes down over its chest as you get it up)
      const cp = G.camera.position, inMe = !rp.dead && Math.hypot(cp.x - rp.pos.x, cp.z - rp.pos.z) < 0.6 && cp.y > rp.pos.y - 0.2 && cp.y < rp.pos.y + 2.4;
      b.root.visible = !!G.world && !inMe;
      K.animBody(b, rp, dt);
      // (the one you watch is named by the line at the foot of the screen, one who is down by the red mark over them: not over the head as well)
      { const w = !!(G.NUI && G.NUI.hud && G.NUI.hud.el) && (!!(K.Watch && K.Watch.id && K.Watch.id() === rp.id) || (rp.dead && !K.boutOn())); if (b._wat !== w) { b._wat = w; b.tag.visible = !w; } if (w) b.hpFg.visible = b.hpBg.visible = false; }
    }
  }
  K.updateBodies = updateBodies;
  const wname = (rp) => { const d = rp.mm ? G.MELEE_BY_ID[rp.w] : G.WEAPON_BY_ID[rp.w]; return d ? `${d.icon || '🗡'} ${d.name}` : ''; };
  function hud() {
    if (!K.hudEl) return;
    let h = '';
    for (const rp of K.players.values()) {
      if (rp.id === K.id) continue;
      const pct = Math.round(Math.max(0, Math.min(1, rp.hp / (rp.maxHp || 1))) * 100), col = K.colOf(rp.id);
      const tags = (K.boutOn() && !K.boutIn(rp.id) ? '<span class="ch-tag">👁 観戦</span>' : rp.dead ? '<span class="ch-tag" style="color:#ff9a80;border-color:#ff7a60">戦闘不能</span>' : '') + (rp.at ? '<span class="ch-tag">🚪 門で待機</span>' : '') + (rp.inHall ? '<span class="ch-tag">⬇️ 降下口</span>' : '') + (rp.stats && rp.stats.tr !== undefined ? `<span class="ch-tag">🎯 ${rp.stats.tr}</span>` : '');
      if (G.NUI && G.NUI.hud && G.NUI.hud.el && K.boutOn() && K.boutIn(rp.id)) continue; // (in a bout: at the top, across from the other - among the friends it read as one)
      if (G.NUI && G.NUI.hud && G.NUI.hud.el) { h += G.NUI.hud.mate({ name: rp.name || '?', col, hp: rp.hp, max: rp.maxHp, ms: rp.rtt, down: rp.dead && !(K.boutOn() && !K.boutIn(rp.id)), rev: K.boutOn() ? undefined : Math.max(0, rp.rev), tag: K.boutOn() && !K.boutIn(rp.id) ? '観戦' : rp.at ? '門で待機' : rp.inHall ? '降下口' : rp.stats && rp.stats.tr !== undefined ? rp.stats.tr + '点' : '' }); continue; }
      h += `<div class="ch-p${rp.dead && !(K.boutOn() && !K.boutIn(rp.id)) ? ' down' : pct < 30 ? ' low' : ''}" style="--pc:${col}"><div class="ch-top"><div class="ch-ic">${G.U.esc((rp.name || '?').slice(0, 1))}</div><div class="ch-nm">${G.U.esc(rp.name)}</div><div class="ch-ping">${rp.rtt ? rp.rtt + 'ms' : ''}</div></div>`
        + `<div class="ch-b"><i style="width:${pct}%"></i><b>${G.ui.hpN(Math.round(rp.hp))} / ${G.ui.hpN(Math.round(rp.maxHp))}</b></div>`
        + `<div class="ch-row"><span style="flex:1;min-width:0">${G.U.esc(wname(rp))}</span>${K.boutOn() ? '' : `<span>🪔×${Math.max(0, rp.rev)}</span>`}</div>${tags ? `<div class="ch-row ch-t">${tags}</div>` : ''}</div>`;
    }
    h += K.awayCards();
    if (K.hudEl._h !== h) { G.ui.put(K.hudEl, h); K.hudEl._h = h; } // (in place: a card being pointed at stays the same node)
  }
  // 不屈の城塞 on a team-mate within 8 m: a quarter off what you suffer (G.Classes.allyGuard, read by C.damagePlayer)
  G.Classes.allyGuard = function (at) { if ((!K.live && !K.players.size) || K.boutOn()) return false; for (const rp of K.players.values()) { if (rp.id === K.id || rp.dead || !rp.bz) continue; if (rp.to.distanceTo(at || G.player.pos) < 8) return true; } return false; };
  // what the hook is in, once it holds (player.js grapple.anchor): the collider (by its number, the same on every screen) and the point in
  // it - in the drawing that moves with it (1: a sliding door, a falling pillar), or off the collider's corner (0: a moving plate). The
  // others draw the line to that point of their own copy of it, so the line's end goes with it there (body.js K.hookEnd)
  const hookOn = (P) => {
    const gr = P.grapple, a = gr && gr.state === 'attached' && gr.anchor; if (!a || !a.c || a.c.idx === undefined) return 0;
    const v = a.o ? a.local : a.off; return [a.c.idx, a.o ? 1 : 0, +v.x.toFixed(3), +v.y.toFixed(3), +v.z.toFixed(3)];
  };
  K.sendSelf = function () {
    const P = G.player, W = G.weapons, f = (v) => +v.toFixed(2);
    const mm = P.meleeMode && P.melee, w = mm ? P.melee.id : W.handId();
    K.send({ t: 'p', i: K.id, x: f(P.pos.x), y: f(P.pos.y), z: f(P.pos.z), vx: +P.vel.x.toFixed(1), vy: +P.vel.y.toFixed(1), vz: +P.vel.z.toFixed(1), yaw: f(P.yaw), pt: f(P.pitch || 0),
      hp: Math.round(P.hp), mx: Math.round(P.stats.maxHp), d: P.dead ? 1 : 0, r: P.revives, dc: P.dead && G.game.lastCause || undefined,
      g: P.grounded ? 1 : 0, c: P.crouching || P.sliding || P.handsLow ? 1 : 0, rv: K.reviving && K.reviving() ? 1 : 0, pr: P.praying ? 1 : undefined, jt: P.jet || undefined, s: P.sprinting ? 1 : 0, a: Math.round((W.adsT || 0) * 10), w, m: mm ? 1 : 0,
      rl: !mm && G.DualBody && G.DualBody.loads() || (!mm && P.weapon && P.weapon.reloading ? 1 : 0), du: G.DualBody ? G.DualBody.word(K.attCode) : undefined, em: !mm && P.weapon && P.weapon.def.arch === 'carbine' ? 2 - G.Carbine.seen(P.weapon) || undefined : undefined, sw: mm && W.meleeBusy && W.meleeBusy() ? 1 + (W.ms.step || 0) : 0, mc: mm && G.Mace && G.Mace.stored() ? Math.round(G.Mace.stored() * 9) || undefined : undefined, gd: mm && W.guarding && W.guarding() ? 1 : 0,
      pl: P.pileState === 'charge' ? 1 : P.pileState === 'fall' ? 2 : 0, gr: P.grapple && (P.grapple.state === 'attached' || P.grapple.state === 'firing') ? 1 : 0,
      bl: (P.buffs.get('z_blades') || 0) * 2 + (P.bladesT > 0 ? P.bladesN || 6 : 0),
      // (影分身: how many stand beside it - body.js)
      sd: G.abilities.shadows ? G.abilities.shadows.list.length : undefined,
      hk: P.grapple && P.grapple.hook && (P.grapple.state === 'attached' || P.grapple.state === 'firing') ? [f(P.grapple.hook.x), f(P.grapple.hook.y), f(P.grapple.hook.z)] : 0,
      ha: hookOn(P),
      ps: (P.st.burn > 0 ? 1 : 0) | (P.st.poison > 0 ? 2 : 0) | (P.st.shock > 0 ? 4 : 0) | (P.st.slow > 0 ? 8 : 0) | (P.stats.invis > 0 || P.smokeT > 0 ? 16 : 0) | (P.wardT > 0 ? 32 : 0) | (P.elFrozen > 0 ? 64 : 0) | (P.temps.has('thornarmor') ? 128 : 0) | (P.buffs.get('z_orbs') ? 256 : 0),
      tb: [...P.temps.values()].filter((t) => t.icon).slice(0, 4).map((t) => t.icon).join(''), gl: G.PStatus.glowHex(P) || undefined, k: P.cls, bz: P.temps.has('ult_bastion') ? 1 : 0, sf: G.Classes.dashFull() ? 1 : 0, sz: P.size !== 1 ? f(P.size) : undefined,
      // (1 while 絨毯爆撃's throw is under way, 2 while サッチェルチャージ's is - the others' view of the arms: body.js)
      ub: P.satT !== undefined && G.game.time - P.satT >= 0 && G.game.time - P.satT < 1.2 ? 2 : P.ubT !== undefined && G.game.time - P.ubT >= 0 && G.game.time - P.ubT < 1.3 ? 1 : 0,
      // (just pushed off a wall, 壁ジャンプ: which side of the body it was on - 1 left, 2 right, 3 ahead, 4 behind: body.js)
      wj: P.wallLean && P.wallLean() > 0.12 ? (Math.abs(P.wj.r) > Math.abs(P.wj.f) ? (P.wj.r > 0 ? 1 : 2) : P.wj.f < 0 ? 3 : 4) : undefined,
      // (石壁: 1 while it is readied in the hands, 2 for a moment as it is set down - the others' view of the body: body.js. Said in every
      // message, so it is right again at once for one who joins, comes into the area or comes back on line)
      wa: P.wallAim ? 1 : P.wallSetT !== undefined && G.game.time - P.wallSetT >= 0 && G.game.time - P.wallSetT < 0.8 ? 2 : 0,
      // (a skill held or aimed, skillcast.js: 1 to 3 the step it has gathered to, 4 aimed at a spot, 7 サッチェルチャージ's bag held - the others' view of the arms: body.js)
      ch: P.castAim ? (P.castAim.id === 'ult_bandolier' ? 5 : P.castAim.id === 'ult_satchel' ? 7 : P.castAim.k === 'charge' ? (P.castAim.lv > 3 ? 6 : P.castAim.lv) : 4) : 0,
      // (1 while a beacon of the defence is being mended: the others' view of the arms, body.js)
      mb: G.Arena2 && G.Arena2.mending && G.Arena2.mending() ? 1 : 0,
      // (1 while the weapon in hand is looked over: gunlook.js, bodyidle.js)
      lk: G.GunLook ? +G.GunLook.looking() : 0,   // (1: looked over; turned in the hand: 2, and 3 every other round)
      // (作業用ロボット: how it stands, and the one that goes on alone: engrobot.js ER.word)
      rb: G.EngRobot ? G.EngRobot.word() : undefined,
      // (二輪兵: the machine ridden, and what it does: bikesync.js)
      bk: K.bikeWord ? K.bikeWord() : undefined,
      // (the armour worn, a letter a slot: the others' view of the body, armorlook.js)
      ar: G.ArmorLook ? G.ArmorLook.code(P.equip) : '',
      // (what is fitted to the gun in the hand, K.attCode: the others' view of it, body.js)
      gx: P.meleeMode ? K.attCode(P.melee && P.melee.atts) : P.weapon ? K.attCode(P.weapon.atts) : undefined,
      // (the last push or pull of the host's foes that is in this place and speed already: host.js countFx)
      fq: K._fxq || undefined });
  };
  // the attachments of a gun as a word, two letters each - its place in G.ATTACHMENTS -, and back: { slot: id }. One that is not known is left out
  K.attCode = (atts) => { let s = ''; for (const k in atts || {}) { const i = atts[k] ? G.ATTACHMENTS.findIndex((a) => a.id === atts[k]) : -1; if (i >= 0) s += i.toString(36).padStart(2, '0'); } return s || undefined; };
  K.attsOf = (s) => { const o = {}; for (let i = 0; i + 1 < (s || '').length; i += 2) { const a = G.ATTACHMENTS[parseInt(s.slice(i, i + 2), 36)]; if (a && a.slot) o[a.slot] = a.id; } return o; };
  K.handlers.p = function (m) {
    const rp = K.players.get(m.i); if (!rp || m.i === K.id) return;
    rp.to.set(m.x, m.y, m.z); rp.vel.set(m.vx, m.vy, m.vz); rp.yaw = m.yaw; rp.pitch = m.pt; rp.hp = m.hp; rp.maxHp = m.mx; rp.dead = !!m.d; rp.rev = m.r; rp.dc = typeof m.dc === 'string' ? m.dc.slice(0, 40) : '';
    rp.gnd = m.g; rp.cr = m.c; rp.praying = !!m.pr; rp.jet = m.jt > 0 && m.jt < 5 ? m.jt | 0 : 0; rp.sp = m.s; rp.ads = m.a / 10; rp.w = m.w; rp.mm = m.m; rp.rl = m.rl; rp.du = typeof m.du === 'string' ? m.du.slice(0, 60) : ''; rp.em = m.em === 1 || m.em === 2 ? m.em : 0; rp.sw = m.sw; rp.mc = m.mc | 0; rp.gd = m.gd; rp.pl = m.pl; rp.gr = m.gr; rp.ps = m.ps | 0; rp.tb = m.tb || ''; rp.gl = m.gl | 0; rp.hk = m.hk; rp.ha = m.ha || 0; rp.bl = m.bl | 0; rp.cls = m.k || rp.cls; rp.bz = m.bz | 0; rp.sf = m.sf | 0; rp.sz = m.sz || 1;
    if (m.fq && rp.fx && rp.fx.length) rp.fx = rp.fx.filter((f) => f.q > m.fq);
    rp.rb = Array.isArray(m.rb) ? m.rb : 0; if (K.bikeOf) K.bikeOf(rp, m.bk);
    rp.ub = m.ub | 0; rp.wj = m.wj | 0; rp.wa = m.wa | 0; rp.ch = m.ch | 0; rp.ar = typeof m.ar === 'string' ? m.ar : ''; rp.rvg = m.rv | 0; rp.mb = m.mb | 0; rp.sd = m.sd | 0; rp.lk = m.lk | 0; rp.gx = typeof m.gx === 'string' ? m.gx.slice(0, 16) : '';   // (rv: kneeling at a teammate who is down, getting them up; mb: mending a beacon - body.js)
    if (rp.first === undefined) { rp.first = 1; rp.pos.copy(rp.to); }
    if (K.role === 'host') for (const o of K.players.keys()) if (o && o !== m.i) K.net.send(o, m);
  };
  // a round trip now and then, shown beside each name
  K.handlers.pg = function (m, from) { K.send({ t: 'pn', ts: m.ts }, from); };
  K.handlers.pn = function (m, from) { const rp = K.players.get(from); if (rp) rp.rtt = Math.round(performance.now() - m.ts); };

  // A point in a message ([x, y, z]), or null when it is not one: a message of the wrong shape is let be, not thrown over
  K.v3 = (a) => (Array.isArray(a) && a.length >= 3 && Number.isFinite(a[0] + a[1] + a[2]) ? V(+a[0], +a[1], +a[2]) : null);
  // Someone else's gun, heard from where they stand (a), as a foe's gun is: the side, the fall-off and the far recording go by the place,
  // audio.js newShot. A little under one's own beside you, 0.8; the pump or the bolt worked after it only near by. The gun's id goes as rid,
  // not id: an id marks your own gun there, its empties and the rest pulled down. Suppressed or not: m.q, as the foes hear it.
  // Word of a gun comes at most every 110 ms, and a fast one has fired more than once in that time: n shots since the last word, g ms
  // apart. They are played g ms apart from here on (the next word comes as they are over): as many as were fired, at the gun's own pace,
  // and none once it stops. Words held up on the line are caught up with; what would be over 0.26 s behind is let go
  const gunNext = new Map();
  K.hearGun = function (m, a) {
    if (!m.snd) return;
    const one = () => {
      try { G.sfx.from(a, { hands: G.player.pos.distanceTo(a) < 25, who: m.i }, () => { if (m.pj && m.snd !== 'nail') G.sfx.launcher(m.snd, a); else G.sfx.gun(m.snd, { pos: a, vol: 0.8, suppressed: !!m.q, auto: !!m.au, rid: m.gi, rar: m.gr }); }); } catch (e) { /* a sound that cannot be played is not worth an error */ }
    };
    const n = Math.max(1, Math.min(12, m.n | 0)), g = Math.max(20, Math.min(300, +m.g || 100)), now = performance.now();
    let at = Math.min(now + 120, Math.max(now, gunNext.get(m.i) || 0));
    for (let k = 0; k < n && at - now < 260; k++, at += g) { const t = at; if (t - now < 8) one(); else setTimeout(() => { if (performance.now() - t < 90) one(); }, t - now); }
    gunNext.set(m.i, m.n ? at - g * 0.1 : now);
  };
  K.handlers.sh = function (m, from) {
    const a = K.v3(m.a), b = K.v3(m.b); if (!a || !b) return;
    // the host's foes hear a guest's shot (host.js)
    if (K.role === 'host' && K.remoteShot && from) { try { K.remoteShot(m, from); } catch (e) { console.error(e); } }
    if (m.i !== K.id) {
      const by = K.players.get(m.i), tip = by && G.DualBody ? G.DualBody.heard(by, m) : null; if (by && !tip) by[m.l ? 'shL' : 'shT'] = G.game.time;   // (the gun up again: body.js. One of two guns: from its own barrel, dualbody.js)
      if (tip) a.copy(tip);
      if (m.fl) {
        // (a flamethrower: the fire as weapons.js W.fireFlame throws it, out to its reach)
        const d = b.clone().sub(a), L = Math.max(1, d.length()); d.divideScalar(L);
        for (let i = 0; i < 5; i++) { const sp = 10 + Math.random() * 5, j = () => (Math.random() - 0.5) * 0.3; G.fx.flame.spawn(a.x, a.y, a.z, (d.x + j()) * sp, (d.y + j()) * sp + 0.5, (d.z + j()) * sp, L / sp * (0.7 + Math.random() * 0.4), 0.12, 1.4, 1.5, 1.0, 0.5, 0.9, -1.5, 1.2, 1.2, 0.35, 0.1); }
      } else if (!(G.MythicStage && G.MythicStage.remoteShot(m.gi, a.clone(), b.clone()))) G.fx.tracer(a.clone(), b.clone(), 0xffd080, 0.03, 0.09); // (a mythic's shot: its own trail, mythic_stage.js)
      K.hearGun(m, a);
      if (m.fl) { try { G.sfx.loopFrom('flame' + m.i, 'flame', a, 0.8); } catch (e) { /* nor this one */ } }   // (its roar, for as long as such words come)
    }
    if (K.role === 'host') for (const o of K.players.keys()) if (o && o !== m.i) K.net.send(o, m);
  };

  // ---------------- falling ----------------
  // No restart of the area here. Down, a soul lantern is yours to burn or keep: the key burns one and you stand up where you fell
  // (K.lantern; team.js reads the key and says so on the screen); left alone you wait for a teammate's hand - the lantern kept - or the
  // next area. (It used to burn by itself after 3 s.) Everyone down with no lantern left = the run ends. Everyone down with a lantern
  // left somewhere: nobody can get anybody up, so after a moment the host has the one with the most burn one (host.js checkWipe, 'lan').
  K.onDown = function () {
    const P = G.player;
    G.sfx.death();
    // (the world goes on: what the hands were at is put down with you - an item not yet in effect goes back into the bag, it was used up on one
    // who lay there, for nothing - and a leap or a lunge under way ends: it dragged the body on, and went off where it lay)
    try { P.beginHands('down'); P.leap = P.lunge = null; P.dragT = P.glideT = 0; } catch (e) { console.error(e); }
    G.weapons.hidden(true);
    // (down in the air: nobody could reach you there - you lie on the floor below, or where you last stood when there is none)
    try {
      const fl = G.world.floorBelow(P.pos.x, P.pos.y + 0.5, P.pos.z);
      if (fl > -50) { if (P.pos.y - fl > 0.3) P.pos.y = fl + 0.05; }
      else if (P.lastSafe && Number.isFinite(P.lastSafe.x + P.lastSafe.y + P.lastSafe.z)) { P.pos.copy(P.lastSafe); P.pos.y += 0.05; }
      P.vel.set(0, 0, 0); if (P.grapple) P.grapple.state = 'none';
    } catch (e) { console.error(e); }
    K.sendSelf();
    K._downAt = performance.now();
    const up = [...K.players.values()].some((p) => p.id !== K.id && !p.dead); // (is anyone left standing to get you up?)
    if (P.revives > 0) K.msg(`戦闘不能　${G.K('interact')} 魂の灯火で復活（残り ${P.revives}灯）${up ? '・仲間の蘇生も待てる' : ''}`);
    else K.msg('戦闘不能　仲間の蘇生か次のエリアで復帰');
  };
  // the lantern burned by your own hand (not in the first moment of the fall: a key held or hammered in the fight is not a choice)
  // (forced: everyone is down and this lantern is the one that burns - no key, no first moment to wait out)
  K.lantern = function (forced) {
    const P = G.player;
    if (!K.live || K.boutOn() || !P.dead || !(P.revives > 0) || (!forced && performance.now() - (K._downAt || 0) < 1200)) return false;
    K.rise(P.pos, P.stats.maxHp, true); K.msg(`${forced ? '全員が戦闘不能　' : ''}魂の灯火で復活（残り ${P.revives}灯）`);
    return true;
  };
  K.handlers.lan = function () { if (K.role !== 'host') K.lantern(true); };
  K.rise = function (pos, hp, lantern) {
    const P = G.player;
    if (lantern) { P.revives--; if (GM().run) GM().run.lanterns = (GM().run.lanterns || 0) + 1; } // (a lantern spent: the 功績 of a clear without one, meta.js)
    P.dead = false; P.deathT = 0; P.pos.copy(pos); P.pos.y += 0.05; P.vel.set(0, 0, 0);
    // (the floor it lay on gone meanwhile - a tile of the last field: up on the nearest that stands, not down into the void again)
    { const w = G.world, f = w.floorBelow(P.pos.x, P.pos.y + 0.5, P.pos.z); if (!(f > Math.max(-50, w.killY === undefined ? -50 : w.killY))) { const s = (w.fallSpotAt && w.fallSpotAt(P.pos)) || w.fallSpot; if (s) P.pos.copy(s); } }
    G.world.depenetrate(P.pos, P.hw, P.height);
    P.hp = hp; P.invulnT = 3; P.st = {}; P.grapple.state = 'none'; P.pileState = null;
    if (GM().state === 'dead' || !K.screenUp()) GM().state = 'playing'; // (a menu opened while down stays its own: it puts the play back when it is closed)
    GM().deathFrozen = false;
    G.weapons.hidden(false);
    G.sfx.heal(); G.ui.showHud(true);
    // (a lantern spent, and up by it, in this order: a line lost now is not one down again with the lantern gone. K.saveSoon: a guest's alone)
    if (lantern && K.live) { K.sendSelf(); if (K.saveSoon) K.saveSoon(); }
  };
  // What a run hands over, in one place, to one coming into it under way (a newcomer, one back after its line was lost, everyone as a
  // record is taken up together - host.js K.lateJoin).
  //   the run's own, the host's (K.runState): the area and its kind, the world's seed, the difficulty and its extra level, the old fields or
  //   the drawn ones, the road so far, the gates offered (gateSeen: the weights of the next draws), the enrage of the fight under way
  //   each player's own (K.mine): what it carries (game.js playerSnap), its coins, and the rest of its book of the run (GM.run but the run's
  //   own keys: the free reroll spent, the bank, the stones taken, the kills ...). Sent to the host whenever it changes (client.js), so
  //   one cut off comes back with what it had a moment before, not twenty seconds before
  //   (the run's time - its clock, its areas - is the host's too: runclock.js, K.runClock below; this player's own time in it, selfT, is its own)
  //   (its number, rid, and what it has been paid for are not the kit's either)
  const RUN_OWN = ['diff', 'fd', 'fields', 'gateSeen', 'dev', 'lobby', 'playT', 'areaLog', 'areaCur', 'rid', 'metaPaid'];
  // The run's number (game.js GM.newRid): the host's record keeps it, so the run is the same one after a reload and on another day. A
  // guest's is the host's with a mark of its own, for what it has been paid (meta.js M.award)
  K.runId = () => { const r = GM().run; return (r && !r.lobby && r.rid) || ''; };
  K.takeRid = (ri) => { const r = GM().run; if (r && !r.lobby && typeof ri === 'string' && ri) r.rid = ri.slice(0, 24) + '.g'; };
  // what is kept of a player goes under its page's own id, or under its name when it said none (host.js K.saved, back.js K.away)
  K.saveKey = (rp) => (rp.pid ? 'p:' + rp.pid : 'n:' + rp.name);
  // which of what is kept (map: key -> { name, addr, fc, d }) is this player's, '' none. here: the keys of the others who are in - theirs is
  // theirs. By the page's id; else by the station, the code of the save, the name (one without a station), each only when it says one alone
  K.keptKey = function (rp, map, here) {
    const own = K.saveKey(rp); if (map[own]) return own;
    const H = new Set(here), one = (f) => { const L = Object.keys(map).filter((k) => !H.has(k) && f(map[k])); return L.length === 1 ? L[0] : ''; };
    return (rp.addr && one((s) => s.addr === rp.addr)) || (rp.fc && one((s) => s.fc === rp.fc)) || one((s) => s.name === rp.name && (!rp.addr || !s.addr));
  };
  // how long the area has been going on (s): the same for everyone in it, and what a clear's 速攻 goes by. Nothing while its clock is still
  // held (nobody out of the lift chamber yet: arrival.js)
  const areaFor = () => { const g = GM(), A = G.Arrival; return g.run && !(A && A.holding && A.holding()) ? +(g.time - (g.areaStartT || 0)).toFixed(1) : undefined; };
  let forW = null; // (the world of an area come into under way: its time is the host's, K.handlers.rt)
  K.runState = function () {
    const g = GM(), E = g.enrage;
    return { n: g.area, kind: g.stage, seed: g.seed, diff: G.Run.cur.id, lv: G.Run.cur.lv, of: G.Run.legacy ? 1 : 0, fl: (g.run && g.run.fields) || null, route: g.route, gs: g.run && g.run.gateSeen ? Object.assign({}, g.run.gateSeen) : null, en: E && E.lv ? { lv: E.lv, d: E.dmg, tm: E.tm } : null, rc: K.runClock(), ri: K.runId(), el: areaFor() };
  };
  K.takeRunState = function (s) {
    const g = GM();
    K.takeRid(s.ri);
    if (g.run && s.gs && typeof s.gs === 'object') g.run.gateSeen = Object.assign({}, s.gs);
    // (the area under way: as long here as at the host's; begun again from its entrance - rs - from nothing, as the host's)
    forW = null;
    if (g.run && !s.rs && typeof s.el === 'number') { g.run.arrGo = 1; g.areaStartT = g.time - s.el; forW = G.world; }
    if (s.en && g.enrage) { g.enrage.lv = s.en.lv | 0; g.enrage.dmg = +s.en.d || 1; g.enrage.tm = +s.en.tm || 0; }
    K.takeRunClock(s.rc);
  };
  // The run's clock is the host's (runclock.js): handed over with the run (above), and its time every 2 s while it goes on (K.handlers.rt;
  // the area's word carries it too, client.js). A guest's own clock runs between, and its own time in the run (selfT) is never replaced
  K.runClock = function () { const r = GM().run; return r && !r.lobby ? { t: +(r.playT || 0).toFixed(2), log: r.areaLog || [], cur: r.areaCur || null } : null; };
  K.takeRunClock = function (rc) {
    const r = GM().run; if (!rc || !r || r.lobby || r._timeEnd) return;
    if (typeof rc.t === 'number') r.playT = rc.t;
    if (Array.isArray(rc.log)) r.areaLog = rc.log.slice();
    if (Array.isArray(rc.cur) && r.areaCur && rc.cur[0] === r.areaCur[0]) r.areaCur = rc.cur.slice();
  };
  K.handlers.rt = function (m) { const r = GM().run; if (K.role === 'guest' && r && !r.lobby && !r._timeEnd && m.n === GM().area && typeof m.v === 'number') { r.playT = m.v; if (forW && forW === G.world && typeof m.e === 'number' && !GM().areaCleared) GM().areaStartT = GM().time - m.e; } }; // (e: the area's time. The page of one who came in under way was still getting up as it was told the first time)
  if (G.RunClock) G.RunClock.hooks.live = () => !!K.live; // (a shared game's world runs on through menus and hidden tabs: so does its clock)
  K.mine = function () {
    const g = GM(), run = {};
    ownShop();
    if (g.run) for (const k of Object.keys(g.run)) if (!RUN_OWN.includes(k) && k[0] !== '_') run[k] = g.run[k];
    // (rp: a boon won and not chosen yet, with what its cards and the price of a reroll hang on (game.js offerBuffs); us: what was used up in the area it stands in - the shrine, the people, the cauldron, the
    // fountain - and the merchant's hall as it stands for this one: its wares, what is sold, the rerolls)
    const rp = g.rewardPending;
    // (hand: an item in use and not yet in effect, out of the bag already: given back to one who comes back, midsave.js)
    // (ad: the damage taken in the area it stands in - a clear's 無傷 goes by it)
    // (mc: the mercenary's HP and the seconds till it is up, rooms2.js; as the host last heard them - host.js stamp)
    // (pt: the run's time as this is written, the host's clock: what the waits in it have run down since goes by it - takeMine)
    // (bd: a boon paid for and not chosen yet. The coins still on their way to you are yours: one cut off before they came in has them)
    const air = G.combat.pickups.reduce((n, p) => n + (p.kind === 'coin' ? p.value || 0 : 0), 0);
    return Object.assign(g.playerSnap(), { bd: (g.paidDue && g.paidDue()) || undefined, hand: G.MidSave && G.MidSave.inHand ? G.MidSave.inHand() : undefined, mc: G.Rooms2.mercKeep(), pt: g.run ? +(g.run.playT || 0).toFixed(2) : undefined, ad: [g.area, g.areaDamage || 0], coins: g.run ? g.run.coins + air : 0, run, rp: rp ? { reward: rp.reward, boss: rp.boss, n: rp.n, k: rp.k, got: rp.got, a: rp.a, sq: rp.sq, ar: rp.ar, rolls: rp.rolls } : null, us: usedHere() });
  };
  const usable = (w) => w.interactables.filter((i) => i.type === 'npc' || i.type === 'shrine');
  function usedHere() {
    const g = GM(), w = g.world || G.world; if (!w || !w.interactables || !g.run || g.run.lobby) return null;
    const cz = w.interactables.find((i) => i.type === 'cauldron'), n = usable(w).map((i) => (i.used ? 1 : 0));
    const c = (cz && cz.used) | 0, f = g.shop && g.shop.fountUsed ? 1 : 0, s = hallShop() ? G.MidSave.shopOf(g.shop, w) : undefined;
    return c || f || s || n.some(Boolean) ? { a: g.area, n, c, f, s } : null;
  }
  const hallShop = () => { const g = GM(); return g.stage === 'shop' && !!g.shop && !g.shop.mini; };
  // The merchant's hall is each one's own, its wares too: what they are drawn from (game.js fillShopBody) carries this player's own word. It
  // is written in its book of the run (GM.run, K.mine) before the first hall is met, so the same wares stand there again for one back
  // after a lost line, from another tab, or with the run taken up on another day
  function ownShop() { const r = GM().run; if (K.live && r && !r.lobby && !r.shopOwn) r.shopOwn = K.pid(); }
  // (one back in the run, its things its own again: the hall as it left it - us - or, the area begun again, stocked by its own word, luck and boons)
  K.takeShop = function (us) {
    const g = GM(); if (!hallShop()) return;
    if (us && us.a === g.area && us.s && Array.isArray(us.s.offers)) G.MidSave.restoreShop(us.s); else g.fillShop();
  };
  // (one back in the very area it was cut off in: what it had used there is used still)
  K.takeUsed = function (us) {
    const g = GM(), w = G.world; if (!us || us.a !== g.area || !w) return;
    const L = usable(w); if (Array.isArray(us.n)) us.n.forEach((u, i) => { if (u && L[i]) L[i].used = true; });
    const cz = us.c ? w.interactables.find((i) => i.type === 'cauldron') : null;
    if (cz) { cz.used = us.c | 0; if (cz.used >= 2 && G.Areas.extinguishAlchemy) G.Areas.extinguishAlchemy(cz); }
    if (us.f && g.shop) g.shop.fountUsed = true;
  };
  K.takeMine = function (d) {
    const g = GM();
    // (the run first: what an older save is paid back for things taken out of the game is added to these coins, not overwritten by them)
    if (g.run && d.run && typeof d.run === 'object') for (const k of Object.keys(d.run)) if (!RUN_OWN.includes(k) && k[0] !== '_') g.run[k] = d.run[k];
    if (g.run && d.coins !== undefined) g.run.coins = d.coins;
    // (the waits - the boons', 不屈's, the skills', the grapple's, the pile driver's - ran on with the run while this one was away, its time
    // taken up already: takeRunState. Begun again from a record, the run's time is no later than theirs. The skills' stand still while one
    // is down. The grapple is ready at an area's start)
    const gone = g.run && Number.isFinite(d.pt) ? Math.max(0, (g.run.playT || 0) - d.pt) : 0;
    g.applyPlayerSnap(d, gone); G.abilities.cdBack(d, d.down ? 0 : gone); G.Rooms2.mercBack(d.mc);
    if (Array.isArray(d.ad) && d.ad[0] !== g.area) G.player.grappleCd = 0;
    if (d.hand && G.ITEM_BY_ID[d.hand]) G.Inv.give(G.player, 'item', d.hand, 1);
  };
  // (what stands over the view while down - whom you watch, the last blows: put away with the run, or it lay under the screen of its end)
  K.specOff = () => { for (const id of ['coop-spec', 'coop-took']) { const e = document.getElementById(id); if (e) e.style.display = 'none'; } };
  // (the run is over for this player: everyone down, or the host has left it. A line that was only cut is waited for instead - back.js K.cut)
  K.ended = function (title, sub) {
    K.live = false; K._resShown = 1; // (the run's result is up: leaving from here goes at once - K.quit)
    const g = GM();
    // 功績 (meta.js): paid here, its breakdown on this screen; a run paid already (a clear) is not paid again
    K.payRun(/全滅/.test(title) ? 'death' : 'quit', true);
    // (the bests of the run - the area reached, the kills, the coins - written as solo writes them at its end; once a run)
    if (g.run && !g.run._rec && g.recordRun) { g.run._rec = 1; try { g.recordRun(); } catch (e) { console.error(e); } }
    // (a solo run of the host's that friends came into is over with them: its saved place goes)
    if (/全滅/.test(title) && g.slot && g.clearRun) g.clearRun();
    const mh = G.Meta ? G.Meta.resultHTML() : '';
    g.state = 'modal'; G.input.exitLock();
    // (the cards of the team as they are now: one gone is not left standing behind the screen)
    hud();
    if (K.waitEl) K.waitEl.style.display = 'none';
    K.specOff();
    const b = K.backEl; b.style.display = 'flex'; b.onclick = null;
    const bad = /抜けた|全滅/.test(title);
    if (G.NuEnd) G.NuEnd.room(b, { title, sub, wipe: /全滅/.test(title), stats: K.statsHTML ? K.statsHTML() : '', btns: [['coop-quit', '抜ける', 1], ['coop-set', '設定']] });
    else b.innerHTML = `<div class="cb-box wide${bad ? ' bad' : ''}"><div class="cb-t">${title}</div><div class="cb-s">${sub || ''}</div>${K.statsHTML ? K.statsHTML() : ''}${G.RunLog.html(G.player.dead, mh)}<div class="cb-b"><button class="btn primary" id="coop-quit">抜ける</button><button class="btn" id="coop-set">⚙ 設定</button></div></div>`;
    document.getElementById('coop-quit').onclick = () => K.quit();
    document.getElementById('coop-set').onclick = () => { if (K.UI && K.UI.openSettings) K.UI.openSettings(); };
  };
  // the page again, with only the line's own settings of this one (the test line and its delays) and, to go straight into a room, its code and the name
  // (go: a friend's room to go to once the page is up, in its hall - friends.js; without a room, the page comes up in the hall: hall=1;
  // bare: with nothing said - what this tab left to go back to says it, back.js)
  const pageUrl = (room, host, go, bare) => {
    const p = new URLSearchParams();
    for (const k of ['local', 'lat', 'jit', 'net', 'fid', 'mobile', 'pc', 'name', 'bk']) if (qs.has(k)) p.set(k, qs.get(k));
    if (room) { p.set('room', room); if (host) { p.set('host', '1'); p.set('rs', '1'); } p.set('name', K.name || ''); }
    else if (go) p.set('go', go);
    else if (!bare) p.set('hall', '1');
    const q = p.toString(); return location.pathname + (q ? '?' + q : '');
  };
  K.pageUrl = pageUrl;
  // leaving the room: the page is loaded again, without the room in its address - so it is not joined again (the browser's "leave this page?"
  // question is for solo runs, so it is switched off first). It comes up in the hall, alone
  // the run's 功績, once: every way out of a run in co-op comes here (left, cut off and gone back to the hall, everyone down, gone to a
  // friend). meta.js pays a run once - a clear or a wipe paid already is not paid again
  // (shown: the breakdown goes on a screen of its own - K.quit - so no notice of it)
  K.payRun = function (end, shown) { const g = GM(); if (G.RunClock && g.run && !g.run.lobby) G.RunClock.end(end || 'quit'); if (G.Meta && g.run && !g.run.lobby && !g.run.metaPaid) G.Meta.award({ end: end || 'quit', shown: !!shown }); };
  // (the host's own solo run that friends came into, left: its record stays to go on with alone, and is paid at its end, as one put aside)
  K.keptRun = function () { const g = GM(); return K.role === 'host' && !!(g.slot && g.run && !g.run.lobby && !g.run.dev && g.loadRun && g.loadRun()); };
  // (_leaving: the page is going - its last save on the way out (midsave.js, pagehide) is held as the shared area's is, though the game was let go first: toTitle / leaveRun below)
  // (leaving a run under way: its 功績, once - meta.js. Its numbers and the breakdown are shown first, as a run given up alone shows them
  // (ui.js UI.retreat): not for the host's own run kept to go on with, nor once the run's result is up already (K.ended))
  K.quit = function () {
    K._leaving = true;
    const g = GM(), kept = K.keptRun(), show = !kept && K.live && !!g.run && !g.run.lobby && !K._resShown && !!K.backEl;
    K.sayBye(kept);
    if (!kept) K.payRun('quit', show);
    if (show) { outScreen(); return; }
    g.debug = true; location.href = pageUrl();
  };
  // Left on purpose: said to the others before the line goes, so nobody waits for one who is not coming back (kept: the host's record stays,
  // to be gone on with together another time). Once a page
  K.sayBye = function (kept) {
    if (K._byeSaid) return; K._byeSaid = 1; K.dropMark();
    const n = K.net; if (!n) return;
    try { if (K.role === 'host') { for (const id of [...K.players.keys(), ...K.pend.keys()]) if (id) n.send(id, { t: 'bye', end: 1, k: kept ? 1 : 0 }); } else n.send(0, { t: 'bye' }); } catch (e) { /* going anyway */ }
  };
  // out of the room at once - the others told as a page that goes tells them (pagehide below), the line closed - and the result over the
  // game, standing still behind it; its one button takes the page to the hall
  function outScreen() {
    const g = GM(), stats = K.statsHTML ? K.statsHTML() : '', mh = G.Meta ? G.Meta.resultHTML() : '', area = g.area | 0;
    K.live = false; K._resShown = 1;
    K.sayBye(false);
    if (g.run && !g.run._rec && g.recordRun) { g.run._rec = 1; try { g.recordRun(); } catch (e) { console.error(e); } }
    const n = K.net; K.net = null; if (n) { try { n.close(); } catch (e) { /* gone */ } }
    g.state = 'modal'; G.input.exitLock(); G.ui.clearScreen(); G.ui.statusOverlay(false); if (G.InvUI.isOpen()) G.InvUI.close();
    G.ui.showHud(false); G.ui.bossBar(null);
    for (const e of [K.hudEl, K.waitEl, K.msgEl]) if (e) e.style.display = 'none';
    K.specOff();
    const b = K.backEl; b.style.display = 'flex'; b.onclick = null;
    if (G.NuEnd) G.NuEnd.room(b, { out: true, title: 'ランから抜けた', sub: area > 0 ? `エリア ${area}（${G.Run.label()}）まで` : '', stats, btns: [['coop-out', '降下口へ戻る', 1]] });
    else b.innerHTML = `<div class="cb-box out wide"><div class="cb-t">ランから抜けた</div><div class="cb-s">${area > 0 ? `エリア ${area}（${G.Run.label()}）まで` : ''}</div>${stats}${G.RunLog.html(G.player.dead, mh)}<div class="cb-b"><button class="btn primary" id="coop-out">⬇️ 降下口へ戻る</button></div></div>`;
    const go = b.querySelector('#coop-out');
    go.onclick = () => { if (go.disabled) return; go.disabled = true; G.sfx.ui('click'); g.debug = true; location.href = pageUrl(); };
  }
  K.outScreen = outScreen;
  // the host let this guest go while it was away: back in by itself, as after any cut line (back.js)
  // (or while it waited in the lobby to come into a run under way: it is shown so, with a way back in, not left waiting under the dark)
  K.handlers.gone = function () {
    if (K.role !== 'guest') return;
    if (K.live && !GM().won) K.cut({ code: K.code });
    else if (K._cut) K.cutAgain();
    else if (K.lateInfo && K._inRoom && !K._goneSaid) { K._goneSaid = 1; clearInterval(K._ljT); K.lobbyErr('接続が切れた'); }
  };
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
    if (G.SkillCast) G.SkillCast.putAway(); // (a skill held to gather it: its key, let go here, would set it off)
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
    if (!K.live || (K.hold && K.hold())) return; // (hold: a fight against the machine with the developer's panel up, vsbot.js)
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
      if (performance.now() - lastWatch >= 1000) { watchPeers(); K._pgT = (K._pgT || 0) + 1; if (K._pgT % 2 === 0) K.send({ t: 'pg', ts: performance.now() }); if (K._pgT % 2 === 1 && K.role === 'host' && g.run && !g.run.lobby) K.send({ t: 'rt', v: +(g.run.playT || 0).toFixed(2), n: g.area, e: areaFor() }); }
    } catch (e) { console.error(e); }
  }
  // Another player can take the area on while a screen of yours is up, so the game's state can end up saying "a screen is open" with nothing on the screen, and then no
  // menu or inventory will open. Whatever the cause, that state does not last.
  // A screen is up: one in #screens, or one of those drawn in a place of their own - the status sheet (and what is shown in its overlay: a
  // team-mate's gear, inspect.js), the inventory, the debug panel, a question over it all (lobby.js UI.confirm)
  K.screenUp = () => !!document.querySelector('#screens > *') || G.ui.statusOpen() || G.InvUI.isOpen() || !!document.getElementById('dev-panel') || !!G.ui.over;
  let lostT = 0;
  function unstick(dt) {
    const g = GM();
    const lost = (g.state === 'buff' && !document.querySelector('#screens :is(.card, .nu-card)') && !G.InvUI.isOpen()) || (g.state === 'inv' && !G.InvUI.isOpen()) || ((g.state === 'modal' || g.state === 'paused') && !K.screenUp());
    lostT = lost ? lostT + dt : 0;
    if (lostT > 0.8) { lostT = 0; g.state = 'playing'; G.ui.clearScreen(); g.resume(); }
  }
  // (a phone has neither of those keys; picking a teammate up, while there are teammates)
  const coopHint = () => (document.documentElement.classList.contains('m') ? '' : G.K('ping') + ' ピン　Enter チャット　') + (K.live && !K.boutOn() ? '戦闘不能の仲間の横で ' + G.K('interact') + ' 長押しで蘇生' : '');
  function loop(now) { requestAnimationFrame(loop); tick(now); }
  // a tab that is not on screen gets no animation frames: the host still has to run the world for the others
  setInterval(() => {
    if (!K.live || !GM().run || (K.hold && K.hold())) return;
    const now = performance.now(), el2 = Math.min(1, (now - last) / 1000);
    if (el2 < 0.25) return;
    const g = GM();
    // (put away, the page is paused by the game (game.js visibilitychange): its world still runs at the wall's pace here, as tick runs it
    // under a menu. It used to run only tick's one step of 0.05 s a wake - a host's phone on another app ran the world at a twentieth of its
    // pace, a guest alone in a ritual circle waiting on it for minutes)
    // (one step fewer while paused: tick below takes that one itself, and the two together ran the world a step ahead of the wall each wake)
    // (the keys let go of only when the page is out of sight: a frame late by a quarter of a second in full view let go of every key held -
    // a walk stopped, a teammate half raised was put down again)
    if (!g._warming) { try { if (document.hidden) clearKeys(); g.step(0.05, Math.max(1, Math.round(el2 / 0.05)) - (stopped(g.state) ? 1 : 0)); } catch (e) { console.error(e); } }
    tick(now);
  }, 100);
  function updateBack() {
    const g = GM(), I = G.input;
    const want = K.live && g.state === 'playing' && !I.locked && !K.noBack && !G.InvUI.isOpen();
    const b = K.backEl;
    if (want && b.style.display !== 'flex') {
      b.innerHTML = K.NuRoom ? K.NuRoom.mini() : `<div class="cb-box mini"><div class="cb-t">クリックで戦闘に戻る</div><div class="cb-s">仲間といる間は時間が止まらない</div><div class="cb-b"><button class="btn" id="coop-quit">🚪 抜ける</button></div></div>`;
      b.style.display = 'flex';
      b.onclick = (e) => { if (e.target.closest && e.target.closest('#coop-quit')) { if (K.NuRoom) K.NuRoom.askQuit(); else K.quit(); return; } b.style.display = 'none'; I.requestLock(); };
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
  // (why: what the guest is told when it is the host that went - closed its room, or fell silent)
  // (one who left a run under way keeps its line in the run's table of numbers: team.js K.statsHTML)
  const keepRow = (rp) => { const g = GM(); if (!g.run || g.run.lobby || rp.id === K.id) return; g.run._gone = (g.run._gone || []).filter((o) => o.n !== rp.name).concat({ i: rp.id, n: rp.name, s: rp.stats || null }); };
  K.drop = function (id, why) {
    K.early.delete(id);
    // (one on its way back in, before it was in: gone home, its place is not kept on; cut off once more, it is - back.js)
    if (K.pend.has(id)) { const rp = K.pend.get(id); K.pend.delete(id); if (why === 'bye') K.notBack(rp); else if (rp.wasUp !== undefined) K.goAway(rp); sendLr(); return; }
    const rp = K.players.get(id);
    // (a guest whose line to the host goes after its 'hi', before the host's 'room' has come: there is no entry of the host's yet. Nothing was
    // done, and the screen of getting in stood there until the wait for an answer ran out, 45 s)
    if (!rp && !id && K.role === 'guest' && K.net && !K._inRoom && !K._cut && !K.live) { const n = K.net; K.net = null; K.lobbyErr(why || 'ホストとの接続が切れた'); try { n.close(); } catch (e) { /* gone */ } }
    if (!rp) return;
    keepRow(rp);
    K.players.delete(id);
    if (rp.body) { G.scene.remove(rp.body.root); K.freeBody(rp.body); rp.body = null; }
    if (rp.mk) { rp.mk.remove(); rp.mk = null; }
    if (K.role === 'guest') {
      if (K._cut) { K.cutAgain(); return; }
      // (the run is won and its result is up: the host going home takes nothing from it - told, and the hall gone back to is one's own)
      if (K.live && GM().won) { hud(); K.live = false; K._hostGone = 1; if (K.waitEl) K.waitEl.style.display = 'none'; K.msg(`${rp.name} が抜けた`); K.notice('out'); return; }
      if (!K.live) K.lobbyErr(why || 'ホストとの接続が切れた');
      else if (K._hostLeft) K.ended('ホストがランを抜けた', K._hostLeft > 1 ? 'ホストの記録から全員で再開できる' : '');
      else K.cut({ code: K.code });
      return;
    }
    // (cut off, not gone by its own will: its place is kept a while - back.js)
    const aw = why !== 'bye' && K.goAway(rp);
    K.msg(aw ? `${rp.name} の接続が切れた　戻るのを待っている` : `${rp.name} が抜けた`); K.notice('out');
    if (K.onLeave) K.onLeave(rp);
    K.send({ t: 'left', i: id, r: roster(), aw: aw ? 1 : 0 });
    if (!K.live) { K.UI.left(rp); K.UI.log(`<b>${G.U.esc(rp.name)}</b> が抜けた`); roomScreen(); sendLr(); }
  };
  K.handlers.left = function (m) {
    const rp = K.players.get(m.i); if (!rp) return;
    keepRow(rp);
    K.players.delete(m.i); if (rp.body) { G.scene.remove(rp.body.root); K.freeBody(rp.body); rp.body = null; } if (rp.mk) { rp.mk.remove(); rp.mk = null; }
    // (the faint scrolls and stones that were theirs go too: K.onLeave, where the host's do, is the host's alone)
    try { if (G.Tome) G.Tome.unghost(m.i); if (G.SkillStone) G.SkillStone.unghost(m.i); } catch (e) { console.error(e); }
    K.msg(m.aw ? `${rp.name} の接続が切れた　戻るのを待っている` : `${rp.name} が抜けた`); K.notice('out');
    if (!K.live) { K.UI.left(rp); K.UI.log(`<b>${G.U.esc(rp.name)}</b> が抜けた`); roomScreen(); }
  };

  // ---------------- lobby ----------------
  // The screens are lobby.js's (K.UI); here, what the room says and keeps: each one's class and readiness, the host's settings.
  //   ready: a guest says it is ready (K.setReady); the host always is. Changing class takes your own ready back; the host's settings
  //   changing, or someone coming or going, does not. One who comes in starts not ready.
  //   on the wire: a guest -> the host { t: 'ls', k: class, r: ready } (at once on a change, and once a second); the host -> everyone
  //   { t: 'lr', a: [[id, class, ready], ...] } (the same). Before the run only - and to those waiting to come into a run under way (K.pend).
  function lobby() {
    K.UI.mount();
    // (keep: only the line under the code, the panel not opened - the code of the wrong length)
    K.lobbyErr = (t, keep) => { const e = K.lobbyEl.querySelector('#cl-err'); if (keep || !t) { if (e) e.textContent = t || ''; return; } K.UI.fail(t); };
  }
  const N = () => window.CoopNet;
  // the build of the page (index.html sets it; the release tool writes its own mark) and when this copy of it was made (to say whose is the older)
  K.ver = () => String(window.BUILD || 'dev');
  // (the time the release tool wrote into the page, window.BUILD_AT 'YYYY-MM-DD HH:MM' - the release machine's clock, Japan's; a page
  // without one falls back on what the server says of the file, which a browser makes up as "now" when the server says nothing)
  K.bt = () => {
    const at = String(window.BUILD_AT || ''), b = /^\d{4}-\d\d-\d\d \d\d:\d\d$/.test(at) ? Date.parse(at.replace(' ', 'T') + ':00+09:00') : NaN;
    if (Number.isFinite(b)) return b;
    const t = Date.parse(document.lastModified); return Number.isFinite(t) ? t : 0;
  };
  // the difficulties on offer are the ones the save has unlocked - one for solo and co-op, coop.html (the host picks; the others see the choice)
  K.diff = { id: 'normal', lv: 0 };
  // a friend's grenade or rocket hurts you as your own does: always (fxsync.js reads it; no longer a setting of the room)
  K.ff = true;
  const diffName = (d) => G.Run.label(d);
  function roomScreen() { if (K.lobbyEl && K.UI) K.UI.room(); }
  // what the room looked like a moment ago, to say what changed (the room's record, lobby.js UI.log)
  const ROOM_KEY = 'abyss_coop_room';
  const saveRoom = () => { try { localStorage.setItem(ROOM_KEY, JSON.stringify({ d: K.diff })); } catch (e) { /* no storage */ } };
  // the host's last settings, as far as this save still allows them (a difficulty that is locked again falls back to normal)
  const loadRoom = () => {
    try {
      const o = JSON.parse(localStorage.getItem(ROOM_KEY) || 'null'); if (!o) return;
      const R = G.Run, d = o.d || {};
      if (d.id === 'extra') { if (R.unlocked('extra', 1)) K.diff = { id: 'extra', lv: Math.max(1, Math.min(d.lv | 0 || 1, R.maxExtra())) }; }
      else if (R.DIFFS[d.id]) K.diff = { id: d.id, lv: 0 };
    } catch (e) { /* the defaults */ }
  };
  const clsName = (id) => { const c = G.Classes.BY[id]; return c ? c.name : ''; };
  const setsMsg = () => ({ t: 'diff', d: K.diff });
  K.setDiff = function (d) {
    if (K.role !== 'host' || K.live) return;
    K.diff = d; K.send(setsMsg()); saveRoom();
    K.UI.log(`難易度を <b>${G.U.esc(diffName(d))}</b> にした`);
    roomScreen();
  };
  K.setClass = function (id) {
    if (!G.Classes.BY[id]) return;
    G.Classes.remember(id);
    const me = K.players.get(K.id); if (me) me.cls = id;
    if (K.role === 'guest') { K.rdy = false; sayLs(); } else sendLr();
    roomScreen();
  };
  K.setReady = function (on) {
    if (K.role !== 'guest') return;
    K.rdy = !!on; sayLs(); roomScreen();
  };
  const sayLs = () => { if (K.role === 'guest' && K.net && K._inRoom) K.send({ t: 'ls', k: G.Classes.last(), r: K.rdy && !K.lateInfo ? 1 : 0, n: K.name }); };
  // a name as the way in takes it: 12 letters at most, none = プレイヤー (shown always through G.U.esc)
  K.cleanName = (v) => String(v == null ? '' : v).replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 12) || 'プレイヤー';
  // your own name changed in the room (before the run only): kept as the way in keeps it, and told to everyone - a guest's in its 'ls',
  // the host's (and a guest's, passed on by the host) in the room's list of names
  K.setName = function (v) {
    const n = K.cleanName(v);
    if (n === K.name || K.live) return;
    const was = K.name; K.name = n;
    if (K.Friends) K.Friends.keepName(n);
    const me = K.players.get(K.id); if (me) me.name = n;
    if (K.role === 'host') { K.UI.log(`<b>${G.U.esc(was)}</b> が <b>${G.U.esc(n)}</b> に名前を変えた`); sendRoster(); } else sayLs();
    roomScreen();
  };
  const sendRoster = () => { const m = { t: 'roster', r: roster() }; for (const o of K.players.keys()) if (o) K.send(m, o); for (const o of K.pend.keys()) K.net.send(o, m); };
  function sendLr(to) {
    if (K.role !== 'host' || !K.net) return;
    const me = K.players.get(0); if (me) me.cls = G.Classes.last();
    // (ready: aboard the hall's lift - hall.js; the host outside the hall, as when a test starts the run itself, counts as ready. ar: the
    // area of the run under way, for one waiting in its own hall)
    const m = { t: 'lr', a: [...K.players.values()].map((rp) => [rp.id, rp.cls || '', (rp.id === 0 && !K.hall) || rp.rdy ? 1 : 0]) };
    if (K.live || K.soloRun()) m.ar = GM().area;
    if (to !== undefined) { K.net.send(to, m); return; }
    if (!K.live) for (const id of K.players.keys()) if (id) K.net.send(id, m);
    for (const id of K.pend.keys()) K.net.send(id, m);
  }
  K.sendLr = sendLr;
  // a guest's class and readiness (also from one waiting to come into a run under way)
  K.handlers.ls = function (m, from) {
    if (K.role !== 'host') return;
    const rp = K.players.get(from) || K.pend.get(from); if (!rp) return;
    const k = G.Classes.BY[m.k] ? m.k : rp.cls, r = !!m.r;
    // (a new name: the room's list of names goes to everyone again)
    if (m.n !== undefined && rp.name !== '…' && !K.live) {
      const n = K.cleanName(m.n);
      if (n !== rp.name) { const was = rp.name; rp.name = n; K.dropLook(rp); /* (its name tag and mark are drawn again under the new name) */ if (K.players.has(from)) { K.UI.log(`<b>${G.U.esc(was)}</b> が <b>${G.U.esc(n)}</b> に名前を変えた`); sendRoster(); } roomScreen(); }
    } else if (m.n !== undefined && K.pend.has(from)) rp.name = K.cleanName(m.n);
    if (k === rp.cls && r === !!rp.rdy) return;
    if (!K.live && rp.name !== '…') {
      if (k !== rp.cls && rp.cls) K.UI.log(`<b>${G.U.esc(rp.name)}</b> が ${G.U.esc(clsName(k))} を選んだ`);
      else if (r !== !!rp.rdy) K.UI.log(r ? `<b>${G.U.esc(rp.name)}</b> が昇降機に乗った` : `<b>${G.U.esc(rp.name)}</b> が昇降機を降りた`);
    }
    rp.cls = k; rp.rdy = r;
    sendLr(); roomScreen();
  };
  K.handlers.lr = function (m) {
    if (K.role !== 'guest' || !Array.isArray(m.a)) return;
    let ch = false;
    for (const [id, k, r] of m.a) {
      const rp = K.players.get(id); if (!rp) continue;
      const kk = G.Classes.BY[k] ? k : '';
      if (id === K.id) continue;
      if (kk !== (rp.cls || '') || !!r !== !!rp.rdy) {
        if (rp.cls && kk && kk !== rp.cls) K.UI.log(`<b>${G.U.esc(rp.name)}</b> が ${G.U.esc(clsName(kk))} を選んだ`);
        else if (rp.cls && !!r !== !!rp.rdy) K.UI.log(r ? `<b>${G.U.esc(rp.name)}</b> が昇降機に乗った` : `<b>${G.U.esc(rp.name)}</b> が昇降機を降りた`);
        rp.cls = kk || rp.cls; rp.rdy = !!r; ch = true;
      }
    }
    if (ch) roomScreen();
  };
  K.handlers.diff = function (m) {
    const was = diffName(K.diff);
    if (m.d && G.Run.DIFFS[m.d.id]) K.diff = m.d;
    if (diffName(K.diff) !== was) K.UI.log(`ホストが難易度を <b>${G.U.esc(diffName(K.diff))}</b> にした`);
    roomScreen();
  };
  // coming into a run under way, with the class chosen (the host takes you in: lateJoin, and its 'late' starts your run - client.js)
  K.lateEnter = function () {
    if (K.role !== 'guest' || !K.lateInfo || !K.net) return;
    K.UI.depart(true);
    // (not while the page is still coming up behind its loading screen, one coming back by itself: the run's area was made in the midst of the
    // page's own warm-ups, each holding up the other, and stood there with nobody at the keys. The line waits meanwhile)
    if (G.Load && !G.Load.done) { clearInterval(K._ljT); K._ljT = setInterval(() => { if (G.Load.done) { clearInterval(K._ljT); K.lateEnter(); } }, 100); return; }
    K.send({ t: 'lj', k: G.Classes.last() });
    // (said again until the run is under way here: the host takes in only one waiting - a second word from one already in is let be)
    clearInterval(K._ljT); const t0 = performance.now();
    K._ljT = setInterval(() => {
      if (K.live || !K.net || K.role !== 'guest') { clearInterval(K._ljT); return; }
      if (performance.now() - t0 > 30000) { clearInterval(K._ljT); if (K._cut) K.cutAgain(); else K.lobbyErr('ホストから応答がない'); return; }
      K.send({ t: 'lj', k: G.Classes.last() });
    }, 3000);
  };
  K.handlers.lj = function (m, from) {
    if (K.role !== 'host') return;
    const rp = K.pend.get(from); if (!rp) return;
    // (the host's own run, alone so far: the newcomer comes in at the next area, which is built for two - K.takeWaiting, host.js)
    if (!K.live && K.soloRun()) { if (G.Classes.BY[m.k]) rp.cls = m.k; if (!rp.lj) { rp.lj = 1; G.ui.toastSmall(`👥 ${rp.name} が次のエリアから参加する`); } K.send({ t: 'lw' }, from); return; }
    if (!K.live || K.boutOn()) { K.pend.delete(from); K.send({ t: 'no', why: 'そのランは終わった' }, from); return; } // (won, and the players at each other: nobody comes in)
    if (G.Classes.BY[m.k]) rp.cls = m.k;
    // (it builds the area next: waited for as for one that said so (K.handlers.wt) - its own word of it may come only once its page is free again)
    K.pend.delete(from); rp.seen = performance.now(); rp.waitT = rp.seen + 30000; K.players.set(from, rp);
    const back = K.backIn(rp);
    for (const o of K.players.keys()) if (o && o !== from) K.send({ t: 'roster', r: roster(), bk: back ? from : undefined }, o);
    K.send({ t: 'roster', r: roster() }, from);
    K.feed(`${G.U.esc(rp.name)} が${back ? '戻った' : '参加した'}`, true);
    K.lateJoin(from, rp.name);
    K.sayAway(from);
  };
  // the guide (guide.js) runs alone only: told when others are in the game with this page (it hides itself then)
  if (G.Guide) G.Guide.together = () => !!(K.live || (K.inRoom && K.inRoom() && K.players.size > 1));
  // the host's run alone: is one under way (not the hall, not the training; nor a shared run that is over, its result still up on the host's
  // page, K._post: the guests were put outside it as if it went on - gone from each other's hall, told to wait for its next area)
  K.soloRun = function () { const g = GM(); return !(K.role === 'host' && K._post) && !!(g.run && !g.run.lobby && !g.run.dev && !(G.Tutorial && G.Tutorial.active) && g.state !== 'title' && !(G.Lobby && G.Lobby.active)); };
  // the next area of the host's solo run is being entered: those waiting for it come in now (the run is a shared one from here). host.js asks
  K.takeWaiting = function () {
    if (K.role !== 'host' || K.live) return null;
    const w = [...K.pend.values()].filter((rp) => rp.lj);
    if (!w.length) return null;
    K.holdEarly();
    K.started(true);
    for (const rp of w) { K.pend.delete(rp.id); rp.lj = 0; rp.seen = performance.now(); rp.waitT = rp.seen + 30000; K.players.set(rp.id, rp); if (K.feed) K.feed(`${G.U.esc(rp.name)} が参加した`, true); }
    for (const o of K.players.keys()) if (o) K.send({ t: 'roster', r: roster() }, o);
    return w;
  };
  // a guest told to wait for the host's next area: the wait for an answer is over, it stands in its hall meanwhile
  K.handlers.lw = function () { if (K.role !== 'guest' || K.live || !K.lateInfo) return; clearInterval(K._ljT); if (!K.lateInfo.w) { K.lateInfo.w = 1; if (K.onLateWait) K.onLateWait(); } };
  // One goes, and says so, so the others need not wait to notice: for good (left, the room closed), or its page going in the middle of a run
  // (back: 1 - loaded again it comes back: its place is kept, the host is waited for - back.js)
  K.handlers.bye = function (m, from) {
    if (K.role === 'host') { K.drop(from, m.back ? '' : 'bye'); return; }
    if (from !== 0) return;
    if (K.live && m.end) K._hostLeft = m.k ? 2 : 1;
    if (!K.live || m.end || m.back) K.drop(0, K.live ? '' : 'ホストが部屋を閉じた');
  };
  // Before the run, once a second: everyone's classes and readiness said again (what was lost on the way is set right), and - on the
  // test line between two tabs, which cannot tell a tab that closed - one heard nothing from for a minute let go (a page still loading
  // the game goes silent for many seconds: it is not taken for gone). A page closed says 'bye' as it goes. (The real line tells of
  // a closed one itself; there a tab put away, whose timers are slowed, is not let go for its silence.)
  const LOBBY_WAIT = 60000, PEND_WAIT = 60000;
  let lobT = 0;
  K.lobbyTick = function () {
    const now = performance.now();
    if (!K.net) { lobT = now; return; }
    if (now - lobT > 3000) { for (const rp of K.players.values()) rp.seen = Math.max(rp.seen, now); for (const rp of K.pend.values()) rp.seen = Math.max(rp.seen, now); }
    lobT = now;
    if (K.role === 'host') {
      // (the lift had left with the host alone as a friend came into the hall: that one waits outside the run too)
      if (!K.live && K.soloRun()) for (const rp of [...K.players.values()]) if (rp.id && rp.hi) toOutside(rp);
      for (const rp of [...K.pend.values()]) if (now - rp.seen > PEND_WAIT) K.drop(rp.id);
      if (!K.live && qs.has('local')) for (const rp of [...K.players.values()]) if (rp.id && now - rp.seen > LOBBY_WAIT) K.drop(rp.id);
      sendLr();
    } else if (K._inRoom && !K.live) {
      sayLs();
      const h0 = K.players.get(0);
      if (qs.has('local') && h0 && now - h0.seen > LOBBY_WAIT) K.drop(0);
    }
  };
  setInterval(() => { try { K.lobbyTick(); } catch (e) { console.error(e); } }, 1000);
  window.addEventListener('pagehide', () => { if (K.net && !K.live) { try { if (K.role === 'host') { for (const id of [...K.players.keys(), ...K.pend.keys()]) if (id) K.net.send(id, { t: 'bye' }); } else K.send({ t: 'bye' }); } catch (e) { /* going anyway */ } } });
  // (a page going in the middle of a run says so too: the others are told at once, not after its silence - a line that closes with the page
  // is not always heard at the other end. What it carries goes first, client.js; the host's page leaves the mark to come back by)
  window.addEventListener('pagehide', (ev) => {
    if (!K.net || !K.live || K._byeSaid || (ev && ev.persisted)) return;
    try {
      if (K.role === 'host') { const back = K.writeMark(); for (const id of K.players.keys()) if (id) K.net.send(id, back ? { t: 'bye', back: 1 } : { t: 'bye', end: 1 }); }
      else { if (K.saveNow) K.saveNow(); K.net.send(0, { t: 'bye', back: 1 }); }
    } catch (e) { /* going anyway */ }
  });
  // (a guest's run is paid as far as it went as its page goes - it may never come back to it. Come back to, only what it is worth more is
  // paid at its end: meta.js M.award. Its record of times is written at the end alone)
  window.addEventListener('pagehide', (ev) => { const g = GM(); if (K.role === 'guest' && (K.live || K._cut) && g.run && !g.run.lobby && !g.run.metaPaid && !(ev && ev.persisted) && G.Meta) { try { G.Meta.award({ end: 'quit', shown: true }); } catch (e) { console.error(e); } } });
  // A guest's page loaded again (the browser's reload) while it was in a room, or while it waited for one: back into that room by itself, as
  // after a cut line - into the run under way, with what it carried (the host keeps it by the tab's id). Kept for the tab when the page goes;
  // taken once, in the time it says (u), and only by a page with nowhere else in its address (every way out of a room on purpose loads the
  // page with one: K.pageUrl). r: 1 - a run was under way
  const BACK_KEY = 'abyss_coop_back';
  window.addEventListener('pagehide', () => {
    const c = K._cut; if (K._backSet || K.role !== 'guest' || !K.code || !(c ? !c.over : K._inRoom && K.players.has(0))) return;
    try { sessionStorage.setItem(BACK_KEY, JSON.stringify({ c: K.code, u: c ? c.until : Date.now() + (K.live ? K.BACK_MS : 25000), r: K.live || (c && !/降下口/.test(c.title)) ? 1 : 0 })); } catch (e) { /* not kept */ }
  });
  K._back = (() => {
    let d = null; try { d = JSON.parse(sessionStorage.getItem(BACK_KEY) || 'null'); sessionStorage.removeItem(BACK_KEY); } catch (e) { d = null; }
    if (!d || typeof d.c !== 'string' || !/^[A-Z0-9]{4,16}$/.test(d.c) || !(d.u > Date.now())) return null;
    for (const k of ['room', 'go', 'join', 'hall', 'coop', 'f']) if (qs.has(k)) return null;
    return d;
  })();
  // (opened by its address - a test's room, a way back in after a cut line - or back after a reload: straight into a run under way)
  K.byAddr = () => qs.has('room') || !!K._back;
  // Into a room: as its host (code: this page's own station - the room is opened at a friend's knock, CoopNet.admit below), or as a guest of the
  // room at station `code`. The game is wrapped for a room once, at the first try: another room after that is gone to on a fresh page.
  K.open = function (code, isHost, name) {
    if (K.net && K.role === 'host' && isHost) return;
    // (wrapped as a host already with no room ever opened - a fight against the machine, vsbot.js: a host here goes on, a guest on a fresh page)
    if (K._opens || (K._inst && !isHost)) { K.name = name; GM().debug = true; location.href = isHost ? pageUrl() : qs.has('room') ? pageUrl(code, false) : pageUrl(null, false, code); return; }
    K._opens = 1;
    K.code = code; K.name = name; K.role = isHost ? 'host' : 'guest';
    // (the host's settings of last time, when the room is made by hand - not when a test opens one by its address)
    if (isHost && (!qs.has('room') || qs.has('rs'))) loadRoom();
    if (!isHost && !K._cut) K.UI.connecting('guest', '');
    K.station();
    if (!isHost) { K.dial(code); return; }
    const t = K.net = N().host();
    t.onmsg = onMsg;
    t.onerror = (why, w) => netErr(why, w);
    t.onleave = (id) => K.drop(id);
    K.id = 0; K.addPlayer(0, name).cls = G.Classes.last();
    t.onopen = () => { K._inRoom = true; roomScreen(); };
    // (a line just opened: the page behind it may still be loading - a reload, a busy phone - before it says who it is, so it is given the time
    // one building an area is given (K.handlers.wt), not the few seconds of one gone quiet in play). addr: its station, for the list of those met
    // (a run under way: it is no player of it before it has said who it is - nobody's share, no reason to wait - but one of those yet to: K.early)
    t.onpeer = (id, k, addr) => { const rp = K.addPlayer(id, '…'); rp.waitT = performance.now() + 30000; rp.addr = addr || ''; if (K.live || K.soloRun()) { K.players.delete(id); K.early.set(id, rp); } };
    install();
  };
  // (net.js reports only what keeps the room from being reached; once in, a broker's trouble is no reason to stop - the lines between players stand)
  function netErr(why, w) { const m = K.whyText(why, w); if (K.live) { K.msg('⚠ ' + m); return; } K.lobbyErr(m); }
  // a guest's line to the room at station `code`. On the way back after a cut line a try that fails is not the end: it is asked again (back.js)
  K.dial = function (code) {
    K.code = code; K._lineUp = 0;
    const fc = K.Friends ? K.Friends.code() : '';
    const t = K.net = N().guest(code, { v: K.ver(), bt: K.bt(), n: K.name, pid: K.pid(), fc });
    t.onmsg = onMsg;
    // (ask: the host is asked whether to let this one in - waited on longer, said so)
    t.onstage = (s) => { if (s === 'ask') { K._lineUp = 1; if (!K._inRoom) K.UI.step('join', '相手の承諾を待っている…'); return; } if (!K._inRoom && K.role) K.UI.step(s); };
    // (turned away, or the line failed: this try is over, and the wait below with it. Left running, that wait put its own 'no answer from the
    // other side' over the true reason - full, turned down, another version - some twenty seconds after the player had read it)
    t.onerror = (why, w) => { if (K._cut) { K.cutMiss(why, w); return; } if (K.net === t) K.net = null; netErr(why, w); };
    // (a host that never answers - gone, stuck, or a line that opened to nobody). Only the time this page was itself awake counts: a page
    // busy loading - or a machine busy with something else - does not give up on a host it simply had no time to hear. Once the line has
    // reached the host, its page is given longer to answer (it may be loading too).
    const jw = +qs.get('jw') || 25000; let waited = 0, last = performance.now();
    const look = setInterval(() => {
      const now = performance.now(), d = now - last; last = now;
      if (K.role !== 'guest' || K._inRoom || K.net !== t) { clearInterval(look); return; }
      if (d < 2000) waited += d;
      if (waited <= (K._lineUp ? Math.max(jw, 45000) : jw)) return;
      clearInterval(look);
      if (K._cut) { K.cutMiss('time'); return; }
      K.lobbyErr(K.whyText('time')); try { t.close(); } catch (e) { /* gone */ } K.net = null;
    }, 500);
    t.onleave = (id) => { if (K.net !== t) return; if (K._cut && !K.players.has(0)) K.cutAgain(); else K.drop(id); };
    // (the game is wrapped for the host's world only now that the host is there: a page still asking can yet be the host itself - K.turnHost)
    t.onpeer = () => { K._lineUp = 1; K.code = t.to; install(); K.send({ t: 'hi', v: K.ver(), name: K.name, pid: K.pid(), c: N().station.id, fc }); };
  };
  function install() {
    if (K._inst) return;
    K._inst = 1;
    if (K.role === 'host') { K.installHost(); K.installBossObjHost(); } else { K.installGuest(); K.installBossObjGuest(); }
    K.installShopWord();
    K.installSync();
    K.installFx();
    K.installTeam();
    K.installToll();
    if (K.installDuel) K.installDuel();
    if (K.installVersus) K.installVersus();
    if (K.installWatch) K.installWatch();
    if (K.onInstalled) K.onInstalled();
  }
  K.install = install;
  // a page asking to come into a friend's hall, the friend asking to come into this one: this page is the host after all
  K.turnHost = function () {
    if (K._inst || K._inRoom || K.live || K.role !== 'guest') return false;
    const n = K.net; K.net = null; try { if (n) n.close(); } catch (e) { /* gone */ }
    K.role = null; K._opens = 0; K._lineUp = 0; K.players.clear(); K.onInstalled = null;
    K.open(N().station.id, true, K.myName());
    return !!K.net && K.role === 'host';
  };
  // what a refusal or a failed line is called, as a player is told it
  K.whyText = function (why, w) {
    const T = { na: '相手が見つからない', net: 'ネットワークに接続できない', time: '相手から応答がない', full: '満員', closed: '入れない設定になっている', nf: 'フレンドではない', deny: '断られた', busy: '相手は今入れない場所にいる', end: 'そのランは終わった', guide: '相手は手引きの途中' };
    if (why === 'ver') return w === 'you' ? '版が違う・こちらが古い' : w === 'me' ? '版が違う・相手が古い' : '版が違う';
    return T[why] || String(why || '接続できなかった');
  };
  // this page's station (net.js): its address is the friend code (friends.js), the room's code of a test (?room=X&host=1) or the one the
  // address gives (?fid=). Started once; it stays up through runs
  K.station = function () {
    const S = N().station; if (S.state === 'wait' || S.state === 'up') return;
    // (the host back after its line was cut: at the address the others know, whichever it had - back.js K.gather)
    const fixed = K._gaId || (qs.has('room') && qs.has('host') && qs.get('room')) || qs.get('fid') || '';
    N().start(fixed || (K.Friends ? K.Friends.code() : N().code(8)), !!fixed);
  };
  // A knock on this page's station (net.js): who may come into the room here. The build must match; a guest sends the asker on to its own
  // host (vouching for it there when it is a friend of this page); a host takes friends by its rule (friends.js K.Friends.admit) - and opens
  // the room at the first one let in. A room opened by its address (a test's) takes anyone.
  const olderOf = (bt) => { const mine = K.bt(); if (!bt || !mine || Math.abs(bt - mine) < 60000) return ''; return bt < mine ? 'you' : 'me'; };
  const admit = function (k, l) {
    if (String(k.v || '') !== K.ver()) return { no: 'ver', w: olderOf(+k.bt || 0) };
    // (one cut off only asks whether this page is there to come back to, or says that it is not coming: back.js)
    const who = { pid: typeof k.pid === 'string' ? k.pid.slice(0, 16) : '', addr: l.id, fc: typeof k.fc === 'string' ? k.fc.slice(0, 16) : '' };
    if (k.gv) { K.notBack(who); return { no: 'end' }; }
    if (k.pr) K.askedBack(who);
    if (k.pr) return { no: K._gaWait ? 'busy' : (K.role === 'host' && K.net) || (!K.role && K.soloRun() && K.mateOf(who)) ? 'here' : 'end' };
    if (K.role === 'guest') {
      // (both asked for each other's hall at the same moment: the one of the smaller code is the host, the other's line waits for it. Each
      // turned the other away before, and neither got in)
      if (K.net && !K._inRoom && K.net.to === l.id && !qs.has('room') && !(K.Friends && K.Friends.blocked(l.id))) {
        if (N().station.id < l.id) return K.turnHost() ? { ok: 1 } : { no: 'busy' };
        return new Promise((done) => { setTimeout(() => done(K._inRoom && K.net ? { go: K.net.to } : { no: 'busy' }), 12000); });
      }
      if (!K.net || !K._inRoom) return { no: 'busy' };
      if (!(K.Friends && K.Friends.isFriend(l.id))) return { no: 'nf' };
      K.send({ t: 'vc', c: l.id });
      return { go: K.net.to };
    }
    if (G.Tutorial && G.Tutorial.active) return { no: 'busy' };
    const testRoom = qs.has('room') && qs.has('host');
    // (full: not for one whose old line is still counted - the same station back from a reload, or the same page by a new address, its old
    // line fallen silent, as one gone down while its area was being made has, whose place is held for some 30 s; core.js hi lets the old place go)
    // (and the place of one cut off a moment ago is kept for it: back.js)
    const full = () => K.role === 'host' && K.players.size + K.pend.size + K.awaySeats(who) >= K.MAX && ![...K.players.values(), ...K.pend.values()].some((p) => p.id && (p.addr === l.id || (who.pid && p.pid === who.pid && performance.now() - p.seen > 2000)));
    if (full()) return { no: 'full' };
    const ok = () => { if (!K.net) K.open(N().station.id, true, K.myName()); return K.net && K.role === 'host' ? { ok: 1 } : { no: 'busy' }; };
    if (testRoom) return ok();
    // (one who was in this room since the page came up, or is of the run the host has - its line lost, its page reloaded - comes back in, whatever the rule: it is no newcomer)
    if (((been.has(l.id) && K.net && K.role === 'host') || K.mateOf(who)) && !(K.Friends && K.Friends.blocked(l.id))) return ok();
    if (!K.Friends) return { no: 'closed' };
    return Promise.resolve(K.Friends.admit(k, l, !!vouched[l.id] && performance.now() - vouched[l.id] < 60000)).then((d) => (d && d.ok ? (full() ? { no: 'full' } : ok()) : d || { no: 'closed' }));
  };
  // a guest of this room vouches for a friend of its own it sent on here (for a minute); the stations of everyone who has been in the room
  const vouched = {}, been = new Set();
  // (the host's page is a fresh one: those of the run it goes on with are no strangers, and wear the colours they had - back.js)
  K.knowAgain = (m) => { if (m.addr) been.add(m.addr); const k = colKey(m); if (k && m.col > 0) colWas[k] = m.col; };
  K.handlers.vc = function (m, from) { if (K.role === 'host' && K.players.has(from) && typeof m.c === 'string') vouched[m.c.slice(0, 16)] = performance.now(); };
  // your name, as kept (12 letters at most; friends.js keeps it)
  K.myName = () => (K.Friends ? K.Friends.name() : K.cleanName(''));
  // a shop area's shop is each one's own (what is on the shelves, what was bought, the rerolls): said under a shelf's card and the reroll altar's,
  // and once a run as a shop area is entered - in the words of the rules (lobby.js); a travelling merchant's (GM.shop.mini) is everyone's, nothing said
  K.installShopWord = function () {
    const g = GM();
    g.shopNote = (kind) => !K.live || (g.shop && g.shop.mini) ? '' : `<span class="coop-own">${kind === 'reroll' ? 'リロールは自分の品揃えだけ' : '自分だけの品揃え'}</span>`;
    const ea = g.enterArea;
    g.enterArea = function (...a) {
      ownShop();
      const r = ea.apply(this, a);
      try {
        if (g.stage === 'shop' && g.run && !g.run._shopTold) {
          g.run._shopTold = 1;
          setTimeout(() => { if (g.stage === 'shop' && K.live) G.ui.toastSmall('🛒 品揃えは各自別・ピンで仲間に見せる'); }, 1800);
        }
      } catch (e) { console.error(e); }
      return r;
    };
  };
  // This page's own short id, said with its name: what the host keeps for one cut off is kept under it (host.js K.saved), so two of one
  // name do not take each other's things. Kept for the tab (sessionStorage): a reload or the way back in (K.rejoin) keeps it; another tab
  // of the same browser - a second player on the same machine - has its own
  K.pid = function () {
    if (K._pid) return K._pid;
    try { K._pid = sessionStorage.getItem('abyss_coop_pid') || ''; } catch (e) { /* no storage */ }
    if (!K._pid) { K._pid = Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4); try { sessionStorage.setItem('abyss_coop_pid', K._pid); } catch (e) { /* no storage: this page's life only */ } }
    return K._pid;
  };
  // one to wait outside the run under way, in its own hall
  function toOutside(rp) {
    const id = rp.id;
    // (the host's run alone: its own difficulty, not the room's of last time)
    if (!K.live) K.diff = { id: G.Run.cur.id, lv: G.Run.cur.lv | 0 };
    K.players.delete(id); if (rp.body) { G.scene.remove(rp.body.root); K.freeBody(rp.body); rp.body = null; } if (rp.mk) { rp.mk.remove(); rp.mk = null; }
    K.pend.set(id, rp);
    K.send({ t: 'room', id, r: roster(), d: K.diff, cl: K.cols[id], live: 1, a: GM().area, st: GM().stage }, id);
    sendLr(id);
  }
  // Lines that had only just opened as a run began, their page yet to say who it is: not in that run, though the line stands. The page
  // speaks ('hi') and is told of the run under way like anyone who comes to one. Taken along instead, it was sent into the area and then
  // put outside by its own word, alone in a run nobody else was in
  K.early = new Map();
  K.holdEarly = function () { for (const rp of [...K.players.values()]) if (rp.id && rp.id !== K.id && !rp.hi) { K.players.delete(rp.id); K.early.set(rp.id, rp); } };
  K.handlers.hi = function (m, from) {
    if (!K.players.has(from) && K.early.has(from)) K.players.set(from, K.early.get(from));
    K.early.delete(from);
    const rp = K.players.get(from); if (!rp) return;
    rp.hi = 1;
    if (m.v !== K.ver()) { K.send({ t: 'no', why: K.whyText('ver') }, from); K.players.delete(from); return; }
    // the same name coming in while its old line has gone quiet: the same player back from a reload, not a fourth one (the old place is let go first,
    // or a full room of three turns its own member away until the old line times out). A member that is still talking is never taken for it.
    // (the same station is the same player at once: its page reloaded)
    // (by name only when one of the two has no station to tell them apart: two of one name from two stations are two players)
    const ra = rp.addr || (typeof m.c === 'string' ? m.c.slice(0, 16) : '');
    const old = [...K.players.values(), ...K.pend.values()].find((p) => p.id && p.id !== from && ((rp.addr && p.addr === rp.addr) || (m.pid && p.pid === m.pid && performance.now() - p.seen > 2000) || (!(ra && p.addr) && p.name === m.name && performance.now() - p.seen > 2000)));
    if (old) K.drop(old.id);
    const seats = K.awaySeats({ pid: typeof m.pid === 'string' ? m.pid.slice(0, 16) : '', addr: ra, fc: typeof m.fc === 'string' ? m.fc.slice(0, 16) : '' });
    if (K.players.size + K.pend.size + seats > K.MAX) { K.send({ t: 'no', why: K.whyText('full') }, from); K.players.delete(from); return; }
    rp.pid = typeof m.pid === 'string' ? m.pid.slice(0, 16) : '';
    if (typeof m.c === 'string' && !rp.addr) rp.addr = m.c.slice(0, 16);
    // (the friend code of its save: the same one when its station has had to take a stand-in address - host.js K.lateJoin)
    rp.fc = typeof m.fc === 'string' ? m.fc.slice(0, 16) : '';
    if (rp.addr) been.add(rp.addr);
    giveCol(rp);
    rp.name = K.cleanName(m.name); m.name = rp.name; rp.rdy = false; rp.waitT = Math.min(rp.waitT || 0, performance.now() + 12000); // (it has spoken: of the 30 s given to a line that has just opened, 12 s are left for its page to settle; after that one that falls silent is let go as anyone is)
    // a run under way (a shared one, or the host's own alone): one who comes in waits outside it (K.pend) - choosing a class in its hall - until it
    // says it comes in ('lj')
    if (K.live || K.soloRun()) { toOutside(rp); return; }
    for (const o of K.players.keys()) if (o && o !== from) K.send({ t: 'roster', r: roster() }, o);
    K.send({ t: 'room', id: from, r: roster(), d: K.diff, cl: K.cols[from], ga: K.gaMsg() }, from);
    K.UI.log(`<b>${G.U.esc(m.name)}</b> が入った`); K.notice('ok');
    sendLr(); roomScreen();
  };
  // the room's list of names, with each one's station (a, for the list of those met: friends.js)
  const roster = () => [...K.players.values()].map((p) => [p.id, p.name, p.id === K.id ? (N().station.id || '') : p.addr || '', K.cols[p.id]]);
  K.roster = roster;
  // (the list made anew drops the old entries: what stood for each on the screen - its figure, its mark overhead - goes with them, made
  // again for the new entry when it is next heard. Left behind, a mark stayed where it was last put, a 💀 of a fall long past)
  K.dropLook = function (rp) {
    if (!rp || rp.id === K.id) return;
    if (rp.body) { G.scene.remove(rp.body.root); K.freeBody(rp.body); rp.body = null; }
    if (rp.mk) { rp.mk.remove(); rp.mk = null; }
  };
  K.handlers.roster = function (m) {
    if (K.live) { for (const [id, , , c] of m.r) readCol(id, c); for (const [id, nm, a] of m.r) if (!K.players.has(id)) { K.addPlayer(id, nm).addr = typeof a === 'string' ? a.slice(0, 16) : ''; K.feed(`${G.U.esc(nm)} が${m.bk === id ? '戻った' : '参加した'}`, true); K.notice('ok'); } return; }
    // (what each has chosen stays: the list says only who is in)
    const was = new Map(K.players);
    for (const o of was.values()) K.dropLook(o);
    K.players.clear();
    for (const [id, nm, a, c] of m.r) {
      readCol(id, c);
      const o = was.get(id), rp = K.addPlayer(id, id === K.id ? K.name : nm); if (typeof a === 'string') rp.addr = a.slice(0, 16);
      if (o) { rp.cls = o.cls; rp.rdy = o.rdy; if (id !== K.id && o.name !== nm && o.name !== '…') K.UI.log(`<b>${G.U.esc(o.name)}</b> が <b>${G.U.esc(nm)}</b> に名前を変えた`); }
      else if (id !== K.id && K._inRoom) { K.UI.log(`<b>${G.U.esc(nm)}</b> が入った`); K.notice('ok'); }
    }
    // (one waiting to come into a run under way is not on the list: it keeps its own place, as K.handlers.room gives it)
    if (!K.players.has(K.id)) { const me = K.addPlayer(K.id, K.name), o = was.get(K.id); if (o) { me.cls = o.cls; me.rdy = o.rdy; } }
    for (const [id, o] of was) if (!K.players.has(id) && id !== K.id) K.UI.left(o);
    roomScreen();
  };
  K.handlers.no = function (m) { if (K.live || !K.net) return; if (K._cut) { K.cutMiss(m.why); return; } K.lobbyErr(m.why); K.net.close(); K.net = null; };
  K.handlers.room = function (m) {
    K.id = m.id; K._inRoom = true; K.diff = m.d || K.diff;
    K.lateInfo = m.live ? { a: m.a, st: m.st } : null;
    if (K._cut) K.cutRoom(m);
    const was = new Map(K.players);
    for (const o of was.values()) K.dropLook(o);
    K.players.clear();
    readCol(m.id, m.cl);
    for (const [id, nm, a, c] of m.r) { readCol(id, c); const o = was.get(id), rp = K.addPlayer(id, nm); if (typeof a === 'string') rp.addr = a.slice(0, 16); if (o) { rp.cls = o.cls; rp.rdy = o.rdy; } }
    // (one waiting to come into a run under way is not on the room's list yet: it is shown in its own place meanwhile)
    if (!K.players.has(K.id)) K.addPlayer(K.id, K.name);
    K.players.get(K.id).cls = G.Classes.last();
    K.lobbyErr('', true);
    roomScreen();
    if (!was.size) K.UI.log(K.lateInfo ? `ラン中の仲間に参加：エリア ${m.a}` : `${G.U.esc((K.players.get(0) || {}).name || '')} の降下口に入った`);
    sayLs();
    // (opened by its address - a test, or coming back in after a reload or a cut line: straight into the run, with the class of last time)
    if (K.lateInfo && K.byAddr()) K.lateEnter();
  };
  // both sides, when the run begins (quiet: the host's own run, going on - no dark between)
  K.started = function (quiet) { K._fxq = 0;
    if (K._cut) K.cutEnd();
    K.away.clear(); K.awList = []; K.downWait = null; K._post = false; K._resShown = 0; K._hostLeft = 0;
    if (!quiet) K.UI.depart();
    K.live = true;
    for (const rp of K.players.values()) rp.seen = performance.now();
    K.hudEl.style.display = '';
    K.feed && K.feed(coopHint(), true);
  };

  function start() {
    const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    K.hudEl = el('div', 'coop-hud'); K.hudEl.style.display = 'none';
    K.backEl = el('div', 'coop-back');
    K.msgEl = el('div', 'coop-msg');
    K.waitEl = el('div', 'coop-wait'); if (K.NuRoom) K.NuRoom.dress(K.waitEl);
    // (their places in the HUD: the cards at the top of the right column, the wait as a line under the middle's card - hudlay.js, ui.js)
    if (G.HudLay) G.HudLay.put(K.hudEl, 'right');
    (G.ui.midLines || (G.ui.midLines = [])).push(K.waitEl);
    // your own falling in a shared run: the world must not stop behind a death screen
    const pd0 = GM().playerDied;
    GM().playerDied = function () { if (K.live) return K.onDown(); return pd0.apply(this, arguments); };
    // what the host keeps of its guests' things (host.js K.saved) belongs to one run (its number, K.runId) and goes when another begins - the
    // next run, shared or alone, never hands out the last one's
    const st0 = GM().startRun;
    GM().startRun = function () { K.saved = {}; return st0.apply(this, arguments); };
    // A run begun in a room is written to a record of the host's like one begun alone (host.js K.begin), and what the host keeps of its
    // guests' things is written with it, at every area's entrance (d.team). Taken up again - alone, or together (back.js, hall.js) - each one
    // who comes back into it gets what was kept for them (host.js K.lateJoin). Plain data only: what the guests sent, as it came over the line
    const sr0 = GM().saveRun;
    GM().saveRun = function () {
      const r = sr0.apply(this, arguments);
      try {
        const g = GM(); if (!g.slot || !K.saved) return r;
        if (K.stampSaved && K.live && K.role === 'host') K.stampSaved();
        const rid = K.runId(), team = {}; let n = 0;
        for (const k of Object.keys(K.saved)) { const s = K.saved[k]; if (s && s.r === rid && s.d) { team[k] = { name: s.name, addr: s.addr || '', fc: s.fc || '', d: s.d }; n++; } }
        if (!n) return r;
        const d = g.loadRun(); if (!d) return r;
        d.team = JSON.parse(JSON.stringify(team));
        localStorage.setItem(g.runKey(), JSON.stringify(d));
      } catch (e) { console.error(e); }
      return r;
    };
    const cr0 = GM().continueRun;
    GM().continueRun = function (s) {
      // (before the run is taken up: its record is written anew at the area's entrance, the team's things with it)
      const g = GM(), P = G.player; let led = null;
      K.saved = {};
      try {
        const d = g.loadRun(s);
        if (d && d.run) {
          if (!d.run.rid) { d.run.rid = g.newRid(); localStorage.setItem(g.runKey(s), JSON.stringify(d)); } // (a run from before they had numbers)
          // (a lantern burnt since the entrance stays burnt, and one who was down comes up with half its health: back.js led)
          led = K.ledOf(d);
          if (d.team && typeof d.team === 'object') for (const k of Object.keys(d.team)) {
            const t = d.team[k], l = led && led[k]; if (!t || !t.d) continue;
            t.d.at = null; t.d.down = 0;
            if (l) { if (Number.isFinite(l[0])) t.d.revives = Math.min(t.d.revives ?? 3, l[0]); if (l[1]) { t.d.down = 1; t.d.at = [-1, 0, 0, 0]; } }
            K.saved[k] = { name: t.name, addr: t.addr || '', fc: t.fc || '', d: t.d, r: d.run.rid };
          }
          if (d.mid && d.mid.area === d.area && d.mid.kind === d.kind) led = null; // (taken up from the middle of it: its own numbers are the later ones)
          if (led && led.h && Number.isFinite(led.h[0]) && led.h[0] < d.revives) { d.revives = led.h[0]; localStorage.setItem(g.runKey(s), JSON.stringify(d)); }
        }
      } catch (e) { console.error(e); }
      const r = cr0.apply(this, arguments);
      try { if (led && led.h && led.h[1] && g.run) { P.hp = Math.max(1, Math.round(P.stats.maxHp * 0.5)); const d2 = g.loadRun(); if (d2) { d2.hp = P.hp; localStorage.setItem(g.runKey(), JSON.stringify(d2)); } } } catch (e) { console.error(e); }
      return r;
    };
    // to the title from a shared run: out of the room instead - the page comes up again in the hall
    const tt0 = GM().toTitle;
    GM().toTitle = function () { if (K.live) { K.sayBye(K.keptRun()); K.live = false; return K.quit(); } return tt0.apply(this, arguments); };
    // (giving up or putting aside a shared run: out of the room the same way - the page comes up again in the hall)
    const lr0 = GM().leaveRun;
    if (lr0) GM().leaveRun = function () { if (K.live) { K.sayBye(K.keptRun()); K.live = false; return K.quit(); } return lr0.apply(this, arguments); };
    // (the host's solo run that friends came into goes on being written at each area's entrance; but not midway through an area made for
    // more than one - its foes as strong as for the team - lest it be gone on with alone so. Alone again, from the next area: midsave.js)
    if (G.MidSave) { const shared = () => K.role !== 'host' || K.players.size > 1 || (K._pcUsed || 1) > 1; G.MidSave.hold = () => (!!K.live || !!K._leaving) && shared(); }
    // your shots are drawn on the others' screens (a line from you along your aim, a few per second at most)
    const sh = G.weapons.shoot;
    let shotT = 0, heard = null, loud = null, breath = false;
    // (the shots not said yet - a fast gun fires more than once in 110 ms: they go with the next word, n and g, or, if it has stopped, by
    // themselves a moment later as a sound alone: K.hearGun. The lines drawn and what the foes hear stay one to a word)
    let unsaid = 0, firedT = 0, lateTm = 0;
    const gunWord = (w, st) => { const m = { snd: st && st.sound || '', pj: st && st.proj ? 1 : 0 }; if (w && w.def) { m.gi = w.def.id; m.gr = w.def.rarity; } if (st && (st.auto || st.autoShot)) m.au = 1; return m; };
    // what solo's W.shoot tells the foes of your shot (enemies.js E.heardShot: the muzzle, the kind of gun, suppressed or not) goes out with it, so the
    // host's foes hear a guest's shots too (host.js K.remoteShot). Of the shots between two messages the loudest is sent.
    const hs = G.enemies.heardShot;
    if (hs) G.enemies.heardShot = function (pos, arch, quiet) { if (K.own > 0 || breath) heard = { p: pos.clone(), arch, quiet: quiet === 2 ? 2 : quiet ? 1 : 0 }; return hs.call(this, pos, arch, quiet); };
    let hands = 0;
    const saying = (sh) => function (w, st) {
      K.own++; heard = null;
      let r; try { r = sh.call(G.weapons, w, st); } finally { K.own--; }
      if (heard && (!loud || loud.quiet > heard.quiet)) loud = heard;
      const now = performance.now(), on = (K.live || K.hall) && K.net, gap = now - firedT; firedT = now;
      clearTimeout(lateTm); unsaid = on ? unsaid + 1 : 0; const hand = G.Dual && G.Dual.side() === 'L' ? 2 : 1; hands |= hand;
      if (on && now - shotT <= 110) {
        const q = heard && heard.quiet ? 1 : 0;
        lateTm = setTimeout(() => { const n = unsaid; unsaid = hands = 0; if (n && K.fxSay && (K.live || K.hall)) K.fxSay(['sg', Object.assign(gunWord(w, st), { i: K.id, n, g: Math.round(gap), q, p: K.vec(G.player.chestPos()) })]); }, Math.max(50, gap * 1.25));
      } else if (on) {
        const n = unsaid, g = Math.round((now - shotT) / n); unsaid = 0; shotT = now;
        const P = G.player, c = G.camera, d = V(0, 0, -1).applyQuaternion(c.quaternion), a = P.chestPos().add(d.clone().multiplyScalar(0.6)), b = a.clone().addScaledVector(d, st && st.proj ? 12 : 45);
        // (the gun, for its own recording on the others' screens: a named one has one of its own; and fast fire)
        const m = Object.assign({ t: 'sh', i: K.id, a: K.vec(a), b: K.vec(b) }, gunWord(w, st));
        if (hand === 2) m.l = 1; if (n > 1 && hands === 3) m.hb = 1; hands = 0;   // (the left hand's gun; the other's among them since the last word)
        if (n > 1) { m.n = Math.min(12, n); m.g = g; }
        if (loud) { m.ar = loud.arch || ''; m.q = loud.quiet; m.m = K.vec(loud.p); m.o = K.vec(P.pos); loud = null; }
        K.send(m);
      }
      return r;
    };
    G.weapons.shoot = saying(sh);
    G.weapons.rapidShot = saying(G.weapons.rapidShot); // (連続射撃's rounds: no W.shoot of the gun's)
    // a flamethrower's breath goes past W.shoot (weapons.js W.fireFlame): the host's foes hear it as they hear a shot, and the others see it
    const ff = G.weapons.fireFlame;
    G.weapons.fireFlame = function (w, st) {
      breath = true; heard = null;
      let r; try { r = ff.apply(this, arguments); } finally { breath = false; }
      if (heard && (!loud || loud.quiet > heard.quiet)) loud = heard;
      const now = performance.now();
      if ((K.live || K.hall) && K.net && loud && now - shotT > 110) {
        shotT = now;
        const P = G.player, d = V(0, 0, -1).applyQuaternion(G.camera.quaternion), a = P.chestPos().add(d.clone().multiplyScalar(0.6));
        K.send({ t: 'sh', i: K.id, a: K.vec(a), b: K.vec(a.clone().addScaledVector(d, (st && st.range) || 10)), snd: '', fl: 1, ar: loud.arch || '', q: loud.quiet, m: K.vec(loud.p), o: K.vec(P.pos) });
        loud = null;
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
    G.ui.pause = function () {
      up.apply(G.ui, arguments);
      const p = document.querySelector('#screens .panel'), q = document.querySelector('#p-quit');
      // (alone: the keys of the ping and the chat, where there are keys - in the training Enter moves its pages on instead)
      if (!K.live && G.NuMenu) { if (!(G.Tutorial && G.Tutorial.active)) G.NuMenu.team({ keys: coopHint() }); return; }
      if (!K.live) { const h = coopHint(); if (p && h && !(G.Tutorial && G.Tutorial.active)) p.insertAdjacentHTML('beforeend', `<div class="coop-keys" style="margin-top:6px;font-size:11px;color:var(--dim)">${h.trim()}</div>`); return; }
      // (putting the run aside is leaving it here: the one button, which says what stays)
      { const su = document.querySelector('#p-susp'); if (su) su.remove(); }
      if (q) { q.textContent = '🚪 抜ける'; q.onclick = () => { G.sfx.ui('click'); G.ui.choice('抜けますか？', K.role === 'host' ? (K.keptRun() ? '仲間のランもここで終わる。自分のランは続きから再開できる。' : '仲間のランもここで終わる。') : 'ランから抜けて降下口へ戻る。', [{ icon: '🚪', label: '抜ける', onPick: () => K.quit() }], () => G.ui.pause()); }; }
      if (G.NuMenu) { const H = G.NUI.hud, P = G.player; G.NuMenu.team({ live: true, keys: coopHint(), stats: K.statsHTML && !K.boutOn() ? K.statsHTML() : '', rows: H && H.el && K.hudEl ? () => [K.boutOn() ? '' : K.statsHTML(), H.mate({ name: K.name, col: K.colOf(K.id), hp: P.hp, max: P.stats.maxHp, down: P.dead, rev: K.boutOn() ? undefined : P.revives }) + (K.hudEl._h || '')] : null }); return; }
      if (p) p.insertAdjacentHTML('beforeend', '<div style="margin-top:8px;font-size:11px;color:#c9a070">仲間といる間はメニュー中も時間が止まらない<br>' + coopHint() + '</div>' + (K.statsHTML && !K.boutOn() ? K.statsHTML() : ''));
    };
    const pu = G.player.update;
    // (down, your keys are taken away every frame. The key that burns a soul lantern - and the one that folds the last blows, team.js -
    // is read before that: read anywhere later - as it was, in team.js after the update - it was always gone already and the lantern
    // never burned by the key; the hold that gives up waiting for one cut off likewise, back.js)
    G.player.update = function (dt) {
      if (this.dead && K.live) { const burn = !K.chatting && G.input.hit('interact'), flip = !K.chatting && G.input.hit('reload'); K.giveHold(G.input.hit('interact'), G.input.up('interact')); clearKeys(); if (flip) K.tookFlip(); if (burn) K.lantern(); }
      return pu.call(this, dt);
    };
    // the item wheel slows the foes in solo; here the foes are everyone's, so it does not
    const tf = G.ui.timeFx;
    G.ui.timeFx = function (k, dt) {
      const g = GM();
      if (K.live && G.abilities.wheelOpen && G.abilities.wheelOpen()) { const slow = g.chronoT > 0 ? g.chronoSlow || 0 : 0; g.enemyTimeScale = 1 - slow; }
      return tf.call(G.ui, k, dt);
    };
    lobby();
    // (the hall of descent as the room: hall.js; the friends: friends.js)
    if (K.installHall) K.installHall();
    K.installBack();
    N().admit = admit;
    if (K.Friends) K.Friends.install();
    // (the ping and the chat work alone too: team.js)
    K.installTeam();
    last = performance.now();
    requestAnimationFrame(loop);
    // (a room in the address - the tests' way, and the way back in after a cut line: opened at once)
    // (a name in the address - a test's: this page's only, not kept)
    const auto = qs.get('room'), nm = qs.get('name');
    if (nm && K.Friends) K.Friends.setName(nm, true);
    // (first of all what this tab left to go back to: a run cut off, as its host or its guest - back.js)
    K.comeBack(() => { if (auto) K.open(auto, qs.has('host'), K.cleanName(nm || (qs.has('host') ? 'H' : 'G'))); });
  }
  // (the rest of js/coop and the wire must be in before the lobby opens: a room in the address is opened at once and needs every part)
  const ready = () => window.CoopNet && K.installHall && K.installHost && K.installGuest && K.installSync && K.installFx && K.installTeam && K.installToll && K.installBossObjHost && K.installBossObjGuest && K.installBack && K.buildBody && K.UI && K.Friends;
  const wait = () => { if (G.game && G.game.state === 'title' && ready()) start(); else setTimeout(wait, 100); };
  // (loaded after the page has finished loading - put in later by a script - it starts at once: the load event is long past)
  if (document.readyState === 'complete') wait(); else window.addEventListener('load', wait);
})();
