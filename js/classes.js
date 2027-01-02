'use strict';
// Classes: what a run starts with (a common gun and melee weapon, one uncommon skill, one epic ultimate), one strength and one weakness,
// the grapple's cooldown, what turns up a little more often (x1.3), and how the character looks in third person (js/avatar.js, the co-op bodies).
// stars: the kinds of stat an armour is looked at for first, till you choose your own (autowear.js IV.stars), the closest to the class first.
// Every class starts equally strong; only the direction differs. Chosen after the difficulty; the last choice is remembered.
(function () {
  const CL = (G.Classes = {});
  CL.LIST = [
    { id: 'soldier', name: '兵士', icon: '🪖', col: '#9ab070', gun: 'a_ranger', melee: 'm_basic', skill: 'spear', ult: 'ult_barrage', grapple: 18, hp: 100, stars: ['dmg', 'crit', 'hp', 'reload'],
      mods: { buffChoices: 1 }, plus: '加護の選択肢+1枚・加護の無料リロール+1回', minus: 'なし', favName: 'なし', fav: null,
      look: 'オリーブ色の戦闘服とヘルメット', role: '何でもこなす' },
    { id: 'assault', name: '突撃兵', icon: '💨', col: '#ff6a50', gun: 's_wasp', two: true, melee: 'm_basic', skill: 'dash', ult: 'ult_breach', grapple: 15, hp: 100, stars: ['move', 'dmg', 'reload', 'crit'],
      mods: { moveSpeed: 0.1 }, plus: '銃を両手に1丁ずつ持ち同時に撃てる・速く動くほど連射とリロードが速くなる・移動速度+10%', minus: '両手持ちの間はズーム不可・拡散+35%・全力疾走のゲージが空の間は連射速度-10%', favName: 'サブマシンガン・ショットガン、機動・連射・リロードの加護',
      fav: (o) => o.kind === 'weapon' && (o.arch === 'smg' || o.arch === 'shotgun' || o.arch === 'autoshotgun'), look: '赤いバンダナとゴーグルの軽装', role: '両手の銃を撃ちながら駆け回る' },
    { id: 'sniper', name: '狙撃手', icon: '🎯', col: '#5aa8ff', gun: 'n_scout', atts: { optic: 'o_x2' }, melee: 'm_basic', skill: 'sk_rapid', ult: 'ult_shadow', grapple: 18, hp: 80, stars: ['crit', 'critd', 'dmg', 'reload'],
      mods: {}, plus: 'ためた1発の与ダメージ+40%・スナイパー系のADS速度+150%', minus: '腰だめ射撃の拡散+40%・基礎HPが低い', favName: 'スナイパーライフル・マークスマンライフル、会心・ヘッドショットの加護',
      fav: (o) => o.kind === 'weapon' && (o.arch === 'sniper' || o.arch === 'dmr'), look: '青いフード付きマントとマスク、右目の照準鏡', role: '遠くから急所を撃つ' },
    { id: 'blade', name: '剣士', icon: '⚔️', col: '#ffb040', gun: 'p_viper', melee: 'm_machete', skill: 'sk_rushcut', ult: 'ult_bladestorm', grapple: 15, hp: 120, stars: ['melee', 'dmg', 'hp', 'move'],
      mods: { magSize: -0.25, moveSpeed: 0.1 }, plus: '近接の攻撃速度 最大+30%・移動速度+10%・基礎HPが高い', minus: '銃の装弾数-25%', favName: '近接武器、近接の加護',
      fav: (o) => o.kind === 'melee', look: '橙の羽織と紺の袴、白い鉢巻、背中に鞘', role: '近接で斬り込む' },
    { id: 'heavy', name: '重装兵', icon: '🛡️', col: '#c08a5a', gun: 'g_breacher', melee: 'm_woodshield', skill: 'sk_shieldrush', ult: 'ult_bastion', grapple: 28, hp: 150, stars: ['hp', 'def', 'red', 'heal'],
      mods: { armor: 0.1, moveSpeed: -0.2, jumpPower: -0.2, slideBoost: -0.4 }, plus: '被ダメージ-10%・被弾後3秒間はさらに-10%・基礎HPが高い', minus: '移動速度-20%・ジャンプ力-20%・スライディングの距離-40%', favName: '防具・盾、防御の加護',
      fav: (o) => o.kind === 'armor' || (o.kind === 'melee' && !!o.guard && o.guard[0] >= 0.75), look: '板金の鎧と大きな肩当て、茶色の陣羽織とマント、顔まで覆う兜', role: '前に立って受け止める' },
    { id: 'mage', name: '術士', icon: '🔮', col: '#b07aff', gun: 't_rivet', atts: { core: 'c_water' }, melee: 'm_basic', skill: 'fireball', ult: 'ult_tsunami', grapple: 20, hp: 80, stars: ['elm', 'skill', 'cdr', 'eldmg'],
      mods: { elIcd: 0.4 }, plus: '反応のダメージ+20%・銃の属性付与の間隔-40%', minus: '基礎HPが低い', favName: '属性コア・属性のスキル、属性・状態異常・スキル強化の加護',
      fav: (o) => (o.kind === 'attachment' && o.slot === 'core') || (o.kind === 'skill' && G.Elem && !!G.Elem.skEl(o.id)), look: '紫のフード付きローブ。フードの奥で目が光り、周りに属性の光球が浮く', role: '属性反応で崩す' },
    // 擲弾兵: the grenade launcher and the fragmentation grenades that never run out (CL.infFrag)
    { id: 'grenadier', name: '擲弾兵', icon: '💣', col: '#d9d05a', gun: 'q_thumper', melee: 'm_basic', skill: 'magnet', ult: 'ult_satchel', grapple: 18, hp: 100, stars: ['blast', 'dmg', 'hp', 'cdr'],
      mods: { explosionRadius: 0.25 }, plus: '手榴弾が減らない・爆発の半径+25%・自分の爆発で傷つかない', minus: 'なし', favName: 'グレネードランチャー・ロケットランチャー、投擲物、投擲・爆発の加護',
      fav: (o) => (o.kind === 'weapon' && (o.arch === 'gl' || o.arch === 'rocket' || o.arch === 'carbine' || o.trait === 'explosiveRounds' || o.trait === 'cluster')) || (o.kind === 'item' && o.cat === 'grenade'),
      look: '肩から斜めに掛けた弾帯、厚手の防爆の上着、煤けた顔、腰に並べたグレネード', role: '爆発で群れを崩す' },
    // 神官: 信仰 instead of a cooldown for its own skill's four rites (js/priest.js), shield and mace; one draught of the flask
    { id: 'priest', name: '神官', icon: '✝', col: '#f0dc9a', gun: 'c_hunter', melee: 'm_mace', skill: 'sk_sacrament', ult: 'ult_miracle', grapple: 18, hp: 100, stars: ['heal', 'hp', 'def', 'dmg'],
      mods: {}, plus: '魔法にクールタイムなし・蘇生の時間-40%', minus: '薬瓶が3回から1回になる', favName: 'クロスボウ・盾・盾＆メイス、回復・防御・支援の加護',
      fav: (o) => (o.kind === 'weapon' && o.arch === 'crossbow') || o.kind === 'melee' && (o.mcat === 'mace' || (!!o.guard && o.guard[0] >= 0.75)), look: '生成りの祭服に金の縁取り、胸に銀の十字、フードと首掛け', role: '味方を癒し敵を弱らせる' },
    // 技師: スクラップ instead of a cooldown for the six machines it sets up (js/engineer.js), the great wrench (js/wrench.js)
    { id: 'engineer', name: '技師', icon: G.Icons && G.Icons.ch ? G.Icons.ch('cls:engineer', '🔧') : '🔧', col: '#34c07c', gun: 't_rivet', melee: 'm_wrench', skill: 'sk_build', ult: 'ult_robot', grapple: 18, hp: 100, stars: ['dmg', 'hp', 'reload', 'skill'],
      mods: {}, plus: '機械を設置できる・スクラップを次のエリアへ持ち越せる', minus: '不意打ちと機械の届かない遠くの敵に弱い', favName: 'ネイルガン・サブマシンガン・大型レンチ、リロードと防御の加護',
      fav: (o) => (o.kind === 'weapon' && (o.arch === 'nail' || o.arch === 'smg')) || (o.kind === 'melee' && o.id === 'm_wrench'), look: '油の染みた作業服に革の前掛け、額にゴーグル、背中に道具箱', role: '機械を置いて陣地を築く' },
    // 空挺兵: the jet pack and its fuel (js/para.js), the rocket carbine (js/carbine.js)
    { id: 'para', name: '空挺兵', icon: '🪂', col: '#3fcfe0', gun: 'para_carbine', melee: 'm_basic', skill: 'sk_missile', ult: 'ult_bombrun', grapple: 18, hp: 100, stars: ['dmg', 'reload', 'crit', 'move'],
      mods: {}, plus: '空中に長くとどまれる', minus: '空中にいる間、被ダメージ+20%', favName: 'ロケットカービン・グレネードランチャー、機動とリロードの加護',
      fav: (o) => o.kind === 'weapon' && (o.arch === 'carbine' || o.arch === 'gl'), look: '軽い飛行服に胸の固定帯、背中に2本の筒のジェットパック', role: '空から敵を撃つ' },
    // 二輪兵: a burning motorcycle on 炉心 in place of a cooldown, and what is done on it (js/bike.js)
    { id: 'rider', name: '二輪兵', icon: (G.Icons && G.Icons.ch ? G.Icons.ch('cls:rider', '🏁') : '🏁'), col: '#ff7a3c', gun: 'r_judge', melee: 'm_basic', skill: 'sk_ride', ult: 'ult_meteorride', grapple: 18, hp: 100, stars: ['dmg', 'skill', 'move', 'hp'],
      mods: {}, plus: '炎のバイクに乗れる・乗車中は被ダメージ-25%', minus: '炉心が尽きると降りる・乗車中は銃を撃てない', favName: 'リボルバー、スキル強化と機動の加護',
      fav: (o) => o.kind === 'weapon' && o.arch === 'revolver', look: '革のライダースに肩と膝の鉄板、煤けたヘルメット、腰に短い鎖', role: 'バイクで群れを崩す' },
  ];
  // ---------------- the class's own effect (固有効果): what every run starts with ----------------
  // rows: [what, how much] - what the class gains, at its most where it grows (the notes say so); notes: the rule and its numbers in words
  const PAS = {
    soldier: { name: '目利き', icon: '🃏', short: '加護の選択肢と無料リロールが多い', rows: [['加護の選択肢', '+1枚'], ['加護の無料リロール', '+1回']],
      notes: [] },
    assault: { name: '両手撃ち', icon: '🔫', short: '銃を両手に1丁ずつ持ち、左右同時に撃てる', rows: [['同時に撃てる銃', '2丁'], ['拡散', '+35%', 1], ['ズーム', '不可', 1]],
      notes: [(window.G_MOBILE ? '射撃ボタンで右の銃、構えるボタンで左の銃を撃つ。' : '左クリックで左の銃、右クリックで右の銃を撃つ。') + '弾とリロードは1丁ずつ。', '銃が1丁だけなら左手に同じ銃の予備を持つ。', '手に持った銃をもう一度選ぶと1丁を両手で構える（スマホは武器の表示を上へはじく）。ズームができ、拡散も元に戻る。'],
      also: { name: '全力疾走', icon: '💨', short: '速く動き続けるほど連射とリロードが速くなる', rows: [['連射速度', '+25%'], ['リロード速度', '+30%'], ['拡散', '-40%']],
      notes: ['表は満タン時の値。効果はゲージの量に比例する。', '走るより速く動くとたまる。止まると約5秒で空になる。', 'スライディング・ダッシュ・グラップルでたまる。', '敵を倒すとゲージ+25%。倒した後と満タンの後は3秒減らない。'] } },
    sniper: { name: '一点集中', icon: '🎯', short: 'スナイパー系の構えが速い。ためるほど強い1発', rows: [['与ダメージ', '+40%'], ['弾の貫通', '1体'], ['スナイパー系のADS速度', '+150%']],
      notes: ['与ダメージは満タン時の値。ゲージの量に比例する。', 'ADS中にゲージがたまる（1.5秒で満タン）。撃つと0。ADSを解除すると1秒で半分減る。', 'ヘッドショットでゲージ50%回復。ヘッドショットで倒すと全回復。', '腰だめ射撃と火炎放射器には無効。', 'スナイパー系はスナイパーライフルとマークスマンライフル。'] },
    blade: { name: '連斬', icon: '⚔️', short: '近接を当て続けるほど攻撃も移動も速くなる', rows: [['近接の攻撃速度', '+30%'], ['移動速度', '+20%']],
      notes: ['表は10層の値。近接を当てると層がたまる（上限10層）。', '1層につき近接の攻撃速度+3%・移動速度+2%。', '当てるたびに7.5秒続く。切れると全てなくなる。'] },
    heavy: { name: '鉄壁', icon: '🛡️', short: '被弾するとしばらく硬くなる', rows: [['被弾後3秒間の被ダメージ', '-10%'], ['常に被ダメージ', '-10%']],
      notes: [] },
    mage: { name: '反応強化', icon: '🔮', short: '属性反応のダメージが大きい', rows: [['反応のダメージ・凍結の時間', '+20%'], ['沸騰・熱融のダメージボーナス', '+10%'], ['銃の属性付与の間隔', '-40%']],
      notes: [] },
    grenadier: { name: '火薬庫', icon: '💣', short: '手榴弾が尽きず爆発が大きい。自分の爆発で傷つかない', rows: [['手榴弾', '減らない'], ['爆発の半径', '+25%'], ['自分の爆発からの被ダメージ', 'なし']],
      notes: ['グレネードランチャーでも撃てる。'] },
    priest: { name: '信仰', icon: '🙏', short: '祈りと撃破で信仰をため、クールタイムなしで4つの魔法を使う', rows: [['信仰の最大', '100'], ['撃破', '+5'], ['祈り', '毎秒+3'], ['蘇生の時間', '-40%']],
      notes: ['しゃがんだまま1秒静止すると祈りが始まる。動く・撃つ・構える・被弾で終わる。', '信仰は次のエリアへ持ち越す。', '拾ったスキルとアルティメットは信仰を使わない。'] },
    engineer: { name: 'スクラップ', icon: '⚙️', short: '撃破でスクラップを集め、クールタイムなしで6種の機械を設置する', rows: [['スクラップの最大', '200'], ['開始時', '100'], ['撃破', '+10'], ['精鋭・強敵の撃破', '+30'], ['樽・箱の破壊', '+2']],
      notes: ['機械が敵を倒してもスクラップが増える。', '機械を回収すると使ったスクラップの50%が戻る。次のエリアへ進む時は自動で回収。', 'スクラップは次のエリアへ持ち越す。', '拾ったスキルとアルティメットはスクラップを使わない。'] },
    para: { name: 'ジェットパック', icon: '🚀', short: '空中でジャンプを長押しすると、燃料を使って上昇し続ける', rows: [['燃料の最大', '100'], ['上昇できる高さ', '約14m'], ['上昇の消費', '毎秒40'], ['地上での回復', '毎秒20'], ['回復の開始', '着地の1.5秒後'], ['空中での撃破', '+30']],
      notes: ['空中にいる間は被ダメージ+20%。'] },
    rider: { name: '炉心', icon: (G.Icons && G.Icons.ch ? G.Icons.ch('rd:core', '🔥') : '🔥'), short: '銃のダメージと撃破で炉心をため、クールタイムなしで炎のバイクに乗る', rows: [['炉心の最大', '100'], ['開始時', '50'], ['乗るのに必要', '20'], ['撃破', '+12'], ['乗車中の撃破', '+6'], ['精鋭・強敵の撃破', '+40'], ['乗車中の消費', '毎秒6'], ['全開走行の消費', '毎秒12'], ['突進', '12'], ['足払い', '8'], ['落下攻撃', '10']],
      notes: ['銃で敵やボスのHPを削っても炉心がたまる。', '炉心は次のエリアへ持ち越す。', 'スプリントで全開走行。触れた敵へ体当たりする。', '武器を持ち替えるとバイクを降りてすぐ撃てる。', '他のスキルを使うとバイクを降りる。'] },
  };
  for (const c of CL.LIST) c.pas = PAS[c.id];
  // (the 突撃兵 has two: the second stands under the first wherever they are told. A row with a third: what it costs)
  CL.pasOf = (c) => (c.pas ? [c.pas, c.pas.also].filter(Boolean) : []);
  // what a kit's gun is called: one for each hand, ×2
  CL.pair = (c) => (c.two ? '<small class="two-n">×2</small>' : '');
  // ---------------- 秘伝: after a guardian falls, one of two. The first guardian: 一の巻 (the numbers of the class grow), the second: 二の巻
  // (a new way to fight). Easy has two guardians, the last ending the run: both at the first. The pairs are fixed (seen on the class screen).
  const PK = (id, name, icon, desc) => ({ id, name, icon, desc });
  const PERKS = {
    soldier: [[PK('soldier_1a', '選り取り', '🗂️', '加護の選択肢+1枚。'), PK('soldier_1b', '歴戦', '🎖️', '加護1つごとに与ダメージ上昇（コモン・アンコモン+1%・レア+1.5%・エピック+3%・レジェンダリー+5%・ミシック+10%）。')],
      [PK('soldier_2a', '追加砲撃', '🧨', '撃破時、近くの敵に砲弾が落ちる（支援砲撃の砲弾の25%のダメージ・半径3m）。'), PK('soldier_2b', '早替え', '🔀', '武器の持ち替えから3秒間、与ダメージ+20%・連射速度+15%。持ち替え前の銃は1.5秒後にリロード完了。')]],
    assault: [[PK('assault_1a', '息切れ知らず', '💨', '全力疾走のゲージの減少速度-50%。ゲージが空でも連射速度が下がらない。'), PK('assault_1b', '血の昂り', '🩸', '撃破時、HP5回復。5秒間移動速度+25%。')],
      [PK('assault_2b', '全速射撃', '🏃', 'スプリントしたまま撃てる。'), PK('assault_2a', '撃ち放題', '♾️', '撃破時、4秒間弾を消費しない。')]],
    sniper: [[PK('sniper_1a', '鷹の目', '🦅', '遠い敵ほど銃の与ダメージ上昇（30mで最大+40%）。'), PK('sniper_1b', '一発入魂', '🔂', 'ゲージのたまる速さ+100%。満タンの1発のヘッドショットで残弾+1。倒すとさらに+1。火炎放射器には無効。')],
      [PK('sniper_2a', '急所撃ち', '💀', '満タンの1発のヘッドショットが必ず会心になる。火炎放射器には無効。'), PK('sniper_2b', '一閃', '⚡', '満タンの1発が太い光の筋になり線上の敵を全て貫く。貫通でダメージが落ちない。火炎放射器には無効。')]],
    blade: [[PK('blade_1a', '乱れ斬り', '🌀', '連斬の層1つにつき近接ダメージ+3%。'), PK('blade_1b', '間合い', '🍃', '近接攻撃のリーチ+30%。')],
      [PK('blade_2a', '見切り', '👁️', '近接武器を持っている間、被弾直前にリロードで近接防御するとパリィ。近接攻撃には重撃の200%のダメージを返す。遠距離攻撃は防ぐだけ。'), PK('blade_2b', '飛燕', '🕊️', '重撃で前へ斬撃を飛ばす。斬撃は敵を貫いて重撃の60%のダメージを与える。')]],
    heavy: [[PK('heavy_1a', '不動の城', '🏯', '常時の被ダメージが-10%から-20%になる。'), PK('heavy_1b', '完全防御', '🌳', '近接防御率100%。')],
      [PK('heavy_2a', '防弾盾', '🔰', 'ADS中、正面からの攻撃を防ぐ盾を構える。耐久は最大HPの60%。構えていない間に回復する。壊れると20秒で復活。'), PK('heavy_2b', '不屈', '💢', 'HPが0になる攻撃を受けてもHP1で耐えて2秒間無敵になる（90秒に1回）。')]],
    mage: [[PK('mage_1a', '連鎖反応', '🌊', '反応のダメージ・凍結の時間が+20%から+35%になる。'), PK('mage_1b', '詠唱短縮', '📜', '属性を持つスキル・アルティメットのクールタイム-20%。')],
      [PK('mage_2a', '臨界', '🔥', '反応を起こすたびに8秒間与ダメージ+4%（最大+40%）。'), PK('mage_2b', '魔法障壁', '🔷', '反応を起こすたびにオーバーシールド+8（最大80）。')]],
    grenadier: [[PK('grenadier_1a', '感圧信管', '📍', 'グレネードランチャーの弾が敵に当たらなければ床に残り、敵が近づくと爆発する。最大6個。'), PK('grenadier_1b', '着発信管', '💥', 'グレネードランチャーの弾が着弾で爆発する。')],
      [PK('grenadier_2a', 'クラスター弾', '🎆', '投擲物・グレネードランチャーの弾・アルティメットで投げた投擲物が爆発すると、同じ種類の子爆弾を3個撒く（ダメージ35%・半径55%）。'), PK('grenadier_2b', '爆風', '🧱', '爆発が敵に与えるノックバック+100%。壁に当たった敵は1秒スタン・追加で50%のダメージ。ボスと強敵には無効。')]],
    priest: [[PK('priest_1a', '慈悲', '💗', '治癒の回復量が最大HPの10%から15%になる。'), PK('priest_1b', '広域ブレイク', '🔥', 'アーマーブレイクの半径が6mから9m、被ダメージが+20%から+35%になる。')],
      [PK('priest_2a', '深い信仰', '🙏', '信仰の最大が100から150になる。'), PK('priest_2b', '守護', '🛡️', '治癒した全員が8秒間、最大HPの15%のオーバーシールドを得る。')]],
    engineer: [[PK('engineer_1a', '量産', '⚙️', '銃座を2台まで置ける。銃座1台のダメージは-25%。'), PK('engineer_1b', '最高傑作', '🏆', '銃座のダメージ+40%・HP+100%。')],
      [PK('engineer_2a', '自走式', '🚶', '銃座が歩いて付いてくる。'), PK('engineer_2b', '合体', '🔗', '機械を別の機械に重ねて置くと1台に合体し、組み合わせごとの効果が付く。全15通り。組み合わせは組み立てのホイールに表示。')]],
    para: [[PK('para_1a', '大型タンク', '🔋', '燃料の最大が100から150になる。'), PK('para_1b', '全開噴射', '🚀', '上昇の速さ+100%。')],
      [PK('para_2b', 'セカンドタンク', '🛢️', '空中で燃料が切れた瞬間、燃料が全回復する。クールタイム30秒。'), PK('para_2a', '急加速', '💨', '空中でダッシュすると、入力した方向へ水平に9m突き進む。クールタイム3秒。')]],
    rider: [[PK('rider_1a', '炎波', (G.Icons && G.Icons.ch ? G.Icons.ch('rd:1a', '🌊') : '🌊'), '殴打のたびに炎の波が前へ12m進む。敵を貫いて殴打の50%のダメージ。'), PK('rider_1b', '壁走り', (G.Icons && G.Icons.ch ? G.Icons.ch('rd:1b', '🧱') : '🧱'), 'バイクで壁と天井を走れる。遅くなると落ちる。')],
      [PK('rider_2a', '連続突進', (G.Icons && G.Icons.ch ? G.Icons.ch('rd:2a', '⏩') : '⏩'), '突進で敵を倒すと、次の突進が炉心なしですぐ出せる。'), PK('rider_2b', 'グラップル走行', (G.Icons && G.Icons.ch ? G.Icons.ch('rd:2b', '🪝') : '🪝'), '乗車中もグラップルが使える。掛けた場所へバイクごと飛び、敵には突進と同じダメージで突っ込む。乗車中のクールタイム6秒。')]],
  };
  CL.PERKS = PERKS; CL.PERK = {};
  for (const cls in PERKS) PERKS[cls].forEach((pair, t) => pair.forEach((pk, k) => { Object.assign(pk, { cls, tier: t + 1, slot: k ? 'B' : 'A' }); CL.PERK[pk.id] = pk; }));
  CL.TIER = ['一の巻', '二の巻'];
  CL.BY = Object.fromEntries(CL.LIST.map((c) => [c.id, c]));
  CL.DEFAULT = 'soldier';
  CL.of = (id) => CL.BY[id] || CL.BY[CL.DEFAULT];
  // 基礎HP: where a run's health starts; every flat 最大HP+N (an area passed, boons, 功績, armour, a skill's lasting gain) counts
  // base/100 times over (Player.recalc). hpK(P) for a player (its class), hpK() for yours
  CL.baseHp = (P) => CL.of(P && P.cls).hp;
  CL.hpK = (P) => CL.baseHp(P || G.player) / 100;
  CL.last = () => { const s = G.save && G.save.data.settings; return s && CL.BY[s.lastClass] ? s.lastClass : CL.DEFAULT; };
  CL.remember = (id) => { if (!CL.BY[id] || !G.save) return; G.save.data.settings.lastClass = id; G.save.write(); };

  // one more of a gun of the kit, with all that is on it
  CL.same = function (w) { const t = G.weapons.make(w.id, G.armRar(w)); t.kit = true; Object.assign(t.atts, w.atts); t.ver++; t.mag = G.weapons.stats(t).mag; return t; };
  // the starting kit (called by Player.resetRun)
  CL.kit = function (P) {
    const c = CL.of(P.cls);
    const w = G.weapons.make(c.gun); w.kit = true;
    if (c.atts) { for (const sl in c.atts) w.atts[sl] = G.kitAtt(c.atts[sl]); w.ver++; w.mag = G.weapons.stats(w).mag; }
    P.weapons = [w];
    if (c.two) P.weapons.push(CL.same(w)); // (突撃兵: one for each hand, js/dual.js)
    P.melee = G.weapons.makeMelee(c.melee); P.melee.kit = true;
    P.skills = [G.abilities.makeSlot(c.ult), G.abilities.makeSlot(c.skill), null, null];
    P.skills[0].kit = true; P.skills[1].kit = true;
    P._cs = null; // (the class effect's stacks and gauges)
    if (G.Priest && P === G.player) G.Priest.reset();
    if (G.Engineer && P === G.player) G.Engineer.reset();
    if (G.Para && P === G.player) G.Para.reset();
    if (G.Dual && P === G.player) G.Dual.reset();
    if (G.Bike && P === G.player) G.Bike.reset();
    if (CL.shells) CL.shells.length = 0; // (追加砲撃's shells on their way)
    P.perks = []; // (秘伝: chosen after the guardians)
  };
  // the perks a player holds (only those of their class: a class changed in the dev menu leaves none behind)
  CL.perksOf = (P) => ((P && P.perks) || []).filter((id) => CL.PERK[id] && CL.PERK[id].cls === P.cls);
  CL.has = (id) => { const P = G.player; return !!P && !!P.perks && P.perks.indexOf(id) >= 0 && !!CL.PERK[id] && CL.PERK[id].cls === P.cls; };
  // 歴戦 (兵士): damage for every boon held, by its rarity (each stack counts; a curse does not)
  const VETERAN = (CL.VETERAN = { common: 0.01, uncommon: 0.01, rare: 0.015, epic: 0.03, legendary: 0.05, mythic: 0.1 });
  // the class's strength / weakness as stats (folded in by Player.recalc), the grapple's own cooldown, and what its perks add to them
  CL.mods = function (P) {
    const c = CL.of(P.cls), m = Object.assign({ grappleBase: c.grapple }, c.mods), pk = CL.perksOf(P), on = (id) => pk.indexOf(id) >= 0;
    const add = (k, v) => { m[k] = (m[k] || 0) + v; };
    if (on('soldier_1a')) add('buffChoices', 1);
    if (on('heavy_1a')) add('armor', 0.1);
    if (on('soldier_1b') && P.buffs) { let a = 0; for (const [id, n] of P.buffs) { const b = G.BUFF_BY_ID[id]; if (b && b.cat !== 'curse') a += (VETERAN[b.rarity] || 0) * (n || 1); } add('dmg', a); }
    return m;
  };
  // how many perks are still to be chosen: the guardians fallen so far say how many are due (1 per guardian, 2 at the first on easy, never more than 2)
  CL.perkDue = function () {
    const GM = G.game, R = G.Run, P = G.player;
    if (!GM || !R || !P || !GM.area || GM.tutorial || !GM.run) return 0;
    let done = Math.floor((GM.area - 1) / R.CYCLE);
    if (R.isBoss(GM.area) && GM.areaCleared) done++;
    const total = Math.max(2, Math.floor(R.areas() / R.CYCLE));
    return Math.max(0, Math.min(2, total <= 2 ? done * 2 : done) - CL.perksOf(P).length);
  };
  const is = (id) => !!G.player && G.player.cls === id;
  const now = () => (G.game ? G.game.time : 0);
  const GRIT = 90, SHUT = 20; // (s: 不屈's wait, and a broken shield's)
  // the running state (stacks, gauges, timers), kept on the player and cleared with the kit
  const S = () => { const P = G.player; return P._cs || (P._cs = { blade: 0, bladeT: 0, focus: 0, ironT: 0 }); };
  CL.state = S;
  // all of it as at a start (a lantern's restart, a bout) but what was chosen: the 神官's rite, the 技師's machine
  CL.fresh = function () { const P = G.player, r = P._cs && P._cs.rite, m = P._cs && P._cs.mach; P._cs = null; if (r) S().rite = r; if (m) S().mach = m; };
  // What of it is written down with what the player carries (game.js GM.playerSnap: an area's checkpoint, the save midway, what is kept of
  // a player in a shared game): the seconds left of 不屈's wait and of a broken shield's, and the shield's durability - seconds left and
  // never the moment they are up, the clock begins again with the page. The rest only falls to nothing with a page closed (the stacks and
  // the gauges of the other classes) or is over in a few seconds. Nothing to keep: undefined
  const r2 = (v) => Math.round(v * 100) / 100;
  CL.keep = function () {
    const s = G.player._cs, t = now(), o = {}, du = G.Dual && G.Dual.keep(); if (du) o.du = du; if (!s) return du ? o : undefined;
    if (s.faith !== undefined) o.fa = r2(s.faith);
    if (s.rite) o.ri = s.rite;
    if (s.scrap !== undefined) o.sc = r2(s.scrap); if (s.mach) o.ma = s.mach; if (s.enA !== undefined) o.ea = s.enA;
    { const m = G.Engineer && s.scrap !== undefined ? G.Engineer.keep() : null; if (m) o.en = m; }
    if (s.core !== undefined) o.co = r2(s.core);
    if (s.fuel !== undefined) o.fu = r2(s.fuel); if (s.emT > t) o.em = r2(s.emT - t);
    if (s.gritT > t) o.grit = r2(s.gritT - t);
    if (s.shBrokeT > t) o.broke = r2(s.shBrokeT - t); else if (s.shHp != null && s.shHp < CL.shMax()) o.sh = r2(s.shHp);
    return Object.keys(o).length ? o : undefined;
  };
  // (gone: s the run went on for since, a shared one its player was cut off from)
  CL.back = function (o, gone) {
    if (!o) return;
    const s = S(), t = now(), sec = (v, top) => t + Math.max(0, Math.min(top, +v || 0) - (gone || 0));
    if (o.fa !== undefined) s.faith = Math.max(0, +o.fa || 0);
    if (o.ri) s.rite = String(o.ri);
    if (o.sc !== undefined) s.scrap = Math.max(0, +o.sc || 0); if (o.ma) s.mach = String(o.ma); if (o.ea !== undefined) s.enA = o.ea;
    if (o.en && G.Engineer) G.Engineer.back(o.en);
    if (o.co !== undefined) s.core = Math.max(0, +o.co || 0);
    if (o.fu !== undefined) s.fuel = Math.max(0, +o.fu || 0); if (o.em) s.emT = sec(o.em, 60);
    if (o.du && G.Dual) G.Dual.back(o.du);
    if (o.grit) s.gritT = sec(o.grit, GRIT);
    if (o.broke) { s.shHp = 0; s.shBrokeT = sec(o.broke, SHUT); } else if (o.sh !== undefined) s.shHp = Math.max(0, +o.sh || 0);
  };
  // ---- 全力疾走 (突撃兵): a gauge (0-1, a bar under the crosshair) that only your speed moves. Faster than DASH.cut x the class's run (CL.runRef: its own
  // 移動速度 and the gun in hand; what boons, armour and 血の昂り add is over it) it fills, slower it drains, the slower the faster (stopped: empty in
  // 2 s, walking 4.5 s, running 15 s). A slide is measured by its own lower scale (DASH.sl0 of the run nothing, sl1 all of the fill): fast at its
  // start, less as it slows, never a drain. The dash fills it for DASH.dashT s, the charge of 突破 by DASH.ult while it lasts; the grapple and 血の昂り only by the speed they give. A kill adds
  // DASH.kill; it does not drain for DASH.hold s after a kill, nor after it is full (every kill and every moment it is still filling starts them again). What it gives grows
  // with it, for the guns in both hands: fire rate, reload, less spread; empty, the guns fire slower (the class's weakness). The rate is per second, in hundredths of the gauge (CL.dashRate, the numbers' own check)
  const DASH = (CL.DASH = { cut: 1.15, drain: 20, fill: 40, ramp: 0.25, kill: 0.25, hold: 3, rof: 0.25, rld: 0.3, spr: 0.4, empty: -0.1, dashT: 0.6, ult: 25, sl0: 0.7, sl1: 1.1, again: 0.9, wind: 0.5 }); // (again: fallen below this since it was last full, its filling up is told anew; wind: 息切れ知らず, how fast it drains then)
  CL.dashRate = function (r, slide) {
    const v = r < DASH.cut ? -DASH.drain * (1 - r / DASH.cut) : DASH.fill * Math.min(1, (r - DASH.cut) / DASH.ramp);
    return (slide ? Math.max(v, DASH.fill * Math.max(0, Math.min(1, (r - DASH.sl0) / (DASH.sl1 - DASH.sl0)))) : v) / 100;
  };
  // the run the gauge is measured against: the sprint's own speed (G.MOVE_BASE, player.js), with the class's own 移動速度 and the gun's
  // weight - and no more of your 移動速度 than that: what boons and armour add (or a heavy suit takes) is speed over the measure, so a
  // build made for speed holds the gauge and fills it by running alone (from about a fifth more), a slow one loses it sooner
  CL.runRef = (P) => G.MOVE_BASE.sprint * (1 + ((CL.BY.assault.mods || {}).moveSpeed || 0)) * P.moveMul();
  CL.dash = () => (is('assault') ? S().dash || 0 : 0);
  CL.dashSlow = () => is('assault') && CL.dash() <= 0 && !CL.has('assault_1a');   // (empty, and the guns the slower for it: not with 息切れ知らず)
  CL.dashFull = () => is('assault') && CL.dash() >= 1;
  const dashK = () => Math.round(CL.dash() * 50) / 50; // (in steps of 2%: the gun's numbers are not worked out again every frame)
  CL.reloadAdd = () => (is('assault') ? dashK() * DASH.rld : 0);
  const dashFill = function (g) {
    const s = S(), g0 = s.dash || 0;
    s.dash = Math.min(1, g); if (s.dash >= 1) s.dashHold = now() + DASH.hold;
    if (s.dash >= 1 && !s.dashHot) dashTold(s); // (the moment it is full)
    else if (!s.dashHot) { const q = Math.floor(s.dash * 4); if (q > Math.floor(g0 * 4) && G.sfx && G.sfx.dash) G.sfx.dash(q); } // (each quarter gained: a strap a notch tighter)
  };
  // full: heard (air drawn in, the straps pulled home), seen (ui.js UI.dashFull: the bar bursts, the view's sides glow; dust streams past, the
  // view widens, speed lines) and felt (weapons.js: a jolt in the hands). s.dashHot stays until the gauge is below DASH.again
  function dashTold(s) {
    const P = G.player; s.dashHot = true; s.dashPop = 1;
    if (G.sfx && G.sfx.dash) G.sfx.dash(4);
    if (G.ui && G.ui.dashFull) G.ui.dashFull();
    P.fovKick = Math.max(P.fovKick || 0, 6);
    if (!G.fx || !G.fx.norm || !P.pos) return;
    const fx = -Math.sin(P.yaw), fz = -Math.cos(P.yaw);
    for (let i = 0; i < 12; i++) {
      const side = (i % 2 ? 1 : -1) * (0.8 + Math.random() * 0.8), d = 1.5 + Math.random() * 2;
      G.fx.norm.spawn(P.pos.x + fx * d - fz * side, P.pos.y + 0.5 + Math.random() * 1.3, P.pos.z + fz * d + fx * side, -fx * 9, 0.2, -fz * 9, 0.4, 0.1, 0.3, 1, 0.62, 0.32, 0.45, 0, 1);
    }
  }
  function dashTick(dt) {
    const P = G.player, s = S();
    if (P.dead) return;
    if (s.dashPop) s.dashPop = Math.max(0, s.dashPop - dt * 3);
    const r = (P.speedH || 0) / Math.max(1, CL.runRef(P));
    const v = Math.max(CL.dashRate(r, P.sliding), (s.dashT || 0) > now() ? DASH.fill / 100 : -1, G.abilities.breaching && G.abilities.breaching() ? DASH.ult / 100 : -1);
    s.dashUp = v > 0;
    const g0 = s.dash || 0;
    if (v > 0) dashFill(g0 + v * dt);
    else if (v < 0 && !((s.dashHold || 0) > now())) s.dash = Math.max(0, g0 + v * dt * (CL.has('assault_1a') ? DASH.wind : 1));
    if (s.dashHot && s.dash < DASH.again) { s.dashHot = false; if (G.sfx && G.sfx.dash) G.sfx.dash(0); } // (let go: the air falls away)
  }
  CL.onDash = function () { if (is('assault')) S().dashT = now() + DASH.dashT; };
  // 術士 臨界: its stacks. 狙撃手 鷹の目: a gun's hit farther off, stronger
  CL.dmgAdd = function (P, dist, src) {
    let a = 0;
    if (is('sniper') && CL.has('sniper_1a') && src === 'bullet') a += 0.4 * Math.min(1, dist / 30); // 鷹の目 (0 m nothing, 30 m and beyond +40%)
    if (is('mage')) a += CL.rxStacks() * 0.04;
    if (is('blade') && src === 'melee' && CL.has('blade_1a')) a += CL.blade() * 0.03; // 乱れ斬り: +3% a stack
    if (CL.qsLeft() > 0) a += QS.dmg; // 早替え (兵士): every blow, the melee weapon's too
    return a;
  };
  CL.fireAdd = () => (is('assault') ? (CL.dashSlow() ? DASH.empty : dashK() * DASH.rof) : 0) + (CL.qsLeft() > 0 ? QS.rof : 0); // 全力疾走 (突撃兵), 早替え (兵士: the guns' only - weapons.js W.stats)
  // 剣士: its stacks (+2% each); 突撃兵 血の昂り: a burst of speed after a kill
  CL.moveAdd = function () {
    let a = 0;
    if (is('blade')) a += CL.blade() * 0.02;
    if (CL.rushLeft() > 0) a += 0.25;
    return a;
  };
  // 剣士: stacks on every melee swing that lands (up to 10)
  CL.bladeMax = () => 10;
  CL.blade = () => { if (!is('blade')) return 0; const s = S(); if (s.blade && s.bladeT <= now()) s.blade = 0; return s.blade; };
  CL.onMeleeHit = function () { if (!is('blade')) return; const s = S(); s.blade = Math.min(CL.bladeMax(), CL.blade() + 1); s.bladeT = now() + 7.5; };
  CL.meleeSpeed = () => 1 + CL.blade() * 0.03;
  // 間合い (剣士): the melee weapon reaches 30% farther (melee.js W.meleeStats)
  CL.meleeRangeMul = () => (CL.has('blade_1b') ? 1.3 : 1);
  // 完全防御 (重装兵): a guard takes all of a blow from the front (the gauge and the front-only rule as they are: melee.js W.guardAbsorb)
  CL.guardFull = () => CL.has('heavy_1b');
  // 狙撃手: the focus gauge (filled while aiming down the sights): a shot is stronger by as much as the gauge holds (full +40%, half +20%) and
  // every shot goes through one foe. Only a full shot is 急所撃ち's sure crit and 一閃's beam (through all, 0.8 m across)
  CL.focus = () => (is('sniper') ? S().focus : 0);
  // (and a sniper's or a marksman's rifle comes up 2.5 times as fast in the same hands, a scope of many powers on it too: added to ADS速度, weapons.js W.stats)
  CL.adsAdd = (d) => (is('sniper') && d && (d.arch === 'sniper' || d.arch === 'dmr') ? 1.5 : 0);
  CL.spreadMul = (ads) => (is('sniper') ? 1 + 0.4 * (1 - ads) : is('assault') ? Math.max(0, 1 - dashK() * DASH.spr) : 1); // (突撃兵: 全力疾走)
  CL.shot = function (s) {
    if (!is('sniper')) return s;
    const st = S(), g = G.weapons.adsT > 0.6 ? Math.min(1, st.focus) : 0, full = g >= 1; // (the gauge rides on an aimed shot only)
    st.focus = 0;
    const o = Object.assign({}, s, { dmg: s.dmg * (1 + 0.4 * g), pierce: (s.pierce || 0) + 1, focusShot: { head: false, kill: false, full, g } });
    if (full && CL.has('sniper_2b')) { o.pierce = 999; o.beam = 0.4; }
    return o;
  };
  // a shot has struck (weapons.js traceShot, after the blow): a head gives half the gauge back, a head kill all of it (the start effect);
  // 一発入魂: a full shot's head a round, its kill one more
  CL.focusHit = function (e, info, s) {
    const f = s && s.focusShot; if (!f || !info.head || !is('sniper')) return;
    const P = G.player, st = S(), w = P.weapon, killed = G.combat.felled(e);
    const mag = (n) => { if (w && !P.meleeMode && !w.def.melee) w.mag = Math.min(G.weapons.stats(w).mag, w.mag + n); };
    if (!f.head) { f.head = true; st.focus = Math.max(st.focus, 0.5); if (f.full && CL.has('sniper_1b')) mag(1); }
    if (killed && !f.kill) { f.kill = true; st.focus = 1; if (f.full && CL.has('sniper_1b')) mag(1); }
  };
  // (a head struck by a round of 連続射撃 - weapons.js W.rapidShot, which neither uses the gauge nor is made stronger by it - fills it by v)
  CL.focusAdd = function (v) { if (is('sniper')) { const st = S(); st.focus = Math.min(1, st.focus + v); } };
  CL.sureCrit = (s, info) => !!(s && s.focusShot && s.focusShot.full && info.head && CL.has('sniper_2a')); // 急所撃ち (a full shot only)
  // 重装兵: a hit opens 3 s of 鉄壁 (-10%)
  CL.ironOn = () => is('heavy') && S().ironT > now();
  CL.ironRed = () => (CL.ironOn() ? 0.1 : 0);
  CL.onHurt = function () { if (is('heavy')) S().ironT = now() + 3; };
  // ---- 擲弾兵 (the grenade launcher's side of it is in weapons.js / abilities.js / combat.js) ----
  // 火薬庫: fragmentation grenades never run out (they can be thrown or fired with none in the pockets), your own blasts do not hurt you
  CL.infFrag = () => is('grenadier');
  CL.selfBlastSafe = () => is('grenadier');
  // クラスター弾: every throwable of yours (by hand, from the launcher, from the ultimate) scatters 3 small ones of its own kind
  CL.clusterAll = () => CL.has('grenadier_2a');
  // 爆風: your blasts throw foes twice as hard; one thrown into a wall is stunned (combat.js slamWatch)
  CL.blastKnockK = () => (CL.has('grenadier_2b') ? 2 : 1);
  CL.slam = () => CL.has('grenadier_2b');
  // 着発信管: the grenade launcher's rounds burst on whatever they meet first (a floor, a wall, a foe) instead of bouncing (or sticking)
  // on to the fuse; one that meets nothing still bursts when the fuse runs out (weapons.js fireProjectile). The little ones scattered
  // from them (クラスター弾, パンデモニウム) still bounce. Your own grenades throwing you about is for everyone: combat.js C.selfKnock
  CL.glImpact = () => CL.has('grenadier_1b');
  // 感圧信管: the grenade launcher's rounds that strike nobody lie where they come to rest, and go off as a foe comes near (weapons.js
  // fireProjectile; combat.js C.LAID, the rounds laid). The little ones scattered from them burst on their fuses as ever
  CL.glLay = () => CL.has('grenadier_1a');
  // 防弾盾: while aiming down the sights a shield takes what comes from the front (60% of max HP); it refills from 2 s after it was last
  // raised, all of it in 15 s; broken, it is back whole 20 s later. Down at once when a reload begins (the sights take a moment more)
  CL.shMax = () => G.player.stats.maxHp * 0.6;
  const SH = () => { const s = S(); if (s.shHp == null) s.shHp = CL.shMax(); return s; };
  CL.shieldRaised = () => CL.has('heavy_2a') && !G.player.meleeMode && G.weapons.adsT > 0.5 && !(G.player.weapon && G.player.weapon.reloading) && !G.player.dead;
  CL.shieldUp = () => CL.shieldRaised() && !(SH().shBrokeT > now()) && SH().shHp > 0;
  CL.shieldAbsorb = function (dmg, info) {
    if (dmg <= 0 || !CL.shieldUp() || info.fixed || info.src === 'dot' || info.src === 'fall') return dmg;
    const P = G.player, a = info.attacker, from = info.pos || (a && a.pos); if (!from) return dmg;
    const dx = from.x - P.pos.x, dz = from.z - P.pos.z, d = Math.hypot(dx, dz);
    if (d < 0.35) return dmg; // (something on top of you has no front)
    const f = P.forward(), fl = Math.hypot(f.x, f.z) || 1;
    if ((dx * f.x + dz * f.z) / (d * fl) < Math.cos(70 * Math.PI / 180)) return dmg;
    const s = SH(), cut = Math.min(dmg, s.shHp);
    s.shHp -= cut; s.shUpT = now();
    if (G.game.run) G.game.run.dmgTaken = (G.game.run.dmgTaken || 0) + cut; // (damage taken, as what the guard takes is: combat.js damagePlayer)
    const at = P.pos.clone(); at.y += 1.2; at.x += dx / d * 0.9; at.z += dz / d * 0.9;
    G.fx.sparks(at, null, 10, 0x9fd0ff, 6); s.shFlash = 1;
    if (G.sfx.shieldHit) G.sfx.shieldHit(); else G.sfx.impact(at, 'metal');
    if (s.shHp <= 0.01) {
      s.shHp = 0; s.shBrokeT = now() + SHUT;
      G.fx.sparks(at, null, 30, 0xcfe8ff, 9); G.fx.flash(at, 0x9fd0ff, 40, 0.2, 8);
      if (G.sfx.shieldBreak) G.sfx.shieldBreak(P.pos);
      G.ui.toastSmall('🔰 防弾盾が壊れた（20秒で復活）');
    }
    return dmg - cut;
  };
  // 不屈: a blow that would leave you at 0 leaves you at 1 and untouchable for 2 s, once every 90 s (before a soul lantern is spent)
  CL.gritLeft = () => Math.max(0, (S().gritT || 0) - now());
  CL.lethal = function (dmg) {
    const P = G.player;
    if (!CL.has('heavy_2b') || dmg < P.hp || CL.gritLeft() > 0) return dmg;
    S().gritT = now() + GRIT;
    P.invulnT = Math.max(P.invulnT || 0, 2);
    const c = P.pos.clone(); c.y += 1;
    G.fx.ring(P.pos.clone().setY(P.pos.y + 0.1), 2.2, 0xffd060, 0.5); G.fx.flash(c, 0xffc040, 50, 0.3, 10); G.fx.sparks(c, null, 24, 0xffd890, 8);
    if (G.sfx.invulnOn) G.sfx.invulnOn(); G.sfx.heartbeat(1);
    G.ui.toast('💢 不屈 — HP1で踏みとどまった（2秒間無敵）', 'warn');
    return Math.max(0, P.hp - 1);
  };
  // 術士: reactions (連鎖反応: +35%); 詠唱短縮: the skills and ultimates of an element cool down 20% faster
  CL.rxMul = () => (is('mage') ? (CL.has('mage_1a') ? 0.35 : 0.2) : 0);
  CL.ampAdd = () => (is('mage') ? 0.1 : 0);
  CL.cdMul = (sk) => (sk && CL.has('mage_1b') && G.Elem && G.Elem.skEl(sk.id) ? 0.8 : 1);
  // 臨界: +4% a reaction for 8 s (up to 10; each new one starts the 8 s again, then all go together); 魔法障壁: +8 overshield a reaction (up to 80)
  CL.rxStacks = () => { if (!CL.has('mage_2a')) return 0; const s = S(); if (s.rxN && (s.rxT || 0) <= now()) s.rxN = 0; return s.rxN || 0; };
  CL.onReaction = function (e, id, opts) {
    if (!is('mage') || (opts && (opts.echo || opts.enemy || opts.remote !== undefined))) return;
    if (CL.has('mage_2a')) { const s = S(); s.rxN = Math.min(10, CL.rxStacks() + 1); s.rxT = now() + 8; }
    if (CL.has('mage_2b')) G.combat.overshield(8, 80);
  };
  // 兵士 目利き: one more free reroll on every boon screen
  CL.freeRerolls = () => (is('soldier') ? 1 : 0);
  // ---- 早替え (兵士): a change of weapon (gun to gun, to or from the melee weapon: weapons.js W.switchTo, melee.js W.setMelee) gives QS.t s
  // of +20% damage (CL.dmgAdd) and +15% fire rate (CL.fireAdd); the gun put away is full QS.fill s later, a reload under way or not
  // (qsTick), unless it was taken up again first. A throwable or an item taken in hand is no change. The time a change takes is not touched
  const QS = (CL.QS = { t: 3, dmg: 0.2, rof: 0.15, fill: 1.5 });
  CL.qsLeft = () => (CL.has('soldier_2b') ? Math.max(0, (S().qsT || 0) - now()) : 0);
  CL.quickDraw = () => CL.has('soldier_2b'); // (the change's own motion in the hands: weapons.js W.flingTick / W.animate)
  CL.onSwap = function (from) {
    if (!CL.has('soldier_2b') || G.player.dead) return;
    S().qsT = now() + QS.t;
    if (from && from.def && !from.def.melee) from._qsFill = now() + QS.fill;
  };
  function qsTick() {
    const P = G.player, W = G.weapons;
    for (const w of P.weapons) {
      if (!w || !w._qsFill) continue;
      if (!CL.has('soldier_2b') || (w === P.weapon && !P.meleeMode)) { w._qsFill = 0; continue; } // (in the hands again before it was full: no)
      if (now() < w._qsFill) continue;
      w._qsFill = 0;
      const s = W.stats(w);
      if (s.noReload || (W.isHeat && W.isHeat(w)) || w.mag >= s.mag) continue;
      w.mag = s.mag; w.reloading = false; w.reloadT = 0;
      if (G.ui.qsFill) G.ui.qsFill(w);
      if (G.sfx.mech) G.sfx.mech('magIn', 0, 0.35);
    }
  }
  // ---- 追加砲撃 (兵士): every kill brings a small shell down on the live foe nearest the fallen one (within MORTAR.reach m; none there: none).
  // Its damage is MORTAR.k of a 支援砲撃 shell's, worked out as that shell's is (ultimates.js landed: the ultimate's level, mastery and
  // upgrades' damage while 支援砲撃 is the ultimate held, else its bare numbers; your damage, blast and ultimate damage on the blow),
  // a blast of MORTAR.r m, no slow. A kill by a shell brings the next one: each takes MORTAR.aim + MORTAR.lead s to come, so a chain
  // runs a link at a time. Seen and heard smaller than the ultimate's (CL.mortarIn / CL.mortarHit, mirrored in co-op: fxsync.js)
  const MORTAR = (CL.MORTAR = { k: 0.25, r: 3, reach: 10, aim: 0.35, lead: 0.65, maxLead: 2, knock: 5, size: 0.6 });
  const shells = (CL.shells = []);
  CL.mortarDmg = function () {
    const d = G.SKILL_BY_ID.ult_barrage; if (!d || !d.p) return 0;
    const u = G.player.skills && G.player.skills[0];
    return d.p.dmg * MORTAR.k * (u && u.id === 'ult_barrage' && G.abilities.ultPower ? G.abilities.ultPower(u) : 1);
  };
  const live = (o) => !!o && o.alive && !o.dying && !o.ally && o.hp > 0;
  function nearFoe(at, not) {
    let best = null, bd = MORTAR.reach * MORTAR.reach;
    for (const o of G.enemies.inRadius(at, MORTAR.reach)) {
      if (o === not || !live(o)) continue;
      const d = o.pos.distanceToSquared(at);
      if (d < bd) { bd = d; best = o; }
    }
    return best;
  }
  function mortarCall(e) {
    const at = e.pos.clone(), tgt = nearFoe(at, e);
    if (!tgt) return;
    shells.push({ at, tgt, p0: tgt.pos.clone(), t: 0, area: G.game.area, pt: null, led: true });
  }
  const UP = new THREE.Vector3(0, 1, 0);
  const ceilAbove = (p) => { const wh = G.world.raycast(new THREE.Vector3(p.x, p.y + 0.3, p.z), UP, 60); return wh ? wh.point.y : null; };
  const mortarR = () => MORTAR.r * (1 + (G.player.stats.explosionRadius || 0));
  // the shell coming in at pt: its warning ring, its shadow, the shell itself over its last moments, its whistle (all of the ultimate's, smaller)
  CL.mortarIn = function (pt) {
    G.vfx.shellIn(pt, mortarR(), MORTAR.lead, ceilAbove(pt), MORTAR.size);
    if (G.sfx.shellWhistle) G.sfx.shellWhistle(pt.clone(), MORTAR.lead, 0.4);
  };
  // the shell landing at pt: the blast (combat.js explode, small, the screen barely shaken), the earth it throws up (fewer clods)
  CL.mortarHit = function (pt) {
    const at = pt.clone(); at.y += 0.3;
    G.combat.explode(at, MORTAR.r, CL.mortarDmg(), { src: 'explosion', ult: true, small: true, shake: 0.1, color: 0xff8a40, knock: MORTAR.knock, mortar: true, noSkOn: true });
    G.vfx.shellBlast(pt, mortarR(), true);
  };
  function mortarTick(dt) {
    for (let i = shells.length - 1; i >= 0; i--) {
      const q = shells[i];
      if (q.area !== G.game.area || !G.world) { shells.splice(i, 1); continue; }
      q.t += dt;
      if (q.pt) { if (q.t >= MORTAR.lead) { shells.splice(i, 1); CL.mortarHit(q.pt); } continue; }
      if (q.t < MORTAR.aim) continue;
      // its mark: the foe as it will be when the shell lands (led by the way it went since the kill); gone already: the next nearest, unled
      let tg = q.tgt, lx = 0, lz = 0;
      if (!live(tg)) { tg = nearFoe(q.at, null); q.led = false; }
      if (!tg) { shells.splice(i, 1); continue; }
      if (q.led) {
        lx = (tg.pos.x - q.p0.x) / q.t * MORTAR.lead; lz = (tg.pos.z - q.p0.z) / q.t * MORTAR.lead;
        const l = Math.hypot(lx, lz); if (l > MORTAR.maxLead) { lx *= MORTAR.maxLead / l; lz *= MORTAR.maxLead / l; }
      }
      const pt = tg.pos.clone();
      const fl = G.world.floorBelow(pt.x + lx, tg.pos.y + 1.5, pt.z + lz);
      if (fl > -50 && Math.abs(fl - tg.pos.y) < 2.5) { pt.x += lx; pt.z += lz; pt.y = fl; }
      else { const f0 = G.world.floorBelow(pt.x, tg.pos.y + 1.5, pt.z); if (f0 > -50 && Math.abs(f0 - tg.pos.y) < 2.5) pt.y = f0; } // (a flyer: the floor under it, or where it is)
      q.pt = pt; q.t = 0;
      CL.mortarIn(pt);
    }
  }
  // a kill by the player (C.killEnemy): 血の昂り, 追加砲撃
  CL.onKill = function (e, info) {
    const P = G.player; if (!P || !e || (info && (info.enemy || info.remote !== undefined || info.others))) return; // (others: a team-mate's kill, js/coop/client.js K.makeQuietKill)
    if (CL.has('soldier_2a') && !(info && info.src === 'clear')) mortarCall(e);
    if (is('priest') && !(info && info.src === 'clear')) G.Priest.onKill();
    if (is('engineer') && G.Engineer && !(info && (info.src === 'clear' || info.others))) G.Engineer.onKill(e, info);
    if (is('para') && G.Para && !(info && info.src === 'clear')) G.Para.onKill();
    if (is('rider') && G.Bike && !(info && info.src === 'clear')) G.Bike.onKill(e, info);
    if (is('assault') && !P.dead && !(info && info.src === 'clear')) { dashFill(CL.dash() + DASH.kill); S().dashHold = now() + DASH.hold; if (G.Dual) G.Dual.onKill(); } // 全力疾走, 撃ち放題
    if (CL.has('assault_1b') && !P.dead) {
      const hp0 = P.hp; G.combat.heal(5, true); const healed = Math.round(P.hp - hp0);
      S().rushT = now() + 5;
      // seen and heard at once: the fallen foe's life runs into you as a red thread, the amount rises from the HP bar, the screen flashes green,
      // the view widens a little; while the speed lasts, speed lines and a red edge that fades with it (ui.js clsHud, player.js)
      const c = e.centerPos ? e.centerPos() : e.pos.clone(), to = P.chestPos();
      G.fx.beam(c, to, 0xff4058, 0.06, 0.3); G.fx.beam(c, to, 0xffc0c8, 0.02, 0.22); G.fx.sparks(c, null, 12, 0xff5068, 6);
      P.fovKick = Math.max(P.fovKick || 0, 7);
      if (G.ui.bloodRush) G.ui.bloodRush(healed);
      if (G.sfx.heal) G.sfx.heal(); if (G.sfx.heartbeat) G.sfx.heartbeat(0.7); G.sfx.whoosh(0.35, 0.6, true); if (G.sfx.rush) G.sfx.rush(); // (rush: the cue that the haste is on)
    }
  };
  CL.rushLeft = () => (CL.has('assault_1b') ? Math.max(0, (S().rushT || 0) - now()) : 0);
  // the speed lines: while 血の昂り lasts, fading with it; a burst as 全力疾走 fills up, a few while it is full and you are on the move
  CL.rushLines = () => { const a = CL.rushLeft() / 5 * 0.45; if (!is('assault')) return a; const s = S(); return Math.max(a, (s.dashPop || 0) * 0.6, s.dashHot && (G.player.speedH || 0) > 6 ? 0.16 : 0); };
  // ---- 見切り (剣士): the guard key pressed just before a blow lands parries it (the guardians' duel window, duel.js D.win: no gold flash here).
  // A melee blow is struck back at 200% of the heavy blow; a shot is only stopped. Pressing again too soon after a press that caught nothing does nothing.
  CL.parryPress = function () {
    const P = G.player; if (!CL.has('blade_2a') || !P.meleeMode || P.dead) return;
    const s = S(), t = now(), lock = G.Duel ? G.Duel.LOCK : 0.6;
    if (s.pyT != null && t - s.pyT < lock && !s.pyOk) return;
    s.pyT = t; s.pyOk = false;
  };
  let pyTok = null;
  CL.parry = function (amount, info) {
    if (!CL.has('blade_2a') || info.fixed || (info.src !== 'melee' && info.src !== 'ranged')) return false;
    if (G.Duel && G.Duel.mine && G.Duel.mine()) return false;
    const P = G.player, s = S(), t = now(), win = G.Duel ? G.Duel.win() : 0.3;
    if (s.pyT == null || t < s.pyT || t - s.pyT > win) return false;
    if (s.pyOk && t - (s.pyOkT || 0) > 0.15) return false; // (one press: the blows that land together with the first one)
    s.pyOk = true; if (!(s.pyOkT && t - s.pyOkT <= 0.15)) { s.pyOkT = t; pyTok = {}; } // (pyTok: what one press gives back is one swing, however many it answers - melee.js ms.tok)
    const a = info.attacker, from = (a && a.centerPos ? a.centerPos() : null) || info.pos || P.pos.clone().add(P.forward());
    const at = P.pos.clone(); at.y += 1.3; at.lerp(from, 0.35);
    G.fx.sparks(at, null, 26, 0xffd860, 10); G.fx.sparks(at, null, 10, 0xffffff, 6); G.fx.flash(at, 0xffe0a0, 40, 0.15, 7);
    if (G.sfx.clang) G.sfx.clang(null); else G.sfx.impact(at, 'metal');
    P.addShake(0.5);
    if (G.weapons.gd) { G.weapons.gd.kick = 1; G.weapons.gd.pk = 0.2; }
    if (info.src === 'melee' && a && a.alive && a.isEnemy && !a.ally) {
      const ms = G.weapons.meleeStats(P.melee), d = a.pos.clone().sub(P.pos).setY(0);
      if (d.lengthSq() > 1e-6) d.normalize();
      G.combat.damageEnemy(a, ms.dmg * ms.heavy[0] * 2, { src: 'melee', heavy: true, pos: a.centerPos(), dir: d, knock: 7, parried: true, tok: pyTok });
    }
    return true;
  };
  // ---- 飛燕 (剣士): the heavy blow sends a crescent of its edge flying 12 m on (through foes, 60% of the blow); it breaks on a wall
  const slashes = [];
  CL.onHeavy = function (o, f, dmg, tok) {
    if (!CL.has('blade_2b')) return;
    const P = G.player, dir = f.clone();
    const pitch = Math.max(-0.45, Math.min(0.45, Math.asin(Math.max(-1, Math.min(1, dir.y)))));
    const h = Math.hypot(dir.x, dir.z) || 1; dir.set(dir.x / h * Math.cos(pitch), Math.sin(pitch), dir.z / h * Math.cos(pitch));
    const start = P.pos.clone(); start.y += 1.15; start.addScaledVector(dir, 0.7);
    const wh = G.world.raycast(start, dir, 12.4), L = wh ? Math.max(0.6, wh.t - 0.15) : 12;
    const el = G.Elem && G.Elem.wEl ? G.Elem.wEl(P.melee) : null, col = el && G.Elem.BY[el] ? G.Elem.BY[el].hex : 0xbfe4ff;
    const tilt = (Math.random() < 0.5 ? -1 : 1) * (0.25 + Math.random() * 0.2);
    if (G.vfx.skySlash) G.vfx.skySlash(start, dir, L, 32, col, wh ? 1 : 0, tilt);
    if (G.sfx.skySlash) G.sfx.skySlash(); else G.sfx.whoosh(0.4, 1.0);
    slashes.push({ p: start, d: dir, L, s: 0, dmg: dmg * 0.6, hit: new Set(), area: G.game.area, col, tilt, tok }); // (tok: the swing it came of, melee.js)
  };
  function slashTick(dt) {
    for (let i = slashes.length - 1; i >= 0; i--) {
      const q = slashes[i];
      if (q.area !== G.game.area) { slashes.splice(i, 1); continue; }
      const s0 = q.s; q.s = Math.min(q.L, q.s + 32 * dt);
      const a = q.p.clone().addScaledVector(q.d, s0), b = q.p.clone().addScaledVector(q.d, q.s), mid = a.clone().lerp(b, 0.5);
      for (const e of G.enemies.inRadius(mid, (q.s - s0) / 2 + 2.6)) {
        if (!e.alive || e.dying || e.ally || q.hit.has(e)) continue;
        const c = e.centerPos(), ab = b.clone().sub(a), t = ab.lengthSq() > 1e-9 ? Math.max(0, Math.min(1, c.clone().sub(a).dot(ab) / ab.lengthSq())) : 0;
        const near = a.clone().addScaledVector(ab, t), off = c.clone().sub(near);
        if (Math.abs(off.y) > 1.1 + (e.height || 1.8) * 0.4 || Math.hypot(off.x, off.z) > 1.15 + (e.radius || 0.5)) continue;
        q.hit.add(e);
        G.combat.damageEnemy(e, q.dmg, { src: 'melee', pos: c, dir: q.d.clone(), knock: 4, swallow: true, tok: q.tok });
        G.fx.sparks(c, null, 16, q.col, 8); G.fx.sparks(c, null, 6, 0xffffff, 5);
        if (G.vfx.slash) G.vfx.slash(c, q.d, 0.95, 1.5, q.col, { dur: 0.16, tilt: q.tilt * 2.4, tail: 0.8 });
        if (G.sfx.meleeHit) G.sfx.meleeHit(true, 'blade', false);
      }
      if (q.s >= q.L) slashes.splice(i, 1);
    }
  }
  CL.slashes = slashes;
  // every frame (game.js, next to the boons' tick)
  CL.tick = function (dt) {
    const P = G.player; if (!P) return;
    slashTick(dt);
    if (is('assault')) dashTick(dt);
    if (G.Dual) G.Dual.tick(dt);
    if (G.Priest) G.Priest.tick(dt);
    if (G.Engineer && G.Engineer.tick) G.Engineer.tick(dt);
    if (G.Para) G.Para.tick(dt);
    if (G.Bike) G.Bike.tick(dt);
    if (shells.length) mortarTick(dt);
    qsTick();
    if (CL.has('heavy_2a')) {
      const s = SH(), mx = CL.shMax();
      if (CL.shieldRaised()) s.shUpT = now();
      if (s.shBrokeT && s.shBrokeT <= now()) { s.shBrokeT = 0; s.shHp = mx; if (G.sfx.shieldUp) G.sfx.shieldUp(); G.ui.toastSmall('🔰 防弾盾が復活した'); }
      else if (!s.shBrokeT && now() - (s.shUpT || -9) > 2) s.shHp = Math.min(mx, s.shHp + mx / 15 * dt);
      if (s.shHp > mx) s.shHp = mx;
      s.shFlash = Math.max(0, (s.shFlash || 0) - dt * 4);
    }
    // the 秘伝の書 (tome.js): the scrolls lying about, the one in the hands, the markers
    if (G.Tome) G.Tome.tick(dt);
    // a perk still owed with no scroll for it (joined a run under way, a run resumed before its scroll was read): its scroll is
    // brought back once the area is quiet (tome.js TM.owed: where it lay, or before you)
    const GM = G.game;
    if (CL._offering && GM.state === 'playing' && !document.querySelector('#screens :is(.pk-card, .nu-pk)')) CL._offering = false; // (its screen was taken down without a choice)
    if (!CL._offering && GM.state === 'playing' && GM.areaCleared && (!GM.rewardPending || GM.boonAside(GM.rewardPending)) && !GM.transitioning && !P.dead && now() > (CL._dueT || 0)) {
      CL._dueT = now() + 2;
      if (G.Tome) G.Tome.owed(); else if (CL.perkDue() > 0) CL.offerPerks(null);
    }
    if (!is('sniper')) return;
    const st = S();
    const q0 = Math.floor(st.focus * 4 + 1e-6);
    const Wp = G.weapons, w = P.weapon, an = Wp.anim || {};
    const aiming = !P.meleeMode && !!w && Wp.adsT > 0.9 && !w.reloading && !(Wp.switchT > 0) && !(an.melee > 0) && !(an.throwT > 0) && !P.mantle && !P.pileState
      && !(G.ItemAnim && G.ItemAnim.busy()) && !(G.GrenHold && G.GrenHold.active()) && !(G.abilities.wheelOpen && G.abilities.wheelOpen());
    if (aiming) st.focus = Math.min(1, st.focus + dt / 1.5 * (CL.has('sniper_1b') ? 2 : 1)); // (一発入魂: twice as fast)
    else if (st.focus > 0) st.focus = Math.max(0, st.focus - dt * 0.5);
    const q = Math.floor(st.focus * 4 + 1e-6);
    if (q > q0 && G.sfx && G.sfx.focus) G.sfx.focus(q); // (a quiet blip each quarter, a chime when full)
  };
  // ---- the start effect as a table, the perks as cards (class screen, status screen). taken: the perks chosen (the status screen)
  // live: the status screen's, with what one has now in place of what the class begins with
  // (息切れ知らず learnt: an empty gauge is no weakness any more)
  CL.minusNow = (c) => (c.id === 'assault' && CL.has('assault_1a') ? c.minus.split('・').filter((t) => !/^全力疾走/.test(t)).join('・') : c.minus);
  CL.pasHTML = function (c, live) {
    if (!c.pas) return '';
    const now = live && c.id === 'priest' && G.Priest ? G.Priest.now() : live && c.id === 'engineer' && G.Engineer ? G.Engineer.now() : live && c.id === 'para' && G.Para ? G.Para.now() : live && c.id === 'rider' && G.Bike ? G.Bike.now() : {};
    return CL.pasOf(c).map((p) => `<div class="cls-pas"><div class="cls-pas-h">${p.icon} <b>${esc(p.name)}</b></div>
      <table>${p.rows.map((r) => `<tr><td>${esc(r[0])}</td><td class="on${r[2] ? ' dn' : ''}">${esc(now[r[0]] || r[1])}</td></tr>`).join('')}</table>
      ${p.notes.map((n) => `<div class="cls-pas-n">${esc(live && c.id === 'assault' && CL.has('assault_1a') ? n.replace('約5秒', '約10秒') : n)}</div>`).join('')}</div>`).join('');
  };
  CL.perksHTML = function (c, taken, pic) {
    const pairs = PERKS[c.id]; if (!pairs) return '';
    const got = taken || [];
    return `<div class="cls-pk">${pairs.map((pair, t) => {
      const pick = pair.find((pk) => got.indexOf(pk.id) >= 0), open = !taken || t <= got.length;
      return `<div class="cls-pk-t${taken && !pick && !open ? ' later' : ''}"><div class="cls-pk-h">📜 秘伝 ${CL.TIER[t]}${taken && !pick ? `<em>${t === got.length ? '次の守護者で選ぶ' : 'まだ選べない'}</em>` : ''}</div>
        ${pair.map((pk) => { const has = got.indexOf(pk.id) >= 0; return `<div class="cls-pk-c${pick ? (has ? ' on' : ' off') : ''}"><span class="cls-pk-ic">${pic ? pic(pk.icon) : pk.icon}</span><div><b>${esc(pk.name)}</b>${has ? '<i>会得</i>' : ''}<small>${esc(pk.desc)}</small></div></div>`; }).join('')}</div>`;
    }).join('')}</div>`;
  };
  // the perk screen's markup: class c, tier (0 / 1), the perks already learnt; tome: written on the open scroll (tome.js lays .pk-sheet
  // over its sheet, or makes it a sheet of its own: .flat). Also built by the warm-ups (ui.js warmChoice / warmLayout)
  // (offer: the cards to show, when not the tier's own two)
  CL.perkHTML = function (c, tier, mine, tome, offer) {
    if (G.NuPick) return G.NuPick.perkPage(c, tier, mine, tome, offer);
    const pairs = PERKS[c.id], pair = offer || pairs[tier], nextPair = pairs[tier + 1];
    const card = (pk, i) => `<div class="card pk-card" data-i="${i}" style="--rc:${c.col};animation-delay:${i * 0.14}s"><span class="c-key">${i + 1}</span>
      ${pk.tier !== tier + 1 ? `<span class="pk-other">${CL.TIER[pk.tier - 1]}</span>` : ''}<div class="pk-ic">${pk.icon}</div><div class="pk-name">${esc(pk.name)}</div><div class="pk-desc">${esc(pk.desc)}</div></div>`;
    const foot = (mine.length ? `<div class="pk-f"><span>会得した秘伝</span>${mine.map((pk) => `<b>${pk.icon} ${esc(pk.name)}</b>`).join('')}</div>` : '')
      + (nextPair ? `<div class="pk-f dim"><span>次の守護者で（${CL.TIER[tier + 1]}）</span>${nextPair.map((pk) => `<b>${pk.icon} ${esc(pk.name)}</b>`).join('<i>／</i>')}</div>` : '');
    const keys = `<div class="pk-keys">クリック／${pair.map((p, i) => i + 1).join('・')}：選択 ／ ←→・ホイール：切替 → Enter：決定 ／ 選び直し不可</div>`;
    const cards = `<div class="pk-cards${pair.length > 2 ? ' n3' : ''}">${pair.map(card).join('')}</div>`;
    return tome ? `<div class="pk-wrap tome" style="--cc:${c.col}"><div class="pk-sheet">
      <div class="pk-head"><div class="pk-title">秘伝 ${CL.TIER[tier]}</div><div class="pk-cls">${c.icon} ${esc(c.name)}「${CL.pasOf(c).map((p) => esc(p.name)).join('・')}」</div></div>
      ${cards}
      ${foot ? `<div class="pk-foot">${foot}</div>` : ''}
    </div>${keys}${G.ui.goRow()}</div>` : `<div class="pk-wrap" style="--cc:${c.col}">
      <div class="pk-head"><div class="pk-title">秘伝 ${CL.TIER[tier]}</div><div class="pk-cls">${c.icon} ${esc(c.name)}「${CL.pasOf(c).map((p) => esc(p.name)).join('・')}」</div></div>
      ${cards}
      ${keys}${G.ui.goRow()}
      ${foot ? `<div class="pk-foot">${foot}</div>` : ''}
    </div>`;
  };
  // ---- the choice of a perk: the class's colour round two big cards (not the boon screen's look).
  // after(): what comes next; none: back to the game. Click or 1 / 2; wheel / arrows + Enter.
  // o (the 秘伝の書, tome.js): { one: one scroll's choice only (easy's second is a scroll of its own), tome: written on the open scroll
  // in the hands (tome.js lays .pk-sheet over its sheet each frame), done(pk): told once a perk is taken }
  CL.offerPerks = function (after, o) {
    o = o || {};
    const P = G.player, GM = G.game, c = CL.of(P.cls), pairs = PERKS[c.id];
    const tier = CL.perksOf(P).length;
    if (!pairs || tier >= 2 || CL.perkDue() <= 0) { CL._offering = false; if (after) after(); return; }
    CL._offering = true;
    GM.state = 'buff';
    G.input.exitLock();
    const pair = pairs[tier];
    const s = G.ui.screen(CL.perkHTML(c, tier, CL.perksOf(P).map((id) => CL.PERK[id]), !!o.tome, pair), (G.NuPick ? 'nu-scr ' : '') + (o.tome ? 'live tome' : 'live'));
    G.ui.redeal(s);
    let picked = false;
    const els = [...s.querySelectorAll('.pk-card')];
    const pick = (i) => {
      if (picked || !pair[i]) return; picked = true;
      els.forEach((el, k) => el.classList.add(k === i ? 'picked' : 'unpicked'));
      G.sfx.ui('rare');
      const pk = pair[i];
      setTimeout(() => {
        P.perks = (P.perks || []).filter((id) => CL.PERK[id] && id !== pk.id && (CL.PERK[id].tier !== pk.tier || pk.tier !== tier + 1)).concat(pk.id); // (one from the other volume is added to what is held)
        P._skm = null; P.recalc();
        if (pk.id === 'heavy_2a') { const st = S(); st.shHp = CL.shMax(); st.shBrokeT = 0; }
        G.ui.toast(`📜 秘伝「${pk.name}」を会得した`, 'good');
        G.ui.clearScreen(); G.ui._buffKeys = null;
        if (!o.one && CL.perkDue() > 0) { CL.offerPerks(after); return; } // (easy without the scrolls: the second right after the first)
        CL._offering = false; CL._dueT = now() + 2;
        if (o.done) { try { o.done(pk); } catch (e) { console.error(e); } }
        if (after) { GM.state = 'playing'; after(); } else GM.resume();
      }, 320);
    };
    if (G.NuPick) { G.NuPick.perks(s, pair.length, pick); return; }
    const lit = G.ui.wireCards(els, s.querySelector('.pick-go'), pick, () => picked);
    G.ui._buffApi = { pick: (i) => pick(i), move: lit.move, confirm: lit.confirm, reroll: () => {} };
    G.ui._buffKeys = (code) => { if (code === 'Digit1' || code === 'Numpad1') pick(0); else if (code === 'Digit2' || code === 'Numpad2') pick(1); else if (code === 'Digit3' || code === 'Numpad3') pick(2); else if (code === 'ArrowLeft' || code === 'ArrowRight') G.ui._buffApi.move(code === 'ArrowLeft' ? -1 : 1); };
    setTimeout(() => G.sfx.ui('card'), 120); setTimeout(() => G.sfx.ui('card'), 260);
  };
  // what turns up more often for the class (x1.3)
  CL.weight = function (o) { const c = G.player && CL.of(G.player.cls); return c && c.fav && o && c.fav(o) ? 1.3 : 1; };
  // boons that suit the class turn up more often within their rarity (the rarity itself is not touched): [weight, test]
  const M = (b, ks) => !!b.mods && ks.some((k) => (b.mods[k] || 0) > 0);
  const BOON = {
    para: [1.5, (b) => b.cat === 'mobility' || M(b, ['reloadSpeed', 'moveSpeed', 'critChance'])],
    assault: [1.5, (b) => b.cat === 'mobility' || M(b, ['fireRate', 'reloadSpeed', 'magSize', 'moveSpeed'])],
    sniper: [2, (b) => M(b, ['headMul', 'critChance', 'critMul', 'range', 'adsSpeed'])],
    blade: [1.5, (b) => b.cat === 'melee' || M(b, ['meleeDmg', 'meleeCd', 'meleeRange', 'meleeRecover', 'guardHp'])],
    heavy: [1.3, (b) => b.cat === 'defense' || M(b, ['maxHp', 'armor', 'maxHpPct', 'guardHp'])],
    mage: [1.3, (b) => b.cat === 'attr' || b.cat === 'element' || b.cat === 'skill' || M(b, ['elMastery', 'skillDmg', 'skillCd'])],
    grenadier: [1.5, (b) => M(b, ['explosionDmg', 'explosionRadius', 'grenadeDmg', 'throwPow']) || ['g_cluster', 'g_refund', 'g_radius', 'e_bandolier'].indexOf(b.id) >= 0],
    rider: [1.4, (b) => b.cat === 'mobility' || b.id.startsWith('rd_') || M(b, ['skillDmg', 'moveSpeed', 'maxHp'])],
    priest: [1.4, (b) => b.cat === 'defense' || b.id.startsWith('pr_') || M(b, ['healMul', 'maxHp', 'maxHpPct', 'guardHp'])],
    engineer: [1.4, (b) => b.id.startsWith('en_') || M(b, ['reloadSpeed', 'magSize', 'skillDmg', 'maxHp'])],
  };
  CL.boonFav = (b, cls) => { const x = BOON[cls || (G.player && G.player.cls)]; return !!x && !!b && b.cat !== 'curse' && !b.skill && x[1](b); };
  CL.boonW = (b) => (CL.boonFav(b) ? BOON[G.player.cls][0] : 1);
  // The class's own kinds of gun and blade: within a rarity about half the picks are one of them, however few of them there are (the rest fall
  // evenly over the whole list); its other favourites keep x1.3. One weighted draw either way, so every class spends the random stream alike.
  CL.FAV_ARMS = 0.5;
  CL.pick = function (r, list) {
    if (!list.length) return undefined;
    if (list.every((o) => CL.weight(o) === 1)) return r.pick(list);
    const arm = (o) => (o.kind === 'weapon' || o.kind === 'melee') && CL.weight(o) > 1, n = list.length, f = list.filter(arm).length;
    if (!f || f === n) return r.weighted(list, (o) => CL.weight(o));
    const T = CL.FAV_ARMS + (1 - CL.FAV_ARMS) * f / n, w = Math.max(1.3, T * (n - f) / (f * (1 - T)));
    return r.weighted(list, (o) => (arm(o) ? w : CL.weight(o)));
  };
  // a class whose own arms are every blade (the pick above cannot lean within a list that is all its own): on a shop's weapon island each
  // pedestal holds a melee weapon this often, and this many of them may - [chance, most]. Anyone else: null (game.js keeps its own odds, one at most).
  CL.meleeShelf = () => (G.player && G.player.cls === 'blade' ? [0.5, 2] : null);
  // the 不屈の城塞 of a team-mate near you takes a quarter off what you suffer (co-op hooks this in)
  CL.allyGuard = () => false;

  // ---------------- the choice: a list on the left, the chosen class on the right (a turning 3D figure, its kit, its numbers) ----------------
  const U = G.U;
  const esc = U.esc;
  const BASE_HP = 100;
  // the stats a class starts a run with: the player's base stats with the class folded in the way Player.recalc does it (no gear, no boons)
  CL.stats = function (c) {
    const s = Object.assign({}, G.PLAYER_BASE), m = CL.mods({ cls: c.id });
    for (const k in m) if (typeof m[k] === 'number') s[k] = (s[k] || 0) + m[k];
    s.maxHp = Math.max(10, Math.round(c.hp * Math.max(0.2, 1 + (s.maxHpPct || 0))));
    return s;
  };
  // the numbers on the class screen come from the same functions the game uses
  CL.numbers = function (c) {
    const s = CL.stats(c);
    return { hp: s.maxHp, move: Math.round((1 + (s.moveSpeed || 0)) * 100), grapple: Math.round(G.grappleCdOf(s) * 10) / 10 };
  };
  const wDef = (id) => G.WEAPON_BY_ID[id] || G.MELEE_BY_ID[id];
  const sk = (id) => G.SKILL_BY_ID[id] || (G.ULTS || []).find((u) => u.id === id) || { name: id, icon: '', desc: '' };
  const rec = (c) => { const r = G.save && G.save.data.records.byClass && G.save.data.records.byClass[c.id]; if (!r) return '—'; const R = G.Run, x = R.topExtra(r.clears || {}), cl = ['easy', 'normal', 'hard'].filter((k) => R.cleared(k, r.clears || {})).map((k) => R.DIFFS[k].name).concat(x ? [R.label({ id: 'extra', lv: x })] : []).join('・'); return `最深エリア ${r.bestArea}${cl ? `／クリア ${cl}` : ''}`; };
  const bar = (label, v, lo, hi, txt, good) => { const k = Math.max(0.04, Math.min(1, (v - lo) / (hi - lo))); return `<div class="cls-bar"><span>${label}</span><i><b style="width:${(k * 100).toFixed(0)}%;background:${good ? 'var(--cc)' : '#c06050'}"></b></i><em>${txt}</em></div>`; };
  CL.detailHTML = function (c) {
    const k = G.Meta && G.Meta.kitOf ? G.Meta.kitOf(c.id) : c; // (the kit as the class's 功績 branch makes it, meta.js)
    const n = CL.numbers(c), g = G.armAt(wDef(k.gun), k.gunRar), mel = G.armAt(wDef(k.melee), k.meleeRar); // (raised to the grade bought where the kind has no piece of it: meta.js M.raised)
    const kitAtts = Object.values(k.atts || {}).map((id) => G.ATT_BY_ID[id]).filter(Boolean);
    const R = (r) => (G.RARITY[r] ? G.RARITY[r].color : '#ccc');
    const kitRow = (tag, icon, name, rar, sub, two) => `<div class="cls-kit"><span class="cls-tag">${tag}</span><span class="cls-kic">${icon}</span><div><b style="color:${R(rar)}">${esc(name)}</b>${two || ''}${sub ? `<small>${sub}</small>` : ''}</div></div>`;
    // the skill and the ultimate: the status screen's own card for them (its cooldown, damage, range and the numbers in the text are the game's)
    const st = CL.stats(c);
    const skRow = (tag, id, ult) => { let card = ''; try { card = G.StatusUI.previewSkill(id, st); } catch (e) { const d = sk(id); card = `<div class="sc"><div class="sc-d">${esc(d.desc)}</div></div>`; } return `<div class="cls-skill${ult ? ' ult' : ''}"><span class="cls-tag">${tag}</span>${card}</div>`; };
    return `<div class="cls-head"><span class="cls-big">${c.icon}</span><div><div class="cls-title">${c.name}</div><div class="cls-sub">${esc(c.role)}</div></div></div>
      ${CL.pasOf(c).map((p) => `<div class="cls-merit"><span class="cls-merit-ic">${p.icon}</span><div><small>固有効果「${esc(p.name)}」</small><b>${esc(p.short)}</b></div></div>`).join('')}
      <div class="cls-cols">
        <div class="cls-col">
          <div class="cls-sec">装備</div>
          ${kitRow('銃', g.icon || '🔫', g.name, g.rarity, esc(g.cat || '') + kitAtts.map((a) => `・${a.icon}${a.name}付き`).join(''), CL.pair(c))}
          ${kitRow('近接', mel.icon || '🗡️', mel.name, mel.rarity, esc(mel.cat || ''))}
          <div class="cls-sec">スキル</div>
          ${skRow('スキル', k.skill, false)}
          ${skRow('アルティメット', k.ult, true)}
          ${G.Inv && G.Inv.bagHTML ? `<div class="cls-sec">インベントリ</div>${G.Inv.bagHTML(c.id)}` : ''}
        </div>
        <div class="cls-col">
          <div class="cls-sec">固有効果</div>
          ${CL.pasHTML(c)}
          <div class="cls-sec">秘伝 — 守護者撃破ごとに2枚から1枚</div>
          ${CL.perksHTML(c)}
          <div class="cls-trait up"><span>▲ 長所</span>${esc(c.plus)}</div>
          <div class="cls-trait dn"><span>▼ 短所</span>${esc(c.minus)}</div>
          <div class="cls-sec">能力</div>
          ${bar('基礎HP', n.hp, 70, 150, n.hp, n.hp >= BASE_HP)}
          ${bar('移動速度', n.move, 85, 110, n.move + '%', n.move >= 100)}
          ${bar('グラップル', 32 - n.grapple, 0, 18, 'CT ' + n.grapple + '秒', n.grapple <= 18)}
          <div class="cls-sec">その他</div>
          <div class="cls-kv"><span>出やすい装備・加護</span><b>${esc(c.favName)}</b></div>
          <div class="cls-kv"><span>見た目</span><b>${esc(c.look)}</b></div>
          <div class="cls-kv"><span>記録</span><b>${esc(rec(c))}</b></div>
        </div>
      </div>`;
  };
  // the preview: a figure in the class's clothes holding its gun, slowly turning (drag to turn it). Drawn by the game's own renderer
  // into a target of its own and put on a 2D canvas (statusui.js SU.view: no WebGL context of its own - the one it had stayed after
  // the screen was closed, and one made at each opening took a second or two on a phone to make its shaders and reflections again).
  // The scene and its reflections are made once a session (the reflections behind the loading screen: CL.warmEnv); the view and its
  // canvas (moved into each screen) while the screen is open
  const PV = { view: null, cv: null, ctx: null, pr: 1, scene: null, env: null, cam: null, fig: null, raf: 0, yaw: 0.5, drag: null };
  function pvInit() {
    if (!PV.scene) pvScene();
    pvEnv();
    if (PV.view) return true;
    const SU = G.StatusUI; if (!G.renderer || !SU || !SU.view) return false;
    PV.pr = Math.min(2, window.devicePixelRatio || 1); PV.view = SU.view();
    if (!PV.view.size(300 * PV.pr, 400 * PV.pr)) { PV.view = null; return false; }
    PV.cv = document.createElement('canvas'); PV.cv.className = 'cls-cv'; PV.ctx = PV.cv.getContext('2d');
    return true;
  }
  // something for the metal to reflect (a dim room with a warm light above): without it plate and steel come out black. Made with the
  // game's renderer, once, and kept (some 6 MB): made at each opening it took from 5 ms to a second - three's PMREM makes and lets
  // go a material of its own each time, and its shader went with it now and then
  function pvEnv() {
    if (PV.env || !G.renderer || !G.StatusUI || !G.StatusUI.lend) return;
    try {
      const env = new THREE.Scene(), pm = new THREE.PMREMGenerator(G.renderer);
      env.add(new THREE.Mesh(new THREE.SphereGeometry(10, 16, 12), new THREE.MeshBasicMaterial({ color: 0x4e473c, side: THREE.BackSide })));   // (dim: the walls of a vault, not a studio's white)
      const lamp = new THREE.Mesh(new THREE.PlaneGeometry(8, 8), new THREE.MeshBasicMaterial({ color: 0xfff0d8 })); lamp.position.set(0, 8, 2); lamp.rotation.x = Math.PI / 2; env.add(lamp);
      const side = new THREE.Mesh(new THREE.PlaneGeometry(6, 6), new THREE.MeshBasicMaterial({ color: 0x9a9080 })); side.position.set(-8, 2, 0); side.rotation.y = Math.PI / 2; env.add(side);
      G.StatusUI.lend(() => { PV.env = pm.fromScene(env, 0.04).texture; }); pm.dispose();
      env.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); });
    } catch (e) { PV.env = null; /* plain lights only */ }
    if (PV.scene) PV.scene.environment = PV.env;
  }
  CL.warmEnv = function () { if (G.NuClass) return G.NuClass.warmEnv(); try { if (!PV.scene) pvScene(); pvEnv(); } catch (e) { /* made at the first opening */ } };
  function pvScene() {
    PV.scene = new THREE.Scene();
    // (lit as a figure by a lamp in a dark vault: a warm key from in front and a little above, a weak cool fill from the other side,
    // a dim sky / floor bounce, and an edge light from behind to part it from the dark - the class's colour only a touch in it)
    PV.scene.add(new THREE.HemisphereLight(0xc4bcb0, 0x2a241c, 0.85));
    const key = new THREE.DirectionalLight(0xffe2c4, 3.4); key.position.set(1.4, 3.0, 3.6); PV.scene.add(key);
    const fill = new THREE.DirectionalLight(0x98a2ae, 0.55); fill.position.set(-3.2, 0.8, 2.2); PV.scene.add(fill);
    PV.rim = new THREE.DirectionalLight(0xe8dcc8, 2.6); PV.rim.position.set(-2.2, 2.6, -3.2); PV.scene.add(PV.rim);
    PV.disc = new THREE.Mesh(new THREE.CircleGeometry(0.75, 48), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.22 }));
    PV.disc.rotation.x = -Math.PI / 2; PV.disc.position.y = 0.005; PV.scene.add(PV.disc);
    PV.cam = new THREE.PerspectiveCamera(30, 1, 0.1, 50);
  }
  // the screen gone (its canvas off the page): the view let go, and the figure (made again at the next opening)
  function pvDrop() {
    if (PV.fig) PV.scene.remove(PV.fig.root);
    try { if (PV.view) PV.view.dispose(); } catch (e) { /* gone with the context */ }
    PV.view = PV.cv = PV.ctx = PV.fig = PV.cls = null; PV.drag = null;
  }
  // made once, on the title or in the hall (warmup.js W.later): every class's figure, so that its shaders - as this view draws them: its
  // lights, its reflections, tone mapped to sRGB - and the reflections' blur are made before the first opening, which otherwise
  // stopped for them. The shaders are only started here (the drivers link them on threads of their own); the figures are drawn once
  // into the view when they are done (the first draw into a target of a kind makes some drivers build a shader again: post.js)
  // (warmFigure: one class's figure made ahead of it, W.later asks for them one at a time)
  let viewWarm = null; const ahead = new Map();
  CL.warmFigure = function (c) { if (!viewWarm && !PV.view && !ahead.has(c.id)) ahead.set(c.id, figureOf(c)); };
  CL.warmView = function () { return viewWarm || (viewWarm = G.NuClass ? G.NuClass.warm(CL.LIST.map((c) => ahead.get(c.id) || figureOf(c))).then(() => ahead.clear()) : new Promise((ok) => { try { warmFigures(ok); } catch (e) { ok(); } })); };
  function warmFigures(ok) {
    if (PV.view || !pvInit()) return ok();
    let g = null;
    try {
      g = new THREE.Group(); for (const c of CL.LIST) { try { g.add((ahead.get(c.id) || figureOf(c)).root); } catch (e) { /* made at its opening */ } }
      ahead.clear();
      PV.scene.add(g); PV.cam.position.set(0, 1.3, 5.6); PV.cam.lookAt(0, 0.95, 0);
      G.StatusUI.lend((R) => { R.setRenderTarget(PV.view.rt); R.compile(PV.scene, PV.cam); });
    } catch (e) { /* made at the first opening */ }
    if (g) PV.scene.remove(g);
    pvDrop();
    if (!g) return ok();
    const R = G.renderer, t0 = performance.now();
    const tick = () => {
      let pending = false; for (const p of R.info.programs || []) if (p && p.isReady && !p.isReady()) { pending = true; break; }
      if (pending && performance.now() - t0 < 10000) { setTimeout(tick, 50); return; }
      if (PV.view || !pvInit()) return ok();   // (the screen is open: it draws its figure itself)
      try { PV.scene.add(g); G.StatusUI.lend((R2) => { R2.setRenderTarget(PV.view.rt); R2.render(PV.scene, PV.cam); }); } catch (e) { /* drawn at the first opening */ }
      PV.scene.remove(g); pvDrop(); ok();
    };
    setTimeout(tick, 50);
  }
  const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
  function figureOf(c) {
    const F = G.avatar.buildFigure(), J = F.J;
    G.avatar.dress(J, c.id); F.st = { still: true, calm: true, cls: c.id, w: null, size: 'long', left: false };   // (how it stands: bodyidle.js)
    // the armour the class starts its run with (meta.js kitOf); in a run, your own class in what you wear (armorlook.js)
    if (G.ArmorLook) { const P = G.player, mine = P && P.cls === c.id && P.equip && G.game && G.game.state !== 'title'; G.ArmorLook.sync(J, mine ? P.equip : G.ArmorLook.kitCode(c.id)); }
    // an easy stance: the gun held across the body
    J.arms[1].sh.rotation.set(-0.5, 0, 0.12); J.arms[1].el.rotation.set(-0.55, 0, 0);
    J.arms[0].sh.rotation.set(-0.35, 0, -0.2); J.arms[0].el.rotation.set(-0.6, 0, 0);
    J.legs[0].hip.rotation.x = 0.08; J.legs[1].hip.rotation.x = -0.08;
    try {
      const d = G.WEAPON_BY_ID[c.gun], g = G.weapons.displayModel(d, c.atts || {});
      const w = G.avatar.unturn(new THREE.Group()); g.rotation.set(0, 0, 0); g.position.set(0, 0, 0); w.add(g);
      w.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(V3(-1, 0, 0), V3(0, 0, 1), V3(0, 1, 0)));
      const hold = new THREE.Group(); hold.position.set(0, -0.02, 0.06); J.arms[1].hand.add(hold); hold.add(w);
      F.st.w = w; if (c.id === 'assault' && G.DualBody) { F.st.w2 = G.DualBody.hang(J, d, c.atts || {}); F.st.left = !!F.st.w2; }   // (one in each hand)
      if (G.BodyIdle) F.st.size = G.BodyIdle.gunSize(d);
    } catch (e) { /* the figure without a gun is still worth showing */ }
    // the heavy's shield / the swordsman's blade / the priest's mace and shield in the other hand
    try {
      if (c.id === 'heavy' || c.id === 'blade' || c.id === 'priest') {
        const mm = G.weapons.meleeDisplayModel(G.MELEE_BY_ID[c.melee]);
        const w = new THREE.Group(); w.add(mm); w.rotation.set(Math.PI, 0, 0); w.scale.setScalar(0.9); G.avatar.unturnBlade(mm);
        const h = new THREE.Group(); h.position.set(0, -0.02, 0.06); J.arms[0].hand.add(h); h.add(w); F.st.left = true;
      }
    } catch (e) { /* likewise */ }
    F.root.traverse((o) => { o.frustumCulled = false; });
    return F;
  }
  function pvShow(c, host) {
    if (!pvInit()) { host.innerHTML = `<div class="cls-noview">${c.icon}</div>`; return; }
    if (PV.cv.parentNode !== host) { host.innerHTML = ''; host.appendChild(PV.cv); }
    if (PV.fig) PV.scene.remove(PV.fig.root);
    PV.fig = figureOf(c); PV.scene.add(PV.fig.root); PV.cls = c;
    if (G.BodyIdle) G.BodyIdle.settle(PV.fig.J, c.id);
    PV.disc.material.color.set(c.col); PV.rim.color.set(0xe8dcc8).lerp(new THREE.Color(c.col), 0.22);
    CL.pvFrame(undefined, true);
    if (!PV.raf) PV.raf = requestAnimationFrame(pvLoop);
  }
  CL._pv = PV;
  // a class's figure as this screen shows it (its gear, the gun across the body), for another screen's stage: { root, J }
  CL.figure = figureOf;
  function pvLoop(t) {
    if (!PV.cv || !PV.cv.isConnected) { PV.raf = 0; pvDrop(); return; }
    PV.raf = requestAnimationFrame(pvLoop);
    CL.pvFrame(t);
  }
  CL.pvFrame = function (t, now) {
    if (!PV.view) return;
    const w = PV.cv.clientWidth || 300, h = PV.cv.clientHeight || 400, W = Math.floor(w * PV.pr), H = Math.floor(h * PV.pr);
    if (PV.cv.width !== W || PV.cv.height !== H) { PV.cv.width = W; PV.cv.height = H; PV.cam.aspect = w / h; PV.cam.updateProjectionMatrix(); }
    if (!PV.view.size(W, H)) return;
    if (!PV.drag) PV.yaw += 0.0016; // (a slow turn)
    const F = PV.fig; if (!F) return;
    t = t || performance.now();
    const dt = Math.min(0.1, Math.max(0, (t - (PV.t || t)) / 1000)); PV.t = t;
    F.root.rotation.y = PV.yaw;
    if (G.BodyIdle) { G.BodyIdle.undo(F.J); G.BodyIdle.apply(F.J, F.st, dt); }   // (the breath, the weight on one leg and the other, a thing of its own now and then)
    if (F.J.orbs) G.avatar.orbTick(F.J, 1 / 60, PV.cls && PV.cls.atts && PV.cls.atts.core ? G.ATT_BY_ID[PV.cls.atts.core].mods.el : null);
    PV.cam.position.set(0, 1.3, 5.6); PV.cam.lookAt(0, 0.95, 0);
    PV.view.frame([{ ctx: PV.ctx, draw: (R) => R.render(PV.scene, PV.cam) }], now);
  };
  // opts (the hall of descent's bench, lobby.js): look - the screen's backdrop; goText - what the button after the class's name says;
  // extra - { label, onClick(cur) } a further button; tabs - the bench's tabs (js/hallui.js H.benchTabs), this screen its first;
  // cur - the class shown first
  CL.select = function (onPick, back, opts) {
    if (G.NuClass) return G.NuClass.select(onPick, back, opts); // (a PC: js/nuiclass.js)
    opts = opts || {};
    const UI = G.ui, HU = G.Lobby && G.Lobby.active && G.HallUI, T = HU && opts.tabs; let cur = (opts.cur && CL.of(opts.cur) && opts.cur) || CL.last();
    const head = T ? HU.title('armory', 'クラス選びの台') + T.html('select') : `<h2 class="df-title${HU ? ' hs-h' : ''}">${HU ? HU.ic('armory', 'hs-big') : ''}クラスを選択</h2>`;
    const items = CL.LIST.map((c) => `<button class="cls-item${c.id === cur ? ' on' : ''}" data-c="${c.id}" style="--cc:${c.col}"><span class="cls-iic">${c.icon}</span><span class="cls-in"><b>${c.name}</b><small>${esc(c.role)}</small></span></button>`).join('');
    const s = UI.screen(`<div class="cls-wrap" style="--cc:${CL.of(cur).col}">${head}
      <div class="cls-main"><div class="cls-list">${items}</div>
        <div class="cls-view"><div class="cls-model"><div class="cls-host"></div><div class="cls-hint">ドラッグで回転</div></div><div class="cls-detail">${CL.detailHTML(CL.of(cur))}</div></div></div>
      <div class="cls-foot"><span class="cls-note">拾った装備はどのクラスでも使える。</span><span>${opts.extra ? `<button class="btn" id="cls-extra">${esc(opts.extra.label)}</button> ` : ''}<button class="btn" id="cls-back" data-esc>↩ ${HU ? HU.leaveWord(back) : '戻る'}</button> <button class="btn primary" id="cls-go"></button></span></div></div>`, opts.look !== undefined ? opts.look : G.game.state === 'title' ? '' : 'solid'); // (from the end of the tutorial: over the game, not see-through)
    const wrap = s.querySelector('.cls-wrap'), list = s.querySelector('.cls-list'), det = s.querySelector('.cls-detail'), host = s.querySelector('.cls-host');
    const show = () => {
      const c = CL.of(cur);
      list.querySelectorAll('.cls-item').forEach((b) => b.classList.toggle('on', b.dataset.c === cur));
      wrap.style.setProperty('--cc', c.col);
      UI.put(det, CL.detailHTML(c));
      s.querySelector('#cls-go').textContent = `${c.icon} ${c.name}${opts.goText || 'で始める'}`;
      pvShow(c, host);
    };
    let onKey = null;
    const gen = s._gen;
    const done = () => { if (onKey) window.removeEventListener('keydown', onKey, true); onKey = null; };
    const go = () => { done(); CL.remember(cur); G.sfx.ui('select'); onPick(cur); };
    list.querySelectorAll('.cls-item').forEach((b) => { b.onclick = () => { if (cur === b.dataset.c) return; cur = b.dataset.c; G.sfx.ui('click'); show(); }; b.ondblclick = go; });
    onKey = (e) => {
      if (UI.gone(s, gen)) { done(); return; }
      const ids = CL.LIST.map((c) => c.id), i = ids.indexOf(cur);
      if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') { cur = ids[(i + 1) % ids.length]; G.sfx.ui('click'); show(); e.preventDefault(); }
      else if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') { cur = ids[(i + ids.length - 1) % ids.length]; G.sfx.ui('click'); show(); e.preventDefault(); }
      else if (e.key === 'Enter') { e.preventDefault(); go(); }
    };
    window.addEventListener('keydown', onKey, true);
    // drag the figure round
    const md = s.querySelector('.cls-model');
    if (!md._wired) { md._wired = 1; // (once: the screen drawn again keeps this node)
    md.addEventListener('pointerdown', (e) => { PV.drag = { x: e.clientX, y: PV.yaw }; try { md.setPointerCapture(e.pointerId); } catch (er) { /* no capture: fine */ } });
    md.addEventListener('pointermove', (e) => { if (PV.drag) PV.yaw = PV.drag.y + (e.clientX - PV.drag.x) * 0.012; });
    const up = () => { PV.drag = null; }; md.addEventListener('pointerup', up); md.addEventListener('pointercancel', up); }
    s.querySelector('#cls-go').onclick = go;
    s.querySelector('#cls-back').onclick = () => { done(); G.sfx.ui('back'); if (back) back(); };
    { const x = s.querySelector('#cls-extra'); if (x) x.onclick = () => { done(); G.sfx.ui('open'); opts.extra.onClick(cur); }; }
    if (T) T.wire(s, 'select', () => cur, done);
    show();
    return s;
  };
})();
