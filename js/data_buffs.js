'use strict';
// Buff definitions. Stat buffs use `mods`, mechanic buffs use event hooks: fn(ctx, stacks, state).
(function () {
  const BUFFS = [];
  let C = null, P = null;
  G.bindBuffs = () => { C = G.combat; P = G.player; };
  const CAT = {
    stat: { name: 'ステータス', icon: '📈' }, pile: { name: 'パイルドライバーブースト', icon: '🔨' }, curse: { name: 'カース', icon: '🕯️' }, trade: { name: 'トレードオフ', icon: '⚖️' }, offense: { name: '攻撃', icon: '⚔️' }, defense: { name: '防御', icon: '🛡️' },
    mobility: { name: 'モビリティ', icon: '👟' }, economy: { name: 'エコノミー', icon: '🪙' }, element: { name: '状態異常', icon: '☣️' }, attr: { name: '属性', icon: '🌈' }, summon: { name: 'サモン', icon: '👻' }, skill: { name: 'スキルブースト', icon: '🔮' }, ult: { name: 'アルティメットブースト', icon: '🌟' }, melee: { name: '近接', icon: '🗡️' }, pact: { name: 'オース', icon: '📜' }, relic: { name: 'レリック', icon: '🏺' },
  };
  G.BUFF_CAT = CAT;
  function add(id, name, icon, rarity, cat, desc, def) {
    BUFFS.push(Object.assign({ id, name, icon, rarity, cat, desc, max: 1, kind: 'buff' }, def || {}));
  }

  // ---------- tiered stat buffs ----------
  const ST = [
    ['dmg', 'ファイアパワー', '💪', [0.08, 0.14, 0.22], (v) => `与ダメ+${Math.round(v * 100)}%。`],
    ['maxHp', 'HPブースト', '❤️', [15, 25, 40], (v) => `最大HP+${v}。`],
    ['fireRate', 'ラピッドファイア', '🔁', [0.07, 0.12, 0.18], (v) => `連射速度+${Math.round(v * 100)}%。`],
    ['reloadSpeed', 'クイックリロード', '♻️', [0.12, 0.2, 0.3], (v) => `リロード速度+${Math.round(v * 100)}%。`],
    ['magSize', 'マガジンエクスパンド', '📦', [0.15, 0.25, 0.4], (v) => `装弾数+${Math.round(v * 100)}%。`],
    ['moveSpeed', 'フリートフット', '👟', [0.05, 0.09, 0.14], (v) => `移動速度+${Math.round(v * 100)}%。`],
    ['critChance', 'クリティカル', '💢', [0.05, 0.08, 0.12], (v) => `クリティカル率+${Math.round(v * 100)}%。`],
    ['critMul', 'クリティカルダメージ', '💥', [0.2, 0.35, 0.55], (v) => `クリティカルダメージ+${Math.round(v * 100)}%。`],
    ['headMul', 'ヘッドハンター', '🎯', [0.2, 0.35, 0.5], (v) => `ヘッドショット倍率+${Math.round(v * 100)}%。`],
    ['armor', 'アーマー', '🛡️', [0.04, 0.07, 0.1], (v) => `被ダメ-${Math.round(v * 100)}%。`],
    ['hpRegen', 'リジェネ', '💚', [0.6, 1.0, 1.6], (v) => `毎秒HP+${v}回復。`],
    ['lifesteal', 'ライフスティール', '🩸', [0.02, 0.03, 0.045], (v) => `ライフスティール+${(v * 100).toFixed(1)}%。`],
    ['cdr', 'メディテーション', '⏳', [0.06, 0.1, 0.15], (v) => `スキルのクールタイム-${Math.round(v * 100)}%。`],
    ['elMastery', '属性熟練', '🔮', [20, 35, 55], (v) => `属性熟練+${v}（属性リアクションが強くなる）。`],
    ['coinMul', 'グリード', '🪙', [0.1, 0.18, 0.28], (v) => `コイン獲得量+${Math.round(v * 100)}%。`],
    ['skillDmg', 'マジックパワー', '🔮', [0.08, 0.12, 0.18], (v) => `スキルダメージ+${Math.round(v * 100)}%。`],
    ['explosionDmg', 'デモリション', '💣', [0.12, 0.2, 0.32], (v) => `爆発ダメージ+${Math.round(v * 100)}%。`],
    ['shieldDmg', 'シールドブレイカー', '🔨', [0.25, 0.4, 0.6], (v) => `シールドへのダメージ+${Math.round(v * 100)}%。`],
    ['spread', 'プレシジョン', '📐', [-0.1, -0.17, -0.25], (v) => `弾の拡散${Math.round(v * 100)}%。`],
    ['recoil', 'スタビリティ', '🧘', [-0.12, -0.2, -0.3], (v) => `リコイル${Math.round(v * 100)}%。`],
    ['jumpPower', 'リープ', '🦘', [0.08, 0.14, 0.2], (v) => `ジャンプ力+${Math.round(v * 100)}%。`],
    ['grappleCd', 'グラップルエキスパート', '⚓', [0.12, 0.2, 0.3], (v) => `グラップルのクールタイム-${Math.round(v * 100)}%。`],
    ['elemChance', 'デバフアフィニティ', '☣️', [0.05, 0.08, 0.12], (v) => `全攻撃に${Math.round(v * 100)}%で状態異常を付与（武器の状態異常／なければランダム）。`],
    ['pickupRange', 'マグネット', '🧲', [2, 3.5, 5], (v) => `コイン・回復の取得範囲+${v}m。`],
    ['bossDmg', 'ヒーロー', '👑', [0.1, 0.18, 0.28], (v) => `ボスへのダメージ+${Math.round(v * 100)}%。`],
    ['range', 'レンジ', '📏', [0.15, 0.25, 0.4], (v) => `有効射程+${Math.round(v * 100)}%。`],
    ['meleeDmg', 'ストロングアーム', '👊', [0.3, 0.5, 0.8], (v) => `近接ダメージ+${Math.round(v * 100)}%。`],
    ['slideBoost', 'スライド', '🛷', [0.15, 0.25, 0.4], (v) => `スライディング速度+${Math.round(v * 100)}%。`],
    ['grenadeDmg', 'スローイング', '🧨',[0.15, 0.25, 0.4], (v) => `グレネードダメージ+${Math.round(v * 100)}%。`],
    ['adsSpeed', 'クイックドロー', '👁️', [0.15, 0.25, 0.35], (v) => `ADS速度+${Math.round(v * 100)}%。`],
  ];
  const TIER = [['I', 'common'], ['II', 'uncommon'], ['III', 'rare']];
  for (const [k, name, icon, vals, df] of ST) {
    vals.forEach((v, i) => add(`s_${k}_${i + 1}`, `${name} ${TIER[i][0]}`, icon, TIER[i][1], 'stat', df(v), { mods: { [k]: v }, max: 5 }));
  }

  // ---------- trade-offs ----------
  add('t_glass', 'グラスキャノン', '🏺', 'rare', 'trade', '与ダメ+40%、最大HP-30%。', { mods: { dmg: 0.4, maxHpPct: -0.3 } });
  add('t_heavy', 'ヘビーブロー', '🔨', 'uncommon', 'trade', '与ダメ+25%、連射速度-15%。', { mods: { dmg: 0.25, fireRate: -0.15 } });
  add('t_spray', 'スプレーファイア', '🌧️', 'uncommon', 'trade', '連射速度+30%、拡散+30%。', { mods: { fireRate: 0.3, spread: 0.3 } });
  add('t_jugg', 'ヘビータンク', '🐘', 'rare', 'trade', '最大HP+60、移動速度-10%。', { mods: { maxHp: 60, moveSpeed: -0.1 } });
  add('t_sprinter', 'スプリンター', '⚡', 'uncommon', 'trade', '移動速度+20%、最大HP-15。', { mods: { moveSpeed: 0.2, maxHp: -15 } });
  add('t_blood', 'ブラッドパクト', '🩸', 'rare', 'trade', 'ライフスティール+5%、自然リジェネを失う。', { mods: { lifesteal: 0.05, noRegen: 1 } });
  add('t_bigmag', 'ハイキャパシティ', '🛢️', 'uncommon', 'trade', '装弾数+80%、リロード速度-25%。', { mods: { magSize: 0.8, reloadSpeed: -0.25 } });
  add('t_quick', 'クイックハンズ', '🤹', 'uncommon', 'trade', 'リロード速度+50%、装弾数-20%。', { mods: { reloadSpeed: 0.5, magSize: -0.2 } });
  add('t_sniper', 'スナイパースタンス', '🔭', 'rare', 'trade', 'ADS中の与ダメ+30%、腰だめの拡散+40%。', { mods: { adsDmg: 0.3, hipSpread: 0.4 } });
  add('t_miser', 'マイザー', '💰', 'uncommon', 'trade', 'コイン獲得量+40%、ショップの価格+15%。', { mods: { coinMul: 0.4, shopDiscount: -0.15 } });
  add('t_gamble', 'ギャンブラー', '🎲', 'rare', 'trade', 'クリティカル率+15%、クリティカルダメージ-20%。', { mods: { critChance: 0.15, critMul: -0.2 } });
  add('t_overclock', 'オーバークロック', '🔥', 'rare', 'trade', 'スキルのクールタイム-25%、最大HP-20。', { mods: { cdr: 0.25, maxHp: -20 } });
  add('t_tank', 'ランパート', '🏰', 'uncommon', 'trade', '被ダメ-12%、移動速度-8%。', { mods: { armor: 0.12, moveSpeed: -0.08 } });
  add('t_junkie', 'スティムジャンキー', '💊', 'uncommon', 'trade', '連射速度+20%・移動速度+10%、被ダメ+10%。', { mods: { fireRate: 0.2, moveSpeed: 0.1, armor: -0.1 } });
  add('t_hollow', 'ホロウベッセル', '🫙', 'rare', 'trade', '与ダメ+20%、回復量-40%。', { mods: { dmg: 0.2, healMul: -0.4 } });
  add('t_cursed', 'カースドコイン', '🪙', 'rare', 'trade', 'コイン獲得量+60%、敵の攻撃力+15%。', { mods: { coinMul: 0.6, enemyDmg: 0.15 } });
  add('t_light', 'ライトギア', '🪶', 'uncommon', 'trade', '移動速度+12%・ジャンプ力+15%、装弾数-15%。', { mods: { moveSpeed: 0.12, jumpPower: 0.15, magSize: -0.15 } });
  add('t_bulwark', 'アンムーバブルフォート', '🗿', 'rare', 'trade', '最大HP+40・被ダメ-8%、ジャンプ力-20%。', { mods: { maxHp: 40, armor: 0.08, jumpPower: -0.2 } });
  add('t_chaos', 'カオスパーク', '🌀', 'epic', 'trade', '与ダメ+30%・クリティカル率+10%、敵のHP+20%。', { mods: { dmg: 0.3, critChance: 0.1, enemyHp: 0.2 } });

  // ---------- helpers for mechanic buffs ----------
  const sc = (v) => (C ? C.scale(v) : v);
  const isWeapon = (c) => c.src === 'bullet';

  // ---------- on kill ----------
  add('k_explode', 'チェーンエクスプロージョン', '💥', 'rare', 'offense', '撃破した敵が爆発し、半径3.5mにダメージを与える。', { max: 3, hooks: { onKill(c, n) { C.explode(c.pos, 3.5, sc(28) * n, { src: 'buff', proc: true, color: 0xff8a3a, small: true }); } } });
  add('k_heal', 'ライフハーベスト', '🌿', 'common', 'defense', '撃破時にHP+3。', { max: 4, hooks: { onKill(c, n) { C.heal(3 * n); } } });
  add('k_reload', 'コンバットハイ', '♻️', 'uncommon', 'offense', '撃破時、マガジンの20%を補充。', { max: 3, hooks: { onKill(c, n) { C.refill(0.2 * n); } } });
  add('k_speed', 'ハンターズダッシュ', '🐆', 'uncommon', 'mobility', '撃破時、3秒間移動速度+25%。', { hooks: { onKill() { C.temp('k_speed', 3, { moveSpeed: 0.25 }, '🐆'); } } });
  add('k_cd', 'ソウルサイクル', '⏳', 'rare', 'skill', '撃破時、スキルのクールタイム-0.5秒。', { max: 3, hooks: { onKill(c, n) { C.cdReduce(0.5 * n); } } });
  add('k_shield', 'ソウルバリア', '💠', 'uncommon', 'defense', '撃破時、オーバーシールド+5（最大50）。', { max: 3, hooks: { onKill(c, n) { C.overshield(5 * n, 50); } } });
  add('k_chain', 'サンダーグレイブ', '⚡', 'rare', 'element', '撃破時、近くの敵2体に雷撃（ショック付与）。', { max: 2, hooks: { onKill(c, n) { C.chain(c.pos, 2 * n, sc(30), 10, { src: 'buff', proc: true, elem: 'shock' }); } } });
  add('k_frenzy', 'キリングフレンジー', '🩸', 'rare', 'offense', '撃破毎に与ダメ+3%（最大+30%）。5秒間撃破がないとリセット。', {
    hooks: {
      onKill(c, n, s) { s.k = Math.min(10, (s.k || 0) + 1); s.t = 5; },
      tick(dt, n, s) { if (s.t > 0) { s.t -= dt; if (s.t <= 0) s.k = 0; } },
      preHit(c, n, s) { c.bonus += 0.03 * (s.k || 0); },
    }, counter: (s) => s.k || 0,
  });
  add('k_coin', 'プランダラー', '💰', 'common', 'economy', '撃破時、追加でコイン+2。', { max: 5, hooks: { onKill(c, n) { C.coins(2 * n, c.pos, null, true); } } });
  add('k_plague', 'プレイグスプレッド', '🦠', 'rare', 'element', '状態異常の敵を倒すと、その状態異常が周囲6mの敵に伝染する。', { hooks: { onKill(c) { C.spreadStatus(c.e, 6); } } });
  add('k_ash', 'アッシュ', '🔥', 'uncommon', 'element', '撃破時、周囲4mの敵にバーンを付ける。', { hooks: { onKill(c) { for (const e of C.inRadius(c.pos, 4)) C.status(e, 'burn', 2); } } });
  add('k_icegrave', 'アイスグレイブ', '❄️', 'uncommon', 'element', '撃破時、周囲4mの敵にチルを付与。', { hooks: { onKill(c) { for (const e of C.inRadius(c.pos, 4)) C.status(e, 'frost', 2); } } });
  add('k_grapple', 'グラップルリチャージ', '⚓', 'uncommon', 'mobility', '撃破時、35%でグラップルのクールタイムをリセット。', { hooks: { onKill() { if (Math.random() < 0.35) P.grappleCd = 0; } } });
  add('k_overkill', 'オーバーキル', '🔪', 'rare', 'offense', '撃破時の超過ダメージが最も近い敵に転移する。', { hooks: { onKill(c) { if (c.overkill > 1) { const t = C.nearest(c.pos, 12, c.e); if (t) C.damageEnemy(t, c.overkill, { src: 'buff', proc: true, fixed: true }); } } } });
  add('k_soul', 'ソウルボルト', '👻', 'epic', 'offense', '撃破時、追尾するソウルボルトが近くの敵へ飛ぶ（ダメージ大）。', { max: 2, hooks: { onKill(c, n) { for (let i = 0; i < n; i++) C.soulBolt(c.pos, sc(45)); } } });
  add('k_multi', 'マルチキルリワード', '🏅', 'common', 'economy', 'マルチキルのコインボーナス+100%。', { flag: true });
  add('k_headpop', 'ヘッドポップ', '🎇', 'epic', 'offense', 'ヘッドショットで撃破すると頭部が爆発し、半径4mにダメージ。', { hooks: { onKill(c) { if (c.head) C.explode(c.pos, 4, sc(60), { src: 'buff', proc: true, color: 0xffcc66 }); } } });
  add('k_elite', 'エリートハンター', '👑', 'rare', 'defense', 'エリートを撃破するたび、最大HP+6（永続）。', { hooks: { onKill(c) { if (c.e.elite) { P.permMaxHp += 6; P.recalc(); C.heal(6); G.ui.toast('👑 最大HP+6', 'good'); } } } });
  add('k_asura', 'アシュラ', '⚔️', 'epic', 'offense', 'エリア内の撃破数×0.6%与ダメ上昇（最大+40%）。エリアごとにリセット。', {
    hooks: { onAreaStart(c, n, s) { s.k = 0; }, onKill(c, n, s) { s.k = (s.k || 0) + 1; }, preHit(c, n, s) { c.bonus += Math.min(0.4, (s.k || 0) * 0.006); } }, counter: (s) => s.k || 0,
  });
  add('k_magfull', 'マガジンアブソーブ', '🔋', 'rare', 'offense', 'ヘッドショットで撃破するとマガジンが全回復。', { hooks: { onKill(c) { if (c.head) C.refill(1); } } });
  add('k_armor', 'スチールウィル', '🦾', 'uncommon', 'defense', '撃破時、4秒間被ダメ-15%。', { hooks: { onKill() { C.temp('k_armor', 4, { armor: 0.15 }, '🦾'); } } });
  add('k_fear', 'インティミデイト', '😱', 'rare', 'offense', '撃破時、周囲6mの敵を2秒間フィアーを付けて逃走させる。', { hooks: { onKill(c) { for (const e of C.inRadius(c.pos, 6)) C.fear(e, 2); } } });
  add('k_combo', 'コンボリワード', '🔢', 'uncommon', 'economy', 'コンボ（3秒以内の連続撃破）数に応じて撃破コイン+10%ずつ増加（最大+100%）。', { flag: true });

  // ---------- on hit ----------
  const procElem = (id, name, icon, rar, elem, p, d) => add(id, name, icon, rar, 'element', d, { max: 3, hooks: { onHit(c, n) { if (!c.proc && Math.random() < p * n) C.status(c.e, elem, 1); } } });
  procElem('h_burn', 'エンバー', '🔥', 'common', 'burn', 0.1, '命中時10%でバーンを付与。');
  procElem('h_frost', 'フロストフィンガー', '❄️', 'common', 'frost', 0.1, '命中時10%でチルを付与（蓄積でフリーズ）。');
  procElem('h_poison', 'ポイズンコート', '☠️', 'common', 'poison', 0.12, '命中時12%でポイズンを付与（蓄積）。');
  procElem('h_shock', 'スタティックチャージ', '⚡', 'common', 'shock', 0.08, '命中時8%でショックを付与。');
  add('h_chain', 'サンダーチェーン', '⛓️', 'rare', 'element', '命中時15%で2体に雷撃が連鎖（ダメージ50%）。', { max: 2, hooks: { onHit(c, n) { if (!c.proc && Math.random() < 0.15 * n) C.chain(c.e, 2, c.dmg * 0.5 + 5, 10, { src: 'buff', proc: true, elem: 'shock' }); } } });
  add('h_focus', 'エクスポーズウィークネス', '🔍', 'uncommon', 'offense', '同じ敵に連続命中するたび与ダメ+2%（最大+20%）。', {
    hooks: { preHit(c, n, s) { if (s.e === c.e) c.bonus += Math.min(0.2, (s.k || 0) * 0.02); }, onHit(c, n, s) { if (c.proc) return; if (s.e === c.e) s.k = (s.k || 0) + 1; else { s.e = c.e; s.k = 0; } } },
  });
  add('h_first', 'ファーストストライク', '🗡️', 'uncommon', 'offense', 'HP満タンの敵へのダメージ+40%。', { hooks: { preHit(c) { if (c.e.hp >= c.e.maxHp && c.e.shield <= 0) c.bonus += 0.4; } } });
  add('h_low', 'エクスキューショナー', '⚰️', 'rare', 'offense', 'HP30%以下の敵へのダメージ+35%。', { hooks: { preHit(c) { if (c.e.hp < c.e.maxHp * 0.3) c.bonus += 0.35; } } });
  add('h_execute', 'マーシレスブレード', '💀', 'legendary', 'offense', 'HP12%以下の敵（ボス以外）を即死させる。', { hooks: { preHit(c) { if (!c.e.boss && c.e.hp < c.e.maxHp * 0.12) c.execute = true; } } });
  add('h_synergy', 'シナジー', '🌈', 'rare', 'element', '敵の状態異常1種につき与ダメ+10%。', { hooks: { preHit(c) { c.bonus += 0.1 * C.statusCount(c.e); } } });
  add('h_inferno', 'ヘルファイア', '🔥', 'uncommon', 'element', 'バーンダメージ+60%。', { mods: { burnDmg: 0.6 }, max: 3 });
  add('h_shatter', 'アイスブレイカー', '🧊', 'rare', 'element', 'フリーズ中の敵へのダメージ+50%。', { hooks: { preHit(c) { if (c.e.st && c.e.st.frozen > 0) c.bonus += 0.5; } } });
  add('h_corrode', 'コローシブポイズン', '🧪', 'uncommon', 'element', 'ポイズンの最大スタック+5、ポイズンダメージ+30%。', { mods: { poisonDmg: 0.3, poisonStacks: 5 }, max: 2 });
  add('h_overcurrent', 'オーバーカレント', '🔌', 'uncommon', 'element', 'ショック付与時、追加で近くの敵1体にもショックが伝播。', { flag: true });
  add('h_hemorrhage', 'ポイズンドレイン', '💉', 'rare', 'element', 'ポイズン状態の敵にヘッドショットすると、ポイズンのスタックを全部使い、残りのポイズンダメージを一度に与える。', { hooks: { onHit(c) { if (c.head && !c.proc) C.burstPoison(c.e); } } });
  add('h_critheal', 'クリティカルヒール', '💖', 'uncommon', 'defense', 'クリティカル時にHP+2。', { max: 3, hooks: { onHit(c, n) { if (c.crit && !c.proc) C.heal(2 * n); } } });
  add('h_critcd', 'クラリティ', '💫', 'rare', 'skill', 'クリティカル時、スキルのクールタイム-0.3秒。', { hooks: { onHit(c) { if (c.crit && !c.proc) C.cdReduce(0.3); } } });
  add('h_hsammo', 'プレシジョンショット', '🎯', 'uncommon', 'offense', 'ヘッドショット時30%で弾を1発返却。', { hooks: { onHit(c) { if (c.head && isWeapon(c) && Math.random() < 0.3) C.refillN(1); } } });
  add('h_concuss', 'コンカッション', '😵', 'rare', 'offense', 'ヘッドショットで敵を0.5秒スタン（同じ敵には3秒に1回・ボス無効）。', { hooks: { onHit(c) { if (c.head && !c.proc && !c.e.boss && (c.e._concT || 0) < G.game.time) { c.e._concT = G.game.time + 3; C.stun(c.e, 0.5); } } } });
  add('h_close', 'クロースコンバット', '👊', 'common', 'offense', '8m以内の敵へのダメージ+20%。', { max: 3, hooks: { preHit(c, n) { if (c.dist < 8) c.bonus += 0.2 * n; } } });
  add('h_long', 'ロングショット', '🔭', 'common', 'offense', '25m以上離れた敵へのダメージ+25%。', { max: 3, hooks: { preHit(c, n) { if (c.dist > 25) c.bonus += 0.25 * n; } } });
  add('h_ads', 'フォーカスファイア', '👁️', 'uncommon', 'offense', 'ADS中の与ダメ+15%。', { max: 3, mods: { adsDmg: 0.15 } });
  add('h_hip', 'ヒップファイアマスター', '🤠', 'uncommon', 'offense', '腰だめ射撃時の与ダメ+15%、拡散-25%。', { hooks: { preHit(c) { if (!P.adsActive && isWeapon(c)) c.bonus += 0.15; } }, mods: { hipSpread: -0.25 } });
  add('h_air', 'エアリアルアーツ', '🦅', 'rare', 'mobility', '空中にいる間、与ダメ+30%。', { hooks: { preHit(c) { if (!P.grounded) c.bonus += 0.3; } } });
  add('h_slide', 'スライドショット', '🛷', 'uncommon', 'mobility', 'スライディング中と終了後1秒間、与ダメ+40%。', { hooks: { preHit(c) { if (P.sliding || G.game.time - P.slideEndT < 1) c.bonus += 0.4; } } });
  add('h_moving', 'マニューバーウォーフェア', '🏃', 'uncommon', 'mobility', '移動速度に比例して与ダメ最大+25%。', { hooks: { preHit(c) { c.bonus += Math.min(0.25, P.speedH / 12 * 0.25); } } });
  add('h_still', 'アンムーバブルスタンス', '🗿', 'uncommon', 'offense', '静止中、与ダメ+25%・拡散-30%。', { hooks: { preHit(c) { if (P.speedH < 0.5) c.bonus += 0.25; } }, flag: true });
  add('h_last', 'ラストラウンド', '🔚', 'rare', 'offense', 'マガジン最後の3発のダメージ+100%。', { hooks: { preHit(c) { if (isWeapon(c) && P.weapon && P.weapon.mag < 3) c.bonus += 1.0; } } });
  add('h_firstb', 'ファーストショット', '🥇', 'uncommon', 'offense', 'リロード後最初の5発のダメージ+30%。', { hooks: { onReloadEnd(c, n, s) { s.k = 5; s.on = true; }, onShoot(c, n, s) { if (s.k > 0) s.k--; s.on = s.k > 0; }, preHit(c, n, s) { if (isWeapon(c) && s.on) c.bonus += 0.3; } } });
  add('h_fullhp', 'ピークコンディション', '💯', 'uncommon', 'offense', 'HP満タン時、与ダメ+20%。', { hooks: { preHit(c) { if (P.hp >= P.stats.maxHp) c.bonus += 0.2; } } });
  add('h_desperate', 'ラストディッチ', '🔥', 'rare', 'offense', 'HPが低いほど与ダメ上昇（最大+50%）。', { hooks: { preHit(c) { c.bonus += 0.5 * (1 - P.hp / P.stats.maxHp); } } });
  add('h_shieldstun', 'シールドブレイクインパクト', '🔨', 'uncommon', 'offense', 'シールドを破壊した敵を2秒スタン。', { hooks: { onShieldBreak(c) { C.stun(c.e, 2); } } });
  add('h_shieldboom', 'シャッターインパクト', '💠', 'rare', 'offense', 'シールド破壊時、その場で爆発（周囲のシールドに大ダメージ）。', { hooks: { onShieldBreak(c) { C.explode(c.e.pos.clone().setY(c.e.pos.y + 1), 4.5, sc(50), { src: 'buff', proc: true, shieldMul: 5, color: 0xa8d8ff }); } } });
  add('h_boss', 'ジャイアントスレイヤー', '🗡️', 'rare', 'offense', 'ボスへのダメージ+20%、ボスからの被ダメ-10%。', { mods: { bossDmg: 0.2 }, hooks: { preDamaged(c) { if (c.attacker && c.attacker.boss) c.red += 0.1; } } });
  add('h_elite', 'エリートスレイヤー', '⭐', 'uncommon', 'offense', 'エリートへのダメージ+25%。', { mods: { eliteDmg: 0.25 }, max: 2 });
  add('h_flyer', 'エース', '🪃', 'uncommon', 'offense', '飛行する敵へのダメージ+35%。', { hooks: { preHit(c) { if (c.e.flyer) c.bonus += 0.35; } } });
  add('h_big', 'ビッグゲームハンター', '🐘', 'uncommon', 'offense', '大型の敵へのダメージ+25%。', { hooks: { preHit(c) { if (c.e.big) c.bonus += 0.25; } } });
  add('h_ricochet', 'リコシェ', '↪️', 'rare', 'offense', '15%で弾が近くの敵へ跳ね返る。', { mods: { ricochet: 0.15 }, max: 3 });
  add('h_pierce', 'ピアース', '➶', 'rare', 'offense', '弾の貫通数+1。', { mods: { pierce: 1 }, max: 3 });
  add('h_double', 'ダブルショット', '👯', 'epic', 'offense', '10%で弾が2発発射される。', { mods: { doubleShot: 0.1 }, max: 3 });
  add('h_echo', 'エコー', '🔁', 'epic', 'offense', '4発命中毎に、幽霊弾が同じ敵を追撃（ダメージ50%）。', { hooks: { onHit(c, n, s) { if (c.proc || !isWeapon(c)) return; s.k = (s.k || 0) + 1; if (s.k >= 4) { s.k = 0; C.soulBolt(P.eyePos(), c.dmg * 0.5 + 4, c.e); } } } });
  add('h_boom', 'バーストラウンド', '💥', 'rare', 'offense', '8%で命中点が爆発（半径2.5m）。', { max: 3, hooks: { onHit(c, n) { if (!c.proc && isWeapon(c) && Math.random() < 0.08 * n) C.explode(c.pos, 2.5, c.dmg * 0.8 + sc(10), { src: 'buff', proc: true, small: true }); } } });
  add('h_critchain', 'クリティカルサンダー', '⚡', 'rare', 'element', 'クリティカル時に近くの敵3体へ雷撃が連鎖。', { hooks: { onHit(c) { if (c.crit && !c.proc) C.chain(c.e, 3, c.dmg * 0.4 + 5, 10, { src: 'buff', proc: true, elem: 'shock' }); } } });
  add('h_heavy', 'ヘビーラウンド', '⚫', 'uncommon', 'offense', '与ダメ+8%、敵を強くノックバックする。', { mods: { dmg: 0.08, knock: 1 }, max: 2 });

  // ---------- mobility ----------
  add('m_dj', 'ダブルジャンプ', '🪽', 'rare', 'mobility', '空中でもう1回ジャンプできる（重ねると三段）。', { mods: { maxJumps: 1 }, max: 2 });

  add('m_bunny', 'イナーシャマスター', '🐇', 'uncommon', 'mobility', '着地時の減速がなくなり、エアコントロール+60%。', { mods: { airControl: 0.6 }, flag: true });
  add('m_slidereload', 'スライドリロード', '♻️', 'uncommon', 'mobility', 'スライディング開始時、リロード中なら即座に完了する。', { hooks: { onSlide() { C.finishReload(); } } });
  add('m_slideshield', 'スライドシールド', '🛡️', 'uncommon', 'defense', 'スライディング中の被ダメ-50%。', { hooks: { preDamaged(c) { if (P.sliding) c.red += 0.5; } } });
  add('m_landshock', 'ランディングショック', '💥', 'uncommon', 'mobility', '高い所から着地すると、周囲4.5mに衝撃波（ダメージ＋ノックバック）。', { hooks: { onLand(c) { if (c.speed > 13) C.explode(P.pos.clone().setY(P.pos.y + 0.3), 4.5, sc(25) + c.speed * 2, { src: 'buff', proc: true, color: 0xd0b080, small: true, knock: 8 }); } } });
  add('m_feather', 'フェザーパーク', '🪶', 'common', 'mobility', '奈落への落下ダメージ-50%、エアコントロール+30%。', { mods: { airControl: 0.3 }, flag: true });
  add('m_grapdmg', 'グラップルストライク', '⚓', 'rare', 'mobility', 'グラップル中と解除後2秒間、与ダメ+30%。', { hooks: { preHit(c) { if (P.grapple.state === 'attached' || G.game.time - P.grapple.endT < 2) c.bonus += 0.3; } } });
  add('m_grapenemy', 'クオリーフック', '🪝', 'epic', 'mobility', '敵にグラップル可能（ボス以外）。命中した敵を引き寄せてダメージ＋スタン。', { flag: true });
  add('m_graprange', 'ロングチェーン', '⛓️', 'common', 'mobility', 'グラップル射程+15m。', { mods: { grappleRange: 15 }, max: 2 });
  // ---- grapple (its cooldown is 15 s by default, so these matter) ----
  add('g_oil', 'グラップルオイル', '🛢️', 'uncommon', 'mobility', 'グラップルのクールタイム-25%。', { mods: { grappleCd: 0.25 }, max: 3 });
  add('g_recoil', 'リコイルドライブ', '🏹', 'uncommon', 'mobility', 'グラップル使用時、4秒間 与ダメ+20%。', { max: 2, hooks: { onGrapple(c, n) { C.temp('g_recoil', 4, { dmg: 0.2 * n }, '🏹'); } } });
  add('g_gale', 'ゲイルフック', '🌬️', 'uncommon', 'mobility', 'グラップル使用時、4秒間 移動速度+30%。', { hooks: { onGrapple() { C.temp('g_gale', 4, { moveSpeed: 0.3 }, '🌬️'); } } });
  add('g_wave', 'グラップルショック', '💥', 'rare', 'mobility', 'グラップル使用時、周囲5mに衝撃波（ダメージ＋ノックバック）。', { max: 2, hooks: { onGrapple(c, n) { C.explode(P.pos.clone().setY(P.pos.y + 0.8), 5, sc(60 * n), { src: 'buff', proc: true, knock: 8, color: 0xbfd8ff }); } } });
  add('g_guard', 'グラップルパーク', '🛡️', 'rare', 'mobility', 'グラップル使用時、オーバーシールド+25（最大60）。', { hooks: { onGrapple() { C.overshield(25, 60); } } });
  add('g_aerial', 'エアコンバットスタイル', '🕊️', 'epic', 'mobility', 'グラップルで移動している最中に敵を倒すと、グラップルのクールタイムを即リセット。', { hooks: { onKill() { const g = P.grapple; if (g && (g.state === 'attached' || g.state === 'firing' || g.state === 'retract' || (G.game.time - (g.endT || -10)) < 3)) { P.grappleCd = 0; G.ui.toastSmall('⚓ グラップル再使用可能'); } } } });
  add('g_twin', 'ツインフック', '⚓', 'legendary', 'mobility', 'グラップルのクールタイム-40%・射程+10m・巻き取り速度+25%。', { mods: { grappleCd: 0.4, grappleRange: 10, grappleSpeed: 0.25 } });
  add('m_grapspeed', 'ウインチ', '⚙️', 'uncommon', 'mobility', 'グラップルの巻き取り速度+35%。', { mods: { grappleSpeed: 0.35 }, max: 2 });
  add('m_grapshield', 'スリングシールド', '💠', 'uncommon', 'defense', 'グラップル開始時、オーバーシールド+15（最大60）。', { hooks: { onGrapple() { C.overshield(15, 60); } } });
  add('m_momentum', 'ダッシュモメンタム', '🚀', 'rare', 'mobility', '秒速11m以上で移動中、与ダメ+20%・被ダメ-15%。', { hooks: { preHit(c) { if (P.speedH > 11) c.bonus += 0.2; }, preDamaged(c) { if (P.speedH > 11) c.red += 0.15; } } });
  add('m_sprintreload', 'ランニングリロード', '🏃', 'uncommon', 'mobility', 'スプリント中もリロードでき、リロード速度+25%。', { mods: { reloadSpeed: 0.25 }, flag: true });
  add('m_skillhaste', 'キャストダッシュ', '⚡', 'uncommon', 'mobility', 'スキル使用時、3秒間移動速度+30%。', { hooks: { onSkill() { C.temp('m_skillhaste', 3, { moveSpeed: 0.3 }, '⚡'); } } });
  add('m_pileup', 'メテオストライク', '🔨', 'rare', 'pile', 'パイルドライバーの範囲+40%、ダメージ+40%。', { flag: true, max: 2 });
  add('m_dashdodge', 'ドッジインスティンクト', '💨', 'uncommon', 'defense', 'ダッシュ・スライディング後1秒間、被ダメ-50%。', { hooks: { onSlide() { C.temp('m_dashdodge', 1, { armor: 0.5 }, '💨'); }, onDash() { C.temp('m_dashdodge', 1, { armor: 0.5 }, '💨'); } } });
  add('m_trail', 'フレイムトレイル', '👣', 'rare', 'element', 'スプリント中、足跡に炎を残す。', { hooks: { tick(dt, n, s) { if (P.sprinting && P.grounded) { s.t = (s.t || 0) - dt; if (s.t <= 0) { s.t = 0.25; C.zone(P.pos.clone(), 1.6, 2.5, 'fire', sc(14), { proc: true }); } } } } });

  // ---------- defense ----------
  add('d_secondwind', 'インドミタブル', '💗', 'legendary', 'defense', '致死ダメージを1回だけ耐え、HP50%で復活する（エリアごとに再使用可）。', { hooks: { onAreaStart(c, n, s) { s.used = 0; } }, flag: true });
  add('d_thorns', 'ソーンズ', '🌵', 'uncommon', 'defense', '近接攻撃してきた敵へ被ダメの150%を反射。', { max: 3, hooks: { onDamaged(c, n) { if (c.src === 'melee' && c.attacker && c.attacker.alive) C.damageEnemy(c.attacker, c.raw * 1.5 * n + sc(5), { src: 'buff', proc: true }); } } });
  add('d_adren', 'クライシスアクセル', '🫀', 'uncommon', 'defense', 'HP30%以下の時、移動速度+25%・連射速度+20%。', { hpGuide: () => [{ kind: 'mark', at: 0.3, side: 'below' }], hooks: { tick(dt, n, s) { const low = P.hp < P.stats.maxHp * 0.3; if (low !== !!s.on) { s.on = low; if (low) C.temp('d_adren', 9999, { moveSpeed: 0.25, fireRate: 0.2 }, '🫀'); else C.untemp('d_adren'); } } } });
  add('d_rest', 'レスト', '🛌', 'common', 'defense', 'エリア開始時にHPを25%回復。', { max: 2, hooks: { onAreaStart(c, n) { C.heal(P.stats.maxHp * 0.25 * n); } } });
  add('d_wine', 'ビクトリーワイン', '🍷', 'common', 'defense', 'エリアクリア時にHP+30。', { max: 3, hooks: { onAreaClear(c, n) { C.heal(30 * n); } } });
  add('d_overheal', 'オーバーヒール', '💠', 'rare', 'defense', '最大HPを超えた回復量をオーバーシールドに変換（最大60）。', { flag: true });
  add('d_shieldregen', 'マジックバリア', '🔵', 'rare', 'defense', '4秒間被弾しないとオーバーシールドが25まで自動再生する。', { hooks: { tick(dt) { if (G.game.time - P.lastHurtT > 4 && P.os < 25) P.os = Math.min(25, P.os + dt * 10); } } });
  add('d_angel', 'ガーディアンエンジェル', '👼', 'rare', 'defense', '被弾後1秒間、被ダメ-60%。', { hooks: { preDamaged(c) { if (G.game.time - P.lastHurtT < 1) c.red += 0.6; } } });
  add('d_supply', 'リサプライ', '💉', 'uncommon', 'defense', '空のマガジンをリロードするとHP+6。', { max: 3, hooks: { onReload(c, n) { if (c.empty) C.heal(6 * n); } } });
  add('d_vampcrit', 'ヴァンプクリティカル', '🦇', 'rare', 'defense', 'クリティカル時、与ダメの8%をライフスティールで回復。', { hooks: { onHit(c) { if (c.crit && !c.proc) C.leech(c.dmg * 0.08, 0.08); } } });
  add('d_coldblood', 'コールドブラッド', '🧊', 'uncommon', 'defense', 'チル状態の敵からの被ダメ-30%。', { hooks: { preDamaged(c) { if (c.attacker && c.attacker.st && c.attacker.st.frost > 0) c.red += 0.3; } } });
  add('d_ranged', 'バレットウォード', '🪨', 'uncommon', 'defense', '遠距離攻撃の被ダメ-25%。', { max: 2, hooks: { preDamaged(c, n) { if (c.src === 'ranged') c.red += 0.25 * n; } } });
  add('d_melee', 'ロバスト', '🧱', 'uncommon', 'defense', '近接攻撃の被ダメ-20%。', { max: 2, hooks: { preDamaged(c, n) { if (c.src === 'melee') c.red += 0.2 * n; } } });
  add('d_blast', 'ブラストレジスタンス', '💣', 'common', 'defense', '爆発・範囲攻撃の被ダメ-50%。', { hooks: { preDamaged(c) { if (c.src === 'explosion' || c.src === 'aoe') c.red += 0.5; } } });
  add('d_laststand', 'ラストスタンド', '⚔️', 'rare', 'defense', 'HP25%以下で被ダメ-35%。', { hpGuide: () => [{ kind: 'mark', at: 0.25, side: 'below' }], hooks: { preDamaged(c) { if (P.hp < P.stats.maxHp * 0.25) c.red += 0.35; } } });
  add('d_phoenix', 'フェニックス', '🐦', 'mythic', 'defense', '周回中1回だけ、死亡時にHP全快で復活し周囲に大爆発を起こす。', { flag: true });
  add('d_vampaura', 'ヴァンプミスト', '🌫️', 'epic', 'defense', '周囲6mの敵に0.5秒ごとにダメージを与え、範囲内の敵の数に応じてHPを回復する。', { hooks: { tick(dt, n, s) { s.t = (s.t || 0) - dt; if (s.t > 0) return; s.t = 0.5; let tot = 0; for (const e of C.inRadius(P.pos, 6)) { C.damageEnemy(e, sc(4) * n, { src: 'buff', proc: true, silent: true }); tot += Math.max(1.2, G.player.stats.maxHp * 0.003); } if (tot) C.leech(tot * n); } } });
  add('d_iron', 'アイアンスキン', '🪖', 'legendary', 'defense', '1回の被ダメが最大HPの25%を超えなくなる。', { flag: true });
  add('d_cleanse', 'クレンズパーク', '✨', 'uncommon', 'defense', '状態異常の持続時間-60%。', { flag: true });

  // ---------- economy & meta ----------
  add('e_interest', 'インタレスト', '🏦', 'rare', 'economy', 'エリア開始時、所持コインの8%（最大120）を得る。', { max: 2, hooks: { onAreaStart(c, n) { const v = Math.min(120 * n, Math.floor(G.game.run.coins * 0.08 * n)); if (v > 0) C.coins(v, null, 'インタレスト'); } } });
  add('e_discount', 'ハグラー', '🏷️', 'uncommon', 'economy', 'ショップの価格-12%。', { mods: { shopDiscount: 0.12 }, max: 3 });
  add('e_choice', 'チョイス', '🃏', 'legendary', 'economy', 'パーク選択の選択肢+1。', { mods: { buffChoices: 1 }, max: 2 });
  add('e_reroll', 'フェイトリディール', '🎲', 'uncommon', 'economy', 'パークの無料リロール+1回。', { flag: true, max: 1 });
  add('e_luck', '幸運', '🍀', 'uncommon', 'economy', '高レアリティのパーク・商品が出やすくなる。', { mods: { luck: 0.35 }, max: 3 });
  add('e_treasure', 'トレジャーハント', '🗺️', 'uncommon', 'economy', '各エリアに宝箱が1つ追加される。', { mods: { extraChests: 1 }, max: 3 });
  add('e_chestbonus', 'チェストロード', '📦', 'common', 'economy', '宝箱から得られるコイン+50%、宝箱の中身が高レアリティになりやすい。', { mods: { chestBonus: 0.5 }, max: 3 });
  add('e_speedrun', 'スピードラン', '⏱️', 'uncommon', 'economy', '速攻クリアボーナスが2倍。', { flag: true });
  add('e_flawless', 'フローレスプライド', '🏅', 'uncommon', 'economy', '無傷クリアボーナスが2倍、無傷クリア毎に最大HP+3。', { hooks: { onAreaClear(c) { if (c.flawless) { P.permMaxHp += 3; P.recalc(); } } } });
  add('e_free', 'レギュラーカスタマー', '🎁', 'epic', 'economy', 'ショップの商品が1つ無料になる（エリアごとに1回・リロールでは増えない）。', { flag: true });
  add('e_goldblood', 'ゴールデンブラッド', '💛', 'rare', 'economy', 'コインを拾う度にHP+1。', { hooks: { onCoin() { C.heal(1); } } });
  add('e_ready', 'フルレディネス', '🔋', 'common', 'skill', 'エリア開始時に全スキルのクールタイムをリセット。', { hooks: { onAreaStart() { C.cdResetAll(); } } });
  add('e_bandolier', 'バンダリア', '🎗️', 'uncommon', 'economy', 'エリア開始時にフラググレネード+1。', { max: 3, hooks: { onAreaStart(c, n) { P.addItem('g_frag', n); } } });
  add('e_destroy', 'デストロイアージ', '🪓', 'common', 'economy', '破壊可能オブジェクトからのコイン+100%、破壊時に稀に回復薬。', { flag: true });
  add('e_chestbless', 'チェストブレッシング', '🎁', 'rare', 'economy', '宝箱を開けると20秒間ランダムな強化を得る。', { hooks: { onChest() { const opts = [['dmg', 0.3, '💪'], ['fireRate', 0.3, '🔁'], ['moveSpeed', 0.3, '👟'], ['armor', 0.3, '🛡️'], ['critChance', 0.2, '💢']]; const o = opts[Math.floor(Math.random() * opts.length)]; C.temp('e_chestbless', 20, { [o[0]]: o[1] }, o[2]); } } });
  add('e_stealth', 'ステルス', '🤫', 'uncommon', 'offense', 'エリア開始時5秒間、透明になる。その間の与ダメ+100%。', { hooks: { onAreaStart() { C.temp('e_stealth', 5, { invis: 1 }, '🤫'); }, preHit(c) { if (P.stats.invis > 0) c.bonus += 1.0; } } });
  add('e_hawk', 'ホークアイ', '🦅', 'rare', 'skill', '25m以上でのヘッドショット時、スキルのクールタイム-1秒。', { hooks: { onHit(c) { if (c.head && c.dist > 25 && !c.proc) C.cdReduce(1); } } });
  add('e_bounty', 'バウンティ', '💰', 'uncommon', 'economy', 'エリート撃破時のコイン×2。', { flag: true });
  add('e_salvage', 'スクラップサルベージ', '🔩', 'common', 'economy', '武器の下取り額が、価格の30%分さらに増える。', { flag: true });

  // ---------- grenades / skills ----------
  add('g_cluster', 'クラスターグレネード', '🎆', 'rare', 'offense', 'グレネードの爆発時に子爆弾3個を撒く。', { flag: true });
  add('g_refund', 'リユース', '♻️', 'rare', 'offense', 'グレネードの使用時30%で消費しない。', { flag: true });
  add('g_radius', 'ワイドブラスト', '🌋', 'uncommon', 'offense', '爆発半径+25%。', { mods: { explosionRadius: 0.25 }, max: 3 });
  add('s_echo', 'エコーキャスト', '🔁', 'mythic', 'skill', 'スキル使用時25%でクールタイムが発生しない。', { flag: true });
  add('s_after', 'アフターキャスト', '✨', 'uncommon', 'skill', 'スキル使用後4秒間、与ダメ+20%。', { hooks: { onSkill() { C.temp('s_after', 4, { dmg: 0.2 }, '✨'); } } });
  add('s_heal', 'マジックサイクル', '💚', 'uncommon', 'skill', 'スキル使用時、HP+8。', { max: 3, hooks: { onSkill(c, n) { C.heal(8 * n); } } });
  add('s_ammo', 'オートリロード', '🔄', 'rare', 'offense', '3秒間撃たないと、マガジンが毎秒15%ずつ自動回復。', { hooks: { tick(dt) { if (G.game.time - P.lastShotT > 3 && P.weapon && !P.weapon.reloading) C.refill(0.15 * dt, true); } } });
  add('s_reloaddmg', 'リロードレイジ', '😤', 'uncommon', 'offense', 'リロード完了後3秒間、与ダメ+25%。', { hooks: { onReloadEnd() { C.temp('s_reloaddmg', 3, { dmg: 0.25 }, '😤'); } } });
  add('s_reloadnova', 'リロードショックウェーブ', '💫', 'rare', 'offense', '空のマガジンをリロードすると周囲6mに衝撃波。', { hooks: { onReload(c) { if (c.empty) C.explode(P.pos.clone().setY(P.pos.y + 1), 6, sc(30), { src: 'buff', proc: true, knock: 10, color: 0xc0d8ff, small: true }); } } });
  add('s_tactical', 'タクティカル', '⚡', 'common', 'offense', 'マガジンが空の時のリロードが40%速い。', { flag: true });
  add('s_bullethell', 'バレットストーム', '🌧️', 'epic', 'offense', '連射速度+25%、装弾数+25%。', { mods: { fireRate: 0.25, magSize: 0.25 } });

  // ---------- elemental mastery ----------
  add('x_master', 'デバフロード', '👑', 'legendary', 'element', '状態異常付与率+15%、状態異常ダメージ+50%。', { mods: { elemChance: 0.15, burnDmg: 0.5, poisonDmg: 0.5, dotDmg: 0.5 } });
  add('x_spread', 'ワイルドファイア', '🔥', 'rare', 'element', 'バーン中の敵が近くの敵に燃え移る。', { flag: true });
  add('x_shatter', 'フリーズシャッター', '❄️', 'rare', 'element', 'フリーズ中の敵を倒すと氷片が飛び散り範囲ダメージ＋チル。', { hooks: { onKill(c) { if (c.e.st && c.e.st.frozen > 0) { C.explode(c.pos, 4, sc(40), { src: 'buff', proc: true, color: 0xbfe8ff, small: true }); for (const e of C.inRadius(c.pos, 4)) C.status(e, 'frost', 3); } } } });
  add('x_toxburst', 'ポイズンバースト', '☠️', 'rare', 'element', 'ポイズンが5スタック以上の敵は破裂し、周囲にポイズンを撒く。', { flag: true });
  add('x_overload', 'オーバーロード', '⚡', 'rare', 'element', 'ショック状態の敵へのシールドダメージ+100%。', { hooks: { preHit(c) { if (c.e.st && c.e.st.shock > 0) c.shieldBonus = (c.shieldBonus || 0) + 1; } } });
  add('x_frostaura', 'チルクローク', '🥶', 'rare', 'element', '周囲5mの敵に継続的にチルを付与。', { hooks: { tick(dt, n, s) { s.t = (s.t || 0) - dt; if (s.t > 0) return; s.t = 0.8; for (const e of C.inRadius(P.pos, 5)) C.status(e, 'frost', 1); } } });
  // ---------- elements (element.js): leaving them, and the reactions. A reaction boon is its own factor, apart from 属性熟練 ----------
  add('rx_linger', 'リンガリングセント', '⌛', 'common', 'attr', '敵に付けた属性の時間+3秒。', { mods: { elAuraT: 3 }, max: 2 });
  add('rx_sigil', 'シジルハンド', '🖐️', 'uncommon', 'attr', '銃の属性付与の間隔-40%。', { mods: { elIcd: 0.4 } });
  add('rx_permafrost', 'パーマフロスト', '🥶', 'uncommon', 'attr', 'フリーズ時間+1秒（ボスへのスロウも+1秒）。', { mods: { rxFreezeT: 1 } });
  add('rx_chainblast', 'チェーンブラスト', '🎆', 'uncommon', 'attr', 'デトネーションの範囲+50%。', { mods: { rxBlastR: 0.5 } });
  add('rx_leakR', 'コンダクション', '🔌', 'uncommon', 'attr', 'リークが移る距離+3m、リークのダメージ+30%。', { mods: { rxLeak: 0.3 } });
  add('rx_crystalPull', 'クリスタルガード', '💎', 'uncommon', 'attr', 'クリスタルウォールのシールド+50%。クリスタルが自分に引き寄せられる。', { mods: { rxCrystal: 0.5 } });
  add('rx_ward', 'エレメントガード', '🧿', 'uncommon', 'attr', '自分に付く属性の時間-50%、自分の身で起きたリアクションの被ダメ-30%。', { mods: { elSelfT: 0.5, elSelfRes: 0.3 } });
  add('rx_boilpt', 'ボイリングポイント', '♨️', 'rare', 'attr', 'ボイルの倍率+0.3。', { mods: { rx_boil: 0.3 } });
  add('rx_meltpt', 'メルティングポイント', '🌡️', 'rare', 'attr', 'メルトの倍率+0.3。', { mods: { rx_thaw: 0.3 } });
  add('rx_brittle', 'ブリトルアーマー', '💔', 'rare', 'attr', 'ブリトル状態の敵の被ダメ増加+10%。', { mods: { rxBrittle: 0.1 } });
  add('rx_eye', 'ストームアイ', '🌪️', 'rare', 'attr', 'ワールウィンドの範囲+4m。ワールウィンドで広げた属性の時間+3秒。', { mods: { rxSwirlR: 4, rxSwirlT: 3 } });
  add('rx_fireHeart', 'バーニングハート', '❤️‍🔥', 'rare', 'attr', '炎属性が付いた敵への与ダメ+15%。', { hooks: { preHit(c) { if (G.Elem.auraOf(c.e) === 'fire') c.bonus += 0.15; } } });
  add('rx_iceHeart', 'アイスハート', '❄️', 'rare', 'attr', '氷属性が付いた敵への与ダメ+15%。', { hooks: { preHit(c) { if (G.Elem.auraOf(c.e) === 'ice') c.bonus += 0.15; } } });
  add('rx_voltHeart', 'サンダーハート', '🌩️', 'rare', 'attr', '雷属性が付いた敵への与ダメ+15%。', { hooks: { preHit(c) { if (G.Elem.auraOf(c.e) === 'volt') c.bonus += 0.15; } } });
  add('rx_echo', 'レゾナンス', '🔔', 'epic', 'attr', 'リアクションが起きると、一番近い敵1体にも同じリアクションを起こす。', { flag: true });
  add('rx_master', 'リアクションエッセンス', '📜', 'legendary', 'attr', 'すべての効果型リアクション（デトネーション・リークなど）のダメージ+40%、倍率型リアクション（ボイル・メルト）の倍率+0.2。', { mods: { reactDmg: 0.4, reactMul: 0.2 } });
  add('x_slowtime', 'モーメント', '⌛', 'epic', 'offense', 'ADS中、時間の流れが25%遅くなる。', { flag: true });
  add('x_curse', 'ヘクス', '🕯️', 'rare', 'offense', '敵の最大HP-10%。', { mods: { enemyHp: -0.1 }, max: 2 });
  add('x_weaken', 'ウィークネスカース', '🧿', 'uncommon', 'defense', '敵の攻撃力-8%。', { mods: { enemyDmg: -0.08 }, max: 3 });
  add('x_heavyair', 'ヘビーエア', '🐌', 'uncommon', 'defense', '敵の移動速度-8%。', { mods: { enemySpeed: -0.08 }, max: 3 });

  // ---------- summons / auras ----------
  add('z_blades', 'オービットブレード', '🌀', 'epic', 'summon', '周囲を2本の霊刃が回転し、触れた敵を切り裂く。', { max: 3, flag: true });
  add('z_wolf', 'スピリットウルフパーク', '🐺', 'legendary', 'summon', '霊狼が2秒ごとに近くの敵へ噛み付いて大ダメージを与え、8秒間その敵の被ダメ+15%。', { hooks: { tick(dt, n, s) { s.t = (s.t || 0) - dt; if (s.t > 0) return; s.t = 2 / n; const e = C.nearest(P.pos, 18); if (e) C.spiritBite(e, sc(55)); } } });
  add('z_owl', 'ファミリアオウル', '🦉', 'epic', 'summon', '3秒ごとに近くの敵へ追尾魔弾を放つ。', { max: 2, hooks: { tick(dt, n, s) { s.t = (s.t || 0) - dt; if (s.t > 0) return; s.t = 3 / n; const e = C.nearest(P.pos, 30); if (e) C.soulBolt(P.eyePos().add(new THREE.Vector3(0, 0.6, 0)), sc(35), e); } } });
  add('z_storm', 'サンダークラウド', '🌩️', 'legendary', 'summon', '4秒ごとにランダムな敵へ落雷（ショック付与）。', { hooks: { tick(dt, n, s) { s.t = (s.t || 0) - dt; if (s.t > 0) return; s.t = 4 / n; const e = C.randomEnemy(35); if (e) C.lightningStrike(e, sc(80)); } } });
  add('z_orbs', 'ガーディアンオーブ', '🔮', 'epic', 'summon', '3つの宝珠が周囲を回り、敵の投射物を相殺する。', { flag: true });
  add('z_mine', 'オートマイン', '⚙️', 'rare', 'summon', '8秒ごとに足元へ地雷を設置する。', { hooks: { tick(dt, n, s) { s.t = (s.t || 0) - dt; if (s.t > 0) return; s.t = 8 / n; C.dropMine(P.pos.clone(), sc(90)); } } });

  // ---------- extra flavourful ones ----------
  add('o_glasscrit', 'シャープンドストライク', '🔪', 'epic', 'offense', 'クリティカルダメージ+60%、クリティカル率+5%。', { mods: { critMul: 0.6, critChance: 0.05 } });
  add('o_ricochetwall', 'ウォールバウンス', '🧱', 'rare', 'offense', '壁に当たった弾が30%で近くの敵へ跳ね返る。', { flag: true });
  add('o_vengeance', 'リベンジ', '😤', 'uncommon', 'offense', '被弾後4秒間、与ダメ+30%。', { hooks: { onDamaged() { C.temp('o_vengeance', 4, { dmg: 0.3 }, '😤'); } } });
  add('o_opening', 'スターティングガン', '📯', 'uncommon', 'offense', 'エリア開始から10秒間、与ダメ+50%・連射速度+25%。', { hooks: { onAreaStart() { C.temp('o_opening', 10, { dmg: 0.5, fireRate: 0.25 }, '📯'); } } });
  add('o_closer', 'カーテンフォール', '🎬', 'rare', 'offense', '残り敵が3体以下になると与ダメ+40%。', { hooks: { preHit(c) { if (G.enemies.aliveCount() <= 3) c.bonus += 0.4; } } });
  add('o_bloodlust', 'ブラッドラスト', '🧛', 'rare', 'defense', '状態異常が1つでも付いた敵への与ダメの4%を回復。', { hooks: { onHit(c) { if (c.e.st && C.statusCount(c.e) > 0 && !c.proc) C.heal(c.dmg * 0.04); } } });
  add('o_meleeshock', 'サンダーフィスト', '🤜', 'uncommon', 'offense', '近接攻撃の命中時、近くの敵3体へ雷撃が連鎖する（ダメージ50%）。', { hooks: { onHit(c) { if (c.src === 'melee') C.chain(c.e, 3, c.dmg * 0.5, 8, { src: 'buff', proc: true, elem: 'shock' }); } } });
  add('o_meleecd', 'マーシャルアーツ', '🥋', 'uncommon', 'melee', '近接攻撃の間隔-15%、近接ダメージ+15%。', { mods: { meleeDmg: 0.15, meleeCd: 0.15 } });
  add('o_grenadecd', 'スローイングエース', '🎯', 'uncommon', 'offense', 'グレネードの飛距離+35%、グレネードのダメージ+20%。', { mods: { grenadeDmg: 0.2, throwPow: 0.35 } });
  add('o_scavenger', 'スカベンジャー', '🦝', 'common', 'economy', '敵が回復の雫を落とす確率+8%。', { mods: { healDrop: 0.08 }, max: 3 });
  add('o_magnetism', 'ゴールデングラビティ', '🧲', 'common', 'economy', 'コインの取得範囲+4m、コイン+5%。', { mods: { pickupRange: 4, coinMul: 0.05 } });
  add('o_shieldpierce', 'シールドピアサー', '🗡️', 'rare', 'offense', 'シールドを持つ敵にも、ダメージの25%が本体へ貫通する。', { flag: true });
  add('o_cripple', 'サプレス', '🦵', 'uncommon', 'offense', '脚（下半身）への命中で敵を4秒間30%のスロウを付与。', { hooks: { onHit(c) { if (c.part === 'body' && c.lowHit && !c.proc) C.status(c.e, 'slow', 1); } } });
  add('o_executioner', 'ギロチン', '🪓', 'legendary', 'offense', 'ヘッドショット倍率+60%、ヘッドショットで撃破するとスキルのクールタイム-2秒。', { mods: { headMul: 0.6 }, hooks: { onKill(c) { if (c.head) C.cdReduce(2); } } });
  add('o_ammohoard', 'アモデポ', '🗃️', 'uncommon', 'offense', '装弾数+30%、20%で弾を消費しない。', { mods: { magSize: 0.3, ammoSave: 0.2 } });
  add('o_frenzyshot', 'トリガーハッピー', '🔥', 'rare', 'offense', '撃ち続けると連射速度が徐々に上昇（最大+40%）。', { hooks: { tick(dt, n, s) { if (G.game.time - P.lastShotT < 0.3) s.v = Math.min(0.4, (s.v || 0) + dt * 0.15); else s.v = Math.max(0, (s.v || 0) - dt * 0.5); P.dynFireRate = s.v; } } });
  add('o_sharp', 'キーンセンス', '👃', 'common', 'offense', '敵のHPバーが遠くからでも見える。エリートへのダメージ+10%。', { mods: { eliteDmg: 0.1 }, flag: true });
  add('o_thunderjump', 'サンダーステップ', '⛈️', 'rare', 'mobility', '空中でジャンプするたびに、周囲5mの敵に雷撃。', { need: 'm_dj', hooks: { onJump(c) { if (c.air) for (const e of C.inRadius(P.pos, 5)) C.damageEnemy(e, sc(30), { src: 'buff', proc: true, elem: 'shock' }); } } });
  add('o_grapplebomb', 'グラップルボム', '💣', 'rare', 'mobility', 'グラップルの着弾点で小爆発が起きる。', { hooks: { onGrapple(c) { C.explode(c.point, 3, sc(40), { src: 'buff', proc: true, small: true }); } } });

  // ---------- sturdier defence (plain, always-on survivability) ----------
  add('d_vital', 'タフネス', '🏋️', 'common', 'defense', '最大HP+20。', { mods: { maxHp: 20 }, max: 5 });
  add('d_bonecage', 'ボーンガントレット', '🦴', 'common', 'defense', '最大HP+10、被ダメ-4%。', { mods: { maxHp: 10, armor: 0.04 }, max: 3 });
  add('d_healboost', 'ヒーリングタレント', '🩹', 'common', 'defense', '回復量+30%、バンデージを巻く時間-15%。', { mods: { healMul: 0.3 }, max: 3 });
  // quicker hands with what is carried (the stat useFast is read by G.ItemAnim.useMul; stacks add up, a throw is not touched)
  add('d_deft', 'デフトハンズ', '🧤', 'common', 'defense', '回復・強化アイテムの使用時間-15%。', { mods: { useFast: 0.15 }, max: 3 });
  add('d_fieldcraft', 'フィールドクラフト', '🎒', 'rare', 'defense', '回復・強化アイテムの使用時間-25%。', { mods: { useFast: 0.25 } });
  add('d_plate', 'プレートアーマー', '🛡️', 'uncommon', 'defense', '被ダメ-8%。', { mods: { armor: 0.08 }, max: 3 });
  add('d_bloodpact', 'オーバーフローライフ', '🫀', 'uncommon', 'defense', '最大HP+25%。', { mods: { maxHpPct: 0.25 }, max: 2 });
  add('d_light', 'ライトフット', '🍃', 'uncommon', 'defense', 'スプリント中とスライディング中、被ダメ-15%。', { hooks: { preDamaged(c) { if (P.sprinting || P.sliding) c.red += 0.15; } } });
  add('d_ward', 'ウォードチャーム', '🧿', 'uncommon', 'defense', 'エリア開始時と各WAVE開始時にオーバーシールド+35。', { hooks: { onAreaStart() { C.overshield(35, 35); }, onWave() { C.overshield(35, 35); } } });
  add('d_spring', 'ライフファウンテン', '⛲', 'uncommon', 'defense', '3秒間被弾しないと、毎秒最大HPの2.5%を回復する。', { hooks: { tick(dt) { if (G.game.time - P.lastHurtT > 3 && P.hp < P.stats.maxHp) C.heal(P.stats.maxHp * 0.025 * dt, true); } } });
  add('d_resolve', 'ノーリトリート', '🪨', 'uncommon', 'defense', '被弾する度に5秒間、被ダメ-6%（最大5層）。', { hooks: { onDamaged(c, n, s) { s.v = Math.min(5, (s.v || 0) + 1); s.t = 5; }, preDamaged(c, n, s) { c.red += (s.v || 0) * 0.06; }, tick(dt, n, s) { if (s.t > 0) { s.t -= dt; if (s.t <= 0) s.v = 0; } } }, counter: (s) => (s.v || 0) + '重' });
  add('d_eliteguard', 'エリートキラーアーマー', '🎖️', 'uncommon', 'defense', 'エリート・チャンピオンからの被ダメ-25%。', { hooks: { preDamaged(c) { if (c.attacker && (c.attacker.elite || c.attacker.champion)) c.red += 0.25; } } });
  add('d_stoneskin', 'ストーンスキン', '🗿', 'rare', 'defense', '最大HPの20%を超える大きな一撃の被ダメ-40%。', { hooks: { preDamaged(c) { if (c.amount > P.stats.maxHp * 0.2) c.red += 0.4; } } });
  add('d_bulwark', 'ブルワークスタンス', '🏯', 'rare', 'defense', '立ち止まっている時かしゃがみ中、被ダメ-30%。', { hooks: { preDamaged(c) { if ((P.speedH || 0) < 1 || P.crouching) c.red += 0.3; } } });
  add('d_lifeline', 'ライフライン', '🪢', 'rare', 'defense', 'HPが30%を下回ると即座に最大HPの35%を回復（40秒に1回）。', { hpGuide: (s) => [{ kind: 'mark', at: 0.3, side: 'below', ready: G.game.time - (s.last ?? -99) > 40 }], hooks: { onDamaged(c, n, s) { if (P.hp > 0 && P.hp < P.stats.maxHp * 0.3 && G.game.time - (s.last ?? -99) > 40) { s.last = G.game.time; C.heal(P.stats.maxHp * 0.35); G.ui.toast('🪢 ライフラインが繋いだ！', 'good'); } } } });
  add('d_emergency', 'エマージェンシーバリア', '🚨', 'rare', 'defense', '最大HPの25%以上の被弾を受けると、オーバーシールド+40（15秒に1回）。', { hooks: { onDamaged(c, n, s) { if (c.amount >= P.stats.maxHp * 0.25 && G.game.time - (s.last ?? -99) > 15) { s.last = G.game.time; C.overshield(40, 40); } } } });
  add('d_bossguard', 'ガーディアンクローク', '🧥', 'rare', 'defense', 'ボスからの被ダメ-25%。', { hooks: { preDamaged(c) { if (c.attacker && c.attacker.boss) c.red += 0.25; } } });
  add('d_aegis', 'イージス', '🔰', 'epic', 'defense', '12秒ごとに、次に受ける攻撃を1回完全に防ぐ。', { hooks: { tick(dt, n, s) { if (!s.ready) { s.t = (s.t ?? 0) + dt; if (s.t >= 12) { s.ready = true; s.t = 0; G.sfx.ui('select'); } } }, preDamaged(c, n, s) { if (s.ready) { s.ready = false; c.block = true; G.ui.toastSmall('🔰 イージスが防いだ'); G.fx.ring(P.pos.clone().setY(P.pos.y + 1), 1.4, 0x80c8ff, 0.3); G.sfx.shieldBreak && G.sfx.shieldBreak(P.chestPos()); } } }, counter: (s) => (s.ready ? '準備完了' : Math.ceil(12 - (s.t || 0)) + '秒') });
  add('d_titan', 'ジャイアンツハート', '💓', 'epic', 'defense', '最大HP+80、被ダメ-6%。', { mods: { maxHp: 80, armor: 0.06 } });
  add('d_grit', 'スタンドファスト', '💢', 'rare', 'defense', 'HP80%以上の時に致死ダメージを受けても、HP1で耐える（25秒に1回）。', { flag: true,
    hpGuide: (s, n, P) => (P.has('d_undying') ? null : [{ kind: 'mark', at: 0.8, side: 'above', ready: G.game.time - (P.lastGuardT ?? -99) > 25 }]) }); // (アンダイイング takes its place when both are held: combat.js)
  add('d_undying', 'アンダイイング', '♾️', 'legendary', 'defense', '最大HP+60。HP50%以上の時に致死ダメージを受けても、HP1で耐える（10秒に1回）。', { mods: { maxHp: 60 }, flag: true,
    hpGuide: (s, n, P) => [{ kind: 'mark', at: 0.5, side: 'above', ready: G.game.time - (P.lastGuardT ?? -99) > 10 }] });

  // ---------- melee (slot 3) ----------
  const isM = (c) => c.src === 'melee' && !c.proc;
  add('k_whet', 'シャープナーズアート', '🪨', 'common', 'melee', '近接ダメージ+25%。', { mods: { meleeDmg: 0.25 }, max: 4 });
  add('k_haste', 'ゲイルスラッシュ', '🌬️', 'uncommon', 'melee', '近接攻撃の間隔-18%。', { mods: { meleeCd: 0.18 }, max: 2 });
  add('k_reach', 'ロングアーム', '🦾', 'uncommon', 'melee', '近接攻撃のリーチ+0.7m。', { mods: { meleeRange: 0.7 }, max: 2 });
  add('k_light', 'ライトギアセンス', '🪶', 'common', 'melee', '近接武器を持っている間、移動速度+8%。', { mods: { meleeMove: 0.08 }, max: 2 });
  add('k_backstab', 'バックスタブ', '🗡️', 'rare', 'melee', '背後からの近接攻撃は与ダメ+100%かつ必ずクリティカル。', { hooks: { preHit(c) { if (isM(c) && c.backstab) { c.bonus += 1.0; c.forceCrit = true; } } } });
  add('k_bloodedge', 'ブラッドドリンカー', '🩸', 'rare', 'melee', '近接攻撃の与ダメの5%を回復する。', { hooks: { onHit(c) { if (isM(c)) C.heal(c.dmg * 0.05, true); } } });
  add('k_killrush', 'ブレードダンス', '🏃', 'uncommon', 'melee', '近接で倒すと3秒間、移動速度+25%・近接ダメージ+20%。', { hooks: { onKill(c) { if (c.src === 'melee') C.temp('k_killrush', 3, { moveSpeed: 0.25, meleeDmg: 0.2 }, '🏃'); } } });
  add('k_armorpierce', 'アーマーピアサー', '🔩', 'uncommon', 'melee', '近接攻撃のシールドへのダメージ+120%。', { hooks: { preHit(c) { if (isM(c)) c.shieldBonus += 1.2; } } });
  add('k_parry', 'フォーサイト', '🤺', 'epic', 'melee', 'ヘビーアタックの溜め中は被ダメ-70%。溜め中に被弾すると、そのヘビーアタックのダメージ+80%。', { hooks: { preDamaged(c) { if (P.meleeMode && G.weapons.ms.ph === 'hwind') { c.red += 0.7; G.weapons.ms.parried = true; } }, preHit(c) { if (isM(c) && c.heavy && G.weapons.ms.parried) c.bonus += 0.8; } } });
  add('k_cleave', 'グレートスウィープ', '🌀', 'rare', 'melee', 'ヘビーアタックが全方位を薙ぎ払う（範囲+0.8m）。', { flag: true });
  add('k_wave', 'ソードプレッシャー', '〰️', 'epic', 'melee', '近接の通常攻撃が7m先まで届く斬撃波を放つ（与ダメ45%・貫通）。', { flag: true });
  add('k_execute', 'クードグラース', '⚰️', 'rare', 'melee', 'HP30%以下の敵への近接ダメージ+70%。', { hooks: { preHit(c) { if (isM(c) && c.e.hp < c.e.maxHp * 0.3) c.bonus += 0.7; } } });
  add('k_momentum', 'チャージモメンタム', '💨', 'uncommon', 'melee', '移動速度に応じて近接ダメージが最大+45%（スライディング中は最大）。', { hooks: { preHit(c) { if (isM(c)) c.bonus += Math.min(0.45, (P.speedH || 0) / 12 * 0.45); } } });
  add('k_air', 'エアスラッシュ', '🦅', 'rare', 'melee', '空中での近接ダメージ+50%。空中で当てると少し浮き上がる。', { hooks: { preHit(c) { if (isM(c) && !P.grounded) c.bonus += 0.5; }, onHit(c) { if (isM(c) && !P.grounded && P.vel.y < 4) P.vel.y = 4; } } });
  add('k_fury', 'ファイティングスピリット', '🔥', 'rare', 'melee', '近接を当てる度に近接ダメージ+5%（最大10層・3秒当てないと消える）。', { hooks: { onHit(c, n, s) { if (isM(c)) { s.v = Math.min(10, (s.v || 0) + 1); s.t = 3; } }, preHit(c, n, s) { if (isM(c)) c.bonus += (s.v || 0) * 0.05; }, tick(dt, n, s) { if (s.t > 0) { s.t -= dt; if (s.t <= 0) s.v = 0; } } }, counter: (s) => (s.v || 0) + '重' });
  add('k_guard', 'スタンス', '🛡️', 'uncommon', 'melee', '近接武器を持っている間、被ダメ-15%。', { hooks: { preDamaged(c) { if (P.meleeMode) c.red += 0.15; } } });
  add('k_quickdraw', 'ドロースラッシュ', '⚡', 'uncommon', 'melee', '近接武器に持ち替えて2秒以内の最初の一撃が与ダメ+100%。持ち替えが一瞬になる。', { flag: true, hooks: { preHit(c) { if (isM(c) && G.game.time - (G.weapons.meleeDrawT || -9) < 2 && !G.weapons.quickUsed) { c.bonus += 1.0; G.weapons.quickUsed = true; } } } });
  add('k_laceration', 'ラセレーション', '🩹', 'common', 'melee', '近接攻撃が50%でポイズンを付与する。', { hooks: { onHit(c) { if (isM(c) && Math.random() < 0.5) C.status(c.e, 'poison', 1); } } });
  add('k_quake', 'アースレイジ', '🌋', 'epic', 'melee', 'ヘビーアタックが必ず周囲3.5mに衝撃波（与ダメ45%・スタン）を起こす。', { flag: true });
  add('k_vigor', 'バトルオーラ', '💪', 'uncommon', 'melee', '近接で倒すとHP+6回復。', { hooks: { onKill(c) { if (c.src === 'melee') C.heal(6); } }, max: 2 });
  add('k_throw', 'スローイングダガー', '🔪', 'rare', 'melee', '近接の通常攻撃3回毎に、狙った先へ短剣を投げる（貫通・手持ちの近接武器の属性）。', { flag: true });
  add('k_master', 'ソードセイント', '⚔️', 'mythic', 'melee', '近接ダメージ+60%・近接攻撃の間隔-20%・ヘビーアタックの隙-40%。', { mods: { meleeDmg: 0.6, meleeCd: 0.2, meleeRecover: 0.4 } });

  // ---------- abyssal pacts (offered after every boss from area 25: a lasting hardship + a lasting reward) ----------
  const pact = (id, name, icon, desc, def) => add(id, name, icon, 'epic', 'pact', desc, Object.assign({ pact: true }, def));
  pact('pact_horde', 'ホードオース', '👥', '【代償】各WAVEの敵+1（エリア上限10体）\n【報酬】コイン獲得量+20%', { mods: { coinMul: 0.2 } });
  pact('pact_elite', 'エリートオース', '👑', '【代償】エリートの出現率+15%\n【報酬】幸運+0.4（高レアが出やすい）', { mods: { luck: 0.4 } });
  pact('pact_mutate', 'ミューテーションオース', '🧬', '【代償】敵がミューテーション持ちになる確率+25%\n【報酬】与ダメ+12%', { mods: { dmg: 0.12 } });
  pact('pact_anomaly', 'アノマリーオース', '🌀', '【代償】戦闘エリアで必ずアノマリーが起きる\n【報酬】パークの選択肢+1', { mods: { buffChoices: 1 } });
  pact('pact_thirst', 'サーストオース', '🏜️', '【代償】回復量-25%\n【報酬】クリティカル率+8%', { mods: { healMul: -0.25, critChance: 0.08 } });
  pact('pact_swift', 'スウィフトビーストオース', '🐆', '【代償】敵の移動速度+12%\n【報酬】移動速度+8%', { mods: { enemySpeed: 0.12, moveSpeed: 0.08 } });
  pact('pact_fang', 'シャープファングオース', '🦷', '【代償】敵の投射物の速度+25%\n【報酬】リロード速度+20%', { mods: { reloadSpeed: 0.2 } });
  pact('pact_merciless', 'マーシレスオース', '💀', '【代償】深層の敵は全てミューテーション持ちになり、ミューテーション数+1\n【報酬】ソウルランタン+1（即時）', {});
  pact('pact_night', 'エターナルナイトオース', '🌑', '【代償】戦闘エリアは常にダークネス\n【報酬】ヘッドショット倍率+40%', { mods: { headMul: 0.4 } });
  pact('pact_hunted', 'ハンテッドオース', '👁️', '【代償】戦闘エリアで必ずチェイサーが現れる\n【報酬】コイン獲得量+25%', { mods: { coinMul: 0.25 } });
  pact('pact_glass', 'グラスオース', '🥂', '【代償】最大HP-20%\n【報酬】与ダメ+25%', { mods: { maxHpPct: -0.2, dmg: 0.25 } });
  pact('pact_fury', 'フューリーオース', '😤', '【代償】敵の攻撃間隔-20%\n【報酬】連射速度+12%', { mods: { fireRate: 0.12 } });

  // ---------- relics: expensive passive artefacts sold in shops (max 3) ----------
  const relic = (id, name, icon, price, desc, def) => add(id, name, icon, (def && def.rarity) || 'legendary', 'relic', desc, Object.assign({ relic: true, price }, def));
  relic('r_hourglass', 'クロノアワーグラス', '⌛', 6000, 'グラップルで張り付いている間、周囲の時間が40%遅くなる。', { rarity: 'mythic', hooks: { tick() { if (P.grapple && P.grapple.state === 'attached') { G.game.chronoT = Math.max(G.game.chronoT || 0, 0.12); G.game.chronoSlow = 0.4; } } } });
  relic('r_thunder', 'サンダーハンマーシャード', '🌩️', 5000, 'パイルドライバー着地時、周囲18mの敵6体に落雷（パイルドライバーの威力の60%）。', { hooks: { onPile(c) { const es = G.enemies.inRadius(c.pos, 18).filter((e) => !e.ally).slice(0, 6); for (const e of es) { const p = e.centerPos(); G.fx.lightning(p.clone().add(V(0, 14, 0)), p, 0xd0e0ff); C.damageEnemy(e, c.dmg * 0.6, { src: 'skill', proc: true, elem: 'shock', pos: p }); } if (es.length) G.sfx.zap(c.pos); } } });
  relic('r_crown', 'アンデッドクラウン', '👑', 4500, '敵を倒すと25%でHP+4%回復し、スキルのクールタイムが1秒縮む。', { hooks: { onKill() { if (Math.random() < 0.25) { C.heal(P.stats.maxHp * 0.04, true); C.cdReduce(1); } } } });
  relic('r_mirror', 'ミラーシールド', '🪞', 4000, '被ダメ-10%。受けたダメージの60%を攻撃者へ跳ね返す（ボスには跳ね返らない）。', { mods: { armor: 0.1 }, hooks: { onDamaged(c) { if (c.attacker && c.attacker.alive && !c.attacker.boss) C.damageEnemy(c.attacker, c.raw * 0.6, { src: 'buff', proc: true }); } } });
  relic('r_chalice', 'ブラッドボンドチャリス', '🍷', 4500, 'HP50%以下の間、与ダメ+40%・与ダメの3%を回復。', { hpGuide: () => [{ kind: 'mark', at: 0.5, side: 'below' }], hooks: { preHit(c) { if (P.hp < P.stats.maxHp * 0.5) c.bonus += 0.4; }, onHit(c) { if (P.hp < P.stats.maxHp * 0.5 && !c.proc) C.heal(c.dmg * 0.03, true); } } });
  relic('r_compass', 'アノマリーコンパス', '🧭', 3500, 'アノマリーの起きているエリアでは与ダメ+20%。アノマリーエリアのクリア時にコイン+（300＋エリア×25）。', { hooks: { preHit(c) { if (G.Depth.cur && G.Depth.cur.list.length) c.bonus += 0.2; }, onAreaClear() { if (G.Depth.cur && G.Depth.cur.list.length) C.coins(300 + G.game.area * 25, null, 'コンパス'); } } });
  relic('r_gravity', 'グラビティコア', '🕳️', 5500, 'パイルドライバーが落下中に周囲の敵を吸い寄せ、ダメージ+50%。', { mods: { pileVacuum: 1, pileDmg: 0.5 } });
  relic('r_engine', 'パーペチュアルエンジン', '⚙️', 6500, 'スキルのクールタイム-20%、グラップルのクールタイム-25%。', { rarity: 'mythic', mods: { cdr: 0.2, grappleCd: 0.25 } });

  // ---------- hoarding: boons that reward keeping coins ----------
  const coins = () => G.game.run.coins;
  add('e_greed', 'グリードクラウン', '💰', 'rare', 'economy', '所持コイン1,000枚ごとに与ダメ+2%（最大+80%）。', { hooks: { preHit(c) { c.bonus += Math.min(0.8, coins() / 1000 * 0.02); } } });
  add('e_coinshield', 'コインシールド', '🪙', 'rare', 'economy', '被弾時、ダメージの半分をコインで肩代わりする（1ダメージにつき4枚）。', { hooks: { preDamaged(c) { const pay = Math.ceil(c.amount * 0.5 * 4); if (coins() >= pay && c.amount > 0) { G.game.run.coins -= pay; c.red += 0.5; } } } });
  add('e_vaultkeeper', 'ヴォルトキーパー', '🗝️', 'uncommon', 'economy', 'エリアクリア時、所持コイン5,000枚ごとにオーネイトチェストが1つ現れる（最大3つ）。', { hooks: { onAreaClear() { const k = Math.min(3, Math.floor(coins() / 5000)); for (let i = 0; i < k; i++) setTimeout(() => G.game.spawnChestNear(2), 400 + i * 300); } } });
  add('e_midas', 'ミダスストライク', '💸', 'uncommon', 'economy', 'クリティカル時にコイン10枚を消費して、追加でダメージの60%を与える。', { hooks: { onHit(c) { if (c.crit && !c.proc && coins() >= 10) { G.game.run.coins -= 10; C.damageEnemy(c.e, c.dmg * 0.6, { src: 'buff', proc: true, noMarker: true }); } } } });
  add('e_miser', 'マイザーズオブセッション', '🧳', 'epic', 'economy', '所持コインが5,000枚以上あれば、死亡時に半分を支払ってHP全快で復活する（エリアごとに1回）。', { flag: true });
  add('e_goldweight', 'ゴールデンウェイト', '🏋️', 'rare', 'economy', '所持コイン150枚ごとに最大HP+1（最大+200）。所持コインが多いほど移動速度が下がる（最大-15%）。', { hooks: { tick(dt, n, s) { s.t = (s.t || 0) - dt; if (s.t > 0) return; s.t = 0.5; const b = Math.min(200, Math.floor(coins() / 150)); if (b !== s.b) { s.b = b; C.temp('e_goldweight', 99999, { maxHp: b, moveSpeed: -Math.min(0.15, b / 1330) }, '🏋️'); } } } });

  // ---------- pile driver upgrades (innate ability that grows with you) ----------
  const PT = [['I', 'common'], ['II', 'uncommon'], ['III', 'rare']];
  [0.3, 0.5, 0.8].forEach((v, i) => add('p_dmg' + (i + 1), 'ヘビーフィスト ' + PT[i][0], '🔨', PT[i][1], 'pile', `パイルドライバーのダメージ+${Math.round(v * 100)}%。`, { mods: { pileDmg: v }, max: 4 }));
  [0.2, 0.3, 0.45].forEach((v, i) => add('p_rad' + (i + 1), 'ワイドショックウェーブ ' + PT[i][0], '🌊', PT[i][1], 'pile', `パイルドライバーの範囲+${Math.round(v * 100)}%。`, { mods: { pileRadius: v }, max: 4 }));
  [0.15, 0.25].forEach((v, i) => add('p_cd' + (i + 1), 'ラッシュスタンス ' + PT[i][0], '⏳', PT[i + 1][1], 'pile', `パイルドライバーのクールタイム-${Math.round(v * 100)}%。`, { mods: { pileCd: v }, max: 3 }));
  add('p_fast', 'クイックキャスト', '⚡', 'uncommon', 'pile', 'パイルドライバーの詠唱時間-60%、落下速度+30%。', { mods: { pileFast: 1 } });
  add('p_fire', 'スコーチングインパクト', '🔥', 'rare', 'pile', '着弾点に5秒間燃える炎の亀裂を残す。', { mods: { pileFire: 1 } });
  add('p_shock', 'サンダーインパクト', '⚡', 'rare', 'pile', '着弾時、範囲外の敵4体へ雷撃が連鎖する。', { mods: { pileShock: 1 } });
  add('p_frost', 'フリージングインパクト', '❄️', 'rare', 'pile', '着弾範囲の敵をフリーズさせる。', { mods: { pileFrost: 1 } });
  add('p_stun', 'アーススプリッター', '💫', 'uncommon', 'pile', '着弾範囲の敵を1.5秒スタンさせる。', { mods: { pileStun: 1 } });
  add('p_vacuum', 'バキュームドロップ', '🌀', 'epic', 'pile', '落下中、周囲の敵を着弾点へ吸い寄せる。', { mods: { pileVacuum: 1 } });
  add('p_bounce', 'リバウンド', '🦘', 'epic', 'pile', '着弾後に大きく跳ね上がり、クールタイムなしでもう一度パイルドライバーを放てる。', { mods: { pileBounce: 1 } });
  add('p_shield', 'フォートレスランディング', '🛡️', 'uncommon', 'pile', '着弾時にオーバーシールド+30（最大90）。', { mods: { pileShield: 1 }, max: 2 });
  add('p_heal', 'ライフインパクト', '💚', 'uncommon', 'pile', '着弾で命中した敵1体につきHP+4。', { mods: { pileHeal: 1 }, max: 2 });
  add('p_height', 'アルティテュードバイオレンス', '🏔️', 'rare', 'pile', '高い所から落ちるほどのダメージボーナスが2倍になる。', { mods: { pileHeight: 1 } });
  add('p_shatter', 'シールドブレイクハンマー', '💠', 'rare', 'pile', 'パイルドライバーのシールドへのダメージ×3（通常×2）。', { mods: { pileShieldMul: 1 } });
  add('p_meteor', 'メテオアバター', '☄️', 'legendary', 'pile', '着弾時に追加で大爆発（範囲1.5倍）を起こし、パイルドライバーのダメージ+50%。', { mods: { pileMeteor: 1, pileDmg: 0.5 } });

  // ---------- curses (negative effects from events; never offered as boons) ----------
  const curse = (id, name, icon, desc, def) => add(id, name, icon, 'cursed', 'curse', desc, Object.assign({ curse: true }, def));
  curse('c_frail', 'ブリトルボーン', '🦴', '最大HP-15%。', { mods: { maxHpPct: -0.15 }, max: 3 });
  curse('c_sluggish', 'スラギッシュ', '🐌', '移動速度-10%。', { mods: { moveSpeed: -0.1 }, max: 3 });
  curse('c_rust', 'ラスティマガジン', '🧱', '装弾数-20%。', { mods: { magSize: -0.2 }, max: 3 });
  curse('c_unlucky', 'バッドラック', '🐈‍⬛', '高レアリティが出にくくなる。', { mods: { luck: -0.5 }, max: 3 });
  curse('c_hunted', 'ハンテッド', '🩸', '敵の攻撃力+15%。', { mods: { enemyDmg: 0.15 }, max: 3 });
  curse('c_shaky', 'シェイキーハンズ', '🤲', '弾の拡散+30%。', { mods: { spread: 0.3 }, max: 3 });
  curse('c_thirst', 'サースト', '🏜️', '回復量-35%。', { mods: { healMul: -0.35 }, max: 2 });
  curse('c_waste', 'ウェイスト', '🕳️', 'コイン獲得量-25%。', { mods: { coinMul: -0.25 }, max: 3 });
  curse('c_horde', 'アンウェルカムゲスト', '👥', '戦闘エリアの敵の数+25%。', { mods: { extraEnemies: 0.25 }, max: 3 });
  curse('c_clumsy', 'クラムジー', '🫳', 'リロード速度-25%。', { mods: { reloadSpeed: -0.25 }, max: 3 });
  curse('c_brittle', 'フラジャイルアーマー', '🥚', '被ダメ+10%。', { mods: { armor: -0.1 }, max: 3 });
  curse('c_debt', 'ブラッドデット', '💉', 'HPが40%以上の間、毎秒HPを1失う。', { hpGuide: () => [{ kind: 'mark', at: 0.4, side: 'above', tone: 'curse' }], hooks: { tick(dt) { if (P.hp > P.stats.maxHp * 0.4) P.hp -= dt; } } });
  curse('c_dull', 'マナダルネス', '🌫️', 'スキルのクールタイム+20%。', { mods: { cdr: -0.2 }, max: 3 });
  curse('c_tax', 'ヘビータックス', '💸', 'ショップの価格+20%。', { mods: { shopDiscount: -0.2 }, max: 3 });
  curse('c_heavy', 'ヘビーチェーン', '⛓️', 'グラップルのクールタイム+40%。', { mods: { grappleCd: -0.4 }, max: 2 });

  // ---------- 技 augments: skills and ultimates get as many ways to grow as the pile driver ----------
  // (the pile driver is a skill too: skill damage, skill CD and the on-hit augments below apply to it)
  [0.1, 0.16, 0.24].forEach((v, i) => add('sa_dmg' + (i + 1), 'スペルブースト ' + PT[i][0], '🔮', PT[i][1], 'skill', `スキルのダメージ+${Math.round(v * 100)}%。`, { mods: { skillDmg: v }, max: 4 }));
  [0.06, 0.1].forEach((v, i) => add('sa_cd' + (i + 1), 'ファストキャスト ' + PT[i][0], '⏳', PT[i + 1][1], 'skill', `スキルのクールタイム-${Math.round(v * 100)}%。`, { mods: { skillCd: v }, max: 2 }));
  add('sa_area', 'スペルエクステンション', '⭕', 'uncommon', 'skill', '全スキルの範囲・射程+12%。', { mods: { skillRad: 0.12 }, max: 2 });
  add('sa_dur', 'サステインキャスト', '⌛', 'uncommon', 'skill', '全スキルの効果時間+15%。', { mods: { skillDur: 0.15 }, max: 2 });
  add('sa_charge', 'マルチチャージ', '🔋', 'rare', 'skill', 'チャージ式スキルのチャージ数+1。', { mods: { skillCharges: 1 }, max: 2 });
  add('sa_fire', 'スコーチングスペル', '🔥', 'rare', 'skill', 'スキル・アルティメットの命中時、21%でバーンを付ける。', { mods: { techBurn: 0.6 }, max: 2 });
  add('sa_frost', 'フリージングスペル', '❄️', 'rare', 'skill', 'スキル・アルティメットの命中時、21%でチルを付与する。', { mods: { techFrost: 0.6 }, max: 2 });
  add('sa_shock', 'サンダースペル', '⚡', 'rare', 'skill', 'スキル・アルティメットの命中時、15%で近くの2体へ雷撃が連鎖する。', { mods: { techShock: 0.6 }, max: 2 });
  add('sa_stun', 'インパクトスペル', '💫', 'uncommon', 'skill', 'スキル・アルティメットの命中時、15%で0.6秒スタン（ボス無効）。', { mods: { techStun: 1 } });
  add('sa_vamp', 'ライフドレインスペル', '🩸', 'rare', 'skill', 'スキル・アルティメットの与ダメの2%をライフスティールで回復。', { mods: { techVamp: 0.5 }, max: 3 });
  add('sa_shield', 'スペルバリア', '🛡️', 'uncommon', 'skill', 'スキルを使う度に、6秒間持続するシールド+12（最大120）。', { mods: { techShield: 0.6 }, max: 2 });
  [0.12, 0.2, 0.3].forEach((v, i) => add('ua_dmg' + (i + 1), 'ファイナルブロウ ' + PT[i][0], '🌟', PT[i][1], 'ult', `アルティメットのダメージ+${Math.round(v * 100)}%。`, { mods: { ultDmg: v }, max: 3 }));
  [0.06, 0.1].forEach((v, i) => add('ua_cd' + (i + 1), 'アウェイクニングアワー ' + PT[i][0], '⏳', PT[i + 1][1], 'ult', `アルティメットのクールタイム-${Math.round(v * 100)}%。`, { mods: { ultCd: v }, max: 2 }));
  add('ua_dur', 'エンデュアリングミラクル', '⌛', 'rare', 'ult', 'アルティメットの効果時間+15%。', { mods: { ultDur: 0.15 }, max: 2 });
  add('ua_charge', 'ソウルチャージ', '💠', 'rare', 'ult', '敵を倒す度にアルティメットのクールタイム-1秒。', { max: 3, hooks: { onKill(c, n) { C.ultReduce(1 * n); } } });
  add('ua_heal', 'リバイバルライト', '💚', 'uncommon', 'ult', 'アルティメット使用時、最大HPの12.5%を回復。', { mods: { ultHeal: 0.5 }, max: 2 });
  add('ua_shield', 'ガーディアンヘイロー', '🛡️', 'uncommon', 'ult', 'アルティメット使用時、10秒間だけ持続するシールド+40。', { mods: { ultShield: 0.5 }, max: 2 });
  add('ua_over', 'アウェイクン', '⚡', 'rare', 'ult', 'アルティメット使用後8秒間、与ダメ+15%・連射速度+10%。', { mods: { ultOver: 1 } });
  add('ua_echo', 'ミラクルエコー', '🔁', 'epic', 'ult', 'アルティメット使用時、20%でクールタイムが半分になる。', { mods: { ultEcho: 1 } });
  add('ua_tech', 'アルティメットリンク', '🔗', 'legendary', 'ult', 'アルティメット使用時、全スキルのクールタイムをリセット。', { mods: { ultTech: 1 } });
  add('ua_quick', 'ヘッドスタート', '🏁', 'uncommon', 'ult', 'エリア開始時、アルティメットのクールタイム-30秒。', { max: 2, hooks: { onAreaStart(c, n) { C.ultReduce(30 * n); } } });
  // ---------- 2026-11: ミシック and the melee additions ----------
  const now = () => G.game.time;
  // ミシック (8)
  add('o_myth', 'ゴッドスレイヤー', '🗡️', 'mythic', 'offense', 'ボス・エリートへの与ダメ+50%。ボスの部位を壊すたびに、さらに+5%（最大+30%。エリアごとに戻る）。', { hooks: {
    tick(dt, n, s) { const b = G.bosses.active; if (s.area !== G.game.area) { s.area = G.game.area; s.k = 0; s.alive = -1; } if (!b || !b.parts) return; const a = b.parts.filter((p) => p.alive).length; if (s.alive >= 0 && a < s.alive) s.k = Math.min(6, (s.k || 0) + (s.alive - a)); s.alive = a; },
    preHit(c, n, s) { if (c.e && (c.e.boss || c.e.elite)) c.bonus += 0.5 + 0.05 * (s.k || 0); } } });
  add('h_myth', 'ガイデッドバリスティクス', '🧭', 'mythic', 'offense', '敵に当たらなかった弾が、0.4秒後に一番近い敵（20m以内）へ向きを変えて飛ぶ（ダメージ70%）。', { flag: true });
  add('d_myth', 'リバーサルアーマー', '🪞', 'mythic', 'defense', '状態異常（バーン・ポイズン・ショック・スロウ）を受けると、自分のその状態異常は消え、周囲8mの敵へ同じ状態異常を移す（6秒に1回）。', { hooks: {
    tick(dt, n, s) {
      s.cd = Math.max(0, (s.cd || 0) - dt); if (s.cd > 0 || !P.st) return;
      const k = ['burn', 'poison', 'shock', 'slow'].find((x) => P.st[x] > 0); if (!k) return;
      P.st[k] = 0; s.cd = 6;
      const tgt = { burn: 'burn', poison: 'poison', shock: 'shock', slow: 'frost' }[k];
      for (const e of G.enemies.inRadius(P.pos, 8)) if (e.alive && !e.ally) C.status(e, tgt, 3);
      G.fx.ring(P.pos.clone().setY(P.pos.y + 0.2), 8, 0xc0e8ff, 0.5); G.ui.toastSmall('🪞 リバーサルアーマー：状態異常を跳ね返した');
    } } });
  add('m_myth', 'ゲイルプリンシプル', '🍃', 'mythic', 'mobility', 'スプリント中はスキルとグラップルのクールタイムが1.5倍、スライディング中とグラップル中は2倍の速さで減る。', { hooks: {
    tick(dt) { const g = P.grapple && P.grapple.state && P.grapple.state !== 'none'; const k = P.sliding || g ? 1 : P.sprinting ? 0.5 : 0; if (!k) return;
      for (const sk of P.skills) if (sk && !(sk.def && sk.def.ult) && sk.cd > 0) sk.cd = Math.max(0, sk.cd - dt * k);
      if (P.grappleCd > 0) P.grappleCd = Math.max(0, P.grappleCd - dt * k); } } });
  add('x_myth', 'エレメンタルルーラー', '🌐', 'mythic', 'attr', 'すべての属性リアクションのダメージ+60%。リアクションが起きると、そのリアクションの属性を持つスキルのクールタイム-1秒。', { mods: { reactDmg: 0.6 } });
  add('z_myth', 'ドラゴンパクト', '🐉', 'mythic', 'summon', '小さな竜が付き従い、近くの敵（14m以内）へ炎を吐き続ける（バーンを付与）。', { hooks: {
    tick(dt, n, s) {
      const w = G.world; if (!w || !w.group || P.dead) return;
      if (!s.m || s.area !== G.game.area || !s.m.parent) {
        s.area = G.game.area;
        const m = new THREE.Group(), red = new THREE.MeshStandardMaterial({ color: 0xc8301e, emissive: 0x801808, emissiveIntensity: 0.6, roughness: 0.5 });
        const body = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), red); body.scale.set(1, 0.8, 1.6); m.add(body);
        const head = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.24, 8), red); head.rotation.x = -Math.PI / 2; head.position.set(0, 0.06, -0.3); m.add(head);
        const wmat = new THREE.MeshStandardMaterial({ color: 0xe0603a, emissive: 0x902010, emissiveIntensity: 0.5, side: THREE.DoubleSide, transparent: true, opacity: 0.9 });
        s.wl = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.22), wmat); s.wl.position.set(-0.22, 0.05, 0); m.add(s.wl);
        s.wr = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.22), wmat); s.wr.position.set(0.22, 0.05, 0); m.add(s.wr);
        const tail = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.3, 6), red); tail.rotation.x = Math.PI / 2; tail.position.set(0, 0, 0.32); m.add(tail);
        m.traverse((o) => { if (o.isMesh) o.raycast = () => {}; });
        w.group.add(m); s.m = m; s.t = 0;
      }
      const T = now(), m = s.m, f = P.forward().setY(0).normalize();
      const want = P.pos.clone().add(new THREE.Vector3(-f.z * 0.9, 2.1 + Math.sin(T * 2.4) * 0.12, f.x * 0.9)).addScaledVector(f, -0.4);
      m.position.lerp(want, Math.min(1, dt * 6));
      s.wl.rotation.z = Math.sin(T * 12) * 0.6; s.wr.rotation.z = -Math.sin(T * 12) * 0.6;
      s.t -= dt; if (s.t > 0) return; s.t = 0.5;
      let best = null, bd = 14; for (const e of G.enemies.inRadius(m.position, 14)) { if (!e.alive || e.ally) continue; const d = e.centerPos().distanceTo(m.position); if (d < bd) { bd = d; best = e; } }
      if (!best) return;
      const c = best.centerPos(); m.lookAt(c); m.rotateY(Math.PI);
      for (let i = 0; i < 8; i++) { const p = m.position.clone().lerp(c, i / 8); G.fx.flame.spawn(p.x, p.y, p.z, 0, 0.3, 0, 0.25, 0.12, 0.4, 1.5, 0.7, 0.25, 0.9, -0.5, 1); }
      C.damageEnemy(best, sc(16) * n, { src: 'buff', proc: true, noMarker: true, elem: 'burn', elemChance: 0.6, el: 'fire' });
    } } });
  add('p_myth', 'ヘヴンフォール', '☄️', 'mythic', 'pile', 'パイルドライバーの落下中は無敵。着地の範囲+100%。', { mods: { pileRadius: 1 }, hooks: { preDamaged(c) { if (P.pileState) c.block = true; } } });
  add('k_myth', 'サウザンドブレード', '🌸', 'mythic', 'melee', '近接攻撃が当たるたびに、その敵に刃の印（最大5）。5つたまると印が弾け、その一撃の近接ダメージの300%を与える。', { hooks: {
    onHit(c) { if (c.src !== 'melee' || !c.e || !c.e.alive) return; const e = c.e; e._blades = (e._blades || 0) + 1; G.fx.sparks(c.pos || e.centerPos(), null, 3, 0xffb0d0, 2);
      if (e._blades >= 5) { e._blades = 0; const p = e.centerPos(); G.fx.ring(p, 1.4, 0xffb0d0, 0.4); G.fx.sparks(p, null, 24, 0xffd0e8, 7); G.sfx.impact && G.sfx.impact(p, 'metal'); C.damageEnemy(e, (c.dmg || 0) * 3, { src: 'melee', proc: true, pos: p }); } } } });
  // ミシック relics (2)
  relic('r_myth1', 'クロックワークハート', '⚙️', 7000, '10秒ごとに、その10秒間に受けたダメージの40%を回復する。', { rarity: 'mythic',
    // HP bar (hpguide.js): what the next turn gives back, and the time to it (nothing while nothing has been taken)
    hpGuide(s) { const acc = s.acc || 0; return [{ kind: 'band', amt: acc * 0.4 }, { kind: 'time', left: 10 - (s.t || 0), max: 10 }]; },
    hooks: {
    onDamaged(c, n, s) { s.acc = (s.acc || 0) + (c.amount || 0); },
    tick(dt, n, s) { s.t = (s.t || 0) + dt; if (s.t < 10) return; s.t = 0; if (s.acc > 0 && !P.dead) { C.heal(s.acc * 0.4); G.fx.ring(P.pos.clone().setY(P.pos.y + 1), 1.2, 0xffe0a0, 0.4); } s.acc = 0; } } });
  relic('r_myth2', 'エンドレスナイト', '🌌', 8000, 'エリアをクリアするたびに、ランダムなパーク（エピック以下）を1つ得る。', { rarity: 'mythic', hooks: {
    onAreaClear() { const pool = G.BUFFS.filter((b) => G.RARITY[b.rarity] && G.RARITY[b.rarity].tier <= 3 && b.cat !== 'curse' && b.cat !== 'pact' && b.cat !== 'relic' && !b.skill && (P.buffs.get(b.id) || 0) < b.max && b.rarity !== 'cursed' && G.buffNeedOk(b));
      if (!pool.length) return; const b = pool[Math.floor(Math.random() * pool.length)]; P.addBuff(b.id); G.ui.toast(`🌌 エンドレスナイト：${b.icon} ${b.name} を得た`, 'good'); } } });
  // 近接 (8)
  add('k_parryhit', 'パリィ', '🗡️', 'rare', 'melee', 'ガードで攻撃を受けると、3秒以内の次の近接攻撃が必ずクリティカルになる。', { hooks: {
    onGuard(c, n, s) { s.until = now() + 3; }, preHit(c, n, s) { if (isM(c) && now() < (s.until || 0)) { c.forceCrit = true; s.until = 0; } } } });
  add('k_shieldbash', 'シールドバッシュ', '🛡️', 'rare', 'melee', 'ガードを解いた直後（0.5秒以内）の近接の通常攻撃が、敵を1秒スタンさせる。', { hooks: {
    onHit(c) { if (c.src === 'melee' && !c.heavy && c.e && c.e.alive && now() - (G.weapons.guardEndT ?? -9) < 0.5) C.stun(c.e, 1); } } });
  add('k_chainheavy', 'チャージリターン', '🔁', 'rare', 'melee', 'ヘビーアタックを当てると、4秒以内の次のヘビーアタックの溜め時間-50%。', { hooks: { onMeleeHit(c) { if (c.heavy) G.weapons.fastHeavyUntil = now() + 4; } } });
  add('k_steel', 'スチールカッター', '⚔️', 'rare', 'melee', '近接攻撃が、フロントアーマーによる軽減を無視し、エリートの「アーマード」のシールドに2倍のダメージを与える。', { hooks: { preHit(c) { if (isM(c) && c.e && c.e.eliteMod && c.e.eliteMod.id === 'armored') c.shieldBonus += 1; } } });
  add('k_weaponway', 'ウェポンエッセンス', '📜', 'epic', 'melee', '持っている近接武器の種類で効果が変わる。ブレード：クリティカル率+20%／ブラント：ヘビーアタックで1.2秒スタン／ポールアーム：リーチ+1m／サイス：与ダメの3%をライフスティールで回復／ナイフ：攻撃の間隔-15%／アックス：ヘビーアタックの範囲+50%／フィスト：近接ダメージ+30%。', { hooks: {
    preHit(c) { if (!isM(c)) return; const k = P.melee && P.melee.def.mcat; if (k === 'blade' && Math.random() < 0.2) c.forceCrit = true; if (k === 'fist') c.bonus += 0.3; },
    onHit(c) { if (c.src !== 'melee' || c.proc || !c.e) return; const k = P.melee && P.melee.def.mcat; if (k === 'scythe') C.leech((c.dmg || 0) * 0.03, 0.03); if (k === 'blunt' && c.heavy && c.e.alive) C.stun(c.e, 1.2); } } });
  add('k_zanshin', '残心', '🧘', 'epic', 'melee', '近接で敵を倒すと、近接武器のガードが全回復し、2秒間被ダメ-40%。', { hooks: {
    onKill(c, n, s) { if (c.src !== 'melee') return; if (G.weapons.guardRefill) G.weapons.guardRefill(); s.until = now() + 2; },
    preDamaged(c, n, s) { if (now() < (s.until || 0)) c.red += 0.4; } } });
  add('k_kongo', 'アダマント', '🗿', 'legendary', 'melee', 'ガード中の被ダメ-80%。ガードで受けたダメージの50%を溜め、次の近接攻撃に上乗せする。', { hooks: {
    preDamaged(c) { if (G.weapons.guarding && G.weapons.guarding()) c.red += 0.8; },
    onGuard(c, n, s) { s.store = Math.min(2000, (s.store || 0) + (c.cut || 0) * 0.5 + (c.amount || 0) * 0.5); },
    onHit(c, n, s) { if (c.src !== 'melee' || c.proc || !c.e || !(s.store > 0)) return; const v = s.store; s.store = 0; if (c.e.alive) { C.damageEnemy(c.e, v, { src: 'melee', proc: true, pos: c.e.centerPos() }); G.fx.sparks(c.e.centerPos(), null, 12, 0xffe090, 5); } } } });
  add('k_demon', 'ソードデーモン', '👹', 'legendary', 'melee', '近接の通常攻撃の4回目が、溜めなしのヘビーアタックになる。近接ダメージ+30%。', { mods: { meleeDmg: 0.3 } });
  // ---------- the enemy's defence (防御ダウン / 防御無視: combat.js C.defK; a hit is x 2 / (2 - down - ignore), at most x2) ----------
  add('k_breaker', 'アーマーブレイクスマッシュ', '🔨', 'uncommon', 'melee', '近接のヘビーアタックが当たると、その敵に防御ダウン20%（6秒）。', { hooks: { onHit(c) { if (c.src === 'melee' && c.heavy && c.e && c.e.alive) C.defDown(c.e, 'k_breaker', 0.2, 6); } } });
  add('o_penetrate', 'ペネトレーション', '🎯', 'epic', 'offense', '銃の攻撃の防御無視+15%。', { mods: { defIgnoreGun: 0.15 } });
  add('o_vital', 'バイタルナレッジ', '💢', 'rare', 'offense', 'クリティカルヒットは、防御無視+30%。', { flag: true });
  add('k_rearstrike', 'リアストライク', '🗡️', 'rare', 'melee', '背後からの近接攻撃は、防御無視+40%。', { flag: true });
  add('o_expose', 'エクスポーズ', '💔', 'epic', 'offense', '敵のシールドを割ると、その敵に防御ダウン30%（8秒）。', { hooks: { onShieldBreak(c) { if (c.e) C.defDown(c.e, 'o_expose', 0.3, 8); } } });
  // (フレイ: the hits of the last 2 s on that foe; from the sixth on, every hit puts it on again)
  add('o_fray', 'フレイ', '🧵', 'uncommon', 'offense', '同じ敵に2秒以内に6回当てると、その敵に防御ダウン15%（5秒）。', { hooks: { onHit(c) {
    const e = c.e; if (!e || !e.alive) return; const t = now(), a = (e._fray || []).filter((x) => t - x < 2); a.push(t); e._fray = a.slice(-12);
    if (a.length >= 6) C.defDown(e, 'o_fray', 0.15, 5); } } });
  add('el_heatarmor', 'メルティングアーマー', '🔥', 'uncommon', 'element', '燃えている敵は、防御ダウン15%（燃えている間）。', { flag: true });
  add('p_pilemark', 'パイルスカー', '🔨', 'uncommon', 'pile', 'パイルドライバーの衝撃を受けた敵に、防御ダウン25%（6秒）。', { hooks: { onHit(c) { if (c.pile && c.e && c.e.alive) C.defDown(c.e, 'p_pilemark', 0.25, 6); } } });
  add('o_collapse', 'コラプス', '🏚️', 'legendary', 'offense', '自分が付ける防御ダウンの割合が1.5倍になる。防御ダウン中の敵を倒すと、周り6mの敵に防御ダウン20%（6秒）が広がる。', { hooks: { onKill(c) {
    const e = c.e; if (!e || !(C.defDownOf(e) > 0)) return;
    let n = 0; for (const o of C.inRadius(e.pos, 6)) if (o !== e && o.alive && !o.ally) { C.defDown(o, 'o_collapse', 0.2, 6, { raw: true }); n++; }
    if (n) { const p = e.pos.clone(); p.y += 0.15; G.fx.ring(p, 6, 0xb8a888, 0.45); G.fx.dust(p, G.U.V(0, 1, 0), 0x6a6052, 6); } } } });
  // 砕きの祈り: offered only at a shrine (シュライン, areas.js sets G.Areas.shrineOffer while its choice is up); it lasts through the next
  // area entered (the shrine itself has no foes), then leaves on its own
  add('sh_crush', '砕きの祈り', '🙏', 'rare', 'offense', '次に入るエリアの間、防御無視+20%。', { mods: { defIgnore: 0.2 }, shrine: true, hooks: { onAreaStart(c, n, s) {
    s.k = (s.k || 0) + 1; if (s.k < 2) return;
    P.buffs.delete('sh_crush'); delete P.buffState.sh_crush; P.recalc(); if (G.ui) { G.ui._itemsDirty = true; G.ui.toastSmall('🙏 砕きの祈りの効き目が切れた'); } } } });
  Object.defineProperty(BUFFS[BUFFS.length - 1], 'max', { get: () => (G.Areas && G.Areas.shrineOffer && G.game && G.game.stage === 'shrine' ? 1 : 0), configurable: true }); // (in the shrine's own area only: a choice cut short never leaves it open)
  G.isTech = (b) => b.cat === 'pile' || b.cat === 'skill' || b.cat === 'ult';
  // a boon that does nothing without another one (need: that boon's id, e.g. サンダーステップ needs ダブルジャンプ) is offered only once you hold it
  G.buffNeedOk = (b) => !b.need || !!(G.player && G.player.has(b.need));
  G.BUFFS = BUFFS;
  G.BUFF_BY_ID = Object.fromEntries(BUFFS.map((b) => [b.id, b]));
})();
