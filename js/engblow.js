'use strict';
// What a guardian's blow does to the machines of a 技師 (js/engineer.js) that stand in its way. It does not go for them: a swing, a rush or
// a blow on a piece of ground (bosses.js Boss.each, Boss.area) is looked at once more by its own shape, as if "the player" stood where the
// machine does, and the first blow that lands there is the machine's. Nothing of it after that blow is run - no throw, no grip, no sound.
// The machine has EB.PART of the damage, as one who stands beside whom the guardian goes for. A great foe (b.hu) goes for machines of itself.
(function () {
  const BS = G.bosses, EN = G.Engineer, C = G.combat, V = G.U.V;
  if (!BS || !EN) return;
  const EB = (G.EngBlow = { PART: 0.6, GAP: 0.25 }), HIT = {}, P = () => G.player;
  // (what a blow remembers of whom it looks at, kept for each machine apart: by its book o, the blow n of the move, and the point looked at)
  const BOOK = new WeakMap();
  const marks = (o, n, own, key) => {
    let m = BOOK.get(o); if (!m || m.n !== n) BOOK.set(o, (m = { n, by: new Map() }));
    let s = m.by.get(key); if (!s) m.by.set(key, (s = Object.assign({}, own)));
    return s;
  };
  // the points of it that are looked at: a fence and a wall are long
  const points = (m) => {
    if (!(m.len > 2)) return [0];
    const k = m.len / 2 - 0.4, n = Math.max(1, Math.round(k / 1.2)), r = []; for (let i = -n; i <= n; i++) r.push((k * i) / n); return r;
  };
  EB.look = function (b, area, fn, o, n, own, o2, own2) {
    if (!EN.list.length || b.dead || b.hu || EB.on || !EN.host() || !fn) return;
    const p = P(), y = area ? b.floorOf(99) : 0, st = { s: b._stood, x: b._sx, z: b._sz, a: b.aside };
    for (const m of EN.list.slice()) {
      if (m.foe || m.gone) continue;
      const c = Math.cos(m.yaw), s = Math.sin(m.yaw);
      for (const [i, q] of points(m).entries()) {
        const hit = one(b, p, V(m.pos.x + c * q, m.pos.y + 0.02, m.pos.z - s * q), area, y, fn, o && own ? [[o, own, n || 0], ...(o2 && own2 ? [[o2, own2, 0]] : [])] : [], m.id + ':' + i);
        b._stood = st.s; b._sx = st.x; b._sz = st.z; b.aside = st.a;
        if (hit === null) continue;
        // (struck: the blow is over for all of it, and an ill-kept book does not strike it each frame)
        if (o && own) for (let j = 0; j < points(m).length; j++) if (j !== i) Object.assign(marks(o, n || 0, own, m.id + ':' + j), marks(o, n || 0, own, m.id + ':' + i));
        const t = G.game.time; if (o && t - (m._ebT === undefined ? -9 : m._ebT) < EB.GAP && m._ebO === o && t >= m._ebT) break;
        m._ebT = t; m._ebO = o;
        EN.hurt(m, hit * EB.PART); break;
      }
    }
  };
  // the damage of the blow that lands at the spot, or null
  function one(b, p, at, area, y, fn, books, key) {
    const was = books.map(([o, own]) => { const w = {}; for (const k in own) w[k] = o[k]; return w; });
    const mine = books.map(([o, own, n]) => { const s = marks(o, n, own, key); for (const k in own) o[k] = s[k]; return s; });
    const sh = Object.prototype.hasOwnProperty.call(p, 'addShake'), sh0 = p.addShake, g = p.grounded, cr = p.crouching, hp = Object.prototype.hasOwnProperty.call(b, 'hurtPlayer') ? b.hurtPlayer : null, back = C.standIn(at, null);
    let dmg = null; EB.on = true; b._sx = NaN; p.grounded = true; p.crouching = false; p.addShake = () => {}; if (area) b.aside = { y };
    b.hurtPlayer = (d) => { dmg = d * b.dmgScale * (C.ENEMY_DMG || 1); throw HIT; };
    try { fn(); } catch (e) { if (e !== HIT) throw e; } finally {
      if (hp) b.hurtPlayer = hp; else delete b.hurtPlayer;
      EB.on = false; p.grounded = g; p.crouching = cr; if (sh) p.addShake = sh0; else delete p.addShake; back();
      books.forEach(([o, own], i) => {
        const s = mine[i]; let any = false; for (const k in own) { if (o[k] !== s[k]) any = true; s[k] = o[k]; }
        if (dmg !== null && !any) for (const k in own) if (own[k] === false && s[k] === false) s[k] = true; // (it marks them after the blow: that was cut short)
        for (const k in own) o[k] = was[i][k];
      });
    }
    return dmg;
  }
})();
