'use strict';
// The loading screen, and what is made ready behind it so that nothing of it is left for the play: how long it takes does not matter,
// a frame held in the middle of a fight does. game.js boot runs the parts in this order and tells how far each has come.
//   G.Load.at(id, k, sub)  part `id` is k (0 - 1) done; sub: what of it is being made now
//   G.Load.fields()        an area of every field a run can draw, its guardian's hall and the rooms on the way, made and drawn once each
//                          (game.js GM.bootArea), and what falls from their skies
//   G.Load.sound()         every recording decoded, every written sound written (audio.js A.bootPrep)
//   G.Load.screens()       the bag's screen and the duel's, drawn once (the first area did it behind its black)
//   G.Load.full()          whether all of that is done here: not for a page that comes back into a run by itself, nor on a phone the fields
//                          (its memory), nor in the tests but those that ask (window.ABYSS_QUICK)
//   G.Load.ways            what else may send this page straight back into a run (functions: true, it does)
//   G.Load.done            the loading screen is over
(function () {
  const L = (G.Load = {});
  // (id, what the screen says, its share of the bar: about how many seconds of a start it takes)
  const PARTS = [
    ['tex', '質感', 3], ['gpu', '描画の土台', 7], ['foe', '敵と武器の描画', 21], ['shape', '像と防具の造形', 7], ['ui', '画面の描画', 3], ['field', 'フィールドの描画', 43], ['snd', '音', 3], ['font', '書体', 1],
  ];
  const now = () => performance.now(), $ = (id) => document.getElementById(id);
  L.full = () => !window.ABYSS_QUICK && !L.back;
  L.ways = []; L.done = false;
  // (the picture was lost while the fields were being made: too much for this machine. Left out for the next while, js/game.js ctxReload)
  const LITE = 'abyss_bootlite', LITE_FOR = 14 * 86400000;
  L.lite = () => { try { return Date.now() - (+localStorage.getItem(LITE) || 0) < LITE_FOR; } catch (e) { return false; } };
  L.tooMuch = () => { if (cur === 'field') try { localStorage.setItem(LITE, String(Date.now())); } catch (e) { /* tried again then */ } };
  // (nothing of it goes on once a run is under way, or its world would be put away for a field's)
  const idle = () => { const g = G.game; return !g.run && g.state === 'title'; };
  L.phone = () => !!window.G_MOBILE;
  L.times = {}; // (how long each part took, ms: for the tests and the tuning of the shares above)
  let parts = null, cur = null, t0 = 0, shown = 0;
  const plan = () => PARTS.filter(([id]) => (id === 'field' ? L.full() && !L.phone() && !L.lite() : id === 'snd' ? L.full() : true));
  L.at = function (id, k, sub) {
    if (!parts) parts = plan();
    const i = parts.findIndex((p) => p[0] === id); if (i < 0) return;
    if (cur !== id) { if (cur) L.times[cur] = Math.round(now() - t0); cur = id; t0 = now(); }
    const all = parts.reduce((a, p) => a + p[2], 0), was = parts.slice(0, i).reduce((a, p) => a + p[2], 0);
    shown = Math.max(shown, Math.min(1, (was + parts[i][2] * Math.max(0, Math.min(1, k || 0))) / all)); // (never back)
    const f = $('ld-fill'), n = $('ld-text'), s = $('ld-sub'), p = $('ld-pct');
    if (f) f.style.transform = `scaleX(${shown.toFixed(4)})`;
    if (n) n.textContent = `${parts[i][1]}を準備中（${i + 1}/${parts.length}）`;
    if (s) s.textContent = sub || '';
    if (p) p.textContent = Math.floor(shown * 100) + '%';
  };
  L.end = function () {
    if (cur) L.times[cur] = Math.round(now() - t0); cur = null; shown = 1; L.done = true;
    const f = $('ld-fill'), n = $('ld-text'), s = $('ld-sub'), p = $('ld-pct');
    if (f) f.style.transform = 'scaleX(1)'; if (n) n.textContent = '準備完了'; if (s) s.textContent = ''; if (p) p.textContent = '100%';
  };
  // the same, and the page let draw it before the work goes on (a page behind another draws no frames: it waits a moment, not for ever)
  L.step = function (id, k, sub) {
    L.at(id, k, sub);
    return new Promise((ok) => { let d = false; const f = () => { if (!d) { d = true; ok(); } }; requestAnimationFrame(() => setTimeout(f, 0)); setTimeout(f, 80); });
  };
  const limit = (p, ms) => Promise.race([p, new Promise((ok) => setTimeout(ok, ms))]);

  // ---------------- every field's shaders ----------------
  L.fields = async function () {
    const W = G.Warm, R = G.Run; if (!W || !W.field || !R || L.phone() || !L.full() || L.lite() || !idle()) return;
    const list = [...new Set([].concat(...R.TIERS))].filter((f) => R.isField(f) && !R.RETIRED.has(f) && G.Tex.BIOMES[f]);
    const GM = G.game, T = G.Areas.TYPES, name = (f) => G.Tex.BIOMES[f].name, jobs = [];
    for (const f of list) jobs.push([f, 'combat', name(f)], [f, 'boss', name(f) + '　守護者の間']);
    for (const k of ['shop', ...G.Areas.ROOMS]) jobs.push([list[0], k, (T[k] || {}).name || k]);
    try {
      for (let i = 0; i < jobs.length; i++) {
        const [f, k, sub] = jobs[i];
        await L.step('field', i / jobs.length, `${sub}（${i + 1}/${jobs.length}）`);
        if (!idle()) return;
        try { await GM.bootArea(f, k); if (k === 'combat' && idle() && G.Sky && G.Sky.warm) await G.Sky.warm(f); } catch (e) { console.warn('preload field', f, k, e); }
      }
    } finally { if (idle()) GM.bootAreaEnd(); }
    await W.worldAsync(20000);
    L.at('field', 1);
  };

  // ---------------- the sound ----------------
  L.sound = async function () {
    if (!L.full() || !G.sfx.bootPrep) return;
    await L.step('snd', 0, '');
    try { await limit(G.sfx.bootPrep((k, sub) => L.at('snd', k, sub)), 90000); } catch (e) { console.warn('preload sound', e); }
  };

  // ---------------- the screens over the play ----------------
  // The bag's asks for a run to show (invui.js): one of the hall's kind stands in for it, and is gone again
  L.screens = async function () {
    const GM = G.game, IU = G.InvUI; if (!L.full() || !GM || !idle()) return;
    if (IU && IU.ghost && G.player && !L.phone()) {
      await L.step('ui', 0.6, '持ち物');
      const own = { lobby: true, dev: true, coins: 0, coinsTotal: 0, kills: 0, startT: 0 }; if (!idle()) return; GM.run = own;
      try { await limit(IU.ghost(), 9000); GM._uiWarmed = true; } catch (e) { console.warn('preload bag', e); } finally { if (GM.run === own) GM.run = null; }
    }
    if (G.Duel && G.Duel.warm && idle()) {
      await L.step('ui', 0.9, '決闘');
      try { await limit(G.Duel.warm(''), 6000); } catch (e) { console.warn('preload duel', e); }
    }
  };
})();
