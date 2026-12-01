'use strict';
// Per-skill augments: every skill and ultimate has its own upgrades (power / cooldown / area / duration
// plus unique effects), the same way the pile driver does. They are only offered while you own that skill,
// and are offered more often than other boons. Their effects are read with A.skm(skillId).
(function () {
  const A = G.abilities;
  const U = G.U, V = (x, y, z) => new THREE.Vector3(x || 0, y || 0, z || 0);
  let P, C;
  const env = () => { P = G.player; C = G.combat; };

  // ---- the skill that is currently dealing damage (set while casting; stamped onto zones / projectiles / allies) ----
  A.withSk = function (id, fn) { return function () { env(); const o = C.curSk; C.curSk = id; try { return fn.apply(this, arguments); } finally { C.curSk = o; } }; };
  A.later = (id, fn, ms) => setTimeout(A.withSk(id, fn), ms);
  // ---- steps on game time (they pause with the game): a hit that has to land when its picture (G.vfx) says it does ----
  A.tasks = [];
  A.task = function (fn, sec, id) { env(); A.tasks.push({ t: sec || 0, fn: A.withSk(id === undefined ? C.curSk || null : id, fn) }); };
  // a step run every frame until it returns false (a hit that follows a moving picture: the wave's front)
  A.flows = [];
  A.flow = function (fn, id) { env(); A.flows.push(A.withSk(id === undefined ? C.curSk || null : id, fn)); };
  A.tickTasks = function (dt) {
    for (let i = 0; i < A.flows.length; i++) { let go = false; try { go = A.flows[i](dt); } catch (e) { console.error(e); } if (!go) A.flows.splice(i--, 1); }
    for (let i = 0; i < A.tasks.length; i++) { const t = A.tasks[i]; t.t -= dt; if (t.t <= 0) { A.tasks.splice(i--, 1); try { t.fn(); } catch (e) { console.error(e); } } }
  };
  // a front that swells from c out to r in dur (the same curve as G.vfx.nova): every foe inside r is hit at the moment the front reaches his body.
  // fn(e, d) runs for each; filter(e) may leave some out. Returns how many will be hit.
  A.radial = function (c, r, dur, fn, filter) {
    env();
    if (G.vfx.debug) G.vfx.dbgCircle(c, r, 0xff00ff);
    let n = 0;
    for (const e of G.enemies.inRadius(c, r)) {
      if (filter && !filter(e)) continue;
      const d = Math.max(0, Math.hypot(e.pos.x - c.x, e.pos.z - c.z) - (e.radius || 0.5));
      n++;
      A.task(() => { if (e.alive) fn(e, d); }, G.vfx.novaTime(d, r, dur));
    }
    return n;
  };

  // ---- aggregated per-skill modifiers (cached until the next recalc) ----
  const ZERO = { get: (o, k) => (typeof k === 'string' ? o[k] || 0 : undefined) };
  A.skm = function (id) {
    env();
    const cache = P._skm || (P._skm = {});
    if (cache[id]) return cache[id];
    const o = {};
    for (const [bid, n] of P.buffs) { const b = G.BUFF_BY_ID[bid]; if (b && b.skill === id) for (const k in b.sm) o[k] = (o[k] || 0) + b.sm[k] * n; }
    return (cache[id] = new Proxy(o, ZERO));
  };

  // ---- shared effects (on hit / on cast), described automatically ----
  const OH = {
    oh_burn: '命中した敵にバーンを付ける。', oh_frost: '命中した敵にチルを付与し鈍らせる。', oh_poison: '命中した敵にポイズンを付ける。',
    oh_shock: '命中時35%で近くの敵2体へ雷撃が連鎖する。', oh_stun: '命中した敵を0.8秒スタンさせる（同じ敵には2秒に1回・ボス無効）。',
    oh_vamp: 'このスキルの与ダメの6%をライフスティールで回復する。', oh_mark: '命中した敵に3秒間の刻印（受けるダメージ+60%）。',
    oh_blast: '命中時30%で小爆発（与ダメの40%）が起きる。', oh_exec: 'HP12%以下になった通常敵を即死させる。',
    oc_heal: '使用時、HP12＋最大HPの4%を回復。', oc_shield: '使用時、6秒間持続するシールド+25。', oc_dmg: '使用後4秒間、与ダメ+15%。',
    oc_haste: '使用後3秒間、移動速度+25%。', oc_ammo: '使用時、構えている武器のマガジンを満タンにする。', oc_echo: '使用時20%でクールタイムが発生しない。',
    oc_nova: '使用時、自分の周囲5mに衝撃波（80ダメージ）を放つ。',
  };
  C = G.combat;
  G.combat.skOnHit = function (e, dealt, id, info) {
    env();
    const m = A.skm(id);
    const base = { src: 'skill', proc: true, noSkOn: true, noMarker: true };
    if (m.oh_burn) C.status(e, 'burn', 2 * m.oh_burn);
    if (m.oh_frost) C.status(e, 'frost', 2 * m.oh_frost);
    if (m.oh_poison) C.status(e, 'poison', 2 * m.oh_poison);
    if (m.oh_mark && e.alive) { if (!(e.st.mark > 0)) e.st.markMul = 1.6; C.status(e, 'mark', 3); }
    if (m.oh_stun && e.alive && !e.boss && G.game.time - (e._skStunT || -9) > 2) { e._skStunT = G.game.time; C.stun(e, 0.8 * m.oh_stun); }
    if (m.oh_vamp) C.leech(dealt * 0.06 * m.oh_vamp);
    if (m.oh_shock && e.alive && Math.random() < 0.35 * m.oh_shock) C.chain(e, 2, dealt * 0.3, 8, base);
    if (m.oh_blast && G.game.time - (e._skBlastT || -9) > 0.6 && Math.random() < 0.3 * m.oh_blast) { e._skBlastT = G.game.time; C.explode(e.centerPos(), 3, dealt * 0.4, Object.assign({ small: true, color: 0xffa050 }, base)); }
    if (m.oh_exec && e.alive && !e.boss && e.hp < e.maxHp * 0.12 * m.oh_exec) { G.fx.dmgNum(e.centerPos(), 'エクセキュート', 'crit'); C.damageEnemy(e, e.hp + e.shield + 1, Object.assign({ fixed: true }, base)); }
    // the enemy's defence (combat.js C.defDown): アンダーマイン (ショックウェーブ) / シャタードアース (アーススパイク), グラインドブレード (ブレードワールウィンド: a little each hit)
    if (m.x_crumble && e.alive) C.defDown(e, 'aug_' + id, 0.2 * m.x_crumble, 6);
    if (m.x_rasp && e.alive) C.defStack(e, 'aug_rasp_' + id, 0.04, 0.2, 4);
  };
  // returns true when the cooldown should be skipped
  G.combat.skOnCast = function (id) {
    env();
    const m = A.skm(id), st = P.stats;
    if (m.oc_heal) C.heal((12 + st.maxHp * 0.04) * m.oc_heal);
    if (m.oc_shield) C.timedShield(25 * m.oc_shield, 6, 150);
    if (m.oc_dmg) C.temp('skd_' + id, 4, { dmg: 0.15 * m.oc_dmg }, '⚔️');
    if (m.oc_haste) C.temp('skh_' + id, 3, { moveSpeed: 0.25 * m.oc_haste }, '👟');
    if (m.oc_ammo) { const w = P.weapons[P.wIdx]; if (w && w.mag !== undefined) { w.mag = G.weapons.stats(w).mag; G.sfx.mech('magIn'); } }
    if (m.oc_nova) { C.explode(P.pos.clone().add(V(0, 1, 0)), 5, C.scale(80) * m.oc_nova, { src: 'skill', sk: id, color: 0xffe0a0, knock: 10 }); }
    if (m.oc_echo && Math.random() < 0.2 * m.oc_echo) { G.ui.toastSmall('🔁 エコー：クールタイムなし'); return true; }
    return false;
  };

  // ---- definitions ----
  // generic per-skill upgrades are generated from the skill's parameters; uniques are listed below
  const NODMG = new Set(['dash', 'blink', 'chrono', 'healaura', 'berserk', 'barrier', 'cloak', 'overdrive', 'ricostorm', 'haste', 'rewind', 'warcry', 'thornarmor', 'flight', 'mark', 'harvest',
    'ult_bastion', 'ult_timestop', 'ult_berserk', 'ult_armory', 'ult_shadow', 'ult_overcharge', 'ult_titan', 'ult_execution', 'ult_mark']);
  // [key, name, icon, rarity, sm, desc?]  (desc defaults to the shared description of the sm keys)
  const UQ = {
    dash: [['x_fire', 'ファイアトラック', '🔥', 'rare', { x_fire: 1 }, '突進した跡に3秒間燃える炎を残す。'], ['x_hit', 'ダッシュストライク', '💥', 'uncommon', { x_hit: 1 }, '突進中に触れた敵へダメージ＋ノックバック。'], ['charges', 'スペアレッグ', '🦵', 'rare', { charges: 1 }, 'チャージ数+1。'], ['oc_ammo', 'スプリントリロード', '♻️', 'uncommon', { oc_ammo: 1 }], ['oc_shield', 'ブレイクフォール', '🛡️', 'uncommon', { oc_shield: 1 }]],
    dash2: [['charges', 'ライトニングレッグ', '🦵', 'rare', { charges: 1 }, 'チャージ数+1。'], ['x_fire', 'サンダーファイアトレイル', '🔥', 'rare', { x_fire: 1 }, '突進した跡に3秒間燃える炎を残す。'], ['oh_stun', 'スタンラッシュ', '💫', 'uncommon', { oh_stun: 1 }], ['oc_dmg', 'ライトニングフレンジー', '⚔️', 'uncommon', { oc_dmg: 1 }], ['x_after', 'リンガリングボルト', '🌩️', 'epic', { x_after: 1 }, '突進の出発点に雷の爆発（80ダメージ）を残す。']],
    blink: [['charges', 'チェインブリンク', '✨', 'rare', { charges: 1 }, 'チャージ数+1（連続で使える）。'], ['x_arrive', 'ブリンクインパクト', '💥', 'rare', { x_arrive: 1 }, '転移先で衝撃波（半径4m・100ダメージ）を起こす。'], ['x_frost', 'パーティングギフト', '❄️', 'uncommon', { x_frost: 1 }, '転移元に4秒間の冷気の場を残す。'], ['oc_shield', 'アフターイメージシールド', '🛡️', 'uncommon', { oc_shield: 1 }], ['oc_dmg', 'アンブッシュ', '⚔️', 'uncommon', { oc_dmg: 1 }]],
    chrono: [['x_deep', 'ディープステイシス', '🕸️', 'rare', { x_deep: 1 }, '減速量+20%。'], ['x_self', 'タイムパーク', '🏃', 'rare', { x_self: 1 }, '効果中、自分の移動速度+20%・連射速度+20%。'], ['x_vuln', 'タイムブレード', '🗡️', 'epic', { x_vuln: 1 }, '効果中、与ダメ+25%。'], ['oc_heal', 'タイムヒール', '💚', 'uncommon', { oc_heal: 1 }]],
    shockwave: [['oh_stun', 'インパクトスタン', '💫', 'uncommon', { oh_stun: 1 }], ['x_double', 'ダブルインパクト', '🌊', 'epic', { x_double: 1 }, '0.4秒後にもう一度衝撃波を放つ（70%）。'], ['oh_mark', 'アーマーブレイカー', '🎯', 'rare', { oh_mark: 1 }], ['x_full', 'フルサークルインパクト', '⭕', 'uncommon', { x_full: 1 }, '衝撃波を全方位に放つ。'], ['oc_shield', 'リコイルシールド', '🛡️', 'uncommon', { oc_shield: 1 }], ['x_crumble', 'アンダーマイン', '🪨', 'rare', { x_crumble: 1 }, '当たった敵に防御ダウン20%（6秒）。']],
    emp: [['x_stunall', 'ハイボルテージ', '💫', 'epic', { x_stunall: 1 }, 'シールドの無い敵も1.2秒スタンさせる（ボス無効）。'], ['x_absorb', 'ボルトアブソーブ', '🔋', 'rare', { x_absorb: 1 }, '命中した敵1体につき、8秒間持続するシールド+6（最大60）。'], ['oh_shock', 'ディスチャージ', '⚡', 'rare', { oh_shock: 1 }], ['oh_mark', 'サーキットバーンアウト', '🎯', 'uncommon', { oh_mark: 1 }]],
    chain: [['x_jumps', 'フォークライトニング', '⚡', 'rare', { x_jumps: 1 }, '連鎖数+3。'], ['oh_stun', 'ショックパラリシス', '💫', 'uncommon', { oh_stun: 1 }], ['oh_mark', 'サンダーマーク', '🎯', 'uncommon', { oh_mark: 1 }], ['oh_blast', 'サンダーブラスト', '💥', 'epic', { oh_blast: 1 }], ['oc_echo', 'コンボサンダー', '🔁', 'rare', { oc_echo: 1 }]],
    chain2: [['x_jumps', 'サウザンドサンダー', '⚡', 'rare', { x_jumps: 1 }, '連鎖数+3。'], ['oh_stun', 'ディヴァインスタン', '💫', 'uncommon', { oh_stun: 1 }], ['oh_blast', 'サンダーブラスト', '💥', 'epic', { oh_blast: 1 }], ['oh_vamp', 'サンダードレイン', '🩸', 'rare', { oh_vamp: 1 }], ['oc_dmg', 'サンダーゴッドフレンジー', '⚔️', 'uncommon', { oc_dmg: 1 }]],
    firestorm: [['x_pull', 'フレイムトルネード', '🌪️', 'epic', { x_pull: 1 }, '炎の渦が周囲の敵を中心へ吸い寄せる。'], ['x_twin', 'ツインフレイム', '🔥', 'rare', { x_twin: 1 }, '自分の足元にも小さな炎の渦を生む。'], ['oh_blast', 'スプレッドブラスト', '💥', 'epic', { oh_blast: 1 }], ['oh_vamp', 'フレイムドレイン', '🩸', 'rare', { oh_vamp: 1 }]],
    frostnova: [['x_shatter', 'アイスシャッター', '💠', 'epic', { x_shatter: 1 }, '1.2秒後、凍った敵が砕けて同じダメージをもう一度受ける。'], ['x_armor', 'アイスアーマー', '🛡️', 'uncommon', { x_armor: 1 }, '使用後5秒間、被ダメ-25%。'], ['oh_mark', 'フロストバーン', '🎯', 'rare', { oh_mark: 1 }], ['x_zone', 'パーマフロスト', '❄️', 'uncommon', { x_zone: 1 }, '残る冷気の場が広く、8秒間持続する。']],
    gravity: [['x_crush', 'ハイパークラッシュ', '🕳️', 'epic', { x_crush: 1 }, '最後の圧壊のダメージ+60%・範囲+40%。'], ['x_tear', 'ティアリンググラビティ', '🌀', 'rare', { x_tear: 1 }, '吸い込んでいる間も毎秒40ダメージ。'], ['oh_stun', 'アフターショック', '💫', 'uncommon', { oh_stun: 1 }], ['oh_mark', 'ワープドアーマー', '🎯', 'uncommon', { oh_mark: 1 }]],
    healaura: [['x_potent', 'ヒーリングトレント', '💚', 'rare', { x_potent: 1 }, '回復量+60%。'], ['x_armor', 'ガーディアンスプリング', '🛡️', 'rare', { x_armor: 1 }, '被ダメ軽減+15%。'], ['x_follow', 'ワンダリングスプリング', '🚶', 'epic', { x_follow: 1 }, '泉が自分についてくる。'], ['x_purge', 'ピュリファイ', '✨', 'uncommon', { x_purge: 1 }, '使用時、自分の状態異常を全て治す。'], ['oc_shield', 'スプリングウォード', '🛡️', 'uncommon', { oc_shield: 1 }]],
    drain: [['x_heal', 'デヴァウア', '🩸', 'rare', { x_heal: 1 }, '回復率+30%。'], ['x_over', 'サープラスブラッド', '🛡️', 'epic', { x_over: 1 }, 'HPが満タンを超えた分を、8秒間持続するシールドにする（最大80）。'], ['oh_poison', 'ウィザー', '☠️', 'uncommon', { oh_poison: 1 }], ['oh_mark', 'ライフマーク', '🎯', 'uncommon', { oh_mark: 1 }]],
    turret: [['x_twin', 'ツインバリスタ', '🏹', 'epic', { x_twin: 1 }, '弩砲を2基設置する。'], ['x_rapid', 'ラピッドメカニズム', '⚙️', 'rare', { x_rapid: 1 }, '弩砲の連射速度+50%。'], ['oh_blast', 'バーストアロー', '💥', 'rare', { oh_blast: 1 }], ['oh_frost', 'フロストアロー', '❄️', 'uncommon', { oh_frost: 1 }], ['oh_poison', 'ポイズンアロー', '☠️', 'uncommon', { oh_poison: 1 }]],
    mines: [['x_more', 'マススキャッター', '⚙️', 'rare', { x_more: 1 }, '地雷の数+3。'], ['x_cluster', 'クラスターボム', '💣', 'epic', { x_cluster: 1 }, '地雷の爆発で3つの子爆弾が飛び散る。'], ['oh_burn', 'ナパームマイン', '🔥', 'uncommon', { oh_burn: 1 }], ['oh_stun', 'インパクトマイン', '💫', 'uncommon', { oh_stun: 1 }]],
    meteor: [['x_shower', 'メテオスウォーム', '🌠', 'epic', { x_shower: 1 }, '周囲にさらに2つの小隕石（50%）が落ちる。'], ['x_crater', 'スコーチングクレーター', '🔥', 'rare', { x_crater: 1 }, '落下地点に5秒間燃える火口を残す。'], ['oh_stun', 'コリジョンインパクト', '💫', 'uncommon', { oh_stun: 1 }], ['oh_mark', 'スターマーク', '🎯', 'uncommon', { oh_mark: 1 }]],
    spear: [['x_triple', 'トライデント', '🔱', 'epic', { x_triple: 1 }, '扇状に3本投げる（左右は70%）。'], ['oh_stun', 'インペイル', '💫', 'uncommon', { oh_stun: 1 }], ['oh_mark', 'マーキングスピア', '🎯', 'uncommon', { oh_mark: 1 }], ['oh_blast', 'バーストスピア', '💥', 'rare', { oh_blast: 1 }], ['oh_vamp', 'ヴァンパイアスピア', '🩸', 'rare', { oh_vamp: 1 }], ['x_dpierce', 'ピアシングスピア', '🔱', 'rare', { x_dpierce: 1 }, 'ジャベリンの防御無視+40%。']],
    spikes: [['x_triple', 'ソーンファン', '⛰️', 'epic', { x_triple: 1 }, '扇状に3列の棘を突き出す。'], ['oh_stun', 'ノックアップ', '💫', 'uncommon', { oh_stun: 1 }], ['oh_poison', 'ポイズンスパイク', '☠️', 'uncommon', { oh_poison: 1 }], ['oh_mark', 'ラセレーション', '🎯', 'uncommon', { oh_mark: 1 }], ['x_crumble', 'シャタードアース', '⛰️', 'rare', { x_crumble: 1 }, '当たった敵に防御ダウン20%（6秒）。']],
    berserk: [['x_fury', 'アウトレイジ', '😡', 'rare', { x_fury: 1 }, '与ダメ+30%。'], ['x_guard', 'スチールフューリー', '🛡️', 'rare', { x_guard: 1 }, '効果中、被ダメ-20%。'], ['oc_heal', 'ブラッドタイド', '💚', 'uncommon', { oc_heal: 1 }], ['x_speed', 'ランペイジ', '🏃', 'uncommon', { x_speed: 1 }, '効果中、移動速度+25%。']],
    barrier: [['x_wide', 'ランパート', '🧱', 'uncommon', { x_wide: 1 }, '壁の幅+60%・高さ+30%。'], ['x_spikes', 'スパイクウォール', '🌵', 'rare', { x_spikes: 1 }, '壁の周囲3mの敵に毎秒40ダメージ。'], ['x_heal', 'ヒーリングウォール', '💚', 'rare', { x_heal: 1 }, '壁の近くにいる間、毎秒HP6回復。'], ['oc_shield', 'シールドスタンス', '🛡️', 'uncommon', { oc_shield: 1 }]],
    decoy: [['x_twin', 'ツインイリュージョン', '🎭', 'rare', { x_twin: 1 }, '囮を2体生み出す。'], ['x_nova', 'グレートブラスト', '💥', 'rare', { x_nova: 1 }, '消滅時の爆発の範囲+60%・ダメージ+50%。'], ['x_cloak', 'スケープゴート', '👻', 'epic', { x_cloak: 1 }, '使用時、2.5秒間透明になる。'], ['oh_stun', 'ダズル', '💫', 'uncommon', { oh_stun: 1 }]],
    cloak: [['x_assassin', 'アサシンアーツ', '🗡️', 'epic', { x_assassin: 1 }, '透明中、クリティカルダメージ+100%。'], ['x_speed', 'シャドウスプリント', '🏃', 'uncommon', { x_speed: 1 }, '透明中、移動速度+30%。'], ['x_heal', 'シャドウヒール', '💚', 'rare', { x_heal: 1 }, '透明中、毎秒最大HPの4%回復。'], ['x_smoke', 'スモークスクリーン', '💨', 'uncommon', { x_smoke: 1 }, '使用時、足元に煙幕を張る。']],
    overdrive: [['x_rate', 'オーバーヒート', '🔥', 'rare', { x_rate: 1 }, '連射速度+30%。'], ['x_dmg', 'ハイプレッシャーラウンド', '🎯', 'rare', { x_dmg: 1 }, '効果中、与ダメ+20%。'], ['x_reload', 'フルリロード', '♻️', 'uncommon', { x_reload: 1 }, '使用時、全ての武器のマガジンを満タンにする。'], ['oc_haste', 'ラッシュ', '👟', 'uncommon', { oc_haste: 1 }]],
    blades: [['x_more', 'エクストラブレード', '🌀', 'rare', { x_more: 1 }, '刃の数+3。'], ['x_wide', 'グレートワールウィンド', '⭕', 'uncommon', { x_wide: 1 }, '刃の回転半径+1.5m。'], ['oh_burn', 'フレイムブレード', '🔥', 'uncommon', { oh_burn: 1 }], ['oh_frost', 'アイスブレード', '❄️', 'uncommon', { oh_frost: 1 }], ['oh_vamp', 'ライフスティールブレード', '🩸', 'rare', { oh_vamp: 1 }], ['x_rasp', 'グラインドブレード', '⚙️', 'uncommon', { x_rasp: 1 }, '当たるたび防御ダウン4%（重なって最大20%、4秒）。']],
    leap: [['x_far', 'グレートリープ', '🦘', 'uncommon', { x_far: 1 }, '跳躍距離+40%。'], ['oh_stun', 'サンダークエイク', '💫', 'uncommon', { oh_stun: 1 }], ['oc_shield', 'ランディングスタンス', '🛡️', 'uncommon', { oc_shield: 1 }], ['oh_burn', 'フレイムランディング', '🔥', 'uncommon', { oh_burn: 1 }], ['charges', 'チェインリープ', '🦵', 'rare', { charges: 1 }, 'チャージ数+1。']],
    mark: [['x_spread', 'コンテイジャスマーク', '🦠', 'epic', { x_spread: 1 }, '刻印された敵を倒すと、近くの敵2体に刻印が移る。'], ['x_multi', 'マルチマーク', '🎯', 'rare', { x_multi: 1 }, '狙った敵の近くの敵2体にも刻印する。'], ['x_heal', 'エクセキュートフィースト', '💚', 'uncommon', { x_heal: 1 }, '刻印された敵を倒すとHP+15。'], ['oc_dmg', 'ハンターズフレンジー', '⚔️', 'uncommon', { oc_dmg: 1 }]],
    sk_rift: [['x_long', 'ロングリフト', '📏', 'rare', { x_long: 1 }, '裂け目の長さ+50%。'], ['x_twin', 'ツインリフト', '✂️', 'epic', { x_twin: 1 }, '裂け目を十字に2本作る。'], ['x_linger', 'リンガリングリフト', '⏳', 'uncommon', { x_linger: 1 }, '裂け目の持続+3秒。']],
    sk_shadow: [['x_three', 'トリプルシャドウ', '👥', 'epic', { x_three: 1 }, '分身が3体になる。'], ['x_strong', 'デンスシャドウ', '🌑', 'rare', { x_strong: 1 }, '分身の攻撃が本体の75%になる。'], ['x_long', 'ロングシャドウ', '⏳', 'uncommon', { x_long: 1 }, '分身の時間+5秒。']],
    sk_scale: [['x_heal', 'スケールマーシー', '💚', 'rare', { x_heal: 1 }, '肩代わりさせたダメージの20%を回復する。'], ['x_long', 'ロングヴィジル', '⏳', 'uncommon', { x_long: 1 }, '効果時間+3秒。'], ['x_wide', 'ワイドスケール', '⭕', 'rare', { x_wide: 1 }, '肩代わりさせる範囲+6m。']],
    ult_bell: [['x_four', 'フォースベル', '🔔', 'epic', { x_four: 1 }, '鐘を4回鳴らす。'], ['x_heal', 'ピュリファイングベル', '💚', 'rare', { x_heal: 1 }, '鐘が鳴るたびにHP5%回復。']],
    ult_godfall: [['x_long', 'ロングアドベント', '⏳', 'rare', { x_long: 1 }, '効果時間+5秒。'], ['x_nova', 'アドベントライト', '✨', 'epic', { x_nova: 1 }, '発動時、周囲15mの敵に大ダメージ。']],
    toxic: [['x_virulent', 'デッドリーポイズン', '☠️', 'rare', { x_virulent: 1 }, '霧のポイズンの蓄積が2倍になる。'], ['oh_mark', 'コロージョン', '🎯', 'rare', { oh_mark: 1 }], ['oh_frost', 'パラライズポイズン', '❄️', 'uncommon', { oh_frost: 1 }], ['oh_vamp', 'ミアズマドレイン', '🩸', 'rare', { oh_vamp: 1 }]],
    ricostorm: [['x_dmg', 'リコシェブースト', '🎯', 'rare', { x_dmg: 1 }, '効果中、与ダメ+20%。'], ['x_rate', 'チェインラピッドファイア', '🔁', 'rare', { x_rate: 1 }, '効果中、連射速度+25%。'], ['oc_ammo', 'クイックロード', '♻️', 'uncommon', { oc_ammo: 1 }], ['oc_haste', 'バウンシングステップ', '👟', 'uncommon', { oc_haste: 1 }]],
    grasp: [['x_crush', 'クラッシュグリップ', '✊', 'epic', { x_crush: 1 }, '拘束が終わる時に握り潰す（150ダメージの爆発）。'], ['oh_poison', 'ロッティングハンド', '☠️', 'uncommon', { oh_poison: 1 }], ['oh_vamp', 'ソウルサッキングハンド', '🩸', 'rare', { oh_vamp: 1 }], ['oh_mark', 'カースバインド', '🎯', 'uncommon', { oh_mark: 1 }]],
    holynova: [['x_heal', 'グレーターヒール', '💚', 'rare', { x_heal: 1 }, '回復量×2。'], ['oc_shield', 'ライトシールド', '🛡️', 'uncommon', { oc_shield: 1 }], ['oh_stun', 'ブラインドフラッシュ', '💫', 'uncommon', { oh_stun: 1 }], ['x_sanct', 'ホーリーグラウンド', '☀️', 'epic', { x_sanct: 1 }, '足元に5秒間の聖なる場を残し、敵を焼き続ける。']],
    summon: [['x_more', 'アーミー', '💀', 'epic', { x_more: 1 }, 'スケルトンソルジャー+2体。'], ['x_explode', 'コープスボム', '💥', 'rare', { x_explode: 1 }, 'スケルトンソルジャーが消える時に爆発する（100ダメージ）。'], ['oh_vamp', 'ブラッドカヴェナント', '🩸', 'rare', { oh_vamp: 1 }], ['oh_burn', 'ヘルファイアコープス', '🔥', 'uncommon', { oh_burn: 1 }]],
    harvest: [['x_thresh', 'リーピング', '⚰️', 'epic', { x_thresh: 1 }, '即死させるHPの基準+15%。'], ['x_heal', 'ソウルナリッシュ', '💚', 'uncommon', { x_heal: 1 }, '1体ごとの回復量+7。'], ['x_reset', 'バンパークロップ', '🌾', 'rare', { x_reset: 1 }, '3体以上刈り取るとクールタイムが半分になる。'], ['oc_dmg', 'ソウルフレンジー', '⚔️', 'uncommon', { oc_dmg: 1 }]],
    magnet: [['x_pull', 'ストロングフィールド', '🧲', 'uncommon', { x_pull: 1 }, '引き寄せ時間+1.0秒。'], ['oh_shock', 'エレクトロマグネティック', '⚡', 'rare', { oh_shock: 1 }], ['oh_burn', 'スコーチングマグブラスト', '🔥', 'uncommon', { oh_burn: 1 }], ['x_twin', 'チェインマグブラスト', '💥', 'rare', { x_twin: 1 }, '0.6秒後にもう一度爆発する（60%）。']],
    haste: [['x_dodge', 'アジリティ', '🛡️', 'rare', { x_dodge: 1 }, '効果中、被ダメ-15%。'], ['x_reload', 'ラピッドスタンス', '♻️', 'uncommon', { x_reload: 1 }, '効果中、リロード速度+50%・連射速度+15%。'], ['x_jump', 'ソアリングステップ', '🦘', 'uncommon', { x_jump: 1 }, 'ジャンプ力+30%。'], ['oc_heal', 'セカンドウィンド', '💚', 'uncommon', { oc_heal: 1 }]],
    rewind: [['x_heal', 'リワインドヒール', '💚', 'rare', { x_heal: 1 }, '巻き戻り時に最大HPの20%を回復。'], ['x_nova', 'タイムインプロージョン', '💥', 'rare', { x_nova: 1 }, '元いた場所で爆発（半径5m・120ダメージ）。'], ['x_time', 'ロングリワインド', '⏪', 'uncommon', { x_time: 1 }, '巻き戻る時間+2秒。'], ['oc_shield', 'タイムシェル', '🛡️', 'uncommon', { oc_shield: 1 }]],
    lunge: [['x_vamp', 'フレッシュブラッド', '🩸', 'rare', { x_vamp: 1 }, '回復率+25%。'], ['x_cleave', 'スウィープ', '🗡️', 'rare', { x_cleave: 1 }, '周囲4mの敵にも60%のダメージ。'], ['oh_stun', 'ステップイン', '💫', 'uncommon', { oh_stun: 1 }], ['x_reset', 'コンボストライク', '🔁', 'epic', { x_reset: 1 }, '斬撃で倒すとクールタイムがリセットされる。']],
    warcry: [['x_rally', 'ラリー', '📯', 'rare', { x_rally: 1 }, '与ダメ+20%。'], ['x_long', 'ドレッド', '😱', 'uncommon', { x_long: 1 }, 'フィアー時間+2秒。'], ['oc_heal', 'ウォークライヒール', '💚', 'uncommon', { oc_heal: 1 }], ['oc_shield', 'ウォリアーズスピリット', '🛡️', 'uncommon', { oc_shield: 1 }]],
    arrowrain: [['oh_poison', 'ポイズンアロー', '☠️', 'uncommon', { oh_poison: 1 }], ['oh_burn', 'ファイアアロー', '🔥', 'uncommon', { oh_burn: 1 }], ['oh_frost', 'アイスアロー', '❄️', 'uncommon', { oh_frost: 1 }], ['oh_stun', 'ピンダウン', '💫', 'rare', { oh_stun: 1 }]],
    quake: [['x_after', 'アフターショック', '🌋', 'epic', { x_after: 1 }, '1秒後にもう一度揺れる（50%）。'], ['x_long', 'メガクエイク', '💫', 'rare', { x_long: 1 }, 'スタン時間+1.5秒。'], ['oh_mark', 'グラウンドクラック', '🎯', 'uncommon', { oh_mark: 1 }], ['oh_burn', 'ラヴァイラプション', '🔥', 'rare', { oh_burn: 1 }]],
    icespear: [['x_triple', 'アイストライデント', '🧊', 'epic', { x_triple: 1 }, '扇状に3本放つ（左右は70%）。'], ['x_deep', 'パーマフリーズ', '❄️', 'uncommon', { x_deep: 1 }, 'フリーズの蓄積×2。'], ['oh_blast', 'アイスシャッターブラスト', '💥', 'rare', { oh_blast: 1 }], ['oh_mark', 'フロストバーン', '🎯', 'uncommon', { oh_mark: 1 }]],
    waterbolt: [['x_triple', 'トリプルアクアショット', '💧', 'epic', { x_triple: 1 }, '扇状に3つ放つ（左右は70%）。'], ['oh_stun', 'アクアプレッシャー', '💫', 'uncommon', { oh_stun: 1 }], ['oh_mark', 'フォルスチャージ', '🎯', 'uncommon', { oh_mark: 1 }]],
    whirlpool: [['x_wide', 'グレートヴォルテックス', '🌀', 'rare', { x_wide: 1 }, '渦の範囲+30%。'], ['oh_frost', 'コールドヴォルテックス', '❄️', 'uncommon', { oh_frost: 1 }], ['oh_mark', 'ヴォルテックスアイ', '🎯', 'uncommon', { oh_mark: 1 }]],
    fireball: [['x_triple', 'トリプルファイアボール', '🌞', 'epic', { x_triple: 1 }, '扇状に3つ放つ（左右は70%）。'], ['x_napalm', 'ナパーム', '🔥', 'rare', { x_napalm: 1 }, '爆発地点に4秒間燃える炎を残す。'], ['oh_stun', 'ブラストプレッシャー', '💫', 'uncommon', { oh_stun: 1 }], ['oh_mark', 'ブランド', '🎯', 'uncommon', { oh_mark: 1 }]],
    thornarmor: [['x_harden', 'タフシェル', '🛡️', 'rare', { x_harden: 1 }, '被ダメ軽減+15%。'], ['x_reflect', 'シャープソーン', '🌵', 'rare', { x_reflect: 1 }, '反射ダメージ×2。'], ['x_heal', 'サップ', '💚', 'uncommon', { x_heal: 1 }, '効果中、毎秒HP3回復。'], ['oc_shield', 'バーク', '🛡️', 'uncommon', { oc_shield: 1 }]],
    groundpound: [['x_pile', 'アースレゾナンス', '🔨', 'rare', { x_pile: 1 }, 'パイルドライバーのクールタイム短縮+3秒。'], ['x_full', 'フルサークル', '⭕', 'uncommon', { x_full: 1 }, '亀裂を全方位に走らせる。'], ['x_stun', 'グラウンドクラック', '💫', 'uncommon', { x_stun: 1 }, 'スタン時間+1.2秒。'], ['oh_burn', 'ラヴァブレイカー', '🔥', 'uncommon', { oh_burn: 1 }]],
    anchorstorm: [['x_more', 'チェインストーム', '⛓️', 'rare', { x_more: 1 }, '鎖の本数+4。'], ['x_slam', 'プルブラスト', '💥', 'epic', { x_slam: 1 }, '引き寄せた後、自分の周囲で爆発（半径4m・100ダメージ）。'], ['oh_vamp', 'ブラッドチェイン', '🩸', 'rare', { oh_vamp: 1 }], ['oh_mark', 'シャックルマーク', '🎯', 'uncommon', { oh_mark: 1 }]],
    sk_pile: [['x_deep', 'ディープピアス', '🔩', 'rare', { x_deep: 1 }, '防御ダウン+10%。'], ['x_linger', 'リンガリングステーク', '⏳', 'uncommon', { x_linger: 1 }, '防御ダウンの時間+4秒。']],
    sk_acid: [['x_wide', 'スプレッドレイン', '⭕', 'uncommon', { x_wide: 1 }, '半径+2m。'], ['x_thick', 'ストロングアシッド', '🧪', 'rare', { x_thick: 1 }, '防御ダウン+10%。']],
    sk_rushcut: [['x_far', 'ゲイル', '💨', 'uncommon', { x_far: 1 }, '駆け抜ける距離+3m。'], ['x_wake', 'シックルウィンド', '🌪️', 'rare', { x_wake: 1 }, '0.6秒後、通った跡をもう一度斬る（40%）。'], ['oh_vamp', 'ブラッドドリンカー', '🩸', 'rare', { oh_vamp: 1 }], ['x_zan', 'アフターガード', '🧘', 'uncommon', { x_zan: 1 }, '駆け抜けた後1.5秒間、被ダメ-30%。']],
    sk_shieldrush: [['x_far', 'ランペイジ', '🐗', 'uncommon', { x_far: 1 }, '突進する距離+3m。'], ['x_slam', 'ウォールスラム', '🧱', 'rare', { x_slam: 1 }, 'ノックバックした敵が壁にぶつかると、もう一度ダメージを与えてスタン+1秒。'], ['x_guard', 'アイアンウォールスタンス', '🛡️', 'rare', { x_guard: 1 }, '正面からの被ダメ軽減+15%。突進の後2秒間も続く。'], ['oc_shield', 'アイアンリゾルブ', '🔰', 'uncommon', { oc_shield: 1 }]],
    flight: [['x_dive', 'ダイブボム', '☄️', 'epic', { x_dive: 1 }, '着地時に衝撃波（半径6m・140ダメージ）。'], ['x_sky', 'スカイシューター', '🎯', 'rare', { x_sky: 1 }, '効果中、与ダメ+25%。'], ['oc_shield', 'ウィンドウォード', '🛡️', 'uncommon', { oc_shield: 1 }], ['oc_haste', 'テイルウィンド', '👟', 'uncommon', { oc_haste: 1 }]],
    // ---- ultimates ----
    ult_bastion: [['x_fort', 'アダマント', '🏰', 'rare', { x_fort: 1 }, '被ダメ軽減+12%。'], ['x_thorns', 'カウンターフォートレス', '🌵', 'epic', { x_thorns: 1 }, '効果中に攻撃してきた敵へ、受けるはずだったダメージの200%を返す。'], ['x_regen', 'ヒーリングフォートレス', '💚', 'rare', { x_regen: 1 }, '毎秒回復+2%（最大HP比）。'], ['x_nova', 'フォートレスブレイカー', '💥', 'uncommon', { x_nova: 1 }, '発動時、周囲8mの敵をノックバックする（150ダメージ）。']],
    ult_meteor: [['x_more', 'メテオシャワー', '🌠', 'epic', { x_more: 1 }, '隕石+3個。'], ['x_crater', 'ラヴァフィールド', '🔥', 'rare', { x_crater: 1 }, '落下地点に5秒間燃える炎を残す。'], ['oh_stun', 'コリジョンインパクト', '💫', 'uncommon', { oh_stun: 1 }]],
    ult_timestop: [['x_free', 'スティルワールド', '🗡️', 'epic', { x_free: 1 }, '効果中、与ダメ+35%。'], ['x_heal', 'サイレントヒール', '💚', 'rare', { x_heal: 1 }, '効果中、毎秒最大HPの4%回復。'], ['oc_ammo', 'タイムリロード', '♻️', 'uncommon', { oc_ammo: 1 }]],
    ult_berserk: [['x_blood', 'ブラッドサースト', '🩸', 'rare', { x_blood: 1 }, 'ライフスティール+6%。'], ['x_iron', 'イモーバブル', '🛡️', 'rare', { x_iron: 1 }, '効果中、被ダメ-30%。'], ['x_rage', 'デモニックオーラ', '😡', 'epic', { x_rage: 1 }, '与ダメ+40%。']],
    ult_blackhole: [['x_tear', 'ヴォイドファング', '🌀', 'rare', { x_tear: 1 }, '吸い込んでいる間も毎秒80ダメージ。'], ['x_crush', 'シンギュラリティ', '🕳️', 'epic', { x_crush: 1 }, '大爆縮のダメージ+60%。'], ['oh_mark', 'ワープドアーマー', '🎯', 'uncommon', { oh_mark: 1 }]],
    ult_judgement: [['x_twice', 'リトライアル', '⚡', 'epic', { x_twice: 1 }, '1秒後にもう一度落雷する（60%）。'], ['x_stun', 'ヘヴンズラス', '💫', 'rare', { x_stun: 1 }, 'スタン時間+1.5秒。'], ['oh_mark', 'ジャッジメントマーク', '🎯', 'uncommon', { oh_mark: 1 }]],
    ult_phoenix: [['x_rebirth', 'リボーンフェニックス', '🐦', 'epic', { x_rebirth: 1 }, '蘇生時のHP+50%（全回復）、蘇生時の爆発ダメージ×2。'], ['x_heal', 'リジェネフレイム', '💚', 'rare', { x_heal: 1 }, '効果中、毎秒最大HPの2%回復。'], ['oc_shield', 'フレイムマント', '🛡️', 'uncommon', { oc_shield: 1 }]],
    ult_armory: [['x_dmg', 'エンハンスドウォーヘッド', '💥', 'rare', { x_dmg: 1 }, '効果中、与ダメ+25%。'], ['x_rate', 'スーパーチャージ', '🔁', 'rare', { x_rate: 1 }, '連射速度+40%。'], ['oc_haste', 'ラッシュ', '👟', 'uncommon', { oc_haste: 1 }]],
    ult_legion: [['x_more', 'グレートアーミー', '💀', 'epic', { x_more: 1 }, 'スケルトンソルジャー+3体。'], ['x_explode', 'コープスボム', '💥', 'rare', { x_explode: 1 }, 'スケルトンソルジャーが消える時に爆発する（150ダメージ）。'], ['oh_vamp', 'ブラッドカヴェナント', '🩸', 'rare', { oh_vamp: 1 }]],
    ult_tsunami: [['x_second', 'グレートタイダルウェーブ', '🌊', 'epic', { x_second: 1 }, '0.8秒後に二の波（70%）が来る。'], ['oh_frost', 'フリージングタイド', '❄️', 'uncommon', { oh_frost: 1 }], ['oh_stun', 'ドラウン', '💫', 'uncommon', { oh_stun: 1 }]],
    ult_cryo: [['x_shatter', 'シャタードグレイシャー', '💠', 'epic', { x_shatter: 1 }, '1.5秒後、凍った敵が砕けて60%のダメージ。'], ['x_armor', 'グレイシャーアーマー', '🛡️', 'rare', { x_armor: 1 }, '発動後8秒間、被ダメ-30%。'], ['oh_mark', 'フロストバーン', '🎯', 'uncommon', { oh_mark: 1 }]],
    ult_inferno: [['x_heal', 'ピュアフレイム', '💚', 'rare', { x_heal: 1 }, '効果中、毎秒最大HPの2%回復。'], ['x_end', 'グレートフレイムブラスト', '💥', 'epic', { x_end: 1 }, '終了時に大爆発（半径12m・400ダメージ）。'], ['oh_mark', 'ブランド', '🎯', 'uncommon', { oh_mark: 1 }]],
    ult_shadow: [['x_lethal', 'リーサル', '🗡️', 'epic', { x_lethal: 1 }, 'クリティカルダメージ+50%。'], ['x_vamp', 'シャドウイーター', '🩸', 'rare', { x_vamp: 1 }, '効果中、ライフスティール+5%。'], ['x_speed', 'シャドウスプリント', '🏃', 'uncommon', { x_speed: 1 }, '効果中、移動速度+30%。']],
    ult_orbital: [['x_track', 'トラッキングアルゴリズム', '🛰️', 'rare', { x_track: 1 }, '光線が照準へ素早く追従する。'], ['oh_burn', 'スコーチドアース', '🔥', 'uncommon', { oh_burn: 1 }], ['oh_mark', 'エイムマーク', '🎯', 'uncommon', { oh_mark: 1 }]],
    ult_sanctuary: [['x_heal', 'グレートサンクチュアリ', '💚', 'rare', { x_heal: 1 }, '毎秒回復+3%（最大HP比）。'], ['x_follow', 'セインツウォーク', '🚶', 'epic', { x_follow: 1 }, 'サンクチュアリが自分についてくる。'], ['oc_shield', 'ホーリーシールド', '🛡️', 'uncommon', { oc_shield: 1 }]],
    ult_bloodstorm: [['x_ls', 'ブラッドトレント', '🩸', 'rare', { x_ls: 1 }, '回復率+25%。'], ['x_over', 'ブラッドアーマー', '🛡️', 'epic', { x_over: 1 }, '溢れた回復を、8秒間持続するシールドにする（最大120）。'], ['oh_poison', 'ロットンブラッド', '☠️', 'uncommon', { oh_poison: 1 }]],
    ult_overcharge: [['x_power', 'マナトレント', '🔮', 'epic', { x_power: 1 }, '効果中、スキルダメージ+30%。'], ['oc_ammo', 'オールリロード', '♻️', 'uncommon', { oc_ammo: 1 }], ['oc_heal', 'リチャージヒール', '💚', 'uncommon', { oc_heal: 1 }]],
    ult_titan: [['x_stomp', 'グラウンドランブル', '🌋', 'epic', { x_stomp: 1 }, '効果中、1.5秒ごとに周囲8mへ衝撃（80ダメージ・短いスタン）。'], ['x_heal', 'タイタンバイタリティ', '💚', 'rare', { x_heal: 1 }, '発動時、最大HPの30%を回復。'], ['x_iron', 'ロックスキン', '🛡️', 'rare', { x_iron: 1 }, '被ダメ軽減+15%。']],
    ult_bladestorm: [['x_wide', 'グレートワールウィンド', '⭕', 'uncommon', { x_wide: 1 }, '刃の回転半径+1.5m。'], ['oh_vamp', 'ライフスティールブレード', '🩸', 'rare', { oh_vamp: 1 }], ['oh_burn', 'フレイムブレード', '🔥', 'uncommon', { oh_burn: 1 }], ['oh_frost', 'アイスブレード', '❄️', 'uncommon', { oh_frost: 1 }]],
    ult_execution: [['x_thresh', 'ジャッジメントライン', '⚖️', 'epic', { x_thresh: 1 }, '即死させるHPの基準+10%。'], ['x_dmg', 'シビアペナルティ', '💥', 'rare', { x_dmg: 1 }, '最大HP割合ダメージ+10%（ボス+3%）。'], ['x_refund', 'コンデムチェイン', '🔁', 'rare', { x_refund: 1 }, '倒した敵1体につき、アルティメットのクールタイム-3秒。']],
    ult_bandolier: [['x_more', 'フルバンダリア', '💣', 'epic', { x_more: 1 }, '投げる数+4個。'], ['x_short', 'ショートフューズ', '⏱️', 'rare', { x_short: 1 }, '導火線-0.4秒。爆発の間隔が半分になる。']],
  };
  const descOf = (sm) => Object.keys(sm).map((k) => OH[k] || '').join('');
  const list = [];
  // element names stay one kanji in text; inside a name the katakana word is used instead
  const EL_KATA = { fire: 'フレイム', water: 'アクア', ice: 'アイス', volt: 'サンダー', wind: 'ウィンド', earth: 'アース' };
  for (const s of [...G.SKILLS, ...G.ULTS]) {
    const ult = !!s.ult, p = s.p, head = `${s.icon}${s.name}：`;
    const mk = (key, name, icon, rarity, sm, desc, max) => list.push({ id: `sk_${s.id}_${key}`, name: `${name}（${s.name}）`, icon, rarity, cat: ult ? 'ult' : 'skill', desc: head + (desc || descOf(sm)), sm, skill: s.id, max: max || 1, kind: 'buff' });
    if (!NODMG.has(s.id)) mk('dmg', 'パワーブースト', '💥', 'uncommon', { dmg: 0.35 }, 'ダメージ+35%。', 3);
    // mastery: +1 level in a separate layer (shown Lv(base+mastery), numbers use the total) - the only way past Lv 15 (up to 15+3)
    mk('mastery', 'プロフィシエンシー', '📘', 'rare', {}, 'スキルレベル+1。', 3);
    list[list.length - 1].mastery = true;
    mk('cd', 'ショートキャスト', '⏳', 'uncommon', { cd: ult ? 0.12 : 0.15 }, `クールタイム-${ult ? 12 : 15}%。`, 2);
    if (p.r || p.len || p.range || p.w || ['blades', 'ult_bladestorm'].includes(s.id)) mk('area', 'レンジエクステンド', '⭕', 'uncommon', { area: 0.25 }, '範囲・射程+25%。', 2);
    if (p.dur) mk('dur', 'ロングデュレーション', '⌛', 'uncommon', { dur: 0.3 }, '効果時間+30%。', 2);
    for (const [key, name, icon, rarity, sm, desc] of UQ[s.id] || []) mk(key, name, icon, rarity, sm, desc, key === 'charges' ? 2 : 1);
    { const el = G.Elem && G.Elem.skEl(s.id); if (el) { const E = G.Elem.BY[el]; mk('elT', 'ラスティング' + (EL_KATA[el] || E.name), E.icon, 'uncommon', { x_elT: 1 }, `付ける${E.name}属性の時間+4秒。`); mk('elCd', 'リアクションチャージ', '🔄', 'rare', { x_elCd: 1 }, 'この技で属性リアクションが起きると、クールタイム-1秒（1秒に1回まで）。'); } }
  }
  for (const b of list) { G.BUFFS.push(b); G.BUFF_BY_ID[b.id] = b; }
  G.SKILL_AUGS = list;
})();
