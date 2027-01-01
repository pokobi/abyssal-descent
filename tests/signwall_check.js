// the signs over the gates turn to face whoever looks: wherever one stands, none of one stands in the wall behind it, and it keeps clear of what is before it.
// usage: node tests/signwall_check.js [field ...]
'use strict';
const S = require('./headless/game.js'), { G, P } = S, AR = G.Areas, V3 = P.pos.constructor, C = G.camera.clone();
const all = Object.keys(G.Run.FIELD_NAME).filter((f) => G.Run.isField(f) && !G.Run.RETIRED.has(f)), pick = process.argv.slice(2), list = pick.length ? pick : all; let bad = 0, n = 0; const sp = { position: new V3(), scale: new V3() };
if (!list.length) { console.log('FAIL no fields found'); process.exit(1); }
for (const f of list) for (const seed of [11, 977]) {
  let w; try { w = S.gen(f, 4, seed, { kind: 'combat' }); S.enter(w); } catch (e) { console.log(`FAIL ${f} ${seed}: ${e.message}`); bad++; continue; }
  let worst = 0, was = 0, moved = 0, least = 1;
  for (const ex of w.exits || []) {
    const sg = AR.signPlace(w, ex), q = AR.signRoom(w, ex.x, sg.y, sg.z, sg.k, 'z', 1);
    for (const [dx, dz] of [[14, 1.5], [-14, 1.5], [20, 4], [-20, 4], [9, 9], [-9, 9], [0, 14], [3, 2]]) {
      C.position.set(ex.x + dx, 1.6, dz); C.lookAt(new V3(ex.x, sg.y, sg.z)); C.updateMatrixWorld(true);
      const r = new V3().setFromMatrixColumn(C.matrixWorld, 0), u = new V3().setFromMatrixColumn(C.matrixWorld, 1), z = AR.signOut(q, C, sp), k = sp.scale.x / (q.hw * 2); n++; least = Math.min(least, k); moved = Math.max(moved, z - sg.z);
      const into = (at, k) => { let m = 0; for (const a of [-1, 1]) for (const b of [-1, 1]) m = Math.max(m, q.wall - (at + (a * r.z * q.hw + b * u.z * q.hh) * k)); return m; };
      worst = Math.max(worst, into(z, k)); was = Math.max(was, into(sg.z, 1));
    }
  }
  const ok = worst < 0.05; if (!ok) bad++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${f} ${seed}: ${(w.exits || []).length} signs, in the wall by ${worst.toFixed(2)} m at the most (hung still: ${was.toFixed(2)}), out by up to ${moved.toFixed(2)}, ${Math.round(least * 100)}% of its size at the least`);
}
console.log(bad ? `${bad} FAILED` : `all good (${n} looks)`); process.exit(bad ? 1 : 0);
