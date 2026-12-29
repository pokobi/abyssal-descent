'use strict';
// The data tables, checked without a browser (a few seconds): every weapon, melee weapon, attachment, consumable, skill, ultimate,
// boon, skill augment, armour piece, valuable, part, class and element table is loaded into a bare node vm (THREE and the page
// are stubbed out) and checked for what a typo or a half-done change leaves behind:
//   ids that clash, names or descriptions that are empty or show "undefined" / "NaN", rarities that do not exist, prices that are
//   not numbers, lookup tables that miss an entry, ids that point at nothing (classes, element tables), retired items still defined.
// And one rule of the style sheets (css/, and the CSS the scripts put on the page): no :has() asked of the page's root (html, body,
// :root, #app - it wraps the whole page - or a bare :has with nothing before it). Asked there, any change anywhere in the page - the HUD changes every frame - can
// change the answer, and the browser works out the style of the whole page again: 9-14 ms a frame once, half the frame (12/5, p433).
// Ask it of the nearest element that holds what it looks for, or mark the page from the script (html.scr-up / scr-dim / scr-tome: a
// screen in #screens, ui.js scrMarks).
//   node tests/data_check.js            (exit code 0 = all fine)
const fs = require('fs'), vm = require('vm'), path = require('path');
const ROOT = process.env.DATA_ROOT ? path.resolve(process.env.DATA_ROOT) : path.resolve(__dirname, '..'); // (DATA_ROOT: check another copy)
const FILES = ['util', 'nums', 'data_weapons', 'data_items', 'data_armor', 'inventory', 'data_buffs', 'element', 'ultimates', 'skillaug', 'classes', 'groundlook'];

// ---- a page that is not there: anything touched returns something harmless ----
const stub = () => new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : stub()), apply: () => stub(), construct: () => stub() });
const store = { getItem: () => null, setItem() {}, removeItem() {} };
const ctx = {
  THREE: stub(), document: stub(), console, Math, JSON, Date, Promise, Map, Set, WeakMap, Symbol, Proxy, Reflect, Object, Array, Number, String, RegExp, Error,
  setTimeout() {}, clearTimeout() {}, setInterval() {}, clearInterval() {}, requestAnimationFrame() {}, performance: { now: () => 0 },
  localStorage: store, sessionStorage: store, navigator: { userAgent: '' }, location: { search: '', href: '', hostname: 'localhost' },
  addEventListener() {}, removeEventListener() {}, devicePixelRatio: 1, innerWidth: 1280, innerHeight: 720, Image: function () {}, AudioContext: function () {},
};
ctx.window = ctx; ctx.globalThis = ctx; ctx.self = ctx;
vm.createContext(ctx);
const loadFails = [];
for (const f of FILES) {
  if (f === 'ultimates') vm.runInContext('G.abilities = G.abilities || {}; G.combat = G.combat || {}; G.weapons = G.weapons || {};', ctx); // (ultimates.js wraps G.weapons.update)
  try { vm.runInContext(fs.readFileSync(path.join(ROOT, 'js', f + '.js'), 'utf8'), ctx, { filename: 'js/' + f + '.js' }); }
  catch (e) { loadFails.push(`js/${f}.js: ${e.message.slice(0, 120)}`); }
}
const G = ctx.G;
// a table that did not load (a script that throws) is a failure, not a crash of this check
for (const k of ['WEAPON_BY_ID', 'MELEE_BY_ID', 'ATT_BY_ID', 'ITEM_BY_ID', 'SKILL_BY_ID', 'BUFF_BY_ID', 'ARMOR_BY_ID']) if (!G[k]) G[k] = {};

// ---- checks ----
const fails = [];
const fail = (what) => fails.push(what);
const BAD_TEXT = /undefined|NaN|\[object |null(?![a-z])/;
const RAR = new Set(Object.keys(G.RARITY || {}));
// every sight has a drawing made from its own shape (js/opticicons.js), and no drawing is left of one that is gone
vm.runInContext(fs.readFileSync(path.join(ROOT, 'js/opticicons.js'), 'utf8'), ctx, { filename: 'js/opticicons.js' });
{ const have = new Set(Object.keys(G.OpticIcons)), want = new Set((G.ATTACHMENTS || []).filter((a) => a.slot === 'optic').map((a) => a.id));
  for (const id of want) if (!have.has(id)) fail(`sight ${id} has no drawing in js/opticicons.js`);
  for (const id of have) if (!want.has(id)) fail(`js/opticicons.js draws ${id}, which is no sight`);
  for (const [id, l] of Object.entries(G.OpticIcons)) if (l.length < 3 || l.some(([c, d]) => !/^#[0-9a-f]{6}$/.test(c) || !/^M\d/.test(d))) fail(`js/opticicons.js ${id}: a broken layer`); }
const tables = [
  ['WEAPONS', 'WEAPON_BY_ID', true, true], ['MELEE', 'MELEE_BY_ID', true, true], ['ATTACHMENTS', 'ATT_BY_ID', true, true],
  ['ITEMS', 'ITEM_BY_ID', true, true], ['SKILLS', 'SKILL_BY_ID', true, true], ['ULTS', null, true, true],
  ['BUFFS', 'BUFF_BY_ID', true, false], ['ARMOR', 'ARMOR_BY_ID', true, true], ['VALUABLES', 'VALUABLE_BY_ID', true, false],
  ['ENCHANTS', 'ENCHANT_BY_ID', false, false],
];
let total = 0;
for (const [name, byId, hasRarity, hasPrice] of tables) {
  const list = G[name];
  if (!Array.isArray(list) || !list.length) { fail(`${name}: not loaded`); continue; }
  total += list.length;
  const seen = new Map();
  for (const o of list) {
    const tag = `${name} ${o.id}`;
    if (!o.id || typeof o.id !== 'string') { fail(`${name}: an entry without an id (${o.name})`); continue; }
    if (seen.has(o.id)) fail(`${tag}: the id is used twice`);
    seen.set(o.id, o);
    if (!o.name || typeof o.name !== 'string') fail(`${tag}: no name`);
    else if (BAD_TEXT.test(o.name)) fail(`${tag}: name shows "${o.name}"`);
    if (typeof o.desc === 'string' && BAD_TEXT.test(o.desc)) fail(`${tag}: description shows "${o.desc.slice(0, 60)}"`);
    if (hasRarity && !RAR.has(o.rarity)) fail(`${tag}: rarity "${o.rarity}" does not exist`);
    if (hasPrice && o.price !== undefined && !(typeof o.price === 'number' && o.price >= 0 && isFinite(o.price))) fail(`${tag}: price ${o.price}`);
    if (byId && G[byId] && G[byId][o.id] !== o) fail(`${tag}: missing from ${byId}`);
  }
}
// everything that can lie on the ground has a shape of its own there (js/groundlook.js; nothing lies as a sack or a picture)
if (!G.GroundLook || !G.GroundLook.has) fail('GroundLook: not loaded');
else for (const [name, type] of [['WEAPONS', 'gun'], ['MELEE', 'melee'], ['ATTACHMENTS', 'att'], ['ITEMS', 'item'], ['ARMOR', 'armor'], ['VALUABLES', 'valuable']]) for (const o of (G[name] || []).concat(type === 'item' ? [{ id: 'h_medkit' }] : [])) if (!G.GroundLook.has(type, o.id)) fail(`${name} ${o.id}: no shape of it for the ground (js/groundlook.js)`);
// two different things of the same kind with the same name (a player could not tell them apart)
for (const name of ['WEAPONS', 'MELEE', 'ATTACHMENTS', 'ITEMS', 'SKILLS', 'ULTS', 'ARMOR', 'VALUABLES']) {
  const by = new Map();
  for (const o of G[name] || []) { if (by.has(o.name)) fail(`${name}: "${o.name}" is the name of both ${by.get(o.name)} and ${o.id}`); else by.set(o.name, o.id); }
}
// two consumables, or two skills / ultimates, with the same icon (they sit side by side on the item bar / skill row)
for (const list of [G.ITEMS || [], (G.SKILLS || []).concat(G.ULTS || [])]) { const by = new Map(); for (const o of list) { if (by.has(o.icon)) fail(`icon ${o.icon} is used by both ${by.get(o.icon)} and ${o.id}`); else by.set(o.icon, o.id); } }
// retired items are gone from the item table
for (const id in G.RETIRED_ITEMS || {}) if (G.ITEM_BY_ID[id]) fail(`RETIRED_ITEMS ${id}: still defined in ITEMS`);
// element tables point at things that exist
const EL = G.Elem || {};
for (const id in EL.GREN || {}) if (!G.ITEM_BY_ID[id]) fail(`Elem.GREN ${id}: no such item`);
const skOrUlt = (id) => G.SKILL_BY_ID[id] || (G.ULTS || []).find((u) => u.id === id);
for (const id in EL.SK || {}) if (!skOrUlt(id)) fail(`Elem.SK ${id}: no such skill or ultimate`);
// classes: their kit exists
for (const c of (G.Classes && G.Classes.LIST) || []) {
  if (!G.WEAPON_BY_ID[c.gun]) fail(`class ${c.id}: gun ${c.gun} does not exist`);
  if (!G.MELEE_BY_ID[c.melee]) fail(`class ${c.id}: melee ${c.melee} does not exist`);
  if (!skOrUlt(c.skill)) fail(`class ${c.id}: skill ${c.skill} does not exist`);
  if (!skOrUlt(c.ult)) fail(`class ${c.id}: ultimate ${c.ult} does not exist`);
  for (const a of Object.values(c.atts || {})) if (!G.ATT_BY_ID[a]) fail(`class ${c.id}: attachment ${a} does not exist`);
}
// boons: a known category; skill augments: their skill exists
const CAT = G.BUFF_CAT || {};
for (const b of G.BUFFS || []) if (!CAT[b.cat]) fail(`BUFFS ${b.id}: category "${b.cat}" does not exist`);
for (const a of G.SKILL_AUGS || []) if (!skOrUlt(a.skill)) fail(`SKILL_AUGS ${a.id}: skill ${a.skill} does not exist`);

// the bag tools (the repair kit, the armourer's box, the whetstone) take no consumable pocket: they stay in the bag and are dropped on what they work on
// (the forge hammer, u_hammer, was retired with the forging of weapons: it is in G.RETIRED_ITEMS, checked above with the others)
for (const id of ['u_repair', 'u_toolbox', 'u_chisel']) { const d = G.ITEM_BY_ID[id]; if (!d || !d.kit || d.slot !== 'kit') fail(`ITEMS ${id}: should be a bag tool (kit), not a pocket consumable`); }

// green / red numbers in descriptions (U.descHTML): gains must not show red, losses must not show green
if (G.U && G.U.descHTML) {
  const tones = (s) => [...G.U.descHTML(s).matchAll(/<b class="cd-n (up|dn)">([^<]*)<\/b>/g)].map((m) => m[1]).join(' ');
  const TONE = [
    ['脆化した敵の被ダメージ増加+10%（25%→35%）。', 'up'],
    ['8秒間その敵の被ダメージ+25%（ボスは+15%）', 'up up'],
    ['自分に付く属性の時間-50%、自分の身で起きた反応の被ダメージ-30%。', 'up up'],
    ['ナイフ：近接攻撃の間隔-15%\n斧：重撃の範囲+50%\n格闘：近接ダメージ+30%', 'up up up'],
    ['炎上と毒の被ダメージ-30%', 'up'],
    ['大ダメージを与え、8秒間その敵の被ダメージ+15%。', 'up'],
    ['与ダメージ+40%・最大HP-30%', 'up dn'],
    ['ダメージ+12%（シールドへのダメージ-40%）', 'up dn'],
    ['⚠ 代償：敵の攻撃間隔-20%', 'dn'],
    ['被ダメージ+10%', 'dn'],
  ];
  for (const [s, want] of TONE) { const got = tones(s); if (got !== want) fail(`descHTML colours "${s}" as ${got}, expected ${want}`); }
}

// ---- move speed in hand: the weight tiers (the plain knife = 1.00 is the top, no weapon by itself goes past it) ----
{
  const T = G.MOVE_TIER || {};
  const GUN = { smg: 0.95, pistol: 0.9, revolver: 0.9, nail: 0.9, rifle: 0.85, burst: 0.85, shotgun: 0.85, crossbow: 0.85, harpoon: 0.85, tesla: 0.85,
    dmr: 0.8, autoshotgun: 0.8, gl: 0.8, flame: 0.8, sniper: 0.75, rail: 0.75, rocket: 0.75, lmg: 0.75, minigun: 0.65 };
  const MEL = { light: 'm_basic fists m_knife m_kukri m_frost m_venom m_rapier m_midas', normal: 'm_machete m_katana m_ember m_kusanagi m_holy m_spear m_abyss',
    heavy: 'm_axe m_scythe m_devour m_woodshield m_buckler', vheavy: 'm_hammer m_thunder m_ram m_tower' };
  const MV = { light: 1.0, normal: 0.97, heavy: 0.94, vheavy: 0.9 };
  for (const [k, v] of Object.entries(MV)) if (T[k] !== v) fail(`MOVE_TIER.${k} is ${T[k]}, expected ${v}`);
  for (const [a, v] of Object.entries(GUN)) { const A = (G.WEAPON_ARCH || {})[a]; if (!A) fail(`no gun type ${a}`); else if (A.moveMul !== v) fail(`gun type ${a} moves x${A.moveMul}, its tier is x${v}`); }
  for (const a of Object.keys(G.WEAPON_ARCH || {})) if (!(a in GUN)) fail(`gun type ${a} is in no weight tier`);
  for (const w of G.WEAPONS || []) if (w.moveMul !== undefined && GUN[w.arch] !== undefined && w.moveMul !== GUN[w.arch]) fail(`${w.id} moves x${w.moveMul}, not its type's tier x${GUN[w.arch]}`);
  const want = {}; for (const [t, ids] of Object.entries(MEL)) for (const id of ids.split(' ')) want[id] = MV[t];
  for (const m of G.MELEE || []) { if (!(m.id in want)) fail(`melee ${m.id} is in no weight tier`); else if (m.moveMul !== want[m.id]) fail(`melee ${m.id} moves x${m.moveMul}, its tier is x${want[m.id]}`); }
  for (const m of G.MELEE || []) if (m.moveMul > 1) fail(`melee ${m.id} moves x${m.moveMul}: nothing in hand goes past the knife (1.00)`);
}

// ---- :has() asked of the page's root (see the head of this file) ----
{
  // (html / body / :root / #app with its classes or ids, then :has; or a :has that begins a selector, with nothing before it = any element)
  const ROOTHAS = [/(^|[\s,{}>~+(`'";])((?:html|body|:root|#app)(?:[.#[][^\s,{}>~+:]*)*):has\(/g, /(^|[,{}`'";(])\s*()(?=:has\()/g];
  // (a file still to be moved onto the marks by the one working on it: told, not failed, until then - js/coop/inspect.js, #coop-hall's
  // pointer rule, is to ask html.scr-up instead)
  const PENDING = new Set();
  const warn = (s) => console.log('WARN ' + s + ' (to be moved onto the marks)');
  const files = [];
  const walk = (dir) => { for (const e of fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true })) { const p = dir + '/' + e.name; if (e.isDirectory()) walk(p); else if (/\.(js|css)$/.test(e.name)) files.push(p); } };
  for (const d of ['js', 'css']) if (fs.existsSync(path.join(ROOT, d))) walk(d);
  for (const f of fs.readdirSync(ROOT)) if (/\.html$/.test(f)) files.push(f);
  for (const f of files) {
    const lines = fs.readFileSync(path.join(ROOT, f), 'utf8').split(/\r?\n/);
    lines.forEach((l, i) => { for (const re of ROOTHAS) { re.lastIndex = 0; let m; while ((m = re.exec(l))) { (PENDING.has(f) ? warn : fail)(`${f}:${i + 1} :has() asked of the page's root (${(m[2] || '*') + ':has('}) - the whole page restyled on every change; ask it of a nearer element`); re.lastIndex = m.index + m[0].length + 1; } } });
  }
}

for (const l of loadFails) fail('could not load ' + l);
for (const f of fails) console.log('FAIL ' + f);
console.log(`${total} entries in ${tables.length} tables checked`);
console.log(fails.length ? `\nDATA CHECK FAILED (${fails.length})` : '\nDATA CHECK PASSED');
process.exit(fails.length ? 1 : 0);
