'use strict';
// 技師 (classes.js 'engineer'): スクラップ, a store that fills with what falls, and 組み立て (sk_build), which spends it instead of a cooldown on one of six
// machines. A tap takes the one chosen in hand and shows where it will stand (skillcast.js), fire sets it down; held, the key opens the wheel.
//   銃座 gun     the gun in hand copied as it is, firing by itself        電気柵 fence   what goes through it is burnt with volts
//   補給機 supply reloads and cooldowns run faster round it                ジャンプ台 jump  throws you up, and foes away
//   防壁 wall    stops the foes' shots and bodies, not yours             引き寄せ機 magnet draws the foes about it to its middle
// Looked at, 調べる makes one better (twice); crouched and held, it is taken up again for half of what it cost. The next area takes them all up.
// The machines are no allies (combat.js C.allies) but a list of their own (EN.list), on every page of a shared game: own: yours. What one does to
// a foe, its health and what it cost are its owner's page's; what moves a foe is done where the foes are kept (EN.host). js/coop/engsync.js tells
// the others; how they look and sound is js/engfx.js. Nothing here goes in a save but plain numbers (EN.keep).
(function () {
  const EN = (G.Engineer = {});
  const U = G.U, V = U.V, A = G.abilities, C = G.combat, E = G.enemies, I = G.input;
  const SK = 'sk_build', FX = () => G.EngFx || {}, P = () => G.player, CL = () => G.Classes, now = () => G.game.time;
  const S = () => CL().state(), has = (id) => CL().has(id), skm = () => A.skm(SK), slotOf = () => (P().skills || []).find((s) => s && s.id === SK);
  const IC = (k, f) => (G.Icons && G.Icons.ch ? G.Icons.ch(k, f) : f);
  EN.START = 100; EN.MAX = 200; EN.KILL = 10; EN.BIG = 30; EN.CRATE = 2; EN.BACK = 0.5; EN.UPC = [30, 40]; EN.REACH = 7; EN.HOLD = 0.6;
  EN.GUN = { share: 0.3, r: 20, turn: 9 }; EN.JUMP = { h: 4, r: 0.95, foe: 13, far: 20, low: 0.6 }; EN.PULL = { iv: 5, r: 8, t: 0.6, v: 14, stop: 1.1 };
  // (cost, health, how wide its foot is, how high it stands, from how far it draws a foe that would go for you)
  EN.KINDS = [
    { id: 'gun', name: '銃座', icon: IC('en:gun', '🔫'), cost: 40, hp: 100, r: 0.5, h: 1.4, draw: 20, short: '持っている銃を写して撃つ' },
    { id: 'fence', name: '電気柵', icon: IC('en:fence', '⚡'), cost: 30, hp: 120, r: 0.25, h: 1.5, draw: 4, len: 8, min: 2, short: '触れた敵に雷属性ダメージ' },
    { id: 'supply', name: '補給機', icon: IC('en:supply', '🔋'), cost: 40, hp: 120, r: 0.5, h: 1.3, draw: 4, short: 'リロードとクールタイムを加速' },
    { id: 'jump', name: 'ジャンプ台', icon: IC('en:jump', '🦘'), cost: 20, hp: 120, r: 0.85, h: 0.4, draw: 4, short: '乗ると高く跳ぶ' },
    { id: 'wall', name: '防壁', icon: IC('en:wall', '🛡️'), cost: 30, hp: 300, r: 0.3, h: 2.1, draw: 8, len: 4, min: 1.6, short: '敵の弾と歩く敵を止める' },
    { id: 'magnet', name: '引き寄せ機', icon: IC('en:magnet', '🧲'), cost: 40, hp: 120, r: 0.55, h: 1.9, draw: 4, short: '周囲の敵を中心へ集める' },
  ];
  EN.BY = Object.fromEntries(EN.KINDS.map((k) => [k.id, k]));
  // 合体: which of the two it stays, and what the other gives it
  const PAIR = { 'gun+fence': 'gun', 'gun+supply': 'gun', 'gun+wall': 'gun', 'magnet+fence': 'magnet', 'jump+fence': 'jump', 'wall+supply': 'wall',
    'gun+jump': 'gun', 'gun+magnet': 'gun', 'supply+fence': 'supply', 'wall+fence': 'wall', 'jump+supply': 'jump', 'magnet+supply': 'magnet', 'wall+jump': 'wall', 'magnet+jump': 'magnet', 'wall+magnet': 'wall' };
  EN.pairOf = (a, b) => (PAIR[a + '+' + b] ? [a, b] : PAIR[b + '+' + a] ? [b, a] : null);
  EN.FUSED = { 'gun+fence': '弾に雷属性', 'gun+supply': 'リロードなし', 'gun+wall': '正面からの弾を防ぐ', 'magnet+fence': '引き寄せた敵に電気柵2秒分のダメージ', 'jump+fence': '踏んだ敵に電気柵2秒分のダメージ', 'wall+supply': '後ろにいる間リロード速度+20%',
    'gun+jump': '2m高くなり射程+10m', 'gun+magnet': '周囲8mの敵を引き寄せながら撃つ', 'supply+fence': '範囲内の敵に感電と電気柵の半分のダメージ', 'wall+fence': '触れた敵に感電と電気柵と同じダメージ', 'jump+supply': '跳ぶと銃を即リロード。補給機の効果が8秒続く',
    'magnet+supply': '引き寄せた敵1体につき周囲の味方のクールタイムが0.5秒進む', 'wall+jump': '触れた敵を6m吹き飛ばす。ボスと強敵には無効', 'magnet+jump': '引き寄せた敵を4m打ち上げる', 'wall+magnet': '周囲8mの敵の弾を引き寄せて受ける' };
  // (up: how much higher the gun stands and far how much further it shoots; hop: s what a pad gives stays; cut: s a foe drawn in takes off the
  // cooldowns, never more than most of the time between two pulls; off: the speed a wall throws at, again: s until the same foe is thrown anew;
  // top: m a foe drawn in goes up; reach: m from which a wall draws shots)
  const MIX = (EN.MIX = { up: 2, far: 10, hop: 8, cut: 0.5, most: 0.6, off: 44, again: 3, top: 4, reach: 8 });
  const high = (m) => (m.k === 'gun' && m.f === 'jump' ? (m.hi === undefined ? MIX.up : m.hi) : 0), tall = (m) => EN.BY[m.k].h + high(m), live = (m) => m.k === 'fence' || (m.k === 'wall' && m.f === 'fence'), pulls = (m) => m.k === 'magnet' || (m.k === 'gun' && m.f === 'magnet');
  EN.rangeOf = (m) => EN.GUN.r + (m.f === 'jump' ? MIX.far : 0); EN.tall = tall; EN.live = live;
  // (under a low roof it goes up only as far as there is room)
  const lift = (m) => { if (m.k !== 'gun' || m.f !== 'jump' || !G.world || !G.world.raycast) return; const h = G.world.raycast(V(m.pos.x, m.pos.y + 1.3, m.pos.z), V(0, 1, 0), MIX.up + 0.5); m.hi = h ? U.clamp(h.t - 0.5, 0, MIX.up) : MIX.up; };
  EN.high = high;
  const cutMost = (iv) => r2(Math.min(3, iv * MIX.most));
  // (the kinds id can be joined with, and what each of those pairs does)
  EN.pairsOf = (id) => EN.KINDS.filter((k) => k.id !== id && EN.pairOf(id, k.id)).map((k) => ({ k, say: EN.FUSED[EN.pairOf(id, k.id).join('+')] }));
  const list = (EN.list = []);

  // ---- スクラップ ----
  EN.is = () => !!P() && P().cls === 'engineer';
  EN.max = () => EN.MAX + (P().has('en_belt') ? 50 : 0) + (P().has('en_rack') ? 100 : 0);
  EN.scrap = () => { const s = S(); return s.scrap === undefined ? EN.START : Math.min(EN.max(), s.scrap); };
  let upN = 0, upFrom = 0, upAge = 9, upSeq = 0;
  EN.add = function (v) { if (EN.is()) S().scrap = U.clamp(EN.scrap() + v, 0, EN.max()); };
  EN.gain = function (v) { if (!EN.is()) return; const f = EN.scrap(); EN.add(v); const g = EN.scrap() - f; if (!(g > 0.01)) return; if (upAge > 0.9) { upN = 0; upFrom = f; } upN += g; upAge = 0; upSeq++; };
  EN.free = () => !!((G.Lobby && G.Lobby.active && G.Lobby.range().nocd) || (G.game.dev && G.game.dev.noCd));
  EN.pay = function (v) { if (EN.free()) return true; if (EN.scrap() < v) return false; EN.add(-v); return true; };
  // (大型荷台: 100 with it as it is taken)
  EN.taken = (id) => { if (id === 'en_rack' && EN.is()) EN.add(100); };
  EN.gainK = () => 1; // (engrobot.js)
  EN.killGain = () => (P().has('en_salvage') ? 14 : EN.KILL);
  EN.onKill = function (e, info) {
    EN.gain((e.elite || e.boss || e.huCC ? EN.BIG : EN.killGain()) * EN.gainK());
    if (info && info.engG && !info.engX && skm().x_chain && !e.boss && !e.rival) burst(e.centerPos().clone(), 3, e.maxHp * 0.15, true);
  };
  EN.now = () => ({ 'スクラップの最大': String(EN.max()), '撃破': '+' + EN.killGain() });

  // ---- the numbers (sk: its level; none: as at the first) ----
  const kLv = (sk) => (sk ? Math.max(0, Math.round((A.effK(sk) - 1) * 10)) : 0), dmgK = () => 1 + (skm().dmg || 0);
  const bout = () => !!(G.game.bout);
  EN.price = (id) => { const L = kLv(slotOf()); return Math.max(1, Math.round((EN.BY[id] || EN.cur()).cost * Math.max(0.5, 1 - 0.02 * L) * (P().has('en_thrift') ? 0.75 : 1))); };
  EN.cost = (id) => (EN.free() ? 0 : EN.price(id));
  EN.upCost = (m) => (m.up >= 2 ? 0 : EN.free() ? 0 : Math.round(EN.UPC[m.up] * (P().has('en_thrift') ? 0.75 : 1)));
  EN.cur = () => EN.BY[S().mach] || EN.KINDS[0];
  EN.choose = (id) => { if (EN.BY[id]) S().mach = id; };
  EN.share = (sk, up) => (EN.GUN.share + 0.025 * kLv(sk) + 0.1 * (up || 0)) * (has('engineer_1a') ? 0.75 : 1) * (has('engineer_1b') ? 1.4 : 1) * dmgK();
  EN.fenceDps = (sk, up) => { sk = sk === undefined ? slotOf() : sk; return 60 * (G.Nums ? G.Nums.skill(kLv(sk)) : Math.pow(1.15, kLv(sk))) * (1 + 0.25 * (up || 0)) * (skm().x_volt ? 1.5 : 1) * dmgK(); };
  EN.hpOf = (k, sk, up) => EN.BY[k].hp * (1 + 0.1 * kLv(sk)) * (k === 'wall' ? 1 + 0.5 * (up || 0) : 1) * (skm().x_plate ? 1.5 : 1) * (k === 'gun' && has('engineer_1b') ? 2 : 1);
  EN.supply = (sk, up) => { const k = 1 + 0.1 * kLv(sk); return { r: skm().x_over ? 10 : 6, rel: 0.2 * k + 0.05 * (up || 0), cd: 0.15 * k + 0.05 * (up || 0) }; };
  EN.pullIv = (up) => Math.max(1, (skm().x_mag ? 3 : EN.PULL.iv) - (up || 0));
  EN.jumpH = (up) => EN.JUMP.h * (1 + 0.25 * (up || 0));
  EN.guns = () => (bout() ? 1 : has('engineer_1a') ? 2 : 1);
  EN.slots = () => 3 + (skm().x_slot ? 2 : 0);
  // what the others' pages need of one, worked out by its owner
  function numbers(m) {
    const sk = slotOf(), n = { up: m.up };
    if (m.k === 'supply') { const q = EN.supply(sk, m.up); n.r = q.r; n.rel = r3(q.rel); n.cd = r3(q.cd); }
    if (m.k === 'jump') { n.h = EN.jumpH(m.up); n.run = skm().x_run ? 1 : 0; }
    if (m.k === 'jump' && m.f === 'supply') { const q = EN.supply(sk, m.up); n.rel = r3(q.rel); n.cd = r3(q.cd); }
    if (pulls(m)) n.iv = EN.pullIv(m.up);
    if (m.k === 'gun') { n.walk = has('engineer_2a') ? 1 : 0; n.big = has('engineer_1b') ? 1 : 0; }
    m.n = n;
    const top = Math.round(EN.hpOf(m.k, sk, m.up) + (m.f ? EN.hpOf(m.f, sk, m.up) : 0));
    if (top !== m.max) { m.hp = m.max > 0 ? m.hp / m.max * top : top; m.max = top; }
  }
  const r2 = (v) => Math.round(v * 100) / 100, r3 = (v) => Math.round(v * 1000) / 1000, pc = (v) => Math.round(v * 1000) / 10 + '%', md = (v) => Math.round(v * 10) / 10 + 'm';
  EN.desc = function (id) {
    const sk = slotOf(), up = skm().x_ready ? 1 : 0, hp = Math.round(EN.hpOf(id, sk, up));
    const t = id === 'gun' ? `今持っている銃を写して${EN.GUN.r}m以内の敵を撃つ。ダメージは元の銃の${pc(EN.share(sk, up))}。`
      : id === 'fence' ? `長さ${fenceLen()}mの柵。触れた敵と柵を殴った敵に毎秒${Math.round(EN.fenceDps(sk, up))}の雷属性ダメージ。`
        : id === 'supply' ? ((q) => `周囲${q.r}mの味方のリロード速度+${pc(q.rel)}・クールタイムの進み+${pc(q.cd)}。`)(EN.supply(sk, up))
          : id === 'jump' ? `乗ると${md(EN.jumpH(up))}跳ぶ。スライディングで乗ると滑った方向へ飛ぶ。しゃがんでいる間は跳ばない。踏んだ敵は吹き飛ぶ。ボスと強敵には無効。`
            : id === 'wall' ? `幅${EN.BY.wall.len}m。敵の弾と歩く敵を止める。自分と味方の弾は通る。` : `${EN.pullIv(up)}秒ごとに周囲${EN.PULL.r}mの敵を中心へ引き寄せる。ボスと強敵には無効。`;
    return `${t}HP${hp}。`;
  };
  const fenceLen = () => (skm().x_long ? 14 : EN.BY.fence.len);

  // ---- where one stands ----
  const side = (m) => ({ x: Math.cos(m.yaw), z: -Math.sin(m.yaw) }), front = (m) => ({ x: -Math.sin(m.yaw), z: -Math.cos(m.yaw) });
  const band = (m) => m.k === 'fence' || m.k === 'wall';
  // (x, z) told as how far along the band and how far across it (forward: +)
  const local = (m, p) => { const s = side(m), f = front(m), dx = p.x - m.pos.x, dz = p.z - m.pos.z; return { a: dx * s.x + dz * s.z, c: dx * f.x + dz * f.z }; };
  const distTo = (m, p) => { if (!band(m)) return Math.hypot(p.x - m.pos.x, p.z - m.pos.z); const q = local(m, p); return Math.hypot(Math.max(0, Math.abs(q.a) - m.len / 2), q.c); };
  EN.near = (pos, r, own) => list.filter((m) => (!own || m.own) && !m.foe && distTo(m, pos) <= r && Math.abs(m.pos.y - pos.y) < 3.5);
  // the nearest point of it to p, on its foot
  const nearPt = (m, p, out) => { out = out || V(); if (!band(m)) return out.copy(m.pos); const q = local(m, p), s = side(m), a = U.clamp(q.a, -m.len / 2, m.len / 2); return out.set(m.pos.x + s.x * a, m.pos.y, m.pos.z + s.z * a); };

  // ---- ground that moves (the foundry's carriages and lifts, its belts; the pillars that sink: field_foundry.js, field_pillars.js) ----
  // the plate under c, if there is one
  const plateAt = (c) => { for (const q of G.world.movers || []) { const o = q.col; if (c.x > o.x0 && c.x < o.x1 && c.z > o.z0 && c.z < o.z1 && Math.abs(o.y1 - c.y) < 0.3) return o; } return null; };
  const isPlate = (c) => (G.world.movers || []).some((q) => q.col === c);
  // (a plate at its stop lies in the bay's own floor: there is ground there when it goes)
  const stillAt = (c) => !plateAt(c) || G.world.query(c.x - 0.02, c.y - 0.3, c.z - 0.02, c.x + 0.02, c.y + 0.1, c.z + 0.02).some((q) => !isPlate(q) && Math.abs(q.y1 - c.y) < 0.3);
  const beltAt = (c, r) => (G.world.belts || []).some((b) => c.x > b.x0 - r && c.x < b.x1 + r && c.z > b.z0 - r && c.z < b.z1 + r && Math.abs(c.y - b.y) < 0.5);
  // where its weight is: its middle and its ends
  const feet = (m, r) => { if (band(m)) { const s = side(m), a = m.len / 2 - 0.05; return [m.pos, V(m.pos.x + s.x * a, m.pos.y, m.pos.z + s.z * a), V(m.pos.x - s.x * a, m.pos.y, m.pos.z - s.z * a)]; } return [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]].map(([x, z]) => V(m.pos.x + x, m.pos.y, m.pos.z + z)); };
  // all of it on one plate: that plate; on ground that stays: null; partly on a plate that will leave it over nothing: false
  function footing(m, r) {
    if (G.world.srCaps && feet(m, r).some((q) => G.world.query(q.x - 0.02, q.y - 0.3, q.z - 0.02, q.x + 0.02, q.y + 0.1, q.z + 0.02).some((c) => c.srCap))) return false;   // (a cap throws up what comes on it, field_shroom.js)
    if (!(G.world.movers || []).length) return null;
    const L = feet(m, r), c = plateAt(m.pos); if (c && c.blink) return false; if (c && L.every((q) => plateAt(q) === c)) return c;   // (a plate that goes out and comes back, field_glitch.js: never)
    return L.every(stillAt) ? null : false;
  }

  // ---- setting one down ----
  // how far from c the band goes that way before a wall, a step, a belt or the edge of a plate stops it
  function runs(c, dx, dz, max) {
    const w = G.world, h = w.raycast(V(c.x, c.y + 0.7, c.z), V(dx, 0, dz), max, { bars: true }), far = h ? Math.max(0, h.t - 0.05) : max;
    let y = c.y, d = 0; const pl = plateAt(c), q = V(), on = pl && !stillAt(c);
    for (let t = 0.4; t <= far + 1e-6; t += 0.4) { const f = w.floorBelow(c.x + dx * t, y + 0.7, c.z + dz * t); if (!(f > -50) || Math.abs(f - y) > 0.5) break; q.set(c.x + dx * t, f, c.z + dz * t); if (beltAt(q, 0.1) || (on ? plateAt(q) !== pl : !stillAt(q))) return d; y = f; d = t; }
    return Math.min(far, d + (d + 0.4 > far ? 0.4 : 0));
  }
  // may a thing of this foot stand at c?
  function room(k, c) {
    const w = G.world, r = k.r;
    if (!w.boxFree(c.x - r, c.y + 0.15, c.z - r, c.x + r, c.y + k.h, c.z + r)) return false;
    for (const [x, z] of [[r, 0], [-r, 0], [0, r], [0, -r]]) { const f = w.floorBelow(c.x + x, c.y + 0.6, c.z + z); if (!(f > -50) || Math.abs(f - c.y) > 0.4) return false; }
    return true;
  }
  // the band laid along yaw about c (moved along itself off the walls): { at, len, ok }
  function lay(id, c, yaw) {
    const w = G.world, k = EN.BY[id], s = side({ yaw }), max = id === 'fence' ? fenceLen() : k.len, l = runs(c, -s.x, -s.z, max), r = runs(c, s.x, s.z, max), at = c.clone();
    let L = Math.min(max / 2, l), R = Math.min(max / 2, r); L = Math.min(l, max - R); R = Math.min(r, max - L);
    at.x += s.x * (R - L) / 2; at.z += s.z * (R - L) / 2; const f = w.floorBelow(at.x, c.y + 1.2, at.z); if (f > -50) at.y = f;
    const len = r2(L + R), ok = len >= k.min && w.boxFree(at.x - 0.15, at.y + 0.2, at.z - 0.15, at.x + 0.15, at.y + k.h, at.z + 0.15);
    return { at, len: Math.max(len, k.min), ok };
  }
  // the way out of the area: kept clear, by a band too
  const atExit = (m, r) => (G.world.exits || []).some((q) => distTo(m, V(q.x, 0, q.z)) < r || (q.gx0 !== undefined && distTo(m, V(q.gx0 + 0.8, 0, q.z)) < r) || (q.gx1 !== undefined && distTo(m, V(q.gx1 - 0.8, 0, q.z)) < r));
  // whether the eye rests on m: the look goes through its body, within reach (the spot it meets the ground at lies behind it)
  const looked = (m) => {
    const ey = G.camera.position, f = P().forward(), l = Math.hypot(f.x, f.z); if (l < 0.05) return false;
    const q = nearPt(m, ey), dx = q.x - ey.x, dz = q.z - ey.z, d = (dx * f.x + dz * f.z) / l, y = ey.y + (f.y / l) * d;
    return d > 0 && d < EN.REACH && Math.abs(dx * f.z - dz * f.x) / l < (band(m) ? 0.45 : EN.BY[m.k].r + 0.15) && y > m.pos.y - 0.1 && y < m.pos.y + tall(m) + 0.1;
  };
  // (rot: how far it is turned from the way you face, in radians) { ok, at, yaw, len, fuse: the machine it would become one with }
  EN.spot = function (id, rot, aim) {
    const p = P(), w = G.world, k = EN.BY[id], a = aim || G.SkillCast.aimAt(EN.REACH), c = a.p.clone(), yaw = p.yaw + (rot || 0);
    const o = { id, ok: !!a.ok && c.distanceTo(p.pos) < EN.REACH + 2.5, at: c, yaw, y0: yaw, len: 0, fuse: null };
    if (has('engineer_2b')) for (const m of list) if (m.own && !m.f && m.k !== id && EN.pairOf(id, m.k) && (distTo(m, c) < 1.1 && Math.abs(m.pos.y - c.y) < 1.5 || !aim && looked(m))) {
      o.fuse = m; o.at = m.pos.clone(); o.ok = true; o.yaw = m.yaw; o.len = m.len;
      // (what comes of it may be wider than what stands there: a wall is laid out anew, the rest must have its room)
      const to = EN.pairOf(id, m.k)[0]; if (to === m.k) return o;
      if (EN.BY[to].len) { const q = lay(to, m.pos, yaw); o.at = q.at; o.len = q.len; o.yaw = yaw; o.ok = q.ok; } else if (!room(EN.BY[to], m.pos)) o.ok = false;
      const n = { k: to, pos: o.at, yaw: o.yaw, len: o.len }; if (o.ok && (atExit(n, 2) || footing(n, EN.BY[to].r) === false)) o.ok = false;
      return o;
    }
    if (!w.los(p.chestPos(), V(c.x, c.y + 0.5, c.z))) o.ok = false;
    if (k.len) {
      const q = lay(id, c, yaw); c.copy(q.at); o.len = q.len; if (!q.ok) o.ok = false;
    } else if (o.ok && !room(k, c)) o.ok = false;
    const same = list.filter((m) => m.own && (m.k === 'gun') === (id === 'gun')), out = same.slice(0, Math.max(0, same.length + 1 - (id === 'gun' ? EN.guns() : EN.slots()))); o.out = out;
    if (o.ok) for (const m of list) if (!m.foe && !out.includes(m) && Math.abs(m.pos.y - c.y) < 1.5 && !(k.len && band(m)) && (k.len ? distTo({ k: id, pos: c, yaw, len: o.len }, m.pos) : distTo(m, c)) < k.r + EN.BY[m.k].r) o.ok = false;
    if (o.ok && (w.interactables || []).some((q) => q.pos && !q.used && Math.abs(q.pos.y - c.y) < 2.5 && Math.hypot(q.pos.x - c.x, q.pos.z - c.z) < (k.len ? 0.7 : 1.2))) o.ok = false;
    const n = { k: id, pos: c, yaw, len: o.len }; if (o.ok && (atExit(n, 2) || beltAt(c, k.len ? 0.1 : k.r) || footing(n, k.r) === false)) o.ok = false;
    return o;
  };
  // the gun it copies: the one in hand, or the first there is with a blade out
  const gunNow = () => { const p = P(); return (!p.meleeMode && p.weapon) || p.weapons[p.wIdx] || p.weapons[0] || null; };
  const plainGun = (w) => ({ id: w.id, rar: G.armRar ? G.armRar(w) : undefined, a: Object.assign({}, w.atts), el: w.el || undefined });
  const KEEP_T = { explosiveRounds: 1, chainHit: 1, homing: 1, knockback: 1, shock: 1, silent: 1, wildfire: 1 };
  // (its trait goes with it where it is the gun's way of firing; what lives in the hands of the one who holds it does not)
  function copyGun(g) {
    if (!g || !G.WEAPON_BY_ID[g.id]) return null;
    const w = G.weapons.make(g.id, g.rar); w.atts = Object.fromEntries(Object.entries(g.a || {}).filter(([, a]) => G.ATT_BY_ID[a])); if (g.el) w.el = g.el; w.ver++;
    const own = Object.create(w); own.def = KEEP_T[w.def.trait] ? w.def : Object.assign({}, w.def, { trait: null, tp: {}, mythic: false, pull: 0 }); own.real = w;
    return own;
  }
  let seq = 0;
  EN.make = function (d) {
    const m = { id: d.id !== undefined ? d.id : ++seq, k: d.k, f: d.f || null, pos: V(d.p[0], d.p[1], d.p[2]), yaw: +d.y || 0, len: +d.l || 0, up: U.clamp(d.up | 0, 0, 2), spent: Math.max(0, +d.c || 0), hp: 0, max: 0, own: d.own !== false, foe: !!d.foe, who: d.who, gun: d.g || null, area: G.game.area, world: G.world, cs: P()._cs, n: d.n || {}, t: 0, born: now() };
    seq = Math.max(seq, typeof m.id === 'number' && m.own ? m.id : 0);
    if (m.own) { numbers(m); m.hp = d.h > 0 ? Math.min(m.max, d.h) : m.max; } else { m.max = Math.max(1, +d.m || 1); m.hp = U.clamp(+d.h || m.max, 1, m.max); }
    if (m.k === 'gun') { m.w = copyGun(m.gun); if (!m.w) return null; m.ay = m.yaw; m.ap = 0; const s = gunStats(m); m.mag = s.mag; m.cool = 0.4; m.q = []; }
    if (pulls(m)) m.t = 1.2; lift(m);
    list.push(m); if (FX().build) FX().build(m);
    return m;
  };
  const drop = function (m, how) { const i = list.indexOf(m); if (i < 0) return; list.splice(i, 1); m.gone = how; if (FX().drop) FX().drop(m, how); if (m.own && EN.tell) EN.tell('del', m, how); };
  EN.drop = drop;
  const backOf = (m) => Math.round(m.spent * (P().has('en_strip') ? 0.8 : EN.BACK));
  EN.backOf = backOf;
  EN.recover = function (m, quiet) { if (!m.own) return 0; const v = backOf(m); drop(m, quiet ? 'gone' : 'take'); if (v > 0) EN.gain(v); if (!quiet) snd('take', m.pos); return v; };
  // d: { k, p, y, l, c what it cost, fuse: the machine's id }
  function land(d) {
    const up = skm().x_ready ? 1 : 0;
    const o = d.fuse ? list.find((m) => m.own && m.id === d.fuse && !m.f) : null;
    if (d.fuse && !o) { EN.add(d.c); return null; } // (it was broken as the hand came down)
    if (o) {
      const q = EN.pairOf(d.k, o.k), g = d.k === 'gun' ? d.g : o.gun, up2 = Math.max(o.up, up), h = o.hp / o.max;
      drop(o, 'fuse');
      const m = EN.make({ k: q[0], f: q[1], p: q[0] === 'wall' && o.k !== 'wall' && d.p ? d.p : arr(o.pos), y: d.k === q[0] ? d.y0 : o.yaw, l: q[0] === 'wall' ? (o.k === 'wall' ? o.len : d.l || EN.BY.wall.len) : 0, up: up2, c: o.spent + d.c, g });
      if (m) { m.hp = m.max * (h + 1) / 2; if (FX().fuse) FX().fuse(m); snd('fuse', m.pos); if (EN.tell) EN.tell('add', m); }
      return m;
    }
    // (one more than may stand: the oldest of its sort is taken up)
    const same = list.filter((m) => m.own && (m.k === 'gun') === (d.k === 'gun')), over = same.length + 1 - (d.k === 'gun' ? EN.guns() : EN.slots());
    for (let i = 0; i < over; i++) EN.recover(same[i]);
    const m = EN.make({ k: d.k, p: d.p, y: d.y, l: d.l, up, c: d.c, g: d.g }); if (!m) { EN.add(d.c); return null; }
    if (FX().land) FX().land(m); snd('land', m.pos); if (EN.tell) EN.tell('add', m);
    return m;
  }
  EN.land = land;
  const arr = (v) => [r2(v.x), r2(v.y), r2(v.z)];
  EN.upgrade = function (m, free) {
    if (!m || !m.own || m.up >= 2) return false;
    const c = free ? 0 : EN.upCost(m); if (!free && !EN.pay(c)) { G.sfx.ui('deny'); note(true); return false; }
    m.up++; m.spent += c; const h = m.max; numbers(m); if (m.max === h) m.hp = Math.min(m.max, m.hp + m.max * 0.25);
    if (FX().upgrade) FX().upgrade(m); snd('up', m.pos); if (EN.tell) EN.tell('up', m);
    return true;
  };
  EN.upgradeNear = (pos, r) => { let n = 0; for (const m of EN.near(pos, r, true)) if (EN.upgrade(m, true)) n++; return n; };

  // ---- its health ----
  EN.hurt = function (m, v, sure) {
    if (!m || m.gone || !(v > 0) || G.game.state === 'lobby') return;
    if (FX().hurt) FX().hurt(m, v);
    if (!m.own) { if (EN.tellHurt && (m.foe || sure || EN.host())) EN.tellHurt(m, v); return; }
    m.hp -= v; m.hurtT = now(); if (m.hp > 0) return;
    G.ui.toastSmall(`${EN.BY[m.k].icon} ${EN.nameOf(m)}が壊れた`);
    const p = m.pos.clone(); drop(m, 'break'); snd('break', p);
    if (skm().x_blow) burst(p.setY(p.y + 0.6), 4, EN.fenceDps(slotOf(), m.up) * 3, false);
  };
  EN.mend = function (m, k) { if (m.gone || m.hp >= m.max - 0.5) return false; if (m.own) m.hp = Math.min(m.max, m.hp + m.max * k); else { if (!EN.tellMend || m.foe) return false; EN.tellMend(m, k); } return true; };
  EN.nameOf = (m) => EN.BY[m.k].name + (m.f ? '＋' + EN.BY[m.f].name : '');
  // 大型レンチ (wrench.js): what is in front of it is put right. Returns how many
  EN.wrench = function (o, f, reach, heavy) {
    let n = 0; const q = V();
    for (const m of list) {
      if (m.foe || Math.abs(m.pos.y - o.y) > 3) continue;
      nearPt(m, o, q); const dx = q.x - o.x, dz = q.z - o.z, d = Math.hypot(dx, dz), l = Math.hypot(f.x, f.z) || 1; if (d > reach + EN.BY[m.k].r) continue;
      if (d > 0.9 && (dx * f.x + dz * f.z) / (d * l) < 0.45) continue;
      if (!EN.mend(m, heavy ? 0.25 : 0.1)) continue;
      n++; q.y = m.pos.y + EN.BY[m.k].h * 0.55; if (FX().mend) FX().mend(m, q); snd('mend', q);
    }
    return n;
  };
  // (a blast of a machine's: volts of its own, no part of anything the one who built it does with a blast)
  function burst(p, r, v, chain) {
    if (FX().burst) FX().burst(p, r, chain); if (EN.tell) EN.tell('boom', null, [p, r, chain]);
    C.explode(p, r, v, { src: 'skill', sk: SK, el: chain ? undefined : 'volt', proc: true, flat: true, noMarker: true, los: true, noFx: !!FX().burst, knock: 5, engX: 1, engG: chain ? 1 : 0 });
  }

  // ---- a machine's own blows (what goes out while one fires is told apart by this: no boon of the hand's goes with it) ----
  let firing = null;
  const asGun = (m, fn) => { const f0 = firing; firing = m; try { return fn(); } finally { firing = f0; } };
  const gunInfo = (info, m) => { const o = Object.assign({}, info, { src: info.src === 'bullet' ? 'ally' : info.src, proc: true, noMarker: true, sk: SK, noSkOn: true, engG: 1, engM: m.id }); delete o.weapon; delete o.launcher; delete o.grenade; delete o.shot; delete o.burn0; if (m.f === 'fence') { o.el = 'volt'; o.icd = 1; o.icdKey = 'eng'; } return o; };
  const de0 = C.damageEnemy;
  C.damageEnemy = function (e, amount, info) {
    const m = firing || (info && info.engShot);
    if (m) {
      const st = P().stats, k = (1 + st.dmg + st.skillDmg) / Math.max(0.1, 1 + st.dmg);
      return de0.call(C, e, amount * k * (e && e.rival ? 0.5 : 1) * (EN.focusOn(e) ? 1.2 : 1), gunInfo(info || {}, m));
    }
    if (info && info.sk === SK && e && e.rival) amount *= 0.5;
    if (info && (info.src === 'bullet' || info.shot || info.src === undefined) && !info.proc && !info.remote && EN.is()) { EN._foc = e; EN._focT = now(); }
    return de0.call(C, e, amount, info);
  };
  // 同時射撃: the foe you shot last, for 3 s
  EN.focus = () => { const e = EN._foc; return e && e.alive && now() - EN._focT < 3 && now() >= EN._focT && skm().x_focus ? e : null; };
  EN.focusOn = (e) => !!e && e === EN.focus();
  const sp0 = C.spawnProjectile;
  C.spawnProjectile = function (o) {
    const m = firing;
    if (m && o && o.owner === 'player') { o = Object.assign({}, o, { info: Object.assign({}, o.info, { engShot: m }) }); delete o.info.launcher; for (const k of ['onHitEnemy', 'onHitWorld', 'onDetonate', 'preHitEnemy']) if (typeof o[k] === 'function') { const f = o[k]; o[k] = function () { const a = arguments, t = this; return asGun(m, () => f.apply(t, a)); }; } }
    return sp0.call(C, o);
  };
  const dd0 = C.damageDestructible;
  C.damageDestructible = function (d) { const on = d && d.alive, r = dd0.apply(C, arguments); if (on && !d.alive && EN.is() && !G.game._warming) EN.gain(EN.CRATE); return r; };

  // ---- 銃座 ----
  const gunStats = (m) => G.weapons.stats(m.w.real);
  const eye = (m, out) => (out || V()).set(m.pos.x, m.pos.y + 1.2 + high(m), m.pos.z);
  EN.eye = eye;
  function pick(m) {
    const o = eye(m), w = G.world, r = EN.rangeOf(m), f = EN.focus(), can = (e) => e.alive && !e.ally && !e.untargetable && !e.unseen && !e.burrowed && e.centerPos().distanceTo(o) - (e.radius || 0) <= r && !(G.Shrine && G.Shrine.cut(o, e.pos)) && w.los(o, e.centerPos());
    if (f && can(f)) return f;
    if (m.tg && can(m.tg) && m.tg.centerPos().distanceTo(o) < r * 0.6) return m.tg;
    const not = new Set(); for (let i = 0; i < 6; i++) { const e = E.nearest(o, r + 1, not); if (!e) return null; if (can(e)) return e; not.add(e); }
    return null;
  }
  // 頭部照準: where its head is, if that can be seen from o and the gun's shots know a head from a body (null: aimed at as ever)
  const headOf = (e, o, s) => { if (!skm().x_head || s.flame || (s.proj && s.proj.explode) || e.shield > 0) return null; const h = (e.hitW || []).find((x) => x.part === 'head'); return h && h.w && G.world.los(o, h.w) ? h.w : null; };
  const PLAIN = { echoShot: 0, critChain: 0, forceCrit: false, ck: null, soulAmmo: 0, onHit: null, focusShot: 0, sk: null, hush: 0, hitBlast: null, beam: 0, headRush: 0, guided: true, ricochet: 0, underGL: 0, killMag: 0, glRound: null, goldShot: false };
  function shoot(m, s, dir) {
    const W = G.weapons, o = eye(m), mz = FX().muzzle ? FX().muzzle(m) : o.clone().addScaledVector(dir, 0.7), n = s.pellets || 1;
    const q = Object.assign({}, s, PLAIN, { dmg: s.dmg * EN.share(slotOf(), m.up), pierce: (s.pierce || 0) + (skm().x_pierce ? 1 : 0), tok: {} });
    const deg = n > 1 ? s.spread : Math.min(1.6, (s.adsSpread || 0) + 0.35);
    asGun(m, () => {
      if (s.flame) return flame(m, q, o, mz, dir);
      for (let i = 0; i < n; i++) { const d = W.coneDir(dir, THREE.MathUtils.degToRad(deg), n > 1 && s.duck); if (s.proj) W.fireProjectile(m.w, q, mz, o, d); else W.traceShot(m.w, q, o, d, mz, n); }
    });
    m.kick = 1; m.shots = (m.shots || 0) + 1;
    if (FX().shot) FX().shot(m, s, mz, dir);
    if (EN.tell && m.shots % 2) EN.tell('shot', m, dir);
  }
  function flame(m, s, o, mz, f) {
    const wh = G.world.raycast(o, f, s.range), reach = wh ? wh.t : s.range;
    for (const e of E.inRadius(o, reach + 1.5)) {
      const to = e.centerPos().sub(o), d = to.length(); to.divideScalar(d || 1);
      if (e.ally || to.dot(f) < 0.88 - (1 - d / reach) * 0.15 || !C.openTo(o, e)) continue;
      C.damageEnemy(e, s.dmg, { src: 'bullet', weapon: m.w, burn: s.burn || 0.25, el: G.Elem.wEl(m.w), iceSlow: s.iceSlow, shieldMul: (s.shieldMul || 1) * 1.2 });
    }
  }
  function gunTick(m, dt) {
    if (m.n.walk || m.hop) walk(m, dt);
    if (!m.own) return;
    const s = gunStats(m), top = (EN.magOf = (x) => Math.max(1, Math.round(x.mag * (skm().x_drum ? 2 : 1))))(s), endless = m.f === 'supply' || s.heat || s.noReload, rate = skm().x_rate ? 1.3 : 1;
    m.top = top;
    m.look = (m.look || 0) - dt; if (m.look <= 0 || (m.tg && !m.tg.alive)) { m.look = 0.2; m.tg = pick(m); }
    if (m.rel > 0) { m.rel -= dt; if (m.rel <= 0) { m.mag = top; snd('loaded', m.pos); } }
    m.cool = Math.max(-0.05, m.cool - dt);
    const e = m.tg; let on = false; const dir = V();
    if (e) {
      const o = eye(m), sp = s.proj ? G.weapons.projSpeed(m.w, s) : 0, at = s.proj ? C.aimAt(e, o, sp).clone() : e.centerPos().clone();
      { const h = headOf(e, o, s); if (h) at.add(V(h.x, h.y, h.z).sub(e.centerPos())); }
      if (s.proj && s.proj.grav) { const t = at.distanceTo(o) / Math.max(1, sp); at.y += 0.5 * s.proj.grav * G.gravK() * t * t; }
      dir.copy(at).sub(o).normalize();
      const y = Math.atan2(-dir.x, -dir.z), p = Math.asin(U.clamp(dir.y, -1, 1)), k = Math.min(1, dt * EN.GUN.turn), dy = U.wrapAngle(y - m.ay); m.ay += dy * k; m.ap += (p - m.ap) * k;
      on = Math.abs(dy) < 0.09 && Math.abs(p - m.ap) < 0.12;
    } else m.ap += (0 - m.ap) * Math.min(1, dt * 2);
    if (s.spinup) m.spin = U.clamp((m.spin || 0) + (e && !(m.rel > 0) ? dt : -dt * 0.8), 0, s.spinup);
    if (!e && m.mag < top * 0.5 && !(m.rel > 0) && !endless && now() - (m.lastT || 0) > 1.5) reload(m, s);
    if (m.rel > 0 || (s.spinup && (m.spin || 0) < s.spinup)) { m.bq = 0; m.chg = 0; return; }
    if (m.mag <= 0 && !endless) { reload(m, s); return; }
    if (s.charge) { m.chg = e && on ? (m.chg || 0) + dt : 0; if (m.chg < s.charge) return; }
    if (!e || (!on && !(m.bq > 0))) return;
    const iv = 60 / s.rpm / rate; let guard = 0;
    while (m.cool <= 0 && guard++ < 4) {
      if (s.burst && !(m.bq > 0)) m.bq = s.burst;
      const aim = V(-Math.sin(m.ay) * Math.cos(m.ap), Math.sin(m.ap), -Math.cos(m.ay) * Math.cos(m.ap));
      m.cool += iv; m.chg = 0; m.lastT = now(); if (!endless) m.mag--;
      shoot(m, s, on ? dir : aim);
      if (s.burst && --m.bq <= 0) m.cool += s.burstDelay / rate;
      if (m.gone || (m.mag <= 0 && !endless) || (!s.burst && !e.alive)) break;
    }
  }
  function reload(m, s) { m.rel = m.rel0 = Math.max(0.4, (s.reload || 2) / (skm().x_rate ? 1.3 : 1)); snd('reload', m.pos); if (FX().reload) FX().reload(m); if (EN.tell) EN.tell('rel', m, m.rel); }
  // 自走式: it goes where you went. The way you walked is laid down step by step and it follows, so that it goes only where one can: over a
  // gap or a drop you took it springs from the one side to the other
  function crumb(m) {
    const p = P(), q = m.q; if (!m.own || p.dead || !(p.grounded || p.swimming)) return;
    const l = q.length ? q[q.length - 1] : m.last || m.pos; if (l.distanceTo(p.pos) < 0.6) return;
    const c = p.pos.clone(), o = plateAt(c); if (o) { c.x = U.clamp(c.x, o.x0 + 0.55, o.x1 - 0.55); c.z = U.clamp(c.z, o.z0 + 0.55, o.z1 - 0.55); c.on = o; c.ox = o.x0; c.oy = o.y1; c.oz = o.z0; } // (a step on a plate goes where the plate goes)
    q.push(c); if (q.length > 160) q.shift();
  }
  const shift = (c) => { const o = c.on; if (!o) return; c.x += o.x0 - c.ox; c.y += o.y1 - c.oy; c.z += o.z0 - c.oz; c.ox = o.x0; c.oy = o.y1; c.oz = o.z0; };
  // a doorway at c: narrow there and open a step or two on
  function door(c) {
    const w = G.world, y = c.y + 0.9, D = V(), O = V(), ray = (x, z, dx, dz, t) => { const h = w.raycast(O.set(x, y, z), D.set(dx, 0, dz), t); return h ? h.t : t; };
    for (const [ax, az] of [[1, 0], [0, 1]]) {
      const f = ray(c.x, c.z, ax, az, 2.2), b = ray(c.x, c.z, -ax, -az, 2.2); let tight = 9, wide = 0;
      for (const t of [-2, -1, 0, 1, 2]) { if (t > 0 ? f < t + 0.1 : b < 0.1 - t) continue; const x = c.x + ax * t, z = c.z + az * t, g = ray(x, z, az, ax, 2) + ray(x, z, -az, -ax, 2); if (Math.abs(t) < 2) tight = Math.min(tight, g); wide = Math.max(wide, g); }
      if (tight < 2.6 && wide > tight + 1) return true;
    }
    return false;
  }
  // may it stand there? Not in the way out, in a doorway, on a belt, nor before what you would use
  function fit(c) {
    const pl = plateAt(c); if (pl && pl.blink) return false; if (c.on) return true;   // (never to wait on one that goes out)
    const w = G.world;
    if ((w.exits || []).some((q) => Math.abs(c.x - q.x) < (q.gx1 > q.gx0 ? (q.gx1 - q.gx0) / 2 : 2) + 0.5 && Math.abs(c.z - q.z) < 4) || beltAt(c, 0.6)) return false;
    if ((w.interactables || []).some((q) => q.pos && !q.used && Math.abs(q.pos.y - c.y) < 2.5 && Math.hypot(q.pos.x - c.x, q.pos.z - c.z) < 1.4)) return false;
    if (c.dw === undefined) c.dw = door(c); return !c.dw;
  }
  EN.fit = (p) => fit(p.clone());
  // the step of your way it goes to: as near behind you as it should be, or a little nearer or further off where it cannot stand there
  function goal(m, stop) {
    const q = m.q, far = q.length; let rest = 0, near = null, any = null;
    for (let i = far - 1; i >= 0; i--) {
      if (i < far - 1) rest += q[i].distanceTo(q[i + 1]);
      if (rest < 1.2) continue;
      if (rest < stop - 0.3) { if (fit(q[i])) near = q[i]; continue; }
      if (!any) any = q[i];
      if (near && rest > stop + 3) break;
      if (fit(q[i])) return q[i];
    }
    if (near) return near; rest += m.pos.distanceTo(q[0]); const end = q[far - 1];
    return rest > stop + 3 && fit(end) ? end : rest > 12 ? any || end : null;
  }
  function walk(m, dt) {
    const p = P(), w = G.world;
    if (m.hop) {
      const h = m.hop; if (h.c) { shift(h.c); h.b.copy(h.c); } h.t += dt; const k = Math.min(1, h.t / h.T); m.pos.lerpVectors(h.a, h.b, k); m.pos.y += Math.sin(Math.PI * k) * h.h; m.step = (m.step || 0) + dt * 2;
      if (k >= 1) { m.pos.copy(h.b); m.hop = null; m.base = null; if (h.c) { const o = m.base = h.c.on; m.bx = o.x0; m.by = o.y1; m.bz = o.z0; } if (h.end) { m.moving = false; m.goal = null; } if (FX().stepDown) FX().stepDown(m); } return;
    }
    if (!m.own) return;
    for (const c of m.q) shift(c); while (m.q.length && m.q[0].on && m.q[0].on.alive === false) m.q.shift();
    crumb(m); m.go = false;
    if (m.q.length > 150 || Math.hypot(m.pos.x - p.pos.x, m.pos.z - p.pos.z) > 45) { catchUp(m); return; }
    const first = list.find((x) => x.own && x.k === 'gun') === m, stop = first ? 3 : 4.6; let left = 0, a = m.pos; for (const c of m.q) { left += a.distanceTo(c); a = c; }
    if (!m.q.length) { m.moving = false; return; }
    if (!m.moving) { if (left < stop + 1.2 || !(m.goal = goal(m, stop))) return; m.goT = 0.3; } else if ((m.goT -= dt) <= 0 || !m.q.includes(m.goal)) { m.goT = 0.3; m.goal = goal(m, stop) || m.goal; if (!m.q.includes(m.goal)) { m.moving = false; return; } }
    let sp = (left > 9 ? 9 : left > 5 ? 6.5 : 4.5) * dt; m.moving = true;
    while (sp > 0 && m.q.length) {
      const c = m.q[0], dx = c.x - m.pos.x, dz = c.z - m.pos.z, d = Math.hypot(dx, dz), dy = c.y - m.pos.y;
      // (the plate gone from between: sprung over as any gap is)
      const s0 = Math.min(sp, d), gap = d > 1e-4 && !(w.floorBelow(m.pos.x + dx / d * s0, m.pos.y + 0.7, m.pos.z + dz / d * s0) > m.pos.y - 0.9);
      if (d > 1.7 || Math.abs(dy) > 0.9 || gap) { m.q.shift(); m.last = c; const fl = w.floorBelow(c.x, c.y + 0.6, c.z); if (!(Math.abs(fl - c.y) < 1)) continue; if (!w.los(eye(m), V(c.x, c.y + 1, c.z))) { catchUp(m); return; } m.hop = { a: m.pos.clone(), b: c.clone(), t: 0, T: Math.max(0.3, Math.hypot(d, dy) / 9), h: 0.5 + Math.max(0, dy) * 0.4 + d * 0.12, c: c.on ? c : null, end: c === m.goal }; if (FX().hop) FX().hop(m); if (EN.tell) EN.tell('hop', m); return; }
      const s = s0; if (d > 1e-4) { m.pos.x += dx / d * s; m.pos.z += dz / d * s; if (!m.tg) m.ay += U.wrapAngle(Math.atan2(-dx, -dz) - m.ay) * Math.min(1, dt * 6); m.yaw += U.wrapAngle(Math.atan2(-dx, -dz) - m.yaw) * Math.min(1, dt * 7); }
      sp -= Math.max(s, 1e-3); m.go = true; m.step = (m.step || 0) + s;
      if (d - s < 0.05) { m.q.shift(); m.last = c; if (c === m.goal) { m.moving = false; m.goal = null; break; } }
    }
    const f = w.floorBelow(m.pos.x, m.pos.y + 0.7, m.pos.z); if (f > -50 && Math.abs(f - m.pos.y) < 1.2) m.pos.y += (f - m.pos.y) * Math.min(1, dt * 14);
  }
  function catchUp(m) {
    const p = P(), w = G.world; m.q.length = 0; m.hop = null; m.moving = false; m.base = null; m.last = null; if (!p.grounded) return;
    // (behind you, or beside you: the first of them where it may stand)
    let b = null, some = null;
    for (const [a, d] of [[0, 1.6], [0.9, 1.8], [-0.9, 1.8], [0, 3], [1.7, 2], [-1.7, 2], [0.5, 4], [-0.5, 4]]) {
      const c = V(p.pos.x + Math.sin(p.yaw + a) * d, p.pos.y, p.pos.z + Math.cos(p.yaw + a) * d), f = w.floorBelow(c.x, c.y + 0.7, c.z);
      if (!(f > -50) || Math.abs(f - p.pos.y) > 0.8 || !w.los(p.chestPos(), V(c.x, f + 0.6, c.z))) continue; c.y = f;
      if (footing({ k: 'gun', pos: c }, EN.BY.gun.r) === false) continue; if (!some) some = c; if (fit(c)) { b = c; break; }
    }
    b = b || some || p.pos.clone();
    if (FX().puff) { FX().puff(m.pos.clone()); FX().puff(b); } m.pos.copy(b); if (EN.tell) EN.tell('at', m);
  }
  // what stands on a moving plate goes with it; what has lost the ground under it falls, and what falls out of reach is taken up
  function ride(m, dt) {
    const w = G.world; if (m.hop) { m.base = null; m.fv = 0; return; }
    const c = m.base;
    if (c && c.alive !== false && !(m.fv > 0)) {
      const dx = c.x0 - m.bx, dy = c.y1 - m.by, dz = c.z0 - m.bz; m.bx = c.x0; m.by = c.y1; m.bz = c.z0;
      if (Math.abs(dx) + Math.abs(dy) + Math.abs(dz) > 1e-6 && Math.hypot(dx, dy, dz) < 3) { m.pos.x += dx; m.pos.y += dy; m.pos.z += dz; if (m.toP) { m.toP.x += dx; m.toP.y += dy; m.toP.z += dz; } }
      if (!m.moving && !m.go) return;
    }
    m.base = null; const on = (q) => { m.base = q; m.bx = q.x0; m.by = q.y1; m.bz = q.z0; m.fv = 0; };
    const pl = footing(m, EN.BY[m.k].r * 0.7); if (pl) { on(pl); return; }
    let any = null; for (const q of w.query(m.pos.x - 0.1, m.pos.y - 0.25, m.pos.z - 0.1, m.pos.x + 0.1, m.pos.y + 0.05, m.pos.z + 0.1)) if (Math.abs(q.y1 - m.pos.y) < 0.12) { if (!isPlate(q)) { on(q); return; } any = q; }
    if (any) { on(any); return; }
    const f = w.floorBelow(m.pos.x, m.pos.y + 0.5, m.pos.z), melt = w.melt && f < w.melt.y + 0.5; if (!melt && f > -50 && m.pos.y - f < 0.35 && !(m.fv > 0)) return;
    const gv = 22 * G.gravK() * dt; m.fv = (m.fv || 0) + gv; if (m.f0 === undefined || m.fv <= gv + 1e-6) m.f0 = m.pos.y; if (m.f0 - m.pos.y < 14) m.pos.y -= m.fv * dt;
    if (!melt && f > -50 && m.pos.y <= f) { m.pos.y = f; m.fv = 0; if (FX().stepDown) FX().stepDown(m); snd('land', m.pos); return; }
    if (m.own && (melt ? m.pos.y < w.melt.y + 0.1 : m.f0 - m.pos.y > 8)) { const v = EN.recover(m, true); G.ui.toastSmall(`⚙️ ${EN.nameOf(m)}を回収　スクラップ+${v}`); }
  }

  // ---- 電気柵 ----
  const zap = (e, v, first, m) => { C.damageEnemy(e, v, { src: 'skill', sk: SK, el: 'volt', icd: 1, icdKey: 'eng', proc: true, noMarker: true }); if (FX().zap) FX().zap(m, e, first); };
  const inBand = (m, e, pad) => { const q = local(m, e.pos); return Math.abs(q.a) < m.len / 2 + 0.2 && Math.abs(q.c) < (e.radius || 0.4) + pad && e.pos.y < m.pos.y + 2.2 && e.pos.y + (e.height || 1.6) > m.pos.y - 0.6; };
  // a foe that stops short of it and strikes it has it back: a second's worth, once a second; none while it is being burnt by touching one
  // (where the foes are kept: EN.bitten; the blow itself is its builder's, js/coop/engsync.js)
  const back1 = (m, e) => { const t = now(), z = e._enZ; if (z && t >= z.t && t - z.t < 1) return; e._enZ = { t, n: t + 1 }; zap(e, EN.fenceDps(slotOf(), m.up), true, m); };
  EN.bite = (m, e) => { if (m && m.own && !m.gone && e && e.alive) back1(m, e); };
  EN.bitten = function (m, e) {
    if (!live(m) || m.gone || m.foe || !e || !e.alive || e.ally || distTo(m, e.pos) > (e.radius || 0.4) + 3.2) return;
    const t = now(); if (e._enH !== undefined && t >= e._enH && t - e._enH < 1) return; e._enH = t;
    if (m.own) back1(m, e); else if (FX().zap) FX().zap(m, e, true);
    if (EN.tell) EN.tell('bite', m, e);
  };
  let fenceT = 0;
  function fences(dt) {
    fenceT += dt; const beat = fenceT >= 0.25; if (beat) fenceT = Math.min(0.25, fenceT - 0.25);
    if (beat && FX().zap) for (const m of list) if (live(m) && !m.own && !m.foe) for (const e of E.inRadius(m.pos, m.len / 2 + 1)) if (e.alive && !e.ally && inBand(m, e, 0.3)) FX().zap(m, e, false);
    const L = list.filter((m) => live(m) && m.own); if (!L.length) return;
    const t = now();
    for (const e of E.list.slice()) {
      if (!e.alive || e.ally || e.untargetable || e.burrowed) continue;
      let m = null; for (const q of L) if ((!m || q.up > m.up) && inBand(q, e, 0.3)) m = q; // (several over one another: the best of them, once)
      if (!m || (G.Shrine && G.Shrine.cut(m.pos, e.pos))) continue;
      const v = EN.fenceDps(slotOf(), m.up), z = e._enZ;
      if (!z || t - z.t > 1.2 || t < z.t) { e._enZ = { t, n: t + 1 }; zap(e, v, true, m); continue; } // (the first touch: a second of it at once)
      z.t = t; if (beat && t >= z.n) zap(e, v * 0.25, false, m);
    }
  }

  // 補給機＋電気柵: all within its reach and in its sight, once a second
  function coil(m, dt) {
    m.coil = (m.coil === undefined ? 0.5 : m.coil) - dt; if (m.coil > 0) return;
    const o = V(m.pos.x, m.pos.y + 1.8, m.pos.z), t = now(); let n = 0;
    for (const e of E.inRadius(m.pos, m.n.r || 6)) {
      if (!e.alive || e.ally || e.untargetable || e.burrowed || (e._enC !== undefined && t >= e._enC && t - e._enC < 0.9) || (G.Shrine && G.Shrine.cut(m.pos, e.pos)) || !G.world.los(o, e.centerPos())) continue;
      n++; if (!m.own) { if (FX().zap) FX().zap(m, e, n < 4); continue; }
      e._enC = t; zap(e, EN.fenceDps(slotOf(), m.up) * 0.5, n < 4, m);
    }
    m.coil = n ? 1 : 0.2;
  }

  // ---- 補給機 ----
  // (補給機＋ジャンプ台: what one carries away from it: { rel, cd, t })
  let hop = null;
  function topUp(m) {
    const p = P(), W = G.weapons, held = p.weapon && G.Dual.on() ? G.Dual.hands(p) : [p.weapon]; hop = { rel: m.n.rel || 0, cd: m.n.cd || 0, t: MIX.hop };
    for (const w of held) if (w && !w.def.melee && !(W.standIn && W.standIn())) { const s = W.stats(w); if (W.isHeat(w)) W.heatVent(w, 1e9); else if (w.mag < s.mag) { if (p.cutReload) p.cutReload(); w.mag = s.mag; w.reloading = false; w.reloadT = 0; } W.dirty = true; }
    snd('charge', m.pos);
  }
  let supOn = null;
  function supplies(dt) {
    const p = P(); let best = null, cd = 0, shelter = false;
    if (!p.dead) for (const m of list) {
      if (m.foe) continue;
      if (m.k === 'supply' && distTo(m, p.pos) <= m.n.r && Math.abs(m.pos.y - p.pos.y) < 4) { if (!best || m.n.rel > best.n.rel) best = m; cd = Math.max(cd, m.n.cd || 0); }
      if (m.k === 'wall' && m.f === 'supply') { const q = local(m, p.pos); if (Math.abs(q.a) < m.len / 2 + 0.6 && Math.abs(q.c) < 4 && Math.abs(m.pos.y - p.pos.y) < 2) shelter = true; }
    }
    if (hop && ((hop.t -= dt) <= 0 || p.dead)) hop = null; if (hop) cd = Math.max(cd, hop.cd);
    const rel = Math.max(best ? best.n.rel : 0, hop ? hop.rel : 0) + (shelter ? 0.2 : 0);
    if (rel > 0) { const T = p.temps.get('en_supply'); if (!T || T.en !== rel) { C.temp('en_supply', 1, { reloadSpeed: rel }, EN.BY.supply.icon, '補給機'); const q = p.temps.get('en_supply'); if (q) { q.en = rel; q.aura = 1; } } else T.t = 1; supOn = true; } else if (supOn) { supOn = false; C.untemp('en_supply'); }
    if (cd > 0) for (const sk of p.skills) if (sk && sk.cd > 0 && !(A.lasting(sk) > 0)) sk.cd = Math.max(0.0001, sk.cd - dt * cd);
  }

  // ---- ジャンプ台 ----
  // (slid onto, it throws you on the way you slide: JUMP.far m/s along, JUMP.low of its height)
  const VJ = (h) => Math.sqrt(2 * 22 * h);
  // (crouched or not; but not while it is being taken up from where you stand on it: crouched, the key held)
  function pads(dt) {
    const p = P(), t = now();
    for (const m of list) {
      if (m.k !== 'jump' || m.foe) continue;
      if (!p.dead && p.grounded && (p.sliding || !p.crouching || !G.input.down('interact')) && !p.rewinding && !p.duelLock && !(m.pT > t && m.pT < t + 1) && Math.hypot(p.pos.x - m.pos.x, p.pos.z - m.pos.z) < EN.JUMP.r && Math.abs(p.pos.y - m.pos.y) < 0.6) {
        const sl = Math.hypot(p.vel.x, p.vel.z), far = p.sliding && sl > 1, vy = VJ((m.n.h || 4) * (far ? EN.JUMP.low : 1));
        if (far) { const k = Math.max(sl, EN.JUMP.far) / sl; p.endSlide(); p.vel.x *= k; p.vel.z *= k; p.fovKick = 9; G.sfx.whoosh(0.35, 0.5); }
        m.pT = t + 0.35; p.pos.y += 0.05; p.grounded = false; p.launchY ? p.launchY(vy, dt) : (p.vel.y = vy); p.fallFrom = p.pos.y;
        if (m.n.run) C.temp('en_run', 5, { dmg: 0.15 }, EN.BY.jump.icon, '助走台');
        if (m.f === 'supply') topUp(m);
        spring(m); if (EN.tell && !m.own) EN.tell('pad', m);
      }
      for (const e of E.inRadius(m.pos, EN.JUMP.r + 1.2)) {
        if (!e.alive || e.ally || e.flyer || e.untargetable || Math.hypot(e.pos.x - m.pos.x, e.pos.z - m.pos.z) > EN.JUMP.r + (e.radius || 0.4) * 0.5 || Math.abs(e.pos.y - m.pos.y) > 0.8) continue;
        const z = e._enJ; if (z && z > t && z < t + 3) continue; e._enJ = t + 1.6;
        spring(m);
        if (EN.host() && !C.ccBoss(e) && !e.rival) { const a = m.own ? P().pos : m.pos, d = V(e.pos.x - a.x, 0, e.pos.z - a.z); if (d.lengthSq() < 0.01) d.set(1, 0, 0); e.knockback(d.normalize(), EN.JUMP.foe); e.vel.y = Math.max(e.vel.y, 7); }
        if (m.own && m.f === 'fence') zap(e, EN.fenceDps(slotOf(), m.up) * 2, true, m);
      }
    }
  }
  const spring = (m) => { if (m.sT !== undefined && now() - m.sT < 0.12 && now() >= m.sT) return; m.sT = now(); if (FX().spring) FX().spring(m); snd('spring', m.pos); };
  EN.spring = spring;
  // 防壁＋ジャンプ台: what touches it is thrown off, to the side it stands on
  function bumps() {
    const t = now();
    for (const m of list) {
      if (m.k !== 'wall' || m.f !== 'jump' || m.foe) continue; const f = front(m);
      for (const e of E.inRadius(m.pos, m.len / 2 + 2)) {
        if (!e.alive || e.ally || e.rival || e.flyer || e.boss || e.untargetable || e.burrowed || (e._enR !== undefined && t >= e._enR && t - e._enR < MIX.again) || !inBand(m, e, 0.35)) continue;
        e._enR = t; const sg = Math.sign(local(m, e.pos).c) || 1; m.side = sg; spring(m);
        if (!EN.host() || C.ccBoss(e)) continue;
        e.knockback(V(f.x * sg, 0, f.z * sg), MIX.off); e.vel.y = Math.max(e.vel.y, 5 * Math.sqrt(G.gravK()));
      }
    }
  }

  // ---- 引き寄せ機 ----
  function magnetTick(m, dt) {
    m.t -= dt; const q = EN.PULL, drawn = (e) => e.alive && !e.ally && !C.unmoved(e) && !C.ccBoss(e) && !(G.Shrine && G.Shrine.cut(m.pos, e.pos)) && G.world.los(V(m.pos.x, m.pos.y + 1, m.pos.z), e.centerPos());
    if (m.pull > 0) {
      m.pull -= dt; const c = V(m.pos.x, m.pos.y + 1, m.pos.z), w = G.world;
      for (const e of E.inRadius(m.pos, q.r)) {
        if (!e.alive || e.ally || C.unmoved(e) || C.ccBoss(e) || (G.Shrine && G.Shrine.cut(m.pos, e.pos)) || !w.los(c, e.centerPos())) continue;
        if (!EN.host() && !e.rival) continue;
        if (e.rival) { if (m.own && e.haul && m.pull <= 0) e.haul(q.stop, 9, m.pos); continue; }
        const d = V(m.pos.x - e.pos.x, 0, m.pos.z - e.pos.z), l = d.length(); if (l > q.stop + (e.radius || 0)) E.pullTo(e, d.divideScalar(l), Math.min(l - q.stop, q.v * dt));
      }
      if (m.pull <= 0 && m.own && m.f === 'fence') { let n = 0; for (const e of E.inRadius(m.pos, 3)) if (e.alive && !e.ally) { zap(e, EN.fenceDps(slotOf(), m.up) * 2, true, m); n++; } if (n) snd('zap', m.pos); }
      if (m.pull <= 0 && m.f === 'jump') { let n = 0; for (const e of E.inRadius(m.pos, q.stop + 2)) if (!e.flyer && !e.rival && drawn(e)) { n++; if (EN.host()) e.vel.y = Math.max(e.vel.y, VJ(MIX.top) * Math.sqrt(G.gravK())); } if (n) spring(m); }
      return;
    }
    if (m.t > 0) return;
    // (it waits, wound up, for something to draw)
    if (!E.inRadius(m.pos, q.r).some((e) => e.alive && !e.ally)) { m.t = 0; m.idle = true; return; }
    m.idle = false; m.t = m.n.iv || q.iv; m.pull = q.t; if (FX().pull) FX().pull(m, q.r, q.t); snd('pull', m.pos);
    if (m.f === 'supply') {
      const p = P(), n = E.inRadius(m.pos, q.r).filter(drawn).length, v = Math.min(n * MIX.cut, cutMost(m.t));
      if (v > 0 && !p.dead && Math.hypot(p.pos.x - m.pos.x, p.pos.z - m.pos.z) <= q.r && Math.abs(p.pos.y - m.pos.y) < 4) { for (const sk of p.skills) if (sk && sk.cd > 0) sk.cd = Math.max(0.0001, sk.cd - v); snd('charge', p.pos); }
    }
  }

  // ---- 防壁 (and the plate of a 銃座 joined with one): what crosses it ----
  // where the way from a to b goes through it: 0..1, or -1
  function crosses(m, a, b, plate) {
    const s = plate ? { x: Math.cos(m.ay), z: -Math.sin(m.ay) } : side(m), f = plate ? { x: -Math.sin(m.ay), z: -Math.cos(m.ay) } : front(m), ox = m.pos.x + (plate ? f.x * 0.75 : 0), oz = m.pos.z + (plate ? f.z * 0.75 : 0);
    const c0 = (a.x - ox) * f.x + (a.z - oz) * f.z, c1 = (b.x - ox) * f.x + (b.z - oz) * f.z; if (c0 * c1 > 0 || Math.abs(c0 - c1) < 1e-6 || (plate && c0 < 0)) return -1;
    const k = c0 / (c0 - c1), x = a.x + (b.x - a.x) * k - ox, z = a.z + (b.z - a.z) * k - oz, y = a.y + (b.y - a.y) * k, w = plate ? 0.8 : m.len / 2;
    return Math.abs(x * s.x + z * s.z) <= w + 0.08 && y > m.pos.y - 0.4 && y < m.pos.y + (plate ? 1.75 : EN.BY.wall.h) ? k : -1;
  }
  // the first of them the way from a to b meets (foe: those of the one you fight)
  EN.shield = function (a, b, foe) {
    let best = null, bk = 2;
    for (const m of list) { if (!!m.foe !== !!foe) continue; const pl = m.k === 'gun' && m.f === 'wall'; if (m.k !== 'wall' && !pl) continue; const k = crosses(m, a, b, pl); if (k >= 0 && k < bk) { bk = k; best = { m, k, plate: pl }; } }
    return best;
  };
  // 防壁＋引き寄せ機: a shot that comes within its reach is bent to it, harder the nearer it is; its speed stays
  function bend(p, step) {
    let b = null, bd = MIX.reach; for (const m of list) if (!m.foe && m.k === 'wall' && m.f === 'magnet') { const c = nearPt(m, p.pos), d = Math.hypot(c.x - p.pos.x, c.z - p.pos.z); if (d < bd && Math.abs(m.pos.y + 1 - p.pos.y) < MIX.reach) { bd = d; b = m; } }
    if (!b || !p.vel) return; const v = p.vel.length(); if (v < 0.5) return;
    const q = local(b, p.pos), s = side(b), f = front(b), a = U.clamp(q.a, 0.3 - b.len / 2, b.len / 2 - 0.3), past = -(Math.sign(q.c) || 1) * 0.3, to = V(b.pos.x + s.x * a + f.x * past, b.pos.y + U.clamp(p.pos.y - b.pos.y, 0.4, 1.9), b.pos.z + s.z * a + f.z * past).sub(p.pos).normalize();
    p.vel.divideScalar(v).lerp(to, bd < 2.5 ? 1 : Math.min(1, step * 0.45)); if (p.vel.lengthSq() < 1e-4) p.vel.copy(to); p.vel.normalize().multiplyScalar(v);
    if (b.fx && !p._enP) { p._enP = 1; if (FX().draw) FX().draw(b, p.pos); }
  }
  const mine = function (p, step, dir, detonate) {
    if (!list.length) return false;
    bend(p, step);
    const a = p.pos, b = V(a.x + dir.x * step, a.y + dir.y * step, a.z + dir.z * step), v = (p.dmg || 0) * (C.ENEMY_DMG || 1), h = EN.shield(a, b, false);
    if (h) {
      a.lerp(b, h.k); if (FX().stop) FX().stop(h.m, a, dir, h.plate);
      if (p.explode && detonate) detonate(p); else if (!h.plate && EN.host()) EN.hurt(h.m, v);
      if (h.m.own && !h.plate && skm().x_mirror) mirror(h.m, p, a, dir);
      return true;
    }
    for (const m of list) {
      if (m.foe || m.k === 'wall') continue;
      const c = nearPt(m, a), k = EN.BY[m.k]; if (Math.abs(c.x - a.x) > step + 1 || Math.abs(c.z - a.z) > step + 1) continue;
      for (let i = 0; i <= 3; i++) {
        const s = step * i / 3, x = a.x + dir.x * s, y = a.y + dir.y * s, z = a.z + dir.z * s;
        if (y < m.pos.y || y > m.pos.y + tall(m) || (band(m) ? distTo(m, { x, z }) > 0.12 || Math.abs((local(m, { x, z }).a / m.len + 0.5) * Math.max(1, Math.round(m.len / 2)) % 1 - 0.5) < 0.42 : Math.hypot(x - m.pos.x, z - m.pos.z) > k.r * 0.8 + (p.radius || 0.1))) continue;
        a.set(x, y, z); if (p.explode && detonate) detonate(p); else if (EN.host()) EN.hurt(m, v);
        G.fx.sparks(a, null, 6, 0xffd090, 4); return true;
      }
    }
    return false;
  };
  // (arena2.js puts its own in the place of the one that was: ours is asked first all the same)
  EN.hookShots = function () { if (C.shotAt === EN._shotAt) return; const f = C.shotAt; EN._shotAt = C.shotAt = function () { return mine.apply(C, arguments) || !!(f && f.apply(C, arguments)); }; };
  function mirror(m, p, at, dir) {
    const who = p.attacker || (p.info && p.info.attacker) || p.from || null, to = who && who.alive && who.centerPos ? who.centerPos().clone().sub(at).normalize() : dir.clone().negate();
    const sp = Math.max(22, p.vel ? p.vel.length() * 1.3 : 30);
    C.spawnProjectile({ kind: p.kind === 'arrow' || p.kind === 'bolt' ? p.kind : 'arrow', pos: at.clone().addScaledVector(to, 0.3), vel: to.multiplyScalar(sp), grav: 0, owner: 'player', dmg: (p.dmg || 0) * 3, radius: 0.2, life: 2.5, info: { src: 'skill', sk: SK, proc: true, noMarker: true, noSkOn: true } });
    snd('mirror', at);
  }
  // a blow that comes to you at once from afar (a gun fired, a ray): the wall takes it
  const dp0 = C.damagePlayer;
  C.damagePlayer = function (amount, info) {
    const at = info && info.attacker, p = P();
    if (list.length && p && at && at.pos && info.src !== 'fall' && info.src !== 'dot' && info.src !== 'aoe' && info.src !== 'explosion' && info.src !== 'react' && !info.fixed && !C.asOther && at.pos.distanceTo(p.pos) > 4.5) {
      const h = EN.shield(at.centerPos ? at.centerPos() : at.pos, p.chestPos(), false);
      if (h) { if (!h.plate) EN.hurt(h.m, amount * (C.ENEMY_DMG || 1), true); return 0; }
    }
    return dp0.apply(C, arguments);
  };
  // a foe's blast by a machine
  const ex0 = C.explode;
  C.explode = function (pos, r, dmg, info) {
    const res = ex0.apply(C, arguments);
    if (info && info.enemy && list.length && EN.host()) for (const m of list.slice()) { if (m.foe) continue; const d = Math.hypot(distTo(m, pos), Math.max(0, pos.y - m.pos.y - tall(m), m.pos.y - pos.y)); if (d < r) EN.hurt(m, dmg * (C.ENEMY_DMG || 1) * (1 - 0.5 * d / r)); }
    if (info && !info.enemy && !info.remoteViz && !info.engX && list.length) for (const m of list.slice()) if (m.foe) { const d = distTo(m, pos); if (d < r && Math.abs(m.pos.y - pos.y) < r + 1) EN.hurt(m, dmg * (1 - 0.5 * d / r)); }
    return res;
  };
  // in a bout: a shot of yours that meets a machine of the other's, or is stopped by its wall
  // (the first machine a shot meets on its way: the other's with foe, else one of yours. { m, t, plate } or null)
  EN.inWay = function (o, dir, lim, foe) {
    const end = o.clone().addScaledVector(dir, lim), h = EN.shield(o, end, foe); let t = h ? h.k * lim : lim, m = h ? h.m : null, plate = !!(h && h.plate);
    for (const q of list) if (!!q.foe === !!foe && q.k !== 'wall') { const c = eye(q).setY(q.pos.y + EN.BY[q.k].h * 0.55), v = c.clone().sub(o), l = v.dot(dir); if (l > 0 && l < t && c.distanceTo(o.clone().addScaledVector(dir, l)) < EN.BY[q.k].h * 0.5) { t = l; m = q; plate = false; } }
    return m ? { m, t, plate } : null;
  };
  // (the CPU of a bout against the machine, js/coop/vsbot.js: a shot of its that met one of yours; its blast)
  EN.struck = function (h, v, at, dir) { if (FX().stop && (h.plate || h.m.k === 'wall')) FX().stop(h.m, at, dir, h.plate); else G.fx.sparks(at, null, 6, 0xffd090, 4); if (!h.plate) EN.hurt(h.m, v); };
  EN.blasted = function (pos, r, v) { for (const m of list.slice()) if (!m.foe) { const d = distTo(m, pos); if (d < r && Math.abs(m.pos.y - pos.y) < r + 1) EN.hurt(m, v * (1 - 0.5 * d / r)); } };
  const ts0 = G.weapons.traceShot;
  G.weapons.traceShot = function (w, s, o, dir, muzzle, pellets, depth) {
    if (!list.some((m) => m.foe)) return ts0.apply(this, arguments);
    const wh = G.world.raycast(o, dir, 120), h = EN.inWay(o, dir, wh ? wh.t : 120, true), m = h && h.m, t = h && h.t, plate = h && h.plate;
    if (!m || E.raycastAll(o, dir, t, null, 0).length) return ts0.apply(this, arguments);
    const p = o.clone().addScaledVector(dir, t); if (muzzle) G.fx.tracer(muzzle, p, 0xffd8a0, 0.02, 0.05); G.fx.sparks(p, null, 6, 0xffd090, 5);
    if (!plate) { EN.hurt(m, s.dmg * G.weapons.fallAt(w, s, t) * (1 + P().stats.dmg)); if (!firing) G.ui.hitMarker(''); }
  };

  // the foes a wall holds: those that walk are kept on the side they came from (where the foes are kept)
  function block() {
    if (!EN.host()) return;
    for (const m of list) {
      if (m.k !== 'wall' || m.foe) continue; const s = side(m), f = front(m);
      for (const e of E.inRadius(m.pos, m.len / 2 + 3)) {
        if (!e.alive || e.ally || e.rival || e.flyer || e.boss || e.burrowed || e.pos.y > m.pos.y + EN.BY.wall.h - 0.2 || e.pos.y < m.pos.y - 1.2) { if (e._enW) delete e._enW[m.id]; continue; }
        const q = local(m, e.pos), r = (e.radius || 0.4) + 0.12, W = e._enW || (e._enW = {}), was = W[m.id];
        if (Math.abs(q.a) > m.len / 2 + r * 0.6) { delete W[m.id]; continue; }
        const sg = was || Math.sign(q.c) || 1; W[m.id] = sg;
        if (q.c * sg < r) { e._enB = m; e._enBT = now(); const d = r * sg - q.c; e.pos.x += f.x * d; e.pos.z += f.z * d; const v = (e.vel.x * f.x + e.vel.z * f.z) * sg; if (v < 0) { e.vel.x -= f.x * v * sg; e.vel.z -= f.z * v * sg; } }
      }
    }
  }

  // ---- your own body and a wall's plates: as high as they stand (BASE) they are a thing like any other - met, stepped onto, jumped over -
  // and the light over them lets you by. It lies at any angle, so the world's boxes can't stand for it: what the player's own step
  // (world.js moveBox) and the floor under the feet (groundAt) come to is set right here ----
  const BASE = (EN.BASE = { h: 0.93, t: 0.06 }), WP = G.World && G.World.prototype;
  // (the floor each length of it stands on, over the wall's own; taken once, as the lengths themselves are laid: engfx.js)
  const footOf = (m, a) => {
    if (!m.feet) { const n = Math.max(1, Math.round(m.len)), s = side(m); m.feet = []; for (let i = 0; i < n; i++) { const x = ((i + 0.5) / n - 0.5) * m.len, f = G.world.floorBelow(m.pos.x + s.x * x, m.pos.y + 0.8, m.pos.z + s.z * x); m.feet.push(f > -50 && Math.abs(f - m.pos.y) < 1.6 ? f - m.pos.y : 0); } }
    return m.pos.y + m.feet[U.clamp(Math.floor((a / m.len + 0.5) * m.feet.length), 0, m.feet.length - 1)];
  };
  const walls = (f) => { for (const m of list) if (m.k === 'wall' && !m.gone && m.world === G.world) f(m); };
  // how far a point lies from the middle line of it, and which way out
  const offLine = (m, p) => { const q = local(m, p), a = U.clamp(q.a, -m.len / 2, m.len / 2), e = q.a - a; return { a, e, c: q.c, d: Math.hypot(e, q.c) }; };
  const _w0 = V(), _w1 = V();
  function meet(w, m, p, vel, dt, hw, h, st, was, res) {
    const r = hw + BASE.t, o = offLine(m, p), q = offLine(m, was); if (o.d >= r && !(o.c * q.c < 0 && !o.e && !q.e)) return;
    const y = footOf(m, o.a), top = y + BASE.h; if (p.y >= top - 1e-4 || p.y + h <= y) return;
    const free = (x, yy, z) => w.boxFree(x - hw, yy + 0.004, z - hw, x + hw, yy + h, z + hw);
    // (come down on it, or low enough to step onto)
    if ((was.y >= top - 0.02 || (st && st.canStep && top - p.y <= (st.stepH === undefined ? 0.5 : st.stepH))) && vel.y <= 0.01 && free(p.x, top, p.z)) { if (vel.y < 0) { res.landed = true; vel.y = 0; } p.y = top; return; }
    const s = side(m), f = front(m), sg = Math.sign(q.c) || 1; let nx, nz, k;
    if (!o.e) { nx = f.x * sg; nz = f.z * sg; k = r - o.c * sg; } else { const d = o.d || 1e-6; nx = (s.x * o.e + f.x * o.c) / d; nz = (s.z * o.e + f.z * o.c) / d; k = r - o.d; }
    // (stood in it since before this step - it was set down there -: eased out, never farther in)
    const deep = r - q.d; if (deep > 0.02) k = Math.min(k, Math.max(0, k - deep) + 4 * dt);
    const x = p.x + nx * (k + 0.001), z = p.z + nz * (k + 0.001);
    if (free(x, p.y, z)) { p.x = x; p.z = z; } else if (deep <= 0.02) { p.x = was.x; p.z = was.z; }
    const v = vel.x * nx + vel.z * nz; if (v < 0) { vel.x -= nx * v; vel.z -= nz * v; if (v < -1) res.hitWall = true; }
  }
  if (WP) {
    const mb0 = WP.moveBox, ga0 = WP.groundAt;
    WP.moveBox = function (pos, vel, dt, hw, h, st) {
      if (!list.length || pos !== P().pos) return mb0.apply(this, arguments);
      _w0.copy(pos); const r = mb0.apply(this, arguments); _w1.copy(_w0); walls((m) => meet(this, m, pos, vel, dt, hw, h, st, _w1, r)); return r;
    };
    WP.groundAt = function (pos, hw, down) {
      const g = ga0.apply(this, arguments); if (!list.length || pos !== P().pos) return g;
      let b = g; walls((m) => { const o = offLine(m, pos); if (o.d >= hw + BASE.t - 0.01) return; const t = footOf(m, o.a) + BASE.h; if (t <= pos.y + 0.011 && t >= pos.y - down && t > b) b = t; });
      if (b > g) this.gTerr = false; return b;
    };
  }

  // ---- whom the foes go for: whichever is nearer, you or a machine near enough to draw them (as the mercenary: enemies.js target) ----
  EN.host = () => true; // (engsync.js: whether the foes are kept on this page)
  const EP = E.Enemy.prototype, tg0 = EP.target;
  // (each foe its own, so that what it strikes knows who struck)
  const allyOf = (m, e) => (e._enA && e._enA.m === m ? e._enA : (e._enA = { m, hurt(v) { EN.bitten(m, e); EN.hurt(m, v * (C.ENEMY_DMG || 1)); }, boss(v) { EN.hurt(m, v * (C.ENEMY_DMG || 1)); }, lay() {}, get dead() { return !!m.gone; } }));
  EP.target = function () {
    const r = tg0.apply(this, arguments);
    if (!list.length || !r || !r.isPlayer || r.sheltered || this.stalker || this.ally || this.rival) { this._enM = null; return r; }
    const dp = this.pos.distanceTo(r.pos); let best = null, bd = Infinity;
    // (one a wall holds up goes for the wall, whatever it was after)
    if (this._enB && !this._enB.gone && now() - this._enBT < 0.6 && now() >= this._enBT) best = this._enB;
    else if (r.spotted || r.taunted) { this._enM = null; return r; }
    else for (const m of list) { if (m.foe || m.gone || Math.abs(m.pos.y - this.pos.y) > 4) continue; const d = distTo(m, this.pos); if (d > EN.BY[m.k].draw || d >= bd) continue; if (!(r.invisible ? true : this._enM === m ? d < dp * 1.2 : d < dp)) continue; best = m; bd = d; }
    this._enM = best; if (!best) return r;
    const q = nearPt(best, this.pos), k = EN.BY[best.k];
    return { pos: q, eye: V(q.x, q.y + Math.min(1.2, k.h * 0.6), q.z), vel: V(), invisible: false, isPlayer: false, ally: allyOf(best, this) };
  };

  // ---- performing it ----
  const pend = [], snd = (n, at) => { const f = FX(); if (f.snd) f.snd(n, at); };
  const canNow = () => { const p = P(); return p && !p.dead && !p.rewinding && !p.liftLock && !p.duelLock && G.game.state === 'playing'; };
  function deny(sk) { G.sfx.ui('deny'); G.ui.abilityDeny(sk); if (EN.is() && EN.scrap() < EN.cost(EN.cur().id)) note(true); }
  EN.BEAT = 0.14;
  const act = (id) => { if (FX().act) FX().act(P(), id); if (EN.tell) EN.tell('act', null, id); };
  EN.perform = function (sk, sp) {
    const p = P(), k = EN.cur();
    if (!EN.is()) { G.sfx.ui('deny'); G.ui.abilityDeny(sk); G.ui.toastSmall('🔧 技師だけが使える'); return false; }
    if (!canNow() || pend.length || !A.ready(sk) || (p.handsBlocked && p.handsBlocked())) { deny(sk); return false; }
    const g = k.id === 'gun' ? gunNow() : null; if (k.id === 'gun' && !g) { deny(sk); G.ui.toastSmall('🔫 写す銃がない'); return false; }
    sp = sp && sp.id === k.id ? sp : EN.spot(k.id, 0);
    if (!sp.ok) { G.sfx.ui('deny'); G.ui.toastSmall(`${k.icon} 使えない場所`); return false; }
    const c = EN.cost(k.id), f0 = EN.scrap(); A.consume(sk); const paid = Math.max(0, f0 - EN.scrap());
    if (p.cutReload) p.cutReload();
    const CA = G.CastAnim; if (CA && CA.play && CA.has && CA.has('en_set')) CA.play('en_set');
    act('set');
    pend.push({ t: EN.BEAT, area: G.game.area, d: { k: k.id, p: arr(sp.at), y: r3(sp.yaw), y0: r3(sp.y0 === undefined ? sp.yaw : sp.y0), l: sp.len, c: paid || (EN.free() ? 0 : 0), c0: c, g: g ? plainGun(g) : null, fuse: sp.fuse ? sp.fuse.id : 0 } });
    A.lastCastOk = true; return true;
  };
  let press = null;
  const ready0 = A.ready; A.ready = (sk) => (sk && sk.id === SK ? EN.is() && EN.scrap() >= EN.cost(EN.cur().id) : ready0(sk));
  const cd0 = A.cdOf; A.cdOf = function (sk) { return sk && sk.id === SK ? 0 : cd0.apply(A, arguments); };
  const cons0 = A.consume;
  A.consume = function (sk) {
    if (!sk || sk.id !== SK) return cons0.apply(A, arguments);
    const p = P(), c = EN.cost(EN.cur().id); G.buffs.emit('onSkill', { skill: sk });
    if (p.stats.techShield) C.timedShield(20 * p.stats.techShield, 6, 120);
    const free = C.skOnCast(SK) || (p.has('s_echo') && Math.random() < 0.25 && (G.ui.toastSmall('🔁 残響詠唱！'), true));
    if (!free) EN.add(-c); sk.cd = 0; G.ui.abilityFlash(sk);
  };
  const cast0 = A.cast; A.cast = function (sk, o) { return sk && sk.id === SK ? EN.perform(sk, o && o.place) : cast0.apply(A, arguments); };
  const now0 = A.castNow; A.castNow = function (sk) { return sk && sk.id === SK ? EN.perform(sk) : now0.apply(A, arguments); };
  const SC = () => G.SkillCast, held = () => { const s = SC() && SC().now(); return !!s && s.sk.id === SK; };
  const TK = {};
  function way(id) {
    if (TK[id]) return TK[id];
    const T = (TK[id] = { k: 'place', press: true, turn: 'free', pose: 'en_aim', face: () => ({ icon: EN.BY[id].icon, name: EN.BY[id].name }), say: '場所と向きを指定',
      // (how many of its sort stand, of how many may - the 銃座 is counted for itself; with no room left, which one is taken up for it too)
      warn: () => !!(T.last && T.last.out && T.last.out.length),
      tally: () => {
        const fu = T.last && T.last.fuse; if (fu) return `合体　${EN.nameOf(blend(id, fu))}`;
        const gun = id === 'gun', q = T.last && T.last.out, n = list.filter((m) => m.own && (m.k === 'gun') === gun).length; return `${gun ? '銃座' : '設置数'} ${n}/${gun ? EN.guns() : EN.slots()}${q && q.length ? `　一番古い${EN.nameOf(q[0])}を回収` : T.near && T.near.length ? `　${[...new Set(T.near.map((m) => EN.BY[m.k].name))].join('・')}に重ねると合体` : ''}`; },
      spot: (sk, s) => {
        const o = EN.spot(id, s ? s.rot : 0), k = EN.BY[id], c = o.at;
        if (k.len && !o.fuse) { const q = { x: Math.cos(o.yaw), z: -Math.sin(o.yaw) }, h = o.len / 2; o.loops = [{ pts: [[c.x - q.x * h, c.z - q.z * h], [c.x, c.z], [c.x + q.x * h, c.z + q.z * h]], y: c.y, fade: 0, w: 0.12 }]; }
        else o.loops = [{ pts: SC().ringPts(c.x, c.z, k.r + (o.fuse ? 0.5 : 0.12), 24), y: c.y, closed: true, fade: 0.2 }];
        const R = id === 'supply' ? EN.supply(slotOf(), 0).r : id === 'magnet' ? EN.PULL.r : 0; if (R && o.ok) o.loops.push({ pts: SC().ringPts(c.x, c.z, R), y: c.y, closed: true, fade: 0.5, k: 0.5 });
        // (合体: those it could be laid over, each in a ring of its own while none of them is aimed at)
        T.near = has('engineer_2b') && !o.fuse ? list.filter((m) => m.own && !m.f && EN.pairOf(id, m.k) && m.pos.distanceTo(P().pos) < 14) : []; for (const m of T.near) o.loops.push({ pts: SC().ringPts(m.pos.x, m.pos.z, Math.max(0.6, EN.BY[m.k].r + 0.3), 24), y: m.pos.y, closed: true, fade: 0, w: 0.07 });
        o.r = k.r; o.noCross = true; o.ghost = c; T.last = o; return o;
      },
      ghost: () => (FX().ghost ? FX().ghost(id) : new THREE.Group()), fx: (s) => { if (s.gh && s.spot && FX().ghostFit) FX().ghostFit(s.gh, id, s.spot); } });
    return T;
  }
  EN.way = way; // (its entry in hand, asked for by name: the checks)
  function tapped(sk, slot) {
    if (held()) return phone() ? SC().loose() : SC().putAway(true);
    if (!EN.is() || !SC()) return EN.perform(sk);
    if (!canNow() || pend.length || !A.ready(sk)) return deny(sk);
    if (EN.cur().id === 'gun' && !gunNow()) return EN.perform(sk);
    SC().take(sk, slot, way(EN.cur().id));
  }
  const key0 = A.key;
  A.key = function (sk, slot) { if (!sk || sk.id !== SK) return key0.apply(A, arguments); if (press || A.press) return; if (SC() && SC().now() && !held()) SC().putAway(); press = { sk, slot, t: 0, wheel: false, f: G.game.frameN | 0 }; };
  EN.letGo = function () { if (press && press.wheel) G.ui.itemWheelClose(); press = null; };
  G.on('lockchange', (on) => { if (!on) EN.letGo(); });
  const wheel0 = A.wheelOpen; A.wheelOpen = () => !!(press && press.wheel) || wheel0();
  const costs = () => { const L = P() && P().buffs ? EN.KINDS.map((k) => EN.price(k.id)) : EN.KINDS.map((k) => k.cost); return `スクラップ${Math.min(...L)}〜${Math.max(...L)}`; };
  Object.defineProperty(EN, 'COST', { get: costs });
  EN.entry = (id) => { const k = EN.BY[id], c = EN.cost(id); return { icon: k.icon, name: k.name, sub: phone() ? c : `<small>${k.name}</small>${c}`, desc: phone() ? k.short : `スクラップ${c}　${EN.desc(id)}`, side: joins(id) }; };
  // (beside the wheel: what the one chosen can be joined with)
  const joins = (id) => (has('engineer_2b') && !phone() ? `<b>合体</b>${EN.pairsOf(id).map((q) => `<div><span>${q.k.icon}</span><em>${q.k.name}</em><p>${q.say}</p></div>`).join('')}` : '');
  function keyTick(dt) {
    if (!press) return;
    if (A.press && A.press.wheel) { press = null; return; }
    const fN = G.game.frameN | 0;
    if (G.game.state !== 'playing' || P().dead || fN - press.f > 2 || !P().skills.includes(press.sk)) return EN.letGo();
    press.f = fN;
    if (I.down('skill' + (press.slot + 1))) {
      press.t += dt;
      if (press.t > 0.22 && !press.wheel && EN.is()) { press.wheel = true; if (held()) SC().putAway(); G.ui.itemWheel('mach', EN.KINDS.map((k) => k.id), EN.cur().id, { head: '組み立て', entry: EN.entry }); G.sfx.ui('open'); }
      if (press.wheel) G.ui.itemWheelMove(I.mx, I.my);
      return;
    }
    if (press.wheel) { const id = G.ui.itemWheelClose(); if (id) { EN.choose(id); G.sfx.ui('click'); } } else tapped(press.sk, press.slot);
    press = null;
  }
  const up0 = A.update; A.update = function (dt) { const r = up0.apply(A, arguments); keyTick(dt); return r; };

  // ---- a machine looked at: made better, or (crouched, the key held) taken up ----
  let hold = null, seenT = -9; const cP = V();
  const eyeLine = () => G.camera.position.clone().addScaledVector(P().forward(), 0.5); // (right before the eye: over whatever else is looked at)
  EN.consider = function (consider) {
    if (!EN.is() || P().dead) return;
    const ey = G.camera.position, tn = Math.tan(U.clamp(P().pitch, -1.3, 1.3));
    for (const m of list) if (m.own) { nearPt(m, ey, cP); const k = EN.BY[m.k], d = Math.hypot(ey.x - cP.x, ey.z - cP.z); cP.y = U.clamp(ey.y + tn * d, m.pos.y + 0.1, m.pos.y + tall(m)); consider(cP, band(m) ? 0.5 : k.r + 0.25, { type: 'machine', m, prompt: EN.prompt }, 3.4); if (aimedAt(m)) consider(eyeLine(), 1, { type: 'machine', m, prompt: EN.prompt }, 3.4); }
  };
  // the machine that would come of laying id over m: as EN.land makes it, but not made
  const blend = (id, m) => { const q = EN.pairOf(id, m.k), g = id === 'gun' ? gunNow() : m.gun; return { k: q[0], f: q[1], up: Math.max(m.up, skm().x_ready ? 1 : 0), len: q[0] === 'wall' ? (m.k === 'wall' ? m.len : EN.BY.wall.len) : m.len, w: q[0] !== 'gun' ? null : id === 'gun' ? g && copyGun(plainGun(g)) : m.w }; };
  // what is shown of that before it is done: what it becomes, what that does, its numbers, and its health from what it has now
  function foretell(id, m) {
    const b = blend(id, m); if (b.k === 'gun' && !b.w) return false;
    const hp = EN.hpOf(b.k, slotOf(), b.up) + EN.hpOf(b.f, slotOf(), b.up), h = Math.round(hp * (m.hp / m.max + 1) / 2), L = EN.rows(b).filter((r) => r[0] !== '最大HP').map((r) => [r[0], r[1], null]); L.push(['HP', `${Math.ceil(m.hp)}/${Math.round(m.max)}`, `${h}/${Math.round(hp)}`]);
    G.ui.showInteract({ key: `enf${id}${m.id}:${L.map((r) => r[1] + r[2]).join()}`, icon: EN.BY[b.k].icon, name: EN.nameOf(b), rc: '#34c07c', cat: '合体', desc: EN.FUSED[b.k + '+' + b.f], stats: rowHTML(L), note: '', action: null }); return true;
  }
  const aimedAt = (m) => { const T = held() && TK[EN.cur().id]; return !!(T && T.last && T.last.fuse === m); };
  // its numbers as it stands, and as the next step would make them: [what, now, next or null where that stays as it is]
  EN.rows = function (m) {
    const sk = slotOf(), L = [], u = m.up, top = u >= 2, sec = (v) => r2(v) + '秒';
    const row = (t, f) => { const a = f(u), b = top ? a : f(u + 1); L.push([t, a, a === b ? null : b]); };
    if (m.k === 'gun') {
      const s = gunStats(m), n = s.pellets || 1;
      row('1発のダメージ', (q) => { const v = s.dmg * EN.share(sk, q); return (v < 10 ? Math.round(v * 10) / 10 : Math.round(v)) + (n > 1 ? `×${n}` : ''); });
      row('元の銃に対する割合', (q) => pc(EN.share(sk, q))); row('射程', () => EN.rangeOf(m) + 'm');
    } else if (m.k === 'fence') { row('毎秒ダメージ', (q) => String(Math.round(EN.fenceDps(sk, q)))); row('長さ', () => md(m.len)); }
    else if (m.k === 'supply') { row('リロード速度', (q) => '+' + pc(EN.supply(sk, q).rel)); row('クールタイムの進み', (q) => '+' + pc(EN.supply(sk, q).cd)); row('範囲', (q) => EN.supply(sk, q).r + 'm'); }
    else if (m.k === 'jump') row('跳ぶ高さ', (q) => md(EN.jumpH(q)));
    else if (m.k === 'magnet') { row('引き寄せの間隔', (q) => sec(EN.pullIv(q))); row('範囲', () => EN.PULL.r + 'm'); }
    if (m.f === 'fence' && (m.k === 'wall' || m.k === 'supply')) row('毎秒ダメージ', (q) => String(Math.round(EN.fenceDps(sk, q) * (m.k === 'wall' ? 1 : 0.5))));
    else if (m.f === 'fence' && m.k !== 'gun') row('電気柵のダメージ', (q) => String(Math.round(EN.fenceDps(sk, q) * 2)));
    if (m.k === 'gun' && m.f === 'magnet') row('引き寄せの間隔', (q) => sec(EN.pullIv(q)));
    if (m.k === 'jump' && m.f === 'supply') { row('リロード速度', (q) => '+' + pc(EN.supply(sk, q).rel)); row('クールタイムの進み', (q) => '+' + pc(EN.supply(sk, q).cd)); }
    if (m.k === 'magnet' && m.f === 'supply') row('1回に進む最大', (q) => sec(cutMost(EN.pullIv(q))));
    row('最大HP', (q) => String(Math.round(EN.hpOf(m.k, sk, q) + (m.f ? EN.hpOf(m.f, sk, q) : 0))));
    return L;
  };
  const rowHTML = (L) => L.map(([t, a, b]) => `<div class="en-r"><span>${t}</span><b>${a}</b>${b === null ? '' : `<i class="en-ar"></i><b class="up">${b}</b>`}</div>`).join('');
  EN.prompt = function (best, I2) {
    if (aimedAt(best.m) && foretell(EN.cur().id, best.m)) { hold = null; return; }
    const m = best.m, p = P(), k = EN.BY[m.k], c = EN.upCost(m), hp = Math.ceil(m.hp), low = p.crouching, back = backOf(m); seenT = now();
    const what = m.up >= 2 ? '改造は最大' : `改造 ${m.up}/2`, rows = low ? [] : EN.rows(m), fix = m.up < 2 && hp < m.max && m.k !== 'wall' && m.f !== 'wall';
    G.ui.showInteract({ key: `en${m.id}:${m.up}:${Math.round(hp / 5)}:${low ? 1 : 0}:${EN.scrap() >= c ? 1 : 0}:${back}:${fix ? 1 : 0}:${rows.map((r) => r[1] + '>' + r[2]).join()}`, icon: k.icon, name: EN.nameOf(m), rc: '#34c07c', cat: `HP ${hp}/${m.max}・${what}`, desc: !low && m.f ? EN.FUSED[m.k + '+' + m.f] : '', stats: rowHTML(rows), note: low ? '' : `${fix ? '改造でHP25%回復<br>' : ''}しゃがんで長押しで回収（スクラップ+${back}）`,
      action: low ? '長押しで回収' : m.up < 2 ? `改造（スクラップ${c}）` : null });
    const at = performance.now();
    if (low) {
      if (!I2.down('interact') || (p.handsBlocked && p.handsBlocked())) { hold = null; return; }
      if (!hold || hold.m !== m || at - hold.at > 200) hold = { m, t: 0, at };
      hold.t += Math.min(0.1, (at - hold.at) / 1000); hold.at = at;
      G.ui.holdRing(Math.min(0.999, hold.t / EN.HOLD), 'pry', { center: k.icon, label: '回収中…', cls: 'search' });
      if (hold.t >= EN.HOLD) { hold = null; EN.recover(m); }
      return;
    }
    hold = null;
    if (I2.hit('interact')) { if (m.up >= 2) G.sfx.ui('deny'); else if (EN.upgrade(m)) { act('fix'); if (G.CastAnim && G.CastAnim.has && G.CastAnim.has('en_fix')) G.CastAnim.play('en_fix'); } }
  };
  let prevHold = null; const holdUse = () => (EN.is() && now() - seenT < 0.25 && now() >= seenT) || !!(prevHold && prevHold());

  // ---- on the screen: the store under the health, and the machines that stand ----
  let el = null, tag = null, noteT = 0;
  const cls = (e, k, on) => { const c = e._c || (e._c = {}); on = !!on; if (c[k] !== on) { c[k] = on; e.classList.toggle(k, on); } };
  const txt = (e, v) => { if (e._t !== v) { e._t = v; e.textContent = v; } };
  const wid = (e, v) => { v = v.toFixed(1) + '%'; if (e._w !== v) { e._w = v; e.style.width = v; } };
  const phone = () => document.documentElement.classList.contains('m');
  const CHIPS = 7;
  function build() {
    const bl = document.getElementById('hud-bl'); if (!bl) return false;
    if (el && el.isConnected) return true;
    el = document.createElement('div'); el.id = 'scrap';
    el.innerHTML = '<div class="sp-top"><span class="sp-name">スクラップ</span><b class="sp-n"></b><span class="sp-mx"></span></div><div class="sp-bar"><b class="sp-fill"></b><b class="sp-pay"></b><b class="sp-new"></b></div><b class="sp-up"></b><div class="sp-ms">' + '<span class="sp-m"><em class="ic"></em><u></u><b class="sp-hp"><b></b></b></span>'.repeat(CHIPS) + '</div>';
    const q = (s) => el.querySelector(s); el._n = q('.sp-n'); el._mx = q('.sp-mx'); el._fill = q('.sp-fill'); el._new = q('.sp-new'); el._pay = q('.sp-pay'); el._up = q('.sp-up'); el._seq = upSeq;
    el._ms = [...el.querySelectorAll('.sp-m')].map((e) => ({ e, i: e.children[0], u: e.children[1], h: e.children[2].firstChild, bar: e.children[2] }));
    bl.appendChild(el); return true;
  }
  function note(again) { noteT = 1.2; if (again) snd('deny'); }
  function costTag(c, low) {
    const i = P().skills.findIndex((s) => s && s.id === SK), at = i >= 0 && G.ui.abEls ? G.ui.abEls[i] : null;
    if (!at) { if (tag) { tag.remove(); tag = null; } return; }
    if (!tag) { tag = document.createElement('span'); tag.className = 'pr-cost'; }
    if (tag.parentNode !== at) at.appendChild(tag);
    txt(tag, String(c)); cls(tag, 'no', low);
  }
  EN.hud = function (dt) {
    if (!EN.is()) { if (tag) { tag.remove(); tag = null; } if (el) cls(el, 'on', false); return; }
    if (!build()) return;
    const f = EN.scrap(), mx = EN.max(), c = EN.cost(EN.cur().id), low = f < c;
    noteT = Math.max(0, noteT - dt);
    cls(el, 'on', true); cls(el, 'low', low); cls(el, 'warn', noteT > 0); cls(el, 'full', f >= mx);
    txt(el._n, String(Math.floor(f + 1e-6))); wid(el._fill, f / mx * 100); costTag(c, low);
    // (while a place is being chosen: what the machine takes, darker at the end of the bar, and what is left after it)
    const pay = held() && c > 0 && !low; cls(el, 'pay', pay); txt(el._mx, pay ? '> ' + Math.floor(f - c + 1e-6) : '/ ' + mx);
    if (pay) { const x = ((f - c) / mx * 100).toFixed(1) + '%'; if (el._pay._x !== x) { el._pay._x = x; el._pay.style.left = x; } wid(el._pay, c / mx * 100); }
    upAge += dt;
    if (el._seq !== upSeq) { el._seq = upSeq; txt(el._up, '+' + Math.round(upN)); el._new.style.left = (upFrom / mx * 100).toFixed(1) + '%'; el._new.style.width = ((f - upFrom) / mx * 100).toFixed(1) + '%'; const a = !el._alt; el._alt = a; cls(el, 'upa', a); cls(el, 'upb', !a); } else if (upAge > 1.4) { cls(el, 'upa', false); cls(el, 'upb', false); }
    const own = list.filter((m) => m.own);
    el._ms.forEach((q, i) => {
      const m = own[i]; cls(q.e, 'on', !!m); if (!m) return;
      const ic = EN.BY[m.k].icon; if (q.i._k !== ic) { q.i._k = ic; G.ui.setIc(q.e, ic); }
      txt(q.u, m.up ? '+' + m.up : ''); const k = m.hp / m.max; wid(q.h, k * 100); cls(q.e, 'bad', k < 0.35); cls(q.e, 'rel', m.rel > 0);
    });
  };
  EN.face = (sk) => (sk && sk.id === SK && EN.is() ? { icon: EN.cur().icon, n: EN.cost(EN.cur().id) } : null);

  // ---- kept through a save: plain numbers only ----
  EN.keep = () => { const L = list.filter((m) => m.own && m.world === G.world).map((m) => ({ k: m.k, f: m.f || undefined, p: arr(m.pos), y: r3(m.yaw), l: m.len || undefined, up: m.up || undefined, c: m.spent, h: Math.round(m.hp), g: m.gun || undefined })); return L.length ? { a: G.game.area, l: L } : undefined; };
  let backL = null;
  EN.back = function (o) { backL = o && Array.isArray(o.l) ? o : null; };
  function restore() {
    const o = backL; if (!o || G.game.state !== 'playing' || !G.world) return; backL = null; if (o.a !== G.game.area) return;
    for (const d of o.l.slice(0, 12)) if (d && EN.BY[d.k] && Array.isArray(d.p) && d.p.length === 3 && d.p.every(Number.isFinite)) { const m = EN.make(d); if (m && EN.tell) EN.tell('add', m); }
  }

  // ---- each frame (classes.js CL.tick) ----
  let numT = 0;
  EN.tick = function (dt) {
    const p = P(); if (!p) return; const area = G.game.area;
    EN.hookShots();
    if (G.mHoldUse !== holdUse) { prevHold = G.mHoldUse; G.mHoldUse = holdUse; }
    if (EN.is()) {
      restore();
      const s = S(); if (s.enA !== area && G.game.state === 'playing') { const L = list.filter((m) => m.own && m.area !== area && m.cs === p._cs); let v = 0; for (const m of L) v += EN.recover(m, true); if (v > 0) G.ui.toastSmall(`⚙️ 機械を回収　スクラップ+${v}`); s.enA = area; if (p.has('en_stock')) EN.gain(60); }
    }
    for (const m of list.slice()) if (m.area !== area || m.world !== G.world || (m.own && !EN.is())) drop(m, 'gone');
    for (let i = pend.length - 1; i >= 0; i--) { const q = pend[i]; q.t -= dt; if (p.dead || q.area !== area) { pend.splice(i, 1); EN.add(q.d.c); } else if (q.t <= 0) { pend.splice(i, 1); land(q.d); } }
    if (list.length) {
      numT -= dt; const re = numT <= 0; if (re) numT = 0.5;
      for (const m of list.slice()) {
        if (m.gone) continue; if (re && m.own) numbers(m); if (re) lift(m);
        ride(m, dt); if (m.gone) continue; if (m.own && skm().x_mend && m.hp < m.max) m.hp = Math.min(m.max, m.hp + m.max * 0.02 * dt);
        if (m.k === 'gun') gunTick(m, dt); if (m.k === 'supply' && m.f === 'fence' && !m.foe) coil(m, dt); if (pulls(m) && !m.foe) magnetTick(m, dt); else if (m.k === 'magnet') m.t -= dt;
      }
      fences(dt); pads(dt); block(); bumps();
    }
    supplies(dt);
    if (FX().tick) FX().tick(dt, list);
    if (EN.sync) EN.sync(dt);
    EN.hud(dt);
  };
  EN.reset = function () { EN.letGo(); pend.length = 0; hop = null; for (const m of list.slice()) if (m.own) drop(m, 'gone'); backL = null; upAge = 9; noteT = 0; hold = null; EN._foc = null; };
  // (助走台 and the rest hold their own: nothing to undo)
})();
