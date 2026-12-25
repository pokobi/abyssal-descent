'use strict';
// The three data resets (js/util.js G.save.reset, js/meta.js) against what their screen says of them (js/ui.js UI.resetData). No browser.
//   - every key the scripts keep in the browser's storage is one of the list below: a new one fails here until it is decided whether a
//     reset takes it, and, where the player would miss it or wonder at it, whether the screen says so
//   - each reset takes what it should and leaves the rest
//   - the screen's words: what is named as gone is gone, what is named as staying stays
//   node tests/reset_check.js            (exit code 0 = all fine)
const fs = require('fs'), vm = require('vm'), path = require('path');
const ROOT = path.join(__dirname, '..');
const fails = [], check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
const SAVE = 'abyssal_descent_save_v1';
// key: what it is, and which resets take it (s: the settings alone, p: the progress alone, a: all of it)
const KEYS = {
  [SAVE]: 'the save (its parts: below)',
  abyss_run_v1: 'pa: the run kept in slot 1', abyss_run_v1_s2: 'pa: slot 2', abyss_run_v1_s3: 'pa: slot 3', abyss_hallkit_v1: "pa: the hall's kits",
  abyss_friends_v1: ": the friends: code, list, records, blocked, who may come in", abyss_coop_name: ': the name others see',
  abyss_coop_room: ': the difficulty of a room opened by its address (no screen shows it)', abyss_coop_mark: ': who is in the run under way (nothing without that run)',
  abyss_ctxloss: ': when the graphics last failed', abyss_gfxsafe: ': the drawing kept lighter after such failures', abyss_bootlite: ': the start kept lighter for two weeks after a page that ran out',
  abyss_dev_field_v1: ": the developer's pick of a field", abyss_dev_vsbot_v1: ": the developer's bout with the computer",
  abyssal_descent_coop_v1: ': the old key, taken in and removed as the page opens',
};
// the parts of the save
const PARTS = { settings: 'sa', codex: 'pa', records: 'pa', runlog: 'pa', meta: 'pa', guide: 'a', armory: 'a', armStars: 'a', armTag: 'a', extraLv: 'a', lastFields: 'a', noPick: 'a', lobbyOrder: 'a' };

// ---- the keys in the scripts ----
const files = []; for (const d of ['js', 'js/coop']) for (const f of fs.readdirSync(path.join(ROOT, d))) if (f.endsWith('.js')) files.push(d + '/' + f);
const found = new Map();
for (const f of files) for (const line of fs.readFileSync(path.join(ROOT, f), 'utf8').split('\n')) {
  if (/^\s*\/\//.test(line)) continue;
  for (const m of line.matchAll(/'(abyss(?:al_descent)?_[a-z0-9_]+)'/g)) if (/KEY|LOG|SAFE|LITE|MARK|OLD|RESUME|localStorage|runKey/.test(line)) found.set(m[1], f);
}
// (kept for this tab alone: they go with it)
const TAB = ['abyss_ctxresume', 'abyss_coop_back', 'abyss_coop_pid', 'abyss_autorj', 'abyss_rjver', 'abyss_hall_say'];
const odd = [...found].filter(([k]) => !(k in KEYS) && !TAB.includes(k) && k !== 'abyss_run_v1_s' && k !== 'abyssal_descent_run_');
check(found.size > 10 && !odd.length, `the storage's keys are all known (${found.size})${odd.length ? ' - new: ' + odd.map((o) => o.join(' in ')).join(', ') : ''}`);

// ---- the resets themselves ----
const nothing = () => { const p = new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : k === Symbol.iterator ? function* () {} : k === 'then' ? undefined : k in t && k !== 'name' && k !== 'length' ? t[k] : p), set: (t, k, v) => { t[k] = v; return true; }, apply: () => p, construct: () => p }); return p; };
function after(what) {
  const S = new Map(), store = { getItem: (k) => (S.has(k) ? S.get(k) : null), setItem: (k, v) => S.set(k, String(v)), removeItem: (k) => S.delete(k) };
  for (const k in KEYS) if (k !== SAVE && k !== 'abyssal_descent_coop_v1') S.set(k, '{"v":1}');
  S.set(SAVE, JSON.stringify({ settings: { sens: 2.2, volume: 0.1, quality: 'low', keys: { jump: ['KeyP', null] }, mLayout: { fire: { s: 2 } }, hallSlot: 2, lastClass: 'heavy' }, codex: { enemies: { rat: 3 } }, records: { bestArea: 9, runs: 4, clears: { normal: 2 } },
    runlog: { v: 1, best: { normal: { blade: { t: 900, at: 1 } } }, recent: {}, last: null }, meta: { rev: 3, got: 500, pts: 100, buy: { hp: 1 }, seeded: true }, guide: { quiet: true }, armory: { by: { blade: {} } }, armStars: { heavy: ['x'] }, armTag: 5, extraLv: 3, lastFields: ['mine'], noPick: { a: 1 }, lobbyOrder: { a: 1 } }));
  const ctx = { THREE: nothing(), document: nothing(), console, Math, JSON, localStorage: store, sessionStorage: { getItem: () => null, setItem() {}, removeItem() {} }, navigator: { userAgent: '' }, location: { search: '', hostname: 'localhost' }, performance: { now: () => 0 }, setTimeout() {}, clearTimeout() {}, setInterval() {}, clearInterval() {}, addEventListener() {}, removeEventListener() {}, requestAnimationFrame() {}, innerWidth: 1280, innerHeight: 720 };
  ctx.window = ctx; vm.createContext(ctx);
  const load = (f) => vm.runInContext(fs.readFileSync(path.join(ROOT, 'js', f + '.js'), 'utf8'), ctx, { filename: 'js/' + f + '.js' });
  load('util'); load('runclock');
  const G = ctx.G; for (const k of ['Run', 'Classes', 'player', 'ui', 'game', 'combat']) if (!G[k]) G[k] = nothing();
  load('meta');
  G.save.reset(what);
  return { S, d: JSON.parse(S.get(SAVE)) };
}
const was = { sens: 2.2 };
for (const [what, ch, name] of [['settings', 's', '設定のみ'], ['progress', 'p', 'プレイ進捗のみ'], ['all', 'a', '全て']]) {
  const { S, d } = after(what), bad = [];
  for (const k in KEYS) if (k !== SAVE && k !== 'abyssal_descent_coop_v1') { const goes = KEYS[k].split(':')[0].includes(ch); if (S.has(k) === goes) bad.push(`${k} ${goes ? 'left' : 'gone'}`); }
  const gone = { settings: d.settings.sens !== was.sens && !d.settings.keys && !d.settings.mLayout, codex: !d.codex.enemies.rat, records: !d.records.bestArea && !d.records.runs && !d.records.clears, meta: !d.meta.got && !(d.meta.buy && d.meta.buy.hp) };
  for (const k in PARTS) { const g = k in gone ? gone[k] : d[k] === undefined, goes = PARTS[k].includes(ch); if (g !== goes) bad.push(`${k} ${goes ? 'left' : 'gone'}`); }
  check(!bad.length, `${name}: takes and leaves what it should${bad.length ? ' - ' + bad.join(', ') : ''}`);
}

// ---- what the screen says ----
const ui = fs.readFileSync(path.join(ROOT, 'js', 'ui.js'), 'utf8'), say = {};
for (const m of (ui.match(/UI\.resetData = [\s\S]*?\n {4}\};/) || [''])[0].matchAll(/^\s+(\w+): \['([^']*)', '([^']*)'\]/gm)) say[m[1]] = m[3];
check(say.settings && say.progress && say.all, 'the three texts are found');
const stays = (t) => ((t || '').match(/[^。]*残ります/) || [''])[0];
check(/プレイ進捗/.test(stays(say.settings)) && /フレンド/.test(stays(say.settings)), `設定のみ: the progress and the friends stay (${stays(say.settings)})`);
check(/設定/.test(stays(say.progress)) && /フレンド/.test(stays(say.progress)), `プレイ進捗のみ: the settings and the friends stay (${stays(say.progress)})`);
check(/名前/.test(stays(say.all)) && /フレンド/.test(stays(say.all)) && !/設定|進捗/.test(stays(say.all)) && !/初回/.test(say.all), `全て: the name and the friends stay, not called a first start (${say.all})`);
console.log(fails.length ? `${fails.length} failed` : 'all fine'); process.exit(fails.length ? 1 : 0);
