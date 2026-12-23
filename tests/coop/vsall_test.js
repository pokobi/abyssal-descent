'use strict';
// Does everything a run can bring to a fight between two players work on the other one? Every skill, ultimate, throwable, gun and blade, every boon and
// every upgrade of a skill, set off on the rival (versus.js: a foe that is a guardian to what asks, held and thrown as a player is) and again on a
// stand-in for a guardian, who stands in the same place; the skills also on a common foe, for what holds one. What works on a guardian works on the
// rival; what holds a common foe holds the rival; what is set down or called up hits one who runs about. Then two players: the turret and the raised
// on one who runs, the decoy that draws them off, the one nobody sees. And what a boon does as an area begins, at the beginning of each bout; what a
// pact costs its holder.
//   node tests/coop/vsall_test.js [part ...]      parts: skills boons upgrades moving kill open two (all of them if none is named; about 10 min)
//   VSALL=text: only the names with that in them, told in full
const R = require('./vs_rig');

// ---------------------------------------------------------------- put into the page
const PAGE = function setup() {
  const GM = G.game, P = G.player, C = G.combat, A = G.abilities, I = G.input, E = G.enemies, SC = G.SkillCast, VX = G.vfx, W = G.weapons, K = G.Coop, VC = window.__vc, RL = G.RunLog;
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const T = (window.__a = { cond: 'rival', rec: null, foe: null, aim: true, head: false, dist: 4.5, prox: null });
  const w = G.world, cx = w.W / 2, cz = w.D / 2, free = (y) => { for (let x = cx - 12; x < cx + 12; x += 4) for (let z = cz - 28; z < cz + 12; z += 4) if (!w.boxFree(x, y + 0.1, z, x + 4, y + 6, z + 4)) return false; return true; }, Y = [120, 200, 300, 450, 700].find(free) || 120, // (clear of what stands that high in a hall: a body let go in it is pushed out)
     home = V(cx, Y, cz + 6);
  w.addCollider(cx - 30, Y - 1, cz - 40, cx + 30, Y, cz + 30, { surf: 'stone' });
  w.fireY = 0; w.fireRects = []; // (what stands high in a guardian's room is on fire: not this)
  const bot = T.bot = () => G.Dev.versus.bots()[0], rival = () => K.VS.rival();
  T.V = V; T.home = home; T.Y = Y;
  GM.dev = Object.assign(GM.dev || {}, { god: false, speed: 1 });
  // ---- what is sent to the machine
  const net = K.net, s0 = net.send; net.send = function (id, m) { if (m && m.t === 'vsh' && T.rec && T.cond === 'rival') { for (const h of m.h) hit(h[2], h[0], h[1], h[4]); for (const c of m.c) cc(c[0], c.slice(1)); } return s0.apply(this, arguments); };
  const r1 = (v) => Math.round(v * 10) / 10;
  function hit(key, d, src, head) { const q = T.rec.k[key] || (T.rec.k[key] = { n: 0, d: 0, src: {}, hd: 0 }); q.n++; q.d = r1(q.d + d); q.src[src] = (q.src[src] || 0) + 1; if (head) q.hd++; }
  function cc(k, a) { const m = T.rec.cc; if (k === 'pl') { const q = m.pl || (m.pl = [0, 0, 0]); for (let i = 0; i < 3; i++) q[i] = r1(q[i] + a[i]); return; } const v = k === 'kn' ? Math.hypot(a[0], a[1], a[2]) : a.length > 1 ? a : a[0]; const q = m[k] || (m[k] = []); if (q.length < 6) q.push(Array.isArray(v) ? v.map(r1) : r1(v)); else m[k + '#'] = (m[k + '#'] || 6) + 1; }
  // ---- what is done to the stand-in
  let depth = 0;
  const de = C.damageEnemy; C.damageEnemy = function (e, a, i) {
    if (!T.rec || e !== T.foe || T.cond === 'rival') return de.apply(this, arguments);
    const h = e.hp, src = (i && i.src) || 'bullet'; e._hin = (e._hin || 0) + 1; const lost0 = e._lost || 0;
    const r = de.apply(this, arguments); e._hin--;
    const inner = (e._lost || 0) - lost0, d = h - e.hp - inner; if (d > 0) { hit(String(RL.key(i || {}, src) || 'o:'), d, src, i && i.head); e._lost = (e._lost || 0) + d; }
    return r;
  };
  // one frame; the body kept where it was put
  const DT = 1 / 60;
  T.keep = true;
  T.step = (n) => {
    for (let i = 0; i < n; i++) {
      const b = bot(), at = T.at; T.n = (T.n || 0) + 1; const mv = T.mv ? T.mv(T.n / 60) : null; if (mv) { at.x += mv.x / 60; at.z += mv.z / 60; }
      if (GM.state !== 'playing') { G.ui.clearScreen(); GM.state = 'playing'; }
      if (!T.mortal) { P.hp = P.stats.maxHp; P.dead = false; }
      if (T.cond === 'rival') { if (T.keep) { b.pos.copy(at); if (mv) b.vel.set(mv.x, 0, mv.z); else b.vel.set(0, 0, 0); b.mv.set(0, 0, 0); b.gnd = true; } b.hp = b.max; b.dead = false; b.safe.copy(at); }
      else {
        b.pos.set(cx + 28, Y, cz + 28); b.vel.set(0, 0, 0); b.safe.copy(b.pos);
        const f = T.foe; if (f) {
          if (T.rec) {
            const s = f.st, o = f._o || (f._o = {}), m = T.rec.cc;
            for (const [k, kk] of [['stun', 'st'], ['frozen', 'fz'], ['root', 'rt'], ['fear', 'fear'], ['slow', 'slow'], ['shellSlow', 'ssl'], ['elSlow', 'esl'], ['mark', 'mark'], ['vuln', 'vuln'], ['bane', 'bane'], ['brittle', 'brittle'], ['net', 'net'], ['bslow', 'bslow'], ['nails', 'nails'], ['leak', 'leak'], ['burn', 'bn'], ['poison', 'po']]) { if ((s[k] || 0) > (o[k] || 0) + 0.05) cc(kk, [s[k]]); o[k] = s[k] || 0; }
            const v = f.vel, l = Math.hypot(v.x, v.y, v.z); if (l > 0.05) cc('kn', [v.x, v.y, v.z]);
            const d = f.pos.clone().sub(at); if (T.keep && d.length() > 0.004) cc('pl', [d.x, d.y, d.z]);
          }
          if (T.keep) { f.pos.copy(at); f.vel.set(0, 0, 0); }
          f._raise = true; f.hp = f.maxHp; f._lost = 0; f._raise = false;
        }
      }
      if (T.aim) { const t = T.cond === 'rival' ? (T.head ? rival().hitW[0].w : rival().hitW[1].w) : T.foe ? (T.head ? headOf(T.foe) : T.foe.centerPos()) : null; if (t) { const ex = P.pos.x, ey = P.pos.y + P.eyeH, ez = P.pos.z, dx = t.x - ex, dz = t.z - ez; P.yaw = Math.atan2(-dx, -dz) + (T.off || 0); P.pitch = T.pitch !== undefined ? T.pitch : Math.atan2(t.y - ey, Math.hypot(dx, dz)); } }
      if (T.each) T.each();
      VC.step(1);
    }
  };
  const headOf = (e) => { const h = e.hitW && e.hitW.find((q) => q.part === 'head'); return h ? h.w.clone() : e.centerPos().add(V(0, 0.6, 0)); };
  T.headOf = headOf;
  // everything of the last one gone, whole again; cond: 'rival' | 'boss' | 'foe'
  T.clean = (cond, dist) => {
    T.rec = null; T.each = null; W.bees.length = 0; T.head = false; T.pitch = undefined; T.off = 0; T.keep = true; T.mortal = false; T.mv = null; T.n = 0; T.dist = dist || 4.5; T.cond = cond;
    I.clear(); for (const k in I.keys) I.keys[k] = false; I.mouse = [false, false, false, false, false]; SC.putAway(); G.CastAnim.stop(); for (const z of C.zones.slice()) VX.zoneEnd(z);
    P.meleeMode = false; P.stopActions('bout'); if (P.grapple.state !== 'none') P.detachGrapple(false);
    if (A.clearUltAuras) A.clearUltAuras(); C.clear(); VX.clear(); A.tasks.length = 0; A.flows.length = 0; A.charge = null; A.guard = null; A.bastTook = 0;
    GM.chronoT = 0; GM.slows.length = 0; GM.enemyTimeScale = 1; if (G.Rift) G.Rift.clear(); K.VS.cc.clear();
    for (const id of [...P.temps.keys()]) C.untemp(id); P.temps.clear(); P.buffs.clear(); P.buffState = {}; P._skm = null;
    for (const k of ['wardT', 'bladesT', 'invisT', 'smokeT', 'healZoneT', 'dragT', 'pullT', 'gravFreeAt', 'pileLandT', 'pileCd', 'grappleCd', 'os', 'invulnT']) P[k] = 0; P.tShields = []; P.st = {}; P.pileState = null; P.elFrozen = 0;
    const R = rival(); for (const e of E.list.slice()) if (e !== R) { e.alive = false; if (e.remove) e.remove(); } E.list.length = 0; T.foe = null;
    P.recalc(); P._skm = null;
    P.pos.copy(home); P.vel.set(0, 0, 0); P.grounded = true; P.sliding && P.endSlide && P.endSlide(); P.crouching = false; P.sprinting = false;
    T.at = V(home.x, Y, home.z - T.dist);
    const b = bot(); b.max = 10000; b.hp = b.max; b.dead = false; b.stun = b.fz = b.root = 0; b.grace = 0; b.hl = null; b.slow = []; b.slT = 0; b.burn = b.psn = null; b.inv = 0; b.cr = false; b.cast = null;
    if (cond === 'rival') { E.list.push(R); b.pos.copy(T.at); b.vel.set(0, 0, 0); G.Elem.wipe ? G.Elem.wipe(R) : 0; R.st = {}; R.au = null; R.defDown = null; for (const k of Object.keys(R)) if (/^_(tf|rx|tm|sk|sl|xr|el|ice|hoar|blade|conc|pin|shred|fray|crown|gx|hv|nail)/.test(k)) delete R[k]; R._was = {}; R._sent = {}; R._hl = 0; R._hlAt = null; R._acc = 0; }
    else {
      b.pos.set(cx + 28, Y, cz + 28);
      const e = T.foe = E.spawn(G.ENEMY_BY_ID.skeleton_normal, R.level, T.at.clone(), { noLoot: true, noSplit: true }); e.spawning = false; e.noReward = true; e.mut = null; e.maxHp = e.hp = 100000; e.shield = e.maxShield = 0; e.pileRes = 0; e.elRes = null; if (cond === 'boss') e.boss = true; e.elite = false; e.def = Object.assign({}, e.def, { undead: false });
      const uh = e.updateHits; e.pos.copy(T.at); e.update = function (dt) { C.updateStatus(this, dt); this.model.group.position.copy(this.pos); uh.call(this); };
      const die = e.die; e.die = function () { T.killed = (T.killed || 0) + 1; return false; }; void die;
    }
    T.step(cond === 'rival' ? 45 : 8); P.pos.copy(home); P.vel.set(0, 0, 0);
  };
  T.begin = (seed) => { VC.random(seed || T.seed || 7); T.killed = 0; T.heal0 = 0; T.rec = { k: {}, cc: {} }; if (T.foe) { T.foe._o = {}; } };
  T.done = () => { T.step(4); const r = T.rec; T.rec = null; if (T.killed) r.killed = T.killed; return r; };
  T.click = (n) => { I.mpressed[0] = true; I.mouse[0] = true; T.step(n || 1); I.mouse[0] = false; I.mreleased[0] = true; T.step(1); };
  T.key = (code, n) => { I.pressed[code] = true; I.keys[code] = true; T.step(n || 4); I.keys[code] = false; I.released[code] = true; T.step(1); };
  T.shoot = (sec) => { const n = Math.round(sec * 60); for (let i = 0; i < n;) { I.mpressed[0] = true; I.mouse[0] = true; T.step(24); I.mouse[0] = false; I.mreleased[0] = true; T.step(4); i += 28; const g = P.weapon; if (g && !P.meleeMode && !g.reloading && !W.isHeat(g)) g.mag = Math.max(g.mag, W.stats(g).mag); if (g) { g.heat = 0; g.overheat = 0; } } };
  T.gun = (id) => { const g = W.make(id); P.weapons[0] = g; P.wIdx = 0; P.meleeMode = false; W.equip(true); g.mag = W.stats(g).mag; W.switchT = 0; T.step(20); return g; };
  T.blade = (id) => { P.melee = W.makeMelee(id); P.meleeMode = true; W.melee.equip(false); T.step(30); };
  const wav = T.WAY = { side: (t) => V((Math.floor(t / 1.1) % 2 ? -1 : 1) * 5.6, 0, 0), ring: (t) => V(Math.cos(t * 1.4) * 5.6, 0, Math.sin(t * 1.4) * 5.6), jitter: (t) => { const k = Math.floor(t / 0.45), h = Math.sin(k * 91.7) * 43758.5; const a = (h - Math.floor(h)) * 6.283; return V(Math.cos(a) * 5.2, 0, Math.sin(a) * 5.2); } }; void wav;
  // a boon (or several) put on
  T.boon = (...ids) => { for (const id of ids) P.buffs.set(id, 1); P._skm = null; P.recalc(); P._skm = null; };
  const SHOOT = { cloak: 1, overdrive: 1, ricostorm: 1, berserk: 1, sk_shadow: 1, warcry: 1, mark: 1, ult_berserk: 1, ult_armory: 1, ult_shadow: 1, ult_godfall: 1, ult_mark: 1 }, HURT = { thornarmor: 1, sk_scale: 1, ult_bastion: 1 }, MELEE = { ult_titan: 1 }, LONG = { ult_mark: 70 };
  // a blow of the other's on you
  T.hurt = (d) => { if (T.cond === 'rival') K.hear(1, { t: 'vsh', n: K.VS.S.n, to: 0, i: 1, h: [[d * 10, 'melee', 'w:m_knife', 0, 0, 0]], c: [] }); else C.damagePlayer(d, { src: 'melee', attacker: T.foe, pos: T.foe.centerPos() }); };
  // a skill set off by its key; what is set on the floor put there, what is held in the hand loosed
  T.cast = (id, sec) => {
    const ult = !!G.SKILL_BY_ID[id].ult, i = ult ? 0 : 1, sk = A.makeSlot(id); sk.cd = 0; if (sk.maxCharges) sk.charges = sk.maxCharges; P.skills[i] = sk; const code = G.BIND['skill' + (i + 1)][0];
    T.key(code, LONG[id] || 4);
    let n = 2;
    if (id === 'sk_wire') { T.pitch = -Math.atan2(1.62, T.dist); for (const o of [0.36, -0.36]) { T.off = o; T.step(8); T.click(2); T.step(8); } T.off = 0; T.pitch = undefined; }   // (a stake to each side of it)
    for (let k = 0; k < 7; k++) { T.step(12); const S = SC.now(); if (SC.active() && S && S.kind === 'place') T.click(2); else break; }
    if (id === 'ult_barrage') { T.step(24); T.click(2); }
    if (id === 'ult_breach') { T.step(60); T.click(2); }
    if (id === 'ult_bell') { T.step(75); T.key(code, 3); T.step(75); T.key(code, 3); }
    const s = Math.max(1, sec || 6, id === 'ult_barrage' ? 14 : 0); T.went = sk.cd > 0 || (sk.maxCharges && sk.charges < sk.maxCharges);
    if (SHOOT[id]) { T.step(40); T.shoot(Math.min(4, s)); } else if (MELEE[id]) { T.blade('m_katana'); T.shoot(3); } else if (HURT[id]) { T.step(30); for (let k = 0; k < 4; k++) { T.hurt(6); T.step(30); } if (id === 'ult_bastion') { T.key(code, 3); T.step(60); } } else T.step(Math.round(s * 60));
  };
  T.lob = (id) => {
    const d = T.dist; let best = 0, bd = 99; for (let a = -70; a < 40; a += 1) { const r = a * Math.PI / 180, vh = 20 * Math.cos(r), vy = 20 * Math.sin(r) + 8, t = d / vh, y = 1.6 + vy * t - 9 * t * t; if (Math.abs(y - 0.6) < bd) { bd = Math.abs(y - 0.6); best = r; } }
    T.pitch = best; T.step(3); A.releaseGrenade(id); T.step(2); T.pitch = undefined;
  };
  return 1;
};

// ---------------------------------------------------------------- what is set off, and what is asked of it
const FARS = { ult_bandolier: 16, ult_barrage: 19 }; // (thrown: they come down well in front of you)
const W0 = 'starter', LONG = (d) => Math.min(11, Math.max(4, d + 1.5));
const skills = (ids) => [
  ...[...ids.s, ...ids.u].map(([id, d]) => ['s:' + id, `T.gun('${W0}'); T.begin(); T.cast('${id}', ${LONG(d)});`, FARS[id] || 4.5]),
  ...ids.g.map((id) => ['g:' + id, `T.begin(); T.lob('${id}'); T.step(420);`, 7]),
  ...ids.w.map((id) => ['w:' + id, `T.gun('${id}'); T.begin(); T.shoot(2.5); T.step(120);`, 7]),
  ...ids.m.map((id) => ['m:' + id, `T.blade('${id}'); T.begin(); T.shoot(2); { const I = G.input; I.mpressed[2] = true; I.mouse[2] = true; T.step(50); I.mouse[2] = false; I.mreleased[2] = true; T.step(100); }`, 1.9]),
];
// (a boon at work: a gun, a blade, blows taken, a skill; and time for what goes off by itself)
const boons = (ids) => ids.b.map((id) => ['b:' + id, `T.boon('${id}'); T.gun('${W0}'); T.boon('${id}'); T.begin(); T.shoot(1.2); T.head = true; T.shoot(0.4); T.head = false; T.blade('m_katana'); T.shoot(0.9); T.hurt(6); T.step(20); T.hurt(6); T.step(20); T.gun('${W0}'); T.cast('fireball', 1); T.step(150);`, 2.1, ['rival', 'boss']]);
const upgrades = (ids) => ids.a.map((id) => { const all = [...ids.s, ...ids.u], k = all.filter(([s]) => id.startsWith('sk_' + s + '_')).sort((a, b) => b[0].length - a[0].length)[0]; return k ? ['a:' + id, `T.boon('${id}'); T.gun('${W0}'); T.boon('${id}'); T.begin(); T.cast('${k[0]}', ${LONG(k[1])});`, k[0] === 'ult_bandolier' ? 16 : 4.5, ['rival', 'boss']] : null; }).filter(Boolean);
// what is set down, called up, or finds its own way: at one who runs from side to side, and round in a ring
const FINDS = ['turret', 'summon', 'sk_shadow', 'ult_legion', 'blades', 'ult_meteor', 'ult_orbital', 'ult_bladestorm', 'chain'], BFINDS = ['z_wolf', 'z_owl', 'z_storm', 'z_blades', 'z_myth'];
const ROUND = /blades/; // (they turn about you: it has to come by)
const moving = (ids) => [
  ...[...ids.s, ...ids.u].filter(([id]) => FINDS.includes(id)).map(([id, d]) => ['s:' + id, `T.gun('${W0}'); T.begin(); T.cast('${id}', ${Math.max(8, LONG(d))});`, ROUND.test(id) ? 2.6 : 7, ['rival', 'rival:side', 'rival:ring']]),
  ...ids.b.filter((b) => BFINDS.includes(b)).map((id) => ['b:' + id, `T.boon('${id}'); T.gun('${W0}'); T.boon('${id}'); T.begin(); T.step(900);`, ROUND.test(id) ? 2.6 : 7, ['rival', 'rival:side', 'rival:ring']]),
];
// a blow given back is measured by the blow taken, which is ten times as large here, health being shown so
const BACK = /thornarmor|sk_scale|ult_bastion|d_thorns/, DOT = { 'd:burn': 'bn', 'd:poison': 'po', 'd:bleed': 'bl' };
const flat = (r) => { const o = {}; for (const [k, q] of Object.entries((r && r.k) || {})) if (!DOT[k]) o[k] = q.d; return o; }, sum = (o) => Object.values(o).reduce((a, b) => a + b, 0);
const most = (a) => Math.max(0, ...[].concat(a || []).map((v) => (Array.isArray(v) ? Math.max(...v.map(Math.abs)) : Math.abs(v))));
// '' if all is well with it
function wrong(id, r) {
  const V = r.rival, B = r.boss, F = r.foe; for (const c in r) { if (r[c].err) return c + ': ' + r[c].err; if (r[c].errs) return c + ': ' + r[c].errs[0]; }
  if (!B) { const s = sum(flat(V)); for (const c of ['rival:side', 'rival:ring']) { const m = sum(flat(r[c])); if (!(s > 0) || m < s * (ROUND.test(id) ? 0.01 : 0.25)) return `${c}: ${m.toFixed(0)} of the ${s.toFixed(0)} it deals to one who stands`; } return ''; }
  const v = flat(V), b = flat(B), tv = sum(v), tb = sum(b);
  if (tb > 15 && !(tv >= tb * 0.3)) return `deals ${tv.toFixed(0)}, ${tb.toFixed(0)} to a guardian`;
  if (tb > 15 && tv > tb * (BACK.test(id) ? 16 : 3.6)) return `deals ${tv.toFixed(0)}, only ${tb.toFixed(0)} to a guardian`;
  for (const k in b) if (!(k in v) && b[k] > Math.max(6, tb * 0.03)) return `${k} deals nothing (${b[k].toFixed(0)} to a guardian)`;
  for (const k in DOT) if (B.k[k] && !V.cc[DOT[k]]) return `${k} does not take`;
  if (F) {
    const f = F.cc, c = V.cc;
    for (const [k, min, any] of [['rt', 0.3, ['rt']], ['st', 0.3, ['st', 'tm']], ['fz', 0.3, ['fz']], ['slow', 0.3, ['sl', 'rt', 'tm']], ['kn', 1.2, ['kn', 'pl', 'hl']]]) if (most(f[k]) >= min && !any.some((q) => c[q])) return `${k} (${most(f[k])}) holds a common foe, not the rival`;
    if (f.pl && Math.hypot(...f.pl) > 1.5 && !c.pl && !c.kn && !c.hl) return 'draws a common foe, not the rival';
  }
  return '';
}

(async () => {
  const H = await R.begin(), fails = [], P = [], want = process.argv.slice(2), only = process.env.VSALL || '', does = (k) => !want.length || want.includes(k);
  const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
  try {
    if (['skills', 'boons', 'upgrades', 'moving'].some(does)) {
      for (let i = 0; i < 4; i++) { const p = await R.open(H); await p.bout({ ai: 'still' }); await p.eval(`(${PAGE})(); { const T = window.__a; T.clean('rival', 4.5); T.gun('${W0}'); T.begin(); T.shoot(1); T.done(); } 1`); P.push(p); }
      const ids = await P[0].J("({ s: G.SKILLS.filter((s) => !s.ult).map((s) => [s.id, (s.p && s.p.dur) || 0]), u: G.ULTS.map((s) => [s.id, (s.p && s.p.dur) || 0]), g: G.ITEMS.filter((i) => i.cat === 'grenade').map((i) => i.id), w: G.WEAPONS.map((w) => w.id), m: G.MELEE.map((m) => m.id), b: G.BUFFS.filter((b) => !b.id.startsWith('sk_')).map((b) => b.id), a: G.BUFFS.filter((b) => b.id.startsWith('sk_')).map((b) => b.id) })");
      const one = async (p, [id, js, dist, conds], seed) => {
        const r = {}; for (const c of conds || ['rival', 'boss', 'foe']) { const e0 = p.errs.length, [cond, way] = c.split(':');
          try { r[c] = JSON.parse(await p.eval(`(() => { const T = window.__a; T.seed = ${seed}; T.clean('${cond}', ${dist}); T.mv = ${way ? `T.WAY['${way}']` : 'null'}; ${js} return JSON.stringify(T.done()); })()`)); } catch (e) { r[c] = { err: String(e.message).slice(0, 300) }; }
          if (p.errs.length > e0) r[c].errs = p.errs.slice(e0, e0 + 2).map((q) => q.slice(0, 300)); }
        return r;
      };
      for (const [name, list] of [['skills', skills], ['boons', boons], ['upgrades', upgrades], ['moving', moving]]) {
        if (!does(name)) continue; const t0 = Date.now(), Q = list(ids).filter((j) => j[0].includes(only)), n = Q.length, bad = []; let dealt = 0;
        // (what goes by chance has three goes at it: another throw of the dice each)
        await Promise.all(P.map(async (p) => { while (Q.length) { const j = Q.shift(); let w = '', r; for (const seed of [7, 19, 53]) { r = await one(p, j, seed); w = wrong(j[0], r); if (!w) break; } if (sum(flat(r.rival)) > 0) dealt++; if (w) { bad.push(j[0] + ' - ' + w); console.log('      ' + j[0] + ' - ' + w); } if (only) console.log('      ' + j[0] + ' ' + JSON.stringify(r)); } }));
        check(n > 0 && !bad.length, `${name}: ${n}, ${dealt} of them deal damage to the rival, ${bad.length} not as they should (${((Date.now() - t0) / 1000).toFixed(0)} s)`);
      }
    }
    if (does('kill')) {
      const HOOKS = `(() => { const T = window.__a, P = G.player, o = new Set(), w0 = console.warn; let now = '', n = 0;
        console.warn = (...a) => { if (a[0] === 'buff') o.add(now + ': ' + a.slice(1).map((q) => (q && q.message) || String(q)).join(' ').slice(0, 160)); else w0(...a); };
        try { for (const b of G.BUFFS) for (const k of Object.keys(b.hooks || {})) { now = b.id + ' ' + k; n++; T.clean('rival', 3); T.gun('${W0}'); T.boon(b.id); T.begin(); const e = G.Coop.VS.rival(), pos = P.pos.clone();
          const c = { e, pos, dmg: 50, r: 4, head: true, crit: true, src: 'bullet', heavy: true, amount: 5, value: 5, id: 'g_frag', skill: { id: 'fireball', def: G.SKILL_BY_ID.fireball, cd: 5, lv: 1 }, bonus: 0, mul: 1, add: 0, overkill: 5, weapon: P.weapon, info: { src: 'bullet', pos }, point: pos.clone(), dir: P.forward(), attacker: e, taken: 5 };
          for (let i = 0; i < (k === 'tick' ? 40 : 1); i++) G.buffs.emit(k, k === 'tick' ? 0.05 : c); T.step(2); }
        } catch (x) { o.add(now + ' throws ' + String(x).slice(0, 160)); } finally { console.warn = w0; } return JSON.stringify([n, [...o]]); })()`;
      const p = P[0] || await R.open(H); if (!P[0]) { await p.bout({ ai: 'still' }); await p.eval(`(${PAGE})(); 1`); P.push(p); }
      // 鉄鎖: it is set down in front of you, never past you, from near and from far (its radius and 1.2 m between the two); nearer than that, let be
      const L = JSON.parse(await P[0].eval(`(() => { const T = window.__a, P = G.player, o = []; for (const d of [1.4, 3, 8, 15, 21]) { T.clean('rival', d); T.keep = false; const b = T.bot(); let near = 99; T.each = () => { near = Math.min(near, P.pos.z - b.pos.z); }; T.begin(); T.cast('anchorstorm', 2); o.push([d, +(P.pos.z - b.pos.z).toFixed(2), +near.toFixed(2)]); } return JSON.stringify(o); })()`));
      check(L.every(([d, end, near]) => (d < 1.65 ? Math.abs(end - d) < 0.3 : Math.abs(end - 1.65) < 0.3 && near > 1.35)), `a chain sets it down in front of you: [from, at last, at the nearest] ${JSON.stringify(L)}`);
      // what draws a foe to its middle draws the rival there: set down 3 m to its side ([kind, how far it is from the middle at last])
      const Z = JSON.parse(await P[0].eval(`(() => { const T = window.__a, C = G.combat, o = []; for (const [k, sec] of [['gravity', 1.5], ['whirl', 3], ['grasp', 3]]) { T.clean('rival', 8); T.keep = false; T.aim = false; const b = T.bot(), pt = b.pos.clone(); pt.x += 3; const z = C.zone(pt.clone(), 5, sec, k, 1); if (k === 'grasp') G.abilities.fullB.drag(z); T.step(sec * 60 + 12); T.aim = true; o.push([k, +Math.hypot(b.pos.x - pt.x, b.pos.z - pt.z).toFixed(2)]); } return JSON.stringify(o); })()`));
      check(Z.every(([k, l]) => l < 1.6), `what draws in draws it to the middle ${JSON.stringify(Z)}`);
      const hk = JSON.parse(await p.eval(HOOKS)); check(hk[0] > 150 && !hk[1].length, `${hk[0]} hooks of the boons run without a fault ${hk[1].slice(0, 6).join(' | ')}`);
      const r = JSON.parse(await p.eval(`(() => { const T = window.__a, P = G.player, K = G.Coop, run = G.game.run; T.clean('rival', 4.5); T.boon('k_shield'); T.gun('${W0}'); T.boon('k_shield'); T.boon('k_speed'); T.begin(); T.shoot(0.5);
        P.os = 0; const c = run.coins, k = run.kills; K.hear(1, { t: 'vsd', n: K.VS.S.n, i: 1, by: 0, k: 'w:${W0}' }); return JSON.stringify([P.os, P.temps.has('k_speed'), run.coins - c, run.kills - k]); })()`));
      check(r[0] > 0 && r[1] && !r[2] && !r[3], `a kill: what it sets off goes off, nothing is paid or counted ${r}`);
    }
    if (does('open')) {
      const p = await R.open(H); await p.bout({ ai: 'still' });
      await p.eval(`window.__o = { frags: () => G.Inv.pcs(G.player).reduce((a, c) => a + c.items.reduce((b, o) => b + (o.type === 'item' && o.id === 'g_frag' ? o.n : 0), 0), 0) }; __o.n0 = __o.frags(); for (const id of ['o_opening', 'e_stealth', 'd_ward', 'e_bandolier']) G.player.buffs.set(id, 1); G.player.recalc(); 1`);
      // (to the first frames of the bout after this one)
      const next = () => p.J(`(() => { const S = G.Coop.VS.S, n = S.n; for (let i = 0; i < 60 * 90; i++) { G.player.hp = G.player.stats.maxHp; if (G.game.state !== 'playing' && S.ph !== 'rest') { G.ui.clearScreen(); G.game.state = 'playing'; }
        if (S.n === n && S.ph === 'fight') { const r = G.Coop.VS.rival(); if (r) G.combat.damageEnemy(r, 1e7, { src: 'bullet' }); } if (S.ph === 'rest') G.Coop.VS.sayReady(); __vc.step(1); if (S.n > n && S.ph === 'fight') break; }
        const P = G.player; return { n: S.n - n, ph: S.ph, horn: P.temps.has('o_opening'), hid: P.temps.has('e_stealth'), os: P.os, frags: __o.frags() - __o.n0 }; })()`);
      for (const k of ['second', 'third']) { const r = await next(); check(r.n === 1 && r.ph === 'fight' && r.horn && r.hid && r.os >= 30 && r.frags === 1, `the ${k} bout begins with what an area's beginning brings, one grenade more and no more than one ${JSON.stringify(r)}`); }
      const c = await p.J(`(() => { const P = G.player, C = G.combat, b = G.Dev.versus.bots()[0], e = G.Coop.VS.rival(), two = G.BUFFS.find((q) => q.mods && q.mods.enemyHp > 0 && !q.curse), v = two.mods.enemyHp, m0 = Math.random; P.buffs.clear(); P.temps.clear(); P.buffs.set(two.id, 1); Math.random = () => 0.99;
        const deal = () => { P.recalc(); b.max = 1e6; b.hp = 1e6; e._acc = 0; C.damageEnemy(e, 1000, { src: 'bullet', noBuffs: true }); __vc.step(20); return 1e6 - b.hp; }; const a = deal(); two.mods.enemyHp = 0; const z = deal(); two.mods.enemyHp = v; Math.random = m0;
        const shot = (f) => { G.Coop.players.get(e.rid)._vf = f; return C.spawnProjectile({ kind: 'orb', pos: P.chestPos(), vel: new THREE.Vector3(0, 0, -20), owner: 'player', dmg: 1, radius: 0.1, life: 1, info: { src: 'skill' } }).rate || 1; };
        return { id: two.id, k: z / a, v, slow: shot(0), fast: shot(1), two: shot(2) }; })()`);
      check(Math.abs(c.k - 1 - c.v) < 0.03, `one who holds ${c.id} deals less by what its foes have more ${JSON.stringify(c)}`); check(c.slow === 1 && Math.abs(c.fast - 1.25) < 1e-6 && Math.abs(c.two - 1.5625) < 1e-6, 'what is shot at a holder of the pact of fangs comes faster');
      check(!p.errs.length, 'no errors ' + p.errs.slice(0, 3).join(' | ').slice(0, 400)); await p.close();
    }
    for (const p of P) await p.close();
    if (does('two')) await two(H, check);
  } finally { H.end(); }
  console.log(fails.length ? `\nCOOP VERSUS ALL TEST FAILED (${fails.length})` : '\nCOOP VERSUS ALL TEST PASSED');
  process.exit(fails.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });

// ---------------------------------------------------------------- two players
async function two(H, check) {
  const [h, g] = await R.two(H), J = (p, e) => p.eval(`JSON.stringify(${e})`).then((s) => JSON.parse(s || 'null'));
  // (the host's: how often what it has set down or called up strikes. __w.way of the guest: how it runs)
  for (const p of [h, g]) await p.eval(`(() => { const P = G.player, C = G.combat, w = window.__w = { way: 0, hits: 0, shots: 0, lob: 0, felt: 0, t: 0, at: null }, d0 = C.damageEnemy, s0 = C.spawnProjectile, u0 = P.update, h0 = G.RunLog.hurt;
    G.RunLog.hurt = function () { w.felt++; return h0.apply(this, arguments); };
    C.damageEnemy = function (e, a, i) { const r = d0.apply(this, arguments); if (e && e.rival && r > 0 && i && (i.src === 'ally' || i.src === 'explosion')) w.hits++; if (e && e.rival && r > 0 && i && i.t0) w.lob++; return r; }; C.spawnProjectile = function (q) { if (q && q.info && q.info.src === 'ally') w.shots++; return s0.apply(this, arguments); };
    P.update = function (dt) { const r = u0.apply(this, arguments); if (!this.dead) this.hp = this.stats.maxHp; if (w.at) { w.t += dt; const k = w.way ? Math.abs(((w.t * w.way / 7) % 2) - 1) * 7 - 3.5 : 0; this.pos.set(w.at[0], w.at[1], w.at[2] + k); this.vel.set(0, 0, w.way ? (((w.t * w.way / 7) % 2 + 2) % 2 < 1 ? -w.way : w.way) : 0); } return r; }; return 1; })()`);
  // the host at one side of a free strip, the guest seven metres off, running along it
  const at = await J(h, `(() => { const w = G.world, c = w.arenaCenter; for (let r = 0; r < 26; r += 1) for (let a = 0; a < 24; a++) { const x = c.x + Math.cos(a / 24 * 6.283) * r, z = c.z + Math.sin(a / 24 * 6.283) * r, y = w.floorBelow(x, c.y + 2.5, z); if (y < -20) continue; let ok = true; for (let i = 0; i <= 8 && ok; i++) for (let k = -4; k <= 4 && ok; k++) ok = Math.abs(w.floorBelow(x + i, y + 1, z + k) - y) < 0.1 && w.boxFree(x + i - 0.5, y + 0.12, z + k - 0.5, x + i + 0.5, y + 1.9, z + k + 0.5); if (ok) return [x, y, z]; } return null; })()`);
  check(!!at, 'two players: room to run about'); if (!at) return;
  await h.eval(`__w.at = [${at[0]}, ${at[1] + 0.02}, ${at[2]}]; G.player.yaw = -Math.PI / 2; G.player.pitch = -0.1; 1`); await g.eval(`__w.at = [${at[0] + 7}, ${at[1] + 0.02}, ${at[2]}]; G.player.yaw = Math.PI / 2; G.player.pitch = 0; 1`);
  await h.until(`(() => { const r = G.Coop.VS.rival(); return r && Math.abs(r.pos.distanceTo(G.player.pos) - 7) < 0.6; })()`, 8000).catch(() => {});
  const spot = `new THREE.Vector3(${at[0] + 2}, ${at[1]}, ${at[2]})`, clear = 'G.combat.allies.forEach((a) => { a.t = 0; }); 1';
  // (what the host has set down strikes for s seconds: how many blows, how many shots, what the guest has felt of it)
  const strikes = async (js, s) => { await h.eval(`__w.hits = __w.shots = 0; ${js} 1`); const n0 = await g.eval('__w.felt'); await R.sleep(s * 1000); const r = await J(h, '[__w.hits, __w.shots]'); r.push((await g.eval('__w.felt')) - n0); return r; };
  const turret = `G.combat.spawnTurret(${spot}, 40, 5);`;
  const t0 = await strikes(turret, 4); await g.eval('__w.way = 5.5; 1'); const t1 = await strikes('', 6); await g.eval('__w.way = 7.5; 1'); const t2 = await strikes('', 6);
  check(t0[0] >= 4, `the turret hits one who stands ${t0}`); check(t1[0] >= t1[1] * 0.4 && t1[0] >= 4, `one who runs from side to side ${t1}`); check(t2[0] >= t2[1] * 0.3 && t2[0] >= 3, `and who sprints ${t2}`);
  // the decoy: what is set down turns to it; the blows wear it out
  await g.eval('__w.way = 0; 1'); await R.sleep(600); const cast = async (p, id) => { await p.eval(`(() => { const sk = G.abilities.makeSlot('${id}'); sk.cd = 0; G.player.skills[1] = sk; const c = G.BIND.skill2[0]; G.input.pressed[c] = true; G.input.keys[c] = true; setTimeout(() => { G.input.keys[c] = false; G.input.released[c] = true; }, 60); return 1; })()`); await R.sleep(350);
    await p.eval("(() => { const S = G.SkillCast.now(); if (G.SkillCast.active() && S && S.kind === 'place') { G.input.mpressed[0] = true; G.input.mouse[0] = true; setTimeout(() => { G.input.mouse[0] = false; G.input.mreleased[0] = true; }, 40); } return 1; })()"); await R.sleep(400); };
  await cast(g, 'decoy');
  const lure = await J(h, `(() => { const e = G.combat.prey(${spot}, 32); return e ? [!!e.lure, !!e.rival] : null; })()`), dn = await g.eval('G.combat.decoys.length'); const t3 = await strikes('', 2);
  check(dn > 0 && lure && lure[0] && t3[0] === 0 && t3[1] > 0, `the decoy draws the turret off ${JSON.stringify(lure)} ${t3}`);
  await R.sleep(200); for (const p of [g, h]) await p.eval('G.combat.decoys.forEach((d) => { d.t = 0; }); 1'); await R.sleep(1500);
  // out of sight: nothing finds it till it shoots
  await cast(g, 'cloak'); await h.until('G.Coop.VS.rival().unseen', 3000).catch(() => {}); const un = await h.eval('!!G.Coop.VS.rival().unseen'); await R.sleep(300); const t4 = await strikes('', 1.6), pr = await h.eval(`!!G.combat.prey(${spot}, 32)`);
  check(un && !pr && t4[1] === 0, `unseen: nothing of the other's finds it ${t4}`);
  await g.eval("(() => { const P = G.player, w = P.weapon; P.meleeMode = false; if (w) w.mag = Math.max(w.mag, 5); G.input.mpressed[0] = true; G.input.mouse[0] = true; setTimeout(() => { G.input.mouse[0] = false; G.input.mreleased[0] = true; }, 150); return 1; })()");
  await h.until('!G.Coop.VS.rival().unseen', 3000).catch(() => {}); const t5 = await strikes('', 2.5); check(await h.eval('!G.Coop.VS.rival().unseen') && t5[0] > 0, `it shoots: seen again, and found ${t5}`);
  // the raised, the mines
  await h.eval(clear); await R.sleep(500); await g.eval('__w.way = 5; 1'); await h.eval('__w.hits = __w.shots = 0; 1'); await cast(h, 'summon'); const t6 = await strikes('', 9); check(t6[0] > 0, `the raised strike one who runs ${t6}`); await h.eval(clear);
  await g.eval('__w.way = 0; 1'); await R.sleep(900); const t7 = await strikes(`G.combat.dropMine(new THREE.Vector3(${at[0] + 7}, ${at[1]}, ${at[2]}), 40);`, 2.5); check(t7[0] > 0 && t7[2] > 0, `a mine under its feet goes off ${t7}`);
  // a well of gravity set down 3 m to its side draws it to the middle and holds it there, not to and fro over it (its own page's word, the last second of three)
  await h.eval(clear); await g.eval('__w.at = null; G.player.vel.set(0, 0, 0); 1'); await R.sleep(500);
  await g.eval(`(() => { const P = G.player, w = window.__w; P.pos.set(${at[0] + 6}, ${at[1] + 0.02}, ${at[2] - 1.5}); w.far = []; const u = P.update; w.off = () => { P.update = u; }; P.update = function () { const r = u.apply(this, arguments); w.far.push([performance.now(), Math.hypot(this.pos.x - ${at[0] + 6}, this.pos.z - ${at[2] + 1.5})]); return r; }; return 1; })()`); await R.sleep(700);
  await h.eval(`G.combat.zone(new THREE.Vector3(${at[0] + 6}, ${at[1]}, ${at[2] + 1.5}), 5, 3, 'gravity', 1); 1`); await R.sleep(2900);
  const w1 = await J(g, "(() => { const w = window.__w, t = performance.now(), L = w.far.filter((q) => q[0] > t - 1000).map((q) => q[1]); w.off(); return [+Math.min(...L).toFixed(2), +Math.max(...L).toFixed(2)]; })()"); check(w1[1] < 1.1, `a well of gravity holds it at its middle [${w1}]`);
  await h.eval("G.combat.zones.forEach((z) => { z.t = z.dur; }); 1"); await R.sleep(900); await g.eval(`__w.at = [${at[0] + 7}, ${at[1] + 0.02}, ${at[2]}]; 1`); await R.sleep(500);
  // what takes shots out of the air: a tear between the two, the orbs about it
  await h.eval(clear); await g.eval('__w.way = 0; 1'); await R.sleep(600); const bolts = async () => { await h.eval(`__w.lob = 0; for (let i = 0; i < 24; i++) setTimeout(() => G.combat.spawnProjectile({ kind: 'orb', pos: new THREE.Vector3(${at[0] + 1.2}, ${at[1] + 1.2}, ${at[2]}), vel: new THREE.Vector3(16, 0, 0), owner: 'player', dmg: 3, radius: 0.2, life: 3, info: { src: 'skill', proc: true, t0: 1 } }), i * 90); 1`); await R.sleep(3300); return h.eval('__w.lob'); };
  const b0 = await bolts(); check(b0 >= 20, `bolts across the free strip strike it (${b0} of 24)`);
  await g.eval("G.player.buffs.set('z_orbs', 1); G.player.recalc(); 1"); await h.until('(G.Coop.VS.rival() && G.Coop.players.get(1).ps & 256) > 0', 4000).catch(() => {}); await R.sleep(400);
  const b1 = await bolts(); check(b1 <= b0 - 5, `its orbs take some of them out of the air (${b1})`); await g.eval("G.player.buffs.delete('z_orbs'); G.player.recalc(); 1"); await R.sleep(500);
  await g.eval(`G.abilities.rifts.push({ cuts: [[new THREE.Vector3(${at[0] + 4}, ${at[1] + 1.2}, ${at[2] - 3}), new THREE.Vector3(${at[0] + 4}, ${at[1] + 1.2}, ${at[2] + 3})]], t: 5, dmg: 1, hit: new Map(), area: G.game.area }); 1`); await R.sleep(400);
  const b2 = await bolts(); check(b2 === 0, `a tear it has cut lets none through (${b2})`);
  check(!h.errs.length && !g.errs.length, 'no errors ' + [...h.errs, ...g.errs].slice(0, 3).join(' | ').slice(0, 600));
}
