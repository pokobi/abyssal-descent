'use strict';
// 両手撃ち (突撃兵) seen from outside: a gun in each hand of a figure - another player's, a CPU's, your own in third person, the class screen's.
//   B is what is remembered of a figure (coop/body.js): B.hold the gun in the right hand, B.hold2 the one in the left (DB.hang), B.gu the
//   joints as they were. DB.two lays the stance over the pose its walk gave it and coop/body.js takes it off again before the next frame.
// What is held, of a mate's words (rp): du - '=' the same gun again in the left hand, or 'id|what is fitted to it' -, rl - 1 the right one is
// loaded, 2 the left, 3 both -, shT and shL the time of the last shot of each.
(function () {
  const AV = G.avatar, QM = AV.QM, U = G.U, DB = (G.DualBody = {}), V = (x, y, z) => new THREE.Vector3(x, y, z);
  const sm = (x) => { x = x < 0 ? 0 : x > 1 ? 1 : x; return x * x * (3 - 2 * x); }, mix = (p, q, m) => QM.add(QM.sc(p, 1 - m), QM.sc(q, m)), arr = (q) => [q.x, q.y, q.z, q.w];
  // how each kind is held up: the grip from the middle of the shoulders (out to the side, up, ahead), how far the barrel leans in, how hard
  // a shot throws it
  const AIM = {
    small: [0.19, -0.16, 0.43, 0.05, 1.15], mid: [0.21, -0.25, 0.34, 0.05, 1], long: [0.24, -0.33, 0.25, 0.06, 1.1], big: [0.3, -0.5, 0.12, 0.07, 0.9],
  };
  const KIND = { pistol: 'small', revolver: 'small', smg: 'mid', minigun: 'big', rocket: 'big', flame: 'big', lmg: 'big', harpoon: 'big', launcher: 'big' };
  DB.kind = (arch) => AIM[KIND[arch] || 'long'];
  // what the left hand holds: '' nothing, '=' as the right, else its own
  DB.word = function (attCode) {
    const D = G.Dual; if (!D || !D.on()) return undefined;
    const l = D.left(), r = D.right(); if (!l || !r) return undefined;
    return l.twinOf ? '=' : l.def.id + '|' + ((attCode && attCode(l.atts)) || '');
  };
  // which of the two is being loaded (rl)
  DB.loads = function () { const D = G.Dual, l = D && D.on() && D.left(), r = D && D.right(); return l ? (r && r.reloading ? 1 : 0) + (l.reloading ? 2 : 0) : 0; };
  // the gun for a left hand, hung there as the other is in the right (coop/body.js holdModel, w: that one's group)
  const PARTS = new WeakMap(); DB.partsOf = (w) => PARTS.get(w) || null;
  DB.hang = function (J, def, atts) {
    const W = G.weapons; let g = null; try { g = W.displayModel(def, def.own ? {} : atts || {}); } catch (e) { g = null; } if (!g) return null;
    const w = new THREE.Group(); g.rotation.set(0, 0, 0); g.position.set(0, 0, 0); w.add(g); AV.unturn(w);
    w.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(V(-1, 0, 0), V(0, 0, 1), V(0, 1, 0)));
    if (!J.hold2) { J.hold2 = new THREE.Group(); J.hold2.position.set(0, -0.02, 0.06); J.arms[0].hand.add(J.hold2); }
    const M = W.modelOf ? W.modelOf(g) : null; PARTS.set(w, M);
    if (M && M.grip) w.position.set(0, -0.045, 0.005).sub(J.hold2.position).sub(M.grip.clone().multiplyScalar(g.scale.x).multiply(w.scale).applyQuaternion(w.quaternion));
    J.hold2.add(w); if (G.MythicStage && G.MythicStage.dressHeld) G.MythicStage.dressHeld(w, def);
    return w;
  };
  DB.drop = function (B) { if (B.hold2) { if (B.hold2.parent) B.hold2.parent.remove(B.hold2); B.hold2 = null; } B.hold2Key = ''; };
  // the left hand's gun as rp says it (attsOf: coop's words of what is fitted)
  DB.keep = function (B, rp, attsOf) {
    const du = !rp.mm && rp.du && B.hold ? rp.du : '', own = du && du !== '=' ? String(du).split('|') : null, id = own ? own[0] : rp.w, fit = own ? own[1] || '' : rp.gx || '', key = du ? id + '|' + fit : '';
    if ((B.hold2Key || '') === key) return;
    DB.drop(B); if (!key) return; const d = G.WEAPON_BY_ID[id]; B.hold2 = d ? DB.hang(B.J, d, attsOf(fit)) : null; B.hold2Key = key; B.hold2Arch = d ? d.arch : '';
  };
  // Both up: each gun along where its player looks, at its own shoulder's side, the chest square and turned a little by each blow. Loading one:
  // it comes in to the chest, its muzzle up, down to the belt for the next and back, while the other stays up. At a run both are low and
  // swing with the steps, out of step with each other; fired on the run they stay up
  //   s: coop/body.js's gu (the joints kept there already), w: how far the stance is on (lw: the left arm's, which a skill or a hook takes), M: the right gun's parts
  DB.two = function (B, s, rp, d, w, J, M, lw) {
    const S = AV.skel(J), qb = arr(J.body.quaternion), PB = J.body.position.toArray(), qc0 = arr(J.chest.quaternion), T = G.game.time, sp = s.p, h = s.two || (s.two = { l: [0, 0], lt: [0, 0], r: 0 });
    const last = [rp.shL === undefined ? -9 : rp.shL, rp.shT === undefined ? -9 : rp.shT], hot = T - Math.max(last[0], last[1]) < 0.45 && T >= Math.max(last[0], last[1]);
    h.r = U.damp(h.r, rp.sp && !hot ? 1 : 0, 10, d);
    const kick = last.map((t0) => { const t = T - t0; return t >= 0 && t < 0.4 ? Math.exp(-t * 15) : 0; });
    const qc = QM.eul(0.05 - sp * 0.25 * (1 - h.r) + 0.1 * h.r - 0.02 * (kick[0] + kick[1]), (kick[0] - kick[1]) * 0.07 + Math.sin(T * 9) * 0.06 * h.r, 0), qbc = QM.mul(qb, qc), qbcI = QM.inv(qbc), q = new THREE.Quaternion();
    const put = (o, k, m) => { q.set(k[0], k[1], k[2], k[3]); o.quaternion.slerp(q, m === undefined ? w : m); };
    const root = (p) => QM.add(PB, QM.rot(qb, QM.add(S.chest, QM.rot(qc, QM.sc(p, S.cs))))), toC = (p) => QM.sc(QM.sub(QM.rot(QM.inv(qc), QM.rot(QM.inv(qb), QM.sub(p, PB))), S.chest), 1 / S.cs), mid = root([0, 0.48, 0]);
    const arch = [B.hold2Arch, (G.WEAPON_BY_ID[rp.w] || {}).arch], hold = [B.hold2, B.hold], parts = [DB.partsOf(B.hold2), M];
    put(J.chest, qc); put(J.head, QM.mul(QM.inv(qc), QM.mul(qc0, arr(J.head.quaternion))));
    for (let i = 0; i < 2; i++) {
      const A = DB.kind(arch[i]), n = i ? 1 : -1, g = hold[i].children[0], k = g.scale.x, P = parts[i], on = (rp.rl | 0) & (i ? 1 : 2) ? 1 : 0;
      h.l[i] = U.damp(h.l[i], on, 11, d); h.lt[i] = on ? h.lt[i] + d : h.l[i] > 0.02 ? h.lt[i] : 0;
      const l = h.l[i], r = h.r * (1 - l), kk = kick[i] * A[4], wob = Math.sin(T * 1.7 + i * 2.1) * 0.006, step = Math.sin(T * 9 + i * Math.PI);
      const c = (h.lt[i] % 1.15) / 1.15, dip = c < 0.18 ? 0 : c < 0.45 ? sm((c - 0.18) / 0.27) : c < 0.8 ? 1 - sm((c - 0.45) / 0.35) : 0;
      const aim = QM.eul(-sp - kk * 0.13, -n * A[3], 0);
      let along = QM.rot(aim, [0, 0, 1]), at = QM.rot(QM.eul(-sp * 0.8, 0, 0), [n * A[0], A[1] + wob + kk * 0.014, A[2] - kk * 0.055]);
      along = mix(along, [-n * 0.12, -0.55 + step * 0.12, 0.82], r); at = mix(at, [n * 0.3, -0.5 + step * 0.03, 0.1 + step * 0.13], r);
      along = mix(along, [-n * 0.38, 0.62 - 0.35 * dip, 0.68], l); at = mix(at, [n * (0.17 + 0.07 * dip), -0.3 - 0.12 * dip, 0.27 - 0.1 * dip], l);
      along = QM.nrm(along); const up0 = QM.rot(QM.eul(0, 0, -n * (0.1 + 0.35 * l)), [0, 1, 0]), side = QM.nrm(QM.cross(up0, along)), over = QM.cross(along, side);
      const QG = QM.basis(QM.sc(side, -1), over, QM.sc(along, -1)), QH = QM.mul(QG, QM.inv(arr(hold[i].quaternion))), gr = P && P.grip ? [-P.grip.x * k, P.grip.y * k, P.grip.z * k] : [0, 0, 0];
      const P0 = QM.sub(QM.add(mid, at), QM.rot(QG, gr)), hp = (i ? J.hold : J.hold2).position.toArray(), wrist = QM.sub(P0, QM.rot(QH, QM.sc(QM.add(hp, hold[i].position.toArray()), S.cs)));
      const R = AV.reach2(S.sh[i].slice(), toC(wrist), S.L1, S.L2, QM.rot(qbcI, [n * 0.55, -1, -0.35]), -1), ex = QM.eul(R.x, 0, 0);
      const m = i ? w : lw; put(J.arms[i].sh, R.q, m); put(J.arms[i].el, ex, m); put(J.arms[i].hand, QM.mul(QM.inv(QM.mul(qbc, QM.mul(R.q, ex))), QH), m);
    }
  };
  // where the barrel of one of the two ends, in the world (i: 0 the left, 1 the right)
  DB.tip = function (B, i, out) {
    const w = i ? B.hold : B.hold2, g = w && w.children[0], M = g && (i ? G.weapons.modelOf(g) : DB.partsOf(w)); if (!M || !M.muzzle || !B.root || !B.root.visible) return null;
    g.updateWorldMatrix(true, false); const m = M.muzzle.isObject3D ? M.muzzle.position : M.muzzle; return out.copy(m).applyMatrix4(g.matrixWorld);
  };
  // another player's shots come in (coop/core.js, 'sh'): which hand's (m.l: 1 the left's; m.hb: the other's too since the last word), the light at its
  // muzzle; the place the line is drawn from
  const _a = V(), _b = V();
  DB.heard = function (rp, m) {
    if (!rp || !rp.du || !rp.body || !rp.body.hold2) return null;
    const t = G.game.time, both = !!m.hb, left = !!m.l; if (left || both) rp.shL = t - (left ? 0 : 0.05); if (!left || both) rp.shT = t - (left ? 0.05 : 0);
    const p = DB.tip(rp.body, left ? 0 : 1, _a); if (!p) return null;
    DB.fire(p, rp.w, m.q); if (both) { const o = DB.tip(rp.body, left ? 1 : 0, _b); if (o) DB.fire(o, rp.w, m.q); }
    return p;
  };
  DB.fire = function (p, id, quiet) { if (quiet || !G.fx.add) return; for (let i = 0; i < 2; i++) G.fx.add.spawn(p.x, p.y, p.z, 0, 0, 0, 0.05 + i * 0.03, 0.16 + i * 0.12, 0.05, 3.2 - i, 1.9 - i * 0.8, 0.8 - i * 0.4, 0.9, 0, 0); };

  // ---------------- your own figure, in third person ----------------
  // (the guard, a leap, a dive, a hook: avatar.js. The guns themselves in both hands instead of its plain one)
  const mine = {}, u0 = AV.update;
  AV.update = function (dt, P) {
    if (mine.J && AV.gunOff) AV.gunOff(mine);
    const r = u0.apply(this, arguments), D = G.Dual, J = AV.ownJ && AV.ownJ(); if (!J || !J.gun || !AV.gunOn) return r;
    const on = !!(D && P && D.on() && !P.meleeMode && J.gun.visible), busy = P.pileState || (P.pileLandT || 0) > 0 || (P.grapple && /attached|firing|reelEnemy/.test(P.grapple.state));
    if (!on && !mine.hold) return r;
    const g = P.weapon, st = D && D.st ? D.st() : null;
    const rp = { w: g ? G.weapons.handId() : '', gx: g && AV.attCode ? AV.attCode(g.atts) : '', du: on ? DB.word(AV.attCode) : undefined, rl: on ? DB.loads() : 0, sp: P.sprinting ? 1 : 0, ads: 0, shT: st ? st.R.shotT : -9, shL: st ? st.L.shotT : -9, em: 0 };
    if (!on) { if (mine.hold) mine.hold.visible = false; if (mine.hold2) mine.hold2.visible = false; return r; }
    AV.gunOn(mine, J, rp, dt, true, P.pitch || 0, !!busy);
    if (mine.hold) { mine.hold.visible = true; if (mine.hold2) mine.hold2.visible = true; J.gun.visible = false; }
    return r;
  };
})();

// The icons of 突撃兵's own and its secrets: two pistols back to back; a pair of lungs, the air rushing in; a gun and rounds without end; a gun
// fired at a run. Drawn here (icons.js draws them), one key each.
(function () {
  const IC = G.Icons, CL = G.Classes; if (!IC || !IC.def || !CL) return;
  const ST = '#b9c2cc', HI = '#e4eaf0', DK = '#5d6670', GR = '#8a5a3c', GL = '#b07a50', FI = '#ffb43c', FW = '#fff0c0', BR = '#e0ac48', RD = '#ff6a50';
  // a pistol pointing right in a box of 300 by 210, its parts as points
  const GUN = [
    [ST, [[6, 24], [20, 10], [286, 10], [294, 18], [294, 70], [6, 70]]], [HI, [[22, 10], [286, 10], [292, 16], [292, 28], [14, 28]]], [DK, [[30, 36], [42, 36], [42, 64], [30, 64]]], [DK, [[52, 36], [64, 36], [64, 64], [52, 64]]], [DK, [[150, 30], [212, 30], [212, 48], [150, 48]]],
    [DK, [[14, 70], [262, 70], [262, 92], [150, 96], [14, 92]]], [DK, [[112, 92], [180, 92], [180, 134], [164, 148], [112, 148], [112, 134], [158, 134], [166, 126], [166, 106], [112, 106]]], [ST, [[126, 96], [138, 96], [132, 126], [122, 124]]],
    [GR, [[14, 88], [112, 88], [92, 200], [2, 200], [10, 140]]], [GL, [[22, 96], [60, 96], [44, 192], [10, 192], [18, 140]]],
  ];
  // k: its size; a: turned (degrees); m: the other way round; x, y: where its middle lies
  const gun = (x, y, k, a, m) => { const c = Math.cos(a * Math.PI / 180), s = Math.sin(a * Math.PI / 180); return GUN.map(([col, P]) => ({ c: col, d: P.map(([u, v], i) => { let X = (u - 150) * k * (m ? -1 : 1), Y = (v - 100) * k; return (i ? 'L' : 'M') + (x + X * c - Y * s).toFixed(1) + ' ' + (y + X * s + Y * c).toFixed(1); }).join('') + 'z' })); };
  const star = (x, y, r, q, n, c, a0) => ({ c, d: Array.from({ length: n * 2 }, (_, i) => { const a = (a0 || 0) + i * Math.PI / n, R = i % 2 ? q : r; return (i ? 'L' : 'M') + (x + Math.cos(a) * R).toFixed(1) + ' ' + (y + Math.sin(a) * R).toFixed(1); }).join('') + 'z' });
  const round = (x, y, k) => [{ c: BR, d: `M${x - 17 * k} ${y - 20 * k}h${34 * k}v${76 * k}h${-34 * k}z` }, { c: '#c8743c', d: `M${x - 15 * k} ${y - 24 * k}c0 ${-24 * k} ${8 * k} ${-42 * k} ${15 * k} ${-50 * k}c${7 * k} ${8 * k} ${15 * k} ${26 * k} ${15 * k} ${50 * k}z` }, { c: '#8a6424', d: `M${x - 19 * k} ${y + 58 * k}h${38 * k}v${10 * k}h${-38 * k}z` }];
  // (a lying eight as a band: an outer ring and a hole for each half, the halves overlapping in the middle)
  const ring = (x, y, R, r, c) => ({ c, ev: 1, d: `M${x - R} ${y}a${R} ${R} 0 1 1 ${2 * R} 0a${R} ${R} 0 1 1 ${-2 * R} 0zM${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0z` });
  const bar = (x, y, l, h, c) => ({ c, d: `M${x} ${y}L${x + l} ${y - h / 2}L${x + l} ${y + h / 2}z` });
  const flash = (x, y, r) => [star(x, y, r, r * 0.42, 7, FI, -Math.PI / 2), star(x, y, r * 0.56, r * 0.26, 7, FW, -Math.PI / 2)];
  // (a pair of lungs: the windpipe and its two branches, a lobe on each side, its lit edge and its branches within)
  const lobe = (m) => { const X = (x) => (296 + m * x).toFixed(0); return [
    { c: RD, d: `M${X(34)} 190C${X(44)} 120 ${X(84)} 96 ${X(112)} 120C${X(166)} 168 ${X(196)} 270 ${X(194)} 376C${X(193)} 424 ${X(160)} 438 ${X(122)} 416C${X(92)} 398 ${X(56)} 400 ${X(40)} 380C${X(26)} 360 ${X(30)} 260 ${X(34)} 190z` },
    { c: '#ff9a7c', d: `M${X(108)} 142C${X(152)} 190 ${X(174)} 270 ${X(174)} 360C${X(160)} 290 ${X(134)} 208 ${X(96)} 160z` },
    { c: '#a8382a', d: `M${X(10)} 176L${X(26)} 160L${X(86)} 236L${X(132)} 262L${X(124)} 278L${X(92)} 264L${X(112)} 336L${X(96)} 340L${X(70)} 250z` }]; };
  const lungs = [...lobe(-1), ...lobe(1), { c: HI, d: 'M278 50h36v128h-36z' }, { c: ST, d: 'M278 74h36v14h-36zM278 106h36v14h-36zM278 138h36v14h-36z' }];
  const DEF = {
    two: [...gun(132, 226, 0.94, 30, true), ...gun(380, 226, 0.94, -30, false)],
    wind: [...lungs, bar(6, 150, 120, 26, FW), bar(0, 236, 96, 24, FW), bar(6, 322, 120, 26, FW)],
    free: [...gun(250, 180, 1.34, 0, false), ring(176, 412, 74, 40, BR), ring(304, 412, 74, 40, BR), ...round(440, 400, 1.15)],
    run: [bar(10, 158, 170, 34, RD), bar(40, 244, 150, 32, RD), bar(4, 330, 170, 34, RD), ...flash(430, 178, 80), ...gun(292, 256, 0.96, 0, false)],
  };
  const put = (o, k, fb) => { if (!o) return; IC.def('as:' + k, DEF[k], fb); o.icon = IC.ch('as:' + k, fb); };
  const P = CL.PERK, c = CL.BY.assault;
  const pas = (CL.pasOf ? CL.pasOf(c) : [c.pas]).find((p) => p && p.name === '両手撃ち');
  put(pas, 'two', '🔫'); put(P.assault_1a, 'wind', '💨'); put(P.assault_2a, 'free', '♾️'); put(P.assault_2b, 'run', '🏃');
})();
