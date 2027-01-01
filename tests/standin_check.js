'use strict';
// An ability that fires something of its own stands in the weapon's place in every HUD (js/weapons.js W.standIns). Whoever takes the trigger
// from the gun in hand for as long as it lasts has to be on that list, or to be named here with the reason why not.
//   node tests/standin_check.js
const fs = require('fs'), path = require('path'), H = require('./headless/game.js'), G = H.G, W = G.weapons;
let bad = 0; const check = (ok, t) => { console.log((ok ? 'ok   ' : 'FAIL ') + t); if (!ok) bad++; };
const ids = W.standIns.map((q) => q.id);
check(['robot', 'bomb', 'breach'].every((k) => ids.includes(k)) && new Set(ids).size === ids.length, `on the list: ${ids.join(', ')}`);
for (const q of W.standIns) check(typeof q.on === 'function' && !q.on() && !!q.name() && !!q.icon(), `${q.id}: a name, an icon, and off until it runs`);
const B = W.standIns.find((q) => q.id === 'bomb'), D = G.WEAPON_BY_ID.pa_pod;
check(!!D && !G.WEAPONS.includes(D) && typeof B.gun === 'function', '爆撃: an arm of its own in the hands, in no shop and no codex');
check(W.standIn() === null, 'nothing stands in while none of them runs');
// who swallows the trigger (the mouse set to false around the weapons' own update), or hands it to rounds of its own (W.rapidLeft)
const OK = { 'weapons.js': '連続射撃: the gun in hand fires them, its name stays', 'skillcast.js': 'held to be placed or aimed: told over the row of skills', 'engrobot.js': 'robot', 'para.js': 'bomb', 'ultimates.js': 'breach; the flare in the hand is told over the row of skills',
  'arrival.js': 'the lift down: nothing fires', 'grenhold.js': 'told over the row of skills', 'wallaim.js': 'told over the row of skills' };
const dir = path.join(__dirname, '..', 'js'), TAKES = /(?:mouse|mpressed)\[0\]\s*=[^;=]*false|W\.rapidLeft\s*=(?!=)/;
for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.js') && !/^(input|mobile|tutorial)/.test(x))) if (TAKES.test(fs.readFileSync(path.join(dir, f), 'utf8'))) check(!!OK[f], `${f} takes the trigger: ${OK[f] || 'put it on W.standIns, or name it here'}`);
for (const f of ['nuihud.js', 'mobilehud.js', 'ui.js']) check(/standIn\(\)/.test(fs.readFileSync(path.join(dir, f), 'utf8')), `${f} asks for it`);
console.log(bad ? bad + ' FAILED' : 'all ok'); process.exit(bad ? 1 : 0);
