'use strict';
// First-person player: movement (walk/sprint/crouch/slide/jump/mantle), grapple, pile driver, camera feel, stats.
(function () {
  // the grapple's cooldown: 15 s, shortened by the grapple-cooldown stat (never below 15% of that)
  G.GRAPPLE_CD = 15;
  G.FALL_FRAC = 0.3; // a fall into the void costs this share of max HP (fellInPit)
  G.TUNNEL_TOP = 4.5; // m: the feet below this in an exit's opening (6 m high) to be let into its tunnel past the map's bounds
  // m/s with the plain knife in hand (moveMul 1.00, the top of the weight tiers in data_weapons.js MOVE); anything heavier is x its own moveMul.
  // (6.2 / 9.7 / 3.3 x 1.12: the old base was the pistol, the knife then 1.12 - the knife's speed stayed the same). air: how fast the
  // keys change the way you fly (m/s²)
  G.MOVE_BASE = { walk: 6.944, sprint: 10.864, crouch: 3.696, air: 35 };
  G.SWIM_FLOAT = 0.75; G.SWIM_UP = 3.2; G.SWIM_SINK = 2.4; G.SWIM_HOP = 6.2; // deep water: the feet this far under the surface at the top (chest out); m/s up while jump is held; the fastest you sink; the hop out at the top (m/s)
  G.grappleCdOf = (st) => (st.grappleBase || G.GRAPPLE_CD) * (1 - Math.min(0.85, Math.max(-1, st.grappleCd || 0))); // (the class sets the base: 15-28 s, see classes.js)
  const U = G.U, I = G.input;
  const V = G.U.V;
  const FIRE_STAGES = new Set(['combat', 'elite', 'cursed', 'boss']); // the areas where a brazier's or a torch's flames burn (fireTouch)
  // what burning and poison take from you, every 0.5 s (combat.js C.wearStatus)
  const tickYou = (kind, v, s) => G.combat.damagePlayer(v, kind === 'burn' ? { src: 'dot', elem: null, blW: s.burnBy, cause: '炎上' } : { src: 'dot', blW: s.poisonBy, cause: '毒' });
  const HIST_KEEP = 6; // how far back the rewind's history goes (s): its longest reach, 3 s + 長い巻き戻し's 2 s, and a second over
  // How a frame's change of speed is laid out along the way: the same path at every frame rate. The feel was tuned at 144 Hz, where a
  // frame changed the speed first and then moved at the new speed for the whole 1/144 s - a path that runs half a 144 Hz frame (LEAD)
  // ahead of the one an exact sum gives. Each frame now moves along that path exactly, however long it is: a jump as high, a stop as
  // long, a slide as far at 30 Hz as at 240 Hz, and all of them as they were at 144 Hz.
  const LEAD = 1 / 288;
  // A speed heading for a target at a steady a (m/s²), d away from it at the frame's start: how far short of the target it is on average
  // over the frame (dt), along that path (the path reaches the target LEAD sooner than the speed itself)
  const shortOf = (d, a, dt) => { const d1 = Math.max(0, d - a * LEAD); return d1 >= a * dt ? d1 - a * dt / 2 : d1 * d1 / (2 * a * dt); };
  // Deep water, jump held: the pull of the water up toward G.SWIM_UP against the fall, solved over the frame, settling at SWIM_UP itself
  // at every frame rate (SWIM_K, 1/s: how fast it gets there, from the old 7·dt step at 144 Hz). The old solve settled at
  // SWIM_UP − g·(1−7/144)/7 ≈ 0.2 m/s - a sixteenth of the documented speed, 8 s and more to the surface - because the step it
  // reproduced spent nearly all of SWIM_UP cancelling the fall.
  const SWIM_K = -Math.log(1 - 7 / 144) * 144;
  // In the air: how near a wall must be to push off it (m from the body), how long after leaving it one still may (s), how long the body
  // leans off it (s), how long the keys are held off drawing it back there (s); how fast the flight turns with the view at most (rad/s: 720
  // degrees), what speed it gains by that (m/s for a rad) and up to which speed (m/s)
  const WALL_REACH = 0.22, WALL_KEEP = 0.15, WALL_LEAN = 0.5, WALL_HOLD = 0.35, AIR_TURN = 4 * Math.PI, AIR_GAIN = 3 / Math.PI, AIR_TOP = 15, _wq = [];
  const RCZ = 0.52; // the spring a shot pushes the view on (addRecoil): its damping, 1 = critical. It goes about 15% past, then settles
  // The shake's spring (see addShake), solved exactly over each frame. It was stepped once a frame, which swung it harder the shorter the
  // frame; its numbers are now those of the spring as it ran at 144 Hz (7 Hz, damped to settle in two or three swings, stepped once a
  // 1/144 s frame): s, the damping (1/s); w, the swing (rad/s); w2 = s² + w²; kick, what a kick of the old step is in this one
  const SHK = (() => {
    const h = 1 / 144, W2 = 1936, D = 26.4, a = 1 - D * h, m = Math.sqrt(a), th = Math.acos((a + 1 - W2 * h * h) / (2 * m));
    const s = -Math.log(m) / h, w = th / h;
    return { s, w, w2: s * s + w * w, kick: th * a / (m * Math.sin(th)), xs: ['x', 'y', 'z', 'p', 'r'], vs: ['vx', 'vy', 'vz', 'vp', 'vr'] };
  })();
  const BASE = {
    maxHp: 100, maxHpPct: 0, hpRegen: 0, armor: 0, moveSpeed: 0, jumpPower: 0, maxJumps: 1,
    dmg: 0, headMul: 0, critChance: 0.05, critMul: 1.5, fireRate: 0, reloadSpeed: 0, magSize: 0, spread: 0, recoil: 0, adsSpeed: 0, range: 0,
    shieldDmg: 0, explosionDmg: 0, explosionRadius: 0, grenadeDmg: 0, skillDmg: 0, cdr: 0, burnDmg: 0, poisonDmg: 0, poisonStacks: 0, dotDmg: 0, dotTime: 0, crouchRecoil: 0,
    lifesteal: 0, coinMul: 0, luck: 0, pickupRange: 4, dodge: 0, grappleRange: 42, grappleCd: 0, grappleSpeed: 0, slideBoost: 0, meleeDmg: 0, meleeCd: 0, meleeRange: 0, meleeMove: 0, meleeRecover: 0,
    bossDmg: 0, eliteDmg: 0, pierce: 0, ricochet: 0, doubleShot: 0, knock: 0, shopDiscount: 0, buffChoices: 3, buffRerolls: 0, weaponSlots: 2, ammoSave: 0, armWear: 0,
    healMul: 0, flaskTime: 0, enemyDmg: 0, enemySpeed: 0, enemyHp: 0, infAmmo: 0, lowGrav: 0, soulLantern: 0, adsDmg: 0, hipSpread: 0, extraChests: 0, chestBonus: 0,
    throwPow: 0, invis: 0, extraEnemies: 0, defense: 0, weight: 0, statusRes: 0, dotRes: 0,
    grappleBase: 0, guardHp: 0, elMastery: 0, elRes_fire: 0, elRes_water: 0, elRes_ice: 0, elRes_volt: 0, elRes_wind: 0, elRes_earth: 0, reactDmg: 0, reactMul: 0, reactAmp: 0,
    elDmg_fire: 0, elDmg_water: 0, elDmg_ice: 0, elDmg_volt: 0, elDmg_wind: 0, elDmg_earth: 0, // a hit carrying that element: added to dmg (combat.js; not the reactions)
    elIcd: 0, elAuraT: 0, elSelfT: 0, elSelfRes: 0, rxFreezeT: 0, rxBlastR: 0, rxLeak: 0, rxCrystal: 0, rxBrittle: 0, rxSwirlR: 0, rxSwirlT: 0, // (the element boons: element.js)
    skillCd: 0, skillRad: 0, skillDur: 0, skillCharges: 0, techShock: 0, techStun: 0, techShield: 0,
    ultDmg: 0, ultCd: 0, ultDur: 0, ultCharge: 0, ultHeal: 0, ultShield: 0, ultOver: 0, ultEcho: 0, ultTech: 0,
    defIgnore: 0, defIgnoreGun: 0, // the enemy's defence ignored (combat.js C.defK): every attack / the gun's only (装甲貫通)
    pileDmg: 0, pileRadius: 0, pileCd: 0, pileQuick: 0, pileFire: 0, pileShock: 0, pileFrost: 0, pileStun: 0, pileVacuum: 0, pileBounce: 0, pileShield: 0, pileHeal: 0, pileHeight: 0, pileShieldMul: 0, pileMeteor: 0, pileQuake: 0,
  };
  G.PLAYER_BASE = BASE;
  // what each stat does (the tooltip on its name in the status / inventory screens)
  G.STAT_DESC = {
    elMastery: '属性反応のダメージが増える。値が大きいほど伸びは緩やか。',
    elRes_fire: '炎属性の被ダメージを減らす（最大70%）。',
    elRes_water: '水属性の被ダメージを減らす（最大70%）。',
    elRes_ice: '氷属性の被ダメージを減らす（最大70%）。',
    elRes_volt: '雷属性の被ダメージを減らす（最大70%）。',
    elRes_wind: '風属性の被ダメージを減らす（最大70%）。',
    elRes_earth: '地属性の被ダメージを減らす（最大70%）。',
    elDmg_fire: '炎属性の与ダメージが増える。属性反応のダメージは対象外。',
    elDmg_water: '水属性の与ダメージが増える。属性反応のダメージは対象外。',
    elDmg_ice: '氷属性の与ダメージが増える。属性反応のダメージは対象外。',
    elDmg_volt: '雷属性の与ダメージが増える。属性反応のダメージは対象外。',
    elDmg_wind: '風属性の与ダメージが増える。属性反応のダメージは対象外。',
    elDmg_earth: '地属性の与ダメージが増える。属性反応のダメージは対象外。',
    maxHp: 'HPの上限。',
    armor: '被ダメージを割合で減らす（最大85%）。',
    dmg: '銃・近接・スキル・爆発の与ダメージが増える。属性反応のダメージは対象外。',
    fireRate: '銃の連射速度。近接武器の連撃間隔にも半分だけ効く。',
    reloadSpeed: 'リロード速度。',
    critChance: '会心の発生率。',
    critMul: '会心時のダメージ倍率。',
    headMul: 'ヘッドショットのダメージ倍率への上乗せ。',
    moveSpeed: '移動速度。装備が重いほど低下する。',
    healMul: '自分や味方に与える回復の量が増える。',
    hpRegen: '毎秒回復するHP。',
    flaskTime: '薬瓶を1回飲む時間の増減。',
    cdr: 'スキルのクールタイムを短縮（最大60%）。アルティメットには半分だけ効く。',
    coinMul: 'コイン獲得量が増える。',
    skillDmg: 'スキル・アルティメットの与ダメージが増える。',
    meleeDmg: '近接武器の与ダメージが増える。',
    grappleCd: 'グラップルのクールタイムを短縮（最大85%）。',
    explosionDmg: '投擲物・爆発する弾・地雷の与ダメージが増える。',
    defense: '防具の防御力。防御力100で被ダメージ-50%。',
    weight: '防具の重さ。重いほど移動速度が低下する。',
    shieldDmg: '敵のシールドへのダメージが増える。',
    defIgnore: '敵の防御力を無視する割合。防御ダウンと合わせて最大100%。100%で与ダメージ+100%。',
    defIgnoreGun: '銃の攻撃だけにかかる防御無視。防御ダウンと合わせて最大100%。100%で与ダメージ+100%。',
    maxJumps: '空中を含めて連続でジャンプできる回数。',
    grappleRange: 'グラップルが届く距離。',
    luck: 'レアリティの高いアイテムが出やすくなる。',
  };
  G.statTip = (k) => { const n = G.STAT_NAMES[k], d = G.STAT_DESC[k]; return n && d ? `data-tip="${('<b>' + n[0] + ' ' + n[1] + '</b><br>' + d + (k === 'elMastery' && G.Elem && G.Elem.masteryTip ? G.Elem.masteryTip() : '')).replace(/"/g, '&quot;')}"` : ''; };
  G.STAT_NAMES = {
    elMastery: ['🔮', '属性熟練', 'n'], elRes_fire: ['🔥', '炎耐性', 'p'], elRes_water: ['💧', '水耐性', 'p'], elRes_ice: ['❄️', '氷耐性', 'p'], elRes_volt: ['⚡', '雷耐性', 'p'], elRes_wind: ['🌪️', '風耐性', 'p'], elRes_earth: ['🪨', '地耐性', 'p'],
    elDmg_fire: ['🔥', '炎属性ダメージ', 'p'], elDmg_water: ['💧', '水属性ダメージ', 'p'], elDmg_ice: ['❄️', '氷属性ダメージ', 'p'], elDmg_volt: ['⚡', '雷属性ダメージ', 'p'], elDmg_wind: ['🌪️', '風属性ダメージ', 'p'], elDmg_earth: ['🪨', '地属性ダメージ', 'p'],
    maxHp: ['❤️', '最大HP', 'n'], armor: ['🛡️', '被ダメージ軽減', 'p'], dmg: ['💪', '与ダメージ', 'p'], fireRate: ['🔁', '連射', 'p'], reloadSpeed: ['♻️', 'リロード', 'p'],
    critChance: ['💢', '会心率', 'p'], critMul: ['💥', '会心ダメージ', 'cd'], headMul: ['🎯', 'ヘッドショット倍率', 'p'], moveSpeed: ['👟', '移動', 'p'], healMul: ['💚', '回復力', 'p'], hpRegen: ['💚', '再生/秒', 'n'], flaskTime: ['🧪', '薬瓶を飲む時間', 'p'],
    cdr: ['⏳', 'スキルクールタイム短縮', 'p'], coinMul: ['🪙', 'コイン獲得', 'p'], skillDmg: ['🔮', 'スキル', 'p'],
    explosionDmg: ['💣', '爆発', 'p'], meleeDmg: ['⚔️', '近接ダメージ', 'p'], grappleCd: ['🪝', 'グラップルクールタイム短縮', 'p'], defense: ['🛡️', '防御力', 'n'], weight: ['⚖️', '重さ', 'n'], shieldDmg: ['🔨', '対シールド', 'p'], defIgnore: ['⛏️', '防御無視', 'p'], defIgnoreGun: ['🎯', '防御無視（銃）', 'p'], maxJumps: ['🪽', 'ジャンプ回数', 'n'], grappleRange: ['⚓', 'グラップル射程', 'n'], luck: ['🍀', '幸運', 'p'],
  };

  // ---- what the grapple's hook is in ----
  const HOOK_RAY = { bars: true, filter: (c) => !c.hookThrough };
  // the thing it follows: a mesh that moves while its collider stays put or is gone for a while (c.follow(): a sliding door; a device's
  // root, G.Gim: a pillar falling), else the collider itself (moved in place: a moving plate, a lift; c.alive false: broken, opened)
  function hookAnchor(c, p) {
    if (!c) return null;
    const o = (c.follow && c.follow()) || (c.gim && c.gim.root) || null;
    if (o && o.parent) { o.updateMatrixWorld(true); return { c, o, local: o.worldToLocal(p.clone()) }; }
    return { c, off: new THREE.Vector3(p.x - c.x0, p.y - c.y0, p.z - c.z0) };
  }
  // puts the hook's point where its thing is now; false once the thing is gone
  function followAnchor(a, out) {
    if (a.o) { if (!a.o.parent) return false; a.o.updateMatrixWorld(true); out.copy(a.local).applyMatrix4(a.o.matrixWorld); return true; }
    const c = a.c; if (c.alive === false) return false;
    out.set(c.x0 + a.off.x, c.y0 + a.off.y, c.z0 + a.off.z);
    return true;
  }
  class Player {
    constructor() {
      this.pos = V(); this.vel = V();
      this.yaw = 0; this.pitch = 0; this.roll = 0;
      this.hw = 0.35; this.standH = 1.8; this.crouchH = 1.15; this.height = 1.8; this.size = 1; this.grow = null;
      this.eyeH = 1.62; this.eyeOff = 0; this.landDip = 0;
      this.grounded = true; this.coyote = 0; this.jumpBuf = 0; this.jumps = 0;
      this.crouching = false; this.crouchToggle = false; this.sprinting = false; this.sprintToggle = false;
      this.sliding = false; this.slideT = 0; this.slideEndT = -10;
      this.mantle = null; this.airDashUsed = false;
      this.fov = 75; this.shake = 0; this.bobPhase = 0; this.bobAmt = 0; this.stepDist = 0; this.footL = false;
      this.rc = null; this.hurtKick = 0;
      this.speedH = 0;
      this.grapple = { state: 'none', t: 0, point: V(), hook: V(), endT: -10, enemy: null, normal: V(0, 1, 0) };
      this.grappleCd = 0;
      this.pileState = null; this.pileT = 0;
      this.st = {};
      this.temps = new Map();
      this.buffs = new Map();
      this.buffState = {};
      this.stats = Object.assign({}, BASE);
      this.history = []; this.hpLog = [];
      this.lastSafe = V();
      this.dead = false;
    }
    // ---- the grid inventory is the truth; these are count views over it (see inventory.js) ----
    get inv() { return G.Inv.counts(this, false); }
    set inv(v) { if (!this.bag) G.Inv.setupPlayer(this); G.Inv.clearItems(this, false); for (const id in v || {}) if (G.ITEM_BY_ID[id] && v[id] > 0) G.Inv.stow(this, G.Inv.make('item', id, v[id])); G.Inv.changed(this.bag); }
    get grenades() { return G.Inv.counts(this, true); }
    set grenades(v) { if (!this.bag) G.Inv.setupPlayer(this); G.Inv.clearItems(this, true); for (const id in v || {}) if (G.ITEM_BY_ID[id] && v[id] > 0) G.Inv.stow(this, G.Inv.make('item', id, v[id])); G.Inv.changed(this.bag); }
    get attStash() { return G.Inv.stashView(this); }
    set attStash(v) { if (!this.bag) G.Inv.setupPlayer(this); this.bag.items = this.bag.items.filter((o) => o.type !== 'att'); for (const id of v || []) if (G.ATT_BY_ID[id]) G.Inv.put(this.bag, G.Inv.make('att', id, 1)); G.Inv.changed(this.bag); }
    resetRun() {
      G.Inv.setupPlayer(this);
      this.buffs = new Map(); this.buffState = {}; this.temps = new Map();
      this.permMaxHp = 0; this.devMods = {};
      this.recalc();
      this.hp = this.stats.maxHp; this.os = 0; this.tShields = []; this.pileTome = 0;
      this.weapons = [G.weapons.make('starter')];
      this.wIdx = 0;
      this.wOrder = [];
      this.melee = G.weapons.makeMelee(G.DEFAULT_MELEE);
      this.cls = this.cls || (G.Classes ? G.Classes.last() : 'soldier');
      this.attStash = []; // detached attachments (kept when moving parts around or swapping a weapon out)
      this.meleeMode = false;
      this.revives = G.Run ? G.Run.startRevives() : 3;
      // Q = ultimate, X / Z / V and the fourth skill's key = skills (the class's own kit is put in by G.Classes.kit below)
      this.skills = [G.abilities.makeSlot(G.DEFAULT_ULT || 'ult_bastion'), null, null, null, null];
      if (G.Classes) { G.Classes.kit(this); this.recalc(); this.hp = this.stats.maxHp; } // the class's gun, melee weapon, skill and ultimate (classes.js)
      this.fitSkills(true);
      this.grenades = { g_frag: 2 };
      this.grenadeSel = 'g_frag';
      this.inv = {};
      this.isel = { c1: null };
      this.flask = G.Flask ? G.Flask.max() : 3; // the flask full: its three draughts (js/flask.js)
      this.kits = G.Medkit ? G.Medkit.start() : 0; this.healSel = 'flask'; // the kits the 功績 gives, the flask chosen for its key (js/flask.js)
      this.dead = false;
      this.phoenixUsed = false;
      this.st = {};
      this.lastShotT = -10; this.lastHurtT = -10;
      this.dynFireRate = 0;
      this.wardT = 0; this.bladesT = 0; this.invisT = 0;
      // (the rest of what is timed or once an area on you, as a revive clears it too - game.js GM.revive; miserArea: 命の値段's area)
      this.smokeT = 0; this.healZoneT = 0; this.dragT = 0; this.pullT = 0; this.gravFreeAt = 0; this.pileLandT = 0; this.invulnT = 0; this.healGauge = null; this.miserArea = undefined;
      this.glideT = 0; this.joltT = 0; this.liftLock = false; this.liftVy = null; this.duelLock = false; // (a glide, a grab's current, a guardian's gravity or duel left from a run given up under them)
      this.pileCd = 0; this.pileFree = false; this._pileBounced = false;
      // the moments of the game's clock kept from the last run: the clock starts again at 0 with a run (game.js startRun, continueRun), and
      // a moment left from far into the last one would hold back what waits on it (the drain's pool, 不死身 / 踏みとどまり, 秘伝's offer) or
      // keep on what it ends (滑り撃ち, グラップルの一撃, 盾打ち, 抜刀術, a guardian's fall stopping the foes' shots). A moment later than now can
      // only be the last run's (a revive restarts the area at a later time and keeps them); what lasts "until" a moment ends with the life
      { const now = G.game ? G.game.time : 0, W = G.weapons;
        if (this._lsT > now) this._lsB = this._lsX = this._lsT = undefined;
        if (this.lastGuardT > now) this.lastGuardT = undefined;
        if (this.slideEndT > now) this.slideEndT = -10;
        if (this.grapple && this.grapple.endT > now) this.grapple.endT = -10;
        if (this._envBare > now) this._envBare = 0;
        if (W) { for (const k of ['guardEndT', 'meleeDrawT', '_adsSndT', 'glNoneT']) if (W[k] > now) W[k] = undefined; W.fastHeavyUntil = 0; }
        if (G.combat) G.combat.muteHostileUntil = 0;
        if (G.Elem) G.Elem._cdT = 0;
        if (G.Classes) G.Classes._dueT = 0;
        if (G.abilities) G.abilities.guard = null; }
      if (G.Meta) G.Meta.kit(this); // the starting kit as the class's 功績 branch makes it (meta.js), after the bag and pockets are filled
    }
    get weapon() { return this.handGun || (this.weapons ? this.weapons[this.wIdx] : null); }   // (handGun: the left one, while it has its turn - js/dual.js)
    // Skill slots besides the ultimate: 4 (Q = the ultimate, then four skills).
    // P.skills is [ultimate, skill, ...]: everything reads its length as the number of slots, which never falls below 1 + maxSkills()
    // (fitSkills pads it: a kit that lays out fewer, a run saved when there were three). It shrinks only when asked (a new run).
    maxSkills() { return 4; }
    fitSkills(trim) {
      const n = 1 + this.maxSkills(), s = this.skills || (this.skills = [null]);
      while (s.length < n) s.push(null);
      if (trim) s.length = Math.max(n, 1);
      return s;
    }
    // the first empty skill slot (1..), or undefined when every slot is taken
    freeSkill() { for (let i = 1; i < this.skills.length; i++) if (!this.skills[i]) return i; return undefined; }
    has(id) { return this.buffs.has(id); }
    addBuff(id) {
      const n = (this.buffs.get(id) || 0) + 1;
      this.buffs.set(id, n);
      const was = this.stats ? this.stats.maxHp : 0;
      this.recalc();
      const b = G.BUFF_BY_ID[id];
      if (b && b.mods && (b.mods.maxHp > 0 || b.mods.maxHpPct > 0)) this.hp += Math.max(0, this.stats.maxHp - was);
      if (b && b.mods && b.mods.maxHpPct) this.hp = Math.min(this.hp, this.stats.maxHp);
      if (b && b.mastery) { const s = this.skills.find((x) => x && x.id === b.skill); if (s) s.maxCd = G.abilities.cdOf(s); } // 習熟 counts as a separate level layer (G.abilities.totalLv)
      G.save.mark('buffs', id);
      if (G.Engineer) G.Engineer.taken(id);
      if (G.ui) G.ui._itemsDirty = true;
    }
    // your stats with this armour on (equip: each part's piece). calm: without what only lasts a while (autowear.js asks so)
    statsWith(equip, calm) {
      const s = Object.assign({}, BASE);
      const apply = (mods, n) => { for (const k in mods) { if (typeof mods[k] === 'number') s[k] = (s[k] || 0) + mods[k] * n; } };
      for (const [id, n] of this.buffs) { const b = G.BUFF_BY_ID[id]; if (b && b.mods) apply(b.mods, n); }
      if (!calm) for (const [, t] of this.temps) apply(t.mods, 1);
      // (healing over time from items and skills rides on temps; 'noRegen' (血の契約) takes away only the lasting regen, never these)
      let tempRegen = 0; if (!calm) for (const [, t] of this.temps) tempRegen += (t.mods && t.mods.hpRegen) || 0;
      if (G.Classes) apply(G.Classes.mods(this), 1);
      if (G.Meta && G.Meta.mods && this === G.player) { const mm = G.Meta.mods(); if (mm) apply(mm, 1); } // 功績の台: 頑健 / 練達 (meta.js)
      if (this.devMods) apply(this.devMods, 1);
      G.Inv.applyArmor(this, s, equip);
      // 最大HP = (基礎HP + every flat +N × 基礎HP/100) × (1 + the percentages): the class's base health (classes.js CL.baseHp) in place of BASE's
      const hb = G.Classes ? G.Classes.baseHp(this) : BASE.maxHp;
      s.maxHp = Math.max(10, Math.round((hb + (s.maxHp - BASE.maxHp + (this.permMaxHp || 0)) * hb / 100) * Math.max(0.2, 1 + s.maxHpPct)));
      s.cdr = Math.min(0.6, s.cdr);
      s.critChance = Math.max(0, Math.min(1, s.critChance));
      s.hpRegen = Math.max(0, s.noRegen > 0 ? tempRegen : s.hpRegen);
      s.healMul = Math.max(-0.75, s.healMul);   // (stacked heal cuts never take healing away whole)
      return s;
    }
    recalc() {
      this._skm = null;
      const s = this.statsWith(this.equip);
      this.stats = s;
      if (this.hp > s.maxHp) this.hp = s.maxHp;
      if (G.weapons) G.weapons.dirty = true;
    }
    // the HP you had at game time t0, by the history (the oldest kept when it does not go back that far); null with nothing kept
    hpAt(t0) { const L = this.hpLog; if (!L || !L.length) return null; let h = L[0]; for (const e of L) { if (e.t <= t0) h = e; else break; } return h.hp; }
    eyePos() { return (this._fpEye || G.camera.position).clone(); } // (the eye: where the view would be in first person, also while it is out behind you)
    chestPos() { return V(this.pos.x, this.pos.y + this.height * 0.65, this.pos.z); }
    forward() { return V(-Math.sin(this.yaw) * Math.cos(this.pitch), Math.sin(this.pitch), -Math.cos(this.yaw) * Math.cos(this.pitch)); }
    // The way a gun fires: through the middle of the screen as it is drawn - the aim with what the shake, a blow taken and the walk put on
    // the view this frame (postMove). By the aim alone the rounds went where the crosshair was not while any of them moved it. With the
    // camera out behind you, the aim
    look() {
      if (G.avatar && G.avatar.tpK > 0.01) return this.forward();
      const p = this.pitch + (this._lkP || 0), y = this.yaw + (this._lkY || 0);
      return V(-Math.sin(y) * Math.cos(p), Math.sin(p), -Math.cos(y) * Math.cos(p));
    }
    // The view shaken. a: how hard (about 0..1). from (optional): where the blow came from, a point in the world - the view is thrown
    // away from it. Two things make the shake: a kick on a spring (the head thrown, swinging back and settling in two or three swings)
    // and a rumble laid over it (smooth, never the same twice, the low part of it stronger the harder the blow). Both scale with the
    // setting (設定 → 画面揺れ).
    addShake(a, from) {
      const k = a * G.save.data.settings.shake; if (!(k > 0)) return;
      this.shake = Math.min(1.2, this.shake + k);
      const sp = this.shSp || (this.shSp = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, p: 0, r: 0, vp: 0, vr: 0, t: Math.random() * 100 });
      // (in the view's own frame: x right, y up, z back. No source given: a jolt up through the ground, down and back)
      let dx = (Math.random() - 0.5) * 0.9, dy = -0.3 - Math.random() * 0.4, dz = 0.25 + Math.random() * 0.4;
      if (from && from.isVector3) {
        let wx = this.pos.x - from.x, wy = this.pos.y + this.eyeH - from.y, wz = this.pos.z - from.z; const l = Math.hypot(wx, wy, wz);
        if (l > 0.05) { wx /= l; wy /= l; wz /= l; const c = Math.cos(this.yaw), sn = Math.sin(this.yaw); dx = wx * c - wz * sn + (Math.random() - 0.5) * 0.25; dy = wy * 0.6 - 0.15; dz = wx * sn + wz * c; }
      }
      const m = Math.min(1, k) * SHK.kick;
      sp.vx += dx * m * 2.6; sp.vy += dy * m * 2.2; sp.vz += dz * m * 2.6;
      sp.vp += (dz * 0.8 - dy * 0.5 + (Math.random() - 0.5) * 0.4) * m * 1.9; sp.vr += (dx * 1.4 + (Math.random() - 0.5) * 0.5) * m * 1.9;
    }
    // A shot's kick on the view (radians: p up, y sideways; see W.recoilShot). It is kept apart from the aim itself, in two parts:
    //   the climb: the view is pushed to where the shot throws it on a spring (o.w, 1/s; RCZ of critical): up over some hundredths of a
    //     second, a little past it, and settling - each round of a string felt as a push. (Both ends were tried on 2026-12-27: there in
    //     a frame or two the view skipped; one even pull all through the string felt of no recoil at all.) Held while the firing goes on
    //   the return: the firing over (o.delay s after the last shot) all of the climb comes back, eased in and out at o.k (critically
    //     damped), so the view ends where it was aimed. What the shooter pulled down by hand meanwhile does not (updateLook)
    addRecoil(p, y, o) {
      o = o || {};
      const rc = this.rc || (this.rc = { pp: 0, py: 0, up: 0, uy: 0, w: 30, x: 0, y: 0, vx: 0, vy: 0, k: 9, delay: 0.08 });
      rc.pp += p; rc.py += y; rc.w = o.w || 30; rc.k = o.k || 9; rc.delay = o.delay || 0.08;
      rc.x += p; rc.y += y; rc.vx = 0; rc.vy = 0;
    }
    resetRecoil() { this.rc = null; }
    // the view's recoil, each frame (postMove): the climb still to be laid on, then (the firing over) what comes back
    updateRecoil(dt) {
      const rc = this.rc; if (!rc) return;
      if (rc.pp || rc.py || rc.up || rc.uy) {
        // (pp, py: what is still to go; up, uy: how fast it goes. Solved exactly over the frame: the same path at every frame rate)
        const w = rc.w, z = RCZ * w, d = w * Math.sqrt(1 - RCZ * RCZ), q = Math.exp(-z * dt), cs = q * Math.cos(d * dt), sn = q * Math.sin(d * dt) / d, a0 = rc.pp, b0 = rc.py;
        rc.pp = a0 * cs + (z * a0 - rc.up) * sn; rc.up = rc.up * cs + (w * w * a0 - z * rc.up) * sn;
        rc.py = b0 * cs + (z * b0 - rc.uy) * sn; rc.uy = rc.uy * cs + (w * w * b0 - z * rc.uy) * sn;
        if (Math.abs(rc.pp) + Math.abs(rc.py) + (Math.abs(rc.up) + Math.abs(rc.uy)) / w < 2e-6) rc.pp = rc.py = rc.up = rc.uy = 0;
        this.pitch += a0 - rc.pp; this.yaw += b0 - rc.py;
      }
      // (the return comes back only for the part of the frame past the delay - LEAD: as at 144 Hz - not for the whole of the frame it starts in)
      const since = G.game.time - this.lastShotT - rc.delay + LEAD;
      if (since > 0 && (Math.abs(rc.x) > 1e-6 || Math.abs(rc.y) > 1e-6)) {
        const w = rc.k, T = Math.min(dt, since, 0.05), n = Math.max(1, Math.ceil(w * T / 0.12)), h = T / n;
        for (let i = 0; i < n; i++) {
          rc.vx += (-w * w * rc.x - 2 * w * rc.vx) * h; let dx = rc.vx * h; if (rc.x + dx < 0) dx = -rc.x; rc.x += dx; this.pitch += dx;
          if (rc.y) { rc.vy += (-w * w * rc.y - 2 * w * rc.vy) * h; let dy = rc.vy * h; if (Math.sign(rc.y + dy) !== Math.sign(rc.y)) dy = -rc.y; rc.y += dy; this.yaw += dy; }
        }
      }
      // (looking straight up already: what the view could not climb is not owed back)
      if (this.pitch > 1.55) { rc.x = Math.max(0, rc.x - (this.pitch - 1.55)); this.pitch = 1.55; }
      if (!rc.pp && !rc.py && rc.x <= 1e-6 && Math.abs(rc.y) <= 1e-6) this.rc = null;
    }
    // ---- inventory: items are grouped by category slot (4 heal / 5 guard / 6 boost / 7 tool) ----
    itemCount(id) { return this.bag ? G.Inv.countAll(this, 'item', id) : 0; }
    // the items sitting in a consumable pocket (key 4 / key 5 / G)
    slotItems(slot) { const c = this.spec && this.spec[slot]; const ids = []; if (c) for (const o of c.items) if (o.type === 'item' && !ids.includes(o.id)) ids.push(o.id); return ids; }
    // the pocket's cells in order, left to right: the item id in each cell or null (the selection wheel mirrors it: cell 1 up, 2 right, 3 down, 4 left)
    slotCells(slot) { const c = this.spec && this.spec[slot]; const cells = []; if (!c) return cells; for (let i = 0; i < c.cols; i++) cells.push(null); for (const o of c.items) if (o.type === 'item' && o.x >= 0 && o.x < c.cols) cells[o.x] = o.id; return cells; }
    selItem(slot) { let id = this.isel[slot]; const l = this.slotItems(slot); if (!id || !l.includes(id)) { id = l[0] || null; this.isel[slot] = id; } return id; }
    // when a pocket (G / 4 / 5) has room again, consumables / throwables waiting in the bag move in by themselves; the selected grenade follows what you still own
    refillPockets() {
      const IV = G.Inv; if (!this.bag || !this.spec) return;
      for (const it of this.bag.items.slice()) {
        if (it.type !== 'item') continue;
        const k = IV.specOf(it); if (!k) continue;
        const list = [this.spec[k]];
        for (const c of list) for (const o of c.items) if (it.n > 0 && o.type === it.type && o.id === it.id && o.n < IV.maxStack(o)) { const t = Math.min(IV.maxStack(o) - o.n, it.n); o.n += t; it.n -= t; IV.changed(c); IV.changed(this.bag); }
        if (it.n <= 0) { IV.remove(this.bag, it); continue; }
        IV.remove(this.bag, it);
        if (!list.some((c) => IV.put(c, it) === 0)) IV.put(this.bag, it);
      }
      // (a kind that never runs out - the grenadier's frag, classes.js - stays chosen with none of it in the pockets)
      if (this.grenades && !this.grenades[this.grenadeSel] && !(G.abilities && G.abilities.grenInf && G.abilities.grenInf(this.grenadeSel))) { const o = Object.keys(this.grenades).find((x) => this.grenades[x] > 0); if (o) { this.grenadeSel = o; if (G.GrenHold && G.GrenHold.refresh) G.GrenHold.refresh(); } }
    }
    takeItem(id) { if (!this.itemCount(id)) return false; return G.Inv.takeAll(this, 'item', id, 1); }
    addItem(id, n) {
      const it = G.ITEM_BY_ID[id]; if (!it) return false;
      n = n || 1;
      G.save.mark('items', id);
      G.Inv.give(this, 'item', id, n);
      if (it.cat === 'grenade') { if (!this.itemCount(this.grenadeSel) && !(G.abilities && G.abilities.grenInf && G.abilities.grenInf(this.grenadeSel))) this.grenadeSel = id; }
      const pocket = it.cat === 'grenade' || it.passive ? null : G.ITEM_SLOTS.find((S) => this.slotItems(S.id).includes(id));
      if (pocket && !this.slotItems(pocket.id).includes(this.isel[pocket.id])) this.isel[pocket.id] = id;
      if (G.game.state === 'playing' || G.game.state === 'modal') {
        G.ui.itemCard(it, it.cat === 'grenade' ? `[${G.K('grenade')} で構え→${document.documentElement.classList.contains('m') ? '射撃' : 'クリック'}で投擲・長押しで選択]` : it.passive ? '[常時発動]' : it.kit ? `[${G.Inv.kitHint(it)}]` : pocket ? `[${G.K('item' + (G.ITEM_SLOTS.indexOf(pocket) + 1))} で使用・長押しで選択]` : it.slot === 'heal' ? `[${G.K('flask')} の長押しで選択]` : '[インベントリから使用・消耗品枠が満杯]');
      }
      G.ui.refreshItems && G.ui.refreshItems();
      return true;
    }
    canAddItem(id) {
      const it = G.ITEM_BY_ID[id];
      return !!this.bag && G.Inv.pcs(this).some((c) => G.Inv.canPut(c, 'item', id, 1));
    }

    spawnAt(w) {
      const s = w.spawn;
      this.pos.set(s.x, s.y + 0.001, s.z);
      this.grow = null; this.crouching = false; this.setSize(1);
      w.depenetrate(this.pos, this.hw, this.standH);
      // snap to the real floor under the spawn point (never start mid-air)
      const g = w.groundAt(this.pos, this.hw, 3);
      if (g > -Infinity) this.pos.y = g;
      this.vel.set(0, 0, 0);
      this.yaw = s.yaw; this.pitch = 0;
      this.grounded = true; this.coyote = 0.1; this.jumps = 0;
      this.crouching = false; this.sliding = false; this.height = this.standH; this.eyeH = 1.62; this._slideRun = false; this._sjRun = false;
      this.mantle = null; this.pileState = null;
      this.grapple.state = 'none'; this.grappleCd = 0;
      this.lastSafe.copy(this.pos);
      this.history = []; this.hpLog = []; this._histCut = true;
      this.st = {};
      this.eyeOff = 0; this.landDip = 0; this.rc = null;
      if (this.slideLoop) { this.slideLoop.stop(); this.slideLoop = null; }
    }

    // ------------------------------------------------------------
    update(dt) {
      this._rfT = (this._rfT || 0) - dt; if (this._rfT <= 0) { this._rfT = 0.5; if (!(G.InvUI && G.InvUI.isOpen())) this.refillPockets(); }
      const w = G.world, S = G.save.data.settings, st = this.stats;
      const t = G.game.time;
      // the pile driver's label follows its state, whatever ended it (the slam, a fall into the pit, a respawn, being carried off by a guardian ...)
      G.ui.pileIndicator(!!this.pileState && !this.dead);
      if (this.dead && this.size !== 1) { this.grow = null; this.setSize(1); }
      if (this.dead) { this._histCut = true; if (this.rewinding && G.Rewind) G.Rewind.finish(true, true); return this.updateDeadCam(dt); }
      // frozen solid (凍結, element.js): only the look. A fresh press of jump cracks the ice; every other input of this frame is held
      // back (input.js I.hold: the weapons, the skills, the items, the bag read nothing pressed), jump too, once its press is taken here
      if (this.elFrozen > 0) { const tap = I.hit('jump'); I.hold(); if (tap && G.Elem) G.Elem.tapFrozen(); }
      // (巻き戻し's way back under way: only the look - rewind.js)
      if (this.rewinding) I.hold();
      this.updateLook(dt);
      // timers
      this.coyote -= dt; this.jumpBuf -= dt; this.grappleCd = Math.max(0, this.grappleCd - dt);
      this.invulnT = Math.max(0, (this.invulnT || 0) - dt);
      this.wardT = Math.max(0, this.wardT - dt); this.bladesT = Math.max(0, this.bladesT - dt);
      this.healZoneT = Math.max(0, (this.healZoneT || 0) - dt); this.smokeT = Math.max(0, (this.smokeT || 0) - dt);
      for (const [id, tm] of this.temps) { if (tm.hold && tm.hold === G.game.stage) continue; tm.t -= dt; if (tm.t <= 0) { this.temps.delete(id); this.recalc(); } }
      // regen & player statuses
      if (st.hpRegen > 0 && this.hp < st.maxHp) this.hp = Math.min(st.maxHp, this.hp + st.hpRegen * Math.max(0, 1 + (st.healMul || 0)) * dt);
      this.updateStatuses(dt);
      // history for rewind (巻き戻し, abilities.js): where you stood every 0.1 s, and the HP each time it changed (a blow between two
      // samples is not missed). Kept HIST_KEEP s back, with one entry older than that. A life ended (up again after a fall) or a clock set
      // back (a new run) starts it anew, as a new area does (spawnAt)
      { const H = this.history, L = this.hpLog || (this.hpLog = []);
        if (this._histCut || (H.length && H[H.length - 1].t > t) || (L.length && L[L.length - 1].t > t)) { this._histCut = false; H.length = 0; L.length = 0; if (G.Rewind) G.Rewind.clear(this); }
        this._histT = (this._histT || 0) - dt;
        if (this._histT <= 0 || !H.length) { this._histT = 0.1; H.push({ p: this.pos.clone(), hp: this.hp, t }); }
        if (!L.length || L[L.length - 1].hp !== this.hp) L.push({ t, hp: this.hp });
        while (H.length > 1 && H[1].t <= t - HIST_KEEP) H.shift();
        while (L.length > 1 && L[1].t <= t - HIST_KEEP) L.shift();
        if (G.Rewind) G.Rewind.record(this, t); } // (the magazines, the shield, the statuses: rewind.js)
      // 巻き戻し's way back: the body carried along it in place of its own movement (rewind.js)
      if (this.rewinding) { if (G.Rewind) G.Rewind.step(this, dt); else this.rewinding = null; this.postMove(dt, 0, true); return; }

      // (a module may hold the body in place while something is held at a spot - P.holdsStill, a function: the move keys push nothing then,
      // the view still turns)
      const still = !!(this.holdsStill && this.holdsStill());
      const fwdIn = still ? 0 : (I.down('forward') ? 1 : 0) - (I.down('back') ? 1 : 0);
      const rightIn = still ? 0 : (I.down('right') ? 1 : 0) - (I.down('left') ? 1 : 0);
      const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw);
      const rx = Math.cos(this.yaw), rz = -Math.sin(this.yaw);
      let wx = fx * fwdIn + rx * rightIn, wz = fz * fwdIn + rz * rightIn;
      const wl = Math.hypot(wx, wz); if (wl > 0) { wx /= wl; wz /= wl; }
      if (G.Bike && G.Bike.on() && G.Bike.drive(this, dt, wx, wz, wl)) return; // (on the motorcycle: its own way of moving, js/bike.js)

      // ---- crouch / sprint input ----
      const crouchHit = I.hit('crouch');
      let wantCrouch;
      if (S.crouchToggle) { if (crouchHit) this.crouchToggle = !this.crouchToggle; wantCrouch = this.crouchToggle; }
      else wantCrouch = I.down('crouch');
      // (祈り, priest.js: once it has begun you stay down with the key let go; what ends the prayer lets you up, and so does the key again)
      if (!this.praying) this._prayUp = false;
      else if (!S.crouchToggle) { if (crouchHit) this._prayUp = true; if (!this._prayUp && !(wl > 0)) wantCrouch = true; }
      if (G.Para && G.Para.bombing()) wantCrouch = this.crouchToggle = false; // (爆撃: crouch takes it down through the air)
      if (S.autoSprint) this.sprintToggle = !I.down('sprint'); // run by default, hold Shift to walk
      else if (S.sprintTap === false) this.sprintToggle = I.down('sprint'); // the toggle turned off in the settings: run only while Shift is held
      else {
        // a tap of Shift starts a run that goes on by itself until it breaks (you stop, aim, shoot, reload, crouch); Shift again ends it early
        const shDown = I.down('sprint');
        if (!shDown) this._spCancel = false;
        if (I.hit('sprint') && this.sprinting) { this.sprintToggle = false; this._spCancel = true; }
        else if (shDown && !this._spCancel) this.sprintToggle = true;
      }
      const ads = G.weapons.adsT > 0.3;
      const canSprintAfterShot = (!!G.Dual && G.Dual.runFire()) || t - this.lastShotT > (G.weapons.curStats && G.weapons.curStats.sprintFire ? 0.05 : 0.22);
      if (this._sjRun && this.grounded) this._sjRun = false; // a slide-jump keeps the run through the air (even with crouch still held); landing ends that
      // (an item in use, abilities.js slowUse: no run. A slide still starts out of the run held, and puts the item down - startSlide)
      const useSlow = !!(G.abilities && G.abilities.slowUse && G.abilities.slowUse());
      const runHeld = this.sprintToggle && fwdIn > 0 && !ads && (!this.crouching || this._sjRun) && canSprintAfterShot && !(this.st.shock > 0) && !(G.weapons.guarding && G.weapons.guarding());
      const wantRun = runHeld && !G.weapons.reloadBlocksSprint();
      // (スライドリロード: the run a reload holds up is held on to, and a slide comes out of it: the slide ends the reload)
      const loadRun = runHeld && !wantRun && this.has('m_slidereload');
      // (a skill held to gather it, skillcast.js: no run, and no slide out of the run held - but with すり足)
      const castSlow = !!(G.SkillCast && G.SkillCast.slows());
      this.sprinting = wantRun && !useSlow && !castSlow;
      if (!this.sprinting && !useSlow && !castSlow && !loadRun && !S.autoSprint && !I.down('sprint') && this.sprintToggle && !this.sliding && !this._sjRun) this.sprintToggle = false; // the run broke: it does not resume by itself

      // pile driver trigger: crouch in air
      this.pileCd = Math.max(0, (this.pileCd || 0) - dt);
      this.pileLandT = Math.max(0, (this.pileLandT || 0) - dt);
      this.dragT = Math.max(0, (this.dragT || 0) - dt); // reeled in by a chain / hook: no control of your own
      if (this.pullT > 0) { this.pullT -= dt; this.vel.x = this.pullDir.x * this.pullSpd; this.vel.z = this.pullDir.z * this.pullSpd; } // the gravity pull of an ordinary foe (depth.js): a fixed, short glide
      if (this.grounded && this.pileFree && !this.pileState && this._pileBounced && this.vel.y <= 0) { this.pileFree = false; this._pileBounced = false; }
      if (crouchHit && !this.grounded && !(G.Para && G.Para.bombing()) && !this.pileState && !this.mantle && this.liftVy == null && !this.handsBlocked() && !(G.Arrival && G.Arrival.noFight())) { // (no pile driver in the lift chamber: arrival.js)
        const below = w.groundAt(this.pos, this.hw, 60);
        if (this.pos.y - below > 1.3 || below === -Infinity) {
          // (the press is the drive's: with crouch as a toggle it left you crouched after landing)
          if (this.pileReady() && !this.duelLock) { this.startPile(); if (S.crouchToggle) wantCrouch = this.crouchToggle = false; }
          else { G.ui.toastSmall(`🔨 パイルドライバー クールタイム ${this.pileCd.toFixed(1)}秒`); G.sfx.ui('deny'); }
        }
      }

      // ---- slide ----
      // (only out of a run: crouch pressed while sprinting slides, however slow the run still is; crouch at any other time is a crouch,
      // however fast a blast, a slope, a skill or the ice has you going)
      if (this.grounded && crouchHit && (this.sprinting || ((wantRun || loadRun) && (useSlow || (castSlow && G.SkillCast.light()))) || (loadRun && !castSlow)) && !this.sliding && !this.handsBlocked() && !(this.elFrozen > 0)) this.startSlide(wx, wz);
      if (this.sliding) {
        this.slideT += dt;
        if (!wantCrouch && !S.crouchToggle && this.slideT > 0.25) this.endSlide();
        else if (this.speedH < (this.slideEndV || 4.5) || this.slideT > 1.25 || !this.grounded && this.slideT > 0.3) this.endSlide();
      }
      this.updateSize(dt, wx, wz);
      // ---- crouch state (head room check) ----
      const wantLow = wantCrouch || this.sliding;
      if (wantLow && !this.crouching) { this.crouching = true; }
      else if (!wantLow && this.crouching && this.headRoom()) this.crouching = false;
      if (this.crouching && S.crouchToggle && !S.autoSprint && this.sprintToggle && !this.sliding) { this.crouchToggle = false; if (this.headRoom()) this.crouching = false; }
      this.height = this.crouching ? this.crouchH : this.standH;
      this.eyeH = U.damp(this.eyeH, (this.crouching ? 1.02 : 1.62) * this.size, 14, dt);

      // ---- jump input ----
      if (I.hit('jump')) { this.jumpBuf = 0.14; this._jbUsed = false; }

      // ---- mantle ----
      if (G.world.updraft && G.world.updraft.player(this, dt, wx, wz)) { this.postMove(dt, 0, true); return; } // (the wind under the ground that hangs in the whirlwind: field_twister.js)
      if (this.mantle) { this.updateMantle(dt); this.postMove(dt, 0, true); return; }
      if (!this.pileState && (this.jumpBuf > -0.2 || this.swimming) && I.down('jump') && fwdIn > 0 && this.grapple.state !== 'attached') { if (this.tryMantle(fx, fz)) { this.postMove(dt, 0, true); return; } } // (swimming: held jump climbs out onto a wall's top)

      // ---- pile driver states ----
      if (this.pileState === 'charge') {
        this.pileT -= dt;
        const fwdSpd = 3.4 / Math.max(0.12, this.pileTMax || 0.32); // ~3.4m forward during the wind-up
        this.vel.x = U.damp(this.vel.x, this.pileDir.x * fwdSpd, 18, dt); this.vel.z = U.damp(this.vel.z, this.pileDir.z * fwdSpd, 18, dt); this.vel.y = 1.2;
        if (Math.random() < 0.8) { const a = Math.random() * 6.28; G.fx.add.spawn(this.pos.x + Math.cos(a) * 1.2, this.pos.y + 0.2, this.pos.z + Math.sin(a) * 1.2, -Math.cos(a) * 2, 0.5, -Math.sin(a) * 2, 0.4, 0.15, 0.02, 1.2, 0.8, 0.4, 0.9, 0, 1); }
        if (this.pileT <= 0) { this.pileState = 'fall'; this.vel.set(this.pileDir.x * 3, -46, this.pileDir.z * 3); G.sfx.whoosh(0.5, 1.0); }
      }
      if (this._knockSnap) { const k = this._knockSnap, kk = this._knockK || 0; this._knockSnap = null; if (Math.hypot(this.vel.x, this.vel.z) > Math.hypot(k.x, k.z) + 0.5) { this.vel.x = k.x + (this.vel.x - k.x) * kk; this.vel.z = k.z + (this.vel.z - k.z) * kk; } const ky = Math.max(k.y, 0); if (this.vel.y > ky + 0.5) this.vel.y = ky + (this.vel.y - ky) * kk; } // 根を張る (重装兵): the knock taken cut to kk of itself
      // ---- speed target ----
      const spd = this.walkSpeed();
      let targetSpeed = spd;
      if (this.sprinting) targetSpeed = G.MOVE_BASE.sprint * (1 + st.moveSpeed + this.clsMove()) * this.moveMul();
      if (this.crouching && !this.sliding && !this._sjRun) targetSpeed = G.MOVE_BASE.crouch * (1 + st.moveSpeed * 0.5) * this.moveMul();
      if (G.abilities.slowUse && G.abilities.slowUse()) targetSpeed *= G.abilities.USE_MOVE;   // (an item in use: abilities.js)
      else if (G.SkillCast && G.SkillCast.slows()) targetSpeed *= G.SkillCast.move();
      // (羽根の銃床 on the gun in your hands: aiming does not slow you)
      // (レッドドット and the like: less)
      if (G.weapons.adsT > 0.5) { const ws = !this.meleeMode && G.weapons.curStats; if (!(ws && ws.galeFire)) targetSpeed *= Math.min(1, 0.62 * (1 + (ws && ws.adsMove || 0))); }
      if (this.st.slow > 0) targetSpeed *= G.combat.slowK(this.st);
      if (this.st.shellSlow > 0) targetSpeed *= 0.6; // 足止め: in a shell's blast of 支援砲撃 a moment ago (combat.js C.selfSlow)
      if (this.elFrozen > 0) targetSpeed = 0; // 凍結 on you (element.js)
      if (this.inWater) targetSpeed *= 0.9;
      targetSpeed *= this.fieldSpeed || 1;
      if (G.world.windWalk && wl > 0) targetSpeed *= G.world.windWalk(wx, wz); // (the wind of a mountain top: field_snowpeak.js)

      const g = 22 * (st.lowGrav > 0 ? 0.55 : 1) * G.gravK();
      // What this frame's steady pushes (the legs, the fall, a slide's drag, the rope) change the speed by is laid along the way (see LEAD):
      // the frame moves at the end speed less corr (physics). A speed set outright (a launch, a ladder, the water's hold) has none of it
      const corr = this._corr || (this._corr = V()); corr.set(0, 0, 0);
      const lf = dt > 0 ? 0.5 - LEAD / dt : 0; this._lf = lf;
      const vx0 = this.vel.x, vy0 = this.vel.y, vz0 = this.vel.z;
      // horizontal
      const hv = V(this.vel.x, 0, this.vel.z);
      if (this.grapple.state === 'attached') {
        this.updateGrapplePull(dt, wx, wz);
        corr.set((this.vel.x - vx0) * lf, (this.vel.y - vy0) * lf, (this.vel.z - vz0) * lf);
      } else if (this.pileState === 'fall' || this.dragT > 0) {
        // locked (pile fall / dragged by a chain)
      // (a jump off the ground in this very frame: the feet are not set down for it, so a jump pressed as you land keeps the speed you came with)
      } else if (this.grounded && !this.sliding && !(this.jumpBuf > 0 && !this._jbUsed && !this.pileState && this.liftVy == null)) {
        const tx = wx * targetSpeed, tz = wz * targetSpeed;
        const accel = (wl > 0 ? 70 : 45) * (this.fieldSlip || 1);
        const dx = tx - this.vel.x, dz = tz - this.vel.z;
        const dl = Math.hypot(dx, dz);
        const step = Math.min(dl, accel * dt);
        if (dl > 0) {
          const ux = dx / dl, uz = dz / dl, sh = shortOf(dl, accel, dt);
          this.vel.x += ux * step; this.vel.z += uz * step;
          corr.x = this.vel.x - (tx - ux * sh); corr.z = this.vel.z - (tz - uz * sh);
        }
      } else if (this.sliding) {
        const fr = 2.4 / (this.fieldSlide || 1);
        const sp = hv.length();
        const ns = Math.max(0, sp - fr * dt * (1 + sp * 0.06));
        if (sp > 0) { this.vel.x *= ns / sp; this.vel.z *= ns / sp; }
        // small steering
        this.vel.x += wx * 4 * dt; this.vel.z += wz * 4 * dt;
        corr.x = (this.vel.x - vx0) * lf; corr.z = (this.vel.z - vz0) * lf;
      } else {
        // air control: accelerate toward wish but don't exceed max(current, target)
        const ac = G.MOVE_BASE.air;
        const cur = hv.length();
        // タップストレイフ: forward pressed in mid-air, each press of it, swings the speed you have round to where you steer, a quarter turn
        // at most (a turn set outright: no part of the frame's steady push)
        let ax0 = vx0, az0 = vz0;
        if (fwdIn > 0 && cur > 1 && I.hit('forward')) { this.airTurn(U.clamp(this.airOff(wx, wz), -Math.PI / 2, Math.PI / 2)); ax0 = this.vel.x; az0 = this.vel.z; }
        this.vel.x += wx * ac * dt; this.vel.z += wz * ac * dt;
        // (just off a wall: the keys draw you back to it only little by little, or the push would come to nothing with forward held)
        const wu = this.wj ? (G.game.time - this.wj.t) / WALL_HOLD : 1;
        if (wu >= 0 && wu < 1) { const q = this.wj.n, to = -(wx * q.x + wz * q.z) * ac * dt * (1 - wu); if (to > 0) { this.vel.x += q.x * to; this.vel.z += q.z * to; } }
        const nl = Math.hypot(this.vel.x, this.vel.z);
        const cap = Math.max(cur, targetSpeed);
        if (nl > cap) { this.vel.x *= cap / nl; this.vel.z *= cap / nl; }
        if (wl === 0 && !this.has('m_bunny')) { this.vel.x *= Math.exp(-0.6 * dt); this.vel.z *= Math.exp(-0.6 * dt); }
        // エアストレイフ: steering to a side while the view turns to that same side, the flight turns with the view, up to AIR_TURN a second,
        // and gains speed by it: AIR_GAIN for each rad turned (1.5 m/s for a quarter turn), up to AIR_TOP, less where something holds your
        // run down; none is lost. Not while the keys brake (steered against the way you fly)
        const tn = -rightIn * (this._turn || 0);
        if (tn > 0 && fwdIn >= 0 && cur > 1 && ax0 * wx + az0 * wz > -0.5 * cur) {
          const tq = Math.min(tn, AIR_TURN * dt), done = Math.max(0, rightIn * this.airOff(ax0, az0));
          if (done < tq) this.airTurn(-rightIn * (tq - done));
          const l = Math.hypot(this.vel.x, this.vel.z), v0 = Math.max(l, cur), v1 = Math.max(v0, Math.min(AIR_TOP * this.runDrag(), v0 + AIR_GAIN * tq)); if (l > 0 && l < v1) { this.vel.x *= v1 / l; this.vel.z *= v1 / l; }
        }
        corr.x = (this.vel.x - ax0) * lf; corr.z = (this.vel.z - az0) * lf;
        if (G.world.windAir) G.world.windAir(this, corr, dt, wl > 0);
      }
      // vertical (_gN: the fall laid on this frame; _ay: the speed up it changes by, a second, for the landing's own speed in physics)
      this._gN = 0; this._ay = 0;
      if (this.liftVy != null) { this.vel.y = this.liftVy; corr.y = 0; } // held by the last guardian's gravity reversal (bosses6.js)
      else if (this.pileState !== 'charge') {
        const gN = this.grapple.state === 'attached' ? g * 0.6 : g;
        this.vel.y -= gN * dt; corr.y -= gN * dt * lf; this._gN = gN; this._ay = -gN;
      }
      // the wall beside you in the air, and for WALL_KEEP s after it is out of reach (壁ジャンプ; one until you land)
      if (this.grounded) { this._wallT = 0; this.wallJumped = false; }
      else {
        const n = this.wallJumped || this.swimming || this.grapple.state === 'attached' || (G.Strata.ladders.length && G.Strata.atLadder(this)) ? null : this.wallBeside();
        if (n) { this._wallN = n; this._wallT = WALL_KEEP; } else this._wallT = Math.max(0, (this._wallT || 0) - dt);
        // how hard you came at it (m/s, straight into it: the speed the last frame went into its move with, before the wall stopped it, less
        // what the legs push in a frame); it wears off as you stay at the wall
        const b = this._vIn; this._wallIn = this._wallT > 0 ? Math.max(n && b ? -(b.x * n.x + b.z * n.z) - G.MOVE_BASE.air * dt : 0, (this._wallIn || 0) - 18 * dt, 0) : 0;
      }
      // jump
      if (this.jumpBuf > 0 && !this._jbUsed && !this.pileState && !(this.dragT > 0) && this.liftVy == null) {
        if (this.grounded || this.coyote > 0) {
          this.launchY(7.6 * (1 + st.jumpPower) * (this.fieldJump || 1), dt);
          if (this.sliding) { const run = this._slideRun; this.endSlide(); if (run) this._sjRun = true; const hs = Math.hypot(this.vel.x, this.vel.z); if (hs > 0) { const k = Math.min(1.08, 15 / hs); this.vel.x *= k; this.vel.z *= k; } }
          this.grounded = false; this.coyote = 0; this.jumpBuf = 0; this.jumps = 1;
          G.sfx.jump(); G.buffs.emit('onJump', { air: false });
          if (this.crouching && !wantCrouch && this.headRoom()) this.crouching = false; // (under a low roof it stays down: stood up into the roof, the next step threw the body out at the roof's edge)
        // (off the wall first: it costs none of the jumps in the air. Not where the floor is about to be there anyway - the press is kept for
        // it, as ever - nor where the press held will climb the ledge ahead)
        } else if (this._wallT > 0 && !this.wallJumped && !this.swimming && this.grapple.state !== 'attached' && !this.floorSoon() && !(fwdIn > 0 && I.down('jump') && this.ledgeSoon(fx, fz))) {
          this.wallJump(dt);
        // (in the air the jump off the ground counts as spent, taken or not: walking off a ledge - or thrown, or let go of the rope - left
        // it unused, and it could be made in mid-air with no 二段ジャンプ. Only what maxJumps adds past the first is a jump in the air)
        } else if (Math.max(1, this.jumps) < st.maxJumps && this.grapple.state !== 'attached') {
          this.jumps = Math.max(1, this.jumps) + 1;
          this.launchY(7.2 * (1 + st.jumpPower), dt);
          if (wl > 0) { const hs = Math.max(Math.hypot(this.vel.x, this.vel.z), targetSpeed * 0.8); this.vel.x = wx * hs; this.vel.z = wz * hs; }
          this.jumpBuf = 0;
          G.sfx.whoosh(0.25, 0.5, true);
          for (let i = 0; i < 12; i++) { const a = i / 12 * 6.28; G.fx.norm.spawn(this.pos.x + Math.cos(a) * 0.4, this.pos.y, this.pos.z + Math.sin(a) * 0.4, Math.cos(a) * 2, 0, Math.sin(a) * 2, 0.4, 0.2, 0.5, 0.8, 0.8, 0.85, 0.3, 0, 2); }
          G.buffs.emit('onJump', { air: true });
        }
      }
      if (this.grapple.state === 'attached' && I.hit('jump')) { const vs = this.vel.y + this._gN * dt; this.detachGrapple(true); this.launchY(Math.max(vs, 0) + 6.5, dt); this._jbUsed = true; } // (the press is spent, but for a ledge to climb: it was a second jump in the air on the very next frame)
      this.swim(dt);
      if (G.Strata.ladders.length && this.grapple.state !== 'attached' && !this.pileState && G.Strata.ladder(this, fwdIn > 0 || I.down('jump'), dt)) { corr.set(0, 0, 0); this._ay = 0; }
      if (G.Para) G.Para.move(this, dt, wx, wz, wl); // (the jet pack: js/para.js)
      // speed cap safety
      const vmax = 60, vl = this.vel.length(); if (vl > vmax) { this.vel.multiplyScalar(vmax / vl); corr.multiplyScalar(vmax / vl); }

      (this._vIn || (this._vIn = V())).copy(this.vel);
      this.physics(dt);
      this.updateGrapple(dt);
      this.postMove(dt, wl, false);
    }
    // A launch up (a jump, the hop out of deep water, the leap off the rope): v taken at the frame's start, with this frame's fall laid on
    // it as on any other frame (see LEAD), so that it rises as high as it did at 144 Hz at every frame rate
    launchY(v, dt) { const g = this._gN || 0; this.vel.y = v + 2 * g * LEAD - g * dt; if (this._corr) this._corr.y = -g * dt * (this._lf || 0); this._ay = -g; }
    // ---- in the air: the flight's own way turned, and the wall ----
    // how far (rad, level; + to the left) the way (x, z) lies from the way you fly, and the flight turned by a, as fast as it was
    airOff(x, z) { const v = this.vel; return Math.atan2(x * v.z - z * v.x, x * v.x + z * v.z); }
    airTurn(a) { const v = this.vel, c = Math.cos(a), s = Math.sin(a), x = v.x; v.x = x * c + v.z * s; v.z = v.z * c - x * s; }
    // The wall within WALL_REACH of the body, the way it pushes off as a level unit vector with what it is made of (s), or null. A wall is
    // anything solid beside the shins, as high as a ledge at the least; not what bounds the map (nothing stands there to push off: the
    // bounds are no colliders, the walls of the sky over a rim are ghosts), nor a veil, nor the slope of a terrain
    wallBeside() {
      const w = G.world, p = this.pos, hw = this.hw, R = hw + WALL_REACH, far = [9, 9, 9, 9]; let s = null, best = 9;
      _wq.length = 0; w.query(p.x - R, p.y + 0.3, p.z - R, p.x + R, p.y + 0.9, p.z + R, _wq);
      for (const c of _wq) {
        if (c.ghost || c.veil || c.arrVeil || c.enemyOnly || c.y0 > p.y + 0.6 || (c.tg ? w.tTop(c, p.x, p.z) < p.y + 1.1 : c.y1 < p.y + 0.45)) continue;
        const dx = c.x0 > p.x ? c.x0 - p.x : c.x1 < p.x ? c.x1 - p.x : 0, dz = c.z0 > p.z ? c.z0 - p.z : c.z1 < p.z ? c.z1 - p.z : 0, ax = Math.abs(dx), az = Math.abs(dz);
        if ((ax >= hw - 0.02) === (az >= hw - 0.02)) continue; // (off a corner of it, or inside of it)
        const g = Math.max(ax, az), i = ax > az ? (dx > 0 ? 0 : 1) : dz > 0 ? 2 : 3;
        far[i] = Math.min(far[i], g); if (g < best) { best = g; s = c.surf || 'stone'; }
      }
      const way = (a, b) => (a === 9 && b === 9 ? 0 : a < b ? -1 : 1), nx = way(far[0], far[1]), nz = way(far[2], far[3]), l = Math.hypot(nx, nz); // (between two: off the nearer)
      return l ? { x: nx / l, z: nz / l, s } : null;
    }
    // falling, and on the floor before a jump just pressed runs out
    floorSoon() { const t = this.jumpBuf, v = -this.vel.y; return v > 0 && G.world.groundAt(this.pos, this.hw, v * t + 11 * G.gravK() * t * t) > -Infinity; }
    // the top of what is ahead is within a climb's reach, or will be before this rise is over (tryMantle)
    ledgeSoon(fx, fz) {
      const w = G.world, p = this.pos, s = this.size, hw = this.hw, x = p.x + fx * 0.55 * s, z = p.z + fz * 0.55 * s, v = Math.max(0, this.vel.y), up = 1.7 + v * v / (44 * G.gravK()) + (v ? 0.1 : 0); // (0.1: this frame's fall is already off v)
      const a = w.query(x - 0.2, p.y + 0.45, z - 0.2, x + 0.2, p.y + up + 0.05, z + 0.2); if (!a.length) return false;
      let top = -Infinity; for (const c of a) top = Math.max(top, c.y1);
      const tx = p.x + fx * 0.75 * s, tz = p.z + fz * 0.75 * s;
      return top - p.y <= up && w.boxFree(tx - hw, top + 0.02, tz - hw, tx + hw, top + this.crouchH, tz + hw);
    }
    // 壁ジャンプ: a boot planted on the wall and pushed off, up and away from it; what speed you had along it is kept (15 m/s in all at most).
    // How far off it throws you goes by how hard you came at it (_wallIn): a step away from a standstill (1.8 m/s), out of a run into it
    // 4.2 m/s, and a little higher
    wallJump(dt) {
      const n = this._wallN, v = this.vel, st = this.stats, hard = Math.min(1, (this._wallIn || 0) / 10), off = v.x * n.x + v.z * n.z, out = Math.max(1.8 + 2.4 * hard, off);
      v.x += n.x * (out - off); v.z += n.z * (out - off);
      const h = Math.hypot(v.x, v.z); if (h > 15) { v.x *= 15 / h; v.z *= 15 / h; }
      if (this._corr) this._corr.x = this._corr.z = 0; // (a speed set outright: see LEAD)
      if (this.sliding) this.endSlide();
      this.launchY((7 + 0.6 * hard) * (1 + st.jumpPower), dt);
      this.wallJumped = true; this._wallT = 0; this.jumpBuf = 0; this.coyote = 0; this.jumps = Math.max(1, this.jumps);
      // the body: leaning off the wall with the push (the view here, the gun in weapons.js W.animate, the others' view of the legs in body.js)
      const c = Math.cos(this.yaw), s = Math.sin(this.yaw);
      this.wj = { t: G.game.time, r: n.x * c - n.z * s, f: -n.x * s - n.z * c, n, k: 0.55 + 0.45 * hard };
      this.landDip = Math.min(this.landDip, -0.07);
      G.sfx.wallJump(n.s);
      G.fx.dust(V(this.pos.x - n.x * this.hw, this.pos.y + 0.4, this.pos.z - n.z * this.hw), V(n.x * 0.7, 0.2, n.z * 0.7), n.s === 'wood' ? 0x7a6448 : n.s === 'ice' ? 0xc8dce4 : 0x8a8070, 7);
      G.buffs.emit('onJump', { air: true, wall: true });
    }
    // how far into that push the body is: up fast, eased out over WALL_LEAN s (0: none), less for a light one
    wallLean() { const u = this.wj ? (G.game.time - this.wj.t) / WALL_LEAN : 1; return u < 0 || u >= 1 ? 0 : this.wj.k * (u < 0.2 ? u / 0.2 : (1 - (u - 0.2) / 0.8) ** 2); }
    walkSpeed() { return G.MOVE_BASE.walk * (1 +this.stats.moveSpeed + this.clsMove()) * this.moveMul(); }
    // what is holding your run down right now (the same factors as the speed target above: slowed, frozen, wading, mud / thorns / deep
    // ground), as one share of it; your gear and class are not in it. A slide out of the run is held down with it (see startSlide)
    runDrag() {
      let k = 1;
      if (this.st.slow > 0) k *= G.combat.slowK(this.st);
      if (this.st.shellSlow > 0) k *= 0.6;
      if (this.elFrozen > 0) k = 0;
      if (this.inWater) k *= 0.9;
      return k * (this.fieldSpeed || 1);
    }
    clsMove() { return (G.Classes ? G.Classes.moveAdd() : 0) + (G.ArmorSet ? G.ArmorSet.moveAdd() : 0); } // 連斬 (剣士), four of 布
    // what is in hand (data_weapons.js MOVE tiers, knife = 1). Nothing at all in hand (no stats yet): empty hands, as the fists, 1
    moveMul() { const mm = G.weapons.meleeMoveMul(); if (mm) return mm; const cs = G.weapons.curStats; return cs ? (G.Dual ? G.Dual.moveMul(cs.moveMul) : cs.moveMul) : 1; }

    physics(dt) {
      const w = G.world;
      const wasGrounded = this.grounded;
      const preVy = this.vel.y;
      const n = Math.max(1, Math.ceil(dt / (1 / 120)));
      const sdt = dt / n;
      let landed = false, stepped = 0, hitWall = false;
      // the frame moves at its mean speed along the way (update: the end speed less corr); what a wall, the floor or a ceiling stops of
      // that stops the speed itself too
      const c = this._corr, vm = this._vm || (this._vm = V());
      vm.set(this.vel.x - (c ? c.x : 0), this.vel.y - (c ? c.y : 0), this.vel.z - (c ? c.z : 0));
      if (c) c.set(0, 0, 0);
      const mx = vm.x, my = vm.y, mz = vm.z, y0 = this.pos.y;
      for (let i = 0; i < n; i++) {
        const r = w.moveBox(this.pos, vm, sdt, this.hw, this.height, { canStep: this.grounded || this.coyote > 0 || this.sliding, stepH: 0.5 });
        if (r.landed) landed = true;
        if (r.stepped) stepped += r.stepped;
        if (r.hitWall) hitWall = true;
        if (r.landed && this.vel.y <= 0) this.grounded = true;
      }
      if (mx !== 0 && vm.x === 0) this.vel.x = 0;
      if (my !== 0 && vm.y === 0) this.vel.y = 0;
      if (mz !== 0 && vm.z === 0) this.vel.z = 0;
      // ground probe
      const gnd = w.groundAt(this.pos, this.hw, 0.08);
      const onGround = gnd > -Infinity && this.pos.y - gnd < 0.06 && this.vel.y <= 0.01;
      if (onGround) { this.pos.y = w.gTerr ? gnd : Math.max(this.pos.y, gnd); this.grounded = true; if (this.vel.y < 0) this.vel.y = 0; } // (on a terrain's slope the feet stay right on it: no hovering a few cm over the way down, then dropping)
      else if (wasGrounded && this.vel.y <= 0 && !this.pileState) {
        // snap down stairs / small drops
        const g2 = w.groundAt(this.pos, this.hw, 0.6);
        if (g2 > -Infinity && this.pos.y - g2 < 0.58) { this.pos.y = g2; this.grounded = true; this.vel.y = 0; }
        else { this.grounded = false; this.coyote = 0.12; }
      } else this.grounded = false;
      // A landing: the speed the feet met the floor at. Not the speed at the frame's end, which a longer frame overshoots (or, when the
      // feet are set down on a floor still a few cm under them, falls short of): the fall from the frame's start down to the floor, along
      // the frame's path (see LEAD), whatever the frame's length. The landing's dip, shake, sound and boons. tau: when in the frame the
      // feet came within the probe's 6 cm of it (the moment a landing is taken: postMove eases the dip and the shake from then on)
      let vImp = preVy, tau = dt;
      const ay = this._ay || 0;
      if (this.grounded && !wasGrounded && ay < 0) {
        const fy = onGround ? Math.min(this.pos.y, gnd) : this.pos.y, s0 = my - ay * dt / 2;
        const fallTo = (y) => -Math.sqrt(Math.max(0, s0 * s0 - 2 * ay * (y0 - y)));
        vImp = Math.min(0, fallTo(fy) - ay * LEAD);
        tau = y0 > fy + 0.06 ? U.clamp((fallTo(fy + 0.06) - s0) / ay, 0, dt) : 0;
      }
      if (G.Strata.ropes.length) G.Strata.support(this, dt, vImp);
      if (stepped > 0) { this.eyeOff -= Math.min(0.5, stepped); }
      // landing
      if (this.grounded && !wasGrounded) {
        const fall = -vImp;
        this._landAge = Math.max(0, dt - tau + LEAD); // (LEAD: as at 144 Hz)
        this.jumps = 0; this.airDashUsed = false;
        if (this.pileState === 'fall') this.pileImpact();
        else if (fall > 3) {
          const k = Math.min(1, (fall - 3) / 14);
          this.landDip = -0.08 - k * 0.32;
          G.sfx.land(k, this.surfaceBelow());
          if (this.inWater && G.Water) G.Water.splash(this.pos, 0.5 + k * 0.9, { silent: true });
          if (fall > 9) { this.addShake(k * 0.35); G.fx.dust(this.pos.clone().setY(this.pos.y + 0.05), V(0, 1, 0), 0x8a8070, 6); }
          G.buffs.emit('onLand', { speed: fall });
          if (!this.has('m_bunny') && !this.sliding && fall > 10 && !(G.Bike && G.Bike.on())) { this.vel.x *= 0.7; this.vel.z *= 0.7; }
        }
      }
      // fail-safes: out of bounds / abyss
      if (this.pos.y < w.killY) this.fellInPit();
      // (the bounds of the map are walls of no height, however high you go: only an exit's tunnel lets you past them, and only down in it,
      // under its 6 m opening, not over its roof)
      this.clampBounds(this.pos);
      // safe position memory
      if (this.grounded && !this.pileState) {
        this._safeT = (this._safeT || 0) - dt;
        if (this._safeT <= 0) {
          this._safeT = 0.3;
          const ok = [[-0.8, 0], [0.8, 0], [0, -0.8], [0, 0.8]].every(([ox, oz]) => w.groundAt(V(this.pos.x + ox, this.pos.y, this.pos.z + oz), 0.1, 0.4) > -Infinity)
            && !(w.unsafeGround && w.unsafeGround(this.pos.x, this.pos.z)); // (ground that moves away, a pillar that sinks, is never the place to come back to)
          if (ok) this.lastSafe.copy(this.pos);
        }
      }
      // stuck safety (should never happen but keeps the game playable)
      if (!w.boxFree(this.pos.x - this.hw + 0.02, this.pos.y + 0.05, this.pos.z - this.hw + 0.02, this.pos.x + this.hw - 0.02, this.pos.y + this.height - 0.05, this.pos.z + this.hw - 0.02)) {
        this._stuckT = (this._stuckT || 0) + dt;
        if (this._stuckT > 0.3) { if (!this.duck()) w.depenetrate(this.pos, this.hw, this.height); this._stuckT = 0; }
      } else this._stuckT = 0;
      this.hitWall = hitWall;
    }
    // room to stand up from a crouch
    headRoom() { const p = this.pos, r = this.hw; return G.world.boxFree(p.x - r, p.y + this.crouchH, p.z - r, p.x + r, p.y + this.standH, p.z + r); }
    // stood where only a crouched body fits (a ledge climbed onto under something, a roof come down): down into a crouch. True if it did;
    // it gets up by itself where there is room again (update)
    duck() {
      const p = this.pos, r = this.hw - 0.02;
      if (this.crouching || !G.world.boxFree(p.x - r, p.y + 0.05, p.z - r, p.x + r, p.y + this.crouchH, p.z + r)) return false;
      this.crouching = true; this.height = this.crouchH; return true;
    }
    // the bounds of the map set on p (feet), as on the player each step (see physics)
    clampBounds(p) {
      const w = G.world;
      const inTunnel = p.z < 0.5 && p.y < G.TUNNEL_TOP && (w.exits || []).some((ex) => p.x > ex.gx0 && p.x < ex.gx1);
      if (inTunnel) return p;
      // (the lift chamber behind the entrance gate is past the south bound: under its roof the bound is its back wall, arrival.js)
      p.z = U.clamp(p.z, 0.36, (G.Arrival ? G.Arrival.zMax(w, p.x, p.y) : w.D) - 0.36);
      if (p.z > w.D - 0.36) { /* in the lift chamber: its walls hold you */ } else if (w.nooks) { const [lo, hi] = w.xLimits(p.z, p.y, 0.36); p.x = U.clamp(p.x, lo, hi); } else p.x = U.clamp(p.x, 0.36, w.W - 0.36);
      return p;
    }
    // (x, y, z) is within those bounds
    inBounds(x, y, z) {
      const q = this._bq || (this._bq = V());
      this.clampBounds(q.set(x, y, z));
      return Math.abs(q.x - x) < 1e-6 && Math.abs(q.z - z) < 1e-6;
    }
    // Put along by another's body or hand (out of a guardian's round, in its grip): by d, as far as there is room on the way (world.js sweepBody),
    // and along what stands in the way for the rest. Set down at the end of d whatever stood between and then moved out of what it was in
    // (depenetrate), it came out of a thin wall on the far side - of the last field's wall of light, for good. (One already deep in
    // something: set there and moved out, as ever)
    carry(d) {
      const w = G.world, p = this.pos, o = { inBounds: (x, y, z) => this.inBounds(x, y, z) }, go = (v) => w.sweepBody(p, v, v.length(), this.hw, this.height, o);
      const r = go(d), left = r.stopped ? 1 - r.went / d.length() : 0;
      if (r.stopped && !r.went && !w.bodyFree(V(p.x, p.y + 0.3, p.z), this.hw, this.height)) { p.add(d); w.depenetrate(p, this.hw, this.height); return; }
      p.copy(r.pos);
      if (left > 0) for (const v of [V(d.x * left, 0, 0), V(0, 0, d.z * left), V(0, d.y * left, 0)]) p.copy(go(v).pos);
    }
    surfaceBelow() {
      if (this.inWater) return 'water';
      if (G.Strata.onRope) return 'metal';
      const a = G.world.query(this.pos.x - 0.1, this.pos.y - 0.1, this.pos.z - 0.1, this.pos.x + 0.1, this.pos.y + 0.01, this.pos.z + 0.1);
      let best = null; for (const c of a) if (!best || c.y1 > best.y1) best = c;
      const w = G.world, surf = best ? best.surf : 'stone';
      // (where the ground is turf: the ground itself is turf, what is built on it or paved over it is not)
      if (surf === 'stone' && w.mats && w.mats.biome && w.mats.biome.floorTex === 'grass' && (!best || !best.mk || best.mk === 'floor')) {
        const x = this.pos.x, z = this.pos.z, y = this.pos.y;
        for (const q of w.paved || []) if (x >= q[0] && x <= q[2] && z >= q[1] && z <= q[3] && Math.abs(y - q[4]) < 0.3) return 'stone';
        return 'grass';
      }
      return surf;
    }
    // deep water (the drowned town, w.deepWater): hold jump and you swim up to the surface, chest out of the water, and at the top you hop
    // up out of it (held, you bob: up, a hop, back into the water, a hop... ). Moving at a wall's top while you hold jump, you climb onto
    // it (tryMantle). Let go and you sink back, slowly.
    // Water with no bed under it (d.open, the frozen lake): going in through its face throws up a splash with its sound (in the drowned
    // town the landing on the bed does that).
    swim(dt) {
      const w = G.world; this.swimming = false;
      const py = this._swY; this._swY = this.pos.y;
      if (!w || !w.deepWater || this.pileState || this.grapple.state === 'attached' || this.liftVy != null || this.mantle) return;
      const d = w.deepWater.find((q) => this.pos.x > q.x0 && this.pos.x < q.x1 && this.pos.z > q.z0 && this.pos.z < q.z1);
      if (d && d.open && py !== undefined && py > d.y && this.pos.y <= d.y && this.vel.y < -3.5 && G.Water) G.Water.splash(V(this.pos.x, d.y, this.pos.z), Math.min(1.2, 0.2 - this.vel.y * 0.08), { silent: false }); // (not the fall back from a hop at the face)
      if (!d || this.pos.y > d.y - 0.3) return;
      this.swimming = true;
      // (frozen in the water: held where it is, afloat; neither sinking nor drifting)
      const c = this._corr || (this._corr = V());
      if (this.elFrozen > 0) { this.vel.y = 0; const k = Math.exp(-dt * 4); this.vel.x *= k; this.vel.z *= k; c.set(0, 0, 0); this._ay = 0; return; }
      const top = d.y - G.SWIM_FLOAT, g = this._gN || 0;
      const vs = this.vel.y + g * dt; // (the speed up at the frame's start: before this frame's fall, after a launch)
      if (I.down('jump')) {
        if (this.pos.y < top - 0.05) {
          if (vs < G.SWIM_UP) { // (faster than that - a jump off the bed - only the fall slows it)
            const ve = G.SWIM_UP, ek = Math.exp(-SWIM_K * dt), v1 = ve + (vs - ve) * ek;
            const mean = dt > 0 ? ve + (vs - ve) * (1 - ek) / (SWIM_K * dt) : v1;
            this.vel.y = v1; c.y = v1 - mean; this._ay = dt > 0 ? (v1 - vs) / dt : 0;
          }
        } else if (this.vel.y < G.SWIM_HOP * 0.5) { // (at the top: a hop out of the water)
          // (fallen back in since the last frame, held: the hop goes as high as from where the water was met, d.y - 0.3 - not from however
          // deep under it the fall got by this frame's start, deeper the longer the frame; LEAD: as at 144 Hz)
          const under = py !== undefined && py > d.y - 0.3 && vs < 0 ? d.y - 0.3 - this.pos.y + vs * LEAD : 0;
          this.launchY(Math.sqrt(Math.max(0, G.SWIM_HOP * G.SWIM_HOP + 2 * g * under)), dt); this.grounded = false; if (G.Water) G.Water.splash(this.pos, 0.7, { silent: true });
        }
      } else if (vs <= -G.SWIM_SINK) { this.vel.y = -G.SWIM_SINK; c.y = 0; this._ay = 0; } // (the water holds you back as you sink)
      else if (this.vel.y < -G.SWIM_SINK) { this.vel.y = -G.SWIM_SINK; c.y = this.vel.y - (-G.SWIM_SINK + shortOf(vs + G.SWIM_SINK, g, dt)); } // (reaching that speed in this frame)
    }
    // Every action under way is put down at once (frozen solid, element.js; for anything else that must stop the hands): a reload, an item
    // being used (one that has not taken effect yet is given back), a melee swing, a throwable being readied or aimed, the item wheel, a hold on something (a chest,
    // a body, a gate), a queue of items, a slide, a run, the grapple, the bag. Aiming and firing need nothing: they stop with the input.
    // With keep (an action that takes the hands is starting: 'reload', 'item', 'queue', 'grenade', 'melee', 'switch', 'search', 'pile', 'aim' (an item put
    // down by fire or the sights, abilities.js tickUseCut), or one a module adds to handsHooks, such as a revive): only what takes the hands is put down, all of it but that one - one at a time,
    // the one started last goes on. The run, the slide, the grapple, the item wheel and the bag are left as they are; what was cut short
    // says so (a line in the feed, a click). An item cut short before it takes effect is given back, used or not; a reload starts over the next time
    // (a gun loaded shell by shell keeps the shells already in: weapons.js interruptReload).
    stopActions(why, keep) {
      const A = G.abilities, IA = G.ItemAnim, GM = G.game, W = G.weapons, hands = !!keep, cut = [];
      if (keep !== 'reload') for (const w of (G.Dual ? G.Dual.all(this) : this.weapons) || []) if (w && w.reloading) { if (W.interruptReload) W.interruptReload(w); else { w.reloading = false; w.reloadT = 0; } if (w === this.weapon) cut.push('🔄 リロードを中断'); }
      this.dropItem(cut);   // (an item starting: the one already in the hands is another one, useItemId)
      if (keep !== 'grenade' && G.GrenHold && G.GrenHold.active && G.GrenHold.active()) G.GrenHold.putAway(true);
      if (A) {
        if (!hands && A.press) { if (A.press.wheel && G.ui.itemWheelClose) G.ui.itemWheelClose(); A.press = null; }
        if (!hands && G.Priest) G.Priest.letGo();
        if (!hands && G.Engineer) G.Engineer.letGo();
        if (keep !== 'queue' && A.cancelUseQueue) A.cancelUseQueue();
      }
      if (keep !== 'search' && GM.search && GM.cancelSearch) { GM.cancelSearch(); if (hands) cut.push('探索を中断'); }
      if (keep !== 'melee' && W.stopSwing) { W.stopSwing(); if (W.dropGuard) W.dropGuard(); }
      for (const k in this.handsHooks || {}) if (k !== keep) { const h = this.handsHooks[k]; if (h.active()) { h.stop(); if (hands && h.word) cut.push(h.word); } }
      if (hands) {
        if (keep !== 'switch') { if (W.switchT > 0) W.switchT = 0; if (W.endDraw) W.endDraw(); }
        const cw = this.weapon; if (cw) { cw.charge = 0; cw.burstQ = 0; } // (a railgun's charge, the rest of a burst: not kept either)
        // (said in the feed at the side: the middle of the screen is where the new action's own ring and label come up)
        if (cut.length) { G.sfx.mech('click', 0, 0.5); for (const c of cut) G.ui.feed(c); }
        return;
      }
      if (this.sliding) this.endSlide();
      this.sprintToggle = false; this.sprinting = false; this._sjRun = false; this.crouchToggle = false;
      if (this.grapple.state === 'attached' || this.grapple.state === 'firing') this.detachGrapple(false);
      if (G.InvUI && G.InvUI.isOpen && G.InvUI.isOpen()) G.InvUI.close();
    }
    // The item in the hands put down (its motion stopped; one that has not taken effect yet is given back - the flask and the kit lose no
    // draught, js/flask.js): what was cut short goes into cut, for the feed
    dropItem(cut) {
      const A = G.abilities, IA = G.ItemAnim;
      if (!(IA && IA.busy && IA.busy())) return;
      const id = A && A.usingId, l = IA.left ? IA.left() : null, it = id && G.ITEM_BY_ID[id], fl = !!(id && G.Flask && id === G.Flask.ID), kt = !!(id && G.Medkit && id === G.Medkit.ID);
      IA.abort(); if (A) A.usingId = null;
      if (l && l[0] > 0 && id) {
        if (this.healGauge && this.healGauge.id === id) this.healGauge = null;
        if (fl) cut.push(`${G.Flask.icon()} ${G.Flask.NAME}を中断`);
        else if (kt) cut.push(`${G.Medkit.icon()} ${G.Medkit.NAME}を中断`);
        else { if (G.Inv && G.Inv.give) G.Inv.give(this, 'item', id, 1); if (G.ui.refreshItems) G.ui.refreshItems(); }
        if (it) cut.push(`${it.icon} ${it.name}を中断`);
      }
    }
    // A slide, the grapple or a skill that moves you has started while an item is in use (abilities.js slowUse): the item is put down
    // (given back if it has not taken effect yet), a queue of them stopped. The weapon comes back as after any use
    cutUse() {
      const A = G.abilities; if (!(A && A.slowUse && A.slowUse())) return;
      const cut = []; this.dropItem(cut);
      if (A.cancelUseQueue) A.cancelUseQueue();
      if (cut.length) { G.sfx.mech('click', 0, 0.5); for (const c of cut) G.ui.feed(c); }
    }
    // An action that takes the hands begins (kind: see stopActions): whatever else had them is put down. handsBlocked: none can begin now
    // (the pile driver's slam has the whole body).
    beginHands(kind) { this.stopActions('start', kind); }
    // A skill or an ultimate has gone off (abilities.js castSkill, ultimates.js castUlt): a reload under way is put down, as by any other action
    // (it starts over the next time; a gun loaded shell by shell keeps the shells already in). Nothing else is: an item, a throwable, the run, a jump and the grapple go on
    cutReload() {
      const W = G.weapons; let cut = false;
      for (const w of (G.Dual ? G.Dual.all(this) : this.weapons) || []) if (w && w.reloading) { if (W.interruptReload) W.interruptReload(w); else { w.reloading = false; w.reloadT = 0; } if (w === this.weapon && !(W.stats && w.mag >= W.stats(w).mag)) cut = true; }
      if (cut) { G.sfx.mech('click', 0, 0.5); G.ui.feed('🔄 リロードを中断'); } // (not said when the skill itself filled the gun: 過負荷's x_reload)
    }
    // (for: what they are wanted for. 作業用ロボット, engrobot.js, takes them for all but the grapple)
    handsBlocked(what) { return !!this.pileState || !!(G.abilities && G.abilities.breaching && G.abilities.breaching()) || (what !== 'grapple' && !!G.EngRobot && G.EngRobot.riding()); }   // (突破's charge: ultimates.js)
    fellInPit() {
      // a fall into the void: 30% of max HP, every field alike, straight off the HP - past the overshield, defence and armour (combat.js src 'fall')
      let dmg = Math.round(this.stats.maxHp * G.FALL_FRAC * (this.has('m_feather') ? 0.5 : 1)); // (羽毛: half)
      if (G.world.fallSpot) { dmg = Math.min(dmg, Math.max(0, Math.floor(this.hp) - 1)); this.pos.copy(G.world.fallSpotAt ? G.world.fallSpotAt(this.pos) : G.world.fallSpot); } // the last field: a heavy fall that never kills, then back on the nearest whole tile
      else {
        this.pos.copy(this.lastSafe);
        // (the ground there has gone since: the nearest ground instead)
        if (G.world.groundAt(V(this.pos.x, this.pos.y + 0.3, this.pos.z), 0.25, 0.8) === -Infinity && G.world.nearestGround) { const g = G.world.nearestGround(this.pos.x, this.pos.y, this.pos.z, 40); if (g) this.pos.set(g.x, g.y, g.z); }
      }
      this.pos.y += 0.05;
      this.vel.set(0, 0, 0);
      G.world.depenetrate(this.pos, this.hw, this.height);
      this.grapple.state = 'none';
      this.pileState = null;
      this.mantle = null; this.liftVy = null; // (a climb half done would carry you back to its ledge; a guardian's lift still going takes you again itself)
      if (dmg) { G.combat.damagePlayer(dmg, { src: 'fall' }); }
      G.ui.toast('奈落に落ちた…' + (dmg ? ` -${dmg}HP` : ''), 'warn');
      if (G.world.fallSpot) this.invulnT = Math.max(this.invulnT || 0, 2.5);
      G.ui.fadeFlash();
    }

    // An open fire the body is in (w.fireSpots, props.js: a brazier's flames over its coals, a torch's on its brand): a mild burn, for
    // you alone - the foes do not walk round them. A spot is a column (x, z, r) from y0 to y1 where the flames are drawn; the body is a box.
    // Those a body standing on the floor under them does not reach are left out, once, the first time (a torch high on a wall: only a jump
    // right under it would put the head in it - not something stepped into by mistake)
    // (a body can stand under or in it: the floor under the flames - a brazier's own basket, for one stood on - with room for a body over it,
    // and the flames lower than its head)
    fireReach(w, f) {
      const fl = w.floorBelow(f.x, f.y1, f.z);
      if (!(fl > -50) || f.y0 - fl >= this.standH) return false;
      const h = Math.min(0.3, this.hw);
      return w.boxFree(f.x - h, fl + 0.05, f.z - h, f.x + h, fl + Math.max(0.3, Math.min(this.standH, f.y0 - fl)) - 0.05, f.z + h) && w.groundAt(V(f.x, fl + 0.3, f.z), h, 0.5) > fl - 0.1;
    }
    fireTouch(w, dt) {
      if (!w._fireReach) {
        w._fireReach = true;
        for (const f of w.fireSpots) f.off = !this.fireReach(w, f);
      }
      const p = this.pos, hw = this.hw, top = p.y + this.height;
      let hot = false;
      for (const f of w.fireSpots) if (!f.off && Math.abs(p.x - f.x) < hw + f.r && Math.abs(p.z - f.z) < hw + f.r && p.y < f.y1 && top > f.y0) { hot = true; break; }
      if (!hot) return;
      this._fireT = (this._fireT || 0) - dt;
      if (this._fireT <= 0) { this._fireT = Math.max(0, this._fireT + 0.5); G.combat.damagePlayer(1.5 + G.game.area * 0.15, { src: 'aoe', elem: 'fire', cause: '炎', tick: true }); }
      this.placeFire(1, 1, 2);
    }
    // A fire where you stand (lava, an open fire, a pool of melt) sets you alight at its own heat (mul: how many times an ordinary
    // burn it hurts) from level lv0, for t s at least, and the level climbs 1 every 0.5 s you stay in it, with no cap. Out of it for 1 s,
    // the heat is gone (mul back to 1) and the level falls 1 every 0.5 s. The hottest fire touched in a frame sets the heat.
    // 免疫 cuts the t s short, as it does a foe's.
    placeFire(mul, lv0, t) {
      const s = this.st, now = G.game.time;
      if (!(s.burn > 0)) { s.burnLv = 0; s.burnMul = 1; }
      s.burnMul = s.placeT === now ? Math.max(s.burnMul || 1, mul) : mul;
      if (!(s.burnLv > 0)) { s.burnLv = lv0; s.burnUpT = now; }
      else if (now - (s.burnUpT || 0) >= 0.5) { s.burnLv++; s.burnUpT = now - s.burnUpT < 1 ? s.burnUpT + 0.5 : now; }
      s.burnLv = Math.max(s.burnLv, lv0);
      s.burn = Math.max(s.burn || 0, t * G.combat.cleanseK()); s.placeT = now;
    }
    // whether feet at p are in water
    wetAt(p) {
      const w = G.world;
      // (a pool's own face, z.y: the frozen lake's water lies 1.2 m under the ice; and the deep water under a lid of ice is water too)
      for (const z of w.waterZones) if (p.x > z.x0 && p.x < z.x1 && p.z > z.z0 && p.z < z.z1 && p.y < (z.y || 0) + 0.2) return true;
      if (w.deepWater) for (const d of w.deepWater) if (p.x > d.x0 && p.x < d.x1 && p.z > d.z0 && p.z < d.z1 && p.y < d.y + 0.2) return true;
      return false;
    }
    postMove(dt, wl, mantling) {
      const S = G.save.data.settings, w = G.world;
      this.speedH = Math.hypot(this.vel.x, this.vel.z);
      // hazards / surfaces
      this.inWater = this.wetAt(this.pos);
      // (w.hotZones: lava seen where there is no field of it - a casting room's grates, fields.js addHot: it burns as shallow lava does)
      if (this.grounded && !G.Strata.onRope) for (const z of w.hotZones ? w.lavaZones.concat(w.hotZones) : w.lavaZones) if (this.pos.x > z.x0 && this.pos.x < z.x1 && this.pos.z > z.z0 && this.pos.z < z.z1 && this.pos.y < (z.y || 0) + 0.2 && this.pos.y > (z.y || 0) - 0.3) {
        this._lavaT = (this._lavaT || 0) - dt;
        // (z.lavaDeep: a lake or a pit of melt you only end up in by a fall - the foundry's deep melt, the great spiral's bottom - hurts in full.
        // Anything else lying on the ground, easily stepped in by mistake - a patch, a trench, a trough, blue fire - hurts half as much)
        const deep = !!z.lavaDeep;
        // (every 0.4 s stood in it: what a frame runs past the moment is carried, the same count at every frame rate)
        if (this._lavaT <= 0) { this._lavaT = Math.max(0, this._lavaT + 0.4); G.combat.damagePlayer(deep ? 5 + G.game.area * 0.6 : 2.5 + G.game.area * 0.3, { src: 'aoe', elem: 'fire', cause: '溶岩', tick: true }); G.sfx.lava(this.pos); }
        // deep lava sets you alight with a fierce, long burn (it hurts several times more than an ordinary one); shallow lava with a short,
        // mild one (a fiercer burn already on you is not softened by it)
        if (deep) this.placeFire(4, 3, 5); else this.placeFire(1.5, 1, 2);
      }
      // (the open fires burn only where there is a fight: combat, elite hunt, cursed arena, guardian - not in the shop, the shrine, the vault...)
      if (w.fireSpots && w.fireSpots.length && FIRE_STAGES.has(G.game.stage)) this.fireTouch(w, dt);
      // footsteps
      const bk = !!(G.Bike && G.Bike.on());
      if (this.grounded && this.speedH > 1.2 && !this.sliding && !bk) {
        this.stepDist += this.speedH * dt;
        const stride = this.sprinting ? 2.5 : this.crouching ? 1.4 : 2.0;
        if (this.stepDist > stride) {
          this.stepDist = 0; this.footL = !this.footL;
          G.sfx.step(this.surfaceBelow(), this.crouching ? 0.4 : this.sprinting ? 1.1 : 0.75);
          if (this.inWater && G.Water) G.Water.step(this.pos, this.sprinting ? 1 : this.crouching ? 0.3 : 0.6); // (drops and a ring at your feet: water.js)
        }
        this.bobPhase += this.speedH * dt * (this.sprinting ? 1.25 : 1.45);
        this.bobAmt = U.damp(this.bobAmt, Math.min(1, this.speedH / 9), 8, dt);
      } else this.bobAmt = U.damp(this.bobAmt, 0, 6, dt);
      // camera
      this.eyeOff = U.damp(this.eyeOff, 0, 12, dt);
      // (a landing in this frame: the dip and the shake ease only from the moment of it - physics, landAge)
      const dtL = this._landAge != null ? this._landAge : dt; this._landAge = null;
      this.landDip = U.damp(this.landDip, 0, 7, dtL);
      this.shake = Math.max(0, this.shake - dtL * 1.6);
      this.hurtKick = Math.max(0, this.hurtKick - dt * 3);
      // recoil: the kick laid on, what comes back
      this.updateRecoil(dt);
      this.pitch = U.clamp(this.pitch, -1.55, 1.55);
      const cam = G.camera;
      // (through a scope a share of it all by the power: the walk, the shake, a blow taken, the dip of a landing. A scope shows each turn
      // of the view as many times larger as it magnifies)
      const hold = G.weapons.scopeHold(), bobK = S.bob * this.bobAmt * (G.weapons.adsT > 0.5 ? 0.25 : 1) * hold;
      // (a walk: the head rises and falls on each step - coming down a little sharply, as a heel does - sways with the weight from foot
      // to foot, and tips with it)
      const bobY = Math.pow(Math.abs(Math.sin(this.bobPhase)), 1.35) * 0.055 * bobK;
      const bobX = Math.cos(this.bobPhase) * 0.035 * bobK;
      const bobR = -Math.cos(this.bobPhase) * 0.0045 * bobK, bobP = Math.sin(this.bobPhase * 2) * 0.0028 * bobK;
      const sh = this.shake * this.shake;
      // the shake (see addShake): the spring, then the rumble over it
      let shX = 0, shY = 0, shZ = 0, shp = 0, shy = 0, shr = 0;
      const sp = this.shSp;
      if (sp) {
        // (the spring solved exactly over the frame: SHK)
        const e = Math.exp(-SHK.s * dt), cw = e * Math.cos(SHK.w * dt), sw = e * Math.sin(SHK.w * dt) / SHK.w;
        for (let i = 0; i < 5; i++) { const kx = SHK.xs[i], kv = SHK.vs[i], x = sp[kx], v = sp[kv]; sp[kx] = x * cw + (v + SHK.s * x) * sw; sp[kv] = v * cw - (SHK.w2 * x + SHK.s * v) * sw; }
        sp.t += dt;
        const t = sp.t, lo = Math.min(1, this.shake), hi = 1 - lo * 0.45;
        const n3 = (a, b, c) => Math.sin(t * 69 + a) * 0.5 + Math.sin(t * 109 + b) * 0.32 + Math.sin(t * 183 + c) * 0.18;
        shp = sp.p + (n3(0.3, 1.7, 4.1) * hi + Math.sin(t * 31 + 2.2) * lo * 0.6) * sh * 0.021;
        shy = (n3(2.9, 0.4, 5.3) * hi + Math.sin(t * 27 + 0.7) * lo * 0.6) * sh * 0.017;
        shr = sp.r + (n3(4.7, 3.1, 1.2) * hi + Math.sin(t * 23 + 5.0) * lo * 0.7) * sh * 0.019;
        shX = sp.x + n3(1.1, 5.9, 2.4) * sh * 0.005; shY = sp.y + n3(3.6, 2.2, 0.9) * sh * 0.005; shZ = sp.z;
        shp *= hold; shy *= hold; shr *= hold; shX *= hold; shY *= hold; shZ *= hold;
      }
      const rx = Math.cos(this.yaw), rz = -Math.sin(this.yaw);
      // (bent down over something both hands are at, itemanim.js IA.tend: the eye down to a kneeling height and turned down towards it,
      // eased in and out; your own aim is left as it was)
      const IAm = G.ItemAnim, bend = IAm ? IAm.bend || 0 : 0, bendY = bend > 0.001 ? -Math.max(0, this.eyeH - 1.18) * bend + (IAm.dip || 0) : 0;
      cam.position.set(this.pos.x + rx * (bobX + shX) - rz * shZ, this.pos.y + this.eyeH + this.eyeOff + this.landDip * G.weapons.aimStill(2 / 3, 2 / 3) * hold + bobY + shY + bendY, this.pos.z + rz * (bobX + shX) + rx * shZ);
      // (what is bent over may say where the eye goes and what it looks at - IA.tend.eye / .at, world points: the eye taken there and
      // turned to it as far as the body is bent, kept as last said while it straightens up)
      if (IAm && IAm.tend && IAm.tend.at && IAm.tend.eye) this._tendTo = IAm.tend; else if (bend <= 0.001) this._tendTo = null;
      const TT = bend > 0.001 && this._tendTo && this._tendTo.at && this._tendTo.eye ? this._tendTo : null;
      if (TT) cam.position.lerp(TT.eye, bend).y += IAm.dip || 0;
      // tilt (strafe & slide; aiming: far less of it, and none through a scope)
      const strafe = (I.down('right') ? 1 : 0) - (I.down('left') ? 1 : 0);
      const targetRoll = ((this.sliding ? 0.07 : 0) - strafe * 0.018 * (this.grounded ? 1 : 0.5)) * G.weapons.aimStill(0.7) + (this.grapple.state === 'attached' ? -strafe * 0.05 : 0) + (this.breachRoll || 0)   // (突破: leaning into its turns)
        - (this.wj ? this.wallLean() * this.wj.r * 0.09 * G.weapons.aimStill(0.7) : 0) + (bk ? G.Bike.roll() : 0);
      this.roll = U.damp(this.roll, targetRoll, 8, dt);
      let lkP = this.pitch + (bend > 0.001 ? (-0.75 - this.pitch) * 0.7 * bend : 0), lkY = this.yaw;
      if (TT) { const dx = TT.at.x - cam.position.x, dy = TT.at.y - cam.position.y, dz = TT.at.z - cam.position.z; lkY = this.yaw + U.wrapAngle(Math.atan2(-dx, -dz) - this.yaw) * bend; lkP = this.pitch + (Math.atan2(dy, Math.hypot(dx, dz)) - this.pitch) * bend; }
      this._lkP = shp + bobP + this.hurtKick * 0.03 * hold; this._lkY = shy;   // (P.look)
      cam.rotation.set(lkP + this._lkP, lkY + shy, this.roll + shr + bobR, 'YXZ');
      // third-person camera for grapple swings and the pile driver
      const gs = this.grapple.state;
      const wantTP = gs === 'firing' || gs === 'attached' || gs === 'reelEnemy' || !!this.pileState || (this.pileLandT || 0) > 0 || !!this.duelLock || bk; // (a duel, duel.js: third person all through)
      this.tpHold = wantTP ? 0.3 : Math.max(0, (this.tpHold || 0) - dt);
      const AV = G.avatar;
      const goingTP = wantTP || this.tpHold > 0;
      // and for a melee guard (melee.js W.gd): over the shoulder, nearer (avatar.js AV.guardEye). It goes out once the guard has been up
      // 0.08 s (a tap for a parry stays in first person; raised again while still on the way back, at once) and takes 0.15 s, as long back
      // when the guard comes down or anything else begins (a blow, a skill, a change of weapon); none on a new area or in death. A guard
      // broken keeps it (if it was out) while the body staggers. With a wall at your back (too little room) it stays in first person
      const gW = G.weapons, gS = gW.gd || {};
      const gOn = !this.dead && !!(gW.guarding && gW.guarding()) && !(G.CastAnim && G.CastAnim.busy());
      const gBrk = !this.dead && !!this.meleeMode && (gS.brk || 0) > 0;
      const gv = this._gv || (this._gv = { k: 0 });
      if (gv.area !== G.game.area) this._gSt = {};
      const head = V(this.pos.x, this.pos.y + this.height * 0.85, this.pos.z), sz = this.size || 1;
      let gEye = null;
      if (gOn || gBrk || gv.k > 0) {
        gEye = AV.guardEye(head, this.yaw, this.pitch, sz, (o, d, L) => w.raycast(V(o.x, o.y, o.z), V(d.x, d.y, d.z), L), G.enemies && G.enemies.list, this._gSt || (this._gSt = {}), dt);
        this.gCramped = gEye.room < (this.gCramped ? 1.2 : 0.8);
      } else { this.gCramped = false; if (this._gSt) this._gSt.d = null; }
      this.tpG = AV.guardView(gv, { on: gOn, brk: gBrk, area: G.game.area, cramped: this.gCramped }, dt);
      const wantG = gv.want;
      AV.guardOn = gOn || gBrk;
      this.tpGr = U.damp(this.tpGr || 0, goingTP ? 1 : 0, goingTP ? 7 : 10, dt);
      if (!goingTP && this.tpGr < 0.02) this.tpGr = 0;
      AV.returning = !goingTP && !wantG;
      AV.soft = this.tpGr <= 0; // (the guard's alone: a skill's motion may start in it, castanim.js - it takes the view back)
      AV.tpK = Math.max(this.tpGr, this.tpG);
      (this._fpEye || (this._fpEye = V())).copy(cam.position); // (where the eye is: what aims from it, eyePos)
      if (AV.tpK > 0.001) {
        let tp = null;
        if (this.tpGr > 0.001 && bk) tp = G.Bike.eye(head, dt);
        else if (this.tpGr > 0.001) {
        const f = this.forward();
        const dl = !!this.duelLock, fh = dl ? V(f.x, 0, f.z).normalize() : f; // (a duel: further back and higher, level with the ground, so you and the guardian both fit)
        const desired = head.clone().addScaledVector(fh, dl ? -5.2 : -4.4).add(V(Math.cos(this.yaw) * 0.75, dl ? 0.75 : 0.9, -Math.sin(this.yaw) * 0.75));
        const dir = desired.clone().sub(head); const L = dir.length(); dir.divideScalar(L);
        const hit = w.raycast(head, dir, L + 0.3);
        const dist = hit ? Math.max(0.4, hit.t - 0.35) : L;
        tp = head.clone().addScaledVector(dir, dist);
        }
        if (gEye && this.tpG > 0.001) { const gp = V(gEye.x, gEye.y, gEye.z); tp = tp ? gp.lerp(tp, this.tpGr / (this.tpGr + this.tpG)) : gp; }
        if (!tp) tp = head;
        const k = AV.tpK * AV.tpK * (3 - 2 * AV.tpK);
        cam.position.lerp(tp, k);
      }
      AV.update(dt, this);
      // FOV
      const baseV = hfovToV(S.fov, cam.aspect);
      let extra = 0;
      if (this.sprinting && !bk) extra += 7;
      if (this.sliding && !bk) extra += 11;
      if (this.grapple.state === 'attached') extra += 8;
      extra += bk ? G.Bike.fov() : U.clamp((this.speedH - 10) * 0.9, 0, 14);
      if (this.pileState === 'fall') extra += 16;
      if (this.rewinding && G.Rewind) extra += G.Rewind.fovExtra();
      if (this.fovKick) { extra += this.fovKick; this.fovKick = Math.max(0, this.fovKick - dt * 30); }
      this.baseV = baseV;
      const zoom = G.weapons.camZoom();
      const target = (baseV + extra * (1 - G.weapons.adsT * 0.85)) / zoom;
      this.fov = U.damp(this.fov, target, 9, dt);
      if (Math.abs(cam.fov - this.fov) > 0.01) { cam.fov = this.fov; cam.updateProjectionMatrix(); }
      G.sfx.listener.x = cam.position.x; G.sfx.listener.y = cam.position.y; G.sfx.listener.z = cam.position.z;
      G.sfx.listenerYawNeg = -this.yaw;
      // speed lines
      const sl = (bk ? G.Bike.lines() : U.clamp((this.speedH - 10.5) / 12, 0, 1)) + (this.pileState === 'fall' ? 0.6 : 0) + (this.grapple.state === 'attached' ? 0.25 : 0) + (G.Classes ? G.Classes.rushLines() : 0); // (血の昂り of the 突撃兵)
      G.ui.speedLines(Math.min(1, sl));
      if (this.slideLoop) this.slideLoop.set(Math.min(1.4, this.speedH / 10));
    }
    updateLook(dt) {
      const S = G.save.data.settings;
      let sens = 0.0021 * S.sens;
      this._turn = 0; // (how far the view was turned by hand in this frame: the air's turn, update)
      if (G.weapons.adsT > 0.5) sens *= S.adsSens * Math.min(1, 1 / Math.max(1, G.weapons.adsZoom() * 0.75));
      const slow = G.game.timeScale < 1 ? 1 : 1;
      const wheel = G.abilities.wheelOpen && G.abilities.wheelOpen();
      if (!wheel) {
        const dy = -I.mx * sens * slow, dp = -I.my * sens * (S.invertY ? -1 : 1);
        this.yaw += dy; this.pitch += dp; this._turn = dy;
        // pulling against the recoil by hand takes that much off what would come back by itself (no return past where you brought it)
        const rc = this.rc;
        if (rc) { if (dp < 0 && rc.x > 0) rc.x = Math.max(0, rc.x + dp); if (dy * rc.y < 0) rc.y = Math.sign(rc.y) * Math.max(0, Math.abs(rc.y) - Math.abs(dy)); }
      }
      this.pitch = U.clamp(this.pitch, -1.55, 1.55);
      // keep yaw bounded without any visible reset (pure modulo of a full turn)
      if (this.yaw > Math.PI * 8 || this.yaw < -Math.PI * 8) this.yaw = U.wrapAngle(this.yaw);
    }
    updateStatuses(dt) {
      if (this.has('d_myth')) G.shedStatus();
      const sdt = dt / Math.max(0.3, 1 - (this.stats.statusRes || 0)); // armour: statuses wear off sooner
      const dr = Math.max(0.1, 1 - (this.stats.dotRes || 0));
      G.combat.wearStatus(this.st, dt, sdt, G.combat.cleanseK(), dr, tickYou); // (the rule of it, the mercenaries' too: combat.js)
    }

    // ---- slide ----
    // wx, wz: the way the keys push (flat, unit; 0 when none)
    startSlide(wx, wz) {
      this.cutUse();
      this.sliding = true; this.slideT = 0; this.crouching = true;
      this._slideRun = true; // a slide only comes out of a run: the run carries on when the slide is over
      // which way: the way you are going; barely moving yet (the first step of a run), the way you push, or face
      const hs = Math.hypot(this.vel.x, this.vel.z);
      let dx = -Math.sin(this.yaw), dz = -Math.cos(this.yaw);
      if (hs > 0.5) { dx = this.vel.x / hs; dz = this.vel.z / hs; } else if (wx || wz) { dx = wx; dz = wz; }
      // how fast: the slide's own speed (滑走 and gear change it), held down when the run itself is held down by more than a wade or thorns
      // (slowed, mud, deep ground: no slide out of it faster than out of a free run). Out of the first step of a run it starts at 60% of
      // that, rising to all of it at 7 m/s (the run's own pace: a slide out of a run at 7 m/s or more is as it always was), so it is never
      // ahead of where the run would have got. It ends when it has lost 40% of its speed (at 4.5 m/s at most)
      const top = 12.8 * (1 + this.stats.slideBoost) * Math.pow(Math.min(1, this.runDrag() / 0.8), 2);
      const sp = Math.max(hs, top * (0.6 + 0.4 * Math.min(1, hs / 7)));
      this.vel.x = dx * sp; this.vel.z = dz * sp; this.speedH = sp;
      this.slideEndV = Math.min(4.5, sp * 0.6);
      G.sfx.whoosh(0.25, 0.4);
      this.slideLoop = G.sfx.loop('slide');
      this.fovKick = 4;
      G.buffs.emit('onSlide', {});
    }
    endSlide() {
      this.sliding = false; this.slideEndT = G.game.time;
      if (this._slideRun) { this._slideRun = false; this.sprintToggle = true; }
      if (this.slideLoop) { this.slideLoop.stop(); this.slideLoop = null; }
    }
    // ---- body size ----
    // P.grow = { k, temp, area } (巨人化, ultimates.js): the body k times as big - box, height, eye - for as long as that temp lasts, in the
    // area it was taken in, alive; back to 1 when any of that ends (a new area, a death: at once). It grows and shrinks smoothly. A gap
    // narrower or lower than the body, where it stands or just ahead the way it goes, makes it only as big as fits there (never below 1):
    // into a passage a giant does not fit, the body shrinks as it goes in and grows back once out. Growing beside a wall eases the body
    // off it; where there is no room it does not grow
    sizeGoal() {
      const g = this.grow;
      if (g && (this.dead || !this.temps.has(g.temp) || G.game.area !== g.area)) this.grow = null;
      return this.grow ? this.grow.k : 1;
    }
    setSize(s) {
      this.size = s; this.hw = 0.35 * s; this.standH = 1.8 * s; this.crouchH = 1.15 * s;
      this.height = this.crouching ? this.crouchH : this.standH;
    }
    sizeFits(w, x, y, z, s) { const r = 0.35 * s; return w.boxFree(x - r, y + 0.05, z - r, x + r, y + (this.crouching ? 1.15 : 1.8) * s, z + r); }
    // the biggest size from lo (fits) to hi (does not) that fits at (x, y, z)
    sizeMost(w, x, y, z, lo, hi) {
      for (let i = 0; i < 7; i++) { const m = (lo + hi) / 2; if (this.sizeFits(w, x, y, z, m)) lo = m; else hi = m; }
      return lo;
    }
    updateSize(dt, wx, wz) {
      const w = G.world, goal = this.sizeGoal(), s0 = this.size, p = this.pos;
      if (goal === 1 && s0 === 1) return;
      let cap = goal;
      // ahead, the way it goes or wants to (at its feet, and a step up): a gap the body at 1 goes into but not at this size
      let dx = wx, dz = wz;
      if (!(dx || dz) && this.speedH > 0.5) { dx = this.vel.x / this.speedH; dz = this.vel.z / this.speedH; }
      if ((dx || dz) && goal > 1) {
        const d = 0.35 * s0 + 0.3 + Math.min(1.2, (this.speedH || 0) * 0.15), ax = p.x + dx * d, az = p.z + dz * d;
        let ahead = -1;
        for (const ay of [p.y, p.y + 0.5]) if (this.sizeFits(w, ax, ay, az, 1)) ahead = Math.max(ahead, this.sizeFits(w, ax, ay, az, goal) ? goal : this.sizeMost(w, ax, ay, az, 1, goal));
        if (ahead > 0) cap = Math.min(cap, ahead);
      }
      // (gone back to 1 when the time is up: as smooth as it came; squeezed into a gap: quicker)
      let s1 = U.damp(s0, cap, cap < s0 && cap > goal - 1e-6 ? 5 : cap < s0 ? 12 : 4, dt);
      if (Math.abs(s1 - cap) < 0.003) s1 = cap;
      if (s1 > s0 && !this.sizeFits(w, p.x, p.y, p.z, s1)) {
        const n = 0.35 * (s1 - s0) + 0.005;
        let off = null;
        for (const [ox, oz] of [[n, 0], [-n, 0], [0, n], [0, -n], [n, n], [n, -n], [-n, n], [-n, -n]]) if (this.sizeFits(w, p.x + ox, p.y, p.z + oz, s1)) { off = [ox, oz]; break; }
        if (off) { p.x += off[0]; p.z += off[1]; }
        else s1 = this.sizeFits(w, p.x, p.y, p.z, s0) ? this.sizeMost(w, p.x, p.y, p.z, s0, s1) : s0;
      }
      if (s1 !== s0) this.setSize(s1);
    }

    // ---- mantle ----
    tryMantle(fx, fz) {
      const w = G.world;
      const px = this.pos.x + fx * 0.55 * this.size, pz = this.pos.z + fz * 0.55 * this.size;
      const a = w.query(px - 0.2, this.pos.y + 0.45, pz - 0.2, px + 0.2, this.pos.y + 1.75, pz + 0.2);
      if (!a.length) return false;
      let top = -Infinity; for (const c of a) top = Math.max(top, c.y1);
      if (top - this.pos.y > 1.7 || top - this.pos.y < 0.45) return false;
      // must have room on top
      // (not out past the map's bounds, to be drawn back from there; nothing to stand on within them: no climb)
      const at = V(this.pos.x + fx * 0.75 * this.size, top + 0.01, this.pos.z + fz * 0.75 * this.size), to = this.clampBounds(at.clone()), tx = to.x, tz = to.z;
      if ((tx !== at.x || tz !== at.z) && w.groundAt(to, this.hw, 0.1) === -Infinity) return false;
      if (!w.boxFree(tx - this.hw, top + 0.02, tz - this.hw, tx + this.hw, top + this.crouchH, tz + this.hw)) return false;
      if (!w.boxFree(this.pos.x - this.hw, this.pos.y + 0.1, this.pos.z - this.hw, this.pos.x + this.hw, top + this.crouchH, this.pos.z + this.hw)) return false;
      this.mantle = { t: 0, dur: 0.24, from: this.pos.clone(), to, vel: Math.max(5, this.speedH) };
      this.vel.set(0, 0, 0);
      this.jumpBuf = 0;
      G.sfx.mantle();
      return true;
    }
    updateMantle(dt) {
      const m = this.mantle;
      // (put somewhere else since - a duel's ring, a way out of somewhere: the climb is over, not picked up again from there)
      if (m.at && m.at.distanceToSquared(this.pos) > 0.36) { this.mantle = null; return; }
      m.t += dt;
      const k = Math.min(1, m.t / m.dur);
      const e = k < 0.6 ? k / 0.6 : 1;
      this.pos.x = U.lerp(m.from.x, m.to.x, k * k);
      this.pos.z = U.lerp(m.from.z, m.to.z, k * k);
      this.pos.y = U.lerp(m.from.y, m.to.y, Math.sin(e * Math.PI / 2));
      this.landDip = -0.06 * Math.sin(k * Math.PI);
      (m.at || (m.at = V())).copy(this.pos);
      if (k >= 1) {
        const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw);
        this.vel.set(fx * m.vel * 0.8, 0, fz * m.vel * 0.8);
        this.endMantle();
      }
    }
    // up on the ledge. A skill that moves you (abilities.js A.MOVE_SK), cast on the way up, starts from there: with the climb still
    // going, the next frame put you back on it, and a blink or a dash was spent for nothing
    endMantle() {
      const m = this.mantle; if (!m) return;
      this.pos.copy(m.to); this.mantle = null; this.grounded = true; this.jumps = 0;
      G.world.depenetrate(this.pos, this.hw, this.crouchH);
      if (!this.headRoom()) this.duck(); // (only room for a crouch was asked up there)
    }

    // ---- grapple ----
    handPos() { if (G.avatar.tpK > 0.5) return G.avatar.handWorld(); G.camera.updateMatrixWorld(); return G.camera.localToWorld(V(-0.3, -0.26, -0.45)); }
    updateGrapple(dt) {
      const gr = this.grapple, st = this.stats;
      const range = st.grappleRange;
      // aim preview
      this.grapplePreview = null;
      if (gr.state === 'none' && this.grappleCd <= 0) {
        const o = G.camera.position, d = this.forward();
        // (the hook strikes iron bars it passes between for shots and sight; it goes through boxes that stand for nothing drawn, c.hookThrough)
        const h = G.world.raycast(o, d, range + 25, HOOK_RAY);
        if (h) this.grapplePreview = { point: h.point, normal: h.normal, ok: h.t <= range && !h.c.noGrapple, dist: h.t, c: h.c };
        if (this.has('m_grapenemy')) { const eh = G.enemies.raycast(o, d, Math.min(range, h ? h.t : range), 0.3); if (eh && !G.combat.unmoved(eh.e)) this.grapplePreview = { point: o.clone().addScaledVector(d, eh.t), normal: d.clone().negate(), ok: true, dist: eh.t, enemy: eh.e }; }
      }
      if (I.hit('grapple') && !this.handsBlocked('grapple') && !this.liftLock && !this.duelLock) {   // (handsBlocked: the pile driver, 突破)
        if (gr.state === 'attached' || gr.state === 'firing') this.detachGrapple(false);
        else if (gr.state === 'none' && this.grappleCd <= 0) {
          const pv = this.grapplePreview;
          this.cutUse();
          gr.hook.copy(this.handPos());
          G.sfx.grappleFire();
          if (pv && pv.ok) {
            gr.state = 'firing'; gr.t = 0; this.grappleFree = false; gr.point.copy(pv.point); gr.normal.copy(pv.normal); gr.enemy = pv.enemy || null;
            gr.anchor = pv.enemy ? null : hookAnchor(pv.c, pv.point);
          } else {
            gr.state = 'miss'; gr.t = 0;
            gr.point.copy(G.camera.position).addScaledVector(this.forward(), Math.min(range, pv ? pv.dist : range));
            G.ui.toastSmall(pv && pv.point && !pv.ok && pv.dist <= range ? '⚓ 掴めない場所' : '⚓ 射程外');
          }
        }
      }
      // what the hook is in moves it along (a moving plate, a lift, a sliding door, a falling pillar); gone, it lets go
      if ((gr.state === 'firing' || gr.state === 'attached') && gr.anchor && !followAnchor(gr.anchor, gr.point)) {
        gr.anchor = null;
        if (gr.state === 'attached') this.detachGrapple(false); else { gr.state = 'retract'; this.grappleCd = Math.max(this.grappleCd, 0.5); }
      }
      if (gr.state === 'attached') gr.hook.copy(gr.point);
      if (gr.state === 'firing' || gr.state === 'miss') {
        gr.t += dt;
        const target = gr.enemy && gr.enemy.alive ? gr.enemy.centerPos() : gr.point;
        const d = target.clone().sub(gr.hook);
        const step = 150 * dt;
        if (d.length() <= step) {
          gr.hook.copy(target);
          if (gr.state === 'miss') { gr.state = 'retract'; }
          else if (gr.enemy) {
            gr.state = 'reelEnemy'; gr.t = 0; if (gr.enemy.haul) gr.enemy.haul(2.2, 28); else if (G.combat.onReel) G.combat.onReel(gr.enemy);
            G.sfx.grappleHit(target);
            G.combat.damageEnemy(gr.enemy, G.combat.scale(40), { src: 'skill' });
            G.combat.stun(gr.enemy, 1.2);
            G.buffs.emit('onGrapple', { point: target.clone() });
          } else {
            gr.state = 'attached'; gr.t = 0; gr.len = undefined;
            G.sfx.grappleHit(gr.point);
            G.fx.sparks(gr.point, gr.normal, 10, 0xffd090, 5); G.fx.dust(gr.point, gr.normal, 0x8a8070, 5);
            G.fx.ring(gr.point.clone().addScaledVector(gr.normal, 0.05), 0.6, 0xffc070, 0.4);
            this.vel.y = Math.max(this.vel.y, 2.5);
            this.grounded = false;
            if (this.sliding) this.endSlide();
            G.buffs.emit('onGrapple', { point: gr.point.clone() });
            this.fovKick = 6;
          }
        } else gr.hook.addScaledVector(d.normalize(), step);
      } else if (gr.state === 'retract') {
        const hp = this.handPos();
        const d = hp.clone().sub(gr.hook);
        if (d.length() < 2) { gr.state = 'none'; this.grappleCd = Math.max(this.grappleCd, 0.5); }
        else gr.hook.addScaledVector(d.normalize(), 120 * dt);
      } else if (gr.state === 'attached') {
        gr.t += dt;
        this._ratchet = (this._ratchet || 0) - dt;
        if (this._ratchet <= 0) { this._ratchet = 0.07; G.sfx.ratchet(); }
        const dist = G.camera.position.distanceTo(gr.point);
        if (!I.down('grapple') && gr.t > 0.12 || dist < 1.7 || gr.t > 4.5) this.detachGrapple(false);
      } else if (gr.state === 'reelEnemy') {
        gr.t += dt;
        const e = gr.enemy;
        if (!e || !e.alive || gr.t > 0.6) { gr.state = 'retract'; this.grappleCd = this.grappleFree ? 0 : G.grappleCdOf(st); this.grappleFree = false; if (!this.dead) G.buffs.emit('onGrappleEnd', {}); }
        else {
          const toMe = this.pos.clone().sub(e.pos); toMe.y = 0;
          if (toMe.length() > 2.2 && !e.haul) e.pos.addScaledVector(toMe.normalize(), 28 * dt);
          gr.hook.copy(e.centerPos());
        }
      }
      G.abilities.updateRope(gr, this);
    }
    updateGrapplePull(dt, wx, wz) {
      const gr = this.grapple;
      const eye = G.camera.position;
      const d = gr.point.clone().sub(eye);
      const dist = d.length(); d.divideScalar(dist || 1);
      const gs = 1 + this.stats.grappleSpeed;
      if (gr.len === undefined) gr.len = dist;
      // steering: input split into "toward anchor", "away from anchor" and sideways
      const wish = V(wx, 0, wz);
      const dH = V(d.x, 0, d.z); if (dH.lengthSq() > 1e-4) dH.normalize();
      const toward = wish.dot(dH);                      // >0: W toward the hook, <0: holding the opposite key
      const away = Math.max(0, -toward);
      const side = wish.clone().addScaledVector(dH, -toward);
      // reel the rope in; holding the opposite key slows the reel so the swing can bulge outward
      const reel = 15 * gs * (1 - 0.8 * away) + Math.max(0, toward) * 6;
      gr.len = Math.max(1.5, Math.min(gr.len, dist) - reel * dt);
      // pull toward the anchor (weaker while pushing away)
      this.vel.addScaledVector(d, (26 * gs + Math.max(0, toward) * 14) * (1 - 0.75 * away) * dt);
      // strong lateral control -> pendulum swings / curving around obstacles
      this.vel.addScaledVector(side, 34 * dt);
      // pushing away lets you swing out wide instead of being yanked in
      if (away > 0) { this.vel.x += wx * 10 * away * dt; this.vel.z += wz * 10 * away * dt; }
      // rope constraint: can't drift farther than the current rope length (keeps tangential momentum)
      if (dist > gr.len) {
        const outV = -this.vel.dot(d);
        if (outV > 0) this.vel.addScaledVector(d, outV * (1 - 0.15 * away));
        this.vel.addScaledVector(d, Math.min(40, (dist - gr.len) * 30) * dt);
      }
      // only light damping so swings keep their energy
      this.vel.multiplyScalar(1 - Math.min(0.5, 0.25 * dt));
      const cap = 32 * (1 + this.stats.grappleSpeed * 0.5);
      if (this.vel.length() > cap) this.vel.setLength(cap);
    }
    detachGrapple(jumpBoost) {
      const gr = this.grapple, held = gr.state === 'attached' || gr.state === 'reelEnemy';
      if (gr.state === 'attached' && jumpBoost) { this.vel.y = Math.max(this.vel.y, 0) + 6.5; G.sfx.jump(); }
      gr.state = 'retract'; gr.anchor = null;
      gr.endT = G.game.time;
      this.grappleCd = this.grappleFree ? 0 : G.grappleCdOf(this.stats); this.grappleFree = false;
      if (held && !this.dead) G.buffs.emit('onGrappleEnd', {});
    }
    // its cooldown ended at once: on the line, the one it would begin when let go
    freeGrapple() { const s = this.grapple.state; if (s === 'attached' || s === 'firing' || s === 'reelEnemy') this.grappleFree = true; this.grappleCd = 0; }

    // ---- pile driver (innate, upgradable) ----
    pileCdMax() { return 8 * Math.max(0.3, 1 - this.stats.pileCd - this.stats.cdr - (this.stats.skillCd || 0)) * (this.temps.has('ult_overcharge') ? 0.3 : 1); }
    pileLevel() { let n = 0; for (const [id, c] of this.buffs) { const b = G.BUFF_BY_ID[id]; if (b && b.cat === 'pile') n += c; } return n + (this.pileTome || 0); }
    pileReady() { return (this.pileCd || 0) <= 0 || this.pileFree; }
    // diminishing: every pile boon used to add a flat +60% with no end, which outran enemy HP by far deep in a run
    pileLvMul() { return 1 + 0.5 * Math.pow(this.pileLevel(), 0.8); }
    // shockwave radius (m), 14 at most (18 with 垂直落下)
    pileRadius() { const st = this.stats, up = 1 + 0.4 * (this.buffs.get('m_pileup') || 0); return Math.min(st.pileQuake ? 18 : 14, 5.5 * (1 + st.pileRadius) * up * (1 + this.pileLevel() * 0.02)); }
    // how much harder it lands from h m up: +100% every 10 m, +150% at most (高飛び込み: twice that, and never less than +80%)
    pileHigh(h) { return this.stats.pileHeight ? Math.max(0.8, Math.min(3, h / 5)) : Math.min(1.5, h / 10); }
    // what draws the foes in where it landed (吸い込み, 鉛の玉; both: the longer and wider): { r, t }, or null
    pilePull() { const n = this.stats.pileVacuum; return n >= 2 ? { r: 14, t: 3 } : n ? { r: 10, t: 2 } : null; }
    // final pile driver numbers (same formulas as pileImpact) for the status screen
    pileInfo() {
      const st = this.stats, lvl = this.pileLevel();
      const up = 1 + 0.4 * (this.buffs.get('m_pileup') || 0);
      const hk = st.pileHeight ? 2 : 1;
      const base = 120 * this.pileLvMul() * (1 + st.pileDmg) * up;
      return {
        lvl, dmg: base, dmgMax: base * (1 + 1.5 * hk), heightPer10: 100 * hk, heightCap: 150 * hk,
        radius: this.pileRadius(), cd: this.pileCdMax(), shieldMul: st.pileShieldMul ? 3 : 2,
        fx: [st.pileFire && '🔥 炎の亀裂', st.pileShock && '⚡ 雷撃連鎖×4', st.pileFrost && '❄️ 氷を付与', st.pileStun && '💫 スタン1.5秒', st.pileVacuum && `🌀 着弾後${this.pilePull().t}秒間、半径${this.pilePull().r}mを吸引`, st.pileQuake && '☄️ 余震×3・着弾から1秒間無敵', st.pileQuick && '⚡ 撃破1体につきクールタイム-1秒', st.pileBounce && '🦘 跳ね返り（追加1回）', st.pileShield && `🛡️ オーバーシールド+${30 * st.pileShield}`, st.pileHeal && `💚 命中1体につきHPを${st.pileHeal}回復`, st.pileMeteor && '☄️ 隕石の追加爆発'].filter(Boolean),
      };
    }
    startPile() {
      this.beginHands('pile'); // (the slam takes the whole body: a reload, an item, a throwable, a search ... are put down)
      this.pileState = 'charge';
      this.pileStartY = this.pos.y;
      this.pileT = this.pileTMax = 0.32; this.pileQuickN = 0;
      this.pileDir = V(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
      if (this.grapple.state === 'attached' || this.grapple.state === 'firing') this.detachGrapple(false);
      if (this.pileFree) this.pileFree = false; else this.pileCd = this.pileCdMax();
      if (this.has('s_echo') && Math.random() < 0.25) { this.pileCd = 0; G.ui.toastSmall('🔁 残響詠唱！'); }
      if (this.stats.techShield) G.combat.timedShield(20 * this.stats.techShield, 6, 120);
      G.sfx.whoosh(0.35, 0.6, true);
      G.sfx.magic(this.pos, 'dark');
    }
    pileImpact() {
      const st = this.stats;
      const fallH = Math.max(0, (this.pileStartY || this.pos.y) - this.pos.y);
      const lvl = this.pileLevel();
      const up = 1 + 0.4 * (this.buffs.get('m_pileup') || 0);
      const r = this.pileRadius();
      const dmg = 120 * this.pileLvMul() * (1 + st.pileDmg) * up * (1 + this.pileHigh(fallH));
      const pos = this.pos.clone(); pos.y += 0.3;
      if (st.pileQuake) this.invulnT = Math.max(this.invulnT || 0, 1);
      // the shockwave does not pass through walls
      const hitList = G.enemies.inRadius(pos, r).filter((e) => G.combat.pileLos(pos, e));
      G.combat.explode(pos, r, dmg, { src: 'skill', pile: true, los: true, shieldMul: st.pileShieldMul ? 3 : 2, knock: 12, color: 0xd8b070, noFx: true });
      if (st.pileMeteor) setTimeout(() => G.combat.explode(pos.clone(), r * 1.5, dmg * 0.6, { src: 'skill', pile: true, los: true, color: 0xff7030 }), 120);
      const pull = this.pilePull(); if (pull) G.combat.zone(this.pos.clone(), pull.r, pull.t, 'drag');
      if (st.pileQuake) for (let i = 1; i <= 3; i++) G.abilities.task(() => this.pileAfter(pos, r, dmg * 0.6), 0.6 * i);
      G.buffs.emit('onPile', { pos: pos.clone(), dmg, r });
      for (const e of hitList) {
        if (st.pileStun) G.combat.stun(e, 1.5);
        if (st.pileFrost && G.Elem && !(st.pileFire && G.Elem.side(e) === 'fire')) G.Elem.give(e, 'ice'); // 凍った杭 (a wet foe freezes; with another element on the pile, after its own)
      }
      if (st.pileShock) G.combat.chain(pos, 4, dmg * 0.4, r * 2.5, { src: 'skill', pile: true, not: hitList });
      if (st.pileFire) G.combat.zone(this.pos.clone(), r * 0.7, 5, 'fire', G.combat.scale(28), { pile: true });
      if (st.pileShield) G.combat.overshield(30 * st.pileShield, 90);
      if (st.pileHeal) G.combat.heal(st.pileHeal * hitList.length);
      G.fx.ring(this.pos, r, 0xe0c090, 0.5);
      G.fx.ring(this.pos, r * 0.6, 0xffffff, 0.3);
      G.fx.dust(pos, V(0, 1, 0), 0x8a7a60, 24);
      for (let i = 0; i < 30; i++) { const a = i / 30 * 6.28; G.fx.norm.spawn(this.pos.x + Math.cos(a) * 0.5, this.pos.y + 0.1, this.pos.z + Math.sin(a) * 0.5, Math.cos(a) * r * 2, 0.5, Math.sin(a) * r * 2, 0.8, 0.5, 1.5, 0.55, 0.5, 0.42, 0.6, 0, 3); }
      G.fx.debris(pos, G.world.mats.block, 14, 0.25, 9);
      G.fx.decal(this.pos.clone(), V(0, 1, 0), 'crack', r * 1.2, true);
      G.fx.flash(pos, 0xffd090, 50, 0.2, r * 3);
      G.sfx.explosion(pos, 1.3); G.sfx.rumble(0.6, 0.9);
      this.addShake(0.9);
      this.landDip = -0.45;
      this.pileState = null;
      this.pileLandT = 0.45;
      G.buffs.emit('onSkill', { skill: { id: 'pile' } });
      if (st.pileBounce && !this._pileBounced) { this._pileBounced = true; this.vel.y = 12; this.grounded = false; this.pileFree = true; }
      else this._pileBounced = false;
    }

    // an aftershock where it landed (垂直落下)
    pileAfter(pos, r, dmg) {
      G.combat.explode(pos.clone(), r, dmg, { src: 'skill', pile: true, los: true, shieldMul: this.stats.pileShieldMul ? 3 : 2, knock: 2, color: 0xd8b070, noFx: true });
      const g = pos.clone(); g.y -= 0.3;
      G.fx.ring(g, r, 0xe0c090, 0.5);
      for (let i = 0; i < 26; i++) { const a = i / 26 * 6.28 + Math.random() * 0.2, d = r * (0.25 + Math.random() * 0.7); G.fx.norm.spawn(g.x + Math.cos(a) * d, g.y + 0.1, g.z + Math.sin(a) * d, Math.cos(a) * 1.5, 1.6, Math.sin(a) * 1.5, 0.8, 0.5, 1.4, 0.55, 0.5, 0.42, 0.55, 0, 2); }
      G.fx.debris(pos, G.world.mats.block, 8, 0.2, 6);
      G.fx.decal(g, V(0, 1, 0), 'crack', r, true);
      G.sfx.explosion(pos, 0.8); G.sfx.rumble(0.4, 0.6);
      this.addShake(0.4);
    }

    onLethal() {
      // 命の値段: buy your way back
      if (this.has('e_miser') && G.game.run.coins >= 5000 && this.miserArea !== G.game.area) {
        this.miserArea = G.game.area; G.game.run.coins -= Math.floor(G.game.run.coins / 2);
        this.hp = this.stats.maxHp; this.invulnT = 2; G.sfx.coins(8); G.fx.sparks(this.chestPos(), null, 40, 0xffd040, 7);
        G.ui.toast('🧳 命の値段 — 金で命を買い戻した', 'good');
        return;
      }
      if (this.temps.has('ult_phoenix')) {
        G.combat.untemp('ult_phoenix');
        this.hp = this.stats.maxHp * (this.phoenixFull ? 1 : 0.5); this.invulnT = 2;
        G.combat.explode(this.chestPos(), 8, G.combat.scale(260) * (this.phoenixFull ? 2 : 1), { src: 'skill', ult: true, sk: 'ult_phoenix', color: 0xff8030 });
        G.ui.toast('🐦 鳳凰 — 炎の中から復活！', 'good');
        return;
      }
      // fairy bottle (not in a bout between players: one who had more of them would only stand up more often)
      if (!G.game.bout && this.itemCount('h_fairy') > 0) {
        this.takeItem('h_fairy');
        this.hp = this.stats.maxHp; this.invulnT = 1.5;
        G.ui.toast('🧚 妖精の小瓶が砕けて命を繋いだ！', 'good'); G.sfx.heal();
        return;
      }
      if (this.has('d_secondwind') && !this.buffState.d_secondwind?.used) {
        (this.buffState.d_secondwind = this.buffState.d_secondwind || {}).used = 1;
        this.hp = this.stats.maxHp * 0.5; this.invulnT = 1.2;
        G.ui.toast('💗 不屈 — まだ倒れない！', 'good'); G.sfx.heal();
        return;
      }
      if (this.has('d_phoenix') && !this.phoenixUsed) {
        this.phoenixUsed = true;
        this.hp = this.stats.maxHp; this.invulnT = 2;
        G.combat.explode(this.chestPos(), 12, G.combat.scale(400), { src: 'skill', color: 0xff8030 });
        G.ui.toast('🐦 不死鳥の炎で復活！', 'good');
        return;
      }
      this.hp = 0;
      this.dead = true;
      this.deathT = 0;
      if (this.slideLoop) { this.slideLoop.stop(); this.slideLoop = null; }
      G.game.playerDied();
    }
    updateDeadCam(dt) {
      G.avatar.tpK = 0; this.tpG = this.tpGr = 0; if (this._gv) this._gv.k = 0; if (G.avatar.root) G.avatar.root.visible = false;
      this.deathT += dt;
      const cam = G.camera;
      const k = Math.min(1, this.deathT / 1.2);
      cam.position.y = U.lerp(cam.position.y, this.pos.y + 0.35, dt * 3);
      cam.rotation.set(this.pitch * (1 - k) - 0.2 * k, this.yaw, k * 1.1, 'YXZ');
    }
  }
  function hfovToV(h, aspect) { return THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(h) / 2) / aspect)); }
  G.hfovToV = hfovToV;
  G.Player = Player;
})();
