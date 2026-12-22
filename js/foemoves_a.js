'use strict';
// The moves of the foes that had two of their own already (foemoves.js): both plain, but for the miner's charge and the turnkey's locks,
// which are strong ones.
(function () {
  const MV = G.FoeMoves, O = MV.OLD, old = MV.old, sub = MV.sub;
  MV.set('spider', [O.pounce, O.web]);
  MV.set('beetle', [O.charge, O.bite]);
  MV.set('ff_bonecrawler', [sub('fa_bone', 0, 'leap'), sub('fa_bone', 1, 'crawl')]);
  MV.set('ff_crow', [sub('fa_crow', 0, 'peck'), sub('fa_crow', 1, 'spear')]);
  MV.set('ff_dog', [sub('fa_dog', 0, 'bite'), sub('fa_dog', 1, 'vault')]);
  MV.set('ff_ghoul', [sub('fa_ghoul', 1, 'rake'), sub('fa_ghoul', 0, 'drop')]);
  MV.set('ff_robber', [sub('fa_robber', 1, 'lantern'), sub('fa_robber', 0, 'dirt')]);
  MV.set('ff_leech', [old('ambush'), old('slime')]);
  MV.set('ff_voidray', [old('shadowpass'), old('sting')]);
  MV.set('ff_stoker', [old('ladle'), old('cinders')]);
  MV.set('ff_miner', [old('pickstrike'), old('blast', 'b')]);
  MV.set('ff_turnkey', [old('keythrust'), old('lock', 'b')]);
})();
