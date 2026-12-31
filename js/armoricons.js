'use strict';
// The armour's icons: a drawing for every part (head, chest, legs, hands, feet) in every material (cloth, leather, scale, chain, plate),
// 25 in all, each with an outline of its own. The part is told by the shape - the legs are trousers from the belt to the ankle, seen from
// the front, never a foot on them; the feet are one shoe from the side on its sole - and the material by what it is made of: folds and
// patches, straps and buckles and stitches, rows of scales, rings of mail, plates one over the other. They follow the armour as it is
// worn (armorlook.js). Layers as icons.js draws them, in its 512 x 512 box, back to front; i: 1 = inside another, no dark edge of its own.
(function () {
  // the colours, as muted as the game's other things (its bottles, tools and valuables, icons.js II): base, dark (hollows, seams), light (an edge catching the light)
  const K = {
    cloth: ['#a8966f', '#665638', '#c2b390'], leather: ['#855430', '#46290f', '#a87747'], scale: ['#5f7d68', '#25382b', '#86a48d'],
    chain: ['#8b949c', '#363c42', '#adb4ba'], plate: ['#a3a9af', '#5c646c', '#c3c8cc'],
  };
  const VOID = '#17120d', BRASS = '#a37d3a', BRASSD = '#64491d', STRAP = '#5a3a20', STRAPD = '#2f1d10', THREAD = '#b89a6c', WRAP = '#9c8a64', IRON = '#767e86';

  G.ArmorIcons = function (H) {
    const { R, O, PG, L } = H;
    const f1 = (v) => Math.round(v * 10) / 10;
    const I = (d, c, more) => L(d, c, Object.assign({ i: 1 }, more || {}));
    // a closed line through points, rounded but at the corners (a third number); with it the same line as a polygon
    const sm = (P) => {
      const n = P.length, at = (i) => P[(i + n) % n], T = P.map((p, i) => (p[2] ? null : [(at(i + 1)[0] - at(i - 1)[0]) / 6, (at(i + 1)[1] - at(i - 1)[1]) / 6]));
      let d = `M${f1(P[0][0])} ${f1(P[0][1])}`; const poly = [];
      for (let i = 0; i < n; i++) {
        const a = P[i], b = at(i + 1), ta = T[i], tb = T[(i + 1) % n];
        const c1 = ta ? [a[0] + ta[0], a[1] + ta[1]] : [a[0] + (b[0] - a[0]) / 3, a[1] + (b[1] - a[1]) / 3], c2 = tb ? [b[0] - tb[0], b[1] - tb[1]] : [b[0] - (b[0] - a[0]) / 3, b[1] - (b[1] - a[1]) / 3];
        d += `C${f1(c1[0])} ${f1(c1[1])} ${f1(c2[0])} ${f1(c2[1])} ${f1(b[0])} ${f1(b[1])}`;
        for (let k = 0; k < 8; k++) { const t = k / 8, u = 1 - t; poly.push([u * u * u * a[0] + 3 * u * u * t * c1[0] + 3 * u * t * t * c2[0] + t * t * t * b[0], u * u * u * a[1] + 3 * u * u * t * c1[1] + 3 * u * t * t * c2[1] + t * t * t * b[1]]); }
      }
      return { d: d + 'Z', poly };
    };
    const flip = (P) => P.map(([x, y, c]) => [512 - x, y, c]).reverse();
    // both halves of a shape from its right one (top to bottom)
    const sym = (P) => sm(P.concat(flip(P).filter(([x]) => Math.abs(x - 256) > 0.5)));
    const both = (fn) => [fn((x) => x), fn((x) => 512 - x)].flat();
    const span = (poly, y) => { let a = Infinity, b = -Infinity; for (let i = 0; i < poly.length; i++) { const p = poly[i], q = poly[(i + 1) % poly.length]; if ((p[1] <= y) === (q[1] <= y)) continue; const x = p[0] + (q[0] - p[0]) * (y - p[1]) / (q[1] - p[1]); a = Math.min(a, x); b = Math.max(b, x); } return b > a ? [a, b] : null; };
    const inside = (poly, x, y) => { let r = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const p = poly[i], q = poly[j]; if ((p[1] > y) !== (q[1] > y) && x < (q[0] - p[0]) * (y - p[1]) / (q[1] - p[1]) + p[0]) r = !r; } return r; };
    // a fold or a seam: a thin leaf from a to b, bowed to c
    const leaf = (x0, y0, cx, cy, x1, y1, w) => { const l = Math.hypot(x1 - x0, y1 - y0) || 1, nx = -(y1 - y0) / l * w, ny = (x1 - x0) / l * w; return `M${f1(x0)} ${f1(y0)}Q${f1(cx + nx)} ${f1(cy + ny)} ${f1(x1)} ${f1(y1)}Q${f1(cx - nx)} ${f1(cy - ny)} ${f1(x0)} ${f1(y0)}Z`; };
    // a band of one width along points
    const band = (P, w) => {
      const A = [], B = []; for (let i = 0; i < P.length; i++) { const p = P[Math.max(0, i - 1)], q = P[Math.min(P.length - 1, i + 1)], l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, nx = -(q[1] - p[1]) / l * w / 2, ny = (q[0] - p[0]) / l * w / 2; A.push(f1(P[i][0] + nx), f1(P[i][1] + ny)); B.unshift(f1(P[i][0] - nx), f1(P[i][1] - ny)); }
      return PG(...A, ...B);
    };
    const arc = (cx, cy, rx, ry, a0, a1, n) => Array.from({ length: (n || 12) + 1 }, (_, i) => { const a = (a0 + (a1 - a0) * i / (n || 12)) * Math.PI / 180; return [cx + Math.cos(a) * rx, cy + Math.sin(a) * ry]; });
    // stitches along points
    const stitch = (P, len, gap, w) => {
      let d = '', left = 0; len = len || 15; gap = gap || 12; w = w || 7;
      for (let i = 0; i + 1 < P.length; i++) { const [ax, ay] = P[i], [bx, by] = P[i + 1], l = Math.hypot(bx - ax, by - ay), ux = (bx - ax) / l, uy = (by - ay) / l; let t = left; for (; t + len <= l; t += len + gap) d += band([[ax + ux * t, ay + uy * t], [ax + ux * (t + len), ay + uy * (t + len)]], w); left = Math.max(0, t - l); }
      return d;
    };
    const COARSE = 1.35;   // (scales and rings large enough to be told apart in a small icon)
    // rows of scales over a shape, each row lying over the one below; the joints of a row over the middles of the next
    const scales = (S, y0, y1, w, h, c, cd) => {
      const out = [], end = y1 + h * 1.52; w *= COARSE; h *= COARSE;
      let k = Math.max(1, Math.round((end - y0) / h - 1.52)); h = (end - y0) / (k + 1.52);   // (whole rows, the last one's tips where the shape ends)
      for (; k >= 0; k--) {
        const y = y0 + k * h, s = span(S.poly, y + h * 0.5), t = span(S.poly, y + 1) || s, u = span(S.poly, y + h) || s; if (!s) continue;
        const n = Math.max(1, Math.round((s[1] - s[0]) / w)), o = k % 2 ? 0.5 : 0, at = (S1, i) => S1[0] + (S1[1] - S1[0]) * Math.min(1, Math.max(0, (i - o) / n)); let a = '', b = '';
        for (let i = 0; i < n + (o ? 1 : 0); i++) {
          const x0 = at(t, i), x1 = at(t, i + 1), X0 = at(u, i), X1 = at(u, i + 1), H1 = h * 1.52, q = o && i === 0 ? X0 : o && i === n ? X1 : (X0 + X1) / 2;
          const one = (e, dy) => `M${f1(x0 + e)} ${f1(y)}L${f1(x1 - e)} ${f1(y)}L${f1(X1 - e)} ${f1(y + H1 * 0.58 + dy)}Q${f1(X1 - e)} ${f1(y + H1 * 0.86 + dy)} ${f1(Math.min(X1 - e, Math.max(X0 + e, q)))} ${f1(y + H1 + dy)}Q${f1(X0 + e)} ${f1(y + H1 * 0.86 + dy)} ${f1(X0 + e)} ${f1(y + H1 * 0.58 + dy)}Z`;
          a += one(0, 5); b += one(3.2, -4);
        }
        out.push(I(a, cd), I(b, c));
      }
      return out;
    };
    // rings of mail over a shape
    const mail = (S, c, step, y0, y1) => {
      step = (step || 30) * COARSE; const r = step * 0.53, r1 = step * 0.27; let h = step * 0.76, d = '', k = 0;
      const ys = S.poly.map((p) => p[1]), top = y0 ?? Math.min(...ys), bot = y1 ?? Math.max(...ys), m0 = top + r, m1 = bot - r * 0.8; h = (m1 - m0) / Math.max(1, Math.round((m1 - m0) / h)) - 0.01;
      for (let y = m0; y <= m1; y += h, k++) { const s = span(S.poly, y); if (!s) continue; const m = (s[0] + s[1]) / 2, off = k % 2 ? step / 2 : 0; for (let j = -20; j <= 20; j++) { const x = m + off + j * step; if (inside(S.poly, x - r * 0.1, y) && inside(S.poly, x + r * 0.1, y)) d += O(f1(x), f1(y), f1(r)) + O(f1(x), f1(y), f1(r1)); } }
      return I(d, c, { ev: 1 });
    };
    // a strap with its buckle at x
    const buckle = (x, y, s) => [I(R(x - 26 * s, y - 24 * s, 52 * s, 48 * s, 8 * s) + R(x - 15 * s, y - 13 * s, 30 * s, 26 * s, 4 * s), BRASS, { ev: 1 }), I(R(x - 4 * s, y - 16 * s, 8 * s, 32 * s, 3 * s), BRASS)];
    const studs = (P, r, c) => I(P.map(([x, y]) => O(f1(x), f1(y), r || 8)).join(''), c || BRASS);

    const A = { head: {}, chest: {}, legs: {}, hands: {}, feet: {} };

    // ================ head ================
    // a pointed hood lying in folds on the shoulders, its cord hanging
    {
      const [c, d, l] = K.cloth, hood = sym([[262, 22, 1], [330, 62], [392, 142], [410, 236], [416, 318], [452, 384], [484, 452, 1], [372, 482], [256, 492]]), face = sym([[256, 128], [314, 164], [338, 244], [318, 322], [256, 366]]);
      A.head.cloth = [L(hood.d, c), I(sym([[256, 104], [330, 146], [360, 242], [338, 336], [256, 392]]).d, l), I(face.d, VOID),
        ...both((x) => [I(leaf(x(300), 60, x(372), 128, x(382), 250, 9), d), I(leaf(x(352), 330, x(400), 380, x(428), 462, 11), d), I(leaf(x(306), 392, x(340), 420, x(350), 474, 9), d)]),
        I(band([[196, 398], [256, 414], [316, 398]], 16), STRAP), I(band([[248, 412], [236, 450], [240, 486]], 11) + band([[264, 412], [280, 446], [272, 480]], 11), STRAP), I(O(256, 412, 15), STRAPD)];
    }
    // a cap of four panels sewn together, flaps over the ears, a strap under the chin
    {
      const [c, d, l] = K.leather, dome = sym([[256, 52], [338, 72], [400, 138], [420, 234, 1], [256, 262]]);
      A.head.leather = [...both((x) => [L(sm([[x(414), 236, 1], [x(424), 320], [x(396), 398], [x(346), 416], [x(326), 340], [x(322), 244, 1]]).d, c), I(leaf(x(400), 262, x(404), 330, x(372), 398, 5), d), I(stitch([[x(346), 268], [x(348), 340], [x(362), 392]], 13, 11, 6), THREAD)]),
        I(sym([[256, 258], [322, 250, 1], [326, 330], [340, 400], [256, 420]]).d, VOID, { o: 0.55 }),
        L(band(arc(256, 384, 102, 78, 8, 172, 14), 20), STRAP), ...buckle(300, 456, 0.9),
        L(dome.d, c), I(leaf(256, 54, 256, 150, 256, 252, 8), d), I(leaf(256, 56, 344, 110, 346, 246, 7) + leaf(256, 56, 168, 110, 166, 246, 7), d),
        I(stitch([[274, 74], [276, 150], [274, 226]], 13, 11, 6) + stitch([[238, 74], [236, 150], [238, 226]], 13, 11, 6), THREAD), I(O(256, 56, 20), BRASS),
        L(band(arc(256, 150, 176, 112, 20, 160, 14), 44), d), I(stitch(arc(256, 138, 172, 110, 24, 156, 16), 14, 12, 6), THREAD), I(leaf(198, 84, 160, 120, 136, 190, 9), l, { o: 0.7 })];
    }
    // the same cap of a legend with an ogre's two horns let into its brow (the drawing of one kind of it: icons.js)
    {
      const [, d] = K.leather, HORN = '#d6c49a', HD = '#8a7248', TIP = '#54432c';
      A.horned = [...both((x) => [L(sm([[x(330), 134, 1], [x(384), 116], [x(424), 74], [x(434), -6, 1], [x(488), 62], [x(478), 142], [x(398), 206, 1]]).d, HORN),
        I(sm([[x(434), -6, 1], [x(488), 62], [x(487), 92, 1], [x(462), 70], [x(436), 58, 1]]).d, TIP), I(leaf(x(478), 104, x(462), 156, x(400), 196, 10), HD),
        ...[[424, 88, 474, 122], [400, 114, 446, 156], [372, 130, 414, 180]].map(([a, b, e, f]) => I(leaf(x(a), b, x((a + e) / 2 + 6), (b + f) / 2 - 8, x(e), f, 5), HD))]),
        ...A.head.leather, ...both((x) => [L(band([[x(326), 128], [x(362), 160], [x(396), 214]], 30), d), I(O(x(340), 142, 8) + O(x(366), 168, 8) + O(x(386), 200, 8), BRASS)])];
    }
    // a tall helm of scales, a brow band and a bar over the nose, a curtain of scales about the neck
    {
      const [c, d] = K.scale, dome = sym([[256, 20], [312, 72], [374, 152], [400, 250, 1], [256, 262]]), nape = sym([[256, 236, 1], [396, 236, 1], [414, 330], [450, 462, 1], [360, 482], [256, 488]]);
      A.head.scale = [L(nape.d, d), ...scales(nape, 252, 440, 42, 36, c, d), I(sym([[256, 240, 1], [336, 240, 1], [338, 320], [306, 384], [256, 404]]).d, STRAP), I(sym([[256, 240, 1], [320, 240, 1], [322, 316], [296, 368], [256, 386]]).d, VOID),
        L(dome.d, d), ...scales(dome, 62, 226, 46, 38, c, d), L(PG(256, 8, 278, 70, 256, 92, 234, 70), BRASS),
        L(band(arc(256, 140, 176, 124, 26, 154, 14), 40), BRASS), L('M236 246L276 246L280 366Q256 392 232 366Z', BRASS), I(leaf(256, 262, 256, 310, 256, 370, 6), BRASSD), studs(arc(256, 140, 176, 124, 34, 146, 6), 8, BRASSD)];
    }
    // a coif: the head close in mail, its face open and bound in leather, a wide collar of rings
    {
      const [c, d] = K.chain, coif = sym([[256, 38], [338, 60], [388, 132], [394, 236], [390, 318], [444, 392], [476, 474, 1], [414, 462, 1], [364, 492, 1], [310, 470, 1], [256, 496, 1]]), face = sym([[256, 126], [312, 148], [334, 218], [318, 296], [256, 340]]);
      A.head.chain = [L(coif.d, d), mail(coif, c, 34), I(sym([[256, 102], [330, 130], [360, 218], [340, 314], [256, 366]]).d, STRAP), I(stitch(arc(256, 232, 90, 118, 0, 360, 26), 14, 11, 6), THREAD), I(face.d, VOID)];
    }
    // a great helm: a flat crown, a slit for each eye, a cross of brass down the face, holes to breathe through
    {
      const [c, d, l] = K.plate, helm = sm([[128, 78, 1], [256, 44], [384, 78, 1], [404, 236], [392, 420, 1], [256, 484, 1], [120, 420, 1], [108, 236]]);
      A.head.plate = [L(helm.d, c), I(sm([[128, 78, 1], [256, 44], [384, 78, 1], [256, 112]]).d, l), I(PG(256, 112, 392, 84, 404, 236, 392, 420, 256, 484), d, { o: 0.42 }), I(leaf(116, 128, 256, 172, 396, 128, 5), d),
        I(PG(122, 196, 238, 212, 238, 242, 118, 232) + PG(390, 196, 274, 212, 274, 242, 394, 232), VOID), L(PG(238, 104, 274, 104, 272, 470, 256, 480, 240, 470), BRASS), L(PG(112, 244, 256, 262, 400, 244, 400, 274, 256, 294, 112, 274), BRASS),
        I([[160, 330], [196, 344], [160, 372], [196, 386], [160, 414], [196, 428], [352, 330], [316, 344], [352, 372], [316, 386], [352, 414], [316, 428]].map(([x, y]) => O(x, y, 11)).join(''), VOID), studs([[132, 260], [380, 260], [256, 278], [256, 124], [256, 440]], 9, BRASSD)];
    }

    // ================ chest ================
    // a long coat of wool, its sleeves hanging, tied with a cord
    {
      const [c, d, l] = K.cloth, body = sym([[256, 74], [312, 44, 1], [372, 76], [392, 180], [386, 300], [418, 476, 1], [340, 488], [256, 480]]), slv = [[360, 66, 1], [418, 104], [462, 220], [488, 356, 1], [418, 376, 1], [394, 264], [376, 170]];
      A.chest.cloth = [L(sm(slv).d, c), L(sm(flip(slv)).d, c), ...both((x) => [I(band([[x(420), 352], [x(484), 334]], 20), d), I(leaf(x(396), 120, x(438), 210, x(446), 330, 8), d)]), L(body.d, c),
        I(PG(256, 100, 272, 480, 240, 482), VOID), I(sm([[312, 44, 1], [344, 74], [318, 150], [262, 208, 1], [256, 112, 1]]).d + sm(flip([[312, 44, 1], [344, 74], [318, 150], [262, 208, 1], [256, 112, 1]])).d, l), I(PG(256, 92, 296, 56, 256, 148, 216, 56), VOID),
        ...both((x) => [I(leaf(x(334), 330, x(346), 400, x(372), 476, 10), d), I(leaf(x(296), 330, x(300), 400, x(304), 476, 8), d), I(leaf(x(352), 180, x(356), 240, x(340), 290, 7), d)]),
        L(band([[132, 308], [256, 322], [380, 308]], 26), STRAP), L(band([[276, 322], [300, 380], [292, 430]], 15) + band([[262, 322], [258, 372], [270, 414]], 15), STRAP), I(O(268, 322, 19), STRAPD)];
    }
    // a sleeveless jerkin laced down the front, a belt with its buckle, skirts below it
    {
      const [c, d, l] = K.leather, body = sym([[256, 122], [304, 40, 1], [374, 52, 1], [372, 120], [402, 186], [384, 296], [414, 452, 1], [340, 480], [256, 470]]);
      const lace = [150, 186, 222, 258].map((y) => band([[236, y], [276, y + 26]], 9) + band([[276, y], [236, y + 26]], 9)).join('');
      A.chest.leather = [L(body.d, c), I(PG(256, 118, 302, 44, 330, 48, 262, 178) + PG(256, 118, 210, 44, 182, 48, 250, 178), l), I(PG(256, 124, 296, 50, 216, 50), VOID), I(PG(246, 136, 266, 136, 270, 300, 242, 300), VOID), I(lace, THREAD),
        ...both((x) => [I(leaf(x(372), 126, x(326), 190, x(338), 292, 7), d), I(stitch([[x(356), 142], [x(318), 208], [x(322), 286]], 14, 11, 6), THREAD), I(leaf(x(330), 340, x(334), 400, x(346), 474, 7), d), I(band([[x(316), 62], [x(364), 70]], 22), STRAP)]),
        I(leaf(256, 340, 256, 400, 256, 468, 7), d), I(stitch([[130, 446], [190, 462], [256, 456], [322, 462], [382, 446]], 14, 12, 6), THREAD), L(band([[126, 312], [256, 324], [386, 312]], 40), STRAP), ...buckle(256, 324, 1.15), studs([[160, 316], [196, 319], [316, 319], [352, 316]], 7)];
    }
    // a shirt of scales to the hips, short caps of scales on the shoulders
    {
      const [c, d] = K.scale, body = sym([[256, 96], [306, 44, 1], [366, 60], [390, 170], [376, 290], [396, 462, 1], [256, 476]]), cap = [[330, 48, 1], [404, 72], [456, 144], [470, 226, 1], [392, 234, 1], [372, 160]];
      const S = sm(cap), S2 = sm(flip(cap));
      A.chest.scale = [L(body.d, d), ...scales(body, 92, 430, 46, 38, c, d), I(PG(256, 134, 308, 48, 256, 30, 204, 48), VOID), I(band([[202, 46], [256, 130], [310, 46]], 24), STRAP), L(S.d, d), L(S2.d, d), ...scales(S, 66, 206, 44, 36, c, d), ...scales(S2, 66, 206, 44, 36, c, d),
        L(band([[132, 312], [256, 322], [380, 312]], 32), STRAP), ...buckle(256, 322, 1), studs([[164, 315], [200, 318], [312, 318], [348, 315]], 7)];
    }
    // a hauberk: a long shirt of mail with its sleeves, split at the hem, a leather neck
    {
      const [c, d] = K.chain, body = sym([[256, 84], [308, 46, 1], [366, 62], [386, 170], [374, 290], [410, 484, 1], [286, 492, 1], [256, 400, 1]]), slv = [[340, 52, 1], [414, 82], [470, 176], [494, 286, 1], [416, 304, 1], [386, 216], [366, 150]];
      const S = sm(slv), S2 = sm(flip(slv));
      A.chest.chain = [L(S.d, d), L(S2.d, d), mail(S, c, 34), mail(S2, c, 34), L(body.d, d), mail(body, c, 34), I(PG(256, 122, 304, 48, 256, 32, 208, 48), VOID), I(band([[204, 46], [256, 124], [308, 46]], 26), STRAP), I(stitch([[212, 62], [256, 122], [300, 62]], 12, 10, 6), THREAD),
        L(band([[136, 300], [256, 310], [376, 300]], 28), STRAP), ...buckle(256, 310, 0.95)];
    }
    // a breastplate with its ridge, plates on the shoulders, a skirt of plates at the waist
    {
      const [c, d, l] = K.plate, br = sym([[256, 104], [306, 74, 1], [352, 96], [384, 170], [372, 262], [324, 334, 1], [256, 346]]);
      const lame = (y, w, w2) => L(sym([[256, y + 10], [256 + w, y, 1], [256 + w2, y + 50, 1], [256, y + 64]]).d, c);
      const paul = (x) => [[96, 0.0], [64, 1], [32, 2]].map(([, k]) => L(sm([[x(326 + k * 6), 176 - k * 44 + 34, 1], [x(372 + k * 4), 146 - k * 40], [x(478 - k * 22), 200 - k * 42, 1], [x(470 - k * 20), 246 - k * 42, 1], [x(400), 214 - k * 40]]).d, k === 2 ? l : c));
      A.chest.plate = [lame(424, 142, 152), lame(378, 128, 142), lame(330, 112, 128), I(leaf(116, 430, 256, 452, 396, 430, 4) + leaf(130, 384, 256, 406, 382, 384, 4), d), L(br.d, c), I(PG(256, 104, 306, 76, 352, 96, 384, 170, 372, 262, 324, 334, 256, 346), d, { o: 0.4 }), I(leaf(256, 110, 256, 220, 256, 342, 6), l), I(leaf(180, 150, 150, 210, 190, 290, 10), l, { o: 0.8 }),
        L(band([[202, 78], [226, 104], [256, 112], [286, 104], [310, 78]], 30), c), I(band([[210, 92], [230, 112], [256, 118], [282, 112], [302, 92]], 6), d),
        ...paul((x) => x), ...paul((x) => 512 - x), studs([[352, 142], [160, 142], [152, 354], [360, 354], [138, 402], [374, 402]], 9)];
    }

    // ================ legs: trousers from the front, belt to ankle ================
    const LEG = [[256, 58], [378, 58, 1], [398, 190], [396, 320], [386, 478, 1], [284, 478, 1], [276, 340], [256, 226, 1]];
    const legsOf = (P) => sym(P || LEG);
    const oneLeg = (P) => sm([[258, 64, 1]].concat((P || LEG).slice(1, -1), [[258, 232, 1]]));
    const legL = (P) => { const S = oneLeg(P); return { d: '', poly: S.poly.map(([x, y]) => [512 - x, y]) }; };
    // wide trousers of wool: a cord at the waist, a patch on one knee, the hems turned up
    {
      const [c, d, l] = K.cloth, P = [[256, 60], [370, 60, 1], [412, 200], [426, 330], [420, 470, 1], [286, 470, 1], [272, 350], [256, 236, 1]];
      A.legs.cloth = [L(legsOf(P).d, c), I(leaf(256, 110, 262, 170, 256, 236, 7), d), ...both((x) => [I(leaf(x(376), 120, x(396), 220, x(372), 330, 9), d), I(leaf(x(306), 260, x(330), 350, x(320), 440, 9), d), I(leaf(x(270), 236, x(320), 220, x(356), 180, 7), d), L(PG(x(280), 440, x(426), 440, x(424), 484, x(282), 484), l), I(leaf(x(282), 442, x(352), 450, x(424), 442, 4), d)]),
        L(PG(110, 290, 188, 280, 196, 362, 118, 372), '#9c8258'), I(stitch([[118, 298], [181, 289], [188, 354], [125, 363], [118, 298]], 13, 10, 7), THREAD),
        L(R(138, 40, 236, 44, 14), WRAP), I([164, 196, 228, 268, 300, 332].map((x) => R(x, 44, 7, 36, 3)).join(''), d), L(band([[262, 78], [288, 130], [276, 178]], 14) + band([[246, 78], [232, 124], [242, 160]], 14), STRAP), I(O(254, 74, 17), STRAPD)];
    }
    // fitted trousers of hide: a belt, pads sewn over the knees, laced down the sides
    {
      const [c, d, l] = K.leather, lace = (x) => [150, 190, 230].map((y) => band([[x(368), y], [x(394), y + 22]], 8) + band([[x(394), y], [x(368), y + 22]], 8)).join('');
      A.legs.leather = [L(legsOf().d, c), I(leaf(256, 100, 256, 160, 256, 230, 8), d), I(stitch([[272, 104], [274, 160], [272, 214]], 13, 10, 6), THREAD),
        ...both((x) => [I(leaf(x(380), 110, x(388), 190, x(384), 270, 10), STRAPD), I(lace(x), THREAD), L(sm([[x(286), 288, 1], [x(340), 274], [x(396), 288, 1], [x(394), 372, 1], [x(340), 392], [x(286), 372, 1]]).d, d), I(stitch([[x(298), 298], [x(340), 287], [x(384), 298], [x(382), 364], [x(340), 379], [x(298), 364], [x(298), 298]], 13, 10, 7), THREAD), I(leaf(x(316), 116, x(324), 180, x(312), 256, 8), l, { o: 0.6 }), L(band([[x(284), 448], [x(388), 448]], 26), STRAP), I(O(x(336), 448, 9), BRASS)]),
        L(R(126, 38, 260, 50, 12), STRAP), ...buckle(256, 63, 1.15), studs([[156, 63], [190, 63], [322, 63], [356, 63]], 8)];
    }
    // trousers of scales, a bronze guard on each knee
    {
      const [c, d] = K.scale, r = oneLeg(), l = legL();
      A.legs.scale = [L(legsOf().d, d), ...scales(r, 92, 440, 44, 36, c, d), ...scales(l, 92, 440, 44, 36, c, d),
        ...both((x) => [L(sm([[x(278), 296, 1], [x(338), 262], [x(400), 296, 1], [x(384), 346], [x(338), 380], [x(292), 346]]).d, BRASS), I(leaf(x(338), 276, x(338), 320, x(338), 368, 8), BRASSD), L(band([[x(280), 462], [x(388), 462]], 30), STRAP)]),
        L(R(126, 38, 260, 50, 12), STRAP), ...buckle(256, 63, 1.1), studs([[156, 63], [190, 63], [322, 63], [356, 63]], 8)];
    }
    // hose of mail hung from a belt by points, a strap under each knee, the last rings hanging in teeth
    {
      const [c, d] = K.chain, P = [[256, 58], [376, 58, 1], [394, 190], [388, 320], [384, 462, 1], [360, 488, 1], [336, 464, 1], [312, 488, 1], [288, 462, 1], [276, 340], [256, 226, 1]], r = oneLeg(P), l = legL(P);
      A.legs.chain = [L(legsOf(P).d, d), mail(r, c, 34, 88), mail(l, c, 34, 88), I(leaf(256, 96, 256, 160, 256, 226, 6), VOID),
        ...both((x) => [L(band([[x(276), 356], [x(334), 366], [x(390), 356]], 26), STRAP), ...buckle(x(334), 365, 0.8), I(band([[x(290), 84], [x(290), 124]], 12) + band([[x(352), 84], [x(352), 124]], 12), STRAP)]),
        L(R(126, 38, 260, 48, 12), STRAP), ...buckle(256, 62, 1.1)];
    }
    // plates over the thighs, a cop with its wing on each knee, plates down the shins, all hung from a belt: nothing below the ankle
    {
      const [c, d, l] = K.plate;
      A.legs.plate = [L(sym([[256, 60], [376, 60, 1], [396, 150], [390, 300, 1], [284, 300, 1], [256, 222, 1]]).d, STRAP), I(leaf(256, 90, 256, 150, 256, 218, 7), STRAPD),
        ...both((x) => [L(sm([[x(284), 348, 1], [x(390), 348, 1], [x(396), 408], [x(376), 482, 1], [x(300), 482, 1], [x(280), 408]]).d, c), I(leaf(x(338), 352, x(338), 420, x(338), 480, 7), l), I(PG(x(342), 352, x(388), 352, x(394), 408, x(374), 478, x(342), 478), d, { o: 0.4 }),
          L(sm([[x(270), 112, 1], [x(336), 88], [x(400), 108, 1], [x(410), 200], [x(392), 296, 1], [x(286), 296, 1], [x(266), 200]]).d, c), I(leaf(x(306), 120, x(290), 190, x(306), 276, 11), l, { o: 0.9 }), I(PG(x(342), 100, x(398), 112, x(408), 200, x(390), 292, x(342), 292), d, { o: 0.4 }), I(leaf(x(268), 168, x(338), 188, x(408), 168, 4), d),
          L(sm([[x(384), 282, 1], [x(446), 276], [x(458), 322], [x(440), 366], [x(384), 356, 1]]).d, c), I(leaf(x(392), 320, x(424), 320, x(450), 322, 5), d), L(sm([[x(280), 300], [x(338), 268], [x(396), 300], [x(394), 346], [x(338), 376], [x(282), 346]]).d, c), I(leaf(x(338), 276, x(338), 320, x(338), 368, 7), l), studs([[x(302), 322], [x(376), 322]], 8), studs([[x(290), 132], [x(388), 132]], 8)]),
        L(R(126, 36, 260, 48, 12), STRAP), I(band([[166, 80], [166, 120]], 16) + band([[346, 80], [346, 120]], 16), STRAP), ...buckle(256, 60, 1.1)];
    }

    // ================ hands: one glove, its back to you, the cuff below ================
    // (tips: how far up each finger goes; a finger is a round-ended bar standing on the back of the hand, a little fanned)
    const FX = [[176, 118, -7], [230, 62, -2], [284, 66, 2], [338, 112, 7]];
    const finger = (i, w, top, bot) => { const [x, t, a] = FX[i], y = t + (top || 0), b = bot || 300; const cx = x + a * 1.2; return `M${cx - w / 2} ${y + w / 2}A${w / 2} ${w / 2} 0 0 1 ${cx + w / 2} ${y + w / 2}L${x + w / 2} ${b}L${x - w / 2} ${b}Z`; };
    const palm = sm([[148, 224, 1], [366, 224, 1], [372, 300], [348, 392, 1], [164, 392, 1], [142, 300]]);
    const thumb = (w) => sm([[146, 330], [108, 286], [70, 214], [82, 176], [122, 178], [152, 226], [186, 270], [190, 352]]);
    // a glove of linen, strips wound over it from the knuckles down past the wrist, their ends loose
    {
      const [c, d, l] = K.cloth;
      A.hands.cloth = [L(thumb().d, c), I(leaf(88, 238, 112, 232, 134, 214, 4) + leaf(110, 282, 134, 270, 158, 246, 4), d), ...[0, 1, 2, 3].map((i) => L(finger(i, 52), c)), I(FX.map(([x, t, a]) => leaf(x + a - 24, t + 50, x + a, t + 58, x + a + 24, t + 50, 4) + leaf(x + a * 0.6 - 24, t + 96, x + a * 0.6, t + 104, x + a * 0.6 + 24, t + 96, 4)).join(''), d),
        L(palm.d, c), L(sm([[166, 376, 1], [346, 376, 1], [370, 490, 1], [142, 490, 1]]).d, c),
        ...[[236, 12], [280, -12], [326, 14], [374, -10], [420, 12], [466, -8]].map(([y, k], i) => L(band([[i < 3 ? 142 : 154, y - k], [i < 3 ? 374 : 358, y + k]], 44), i % 2 ? c : l)), I([[256, 12], [302, -12], [350, 14], [396, -10], [442, 12]].map(([y, k], i) => leaf(i < 3 ? 144 : 154, y - k + 4, 256, y + 6, i < 3 ? 372 : 358, y + k + 4, 4)).join(''), d),
        L(band([[340, 440], [400, 456], [436, 490]], 24), l), L(band([[340, 440], [406, 424], [452, 440]], 22), c), I(O(344, 440, 18), d)];
    }
    // a glove of hide: seams down its back, a strap at the wrist, a wide cuff
    {
      const [c, d, l] = K.leather;
      A.hands.leather = [L(thumb().d, c), ...[0, 1, 2, 3].map((i) => L(finger(i, 50), c)), L(palm.d, c), I(FX.map(([x, t, a]) => leaf(x + a * 0.6, t + 40, x, 200, x - a * 0.4, 330, 5)).join(''), d), I(stitch([[160, 238], [212, 226], [300, 226], [356, 238]], 13, 10, 6), THREAD), I(leaf(150, 270, 132, 240, 104, 200, 6), l, { o: 0.7 }),
        L(sm([[158, 380, 1], [354, 380, 1], [390, 486, 1], [256, 498], [122, 486, 1]]).d, c), I(stitch([[138, 468], [200, 478], [256, 480], [312, 478], [374, 468]], 14, 11, 6), THREAD), L(band([[148, 386], [256, 396], [364, 386]], 36), STRAP), ...buckle(300, 393, 0.95)];
    }
    // fingers of hide, the back of the hand and the cuff laid with scales
    {
      const [c, d] = K.scale, lc = '#6f4a2c', cuff = sm([[156, 366, 1], [356, 366, 1], [396, 478, 1], [116, 478, 1]]);
      A.hands.scale = [L(thumb().d, lc), ...[0, 1, 2, 3].map((i) => L(finger(i, 50), lc)), I(FX.map(([x, t, a]) => leaf(x + a * 0.8 - 18, t + 74, x + a * 0.6, t + 84, x + a * 0.8 + 18, t + 74, 4)).join(''), STRAPD), ...FX.map(([x, t, a], i) => L(PG(x - 22 + a * 0.5, 150 + (i === 0 || i === 3 ? 22 : 0), x + 22 + a * 0.5, 150 + (i === 0 || i === 3 ? 22 : 0), x + 24, 224, x, 240, x - 24, 224), c)),
        L(palm.d, d), ...scales(palm, 226, 356, 44, 36, c, d), L(cuff.d, d), ...scales(cuff, 384, 456, 42, 34, c, d), L(band([[146, 372], [256, 382], [366, 372]], 28), BRASS), studs([[172, 375], [214, 379], [256, 381], [298, 379], [340, 375]], 7, BRASSD), L(band([[112, 480], [256, 494], [400, 480]], 20), STRAP)];
    }
    // a mitt of mail over the hand and the forearm, the fingers' leather showing past it
    {
      const [c, d] = K.chain, lc = '#6f4a2c', S = sm([[150, 172, 1], [204, 134], [256, 120], [310, 134], [364, 172, 1], [374, 300], [352, 376], [384, 482, 1], [340, 464, 1], [298, 492, 1], [256, 468, 1], [214, 492, 1], [172, 464, 1], [128, 482, 1], [160, 376], [140, 300]]);
      A.hands.chain = [L(thumb().d, lc), I(leaf(150, 280, 128, 244, 100, 202, 5), STRAPD), ...[0, 1, 2, 3].map((i) => L(finger(i, 50), lc)), I(FX.map(([x, t, a]) => leaf(x + a - 16, t + 46, x + a, t + 54, x + a + 16, t + 46, 4)).join(''), STRAPD), L(S.d, d), mail(S, c, 32), L(band([[156, 384], [256, 396], [356, 384]], 30), STRAP), ...buckle(256, 395, 0.95)];
    }
    // a gauntlet: plates over every finger, a knuckle plate, a bell of a cuff
    {
      const [c, d, l] = K.plate;
      A.hands.plate = [L(thumb().d, c), I(leaf(112, 296, 128, 278, 156, 268, 5) + leaf(86, 250, 104, 232, 132, 226, 5), d), ...[0, 1, 2, 3].flatMap((i) => { const [x, t, a] = FX[i], n = i === 0 || i === 3 ? 2 : 3, h = (240 - t) / n; return Array.from({ length: n }, (_, k) => { const y = t + h * k, cx = x + a * (1 - k / n); return L(k ? R(cx - 27, y, 54, h + 12, 12) : `M${cx - 26} ${y + h + 6}L${cx - 26} ${y + 28}A26 28 0 0 1 ${cx + 26} ${y + 28}L${cx + 26} ${y + h + 6}Z`, k % 2 ? l : c); }); }),
        L(sm([[142, 262, 1], [372, 262, 1], [366, 340], [344, 396, 1], [168, 396, 1], [148, 340]]).d, c), I(PG(256, 268, 368, 268, 362, 340, 342, 392, 256, 392), d, { o: 0.36 }), I(leaf(150, 326, 256, 346, 364, 326, 4), d), L(sm([[140, 226, 1], [256, 212], [374, 226, 1], [374, 276, 1], [256, 292], [140, 276, 1]]).d, l), studs([[176, 250], [230, 246], [284, 246], [338, 250]], 11, BRASS),
        L(sm([[166, 372, 1], [346, 372, 1], [372, 420], [412, 488, 1], [256, 502], [100, 488, 1], [140, 420]]).d, c), I(PG(256, 376, 344, 376, 370, 420, 406, 486, 256, 498), d, { o: 0.4 }), I(leaf(190, 384, 160, 430, 136, 482, 9), l), L(band([[156, 384], [256, 394], [356, 384]], 20), BRASS)];
    }

    // ================ feet: a shoe from the side on its sole, its fellow behind ================
    // the fellow: the same outline, darker, a little back and up
    const pair = (shape, c) => L(shape, c, { s: 0.92, x: -34, y: -2 });
    // a low shoe of cloth, bands wound about the ankle
    {
      const [c, d, l] = K.cloth, shoe = sm([[166, 208, 1], [300, 208, 1], [304, 290], [346, 330], [430, 356], [476, 402], [470, 440, 1], [150, 440, 1], [146, 380], [168, 300]]);
      const wound = [[226, 8], [262, -8], [298, 8]].map(([y, k], i) => L(band([[158 + i, y - k], [310 + i * 4, y + k]], 40), i % 2 ? c : l));
      A.feet.cloth = [pair(shoe.d, d), L(R(136, 428, 344, 34, 16), STRAP), L(shoe.d, c), I(leaf(330, 336, 372, 374, 452, 384, 9), d), I(leaf(180, 420, 250, 372, 330, 404, 7), d), I(stitch([[160, 420], [250, 424], [350, 424], [456, 420]], 14, 12, 7), THREAD), ...wound, L(band([[160, 332], [240, 346], [318, 326]], 26), l), I([[246, 0], [282, 0]].map(([y]) => leaf(160, y, 236, y + 6, 312, y, 4)).join(''), d),
        L(band([[296, 236], [344, 226], [372, 246]], 18) + band([[296, 236], [336, 258], [350, 290]], 18), WRAP), I(O(300, 238, 15), d)];
    }
    // a tall boot of hide: its top turned down, a strap over the instep, a heel
    {
      const [c, d, l] = K.leather, boot = sm([[142, 60, 1], [310, 60, 1], [298, 170], [296, 268], [330, 322], [418, 344], [476, 392], [478, 434, 1], [142, 434, 1], [138, 360], [158, 270], [150, 170]]);
      A.feet.leather = [pair(boot.d, d), L('M132 424L484 424L484 450Q484 458 474 458L236 458L226 490L132 490Z', STRAPD), L(boot.d, c), I(leaf(276, 150, 254, 240, 296, 312, 9), d), I(leaf(172, 150, 182, 230, 164, 320, 9), l, { o: 0.65 }), I(stitch([[158, 412], [250, 412], [360, 412], [462, 412]], 14, 12, 7), THREAD), I(leaf(356, 338, 338, 380, 350, 432, 6), d), I(stitch([[372, 350], [358, 384], [368, 410]], 12, 9, 6), THREAD),
        L(sm([[126, 40, 1], [326, 40, 1], [330, 112, 1], [226, 130], [124, 112, 1]]).d, l), I(leaf(130, 108, 226, 124, 326, 108, 5), d), L(band([[146, 306], [226, 330], [318, 300]], 32), STRAP), ...buckle(250, 324, 1.05)];
    }
    // a boot laid with scales down the shin and over the foot, a toe of bronze
    {
      const [c, d] = K.scale, [lc] = K.leather, boot = sm([[146, 56, 1], [310, 56, 1], [300, 170], [298, 268], [336, 322], [420, 346], [478, 396], [480, 434, 1], [142, 434, 1], [138, 360], [158, 270], [150, 170]]), shaft = sm([[152, 66, 1], [306, 66, 1], [298, 180], [296, 300, 1], [160, 300, 1], [152, 180]]), foot = sm([[150, 300, 1], [310, 300, 1], [350, 334], [410, 352, 1], [410, 422, 1], [142, 422, 1]]);
      A.feet.scale = [pair(boot.d, d), L('M132 424L486 424L486 450Q486 458 476 458L236 458L226 488L132 488Z', STRAPD), L(boot.d, lc), L(foot.d, d), ...scales(foot, 304, 394, 42, 34, c, d), L(shaft.d, d), ...scales(shaft, 76, 276, 42, 36, c, d), L(sm([[404, 338, 1], [450, 358], [486, 402], [484, 434, 1], [404, 434, 1]]).d, BRASS), I(leaf(410, 372, 446, 382, 476, 410, 5), BRASSD), L(band([[136, 64], [228, 74], [320, 64]], 34), STRAP), studs([[166, 68], [206, 73], [250, 73], [290, 68]], 7)];
    }
    // mail down the shin and over the instep of a leather shoe, strapped at the ankle
    {
      const [c, d] = K.chain, [lc] = K.leather, shoe = sm([[156, 250, 1], [300, 250, 1], [334, 318], [420, 344], [478, 394], [480, 434, 1], [142, 434, 1], [140, 350]]), m = sm([[142, 58, 1], [314, 58, 1], [302, 180], [302, 276], [346, 322], [404, 340, 1], [390, 378, 1], [352, 372, 1], [330, 404, 1], [290, 384, 1], [256, 414, 1], [216, 388, 1], [180, 414, 1], [142, 384, 1], [152, 280], [148, 180]]);
      A.feet.chain = [pair(sm([[146, 58, 1], [310, 58, 1], [298, 170], [296, 268], [332, 322], [420, 346], [478, 396], [480, 434, 1], [142, 434, 1], [138, 360], [158, 270], [150, 170]]).d, d), L('M132 424L486 424L486 450Q486 458 476 458L236 458L226 488L132 488Z', STRAPD), L(shoe.d, lc), I(leaf(410, 356, 440, 376, 470, 412, 6), STRAPD), I(stitch([[158, 424], [250, 424], [360, 424], [464, 424]], 14, 12, 6), THREAD), L(m.d, d), mail(m, c, 32), L(band([[136, 62], [228, 72], [322, 62]], 34), STRAP), L(band([[142, 292], [226, 314], [318, 288]], 28), STRAP), ...buckle(252, 310, 0.95)];
    }
    // a sabaton: plates one before the other down to a pointed toe, a round one on the ankle, a plate up the shin
    {
      const [c, d, l] = K.plate, lam = [[430, 404, 500, 428], [386, 366, 446, 398], [342, 342, 402, 368], [298, 318, 358, 344]];
      A.feet.plate = [pair(sm([[150, 40, 1], [306, 40, 1], [300, 170], [300, 270], [340, 318], [430, 350], [500, 428, 1], [142, 434, 1], [140, 350], [156, 250], [146, 150]]).d, d), L('M136 424L470 424L510 440L470 456L236 456L226 488L136 488Z', STRAPD),
        L(sm([[424, 362, 1], [470, 392], [508, 436, 1], [420, 438, 1]]).d, l), ...lam.slice(1).map(([x, y], i) => L(sm([[x - 44, y - 34, 1], [x + 14, y - 14], [x + 56, y + 18], [x + 62, 438, 1], [x - 52, 438, 1]]).d, i % 2 ? l : c)), L(sm([[150, 300, 1], [290, 300, 1], [312, 360], [306, 438, 1], [142, 438, 1], [138, 366]]).d, c), I(leaf(160, 330, 150, 380, 166, 430, 9), l),
        L(sm([[148, 34, 1], [230, 50], [312, 34, 1], [304, 170], [292, 290, 1], [164, 290, 1], [150, 170]]).d, c), I(leaf(238, 52, 232, 170, 228, 286, 8), l), I(PG(242, 52, 308, 38, 302, 170, 290, 286, 238, 286), d, { o: 0.4 }), I(leaf(150, 86, 230, 106, 308, 86, 5), d), L(O(228, 312, 46), c), I(O(228, 312, 32), d, { o: 0.45 }), studs([[228, 312]], 14), studs([[166, 62], [294, 62]], 9), L(band([[152, 176], [230, 190], [304, 176]], 22), STRAP)];
    }
    // (the widest drawn in a little: they lie on a round plate)
    const fit = (Q, k, x, y) => { for (const m in Q) Q[m] = Q[m].map((l) => Object.assign({}, l, { s: (l.s || 1) * k, x: (l.x || 0) * k + x, y: (l.y || 0) * k + y })); };
    const hd = { horned: A.horned }; fit(hd, 0.86, 36, 50); A.horned = hd.horned;
    fit(A.head, 0.93, 18, 18); fit(A.feet, 0.92, 14, 22); fit(A.chest, 0.96, 10, 8);
    const low = { cloth: A.feet.cloth }; fit(low, 1.16, -64, -86); A.feet.cloth = low.cloth;   // (the low shoe as large as the boots)
    return A;
  };
})();
