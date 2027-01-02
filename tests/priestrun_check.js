'use strict';
// Runs of a 神官 (js/priest.js) through area after area with no page: every field and kind of area entered, its foes brought down (some under
// アーマーブレイク, the rites and the prayer done on the way), and then the way on - the area cleared, its gates open, the boon's cards up and taken, a
// guardian's 秘伝の書 fallen, read and one of its two learnt, the gate walked into and the next area begun. What keeps one of them from
// happening is said, with what threw on the way that does not throw for a 兵士.
//   node tests/priestrun_check.js [-n 8] [-s 1] [field,field]     -n: how many areas (some ten seconds each)  -s: the first seed     (exit code 0 = all fine)
const { execFile } = require('child_process');
const FIELDS = ['grave', 'gate', 'halls', 'sanctum', 'battlefield', 'plant', 'shaft', 'mine', 'pillars', 'catacombs', 'castle', 'backroom', 'mall', 'hamlet', 'dusk', 'flooded', 'foundry', 'frozen', 'twister', 'jukai', 'station', 'glitch', 'neon', 'highrise'];
FIELDS.push('fightpit', 'snowpeak', 'shroom');
FIELDS.push('library');
const KINDS = ['combat', 'elite', 'combat', 'cursed', 'boss', 'defense'];
const argv = process.argv.slice(2), opt = (k, d) => { const i = argv.indexOf(k); return i < 0 ? d : +argv.splice(i, 2)[1]; };
if (argv[0] !== '--part') {
  const N = opt('-n', 8), S0 = opt('-s', 1), F = argv[0] ? argv[0].split(',') : FIELDS, L = [];
  for (let i = 0; i < N; i++) { const s = S0 + i, kind = KINDS[(s + Math.floor(s / FIELDS.length)) % KINDS.length], f = F[s % F.length]; L.push([kind, f, kind === 'boss' ? [7, 14][s % 2] : [2, 4, 5, 9, 11, 12, 16][s % 7], Math.imul(s, 2654435761) >>> 0]); }
  const fails = [], parts = []; let ok = 0, on = 0;
  for (let i = 0; i < L.length; i += 3) parts.push(L.slice(i, i + 3));
  // (a new process every few areas, two at a time)
  const next = () => {
    const l = parts.shift();
    if (!l) { if (!on) { console.log(`${ok} of ${L.length} areas gone through`); console.log(fails.length ? fails.map((f) => 'FAIL ' + f).join('\n') + `\nPRIESTRUN CHECK FAILED (${fails.length})` : 'PRIESTRUN CHECK PASSED'); process.exit(fails.length ? 1 : 0); } return; }
    on++; execFile(process.execPath, ['--max-old-space-size=1800', __filename, '--part', JSON.stringify(l)], { maxBuffer: 32 << 20, timeout: 900000 }, (e, out, err) => {
      on--; const m = /^PART (.*)$/m.exec(out || '');
      if (!m) fails.push(`${l.map((q) => q.join(' ')).join(', ')}: the process ended (${e && e.code}): ${String(err || out).slice(-400)}`);
      else { const o = JSON.parse(m[1]); ok += o.ok; fails.push(...o.fails); if (process.env.SAY) for (const s of o.say) console.log(s); }
      next();
    });
  };
  next(); next(); return;
}

const H = require('./headless/game.js'), { G, P, ctx, THREE } = H, GM = G.game, PR = G.Priest, C = G.combat, I = G.input;
{ const Q = THREE.Quaternion.prototype; if (!Q.angleTo) Q.angleTo = function (q) { return 2 * Math.acos(Math.min(1, Math.abs(this.x * q.x + this.y * q.y + this.z * q.z + this.w * q.w))); };
  if (!Q.rotateTowards) Q.rotateTowards = function (q, st) { const a = this.angleTo(q); return a ? this.slerp(q, Math.min(1, st / a)) : this; }; }
const fails = [], say = []; let ok = 0;
GM.giveReward = H.giveReward; I.mouse = [false, false, false]; I.mpressed = [false, false, false]; I.exitLock = () => {}; I.requestLock = () => {};
GM.resume = () => { GM.state = 'playing'; };
Object.assign(G.enemies, H.foes); // (the game's own)
let cards = null; G.ui.buffSelect = (c, o) => { cards = { c, o }; }; G.ui.waits = []; G.ui.bannerHold = 0;
const thrown = new Map(), note = (k, e) => { const s = String((e && e.stack) || e).split('\n').slice(0, 3).join(' | ').slice(0, 300); if (!thrown.has(s)) thrown.set(s, k); };
G.fault = note;
// (the game's clock: what waits on a time is done as it comes)
const pump = (ms) => { ctx.NOW += ms; for (let n = 0; n < 2000; n++) { let k = -1; ctx.TM.forEach((t, i) => { if (t[0] <= ctx.NOW && (k < 0 || t[0] < ctx.TM[k][0])) k = i; }); if (k < 0) return; const [t] = ctx.TM.splice(k, 1); try { t[1](); } catch (e) { note('timer', e); } } note('timers', 'they never end: ' + String((ctx.TM[0] || [])[1]).slice(0, 200)); };
const step = (dt) => { pump(dt * 1000); try { GM.step(dt); } catch (e) { if (!/render/.test(String(e.stack).split('\n')[1] || '')) note('step', e); } };
function run(kind, f, n, seed) {
  const name = `${kind} ${f} ${n} ${seed}`, bad = (s) => { fails.push(name + ': ' + s); return false; };
  P.cls = 'priest'; P.resetRun(); P.perks = []; cards = null; ctx.TM.length = 0; thrown.clear();
  const w = H.area(n, kind, f, seed); H.enter(w); GM.state = 'playing'; GM.transitioning = false;
  for (let i = 1; i < 3 && G.Classes.perkDue() > 0; i++) P.perks = P.perks.concat('priest_' + i + 'ab'[seed >> i & 1]);
  if (kind === 'boss') P.pos.copy(GM.hallSpot(w)); // (in at the guardian's door)
  let t = 0, cast = 0; const rites = PR.RITES.map((r) => r.id);
  const until = (max, fn, each) => { for (const e = t + max; t < e; t += 0.05) { if (fn()) return true; if (each) each(); step(0.05); P.hp = P.stats.maxHp; if (P.dead) P.dead = false; if (GM.state === 'dead') GM.state = 'playing'; } return fn(); };
  let k = 0;
  const fight = () => {
    if (++k % 10) return; const L = G.enemies.list.filter((e) => e.alive && !e.ally), O = GM.objective || {};
    PR.choose(rites[cast++ % 4]); PR.add(200); if (P.skills[1]) G.abilities.cast(P.skills[1]);
    for (const a of O.altars || []) if (!a.done) { P.pos.set(a.x, a.y, a.z); break; }
    if (kind !== 'boss') for (const e of L) { if (cast % 2) { try { PR.mark(e, { t: 8, v: 0.2 }); } catch (x) { note('ban', x); } } C.damageEnemy(e, 1e7, { src: 'weapon', pos: e.pos }); }
    // (a guardian: its phases one after another; one that lets nothing through for long is felled)
    if (kind === 'boss') for (const b of G.bosses.all()) if (!b.dead) { for (const q of b.parts) if (q.alive) C.damageEnemy(q, b.maxHp * 0.2, { src: 'weapon', pos: q.pos }); if (!b.dead && t > 40) b.kill(); }
  };
  if (!until(kind === 'defense' ? 240 : 150, () => GM.areaCleared, fight)) { const O = GM.objective || {}; bad(`not cleared: ${O.kind} wave ${O.wave}/${O.waves && O.waves.length}, foes ${G.enemies.list.filter((e) => e.alive).map((e) => e.def && e.def.id).join()}, ${[...thrown].slice(0, 3).join(' ; ')}`); return; }
  const last = kind === 'boss' && G.Run.isLast(n); if (last) { ok++; return; }
  const w0 = G.world, open = (w0.exits || []).filter((e) => e.open).length; if (!open) return bad('no gate opened');
  if (GM.rewardPending) { const r0 = GM.rewardPending.reward; if (!until(12, () => cards)) return bad(`the boon (${r0}) never came up: ${GM.state}`); for (let i = 0; i < 6 && cards; i++) { const q = cards; cards = null; if (!q.c.length) return bad('no cards'); q.o.onPick(q.c[0]); until(3, () => cards || !GM.rewardPending); } if (GM.rewardPending) return bad('the boon is owed still after it was taken'); }
  const due = G.Classes.perkDue();
  if (kind === 'boss') {
    if (!due) return bad('no 秘伝 owed'); if (!until(6, () => G.Tome.pending() > 0 && G.Tome.list.every((q) => q.landed))) return bad('no 秘伝の書');
    for (let i = 0; i < due; i++) {
      const T = G.Tome.list[0]; if (!w0.reachMask) return bad('?'); const had = (P.perks || []).length;
      P.pos.copy(T.pos); P.handsBlocked = () => false; pickPerk = i % 2; if (!G.Tome.pick(T)) return bad('the scroll cannot be picked up: ' + GM.state);
      if (!until(8, () => (P.perks || []).length > had && GM.state === 'playing')) return bad(`the 秘伝 was not learnt (${GM.state}, ${[...thrown].slice(0, 3).join(' ; ')})`); delete P.handsBlocked; until(2, () => false);
    }
    if (G.Classes.perkDue()) return bad('a 秘伝 is owed still');
  }
  const ex = w0.triggers.find((q) => q.kind === 'exit' && q.exit && q.exit.open); if (!ex) return bad('no way through the gate');
  until(3, () => false); P.pos.set((ex.x0 + ex.x1) / 2, 0.1, (ex.z0 + ex.z1) / 2);
  const enter = GM.enterArea; let went = 0; GM.enterArea = function (a, b) { went = a; const F0 = G.Run.field; G.Run.field = () => FIELDS_NEXT[seed % 5]; try { return enter.apply(this, arguments); } finally { G.Run.field = F0; } };
  try { if (!until(6, () => went, () => { P.pos.set((ex.x0 + ex.x1) / 2, 0.1, (ex.z0 + ex.z1) / 2); })) return bad(`the gate does not let you on (${GM.state}, transitioning ${GM.transitioning}, at ${P.pos.toArray().map((v) => v.toFixed(1))} of ${[ex.x0, ex.x1, ex.z0, ex.z1].map((v) => v.toFixed(1))}, a scroll ${G.Tome.mustPick()} ${G.Classes.perkDue()}, a boon ${GM.boonAway().length}${G.Tome.reading ? ', reading' : ''}, ${[...thrown].slice(3, 6).join(' ; ')})`); } finally { GM.enterArea = enter; }
  until(3, () => false); if (GM.area !== n + 1 || G.world === w0) return bad('the next area did not begin'); if (GM.state !== 'playing') return bad('the next area: ' + GM.state);
  ok++; say.push(`${name}: ${t.toFixed(0)} s, ${GM.stage}, faith ${PR.faith().toFixed(0)}, perks ${P.perks}` + [...thrown].slice(0, 6).map(([s, q]) => '\n    ' + q + ' ' + s).join(''));
}
const FIELDS_NEXT = ['grave', 'halls', 'mine', 'castle', 'dusk'];
let pickPerk = 0; { const N = G.NuPick || (G.NuPick = {}); N.perks = (s, n, pick) => { setTimeout0(() => pick(pickPerk)); }; }
function setTimeout0(f) { ctx.setTimeout(f, 200); }
for (const q of JSON.parse(argv[1])) { try { run(...q); } catch (e) { fails.push(q.join(' ') + ': threw ' + String(e.stack).split('\n').slice(0, 4).join(' | ')); } }
console.log('PART ' + JSON.stringify({ ok, fails, say })); process.exit(0);
