'use strict';
// The loading screen, and what is made ready behind it so that nothing of it is left for the play: how long it takes does not matter,
// a frame held in the middle of a fight does. game.js boot runs the parts in this order and tells how far each has come.
//   G.Load.at(id, k, next)  part `id` is k (0 - 1) done; next: how far it is once what begins now is done
//   G.Load.tally(root)      what is under `root` is being made ready: added to the counts on the screen (points, parts; the shaders are
//                          counted by the renderer, the sounds by L.sound)
//   G.Load.fields()        an area of every field a run can draw, its guardian's hall and the rooms on the way, made and drawn once each
//                          (game.js GM.bootArea), and what falls from their skies. Not any more at a start (pokobi, 2026-12-23: too long, and a
//                          run sees three fields of the eighteen): the hall makes the first ones ready while you stand in it (lobby.js), and
//                          each area what it needs behind its own black, however long that takes (game.js enterArea). Only where a page
//                          asks for it (window.ABYSS_FIELDS), to measure one way against the other
//   G.Load.sound()         every recording decoded, every written sound written (audio.js A.bootPrep)
//   G.Load.screens()       the bag's screen and the duel's, drawn once (the first area did it behind its black)
//   G.Load.full()          whether all of that is done here: not for a page that comes back into a run by itself, nor on a phone the fields
//                          (its memory), nor in the tests but those that ask (window.ABYSS_QUICK)
//   G.Load.ways            what else may send this page straight back into a run (functions: true, it does)
//   G.Load.done            the loading screen is over
(function () {
  const L = (G.Load = {});
  // (id, what the screen says, its share of the bar: about how many seconds of a start it takes. The kind of work only: a name of a place, a
  // foe or a thing here would tell what is still to be found)
  const PARTS = [
    ['tex', '素材', 3], ['gpu', '描画', 7], ['foe', 'モデル', 21], ['shape', '形状', 7], ['ui', '画面', 3], ['field', '地形', 43], ['snd', '音声', 3], ['font', '書体', 1],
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
  L.all = () => !!window.ABYSS_FIELDS;
  L.times = {}; // (how long each part took, ms: for the tests and the tuning of the shares above)
  let parts = null, cur = null, t0 = 0, shown = 0, next = 0, nextT = 0;
  const plan = () => PARTS.filter(([id]) => (id === 'field' ? L.all() && L.full() && !L.phone() && !L.lite() : id === 'snd' ? L.full() : true));
  // the counts: points, parts, shaders, sounds (what has been gone through) and as they stand on the screen, running up to it
  const LABEL = ['頂点', '部品', 'シェーダー', '音'], got = [0, 0, 0, 0], runs = [0, 0, 0, 0]; let cells = null, pct = 0, painted = 0;
  L.tally = function (root) {
    if (L.done || !root || !root.traverse) return;
    root.traverse((o) => { got[1]++; const g = o.geometry, p = g && g.attributes && g.attributes.position; if (p) got[0] += p.count * (o.isInstancedMesh ? o.count : 1); });
  };
  L.counts = () => got.slice();
  function paint(t) {
    if (L.done) return;
    requestAnimationFrame(paint);
    const dt = Math.min(0.1, Math.max(0, (t - painted) / 1000)); painted = t;
    const G0 = G.renderer && G.renderer.info.programs; if (G0) got[2] = Math.max(got[2], G0.length);
    // (between two marks the bar creeps on towards the next, ever slower, and never as far)
    const to = Math.max(shown, shown + (next - shown) * 0.9 * (1 - Math.exp(-Math.max(0, now() - nextT) / 5000)));
    pct = Math.max(pct, pct + (to - pct) * (1 - Math.exp(-dt / 0.25)));
    put(pct);
    for (let i = 0; i < got.length; i++) runs[i] += (got[i] - runs[i]) * (1 - Math.exp(-dt / 0.7));
    count(runs);
  }
  function put(k) {
    const f = $('ld-fill'), p = $('ld-pct');
    if (f) f.style.transform = `scaleX(${k.toFixed(4)})`;
    if (p) p.textContent = (Math.floor(k * 1000) / 10).toFixed(1) + '%';
  }
  function count(v) {
    const s = $('ld-sub'); if (!s) return;
    if (!cells) { s.textContent = ''; cells = LABEL.map((n) => { const e = document.createElement('span'), b = document.createElement('b'); e.append(n, b); s.append(e); return b; }); }
    cells.forEach((b, i) => { const x = Math.floor(v[i] + 0.01).toLocaleString('en-US'); if (b.textContent !== x) b.textContent = x; });
  }
  L.at = function (id, k, then) {
    if (L.done) return;
    if (!parts) parts = plan();
    const i = parts.findIndex((p) => p[0] === id); if (i < 0) return;
    if (cur !== id) { if (cur) L.times[cur] = Math.round(now() - t0); cur = id; t0 = now(); }
    const all = parts.reduce((a, p) => a + p[2], 0), was = parts.slice(0, i).reduce((a, p) => a + p[2], 0), mark = (x) => Math.min(1, (was + parts[i][2] * Math.max(0, Math.min(1, x || 0))) / all);
    shown = Math.max(shown, mark(k)); next = Math.max(shown, mark(then === undefined ? (k || 0) + 0.2 : then)); nextT = now(); // (never back)
    const n = $('ld-text'); if (n) n.textContent = `${parts[i][1]}を準備中（${i + 1}/${parts.length}）`;
    if (!painted) { painted = now(); count(got); requestAnimationFrame(paint); }
  };
  L.end = function () {
    if (cur) L.times[cur] = Math.round(now() - t0); cur = null; shown = 1; L.done = true;
    const n = $('ld-text'); if (n) n.textContent = '準備完了';
    put(1); count(got);
  };
  // the same, and the page let draw it before the work goes on (a page behind another draws no frames: it waits a moment, not for ever)
  L.step = function (id, k, then) {
    L.at(id, k, then);
    return new Promise((ok) => { let d = false; const f = () => { if (!d) { d = true; ok(); } }; requestAnimationFrame(() => setTimeout(f, 0)); setTimeout(f, 80); });
  };
  const limit = (p, ms) => Promise.race([p, new Promise((ok) => setTimeout(ok, ms))]);

  // ---------------- every field's shaders ----------------
  L.fields = async function () {
    const W = G.Warm, R = G.Run; if (!L.all() || !W || !W.field || !R || L.phone() || !L.full() || L.lite() || !idle()) return;
    const list = [...new Set([].concat(...R.TIERS))].filter((f) => R.isField(f) && !R.RETIRED.has(f) && G.Tex.BIOMES[f]);
    const GM = G.game, jobs = [];
    for (const f of list) jobs.push([f, 'combat'], [f, 'boss']);
    for (const k of ['shop', ...G.Areas.ROOMS]) jobs.push([list[0], k]);
    try {
      for (let i = 0; i < jobs.length; i++) {
        const [f, k] = jobs[i];
        await L.step('field', i / jobs.length, (i + 1) / jobs.length);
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
    await L.step('snd', 0);
    try { await limit(G.sfx.bootPrep((k, n) => { got[3] = Math.max(got[3], n); L.at('snd', k); }), 90000); } catch (e) { console.warn('preload sound', e); }
  };

  // ---------------- the screens over the play ----------------
  // The bag's asks for a run to show (invui.js): one of the hall's kind stands in for it, and is gone again
  L.screens = async function () {
    const GM = G.game, IU = G.InvUI; if (!L.full() || !GM || !idle()) return;
    if (IU && IU.ghost && G.player && !L.phone()) {
      await L.step('ui', 0.6);
      const own = { lobby: true, dev: true, coins: 0, coinsTotal: 0, kills: 0, startT: 0 }; if (!idle()) return; GM.run = own;
      try { await limit(IU.ghost(), 9000); GM._uiWarmed = true; } catch (e) { console.warn('preload bag', e); } finally { if (GM.run === own) GM.run = null; }
    }
    if (G.Duel && G.Duel.warm && idle()) {
      await L.step('ui', 0.8);
      try { await limit(G.Duel.warm(''), 6000); } catch (e) { console.warn('preload duel', e); }
    }
    if (G.Classes && G.Classes.warmView && !L.phone() && idle()) {
      await L.step('ui', 0.9);
      try { await limit(G.Classes.warmView(), 12000); } catch (e) { console.warn('preload classes', e); }
    }
  };
})();
