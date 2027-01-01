'use strict';
// The writing of the signs in the world: a script of no land, so that no sign says anything one can read. Twenty-four letters, all of them
// round: a bow open on one side, with a dot, a smaller bow or a ring within it, and a curl or a dot outside (grid of 4 by 6), drawn on a
// canvas. No straight hooks and no letter standing on its corner: such shapes bring real emblems to mind. The same word (any string, or a
// number) always gives the same letters.
//   G.Odd.text(ctx, word, x, y, size, o)  the middle of the line at x, y; size = the height of a letter.
//     o: { n: how many letters (2 to 7 by the word), col, w: stroke as a part of the size (0.13), down: letters under one another, max: the longest it may be }
//   G.Odd.len(word, size, o)              how long that line will be
//   G.Odd.mark(ctx, kind, x, y, size, col) a sign of shapes: 'up' 'down' 'left' 'right' 'stop' 'ring' 'star' 'bolt' 'cup' 'drop' 'gate' 'cross'
window.G = window.G || {};
(() => {
  // the bow: the side it is open on (0 right, 1 down, 2 left, 3 up); within: 0 a dot, 1 a smaller bow turned the other way, 2 a small ring;
  // outside: 0 nothing, 1 a curl over it, 2 a curl under it, 3 a dot over it, 4 two dots under it
  const L = [
    [0, 0, 1], [1, 1, 3], [2, 2, 2], [3, 0, 4], [0, 1, 4], [1, 2, 2], [2, 0, 3], [3, 1, 2], [0, 2, 3], [1, 0, 2], [2, 1, 1], [3, 2, 4],
    [0, 1, 2], [1, 1, 1], [2, 2, 4], [3, 1, 4], [0, 0, 4], [1, 2, 4], [2, 1, 4], [3, 0, 2], [0, 2, 1], [1, 0, 4], [2, 0, 1], [3, 2, 2],
  ];
  const hash = (s) => { let h = 2166136261; s = String(s); for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };
  const letters = (word, n) => { let h = hash(word); const out = [], k = n || 2 + (h >>> 5) % 6; let last = -1; for (let i = 0; i < k; i++) { h = Math.imul(h ^ (h >>> 13), 1540483477) + i >>> 0; let c = (h >>> 8) % L.length; if (c === last) c = (c + 7) % L.length; last = c; out.push(c); } return out; };
  const stroke = (c, i, x, y, u) => {
    const [open, within, out] = L[i], X = x + 2 * u, Y = y + 3 * u, q = Math.PI / 2;
    const bow = (cx, cy, r, a0, a1) => { c.beginPath(); c.arc(cx, cy, r * u, a0, a1); c.stroke(); }, dot = (cx, cy, r) => { c.beginPath(); c.arc(cx, cy, r * u, 0, 7); c.fill(); };
    bow(X, Y, 1.75, open * q + 0.72, open * q - 0.72 + 4 * q);
    if (within === 0) dot(X, Y, 0.55); else if (within === 1) bow(X + Math.cos(open * q) * 0.5 * u, Y + Math.sin(open * q) * 0.5 * u, 0.75, open * q - 1.5, open * q + 1.5); else bow(X, Y, 0.55, 0, 7);
    if (out === 1) bow(X, Y - 2.5 * u, 1.3, 3.5, 5.6); else if (out === 2) bow(X, Y + 2.5 * u, 1.3, 0.35, 2.45); else if (out === 3) dot(X, Y - 2.75 * u, 0.42); else if (out === 4) { dot(X - 0.75 * u, Y + 2.8 * u, 0.4); dot(X + 0.75 * u, Y + 2.8 * u, 0.4); }
  };
  const ADV = 5.7;
  const len = (word, size, o) => { const n = letters(word, o && o.n).length, u = size / 6; return ((o && o.down ? 7.7 : ADV) * (n - 1) + (o && o.down ? 6 : 4)) * u; };
  function text(c, word, x, y, size, o) {
    o = o || {}; const ls = letters(word, o.n), l0 = len(word, size, o); if (o.max && l0 > o.max) size *= o.max / l0;
    const u = size / 6, l = len(word, size, o); c.save(); c.lineCap = 'round'; c.lineJoin = 'round'; c.lineWidth = size * (o.w || 0.13); if (o.col) c.strokeStyle = c.fillStyle = o.col;
    ls.forEach((i, k) => (o.down ? stroke(c, i, x - 2 * u, y - l / 2 + k * 7.7 * u, u) : stroke(c, i, x - l / 2 + k * ADV * u, y - size / 2, u)));
    c.restore(); return l;
  }
  const M = {
    up: (p) => p([[0, 0.45], [0, -0.45]], [[-0.35, -0.1], [0, -0.45], [0.35, -0.1]]), star: (p) => p([[0, -0.5], [0, 0.5]], [[-0.45, -0.25], [0.45, 0.25]], [[-0.45, 0.25], [0.45, -0.25]]),
    cup: (p) => p([[-0.35, -0.3], [-0.25, 0.4], [0.2, 0.4], [0.3, -0.3], [-0.35, -0.3]], [[0.28, -0.1], [0.5, -0.05], [0.24, 0.2]]),
    drop: (p) => p([[0, -0.5], [-0.32, 0.12], [0, 0.45], [0.32, 0.12], [0, -0.5]]), gate: (p) => p([[-0.4, 0.45], [-0.4, -0.4], [0.4, -0.4], [0.4, 0.45]], [[0, 0.45], [0, 0]]), cross: (p) => p([[0, -0.4], [0, 0.4]], [[-0.4, 0], [0.4, 0]]), stop: (p) => p([[-0.35, -0.35], [0.35, 0.35]], [[-0.35, 0.35], [0.35, -0.35]]),
  };
  function mark(c, kind, x, y, size, col) {
    c.save(); c.translate(x, y); if (kind === 'down') c.rotate(Math.PI); if (kind === 'left') c.rotate(-Math.PI / 2); if (kind === 'right') c.rotate(Math.PI / 2);
    c.lineCap = 'round'; c.lineJoin = 'round'; c.lineWidth = size * 0.12; if (col) c.strokeStyle = col;
    if (kind === 'bolt') { c.beginPath(); [[0.06, -0.5], [-0.3, 0.08], [-0.04, 0.08], [-0.14, 0.5], [0.3, -0.12], [0.04, -0.12], [0.24, -0.5]].forEach((q, i) => c[i ? 'lineTo' : 'moveTo'](q[0] * size, q[1] * size)); c.closePath(); if (col) c.fillStyle = col; else c.fillStyle = c.strokeStyle; c.fill(); }
    else if (kind === 'ring') { c.beginPath(); c.arc(0, 0, size * 0.42, 0, 7); c.stroke(); c.beginPath(); c.arc(0, 0, size * 0.14, 0, 7); c.stroke(); }
    else (M[kind] || M.up)((...ls) => { for (const l of ls) { c.beginPath(); l.forEach((q, i) => c[i ? 'lineTo' : 'moveTo'](q[0] * size, q[1] * size)); c.stroke(); } });
    c.restore();
  }
  G.Odd = { text, len, mark, letters };
})();
