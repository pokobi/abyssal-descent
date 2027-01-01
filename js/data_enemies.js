'use strict';
// 15 body plans x 10 variants = 150 monster types (+ special).
(function () {
  // attack kinds: lunge, slash, slam, swoop, pounce, spit, orb, beam, charge, bounce, spore, boulder, dashslash, burrow, support, throw
  const PLANS = [
    { key: 'hound', name: 'ハウンド', icon: '🐺', hp: 55, dmg: 11, speed: 8.2, size: 1.0, attack: 'lunge', range: 2.4, cd: 1.3, minArea: 1, sound: 'snarl', pitch: 1.0, ai: 'flank', h: 1.1, desc: '群れで獲物を囲む四足の魔獣。飛びかかって噛みつき、離れた獲物には駆け抜けざまに牙を立てる。' },
    { key: 'imp', name: 'インプ', icon: '👺', hp: 38, dmg: 9, speed: 6.5, size: 0.75, attack: 'throw', range: 26, cd: 2.0, minArea: 1, sound: 'screech', pitch: 1.4, ai: 'ranged', h: 1.1, desc: '小柄な悪魔。距離を取りながら火の玉を投げつける臆病者。寄られると跳びのいて三発まとめて放つ。' },
    { key: 'skeleton', name: 'スケルトン', icon: '💀', hp: 70, dmg: 14, speed: 4.6, size: 1.0, attack: 'slash', range: 2.3, cd: 1.5, minArea: 1, sound: 'groan', pitch: 1.2, ai: 'melee', h: 1.85, undead: true, desc: '錆びた剣を振るうアンデッドの兵士。間合いの外から踏み込んで突く。盾で身を守る個体もいる。' },
    { key: 'slime', name: 'スライム', icon: '🟢', hp: 85, dmg: 12, speed: 3.6, size: 1.0, attack: 'bounce', range: 5, cd: 2.2, minArea: 1, sound: 'slosh', pitch: 1.0, ai: 'melee', h: 1.1, split: true, desc: '跳ねて押し潰そうとする粘体。膨らんだら弾ける前に離れろ。倒すと小さく分裂する。' },
    { key: 'bat', name: '大コウモリ', icon: '🦇', hp: 34, dmg: 9, speed: 9.5, size: 0.9, attack: 'swoop', range: 2.0, cd: 2.4, minArea: 2, sound: 'screech', pitch: 1.6, ai: 'flyer', flyer: true, h: 0.8, desc: '空を舞い急降下する。離れた獲物には音波を三度続けて放つ。低い障害物は飛び越える。' },
    { key: 'spider', name: '洞窟蜘蛛', icon: '🕷️', hp: 50, dmg: 10, speed: 8.6, size: 0.9, attack: 'pounce', range: 9, cd: 2.0, minArea: 2, sound: 'chitter', pitch: 1.0, ai: 'flank', h: 0.8, web: true, desc: '壁際から素早く飛びかかる。粘着質の糸を吐き動きを鈍らせる。' },
    { key: 'brute', name: 'オーガ', icon: '👹', hp: 260, dmg: 30, speed: 4.2, size: 1.0, attack: 'slam', range: 4.2, cd: 2.6, minArea: 3, sound: 'roar', pitch: 0.8, ai: 'melee', h: 3.0, big: true, desc: '巨体で地面を叩き割る怪物。衝撃波は跳び、薙ぎ払いはしゃがんでかわせ。体から湯気が立てば激怒の前触れ。' },
    { key: 'gargoyle', name: 'ガーゴイル', icon: '😈', hp: 110, dmg: 16, speed: 4.2, size: 1.0, attack: 'rockthrow', range: 26, cd: 3, minArea: 3, sound: 'screech', pitch: 0.7, ai: 'ranged', flyer: true, h: 1.4, desc: '墓地や門に据えられた石の魔物。翼で宙に留まり石の塊を投げつける。石に戻ると刃も弾も通りにくく、解ける時に破片を八方へ飛ばす。' },
    { key: 'beetle', name: '大甲虫', icon: '🪲', hp: 170, dmg: 22, speed: 5.0, size: 1.0, attack: 'charge', range: 16, cd: 3.2, minArea: 4, sound: 'chitter', pitch: 0.6, ai: 'melee', h: 1.3, frontArmor: 0.7, big: true, desc: '正面が硬い甲殻に覆われている。突進は横へ避け、背中を狙え。' },
    { key: 'wraith', name: 'レイス', icon: '👻', hp: 105, dmg: 14, speed: 5.5, size: 1.0, attack: 'orb', range: 28, cd: 2.4, minArea: 4, sound: 'wail', pitch: 1.0, ai: 'ranged', hover: true, h: 2.1, undead: true, blink: true, desc: '漂う亡霊。追尾する呪弾を放ち、瞬間移動で逃げる。獲物の体をすり抜けて生気を奪う。' },
    { key: 'mushroom', name: '胞子キノコ', icon: '🍄', hp: 115, dmg: 8, speed: 3.0, size: 1.0, attack: 'spore', range: 14, cd: 3.0, minArea: 5, sound: 'gurgle', pitch: 0.9, ai: 'ranged', h: 1.6, desc: '歩く茸。毒の胞子を投げ、近づく獲物には周囲へ噴き出す。死ぬと破裂する。' },
    { key: 'golem', name: '岩石ゴーレム', icon: '🗿', hp: 380, dmg: 28, speed: 3.4, size: 1.0, attack: 'boulder', range: 32, cd: 3.4, minArea: 6, sound: 'rumble', pitch: 0.7, ai: 'melee', h: 3.2, big: true, shield: 0.4, desc: '岩の巨人。岩塊を投げつけ、近づけば叩き潰す。小石を吸い寄せて岩の鎧を纏い直す。シールドを持つ。' },
    { key: 'shaman', name: '呪術師', icon: '🧙', hp: 125, dmg: 12, speed: 4.5, size: 1.0, attack: 'support', range: 22, cd: 4.0, minArea: 6, sound: 'groan', pitch: 1.3, ai: 'support', h: 2.0, desc: '仲間を癒しシールドを与える支援役。儀式を終えると周囲の仲間がまとめて強くなる。最優先で倒せ。' },
    { key: 'mantis', name: '大カマキリ', icon: '🦗', hp: 140, dmg: 24, speed: 7.0, size: 1.0, attack: 'dashslash', range: 10, cd: 2.4, minArea: 7, sound: 'hiss', pitch: 1.1, ai: 'flank', h: 2.4, cloak: true, desc: '姿を消して忍び寄り、一瞬で間合いを詰めて斬りつける。離れた獲物には斬撃を飛ばす。鎌を研いだ後の突進は三度続く。' },
    { key: 'worm', name: '大ミミズ', icon: '🪱', hp: 190, dmg: 22, speed: 6.0, size: 1.0, attack: 'burrow', range: 3.5, cd: 3.0, minArea: 8, sound: 'rumble', pitch: 1.1, ai: 'burrow', h: 2.2, big: true, desc: '地中を潜行し足元から飛び出す。地上では噛みつき、土砂を扇状に吐き出す。地面の揺れに注意。' },
  ];
  const VARIANTS = [
    { key: 'normal', prefix: '', icon: '', minAdd: 0, hp: 1, dmg: 1, spd: 1, size: 1, desc: '', color: null },
    { key: 'elder', prefix: '古き', icon: '🦴', minAdd: 5, hp: 1.9, dmg: 1.3, spd: 0.92, size: 1.28, desc: '長い年月を生きた大型個体。角と装甲を持つ。', orn: 'horns', shield: 0.15 },
    { key: 'fire', prefix: '炎獄の', icon: '🔥', minAdd: 2, hp: 1.1, dmg: 1.15, spd: 1.05, size: 1, elem: 'fire', el: 'fire', desc: '攻撃が炎上を付与する。体が燻り続けている。', orn: 'ember', color: '#5a2a1a', eye: '#ffb050' },
    { key: 'frost', prefix: '氷結の', icon: '❄️', minAdd: 3, hp: 1.2, dmg: 1.05, spd: 0.95, size: 1.05, elem: 'frost', el: 'ice', desc: '攻撃が鈍化を付与する。', orn: 'ice', color: '#8aa8c0', eye: '#d0f0ff' },
    { key: 'venom', prefix: '猛毒の', icon: '☠️', minAdd: 3, hp: 1.1, dmg: 1.1, spd: 1.05, size: 1, elem: 'poison', desc: '攻撃が毒を付与する。毒は重なるほど危険。', orn: 'spikes', color: '#4a5a2a', eye: '#b0f060' },
    { key: 'storm', prefix: '雷鳴の', icon: '⚡', minAdd: 4, hp: 1.05, dmg: 1.1, spd: 1.22, size: 0.95, elem: 'shock', el: 'volt', desc: '素早く、攻撃が電撃を伴う。', orn: 'sparks', color: '#4a4a5a', eye: '#ffe880' },
    { key: 'tide', prefix: '水禍の', icon: '💧', minAdd: 3, hp: 1.15, dmg: 1.1, spd: 1.0, size: 1, el: 'water', desc: '体から絶えず水が滴っている。', orn: 'wisps', color: '#2a4a6a', eye: '#80c8ff' },
    { key: 'shadow', prefix: '影の', icon: '🌑', minAdd: 6, hp: 1.15, dmg: 1.2, spd: 1.15, size: 1, desc: '照準を感知して回避し、短距離を瞬間移動する。', orn: 'wisps', color: '#1a1820', eye: '#c060ff', dodge: true },
    { key: 'bone', prefix: '骨の', icon: '☠', minAdd: 7, hp: 1.3, dmg: 1.15, spd: 0.95, size: 1.05, desc: '一度倒しても数秒後に復活する。骨の鎧を纏う。', orn: 'bones', color: '#c8bca0', eye: '#80ffd0', revive: true, undead: true },
    { key: 'crystal', prefix: '水晶の', icon: '💎', minAdd: 9, hp: 1.3, dmg: 1.2, spd: 0.95, size: 1.1, desc: '結晶の殻が強固なシールドとなる。EMPや雷属性で砕け。', orn: 'crystal', color: '#4a5a7a', eye: '#a0e0ff', shield: 0.8 },
    { key: 'abyss', prefix: '深淵の', icon: '🕳️', minAdd: 13, hp: 2.3, dmg: 1.45, spd: 1.08, size: 1.35, desc: '深淵から這い出た最上位種。シールドと威圧のオーラを持つ。', orn: 'abyss', color: '#140c18', eye: '#ff3040', shield: 0.6, aura: true },
  ];
  const ENEMIES = [];
  const ELN0 = { fire: '炎', water: '水', ice: '氷', volt: '雷' };
  const RAR = { abyss: 'legendary', crystal: 'epic', elder: 'epic', normal: 'common', bone: 'rare', shadow: 'rare' };
  // What a kind of foe (p) comes to as one of the variants (v): the one sum for every foe with variants, the common ones here and the
  // fields' own (fieldvars.js)
  const vary = (p, v) => {
    const el = v.el || p.el || null;
    return {
      name: v.prefix + p.name, vicon: v.icon,
      hp: Math.round(p.hp * v.hp),
      dmg: Math.round(p.dmg * v.dmg),
      speed: p.speed * v.spd,
      size: p.size * v.size,
      h: p.h * v.size,
      big: !!p.big || v.size > 1.25,
      elem: v.elem || p.elem || null,
      // elements (element.js): a foe that wields one strikes with it and resists it a little
      el, elRes: v.el || !p.elRes ? (el ? { [el]: 0.25 } : null) : p.elRes,
      shield: Math.max(p.shield || 0, v.shield || 0),
      revive: !!p.revive || !!v.revive, dodge: !!p.dodge || !!v.dodge, aura: !!p.aura || !!v.aura,
      undead: !!p.undead || !!v.undead, blink: !!p.blink || v.key === 'shadow',
      pitch: p.pitch / Math.sqrt(v.size),
      color: v.color, eye: v.eye, orn: v.orn,
      rarity: RAR[v.key] || 'uncommon',
    };
  };
  const varyDesc = (v) => (v.desc ? '\n【' + (v.prefix.replace('の', '') || v.key) + '】' + v.desc : '');
  const elDesc = (el) => (el ? `\n攻撃が${ELN0[el]}属性を伴う。${ELN0[el]}属性に25%耐性。` : '');
  for (const p0 of PLANS) {
    const p = p0.key === 'imp' ? Object.assign({}, p0, { el: 'fire', elem: 'fire' }) : p0.key === 'mantis' ? Object.assign({}, p0, { dodge: true }) : p0;
    for (const v of VARIANTS) {
      const s = vary(p, v);
      ENEMIES.push(Object.assign({
        id: p.key + '_' + v.key, plan: p.key, variant: v.key, icon: p.icon,
        attack: p.attack, range: p.range, cd: p.cd, ai: p.ai,
        flyer: !!p.flyer, hover: !!p.hover,
        frontArmor: p.frontArmor || 0, split: !!p.split, web: !!p.web, cloak: !!p.cloak,
        minArea: p.minArea + v.minAdd, sound: p.sound,
        desc: p.desc + varyDesc(v) + elDesc(s.el),
      }, s));
    }
  }
  // special: treasure mimic (runs away with coins)
  ENEMIES.push({
    id: 'mimic_gold', plan: 'mimic', variant: 'normal', name: '黄金のミミック', icon: '💰', vicon: '', hp: 160, dmg: 6, speed: 7.5, size: 1, attack: 'none', range: 0, cd: 99, ai: 'flee', h: 1.0,
    flyer: false, hover: false, big: false, elem: null, shield: 0, minArea: 2, sound: 'chitter', pitch: 1.2, color: null, eye: '#ffd040',
    desc: '財宝を抱えて逃げ回る宝箱の魔物。時間内に倒せば大量のコインを落とす。', rarity: 'legendary', special: true,
  });
  ENEMIES.push({
    id: 'mimic_trap', plan: 'mimic', variant: 'normal', name: '人喰いミミック', icon: '📦', vicon: '', hp: 260, dmg: 18, speed: 7, size: 1.15, attack: 'bounce', range: 5, cd: 1.6, ai: 'melee', h: 1.1,
    flyer: false, hover: false, big: false, elem: null, shield: 0.2, minArea: 3, sound: 'chitter', pitch: 0.9, color: '#623a29', eye: '#ff4020',
    desc: '宝箱に化けた凶暴なミミック。飛びかかって押し潰し、長い舌で獲物を引き寄せる。飲み込んだ財宝で傷を癒す。', rarity: 'epic', special: true,
  });
  G.ENEMY_PLANS = PLANS;
  G.ENEMY_VARIANTS = VARIANTS;
  G.ENEMIES = ENEMIES;
  // the bestiary unlocks one stage (5 areas) at a time, so a stage keeps the same faces throughout;
  // status-inflicting kinds (fire, webs, poison...) only show up from the 2nd-3rd stage on
  const PLAN_K = { hound: 0, skeleton: 0, slime: 0, bat: 0, imp: 1, spider: 1, brute: 1, eye: 2, beetle: 2, wraith: 2, mushroom: 3, golem: 3, shaman: 4, mantis: 4, worm: 5 };
  const VAR_K = { normal: 0, elder: 1, fire: 2, frost: 2, tide: 2, venom: 3, storm: 3, shadow: 4, bone: 5, crystal: 6, abyss: 8 };
  G.FOE_VARY = { vary, varyDesc, elDesc, unlockK: VAR_K };
  for (const e of ENEMIES) if (!e.special) { e.unlockK = Math.max(PLAN_K[e.plan] ?? 0, VAR_K[e.variant] ?? 0); e.minArea = e.unlockK * 5 + 1; }
  // foes born with an element (element.js): it is always on them and never replaced; every other element sets off a reaction; their own does little (x0.3)
  const ELN = { fire: '炎', water: '水', ice: '氷', volt: '雷' };
  const ELC = { fire: ['#c0441a', '#ffd080'], water: ['#2a6ad0', '#c0e8ff'], ice: ['#a8d8f0', '#ffffff'], volt: ['#7a50d0', '#f0e0ff'] };
  const born = (base, id, name, el, o) => { const b = ENEMIES.find((e) => e.id === base); const d = Object.assign({}, b, { id, variant: 'el_' + el, name, vicon: '', auFix: el, el, elRes: { [el]: 0.7 }, color: ELC[el][0], eye: ELC[el][1] }, o); d.desc = d.desc.split('\n')[0] + `\n【${ELN[el]}】常に${ELN[el]}属性を帯び、上書きされない。ほかの属性を当てると必ず反応する。${ELN[el]}属性はほとんど効かない。`; ENEMIES.push(d); return d; };
  for (const el of ['fire', 'water', 'ice', 'volt']) {
    born('slime_normal', 'slime_el' + el, ELN[el] + 'のスライム', el, { unlockK: 0, fromArea: 3, rarity: 'uncommon' });
    born('wraith_normal', 'core_' + el, ELN[el] + 'の元素コア', el, { plan: 'wraith', hp: 90, dmg: 10, size: 0.8, h: 2.1 * 0.8, orn: 'crystal', undead: false, blink: false, attack: 'orb', range: 26, cd: 2.4, unlockK: 1, coreBurst: true, rarity: 'uncommon', desc: '宙に浮く結晶の核。周りを属性が渦巻き、遠くから属性の弾を撃つ。近づくと足元へ属性の波を広げる。倒すと周囲5mの敵にその属性をばらまく。' });
  }
  born('golem_normal', 'golem_lava', '溶岩ゴーレム', 'fire', { hp: Math.round(380 * 1.6), unlockK: 3, rarity: 'rare', big: true });
  born('golem_normal', 'golem_glacier', '氷河ゴーレム', 'ice', { hp: Math.round(380 * 1.6), unlockK: 3, rarity: 'rare', big: true });
  for (const e of ENEMIES) if (e.auFix) e.minArea = Math.max(e.fromArea || 1, e.unlockK * 5 + 1);
  G.ENEMY_BY_ID = Object.fromEntries(ENEMIES.map((e) => [e.id, e]));

  G.BOSSES = [
    { id: 'colossus', name: '石棺の巨像', title: 'SARCOPHAGUS COLOSSUS', icon: '🗿', desc: '古代の守護像。体に埋め込まれた4つの魂核を壊すまで無敵で、壊すと崩れ落ちて頭部が露出する。衝撃波はジャンプ、薙ぎ払いはしゃがんで避けろ。', mech: ['魂核の破壊でダウン', '衝撃波はジャンプで回避', '岩塊投擲', '薙ぎ払いはしゃがんで回避'] },
    { id: 'wyrm', name: '深淵の大蛇', title: 'ABYSS WYRM', icon: '🐍', desc: '地中を泳ぐ巨大な蛇。揺れる地面から飛び出し、酸の溜まりを残す。弱点は頭部のみで、胴体へのダメージは大きく軽減される。', mech: ['地中からの奇襲', '頭部のみが弱点', '酸弾の連射', '第2形態で同時潜行'] },
    { id: 'archon', name: '百眼の司教', title: 'HUNDRED-EYED ARCHON', icon: '👁️', desc: '宙に浮かぶ大司教。周囲を回る6つの護符眼を全て壊すまでシールドで守られる。回転する熱線は柱の陰へ。', mech: ['護符眼のシールド', '弾幕', '回転熱線は遮蔽で回避', '眷属召喚・瞬間移動'] },
    { id: 'executioner', name: '鎖の処刑人', title: 'CHAINED EXECUTIONER', icon: '🪓', desc: '鎖を纏う巨大な処刑人。正面の装甲は銃弾をほとんど通さず、背中の傷は常に弱点。突進を柱に激突させるとスタンして装甲が剥がれる。', mech: ['正面装甲（-85%）', '突進→柱で自滅スタン', '鎖の引き寄せ', '大斧の叩きつけ'] },
    { id: 'broodmother', name: '女王蜘蛛', title: 'BROOD MOTHER', icon: '🕷️', desc: '巨大な母蜘蛛。高所の巣に登ると攻撃が届かず、卵嚢から子蜘蛛が孵化する。卵嚢を壊して降りてきたら腹部の弱点を撃て。', mech: ['巣への退避中は無敵', '卵嚢と子蜘蛛', '粘着糸で鈍化', '跳躍のしかかり'] },
  ];
  G.BOSS_BY_ID = Object.fromEntries(G.BOSSES.map((b) => [b.id, b]));
})();
