'use strict';
// The moves of the foes that had two of their own already (foemoves.js): both plain, but for the miner's charge and the turnkey's locks,
// which are strong ones.
(function () {
  const MV = G.FoeMoves, E = G.enemies, O = MV.OLD, old = MV.old, sub = MV.sub;
  MV.set('spider', [O.pounce, O.web]);
  // (the beetle's bite: drawn back on its legs with its jaws wide, then all of it thrown forward as they shut; and settled again)
  const bite = Object.assign({}, O.bite, {
    pose(e, J, q) {
      const w = q.ph ? 0 : MV.ease(q.w * 1.6), k = q.ph ? MV.bump(q.k, 0, 0.05, 0.14, 0.42) : 0, g = q.ph ? 1.15 * (1 - MV.ease(q.k / 0.06)) - 0.3 * k : 0.85 * w;
      q.add(J.body.position, 'z', -0.16 * w + 0.36 * k); q.add(J.body.position, 'y', 0.03 * w - 0.05 * k); q.add(J.body.rotation, 'x', -0.14 * w + 0.12 * k);
      q.add(J.head.rotation, 'x', -0.12 * w - 0.1 * k); q.add(J.head.position, 'z', 0.06 * k);
      J.mand.forEach((m, i) => q.add(m.rotation, 'y', (i ? 1 : -1) * g));
    },
  });
  MV.set('beetle', [O.charge, bite]);
  MV.CLOSE.beetle = [(e) => E.ARM.bite(e) - 0.25, 4];
  MV.set('ff_bonecrawler', [sub('fa_bone', 0, 'leap'), sub('fa_bone', 1, 'crawl')]);
  MV.set('ff_crow', [sub('fa_crow', 0, 'peck'), sub('fa_crow', 1, 'spear')]);
  MV.set('ff_dog', [sub('fa_dog', 0, 'bite'), sub('fa_dog', 1, 'vault')]);
  // (how near each of these comes for its short blow: the fork's, the key's)
  MV.CLOSE.ff_ghoul = [(e) => 2.05 * e.model.scale, 1e9]; MV.CLOSE.ff_turnkey = [(e) => 1.7 * e.model.scale, 4];
  MV.set('ff_ghoul', [sub('fa_ghoul', 1, 'rake'), sub('fa_ghoul', 0, 'drop')]);
  MV.set('ff_robber', [sub('fa_robber', 1, 'lantern'), sub('fa_robber', 0, 'dirt')]);
  MV.set('ff_leech', [old('ambush'), old('slime')]);
  MV.set('ff_voidray', [old('shadowpass'), old('sting')]);
  MV.set('ff_stoker', [old('ladle'), old('cinders')]);
  MV.set('ff_miner', [old('pickstrike'), old('blast', 'b')]);
  MV.set('ff_turnkey', [old('keythrust'), old('lock', 'b')]);
})();
