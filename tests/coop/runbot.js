// The bot of the whole-run tests (tests/coop/fullrun.js puts it into every page of a run). It goes the player's own way: it WALKS (the
// keys held, the way found on the area's nav), picks its boon by a click on the card, picks up a 秘伝の書 and enters the rift with the
// interact key, stands before the guardian's shut door until it opens, and walks into a gate. Only the fight is made short: what it
// has in sight loses its health at a set pace (C.damageEnemy, the way a shot's damage goes), and it cannot die (G.game.dev.god).
// Nothing is teleported, no gate opened, no screen taken away - unless the watcher says it is stuck (RB.assist), and that is a failure.
//   window.__rb: { opt, log, snap(), start(), stop() }
window.__rb = window.__rb || (function () {
  const RB = { on: false, log: [], assist: 0, goal: null, visited: [], cards: 0, tomes: 0, hits: 0, screens: 0, waits: false, dead: 0 };
  RB.opt = { foe: 2.2, boss: 40, prefs: [], use: 1, chests: 2, take: true, id: 0, gate: -1, hold: false };
  const say = (x) => { RB.log.push(`[${G.game.area}${G.game.stage ? ' ' + G.game.stage : ''} ${Math.round(G.game.time)}s] ` + x); if (RB.log.length > 400) RB.log.splice(0, 100); };
  const held = {};
  const key = (type, code) => window.dispatchEvent(new KeyboardEvent(type, { code, key: code, bubbles: true, cancelable: true }));
  const press = (code, on) => { if (on === !!held[code] && (!on || G.input.keys[code])) return; held[code] = on; key(on ? 'keydown' : 'keyup', code); };
  const letGo = () => { for (const k of Object.keys(held)) if (held[k]) press(k, false); };
  const taps = {};
  const tap = (code, gap) => { const n = performance.now(); if (n - (taps[code] || 0) < (gap || 500)) return false; taps[code] = n; key('keydown', code); setTimeout(() => key('keyup', code), 90); return true; };
  // ---- walking ----
  const nav = { w: null, d: null, k: '', t: 0, dir: { x: 0, z: 0 } };
  let still = 0, lx = 0, lz = 0, side = 0, sgn = 1, hops = 0;
  function way(tx, tz, ty, fresh) {
    const w = G.world, P = G.player; if (!w || !w.nf || !w.ndist) return null;
    const k = Math.round(tx) + ',' + Math.round(tz) + ',' + Math.round(ty || 0);
    if (nav.w !== w || nav.k !== k || G.game.time - nav.t > (fresh || 6)) {
      if (nav.w !== w || !nav.d || nav.d.length !== w.ndist.length) nav.d = new Float32Array(w.ndist.length);
      nav.d.fill(Infinity); const own = w.ndist, was = w.flowTarget; w.ndist = nav.d; try { w.updateFlow(tx, tz, ty || 0); } catch (e) { /* straight on */ } finally { w.ndist = own; w.flowTarget = was; }
      nav.w = w; nav.k = k; nav.t = G.game.time;
    }
    const i = w.navIdx(P.pos.x, P.pos.z, P.pos.y); RB.navD = i >= 0 ? nav.d[i] : Infinity;
    return w.flowDir(P.pos.x, P.pos.z, nav.dir, P.pos.y, nav.d);
  }
  // Off the area's nav altogether (a ruin whose only door gives on a ledge the foes do not walk): the way out felt for by the body's own width,
  // half a metre at a time, to the nearest ground the nav knows. None at all: a place one cannot leave on foot, and that is told
  // (to: the ways to where it is going. On ground the nav knows with no way on from it - foes drop to it and do not come back, the great
  // pillars' low blocks -, felt for to the nearest from which there is one: a step up of a metre is one no foe takes. Off all ways too, that
  // first, and any ground the nav knows only where there is none such: hanging over the low block's edge, half a metre back was the way out)
  let lost = 0, out = null;
  function feel(to) {
    const w = G.world, P = G.player, S = 0.5, R = 64, n = R * 2 + 1, from = new Int32Array(n * n).fill(-1), ys = new Float32Array(n * n), Q = [R * n + R], X = (c) => P.pos.x + ((c % n) - R) * S, Z = (c) => P.pos.z + (((c / n) | 0) - R) * S;
    from[Q[0]] = Q[0]; ys[Q[0]] = P.pos.y;
    for (let h = 0; h < Q.length; h++) {
      const c = Q[h], x = X(c), z = Z(c), y = ys[c], j = w.navIdx(x, z, y + 0.4);
      if (h && j >= 0 && !w.nb[j] && (to ? to[j] < 1e8 : !w.reachMask || w.reachMask[j]) && Math.abs(w.nf[j] - y) < 0.5) { const L = []; for (let k = c; from[k] !== k; k = from[k]) L.unshift([X(k), Z(k)]); return L; }
      for (const d of [1, -1, n, -n]) {
        const k = c + d; if (k < 0 || k >= n * n || from[k] >= 0 || Math.abs((k % n) - (c % n)) > 1) continue;
        const nx = X(k), nz = Z(k), f = w.floorBelow(nx, y + 1.2, nz); if (!(f > -50) || f > y + 1.1 || f < y - 6) continue;
        // (no room to stand right by a step of a metre, but to jump: half a metre at a time the place before it was passed over, and the step with it)
        if (!w.boxFree(nx - 0.36, f + 0.5, nz - 0.36, nx + 0.36, f + 1.75, nz + 0.36) && !w.boxFree(nx - 0.36, f + 1.12, nz - 0.36, nx + 0.36, f + 2.9, nz + 0.36)) continue;
        from[k] = c; ys[k] = f; Q.push(k);
      }
    }
    return null;
  }
  // (down in the melt or the trench: up by the nearest of its ladders, faced and held on to)
  function ladder(dt) {
    const w = G.world, P = G.player; let b = null, bd = 40; for (const l of w.ladders || []) { if (P.pos.y > l.y1 - 0.4 || P.pos.y < l.y0 - 1) continue; const d = Math.hypot(l.x - P.pos.x, l.z - P.pos.z); if (d < bd) { bd = d; b = l; } }
    if (!b) return false; if (RB.lad !== b) { RB.lad = b; say(`up a ladder at ${b.x.toFixed(1)},${b.z.toFixed(1)}, ${bd.toFixed(1)} m off`); }
    const tx = bd > 0.5 ? b.x - P.pos.x : b.dir[0], tz = bd > 0.5 ? b.z - P.pos.z : b.dir[1]; P.yaw = Math.atan2(-tx, -tz); P.pitch = 0; press('KeyW', true); press('ShiftLeft', false);
    still += dt; if (Math.hypot(P.pos.x - lx, P.pos.z - lz) > 0.5) { lx = P.pos.x; lz = P.pos.z; still = 0; } else if (still > 1 && bd > 0.8) { still = 0; tap('Space', 200); side = 0; P.yaw += 0.9 * (sgn = -sgn); }
    return true;
  }
  // (standing on ground the nav knows: what is not to be got to is the goal, not the way off)
  const onWays = () => { const w = G.world, P = G.player, i = w.navIdx(P.pos.x, P.pos.z, P.pos.y); return i >= 0 && !w.nb[i] && (!w.reachMask || !!w.reachMask[i]) && Math.abs(w.nf[i] - P.pos.y) < 1.4; };
  // where one stands to reach for a thing: the nearest ground to it there is a way to (a shelf, an altar stand on ground of their own)
  function beside(p) {
    const w = G.world; let b = null, bd = 1e9;
    for (let dx = -3; dx <= 3; dx += 0.5) for (let dz = -3; dz <= 3; dz += 0.5) { const x = p.x + dx, z = p.z + dz, i = w.navIdx(x, z, p.y); if (i < 0 || w.nb[i] || (w.reachMask && !w.reachMask[i]) || w.nf[i] > p.y + 0.6 || w.nf[i] < p.y - 3.4) continue; const d = Math.hypot(dx, dz); if (d < bd) { bd = d; b = { x: Math.floor(x) + 0.5, z: Math.floor(z) + 0.5, y: w.nf[i] }; } }
    return b || p;
  }
  function wayOut(dt, on) {
    const P = G.player; if (!on && ladder(dt)) return true;
    if (!out || out.w !== G.world || G.game.time - out.t > 12 || (!out.L && out.on && !on)) { if (!P.grounded && !P.swimming) return false; const L = feel(nav.d) || (on ? null : feel(null)); out = { w: G.world, t: G.game.time, L, i: 0, on }; if (on && !L) return false; say((L ? `off the ways, out by ${L.length * 0.5} m` : 'SEALED IN: no way out on foot') + ' from ' + [P.pos.x, P.pos.y, P.pos.z].map((v) => v.toFixed(1))); if (!L) RB.sealed = (RB.sealed || 0) + 1; }
    if (!out.L) return false;
    while (out.i < out.L.length - 1 && Math.hypot(out.L[out.i][0] - P.pos.x, out.L[out.i][1] - P.pos.z) < 0.45) out.i++;
    const q = out.L[out.i], dx = q[0] - P.pos.x, dz = q[1] - P.pos.z; P.yaw = Math.atan2(-dx, -dz); P.pitch = 0; press('KeyW', true); press('ShiftLeft', false);
    still += dt; if (Math.hypot(P.pos.x - lx, P.pos.z - lz) > 0.5) { lx = P.pos.x; lz = P.pos.z; still = 0; } else if (still > 0.6) { still = 0; tap('Space', 200); }
    return true;
  }
  // (on another storey than y: right over it or under it is not there)
  const off = (y) => Math.abs((y || 0) - G.player.pos.y) > 3;
  let wetT = 0;
  function walk(tx, tz, ty, dt, o) {
    o = o || {}; const P = G.player, d = o.straight ? null : way(tx, tz, ty, o.fresh);
    // (some seconds on ground it knows, and no way from there: out of it too. None out: it is the goal that lies off the ways, and it goes straight at it)
    const on = !o.straight && !(RB.navD < 1e8) && onWays();
    if (o.straight || RB.navD < 1e8) lost = 0; else if ((lost += dt) > (on ? 4 : 1.2) && P.grounded !== undefined && wayOut(dt, on)) return (RB.dist = Math.hypot(tx - P.pos.x, tz - P.pos.z)); else if (lost < 0.1) out = null;
    let dx = tx - P.pos.x, dz = tz - P.pos.z; const far = Math.hypot(dx, dz); RB.dist = far; if (o.straight) RB.navD = far;
    if (d && (far > 1.6 || off(ty))) { dx = d.x; dz = d.z; }
    still += dt; if (Math.hypot(P.pos.x - lx, P.pos.z - lz) > 0.7) { lx = P.pos.x; lz = P.pos.z; still = 0; hops = 0; }
    // (a cell's iron gate, shut, right there and no getting on: opened, as anyone would)
    if (still > 0.5) { const g = (G.world.interactables || []).find((q) => q.type === 'celldoor' && q.door.state === 'closed' && Math.hypot(q.pos.x - P.pos.x, q.pos.z - P.pos.z) < 2.8 && Math.abs(q.pos.y - P.pos.y) < 2.5); if (g) { letGo(); lookAt(g.pos); if (tap('KeyE', 700)) say('a cell door tried, ' + g.door.state); return far; } }
    if (side > 0) side -= dt;
    P.yaw = Math.atan2(-dx, -dz) + (side > 0 ? sgn * 1.15 : 0); if (!o.look) P.pitch = 0;
    // (no running in water nor for a moment after: leaping out of it at a run, the jump held, it flew past the foot of the stairs time and again)
    if (P.swimming) wetT = G.game.time + 2; else if (wetT > G.game.time + 2) wetT = 0;
    press('KeyW', true); press('ShiftLeft', far > 6 && !o.slow && G.game.time > wetT);
    if (P.swimming || held.Space) press('Space', !!P.swimming); // (in deep water: the jump held, up to the surface and out over its edge)
    if (still > 0.8 && !o.push) { tap('Space', 200); hops++; still = 0.35; if (hops % 2 === 0) { side = 0.35 + (hops % 6) * 0.14; sgn = -sgn; } }
    return far;
  }
  const lookAt = (p) => { const P = G.player, e = P.eyePos ? P.eyePos() : P.pos; const dx = p.x - e.x, dy = p.y - e.y, dz = p.z - e.z; P.yaw = Math.atan2(-dx, -dz); P.pitch = Math.atan2(dy, Math.hypot(dx, dz)); };
  // ---- the fight ----
  const foes = () => G.enemies.list.filter((e) => e.alive && !e.dying && !e.ally && !e.isTarget && !e.removed && !(e.def && e.def.id === 'mimic_gold'));
  // (skipAt: one the test keeps from being hit. A foe stood beside for five seconds and not to be hit is left for a while: there are others)
  const left = new WeakMap(), kept = (e) => { const s = RB.opt.skipAt; return !!s && Math.hypot(e.pos.x - s[0], e.pos.z - s[1]) < 0.8; };
  const open = (e) => !kept(e) && !(left.get(e) > G.game.time) && e.state !== 'spawn' && !e.untargetable && !e.burrowed && !e.invuln && !(e.isInvuln && e.isInvuln({ src: 'bullet' }));
  const mid = (e) => (e.centerPos ? e.centerPos() : e.pos);
  const sees = (e) => { const P = G.player, c = mid(e); return G.world.los({ x: P.pos.x, y: P.pos.y + 1.62, z: P.pos.z }, c); };
  const V3 = (p) => new THREE.Vector3(p.x, p.y, p.z);
  let hitT = 0, seen = null, seenT = 0;
  function strike(e, share, dt) {
    hitT += dt; if (hitT < 0.25) return; const k = hitT; hitT = 0;
    const P = G.player, c = mid(e), B = G.bosses.all ? G.bosses.all() : [], b = B.find((q) => q.parts && q.parts.includes(e));
    const mx = b ? b.maxHp : e.maxHp + (e.maxShield || 0);
    G.combat.damageEnemy(e, Math.max(8, mx * k / share), { src: 'bullet', pos: V3(c), dir: V3(c).sub(P.pos).normalize() }); RB.hits++;
  }
  function fight(dt) {
    const P = G.player, L = foes(), up = L.filter(open); if (!up.length) return false;
    let e = null, bd = 1e9; for (const q of up) { const d = q.pos.distanceTo(P.pos) + (q === seen ? -3 : 0); if (d < bd) { bd = d; e = q; } }
    if (e !== seen) { seen = e; seenT = G.game.time; }
    const big = !!e.boss, ok = RB.assist || (bd < (big ? 90 : 26) && sees(e));
    if (ok) { seenT = G.game.time; lookAt(mid(e)); strike(e, big ? RB.opt.boss : e.maxHp > 0 && e.hunt ? RB.opt.foe * 4 : RB.opt.foe, dt); if (bd < 9 || G.world.final) { press('KeyW', false); press('ShiftLeft', false); return true; } }
    if (!big && !ok && bd < 4 && G.game.time - seenT > 5) left.set(e, G.game.time + 20);
    if (big && G.game.time - seenT > 6) strike(e, RB.opt.boss, dt); // (a guardian behind its own pillar: hit all the same, after a while)
    if (G.world.final) { press('KeyW', false); return true; }          // (over the void: stand on the tile you are on)
    walk(e.pos.x, e.pos.z, e.pos.y, dt, { fresh: 1.2, look: ok });
    return true;
  }
  // ---- the screens ----
  let scrT = 0, scrN = 0, scrKey = '';
  function screens(now) {
    const GM = G.game, S = document.getElementById('screens'), st = GM.state;
    if (st !== scrKey) { scrKey = st; scrT = now; scrN = 0; }
    const t = now - scrT; if (RB.opt.freeze && RB.opt.freeze === st) return;
    if (document.getElementById('v-title')) { if (t > 1500 && !RB.opt.stayEnd) { const b = document.getElementById('v-title'); if (!RB.clicked || now - RB.clicked > 15000) { RB.clicked = now; say('result: ' + b.textContent.trim() + ' pressed'); b.click(); } } return; }
    // (a shared run lost: its own screen, js/coop/hall.js)
    const th = document.getElementById('coop-tohall'); if (th && th.offsetParent) { if (t > 1500 && !RB.opt.stayEnd && now - (RB.homeT || 0) > 5000) { RB.homeT = now; say('lost: ' + th.textContent.trim() + ' pressed'); th.click(); } return; }
    const rv = document.getElementById('rv-yes'); if (rv) { if (t > 700) { say('a lantern burned'); RB.dead++; rv.click(); } return; }
    // (down in a shared run, the world going on: there is no screen to shut. Its keys pressed all the same, the pause came up and went, and to the
    // watcher a run that stood still was one that came on)
    if (st === 'playing') return;
    if (st === 'buff') {
      const c = [...document.querySelectorAll('#screens :is(.card, .nu-card), #screens .skp-row, #screens .choice')].filter((q) => !q.classList.contains('disabled'));
      if (t > 500 && c.length && now - (RB.cardT || 0) > 700) { RB.cardT = now; const q = c[Math.floor(Math.random() * c.length)]; q.click(); if (q.classList.contains('nu-card') || q.classList.contains('on')) q.click(); const go = document.querySelector('#screens .pick-go'); if (go && !go.disabled) go.click(); RB.cards++; }
      if (t > 12000 && now - (RB.scrSaid || 0) > 12000) { RB.scrSaid = now; say('SCREEN buff for ' + Math.round(t / 1000) + 's: ' + (S ? S.textContent.replace(/\s+/g, ' ').slice(0, 200) : '')); }
      return;
    }
    if (st === 'resuming' || st === 'paused') { if (t > 600) { const cl = document.getElementById('cl'); if (cl) cl.parentElement.click(); else { const b = [...document.querySelectorAll('#screens button')].find((q) => /再開|続ける/.test(q.textContent)); if (b) b.click(); else if (t > 2500) G.game.resume(); } } return; }
    if (t < 500 + scrN * 500) return; scrN++; RB.screens++;
    const all = [...document.querySelectorAll('#screens button, #screens .choice, #inv button')].filter((b) => b.offsetParent && !b.disabled && !b.classList.contains('disabled'));
    const pick = all.filter((b) => b.classList.contains('choice')), shut = all.filter((b) => /閉じる|キャンセル|やめる|立ち去|離れる|戻る|いいえ|完了|終わる|去る|受け取る|決定/.test(b.textContent));
    if (scrN <= 3 && pick.length) { const q = pick[Math.floor(Math.random() * pick.length)]; q.click(); if (q.classList.contains('on')) q.click(); }
    else if (scrN % 2 === 0) { key('keydown', 'Escape'); setTimeout(() => key('keyup', 'Escape'), 60); } else if (shut.length) shut[0].click(); else if (all.length && scrN > 6) all[Math.floor(Math.random() * all.length)].click();
    if (scrN === 16) { say('SCREEN ' + st + ' would not close: ' + (S ? S.textContent.replace(/\s+/g, ' ').slice(0, 260) : '')); RB.badScreen = (RB.badScreen || 0) + 1; G.ui.clearScreen(); if (G.InvUI && G.InvUI.isOpen()) G.InvUI.close(); GM.state = 'playing'; }
  }
  // ---- what there is to do in a room: one or two of its things tried, their screens gone through ----
  let room = null;
  function things() {
    const w = G.world, GM = G.game, out = [];
    for (const it of w.interactables || []) if (['npc', 'shrine', 'anvil', 'cauldron'].includes(it.type) && !it.used) out.push({ p: it.pos, n: it.type });
    if (GM.shop) for (const o of GM.shop.offers || []) if (!o.sold) out.push({ p: o.pos, n: 'offer' });
    if (G.Casino && GM.stage === 'casino') for (const m of G.Casino.list || []) out.push({ p: m.at, n: 'casino ' + m.kind });
    if (w.workshop) for (const k in w.workshop) if (w.workshop[k] && w.workshop[k].x !== undefined) out.push({ p: w.workshop[k], n: 'workshop ' + k });
    if (w.sellPos && GM.stage === 'shop') out.push({ p: w.sellPos, n: 'sell' });
    if (GM.stage === 'boss') { const c = (w.interactables || []).filter((i) => i.type === 'chest' && !i.opened && i.tier === 3)[0]; if (c) out.push({ p: c.pos, n: 'guardian chest' }); }
    return out;
  }
  function useThings(dt) {
    const GM = G.game, P = G.player, w = G.world;
    if (!room || room.w !== w) { const L = things(), n = Math.min(L.length, RB.opt.use); room = { w, list: [], t: GM.time }; for (let i = 0; i < n; i++) room.list.push(L.splice(Math.floor(Math.random() * L.length), 1)[0]); }
    if (!room.list.length) return false;
    const q = room.list[0]; if (q.t0 === undefined) q.t0 = GM.time;
    if (GM.time - q.t0 > 40) { say('did not get to ' + q.n + ' ' + [q.p.x, q.p.y, q.p.z].map((v) => v.toFixed(1)) + ' from ' + [P.pos.x, P.pos.y, P.pos.z].map((v) => v.toFixed(1))); room.list.shift(); return true; }
    const d = Math.hypot(q.p.x - P.pos.x, q.p.z - P.pos.z);
    if (!q.at) q.at = beside(q.p); const da = Math.hypot(q.at.x - P.pos.x, q.at.z - P.pos.z);
    if ((d > 2.3 && da > 0.7) || off(q.at.y)) { walk(q.at.x, q.at.z, q.at.y, dt, { slow: d < 5 }); return true; }
    letGo(); lookAt(q.p); q.n1 = (q.n1 || 0) + dt; if (q.n1 > 0.3 && tap('KeyE', 900)) q.k = (q.k || 0) + 1;
    if ((q.k || 0) >= 2) room.list.shift();
    return true;
  }
  // ---- the chests of the area: two of them opened, from a place one gets to and sees them from. One that will not open is told with its place ----
  let cx = null;
  function chests(dt) {
    const GM = G.game, P = G.player, w = G.world, V = (x, y, z) => new THREE.Vector3(x, y, z);
    if (!cx || cx.w !== w) {
      const L = (w.interactables || []).filter((it) => it.type === 'chest' && !it.opened && !it.locked && !(GM.chestOf && GM.chestOf(it)));
      cx = { w, list: L.sort((a, b) => a.pos.distanceTo(P.pos) - b.pos.distanceTo(P.pos)).slice(0, RB.opt.chests) };
    }
    const it = cx.list[0]; if (!it) return false;
    const where = () => `${[it.pos.x, it.pos.y, it.pos.z].map((v) => v.toFixed(1))} tier ${it.tier}, field ${w.field || w.biome}, run seed ${GM.seed}, area ${GM.area} ${GM.stage}`;
    if (it.opened) { if (it._bt !== undefined) RB.opened = (RB.opened || 0) + 1; cx.list.shift(); return true; }
    if (it._bt === undefined) {
      it._bt = GM.time; let b = null, bd = 1e9, near = 0;
      for (let dx = -3; dx <= 3; dx += 0.5) for (let dz = -3; dz <= 3; dz += 0.5) {
        // (the middle of the square of ground, where it will stand, not the corner it was looked for from: 3.2 m is as far as a hand reaches)
        const x = Math.floor(it.pos.x + dx) + 0.5, z = Math.floor(it.pos.z + dz) + 0.5, i = w.navIdx(x, z, it.pos.y + 0.1); if (i < 0 || w.nb[i] || (w.reachMask && !w.reachMask[i]) || Math.abs(w.nf[i] - it.pos.y + 0.5) > 1.2) continue;
        const e = V(x, w.nf[i] + 1.62, z); if (e.distanceTo(it.pos) > 2.9) continue; near++; if (!GM.chestSeen(it, e)) continue;
        const d = e.distanceTo(it.pos); if (d < bd) { bd = d; b = { x, z, y: w.nf[i], r: Math.min(0.7, Math.max(0.35, 3.05 - d)) }; }
      }
      if (!b) { if (near) { RB.shut = (RB.shut || 0) + 1; say('CHEST SHUT, seen from none of ' + near + ' places by it: ' + where()); } cx.list.shift(); return true; } // (none by it: one has to climb to it)
      it._ba = b; it._bn = 0;
    }
    const q = it._ba, r = q.r; if (GM.time - it._bt > 40) { say('did not get to the chest at ' + where() + ' from ' + [P.pos.x, P.pos.y, P.pos.z].map((v) => v.toFixed(1))); cx.list.shift(); return true; }
    if (Math.hypot(q.x - P.pos.x, q.z - P.pos.z) > r || off(q.y)) { walk(q.x, q.z, q.y, dt, { slow: true }); return true; }
    letGo(); lookAt(it.pos); if (tap('KeyE', 900) && ++it._bn > 5) { RB.shut = (RB.shut || 0) + 1; say('CHEST SHUT, five times tried from ' + [P.pos.x, P.pos.y, P.pos.z].map((v) => v.toFixed(1)) + ': ' + where()); cx.list.shift(); }
    return true;
  }
  // ---- on to the next ----
  function chooseGate() {
    const w = G.world, L = (w.exits || []).filter((x) => x.open); if (!L.length) return null;
    const K = G.Coop; if (K && K.live && K.players.size > 1) { const o = [...K.players.values()].filter((p) => p.id !== K.id && p.at && p.at !== 'hall' && !p.dead)[0]; if (o && !RB.opt.ownGate) { const ex = L.find((x) => x.type === o.at); if (ex) return ex; } }
    if (RB.opt.gate >= 0) return L[RB.opt.gate % L.length];
    let best = L[0], bs = 1e9; for (const ex of L) { const i = RB.opt.prefs.indexOf(ex.type), n = RB.visited.filter((v) => v === ex.type).length, s = n * 100 + (i < 0 ? 50 : i) + ex.idx * 0.01; if (s < bs) { bs = s; best = ex; } } return best;
  }
  function onward(dt) {
    const GM = G.game, P = G.player, w = G.world, ex = chooseGate(); if (!ex) { RB.goal = 'no open gate'; letGo(); return; }
    const t = w.triggers.find((q) => q.kind === 'exit' && q.exit === ex), r = t._r || t; RB.goal = 'gate ' + ex.type;
    const inside = P.pos.x > r.x0 + 0.3 && P.pos.x < r.x1 - 0.3 && P.pos.z > r.z0 && P.pos.z < r.z1 - 0.6 - (RB.opt.id % 4) * 1.5;
    if (RB.opt.hold) { letGo(); RB.dist = 0; return; }
    if (inside) { letGo(); RB.dist = 0; return; }
    if (P.pos.z > 4.5 || Math.abs(P.pos.x - ex.x) > 1.9) walk(ex.x, 3.5, 0, dt); else walk(ex.x, (r.z0 + r.z1) / 2 - 1, 0, dt, { straight: true });
  }
  let last = 0, lastG = 0, areaK = '', tomeSaid = null;
  function step(now) {
    if (!RB.on || !window.G || !G.game) return;
    const GM = G.game, P = G.player, dt = Math.max(0, Math.min(0.5, (GM.time || 0) - lastG)); lastG = GM.time || 0;
    if (!G.world) return;
    const ak = GM.area + GM.stage + (GM.run && GM.run.lobby ? 'L' : ''); if (ak !== areaK) { areaK = ak; still = 0; room = null; seen = null; RB.goal = ''; if (GM.run && !GM.run.lobby) { RB.visited.push(GM.stage); say(`AREA ${GM.area} ${GM.stage} field ${G.world.field || G.world.biome}${GM.stage === 'boss' ? ' ' + (GM.bossIds || []).join('+') : ''}`); } }
    if (GM.transitioning || GM._warming) { letGo(); return; }
    if (GM.state === 'dead' || P.dead) { letGo(); screens(now); return; }
    if (GM.state !== 'playing') { if (GM.state !== 'buff') letGo(); screens(now); return; }
    scrKey = 'playing';
    if (RB.opt.idle) { letGo(); return; }
    // the hall of descent: on to the lift
    if (G.Lobby && G.Lobby.active) { if (!RB.opt.lift) { letGo(); return; } const l = G.Lobby.LAYOUT.lift, p = G.Lobby.toWorld(l.x + ((RB.opt.id % 4) - 1.5) * 0.9, 0, l.z); RB.goal = 'lift'; if (Math.hypot(P.pos.x - p.x, P.pos.z - p.z) < 0.45) { letGo(); return; } if (P.pos.z > G.Lobby.toWorld(0, 0, -12).z) { const q = G.Lobby.toWorld(l.x + ((RB.opt.id % 4) - 1.5) * 0.9, 0, -13); walk(q.x, q.z, 0, dt, { straight: true }); } else walk(p.x, p.z, 0, dt, { straight: true, slow: true }); return; }
    const w = G.world, O = GM.objective;
    if (w.arrival && w.arrival.shut !== undefined && w.arrival.shut) { /* the lift chamber: its door opens by itself */ }
    if (G.Rift.active && G.Rift.target && G.Rift.target()) {
      const m = G.Rift.target(), d = Math.hypot(m.x - P.pos.x, m.z - P.pos.z), q = G.Rift.reach(); RB.goal = 'rift';
      if (RB.opt.noRift) { letGo(); return; }
      if (d > q.d - 1.6) { walk(m.x, m.z, m.y - 2.4, dt); return; } letGo(); lookAt(m); if (tap('KeyE', 700)) say('the rift entered'); return;
    }
    if (GM.stage === 'boss' && !GM.bossEngaged) { RB.goal = 'hall'; if (RB.opt.hold || RB.opt.holdHall) { letGo(); RB.dist = 0; return; } if (RB.opt.use && P.pos.z > w.arenaD + 24 && useThings(dt)) return; const x = w.arenaCenter.x + ((RB.opt.id % 4) - 1.5) * 0.9; 
      // (along the road to its door first, then on through it: the ways end at a door that is shut)
      const f = w.arenaD + 5; if (P.pos.z > w.arenaD + 9 && !RB.noRoad) { walk(x, f, w.floorBelow(x, 4, f), dt); if (!(RB.navD < 1e8)) RB.noRoad = w; return; }
      if (RB.noRoad !== w) RB.noRoad = null;
      walk(x, (w.ledgeZ || w.arenaD) - 7, 0, dt, { push: P.pos.z < w.arenaD + 9 }); return; }
    if (!GM.areaCleared) {
      RB.goal = 'fight';
      if (O && O.altars && !RB.opt.noRite) { const L = O.altars.filter((a) => !a.done), a = L[RB.opt.id % Math.max(1, L.length)]; if (a) { RB.goal = 'altar'; const d = Math.hypot(a.x - P.pos.x, a.z - P.pos.z); if (d > 1.7) { walk(a.x, a.z, a.y, dt); return; } letGo(); const f = foes().filter(open).find((e) => e.pos.distanceTo(P.pos) < 30 && sees(e)); if (f) strike(f, RB.opt.foe, dt); return; } }
      if (!fight(dt)) letGo(); return;
    }
    // cleared: the scroll first, then the room's things, then a gate
    const T = G.Tome, tm = T && T.list.find((q) => q.landed && !q.gone); if (T && T.reading) { letGo(); return; }
    if (tm && !RB.opt.noTome) { RB.goal = 'tome'; const d = Math.hypot(tm.pos.x - P.pos.x, tm.pos.z - P.pos.z), up = off(tm.pos.y), deep = up || (Math.hypot(d, P.pos.y + 1.6 - tm.pos.y) > 3 && d > 0.3); if (d > 1.7 || deep) { walk(tm.pos.x, tm.pos.z, tm.pos.y, dt, { slow: d < 4, straight: d <= 1.7 && !up }); return; } // (deep: beside it on a bank, and it lies in the water below)
    letGo(); lookAt({ x: tm.pos.x, y: tm.pos.y + 0.4, z: tm.pos.z }); if (tap('KeyE', 800)) { RB.tomes++; if (tomeSaid !== tm) { tomeSaid = tm; say('the scroll picked up'); } } return; }
    if (GM.rewardPending && RB.opt.take) { RB.goal = 'boon'; letGo(); return; }
    if (RB.opt.use && useThings(dt)) { RB.goal = 'things'; return; }
    if (RB.opt.use && RB.opt.chests && !RB.opt.hold && chests(dt)) { RB.goal = 'chest'; return; }
    onward(dt);
  }
  RB.snap = function () {
    const GM = G.game, P = G.player, K = G.Coop, O = GM.objective, B = G.bosses.all ? G.bosses.all() : [], L = foes();
    const w0 = G.world || {}, gd = w0.gateDraw;
    return { gx: (w0.exits || []).filter((x) => x.open).map((x) => Math.round(x.x) + ' ' + x.type).join(), gl: gd ? gd.n + ' ' + gd.l.join() : '', area: GM.area, stage: GM.stage, st: GM.state, lobby: !!(G.Lobby && G.Lobby.active), cl: !!GM.areaCleared, eng: GM.stage === 'boss' && !!GM.bossEngaged, won: !!GM.won, tr: !!GM.transitioning, wm: !!GM._warming, gt: +(GM.time || 0).toFixed(1), goal: RB.goal, dist: +(Math.min(RB.navD === undefined || !Number.isFinite(RB.navD) ? 999 : RB.navD, 999)).toFixed(1), wave: O ? O.wave | 0 : 0, kind: O ? O.kind || '' : '', prog: O && O.progress ? +(+O.progress() || 0).toFixed(3) : 0, foes: L.length, hp: Math.round(L.reduce((s, e) => s + Math.max(0, e.hp) + Math.max(0, e.shield || 0), 0)), boss: B.map((b) => [b.def.id, Math.round(b.hp), b.dead ? 1 : 0]), rp: GM.rewardPending ? 1 : 0, tomes: G.Tome ? G.Tome.list.filter((q) => !q.gone).length : 0, rift: !!(G.Rift.target && G.Rift.target()), dead: !!P.dead, cards: RB.cards, kills: GM.areaKills | 0, live: !!(K && K.live), n: K ? K.players.size : 0, at: K && K.players ? [...K.players.values()].map((p) => [p.id, p.at || '', p.dead ? 1 : 0]) : [], fps: K ? K.fps : 0, pos: [P.pos.x, P.pos.y, P.pos.z].map((v) => +v.toFixed(1)), fp: K ? K.fpOk : undefined, here: K && K.players && K.players.get(K.id) ? K.players.get(K.id).at || '' : '', z0: G.world && G.world.spawn ? G.world.spawn.z : 0, us: G.Unstuck ? G.Unstuck.done.length : 0, ut: G.Unstuck ? Object.assign({}, G.Unstuck.times) : {}, scr: RB.screens, tm: RB.tomes, bad: RB.badScreen || 0, shut: RB.shut || 0, cho: RB.opened || 0 };
  };
  RB.dump = function () {
    const GM = G.game, w = G.world, O = GM.objective;
    const P = G.player; return { snap: RB.snap(), body: { yaw: +P.yaw.toFixed(2), vel: [P.vel.x, P.vel.y, P.vel.z].map((v) => +v.toFixed(2)), gr: !!P.grounded, sw: !!P.swimming, still: !!(P.holdsStill && P.holdsStill()), navD: RB.navD, out: out && { i: out.i, L: out.L ? out.L.length : -1 }, rev: P.revives }, run: GM.run ? { fields: GM.run.fields, seed: GM.seed, diff: G.Run.cur } : null, obj: O ? { icon: O.icon, text: O.text ? String(O.text()).replace(/<[^>]+>/g, '') : '', done: !!O.done, wave: O.wave, waves: O.waves ? O.waves.length : 0, killed: O.killed, total: O.total, mk: [O.markKilled, O.targets, O.marked], placed: [O.down, O.placed] } : null, foes: G.enemies.list.filter((e) => e.alive).slice(0, 8).map((e) => ({ id: e.def.id, hp: Math.round(e.hp), st: e.state, inv: !!e.invuln, unt: !!e.untargetable, bur: !!e.burrowed, cu: !!e.custom, ig: !!e.ignoreCount, mk: !!e.marked, los: sees(e), pos: [e.pos.x, e.pos.y, e.pos.z].map((v) => +v.toFixed(1)) })), exits: (w.exits || []).map((x) => [x.type, x.open, x.x]), hall: { hall: !!w._hall, open: !!w._hallOpen, shut: !!w.hallShut, door: w.slideDoor ? w.slideDoor.k : null, z: w.arenaD, ledge: w.ledgeZ }, tomes: G.Tome ? G.Tome.list.map((t) => [t.landed, !!t.gone, t.pos.x.toFixed(1), t.pos.y.toFixed(1), t.pos.z.toFixed(1)]) : [], due: GM._rwDue ? Math.round(GM._rwDue.at - performance.now()) : 0, hold: Math.round((G.ui.bannerHold || 0) - performance.now()), locked: G.input.locked, scr: (document.getElementById('screens') || {}).textContent ? document.getElementById('screens').textContent.replace(/\s+/g, ' ').slice(0, 300) : '', keys: Object.keys(G.input.keys).filter((k) => G.input.keys[k]) };
  };
  const tick = () => { const n = performance.now(); if (n - last < 9) return; last = n; try { step(n); } catch (e) { if (RB.err !== e.message) { RB.err = e.message; say('BOT ERROR ' + (e.stack || e).toString().split('\n').slice(0, 3).join(' | ')); } } };
  const loop = () => { requestAnimationFrame(loop); tick(); }; requestAnimationFrame(loop); setInterval(tick, 50);
  // struck down as anything would (the bot itself cannot die: the leave of it taken away for the blow)
  RB.fall = () => { const P = G.player, g = G.game; g.dev.god = false; let i = 0; const st = g.state, iv = +(P.invulnT || 0).toFixed(1); for (; i < 8 && !P.dead; i++) { P.invulnT = 0; P.os = 0; G.combat.damagePlayer(1e7, { src: 'test', fixed: true }); } g.dev.god = true; say((P.dead ? 'struck down' : 'would not fall') + (i > 1 || !P.dead ? ` (${i} blows; ${st}, unhurt for ${iv} s before)` : '')); return P.dead; };
  RB.start = (o) => { Object.assign(RB.opt, o || {}); RB.on = true; lastG = G.game.time || 0; return 1; };
  RB.stop = () => { RB.on = false; letGo(); return 1; };
  return RB;
})();
