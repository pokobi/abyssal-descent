'use strict';
// The writing of the signs in the world: a script of no land, so that no sign says anything one can read. Twenty-four letters, each a
// square on its corner, whole or open on one side, with tails and a mark inside (grid of 4 by 6), drawn on a canvas. The same word (any string, or a number) always gives the same letters.
//   G.Odd.text(ctx, word, x, y, size, o)  the middle of the line at x, y; size = the height of a letter.
//     o: { n: how many letters (2 to 7 by the word), col, w: stroke as a part of the size (0.13), down: letters under one another, max: the longest it may be }
//   G.Odd.len(word, size, o)              how long that line will be
//   G.Odd.mark(ctx, kind, x, y, size, col) a sign of shapes: 'up' 'down' 'left' 'right' 'stop' 'ring' 'star' 'bolt' 'cup' 'drop' 'gate' 'cross'
window.G = window.G || {};
(() => {
  const L = [
    'M2 1L4 3L2 5L0 3L2 1M2 1L3 0', 'M2 1L4 3L2 5L0 3L2 1M2 5L1 6M1.5 3.6L2.5 2.4', 'M2 1L4 3L2 5L0 3L2 1M2 1L1 0M2 5L3 6M1.5 2.4L2.5 3.6', 'M2 1L4 3L2 5L0 3L2 1M2 5L3 6M2 5L1 6',
    'M2 1L4 3L2 5L0 3L2 1M2 1L3 0M2 1L1 0M1.3 3H2.7', 'M4 3L2 5L0 3L2 1M2 5L1 6', 'M4 3L2 5L0 3L2 1M2 1L1 0M2 5L3 6M1.5 3.6L2.5 2.4', 'M4 3L2 5L0 3L2 1M2 5L3 6M1.3 3H2.7',
    'M4 3L2 5L0 3L2 1M2 1L1 0M1.5 2.4L2.5 3.6', 'M4 3L2 5L0 3L2 1M2 1L1 0M2 5L1 6', 'M2 5L0 3L2 1L4 3M2 1L3 0', 'M2 5L0 3L2 1L4 3M2 1L3 0M2 5L1 6M1.5 2.4L2.5 3.6',
    'M2 5L0 3L2 1L4 3M2 1L1 0M1.3 3H2.7', 'M2 5L0 3L2 1L4 3M2 5L3 6M1.5 3.6L2.5 2.4', 'M2 5L0 3L2 1L4 3M2 5L3 6M2 5L1 6', 'M0 3L2 1L4 3L2 5M2 5L3 6',
    'M0 3L2 1L4 3L2 5M2 1L3 0M2 5L3 6M1.5 3.6L2.5 2.4', 'M0 3L2 1L4 3L2 5M2 5L1 6M1.3 3H2.7', 'M0 3L2 1L4 3L2 5M2 1L3 0M1.5 2.4L2.5 3.6', 'M0 3L2 1L4 3L2 5M2 1L3 0M2 1L1 0',
    'M2 1L4 3L2 5L0 3M2 1L1 0', 'M2 1L4 3L2 5L0 3M2 1L1 0M2 5L1 6M1.5 2.4L2.5 3.6', 'M2 1L4 3L2 5L0 3M2 1L3 0M1.5 3.6L2.5 2.4', 'M2 1L4 3L2 5L0 3M2 1L3 0M2 5L3 6',
  ].map((s) => s.match(/[MLHV][^MLHV]*/g).map((t) => [t[0], ...t.slice(1).split(' ').map(Number)]));
  const DOT = [0, 3, 5, 9, 10, 14, 15, 19, 20, 23]; // (these carry a dot in the middle)
  const hash = (s) => { let h = 2166136261; s = String(s); for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };
  const letters = (word, n) => { let h = hash(word); const out = [], k = n || 2 + (h >>> 5) % 6; let last = -1; for (let i = 0; i < k; i++) { h = Math.imul(h ^ (h >>> 13), 1540483477) + i >>> 0; let c = (h >>> 8) % L.length; if (c === last) c = (c + 7) % L.length; last = c; out.push(c); } return out; };
  const stroke = (c, i, x, y, u) => {
    let px = 0, py = 0; c.beginPath();
    for (const s of L[i]) { if (s[0] === 'M' || s[0] === 'L') { px = s[1]; py = s[2]; } else if (s[0] === 'H') px = s[1]; else py = s[1]; c[s[0] === 'M' ? 'moveTo' : 'lineTo'](x + px * u, y + py * u); }
    c.stroke(); if (DOT.includes(i)) { c.beginPath(); c.arc(x + 2 * u, y + 3 * u, u * 0.55, 0, 7); c.fill(); }
  };
  const ADV = 5.7;
  const len = (word, size, o) => { const n = letters(word, o && o.n).length, u = size / 6; return ((o && o.down ? 7.7 : ADV) * (n - 1) + (o && o.down ? 6 : 4)) * u; };
  function text(c, word, x, y, size, o) {
    o = o || {}; const ls = letters(word, o.n), l0 = len(word, size, o); if (o.max && l0 > o.max) size *= o.max / l0;
    const u = size / 6, l = len(word, size, o); c.save(); c.lineCap = 'square'; c.lineJoin = 'miter'; c.lineWidth = size * (o.w || 0.13); if (o.col) c.strokeStyle = c.fillStyle = o.col;
    ls.forEach((i, k) => (o.down ? stroke(c, i, x - 2 * u, y - l / 2 + k * 7.7 * u, u) : stroke(c, i, x - l / 2 + k * ADV * u, y - size / 2, u)));
    c.restore(); return l;
  }
  const M = {
    up: (p) => p([[0, 0.45], [0, -0.45]], [[-0.35, -0.1], [0, -0.45], [0.35, -0.1]]), star: (p) => p([[0, -0.5], [0, 0.5]], [[-0.45, -0.25], [0.45, 0.25]], [[-0.45, 0.25], [0.45, -0.25]]),
    bolt: (p) => p([[0.15, -0.5], [-0.25, 0.05], [0.25, 0.0], [-0.12, 0.5]]), cup: (p) => p([[-0.35, -0.3], [-0.25, 0.4], [0.2, 0.4], [0.3, -0.3], [-0.35, -0.3]], [[0.28, -0.1], [0.5, -0.05], [0.24, 0.2]]),
    drop: (p) => p([[0, -0.5], [-0.32, 0.12], [0, 0.45], [0.32, 0.12], [0, -0.5]]), gate: (p) => p([[-0.4, 0.45], [-0.4, -0.4], [0.4, -0.4], [0.4, 0.45]], [[0, 0.45], [0, 0]]), cross: (p) => p([[0, -0.4], [0, 0.4]], [[-0.4, 0], [0.4, 0]]), stop: (p) => p([[-0.35, -0.35], [0.35, 0.35]], [[-0.35, 0.35], [0.35, -0.35]]),
  };
  function mark(c, kind, x, y, size, col) {
    c.save(); c.translate(x, y); if (kind === 'down') c.rotate(Math.PI); if (kind === 'left') c.rotate(-Math.PI / 2); if (kind === 'right') c.rotate(Math.PI / 2);
    c.lineCap = 'round'; c.lineJoin = 'round'; c.lineWidth = size * 0.12; if (col) c.strokeStyle = col;
    if (kind === 'ring') { c.beginPath(); c.arc(0, 0, size * 0.42, 0, 7); c.stroke(); c.beginPath(); c.arc(0, 0, size * 0.14, 0, 7); c.stroke(); }
    else (M[kind] || M.up)((...ls) => { for (const l of ls) { c.beginPath(); l.forEach((q, i) => c[i ? 'lineTo' : 'moveTo'](q[0] * size, q[1] * size)); c.stroke(); } });
    c.restore();
  }
  G.Odd = { text, len, mark, letters };
})();
