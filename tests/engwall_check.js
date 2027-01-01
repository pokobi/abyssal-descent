'use strict';
// The plates of a 技師's wall and your own body (js/engineer.js EN.BASE), with no page: walked into from every side and at every angle they
// hold you, from either face; a jump goes over, a fall comes down on them; the light over them lets you by; one set down on you eases you out.
//   node tests/engwall_check.js
const H = require('./headless/game.js'), G = H.G, P = H.P, V3 = H.THREE.Vector3;
let bad = 0; const check = (ok, t) => { console.log((ok ? 'ok   ' : 'FAIL ') + t); if (!ok) bad++; };
const EN = G.Engineer, P0B = H.keys[0]; P.cls = 'engineer'; H.enter(H.area(1, 'combat', H.keys[0], 7)); G.game.state = 'playing'; P.resetRun(); G.EngFx = null; EN.hud = () => {};
// (a bare floor of its own: only the wall is looked at here)
const W = G.world = new G.World(80, 80, P0B); W.addCollider(-40, -1, -40, 40, 0, 40); W.pp = true;
const HW = 0.35, TH = 1.8, DT = 1 / 120, st = { canStep: true, stepH: 0.5 }, near = (a, b, e) => Math.abs(a - b) <= e;
const clear = () => { for (const m of EN.list.slice()) EN.drop(m, 'gone'); };
const wall = (y) => { clear(); return EN.make({ k: 'wall', p: [0, 0, 0], y, l: 4, up: 0, c: 0 }); };
// s seconds of going along (vx, vz) from (x, y, z): gravity as the player's
const go = (x, y, z, vx, vz, s, vy, o) => { P.pos.set(x, y, z); const v = new V3(vx, vy || 0, vz); let low = 9, hit = false, top = -9, land = false; for (let i = 0; i < s / DT; i++) { v.x = vx; v.z = vz; v.y -= 22 * DT; const r = W.moveBox(P.pos, v, DT, HW, TH, o || st); hit = hit || r.hitWall; land = land || (r.landed && P.pos.y > 0.5); top = Math.max(top, P.pos.y); const m = EN.list[0], sn = Math.sin(m.yaw), cs = Math.cos(m.yaw), a = P.pos.x * cs - P.pos.z * sn, c = -P.pos.x * sn - P.pos.z * cs; if (Math.abs(a) < 2 && P.pos.y < 0.9) low = Math.min(low, Math.abs(c)); } return { low, hit, top, land, p: P.pos.clone() }; };
let worst = 9, past = 0, n = 0, slid = 9;
for (let k = 0; k < 24; k++) { const y = k * Math.PI / 12 + 0.07; wall(y); const f = [-Math.sin(y), -Math.cos(y)], s = [Math.cos(y), -Math.sin(y)];
  for (const sg of [1, -1]) for (const sp of [3, 9, 40]) { const r = go(f[0] * sg * 2, 0.002, f[1] * sg * 2, -f[0] * sg * sp, -f[1] * sg * sp, 1); n++; worst = Math.min(worst, r.low); if ((r.p.x * f[0] + r.p.z * f[1]) * sg < 0 || !r.hit) past++; }
  const r = go(f[0] * 0.5 - s[0] * 1.5, 0.002, f[1] * 0.5 - s[1] * 1.5, s[0] * 4 - f[0] * 3, s[1] * 4 - f[1] * 3, 0.6); slid = Math.min(slid, r.p.x * s[0] + r.p.z * s[1] + 1.5); }
check(past === 0 && worst > HW, `walked, run and thrown into it, both faces, 24 angles: ${n - past}/${n} held, never nearer than ${worst.toFixed(2)} m`);
check(slid > 2.2, `gone along it at a slant: ${slid.toFixed(2)} m of 2.4`);
wall(0); { const r = go(0, 0.002, 2, 0, -6, 0.9, 7.6, { canStep: false }); check(r.p.z < -1 , `a jump goes over it (to ${r.p.z.toFixed(1)})`); }
{ const r = go(0, 2, 0.1, 0, 0, 1, 0, { canStep: false }); check(near(r.p.y, EN.BASE.h, 0.01) && near(W.groundAt(P.pos, HW, 0.08), EN.BASE.h, 0.01), `come down on it: stood at ${r.p.y.toFixed(2)}`); }
{ const r = go(3, 0.002, 2, 0, -6, 0.6); check(r.p.z < -1.5, 'past its end: nothing in the way'); }
{ const r = go(0.5, 1.0, 2, 0, -12, 0.25, 2.5, { canStep: false }); check(r.p.z < -0.9 && !r.hit, 'through the light over it'); }
{ P.pos.set(0, 0.002, 0.1); const v = new V3(); let big = 0; for (let i = 0; i < 60; i++) { const z = P.pos.z; v.set(0, 0, 0); W.moveBox(P.pos, v, DT, HW, TH, st); big = Math.max(big, Math.abs(P.pos.z - z)); } check(P.pos.z >= HW && big < 0.05, `set down on you: eased out to ${P.pos.z.toFixed(2)}, ${big.toFixed(3)} m a step`); }
{ W.addCollider(-3, 0, 0.75, 3, 3, 1.2); const r = go(0, 0.002, 0.2, 0, 3, 0.5), c = W.boxFree(P.pos.x - HW + 0.01, 0.02, P.pos.z - HW + 0.01, P.pos.x + HW - 0.01, 1.8, P.pos.z + HW - 0.01); check(c && r.p.z < 0.42, 'with a real wall close behind: never pressed into it'); }
clear(); { const v = new V3(0, 0, -6); P.pos.set(0, 0.002, 0.3); for (let i = 0; i < 20; i++) W.moveBox(P.pos, v, DT, HW, TH, st); check(P.pos.z < -0.6, 'gone: nothing there'); }
console.log(bad ? bad + ' FAILED' : 'all ok'); process.exit(bad ? 1 : 0);
