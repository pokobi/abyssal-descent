'use strict';
// Who did it and with what: every blow you take is put down to someone (a foe, a guardian, a friend, yourself, or nobody - a place) and to
// what it was (that foe's own attack, a throwable by its name, a state, a reaction). The run's last blows (runlog.js), the screens of a fall
// and the word the others get of it (G.game.lastCause) all read it from here.
//   G.Blame.of(info, src)   -> { who, what } of a blow (combat.js damagePlayer)
//   G.Blame.mark(o, att)    puts it on what is sent off now and lands later (a shot, a zone, a blast): o.blW, o.blA. Words only: they go to
//                           the other pages as they are (coop/client.js K.plain)
//   G.Blame.now(att)        the name of what a foe or a guardian is doing at this moment
//   G.Blame.say(who, what)  the two in one line
(function () {
  const B = (G.Blame = {});

  // ---------------- the foes' own attacks (by the kind of foe, foemoves.js MV.keyOf, then by the move's id) ----------------
  const FOE = {
    hound: { lunge: '飛びかかり', runbite: '駆け抜け噛みつき' },
    imp: { throw: '火の玉', hopshot: '飛びのき撃ち' },
    skeleton: { slash: '斬撃', stepthrust: '踏み込み突き' },
    slime: { bounce: 'のしかかり', burst: '破裂' },
    bat: { swoop: '急降下', cry: '音波' },
    core: { orb: '属性弾', wave: '属性の波' },
    spider: { pounce: '飛びかかり', web: '糸' },
    beetle: { charge: '突進', bite: '噛みつき' },
    wraith: { orb: '呪弾', pass: 'すり抜け' },
    mushroom: { spore: '毒胞子', shed: '胞子の噴出' },
    gargoyle: { rockthrow: '石投げ', petrify: '石片' },
    shaman: { curse: '呪弾', orb: '呪弾', mend: '回復', rite: '儀式' },
    golem: { boulder: '岩投げ', stomp: '叩きつけ', stoneSkin: '岩の鎧' },
    brute: { slam: '叩き割り', sweep: '薙ぎ払い', rage: '激怒' },
    mantis: { dashslash: '突進斬り', crescent: '飛ぶ斬撃', whet: '鎌研ぎ' },
    mimic: { bounce: 'のしかかり', tongue: '舌', treasure: '財宝喰い' },
    worm: { burrow: '地中からの突き上げ', bite: '噛みつき', spew: '土砂吐き' },
    ff_vulture: { divebomb: '急降下', featherfan: '羽根' },
    ff_archer: { volley: '矢', lob: '曲射' },
    ff_scarecrow: { sickles: '鎌投げ', reap: '回転斬り' },
    ff_drowned: { grab: '掴みかかり', spew: '水吐き' },
    ff_rimewraith: { frostfan: '霜の弾', frostrun: '床を走る霜' },
    ff_pikeman: { lancecharge: '槍の突進', thrusts: '三段突き' },
    ff_hookwraith: { hook: '鉤', whirl: '鎖の振り回し' },
    ff_lineman: { shockgrab: '感電', ball: '電気の玉' },
    ff_smith: { flame: '炎', cask: '油の筒' },
    ff_cloudguard: { gust: '突風', stonefall: '落下' },
    ff_sinker: { quake: '足元の揺れ', hands: '追ってくる手' },
    ff_prisoner: { sweep: '鎖の足払い', ball: '鉄球', unchain: '鎖千切り' },
    ff_orebeetle: { oreroll: '転がり', oreshed: '結晶の破片', feast: '鉱石喰い' },
    ff_bonecrawler: { leap: '飛びかかり', crawl: '足元からの奇襲' },
    ff_crow: { peck: 'ついばみ', spear: '槍落とし' },
    ff_dog: { bite: '噛みつき', vault: '飛びかかり' },
    ff_ghoul: { rake: '熊手', drop: '飛び降り' },
    ff_robber: { lantern: 'ランタン', dirt: '土かけ' },
    ff_leech: { ambush: '飛びつき', slime: '粘液' },
    ff_voidray: { shadowpass: '滑空', sting: '尾の針' },
    ff_stoker: { ladle: '溶岩', cinders: '灰' },
    ff_miner: { pickstrike: 'つるはし', blast: '発破' },
    ff_turnkey: { keythrust: '鍵の突き', lock: '鎖' },
    ff_sentinel: { sunray: '光線', ring: '光の輪', gather: '夕陽集め' },
    ff_slag: { slagslam: '叩き割り', spatter: '溶鉄のしぶき', redhot: '赤熱' },
    ff_icewarden: { shardline: '氷の棘', fists: '拳の打ちつけ', blizzard: '吹雪' },
    ff_knight: { wheel: '回転斬り', shieldpush: '盾の押し込み', ram: '刃の押し込み', dropshield: '盾捨て' },
    ff_rockwarden: { rockfall: '落石', rollrock: '大岩転がし', avalanche: '山崩し' },
    ff_gravecaller: { raise: '骸骨', hands: '足元からの手', bonebomb: '骸骨の爆発' },
    ff_seraph: { smite: '光の柱', cross: '十字の光', judgment: '裁きの光' },
    ff_rover: { surge: '放電', lowbeam: '低い光線', overcharge: 'オーバーチャージの放電' },
    ff_jailer: { shove: '体当たり', cage: '檻', callprisoner: '囚人呼び' },
    ff_lost: { clutch: '掴みかかり', topple: '倒れ込み' },
    ff_wiring: { floorarc: '床を走る電気', lash: '電線の足払い' },
    ff_netman: { net: '投網', thrust: '三叉の槍', sweep: '三叉の槍の薙ぎ払い' }, ff_lion: { pounce: '跳びかかり', claw: '爪' },
    ff_treant: { wake: '枯れ木のふり', bough: '枝の薙ぎ払い', fell: '両枝の叩きつけ', limb: '枝投げ' }, ff_orbspider: { fang: '毒牙', venom: '毒液', drop: '糸からの急降下' },
    ff_drone: { burst: '連射', strafe: '機銃掃射' },
    ff_bouncer: { hammer: '鉄腕の直突き', pound: '床割り', rush: '構え突進', airslab: '舗石の投げ上げ' },
    ff_spacesuit: { tool: '工具投げ', ring: '工具の連投', gas: 'ガス噴射' },
    ff_parasite: { leap: '跳びつき', slam: '腕の叩きつけ', spines: '棘飛ばし' },
    ff_mannequin: { chop: '打ち下ろし', hug: '抱きつき' }, ff_guard: { taser: '電気銃', baton: '警棒' },
    ff_sporeman: { rake: '腕の薙ぎ払い', puff: '胞子玉', run: '菌糸の走り' }, ff_toad: { tongue: '長い舌', pounce: 'のしかかり', bite: '噛みつき' },
    ff_halfman: { reach: '伸びる腕', sweep: '腕の薙ぎ払い', slam: '両腕の叩きつけ' }, ff_block: { roll: '転がり', drop: '跳び乗り', blocks: 'ブロック飛ばし' },
  };
  { const N = (G.FoeMoves && G.FoeMoves.AIRNAME) || {}; for (const k in N) for (let i = 0; i < N[k].length; i += 2) (FOE[k] = FOE[k] || {})[N[k][i]] = N[k][i + 1]; }   // (foemoves_air.js, foe_throw.js)
  B.FOE = FOE;
  // the names of all a foe of this kind does, in its list's order, once each (the codex)
  B.moves = function (d) {
    const MV = G.FoeMoves, k = MV && MV.keyOf(d), L = k && MV.T[k]; if (!L) return [];
    return [...new Set(L.map((m) => (FOE[k] || {})[m.id] || KIND[m.id]).filter(Boolean))];
  };
  // (one of a kind with no list of its own, and what is common to all: enemies.js's attacks by their kind)
  const KIND = { lunge: '飛びかかり', pounce: '飛びかかり', slash: '斬撃', slam: '叩きつけ', bounce: 'のしかかり', swoop: '急降下', throw: '火の玉', orb: '呪弾', spore: '毒胞子', rockthrow: '石投げ',
    charge: '突進', boulder: '岩投げ', dashslash: '突進斬り', burrow: '地中からの突き上げ' };

  // ---------------- the guardians' (by the guardian, then by the attack's id or k) ----------------
  const BOSS = {
    fb_backroom: { swipe: '薙ぎ払い', slam: '叩きつけ', reach: '伸びる腕', shriek: '叫び', wires: '床の電線', tiles: '天井板', lurk: '柱の陰からの奇襲', volley: '電線の束', rush: '突進' },
    fb_battlefield: { charge: '突撃', sweep: '槍の薙ぎ', rear: '竿立ち', banner: '矢の雨', jav: '投げ槍', combo: '剣の連撃', rush: '盾の突進' },
    fb_castle: { thrust: '猪槍の突き', sweep: '足払い', jav: '投げ槍', hawk: '鷹', horn: '猟犬', charge: '突進' },
    fb_catacombs: { bite: '噛みつき', lash: '体の薙ぎ払い', spit: '毒液', dive: '地中からの奇襲', coil: '締め付け', rain: '骨の雨' },
    fb_dusk: { sweep: '鐘の薙ぎ', drop: '鐘落とし', toll: '鐘の音', throw: '鐘投げ', lash: '鎖鎌', whirl: '大回し' },
    fb_flooded: { slam: '腕の叩きつけ', sweep: '腕の薙ぎ払い', grab: '締め付け', ink: '墨', hurl: '瓦礫投げ', dive: '潜り', barrage: '腕の連打', whirl: '渦' },
    fb_foundry: { slam: '叩きつけ', swipe: '薙ぎ払い', spit: '溶鉄の弾', river: '溶鉄の流れ', wave: '溶鉄の波', throw: '鉱滓投げ', sink: '浮上', geyser: '噴き上がる溶鉄' },
    fb_snowpeak: { rake: '爪の薙ぎ払い', slam: '叩きつけ', shake: '身震い', slide: '雪崩滑り', icicle: '氷柱落とし', spines: '氷の棘', wave: '雪の壁', burrow: '雪潜り' },
    fb_frozen: { sweep: '牙の薙ぎ払い', gore: '牙の突き上げ', trunk: '鼻の叩きつけ', stomp: '踏み鳴らし', charge: '突進', breath: '吹雪の息', icicles: '氷柱落とし', pulse: '冷気の波' },
    fb_gate: { thrust: '槌の突き', sweep: '横薙ぎ', slam: '地割れ', charge: '突進', hurl: '槌投げ', wall: '盾の壁' },
    fb_grave: { sweep: '薙ぎ払い', slam: '叩きつけ', fling: '墓石投げ', whirl: '棺の振り回し', throw: '棺投げ', pits: '墓穴', summon: '亡者', burst: '青い火' },
    fb_halls: { sweep: '剣の薙ぎ払い', slam: '槌の叩きつけ', thrust: '槍の突き', volley: '弩の連射', bash: '盾の突進', grab: '掴み', stomp: '踏みつけ', scatter: '腕の乱舞', combo: '連撃', spin: '回転斬り', dive: '急降下', pincer: '挟み撃ち' },
    fb_hamlet: { reap: '大鎌', furrow: '畝', crows: '鴉', straw: '藁の束', pounce: '飛びかかり', blaze: '火走り' },
    fb_jukai: { sweep: '角の薙ぎ払い', stomp: '踏みつけ', kick: '後ろ蹴り', charge: '突進', roots: '根の列', burst: '足元の根', leap: '跳躍', shed: '枝落とし', gallop: '駆け回り' },
    fb_library: { swipe: '薙ぎ払い', slam: '大書の叩きつけ', volley: 'ページの刃', shelves: '本棚の将棋倒し', hush: '落ちてきた本', whirl: 'ページの渦', gaze: '視線', rush: '突進' },
    fb_mine: { snap: '噛みつき', charge: '突進', spikes: '結晶の棘', shards: '結晶の破片', acid: '酸', eggs: '卵', roll: '転がり', burrow: '地中からの奇襲', dive: '急降下' },
    fb_pillars: { pounce: '飛びかかり', tongue: '舌', sweep: '尾の薙ぎ', spit: '毒液', charge: '突進', perch: '飛び降り', topple: '柱倒し', rockfall: '落石', camo: '奇襲', spin: '転がり', roar: '咆哮' },
    fb_plant: { swipe: '薙ぎ払い', hook: '鉤の叩きつけ', claw: '爪', discharge: '放電', cable: '電線', stomp: '踏みつけ', leap: '飛びかかり', turbine: '排気', overload: '過負荷', dispatch: '点検機' },
    fb_sanctum: { swipe: '槍の薙ぎ', thrust: '槍の突き', gust: '羽ばたき', lances: '光の槍', scales: '天秤の裁き', descent: '急降下', radiance: '光の放射', statue: '天使像' },
    fb_shaft: { dive: '急降下', gust: '羽ばたき', rings: '超音波', rocks: '落石', crawl: '爪', chain: '急降下の三連' },
  };
  if (G.Air && G.Air.bossNames) for (const k in G.AirBoss) BOSS[k] = Object.assign(BOSS[k] || {}, G.Air.bossNames(k));   // (fboss_air.js)
  B.BOSS = BOSS;
  const BK = { beam: '光線', beams: '光線', bite: '噛みつき', chain: '鎖', charge: '突進', cleave: '薙ぎ払い', leap: '飛びかかり', leapx: '飛びかかり', ring: '衝撃波', rings: '衝撃波', slam: '叩きつけ', spin: '回転攻撃', summon: '手下',
    sweep: '薙ぎ払い', throw: '投石', web: '糸', burst: '連射', dash: '突進', fan: '扇状の弾', grapple: '急降下', lance: '槍', pillars: '光の柱', pulse: '衝撃波', rain: '弾の雨', slash: '斬撃', snipe: '狙撃', tentacle: '触手',
    blink: '斬撃', breath: '息', dive: '急降下', gale: '突風', grasp: '掴み', land: '着地', meteor: '隕石', meteors: '隕石', orbs: '光弾', pull: '引き寄せ', roar: '咆哮', storm: '落雷', tail: '尾', volley: '連射', swipe: '薙ぎ払い',
    hook: '鎖', hookslam: '叩きつけ', frenzy: '乱撃', chill: '冷気', novaClose: '爆発', lines: '地割れ', shockline: '衝撃波', iai: '居合', kunai: '苦無', shadow: '影', crescent: '飛ぶ斬撃', clones: '分身', pounce: '飛びかかり', wisps: '狐火',
    circle: '火の輪', roll: '転がり', needles: '針', top: '独楽', bolts: '落雷', balls: '雷球', zigzag: '突進', hurl: '投石', tear: '床の崩落', starring: '星の輪', rift: '裂け目', clap: '両手の叩きつけ', gravity: '重力反転',
    x_chase: '追尾弾', x_mblink: '連続斬り', x_spiral: '渦巻く弾' };

  // (what lasts on you: from one, not of one)
  const STATE = new Set(['炎上', '毒', '感電', '漏電', '爆轟']);
  const SRC = { melee: '攻撃', ranged: '射撃', explosion: '爆発', aoe: '範囲攻撃', dot: '状態異常', react: '属性反応', fall: '奈落' };

  const bossOf = (a) => (a && a._blB) || (a && a.boss === true && G.bosses && G.bosses.ownerOf && G.bosses.ownerOf(a)) || null;
  B.name = function (a) {
    const b = bossOf(a); if (b && b.def) return b.def.name;
    return (a && a.def && a.def.name) || '';
  };
  // the skill a foe uses (foeskill.js), by the skill's name
  B.skill = (id) => (G.SKILL_BY_ID[id] ? G.SKILL_BY_ID[id].name : '');
  B.now = function (a) {
    if (!a) return '';
    const b = bossOf(a);
    if (b) {
      const T = BOSS[b.def.id] || {}, k = b.act && (b.act.id || b.act.k);
      const n = k && (T[k] || T[b.act.k] || BK[k] || BK[b.act.k]);
      if (n) { b._blA = n; b._blT = G.game.time; return n; }
      return b._blA && G.game.time - b._blT < 5 ? b._blA : '';
    }
    const A = a.attackState;
    if (A && A.kind === 'fsk') return B.skill(A.id);
    const MV = G.FoeMoves, s = a._mv;
    if (!a.def) return '';
    const T = (MV && FOE[MV.keyOf(a.def)]) || FOE[a.def.base || a.def.id] || {};
    // (a copy of another page's foe says which of its moves it is in: foemoves.js fromRow)
    const mid = s && (s.mid || (a._rep && s.i && ((MV.of(a) || [])[s.i - 1] || {}).id));
    if (mid) return T[mid] || KIND[mid] || '';
    return T[(A && A.kind) || a.def.attack] || KIND[(A && A.kind) || a.def.attack] || '';
  };
  // (what is marked already keeps its mark: a shot's own blast is the shot's)
  // with(p, fn): what fn puts down is put down to p (a shot, by its mark)
  let cur = null;
  B.with = function (p, fn) { const c0 = cur; cur = p; try { return fn(); } finally { cur = c0; } };
  B.mark = function (o, att) {
    if (!o) return o;
    if (cur) { if (o.blW === undefined && cur.blW !== undefined) o.blW = cur.blW; if (o.blA === undefined && cur.blA !== undefined) o.blA = cur.blA; }
    if (o.blW === undefined && att) o.blW = B.name(att);
    if (o.blA === undefined) { const n = att ? B.now(att) : ''; if (n) o.blA = n; }
    return o;
  };
  // the one whose turn is being worked out: a zone or a blast put down in it is theirs (they are given no attacker)
  B.actor = null;

  const cut = (s) => (typeof s === 'string' ? s.slice(0, 40) : '');
  B.of = function (info, src) {
    const a = info.attacker;
    let who = cut(info.blW) || (a ? B.name(a) : ''), what = cut(info.blA) || cut(info.cause);
    if (!what && a) what = B.now(a);
    if (!what) what = SRC[src] || SRC.melee;
    return { who, what };
  };
  B.say = (who, what) => (!who ? what : !what ? who : who + (STATE.has(what) ? 'による' : 'の') + what);

  // a place that hurts with nobody behind it, or a foe's that says nothing of itself (combat.js C.zone's kinds)
  const ZONE = { fire: '炎', acid: '酸', poison: '毒の霧', shock: '感電', arrowrain: '矢の雨', gravity: '重力場', whirl: '渦', grasp: '亡者の手', ink: '墨', fbmelt: '溶鉄' };
  B.zone = (kind) => ZONE[kind];
  const BARREL = { plant: '爆発したドラム缶', mall: '破裂したヘリウムボンベ', backroom: '爆発した洗剤缶', station: '爆発したガスボンベ' };
  BARREL.fightpit = '爆発した油樽';
  BARREL.glitch = '爆発した赤いブロック';
  BARREL.neon = '爆発したガスボンベ';
  BARREL.library = '爆発したランプ油';
  BARREL.highrise = '爆発した燃料缶';
  B.barrel = (d) => (G.Run && G.game.run && BARREL[G.Run.field(G.game.area)]) || '爆発した樽';
  // yours, or a friend's: what a throwable, a launcher's round or a skill is called (runlog.js keys it)
  B.own = function (info) { const n = G.RunLog.nameOf(G.RunLog.key(info, 'explosion')); return n ? n[1] : '爆発'; };

  // ---------------- set up: whose turn it is, and which guardian a part belongs to ----------------
  const as = (a, fn) => { const p = B.actor; B.actor = a; try { return fn(); } finally { B.actor = p; } };
  B.as = as;
  const EP = G.enemies && G.enemies.Enemy && G.enemies.Enemy.prototype;
  if (EP) { const u0 = EP.update; EP.update = function (dt) { const p = B.actor; B.actor = this; try { return u0.call(this, dt); } finally { B.actor = p; } }; }
  const BS = G.bosses;
  if (BS && BS.Boss) {
    const p0 = BS.Boss.prototype.part;
    BS.Boss.prototype.part = function (o) { const p = p0.call(this, o); p._blB = this; return p; };
    const u0 = BS.update;
    BS.update = function (dt) {
      const b = BS.active, m = b && b.parts && b.parts[0];
      if (!m || b.dead) return u0.call(BS, dt);
      return as(m, () => { B.now(m); const r = u0.call(BS, dt); if (b.act) B.now(m); return r; });
    };
  }
})();
