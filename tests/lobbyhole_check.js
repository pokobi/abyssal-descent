// the hall of descent is closed: from where one stands in it, flying as high and as far as one likes, there is no way out of its rooms.
// usage: node tests/lobbyhole_check.js   (no page: about 10 s)
'use strict';
const { G, P } = require('./headless/game.js');
const fails = [], check = (ok, m) => { if (!ok) fails.push(m); console.log((ok ? 'ok   ' : 'FAIL ') + m); };
G.Lobby.enter({ quiet: true }); G.game.state = 'playing';
const w = G.world, LA = G.Lobby.LAYOUT || G.Lobby.layout, S = 0.5, R = 0.3, TALL = 1;   // (a step is less than one is wide: nothing thin is stepped over)
const H = LA.hall, rg = LA.range, lf = LA.lift, O = G.Lobby.toWorld(0, 0, 0), M = 4;
const B = { x0: H.x0 - M, x1: rg.x1 + M, y0: -4, y1: lf.shaftH + M, z0: Math.min(lf.z - lf.d / 2, rg.z0) - M, z1: Math.max(H.z1, rg.z1, rg.rack ? rg.rack.z1 : 0) + M };
const nx = Math.ceil((B.x1 - B.x0) / S), ny = Math.ceil((B.y1 - B.y0) / S), nz = Math.ceil((B.z1 - B.z0) / S), seen = new Uint8Array(nx * ny * nz), from = new Int32Array(nx * ny * nz).fill(-1);
const at = (i) => { const x = i % nx, y = Math.floor(i / nx) % ny, z = Math.floor(i / nx / ny); return [B.x0 + x * S, B.y0 + y * S, B.z0 + z * S]; };
const id = (x, y, z) => x + nx * (y + ny * z), free = ([x, y, z]) => w.boxFree(x - R + O.x, y + 0.02, z - R + O.z, x + R + O.x, y + TALL, z + R + O.z);
const p = P.pos, s = id(Math.round((p.x - O.x - B.x0) / S), Math.round((Math.max(0, p.y - 1.5) + 0.5 - B.y0) / S), Math.round((p.z - O.z - B.z0) / S));
check(free(at(s)), `one stands in the open at ${at(s).map((v) => v.toFixed(1))}`);
const q = [s]; seen[s] = 1; let out = -1;
for (let h = 0; h < q.length && out < 0; h++) {
  const i = q[h], x = i % nx, y = Math.floor(i / nx) % ny, z = Math.floor(i / nx / ny);
  if (!x || !y || !z || x === nx - 1 || y === ny - 1 || z === nz - 1) { out = i; break; }
  for (const j of [i - 1, i + 1, i - nx, i + nx, i - nx * ny, i + nx * ny]) if (!seen[j] && free(at(j))) { seen[j] = 1; from[j] = i; q.push(j); }
}
const way = []; for (let i = out; i >= 0; i = from[i]) way.push(at(i).map((v) => +v.toFixed(1)).join(','));
check(out < 0, `no way out of the hall (${q.length} places)` + (out < 0 ? '' : ': ' + way.reverse().filter((v, i, a) => i % 6 === 0 || i === a.length - 1).join('  ')));
check(seen[id(Math.round((lf.x - B.x0) / S), Math.round((lf.shaftH - 2 - B.y0) / S), Math.round((lf.z - B.z0) / S))] === 1, 'the top of the shaft was looked at');
check(seen[id(Math.round((rg.x1 - 2 - B.x0) / S), Math.round((2 - B.y0) / S), Math.round(((rg.z0 + rg.z1) / 2 - B.z0) / S))] === 1, 'and the far end of the range');
console.log(fails.length ? `${fails.length} FAILED` : 'all good'); process.exit(fails.length ? 1 : 0);
