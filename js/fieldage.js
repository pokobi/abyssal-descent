'use strict';
// What ten or fifteen years with nobody in it do to a place, for the fields that want it (field_station.js, field_library.js).
// The make of a field stays its own; laid over it here: dust on whatever faces up, a faint yellowing, water that ran down a wall and
// dried, feet of walls gone grey, colours paler than they were. No ruin: nothing overgrown, nothing fallen in.
// Three things: age(material, kind) - the dirt, in the shader, by place; the sheet of marks (DEC, decal()) - a ring of damp, papers,
// scratches on a pane, pictures for a wall; motes(w, boxes) - dust in the air, one call a field.
(function () {
  const A = (G.Aged = {});
  const PI2 = Math.PI * 2;
  const prand = (s) => () => { s |= 0; s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

  // ---------------------------------------------------------------- the dirt
  // Where a point is: its place in the mesh it belongs to, so that what slides on rails (the library's cases go along x) takes its dirt with it;
  // a mesh of its own (a crate) is told from the next by how far in it stands
  const VERT = (s) => s.replace('#include <common>', '#include <common>\nvarying vec3 agP, agN;').replace('#include <project_vertex>', `#include <project_vertex>
  { vec4 q = vec4(transformed, 1.); vec3 n = objectNormal;
  #ifdef USE_INSTANCING
    q = instanceMatrix * q; n = mat3(instanceMatrix) * n;
  #endif
    agP = q.xyz + vec3(modelMatrix[3].z * .37, modelMatrix[3].y, modelMatrix[3].z * .61); agN = normalize(mat3(modelMatrix) * n); }`);
  const HEAD = `#include <common>
varying vec3 agP, agN;
float agH(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float agV(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(agH(i), agH(i + vec2(1., 0.)), f.x), mix(agH(i + vec2(0., 1.)), agH(i + 1.), f.x), f.y); }`;
  // what each kind of surface has: the patches (agB, a few metres), the grain of them (agF), then its own. Colours are linear
  const PRE = `
  vec2 agQ = abs(agN.y) > .6 ? agP.xz : vec2(abs(agN.x) > abs(agN.z) ? agP.z : agP.x, agP.y); vec3 agC = diffuseColor.rgb; float agR = 0., agM = 1., agS = 1. - abs(agN.y), agB = agV(agQ * vec2(.31, .23) + 3.1), agF = agV(agQ * 2.3 + 9.);`;
  const KIND = {
    // painted panels: a little yellower in patches, thin runs down them, the foot of it gone grey
    wall: `
  agC *= mix(vec3(1.), vec3(.93, .895, .81), smoothstep(.36, .80, agB) * .62); agC *= .93 + .10 * agF;
  { float r = smoothstep(.56, .82, agV(vec2(agQ.x * 3.3, agQ.y * .24 + agB * 2.))) * smoothstep(.34, .66, agB + agF * .22) * agS; agC *= 1. - vec3(.15, .18, .23) * r; agR += r * .1; }
  { float f = (1. - smoothstep(0., .45 + .8 * agF, agP.y)) * step(-.3, agP.y) * agS; agC *= mix(vec3(1.), vec3(.70, .66, .58), f * .62); }`,
    // boards overhead: damp that came through, a rim where it dried
    ceil: `
  { float a = agV(agP.xz * .24 + 5.) * .68 + agV(agP.xz * 1.1) * .32, s = smoothstep(.60, .67, a); agC *= .90 + .12 * agF; agC *= mix(vec3(1.), vec3(.86, .77, .62), s * .62); agC *= 1. - .20 * s * (1. - smoothstep(.67, .72, a)); }`,
    // a floor: dust over all of it, thinner where the air moved, and dull
    floor: `
  { float d = smoothstep(.28, .78, agV(agP.xz * .42 + 2.) * .6 + agF * .4); agC = mix(agC, vec3(.265, .255, .235) * (.82 + .30 * agV(agP.xz * 9.)), (.10 + .24 * d) * smoothstep(.5, .9, agN.y)); agC *= 1. - .16 * smoothstep(.64, .70, agV(agP.xz * .7 + 31.) * .7 + agV(agP.xz * 3.7) * .3); agR += .06 + .16 * d; }`,
    // boards nobody has swept: the polish under a grey film, thin where the draught goes
    boards: `
  { float d = smoothstep(.30, .76, agV(agP.xz * .36 + 2.) * .62 + agF * .38), g = .82 + .30 * agV(agP.xz * 11.), t = smoothstep(.5, .9, agN.y); agC = mix(agC, vec3(dot(agC, vec3(.3, .6, .1))) * vec3(1.10, 1., .86), .12 * t); agC = mix(agC, vec3(.300, .280, .245) * g, (.05 + .25 * d) * t); agC *= 1. - .16 * smoothstep(.62, .70, agV(agP.xz * .55 + 31.) * .7 + agV(agP.xz * 3.1) * .3) * t; agR += .10 + .22 * d; }`,
    // metal: dull, and only at its worst a little brown
    metal: `
  { float a = agV(agQ * 1.3 + 2.) * .6 + agV(agQ * 5.7) * .4, r = smoothstep(.66, .86, a); agC *= .86 + .2 * agF; agC = mix(agC, vec3(.118, .092, .068), r * .26); agR += .08 + r * .24; agM *= 1. - r * .5; }`,
    // timber: the polish gone cloudy, a run of damp here and there
    wood: `
  { float c = smoothstep(.40, .78, agB * .6 + agF * .4), r = smoothstep(.62, .86, agV(vec2(agQ.x * 3.1, agQ.y * .3 + agB * 2.))) * smoothstep(.5, .75, agB) * agS; agC = mix(agC, vec3(dot(agC, vec3(.3, .6, .1))) * vec3(1.06, 1., .90) + .012, .10 + .24 * c); agC *= 1. - .24 * r; agR += .06 + .16 * c; }`,
    // cloth, leather, paper, printed board: paler, browner, a breath of dust
    cloth: `
  agC = mix(agC, vec3(dot(agC, vec3(.3, .6, .1))) * vec3(1.06, 1., .88), .24); agC = mix(agC, vec3(.190, .176, .148), .05 + .20 * smoothstep(.42, .80, agB * .5 + agF * .5)); agR += .1;`,
    // the backs of books: what the light took of them, by patches of the shelf
    book: `
  { float c = smoothstep(.34, .80, agB * .65 + agF * .35); agC = mix(agC, vec3(dot(agC, vec3(.3, .6, .1))) * vec3(1.12, 1., .82) + .010, .12 + .34 * c); agR += .08; }`,
    none: '',
  };
  // (dust lies on what faces up, thick and thin)
  const DUST = `
  { float u = smoothstep(.60, .92, agN.y); agC = mix(agC, vec3(.330, .318, .290), u * (.13 + .12 * agV(agP.xz * 2.7) + .10 * agV(agP.xz * 13.))); agR += u * .22; }`;
  A.age = function (m, kind) {
    const own = KIND[kind] === undefined ? '' : KIND[kind], dust = kind === 'ceil' || kind === 'floor' ? '' : DUST;
    m.onBeforeCompile = function (sh) {
      sh.vertexShader = VERT(sh.vertexShader);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', HEAD).replace('#include <color_fragment>', `#include <color_fragment>${PRE}${own}${dust}
  diffuseColor.rgb = agC;`)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n  roughnessFactor = min(1., roughnessFactor + agR);').replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n  metalnessFactor *= agM;');
    };
    m.customProgramCacheKey = () => 'aged_' + kind; return m;
  };
  A.src = { KIND, DUST, PRE, HEAD };   // (for the tools)

  // ---------------------------------------------------------------- paint and print that hung there all that time
  // a picture on a canvas, x, y, W, H of it, k: how far gone. Paler, browner, runs from its upper edge, scratches
  A.worn = function (g, x, y, W, H, r, k) {
    g.fillStyle = `rgba(150,142,124,${0.20 * k})`; g.fillRect(x, y, W, H); const s = Math.min(W, H);
    for (let i = 0; i < 6; i++) { const cx = x + r() * W, cy = y + r() * H, R = s * (0.25 + r() * 0.5), q = g.createRadialGradient(cx, cy, 0, cx, cy, R), a = (0.06 + r() * 0.12) * k; q.addColorStop(0, `rgba(84,68,44,${a})`); q.addColorStop(0.6, `rgba(84,68,44,${a * 0.6})`); q.addColorStop(1, 'rgba(84,68,44,0)'); g.fillStyle = q; g.fillRect(cx - R, cy - R, R * 2, R * 2); }
    for (let i = 0; i < 9; i++) { const L = H * (0.2 + r() * 0.7), q = g.createLinearGradient(0, y, 0, y + L); q.addColorStop(0, `rgba(44,36,26,${(0.10 + r() * 0.18) * k})`); q.addColorStop(1, 'rgba(44,36,26,0)'); g.fillStyle = q; g.fillRect(x + r() * W, y, 1 + r() * r() * W * 0.05, L); }
    for (let i = 0; i < 16; i++) { g.strokeStyle = r() < 0.5 ? `rgba(206,200,186,${0.20 * k})` : `rgba(24,22,20,${0.22 * k})`; g.lineWidth = 0.6 + r() * 1.2; const cx = x + r() * W, cy = y + r() * H, a = (r() - 0.5) * 0.9, L = s * (0.05 + r() * 0.3); g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.cos(a) * L, cy + Math.sin(a) * L); g.stroke(); }
  };

  // ---------------------------------------------------------------- the sheet of marks, four by four
  A.DEC = { ring: 0, run: 1, leak: 2, drift: 3, grit: 4, scratch: 5, crack: 6, paper: 7, paper2: 8, web: 9, soot: 10, chips: 11, scuff: 12, hills: 13, sitter: 14, harbour: 15 };
  // (a mark's corners on the sheet: left under, right under, right over, left over)
  A.cell = (k) => { const i = typeof k === 'number' ? k : A.DEC[k], u = (i % 4) / 4, v = 1 - ((i >> 2) + 1) / 4, e = 0.0025; return [[u + e, v + e], [u + 0.25 - e, v + e], [u + 0.25 - e, v + 0.25 - e], [u + e, v + 0.25 - e]]; };
  function draw(g) {
    g.clearRect(0, 0, 2048, 2048);
    const cell = (k, f) => { g.save(); g.translate((k % 4) * 512, (k >> 2) * 512); g.beginPath(); g.rect(3, 3, 506, 506); g.clip(); f(prand(911 + k * 733)); g.restore(); };
    const fade = (x, y, R, rgb, a) => { const q = g.createRadialGradient(x, y, 0, x, y, R); q.addColorStop(0, `rgba(${rgb},${a})`); q.addColorStop(0.6, `rgba(${rgb},${a * 0.55})`); q.addColorStop(1, `rgba(${rgb},0)`); g.fillStyle = q; g.fillRect(x - R, y - R, R * 2, R * 2); };
    const bit = (x, y, s, r) => { g.beginPath(); for (let i = 0; i < 6; i++) { const t = i / 6 * PI2, q = s * (0.5 + r() * 0.7); g.lineTo(x + Math.cos(t) * q, y + Math.sin(t) * q * 0.8); } g.closePath(); g.fill(); };
    // (damp that came and dried, twice or three times over, each with its edge)
    cell(0, (r) => { for (let k = 0; k < 3; k++) { const cx = 200 + r() * 110, cy = 200 + r() * 110, R = 100 + r() * 90, a = []; for (let i = 0; i < 13; i++) a.push(0.76 + r() * 0.34); const path = () => { g.beginPath(); for (let i = 0; i <= 78; i++) { const u = (i % 78) / 6, f = Math.floor(u), t = u - f, e = t * t * (3 - 2 * t), q = R * (a[f % 13] * (1 - e) + a[(f + 1) % 13] * e), w = i / 78 * PI2; g.lineTo(cx + Math.cos(w) * q, cy + Math.sin(w) * q); } g.closePath(); }; g.fillStyle = 'rgba(96,76,46,0.10)'; path(); g.fill(); for (const [w, o] of [[16, 0.07], [6, 0.13], [2.4, 0.14]]) { g.strokeStyle = `rgba(74,54,30,${o})`; g.lineWidth = w; path(); g.stroke(); } } });
    // (thin runs from an edge over it)
    cell(1, (r) => { for (let i = 0; i < 40; i++) { const x = 30 + r() * 446, m = 1 - Math.abs(x - 256) / 320, L = (110 + r() * 380) * m + 30, w = 2 + r() * r() * 22, a = 0.06 + r() * 0.17, q = g.createLinearGradient(0, 0, 0, L), c = r() < 0.25 ? '104,70,38' : '66,58,46'; q.addColorStop(0, `rgba(${c},${a})`); q.addColorStop(0.7, `rgba(${c},${a * 0.75})`); q.addColorStop(1, `rgba(${c},0)`); g.fillStyle = q; g.fillRect(x, 0, w, L); } });
    // (one leak that went on for a while: a broad pale tongue, browner at both of its sides)
    cell(2, (r) => { for (let y = 0; y < 500; y += 3) { const k = y / 500, w = 54 + 46 * Math.sin(k * 5 + 1) * (0.4 + k) + 40 * k, x = 256 + 26 * Math.sin(k * 3.2), a = 0.20 * (1 - k * k); g.fillStyle = `rgba(112,92,62,${a * 0.6})`; g.fillRect(x - w, y, w * 2, 3); for (const s of [-1, 1]) { g.fillStyle = `rgba(78,56,32,${a * 1.3})`; g.fillRect(x + s * w - 4 + r() * 3, y, 7, 3); g.fillStyle = `rgba(78,56,32,${a * 0.6})`; g.fillRect(x + s * w - 10, y, 20, 3); } } for (let i = 0; i < 9; i++) { const x = 190 + r() * 130, q = g.createLinearGradient(0, 0, 0, 420); q.addColorStop(0, 'rgba(66,50,32,0.20)'); q.addColorStop(1, 'rgba(66,50,32,0)'); g.fillStyle = q; g.fillRect(x, 0, 2 + r() * 5, 420); } });
    // (dust the air pushed together: against the lower edge of the square, thinning out upward)
    cell(3, (r) => { for (let i = 0; i < 150; i++) { const x = 30 + r() * 452, h = r() * r() * 330, R = 26 + r() * 60; fade(x, 500 - h, R, '150,145,132', 0.11 * (1 - h / 420)); } for (let i = 0; i < 260; i++) { const h = r() * r() * 380; g.fillStyle = `rgba(${104 + r() * 60 | 0},${100 + r() * 56 | 0},${90 + r() * 44 | 0},0.5)`; bit(20 + r() * 472, 498 - h, 1.2 + r() * 2.6, r); } g.lineCap = 'round'; for (let i = 0; i < 14; i++) { const x = 40 + r() * 430, y = 490 - r() * r() * 200; g.strokeStyle = 'rgba(96,92,84,0.45)'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + 14, y - 16 * r(), x + 26 + r() * 20, y + 6 * r()); g.stroke(); } });
    // (crumbs of board and filling, with their shadows)
    cell(4, (r) => { for (let i = 0; i < 22; i++) { const a = r() * PI2, d = r() * 130; fade(256 + Math.cos(a) * d, 256 + Math.sin(a) * d, 40 + r() * 70, '158,153,142', 0.13); } for (let i = 0; i < 210; i++) { const a = r() * PI2, d = Math.sqrt(r()) * 232, s = 1.6 + r() * r() * 12 * (1 - d / 300), c = 120 + r() * 80, x = 256 + Math.cos(a) * d, y = 256 + Math.sin(a) * d; g.fillStyle = 'rgba(10,10,10,0.45)'; bit(x + 2, y + 3, s, r); g.fillStyle = `rgb(${c | 0},${c * 0.98 | 0},${c * 0.93 | 0})`; bit(x, y, s, r); } });
    // (a pane nobody wiped: hair scratches every way, a film along its foot)
    cell(5, (r) => { for (let i = 0; i < 46; i++) fade(r() * 512, 512 - r() * r() * 60, 24 + r() * 44, '186,190,192', 0.035); g.lineCap = 'round'; for (let i = 0; i < 74; i++) { const x = r() * 512, y = r() * 512, a = i % 3 ? -0.5 + r() * 0.5 : r() * PI2, L = 12 + r() * r() * 170; g.strokeStyle = `rgba(214,224,232,${0.10 + r() * 0.26})`; g.lineWidth = 0.7 + r() * 0.8; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a) * L * 0.5 + (r() - 0.5) * 12, y + Math.sin(a) * L * 0.5 + (r() - 0.5) * 12, x + Math.cos(a) * L, y + Math.sin(a) * L); g.stroke(); } });
    // (a hair of a crack, and one off it)
    cell(6, (r) => { const fork = (x, y, a, L, w, d) => { let px = x, py = y, t = a; const n = Math.max(3, Math.floor(L / 16)); for (let i = 0; i < n; i++) { t += (r() - 0.5) * 0.8; t += (a - t) * 0.2; const nx = px + Math.cos(t) * 16, ny = py + Math.sin(t) * 16, k = w * (1 - i / n * 0.8); g.lineCap = 'round'; g.strokeStyle = 'rgba(190,184,170,0.20)'; g.lineWidth = k + 2; g.beginPath(); g.moveTo(px + 1.5, py + 1.5); g.lineTo(nx + 1.5, ny + 1.5); g.stroke(); g.strokeStyle = 'rgba(38,32,26,0.66)'; g.lineWidth = k; g.beginPath(); g.moveTo(px, py); g.lineTo(nx, ny); g.stroke(); if (d < 2 && r() < 0.12) fork(nx, ny, t + (r() < 0.5 ? -1 : 1) * (0.5 + r() * 0.5), L * 0.4 * (1 - i / n) + 20, k * 0.7, d + 1); px = nx; py = ny; } }; fork(230, 6, 1.45, 470, 2.6, 0); });
    // (sheets let fall: one printed, one with a figure on it, one folded, one trodden on)
    for (const k of [7, 8]) cell(k, (r) => { const n = k === 7 ? 6 : 4, big = k === 7 ? 1 : 1.35; for (let i = 0; i < n; i++) { g.save(); const a = i / n * PI2 + r(), d = i ? 110 + r() * 50 : 20; g.translate(256 + Math.cos(a) * d, 256 + Math.sin(a) * d); g.rotate(r() * PI2); const w = (84 + r() * 16) * big, h = w * 1.38, c = 186 + r() * 34; g.fillStyle = 'rgba(8,8,7,0.34)'; g.fillRect(-w / 2 + 3, -h / 2 + 5, w, h); g.fillStyle = `rgb(${c | 0},${c * 0.96 | 0},${c * 0.84 | 0})`; g.beginPath(); g.moveTo(-w / 2, -h / 2); g.lineTo(w / 2 - w * 0.16 * r(), -h / 2); g.lineTo(w / 2, -h / 2 + h * 0.12 * r()); g.lineTo(w / 2, h / 2); g.lineTo(-w / 2 + w * 0.2 * r(), h / 2); g.lineTo(-w / 2, h / 2 - h * 0.1 * r()); g.closePath(); g.fill();
      const kind = (i + k) % 3; g.fillStyle = 'rgba(54,48,40,0.55)'; g.fillRect(-w * 0.36, -h * 0.40, w * 0.42, 5); if (kind === 1) { g.strokeStyle = 'rgba(54,48,40,0.5)'; g.lineWidth = 1.6; g.strokeRect(-w * 0.36, -h * 0.28, w * 0.72, h * 0.32); g.beginPath(); for (let q = 0; q <= 12; q++) g.lineTo(-w * 0.34 + q * w * 0.056, -h * 0.02 - r() * h * 0.2); g.stroke(); } for (let q = kind === 1 ? 6 : 0; q < 12; q++) { g.fillStyle = `rgba(54,48,40,${0.30 + r() * 0.15})`; g.fillRect(-w * 0.36, -h * 0.30 + q * h * 0.055, w * (q % 5 === 4 ? 0.3 + r() * 0.2 : 0.66 + r() * 0.06), 2.2); }
      if (kind === 2) { g.fillStyle = 'rgba(0,0,0,0.10)'; g.fillRect(-w / 2, -2, w, h / 2 + 2); g.fillStyle = 'rgba(255,255,250,0.20)'; g.fillRect(-w / 2, -3, w, 2); } fade((r() - 0.5) * w * 0.6, (r() - 0.5) * h * 0.6, w * 0.5, '120,92,50', 0.20); g.restore(); } });
    // (a web in a corner: its corner is the square's upper left)
    cell(9, (r) => { const n = 9, E = []; for (let i = 0; i <= n; i++) E.push([i / n * Math.PI / 2, 300 + r() * 180]); g.lineCap = 'round'; for (const [a, L] of E) { g.strokeStyle = 'rgba(206,206,200,0.40)'; g.lineWidth = 1.4; g.beginPath(); g.moveTo(3, 3); g.lineTo(3 + Math.cos(a) * L, 3 + Math.sin(a) * L); g.stroke(); } for (let q = 1; q < 11; q++) for (let i = 0; i < n; i++) { if (r() < 0.16) continue; const R = q * 30 + r() * 8, a = E[i], b = E[i + 1]; if (R > a[1] || R > b[1]) continue; const m = (a[0] + b[0]) / 2; g.strokeStyle = `rgba(206,206,200,${0.20 + r() * 0.16})`; g.lineWidth = 1.1; g.beginPath(); g.moveTo(3 + Math.cos(a[0]) * R, 3 + Math.sin(a[0]) * R); g.quadraticCurveTo(3 + Math.cos(m) * R * 0.86, 3 + Math.sin(m) * R * 0.86, 3 + Math.cos(b[0]) * R, 3 + Math.sin(b[0]) * R); g.stroke(); } fade(20, 20, 130, '170,168,160', 0.16); });
    // (what a lamp that burnt out left on the board round it)
    cell(10, (r) => { fade(256, 256, 236, '40,36,32', 0.20); for (let i = 0; i < 26; i++) { const a = r() * PI2, d = r() * 110; fade(256 + Math.cos(a) * d, 256 + Math.sin(a) * d, 40 + r() * 66, '34,30,27', 0.10); } });
    // (flakes of paint and a fastener or two)
    cell(11, (r) => { for (let i = 0; i < 90; i++) { const a = r() * PI2, d = Math.pow(r(), 0.8) * 215, s = 3 + r() * 11, x = 256 + Math.cos(a) * d, y = 256 + Math.sin(a) * d, c = 176 + r() * 50; g.fillStyle = 'rgba(8,8,8,0.40)'; bit(x + 2, y + 3, s, r); g.fillStyle = `rgb(${c * 0.97 | 0},${c * 0.98 | 0},${c | 0})`; bit(x, y, s, r); } for (let i = 0; i < 5; i++) { const x = 110 + r() * 290, y = 110 + r() * 290; g.fillStyle = 'rgba(8,8,8,0.5)'; g.beginPath(); g.arc(x + 2, y + 3, 7, 0, 7); g.fill(); g.fillStyle = '#8d9298'; g.beginPath(); g.arc(x, y, 7, 0, 7); g.fill(); g.strokeStyle = '#4b5056'; g.lineWidth = 2; g.beginPath(); g.moveTo(x - 4, y); g.lineTo(x + 4, y); g.stroke(); } });
    // (black marks where something heavy was dragged)
    cell(12, (r) => { g.lineCap = 'round'; for (let i = 0; i < 4; i++) { const y = 150 + i * 62 + r() * 20, x0 = 30 + r() * 110, L = 200 + r() * 200; for (let q = 0; q < 9; q++) { g.strokeStyle = `rgba(24,24,26,${0.05 + r() * 0.13})`; g.lineWidth = 1 + r() * 4; g.beginPath(); g.moveTo(x0 + r() * 30, y + q * 2.2); g.quadraticCurveTo(x0 + L * 0.5, y + q * 2.2 - 26 + i * 12, x0 + L * (0.8 + r() * 0.2), y + q * 2.2 + r() * 8); g.stroke(); } } });
    // ---- pictures that hang on a library's walls, in short strokes of a brush; then their varnish
    const mix = (a, b, t) => { t = t < 0 ? 0 : t > 1 ? 1 : t; return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }, st = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
    const paint = (k, col, dir, more) => cell(k, (r) => {
      for (const [n, L, w] of [[1500, 46, 20], [3600, 24, 9], [4200, 13, 4.5]]) for (let i = 0; i < n; i++) { const u = r(), v = r(), c = col(u, v), j = (r() - 0.5) * 20, a = dir(u, v) + (r() - 0.5) * 0.7; g.strokeStyle = `rgb(${c[0] + j | 0},${c[1] + j * 0.9 | 0},${c[2] + j * 0.7 | 0})`; g.lineWidth = w * (0.6 + r() * 0.6); g.lineCap = 'round'; const x = u * 512, y = v * 512; g.beginPath(); g.moveTo(x - Math.cos(a) * L / 2, y - Math.sin(a) * L / 2); g.lineTo(x + Math.cos(a) * L / 2, y + Math.sin(a) * L / 2); g.stroke(); }
      if (more) more(r);
      g.fillStyle = 'rgba(60,40,14,0.26)'; g.fillRect(0, 0, 512, 512); for (let i = 0; i < 12; i++) fade(r() * 512, r() * 512, 90 + r() * 130, '30,20,10', 0.16); for (const [x, y] of [[0, 0], [512, 0], [0, 512], [512, 512]]) fade(x, y, 300, '14,9,5', 0.42);
      for (let i = 0; i < 90; i++) { g.strokeStyle = 'rgba(18,12,7,0.20)'; g.lineWidth = 0.8; let x = r() * 512, y = r() * 512; g.beginPath(); g.moveTo(x, y); for (let q = 0; q < 4; q++) { x += (r() - 0.5) * 34; y += (r() - 0.5) * 34; g.lineTo(x, y); } g.stroke(); }
    });
    // (hills toward evening, a river, one tree)
    paint(13, (u, v) => { const h1 = 0.46 + 0.05 * Math.sin(u * 7) + 0.03 * Math.sin(u * 17 + 1), h2 = 0.60 + 0.06 * Math.sin(u * 4.4 + 2), rv = Math.abs(u - 0.42 - 0.16 * Math.sin(v * 9)) < (v - 0.6) * 0.26; let c = v < h1 ? mix([96, 112, 124], [226, 190, 128], st(0.06, 0.46, v) * (1 - Math.abs(u - 0.4) * 0.7)) : v < h2 ? mix([92, 98, 86], [70, 80, 58], (v - h1) * 6) : rv ? mix([196, 176, 128], [88, 104, 106], st(0.62, 0.95, v)) : mix([92, 88, 46], [44, 46, 26], st(0.6, 1, v) + 0.16 * Math.sin(u * 23 + v * 9)); const dx = (u - 0.79) / 0.17, dy = (v - 0.36) / 0.24; if (dx * dx + dy * dy < 1 + 0.24 * Math.sin(u * 40) * Math.sin(v * 33)) c = mix([38, 46, 26], [104, 92, 44], st(0.5, -0.9, dx + dy)); if (Math.abs(u - 0.79) < 0.014 && v > 0.5 && v < 0.84) c = [40, 30, 20]; return c; }, (u, v) => (v < 0.46 ? 0.1 : v < 0.6 ? 0.25 : u > 0.62 && v < 0.6 ? 1.2 : 0.05));
    // (someone who gave the place its money)
    paint(14, (u, v) => { let c = mix([64, 50, 32], [26, 21, 16], Math.hypot(u - 0.40, v - 0.36) * 1.9); const sh = v - 0.64 - Math.abs(u - 0.5) * Math.abs(u - 0.5) * 1.5; if (sh > 0) { c = mix([46, 40, 42], [18, 17, 20], st(0.25, 0.8, u) + 0.1 * Math.sin(u * 30)); const q = Math.abs(u - 0.5) - (0.84 - v) * 0.42; if (q < 0 && v < 0.86) c = mix([206, 196, 170], [132, 122, 104], st(0.42, 0.6, u)); if (Math.abs(u - 0.5) < 0.026 && v > 0.7 && v < 0.84) c = [60, 24, 22]; } if (Math.abs(u - 0.5) < 0.07 && v > 0.52 && v < 0.69) c = mix([176, 130, 96], [98, 66, 46], st(0.44, 0.58, u)); const hx = (u - 0.5) / 0.125, hy = (v - 0.40) / 0.175, d = hx * hx + hy * hy; if ((u - 0.5) * (u - 0.5) / 0.024 + (v - 0.35) * (v - 0.35) / 0.032 < 1) c = [70, 62, 54]; if (d < 1 && hy > -0.62 + 0.2 * hx * hx) { c = mix([214, 168, 128], [112, 74, 52], st(-0.35, 0.95, hx + 0.2 * hy)); if (hx > 0.0 && hx < 0.16 && hy > -0.1 && hy < 0.30) c = mix(c, [110, 70, 50], 0.6); if (hy > 0.34 && Math.abs(hx) > 0.34 - (hy - 0.34) * 0.3) c = mix(c, [104, 92, 80], 0.75); } return c; }, (u, v) => (v > 0.64 ? 1.1 : Math.atan2(v - 0.4, u - 0.5) + 1.57), () => {
      // (the face itself, with a fine brush: lids and brows, the side of the nose, the mouth)
      const ln = (c, w, p) => { g.strokeStyle = c; g.lineWidth = w; g.lineCap = 'round'; g.beginPath(); g.moveTo(p[0], p[1]); g.quadraticCurveTo(p[2], p[3], p[4], p[5]); g.stroke(); };
      for (const s of [-1, 1]) { const x = 256 + s * 25, y = 196; g.fillStyle = s < 0 ? 'rgba(206,190,168,0.9)' : 'rgba(160,138,118,0.9)'; g.beginPath(); g.ellipse(x, y, 10, 4.6, 0, 0, 7); g.fill(); g.fillStyle = 'rgba(66,52,40,0.95)'; g.beginPath(); g.arc(x - 1, y, 4, 0, 7); g.fill(); ln('rgba(74,46,34,0.9)', 2.6, [x - 12, y - 1, x, y - 9, x + 12, y]); ln('rgba(120,80,60,0.7)', 2, [x - 9, y + 7, x, y + 11, x + 10, y + 6]); ln('rgba(92,78,66,0.95)', 5, [x - 14, y - 15, x, y - 21, x + 14, y - 14]); }
      ln('rgba(128,82,60,0.8)', 4, [262, 194, 268, 218, 264, 230]); ln('rgba(96,58,44,0.8)', 3, [248, 232, 257, 237, 267, 231]); ln('rgba(112,58,48,0.95)', 3.4, [238, 252, 256, 256, 275, 251]); ln('rgba(170,112,92,0.7)', 3, [244, 259, 256, 263, 269, 258]);
    });
    // (a harbour, two sails)
    paint(15, (u, v) => { let c = v < 0.56 ? mix([104, 118, 124], [214, 196, 158], st(0.02, 0.56, v) * (0.7 + 0.3 * Math.sin(u * 5))) : mix([150, 146, 124], [40, 58, 64], st(0.56, 0.96, v) + 0.16 * Math.sin(v * 60 + Math.sin(u * 14) * 2)); if (v < 0.56 && v > 0.47 + 0.05 * Math.sin(u * 9 + 1) && u < 0.45) c = [92, 92, 84]; for (const [x, s] of [[0.64, 1], [0.27, 0.5]]) { const y0 = 0.60 - (1 - s) * 0.03, a = (u - x) / s, b = (y0 - v) / s; if (b > 0.02 && b < 0.42 && a > -0.13 * (1 - b / 0.44) && a < -0.008) c = mix([220, 204, 164], [150, 128, 92], st(0, 0.14, a + 0.14)); if (b > 0.05 && b < 0.36 && a > 0.008 && a < 0.12 * (1 - b / 0.38)) c = mix([190, 170, 128], [118, 98, 72], a * 8); if (b > -0.03 && b < 0.02 && Math.abs(a) < 0.16 - b) c = [44, 32, 24]; if (b < -0.03 && b > -0.2 && Math.abs(a) < 0.12 + 0.03 * Math.sin(v * 90)) c = mix(c, [60, 54, 46], 0.5); } return c; }, (u, v) => (v > 0.56 ? 0 : 0.15));
  }
  let tex = null;
  A.texture = () => { if (tex) return tex; const c = document.createElement('canvas'); c.width = c.height = 2048; const g = c.getContext('2d'); try { draw(g); } catch (e) { /* (no page to draw on: the checks) */ } tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4; return tex; };
  // the marks' own cloth: laid on a face, never in its way
  A.decal = () => { const m = new THREE.MeshStandardMaterial({ map: A.texture(), roughness: 0.95, metalness: 0, transparent: true, depthWrite: false, alphaTest: 0.02, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }); m.envMapIntensity = 0.15; m.userData.noCast = true; return m; };
  // (the same sheet for a picture in its frame: it covers)
  A.print = () => { const m = new THREE.MeshStandardMaterial({ map: A.texture(), roughness: 0.62, metalness: 0 }); m.envMapIntensity = 0.3; return m; };

  // ---------------------------------------------------------------- dust in the air
  // L: boxes [x0, y0, z0, x1, y1, z1, how many, how bright (its light)]; each speck drifts about its own place, catches the light and loses it
  const mote = { uT: { value: 0 }, uK: { value: 1 }, uH: { value: 720 } };
  let moteM = null;
  A.motes = function (w, L, hex) {
    w.deferred.push((grp) => {
      const r = prand(4177), p = [], q = []; for (const [x0, y0, z0, x1, y1, z1, n, k] of L) for (let i = 0; i < n; i++) { p.push(x0 + r() * (x1 - x0), y0 + r() * (y1 - y0), z0 + r() * (z1 - z0)); q.push(r() * 6.283, 0.5 + r() * r() * 1.2, k * (0.45 + r() * 0.55)); } if (!p.length) return;
      if (!moteM) moteM = new THREE.ShaderMaterial({ name: 'agMote', uniforms: Object.assign({ uC: { value: new THREE.Color('#fff') } }, mote), transparent: true, depthWrite: false, fog: false,
        vertexShader: 'attribute vec3 q; uniform float uT, uH; varying float vA; void main(){ float t = uT * .13; vec3 p = position + vec3(sin(t * 1.3 + q.x * 5.), sin(t + q.x * 3.) * .7, cos(t * 1.1 + q.x * 7.)) * .45; vec4 v = modelViewMatrix * vec4(p, 1.); float d = max(.1, -v.z); gl_Position = projectionMatrix * v; gl_PointSize = clamp(.010 * q.y * uH / d, 1., 5.); vA = q.z * (.45 + .55 * sin(uT * (.5 + q.y * .5) + q.x * 9.)) * smoothstep(.5, 1.6, d) * smoothstep(20., 7., d); }',
        fragmentShader: 'uniform vec3 uC; uniform float uK; varying float vA; void main(){ float r = length(gl_PointCoord - .5); gl_FragColor = vec4(uC * uK, vA * smoothstep(.5, .1, r) * .55);\n#include <colorspace_fragment>\n}' });
      moteM.uniforms.uC.value.set(hex || '#dfe4ea');
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('q', new THREE.Float32BufferAttribute(q, 3)); g.computeBoundingSphere();
      const m = new THREE.Points(g, moteM); m.name = 'agMotes'; m.userData.noAudit = true; m.castShadow = m.receiveShadow = false; m.renderOrder = 2; m.onBeforeRender = (R) => { mote.uT.value = performance.now() / 1000 % 3600; mote.uK.value = G.game && G.game._dark ? 0.1 : 1; const s = R && R.getDrawingBufferSize ? R.getDrawingBufferSize(SZ) : null; if (s && s.y > 0) mote.uH.value = s.y; }; grp.add(m);
    });
  };
  const SZ = new THREE.Vector2();
})();
