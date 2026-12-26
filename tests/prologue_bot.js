'use strict';
// A player for the prologue (js/prologue.js): walks it from the lift to the hall with the keys and the mouse a person has, scene by scene.
// Injected into the page as text (module.exports = its source); window.__b is the bot: on, log (what it did and when), hold (nothing pressed), shots: set to
// { scene: seconds } for the pictures asked for. It plays inside the game's own frame (hung on G.Arrival.mask, the first call of an update).
const src = () => {
  const P = () => G.player, GM = () => G.game, I = G.input, X = () => G.world.prologue, B = (window.__b = { on: true, log: [], sc: -1, t: 0, hold: false, want: [], skill: 1, slow: 0, ev: [] });
  const D = (c) => { if (!I.keys[c]) window.dispatchEvent(new KeyboardEvent('keydown', { code: c, bubbles: true })); }, Up = (c) => { if (I.keys[c]) window.dispatchEvent(new KeyboardEvent('keyup', { code: c, bubbles: true })); };
  let taps = {}; const tap = (c, every) => { const t = performance.now(), g = GM().time; if (taps[c] && g - taps[c] < (every || 0.5)) return false; taps[c] = g; D(c); I.pressed[c] = true; later.push([g + 0.08, () => Up(c)]); return true; };
  const later = [], ang = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  const say = (s) => { B.log.push(`${GM().time.toFixed(1)} [${B.sc}] ${s}`); };
  const look = (v, k) => { const p = P(), e = G.camera.position, dx = v.x - e.x, dy = v.y - e.y, dz = v.z - e.z, y = Math.atan2(-dx, -dz), q = Math.atan2(dy, Math.hypot(dx, dz)), s = k || 0.35; p.yaw += ang(y - p.yaw) * s; p.pitch += (q - p.pitch) * s; return Math.abs(ang(y - p.yaw)) + Math.abs(q - p.pitch); };
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const stop = () => { for (const c of ['KeyW', 'KeyS', 'KeyA', 'KeyD', 'ShiftLeft']) Up(c); };
  const go = (x, z, run) => { const p = P(), d = Math.hypot(x - p.pos.x, z - p.pos.z); if (d < 0.5) { stop(); return true; } Up('KeyS'); look(V(x, G.camera.position.y - 0.05 * d, z), 0.3); D('KeyW'); if (run === false) Up('ShiftLeft'); else D('ShiftLeft'); return false; };
  const foes = () => G.enemies.list.filter((e) => e.alive && !e.ally && e.state !== 'spawn');
  const seen = (e) => { const c = e.centerPos(), o = G.camera.position, d = c.clone().sub(o), l = d.length(); return !G.world.raycast(o, d.divideScalar(l), l - 0.3, { filter: (q) => !q.bars && q.alive !== false }); };
  // shoot what is in sight: true while there is one
  const fight = (max) => {
    const o = P().pos, l = foes().filter((e) => e.pos.distanceTo(o) < (max || 30) && seen(e)).sort((a, b) => a.pos.distanceTo(o) - b.pos.distanceTo(o)), e = l[0]; I.mouse[0] = false; if (!e) return false;
    stop(); const h = e.hitW && B.head && e.hitW.find((q) => q.part === 'head'), off = look(h ? h.w : e.centerPos(), 0.4), g = P().weapon, d = e.pos.distanceTo(o);
    if (d < 5 && !P().meleeMode) D('KeyS');
    if (g && !P().meleeMode && !g.mag) tap('KeyR', 1); else if (off < 0.09 && !B.noFire) { I.mouse[0] = true; if (!B.was) I.mpressed[0] = true; }
    return true;
  };
  B.fight = fight; B.go = go; B.look = look; B.tap = tap; B.stop = stop; B.foes = foes;
  const path = (l, run) => { while (B.i < l.length) { const [x, z] = l[B.i]; if (!go(x, z, run)) return false; B.i++; } return true; };
  const press = (sel) => { const e = document.querySelector(sel); if (!e) return false; e.click(); return true; };
  const S = {
    0() { if (G.Prompt.now() === 'look') { P().yaw += Math.sin(B.t * 2) * 0.05; return; } if (X().cageA.gateK < 0.95 || (B.t < 12 && G.Prompt.now() !== 'move')) return; path([[14.4, 128], [20, 127.7]], false); },
    1() {
      const p = P(), x = p.pos.x; if (x < 36) return path([[24, 127.4], [30, 127], [36.5, 126.6]]);
      if (x < X().L.CHASM.x1 + 0.6) { go(52, 125.3); if (x > X().L.CHASM.x0 - 0.8 && p.grounded) tap('Space', 0.4); return; }
      if (x < 57) return go(58, 124.4); if (x < 66.5) { D('ControlLeft'); Up('ShiftLeft'); go(68, 122.1, false); return; } Up('ControlLeft'); go(77, 119.9); if (x > 70 && x < 73) { D('ControlLeft'); }
    },
    2() {
      const p = P(), g = G.Inv.ground[0]; Up('ControlLeft');
      if (!p.weapons.length) { if (!g) return go(80.5, 118.8); if (p.pos.distanceTo(g.pos) > 1.8) return go(g.pos.x, g.pos.z, false); stop(); look(g.pos.clone().setY(g.pos.y + 0.1), 0.4); if (B.t2 > 0.8) tap('KeyE', 0.6); return; }
      const b = X().bars; if (fight()) return; if (!b.start.open) return go(82, 110.4); if (!b.gallery.open) return go(82, p.pos.z > 103 ? 102 : p.pos.z, false); path([[82, 104], [82, 90], [78, 88], [72, 88]]);
    },
    3() { const b = X().bars; if (P().pos.x > 73) return path([[82, 97], [82, 91], [77, 88.4], [71, 88]]); if (fight()) return; if (!b.hall.open) { const g = P().weapon; if (g && g.mag < 20 && !g.reloading) tap('KeyR', 1); return go(61, 87); } path([[52, 88.6], [47, 90.2], [42, 90.8]]); },
    4() {
      const b = X().bars, p = P(); if (G.Prompt.stopped()) return; const e = foes()[0];
      if (!e || !e.tele) B.tl = 0; else B.tl = B.tl || GM().time;
      if (e && e.tele && GM().time - B.tl > (B.wits === undefined ? 0.5 : B.wits)) { const dx = p.pos.x - e.pos.x, dz = p.pos.z - e.pos.z, l = Math.hypot(dx, dz) || 1; go(p.pos.x + dx / l * 6, p.pos.z + dz / l * 6); return; }
      if (fight()) return; if (!b.ogre.open) return go(34, 92); path([[29, 88], [27, 85.4], [27, 81]]);
    },
    5() {
      const p = P(), bare = G.BARE_MELEE || 'fists', g = G.Inv.ground[0]; if (p.melee.id === bare) { if (B.i < 1 && p.pos.x > 50) return p.pos.x > 61 ? go(60, 87.2) : go(48, 90); if (B.i < 3) return path([[34, 92], [29.6, 89], [27, 85.4]]); if (!g) return go(27, 82); if (p.pos.distanceTo(g.pos) > 1.7) return go(g.pos.x, g.pos.z, false); stop(); look(g.pos.clone(), 0.4); if (B.t2 > 0.5) tap('KeyE', 0.6); return; }
      if (!p.meleeMode) return tap('Digit3', 0.8); const e = foes()[0]; if (!e) { I.mouse[0] = false; Up('KeyR'); return go(27, 72.5, false); } stop(); look(e.centerPos(), 0.4); const d = e.pos.distanceTo(p.pos);
      const guard = G.Prompt.now() === 'guard'; if (guard && d < 6) { D('KeyR'); I.pressed.KeyR = I.pressed.KeyR || !B.gd; B.gd = true; return; } B.gd = false; Up('KeyR'); if (d > 2.4) { if (d > 9) return go(e.pos.x, e.pos.z, false); return; } if (tapM(0.45)) return;
    },
    6() {
      const p = P(); if (p.meleeMode) return tap('Digit1', 0.8); if (p.pos.y > 4.8 && p.grounded && p.pos.z < 50.5) { Up('KeyF'); return path([[28, 46.4], [32, 45.2]]); }
      const h = X().hook; if (p.pos.z > 66.6 && p.grounded) { Up('KeyF'); return go(27, 66); } stop(); if (look(h.clone().setY(h.y + 0.1), 0.4) < 0.05 && p.grounded && p.grapple.state === 'none') { D('KeyF'); I.pressed.KeyF = true; } if (p.pos.y > 7 && p.pos.z < 50.5) Up('KeyF');
    },
    7() {
      const p = P(), x = p.pos.x; Up('KeyF'); if (p.pos.y > 3 && !B.leapt) { go(46.2, 46, true); if (x > 38) { tap('Space', 1); B.leapt = B.t; } return; } if (B.leapt && !p.grounded && p.pos.y > 1) { if (B.t - B.leapt > 0.25) tap('ControlLeft', 0.3); return; }
      if (fight()) return; if (!X().bars.drop.open) return go(48, 46, false); path([[54, 47.2], [59, 48.2], [62, 48.8]]);
    },
    8() { const L = X().L.crate, p = P(); if (!p.skills[1]) { if (Math.hypot(p.pos.x - L.x, p.pos.z - L.z) > 1.9) return go(L.x - 1, L.z + 1, false); stop(); look(V(L.x, 0.7, L.z), 0.4); if (!GM().search) tap('KeyE', 0.7); return; } path([[69, 50.8], [74, 51.6], [78, 52.2]]); },
    9() {
      const p = P(), n = G.Prompt.now(); if (p.pos.x < 81) return go(82, 51); const e = foes().sort((a, b) => a.pos.distanceTo(p.pos) - b.pos.distanceTo(p.pos))[0];
      if (B.nadeT) { if (B.t - B.nadeT > 0.7) { I.mouse[0] = true; I.mpressed[0] = true; B.nadeT = 0; } return; }
      if (e && n === 'skill' && seen(e)) { stop(); if (look(e.centerPos(), 0.4) < 0.06) tap('KeyX', 0.9); return; }
      if (n === 'nade') { stop(); if (look(V(83.6, 2.4, 30.8), 0.4) < 0.08) { if (tap('KeyG', 2.5)) B.nadeT = B.t; } return; }
      if (n === 'ult') { stop(); if (e) look(e.pos, 0.4); if (tap('KeyQ', 2.5)) B.nadeT = B.t; return; }
      if (fight(34)) return; if (!X().bars.nest.open) return go(84, 42, false); path([[83, 32], [79, 28], [72.5, 28]]);
    },
    10() {
      const c = X().chest, UI = G.InvUI, p = P(); if (!c.opened) { if (B.i < 2 && p.pos.x < 77) B.i = 2; if (B.i < 3 && p.pos.x > 70) return path([[83.4, 32], [78, 28], [70, 28]]); if (Math.hypot(p.pos.x - c.pos.x, p.pos.z - c.pos.z) > 2.1) return go(c.pos.x + 0.8, c.pos.z + 1.7, false); stop(); look(V(c.pos.x, 0.5, c.pos.z), 0.4); if (B.t2 > 0.6) tap('KeyE', 0.7); return; }
      if (!UI.isOpen() && Object.values(p.equip).some(Boolean)) return path([[62, 27.6], [57, 28], [54, 28]]);
      if (!UI.isOpen() && B.t2 > 1) tap('Tab', 1.2);
    },
    11() {
      const p = P(), b = X().exit; if (b.open && p.pos.x < 50) { if (!B.og) { B.og = true; B.i = 0; } return path([[42, 14], [40, 4], [40, -1.6]]); } if (p.pos.x > 50) { if (B.i < 3) return path([[p.pos.x > 59 ? 62 : p.pos.x, 27.8], [57, 28], [52, 27.4]]); return go(49, 26); } if (fight(40)) return; go(40, 20);
    },
    12() { const p = P(), c = X().cageB; if (fight(40)) return; if (c.y > 0.02 || c.gateK < 0.95) { return go(12.5, 21, false); } path([[12.5, 18], [12.5, 15]], false); },
  };
  let mT = 0; const tapM = (every) => { if (GM().time - mT < every) return false; mT = GM().time; I.mouse[0] = true; I.mpressed[0] = true; later.push([GM().time + 0.06, () => { I.mouse[0] = false; }]); return true; };
  // the screens over the play (the bag, the boon, a stop): by the clock
  let sT = 0; const ui = setInterval(() => {
    if (!B.on || B.hold || !G.Prologue.active()) return; const s = GM().state; if (s === 'playing') { sT = 0; return; } sT += 0.1; if (sT < (B.read || 1.5)) return; sT = 0;
    if (s === 'resuming') { GM().state = 'playing'; G.ui.clearScreen(); return; } // (the click a browser with no pointer to catch asks for)
    if (G.Prompt.stopped()) { say('stop: ' + document.querySelector('#tu-stop b').textContent); G.Prompt.next(); return; }
    if (s === 'inv') {
      const o = G.InvUI.isOpen() && G.Inv.openCont, it = P().bag.items.find((q) => q.type === 'armor'); if (o && o.items.length) { say('take all'); window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyE' })); window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyE' })); return; }
      const e = it && document.querySelector(`#inv-ui .iv-it[data-uid="${it.uid}"]`); if (e) { say('wear'); const r = e.getBoundingClientRect(), q = { bubbles: true, cancelable: true, button: 0, buttons: 1, clientX: r.x + r.width / 2, clientY: r.y + r.height / 2, pointerId: 1, pointerType: 'mouse', isPrimary: true }; for (let k = 0; k < 2; k++) for (const t of ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click']) (document.querySelector(`#inv-ui .iv-it[data-uid="${it.uid}"]`) || e).dispatchEvent(new (/^pointer/.test(t) ? PointerEvent : MouseEvent)(t, q)); return; }
      say('close the bag'); G.InvUI.close(); return;
    }
    if (s === 'buff') { say('boon'); const g = document.querySelector('#screens .pick-go, #screens .nu-pickgo:not(.none)'); if (g && !g.disabled) g.click(); else press('#screens .np-card, #screens .card, #screens .choice, #screens [data-i]'); }
  }, 100); B.end = () => { B.on = false; clearInterval(ui); };
  const m0 = G.Arrival.mask; G.Arrival.mask = function () {
    try {
      if (B.on && !B.hold && G.Prologue.active() && GM().state === 'playing' && !GM()._warming) {
        const g = GM().time; for (let i = later.length - 1; i >= 0; i--) if (later[i][0] <= g) later.splice(i, 1)[0][1]();
        const n = G.Prologue.scene(); if (!S[n]) return m0.apply(this, arguments); if (n !== B.sc) { B.sc = n; B.t0 = g; B.i = 0; B.ld = ''; B.leapt = 0; B.nadeT = 0; B.og = false; I.mouse[0] = false; for (const c of ['ControlLeft', 'KeyF', 'KeyR']) Up(c); say('scene ' + G.Prologue.SC[n].name); }
        B.t = g - B.t0; const q = G.Prompt.now(); if (q !== B.pr) { B.pr = q; B.prT = g; if (q) say('prompt ' + q); } B.t2 = g - (B.prT || 0); B.was = I.mouse[0]; I.mouse[0] = false; if (q === 'flask' && B.t2 > 1.2) tap('Digit4', 1.5); S[n]();
      }
    } catch (e) { say('bot: ' + e.stack.slice(0, 300)); B.on = false; }
    return m0.apply(this, arguments);
  };
  return 1;
};
module.exports = '(' + src.toString() + ')()';
