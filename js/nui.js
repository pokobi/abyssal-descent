'use strict';
// The parts the PC's new screens are made of, as markup and a little behaviour (their looks: css/nui.css, every name there starts with
// nu-). G.NUI.on: is this the PC - a phone keeps its own screens, and none of the rest is there. Use: each function gives a string for
// UI.screen / UI.put (ui.js), so a screen drawn again keeps its nodes. A screen: UI.screen(N.page({...}), 'nu-scr live' or 'nu-scr dim').
(function () {
  const N = (G.NUI = { on: !window.G_MOBILE || !!G.SP }); // (G.SP: a phone with these screens, js/nuisp.js)
  if (!N.on) return;
  const U = G.U, esc = (s) => U.esc(String(s == null ? '' : s)), BC = () => G.BagCard;
  const attr = (s) => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;');
  const RAR = ['common', 'uncommon', 'rare', 'epic', 'legendary', 'mythic'];

  // ---------------- small ones ----------------
  N.esc = esc;
  // the size of one design pixel here (the css has the same sum: .nu --u)
  N.u = () => Math.max(0.5, Math.min(2, window.innerWidth / 1920, window.innerHeight / 1080));
  N.r = (r) => 'nu-r-' + (RAR.includes(r) ? r : 'common');
  N.rarName = (r) => (G.RARITY[r] || {}).name || '';
  N.LAMP = '<i class="nu-lamp"></i>';
  // The rarer, the more light about it: epic - its rim glows; legendary - shafts of light stand on its foot and motes rise in them; mythic -
  // the same, stronger, on a burning foot. where: 'card' (one of a few to choose from), 'band' (a ware looked at), 'gain', 'icon' (what was
  // just got: in the middle, in the column), 'cell' (a thing among many: its rim, and from legendary on a glint over it now and then).
  // Nothing for what is lower, or for a curse. Put it right after the ground it lies on; its looks: css/nui.css
  const LIGHT = { epic: 1, legendary: 2, mythic: 3 };
  N.fx = (r, where) => { const k = LIGHT[r]; return k ? `<i class="nu-fx nu-fx${k} fx-${where}">${k < 2 ? '' : where === 'cell' ? '<u><s></s></u>' : `<s class="ray"></s><s class="ray two"></s><s class="dust"></s><s class="dust two"></s>${k > 2 ? '<s class="dust three"></s>' : ''}`}</i>` : ''; };
  // a drawing by its emoji, its character or its key. how: '' its own colours, 'm' the text's colour, 'l' bone lit from below, 'b' brighter
  N.icon = (v, how) => BC().icon(v, how);
  // a thing that is carried - armour, an attachment, what is used, thrown or sold - looks on every page as it does in the bag: in its own
  // colours. (What is a sign and no thing - a boon, a skill, a relic, a curse - is of one metal: N.emblem, or N.icon 'l')
  N.isThing = (d) => !!d && [G.ARMOR_BY_ID, G.ATT_BY_ID, G.ITEM_BY_ID, G.VALUABLE_BY_ID].some((m) => m && m[d.id] && m[d.id].icon === d.icon);
  N.thing = (d) => N.icon(d && d.icon ? d.icon : d, '');
  N.key = (t, cls) => `<kbd class="nu-key${cls ? ' ' + cls : ''}">${esc(t)}</kbd>`;
  N.coin = () => `<i class="nu-coin">${N.icon('🪙')}<svg class="nu-cd" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="11.5" fill="#2A1D0C"/><circle cx="12" cy="12" r="9" fill="#C08A38"/><circle cx="12" cy="12" r="8" fill="#2A1D0C"/><path d="M12 7l5 5-5 5-5-5z" fill="#E5A84C"/></svg></i>`;   // (and the same one struck dark, for a gold button)
  N.money = (n) => `${N.coin()} ${U.fmt(n)}`;
  // the game's texts carry an emoji before a word; where the drawing stands beside it, the word alone
  N.bare = (s) => String(s == null ? '' : s).replace(/^[\s\p{Extended_Pictographic}\u{1F3FB}-\u{1F3FF}\uFE0F\u200D⚠✦]+/u, '');

  // ---------------- numbers against each other ----------------
  N.up = (t) => `<em class="nu-em"><u class="nu-tri"></u>${t}</em>`;
  N.dn = (t) => `<em class="nu-em dn"><u class="nu-tri d"></u>${t}</em>`;
  // a: the new one, b: the one it replaces. low: less is better (the arrow still tells which way it went)
  N.diff = function (a, b, fmt, low) {
    if (b == null || a == null || Math.abs(a - b) < 1e-6) return '';
    const d = a - b, t = (fmt || ((v) => String(+v.toFixed(2))))(Math.abs(d)), good = low ? d < 0 : d > 0;
    return `<em class="nu-em${good ? '' : ' dn'}"><u class="nu-tri${d > 0 ? '' : ' d'}"></u>${t}</em>`;
  };
  N.kv = (label, value, diff) => `<div class="nu-kv"><span>${label}</span><b>${value}</b>${diff === undefined ? '' : `<span class="nu-kv-d">${diff}</span>`}</div>`;
  N.bar = (k, cls) => `<div class="nu-bar"><s${cls ? ` class="${cls}"` : ''} style="width:${(Math.max(0, Math.min(1, k)) * 100).toFixed(1)}%"></s></div>`;

  // ---------------- buttons ----------------
  const btnAt = (o) => `${o.id ? ` id="${o.id}"` : ''}${o.act ? ` data-act="${o.act}"` : ''}${o.off ? ' disabled' : ''}${o.tip ? ' ' + o.tip : ''} tabindex="-1"`;
  // the one thing the screen is for: { label, key, id, act, off }
  N.go = (o) => `<button class="nu-go${o.cls ? ' ' + o.cls : ''}"${btnAt(o)}>${esc(o.label)}${o.key ? N.key(o.key) : ''}</button>`;
  // everything else: { label, val (its cost or count, gold), key, icon, id, act, off }
  N.btn = (o) => `<button class="nu-btn${o.cls ? ' ' + o.cls : ''}"${btnAt(o)}>${o.icon ? `<i>${N.icon(o.icon, 'm')}</i>` : ''}${esc(o.label)}${o.val ? ` <b>${o.val}</b>` : ''}${o.key ? N.key(o.key) : ''}</button>`;

  // ---------------- a whole screen ----------------
  // o: { id (which screen it is: the same id drawn again keeps its nodes), title, sub, chips, body, foot: [[key, words]...], veil: 'live'
  // (the game goes on behind and is seen) | 'still', cls }
  N.page = (o) => `<div class="nu nu-page${o.cls ? ' ' + o.cls : ''}" data-sig="${esc(o.id || o.title || '')}"><div class="nu-veil ${o.veil || 'still'}"></div><div class="nu-stage">${o.title || o.chips ? `<div class="nu-top"><div class="nu-ttl">${esc(o.title || '')}${o.sub ? `<small>${o.sub}</small>` : ''}</div><div class="nu-chips">${o.chips || ''}</div></div>` : ''}${o.body || ''}${o.foot && o.foot.length ? N.foot(o.foot) : ''}</div></div>`;
  N.foot = (l) => `<div class="nu-foot">${l.map(([k, w]) => `<span><b>${esc(k)}</b>${esc(w)}</span>`).join('')}</div>`;
  N.chip = (label, value, cls) => `<span class="nu-chip${cls ? ' ' + cls : ''}">${label ? `<span class="nu-l16">${label}</span>` : ''}<b>${value}</b></span>`;
  // what is looked at while choosing: the area, the health, the money
  const hpText = () => { const P = G.player, k = P.hp / Math.max(1, P.stats.maxHp); return [`${G.ui.hpN(P.hp)}<small> / ${G.ui.hpN(P.stats.maxHp)}</small>`, k < 0.35]; };
  N.chips = function () {
    const GM = G.game, h = hpText();
    return N.chip('エリア', GM.area) + `<span class="nu-chip${h[1] ? ' hurt' : ''}" data-hp><span class="nu-l16">HP</span><b>${h[0]}</b></span>` + `<span class="nu-chip">${N.coin()}<b data-coins>${U.fmt(GM.run ? GM.run.coins : 0)}</b></span>`;
  };
  // kept true while the screen is up (the game may go on behind it)
  N.live = function (s) {
    const gen = s._gen, t = setInterval(() => {
      if (G.ui.gone(s, gen)) { clearInterval(t); return; }
      const e = s.querySelector('[data-hp]'), c = s.querySelector('[data-coins]');
      if (e) { const h = hpText(), b = e.querySelector('b'); if (b._t !== h[0]) { b._t = h[0]; b.innerHTML = h[0]; } e.classList.toggle('hurt', h[1]); }
      if (c) { const v = U.fmt(G.game.run ? G.game.run.coins : 0); if (c.textContent !== v) c.textContent = v; }
    }, 150);
  };

  // ---------------- a switch: l = [{ id, label, n, on }]; o = { small, keys: [previous, next] } ----------------
  N.tabs = (l, o) => { o = o || {}; const k = o.keys || []; return `<div class="nu-tabs${o.small ? ' small' : ''}">${k[0] ? N.key(k[0]) : ''}${l.map((t) => `<button class="nu-tab${t.on ? ' on' : ''}" data-tab="${esc(t.id)}" tabindex="-1">${N.LAMP}${esc(t.label)}${t.n != null && t.n !== '' ? `<b>${t.n}</b>` : ''}</button>`).join('')}${k[1] ? N.key(k[1]) : ''}</div>`; };

  // ---------------- a row: { icon, how, name, sub, val, on, off, i, big (the name in mincho), tip, cls } ----------------
  N.row = (o) => `<button class="nu-row${o.on ? ' on' : ''}${o.off ? ' off' : ''}${o.cls ? ' ' + o.cls : ''}" data-i="${o.i == null ? '' : o.i}"${o.tip ? ' ' + o.tip : ''} tabindex="-1">${N.LAMP}${o.icon ? `<i>${N.icon(o.icon, o.how === undefined ? (thingIcon(o.icon) ? '' : 'l') : o.how)}</i>` : ''}<span class="nu-row-w"><b${o.big ? ' class="m"' : ''}>${esc(o.name)}</b>${o.sub ? `<span>${o.sub}</span>` : ''}</span>${o.val ? `<span class="nu-row-v">${o.val}</span>` : ''}</button>`;

  // ---------------- a square: { r, icon, how, html (in place of the drawing), n, on, size: 52|40|96, tip, marks, empty, cls, i } ----------------
  const thingIcon = (v) => /^(att|armor|item):/.test((v && G.Icons && G.Icons.keyOf(String(v))) || ''); // (a thing: N.thing)
  // ---- a part that goes on a few guns only (data_weapons.js ATTACHMENTS[].only): those guns' shapes on a plate at the foot of its square,
  // and with the words in its card. Brass while a weapon carried takes it, grey while none does ----
  const ARCH_OF = { スナイパーライフル: 'sniper', ショットガン: 'shotgun', 火炎放射器: 'flame', SMG: 'smg', LMG: 'lmg', ガトリング: 'minigun', ネイルガン: 'nail', グレネードランチャー: 'gl', ロケットカービン: 'carbine', レールガン: 'rail', リボルバー: 'revolver', '1発ずつ撃つ武器': 'single', 連射する武器: 'auto', 連射の遅い武器: 'slow' };
  const LV = {}, shapes = (a) => LV[a.only] || (LV[a.only] = a.only.split('・').map((w) => (ARCH_OF[w] && G.Icons && G.Icons.level(ARCH_OF[w])) || '').join(''));
  N.fitsHand = (a) => { const p = G.player; return !p || !p.weapons || !!p.weapons.some((w) => w && G.attOk(a, w)); };
  N.only = (a, plain) => (a && a.only ? `<span class="nu-only${plain || N.fitsHand(a) ? '' : ' no'}">${shapes(a)}</span>` : '');
  N.onlyLine = (a, plain) => (a && a.only ? `<div class="nu-lim${plain || N.fitsHand(a) ? '' : ' no'}"><span>${shapes(a)}</span><b>${esc(a.only).replace(/・/g, '・<wbr>')}専用</b></div>` : '');
  const attOf = (v) => { const k = v && G.Icons && G.Icons.keyOf(String(v)); return k && k.startsWith('att:') ? G.ATT_BY_ID[k.slice(4)] : null; };
  // the core's square of a weapon that has an element of its own: that element, locked in (null: any other square). w: a weapon or its definition
  N.ownCore = (w, sl) => { const E = sl === 'core' && w && G.ownEl(w) ? G.Elem.BY[w.el || (w.def && w.def.el)] : null; return E && { col: E.col, name: `${E.name}属性`, html: N.icon(E.icon, '') + `<u class="nu-shut">${G.InvUI.lockSvg(true)}</u>`, desc: `武器自体が${E.name}属性のため属性コアを装着できない` }; };
  N.cell = (o) => (o.empty ? `<span class="nu-cell empty${o.size ? ' s' + o.size : ''}"></span>`
    : `<span class="nu-cell ${N.r(o.r)}${o.size ? ' s' + o.size : ''}${o.on ? ' on' : ''}${o.cls ? ' ' + o.cls : ''}"${o.i == null ? '' : ` data-i="${o.i}"`}${o.tip ? ' ' + o.tip : ''}>${N.LAMP}<i class="nu-cell-i">${o.html || N.icon(o.icon, o.how === undefined ? (thingIcon(o.icon) ? '' : 'l') : o.how)}</i>${N.only(attOf(o.icon))}${o.marks ? `<span class="nu-cell-t">${o.marks}</span>` : ''}${o.n ? `<span class="nu-cell-n">${o.n}</span>` : ''}</span>`);

  // ---------------- the words at the pointer (ui.js shows what stands in data-tip; .nu on it: the new looks) ----------------
  N.tipHTML = (name, kind, desc) => `<div class="tt-name">${esc(name)}</div>${kind ? `<div class="tt-cat">${kind}</div>` : ''}${desc ? `<div style="margin-top:6px">${desc}</div>` : ''}`;
  N.tip = (name, kind, desc, r) => { const c = (G.RARITY[r] || {}).ui; return `data-nu="1" data-tip="${attr(N.tipHTML(name, kind, desc))}"${c ? ` data-rc="${c}"` : ''}`; };

  // ---------------- a drawing struck in metal, lit by the lamp at its foot (only for what a screen is about) ----------------
  // N.emblem(v, o) gives the place for it, N.bake(root) fills every such place under root: in a worker, each drawing once for its size
  // and tone. Two pictures of each: .a away from the lamp, .b in its light (.on of the parent shows it). o: { tone: 'iron'|'gold'|'blood' }
  function forge() {
    const INF = 1e20, TONE = { iron: [0.60, 0.565, 0.50], gold: [0.98, 0.70, 0.34], blood: [0.74, 0.30, 0.27] };
    const ss = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
    const ac = (x) => { x = Math.max(0, x); return Math.pow(Math.min(1, (x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14)), 0.4545); };
    // how far in from the edge each point of the shape is (Felzenszwalb's squared distance, down and then across)
    const edt = (f, w, h) => {
      const n = Math.max(w, h), d = new Float64Array(n), v = new Int32Array(n), z = new Float64Array(n + 1), g = new Float64Array(n);
      const one = (len) => {
        let k = 0; v[0] = 0; z[0] = -INF; z[1] = INF;
        for (let q = 1; q < len; q++) { let s; do { const r = v[k]; s = (g[q] + q * q - g[r] - r * r) / (2 * q - 2 * r); } while (s <= z[k] && --k > -1); k++; v[k] = q; z[k] = s; z[k + 1] = INF; }
        k = 0; for (let q = 0; q < len; q++) { while (z[k + 1] < q) k++; const r = v[k]; d[q] = (q - r) * (q - r) + g[r]; }
      };
      for (let x = 0; x < w; x++) { for (let y = 0; y < h; y++) g[y] = f[y * w + x]; one(h); for (let y = 0; y < h; y++) f[y * w + x] = d[y]; }
      for (let y = 0; y < h; y++) { for (let x = 0; x < w; x++) g[x] = f[y * w + x]; one(w); for (let x = 0; x < w; x++) f[y * w + x] = d[x]; }
    };
    const blur = (a, w, h, r) => {
      r = Math.max(1, Math.round(r)); const s = Float32Array.from(a), t = new Float32Array(a.length), k = 1 / (2 * r + 1);
      for (let p = 0; p < 3; p++) {
        for (let y = 0; y < h; y++) { let m = 0; const o = y * w; for (let x = -r; x <= r; x++) m += s[o + Math.min(w - 1, Math.max(0, x))]; for (let x = 0; x < w; x++) { t[o + x] = m * k; m += s[o + Math.min(w - 1, x + r + 1)] - s[o + Math.max(0, x - r)]; } }
        for (let x = 0; x < w; x++) { let m = 0; for (let y = -r; y <= r; y++) m += t[Math.min(h - 1, Math.max(0, y)) * w + x]; for (let y = 0; y < h; y++) { s[y * w + x] = m * k; m += t[Math.min(h - 1, y + r + 1) * w + x] - t[Math.max(0, y - r) * w + x]; } }
      }
      return s;
    };
    const NZ = new Float32Array(65536); { let s = 7; for (let i = 0; i < NZ.length; i++) { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; NZ[i] = s / 4294967296; } }
    const nz = (x, y) => { const X = Math.floor(x), Y = Math.floor(y), fx = x - X, fy = y - Y, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy), g = (i, j) => NZ[((j & 255) << 8) | (i & 255)]; return (g(X, Y) * (1 - u) + g(X + 1, Y) * u) * (1 - v) + (g(X, Y + 1) * (1 - u) + g(X + 1, Y + 1) * u) * v; };
    // (the same turned twice: no grid of its own to be seen. -1 to 1, the beaten face of the metal)
    const soft = (x, y) => nz(x * 0.82 + y * 0.57 + 11, y * 0.82 - x * 0.57 + 40) + nz(x * 0.43 - y * 0.90 + 77, y * 0.43 + x * 0.90 + 23) - 1;
    // al: the drawing's own alpha, N x N (twice the size it is wanted at); gives the two pictures' pixels, N/2 x N/2
    return function (al, N, toneName, lamps) {
      const w = N, h = N, n = w * h, tone = TONE[toneName] || TONE.iron, A = new Float32Array(n), L = new Float32Array(n), f = new Float64Array(n);
      for (let i = 0; i < n; i++) { const a = al[i] / 255; A[i] = ss(0.12, 0.42, a); L[i] = a; f[i] = a > 0.3 ? INF : 0; }
      edt(f, w, h);
      const R = N * 0.021, H = new Float32Array(n), La = blur(L, w, h, N * 0.0035), W1 = blur(A, w, h, N * 0.045);
      for (let i = 0; i < n; i++) { const d = Math.min(1, Math.sqrt(f[i]) / R), t = 1 - d; H[i] = R * 0.92 * Math.sqrt(1 - t * t) + La[i] * R + W1[i] * N * 0.052; }
      const Hs = blur(H, w, h, N * 0.0016), Hb = blur(Hs, w, h, N * 0.016), T = Math.round(N * 0.016), side = new Float32Array(n);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let m = 0, at = 0; for (let k = 1; k <= T; k++) { const xx = x - Math.round(k * 0.38), yy = y - k; if (xx < 0 || yy < 0) break; const a = A[yy * w + xx]; if (a > m) { m = a; at = k / T; } if (m > 0.98) break; } side[y * w + x] = m * (1.15 - 0.7 * at); }
      const out = lamps.map(() => new Float32Array(n * 4)), K1 = [-0.50, 0.62, 0.61], K2 = [0.72, 0.22, 0.52];
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const i = y * w + x, a = A[i], sd = side[i]; if (a < 0.004 && sd < 0.004) continue;
        const u = x / N, v = y / N, xl = Math.max(0, x - 1), xr = Math.min(w - 1, x + 1), yu = Math.max(0, y - 1), yd = Math.min(h - 1, y + 1);
        const g1 = soft(u * 17, v * 17), g2 = soft(u * 17 + 31, v * 17 + 9), f1 = soft(u * 60 + 5, v * 60), f2 = soft(u * 60, v * 60 + 17);
        let nx = -(Hs[y * w + xr] - Hs[y * w + xl]) * 0.5 + g1 * 0.075 + f1 * 0.05 + (u - 0.5) * 0.62, ny = (Hs[yd * w + x] - Hs[yu * w + x]) * 0.5 + g2 * 0.075 + f2 * 0.05 + (0.5 - v) * 0.62, nq = 1;
        const l = 1 / Math.hypot(nx, ny, nq); nx *= l; ny *= l; nq *= l;
        const rx = 2 * nq * nx, ry = 2 * nq * ny, rz = 2 * nq * nq - 1;
        const s1 = rx * K1[0] + ry * K1[1] + rz * K1[2], s2 = rx * K2[0] + ry * K2[1] + rz * K2[2], dif = Math.max(0, nx * K1[0] + ny * K1[1] + nq * K1[2]);
        const warm = 0.08 * ss(0.1, 0.95, s1) + 0.50 * ss(0.55, 1.0, s1) + 2.6 * ss(0.94, 1.0, s1), cool = 0.55 * ss(0.72, 0.99, s2), up = 0.20 * ss(-0.1, 0.9, ry), lowK = ss(0.05, 0.95, -ry) * (0.45 + 0.75 * v), room = 0.06 + 0.09 * ss(0, 1, 1 - v);
        const cav = Math.min(1, Math.max(0, 0.5 + (Hs[i] - Hb[i]) / (N * 0.012))), wear = ss(0.62, 1, cav) * 0.30, m = (0.42 + 0.58 * ss(0.06, 0.55, cav)) * (1 + 0.10 * soft(u * 5 + 3, v * 5) + 0.07 * f1) * 1.26;
        const sa = Math.min(1, sd * 1.6), all = a + sa * (1 - a), j = i * 4;
        for (let q = 0; q < lamps.length; q++) {
          const lamp = lamps[q], low = (0.16 + 1.25 * lamp) * lowK, D = out[q]; let r = 0, g = 0, b = 0;
          if (a > 0.004) {
            const er = room + warm + cool * 0.62 + up * 0.80 + low + dif * 0.20, eg = room * 0.95 + warm * 0.83 + cool * 0.76 + up * 0.86 + low * 0.66 + dif * 0.18, eb = room * 0.88 + warm * 0.60 + cool + up * 0.98 + low * 0.28 + dif * 0.15;
            r = er * tone[0] * m + wear * er * 0.6; g = eg * tone[1] * m + wear * eg * 0.56; b = eb * tone[2] * m + wear * eb * 0.48;
          }
          const sl = lamp * sd * v * 0.5, sr = 0.060 * sd * tone[0] + 0.30 * sl, sg = 0.052 * sd * tone[1] + 0.16 * sl, sb = 0.045 * sd * tone[2] + 0.05 * sl, e = Math.max(all, 1e-3);
          D[j] = 255 * all * ac((r * a + sr * (1 - a)) / e); D[j + 1] = 255 * all * ac((g * a + sg * (1 - a)) / e); D[j + 2] = 255 * all * ac((b * a + sb * (1 - a)) / e); D[j + 3] = all;
        }
      }
      // (four points to one, by their cover)
      const M = N >> 1;
      return out.map((D) => {
        const o = new Uint8ClampedArray(M * M * 4);
        for (let y = 0; y < M; y++) for (let x = 0; x < M; x++) {
          const p = (y * 2 * N + x * 2) * 4, p2 = p + N * 4, c = D[p + 3] + D[p + 7] + D[p2 + 3] + D[p2 + 7], j = (y * M + x) * 4; if (c < 0.004) continue;
          for (let k = 0; k < 3; k++) o[j + k] = (D[p + k] + D[p + 4 + k] + D[p2 + k] + D[p2 + 4 + k]) / c;
          o[j + 3] = c * 63.75;
        }
        return o;
      });
    };
  }
  const LAMPS = [0.12, 1], KEEP = 32, MADE = new Map(), wait = new Map(); let crew = null, turn = 0, job = 0, own = null;
  function workers() {
    if (crew) return crew;
    crew = [];
    try {
      const url = URL.createObjectURL(new Blob([`'use strict';const bake=(${forge})();onmessage=(e)=>{const d=e.data,o=bake(new Uint8Array(d.al),d.N,d.tone,d.lamps);postMessage({id:d.id,o},o.map((x)=>x.buffer));};`], { type: 'text/javascript' }));
      for (let i = 0; i < 2; i++) {
        const w = new Worker(url);
        w.onmessage = (e) => { const f = wait.get(e.data.id); wait.delete(e.data.id); if (f) f(e.data.o); };
        // (no worker here: what it had is made on the page itself)
        w.onerror = () => { crew = []; for (const [, f] of wait) f(null); wait.clear(); };
        crew.push(w);
      }
    } catch (e) { crew = []; }
    return crew;
  }
  N.warm = workers;
  // the drawing in one colour, each part as strong as its own colour is bright
  const plain = (key) => { const s = G.Icons.svg(key); return s && s.replace(/<g fill="#0b0806"[\s\S]*?<\/g>/, '').replace(/fill="url\(#gxg([0-9a-fA-F]{6})\)"/g, (m, h) => { const n = parseInt(h, 16), l = ((n >> 16) * 0.3 + ((n >> 8) & 255) * 0.59 + (n & 255) * 0.11) / 255; return `fill="#fff" fill-opacity="${Math.min(1, 0.45 + 0.75 * l).toFixed(2)}"`; }); };
  // (early(c): its flat shape in the metal's colour, at once: what stands there until the worker is done)
  const FLAT = { iron: '#8F897C', gold: '#B4884A', blood: '#93534C' };
  async function make(key, tone, px, early) {
    const svg = plain(key); if (!svg) return null;
    const n = px * 2, pad = Math.round(n * 0.06), im = new Image();
    im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg.replace(/currentColor/g, '#fff').replace(/<svg([^>]*)>/, (m, a) => `<svg${a.replace(/\s(width|height)="[^"]*"/g, '')} width="${n}" height="${n}"${/xmlns=/.test(a) ? '' : ' xmlns="http://www.w3.org/2000/svg"'}>`));
    await im.decode();
    const c = document.createElement('canvas'); c.width = c.height = n;
    const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, pad, pad, n - 2 * pad, n - 2 * pad);
    const d = g.getImageData(0, 0, n, n).data, al = new Uint8Array(n * n);
    if (early) { g.globalCompositeOperation = 'source-in'; g.fillStyle = FLAT[tone] || FLAT.iron; g.fillRect(0, 0, n, n); early(c); } for (let i = 0; i < al.length; i++) al[i] = d[i * 4 + 3];
    const ws = workers(); let o = null;
    if (ws.length) { const id = ++job, w = ws[turn++ % ws.length], keep = al.slice(); o = await new Promise((ok) => { wait.set(id, ok); w.postMessage({ id, al: keep.buffer, N: n, tone, lamps: LAMPS }, [keep.buffer]); }); }
    if (!o) o = (own || (own = forge()))(al, n, tone, LAMPS);
    return o.map((x) => { const k = document.createElement('canvas'); k.width = k.height = px; k.getContext('2d').putImageData(new ImageData(x, px, px), 0, 0); return k; });
  }
  const keyOf = (v) => { const I = G.Icons, s = String(v || '').replace(/\uFE0F/g, ''); return I.has(s) ? s : I.has('n:' + s) ? 'n:' + s : I.keyOf(s); };
  // (made for the size the chosen one is drawn at)
  const pxOf = (d) => Math.max(64, Math.min(320, Math.round(d * N.u() * Math.min(2, window.devicePixelRatio || 1))));
  N.emblem = function (v, o) {
    o = o || {}; const key = keyOf(v) || '', px = pxOf(o.size || 224);
    return `<span class="nu-emb${o.cls ? ' ' + o.cls : ''}" data-emb="${esc(key)}|${o.tone || 'iron'}|${px}"><canvas class="a" width="${px}" height="${px}"></canvas><canvas class="b" width="${px}" height="${px}"></canvas>${o.in || ''}</span>`;
  };
  N.bake = function (root) {
    for (const el of root.querySelectorAll('.nu-emb')) {
      const id = el.getAttribute('data-emb'); if (el._emb === id) { el.classList.add('ok'); continue; }
      el._emb = null; el.classList.remove('ok');
      const [key, tone, px] = id.split('|'); if (!key) continue;
      const put = (c) => { if (el.getAttribute('data-emb') !== id) return; [...el.querySelectorAll('canvas')].forEach((k, i) => { if (k.width !== +px) k.width = k.height = +px; const g = k.getContext('2d'); g.clearRect(0, 0, k.width, k.height); g.drawImage(c[i], 0, 0, k.width, k.height); }); el.classList.add('ok'); };
      let p = MADE.get(id); if (p) { MADE.delete(id); MADE.set(id, p); } else { p = make(key, tone, +px, (c) => { if (el._emb !== id) put([c, c]); }).catch((e) => { console.warn('emblem', key, e); MADE.delete(id); return null; }); MADE.set(id, p); while (MADE.size > KEEP) MADE.delete(MADE.keys().next().value); }
      p.then((c) => {
        if (!c || el.getAttribute('data-emb') !== id) return;
        put(c); el._emb = id;
      });
    }
  };

  // ---------------- cards: one (or o.want) of a few, for good ----------------
  // A card: { r, art (N.emblem...), kind, name, desc, foot, cls, long: 0|1|2 (how much smaller its words are), dull: no light of its rarity }
  N.card = (o, i) => `<button class="nu-card ${N.r(o.r)}${o.long ? (o.long > 1 ? ' long xlong' : ' long') : ''}${o.hi ? ' hi' : ''}${o.cls ? ' ' + o.cls : ''}" data-i="${i}" style="--i:${i}" tabindex="-1"><span class="nu-card-bg"></span>${o.dull ? '' : N.fx(o.r, 'card')}${N.LAMP}${N.key(i + 1)}${o.art || ''}<span class="nu-card-in"><span class="nu-kind">${o.kind || ''}</span><b class="nu-name">${o.name}</b><span class="nu-desc">${o.desc || ''}</span></span>${o.foot ? `<span class="nu-card-ft">${o.foot}</span>` : ''}</button>`;
  N.cards = (l, o) => { o = o || {}; return `<div class="nu-cards deal${l.length > 5 ? ' many' : ''}${o.cls ? ' ' + o.cls : ''}" data-n="${l.length}"${l.length === 3 ? ' style="--cg:44"' : ''}>${l.map(N.card).join('')}</div><button class="nu-go nu-pickgo none" tabindex="-1">${esc(o.go || '選ぶ')}${N.key('')}</button>`; };
  // How they are taken: a press chooses one, the same one pressed again (or the button under it) takes it; so do the number keys, 1 to 9.
  // Nothing is chosen as they come up. The wheel, the arrows and Enter do nothing.
  // o: { want: 1, cards: those that can be (all of them), ok(i): may it be chosen, take(list), busy(): hears nothing now, onSel(list) } -> { press(i), take(i): at once, sel(), done() }
  N.picks = function (s, o) {
    const want = o.want || 1, gen = s._gen, cards = o.cards || [...s.querySelectorAll('.nu-card')], n = cards.length, go = s.querySelector('.nu-pickgo'), cap = go && go.querySelector('kbd');
    let sel = [], done = false;
    const paint = () => {
      cards.forEach((c, i) => c.classList.toggle('on', sel.includes(i)));
      if (go) {
        const full = sel.length === want, i = sel[sel.length - 1];
        go.classList.toggle('none', !full);
        if (full) { if (cap) cap.textContent = i + 1; if (want === 1) { const c = cards[i], b = c.parentNode, two = b.classList.contains('many'), q = (v) => `calc(${(v / N.u()).toFixed(1)} * var(--u))`; go.style.left = q(c.offsetLeft + (two ? c.offsetWidth : c.offsetWidth / 2)); go.style.top = two ? q(b.offsetTop + c.offsetTop + c.offsetHeight) : ''; } }
      }
      if (o.onSel) o.onSel(sel.slice());
    };
    const take = (l) => { if (done) return; done = true; window.removeEventListener('keydown', onKey, true); cards.forEach((c, i) => c.classList.add(l.includes(i) ? 'take' : 'drop')); if (go) go.classList.add('none'); o.take(l); };
    const press = (i) => {
      if (done || i < 0 || i >= n) return;
      if (o.ok && !o.ok(i)) { G.sfx.ui('deny'); return; }
      if (sel.includes(i)) { if (sel.length === want) { take(sel.slice()); return; } sel = sel.filter((k) => k !== i); }
      else { if (sel.length === want) sel.shift(); sel.push(i); }
      G.sfx.ui('click'); paint();
    };
    const onKey = (e) => {
      if (G.ui.gone(s, gen)) { window.removeEventListener('keydown', onKey, true); return; }
      if (done || G.InvUI.isOpen() || G.ui.over || (o.busy && o.busy())) return;
      const f = document.activeElement; if (f && (/^(INPUT|TEXTAREA|SELECT)$/.test(f.nodeName) || f.isContentEditable)) return;
      if (e.code === 'Enter' || e.code === 'NumpadEnter' || e.code === 'Space') { if (f && f.nodeName === 'BUTTON' && s.contains(f)) f.blur(); return; }
      const m = /^(?:Digit|Numpad)([1-9])$/.exec(e.code); if (!m || e.ctrlKey || e.altKey || e.metaKey) return;
      e.preventDefault(); e.stopImmediatePropagation();
      if (!e.repeat) press(+m[1] - 1);
    };
    window.addEventListener('keydown', onKey, true);
    cards.forEach((c, i) => { c.onclick = () => press(i); });
    if (go) go.onclick = () => { if (!done && sel.length === want) take(sel.slice()); };
    // (a button pressed keeps no focus: Space and Enter are not it)
    s.onmousedown = (e) => { if (e.target.closest('button')) e.preventDefault(); };
    paint();
    return { press, take: (i) => take([].concat(i)), sel: () => sel.slice(), done: () => done };
  };
  // cards drawn again where others stood (a reroll, the next offer) are dealt anew
  N.redeal = (s) => { const b = s.querySelector('.nu-cards'); if (!b || !s._put) return; for (const a of b.getAnimations({ subtree: true })) if (a.animationName) { a.cancel(); a.play(); } };

  // ---------------- a set of armour (armorset.js), the same on every screen: the material, four marks for the parts worn, what two and four
  // of them give. What is on stands in the lamp's light, what is not yet is dim and says how many parts are short ----------------
  // n: how many are worn (null: none is counted, the two effects alone). o.was: how many before (what is looked at would change it); o.gain,
  // o.lose: armorset.js AS.change; o.name: "set effect" after the material's name, where no heading says it; o.tiers: which of the two are
  // told (all: [2, 4])
  N.set = function (mat, n, o) {
    const AS = G.ArmorSet, D = AS && AS.BY[mat], M = G.ARMOR_MAT_BY_ID[mat]; if (!D) return ''; o = o || {};
    const was = o.was == null ? n : o.was, mark = (i) => `<u class="nu-pip${i <= Math.min(n, was) ? ' on' : i <= n ? ' new' : i <= was ? ' off' : ''}"></u>`, lit = n >= 2 ? 2 : 0;
    const tier = (k, t) => { const on = n == null || n >= k, up = !!o.gain && o.gain.some((g) => g.mat === mat && g.n === k); return `<p class="nu-set-t${n == null ? ' all' : on ? ' on' : ''}${up ? ' up' : ''}"><b>${k}部位</b><span>${on ? '' : `<u class="nu-set-s">あと${k - n}部位</u>`}${esc(t).replace(/（[^（）]{1,10}）。?/g, '<u class="nu-set-p">$&</u>')}</span></p>`; };
    return `<div class="nu-set${n >= 4 ? ' four' : lit ? ' two' : ''}" data-set="${mat}" style="--mc:${M.col}">`
      + (n == null ? '' : `<div class="nu-set-h"><u class="nu-set-d"></u><b>${esc(M.name)}</b>${o.name ? '<span class="nu-set-w">セット効果</span>' : ''}<span class="nu-pips">${[1, 2, 3, 4].map(mark).join('')}</span><span class="nu-set-n">${was !== n ? `${was}<i class="nu-to">${G.BagCard.SV.to}</i>` : ''}${o.have ? '<small>装備中</small>' : ''}<b>${n}</b>部位</span></div>`)
      + (o.gain || []).map((g) => `<p class="nu-set-v"><b>${g.mat === mat ? '' : esc(G.ARMOR_MAT_BY_ID[g.mat].name) + 'の'}${g.n}部位の効果が発動</b></p>`).join('')
      + (o.lose || []).map((g) => `<p class="nu-set-v no"><b>${esc(G.ARMOR_MAT_BY_ID[g.mat].name)}の${g.n}部位が解除</b>${g.n === 2 ? `<span>${esc(AS.BY[g.mat].twoText)}</span>` : ''}</p>`).join('')
      + (o.tiers || [2, 4]).map((k) => tier(k, k === 2 ? D.twoText : D.fourText)).join('') + '</div>';
  };
  // a piece looked at: what its material comes to with it on, and what goes with the one it replaces. how: 'short' (no word of the effects
  // themselves), 'less' (only the one that comes on, or the next)
  // a piece not put on by being taken (a transmutation's cards): its set's effects and how many of it are worn now, nothing of what wearing it would change
  N.setHave = function (equip, it, less) {
    const AS = G.ArmorSet, mat = G.ARMOR_BY_ID[it.id].mat; if (!AS || !AS.BY[mat]) return '';
    const h = AS.held(equip, 1).find((s) => s.mat === mat), n = h ? h.n : 0;
    return N.set(mat, n, { have: 1, tiers: less ? [n < 2 ? 2 : 4] : [2, 4] });
  };
  N.setOf = function (equip, it, how) {
    const AS = G.ArmorSet, c = AS && AS.BY[G.ARMOR_BY_ID[it.id].mat] ? AS.change(equip, it) : null; if (!c) return '';
    const own = c.gain.find((g) => g.mat === c.mat), next = own ? own.n : c.now < 2 ? 2 : 4;
    return N.set(c.mat, c.now, { was: c.was, gain: c.gain, lose: c.lose, name: 1, tiers: how === 'short' ? [] : how === 'less' ? [next] : [2, 4] });
  };
  // ---------------- the main of a piece of armour ----------------
  // its words with the number set apart in a span of that class (the reroll's own panel: ns-mv)
  // (a long one may go on to a second line before its クールタイム; the number never leaves the word before it)
  N.mainCut = (it, cls) => {
    const t = G.mainText(it), m = /^(.*)\+([\d.]+)(%?)$/.exec(t); if (!m) return esc(t);
    const i = m[1].indexOf('クールタイム');
    return `${i > 0 ? esc(m[1].slice(0, i)) + '<wbr>' : ''}<span class="nu-nb">${esc(i > 0 ? m[1].slice(i) : m[1])}<span class="${cls}">+${m[2]}${m[3] ? `<small>${m[3]}</small>` : ''}</span></span>`;
  };
  // an enchantment's words (or a main's, in a list), which break there alone too
  N.phr = (t) => { const i = t.indexOf('クールタイム'); return i > 0 ? `${esc(t.slice(0, i))}<wbr><span class="nu-nb">${esc(t.slice(i))}</span>` : esc(t); };
  // how wide words stand, in letters of full width
  N.wide = (t) => [...String(t)].reduce((n, c) => n + (c > '\u2000' ? 1 : 0.55), 0);
  // a line of its own, larger than the enchantments, on every card that says a piece (after: what stands behind the number, the class's star)
  N.main = (it, after) => (it && it.main ? `<div class="nu-main"><u class="nu-main-d"></u><b>${N.mainCut(it, 'nu-mv')}</b>${after || ''}</div>` : '');
  // what is worn: every set that is on
  N.sets = (equip) => (G.ArmorSet ? G.ArmorSet.held(equip, 2).map((s) => N.set(s.mat, s.n)).join('') : '');

  // ---------------- the boons held, at the foot of the screens that give one ----------------
  N.held = function (title, list) {
    if (!list.length) return '';
    const n = list.length;
    return `<div class="nu-held${n > 72 ? ' n3' : n > 26 ? ' n2' : ''}"><div class="nu-hd">${esc(title)}<b>${n}</b></div><div class="nu-cells">${list.map((c) => N.cell(Object.assign({ size: 52 }, c))).join('')}</div></div>`;
  };
})();
