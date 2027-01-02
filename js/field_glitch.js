'use strict';
// 壊れた世界 (glitch, the abyss), on a framework of its own: a place nobody finished. Broad slabs hang over nothing, each laid with a ground of
// its own (flags, boards, moss, tiles) that gives out into the bare grid it was to be built on; walls stand in pieces, some of them off the
// ground; here and there the wrong picture lies on the right place. What everything is filled with shows red where it is broken off.
// The field's one device: some of the plates between the slabs go out and come back on a clock that never changes (F.tickMovers, the same on
// every screen: coop/sync.js 'mv'). No place needs them; every gate is reached over ground that stays.
//
// ---- わざと崩した所の一覧（ここに無い欠けは本物の不具合）
//  名前            場所の決まり                                             当たり
//  升目の下地      床・壁の縁から1〜3m、床のところどころ（glGrid）          床・壁そのもの
//  粗い床          床の一部だけ絵が粗い升（glLow）                          床そのもの
//  貼り間違い      床と壁の四角い一画に別の物の絵（壁紙・瓦・大きすぎる石） 床・壁そのもの（平ら。段は無い）
//  赤い断面        床の縁・壁の割れ口・柱の継ぎ目（glCore）                 床・壁そのもの
//  床の張り出し    床の縁から0.5〜1m出た四角（plan の jut）                 あり（乗れる）
//  床の下の段      大きい床の裏にぶら下がる四角い塊                         あり（上は床で塞がる）
//  浮いた壁        床から2.5m以上離れて浮く壁片（下をくぐれる）             あり（弾も止まる。上には立てない skyCap）
//  ずれた柱        途中の段が横に0.3mずれた柱                               段ごとにあり（見た目どおり）
//  重なった長椅子  同じ長椅子が少しずつずれて3つ                            あり（座面と背の2段）
//  途切れた階段    5段で終わる階段                                          段ごとにあり（1.25m、乗れる）
//  床の外の破片    床から4m以上離れて浮く壁・階段・塊                       あり（上には立てない skyCap）
//  消える足場      水色の板。明るい縁は残り時間                             在る間だけあり。消えている間は縁の細い線だけが残り、当たりは無い
//  抜け落ちる板    消える足場が消えてから0.4秒落ちていく板                  なし（落ちていく絵）
//  宙の光の立方体  門の上・棚の下・広間の上                                あり（頭より上。上には立てない）
//  床の縁の小さな欠片  床の縁の外と床の上の数cm〜25cmの四角（重なって通れる）   なし
//  一色の床・壁      絵の無い一色の面（glFlat）、升目の芝（glLawn）、線のずれた道路（glRoad）、空の絵の壁（glSky）   床・壁そのもの
//  線だけの家        四隅の柱と梁と屋根の線だけ。中を歩ける                   柱と梁はあり（見た目どおり）、屋根の線は上に立てない所
//  裏返しの部屋      外に壁紙、中は一色。壁から机が生える（2.1mより上）       壁も机もあり
//  横倒しの階段      1.25mの高さで横に寝た階段                                段ごとにあり
//  止まった水        落ちる途中の水の柱と跳ねた粒                             柱だけあり。粒（数cm）となめらかな裾はなし
//  宙の椅子・扉・小さな家  床から14m以上。数秒ごとに位置が飛ぶ                なし
//  見つからない絵    床・壁の一画の紫と黒の市松（glMiss）                     床・壁そのもの
//  引き伸ばした絵    床・壁の一画の色の帯（glSmear）                          床・壁そのもの
//  区画ごとの時刻    床1枚ごとに光の色が違う。境目は床の縁で真っすぐ          －
//  空の板            床から300m以上先。継ぎ目で昼・夕・夜・海・煉瓦に切り替わる、傾く、抜けて奥の暗い升目が見える   なし（届かない）
//  四角い太陽と月    同じ物が跳ねた跡のとおりに並ぶ                           なし（届かない）
//  逆さの町          門の奥の高さ120m以上にぶら下がる                         なし（届かない）
//  並んだ家・木・扉・椅子・街灯・人の形  床の縁から50m以上先。大きさ違い、絵の抜けた物、時々位置が飛ぶ物がある     なし（届かない）
//  伸びた面          遠くの家から出る長い三角の面。床の上では高さ72m以上      なし（届かない）
//  昇る雨            雨粒と粒が下から上へ動く                                 なし
//  遠い地面          46m下の大きな四角の地面。真下は暗い                      なし（届かない）
(function () {
  const LG = G.LevelGen, H = LG._, F = G.FieldGen, FB = F._, U = G.U;
  const GL = (G.Glitch = {});
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const T0 = G.Backroom.T, MM = T0.MM, quad = T0.quad;
  const noop = () => {}, PI = Math.PI, TAU = PI * 2;
  // a number from 0 to 1 by place (the field's dice are not thrown for looks)
  const hsh = (x, z, k) => { let h = Math.imul(Math.round(x * 97) | 0, 374761393) ^ Math.imul(Math.round(z * 89) | 0, 668265263) ^ Math.imul((k | 0) + 1, 1442695041); h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; h = Math.imul(h, 2246822519); h ^= h >>> 13; return (h >>> 0) / 4294967296; };
  const mul = (c, k) => [c[0] * k, c[1] * k, c[2] * k], tin = (a, b) => [a[0] * b[0], a[1] * b[1], a[2] * b[2]], lerp = (a, b, t) => a + (b - a) * t, cl = (v, a, b) => (v < a ? a : v > b ? b : v), ss = (a, b, v) => { const t = cl((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const wav = (x, y, k) => Math.sin(x * 1.31 + 2.1 * Math.sin(y * 0.73 + k)) * 0.5 + Math.sin(y * 1.17 + x * 0.57 + k * 1.7) * 0.5;

  // ================================================================ the look of the place
  // (a white sun behind you as you look to the gates, violet in every shade: no hour of any day. The sky itself is the field's own, below; the
  // colours of `sky` stand for it where only colours are asked for)
  G.Tex.BIOMES.glitch = { name: '壊れた世界', stone: '#8d8672', stone2: '#6f7468', floor: '#8a8474', trim: '#a39a80', rock: '#5c6460', wood: '#80603e', fog: '#8b7cb4', fogD: 0.0115, hemiS: '#b4a4f4', hemiG: '#96607e', amb: 0.60, moon: '#fff0d8', moonI: 1.95, torch: '#d8f0e0', cloth: '#7a3450', accent: 'rocks', outdoor: 'glitch', sky: ['#2a3f9e', '#b04a9a', '#f0a468'], sunDir: [0.46, 0.52, 0.5], sunCol: [1.0, 0.9, 0.74], stars: false, mtnCol: 0x4a625e, leaf: 0x5f7038 };
  if (G.Run && G.Run.NO_BLUE) G.Run.NO_BLUE.add('glitch');   // (its red and its pale blue each mean something here)
  // (what the plates of the sky show goes by the weather too: BAG, below)
  { const S = G.Sky, dot = { kind: 'dot', roof: true, col: 0xe8dcff, a: 0.5, sway: 0.25, size: 0.05, max: 7, tone: 0.3 }, rain = { kind: 'rain', n: 1200, col: 0xb8c4e8, a: 0.34, vel: [0.8, 17, 0.5], len: 0.8, splash: 150 };
    // (specks that rise: crumbs of the ground going up, slowly. The rain goes up as well)
    const few = Object.assign({}, dot, { n: 300, vel: [0.1, 0.5, 0.05] }), many = Object.assign({}, dot, { n: 700, col: 0xffd8a0, vel: [0.5, 0.9, 0.2] }), no = [0, 0, 0, 0, 0.5, 1, 0];
    if (S && S.V) S.V.glitch = [
      { id: 'pale', name: '薄日', w: 4, p: [few], cl: no },
      { id: 'dust', name: '舞い上がる砂', w: 2.5, fogD: 1.35, fog: '#b07a50', k: 0.6, hemiS: '#ffb070', moonI: 0.85, p: [many], cl: no },
      { id: 'rain', name: '昇る雨', w: 2, fogD: 1.45, fog: '#3f6a8c', k: 0.65, hemiS: '#7cc0ff', amb: 1.06, moonI: 0.6, sky: ['#10384e', '#2a6a80', '#7fb0b8'], sunK: 0.3, p: [rain], el: 'water', cl: no },
      { id: 'late', name: '夕闇', w: 1.5, moon: '#ff9c8c', fog: '#4a3c8c', k: 0.65, moonI: 0.72, amb: 1.1, hemiS: '#8c8cff', sky: ['#0c1440', '#3a2c78', '#d06060'], sunCol: [1.0, 0.56, 0.36], sunK: 0.5, p: [few], cl: no },
    ]; }

  // ---------------------------------------------------------------- surfaces (baked on the GPU by gfx.js, X.tex)
  const HD = '\nvoid mat(vec2 uv, out float h, out vec3 col, out float rough, out float metal){\n  ';
  // flags, moss in their joints (4 m): the same words for the whole picture and for the one in coarse squares
  const FLAGS = `float d, id; vec2 lp; ashlar(uv, 6., 5., 4., d, id, lp); float n1 = fbm(uv, 4., 1.), n2 = fbm(uv, 26., 2.), n3 = vnoise(uv * 420., 420., 3.), jt = smoothstep(.0052, .0022, d + (n2 - .5) * .003), ch = smoothstep(.016, .003, d) * smoothstep(.50, .66, fbm(uv, 17., 4.)), ms = smoothstep(.50, .70, fbm(uv, 6., 5.) + (n2 - .5) * .3);
  vec3 c = mix(vec3(.43, .42, .50), vec3(.72, .71, .79), clamp(id * .55 + n1 * .35 + (n2 - .5) * .5, 0., 1.)) * (.93 + (n3 - .5) * .12); c *= 1. - ch * .22; c = mix(c, vec3(.17, .15, .24), jt * .8); c = mix(c, vec3(.50, .40, .66), ms * (.14 + jt * .4)); c *= 1. - smoothstep(.56, .8, fbm(uv, 3., 6.)) * .24;
  `;
  const SURF = {
    // the ground nothing was built on: a grid of metres and of quarters, a small cross at every metre, rubbed, dusty, cracked (4 m)
    glGrid: [1024, 0.9, HD + `vec2 m = uv * 4., f = abs(fract(m + .5) - .5), f2 = abs(fract(m * 4. + .5) - .5) * .25, k = mod(floor(m), 4.); float e = hash12(k + 3.), n1 = fbm(uv, 4., 1.), n2 = fbm(uv, 24., 2.), n3 = vnoise(uv * 440., 440., 3.), rub = .35 + .65 * smoothstep(.36, .60, n2 * .6 + n1 * .4);
  float l1 = smoothstep(.017, .009, min(f.x, f.y)) * rub, l2 = smoothstep(.0062, .0030, min(f2.x, f2.y)) * rub * (1. - l1), cr = smoothstep(.016, .010, min(f.x, f.y)) * step(max(f.x, f.y), .095), dirt = smoothstep(.50, .76, fbm(uv, 3., 5.) + (n2 - .5) * .2), ck = smoothstep(.988, .999, 1. - abs(fbm(uv + (n1 - .5) * .15, 3., 8.) * 2. - 1.)) * smoothstep(.5, .6, fbm(uv, 3., 9.)), pit = smoothstep(.13, .07, voro(uv, 60., 7.).x) * smoothstep(.5, .7, fbm(uv, 6., 6.));
  vec3 c = mix(vec3(.50, .50, .55), vec3(.68, .67, .72), clamp(e * .42 + n1 * .5 + (n2 - .5) * .35, 0., 1.)) * (.94 + (n3 - .5) * .09); c = mix(c, vec3(.17, .15, .24), l1 * .74); c = mix(c, vec3(.28, .26, .36), l2 * .36); c = mix(c, vec3(.80, .83, .74), cr * .62 * rub); c = mix(c, vec3(.40, .37, .46), dirt * .3); c *= 1. - ck * .5; c *= 1. - pit * .35;
  h = .5 - l1 * .26 - l2 * .07 - ck * .3 - pit * .2 + (n2 - .5) * .14; col = S(c); rough = .84 + dirt * .1 - l1 * .1; metal = 0.;
}`],
    glStone: [1024, 1.5, HD + FLAGS + `h = .55 + (id - .5) * .16 - jt * .5 - ch * .2 + (n2 - .5) * .16 + ms * .06; col = S(c); rough = .88 + ms * .08; metal = 0.;
}`],
    // the same flags in squares of an eighth of a metre
    glLow: [512, 0.5, HD + `vec2 u0 = uv; uv = (floor(uv * 32.) + .5) / 32.; ` + FLAGS + `vec2 g = abs(fract(u0 * 32.) - .5); float sq = smoothstep(.44, .5, max(g.x, g.y)); float lm = dot(c, vec3(.33)); c *= (floor(lm * 11. + .5) / 11.) / max(lm, .01); c *= 1. - sq * .10; h = .5 + (c.g - .5) * .25 - sq * .1; col = S(c); rough = .9; metal = 0.;
}`],
    // bricks, lime between them, soot and bloom (2 m)
    glBrick: [1024, 1.5, HD + `vec2 p = uv * vec2(8., 24.); float r = floor(p.y); p.x += mod(r, 2.) * .5; vec2 k = vec2(mod(floor(p.x), 8.), mod(r, 24.)), f = fract(p), q = min(f, 1. - f) * vec2(.25, .0833); float e = hash12(k + 2.), e2 = hash12(k + 11.), n1 = fbm(uv, 3., 1.), n2 = fbm(uv, 34., 2.), n3 = vnoise(uv * 420., 420., 3.), d = min(q.x, q.y) + (n2 - .5) * .006, mo = smoothstep(.0085, .0045, d), sp = smoothstep(.70, .80, fbm(uv, 14., 4.));
  vec3 c = mix(vec3(.36, .17, .125), vec3(.60, .32, .22), clamp(e * .7 + (n2 - .5) * .6 + .1, 0., 1.)); c = mix(c, vec3(.26, .17, .16), step(.86, e2) * .7); c *= .92 + (n3 - .5) * .16; c = mix(c, vec3(.52, .49, .42) * (.85 + n2 * .3), mo); c = mix(c, vec3(.66, .63, .56), smoothstep(.56, .78, fbm(uv, 5., 5.)) * .3); c *= 1. - smoothstep(.5, .8, n1) * .3; c = mix(c, c * .55, sp * (1. - mo) * .6);
  h = .62 + (e - .5) * .14 - mo * .42 - sp * .2 + (n2 - .5) * .14; col = S(c); rough = .9; metal = 0.;
}`],
    // boards of a floor, a fifth of a metre each, worn and split (2 m, along v)
    glWood: [1024, 1.1, HD + `float x = uv.x * 10., k = floor(x), fx = fract(x), e = hash12(vec2(k, 4.)), y = fract(uv.y + e), b = step(.5, y), e2 = hash12(vec2(k, 9. + b)), yy = min(fract(y * 2.), 1. - fract(y * 2.)); float w = (fbm(uv, 4., 1.) - .5) * .05, a = fbmA(vec2(uv.x + w + e2 * .3, uv.y), vec2(40., 3.), 2.), g = fbmA(vec2(uv.x + w, uv.y + e2), vec2(160., 5.), 3.), n1 = fbm(uv, 3., 4.), n3 = vnoise(uv * 380., 380., 5.), ed = smoothstep(.035, .012, min(fx, 1. - fx)), en = smoothstep(.006, .002, yy), nl = smoothstep(.011, .007, length(vec2((abs(fx - .5) - .32) * .1, yy * .5 - .018)));
  vec3 c = mix(vec3(.28, .19, .115), vec3(.54, .395, .25), clamp(a * .6 + e2 * .45 + (g - .5) * .5, 0., 1.)) * (.92 + (n3 - .5) * .1); c = mix(c, vec3(.47, .45, .38), smoothstep(.45, .75, n1) * .36); c *= 1. - max(ed, en) * .78; c = mix(c, vec3(.13, .10, .09), nl * .8); c *= 1. - smoothstep(.72, .84, g) * .3;
  h = .6 + (e2 - .5) * .12 + (g - .5) * .24 - max(ed, en) * .5 - nl * .1; col = S(c); rough = .84; metal = 0.;
}`],
    // earth under moss and short grass, pebbles (4 m)
    glMoss: [1024, 1.4, HD + `float n1 = fbm(uv, 4., 1.), n2 = fbm(uv, 22., 2.), n3 = vnoise(uv * 400., 400., 3.), tf = fbmA(uv + (n2 - .5) * .02, vec2(150., 60.), 4.), g = smoothstep(.40, .58, n1 * .7 + n2 * .3); vec3 v = voro(uv, 26., 5.); float pb = smoothstep(.24, .17, v.x) * step(.62, v.z) * (1. - g * .8);
  vec3 c = mix(vec3(.26, .21, .145), vec3(.42, .345, .24), n2) * (.9 + (n3 - .5) * .2); vec3 gr = mix(vec3(.17, .21, .11), vec3(.385, .405, .225), clamp(tf * .9 + (n2 - .5) * .5, 0., 1.)); c = mix(c, gr, g * (.72 + tf * .28)); c = mix(c, vec3(.37, .355, .30) * (.8 + v.z * .3), pb * .9); c *= 1. - smoothstep(.58, .8, fbm(uv, 3., 7.)) * .2;
  h = .4 + g * (.16 + tf * .3) + pb * .3 + (n2 - .5) * .2; col = S(c); rough = .95; metal = 0.;
}`],
    // leaves, packed: small pointed ones over one another, some gone brown (1 m)
    glLeaf: [512, 2.0, HD + `vec3 a = voro(uv, 14., 1.), b = voro(uv + .37, 22., 2.); float n1 = fbm(uv, 4., 3.), n2 = fbm(uv, 30., 4.), t = smoothstep(.55, .0, a.x), u = smoothstep(.5, .0, b.x), e = mix(b.z, a.z, step(.28, t)), l = max(t, u * .7); vec3 c = mix(vec3(.075, .10, .055), mix(vec3(.20, .255, .11), vec3(.40, .42, .20), e), smoothstep(.05, .5, l)); c = mix(c, vec3(.40, .29, .15) * (.6 + l), step(.84, e) * .7); c *= .8 + n2 * .3; c *= 1. - smoothstep(.5, .8, n1) * .3; h = l * .8 + (e - .5) * .15; col = S(c); rough = .86; metal = 0.;
}`],
    // glazed tiles, blue-green, a quarter of a metre, some broken out (2 m)
    glTile: [1024, 1.0, HD + `vec2 p = uv * 8., k = mod(floor(p), 8.), f = fract(p), q = min(f, 1. - f) * .25; float e = hash12(k + 5.), e2 = hash12(k + 17.), n1 = fbm(uv, 3., 1.), n2 = fbm(uv, 26., 2.), d = min(q.x, q.y), jt = smoothstep(.0062, .0034, d), out1 = step(.91, e2), ck = smoothstep(.975, .995, 1. - abs(fbm(uv + e * .3, 5., 3.) * 2. - 1.)) * step(.55, e), r = length(f - .5), orn = smoothstep(.022, .010, abs(r - .30)) + smoothstep(.10, .07, r);
  vec3 c = mix(vec3(.13, .27, .32), vec3(.25, .43, .455), e * .6 + n1 * .4); c = mix(c, vec3(.62, .63, .50), orn * .52 * step(.35, e)); c *= .94 + (n2 - .5) * .2; c = mix(c, vec3(.44, .42, .36) * (.8 + n2 * .4), max(jt, out1)); c *= 1. - ck * .5; c = mix(c, vec3(.36, .34, .27), smoothstep(.48, .78, fbm(uv, 4., 6.)) * .46);
  h = .6 - jt * .3 - out1 * .35 + (e - .5) * .05 - ck * .15 + out1 * (n2 - .5) * .3; col = S(c); rough = mix(.34, .92, max(max(jt, out1), smoothstep(.4, .7, fbm(uv, 4., 6.)) * .7)); metal = 0.;
}`],
    // the paper of a room: straw, leaves about a stem in dull red and green, its seams, torn off in places (2 m)
    glPaper: [1024, 0.6, HD + `float n1 = fbm(uv, 3., 1.), n2 = fbm(uv, 24., 2.), n3 = vnoise(uv * 400., 400., 3.); vec2 p = uv * vec2(4., 3.); p.y += mod(floor(p.x), 2.) * .5; vec2 f = fract(p) - .5; f.y *= 1.33; float ax = abs(f.x), lf = 0.;
  for (int i = 0; i < 3; i++) { float y0 = -.36 + float(i) * .26; vec2 q = vec2(ax - .15, f.y - y0 - ax * .55); lf = max(lf, smoothstep(.014, .0, length(q * vec2(.62, 1.9)) - .078)); } float st = smoothstep(.014, .006, ax), rs = length(f - vec2(0., .46)), fl = smoothstep(.012, .0, rs - .085 - .022 * cos(atan(f.x, f.y - .46) * 6.)), ce = smoothstep(.035, .025, rs);
  vec3 c = mix(vec3(.55, .48, .31), vec3(.68, .605, .41), n1 * .6 + n2 * .4); c = mix(c, vec3(.27, .33, .22), max(lf, st) * .72); c = mix(c, vec3(.50, .19, .18), fl * .75); c = mix(c, vec3(.74, .62, .36), ce * .8); c *= .95 + (n3 - .5) * .07; float sm = smoothstep(.004, .0015, abs(fract(uv.x * 4.) - .002) * .5); c *= 1. - sm * .35;
  float tr = smoothstep(.625, .645, fbm(uv, 5., 7.) + (n2 - .5) * .10), lip = smoothstep(.60, .625, fbm(uv, 5., 7.) + (n2 - .5) * .10) - tr; c = mix(c, vec3(.56, .53, .46) * (.85 + n2 * .3), tr); c = mix(c, vec3(.76, .72, .6), lip * .5); c = mix(c, c * vec3(.68, .60, .48), smoothstep(.46, .74, fbm(uv, 4., 9.)) * .6);
  h = .5 - tr * .22 + lip * .12 + (n2 - .5) * .06 - sm * .1; col = S(c); rough = .88; metal = 0.;
}`],
    // plaster, its paint gone grey, fallen off the bricks here and there, streaks under the rain (3 m)
    glPlas: [1024, 1.1, HD + `float n1 = fbm(uv, 4., 1.), n2 = fbm(uv, 26., 2.), n3 = vnoise(uv * 420., 420., 3.), run = fbmA(uv, vec2(42., 3.), 4.), br = fbm(uv, 5., 5.) + (n2 - .5) * .13, of = smoothstep(.700, .715, br), lip = smoothstep(.675, .70, br) - of, ck = smoothstep(.985, .998, 1. - abs(fbm(uv + (n1 - .5) * .2, 4., 6.) * 2. - 1.)) * (1. - of); vec2 p = uv * vec2(12., 36.); p.x += mod(floor(p.y), 2.) * .5; vec2 q = min(fract(p), 1. - fract(p)) * vec2(.25, .0833); float mo = smoothstep(.010, .005, min(q.x, q.y)), e = hash12(mod(floor(p), vec2(12., 36.)) + 2.);
  vec3 c = mix(vec3(.66, .65, .66), vec3(.86, .85, .84), clamp(n1 * .7 + (n2 - .5) * .5 + .15, 0., 1.)) * (.95 + (n3 - .5) * .08); c *= 1. - smoothstep(.5, .8, run) * .22; c *= 1. - ck * .55; vec3 b = mix(mix(vec3(.38, .19, .14), vec3(.56, .31, .22), e), vec3(.50, .47, .40), mo); c = mix(c, b * (.85 + n2 * .25), of); c = mix(c, vec3(.78, .76, .68), lip * .5);
  h = .62 - of * (.24 + mo * .2) - ck * .2 + (n2 - .5) * .1; col = S(c); rough = .92; metal = 0.;
}`],
    // tiles of a roof, rows of them one over the next, dull green glaze (2 m)
    glRoof: [512, 2.0, HD + `vec2 p = uv * vec2(8., 7.); p.y += (.5 - 2. * (fract(p.x) - .5) * (fract(p.x) - .5)) * .34; float r = floor(p.y), fy = fract(p.y), e = hash12(vec2(mod(floor(p.x), 8.), mod(r, 7.)) + 3.), fx = fract(p.x) - .5, arc = sqrt(max(0., 1. - fx * fx * 3.6)), n1 = fbm(uv, 4., 1.), n2 = fbm(uv, 24., 2.), gp = smoothstep(.47, .5, abs(fx)), lo = smoothstep(.10, .0, fy);
  vec3 c = mix(vec3(.19, .31, .27), vec3(.36, .47, .385), e * .6 + n1 * .5) * (.30 + arc * .8) * (.88 + n2 * .24); c *= 1. - gp * .6; c *= 1. - lo * .5; c = mix(c, vec3(.42, .36, .24), smoothstep(.55, .78, fbm(uv, 5., 4.)) * .5); h = .15 + arc * .45 + (1. - fy) * .3 - gp * .2; col = S(c); rough = .62 + n2 * .25; metal = 0.;
}`],
    // what everything is filled with: small cubes packed in rows, red, no two at one depth (1.6 m)
    glCore: [512, 2.2, HD + `vec2 p = uv * 16., k = mod(floor(p), 16.), f = fract(p), q = min(f, 1. - f); float e = hash12(k + 7.), e2 = hash12(mod(floor(uv * 4.), 4.) + 21.), n2 = fbm(uv, 30., 2.), ed = smoothstep(.10, .03, min(q.x, q.y)), t = e * .65 + e2 * .35; vec3 c = mix(vec3(.17, .035, .10), vec3(.60, .13, .245), t * t * 1.25); c = mix(c, vec3(.88, .36, .36), step(.945, e) * .8); c *= 1. - ed * .55; c *= .86 + n2 * .28; h = .15 + t * .7 - ed * .12; col = S(c); rough = .62 + e * .2; metal = .1;
}`],
    // paint on metal, white (its colour is given to it), rust running from the scratches (2 m)
    glPaint: [512, 0.7, HD + `float n1 = fbm(uv, 3., 1.), n2 = fbm(uv, 26., 2.), n3 = vnoise(uv * 360., 360., 3.), run = fbmA(uv, vec2(38., 3.), 4.), ch = smoothstep(.74, .80, fbm(uv, 13., 5.) + (n2 - .5) * .2); vec3 c = vec3(.84) * (.80 + n1 * .24 + (n3 - .5) * .05); c = mix(c, vec3(.42, .32, .24), smoothstep(.60, .85, run) * .46 * smoothstep(.35, .65, n1)); c = mix(c, vec3(.36, .24, .17), ch * .8); c *= 1. - smoothstep(.52, .8, fbm(uv, 6., 7.)) * .26; h = .6 - ch * .24 + (n2 - .5) * .06; col = S(c); rough = .56 + n2 * .16 + ch * .3; metal = .08;
}`],
    // no picture at all: the squares that stand for one that was not found, scuffed like any wall (2 m)
    glMiss: [512, 0.4, HD + `vec2 k = floor(uv * 4.); float q = mod(k.x + k.y, 2.), n1 = fbm(uv, 4., 1.), n2 = fbm(uv, 28., 2.), n3 = vnoise(uv * 300., 300., 3.); vec3 c = mix(vec3(.035, .030, .045), vec3(.66, .06, .62), q) * (.86 + n1 * .2 + (n3 - .5) * .08); c = mix(c, vec3(.40, .36, .38), smoothstep(.60, .84, n1 * .6 + n2 * .45) * .35); h = .5 + (n2 - .5) * .1; col = S(c); rough = .8; metal = 0.;
}`],
    // one row of a picture (bricks, a window, sky, grass) drawn out along v (4 m)
    glSmear: [1024, 0.3, HD + `float x = floor(uv.x * 64.), a = hash12(vec2(x, 3.)), m = hash12(vec2(floor(x / 6.), 8.)), n2 = fbm(uv, 24., 2.), w = vnoise(vec2(uv.x * 128., uv.y * 2.), 128., 4.); vec3 c = m < .3 ? vec3(.58, .28, .19) : m < .5 ? vec3(.66, .62, .50) : m < .66 ? vec3(.27, .44, .62) : m < .82 ? vec3(.33, .40, .19) : vec3(.72, .50, .25); c *= .68 + .5 * a + (w - .5) * .16 + (n2 - .5) * .08; h = .5 + (a - .5) * .12; col = S(c); rough = .78; metal = 0.;
}`],
    // (the same for a floor: nothing red in it, red is what is about to strike)
    glSlur: [1024, 0.3, HD + `float x = floor(uv.x * 64.), a = hash12(vec2(x, 3.)), m = hash12(vec2(floor(x / 6.), 8.)), n2 = fbm(uv, 24., 2.), w = vnoise(vec2(uv.x * 128., uv.y * 2.), 128., 4.); vec3 c = m < .3 ? vec3(.30, .42, .62) : m < .5 ? vec3(.68, .66, .66) : m < .66 ? vec3(.26, .46, .50) : m < .82 ? vec3(.36, .44, .30) : vec3(.44, .36, .60); c *= .68 + .5 * a + (w - .5) * .16 + (n2 - .5) * .08; h = .5 + (a - .5) * .12; col = S(c); rough = .78; metal = 0.;
}`],
    // a crossing that never ends: what the ways to the gates are laid with (4 m)
    glZebra: [1024, 0.5, HD + `float q = fract(uv.y * 4.), e = smoothstep(.0, .012, q) * (1. - smoothstep(.5, .512, q)), n1 = fbm(uv, 6., 1.), n2 = fbm(uv, 40., 2.), n3 = vnoise(uv * 300., 300., 3.); vec3 c = vec3(.34, .33, .39) * (.86 + n1 * .24 + (n3 - .5) * .12); c = mix(c, vec3(.74, .74, .72) * (.94 + (n2 - .5) * .1), e * smoothstep(.22, .34, n2 * .6 + n1 * .5)); h = .5 + e * .06 + (n2 - .5) * .1; col = S(c); rough = .82; metal = 0.;
}`],
    // one colour and nothing else (it is given to it), hardly rubbed (4 m)
    glFlat: [512, 0.25, HD + `float n1 = fbm(uv, 4., 1.), n2 = fbm(uv, 30., 2.); vec3 c = vec3(.80) * (.95 + (n1 - .5) * .12 + (n2 - .5) * .05); h = .5 + (n2 - .5) * .06; col = S(c); rough = .74; metal = 0.;
}`],
    // grass in squares of an eighth of a metre, no two rows of one green, a flower here and there (4 m)
    glLawn: [512, 0.5, HD + `vec2 k = floor(uv * 32.), g = abs(fract(uv * 32.) - .5); float a = hash12(k + 3.), b = hash12(floor(uv * 8.) + 9.), n1 = fbm(uv, 3., 1.), sq = smoothstep(.44, .5, max(g.x, g.y)); vec3 c = mix(vec3(.17, .34, .12), vec3(.40, .58, .20), floor((a * .6 + b * .4) * 5.) / 4.) * (.86 + n1 * .28); c = mix(c, vec3(.86, .80, .74), step(.988, a)); c = mix(c, vec3(.30, .22, .14), step(.72, b * .5 + n1 * .6) * step(.3, a)); c *= 1. - sq * .12; h = .4 + a * .3 - sq * .1; col = S(c); rough = .9; metal = 0.;
}`],
    // a sky, where a wall was to be (8 m)
    glSky: [1024, 0.15, HD + `float n = fbm(uv, 3., 1.) * .7 + fbm(uv, 9., 2.) * .3, m = fbm(uv + vec2(.01, .02), 3., 1.) * .7 + fbm(uv + vec2(.01, .02), 9., 2.) * .3, q = smoothstep(.48, .62, n), n2 = vnoise(uv * 300., 300., 3.); vec3 c = mix(vec3(.17, .42, .78), vec3(.46, .68, .88), fbm(uv, 2., 4.)); c = mix(c, mix(vec3(.66, .70, .80), vec3(.95, .94, .92), clamp((n - m) * 9. + .6, 0., 1.)), q); c *= .97 + (n2 - .5) * .05; h = .5; col = S(c); rough = .8; metal = 0.;
}`],
    // a road: tar, its lines painted where no road ever went (8 m)
    glRoad: [1024, 0.9, HD + `float n1 = fbm(uv, 4., 1.), n2 = fbm(uv, 40., 2.), n3 = vnoise(uv * 420., 420., 3.); vec3 v = voro(uv, 120., 5.); vec3 c = vec3(.25, .245, .295) * (.82 + n1 * .3 + (v.z - .5) * .22 + (n3 - .5) * .1); float l = 0.; vec2 p = uv * 8.; l = max(l, step(abs(p.x - 2.1), .075) * step(fract(p.y / 2.), .6)); l = max(l, step(abs(p.y - 5.2), .09)); l = max(l, step(abs(p.x - 6.0), 1.1) * step(fract(p.x * 1.1), .5) * step(abs(p.y - 2.4), .9)); l *= smoothstep(.28, .42, n2 * .6 + n1 * .5); c = mix(c, vec3(.74, .73, .70), l * .85); h = .5 + v.z * .15 + l * .05 + (n2 - .5) * .1; col = S(c); rough = .88; metal = 0.;
}`],
    // a plate that comes and goes: pale panes a quarter of a metre, light in their seams (1 m)
    glPane: [512, 0.9, HD + `vec2 p = uv * 4., k = mod(floor(p), 4.), f = fract(p), q = min(f, 1. - f) * .25; float e = hash12(k + 4.), n1 = fbm(uv, 4., 1.), n2 = fbm(uv, 30., 2.), d = min(q.x, q.y), se = smoothstep(.011, .006, d), rim = smoothstep(.030, .012, d) - se; vec3 c = mix(vec3(.30, .47, .50), vec3(.46, .65, .67), e * .5 + n1 * .5) * (.92 + (n2 - .5) * .2); c = mix(c, vec3(.86, .97, .95), se); c *= 1. - rim * .22; h = .6 - se * .3 - rim * .1; col = S(c); rough = .42 + n2 * .2; metal = .1;
}`],
  };
  GL.SURF = SURF;
  const regSurf = () => { const X = G.GFX; if (X && X.EXSRC) for (const k in SURF) if (!X.EXSRC[k]) X.EXSRC[k] = SURF[k]; };
  regSurf();

  const GC = {}, gk = (k, f) => GC[k] || (GC[k] = f());
  const canvasTex = (wd, ht, draw) => { const c = document.createElement('canvas'); c.width = wd; c.height = ht; const g = c.getContext('2d'); draw(g, wd, ht); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.anisotropy = 4; return t; };
  const haloTex = () => canvasTex(128, 128, (g) => { const q = g.createRadialGradient(64, 64, 0, 64, 64, 64); q.addColorStop(0, 'rgba(255,255,255,1)'); q.addColorStop(0.3, 'rgba(255,255,255,.42)'); q.addColorStop(0.65, 'rgba(255,255,255,.1)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(0, 0, 128, 128); });

  const MK = ['glGrid', 'glStone', 'glLow', 'glBrick', 'glWood', 'glMoss', 'glLeaf', 'glTile', 'glPaper', 'glPlas', 'glRoof', 'glCore', 'glPaint', 'glMiss', 'glSmear', 'glFlat', 'glLawn', 'glSky', 'glRoad', 'glSlur', 'glZebra', 'glWater', 'glPane', 'glGlow', 'glHalo', 'glBlack', 'glPaneA', 'glPaneB', 'glRimA', 'glRimB'];
  // the rim of a plate: bright for as much of its length (uv.x) as there is time left, dull for the rest
  const rimMat = () => { const m = new THREE.MeshBasicMaterial({ color: 0xffffff }), u = { uF: { value: 1 }, uB: { value: new THREE.Color(0x2c5560) } }; m.rim = u;
    m.onBeforeCompile = (q) => { q.uniforms.uF = u.uF; q.uniforms.uB = u.uB; q.vertexShader = 'attribute float aL; varying float vL;\n' + q.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vL = aL;'); q.fragmentShader = 'uniform float uF; uniform vec3 uB; varying float vL;\n' + q.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n  if (vL > uF) diffuseColor.rgb = uB;'); };
    m.customProgramCacheKey = () => 'glRim'; return m; };
  function mats(w) {
    const M = G.Tex.materials('glitch');
    if (!M.glGrid) {
      regSurf();
      const X = G.GFX, t = G.Tex.tex || {};
      const tx = (n, fb) => { let r = null; try { r = X && X.tex ? X.tex(n) : null; } catch (e) { r = null; } return r || fb || {}; };
      const mat = (n, ns, extra) => { const q = tx(n, t.smooth), m = new THREE.MeshStandardMaterial(Object.assign({ map: q.map || null, normalMap: q.normalMap || null, color: new THREE.Color(0xffffff), roughness: 1, metalness: q.orm ? 1 : 0 }, q.orm ? { roughnessMap: q.orm, aoMap: q.orm, metalnessMap: q.orm } : null, extra || {})); m.normalScale.set(ns, ns); return m; };
      const bare = (o) => new THREE.MeshBasicMaterial(Object.assign({ color: 0xffffff }, o)), pane = () => { const m = mat('glPane', 0.8); m.emissive = new THREE.Color(0x3fa8b4); m.emissiveMap = m.map; m.emissiveIntensity = 0.5; return m; };
      const L = {
        glGrid: mat('glGrid', 0.9), glStone: mat('glStone', 1.2), glLow: mat('glLow', 0.6), glBrick: mat('glBrick', 1.2), glWood: mat('glWood', 1.0), glMoss: mat('glMoss', 1.2), glLeaf: mat('glLeaf', 1.4), glTile: mat('glTile', 0.8, { envMapIntensity: 0.7 }), glPaper: mat('glPaper', 0.7), glPlas: mat('glPlas', 1.0), glRoof: mat('glRoof', 1.3), glCore: mat('glCore', 1.3), glPaint: mat('glPaint', 0.7), glMiss: mat('glMiss', 0.5), glSmear: mat('glSmear', 0.5), glFlat: mat('glFlat', 0.4), glLawn: mat('glLawn', 0.7), glSky: mat('glSky', 0.3), glRoad: mat('glRoad', 0.9), glSlur: mat('glSlur', 0.4), glZebra: mat('glZebra', 0.6), glWater: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.06, metalness: 0.15 }), glPane: pane(),
        glGlow: bare({}), glHalo: bare({ map: gk('haloT', haloTex), blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, fog: false, transparent: true, depthWrite: false, side: THREE.DoubleSide }), glBlack: new THREE.MeshStandardMaterial({ color: 0x0b1012, roughness: 0.6, metalness: 0.1 }),
        glPaneA: pane(), glPaneB: pane(), glRimA: rimMat(), glRimB: rimMat(),
      };
      for (const k of MK) { const m = L[k]; m.name = k; if (m.isMeshStandardMaterial && m.envMapIntensity === 1) m.envMapIntensity = 0.45; M[k] = m; const own1 = /^gl(Pane[AB]|Rim)/.test(k); if (own1) { M.vc[k] = m; continue; } const c = m.clone(); c.vertexColors = true; M.vc[k] = c; }
      // the stone and the timber of what every field shares in this field's own
      const as = (k, from, color) => { const m = L[from].clone(); if (color) m.color.set(color); M[k] = m; const c = m.clone(); c.vertexColors = true; M.vc[k] = c; };
      as('wall', 'glPlas'); as('block', 'glStone', '#ece8de'); as('trim', 'glStone', '#fff6e0'); as('rock', 'glStone', '#a8aca4'); as('floor', 'glStone'); as('cobble', 'glStone'); as('wood', 'glWood'); as('woodDark', 'glWood', '#a8968a');
    }
    if (w && w.mats && w.mats.vc && w.mats.vc !== M.vc) for (const k of MK) if (!w.mats.vc[k]) w.mats.vc[k] = M.vc[k];
    return M;
  }

  // ================================================================ drawing kit
  // What is built is set down first, its boxes at once and its look put off (K.q); what gives light says so (K.emit). Then K.flush draws it
  // all, every corner in the light that falls there: the sun and the sky are the scene's own; here the warmth of lamps, the shade under what stands over a place
  const I4 = new THREE.Matrix4();
  const TUNE = { lo: [0.90, 0.95, 0.96], hi: [1.05, 1.02, 0.96], y0: -3, y1: 9 };
  // noon, dusk, night, a green one, a pink one, and one that is hardly any
  const HOURS = [[1.20, 1.10, 0.90], [1.40, 0.82, 0.54], [0.60, 0.72, 1.34], [0.82, 1.22, 0.70], [1.26, 0.76, 1.14], [1.04, 1.06, 1.14]];
  // (a place with one floor: cut across at whole metres, a strip at a time)
  const hoursIn = (W, D, sd) => { const L = []; for (let z = 0, j = 0; z < D; j++) { const z1 = Math.min(D, z + 16 + Math.floor(12 * hsh(j, sd, 96))), m = Math.round(W * (0.28 + 0.44 * hsh(j, sd, 97))); L.push({ x0: 0, x1: m, z0: z, z1 }, { x0: m, x1: W, z0: z, z1 }); z = z1; } return hoursOf(L, sd); };
  const hoursOf = (fl, sd) => { const L = fl.filter((f) => !f.jut).map((f, i) => Object.assign({ h: HOURS[(i * 2 + (i >> 1) + sd) % HOURS.length] }, { x0: f.x0, x1: f.x1, z0: f.z0, z1: f.z1 })); return (x, z) => { let b = null, bd = 1e9; for (const f of L) { const d = Math.max(f.x0 - x, x - f.x1, 0) + Math.max(f.z0 - z, z - f.z1, 0); if (d < bd) { bd = d; b = f; if (!d) break; } } return b && b.h; }; };
  function kit(w) {
    if (w._gl) return w._gl;
    const em = [], q = [], C = 9, cells = new Map(), key = (i, j) => (i + 500) * 4096 + j + 500;
    const K = { w, em, q, soft: new G.Batch(), dim: [] };
    K.emit = (x, y, z, c, k, r) => { em.push([x, y, z, c[0] * k, c[1] * k, c[2] * k, r || 5]); };
    // (a place under something: k of the open light is left there, out to r)
    K.shade = (x, z, r, k, y1) => { K.dim.push([x, z, r, k, y1 === undefined ? 99 : y1]); };
    K.draw = (fn) => { q.push(fn); };
    const SOFT = new Set(['glHalo']);
    K.g = (mk) => (w.batch._grp ? (SOFT.has(mk) ? K.soft : w.batch)._grp(mk) : null);
    const sort = () => { cells.clear(); const put = (e, R, v) => { for (let i = Math.floor((e[0] - R) / C); i <= Math.floor((e[0] + R) / C); i++) for (let j = Math.floor((e[1] - R) / C); j <= Math.floor((e[1] + R) / C); j++) { const k = key(i, j); let a = cells.get(k); if (!a) cells.set(k, a = { e: [], d: [] }); v(a); } }; for (const e of em) put([e[0], e[2]], e[6] * 2.5, (a) => a.e.push(e)); for (const d of K.dim) put(d, d[2], (a) => a.d.push(d)); K.done = em.length + K.dim.length; };
    const knee = (v) => (v < 1.25 ? v : 1.25 + (v - 1.25) / (1 + (v - 1.25) * 0.6));
    // the light at a point (nx, ny, nz: the way the face there looks, if it is one)
    K.light = (x, y, z, nx, ny, nz) => {
      if (K.done !== em.length + K.dim.length) sort();
      const t = ss(TUNE.y0, TUNE.y1, y), un = 1 + 0.10 * wav(x * 0.34, z * 0.34, 3), b = (1 + (ny || 0) * 0.10) * un; let k0 = 1; const a = cells.get(key(Math.floor(x / C), Math.floor(z / C)));
      if (a) for (const d of a.d) { if (y > d[4]) continue; const u = Math.hypot(x - d[0], z - d[1]) / d[2]; if (u < 1) k0 *= d[3] + (1 - d[3]) * ss(0.55, 1, u); }
      let r = lerp(TUNE.lo[0], TUNE.hi[0], t) * b * k0, g = lerp(TUNE.lo[1], TUNE.hi[1], t) * b * k0, l = lerp(TUNE.lo[2], TUNE.hi[2], t) * b * k0;
      if (a) for (const e of a.e) { const dx = e[0] - x, dy = e[1] - y, dz = e[2] - z, R = e[6] * 2.5, d2 = dx * dx + dy * dy + dz * dz, m = R * R; if (d2 >= m) continue; const f = 1 - d2 / m; let k = f * f / (1 + d2 * 3.2 / (e[6] * e[6])); if (nx !== undefined) { const c = 0.5 + 0.5 * (dx * nx + dy * ny + dz * nz) / (Math.sqrt(d2) + 0.3); if (c <= 0) continue; k *= c; } r += e[3] * k; g += e[4] * k; l += e[5] * k; }
      // (the hour of the day there: each slab has its own, whatever stands on it with it)
      const hr = K.hr || (K.hour && K.hour(x, z)); if (hr) { r *= hr[0]; g *= hr[1]; l *= hr[2]; }
      return [knee(r), knee(g), knee(l)];
    };
    // a skin: P(i, j) -> [x, y, z] for i 0..nu, j 0..nv, smooth, lit at every corner. o: wrap (i runs round: the last column lies on the first;
    // it looks away from the middle of each ring), flip (the other way: seen from within), uv(i, j), c colour or c(i, j, x, y, z), raw
    K.skin = (mk, nu, nv, P, o) => {
      const G0 = K.g(mk); if (!G0) return; const N = nu + 1, Q = new Float64Array(N * (nv + 1) * 3), W = o.wrap, b = G0.p.length / 3, cf = typeof o.c === 'function';
      for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const p = P(i, j), k = (j * N + i) * 3; Q[k] = p[0]; Q[k + 1] = p[1]; Q[k + 2] = p[2]; }
      const at = (i, j, a) => Q[(j * N + i) * 3 + a]; let out = o.flip ? -1 : 1;
      const nrm = (i, j) => { const i0 = i > 0 ? i - 1 : W ? nu - 1 : 0, i1 = i < nu ? i + 1 : W ? 1 : nu, j0 = Math.max(0, j - 1), j1 = Math.min(nv, j + 1), ux = at(i1, j, 0) - at(i0, j, 0), uy = at(i1, j, 1) - at(i0, j, 1), uz = at(i1, j, 2) - at(i0, j, 2), vx = at(i, j1, 0) - at(i, j0, 0), vy = at(i, j1, 1) - at(i, j0, 1), vz = at(i, j1, 2) - at(i, j0, 2), x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, L = Math.hypot(x, y, z); return L > 1e-9 ? [x / L, y / L, z / L] : null; };
      if (W) { let s = 0; for (const j of [nv >> 1, nv >> 2, Math.min(nv, (nv * 3) >> 2)]) { let cx = 0, cy = 0, cz = 0; for (let i = 0; i < nu; i++) { cx += at(i, j, 0) / nu; cy += at(i, j, 1) / nu; cz += at(i, j, 2) / nu; } for (let i = 0; i < nu; i += Math.max(1, nu >> 3)) { const n = nrm(i, j); if (n) s += n[0] * (at(i, j, 0) - cx) + n[1] * (at(i, j, 1) - cy) + n[2] * (at(i, j, 2) - cz); } } if (s < 0) out = -out; }
      for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
        const x = at(i, j, 0), y = at(i, j, 1), z = at(i, j, 2), n = nrm(i, j) || nrm(i, j ? j - 1 : 1) || [0, out, 0], nx = n[0] * out, ny = n[1] * out, nz = n[2] * out, L = o.raw ? [1, 1, 1] : K.light(x + nx * 0.3, y + ny * 0.3, z + nz * 0.3, nx, ny, nz), c = cf ? o.c(i, j, x, y, z, ny) : o.c || [1, 1, 1], uv = o.uv(i, j, x, y, z);
        G0.p.push(x, y, z); G0.n.push(nx, ny, nz); G0.u.push(uv[0], uv[1]); G0.c.push(c[0] * L[0], c[1] * L[1], c[2] * L[2]);
      }
      for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { if (o.hole && o.hole(i, j)) continue; const p = b + j * N + i, r = p + 1, s = p + N, t = s + 1; if (out > 0) G0.i.push(p, r, t, p, t, s); else G0.i.push(p, t, r, p, s, t); }
    };
    // a flat face from O along U and W, seen from the side n looks to; uv [u0, v0, u1, v1]
    K.face = (mk, O, U, W, n, uv, c, o) => {
      const G0 = K.g(mk); if (!G0) return; const st = (o && o.st) || 2.5, lu = Math.hypot(...U), lv = Math.hypot(...W), nu = Math.max(1, Math.min(60, Math.ceil(lu / st))), nv = Math.max(1, Math.min(24, Math.ceil(lv / st))), b = G0.p.length / 3, k0 = (o && o.g0) || 0;
      for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const a = i / nu, e = j / nv, x = O[0] + U[0] * a + W[0] * e, y = O[1] + U[1] * a + W[1] * e, z = O[2] + U[2] * a + W[2] * e, L = o && o.raw ? [1, 1, 1] : K.light(x + n[0] * 0.3, y + n[1] * 0.3, z + n[2] * 0.3, n[0], n[1], n[2]), s = k0 ? 1 - k0 * Math.max(0, 1 - Math.abs(y - (o.gy || 0)) / 0.9) : 1; G0.p.push(x, y, z); G0.n.push(n[0], n[1], n[2]); { const uu = uv[0] + (uv[2] - uv[0]) * a, vv = uv[1] + (uv[3] - uv[1]) * e; if (o && o.rot) G0.u.push(vv, -uu); else G0.u.push(uu, vv); } const q = o && o.vc ? o.vc(x, y, z) * s : s; G0.c.push(c[0] * L[0] * q, c[1] * L[1] * q, c[2] * L[2] * q); }
      const cx = U[1] * W[2] - U[2] * W[1], cy = U[2] * W[0] - U[0] * W[2], cz = U[0] * W[1] - U[1] * W[0], up = cx * n[0] + cy * n[1] + cz * n[2] > 0, N = nu + 1;
      for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const p = b + j * N + i, r = p + 1, s = p + N, t = s + 1; if (up) G0.i.push(p, r, t, p, t, s); else G0.i.push(p, t, r, p, s, t); }
    };
    K.box = (mk, x0, y0, z0, x1, y1, z1, o, m) => {
      o = o || {}; const s = 1 / (o.uv || 2), c = o.c || [1, 1, 1], sk = o.sk || '', X = x1 - x0, Y = y1 - y0, Z = z1 - z0, oo = { raw: o.raw, g0: o.g === undefined ? (y0 < 0.3 && Y > 0.5 ? 0.3 : 0) : o.g, st: o.st, vc: o.vc, gy: m ? m.elements[13] : 0 }, e = m && m.elements;
      const P = (x, y, z) => (e ? [e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]] : [x, y, z]), D = (x, y, z) => (e ? [e[0] * x + e[4] * y + e[8] * z, e[1] * x + e[5] * y + e[9] * z, e[2] * x + e[6] * y + e[10] * z] : [x, y, z]);
      const f = (k, O, U, W, n, uv) => { if (!sk.includes(k)) K.face(mk, P(...O), D(...U), D(...W), D(...n), uv.map((q) => q * s), c, oo); };
      f('e', [x1, y0, z1], [0, 0, -Z], [0, Y, 0], [1, 0, 0], [-z1, y0, -z0, y1]); f('w', [x0, y0, z0], [0, 0, Z], [0, Y, 0], [-1, 0, 0], [z0, y0, z1, y1]); f('s', [x0, y0, z1], [X, 0, 0], [0, Y, 0], [0, 0, 1], [x0, y0, x1, y1]); f('n', [x1, y0, z0], [-X, 0, 0], [0, Y, 0], [0, 0, -1], [-x1, y0, -x0, y1]);
      f('t', [x0, y1, z1], [X, 0, 0], [0, 0, -Z], [0, 1, 0], [x0, -z1, x1, -z0]); if (y0 > 0.02 || m) f('b', [x0, y0, z0], [X, 0, 0], [0, 0, Z], [0, -1, 0], [x0, z0, x1, z1]);
    };
    K.geo = (mk, geo, m, c, raw) => { const e = m.elements, L = raw ? [1, 1, 1] : K.light(e[12], e[13] + 0.5, e[14]), B = SOFT.has(mk) ? K.soft : w.batch; if (B.geo) B.geo(mk, geo, m, { tint: tin(c, L) }); };
    // a tube along points, each [x, y, z, r]; len: metres a tile up its bark
    K.pipe = (mk, pts, seg, c, o) => {
      const n = pts.length - 1, fr = []; let up = [0, 1, 0], L = 0; const Ls = [0];
      for (let j = 0; j <= n; j++) { const a = pts[Math.max(0, j - 1)], b = pts[Math.min(n, j + 1)], d = V(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(); if (j) { L += Math.hypot(pts[j][0] - pts[j - 1][0], pts[j][1] - pts[j - 1][1], pts[j][2] - pts[j - 1][2]); Ls.push(L); } const u = V(...up); if (j === 0 && Math.abs(d.y) > 0.9) u.set(1, 0, 0); u.addScaledVector(d, -u.dot(d)).normalize(); up = [u.x, u.y, u.z]; fr.push([u, V(0, 0, 0).crossVectors(d, u)]); }
      const rep = Math.max(1, Math.round(TAU * pts[0][3] / 1.5)) / 2;
      K.skin(mk, seg, n, (i, j) => { const a = i / seg * TAU, p = pts[j], [u, v] = fr[j], cu = Math.cos(a) * p[3], cv = Math.sin(a) * p[3]; return [p[0] + u.x * cu + v.x * cv, p[1] + u.y * cu + v.y * cv, p[2] + u.z * cu + v.z * cv]; }, Object.assign({ wrap: true, c, uv: (i, j) => [i / seg * rep, Ls[j] / 3] }, o));
    };
    // a soft light over the ground or a wall round what shines
    K.halo = (x, y, z, n, s, c, k) => { const G0 = K.g('glHalo'); if (!G0) return; quad(G0, n[1] ? [[x - s, y, z + s], [x + s, y, z + s], [x + s, y, z - s], [x - s, y, z - s]] : n[0] ? [[x, y - s, z + s], [x, y - s, z - s], [x, y + s, z - s], [x, y + s, z + s]] : [[x - s, y - s, z], [x + s, y - s, z], [x + s, y + s, z], [x - s, y + s, z]], n, [[0, 0], [1, 0], [1, 1], [0, 1]], mul(c, k)); };
    K.flush = () => { for (const f of q.splice(0)) f(); };
    w.deferred.push((grp) => { if (K.soft.g) for (const m of K.soft.build(w.mats, grp, false, null)) { m.receiveShadow = m.material.isMeshStandardMaterial; if (m.material.transparent) m.renderOrder = 3; } });
    Object.defineProperty(w, '_gl', { value: K, enumerable: false, configurable: true, writable: true });
    return K;
  }
  // a box that stops you: what is drawn on it is its own business (no fire laid on its top)
  const stop = (w, x0, y0, z0, x1, y1, z1, surf, o) => { const c = w.addCollider(x0, y0, z0, x1, y1, z1, { surf: surf || 'stone', tag: o && o.tag }); c.vis = true; c.noFire = true; c.mk = surf === 'wood' ? 'glWood' : surf === 'metal' ? 'glPaint' : 'glStone'; return c; };
  const silentB = new Proxy({}, { get: () => noop });
  // fn with nothing drawn: the shared builders (the gates of every field: levelgen.js perimeter) lay their boxes and set down what else
  // counts on them, and draw into nothing. Gives what they had put off to the end of the making
  function silent(w, fn) {
    const b = w.batch, df = w.deferred, vb = w.visBoxes.length, pv = w.paved ? w.paved.length : 0, ind = w.indoor, nd = LG._noDress;
    w.batch = silentB; w.deferred = []; w.indoor = true; LG._noDress = true;
    try { fn(); return w.deferred; } finally { w.batch = b; w.deferred = df; w.visBoxes.length = vb; if (w.paved) w.paved.length = pv; if (ind === undefined) delete w.indoor; else w.indoor = ind; LG._noDress = nd; delete w._mason; }
  }



  // ================================================================ floors
  // A floor: { x0, z0, x1, z1, y, k: what is laid on it, way: a bridge, jut: a square that stands out of an edge, th }. What is drawn and what
  // stops you are both these rectangles; the edges are where no floor of the same height goes on
  const TH = 1.1, KILL = -13, FH = 5;
  const LIT = [1.35, 2.0, 1.75], RED = [1.15, 0.17, 0.27], TEAL = [0.20, 0.34, 0.35], PALE = [0.92, 0.95, 0.86], WARM = [1, 0.86, 0.60], CLEAN = [1.1, 1.1, 1.1];
  // what can be laid on a face: [surface, metres a tile, turned a quarter]
  const ST = { stone: ['glStone', 4], wood: ['glWood', 2], moss: ['glMoss', 4], tile: ['glTile', 2], grid: ['glGrid', 4], low: ['glLow', 4], paper: ['glPaper', 2], roof: ['glRoof', 2], brick: ['glBrick', 2], plas: ['glPlas', 3], big: ['glStone', 16], bigtile: ['glTile', 8], woodr: ['glWood', 2, 1], bigwood: ['glWood', 8], miss: ['glMiss', 2], smear: ['glSmear', 4], smearr: ['glSmear', 4, 1],
    lawn: ['glLawn', 4], sky: ['glSky', 8], road: ['glRoad', 8], slur: ['glSlur', 15], slurr: ['glSlur', 15, 1], way: ['glZebra', 4], wayx: ['glZebra', 4, 1], bigpaper: ['glPaper', 11], dstone: ['glStone', 4, 0, [0.50, 0.47, 0.66]],
    fwhite: ['glFlat', 4, 0, [1.12, 1.12, 1.16]], fpink: ['glFlat', 4, 0, [1.06, 0.50, 0.76]], fyel: ['glFlat', 4, 0, [1.08, 0.86, 0.34]], fblue: ['glFlat', 4, 0, [0.38, 0.52, 1.05]], fviol: ['glFlat', 4, 0, [0.52, 0.38, 0.84]], fplum: ['glFlat', 4, 0, [0.25, 0.19, 0.42]], fdusk: ['glFlat', 4, 0, [0.17, 0.22, 0.44]], ppink: ['glPlas', 3, 0, [1.02, 0.62, 0.74]], pblue: ['glPlas', 3, 0, [0.58, 0.74, 1.05]], pyel: ['glPlas', 3, 0, [1.05, 0.90, 0.52]] };
  const ONE = [1, 1, 1], tn = (k) => (ST[k] && ST[k][3]) || ONE;
  const LAID = ['lawn', 'slur', 'road', 'fwhite', 'bigpaper', 'fyel', 'bigtile', 'slurr', 'fblue', 'woodr', 'lawn'], QUIET = ['road', 'dstone', 'fdusk', 'fplum'], BLK = ['sky', 'miss', 'fyel', 'lawn', 'smear', 'paper', 'fpink', 'bigtile'];
  const cutOut = (rs, h) => { const out = []; for (const r of rs) { if (h.x0 >= r.x1 || h.x1 <= r.x0 || h.z0 >= r.z1 || h.z1 <= r.z0) { out.push(r); continue; } const P = (a, b, c, d) => { if (c - a > 1e-3 && d - b > 1e-3) out.push(Object.assign({}, r, { x0: a, z0: b, x1: c, z1: d })); }; const za = Math.max(r.z0, h.z0), zb = Math.min(r.z1, h.z1); P(r.x0, r.z0, r.x1, za); P(r.x0, zb, r.x1, r.z1); P(r.x0, za, Math.max(r.x0, h.x0), zb); P(Math.min(r.x1, h.x1), za, r.x1, zb); } return out; };
  const inR = (r, x, z) => x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1;
  // squares of a board of n by m that hold the same thing (key(i, j): a word, null for nothing) put together to as few rectangles as it takes
  function patches(n, m, key) {
    const K0 = new Array(n * m), out = []; for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) K0[j * n + i] = key(i, j);
    for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { const k = K0[j * n + i]; if (k === null || k === undefined) continue; let i1 = i + 1; while (i1 < n && K0[j * n + i1] === k) i1++; let j1 = j + 1; for (; j1 < m; j1++) { let ok = true; for (let q = i; q < i1 && ok; q++) ok = K0[j1 * n + q] === k; if (!ok) break; } for (let b = j; b < j1; b++) for (let q = i; q < i1; q++) K0[b * n + q] = null; out.push([i, j, i1, j1, k]); }
    return out;
  }
  // the runs of edge of all floors: { ax (the way it runs), at, n (the way out), a, b, y, f, lo: the ground beside it (null: nothing) }
  function edgesOf(fl) {
    const out = [], under = (out.under = []); // (under: a floor as high but thinner lies against it there - what shows of this one below that)
    for (const f of fl) for (const [ax, at, n, a, b] of [['z', f.x0, -1, f.z0, f.z1], ['z', f.x1, 1, f.z0, f.z1], ['x', f.z0, -1, f.x0, f.x1], ['x', f.z1, 1, f.x0, f.x1]]) {
      const X = ax === 'x', cs = [a, b]; for (const g of fl) { const [p, q, u, v] = X ? [g.x0, g.x1, g.z0, g.z1] : [g.z0, g.z1, g.x0, g.x1]; if (at < u - 0.05 || at > v + 0.05) continue; for (const c of [p, q]) if (c > a + 1e-3 && c < b - 1e-3) cs.push(c); }
      const us = [...new Set(cs.map((c) => Math.round(c * 1000) / 1000))].sort((p, q) => p - q); let run = null;
      for (let i = 0; i + 1 < us.length; i++) {
        const m = (us[i] + us[i + 1]) / 2, x = X ? m : at + n * 0.03, z = X ? at + n * 0.03 : m; let lo = null, on = false; for (const g of fl) { if (!inR(g, x, z)) continue; if (Math.abs(g.y - f.y) < 0.02) { on = true; if ((g.th || TH) < (f.th || TH) - 0.01) under.push({ ax, at, n, a: us[i], b: us[i + 1], f, y0: f.y - (f.th || TH), y1: g.y - (g.th || TH) }); break; } if (g.y < f.y && (lo === null || g.y > lo)) lo = g.y; }
        if (on) { run = null; continue; } if (run && run.lo === lo) run.b = us[i + 1]; else out.push(run = { ax, at, n, a: us[i], b: us[i + 1], y: f.y, f, lo });
      }
    }
    return out;
  }
  // a face along an edge or a wall: its ends a, b, from y0 to y1, standing at `at` and looking the way n
  const upright = (K, mk, ax, at, n, a, b, y0, y1, c, s, o) => { if (b - a < 1e-3 || y1 - y0 < 1e-3) return; const X = ax === 'x', f = X ? n > 0 : n < 0, u0 = f ? a : b, u1 = f ? b : a, q = 1 / (s || 2); K.face(mk, X ? [u0, y0, at] : [at, y0, u0], X ? [u1 - u0, 0, 0] : [0, 0, u1 - u0], [0, y1 - y0, 0], X ? [0, 0, n] : [n, 0, 0], [(f ? a : -b) * q, y0 * q, (f ? b : -a) * q, y1 * q], c, o); };
  // a box along ax: u0..u1 along it, v0..v1 across, y0..y1
  const along = (K, mk, ax, u0, u1, v0, v1, y0, y1, o) => (ax === 'x' ? K.box(mk, u0, y0, v0, u1, y1, v1, o) : K.box(mk, v0, y0, u0, v1, y1, u1, o));
  const stopA = (w, ax, u0, u1, v0, v1, y0, y1, surf, o) => (ax === 'x' ? stop(w, u0, y0, v0, u1, y1, v1, surf, o) : stop(w, v0, y0, u0, v1, y1, u1, surf, o));
  const flat = (K, mk, x0, z0, x1, z1, y, n, c, s, o) => { const q = 1 / (s || 2); if (n > 0) K.face(mk, [x0, y, z1], [x1 - x0, 0, 0], [0, 0, z0 - z1], [0, 1, 0], [x0 * q, -z1 * q, x1 * q, -z0 * q], c, o); else K.face(mk, [x0, y, z0], [x1 - x0, 0, 0], [0, 0, z1 - z0], [0, -1, 0], [x0 * q, z0 * q, x1 * q, z1 * q], c, o); };
  const unev = (x, y, z) => 0.95 + 0.10 * wav(x * 0.13, z * 0.13, 1) + 0.05 * wav(x * 0.6, z * 0.5, 4);
  // the floor at (x, z): the highest there no higher than y; null: nothing there. firm: none of it is missing within m of it
  const floorAt = (fl, x, z, y) => { let h = null; for (const f of fl) if (x >= f.x0 && x <= f.x1 && z >= f.z0 && z <= f.z1 && f.y <= (y === undefined ? 99 : y) + 0.05 && (h === null || f.y > h)) h = f.y; return h; };
  const firm = (fl, x, z, y, m) => [[m, 0], [-m, 0], [0, m], [0, -m]].every(([a, b]) => { const h = floorAt(fl, x + a, z + b, y); return h !== null && Math.abs(h - y) < 0.3; });

  // what lies at a square metre of a floor: its own ground, the bare grid toward the edges, a wrong piece, a coarse one
  function wrongs(f) { const a = (f.x1 - f.x0) * (f.z1 - f.z0), n = f.way || f.jut || f.plain ? 0 : Math.round(a / 95), out = []; for (let i = 0; i < n; i++) { const wd = 2 + Math.floor(4 * hsh(f.x0 + i, f.z0, 30)), dp = 2 + Math.floor(4 * hsh(f.x0, f.z0 + i, 31)), x = Math.round(lerp(f.x0 + 2, f.x1 - 2 - wd, hsh(f.x0 + i * 3, f.z1, 32))), z = Math.round(lerp(f.z0 + 2, f.z1 - 2 - dp, hsh(f.x1, f.z0 + i * 3, 33))); const WL = f.quiet ? QUIET : LAID; let k = WL[Math.floor(hsh(x, z, 34) * WL.length)]; if (k === f.k) k = f.quiet ? 'road' : 'fyel'; out.push({ x0: x, x1: x + wd, z0: z, z1: z + dp, k }); } return out; }
  function groundAt(f, x, z, far, wayAt) {
    const wy = wayAt(x, z, f.y); if (wy) return wy.x1 - wy.x0 > wy.z1 - wy.z0 ? 'wayx' : 'way'; if (f.jut) return 'grid'; if (f.way) return hsh(Math.floor(x), Math.floor(z), 35) < 0.3 ? 'grid' : f.k;
    const n = hsh(Math.floor(x / 2), Math.floor(z / 2), 36); if (!far(x, z, 1) || (n < 0.5 && !far(x, z, 2))) return 'grid';
    for (const p of f.wr) if (inR(p, x, z)) return p.k; if (f.quiet) { const c = hsh(Math.floor(x / 6 + 0.4), Math.floor(z / 5 + 0.2), 39); return z > 79.5 ? LAID[Math.floor(c * LAID.length)] : QUIET[Math.floor(c * 4)]; } const q = hsh(Math.floor(x / 4 + 0.3), Math.floor(z / 4 + 0.6), 37); return q < 0.06 ? 'grid' : q > 0.90 && f.k === 'stone' ? 'low' : f.k;
  }
  function floors(w, fl, o) {
    const K = kit(w), ed = edgesOf(fl), mt = (o && o.mats) || []; for (const f of fl) { const c = stop(w, f.x0, f.y - (f.th || TH), f.z0, f.x1, f.y, f.z1, f.k === 'wood' ? 'wood' : 'stone'); c.mk = (ST[f.k] || ST.grid)[0]; }
    const wayAt = (x, z, y) => mt.find((m) => Math.abs((m.y || 0) - y) < 0.02 && inR(m, x, z));
    K.draw(() => {
      for (const f of fl) {
        f.wr = wrongs(f); const nx = Math.max(1, Math.ceil(f.x1 - f.x0 - 0.01)), nz = Math.max(1, Math.ceil(f.z1 - f.z0 - 0.01)), same = fl.filter((g) => !g.jut && Math.abs(g.y - f.y) < 0.02 && g.x0 < f.x1 + 4 && g.x1 > f.x0 - 4 && g.z0 < f.z1 + 4 && g.z1 > f.z0 - 4), on = (x, z) => same.some((g) => x > g.x0 && x < g.x1 && z > g.z0 && z < g.z1), far = (x, z, m) => (o && o.walled) || (on(x + m, z) && on(x - m, z) && on(x, z + m) && on(x, z - m));
        for (const [i, j, i1, j1, k0] of patches(nx, nz, (i, j) => { const x = Math.min(f.x1 - 0.01, f.x0 + i + 0.5), z = Math.min(f.z1 - 0.01, f.z0 + j + 0.5), k = groundAt(f, x, z, far, wayAt); return K.cut ? k + '|' + K.hour(x, z).join() : k; }))  { const [k, hr] = k0.split('|'), s = ST[k], t = k === 'way' || k === 'wayx' ? CLEAN : mul(tn(k), 0.94 + 0.12 * hsh(f.x0 + i, f.z0 + j, 38)); K.hr = hr ? hr.split(',').map(Number) : null; flat(K, s[0], f.x0 + i, f.z0 + j, Math.min(f.x1, f.x0 + i1), Math.min(f.z1, f.z0 + j1), f.y, 1, t, s[1], { rot: s[2], vc: unev }); K.hr = null; }
        flat(K, f.y > 2 ? 'glPlas' : 'glGrid', f.x0, f.z0, f.x1, f.z1, f.y - (f.th || TH), -1, [0.5, 0.52, 0.52], f.y > 2 ? 3 : 4, { st: 4 });
      }
      for (const e of ed) edge(K, e); for (const e of ed.under) upright(K, 'glGrid', e.ax, e.at, e.n, e.a, e.b, e.y0, e.y1, [0.72, 0.74, 0.74], 4); wayLines(K, fl, mt);
    });
    return ed;
  }
  // where a floor is broken off: what was laid on it, the red it is filled with, the grid under that; a dull red line along the brink
  function edge(K, e) {
    const { ax, at, n, a, b, y, f } = e, th = f.th || TH, s = ST[f.jut ? 'grid' : f.k] || ST.grid, y1 = y - 0.13, y2 = y - Math.min(0.55, th * 0.55), lo = e.lo === null ? y - th : Math.max(e.lo, y - th);
    upright(K, s[0], ax, at, n, a, b, Math.max(lo, y1), y, mul(tn(f.jut ? 'grid' : f.k), 0.92), s[1]); if (y1 > lo) upright(K, 'glCore', ax, at, n, a, b, Math.max(lo, y2), y1, [1.15, 1.1, 1.1], 1.6); if (y2 > lo) upright(K, 'glGrid', ax, at, n, a, b, lo, y2, [0.72, 0.74, 0.74], 4);
    if (e.lo === null || y - e.lo > 1) along(K, 'glGlow', ax, a, b, Math.min(at - n * 0.045, at), Math.max(at - n * 0.045, at), y - 0.02, y + 0.012, { c: mul(RED, 0.62), raw: true, g: 0, st: 8 });
  }
  // the way to the gates: laid as it was meant to be, a line of light down either side
  function wayLines(K, fl, mt) {
    for (const m of mt) { const X = m.x1 - m.x0 > m.z1 - m.z0, a = X ? m.x0 : m.z0, b = X ? m.x1 : m.z1; for (const [at, n] of X ? [[m.z0, -1], [m.z1, 1]] : [[m.x0, -1], [m.x1, 1]]) { let s = null; const put = (u) => { if (s !== null && u - s > 0.2) along(K, 'glGlow', X ? 'x' : 'z', s, u, at - 0.026, at + 0.026, (m.y || 0) + 0.001, (m.y || 0) + 0.014, { c: mul(LIT, 0.6), raw: true, g: 0, st: 9, sk: 'b' }); s = null; }; for (let u = a; u < b - 0.01; u += 0.5) { const p = u + 0.25, x = X ? p : at + n * 0.06, z = X ? at + n * 0.06 : p, h = floorAt(fl, x, z, (m.y || 0) + 0.1), ok = h !== null && Math.abs(h - (m.y || 0)) < 0.02 && !mt.some((q) => q !== m && inR(q, x, z)); if (ok && s === null) s = u; if (!ok) put(u); } put(b); } }
  }
  // what hangs under a floor: what it was cut out of, in steps, the lower the smaller
  function bodies(w, fl) {
    const K = kit(w); for (const f of fl) { if (f.way || f.jut || f.y > 3 || f.th) continue; let b = { x0: f.x0, z0: f.z0, x1: f.x1, z1: f.z1 }, y = f.y - TH; for (let i = 0; i < 4; i++) { const g = (s) => 0.8 + 2.4 * hsh(f.x0 + i * 7, f.z0 + s, 40); const q = { x0: b.x0 + g(1), z0: b.z0 + g(2), x1: b.x1 - g(3), z1: b.z1 - g(4) }; if (q.x1 - q.x0 < 2.5 || q.z1 - q.z0 < 2.5) break; const h = 1 + Math.round(2.4 * hsh(f.z0, f.x0 + i, 41)) * 0.5, mk = ['glGrid', 'glCore', 'glBrick', 'glGrid'][i], y1 = y, y0 = y - h; const c = stop(w, q.x0, y0, q.z0, q.x1, y1, q.z1, 'stone'); c.navIgnore = true; K.draw(() => { K.box(mk, q.x0, y0, q.z0, q.x1, y1, q.z1, { c: mul([1, 1, 1], 0.8 - i * 0.1), uv: [4, 1.6, 2, 4][i], g: 0, st: 6, sk: 't' }); }); b = q; y = y0; } }
  }
  // stairs of one stone each: up from u0 (at y0) to u1 (at y1), c their middle, hw half their width. Steps a quarter of a metre, drawn and felt alike
  function stairs(w, ax, u0, u1, c, hw, y0, y1, k) {
    const K = kit(w), n = Math.round((y1 - y0) / 0.25), sg = u1 > u0 ? 1 : -1, d = (u1 - u0) / n, s = ST[k || 'stone'];
    for (let i = 0; i < n; i++) { const a = u0 + d * i, b = a + d, y = y0 + (y1 - y0) * (i + 1) / n; stopA(w, ax, Math.min(a, b), Math.max(a, b), c - hw, c + hw, y0 - 0.1, y, 'stone'); }
    K.draw(() => {
      for (let i = 0; i < n; i++) { const a = u0 + d * i, b = a + d, h = (y1 - y0) / n, y = y0 + h * (i + 1), lo = Math.min(a, b), hi = Math.max(a, b), t = 0.94 + 0.12 * hsh(i, c, 7), mk = hsh(i, c + u0, 8) < 0.2 ? 'glGrid' : s[0], us = mk === 'glGrid' ? 4 : s[1], tc = mk === 'glGrid' ? mul(ONE, t) : mul(tn(k || 'stone'), t); upright(K, mk, ax === 'x' ? 'z' : 'x', a, -sg, c - hw, c + hw, y - h, y, mul(tc, 0.8), us); if (ax === 'x') flat(K, mk, lo, c - hw, hi, c + hw, y, 1, tc, us); else flat(K, mk, c - hw, lo, c + hw, hi, y, 1, tc, us); along(K, 'glPaint', ax, sg > 0 ? a - 0.004 : a - 0.045, sg > 0 ? a + 0.045 : a + 0.004, c - hw + 0.02, c + hw - 0.02, y - 0.03, y + 0.005, { c: PALE, uv: 2, g: 0, st: 4 });
        for (const q of [-1, 1]) { upright(K, 'glCore', ax, c + q * hw, q, lo, hi, y0, Math.max(y0, y - 0.12), [1, 1, 1], 1.6); upright(K, mk, ax, c + q * hw, q, lo, hi, Math.max(y0, y - 0.12), y, [0.95, 0.95, 0.95], us); } }
      upright(K, 'glCore', ax === 'x' ? 'z' : 'x', u1, sg, c - hw, c + hw, y0, y1, [1, 1, 1], 1.6); });
  }

  // ================================================================ walls in squares
  // A piece of wall: nx by ny squares of s by sy metres from u (along ax) and y up, its middle plane at v, t thick; occ(i, j): is there any of it.
  // On each side a skin of what it was finished with (A, B: names of ST) stands four centimetres out of the bare grid; where it is broken it shows red.
  // up: it stands on something. Its boxes are its squares; nobody stands on its head (skyCap) if that is over cap metres up
  function cw(w, o) {
    const K = kit(w), { ax, u, v, y, nx, ny } = o, s = o.s || 0.5, sy = o.sy || s, t = (o.t || 0.44) / 2, occ = (i, j) => i >= 0 && j >= 0 && i < nx && j < ny && !!o.occ(i, j), sd = o.sd || 0, SK = 0.04, Y = (j) => y + j * sy, X = (i) => u + i * s;
    for (const [i, j, i1, j1] of patches(nx, ny, (i, j) => (occ(i, j) ? 1 : null))) { const c = stopA(w, ax, X(i), X(i1), v - t, v + t, j === 0 && o.up ? Y(j) - 0.05 : Y(j), Y(j1), 'stone'); if (o.navIgnore) c.navIgnore = true; }
    const top = []; for (let i = 0; i < nx; i++) { let h = -1; for (let j = ny - 1; j >= 0; j--) if (occ(i, j)) { h = j + 1; break; } top.push(h); } for (let i = 0; i < nx;) { let k = i + 1; while (k < nx && top[k] === top[i]) k++; if (top[i] > 0 && Y(top[i]) - (o.gy === undefined ? y : o.gy) > (o.cap === undefined ? 1.7 : o.cap)) { if (ax === 'x') w.skyCap(X(i), Y(top[i]), v - t, X(k), v + t); else w.skyCap(v - t, Y(top[i]), X(i), v + t, X(k)); } i = k; }
    K.draw(() => {
      const near = (i, j, m) => { for (let a = -m; a <= m; a++) for (let b = -m; b <= m; b++) if (!occ(i + a, j + b) && !(o.up && j + b < 0) && !(o.open && (i + a < 0 || i + a >= nx))) return true; return false; };
      for (const q of [1, -1]) { const S = q > 0 ? o.A : o.B; if (!S) continue;
        const key = (i, j) => { if (!occ(i, j)) return null; const r = hsh(X(i), Y(j) + v, 42 + sd + q); if ((near(i, j, 1) && r < 0.8) || (near(i, j, 2) && r < 0.28)) return 'bare'; const p = hsh(Math.floor(X(i) / (s * 4)), Math.floor(Y(j) / (sy * 3)) + v, 44 + q + sd); return p < 0.13 ? (S[1] || 'paper') : p > 0.95 ? 'bare' : S[0]; };
        for (const [i, j, i1, j1, k] of patches(nx, ny, key)) { if (k === 'bare') { upright(K, 'glGrid', ax, v + q * (t - SK), q, X(i), X(i1), Y(j), Y(j1), [0.96, 0.98, 0.98], 4, { g0: o.up && j === 0 ? 0.3 : 0, gy: y }); continue; } const m = ST[k], tn2 = 0.95 + 0.1 * hsh(i + X(0), j, 45); along(K, m[0], ax, X(i), X(i1), q > 0 ? v + t - SK : v - t, q > 0 ? v + t : v - t + SK, Y(j), Y(j1), { c: mul(tn(k), tn2), uv: m[1], g: o.up && j === 0 ? 0.3 : 0, sk: q > 0 ? (ax === 'x' ? 'n' : 'w') : ax === 'x' ? 's' : 'e' }); } }
      const red = [1.05, 1, 1], a = o.B ? v - t + SK : v - t, b = o.A ? v + t - SK : v + t, px = ax === 'x' ? 'z' : 'x';
      for (const [i, j, i1, j1, k] of patches(nx + 1, ny, (i, j) => { const l = occ(i - 1, j), r = occ(i, j); return l === r ? null : l ? 1 : -1; })) for (let c = i; c < i1; c++) upright(K, 'glCore', px, X(c), k, a, b, Y(j), Y(j1), red, 1.6, { g0: o.up && j === 0 ? 0.3 : 0, gy: y });
      for (const [i, j, i1, j1, k] of patches(nx, ny + 1, (i, j) => { const l = occ(i, j - 1), r = occ(i, j); return l === r || (j === 0 && o.up) ? null : l ? 1 : -1; })) for (let c = j; c < j1; c++) { if (ax === 'x') flat(K, 'glCore', X(i), a, X(i1), b, Y(c), k, red, 1.6); else flat(K, 'glCore', a, X(i), b, X(i1), Y(c), k, red, 1.6); }
    });
  }
  // ---- the pieces that stand between
  const SKINS = [['sky', 'fwhite'], ['ppink', 'miss'], ['smear', 'pblue'], ['bigpaper', 'paper'], ['pyel', 'sky'], ['lawn', 'fblue'], ['miss', 'fwhite'], ['fwhite', 'sky'], ['brick', 'smear'], ['road', 'lawn'], ['pblue', 'smear'], ['fpink', 'smear'], ['fviol', 'sky'], ['smear', 'fyel']];
  const skin = (q) => SKINS[Math.floor(cl(q, 0, 0.999) * SKINS.length)];
  // a wall of a room that is not there: L long, h high, broken off in steps, at times a window in it
  function wall(w, x, z, y, ax, L, h, q) {
    const n = Math.round(L / 0.5), m = Math.round(h / 0.5), r = (i, k) => hsh(x * 3 + i, z * 5 + k, 46), top = []; let d = Math.round(r(0, 1) * 3); for (let i = 0; i < n; i++) { if (i % 2 === 0) d = cl(d + Math.round((r(i, 2) - 0.5) * 3.2), 0, Math.max(1, m - 3)); top.push(m - (i < 2 || i > n - 3 ? Math.max(d, 1 + Math.round(r(i, 3) * 2)) : d)); }
    const wn = q > 0.45 && m >= 6 && n >= 9 ? [Math.round(n * (0.3 + 0.25 * r(1, 4))), 2 + (q > 0.8 ? 0 : 1)] : null; cw(w, { ax, u: (ax === 'x' ? x : z) - n * 0.25, v: ax === 'x' ? z : x, y, nx: n, ny: m, up: true, A: skin(r(2, 5)), B: skin(r(3, 6)), sd: Math.round(q * 9), occ: (i, j) => j < top[i] && !(wn && i >= wn[0] && i < wn[0] + 3 && j >= wn[1] && j < wn[1] + 2) });
  }
  // the same off the ground: its foot at 2.5 m, one walks under it
  function hang(w, x, z, y, ax, L, h, q, up) {
    const n = Math.round(L / 0.5), m = Math.round(h / 0.5), r = (i, k) => hsh(x * 3 + i, z * 5 + k, 47), lo = [], hi = []; for (let i = 0; i < n; i++) { const e = i < 2 || i > n - 3 ? 1 : 0; lo.push(Math.round(r(i >> 1, 1) * 1.6) + e); hi.push(m - Math.round(r(i >> 1, 2) * 1.8) - e); } cw(w, { ax, u: (ax === 'x' ? x : z) - n * 0.25, v: ax === 'x' ? z : x, y: y + (up === undefined ? 2.5 : up), gy: y, cap: 0, nx: n, ny: m, A: skin(r(2, 5)), B: skin(r(3, 6)), sd: Math.round(q * 9), occ: (i, j) => j >= lo[i] && j < hi[i] });
  }
  // a low wall, 1.1 m: cover, and what is left of the rim of a floor
  function low(w, x, z, y, ax, L, q, o) { const K0 = kit(w), n = Math.max(2, Math.round(L / 0.5)), r = (i) => hsh(x * 3 + i, z * 5, 48); cw(w, Object.assign({ ax, u: (ax === 'x' ? x : z) - L / 2, v: ax === 'x' ? z : x, y, nx: n, ny: 2, s: L / n, sy: 0.55, t: 0.4, up: true, A: K0.calm ? ['dstone', 'fplum'] : skin(r(70)), B: K0.calm ? ['dstone', 'fdusk'] : skin(r(71)), sd: Math.round(q * 9), occ: (i, j) => j === 0 || (i > 0 && i < n - 1 && r(i >> 1) > 0.16) }, o)); }
  // a pillar whose middle has slipped: flags below and above, a collar; where the parts do not meet it is red. Its parts stop you as they stand
  function pillar(w, x, z, y, h, r, q, rod) {
    const K = kit(w), n = h > 5 ? 4 : 3, P = [], cut = [0]; for (let i = 1; i < n; i++) cut.push(h * (i + (hsh(x, z + i, 49) - 0.5) * 0.5) / n); cut.push(h); for (let i = 0; i < n; i++) { const g = i === 0 || (i === n - 1 && !rod) ? 0 : 0.3; P.push([Math.round((hsh(x + i, z, 50) - 0.5) * 2) * g, Math.round((hsh(x, z + i, 51) - 0.5) * 2) * g, cut[i], cut[i + 1]]); } if (P[1][0] === 0 && P[1][1] === 0) P[1][q < 0.5 ? 0 : 1] = 0.3;
    P.forEach(([dx, dz, a, b], i) => { stop(w, x + dx - r, y + a - (i ? 0 : 0.1), z + dz - r, x + dx + r, y + b, z + dz + r, 'stone'); const kd = K.calm ? 'dstone' : i === n - 1 ? 'grid' : ['stone', 'smear', 'fyel', 'sky', 'miss', 'brick', 'lawn', 'pblue', 'fpink'][Math.floor(hsh(x + i * 3, z - i, 57) * 9)], s = ST[kd][0]; K.draw(() => { const e = 0.05; K.box(s, x + dx - r + e, y + a, z + dz - r + e, x + dx + r - e, y + b, z + dz + r - e, { c: tn(kd), uv: ST[kd][1], g: i ? 0 : 0.35, sk: 'tb' }); flat(K, 'glCore', x + dx - r, z + dz - r, x + dx + r, z + dz + r, y + b, 1, [1.1, 1, 1], 1.6); if (i) flat(K, 'glCore', x + dx - r, z + dz - r, x + dx + r, z + dz + r, y + a, -1, [0.9, 0.9, 0.9], 1.6);
      for (const yy of [a, b - 0.22]) K.box(i === n - 1 ? 'glGrid' : 'glStone', x + dx - r, y + yy, z + dz - r, x + dx + r, y + yy + 0.22, z + dz + r, { c: K.calm ? [0.62, 0.58, 0.80] : [1.12, 1.1, 1.14], uv: 4, g: 0, sk: yy === a ? 'b' : 't' }); }); });
    const l = P[n - 1]; w.skyCap(x + l[0] - r, y + h, z + l[1] - r, x + l[0] + r, z + l[1] + r);
  }
  // a block of a metre (or a and a half): the thing that stands in for what was to come; a frame of worn metal round each face, another picture on one
  function block(w, x, y, z, hx, hy, hz, q) { const K = kit(w); stop(w, x - hx, y, z - hz, x + hx, y + hy, z + hz, 'stone'); const k = BLK[Math.floor(q * 7.99)], f = ['e', 'w', 's', 'n'][Math.floor(q * 37) % 4], e = 0.035, b = 0.07, c = q < 0.4 ? TEAL : q < 0.7 ? [0.42, 0.13, 0.19] : [0.45, 0.43, 0.36]; K.draw(() => { const A = [x - hx + e, y + e, z - hz + e, x + hx - e, y + hy - e, z + hz - e]; const g = 'ewsntb'.replace(f, ''), top = f + 'ew'.replace(f, ''), k2 = K.calm ? 'dstone' : 'grid'; void top; K.box(ST[k2][0], ...A, { c: tn(k2), uv: 4, g: 0.25, sk: f }); K.box(ST[k][0], ...A, { c: mul(tn(k), K.calm ? 0.6 : 1), uv: ST[k][1], g: 0.25, sk: g }); const o = { c, uv: 2, g: 0 }; for (const s of [-1, 1]) for (const t of [-1, 1]) { const p = (v, h, d) => [d > 0 ? v + h - b : v - h, d > 0 ? v + h : v - h + b], X = p(x, hx, s), Z = p(z, hz, t), Yy = s > 0 ? [y + hy - b, y + hy] : [y, y + b]; K.box('glPaint', X[0], y, Z[0], X[1], y + hy, Z[1], o); K.box('glPaint', x - hx + b, Yy[0], Z[0], x + hx - b, Yy[1], Z[1], o); K.box('glPaint', X[0], t > 0 ? y + hy - b : y, z - hz + b, X[1], t > 0 ? y + hy : y + b, z + hz - b, o); } }); }
  function blocks(w, x, z, y, q) { block(w, x - 0.55, y, z - 0.3, 0.6, 1.2, 0.6, q); block(w, x + 0.75, y, z + 0.1, 0.6, 1.2, 0.6, (q * 7.3) % 1); if (q > 0.4) block(w, x + 0.05, y + 1.2, z - 0.1, 0.5, 1.0, 0.5, (q * 3.7) % 1); if (q > 0.4) w.skyCap(x - 0.45, y + 2.2, z - 0.6, x + 0.55, z + 0.4); }
  // five steps to nowhere
  function steps(w, x, z, y, ax, q) { const s = q < 0.5 ? 1 : -1, u = ax === 'x' ? x : z; stairs(w, ax, u - s * 1.0, u + s * 1.0, ax === 'x' ? z : x, 1.0, y, y + 1.25, kit(w).calm ? 'dstone' : q < 0.3 ? 'fyel' : q < 0.6 ? 'smear' : 'sky'); }
  // a door in its frame with no house to it, shut; the same on both sides
  function door(w, x, z, y, ax, q) { const K = kit(w), u = ax === 'x' ? x : z, v = ax === 'x' ? z : x, A = (mk, a, b, t, y0, y1, c, uv, sk) => along(K, mk, ax, u + a, u + b, v - t, v + t, y + y0, y + y1, { c, uv: uv || 2, g: y0 < 0.1 ? 0.3 : 0, sk: sk || '' }); for (const s of [-1, 1]) stopA(w, ax, u + (s > 0 ? 0.62 : -0.9), u + (s > 0 ? 0.9 : -0.62), v - 0.22, v + 0.22, y - 0.05, y + 2.75, 'wood'); stopA(w, ax, u - 0.62, u + 0.62, v - 0.08, v + 0.08, y - 0.05, y + 2.4, 'wood'); stopA(w, ax, u - 0.62, u + 0.62, v - 0.22, v + 0.22, y + 2.4, y + 2.75, 'wood').navIgnore = true; if (ax === 'x') w.skyCap(u - 0.9, y + 2.75, v - 0.22, u + 0.9, v + 0.22); else w.skyCap(v - 0.22, y + 2.75, u - 0.9, v + 0.22, u + 0.9);
    const c = q < 0.34 ? [0.34, 0.52, 0.50] : q < 0.67 ? [0.55, 0.22, 0.25] : [0.66, 0.60, 0.42]; K.draw(() => { A('glPaint', -0.9, -0.62, 0.22, 0, 2.75, [0.82, 0.8, 0.7]); A('glPaint', 0.62, 0.9, 0.22, 0, 2.4, [0.82, 0.8, 0.7]); A('glGrid', 0.62, 0.9, 0.22, 2.4, 2.75, [1, 1, 1], 4); A('glPaint', -0.62, 0.62, 0.22, 2.4, 2.75, [0.82, 0.8, 0.7]); A('glPaint', -0.62, 0.62, 0.05, 0.02, 2.4, c); for (const [a, b] of [[-0.5, -0.06], [0.06, 0.5]]) for (const [p, r] of [[0.2, 0.95], [1.15, 2.22]]) { for (const s of [-1, 1]) along(K, 'glPaint', ax, u + a, u + b, v + (s > 0 ? 0.05 : -0.08), v + (s > 0 ? 0.08 : -0.05), y + p, y + r, { c: mul(c, 0.82), uv: 2, g: 0 }); } for (const s of [-1, 1]) along(K, 'glPaint', ax, u + 0.5, u + 0.56, v + (s > 0 ? 0.05 : -0.13), v + (s > 0 ? 0.13 : -0.05), y + 1.02, y + 1.1, { c: [0.9, 0.72, 0.3], uv: 1, g: 0 }); });
  }
  // one bench set down three times, each a little on from the last and less finished
  function benches(w, x, z, y, ax, q) { const K = kit(w), X = ax === 'x', P = (a, b) => (X ? [x + a, z + b] : [x - b, z + a]), m = MM(x, y, z, 0, X ? 0 : -PI / 2, 0); { const bx = (a0, b0, a1, b1, l, h) => { const p = P(a0, b0), r = P(a1, b1), q = [Math.min(p[0], r[0]), Math.min(p[1], r[1]), Math.max(p[0], r[0]), Math.max(p[1], r[1])]; w.openWork(stop(w, q[0], y - 0.02, q[1], q[2], y + h, q[3], 'wood'), [[q[0], y + l, q[1], q[2], y + h, q[3]]]); }; for (let i = 0; i < 3; i++) { const a = -0.5 + i * 0.5, b = -0.42 + i * 0.42; bx(a - 0.9, b - 0.28, a + 0.9, b + 0.28, 0.42, 0.48); bx(a - 0.9, b - 0.28, a + 0.9, b - 0.19, 0.48, 1.0); } }   // (a shot goes under the seat, a body does not)
    K.draw(() => { for (let i = 0; i < 3; i++) { const a = -0.5 + i * 0.5, b = -0.42 + i * 0.42, k = i === 2 ? 'glWood' : i === 1 ? 'glLow' : 'glGrid', uv = i === 2 ? 2 : 4, B = (a0, y0, b0, a1, y1, b1) => K.box(k, a + a0, y0, b + b0, a + a1, y1, b + b1, { c: [1.05, 1.02, 1], uv, g: 0 }, m); for (const s of [-0.84, 0.72]) { B(s, 0, -0.26, s + 0.12, 0.42, -0.16); B(s, 0, 0.16, s + 0.12, 0.42, 0.26); } for (let j = 0; j < 4; j++) B(-0.9, 0.42, -0.28 + j * 0.143, 0.9, 0.48, -0.28 + j * 0.143 + 0.125); for (const h of [0.60, 0.80]) B(-0.9, h, -0.27, 0.9, h + 0.16, -0.20); for (const s of [-0.8, 0.72]) B(s, 0.48, -0.28, s + 0.08, 1.0, -0.2); } }); void q;
  }
  // a street lamp: the grid at its foot, iron above, a square lamp at its head
  function lamp(w, x, z, y, o) { o = o || {}; const K = kit(w), h = o.h || 4.2; stop(w, x - 0.24, y - 0.05, z - 0.24, x + 0.24, y + 0.5, z + 0.24, 'metal'); stop(w, x - 0.09, y + 0.5, z - 0.09, x + 0.09, y + h, z + 0.09, 'metal'); stop(w, x - 0.3, y + h, z - 0.3, x + 0.3, y + h + 0.72, z + 0.3, 'metal').navIgnore = true; w.skyCap(x - 0.3, y + h + 0.72, z - 0.3, x + 0.3, z + 0.3); w.addLight(x, y + h - 0.3, z, { flame: 0, emit: false, steady: true, intensity: o.I || 7.5, range: o.R || 15, color: '#dff2dc', prio: o.prio || 1 }); K.emit(x, y + h - 0.2, z, [0.86, 1, 0.88], o.k || 1.15, 5);
    K.draw(() => { K.box('glGrid', x - 0.24, y, z - 0.24, x + 0.24, y + 0.5, z + 0.24, { c: [1, 1, 1], uv: 4, g: 0.2 }); const c = [0.24, 0.34, 0.33], B = (a, b, r, k) => K.box('glPaint', x - r, y + a, z - r, x + r, y + b, z + r, { c: k || c, uv: 2, g: 0 }); B(0.5, 0.62, 0.17); B(0.62, h - 0.15, 0.08); B(1.5, 1.6, 0.12); B(h - 0.55, h - 0.45, 0.12); B(h - 0.15, h, 0.2); B(h, h + 0.08, 0.3); B(h + 0.62, h + 0.72, 0.3); for (const s of [-1, 1]) for (const t of [-1, 1]) K.box('glPaint', x + s * 0.27 - 0.03, y + h + 0.08, z + t * 0.27 - 0.03, x + s * 0.27 + 0.03, y + h + 0.62, z + t * 0.27 + 0.03, { c, uv: 2, g: 0 }); K.box('glGlow', x - 0.2, y + h + 0.08, z - 0.2, x + 0.2, y + h + 0.58, z + 0.2, { c: [2.0, 2.4, 1.95], raw: true, g: 0 }); for (const n of [[0, 0, 1], [0, 0, -1], [1, 0, 0], [-1, 0, 0]]) K.halo(x + n[0] * 0.32, y + h + 0.35, z + n[2] * 0.32, n, 0.95, [0.8, 1, 0.84], 0.2); });
  }
  // a tree: a trunk with two limbs, its leaves still in the boxes they were blocked out with, small ones at the edge; some are bare grid
  function tree(w, x, z, y, q) { const K = kit(w), h = 3.0 + 0.8 * q, L = [], e = (v) => Math.round(v * 8) / 8; stop(w, x - 0.22, y - 0.05, z - 0.22, x + 0.22, y + h, z + 0.22, 'wood'); for (let i = 0; i < 15; i++) { const a = i * 2.39996 + q * 6, t = i / 14, r = 0.25 + 1.35 * Math.sqrt(t), s = lerp(0.72, 0.3, t) * (0.85 + 0.3 * hsh(i, x, 52)), v = (0.95 - t) * 1.15 + 0.7 * hsh(i, x + z, 54); L.push([x + e(Math.cos(a) * r), y + h - 0.35 + e(v), z + e(Math.sin(a) * r), e(s), e(s * (0.9 + 0.5 * hsh(i, z, 53)))]); } for (const [a, b, c, s, t] of L) { stop(w, a - s, b, c - s, a + s, b + t, c + s, 'wood').navIgnore = true; w.skyCap(a - s, b + t, c - s, a + s, c + s); } K.shade(x, z, 3.0, 0.74, y + 3);
    K.draw(() => { K.box('glWood', x - 0.22, y, z - 0.22, x + 0.22, y + h * 0.62, z + 0.22, { c: [0.72, 0.68, 0.64], uv: 2, g: 0.3 }); K.box('glGrid', x - 0.22, y + h * 0.62, z - 0.22, x + 0.22, y + h, z + 0.22, { c: [0.9, 0.9, 0.84], uv: 4, g: 0 }); K.box('glWood', x - 0.3, y, z - 0.3, x + 0.3, y + 0.16, z + 0.3, { c: [0.6, 0.56, 0.52], uv: 2, g: 0 }); const pk = q > 0.55; L.forEach(([a, b, c, s, t], i) => { const d = 0.004 * i, g = i > 9 && i % 4 === 2; K.box(g ? 'glGrid' : 'glLeaf', a - s + d, b + d, c - s + d, a + s - d, b + t - d, c + s - d, { c: g ? [0.72, 0.82, 0.66] : mul(pk ? [3.0, 1.1, 2.4] : [1.5, 1.7, 1.2], 0.9 + 0.3 * hsh(i, x, 55)), uv: g ? 4 : 1, g: 0 }); }); });
  }

  // a house of which only the edges are there: four posts, the beams over them, the ridge. One walks through it
  function wire(w, x, z, y, ax, q) {
    const K = kit(w), X = ax === 'x', hx = X ? 2.2 : 1.7, hz = X ? 1.7 : 2.2, t = 0.055, H = 2.8, c = q < 0.5 ? [1.5, 1.5, 1.55] : [1.5, 1.15, 0.25];
    for (const a of [-1, 1]) for (const b of [-1, 1]) { stop(w, x + a * hx - 0.08, y - 0.02, z + b * hz - 0.08, x + a * hx + 0.08, y + H + 0.06, z + b * hz + 0.08, 'metal'); }
    for (const a of [-1, 1]) { stop(w, x - hx, y + H - 0.06, z + a * hz - 0.06, x + hx, y + H + 0.06, z + a * hz + 0.06, 'metal').navIgnore = true; stop(w, x + a * hx - 0.06, y + H - 0.06, z - hz, x + a * hx + 0.06, y + H + 0.06, z + hz, 'metal').navIgnore = true; } w.skyCap(x - hx - 0.1, y + H + 0.06, z - hz - 0.1, x + hx + 0.1, z + hz + 0.1);
    K.draw(() => { const o = { c, raw: true, g: 0, st: 9, uv: 2 }, rod = (A, B) => { const a = V(...A), b = V(...B), d = b.clone().sub(a), m = new THREE.Matrix4().compose(a.clone().add(b).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.clone().normalize()), V(1, 1, 1)); K.box('glGlow', -t, -d.length() / 2, -t, t, d.length() / 2, t, o, m); }, p = (a, h, b) => [x + a * hx, y + h, z + b * hz];
      for (const a of [-1, 1]) for (const b of [-1, 1]) rod(p(a, 0, b), p(a, H, b)); for (const a of [-1, 1]) { rod(p(-1, H, a), p(1, H, a)); rod(p(a, H, -1), p(a, H, 1)); rod(p(-1, 0.02, a), p(1, 0.02, a)); rod(p(a, 0.02, -1), p(a, 0.02, 1)); }
      const R = (e) => (X ? p(e, H + 1.5, 0) : p(0, H + 1.5, e)); rod(R(-1), R(1)); for (const e of [-1, 1]) for (const s of [-1, 1]) rod(X ? p(e, H, s) : p(s, H, e), R(e)); for (const s of [-1, 1]) rod(X ? p(-1, H, s) : p(s, H, -1), R(1)); });
  }
  // a corner of a room turned out: its paper outside with its window; within, the back of it, one colour; a table and chairs stand on the wall
  function room(w, x, z, y, ax, q) {
    const K = kit(w), X = ax === 'x', sd = q < 0.5 ? 1 : -1, at = (a, b) => (X ? [x + a, z + b * sd] : [x + b * sd, z + a]), HH = 3.5, A = q < 0.5 ? ['bigpaper', 'paper'] : ['ppink', 'paper'], B = [['fwhite', 'fwhite'], ['fpink', 'fpink'], ['fyel', 'fyel']][Math.floor(q * 2.99)], [u0, v0] = at(0, -1.3), full = { s: 0.5, t: 0.24, up: true, ny: 7, y, sd: 3 };
    const v = X ? v0 : u0, u = X ? u0 : v0; cw(w, Object.assign({ ax, u: u - 2.25, v, nx: 9, A: sd > 0 ? B : A, B: sd > 0 ? A : B, occ: () => true }, full));
    const o2 = X ? z : x, e = o2 + sd * 0.07, ends = u - 2.25 + 0.12; cw(w, Object.assign({ ax: X ? 'z' : 'x', u: e - 1.25, v: ends, nx: 5, A: B, B: A, occ: (i, j) => !(i > 0 && i < 4 && j > 1 && j < 5) }, full));
    // (the table, its feet on the wall)
    const p = (a, h, d) => { const k = v + sd * (0.12 + d); return X ? [u + a, y + h, k] : [k, y + h, u + a]; }, bx = (mk, a0, h0, d0, a1, h1, d1, c, uv) => { const P = p(a0, h0, d0), R = p(a1, h1, d1); K.box(mk, Math.min(P[0], R[0]), Math.min(P[1], R[1]), Math.min(P[2], R[2]), Math.max(P[0], R[0]), Math.max(P[1], R[1]), Math.max(P[2], R[2]), { c, uv: uv || 2, g: 0 }); };
    { const b = (d0) => { const P = p(-0.3, 2.1, d0), R = p(1.5, 3.3, 0.8); return [Math.min(P[0], R[0]), P[1], Math.min(P[2], R[2]), Math.max(P[0], R[0]), R[1], Math.max(P[2], R[2])]; }, c = stop(w, ...b(0), 'wood'); c.navIgnore = true; w.openWork(c, [b(0.72)]); w.skyCap(c.x0, c.y1, c.z0, c.x1, c.z1); }   // (between its feet: shots pass, bodies do not)
    K.draw(() => { const W = [1.15, 0.95, 0.8]; bx('glWood', -0.3, 2.1, 0.72, 1.5, 3.3, 0.8, W); for (const a of [-0.22, 1.34]) for (const h of [2.18, 3.14]) bx('glWood', a, h, 0, a + 0.08, h + 0.08, 0.72, W); bx('glFlat', 0.3, 2.5, 0.8, 0.6, 2.8, 0.82, [1.2, 1.2, 1.2]); bx('glFlat', 0.75, 2.55, 0.8, 0.85, 2.65, 0.95, [0.4, 0.6, 1.1]); });
  }
  // a flight of stairs lying on its side: what were its steps stand up, each deeper than the last
  function fallen(w, x, z, y, ax, q) {
    const K = kit(w), X = ax === 'x', s = q < 0.5 ? 1 : -1, n = 7, k = ['fyel', 'smear', 'stone', 'fpink'][Math.floor(q * 3.99)]; for (let i = 0; i < n; i++) { const a = (i - n / 2) * 0.5 * s, b = a + 0.5 * s, d = 0.24 * (i + 1), A = [Math.min(a, b), Math.max(a, b)], c = X ? [x + A[0], z - 0.84, x + A[1], z - 0.84 + d] : [x - 0.84, z + A[0], x - 0.84 + d, z + A[1]]; stop(w, c[0], y - 0.05, c[1], c[2], y + 1.25, c[3], 'stone'); K.draw(() => { K.box(ST[k][0], c[0], y, c[1], c[2], y + 1.25, c[3], { c: mul(tn(k), 0.96 + 0.06 * (i % 2)), uv: ST[k][1], g: 0.25, sk: i && i < n - 1 ? '' : '' }); for (const h of [0.02, 1.2]) { const f = c[X ? 3 : 2]; if (X) K.box('glPaint', c[0], y + h, f - 0.03, c[2], y + h + 0.045, f + 0.006, { c: PALE, g: 0 }); else K.box('glPaint', f - 0.03, y + h, c[1], f + 0.006, y + h + 0.045, c[3], { c: PALE, g: 0 }); } }); }
  }
  // water that stopped as it fell: the stream, what it throws up where it lands, every drop where it was
  function pour(w, x, z, y, ax, q) {
    const K = kit(w), H = 3.3 + q, C = [0.30, 0.62, 0.92]; stop(w, x - 0.2, y - 0.02, z - 0.2, x + 0.2, y + H, z + 0.2, 'stone'); w.skyCap(x - 0.2, y + H, z - 0.2, x + 0.2, z + 0.2); void ax;
    K.draw(() => { K.skin('glWater', 14, 22, (i, j) => { const a = i / 14 * TAU, t = j / 22, r = (t < 0.12 ? lerp(0.62, 0.2, Math.pow(t / 0.12, 0.5)) : 0.17 + 0.05 * Math.sin(t * 19 + q * 9)) * (1 + 0.18 * Math.sin(a * 3 + t * 9)) * (t > 0.97 ? 0.3 : 1); return [x + Math.cos(a) * r, y + 0.015 + t * H, z + Math.sin(a) * r]; }, { wrap: true, c: C, uv: (i, j) => [i, j] });
      const g = gk('dropG', () => new THREE.SphereGeometry(1, 7, 5)); for (let i = 0; i < 46; i++) { const a = i * 2.39996, e = hsh(i, x, 110), r = 0.45 + 1.3 * e, h = (1.75 - r) * (0.3 + 1.1 * hsh(i, z, 111)) + 0.05, s = 0.025 + 0.06 * hsh(z, i, 112), m = MM(x + Math.cos(a) * r, y + h, z + Math.sin(a) * r, 0, 0, 0); m.scale(V(s, s * (1 + e), s)); K.geo('glWater', g, m, C); } });
  }

  // ================================================================ the bounds of a place
  // A wall all along a side, put together from the walls of houses that were never one street: one flat face stops you (at), its head broken off
  // in steps between 9 and 12 m; over that nobody gets (w.skyCap), shots and sight do
  const HB = 12, BAY_W = 4.9, DEEP = -24;
  const HOUSE = [['smear', 'sky'], ['ppink', 'pblue'], ['brick', 'miss'], ['lawn', 'fwhite'], ['pblue', 'smear'], ['fwhite', 'bigpaper'], ['pyel', 'sky'], ['road', 'ppink'], ['miss', 'pyel'], ['bigpaper', 'fblue'], ['smearr', 'brick']];
  // (out in the open what is behind a foe's back, a storey high, is of one dark colour a house; all the noise is over it)
  const PLINTH = ['fdusk', 'fviol', 'fplum', 'road', 'dstone', 'fdusk', 'brick'];
  // (behind a guardian, pale as they are: dark, of one colour, as high as its walls go)
  const STILL = [['fplum', 'fdusk'], ['fdusk', 'fplum'], ['dstone', 'fplum'], ['fplum', 'fplum']];
  function hoard(w, side, W, D, a, b, o) {
    if (b - a < 0.3) return; o = o || {}; const K = kit(w), X = side === 'N' || side === 'S', n = side === 'W' || side === 'N' ? 1 : -1, at = o.at !== undefined ? o.at : n > 0 ? 0 : X ? D : W, ax = X ? 'x' : 'z', back = o.back !== undefined ? o.back : at - n * 3, lo = o.lo === undefined ? 0 : o.lo, sd = o.sd || 0;
    const v0 = Math.min(at, back), v1 = Math.max(at, back), segs = []; let u = a; for (const g of (o.doors || []).slice().sort((p, q) => p - q)) { if (g - BAY_W > u) segs.push([u, g - BAY_W]); u = Math.max(u, g + BAY_W); } if (b > u) segs.push([u, b]);
    for (const [p, q] of segs) {
      const m = Math.max(1, Math.round((q - p) / 4)), L = []; for (let i = 0; i < m; i++) { const c = lerp(p, q, i / m), d = lerp(p, q, (i + 1) / m), h = o.flat ? HB : HB - Math.round(3 * hsh(c + sd, at, 50)); L.push([c, d, h]); stopA(w, ax, c, d, v0, v1, lo - 0.5, h, 'stone'); if (X) w.skyCap(c, h, v0, d, v1); else w.skyCap(v0, h, c, v1, d); }
      K.draw(() => { const px = ax === 'x' ? 'z' : 'x'; L.forEach(([c, d, h], i) => { front(K, ax, at, n, c, d, h, sd); if (lo < -2) { upright(K, 'glGrid', ax, at, n, c, d, -4, 0, [0.66, 0.7, 0.7], 4); upright(K, 'glCore', ax, at, n, c, d, DEEP, -4, [0.5, 0.5, 0.55], 1.6, { st: 6 }); }
        along(K, 'glCore', ax, c, d, v0, v1, h - 0.03, h, { c: [1, 1, 1], uv: 1.6, g: 0, st: 4, sk: 'b' }); for (const [e, k, j] of [[c, -1, i - 1], [d, 1, i + 1]]) { const y = L[j] ? L[j][2] : lo < -2 ? 0 : h; if (y < h) upright(K, 'glCore', px, e, k, v0, v1, y, h, [1.1, 1, 1], 1.6, { st: 3 }); } }); });
    }
  }
  // the face of one length of it: a house's wall below and above a band, windows, here and there a door that leads out at no floor
  function front(K, ax, at, n, a, b, h, sd) {
    const calm = K.calm && (ax === 'x' ? at : (a + b) / 2) < K.calm, HL = calm ? STILL : HOUSE, hq = hsh(Math.floor((a + 1.5 + sd) / 13), at + sd, 51), hs0 = HL[Math.floor(hq * HL.length)], low = !K.calm, hs = low ? [PLINTH[Math.floor(((hq * 17.3) % 1) * PLINTH.length)], hs0[1]] : hs0, nx = Math.max(1, Math.round(b - a)), s = (b - a) / nx, r0 = hsh(a, at + sd, 52), B = 3.4, ys = [0, 1.15, 2.3, B, 4.5, 5.6, 6.7, 7.8, 8.9, 10, 11, 12].filter((y) => y < h - 0.3).concat(h), q = [Math.min(at, at + n * 0.05), Math.max(at, at + n * 0.05)];
    for (const [i, j, i1, j1, k] of patches(nx, ys.length - 1, (i, j) => { const r = hsh(a + i, ys[j] + at, 53), t = ys.length - 2 - j; if ((t < 1 && r < 0.75) || (t < 2 && r < 0.35)) return calm ? 'dstone' : 'grid'; if (calm) return hsh(Math.floor((a + i) / 2.6), Math.floor(j / 2) + at, 54) > 0.9 ? 'fdusk' : ys[j] < B - 0.1 ? hs[0] : hs[1]; const p = hsh(Math.floor((a + i) / 2.6), Math.floor(j / 2) + at, 54); if (low && ys[j] < B - 0.1) return hs[0]; if (p < 0.07) return 'grid'; if (p > 0.86) return BLK[Math.floor(hsh(Math.floor((a + i) / 2.6), j >> 1, 55) * 8)]; return ys[j] < B - 0.1 ? hs[0] : hs[1]; })) { const m = ST[k], t = k === 'grid' ? 0.95 : 0.93 + 0.1 * hsh(a + i, j, 56); upright(K, m[0], ax, at, n, a + i * s, a + i1 * s, ys[j], ys[j1], mul(tn(k), t), m[1], { g0: j ? 0 : 0.35, gy: 0, rot: m[2] }); }
    along(K, 'glStone', ax, a, b, q[0], q[1], B - 0.12, B + 0.14, { c: [1.05, 1.04, 0.98], uv: 4, g: 0, st: 4 }); along(K, 'glStone', ax, a, b, q[0], q[1], 0, 0.32, { c: [0.82, 0.82, 0.78], uv: 4, g: 0, st: 4 });
    const box = (mk, u0, u1, d0, d1, y0, y1, c, raw) => along(K, mk, ax, u0, u1, Math.min(at + n * d0, at + n * d1), Math.max(at + n * d0, at + n * d1), y0, y1, { c, uv: 2, g: 0, raw }); const u = (a + b) / 2;
    if (b - a > 3 && r0 < 0.62 && h > 8.5) { const y = 4.7 + (r0 < 0.14 ? 0.7 : 0), lit = hsh(a, at + sd, 57) < 0.3, c = r0 < 0.3 ? [0.74, 0.74, 0.66] : [0.30, 0.42, 0.42]; box(lit ? 'glGlow' : 'glBlack', u - 0.6, u + 0.6, 0.004, 0.02, y, y + 1.9, lit ? [0.62, 0.50, 0.28] : [1, 1, 1], lit); for (const e of [-0.68, 0.6]) box('glPaint', u + e, u + e + 0.08, 0, 0.06, y - 0.08, y + 1.98, c); for (const e of [-0.08, 0.92, 1.9]) box('glPaint', u - 0.6, u + 0.6, 0, e === 0.92 ? 0.045 : 0.06, y + e, y + e + 0.08, c); box('glPaint', u - 0.03, u + 0.03, 0.02, 0.045, y, y + 1.9, c); box('glStone', u - 0.85, u + 0.85, 0, 0.09, y - 0.22, y - 0.08, [1.05, 1.05, 1]); if (lit) K.emit(ax === 'x' ? u : at + n * 1.2, y + 0.8, ax === 'x' ? at + n * 1.2 : u, [1, 0.8, 0.45], 0.4, 2.5); }
    else if (b - a > 3 && r0 > 0.86) { const y = 2.6, c = [0.50, 0.22, 0.25]; box('glPaint', u - 0.55, u + 0.55, 0.0, 0.03, y, y + 2.2, c); for (const e of [-0.67, 0.55]) box('glPaint', u + e, u + e + 0.12, 0, 0.07, y, y + 2.32, [0.78, 0.76, 0.66]); box('glPaint', u - 0.55, u + 0.55, 0, 0.07, y + 2.2, y + 2.32, [0.78, 0.76, 0.66]); box('glPaint', u - 0.4, u + 0.4, 0.03, 0.045, y + 0.25, y + 0.95, mul(c, 0.8)); box('glPaint', u - 0.4, u + 0.4, 0.03, 0.045, y + 1.15, y + 2.0, mul(c, 0.8)); box('glStone', u - 0.7, u + 0.7, 0, 0.09, y - 0.14, y, [1, 1, 1]); }
  }
  // a cube of light that hangs in the air by itself, a dark frame about it, over every head; nobody stands on it
  function cube(w, x, y, z, s, o) { o = o || {}; const K = kit(w), c = o.c || [1.9, 2.35, 1.95], e = o.e || [0.85, 1, 0.88]; stop(w, x - s, y - s, z - s, x + s, y + s, z + s, 'metal').navIgnore = true; w.skyCap(x - s, y + s, z - s, x + s, z + s); if (o.k !== 0) K.emit(x, y - 0.5, z, e, o.k || 0.9, o.r || 5); if (o.I) w.addLight(x, y - 0.3, z, { flame: 0, emit: false, steady: true, intensity: o.I, range: o.R || 15, color: '#dff2dc', prio: 1.1 }); K.draw(() => { K.box('glGlow', x - s * 0.8, y - s * 0.8, z - s * 0.8, x + s * 0.8, y + s * 0.8, z + s * 0.8, { c, raw: true, g: 0 }); const f = [0.2, 0.30, 0.30], t = s * 0.1; for (const a of [-1, 1]) for (const b of [-1, 1]) { const p = (v, q) => [v + q * s - (q > 0 ? t * 2 : 0), v + q * s + (q > 0 ? 0 : t * 2)], X = p(x, a), Y = p(y, b), Z = p(z, b), X2 = p(x, b), Y2 = p(y, a); K.box('glPaint', X[0], y - s, Z[0], X[1], y + s, Z[1], { c: f, uv: 1, g: 0 }); K.box('glPaint', X[0], Y[0], z - s, X[1], Y[1], z + s, { c: f, uv: 1, g: 0 }); K.box('glPaint', x - s, Y2[0], Z[0], x + s, Y2[1], Z[1], { c: f, uv: 1, g: 0 }); void X2; } if (o.halo !== 0) for (const n of [[0, 0, 1], [0, 0, -1], [1, 0, 0], [-1, 0, 0]]) K.halo(x + n[0] * (s + 0.03), y, z + n[2] * (s + 0.03), n, s * 2.6, e, 0.2); }); }
  // a pillar of light beside a gate: dark posts about a shaft of it, 15 m, over everything that stands before it
  function beacon(w, x, z, y, h) { const K = kit(w), c = stop(w, x - 0.3, y, z - 0.3, x + 0.3, y + h, z + 0.3, 'metal'); c.navIgnore = true; w.skyCap(x - 0.3, y + h, z - 0.3, x + 0.3, z + 0.3); K.draw(() => { for (let v = 0, i = 0; v < h - 0.1; i++) { const d = Math.min(h - v, 1.4 + 1.3 * hsh(i, x, 58)), g = 0.16; K.box('glGlow', x - 0.17, y + v + g, z - 0.17, x + 0.17, y + v + d, z + 0.17, { c: [1.75, 2.5, 2.05], raw: true, g: 0, st: 9, sk: 'tb' }); K.box('glStone', x - 0.3, y + v, z - 0.3, x + 0.3, y + v + g, z + 0.3, { c: [0.9, 0.95, 0.9], uv: 4, g: 0 }); v += d; } for (const a of [-1, 1]) for (const b of [-1, 1]) K.box('glPaint', x + a * 0.25 - 0.05, y, z + b * 0.25 - 0.05, x + a * 0.25 + 0.05, y + h, z + b * 0.25 + 0.05, { c: [0.16, 0.26, 0.26], uv: 2, g: 0, st: 9 }); K.halo(x, y + h * 0.5, z + 0.34, [0, 0, 1], 2.2, [0.8, 1, 0.88], 0.16); }); }
  // a door of two leaves, wd by hd m, its foot at 0, its face at z = 0
  function leaves(bx, wd, hd, c) { const q = wd / 2, d = mul(c, 0.72); bx('glPaint', -q, 0, -0.1, q, hd, 0.02, c); for (const s of [-1, 1]) for (let i = 0; i < 3; i++) { const a = s * 0.22, b = s * (q - 0.22), x0 = Math.min(a, b), x1 = Math.max(a, b), y0 = 0.25 + i * (hd - 0.3) / 3, y1 = y0 + (hd - 0.3) / 3 - 0.25, bad = s > 0 && i === 1; bx(bad ? 'glGrid' : 'glPaint', x0, y0, 0.02, x1, y1, 0.05, bad ? [1, 1, 1] : d); } bx('glBlack', -0.02, 0, 0.02, 0.02, hd, 0.03, [1, 1, 1]); for (const s of [-1, 1]) bx('glPaint', s * 0.12 - 0.035, hd * 0.36, 0.02, s * 0.12 + 0.035, hd * 0.36 + 0.5, 0.11, [0.9, 0.72, 0.3]); }
  // ---- the gates: the boxes and the rules of every field's (perimeter), drawn as this field has them: piers of stone whose middle has slipped
  // into bare grid, a lintel of two lengths that do not quite meet, a strip of light down each pier and along under the lintel
  function gates(w, rng, W, D, h, o) {
    const n0 = w.colliders.length, l0 = (w.lights || []).length, K = kit(w), got = silent(w, () => H.perimeter(w, rng, W, D, Object.assign({ beams: 0, walls: false, stub: 0, h: HB }, o)));
    for (let i = n0; i < w.colliders.length; i++) { const c = w.colliders[i]; c.vis = true; c.noFire = true; c.mk = 'glStone'; if (!c.surf) c.surf = 'stone'; }
    for (const l of (w.lights || []).slice(l0)) if (l.intensity) l.intensity *= 0.4;
    const cx = W / 2, cove = w.arrCove, ex = w.exits.slice(), y = (o && o.southY) || 0, GR = [0.82, 1, 0.88];
    const frame = (x, z, n, lit) => {
      const Z = (a, b) => (n > 0 ? [z + a, z + b] : [z - b, z - a]), B = (mk, x0, y0, d0, x1, y1, d1, c, oo) => { const q = Z(d0, d1); K.box(mk, x + x0, y + y0, q[0], x + x1, y + y1, q[1], Object.assign({ c, uv: ({ glPaint: 2, glCore: 1.6, glGlow: 2 })[mk] || 4 }, oo)); }, S = [1.04, 1.02, 0.96];
      for (const s of [-1, 1]) { const q = (a, b) => [Math.min(s * a, s * b), Math.max(s * a, s * b)], p = q(2.6, 4.2), k = q(1.9, 2.6), e = q(2.5, 4.3), m = s > 0 ? 3.1 : 4.6; const gk = (i) => (K.calm ? 'dstone' : ['fwhite', 'ppink', 'sky', 'pblue', 'fyel', 'bigpaper', 'brick', 'fviol'][Math.floor(hsh(x + s * 3 + i, z, 58) * 8)]), P3 = (i, a, b, d, oo) => { const k = gk(i); B(ST[k][0], p[0], a, 0, p[1], b, d, tn(k), Object.assign({ uv: ST[k][1] }, oo)); }; P3(0, 0.5, m, 1.3); P3(1, m, m + 1.3, 1.24, { g: 0 }); P3(2, m + 1.3, 7.2, 1.3, { g: 0 }); for (const v of [m, m + 1.3]) B('glCore', p[0] + 0.01, v - 0.05, 0, p[1] - 0.01, v + 0.05, 1.29, [1.1, 1, 1], { g: 0 }); B('glStone', k[0], 6, 0, k[1], 7.2, 1.3, mul(S, 0.94), { g: 0 }); B('glStone', e[0], 0, 0, e[1], 0.5, 1.4, mul(S, 0.9));
        if (lit) { const r = q(3.2, 3.6), t = q(3.27, 3.53); B('glPaint', r[0], 0.9, 1.3, r[1], 6.8, 1.38, TEAL, { g: 0 }); B('glGlow', t[0], 1.0, 1.38, t[1], 6.7, 1.392, [1.6, 2.4, 1.95], { raw: true, g: 0 }); K.halo(x + s * 3.4, y + 3.7, Z(1.45, 1.45)[0], [0, 0, n], 1.9, GR, 0.2); } }
      B(K.calm ? 'glStone' : 'glMiss', -4.9, 7.2, -0.1, 0.7, 8.0, 1.45, K.calm ? S : [1, 1, 1], { g: 0 }); B('glStone', 0.78, 7.2, -0.1, 4.9, 8.0, 1.4, mul(S, 0.96), { g: 0 }); B('glCore', 0.7, 7.22, -0.05, 0.78, 7.98, 1.36, [1.1, 1, 1], { g: 0 }); B('glGrid', -4.4, 8.0, 0.05, 4.4, 8.3, 1.3, [1, 1, 1], { g: 0 }); B(K.calm ? 'glStone' : 'glSky', -5.1, 8.3, -0.15, 5.1, 8.9, 1.55, K.calm ? S : [1.1, 1.1, 1.1], { g: 0, uv: K.calm ? 4 : 8 });
      if (lit) { B('glGlow', -2.5, 7.1, 1.3, 2.5, 7.16, 1.4, [1.7, 2.3, 1.9], { raw: true, g: 0, st: 6 }); }
    };
    for (const e of ex) { const c = stop(w, e.x - 2.5, 6, -3, e.x + 2.5, h, 0); c.navIgnore = true; if (!o.plain) { for (const s of [-1, 1]) beacon(w, e.x + s * 4.62, 0.36, 8.9, 7.6); cube(w, e.x, 18.2, -1.5, 1.1, { k: 0 }); cube(w, e.x + 1.9, 20.6, -2.2, 0.45, { k: 0, halo: 0 }); } for (const s of [-1, 1]) K.emit(e.x + s * 2.6, 3.0, 4.2, GR, 0.75, 4.6); for (const z of [-3, -8]) K.emit(e.x, 4.2, z, [0.9, 1, 0.9], 0.8, 4); for (const s of [-1, 1]) w.addLight(e.x + s * 2.4, 3.6, 3.6, { flame: 0, emit: false, steady: true, intensity: 6.5, range: 13, color: '#d4ffe2', prio: 1.1 }); }
    if (!cove) K.emit(cx, 4, D - 2.4, WARM, 0.9, 5);
    K.draw(() => {
      for (const e of ex) { frame(e.x, 0, 1, true); const x0 = e.x - 2.5, x1 = e.x + 2.5, dk = [0.85, 0.85, 0.85]; K.face('glStone', [x0, 0.004, 0], [5, 0, 0], [0, 0, -12], [0, 1, 0], [0, 0, 1.25, 3], [1, 1, 1]); K.face('glPlas', [x0, 0, 0], [0, 0, -12], [0, 6, 0], [1, 0, 0], [0, 0, 4, 2], dk); K.face('glBrick', [x1, 0, 0], [0, 0, -12], [0, 6, 0], [-1, 0, 0], [0, 0, 6, 3], dk); K.face('glGrid', [x0, 6, 0], [5, 0, 0], [0, 0, -12], [0, -1, 0], [0, 0, 1.25, 3], mul(dk, 0.7)); K.face('glGrid', [x0, 0, -12], [5, 0, 0], [0, 6, 0], [0, 0, 1], [0, 0, 1.25, 1.5], dk); }
      frame(cx, D, -1, false); if (!cove) leaves((mk, x0, y0, z0, x1, y1, z1, c) => K.box(mk, x0, y0, z0, x1, y1, z1, { c, g: 0.2, uv: mk === 'glGrid' ? 4 : 2 }, MM(cx, y, D - 0.1, 0, PI, 0)), 5, 6, [0.44, 0.42, 0.34]);
    });
    w.deferred.push((grp) => {
      const tmp = new THREE.Group(); for (const f of got) f(tmp);
      ex.forEach((e) => { const pc = e.portcullis; if (!pc) return; while (pc.children.length) pc.remove(pc.children[0]); const B = new G.Batch(), L = K.light(e.x, 2.4, 1.2); leaves((mk, x0, y0, z0, x1, y1, z1, c) => T0.bxm(B, I4, mk, x0, y0, z0, x1, y1, z1, { uv: mk === 'glGrid' ? 4 : 2, tint: tin(c, L), g: 0.6 }), 5, 6, [0.36, 0.56, 0.52]); B.build(w.mats, pc, true, null); grp.add(pc); if (e.glow) grp.add(e.glow); });
    });
    return ex;
  }
  // the wall round a gate, flat for it
  function bay(w, x, z, n, h, open, lo) {
    const K = kit(w), T = 3, z0 = n > 0 ? z - T : z, z1 = n > 0 ? z : z + T; lo = lo === undefined ? 0 : lo; for (const s of [-1, 1]) { const a = Math.min(x + s * open, x + s * BAY_W), b = Math.max(x + s * open, x + s * BAY_W); stop(w, a, lo - 0.5, z0, b, h, z1); } w.skyCap(x - BAY_W, h, z0, x + BAY_W, z1);
    K.draw(() => { const f = (k, a, b, y0, y1) => upright(K, ST[k][0], 'x', z, n, a, b, y0, y1, [1, 1, 1], ST[k][1], { g0: y0 ? 0 : 0.35, gy: 0 }); f('stone', x - BAY_W, x - 2.5, 0, 6); f('stone', x + 2.5, x + BAY_W, 0, 6); f('stone', x - BAY_W, x + BAY_W, 6, 9); f('grid', x - BAY_W, x - 1.3, 9, h); f('plas', x - 1.3, x + 2.6, 9, h - 1); f('grid', x - 1.3, x + 2.6, h - 1, h); f('brick', x + 2.6, x + BAY_W, 9, h); if (lo < -1) { upright(K, 'glGrid', 'x', z, n, x - BAY_W, x + BAY_W, -4, 0, [0.66, 0.7, 0.7], 4); upright(K, 'glCore', 'x', z, n, x - BAY_W, x + BAY_W, DEEP, -4, [0.5, 0.5, 0.55], 1.6, { st: 6 }); } K.box('glCore', x - BAY_W, h - 0.03, z0, x + BAY_W, h, z1, { c: [1, 1, 1], uv: 1.6, g: 0, sk: 'b', st: 4 }); for (const s of [-1, 1]) upright(K, 'glCore', 'z', x + s * BAY_W, s, z0, z1, 8.9, h, [1.1, 1, 1], 1.6, { st: 3 }); });
  }
  // the north side with its gates, and the south one with the way in, sw either side of it; o.side: the other two as well
  function bounds(w, rng, W, D, gxs, o) {
    gates(w, rng, W, D, HB, { gates: o.gates }); const lo = o.lo; hoard(w, 'N', W, D, 0, W, { doors: gxs, lo }); for (const g of gxs) bay(w, g, 0, 1, HB, 2.5, lo);
    const s0 = o.sw ? W / 2 - o.sw : 0, s1 = o.sw ? W / 2 + o.sw : W; hoard(w, 'S', W, D, s0, s1, { doors: [W / 2], lo, sd: 7 }); bay(w, W / 2, D, -1, HB, 4.6, lo); stop(w, W / 2 - 4.6, w.arrCove ? 8.4 : 6, D, W / 2 + 4.6, HB, D + 3).navIgnore = true;
    if (o.side) for (const s of ['W', 'E']) hoard(w, s, W, D, 0, D, { sd: s === 'W' ? 3 : 5 });
  }

  // ================================================================ beyond it: a sky put up in plates that no longer meet, and what the world has
  // drawn too often, too large, upside down or with one corner in the wrong place
  // (drawn only, nobody gets there. One clock for all screens: the plates' own (w.movers), else the game's)
  // ---- the depth of all of it: behind everything that is built, in its own order, never cut off by how far this quality sees
  const FAR_Z = ' gl_Position.z = gl_Position.w - .016;';
  const NOISE = 'float h1(float n){ return fract(sin(n * 12.9898) * 43758.5453); } float h2(vec2 p){ p = fract(p * vec2(.1031, .1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x * 7.13); }';
  const lin = (h) => new THREE.Color(h), shMat = (k, vs, fs, u, o) => gk(k, () => { const m = new THREE.ShaderMaterial(Object.assign({ uniforms: u(), vertexShader: vs, fragmentShader: fs, fog: false }, o)); m.name = k; return m; });
  const OUTC = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}';
  // a plate of the sky: aO where the point was before the plate came loose (what is painted on it goes by that), aQ metres from its middle, aS half its
  // size, aK what is on it (SKY), a number of its own, how high the horizon stands in it and how it leans
  const SKY = { day: 0, dusk: 1, night: 2, miss: 3, smear: 4, brick: 5, coarse: 6, neg: 7, sea: 8, sun: 10, none: 11, moon: 12 };
  const SKY_VS = 'attribute vec3 aO; attribute vec2 aQ, aS; attribute vec4 aK; varying vec3 vO; varying vec2 vQ, vS; flat varying vec4 vK; void main(){ vO = aO; vQ = aQ; vS = aS; vK = aK; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);' + FAR_Z + ' }';
  const SKY_FS = NOISE + `
    uniform sampler2D tN; uniform vec3 uMul; varying vec3 vO; varying vec2 vQ, vS; flat varying vec4 vK;
    vec3 pal(float e, vec3 a, vec3 b, vec3 c){ return mix(mix(a, b, smoothstep(0., .24, e)), c, smoothstep(.16, .8, e)); }
    // clouds as on a flat ceiling far up: how much, and how thick toward the light
    vec2 cl(vec3 d, float e, float s, float lo){ vec2 p = d.xz / (max(e, 0.) + .16) * .30 + s * 7.; float l = clamp(2.2 - e * 9., 0., 4.), a = texture2DLodEXT(tN, p, l).r, b = texture2DLodEXT(tN, p * 2.9 + .3, l).a, q = a * .78 + b * .30, v = texture2DLodEXT(tN, p + vec2(.012, .018), l + 1.).r; return vec2(smoothstep(lo, lo + .16, q) * smoothstep(.0, .07, e), clamp((q - v) * 2.2 + .55, 0., 1.)); }
    vec3 sky(float k, vec3 o, float r, float hz){
      vec3 d = normalize(o); float e = d.y - hz, g = -e; vec3 c;
      if (k < .5) { c = pal(e, vec3(.42, .72, 1.0), vec3(.08, .34, .92), vec3(.015, .09, .48)); vec2 q = cl(d, e, r, .46); c = mix(c, mix(vec3(.34, .44, .66), vec3(1.25, 1.2, 1.12), q.y), q.x); if (e < 0.) { float n = texture2D(tN, vec2(atan(d.x, d.z) * 1.1, g * 1.6)).a; c = mix(vec3(.10, .25, .055), vec3(.25, .42, .13), n) * (1. - g); c = mix(c, vec3(.30, .48, .62), smoothstep(.07, .0, g) * .7); } }
      else if (k < 1.5) { c = pal(e, vec3(1.5, .58, .09), vec3(.92, .13, .13), vec3(.11, .025, .24)); vec2 q = cl(d, e, r + .4, .42); c = mix(c, mix(vec3(.16, .035, .13), vec3(1.5, .52, .20), q.y * q.y), q.x * .92); if (e < 0.) c = mix(vec3(.035, .012, .05), vec3(1.1, .36, .09), step(.64, h2(floor(vec2(d.x / max(g, .01) * 1.6, 1. / max(g, .012) * .9)))) * .6); }
      else if (k < 2.5) { c = pal(e, vec3(.055, .075, .26), vec3(.013, .018, .095), vec3(.004, .005, .030)); vec2 w = vec2(atan(d.x, d.z), d.y) * 62., i = floor(w), f = abs(fract(w) - .5); float s = h2(i + 3.); c += step(.93, s) * step(max(f.x, f.y), .07 + .15 * h2(i + 9.)) * mix(vec3(.9, .95, 1.5), vec3(1.5, 1.2, .8), h2(i + 5.)) * step(.02, e); vec2 q = cl(d, e, r + .6, .58); c = mix(c, vec3(.05, .06, .15) * (.4 + q.y), q.x * .8); if (e < 0.) c = vec3(.006, .007, .018) + vec3(1.3, .8, .28) * step(.92, h2(floor(vec2(atan(d.x, d.z) * 120., g * 160.)))) * step(g, .09); }
      else if (k < 7.5) { c = pal(e, vec3(.55, .20, .03), vec3(.95, .42, .02), vec3(1.0, .68, .22)); vec2 q = cl(d, e, r + .2, .46); c = mix(c, mix(vec3(.20, .11, .06), vec3(.006, .008, .025), q.y), q.x); if (e < 0.) c = mix(vec3(.50, .12, .55), vec3(.20, .04, .32), smoothstep(0., .2, g)); }
      else { float w = texture2DLodEXT(tN, floor(vec2(vQ.x * .0035 + r, vQ.y * .010) * 90.) / 90., 0.).g; c = mix(vec3(.012, .07, .13), vec3(.05, .30, .38), w); c = mix(c, vec3(.75, .95, .95), step(.70, w)); }
      return c;
    }
    void main(){
      float k = vK.x, r = vK.y, hz = vK.z + vK.w * vQ.x / 400.; vec3 c; vec2 b = vS - abs(vQ); float ed = min(b.x, b.y);
      if (k > 11.5) { c = mix(vec3(.62, .74, 1.2), vec3(.08, .09, .24), step(ed, vS.x * .09)); c *= 1. - .3 * step(.6, h2(floor(vQ / vS.x * 4.) + 7.)); }
      else if (k > 10.5) { vec2 q = floor(vQ / 20.); c = mix(vec3(.016), vec3(.052), mod(q.x + q.y, 2.)) * vec3(.92, .9, 1.2); }
      else if (k > 9.5) { c = mix(vec3(1.9, .98, .14), vec3(.42, .07, .03), step(ed, vS.x * .09)); c = mix(c, vec3(3.0, 2.3, .95), step(max(abs(vQ.x), abs(vQ.y)), vS.x * .50)); }
      else if (k > 2.5 && k < 3.5) { vec2 q = floor((vQ + vS) / 26.); c = mix(vec3(.010, .008, .014), vec3(.86, .012, .80), mod(q.x + q.y, 2.)); }
      // one row of a picture drawn out from top to bottom
      else if (k > 3.5 && k < 4.5) { float x = floor(vQ.x / 3.4), a = h1(x + r * 90.), m = h1(floor(x / 5.) + r * 50.); c = m < .34 ? vec3(.16, .42, .95) : m < .55 ? vec3(1.1, .46, .20) : m < .72 ? vec3(.42, .12, .09) : m < .86 ? vec3(.20, .34, .10) : vec3(.95, .9, .8); c *= .62 + .6 * a; }
      else if (k > 4.5 && k < 5.5) { vec2 p = vQ / vec2(46., 17.); p.x += mod(floor(p.y), 2.) * .5; vec2 f = min(fract(p), 1. - fract(p)) * vec2(46., 17.); float a = h2(floor(p) + 3.); c = mix(vec3(.34, .085, .05), vec3(.70, .22, .11), a); c *= .8 + .4 * texture2D(tN, vQ * .006).a; c = mix(c, vec3(.50, .47, .42), step(min(f.x, f.y), 1.3)); }
      else if (k > 5.5 && k < 6.5) { vec3 o = vO; vec3 n = abs(o); o = n.x > n.z && n.x > n.y ? vec3(o.x, (floor(o.yz / 26.) + .5) * 26.) : n.y > n.z ? vec3((floor(o.x / 26.) + .5) * 26., o.y, (floor(o.z / 26.) + .5) * 26.) : vec3((floor(o.xy / 26.) + .5) * 26., o.z); c = sky(r < .5 ? 0. : 1., o, r, hz); c = floor(c * 5. + .5) / 5.; }
      else c = sky(k, vO, r, hz);
      if (k < 9.5) {
        // the back of it: bare board on battens
        if (!gl_FrontFacing) { vec2 g = abs(fract(vQ / 42.) - .5) * 42.; c = mix(vec3(.23, .17, .13), vec3(.42, .33, .24), step(min(g.x, g.y), 2.2)) * (.8 + .4 * texture2D(tN, vQ * .004).a); }
        else c *= .72 + .28 * smoothstep(1., 9., ed);
        c = mix(c, vec3(.80, .78, .74), step(ed, 1.5));
      }
      gl_FragColor = vec4(c * uMul, 1.);` + OUTC;
  // the ground far under it: laid in squares, each from some other place, most of them dark; nothing at all right below
  const LOW_FS = NOISE + ' uniform vec3 uH, uMul; uniform vec2 uC; varying vec3 vO; void main(){ vec2 p = vO.xz; float d = length(p - uC); vec2 i = floor(p / 88.); float k = h2(i + 2.), a = h2(floor(p / 5.5) + 1.); vec3 c = k < .26 ? vec3(.10, .20, .055) : k < .44 ? vec3(.035, .13, .26) : k < .60 ? vec3(.30, .20, .13) : k < .72 ? vec3(.25, .09, .065) : k < .82 ? mix(vec3(.008), vec3(.40, .008, .37), mod(floor(p.x / 11.) + floor(p.y / 11.), 2.)) : vec3(.012, .010, .022); c *= .78 + .44 * a; c *= mix(.07, .8, smoothstep(70., 260., d)); c = mix(c, uH, smoothstep(160., 620., d) * .35); gl_FragColor = vec4(c * uMul, 1.);' + OUTC;
  const LOW_VS = 'varying vec3 vO; void main(){ vec4 p = modelMatrix * vec4(position, 1.); vO = p.xyz; gl_Position = projectionMatrix * viewMatrix * p;' + FAR_Z + ' }';
  // a thing far off: aP what a face is (0 plain, 1 a wall with windows, 2 courses of tiles), iC its colour and what has become of its picture
  // (0 whole, 1 not found, 2 one row drawn out, 3 no light on it), iJ when it is somewhere else for a while, and how far
  const THING_VS = NOISE + ' attribute vec3 color; attribute float aP; attribute vec4 iC, iJ; uniform float uT; varying vec3 vC, vP, vN, vI; varying vec2 vU; varying float vW, vL; void main(){ vC = color; vU = uv; vW = aP; vI = iC.rgb; vL = iC.a; mat4 m = modelMatrix * instanceMatrix; vec4 p = m * vec4(position, 1.); float q = floor(uT / (3.5 + iJ.x * 3.) + iJ.x * 17.); p.xyz += iJ.yzw * step(.7, h1(q + iJ.x * 9.)); vP = p.xyz; vN = normalize(mat3(m) * normal); gl_Position = projectionMatrix * viewMatrix * p;' + FAR_Z + ' }';
  const THING_FS = NOISE + ` uniform vec3 uS, uH, uMul, uDay; varying vec3 vC, vP, vN, vI; varying vec2 vU; varying float vW, vL;
    void main(){ vec3 c = vC, n = normalize(vN); float gl = 0., a = clamp(1.4 - fwidth(vU.y) * 2., 0., 1.); if (!gl_FrontFacing) n = -n;
      if (vW > .5 && vW < 1.5) { c *= vI; c *= 1. - .22 * a * step(fract(vU.y * 1.6), .14); vec2 g = vU / vec2(2.5, 2.9), f = abs(fract(g) - .5), i = floor(g); float fr = step(f.x, .29) * step(f.y, .32), wn = step(f.x, .24) * step(f.y, .27) * step(.03, f.x); c = mix(c, vec3(.82, .80, .74), fr); if (h2(i + 4.) > .55) { c = mix(c, vec3(1.9, 1.25, .42), wn); gl = wn; } else c = mix(c, vec3(.04, .07, .13), wn); }
      else if (vW > 1.5) c *= (.72 + .28 * step(.22, fract(vU.y * 1.3))) * (.86 + .28 * h2(floor(vec2(vU.x * 1.1 + mod(floor(vU.y * 1.3), 2.) * .5, vU.y * 1.3))));
      if (vL > 2.5) { c = vI; gl = 1.; } else if (vL > 1.5) { float x = floor(vU.x * 2.6), m = h1(floor(x / 3.) + 5.); c = (m < .3 ? vec3(.62, .22, .13) : m < .55 ? vec3(.80, .74, .62) : m < .75 ? vec3(.14, .30, .52) : vI) * (.55 + .7 * h1(x)); } else if (vL > .5) { vec2 q = floor(vU * .55); c = mix(vec3(.012), vec3(.80, .012, .74), mod(q.x + q.y, 2.)); }
      vec3 L = vec3(.27, .24, .44) * (.8 + .2 * n.y) + vec3(1.30, 1.10, .80) * max(0., dot(n, uS)) + vec3(.78, .60, .40) * max(0., -n.y); c *= mix(L * uDay, vec3(1.), gl); float d = distance(vP, cameraPosition); c = mix(c, uH, clamp((d - 160.) / 1100., 0., .22)); gl_FragColor = vec4(c * uMul, 1.);` + OUTC;
  const NEAR_VS = THING_VS.replace(FAR_Z, '');
  const noise0 = () => gk('n0', () => { const t = new THREE.DataTexture(new Uint8Array([128, 128, 128, 128]), 1, 1); t.needsUpdate = true; return t; });
  const HAZE = '#7a68b4', mulU = { value: null }, mu = () => mulU.value || (mulU.value = new THREE.Vector3(1, 1, 1));
  const skyMat = () => shMat('glSky', SKY_VS, SKY_FS, () => ({ tN: { value: noise0() }, uMul: { value: mu() } }), { side: THREE.DoubleSide }), lowMat = () => shMat('glLowest', LOW_VS, LOW_FS, () => ({ uH: { value: lin(HAZE) }, uMul: { value: mu() }, uC: { value: new THREE.Vector2() } })), thingMat = () => shMat('glThing', THING_VS, THING_FS, () => ({ uT: { value: 0 }, uS: { value: V(0, 1, 0) }, uDay: { value: V(1, 1, 1) }, uH: { value: lin(HAZE) }, uMul: { value: mu() } }), { side: THREE.DoubleSide });
  const nearMat = () => shMat('glNear', NEAR_VS, THING_FS, () => thingMat().uniforms, { side: THREE.DoubleSide });
  // ---- the things, in metres, their foot at 0
  const shape = (fn) => { const p = [], n = [], u = [], c = [], a = []; const ix = [];
    const S = { face(q, nn, uv, col, k) { const b = p.length / 3; q.forEach((v, i) => { p.push(...v); n.push(...nn); u.push(...uv[i]); c.push(...col); a.push(k || 0); }); for (let i = 1; i + 1 < q.length; i++) ix.push(b, b + i, b + i + 1); },
      box(x0, y0, z0, x1, y1, z1, col, k, sk) { const X = x1 - x0, Y = y1 - y0, Z = z1 - z0, R = (w, h) => [[0, 0], [w, 0], [w, h], [0, h]]; sk = sk || ''; S.face([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], [0, 0, 1], R(X, Y), col, k); S.face([[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]], [0, 0, -1], R(X, Y), col, k); S.face([[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]], [1, 0, 0], R(Z, Y), col, k); S.face([[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], [-1, 0, 0], R(Z, Y), col, k); if (!sk.includes('t')) S.face([[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]], [0, 1, 0], R(X, Z), col, 0); if (!sk.includes('b')) S.face([[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], [0, -1, 0], R(X, Z), col, 0); },
      geo(g, m, col, su) { const P = g.attributes.position, N = g.attributes.normal, b = p.length / 3, v = V(0, 0, 0), nm = new THREE.Matrix3().getNormalMatrix(m), I = g.index; for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).applyMatrix4(m); p.push(v.x, v.y, v.z); u.push((v.x + v.z) * su, v.y * su); v.fromBufferAttribute(N, i).applyMatrix3(nm).normalize(); n.push(v.x, v.y, v.z); c.push(...col); a.push(0); } for (let i = 0; i < I.count; i++) ix.push(b + I.getX(i)); } };
    fn(S); const g = new THREE.BufferGeometry(); for (const [k, v, s] of [['position', p, 3], ['normal', n, 3], ['uv', u, 2], ['color', c, 3], ['aP', a, 1]]) g.setAttribute(k, new THREE.Float32BufferAttribute(v, s)); g.setIndex(ix); return g; };
  // rings [y, half breadth, half depth] one over the other, smooth
  const tube = (T, N) => { const p = [], ix = []; for (const t of T) for (let i = 0; i <= N; i++) { const a = i / N * TAU; p.push(Math.cos(a) * t[1], t[0], Math.sin(a) * t[2]); } for (let j = 0; j + 1 < T.length; j++) for (let i = 0; i < N; i++) { const q = j * (N + 1) + i; ix.push(q + 1, q, q + N + 1, q + 1, q + N + 1, q + N + 2); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals(); return g; };
  const ICO = (r) => new THREE.SphereGeometry(r, 8, 6), TRUNK = [0.20, 0.13, 0.08], LEAF = [0.13, 0.27, 0.07], WD = [0.50, 0.27, 0.12];
  const THINGS = {
    house: (S) => { S.box(-5, 0, -4, 5, 5.8, 4, [1, 1, 1], 1, 'tb'); const e = 5.5, y = 5.5, t = 9.6, s = Math.hypot(4.6, 4.1), ny = 4.6 / s, nz = 4.1 / s, R = [0.40, 0.11, 0.07]; for (const q of [1, -1]) S.face([[-e * q, y, 4.6 * q], [e * q, y, 4.6 * q], [e * q, t, 0], [-e * q, t, 0]], [0, ny, nz * q], [[0, 0], [11, 0], [11, s], [0, s]], R, 2); for (const q of [1, -1]) S.face([[5 * q, 5.8, 4 * q], [5 * q, 5.8, -4 * q], [5 * q, t - 0.2, 0]], [q, 0, 0], [[0, 0], [8, 0], [4, 4]], [0.62, 0.55, 0.44], 0); S.box(2.2, 7.4, -2.3, 3.3, 10.8, -1.2, [0.42, 0.16, 0.11], 0, 'b'); S.box(-0.9, 0, 4, 0.9, 2.6, 4.25, [0.16, 0.30, 0.28], 0, 'b'); },
    tree: (S) => { S.geo(new THREE.CylinderGeometry(0.28, 0.48, 4.4, 7), MM(0, 2.2, 0, 0, 0, 0), TRUNK, 1); for (const [x, y, z, r, k] of [[0, 6.4, 0, 2.5, 1], [1.6, 5.2, 0.6, 1.7, 0.8], [-1.5, 5.4, -0.4, 1.8, 1.15], [0.2, 8.2, 0.2, 1.6, 1.3]]) S.geo(ICO(r), MM(x, y, z, 0, 0, 0), mul(LEAF, k), 1); },
    chair: (S) => { for (const x of [-0.22, 0.22]) { S.box(x - 0.025, 0, 0.19, x + 0.025, 0.45, 0.24, WD); S.box(x - 0.025, 0, -0.24, x + 0.025, 0.98, -0.19, WD); } S.box(-0.26, 0.45, -0.25, 0.26, 0.5, 0.26, mul(WD, 1.25)); for (const y of [0.62, 0.78, 0.9]) S.box(-0.22, y, -0.23, 0.22, y + 0.07, -0.2, WD); for (const z of [-0.215, 0.215]) S.box(-0.2, 0.2, z - 0.014, 0.2, 0.23, z + 0.014, WD); },
    lamp: (S) => { const M = [0.06, 0.10, 0.10]; S.box(-0.22, 0, -0.22, 0.22, 0.7, 0.22, M); S.box(-0.08, 0.7, -0.08, 0.08, 4.2, 0.08, M); S.box(-0.3, 4.2, -0.3, 0.3, 4.3, 0.3, M); S.box(-0.24, 4.3, -0.24, 0.24, 4.95, 0.24, [2.6, 2.2, 1.3]); S.box(-0.34, 4.95, -0.34, 0.34, 5.1, 0.34, M); },
    door: (S) => { const C = [0.50, 0.10, 0.09]; S.box(-0.5, 0, -0.04, 0.5, 2.1, 0.04, C); for (const s of [-1, 1]) for (const [y0, y1] of [[0.2, 0.9], [1.1, 1.9]]) S.box(s * 0.24 - 0.16, y0, -0.055, s * 0.24 + 0.16, y1, 0.055, mul(C, 0.6)); for (const s of [-1, 1]) S.box(s * 0.56 - 0.06, 0, -0.09, s * 0.56 + 0.06, 2.2, 0.09, [0.75, 0.72, 0.66]); S.box(-0.62, 2.1, -0.09, 0.62, 2.24, 0.09, [0.75, 0.72, 0.66]); S.box(0.36, 0.98, -0.12, 0.42, 1.06, 0.12, [0.9, 0.65, 0.2]); },
    // somebody in the pose everybody is made in
    body: (S) => { const C = [0.33, 0.32, 0.335], cap = (x0, y0, x1, y1, r0, r1, z) => { const L = Math.hypot(x1 - x0, y1 - y0), g = new THREE.CylinderGeometry(r1, r0, L, 12, 1); S.geo(g, MM((x0 + x1) / 2, (y0 + y1) / 2, z || 0, 0, 0, -Math.atan2(x1 - x0, y1 - y0)), C, 3); S.geo(new THREE.SphereGeometry(r1, 12, 8), MM(x1, y1, z || 0, 0, 0, 0), C, 3); S.geo(new THREE.SphereGeometry(r0, 12, 8), MM(x0, y0, z || 0, 0, 0, 0), C, 3); };
      const egg = (x, y, z, a, b, d) => { const m = MM(x, y, z, 0, 0, 0); m.scale(V(a, b, d)); S.geo(new THREE.SphereGeometry(1, 14, 12), m, C, 3); };
      // (the trunk: rings up from the crotch to the neck, [height, half breadth, half depth])
      const T = [[0.84, 0.10, 0.08], [0.90, 0.165, 0.11], [0.98, 0.170, 0.115], [1.08, 0.135, 0.095], [1.16, 0.137, 0.095], [1.28, 0.165, 0.112], [1.37, 0.178, 0.105], [1.43, 0.165, 0.085], [1.475, 0.10, 0.066], [1.50, 0.056, 0.056], [1.57, 0.050, 0.052]]; S.geo(tube(T, 16), MM(0, 0, 0, 0, 0, 0), C, 3);
      egg(0, 1.655, 0.012, 0.076, 0.112, 0.094); for (const s of [-1, 1]) { cap(s * 0.15, 1.40, s * 0.45, 1.405, 0.060, 0.043); cap(s * 0.45, 1.405, s * 0.71, 1.41, 0.042, 0.027); egg(s * 0.775, 1.41, 0, 0.078, 0.018, 0.040); cap(s * 0.088, 0.90, s * 0.098, 0.49, 0.084, 0.053); cap(s * 0.098, 0.49, s * 0.102, 0.08, 0.052, 0.034); egg(s * 0.105, 0.032, 0.055, 0.042, 0.036, 0.125); } },
  };
  // ---- the plates of one sky: the four sides and the lid of a box, each cut up by halves, no two cuts alike
  const SKR = 430, SKA = 0.40, LOWY = -46;
  // what the plates show by the weather: the sorts to draw from
  const BAG = { pale: ['day', 'dusk', 'night', 'miss', 'day', 'coarse', 'neg', 'smear', 'brick', 'day', 'dusk'], dust: ['neg', 'smear', 'dusk', 'neg', 'miss', 'coarse', 'brick', 'smear', 'neg'], rain: ['sea', 'night', 'miss', 'sea', 'smear', 'sea', 'day', 'neg'], late: ['night', 'dusk', 'miss', 'night', 'coarse', 'night', 'dusk', 'smear'] };
  function skyGeo(mood, sd, calm) {
    const P = [], O = [], Q = [], S = [], A = [], ix = [], R = SKR, r = (i, k) => hsh(i + sd * 31, sd * 7 + 1, 200 + k), bag = BAG[mood] || BAG.pale;
    // c: its middle, U and W: along it, half of each; M: what has become of it
    const put = (c, U, W, k, e, M, n) => { const a = U.length(), b = W.length(), i0 = P.length / 3, N = n || 1; for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) { const s = i / N * 2 - 1, t = j / N * 2 - 1, o = c.clone().addScaledVector(U, s).addScaledVector(W, t), p = M ? o.clone().applyMatrix4(M) : o; P.push(p.x, p.y, p.z); O.push(o.x, o.y, o.z); Q.push(s * a, t * b); S.push(a, b); A.push(k, e[0], e[1], e[2]); } for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const q = i0 + j * (N + 1) + i; ix.push(q, q + 1, q + N + 2, q, q + N + 2, q + N + 1); } };
    const SIDES = [[V(0, 0, -R), V(1, 0, 0), V(0, 1, 0)], [V(R, 0, 0), V(0, 0, 1), V(0, 1, 0)], [V(0, 0, R), V(-1, 0, 0), V(0, 1, 0)], [V(-R, 0, 0), V(0, 0, -1), V(0, 1, 0)], [V(0, R, 0), V(1, 0, 0), V(0, 0, 1)]];
    const all = []; let id = 0;
    SIDES.forEach(([c, U, W], f) => { const cut = (x0, y0, x1, y1, d) => { const X = x1 - x0, Y = y1 - y0, n = ++id; if ((d > 1 && Math.max(X, Y) < 430 && r(n, 1) < 0.55) || Math.max(X, Y) < 210 || d > 3) { all.push({ f, c, U, W, x0, y0, x1, y1, n }); return; } const t = 0.34 + 0.32 * r(n, 2); if (X * (0.8 + 0.4 * r(n, 3)) > Y) { const m = Math.round((x0 + X * t) / 8) * 8; cut(x0, y0, m, y1, d + 1); cut(m, y0, x1, y1, d + 1); } else { const m = Math.round((y0 + Y * t) / 8) * 8; cut(x0, y0, x1, m, d + 1); cut(x0, m, x1, y1, d + 1); } }; cut(-R, f === 4 ? -R : -110, R, R, 0); });
    // the picture that was not found is the largest of those before you as you come in; one of them is gone, one hangs by its upper edge
    const ang = (q) => { const o = q.c.clone().addScaledVector(q.U, (q.x0 + q.x1) / 2).addScaledVector(q.W, (q.y0 + q.y1) / 2).applyAxisAngle(V(0, 1, 0), SKA); return [Math.atan2(o.x, -o.z), Math.atan2(o.y, Math.hypot(o.x, o.z))]; }, size = (q) => (q.x1 - q.x0) * (q.y1 - q.y0);
    for (const q of all) q.a = ang(q); const fr = all.filter((q) => q.f < 4 && Math.abs(q.a[0]) < 0.75 && q.a[1] > (calm ? 0.5 : 0.06) && q.a[1] < 0.72).sort((a, b) => size(b) - size(a)); const main = { rain: 'sea', late: 'night' }[mood]; if (fr[0]) fr[0].k = main || 'miss'; if (main && fr[3]) fr[3].k = 'miss'; if (main && fr[1]) fr[1].k = main; if (fr[2]) fr[2].way = 'hang'; if (fr[4]) fr[4].way = 'gone';
    const nb = (a, b) => a.f === b.f && a.x0 <= b.x1 && b.x0 <= a.x1 && a.y0 <= b.y1 && b.y0 <= a.y1; let turn = Math.floor(r(0, 4) * 50);
    if (calm) for (const q of all) if (q.f < 4 && q.y0 < 150) { q.k = 'night'; q.way = 'on'; }   // (low down, where a guardian stands before it: night all round)
    for (const q of all) { if (!q.k) { for (let i = 0; i < 9; i++) { q.k = bag[turn++ % bag.length]; if (!all.some((o) => o !== q && o.k === q.k && nb(o, q))) break; } } if (!q.way) { const v = r(q.n, 5); q.way = fr.indexOf(q) === 0 ? 'on' : v < 0.06 ? 'gone' : v < 0.24 ? 'hang' : v < 0.50 ? 'slid' : 'on'; }
      const hx = (q.x1 - q.x0) / 2, hy = (q.y1 - q.y0) / 2, N = q.c.clone().normalize().negate(), c = q.c.clone().addScaledVector(q.U, (q.x0 + q.x1) / 2).addScaledVector(q.W, (q.y0 + q.y1) / 2), U = q.U.clone().multiplyScalar(hx), W = q.W.clone().multiplyScalar(hy), e = [r(q.n, 6), (r(q.n, 7) - 0.35) * 0.20, (r(q.n, 8) - 0.5) * 0.5]; let M = null;
      const about = (p, ax, an) => new THREE.Matrix4().makeTranslation(p.x, p.y, p.z).multiply(new THREE.Matrix4().makeRotationAxis(ax, an)).multiply(new THREE.Matrix4().makeTranslation(-p.x, -p.y, -p.z));
      if (q.way === 'hang') { const an = 0.35 + 0.55 * r(q.n, 9), side = r(q.n, 10) < 0.5 ? 1 : -1, top = c.clone().addScaledVector(W, q.f === 4 ? side : 1); M = about(top, q.U.clone().normalize(), an); const t = c.clone().applyMatrix4(M); if (t.clone().sub(c).dot(N) < 0) M = about(top, q.U.clone().normalize(), -an); M.premultiply(about(top, N, (r(q.n, 11) - 0.5) * 0.34)); }
      else if (q.way === 'slid') M = about(c, N, (r(q.n, 12) - 0.5) * 0.22).premultiply(new THREE.Matrix4().makeTranslation(...N.clone().multiplyScalar(10 + 26 * r(q.n, 13)).addScaledVector(q.W, q.f === 4 ? 14 : -10 - 34 * r(q.n, 14)).toArray()));
      if (q.way !== 'gone') put(c, U, W, SKY[q.k], e, M, 4);
      // small squares that came away with it
      const m = q.way === 'gone' ? 9 : q.way === 'on' ? 0 : 3; for (let i = 0; i < m; i++) { const s = 5 + 13 * r(q.n * 9 + i, 15), a = r(q.n * 9 + i, 16) * 2 - 1, b = r(q.n * 9 + i, 17) * 2 - 1, o = c.clone().addScaledVector(U, a * 0.9).addScaledVector(W, b * 0.9), T = new THREE.Matrix4().makeTranslation(...N.clone().multiplyScalar(30 + 90 * r(q.n * 9 + i, 18)).add(V(0, -20 - 60 * r(q.n * 9 + i, 19), 0)).toArray()).multiply(about(o, V(r(i, 20) - 0.5, r(i, 21) - 0.5, r(i, 22) - 0.5).normalize(), 2.6 * r(q.n + i, 23))); put(o, q.U.clone().multiplyScalar(s), q.W.clone().multiplyScalar(s), SKY[q.k], e, T); } }
    // what is behind: nothing, in the squares that stand for it
    for (const [c, U, W] of SIDES) { const k = 1.22; put(c.clone().multiplyScalar(k), U.clone().multiplyScalar(R * k), W.clone().multiplyScalar(R * k), SKY.none, [0, 0, 0], null, 8); }
    // the sun, square, left standing at every place it has been on its way: it drops, and springs off the horizon, and drops
    const row = (k, az0, az1, n, s, hop, top, R0) => { for (let i = 0; i < n; i++) { const t = i / (n - 1), a = lerp(az0, az1, t) - SKA, u = t * hop, h = (calm ? 0.44 : 0.10) + top * (calm ? 0.6 : 1) * Math.pow(0.66, Math.floor(u + 0.5)) * Math.abs(Math.cos(PI * u)), d = V(Math.sin(a) * Math.cos(h), Math.sin(h), -Math.cos(a) * Math.cos(h)), D = R0 - i * 4, c = d.clone().multiplyScalar(D), X = V(Math.cos(a), 0, Math.sin(a)), Y = V(0, 0, 0).crossVectors(X, d).normalize(); put(c, X.multiplyScalar(s), Y.multiplyScalar(s), SKY[k], [0, 0, 0]); } };
    const fl = sd % 2 ? -1 : 1; if (mood === 'late') { row('moon', -1.15 * fl, 0.95 * fl, 32, 13, 2.4, 0.56, 372); row('sun', 2.2, 4.0, 22, 14, 1.4, 0.5, 372); } else if (mood === 'rain') row('moon', -1.0 * fl, 1.05 * fl, 26, 13, 1.5, 0.5, 372); else { row('sun', -1.10 * fl, 1.0 * fl, mood === 'dust' ? 44 : 32, 13, 2.45, 0.58, 372); row('moon', 2.1, 4.1, 24, 13, 1.4, 0.55, 372); }
    const g = new THREE.BufferGeometry(); for (const [k, v, s] of [['position', P, 3], ['aO', O, 3], ['aQ', Q, 2], ['aS', S, 2], ['aK', A, 4]]) g.setAttribute(k, new THREE.Float32BufferAttribute(v, s)); g.setIndex(ix); return g;
  }
  // ---- where the things stand, about the middle of the place (-z: the gates). Nothing of it within 110 m but over 70 m up
  function farThings(sd, calm) {
    const L = { house: [], tree: [], chair: [], lamp: [], door: [], body: [] }, r = (i, k) => hsh(i + sd * 13, sd * 5 + 3, 300 + k), fl = sd % 2 ? -1 : 1, still = [0, 0, 0, 0], PLA = [0.78, 0.66, 0.46], BRI = [0.56, 0.22, 0.15], BLU = [0.34, 0.52, 0.62], OCH = [0.80, 0.50, 0.18];
    const add = (k, x, y, z, s, rx, ry, rz, c, look, j) => { const m = MM(x * fl, y, z, rx || 0, (ry || 0) * fl, (rz || 0) * fl); m.scale(V(s, s, s)); L[k].push([m, c || [1, 1, 1], look || 0, j || still]); };
    // one house left standing at every place it was dragged through: up from the left, over, and away behind the gates
    for (let i = 0; i < 46; i++) { const t = i / 45; add('house', -250 + 215 * t, -50 + 205 * Math.sin(t * 2.0), -120 - 190 * t, 3.1, 0, 0.5 + t * 0.5, -t * 2.5, PLA, i % 15 === 11 ? 1 : 0); }
    // the same house on itself, again and again, and the top of it gone astray
    for (let i = 0; i < 19; i++) add('house', 168 + Math.sin(i * 0.28) * 9 + i * i * 0.12, -56 + i * 17.4, -205, 3, 0, -0.45 + (i > 12 ? (i - 12) * 0.16 : 0), -i * 0.012, BRI, i === 7 ? 2 : i === 13 ? 1 : 0, i % 4 === 2 ? [0.2 + i * 0.03, 16 * fl, 0, 0] : still);
    // a town that hangs from its own ground, over the gates and beyond
    const tx = -10, ty = 176, tz = -235; for (let i = 0; i < 7; i++) for (let j = 0; j < 5; j++) { const x = tx + (i - 3) * 43, z = tz + (j - 2) * 42, v = r(i * 9 + j, 1), y = ty - 1 - (z - tz) * 0.10; if (j === 2) { add('lamp', x - 12, y, z - 9, 4.6, PI, 0, 0); add('lamp', x + 9, y, z + 9, 4.6, PI, 0, 0); continue; } if (v < 0.78) add('house', x, y, z, 3.0 + 0.8 * v, PI + 0.1, j > 2 ? 0 : PI, 0, [PLA, BRI, BLU, OCH][Math.floor(r(i * 7 + j, 2) * 4)], v < 0.05 ? 1 : v < 0.1 ? 2 : 0, v > 0.64 ? [v, 0, -26, 0] : still); for (const e of [-19, 17]) add('tree', x + e, y, z + 12 * (v - 0.5), 2.2 + 1.4 * v, PI, v * 9, 0); }
    // trees in rank and file, all one tree
    for (let i = 0; i < 9; i++) for (let j = 0; j < 7; j++) add('tree', 215 + i * 21, LOWY, -90 + j * 24, 3.3, 0, 0, 0, null, (i * 7 + j) % 23 === 5 ? 1 : 0); for (let i = 0; i < 34; i++) add('tree', -205 - i * 4.5, LOWY + i * 5.4, 40 + i * 1.5, 4, 0, 0, i * 0.035);
    // somebody, as he was made, as tall as a tower, and the same again behind him
    if (!calm) for (let i = 0; i < 6; i++) add('body', 70 - i * 104, LOWY - 34, -236 - i * 20, 104, 0, 0, 0, null, i === 2 ? 1 : 0, i === 3 ? [0.4, 0, 26, 0] : still);
    for (let i = 0; i < 4; i++) add('body', -90 + i * 70, LOWY - 20, 250 + i * 12, 88, 0, PI, 0, null, i === 1 ? 1 : 0);
    // furniture for somebody that size, thrown in a heap; street lamps; doors that lead nowhere, one after another
    add('chair', 232, -52, -60, 132, 0.34, -0.9, -0.30); add('chair', -236, -58, 130, 150, -0.2, 2.2, 0.42); for (let i = 0; i < 46; i++) { const a = r(i, 4) * TAU, q = 62 * Math.sqrt(r(i, 5)); add('chair', -228 + Math.cos(a) * q, LOWY - 4 + (62 - q) * 0.9 * r(i, 6), -44 + Math.sin(a) * q, 26, r(i, 7) * 6, r(i, 8) * 6, r(i, 9) * 6, null, i % 17 === 4 ? 1 : 0); }
    for (let i = 0; i < 9; i++) add('lamp', (i % 2 ? 1 : -1) * (150 + 22 * i), LOWY - 12, 120 - i * 46, 19 + 5 * r(i, 10), (r(i, 11) - 0.5) * 0.5, 0, (r(i, 12) - 0.5) * 0.9);
    for (let i = 0; i < 30; i++) { const t = i / 29; add('door', 210 - 330 * t, -30 + 150 * Math.sin(t * PI), 150 + 110 * Math.sin(t * PI), 17, 0, PI + (t - 0.5) * 1.1, t * 3.1, null, i % 13 === 6 ? 1 : 0); }
    for (let i = 0; i < 22; i++) { const a = 1.0 + i * 0.21, q = 190 + 120 * r(i, 13); add('house', Math.sin(a) * q, LOWY + 70 * r(i, 14) * r(i, 15), -Math.cos(a) * q, 2.4 + 2 * r(i, 16), (r(i, 17) - 0.5) * 0.7, r(i, 18) * 6, (r(i, 19) - 0.5) * 0.9, [PLA, BRI, BLU, OCH][i % 4], i % 8 === 3 ? 2 : i % 8 === 6 ? 1 : 0, i % 5 === 1 ? [r(i, 20), 18, 9, 0] : still); }
    return L;
  }
  // ---- what becomes of a shape when a corner of it is lost: long blades out of a house, each a sliver of its picture drawn out to somewhere
  const blades = (sd) => shape((S) => { const r = (i, k) => hsh(i + sd * 17, sd + 2, 400 + k), fl = sd % 2 ? -1 : 1; let id = 0; for (const [ox, oy, oz, tx, ty, tz, n] of [[150, 6, -165, -120, 190, -120, 11], [-178, -10, 20, 40, 210, 30, 9], [70, -20, 205, -60, 170, 60, 8]]) for (let i = 0; i < n; i++) { id++; const e = V(ox + tx + 230 * (r(id, 1) - 0.5), oy + ty * (0.12 + 1.1 * r(id, 2)), oz + tz + 190 * (r(id, 3) - 0.5)), a = V(ox + 22 * (r(id, 4) - 0.5), oy + 22 * (r(id, 5) - 0.5), oz + 22 * (r(id, 6) - 0.5)), d = e.clone().sub(a), b = a.clone().add(V(9 + 30 * r(id, 7) * r(id, 7), 24 * (r(id, 8) - 0.3), 20 * (r(id, 9) - 0.5))); let bad = false; for (let t = 0; t <= 1; t += 0.05) { const p = a.clone().addScaledVector(d, t); if (Math.abs(p.x) < 62 && Math.abs(p.z) < 72 && p.y < 72) bad = true; } if (bad) continue; for (const p of [a, b, e]) p.x *= fl; const N = b.clone().sub(a).cross(e.clone().sub(a)).normalize(), w = b.distanceTo(a), q = Math.floor(r(id, 10) * 40) * 3; S.face([a.toArray(), b.toArray(), e.toArray()], N.toArray(), [[q, 0], [q + w * 0.5, 0], [q + w * 0.25, 0.01]], [1, 1, 1], 0); } });
  function beyond(w, W, D, o) {
    o = o || {}; w.deferred.push((grp) => {
      const cx = W / 2, cz = D / 2, sd = Math.floor(hsh((w.glT0 || 0) * 40, W + D, 90) * 6), S0 = V(...w.mats.biome.sunDir).normalize(), GM = G.game; let v = null; try { v = G.Sky && GM && GM.stage && G.Sky.choose ? G.Sky.choose(w, GM.area, GM.stage) : null; } catch (e) { v = null; } const mood = v ? v.id : 'pale';
      // (the colour laid over the whole sky by what goes on - the dark, a cursed place, the last fight: as the dome that hangs behind this one has it)
      const E = G.Sky && G.Sky.env ? G.Sky.env(w.mats.biome, v) : w.mats.biome, base = new THREE.Color(0, 0, 0); for (const c of E.sky || []) base.add(lin(c)); let dome = null, at = -1;
      const tick = (rn, sc) => { const now = (GM && GM.time) || 0; if (now === at) return; at = now; const m0 = w.movers && w.movers[0], T = thingMat().uniforms; T.uT.value = (m0 ? m0.t - m0.g * 6 : now) % 7200; T.uS.value.copy(S0); T.uDay.value.set(...({ dust: [1.1, 0.80, 0.55], rain: [0.42, 0.66, 0.92], late: [0.46, 0.38, 0.86] }[mood] || ONE)); lowMat().uniforms.uC.value.set(cx, cz); if (GM && GM.skyNoiseRT) skyMat().uniforms.tN.value = GM.skyNoiseRT.texture; if (!dome || dome.parent !== sc) dome = sc.children ? sc.children.find((q) => q.material && q.material.name === 'sky') : null; const u = dome && dome.material.uniforms, M = mu(); if (u && u.top && base.r > 0) { const s = (k) => cl((u.top.value[k] + u.mid.value[k] + u.hor.value[k]) / base[k], 0, 1.5); M.set(s('r'), s('g'), s('b')); } else M.set(1, 1, 1); const f = G.Sky && G.Sky.flashA; if (f) M.multiplyScalar(1 + 0.3 * f); };
      const put = (g, m, name, ord) => { const s = g.isMesh ? g : new THREE.Mesh(g, m); s.name = name; s.userData.noAudit = true; s.castShadow = s.receiveShadow = false; s.frustumCulled = false; s.renderOrder = ord; s.onBeforeRender = tick; grp.add(s); return s; };
      const sky = put(gk('sky' + mood + sd + !!o.calm, () => skyGeo(mood, sd, o.calm)), skyMat(), 'glSky', 12); sky.position.set(cx, 0, cz); sky.rotation.y = -SKA;
      if (o.sea !== false) { const s = put(gk('lowG', () => { const g = new THREE.PlaneGeometry(2, 2, 12, 12); g.rotateX(-PI / 2); return g; }), lowMat(), 'glLowest', 11); s.position.set(cx, LOWY, cz); s.scale.set(620, 1, 620); }
      const inst = (k, g0, L, mt) => { const g = new THREE.BufferGeometry(), c = [], j = []; g.index = g0.index; for (const a in g0.attributes) g.setAttribute(a, g0.attributes[a]); const m = new THREE.InstancedMesh(g, mt || thingMat(), L.length); L.forEach(([M, col, look, J], i) => { m.setMatrixAt(i, M); c.push(...col, look); j.push(...J); }); g.setAttribute('iC', new THREE.InstancedBufferAttribute(new Float32Array(c), 4)); g.setAttribute('iJ', new THREE.InstancedBufferAttribute(new Float32Array(j), 4)); put(m, null, 'glFar_' + k, mt ? 0 : 10).position.set(cx, 0, cz); };
      const L = farThings(sd, o.calm); for (const k in L) if (L[k].length) inst(k, gk('th_' + k, () => shape(THINGS[k])), L[k]);
      if (!o.calm) inst('blades', gk('bl' + sd, () => blades(sd)), [[new THREE.Matrix4(), [0.95, 0.42, 0.20], 2, [0, 0, 0, 0]]]);
      // over the slabs, 14 m up and more: furniture that is now here and now there
      if (o.near) { const N = { chair: [], door: [], house: [] }, kk = ['chair', 'door', 'chair', 'house', 'door', 'chair']; for (let i = 0; i < 24; i++) { const k = kk[i % 6], e = (j) => hsh(i + sd * 7, 3, 120 + j), m = MM((e(1) - 0.5) * (W - 8), 14 + 9 * e(2), (e(3) - 0.5) * (D - 24) + 4, e(4) * 6, e(5) * 6, e(6) * 6), q = k === 'house' ? 0.45 : k === 'door' ? 1.6 : 2.6; m.scale(V(q, q, q)); N[k].push([m, [0.85, 0.5, 0.3], i % 7 === 3 ? 1 : 0, [e(7), (e(8) - 0.5) * 5, 1.5 * e(9), (e(10) - 0.5) * 5]]); } for (const k in N) inst(k, gk('th_' + k, () => shape(THINGS[k])), N[k], nearMat()); }
      // (the ground the town hangs from)
      const gr = gk('slabG', () => shape((S) => { S.box(-155, 0, -108, 155, 9, 108, [0.17, 0.30, 0.10]); S.box(-155, -0.6, -24, 155, 0, -10, [0.16, 0.155, 0.17]); for (let i = -7; i < 8; i++) S.box(i * 20 - 4, -0.9, -17.6, i * 20 + 4, -0.6, -16.4, [0.9, 0.86, 0.7]); for (let i = 0; i < 9; i++) { const x = -130 + i * 32, h = 12 + 20 * hsh(i, 3, 95); S.box(x - 22, 9, -90 + 14 * (i % 3), x + 22, 9 + h, 80 - 12 * (i % 4), [0.24, 0.15, 0.10]); } }));
      inst('slab', gr, [[MM(-10 * (sd % 2 ? -1 : 1), 176, -235, 0.10, 0, 0), [1, 1, 1], 0, [0, 0, 0, 0]]]);
    });
  }
  // pieces of walls and stairs off the edges of the floors, near enough to be shot: they stop what hits them
  function strays(w, P, W, D) {
    for (let i = 0; i < 16; i++) { const e = i % 2, x = e ? W + 5.5 + 5 * hsh(i, 1, 72) : -5.5 - 5 * hsh(i, 1, 72), z = 10 + (D - 20) * ((i >> 1) + 0.2 + 0.6 * hsh(i, 2, 73)) / 8, y = -4 + 9 * hsh(i, 3, 74), q = hsh(i, 4, 75), ax = hsh(i, 5, 76) < 0.7 ? 'z' : 'x'; hang(w, Math.round(x * 2) / 2, Math.round(z * 2) / 2, y, ax, 3 + Math.round(5 * q), 3 + Math.round(3 * hsh(i, 6, 77)), q, 0); }
  }

  // ================================================================ the plates that go out and come back (the field's one device)
  // Every one goes by one clock of 12 s, in two sets half of it apart (g: 0, 1), so that one of two beside each other is always there:
  //   0 - 5.5    there, its rim lit
  //   5.5 - 7.5  about to go: the rim amber, as much of it lit as there is time; it shivers; a falling tick
  //   7.5 - 12   gone: a thin dull outline is left; from 11.2 on the outline fills with white, and when it has gone round the plate is back
  // What becomes of whoever is there:
  //   you, on it ................. fall, and are put back where you last stood on a floor (never on a plate: w.unsafeGround)
  //   foes that walk ............. do not step on it of themselves (navIgnore); thrown on it they fall with it and are lost
  //   flyers, guardians .......... not touched; one in its place as it comes back is set over it
  //   the hired hand ............. does not step on it
  //   machines ................... cannot be set down on it (engineer.js)
  //   what lies on it ............ falls, and comes back to the nearest floor (itemphys.js)
  //   shots ...................... stop at it while it is there
  // (coop: m.t is the host's: js/coop/sync.js 'mv')
  const PT = 12, ON = 7.5, WARN = 2, BACK = 0.8, PTH = 0.32;
  const phase = (t) => ((t % PT) + PT) % PT;
  GL.CLOCK = { period: PT, on: ON, warn: WARN, back: BACK, there: (t) => phase(t) < ON, phase };
  function plate(w, q) {
    const col = w.addCollider(q.x0, q.y - PTH, q.z0, q.x1, q.y, q.z1, { surf: 'metal' }); col.navIgnore = true; col.noFire = true; col.vis = true; col.tag = 'bridge'; col.mk = 'glPane'; col.blink = true;
    const m = { col, x0: q.x0, z0: q.z0, x1: q.x1, z1: q.z1, y: q.y, dx: 0, dy: 0, dz: 0, ox: 0, oy: 0, oz: 0, t: w.glT0 + q.g * PT / 2, period: PT, g: q.g, blink: true, mesh: null, rim: null, was: undefined }; col.follow = () => m.mesh; w.movers.push(m);
    const K = kit(w); w.deferred.push((grp) => {
      const cx = (q.x0 + q.x1) / 2, cz = (q.z0 + q.z1) / 2, hx = (q.x1 - q.x0) / 2, hz = (q.z1 - q.z0) / 2, L = K.light(cx, q.y + 1, cz), B = new G.Batch(), s = q.g ? 'B' : 'A', g = new THREE.Group(); T0.bxm(B, I4, 'glPane' + s, -hx + 0.05, -PTH, -hz + 0.05, hx - 0.05, 0, hz - 0.05, { uv: 1, tint: L, g: 0 }); T0.bxm(B, I4, 'glCore', -hx + 0.5, -PTH - 0.16, -hz + 0.5, hx - 0.5, -PTH, hz - 0.5, { uv: 1.6, tint: L, g: 0 }); for (const x of B.build(w.mats, g, true, null)) { x.castShadow = false; x.receiveShadow = true; } g.position.set(cx, q.y, cz); grp.add(g); m.mesh = g;
      // the rim: a band round the edge, aL how far round it one is
      const p = [], a = [], ix = [], C = [[-hx, hz], [hx, hz], [hx, -hz], [-hx, -hz]], t = 0.07; for (let i = 0; i < 4; i++) { const A = C[i], E = C[(i + 1) % 4], I = (v) => [v[0] - Math.sign(v[0]) * t, v[1] - Math.sign(v[1]) * t], Ai = I(A), Ei = I(E), N = 12; for (const [u, v, yu, yv] of [[A, Ai, 0.012, 0.012], [A, A, -0.06, 0.012]]) { const U = u === A ? [A, E] : 0, Q = v === Ai ? [Ai, Ei] : [A, E]; for (let k = 0; k < N; k++) { const b = p.length / 3; for (const [e, l, y] of [[k / N, U, yu], [(k + 1) / N, U, yu], [(k + 1) / N, Q, yv], [k / N, Q, yv]]) { p.push(lerp(l[0][0], l[1][0], e), y, lerp(l[0][1], l[1][1], e)); a.push((i + (k + 0.5) / N) / 4); } ix.push(b, b + 1, b + 2, b, b + 2, b + 3); } } }
      const G1 = new THREE.BufferGeometry(); G1.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); G1.setAttribute('normal', new THREE.Float32BufferAttribute(p.map((v, i) => (i % 3 === 1 ? 1 : 0)), 3)); G1.setAttribute('aL', new THREE.Float32BufferAttribute(a, 1)); G1.setIndex(ix); const r = new THREE.Mesh(G1, w.mats.vc['glRim' + s]); r.name = 'glRim'; r.userData.noAudit = true; r.position.set(cx, q.y, cz); r.castShadow = r.receiveShadow = false; grp.add(r); m.rim = r; show(m);
    });
    return m;
  }
  const RIM = { on: [0.75, 1.9, 1.95], warn: [2.5, 1.35, 0.28], back: [2.1, 2.3, 2.2] };
  // how it looks at the time it has
  function show(m) {
    const p = phase(m.t), g = m.mesh, r = m.rim; if (!g || !r) return; const there = p < ON, wn = p > ON - WARN && there, e = p - ON; g.visible = there || e < 0.4; const k = wn ? 0.012 * (p - ON + WARN) / WARN : 0;
    g.position.set((m.x0 + m.x1) / 2 + Math.sin(p * 47) * k, there ? m.y : m.y - 9 * e * e, (m.z0 + m.z1) / 2 + Math.cos(p * 41) * k);
    const u = r.material.rim; if (!u) return; u.uF.value = there ? (wn ? (ON - p) / WARN : 1) : p > PT - BACK ? (p - PT + BACK) / BACK : 0; r.material.color.setRGB(...(wn ? RIM.warn : there ? RIM.on : RIM.back));
  }
  const _d = V(0, 0, 0), hit = (c, p, r, h) => p.x > c.x0 - r && p.x < c.x1 + r && p.z > c.z0 - r && p.z < c.z1 + r && p.y < c.y1 - 1e-3 && p.y + h > c.y0 + 1e-3;
  // it comes back where somebody is (feet at p, r half the breadth, h high): over it if the feet are near its top or one flies, else out at the
  // nearest side, and no room there, under it
  function make(w, c, p, r, h, fl, me) {
    if (!hit(c, p, r, h)) return 0; const free = (x, y, z) => w.query(x - r, y + 0.02, z - r, x + r, y + h, z + r).every((q) => q === c || q.ghost || q.alive === false || q.y1 <= y + 0.02);
    if ((fl || c.y1 - p.y < 0.9) && free(p.x, c.y1, p.z)) { p.y = c.y1 + (fl ? 0.05 : 0); return 1; }
    const e = r + 0.01, L = [[c.x0 - e, p.z], [c.x1 + e, p.z], [p.x, c.z0 - e], [p.x, c.z1 + e]].sort((a, b) => Math.hypot(a[0] - p.x, a[1] - p.z) - Math.hypot(b[0] - p.x, b[1] - p.z)); for (const [x, z] of L) if (Math.hypot(x - p.x, z - p.z) < 1.2 && free(x, p.y, z)) { p.x = x; p.z = z; return 2; }
    p.y = c.y0 - h - 0.02; void me; return 3;
  }
  GL.make = make;
  const near = (m) => { const P = G.player; return P && P.pos && Math.hypot(Math.max(m.x0 - P.pos.x, 0, P.pos.x - m.x1), Math.max(m.z0 - P.pos.z, 0, P.pos.z - m.z1)) < 16 && Math.abs(P.pos.y - m.y) < 9; };
  const snd = (m, n) => { const A = G.sfx; if (!A || !A.make || !near(m)) return; const p = { x: (m.x0 + m.x1) / 2, y: m.y, z: (m.z0 + m.z1) / 2 };
    if (n === 'warn') A.make(p, 2, 0.5, (k) => { for (let i = 0; i < 7; i++) { const t = k.t + 2 * (1 - Math.pow(1 - i / 7, 1.35)); k.tn({ t, type: 'triangle', f0: k.vr(1150 - i * 95, 0.01), f1: 900 - i * 90, g: 0.22 + i * 0.03, d: 0.07, lp: 3200 }); k.nz({ t, f: [['bandpass', 2600, 4]], g: 0.16, d: 0.02 }); } });
    else if (n === 'go') A.make(p, 0.6, 0.6, (k) => { k.tn({ f0: k.vr(330, 0.04), f1: 62, g: 0.5, d: 0.34, lp: 1400 }); k.nz({ buf: 'pink', f: [['bandpass', 1800, 1.1, 300, 0.3]], g: 0.5, d: 0.3 }); for (let i = 0; i < 5; i++) k.nz({ t: k.t + 0.02 + i * 0.035, f: [['bandpass', k.vr(3100 - i * 260, 0.2), 9]], g: 0.5, d: 0.03 }); });
    else A.make(p, 0.7, 0.5, (k) => { k.tn({ type: 'triangle', f0: 190, f1: 560, fd: 0.5, a: 0.4, g: 0.28, d: 0.2, lp: 2400 }); k.nz({ t: k.t + 0.62, f: [['bandpass', k.vr(900, 0.1), 2]], g: 0.7, d: 0.06 }); k.tn({ t: k.t + 0.62, f0: 150, f1: 82, g: 0.45, d: 0.12 }); }); };
  // the hired hand, come after you by a leap (rooms2.js, cut off from you) while you stood on a plate or over nothing: to the nearest floor that stays
  function ashore(w, p) {
    const fl = w.glPlan && w.glPlan.core; if (!fl || floorAt(fl, p.x, p.z) !== null || w.floorBelow(p.x, p.y + 0.5, p.z) > -50 && !w.movers.some((m) => p.x > m.x0 && p.x < m.x1 && p.z > m.z0 && p.z < m.z1 && Math.abs(p.y - m.y) < 0.6)) return;
    if (p.z < 0 || p.z > w.D || p.x < 0 || p.x > w.W) return; let b = null, bd = 1e9;
    for (const f of fl) for (let i = 0; i <= 6; i++) for (const e of [0.9, 2, 3.5]) { const X = (v, a, c) => Math.max(a + e, Math.min(c - e, v)), o = (i - 3) * 0.9, x = X(p.x + o, f.x0, f.x1), z = X(p.z + o, f.z0, f.z1), d = Math.hypot(x - p.x, z - p.z) + Math.abs(f.y - p.y) * 2; if (d < bd && f.x1 - f.x0 > 2 * e && f.z1 - f.z0 > 2 * e && w.boxFree(x - 0.4, f.y + 0.3, z - 0.4, x + 0.4, f.y + 1.8, z + 0.4)) { bd = d; b = [x, f.y, z]; } }
    if (b) p.set(...b);
  }
  const tick0 = F.tickMovers;
  F.tickMovers = function (w, dt) {
    if (!w.glRigs) return tick0(w, dt);
    if (!(dt > 0)) return; const Pl = G.player, A = G.Rooms2 && G.Rooms2.mercAlly, me = A && !A.dead && A.ent && A.ent.pos, foes = G.enemies ? G.enemies.list : [];
    if (me) ashore(w, me);
    for (const m of w.movers) {
      const p0 = phase(m.t); m.t += dt; const p = phase(m.t), c = m.col, there = p < ON; if (p0 < ON - WARN && p >= ON - WARN && p < ON) snd(m, 'warn'); if (p0 < PT - BACK && p >= PT - BACK) snd(m, 'back'); show(m); if (there === m.was) continue;
      const first = m.was === undefined; m.was = there; c.alive = there; if (!there) { if (!first) snd(m, 'go'); continue; } if (first) continue;
      if (Pl && !Pl.dead) { const r = make(w, c, Pl.pos, Pl.hw || 0.3, Pl.height || 1.8, false, true); if (r === 3 && Pl.vel && Pl.vel.y > -2) Pl.vel.y = -2; if (r === 1 && Pl.vel && Pl.vel.y < 0) Pl.vel.y = 0; }
      for (const e of foes) if (e.alive && !e._rep && !e.burrowed) make(w, c, e.pos, Math.min(1.5, (e.radius || 0.45) * 0.8), e.height || 1.8, !!(e.def && e.def.flyer)); if (me) make(w, c, me, 0.4, 1.8);
    }
  };

  // ================================================================ where people fight
  // A slab before the gates, one where you come in, broad ones between them; the way from the one to the other is always open down the middle
  // (flags with a line of light on either side). What lies to either side is what the layouts differ in:
  //   quilt   three slabs down the middle, two on either side at two heights
  //   ring    a ring of slabs round an open well, a small one in the middle of it, two outside
  //   shelf   one long slab with holes in it, a second one beside it with two shelves over that, two more across a gap
  GL.LAYOUTS = ['quilt', 'ring', 'shelf'];
  function plan(rng, layout, W, D) {
    const r = rng.fork('plan'), s = r.chance(0.5) ? 1 : -1, zs = D - 14, P = { fl: [], stairs: [], pads: [], mats: [], open: [], up: [], ways: [], holes: [], side: s, zs };
    const mx = (x0, x1) => (s > 0 ? [x0, x1] : [W - x1, W - x0]), X = (x) => (s > 0 ? x : W - x), add = (x0, z0, x1, z1, y, k, o) => { const [a, b] = mx(x0, x1), f = Object.assign({ x0: a, z0, x1: b, z1, y: y || 0, k: k || 'stone' }, o); P.fl.push(f); return f; };
    const way = (x0, z0, x1, z1, k) => { const f = add(x0, z0, x1, z1, 0, k || 'stone', { way: true }); P.ways.push(f); return f; };
    const pad = (x0, z0, y, g) => { const [a, b] = mx(x0, x0 + 4); P.pads.push({ x0: a, z0, x1: b, z1: z0 + 4, y: y || 0, g }); };
    const stair = (ax, u0, u1, c, hw, y0, y1, k) => { const q = ax === 'x' ? { ax, u0: X(u0), u1: X(u1), c, hw, y0, y1, k } : { ax, u0, u1, c: X(c), hw, y0, y1, k }; P.stairs.push(q); };
    const holed = (x0, z0, x1, z1, hs, k) => { for (const h of hs) { const [a, b] = mx(h.x0, h.x1); P.holes.push({ x0: a, x1: b, z0: h.z0, z1: h.z1 }); } let R = [{ x0, z0, x1, z1 }]; for (const h of hs) R = cutOut(R, h); const g = 'h' + x0; return R.map((q) => add(q.x0, q.z0, q.x1, q.z1, 0, k, { g })); };
    let gid = 0; add(2, 0, 86, 14, 0, 'stone'); add(8, zs, 80, D, 0, 'moss');
    if (layout === 'quilt') {
      add(30, 14, 58, 37, 0, 'wood'); add(28, 41, 56, 62, 0, 'stone'); add(31, 66, 60, zs, 0, 'tile'); way(40, 37, 48, 41); way(39, 62, 49, 66); pad(51, 37, 0, 1); pad(33, 62, 0, 0);
      const a = add(4, 20, 24, 42, 1.5, 'moss'), c = add(64, 47, 84, 76, 1.5, 'stone'); P.up.push(a, c); add(5, 48, 24, 74, 0, 'brick'); add(64, 18, 84, 40, 0, 'moss');
      way(24, 26, 30, 31); stair('x', 26.4, 24, 28.5, 2.5, 0, 1.5); way(10, 14, 15, 20); stair('z', 17.6, 20, 12.5, 2.5, 0, 1.5); way(8, 42, 13, 48); stair('z', 44.4, 42, 10.5, 2.5, 0, 1.5); way(24, 68, 31, 72.5, 'wood'); way(10, 74, 15, zs, 'tile');
      way(58, 24, 64, 28.5, 'wood'); way(72, 14, 77, 18); way(70, 40, 75, 47); stair('z', 44.6, 47, 72.5, 2.5, 0, 1.5); way(60, 67.5, 64, 72, 'tile'); stair('x', 61.6, 64, 69.75, 2.25, 0, 1.5); way(72, 76, 77, zs); stair('z', 78.4, 76, 74.5, 2.5, 0, 1.5);
      pad(24, 50, 0, 0); pad(56, 50, 0.5, 0); pad(60, 50, 1.0, 1);
    } else if (layout === 'ring') {
      add(12, 14, 76, 32, 0, 'stone'); add(12, 66, 76, zs, 0, 'wood'); add(14, 32, 30, 66, 0, 'moss'); add(58, 32, 74, 66, 0, 'brick'); add(38, 43, 50, 55, 0, 'tile'); way(40, 32, 48, 43); way(40, 55, 48, 66); P.holes.push({ x0: 30, x1: 58, z0: 32, z1: 66 });
      pad(30, 47, 0, 0); pad(34, 47, 0, 1); pad(50, 47, 0, 1); pad(54, 47, 0, 0);
      const a = add(2, 36, 10, 60, 1.5, 'plas'), c = add(78, 38, 86, 62, 2.0, 'stone'); P.up.push(a, c); way(10, 39, 14, 44); stair('x', 12.4, 10, 41.5, 2.5, 0, 1.5); pad(10, 52, 0.75, 0); way(74, 41, 78, 46); stair('x', 74.8, 78, 43.5, 2.5, 0, 2.0); pad(74, 55, 1.0, 1);
    } else {
      holed(32, 14, 56, zs, [{ x0: 32, z0: 34, x1: 37, z1: 40 }, { x0: 51, z0: 52, x1: 56, z1: 59 }], 'stone'); holed(4, 18, 32, 78, [{ x0: 20, z0: 60, x1: 28, z1: 68 }], 'moss'); pad(20, 62, 0, 0); pad(24, 62, 0, 1);
      const a = add(4, 26, 20, 44, FH, 'wood', { th: 0.9 }), c = add(4, 52, 18, 66, FH, 'tile', { th: 0.9 }); P.up.push(a, c); stair('x', 28.4, 20, 30, 1.8, 0, FH, 'wood'); stair('x', 26.4, 18, 56, 1.8, 0, FH); pad(8, 44, FH, 0); pad(8, 48, FH, 1);
      add(64, 18, 84, 44, 0, 'brick'); add(64, 54, 84, 80, 0, 'stone'); way(56, 24, 64, 28.5, 'wood'); way(72, 44, 77, 54); way(56, 70, 64, 74.5); way(70, 14, 75, 18, 'tile'); way(70, 80, 75, zs); pad(56, 36, 0, 0); pad(60, 36, 0, 1); pad(56, 62, 0, 1); pad(60, 62, 0, 0);
    }
    // where the edge of a floor is stepped over: nothing stands there, no low wall on it
    for (const q of P.pads) { const a = (q.x0 + q.x1) / 2, b = (q.z0 + q.z1) / 2; for (const [x, z, ax] of [[q.x0, b, 'z'], [q.x1, b, 'z'], [a, q.z0, 'x'], [a, q.z1, 'x']]) P.open.push({ x, z, y: q.y, r: 2.3, ax }); }
    for (const f of P.ways) { const a = (f.x0 + f.x1) / 2, b = (f.z0 + f.z1) / 2, hx = (f.x1 - f.x0) / 2 + 0.3, hz = (f.z1 - f.z0) / 2 + 0.3; for (const [x, z, ax, q] of [[f.x0, b, 'z', hz], [f.x1, b, 'z', hz], [a, f.z0, 'x', hx], [a, f.z1, 'x', hx]]) P.open.push({ x, z, y: 0, r: q, ax }); }
    for (const q of P.stairs) P.open.push(q.ax === 'x' ? { x: q.u1, z: q.c, y: q.y1, r: q.hw + 0.2, ax: 'z' } : { x: q.c, z: q.u1, y: q.y1, r: q.hw + 0.2, ax: 'x' });
    // squares that stand out of the edges, over nothing
    const all = P.fl.concat(P.pads), J = []; for (const e of edgesOf(P.fl)) { if (e.lo !== null || e.f.way || (e.ax === 'x' && (e.at < 0.1 || e.at > D - 0.1))) continue; for (let u = Math.ceil(e.a + 1); u < e.b - 3; u += 3) { if (hsh(u, e.at, 20) > 0.34) continue; const L = 1 + Math.floor(3 * hsh(u, e.at, 21)), o = hsh(u, e.at, 22) < 0.6 ? 1 : 0.5, v0 = e.n > 0 ? e.at : e.at - o, q = e.ax === 'x' ? { x0: u, x1: u + L, z0: v0, z1: v0 + o } : { z0: u, z1: u + L, x0: v0, x1: v0 + o }; if (q.x0 < 0.5 || q.x1 > W - 0.5 || all.some((f) => f !== e.f && q.x0 < f.x1 + 0.7 && q.x1 > f.x0 - 0.7 && q.z0 < f.z1 + 0.7 && q.z1 > f.z0 - 0.7)) continue; J.push(Object.assign(q, { y: e.y, k: 'grid', jut: true, th: 0.5 + 0.5 * hsh(u, e.at, 23) })); } }
    // what each is laid with: no two in a row of one sort; the ways between are of one plain colour
    { const FK = ['lawn', 'slur', 'road', 'bigpaper', 'fpink', 'lawn', 'bigtile', 'slurr', 'fblue', 'road', 'fwhite', 'woodr'], t0 = r.int(0, FK.length - 1), by = {}; for (const f of P.fl) { if (f.way) { f.k = 'fviol'; continue; } const g = f.g || 'n' + gid; if (by[g] === undefined) by[g] = gid++; f.k = FK[(t0 + by[g]) % FK.length]; } for (const q of P.stairs) q.k = 'fwhite'; }
    P.core = P.fl.slice(); P.fl.push(...J); P.juts = J; return P;
  }

  function genGlitch(area, seed, extraChests, gateN, kind) {
    hooks();
    const rng = new G.RNG(seed), layout = F.pickLayout(rng, 'glitch', GL.LAYOUTS), W = 88, D = 98 + rng.int(0, 3), gxs = LG.gateXs(W, gateN || 1), cx = W / 2;
    const w = new G.World(W, D, 'glitch'); mats(w); const K = kit(w);
    w._fmask = new Uint8Array(W * D).fill(1); w._floorDone = {}; w.platTops = []; w._dressed = true; w.layout = layout; w.navLayers = 2; w.noRim = true; w.headsPass = true; w.killY = KILL; w.movers = []; w.glRigs = true; w.glT0 = rng.fork('clock').range(0, PT);
    const occ = H.Occ(W, D); FB.reserve(occ, W, D, gateN);
    const P = plan(rng, layout, W, D); w.glPlan = P; P.gxs = gxs; K.hour = hoursOf(P.core, Math.floor(w.glT0 * 7) % 6);
    P.mats = [{ x0: cx - 1.5, z0: 12.5, x1: cx + 1.5, z1: D - 6, y: 0 }, { x0: Math.min(cx, ...gxs) - 1.5, z0: 9.5, x1: Math.max(cx, ...gxs) + 1.5, z1: 12.5, y: 0 }, ...gxs.map((g) => ({ x0: g - 1.5, z0: 0, x1: g + 1.5, z1: 9.5, y: 0 }))];
    for (let z = 16; z < D - 8; z += 7) K.emit(cx, 1.2, z, [0.8, 1, 0.88], 0.16, 5);
    bounds(w, rng, W, D, gxs, { gates: gateN, lo: DEEP });
    const ed = floors(w, P.fl, { mats: P.mats }); bodies(w, P.core); for (const c of w.colliders) if (c.y1 - c.y0 < 1.05 && P.juts.some((j) => j.x0 === c.x0 && j.z0 === c.z0 && j.y === c.y1)) c.navIgnore = true;
    for (const q of P.stairs) stairs(w, q.ax, q.u0, q.u1, q.c, q.hw, q.y0, q.y1, q.k);
    for (const q of P.pads) plate(w, q);
    rims(w, P, ed, D); strays(w, P, W, D);
    for (const f of P.up) if (f.y > 3) { K.shade((f.x0 + f.x1) / 2, (f.z0 + f.z1) / 2, 9, 0.72, FH - 1); for (const z of [f.z0 + 4, f.z1 - 4]) cube(w, (f.x0 + f.x1) / 2, 3.72, z, 0.22, { k: 1.0, r: 5, I: 5, R: 11, halo: 0 }); }
    // (never the place you are put back on)
    w.unsafeGround = (x, z) => { const y = G.player ? G.player.pos.y : 0; for (const q of P.pads) if (x > q.x0 - 0.4 && x < q.x1 + 0.4 && z > q.z0 - 0.4 && z < q.z1 + 0.4 && Math.abs(y - q.y) < 0.4) { const h = floorAt(P.core, x, z, y); if (h === null || Math.abs(h - y) > 0.3) return true; } return false; };
    // (to whoever walks - the foes, the hired hand - a plate is the drop it will be: none goes out on it after you. One thrown on it may walk off)
    w.openVoid = function (x, y, z) { return this.query(x - 0.01, this.killY, z - 0.01, x + 0.01, y + 1.6, z + 0.01).every((c) => c.blink); };
    const eSafe = w.edgeSafe, onPad = (x, y, z) => P.pads.some((q) => x > q.x0 && x < q.x1 && z > q.z0 && z < q.z1 && Math.abs(y - q.y) < 1.2);
    w.edgeSafe = function (p, nx, nz, airborne) { if (onPad(nx, p.y, nz) && !onPad(p.x, p.y, p.z)) { const h = floorAt(P.core, nx, nz, p.y + 0.5); if (h === null || h < p.y - 1.2) return false; } if (onPad(nx, p.y, nz)) return true; if (!eSafe.call(this, p, nx, nz, airborne)) return false;
      // (nor is the gap beside one a crack to step over on to it: world.js edgeSafe)
      if (airborne || onPad(p.x, p.y, p.z) || !P.pads.some((q) => nx > q.x0 - 0.5 && nx < q.x1 + 0.5 && nz > q.z0 - 0.5 && nz < q.z1 + 0.5) || !this.openVoid(nx, p.y, nz)) return true;
      const l = Math.hypot(nx - p.x, nz - p.z) || 1, h = floorAt(P.fl, nx + (nx - p.x) / l * 0.3, nz + (nz - p.z) / l * 0.3, p.y + 0.85); return h !== null && Math.abs(h - p.y) < 0.85; };
    for (let z = 0; z < D; z++) for (let x = 0; x < W; x++) { const h = floorAt(P.core, x + 0.5, z + 0.5); if (h !== 0 || !firm(P.core, x + 0.5, z + 0.5, 0, 0.9)) occ.mark(x, z, x + 1, z + 1, 2); } for (const m of P.mats) occ.mark(m.x0, m.z0, m.x1, m.z1, 2);
    for (const q of P.stairs) { const a = Math.min(q.u0, q.u1) - 2.5, b = Math.max(q.u0, q.u1) + 2.5, v = q.hw + 0.5; if (q.ax === 'x') occ.mark(a, q.c - v, b, q.c + v, 2); else occ.mark(q.c - v, a, q.c + v, b, 2); } for (const f of P.ways) occ.mark(f.x0 - 1.5, f.z0 - 1.5, f.x1 + 1.5, f.z1 + 1.5, 2); for (const o of P.open) occ.mark(o.x - 2.2, o.z - 2.2, o.x + 2.2, o.z + 2.2, 2);
    between(w, rng.fork('between'), occ, P, { W, D, layout, gxs });
    beyond(w, W, D, { near: true }); K.flush();
    w.fireRects = w.fireRects || [];
    if (G.Fields) G.Fields.place(w, rng, occ, W, D, area);
    if (G.Graves) G.Graves.scatter(w, rng, occ, W, D, 1);
    H.placeChests(w, rng, occ, LG.chestCount(rng, area, kind, extraChests), area);
    w.miniSlots = [-6, -2.4, 2.4].map((dx) => ({ x: cx + dx, y: 1.15, z: 9, face: 1 })); w.miniHeal = V(cx + 6, 0, 9);
    w.spawn = { x: cx, y: 0, z: D - 4.5, yaw: 0 };
    spawnOnGround(w, P.core);
    return w;
  }
  // what is left of low walls along the edges over nothing, in lengths, open where one steps across; here and there higher pieces
  function rims(w, P, ed, D) {
    P.rims = []; for (const e of ed) {
      if (e.f.way || e.f.jut || e.lo !== null || (e.ax === 'x' && (e.at < 0.1 || e.at > D - 0.1)) || e.b - e.a < 4) continue;
      let segs = [[e.a + 0.3, e.b - 0.3]]; const hole = (a, b) => { segs = segs.flatMap(([p, q]) => (b <= p || a >= q ? [[p, q]] : [[p, a], [b, q]].filter(([u, v]) => v - u > 1.2))); };
      for (const o of P.open) { if (o.ax !== e.ax) continue; const u = e.ax === 'x' ? o.x : o.z, v = e.ax === 'x' ? o.z : o.x; if (Math.abs(v - e.at) < 0.4) hole(u - o.r - 0.2, u + o.r + 0.2); }
      for (const j of P.juts) { const X = e.ax === 'x', t = X ? [j.z0, j.z1] : [j.x0, j.x1]; if (Math.abs(t[0] - e.at) < 0.05 || Math.abs(t[1] - e.at) < 0.05) hole(X ? j.x0 : j.z0, X ? j.x1 : j.z1); }
      for (const [p, q] of segs) for (let u = p, i = 0; u < q - 1.4; i++) { const L = Math.min(q - u, 2.5 + 3.5 * hsh(u, e.at, 24)); if (hsh(u, e.at, 25) < 0.66 && L > 1.4) P.rims.push([e, u, u + L]); u += L + 0.9 + 2.2 * hsh(e.at, u, 26); }
    }
    for (const [e, a, b] of P.rims) { const c = (a + b) / 2, v = e.at - e.n * 0.22; low(w, e.ax === 'x' ? c : v, e.ax === 'x' ? v : c, e.y, e.ax, b - a, hsh(a, e.at, 27)); }
  }
  // foes come in on firm ground, a step from its edge, clear of what stands on it
  function spawnOnGround(ww, fl) {
    const R = 0.5, ok = (w, x, y, z) => w.boxFree(x - R, y + 0.5, z - R, x + R, y + 1.9, z + R) && Math.abs(w.floorBelow(x, y + 0.5, z) - y) < 0.2 && (!fl || firm(fl, x, z, y, 1.1)), base = ww.randomOpenCell;
    ww.randomOpenCell = function (rng, filter) { return base.call(this, rng, (x, z, i) => (!filter || filter(x, z, i)) && this.nf[i] > -2 && ok(this, x, this.nf[i], z)); };
    ww.spawnClear = (x, y, z) => ok(ww, x, y, z);
  }
  // ---- what stands between: the pieces of walls and what was to go with them; what breaks; lamps
  function between(w, rng, occ, P, o) {
    const { D, gxs } = o, PR = G.Props, K = kit(w), cx = o.W / 2, put = (P.put = []), FL = P.core; for (const [e, a, b] of P.rims) put.push(e.ax === 'x' ? [a, e.at - 0.45, b, e.at + 0.45, e.y, 'rim'] : [e.at - 0.45, a, e.at + 0.45, b, e.y, 'rim']);
    const keep = []; for (const m of P.mats) keep.push([m.x0 - 0.7, m.z0 - 0.3, m.x1 + 0.7, m.z1 + 0.3, 0]); keep.push([cx - 7, D - 11, cx + 7, D, 0], [cx - 8, 6.5, cx + 8, 11, 0]); for (const g of gxs) keep.push([g - 5, 0, g + 5, 9, 0]);
    for (const q of P.stairs) { for (const [u, y] of [[q.u0, q.y0], [q.u1, q.y1]]) { const s = Math.sign(q.u1 - q.u0) * (u === q.u1 ? 1 : -1), a = Math.min(u - s, u + s * 3), b = Math.max(u - s, u + s * 3), v = q.hw + 0.7; keep.push(q.ax === 'x' ? [a, q.c - v, b, q.c + v, y] : [q.c - v, a, q.c + v, b, y]); } const a = Math.min(q.u0, q.u1), b = Math.max(q.u0, q.u1), v = q.hw + 0.5; keep.push(q.ax === 'x' ? [a, q.c - v, b, q.c + v, q.y0] : [q.c - v, a, q.c + v, b, q.y0]); }
    for (const f of P.ways) for (const y of [0, 1.5, 2]) keep.push([f.x0 - 2.2, f.z0 - 2.2, f.x1 + 2.2, f.z1 + 2.2, y]); for (const c of P.pads) for (const y of new Set([0, 1.5, 2, c.y])) keep.push([c.x0 - 2, c.z0 - 2, c.x1 + 2, c.z1 + 2, y]);
    const free = (x0, z0, x1, z1, y, g, e) => { for (const k of keep) if (Math.abs(k[4] - y) < 0.3 && x0 < k[2] && x1 > k[0] && z0 < k[3] && z1 > k[1]) return false; for (const k of put) if (Math.abs(k[4] - y) < 0.3 && x0 - g < k[2] && x1 + g > k[0] && z0 - g < k[3] && z1 + g > k[1]) return false; for (let i = 0; i <= 4; i++) for (let j = 0; j <= 4; j++) { const h = floorAt(FL, lerp(x0 - e, x1 + e, i / 4), lerp(z0 - e, z1 + e, j / 4), y); if (h === null || Math.abs(h - y) > 0.02) return false; } return true; };
    const over = (x, z, hx, hz) => [[-1, -1], [1, -1], [-1, 1], [1, 1]].some(([a, b]) => floorAt(FL, x + a * (hx + 1), z + b * (hz + 1)) > 3), seen = (x, z, R) => z > 20 && gxs.some((g) => { const t = (D - 5 - z) / (D - 6); return Math.abs(x - lerp(cx, g, t)) < R + 1.5; });
    // (beside the long stairs to the shelves whoever comes down steps off them: nothing with a head hangs over the floor there)
    const byStair = (x, z, hx, hz) => P.stairs.some((q) => { if (q.y1 < 3) return false; const a = Math.min(q.u0, q.u1), b = Math.max(q.u0, q.u1), X = q.ax === 'x', u = X ? x : z, v = X ? z : x, hu = X ? hx : hz, hv = X ? hz : hx; return u + hu > a - 1 && u - hu < b + 1 && Math.abs(v - q.c) < q.hw + hv + 2.6; });
    const KINDS = {
      wall: [2.5, 0.25, 1.7, (x, y, z, ax, q) => wall(w, x, z, y, ax, 5, 3 + Math.round(q * 3) * 0.5, q), true], wallL: [3.5, 0.25, 1.7, (x, y, z, ax, q) => wall(w, x, z, y, ax, 7, 4 + Math.round(q * 2) * 0.5, 0.5 + q / 2), true], hang: [2.5, 0.25, 0.9, (x, y, z, ax, q) => hang(w, x, z, y, ax, 5, 2.5 + Math.round(q * 2) * 0.5, q), true],
      low: [1.75, 0.25, 1.6, (x, y, z, ax, q) => low(w, x, z, y, ax, 3.5, q)], blocks: [1.4, 0.95, 1.5, (x, y, z, ax, q) => blocks(w, x, z, y, q)], pillar: [1.0, 1.0, 1.7, (x, y, z, ax, q) => pillar(w, x, z, y, 3.6 + Math.round(q * 4) * 0.5, 0.6, q), true], steps: [1.1, 1.1, 1.5, (x, y, z, ax, q) => steps(w, x, z, y, ax, q)],
      wire: [2.4, 1.9, 1.6, (x, y, z, ax, q) => wire(w, x, z, y, ax, q), true], room: [2.5, 1.7, 1.7, (x, y, z, ax, q) => room(w, x, z, y, ax, q), true], fallen: [1.85, 0.95, 1.6, (x, y, z, ax, q) => fallen(w, x, z, y, ax, q)], pour: [0.7, 0.7, 1.6, (x, y, z, ax, q) => pour(w, x, z, y, ax, q), true],
      door: [0.95, 0.3, 1.6, (x, y, z, ax, q) => door(w, x, z, y, ax, q)], benches: [1.5, 0.75, 1.4, (x, y, z, ax, q) => benches(w, x, z, y, ax, q)], tree: [1.1, 1.1, 1.5, (x, y, z, ax, q) => tree(w, x, z, y, q), true], lamp: [0.5, 0.5, 1.2, (x, y, z) => lamp(w, x, z, y)],
    };
    const on = (f, kind, n, most) => { const k = KINDS[kind]; let c = 0; for (let t = 0; t < n && c < most; t++) { const X = rng.chance(0.5), hx = X ? k[0] : k[1], hz = X ? k[1] : k[0], wide = kind === 'tree' ? 2.4 : 0, x = Math.round(rng.range(f.x0 + hx + 0.8, f.x1 - hx - 0.8) * 2) / 2, z = Math.round(rng.range(f.z0 + hz + 0.8, f.z1 - hz - 0.8) * 2) / 2, q = rng.next(); if (f.x1 - f.x0 < 2 * hx + 2 || f.z1 - f.z0 < 2 * hz + 2) continue; if (f.y < 3 && (k[4] || kind === 'door' || kind === 'lamp') && (over(x, z, hx + 1 + wide, hz + 1 + wide) || (k[4] && byStair(x, z, hx, hz)) || (k[4] && (seen(x, z, hx) || (z < 14.5 && x > 10 && x < 78))))) continue; if (!free(x - hx, z - hz, x + hx, z + hz, f.y, k[2], 1.0)) continue; put.push([x - hx, z - hz, x + hx, z + hz, f.y, kind]); if (f.y < 0.1) occ.mark(x - hx - 0.3, z - hz - 0.3, x + hx + 0.3, z + hz + 0.3); k[3](x, f.y, z, X ? 'x' : 'z', q); c++; } return c; };
    const big = FL.filter((f) => !f.way && (f.x1 - f.x0) * (f.z1 - f.z0) > 50), MIX = [['room', 'wire', 'tree', 'fallen', 'low', 'pour', 'pillar', 'blocks', 'hang', 'steps', 'benches'], ['wire', 'wall', 'pour', 'blocks', 'hang', 'room', 'low', 'door', 'fallen', 'pillar', 'tree'], ['room', 'pillar', 'fallen', 'pour', 'wallL', 'wire', 'low', 'hang', 'door', 'blocks', 'steps'], ['fallen', 'wire', 'hang', 'room', 'low', 'tree', 'blocks', 'pour', 'pillar', 'benches', 'door']], turn = rng.int(0, 3);
    big.forEach((f, i) => { const a = (f.x1 - f.x0) * (f.z1 - f.z0) * (i < 2 ? 0.55 : 1), L = f.y > 3 ? ['low', 'blocks', 'benches', 'low', 'steps'] : MIX[(i + turn) % 4], n = Math.max(1, Math.round(a / (i < 2 ? 60 : 43))); for (let k = 0; k < n; k++) on(f, L[k % L.length], 44, 1); });
    w.platTops = P.up.map((h) => ({ x0: h.x0 + 1.2, z0: h.z0 + 1.2, x1: h.x1 - 1.2, z1: h.z1 - 1.2, y: h.y })).filter((q) => q.x1 - q.x0 > 2 && q.z1 - q.z0 > 2).map((q) => { for (let t = 0; t < 80; t++) { const x = rng.range(q.x0, q.x1), z = rng.range(q.z0, q.z1); if (free(x - 0.9, z - 0.9, x + 0.9, z + 0.9, q.y, 0.5, 0.3)) { put.push([x - 0.9, z - 0.9, x + 0.9, z + 0.9, q.y, 'chest']); return Object.assign(q, { cx: x, cz: z, x0: x - 0.8, x1: x + 0.8, z0: z - 0.8, z1: z + 0.8 }); } } return null; }).filter(Boolean);
    // light: lamps on every slab, by the way in and before the gates
    for (const s of [-1, 1]) { const x = cx + s * 8.2, z = D - 9; lamp(w, x, z, 0); put.push([x - 0.5, z - 0.5, x + 0.5, z + 0.5, 0, 'lamp']); occ.mark(x - 0.5, z - 0.5, x + 0.5, z + 0.5); } const gl = []; for (let i = 0; i + 1 < gxs.length; i++) gl.push((gxs[i] + gxs[i + 1]) / 2); if (gxs.length === 1) gl.push(gxs[0] - 8.5, gxs[0] + 8.5); for (const x of gl) { if (put.some((k) => x > k[0] - 1 && x < k[2] + 1 && 3.4 > k[1] - 1 && 3.4 < k[3] + 1)) continue; lamp(w, x, 3.4, 0, { h: 4.6 }); put.push([x - 0.5, 2.9, x + 0.5, 3.9, 0, 'lamp']); occ.mark(x - 0.5, 2.9, x + 0.5, 3.9); }
    for (const f of big.slice(2)) on(f, 'lamp', 60, (f.x1 - f.x0) * (f.z1 - f.z0) > 420 ? 2 : 1);
    // what breaks, by the pieces and alone
    let n = 0, nx = 0; for (let t = 0; t < 420 && n < 26; t++) { const f = rng.pick(big), x = rng.range(f.x0 + 1.5, f.x1 - 1.5), z = rng.range(f.z0 + 1.5, f.z1 - 1.5); if (!free(x - 0.5, z - 0.5, x + 0.5, z + 0.5, f.y, 0.25, 0.5)) continue; const k = rng.next(); put.push([x - 0.5, z - 0.5, x + 0.5, z + 0.5, f.y, 'small']); if (f.y < 0.1) occ.mark(x - 0.5, z - 0.5, x + 0.5, z + 0.5); if (k < 0.5) PR.crate(w, x, z, f.y, rng); else if (k < 0.72 && nx < 5) { PR.barrel(w, x, z, f.y, rng, rng.chance(0.6)); nx++; } else PR.urn(w, x, z, f.y, rng); n++; }
    // crumbs: small squares come loose, lying on the floors and hanging over the edges (nobody is stopped by them)
    K.draw(() => { for (let i = 0; i < 300; i++) { const f = big[i % big.length], x = lerp(f.x0 + 0.5, f.x1 - 0.5, hsh(i, 5, 81)), z = lerp(f.z0 + 0.5, f.z1 - 0.5, hsh(7, i, 82)), q = hsh(i, 9, 83); if (floorAt(FL, x, z, f.y) !== f.y || P.mats.some((m) => f.y < 0.1 && inR(m, x, z))) continue; const s = 0.04 + 0.07 * q, m = MM(x, f.y, z, 0, i * 1.3, 0); K.box(q < 0.4 ? 'glCore' : q < 0.75 ? 'glGrid' : 'glStone', -s, 0, -s, s, s * (1 + q), s, { c: [1, 1, 1], uv: q < 0.4 ? 1.6 : 4, g: 0, st: 3 }, m); }
      for (const f of big) for (let i = 0; i < 9; i++) { const X = hsh(i, f.x0, 84) < 0.5, e = hsh(i, f.z0, 85), sd = hsh(f.x0, i, 86) < 0.5 ? -1 : 1, off = 0.5 + 1.6 * hsh(f.z0, i, 87), x = X ? lerp(f.x0, f.x1, e) : sd < 0 ? f.x0 - off : f.x1 + off, z = X ? (sd < 0 ? f.z0 - off : f.z1 + off) : lerp(f.z0, f.z1, e), y = f.y - 0.6 - 2.2 * hsh(i, f.x1, 88), s = 0.08 + 0.17 * hsh(i, f.z1, 89); if (floorAt(P.fl, x, z) !== null || z < 1 || z > D - 1) continue; K.box(i % 3 ? 'glGrid' : 'glCore', x - s, y - s, z - s, x + s, y + s, z + s, { c: [0.9, 0.9, 0.9], uv: i % 3 ? 4 : 1.6, g: 0 }); } });
  }

  // ================================================================ in place of what the other fields have (props.js), for the time a place of this
  // field is made: a barrel is a cask of iron with a red heart (it bursts) or none, an urn a small block in its frame; a crate is as it is
  const PR0 = {}, ID = new THREE.Matrix4(), one = (w, x, y, z, ry, fn) => { const B = new G.Batch(); fn(B, ID); const g = new THREE.Group(); for (const m of B.build(w.mats, g, true, null)) m.receiveShadow = true; g.position.set(x, y, z); g.rotation.y = ry || 0; return g; };
  const own = (d, w0, n0, draw) => { w0.deferred.splice(n0); hookBreak(); d.glThing = true; w0.deferred.push((grp) => { const g = draw(); g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } }); grp.add(g); d.mesh = g; }); return d; };
  // (a frame of bars round a box: half breadth R, height h)
  const cage = (B, m, R, h, t, c) => { const b = (...q) => T0.bxm(B, m, 'glPaint', ...q, { uv: 2, tint: c, g: 0 }); for (const a of [-1, 1]) for (const e of [-1, 1]) { const p = (v, s) => (s > 0 ? [v - t, v] : [-v, -v + t]), X = p(R, a), Z = p(R, e), Y = e > 0 ? [h - t, h] : [0, t], X2 = p(R, a); b(X[0], 0, Z[0], X[1], h, Z[1]); b(-R + t, Y[0], X2[0], R - t, Y[1], X2[1]); b(X2[0], Y[0], -R + t, X2[1], Y[1], R - t); } };
  function glBarrel(w0, x, z, y, rng, explosive) {
    const n0 = w0.deferred.length, d = PR0.barrel(w0, x, z, y, null, explosive), k = hsh(x, z, 81), R = (d.col.x1 - d.col.x0) / 2 * 0.98, h = 0.98; d.shards = explosive ? 'glCore' : 'glGrid'; d.surf = d.col.surf = 'metal'; d.col.y1 = (y || 0) + h; const c = explosive ? [0.62, 0.14, 0.18] : [[0.28, 0.42, 0.42], [0.5, 0.47, 0.38]][Math.floor(k * 2)];
    return own(d, w0, n0, () => one(w0, x, y || 0, z, 0, (B, m) => { const e = R - 0.05; T0.bxm(B, m, explosive ? 'glCore' : 'glGrid', -e, 0.05, -e, e, h - 0.05, e, { uv: explosive ? 1.6 : 4, tint: explosive ? [1.5, 1.2, 1.2] : [1, 1, 1], g: 0 }); cage(B, m, R, h, 0.085, c); for (const v of [0.36, 0.60]) for (const s of [-1, 1]) { const q = [Math.min(s * R, s * (R - 0.06)), Math.max(s * R, s * (R - 0.06))]; T0.bxm(B, m, 'glPaint', -R + 0.085, v, q[0], R - 0.085, v + 0.05, q[1], { uv: 2, tint: c, g: 0 }); T0.bxm(B, m, 'glPaint', q[0], v, -R + 0.085, q[1], v + 0.05, R - 0.085, { uv: 2, tint: c, g: 0 }); } if (explosive) for (const n of [[0, 1], [0, -1], [1, 0], [-1, 0]]) { const a = R - 0.045, v = 0.09; T0.bxm(B, m, 'glGlow', n[0] ? Math.min(n[0] * a, n[0] * (a - 0.02)) : -v, 0.43, n[1] ? Math.min(n[1] * a, n[1] * (a - 0.02)) : -v, n[0] ? Math.max(n[0] * a, n[0] * (a - 0.02)) : v, 0.58, n[1] ? Math.max(n[1] * a, n[1] * (a - 0.02)) : v, { uv: 2, tint: [2.4, 0.5, 0.4], g: 0 }); } }));
  }
  function glUrn(w0, x, z, y, rng) {
    const n0 = w0.deferred.length, d = PR0.urn(w0, x, z, y, rng), k = hsh(x, z, 82), R = (d.col.x1 - d.col.x0) / 2 * 0.96, h = R * 2; d.shards = 'glGrid'; d.col.y1 = (y || 0) + h; const s = ST[['grid', 'tile', 'paper', 'moss'][Math.floor(k * 4)]];
    return own(d, w0, n0, () => one(w0, x, y || 0, z, 0, (B, m) => { const e = R - 0.022; T0.bxm(B, m, s[0], -e, 0.022, -e, e, h - 0.022, e, { uv: s[1] / 2, tint: [1.05, 1.05, 1.05], g: 0 }); cage(B, m, R, h, 0.045, k < 0.5 ? TEAL : [0.45, 0.43, 0.36]); }));
  }
  const hookBreak = () => {
    const C = G.combat; if (!C || !C.breakDestructible || C.breakDestructible._gl) return; const b0 = C.breakDestructible;
    const fn = function (d) { if (!d || !d.glThing || !d.alive || !G.world) return b0.apply(this, arguments); const M = G.world.mats, has = Object.prototype.hasOwnProperty.call(M, 'wood'), wd = M.wood; M.wood = M[d.shards] || wd; try { b0.apply(this, arguments); } finally { if (has) M.wood = wd; else delete M.wood; } };
    for (const k in b0) fn[k] = b0[k]; fn._gl = true; C.breakDestructible = fn;
  };
  const SWAP = { torch: noop, brazier: noop, candles: noop, chandelier: noop, chain: noop, banner: noop, web: noop, vines: noop, bones: noop, skull: noop, rug: noop, rubble: noop, barrel: glBarrel, urn: glUrn };
  let busy = false;
  const within = (fn) => { if (busy) return fn(); const PR = G.Props, was = {}; for (const k in SWAP) { was[k] = PR[k]; PR[k] = SWAP[k]; } PR0.barrel = was.barrel; PR0.urn = was.urn; busy = true; try { return fn(); } finally { busy = false; for (const k in was) PR[k] = was[k]; } };
  // what climbs out of the ground (graves.js): here out of a place where squares of the floor have dropped out. The same rules
  const hookGraves = () => {
    const Gr = G.Graves; if (!Gr || !Gr.build || Gr.build._gl) return; const b0 = Gr.build;
    const fn = function (w) {
      const r = b0.apply(this, arguments); if (!w || w.biome !== 'glitch') return r;
      for (const o of Gr.list || []) {
        for (const m of o.g.children) if (m !== o.ring && m !== o.glow) m.visible = false; if (Gr.bare) Gr.bare(o);
        const hg = one(w, 0, 0, 0, 0, (B, m) => { for (let i = -3; i < 3; i++) for (let j = -3; j < 3; j++) { const d = Math.hypot(i + 0.5, j + 0.5), q = hsh(i + o.x, j + o.z, 90), a = i * 0.25, b = j * 0.25; if (d < 2.3 || (d < 3.3 && q < 0.5)) { quad(B._grp('glBlack'), [[a, 0.012, b + 0.25], [a + 0.25, 0.012, b + 0.25], [a + 0.25, 0.012, b], [a, 0.012, b]], [0, 1, 0], [[0, 0], [1, 0], [1, 1], [0, 1]], [0.15, 0.15, 0.15]); if (q > 0.72) T0.bxm(B, m, 'glCore', a + 0.05, 0.013, b + 0.05, a + 0.2, 0.03 + 0.1 * q, b + 0.2, { uv: 1.6, tint: [1, 1, 1], g: 0 }); } else if (d < 3.9) T0.bxm(B, m, q < 0.6 ? 'glGrid' : 'glCore', a + 0.01, 0.0, b + 0.01, a + 0.24, 0.05 + 0.16 * q, b + 0.24, { uv: q < 0.6 ? 4 : 1.6, tint: [1, 1, 1], g: 0 }); } });
        hg.scale.setScalar(1 / 1.3); hg.position.set(0, 0, 0.15); o.g.add(hg); o.glow.visible = false; o.ring.position.z = 0.15; o.say = '🕳️ 床の穴で何かがうごめいている… 範囲にとどまると敵が湧く';
      }
      return r;
    };
    for (const k in b0) fn[k] = b0[k]; fn._gl = true; Gr.build = fn;
  };
  // the shrine set up in some areas (shrine.js) keeps off the way to the gates and, where there is room for that, out of the lines from the
  // way in to them
  const hookShrine = () => {
    const SH = G.Shrine; if (!SH || !SH.findSpot || SH.findSpot._gl) return; const f0 = SH.findSpot;
    const fn = function (w) {
      const P = w && w.glPlan; if (!P) return f0.apply(this, arguments); const was = w.iceTiles, m = P.mats.map((q) => ({ x0: q.x0 - 0.6, x1: q.x1 + 0.6, z0: q.z0 - 0.6, z1: q.z1 + 0.6 })), L = []; for (const g of P.gxs) for (let t = 0; t < 1; t += 0.03) { const x = lerp(w.W / 2, g, t), z = lerp(w.D - 5, 1, t); L.push({ x0: x - 1, x1: x + 1, z0: z - 1.5, z1: z + 1.5 }); }
      try { w.iceTiles = m.concat(L); const r = f0.apply(this, arguments); if (r) return r; w.iceTiles = m; return f0.apply(this, arguments); } finally { if (was === undefined) delete w.iceTiles; else w.iceTiles = was; }
    };
    fn._gl = true; SH.findSpot = fn;
  };
  F.gen.glitch = (...a) => within(() => genGlitch(...a));

  // ================================================================ the other places of a run through this field
  const flatGround = (w, W, D, mt, k) => { const K = kit(w); K.hour = hoursIn(W, D, (W + D) % 6); K.cut = true; return floors(w, [{ x0: 0, z0: 0, x1: W, z1: D, y: 0, k: k || 'stone', quiet: !!K.calm }], { mats: mt, walled: true }); };
  // ---- the merchant's place and the rooms (LG.shop, LG.room: what stands in them is theirs)
  function roomShell(w0, rng, RW0, RD, o) {
    const gxs = LG.gateXs(RW0, o.gates || 1), K = kit(w0); mats(w0); w0._dressed = true;
    bounds(w0, rng, RW0, RD, gxs, { gates: o.gates, side: true }); flatGround(w0, RW0, RD, [], ['lawn', 'road', 'bigtile', 'slurr'][(RW0 + RD) % 4]);
    blocks(w0, 1.6, RD * 0.36, 0, 0.3); benches(w0, RW0 - 1.3, RD * 0.66, 0, 'z', 0.5); low(w0, 1.3, RD * 0.80, 0, 'z', 2.5, 0.3); block(w0, RW0 - 1.0, 0, RD * 0.24, 0.6, 1.2, 0.6, 0.62);
    for (const [x, z] of [[1.3, RD * 0.58], [RW0 - 1.3, RD * 0.44]]) lamp(w0, x, z, 0, { h: 3.4 });
    for (const [x, y, z, s] of [[0.3, 6.6, 0.46, 0.3], [0.68, 7.1, 0.38, 0.38], [0.5, 6.4, 0.72, 0.3]]) cube(w0, RW0 * x, y, RD * z, s, { k: 0.9, r: 7, halo: 0 });
    beyond(w0, RW0, RD, { sea: false }); K.flush();
    for (const [x, z] of [[0.28, 0.4], [0.72, 0.4], [0.5, 0.7]]) w0.addLight(RW0 * x, 5.2, RD * z, { flame: 0, emit: false, steady: true, intensity: 5, range: 15, color: '#eef2d8', prio: 1.2 });
  }

  // ---- the way to the guardian: a lane 11 m wide between the walls, a bay for the merchant half way; at its end a wall across it, a door slides
  // aside. The guardian's place: 76 m square, flat, open to the sky, eight slipped pillars about its middle, nothing within 22 m of that
  const GATE = 3.2, RHW = 5.5;
  F.SHELL.glitch = Object.assign({}, F.SHELL.hall, {
    outdoor: true, wallH: HB, shafts: false, perim: () => ({}),
    ring(w0, rng, RW0, AD) { const g = w0.exits.map((e) => e.x); hoard(w0, 'N', RW0, w0.D, 0, RW0, { doors: g }); for (const v of g) bay(w0, v, 0, 1, HB, 2.5); for (const s of ['W', 'E']) hoard(w0, s, RW0, w0.D, 0, AD, { sd: s === 'W' ? 3 : 5 }); },
    road(w0, rng, RW0, AD, RD) {
      const cx = RW0 / 2, gz0 = AD, gz1 = AD + 3, nz = gz1 + Math.round((RD - gz1) * 0.5), K = kit(w0), xw = cx - RHW, xe = cx + RHW, xb = xw - 6, hd = (s, a, b, o) => hoard(w0, s, RW0, w0.D, a, b, Object.assign({ flat: true }, o));
      hd('E', gz1, RD, { at: xe, back: RW0, sd: 1 }); hd('W', gz1, nz - 5, { at: xw, back: 0, sd: 2 }); hd('W', nz + 5, RD, { at: xw, back: 0, sd: 4 }); hd('W', nz - 5, nz + 5, { at: xb, back: 0 });
      hd('N', xb - 0.2, xw, { at: nz - 5, back: nz - 8 }); hd('S', xb - 0.2, xw, { at: nz + 5, back: nz + 8 });
      bay(w0, cx, RD, -1, HB, 4.6); for (const s of [-1, 1]) hd('S', s < 0 ? xw - 1 : cx + BAY_W, s < 0 ? cx - BAY_W : xe + 1, { at: RD, back: RD + 3 }); for (const [a, b] of [[0, xw], [xe, RW0]]) { stop(w0, a, 0, RD - 0.01, b, HB, RD + 3); w0.skyCap(a, HB, RD - 0.01, b, RD + 3); } const ov = stop(w0, cx - 4.6, w0.arrCove ? 8.4 : 6, RD, cx + 4.6, HB, RD + 3); ov.navIgnore = true;
      K.emit(xw - 1.5, 4.2, nz, [0.9, 1, 0.86], 1.3, 8); w0.addLight(xw - 1.6, 4.0, nz, { flame: 0, emit: false, steady: true, intensity: 11, range: 12, color: '#e6f4d8', prio: 1.2 });
      const dh = 4.2; for (const [a, b] of [[0, cx - GATE], [cx + GATE, RW0]]) stop(w0, a, 0, gz0, b, HB, gz1); stop(w0, cx - GATE, dh, gz0, cx + GATE, HB, gz1).navIgnore = true; w0.skyCap(0, HB, gz0, RW0, gz1);
      hd('S', 0, cx - BAY_W, { at: gz0, back: gz1 }); hd('S', cx + BAY_W, RW0, { at: gz0, back: gz1 });
      for (const z of [gz0 - 1.8, gz1 + 1.8]) for (const s of [-1, 1]) K.emit(cx + s * 3.6, 3, z, [0.85, 1, 0.9], 1.0, 4.5);
      K.draw(() => {
        for (const [z, n] of [[gz0, -1], [gz1, 1]]) { const q = n > 0 ? RHW : BAY_W, f = (k, a, b, y0, y1) => upright(K, ST[k][0], 'x', z, n, a, b, y0, y1, [1, 1, 1], ST[k][1], { g0: y0 ? 0 : 0.35, gy: 0 }), Zb = (a, b) => [Math.min(z + n * a, z + n * b), Math.max(z + n * a, z + n * b)], zb = Zb(0, 0.24), zg = Zb(0.24, 0.26); f('stone', cx - q, cx - GATE, 0, 8); f('stone', cx + GATE, cx + q, 0, 8); f('stone', cx - GATE, cx + GATE, dh, 8); f('grid', cx - q, cx - 1, 8, HB); f('brick', cx - 1, cx + q, 8, HB);
          for (const s of [-1, 1]) { const a = Math.min(cx + s * GATE, cx + s * (GATE + 0.6)), b = Math.max(cx + s * GATE, cx + s * (GATE + 0.6)); K.box('glStone', a, 0, zb[0], b, dh, zb[1], { c: [1.06, 1.04, 0.98], uv: 4 }); K.box('glGlow', a + 0.22, 0.5, zg[0], b - 0.22, 3.8, zg[1], { c: [1.6, 2.35, 1.95], raw: true, g: 0 }); } K.box('glStone', cx - GATE - 1, dh, zb[0], cx + 0.6, dh + 0.7, zb[1], { c: [1.06, 1.04, 0.98], uv: 4, g: 0 }); K.box('glGrid', cx + 0.6, dh, zb[0], cx + GATE + 1, dh + 0.7, zb[1], { c: [1, 1, 1], uv: 4, g: 0 }); }
        for (const s of [-1, 1]) K.face('glGrid', [cx + s * GATE, 0, s > 0 ? gz0 : gz1], [0, 0, s > 0 ? 3 : -3], [0, dh, 0], [-s, 0, 0], [0, 0, 0.75, 1.05], [0.95, 0.95, 0.95]); K.face('glCore', [cx - GATE, dh, gz0], [2 * GATE, 0, 0], [0, 0, 3], [0, -1, 0], [0, 0, 4, 1.9], [0.8, 0.8, 0.8]);
        K.box('glCore', 0, HB - 0.03, gz0, RW0, HB, gz1, { c: [1, 1, 1], uv: 1.6, g: 0, sk: 'b', st: 6 });
      });
      const col = w0.addCollider(cx - GATE, 0, gz0 + 1.2, cx + GATE, dh, gz1 - 0.6, { surf: 'metal' }); col.vis = true; col.noFire = true;
      const dr = { x: cx, gate: GATE, dh, z: (gz0 + gz1) / 2 + 0.3, col, k: 0, mesh: null, state: 'closed' }; col.follow = () => dr.mesh; w0.slideDoor = dr; w0.bossGate = { x: cx, z0: gz0, z1: gz1, w: GATE * 2, pc: null, slide: dr };
      w0.deferred.push((grp) => { const g = new THREE.Group(), B = new G.Batch(), L = K.light(cx, 2, gz1 + 1), bx = (mk, ...q) => { const c = q.pop(); T0.bxm(B, I4, mk, ...q, { uv: mk === 'glGrid' ? 4 : 2, tint: tin(c, L), g: 0 }); }, c = [0.36, 0.56, 0.52], c2 = mul(c, 0.72); bx('glPaint', -GATE, 0, -0.38, GATE, dh, 0.38, c); for (const s of [-1, 1]) { const q = (a) => [Math.min(s * 0.38, s * a), Math.max(s * 0.38, s * a)], p = q(0.44), r = q(0.47); for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) { const x0 = -GATE + 0.25 + i * 1.5, y0 = 0.3 + j * 1.95, bad = i === 2 && j === (s > 0 ? 1 : 0); bx(bad ? 'glGrid' : 'glPaint', x0, y0, p[0], x0 + 1.35, y0 + 1.7, p[1], bad ? [1, 1, 1] : c2); } for (const y of [0, dh - 0.16]) bx('glPaint', -GATE, y, r[0], GATE, y + 0.16, r[1], TEAL); } for (const m of B.build(w0.mats, g, true, null)) m.receiveShadow = true; g.position.set(cx, 0, dr.z); grp.add(g); dr.mesh = g; });
      // along the way: lamps by turns, blocks and low walls by the sides, the middle always open
      const nearB = (z) => Math.abs(z - nz) < 7; let i = 0; for (let z = RD - 11; z > gz1 + 5; z -= 5.4, i++) { const s = i % 2 ? 1 : -1, k = hsh(z, i, 132), x = cx + s * (RHW - 0.75); if (nearB(z) && s < 0) continue; if (i % 2 === 0) lamp(w0, x, z, 0, { h: 3.6 }); else if (k < 0.5) block(w0, x, 0, z, 0.6, 1.2, 0.6, k * 1.9); else low(w0, cx + s * (RHW - 0.5), z, 0, 'z', 2.5, k); }
      const bx = xb + 1.25; return { nz, side: -1, stands: [-3.2, -1.2, 0.8].map((dz) => [bx, nz + dz]), heal: [bx, nz + 3.6] };
    },
    dress(w0, rng, RW0, AD) {
      const K = kit(w0), cx = RW0 / 2, D = w0.D; for (let z = AD + 9, i = 0; z < D - 8; z += 9, i++) cube(w0, cx + (i % 2 ? 2.2 : -2), 6.8 + hsh(z, 1, 130), z, 0.3, { k: 0.9, r: 6, halo: 0 });
      for (const [x, y, z, s] of [[-24, 15, 20, 0.7], [25, 17, 24, 0.9], [-22, 18, 52, 0.9], [23, 15, 54, 0.7]]) cube(w0, cx + x, y, z, s, { k: 0.4, r: 9, halo: 0 });
      beyond(w0, RW0, D, { sea: false, calm: true }); K.flush();
      for (const [x, z] of [[cx - 12, 22], [cx + 12, 22], [cx - 12, 50], [cx + 12, 50], [cx, 36]]) w0.addLight(x, 7, z, { flame: 0, emit: false, steady: true, intensity: 7, range: 24, color: '#eaf0d4', prio: 1.1 });
    },
    text: { sub: '— 世界の端へ —', icon: '🧊', obj: '作りかけの道を進め' },
  });
  // from the middle of the place (38, 36): [dx, dz, half breadth, height]; nothing within 22 m of the middle
  GL.PILLARS = [[-22, -13, 0.75, 7.2], [22, -13, 0.75, 8.4], [-22, 13, 0.75, 8.0], [22, 13, 0.75, 6.6], [-9, -25, 0.75, 9.2], [9, -25, 0.75, 7.6], [-9, 25, 0.75, 6.8], [9, 25, 0.75, 8.8]];
  // the low cover along the sides: [kind, dx, dz, axis]
  GL.COVER = [['low', -31, 0, 'z'], ['low', 31, 2, 'z'], ['benches', -30, -24, 'z'], ['blocks', 30, -23, 'z'], ['low', -22, 29, 'x'], ['steps', 30, 21, 'z'], ['blocks', -31, 19, 'x'], ['low', 21, 30, 'x'], ['low', -20, -30, 'x'], ['blocks', 21, -30, 'x']];
  H.ARENA.glitch = function (w0, rng, RW0, AD, cx) {
    const cz = AD / 2 - 2, put = { low: (x, z, ax) => low(w0, x, z, 0, ax, 4.5, hsh(x, z, 5)), benches: (x, z, ax) => benches(w0, x, z, 0, ax, 0.5), blocks: (x, z) => blocks(w0, x, z, 0, 0.2), steps: (x, z, ax) => steps(w0, x, z, 0, ax, 0.7) };
    for (const [dx, dz, r, h] of GL.PILLARS) { const x = cx + dx, z = cz + dz; pillar(w0, x, z, 0, h, r, hsh(x, z, 6)); w0.bossPillars.push(V(x, 0, z)); }
    for (const [k, dx, dz, ax] of GL.COVER) put[k](cx + dx, cz + dz, ax);
    for (const [x, z] of [[1.6, 10], [RW0 - 1.6, 10], [1.6, 48], [RW0 - 1.6, 48], [cx - 13, AD - 1.6], [cx + 13, AD - 1.6]]) lamp(w0, x, z, 0, { h: 4.4, I: 10, R: 18 });
  };
  // (LG.boss in this field: the shared floor, walls, gates and dressing put aside for the time it is built)
  function bossHall(f0, self, args) {
    const fl = H.floors, pe = H.perimeter, ad = H.arenaDressing, st = LG.bossStyle;
    H.floors = (w0, W0) => { mats(w0); w0._dressed = true; w0._fmask.fill(1); const cx = W0 / 2; kit(w0).calm = 79.5; flatGround(w0, W0, w0.D, [{ x0: cx - 1.5, z0: 72, x1: cx + 1.5, z1: w0.D - 6, y: 0 }], 'dstone'); };
    const own1 = function (w0, rng, W0, D0, o) { H.perimeter = pe; try { gates(w0, rng, W0, D0, HB, { gates: o.gates, noExits: o.noExits }); } finally { H.perimeter = own1; } };
    H.perimeter = own1; H.arenaDressing = noop; LG.bossStyle = function () { return Object.assign({}, st.apply(this, arguments), { arena: 'glitch' }); };
    try { return f0.apply(self, args); } finally { H.floors = fl; H.perimeter = pe; H.arenaDressing = ad; LG.bossStyle = st; }
  }

  // ---------------------------------------------------------------- into the shared code (put in once, when the first place of this field is made:
  // what is wrapped is loaded after this file)
  let hooked = false;
  function hooks() {
    if (hooked) return; hooked = true; hookGraves(); hookBreak(); hookShrine();
    const A = G.Arrival; if (A && A.build) { const b0 = A.build; A.build = function (w0, ...r) { const v = b0.call(this, w0, ...r); if (w0 && w0.biome === 'glitch' && w0._gl) w0._gl.flush(); return v; }; }
  }
  for (const k of ['shop', 'room', 'boss']) { const f0 = LG[k]; if (!f0) continue; LG[k] = function (area, ...r) { if (!(G.Tex && G.Tex.biomeFor && G.Tex.biomeFor(area) === 'glitch') || r[1] === 'casino' || [].concat(r[1])[0] === 'sovereign') return f0.call(this, area, ...r);   // (the casino is a hall of its own, and so is the last king's: fieldgen.js finalArena)
    hooks(); const w0 = within(() => (k === 'boss' ? bossHall(f0, this, [area, ...r]) : f0.call(this, area, ...r))); if (w0 && w0._gl) w0._gl.flush(); return w0; }; }
  { const base = LG.shellFor; LG.shellFor = (w0) => (w0 && w0.biome === 'glitch' ? roomShell : base ? base(w0) : null); }
  // for what is built in this field elsewhere (the duel's cover, js/coop/cover.js; the guardian's), the same way and in the same light
  GL.T = { kit, stop, mats, wall, hang, low, pillar, block, blocks, steps, door, benches, lamp, tree, cube, floors, upright, along, flat, patches, cw, hsh, floorAt, firm, ST, TEAL, RED, LIT };
})();
