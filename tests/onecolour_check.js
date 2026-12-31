'use strict';
// The sheet of what one is and the list of boons, in the new looks (js/statusui.js, js/classes.js perksHTML), with no page: the picture of
// every boon and of every secret art is one drawing of one colour. None is left as an emoji to be drawn in its own colours beside
// the others (a flame that is not of fire), none is two (an emoji made of two), none has no drawing.
//   node tests/onecolour_check.js
const { G, P, ...H } = require('./headless/game.js');
let bad = 0; const check = (ok, t) => { console.log((ok ? 'ok   ' : 'FAIL ') + t); if (!ok) bad++; };
try {
  P.cls = 'priest'; H.enter(H.area(1, 'combat', H.keys[0], 7)); P.resetRun();
  const N = G.NUI, I = G.Icons, asked = [], was = Object.getOwnPropertyDescriptor(N, 'on');
  Object.defineProperty(N, 'on', { value: true, configurable: true, writable: true });
  N.icon = (v, how) => { asked.push([v, how]); return '<svg></svg>'; };
  const drawn = (v) => { const s = String(v).replace(/\uFE0F/g, ''), k = I.has(s) ? s : I.keyOf(s); return !!k && I.has(k); };
  const EMO = /[\p{Extended_Pictographic}\ue000-\uf8ff\u200d]/u, slots = (h, c) => [...h.matchAll(new RegExp(`class="${c}"[^>]*>([\\s\\S]*?)</(?:div|span)>`, 'g'))].map((m) => m[1]);
  const look = (what, h, cls, names) => {
    const l = slots(h, cls), raw = names.filter((n, i) => l[i] === undefined || EMO.test(l[i].replace(/<span class="st">.*/, ''))), none = names.filter((n, i) => !asked[i] || asked[i][1] !== 'm' || !drawn(asked[i][0]));
    check(names.length && l.length === names.length && asked.length === names.length && !raw.length && !none.length, `${what}: ${l.length} of ${names.length} pictures${raw.length ? ', in their own colours: ' + raw.slice(0, 8).join(' ') : ''}${none.length ? ', no drawing: ' + none.slice(0, 8).join(' ') : ''}`); asked.length = 0;
  };
  for (const c of G.Classes.LIST) { const l = (G.Classes.PERKS[c.id] || []).flat(); asked.length = 0; look(c.name, G.Classes.perksHTML(c, [l[0].id], G.StatusUI.pic), 'cls-pk-ic', l.map((p) => p.name)); }
  const B = Object.values(G.BUFF_BY_ID); P.buffs.clear(); for (const b of B) P.buffs.set(b.id, 1); asked.length = 0;
  look('加護', G.StatusUI.boonsHTML(), 'bicon', B.map((b) => b.name)); P.buffs.clear();
  Object.defineProperty(N, 'on', { value: false, configurable: true, writable: true }); check(G.StatusUI.pic('🔥') === '🔥', 'the old looks: as they were');
  if (was) Object.defineProperty(N, 'on', was);
} catch (e) { console.log('FAIL ' + e.stack); bad++; } finally { console.log(bad ? `${bad} failed` : 'all ok'); process.exit(bad ? 1 : 0); }
