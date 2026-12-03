'use strict';
// The number curves in one place: how much a rarity makes a weapon, how a skill grows with its level, how the foes and the guardians
// grow area by area, what grows with the area by itself (grenades, boons' flat damage, reactions), and how hard the extra levels are.
// The difficulties only multiply these (runplan.js). Tuned with the numbers rework's measurements (step 0 / 1 of the rework spec).
(function () {
  const N = (G.Nums = {});

  // ---- weapons: strength = the type's base x the rarity's step x the weapon's own flavour (data_weapons.js; the flavours of a rarity average 1).
  // No forging: a weapon is as strong as its rarity says, from the moment it is found.
  N.ARMS = { common: 1, uncommon: 1.3, rare: 1.65, epic: 2.05, legendary: 2.5, mythic: 2.75 };
  N.arms = (rarity) => N.ARMS[rarity] || 1;

  // ---- skills: power at a level (lv 0 = Lv1, the cap Lv15 = 14); every level x1.15 (Lv8 about x2.7, Lv15 about x7.1)
  N.SKILL_STEP = 1.15;
  N.skill = (lv) => Math.pow(N.SKILL_STEP, Math.max(0, lv || 0));

  // ---- foes: health and damage at level L + 1 (the level is the area, plus the difficulty's offset that runplan.js cancels out again)
  N.foeHp = (L) => 1 + 0.04 * L;
  N.foeDmg = (L) => 1 + 0.04 * L;
  // ---- guardians: L = the areas past the 5th
  N.bossHp = (L) => 1.7 * (1 + 0.16 * L);
  N.bossDmg = (L) => 1 + 0.08 * L;

  // ---- what grows with the area by itself: thrown grenades, boons' flat damage, element reactions, damage over time (combat.js C.scale)
  N.depth = (area) => 1 + 0.04 * (Math.max(1, area || 1) - 1);

  // ---- difficulty: the extra levels' strength (health) multiplier; the easy / normal / hard ones are runplan.js DIFFS[..].mul.
  // Lv1 as it was (3), then x1.15 a level: Lv5 about 5.2, Lv10 about 10.6 (it was 3 x 1.5^(Lv-1), about 115 at Lv10)
  N.extraMul = (lv) => 3 * Math.pow(1.15, Math.max(1, lv || 1) - 1);
  // the foes' damage climbs slower than their health: damage multiplier = the health multiplier ^ DMG_EXP (guardians too), so a high
  // level is long fights rather than being dropped by one blow. Below 1 (easy) it stays ^0.8 as it was, so easy keeps its gentleness
  N.DMG_EXP = 0.5;
  N.dmgOf = (mul) => Math.pow(mul, mul > 1 ? N.DMG_EXP : 0.8);
  // ---- the guardians' blows at the top: above the last guardian of extra Lv4 (the knee) a guardian's damage multiplier climbs only
  // BOSS_SOFT of the way, so a big blow missed at extra Lv10 takes about 85-90% of a well-built player's health (150 HP, defence 95)
  // instead of all of it. Below the knee nothing changes (every other difficulty and extra Lv1-4); higher levels still hit harder.
  N.BOSS_SOFT = 0.094;
  N.bossKnee = () => N.dmgOf(N.extraMul(4));
  N.bossBlow = (x) => { const k = N.bossKnee(); return x <= k ? x : k + (x - k) * N.BOSS_SOFT; };
})();
