'use strict';
// node tests/hitheight_check.js [folder] : no browser. A foe's blow that looks only at how far off you are along the floor lands on one
// who flies over it, however high. Every place in the foes' scripts that deals damage is looked at: what decides it (the call it stands in, or
// the words before it) is to ask for a height too, or for a distance through the air. One that is right without it is named below, with why.
const fs = require('fs'), path = require('path'), R = path.resolve(process.argv[2] || path.join(__dirname, '..'));
const J = path.join(R, 'js'), files = fs.readdirSync(J).filter((f) => /^(fboss_|hunt|foe|fieldfoes|nffoes_|boss|multiboss|enemies|arena2|depth|traps|hazards).*\.js$/.test(f));
// a call that deals damage to a player or to an ally of theirs
const DEAL = /(?:this\.hit|hurtPlayer|damagePlayer|H\.hit|hitPlayer|(?<![.\w])hitP)\(/g;
const FLAT = /playerDistH|\bhd\(|hypot|distH/;
const HIGH = /pos\.y\)? ?[<>+-]|\.over\(|feet|felt\(|swept\(|armTouch|raked|inRing|inLane|inFan|pos\.distanceTo|[pP]os\(\)\.distanceTo|H\.over|toT\.y|hitY|reachY|\bdy\b|\byy\b|rel\.y|pAir|sees\(|inSight|centerPos\(\)|segD3|\bv\.y\b|inFall\(|downOn\(/;
// file : words next before the blow : why it is right as it is
const OK = [
  ['fboss_highrise.js', 'const q = this.struck(), d = hd(P.pos, a.c), b = BANDS[ST[live]];', 'struck() is the ball itself gone through the body, feet to head'],
  ['fboss_library.js', 'hit(dmg, src, pos, elem) {', 'the guardian\'s own hit()'],
  ['fboss_pillars.js', 'this.letGo(false); this.pz.mouth = 0;', 'the bite of one its tongue has drawn in'],
  ['fieldfoes_b.js', 'S.done = true; if (S.held) {', 'one it already holds'],
  ['bosses3.js', 'G.fx.flash(q, 0x80c8ff, 60, 0.2, 24)', 'lightning: it comes down from the sky through every height'],
  ['bosses3.js', 'distH(P.pos, c) > this.edgeR()', 'the edge of the arena, at any height'],
  ['bosses4.js', 'const land = () => { B.hit = true;', 'the heights are asked for where land() is called'],
  ['fboss_station.js', 'Math.abs(c.y - q.y) < 1.35) { a.hitP = true;', 'the height is there: of the beam at that place'],
];
let bad = 0, n = 0; const used = new Set();
for (const f of files) {
  const s = fs.readFileSync(path.join(J, f), 'utf8').replace(/\r\n/g, '\n'); let m; DEAL.lastIndex = 0;
  while ((m = DEAL.exec(s))) {
    const c = s.slice(Math.max(0, m.index - 900), m.index), k = Math.max(...['this.area(', 'this.each(', 'E.all(', 'MV.each(', '\n      a_', 'update(e'].map((x) => c.lastIndexOf(x))), w = k >= 0 ? c.slice(k) : c.slice(-420);
    if (!FLAT.test(w)) continue; n++; if (HIGH.test(w)) continue;
    const i = OK.findIndex(([a, b]) => a === f && (w.includes(b) || c.slice(-420).includes(b))); if (i >= 0) { used.add(i); continue; }
    bad++; console.log(`BAD no height: js/${f}:${s.slice(0, m.index).split('\n').length}: ${w.replace(/\s+/g, ' ').slice(-170)}-> ${m[0]}`);
  }
}
console.log(bad ? `HITHEIGHT CHECK FAILED (${bad} of ${n})` : `HITHEIGHT CHECK OK (${n} blows along the floor, each with a height)`); process.exit(bad ? 1 : 0);
