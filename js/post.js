'use strict';
// The frame, on medium and high quality: the world is drawn to an HDR target and the held weapon to a second one; then contact shadow
// (ambient occlusion from the world's depth), glow (bloom), tone mapping, a light colour grade, vignette and grain are laid over them.
// On low quality none of this runs and the frame is drawn straight to the screen as before.
(function () {
  const VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';
  const DEPTH = `uniform sampler2D tDepth; uniform mat4 projInv;
vec3 vpos(vec2 uv){ float d = texture2D(tDepth, uv).x; vec4 v = projInv * vec4(uv * 2. - 1., d * 2. - 1., 1.); return v.xyz / v.w; }
`;
  const AO_FS = `precision highp float; varying vec2 vUv; uniform mat4 proj; uniform vec2 res; uniform float radius; uniform float strength;
${DEPTH}
float ign(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
void main(){
  float d0 = texture2D(tDepth, vUv).x; if (d0 >= .99999) { gl_FragColor = vec4(1., 1000., .5, 1.); return; }
  vec3 p = vpos(vUv); vec2 t = 1. / res;
  vec3 pr = vpos(vUv + vec2(t.x, 0.)), pl = vpos(vUv - vec2(t.x, 0.)), pu = vpos(vUv + vec2(0., t.y)), pd = vpos(vUv - vec2(0., t.y));
  vec3 dx = abs(pr.z - p.z) < abs(p.z - pl.z) ? pr - p : p - pl, dy = abs(pu.z - p.z) < abs(p.z - pd.z) ? pu - p : p - pd;
  vec3 n = normalize(cross(dx, dy));
  float rs = min(radius * proj[1][1] * .5 / -p.z, .12);
  float a0 = ign(gl_FragCoord.xy) * 6.2831853, acc = 0.;
  const int N = 12;
  for (int i = 0; i < N; i++) {
    float fi = float(i) + .5, r = sqrt(fi / float(N)), a = a0 + fi * 2.399963;
    vec2 o = vec2(cos(a), sin(a)) * r * rs; o.x *= res.y / res.x;
    vec3 v = vpos(vUv + o) - p; float vv = dot(v, v), vn = dot(v, n);
    float fall = max(0., 1. - vv / (radius * radius));
    acc += max(0., vn * inversesqrt(vv + 1e-6) - .14) * fall * fall;
  }
  float ao = clamp(1. - acc / float(N) * 2.4 * strength, 0., 1.);
  ao = mix(ao, 1., smoothstep(40., 90., -p.z));   // (none far off: it would only shimmer there)
  // the bend of the surface: its neighbours two steps off, measured along its own normal. They lie below it on an edge that stands out,
  // above it in a crease. (a step to another surface altogether is no bend: left out)
  float wpx = -p.z * 2. / (proj[1][1] * res.y), lim = wpx * 5., cv = 0.;
  for (int i = 0; i < 4; i++) {
    vec2 o = (i == 0 ? vec2(t.x, 0.) : i == 1 ? vec2(-t.x, 0.) : i == 2 ? vec2(0., t.y) : vec2(0., -t.y)) * 2.;
    vec3 q = vpos(vUv + o) - p; float hgt = dot(q, n);
    cv += abs(q.z) > wpx * 9. ? 0. : clamp(hgt, -lim, lim);
  }
  cv = clamp(-cv / (wpx * 9.), -1., 1.) * (1. - smoothstep(18., 42., -p.z));
  gl_FragColor = vec4(ao, -p.z, cv * .5 + .5, 1.);
}`;
  // blur along one axis, not across a step in depth
  const BLUR_FS = `precision highp float; varying vec2 vUv; uniform sampler2D tAO; uniform vec2 dir;
void main(){
  vec3 c = texture2D(tAO, vUv).xyz; float sum = c.x * .2, w = .2;
  for (int i = 1; i <= 4; i++) {
    float k = (i == 1 ? .17 : i == 2 ? .12 : i == 3 ? .07 : .04);
    for (int s = -1; s <= 1; s += 2) { vec2 q = texture2D(tAO, vUv + dir * float(i * s)).xy; float ww = k * max(0., 1. - abs(q.y - c.y) / (.04 + c.y * .04)); sum += q.x * ww; w += ww; }
  }
  gl_FragColor = vec4(sum / w, c.y, c.z, 1.);
}`;
  // the world with the held weapon over it (the weapon's target is cleared to nothing, so its alpha is its cover)
  const MIX = `uniform sampler2D tScene; uniform sampler2D tGun; uniform float gunOn;
vec3 both(vec2 uv){ vec3 c = texture2D(tScene, uv).rgb; if (gunOn > .5) { vec4 g = texture2D(tGun, uv); c = c * (1. - clamp(g.a, 0., 1.)) + g.rgb; } return c; }
`;
  const PRE_FS = `precision highp float; varying vec2 vUv; uniform vec2 texel; uniform float thresh; uniform float knee;
${MIX}
vec3 pre(vec2 uv){ vec3 c = min(both(uv), vec3(30.)); float l = max(c.r, max(c.g, c.b)); float s = clamp(l - thresh + knee, 0., 2. * knee); s = s * s / (4. * knee + 1e-5); return c * max(s, l - thresh) / max(l, 1e-5); }
void main(){ vec2 o = texel * .5; gl_FragColor = vec4((pre(vUv + vec2(-o.x, -o.y)) + pre(vUv + vec2(o.x, -o.y)) + pre(vUv + vec2(-o.x, o.y)) + pre(vUv + vec2(o.x, o.y))) * .25, 1.); }`;
  const DOWN_FS = `precision highp float; varying vec2 vUv; uniform sampler2D tSrc; uniform vec2 texel;
void main(){
  vec3 a = texture2D(tSrc, vUv).rgb * 4.;
  a += texture2D(tSrc, vUv + texel * vec2(-1., -1.)).rgb + texture2D(tSrc, vUv + texel * vec2(1., -1.)).rgb + texture2D(tSrc, vUv + texel * vec2(-1., 1.)).rgb + texture2D(tSrc, vUv + texel * vec2(1., 1.)).rgb;
  a += (texture2D(tSrc, vUv + texel * vec2(-2., 0.)).rgb + texture2D(tSrc, vUv + texel * vec2(2., 0.)).rgb + texture2D(tSrc, vUv + texel * vec2(0., -2.)).rgb + texture2D(tSrc, vUv + texel * vec2(0., 2.)).rgb) * .5;
  gl_FragColor = vec4(a / 10., 1.);
}`;
  const UP_FS = `precision highp float; varying vec2 vUv; uniform sampler2D tSrc; uniform sampler2D tAdd; uniform vec2 texel; uniform float mixk;
void main(){
  vec3 a = texture2D(tSrc, vUv).rgb * 4.;
  a += (texture2D(tSrc, vUv + texel * vec2(-1., 0.)).rgb + texture2D(tSrc, vUv + texel * vec2(1., 0.)).rgb + texture2D(tSrc, vUv + texel * vec2(0., -1.)).rgb + texture2D(tSrc, vUv + texel * vec2(0., 1.)).rgb) * 2.;
  a += texture2D(tSrc, vUv + texel * vec2(-1., -1.)).rgb + texture2D(tSrc, vUv + texel * vec2(1., -1.)).rgb + texture2D(tSrc, vUv + texel * vec2(-1., 1.)).rgb + texture2D(tSrc, vUv + texel * vec2(1., 1.)).rgb;
  gl_FragColor = vec4(mix(texture2D(tAdd, vUv).rgb, a / 16., mixk), 1.);
}`;
  // a square from the middle of the world's picture, for the lens of a scope
  const PIP_FS = `precision highp float; varying vec2 vUv; uniform sampler2D tScene; uniform vec2 part;
void main(){ gl_FragColor = vec4(texture2D(tScene, .5 + (vUv - .5) * part).rgb, 1.); }`;
  const FIN_FS = `precision highp float; varying vec2 vUv; uniform sampler2D tAO; uniform sampler2D tBloom;
uniform float time; uniform float aoAmt; uniform float bloomAmt; uniform float exposure; uniform vec2 res; uniform float grade;
// (how much of the colour is left: 1 all of it; less, the picture greys - Post.set.sat, written by whoever needs it. Part of the grade's own
// step, no step of its own)
uniform float sat; uniform float cool;
uniform sampler2D tDepth; uniform mat4 reproj; uniform float mblur;
uniform float cavAmt; uniform vec4 aL[12]; uniform vec4 aC[12]; uniform float airK; uniform mat4 projInv;
// a scope's lens on the screen (weapons.js render: Post.lens): its middle (uv), its radius (in screen heights), on; and from a point of it
// (-1..1 across the glass) to the place in the world's picture it shows: src = .5 + p * uLensK
uniform vec4 uLens; uniform vec2 uLensK;
// the last foe of an area falls (lastblow.js): where on the screen (uv), how long since (s, < 0: not now), how strong
uniform vec4 uBlow;
${MIX}
vec3 RRT(vec3 v){ vec3 a = v * (v + .0245786) - .000090537; vec3 b = v * (.983729 * v + .4329510) + .238081; return a / b; }
vec3 aces(vec3 c){
  const mat3 I = mat3(vec3(.59719, .07600, .02840), vec3(.35458, .90834, .13383), vec3(.04823, .01566, .83777));
  const mat3 O = mat3(vec3(1.60475, -.10208, -.00327), vec3(-.53108, 1.10813, -.07276), vec3(-.07367, -.00605, 1.07602));
  c *= 1. / .6; c = I * c; c = RRT(c); c = O * c; return clamp(c, 0., 1.);
}
float hash(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
// ---- under the water (water.js sets Post.water each frame). uWat: mode (1: the eyes at the surface - a line across the screen, the
// water below it; 2: under), the eyes' height over the surface (m, < 0 under), detail (1 medium, 2 high), sway. uWatT: time, drops
// left on the eyes after coming up (0..1), the time since going in or coming out, the burst of bubbles of going in (0..1). uWatD: the
// water's thickness (as the scene's fog: exp2), the surface's height, how much light comes down through it, a lid of ice over it (1:
// the frozen lake). uWatO: under a lid, the hole the light comes through (x0, z0, x1, z1 on the surface; an empty box: none near)
uniform vec4 uWat; uniform vec4 uWatT; uniform vec4 uWatD; uniform vec3 uWatC; uniform vec3 uWatL; uniform vec3 uWatA; uniform vec3 uWatS; uniform vec4 uWatO;
uniform mat4 uCamW; uniform vec3 uCamP; uniform mat4 uVP; uniform sampler2D tCaus;
float wFog(float z){ float f = uWatD.x * z; return 1. - exp(-f * f); }
// is the surface over this point open to the air (1), or under the ice (0)? Without a lid, open everywhere
float wOpen(vec2 p){ if (uWatD.w < .5) return 1.; vec2 q = min(p - uWatO.xy, uWatO.zw - p); return smoothstep(-.04, .12, min(q.x, q.y)); }
// the web of light thrown on what lies under rippling water: the bright edges of a cellular pattern, bent by a slow noise, two of them
// drifting across each other (tCaus: r the edges, g and b smooth noise; baked once, post.js bakeCaus)
float wCaus(vec2 p, float t){
  vec2 w = (texture2D(tCaus, p * .09 + vec2(t * .011, t * .007)).gb - .5) * .45;
  float a = texture2D(tCaus, p * .31 + w + vec2(t * .019, -t * .011)).r, b = texture2D(tCaus, p * .23 - w + vec2(-t * .015, t * .017) + .5).r;
  return a * .62 + b * .38;
}
float wHash(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
// where on the screen the picture is bent: the slow sway of seeing through moving water (under it), the drops running down the eyes
// after coming up, the bubbles of going in
vec2 wBend(vec2 uv){
  vec2 o = vec2(0.);
  if (uWat.x > 1.5) o += vec2(sin(uv.y * 9. + uWatT.x * 1.3) + sin(uv.y * 23. - uWatT.x * 2.1) * .4, cos(uv.x * 7. + uWatT.x * 1.1) + cos(uv.x * 19. + uWatT.x * 1.7) * .4) * .0011 * uWat.w;
  if (uWatT.y > .001) {
    // drops on the eyes: small round lenses (each turns over what is behind it), a few running down and leaving a trail, fewer as
    // they go; one to a cell, its own size, place and pace
    vec2 asp = vec2(res.x / res.y, 1.);
    for (int k = 0; k < 2; k++) {
      float sc = k == 0 ? 11. : 19.;
      vec2 cq = uv * asp * sc, ci = floor(cq);
      float h = wHash(ci + float(k) * 17.), h2 = wHash(ci + 5.3 + float(k) * 3.), h3 = wHash(ci + 9.1);
      float run = step(.7, h2) * uWatT.z * (.15 + .5 * h3);   // (some slide down)
      vec2 c0 = vec2(.25 + .5 * h, .3 + .5 * h3 + run * sc * .35);
      vec2 f = cq - ci - vec2(c0.x, fract(c0.y)) ; f.y = f.y * (1. - .35 * step(.7, h2));
      float r = (.12 + .16 * h2) * step(1. - uWatT.y * (k == 0 ? .5 : .65), h), d = length(f);
      float lens = smoothstep(r, r * .8, d);
      o += -f / sc / asp * 1.4 * lens;
      // (the trail a running drop leaves above it)
      float tr = step(.7, h2) * smoothstep(.06, .0, abs(cq.x - ci.x - c0.x)) * step(0., f.y) * step(f.y, run * sc * .35) * .5;
      o += vec2(.0015, 0.) * tr;
    }
  }
  if (uWatT.w > .001) {
    vec2 bq = vec2(uv.x * res.x / res.y * 9., uv.y * 9. - uWatT.z * 7.), ci = floor(bq), f = fract(bq) - .5;
    float h = wHash(ci), rr = .12 + .22 * wHash(ci + 3.1), d = length(f - (vec2(wHash(ci + 7.7), h) - .5) * .4);
    o += (f / max(d, .01)) * smoothstep(rr, rr * .5, d) * step(.55, h) * uWatT.w * .006;
  }
  return uv + o;
}
// what is seen, under the water: its haze (only where the scene's own fog is not already the water's), the surface from below, the light
float wUnder = 0.;
vec3 wView(vec2 uv, vec3 c){
  float t = uWatT.x, sy = uWatD.y, e = uWat.y, md = uWat.x;
  float dz = texture2D(tDepth, uv).x, sky = step(.99999, dz);
  vec4 v4 = projInv * vec4(uv * 2. - 1., min(dz, .99999) * 2. - 1., 1.); vec3 vp = v4.xyz / v4.w;
  vec3 rd = normalize(mat3(uCamW) * vp);
  float vz = mix(-vp.z, 400., sky), dist = mix(length(vp), 400., sky);
  vec3 wp = uCamP + rd * dist;
  vec3 N = cross(dFdx(wp), dFdy(wp)); N = N / max(length(N), 1e-6); N *= -sign(dot(N, rd) + 1e-6);   // (the face's own side toward the eye)
  // where the sight begins: in the water or in the air. With the eyes at the surface it is a line across the screen, swaying a little
  // (the water on the eyes rises and falls along the line: slow swells across it, a few small bumps, never still)
  float s = -1.;
  if (md < 1.5) {
    float ph = atan(rd.x, rd.z);
    s = e + rd.y * .15 - (sin(ph * 5. + t * 1.4) * .0035 + sin(ph * 11. - t * 2.3) * .0015 + (texture2D(tCaus, vec2(ph * .6, t * .05)).g - .5) * .012 + sin(t * .9) * .002);
  }
  float fw = max(fwidth(s), 1e-5), under = md > 1.5 ? 1. : 1. - smoothstep(-fw * 1.5, fw * 1.5, s);
  wUnder = under;
  float fz = wFog(vz);
  // under the water: farther things lose their edges and their colour
  vec3 cu = c;
  if (uWat.z > 1.5) {
    vec2 px = (1. + fz * 2.5) / res;
    vec3 bl = (texture2D(tScene, uv + vec2(px.x, 0.)).rgb + texture2D(tScene, uv - vec2(px.x, 0.)).rgb + texture2D(tScene, uv + vec2(0., px.y)).rgb + texture2D(tScene, uv - vec2(0., px.y)).rgb) * .25;
    cu = mix(cu, bl, fz * .5);
  }
  float tS = rd.y > .002 ? max(0., -e) / rd.y : 1e5;
  if (tS < dist) {
    // the surface from below: overhead, a round window of the light and the air beyond (bent, squeezed; wider light at its rim), and
    // outside it the water's own dark mirror. Its ripples shake the window's edge
    vec2 hp = uCamP.xz + rd.xz * tS;
    vec2 g = (texture2D(tCaus, hp * .21 + vec2(t * .03, t * .02)).gb - .5) * .7 + (texture2D(tCaus, hp * .53 - vec2(t * .05, -t * .04)).gb - .5) * .35;
    float ct = clamp(rd.y + (rd.x * g.x + rd.z * g.y) * .07, 0., 1.);
    float win = smoothstep(.64, .68, ct), rim = exp(-pow((ct - .662) / .015, 2.));
    vec3 bent = texture2D(tScene, uv + g * .02).rgb;
    float rip = texture2D(tCaus, hp * .9 + g * .5 + vec2(t * .03, -t * .02)).b;   // (soft swells of brightness, not the web: that is on what is lit)
    vec3 winC = bent * (md > 1.5 ? .35 : .8) + mix(uWatL, uWatA * 3., .35) * (.6 + 1.6 * ct * ct) * (.75 + .5 * rip);
    vec3 tir = uWatC * (.42 + .28 * wCaus(hp * 1.3, t)) + uWatL * .05;
    // (under the ice: no window and no mirror, the underside of the ice the whole way, a dull even light through it, a little uneven)
    float op = wOpen(hp);
    vec3 lidC = uWatC * (.95 + .3 * rip) + uWatL * .035 * (.7 + .6 * texture2D(tCaus, hp * .17).g);
    cu = mix(mix(lidC, mix(tir, winC, win) + uWatL * rim * .35, op), uWatC, wFog(tS));
  } else {
    if (md < 1.5) cu = mix(cu, uWatC, fz);   // (at the surface the scene's fog is the air's: the water's laid on here)
    cu = mix(cu, uWatC, sky);
    // the web of light on what lies under the water, brighter the nearer the surface and the more it faces up
    float hb = sy - wp.y;
    float k = uWatD.z * step(0., hb) * exp(-max(hb, 0.) * .45) * (1. - fz) * clamp(N.y * .75 + .3, 0., 1.) * (1. - sky) * wOpen(wp.xz);
    cu *= 1. + (wCaus(wp.xz + uWatS.xz * max(hb, 0.) * .35, t) * 2. - .55) * k * 1.6;
    // (the light on it came down through the water too: the deeper it lies, the less red is left in it)
    cu *= exp(-vec3(.32, .07, .11) * clamp(hb, 0., 3.) * (1. - sky));
    // (the haze is paler toward the light overhead, darker below)
    cu += uWatL * .25 * fz * smoothstep(-.3, .8, rd.y);
  }
  // shafts of light slanting down from the surface, moving with its swell (sampled along the line of sight, high quality)
  if (uWat.z > 1.5) {
    float T = min(dist, 8.), sh = 0., j = .5;   // (no jitter: the pattern is smooth, a scatter of samples only made grain of it)
    for (int i = 0; i < 6; i++) {
      float ti = (float(i) + j) / 6. * T; vec3 sp = uCamP + rd * ti; float h = sy - sp.y;
      vec2 sq = (sp.xz - uWatS.xz / max(-uWatS.y, .3) * max(h, 0.)) * .15 + vec2(t * .006, t * .004);   // (up along the light to the surface: the swell there makes the shaft)
      sh += smoothstep(.45, .78, texture2D(tCaus, sq).b) * exp(-max(h, 0.) * .3) * exp(-ti * .25) * step(0., h) * wOpen(sp.xz - uWatS.xz / max(-uWatS.y, .3) * max(h, 0.));
    }
    cu += uWatL * sh / 6. * T * 1.1 * uWatD.z * (.5 + .5 * smoothstep(-.4, .6, rd.y));
  }
  // red goes first, then green: the far end of what is seen is blue-green
  cu *= exp(-vec3(.13, .025, .05) * min(vz, 8.) * (1. - sky));
  cu = mix(vec3(dot(cu, vec3(.2126, .7152, .0722))), cu, 1. - fz * .4);
  // above the line (the eyes at the surface): looking down past it, the water's face stretching away - a dark mirror at a glance
  vec3 ca = c;
  if (md < 1.5 && rd.y < -.001) {
    float tA = max(e, 0.) / -rd.y;
    if (tA < dist) {
      float fr = .55 + .45 * pow(1. - min(1., -rd.y * 4.), 3.);
      vec2 hp = uCamP.xz + rd.xz * tA, g = (texture2D(tCaus, hp * .35 + vec2(t * .05, t * .03)).gb - .5) * .06;
      vec4 rp = uVP * vec4(uCamP + normalize(vec3(rd.x + g.x, -rd.y, rd.z + g.y)) * 25., 1.);   // (what stands over the water, seen in it)
      vec2 ru = rp.xy / rp.w * .5 + .5;
      vec3 refl = texture2D(tScene, clamp(ru, vec2(.001), vec2(.999))).rgb * .55 + uWatA * .6;
      refl = mix(uWatA * 1.2, refl, step(.0, rp.w) * step(abs(ru.x - .5), .5) * step(abs(ru.y - .5), .5));
      ca = mix(mix(c, uWatC, wFog(dist - tA)), refl, fr);
    }
  }
  vec3 o = mix(ca, cu, under);
  // the line itself: the water's edge clinging to the eyes - a band that bends what is behind it, darker in its body, a thin light
  // along its top
  if (md < 1.5) {
    float men = exp(-pow(s / (fw * 7.), 2.)), hl = exp(-pow((s - fw * 6.) / (fw * 2.), 2.));
    vec3 sm = texture2D(tScene, uv - vec2(0., clamp(s / fw, -8., 8.) * 1.5 / res.y)).rgb;
    float br = .5 + .5 * sin(atan(rd.x, rd.z) * 23. + t * 2.);   // (its light broken along it)
    o = mix(o, sm * .55 + uWatC * .35, men * .8) + (uWatL * .5 + uWatA) * hl * .45 * br;
  }
  return o;
}
// motion blur: where this point of the world was on the screen a frame ago (its depth, taken back through this frame's camera and
// forward through the last one's), and the picture smeared along that. What is held is laid on afterwards, sharp, as the eye keeps it
vec3 world(vec2 uv){
  vec3 c0 = texture2D(tScene, uv).rgb;
  if (mblur <= 0.) return c0;
  vec4 p = reproj * vec4(uv * 2. - 1., texture2D(tDepth, uv).x * 2. - 1., 1.);
  if (p.w <= 0.) return c0;
  vec2 vel = (uv - (p.xy / p.w * .5 + .5)) * mblur; float len = length(vel);
  if (len < .0007) return c0;
  vel *= min(1., .03 / len);
  float j = hash(gl_FragCoord.xy + fract(time) * 311.) - .5; vec3 s = vec3(0.);
  for (int i = 0; i < 8; i++) s += texture2D(tScene, uv + vel * ((float(i) + .5 + j) / 8. - .5)).rgb;
  return s / 8.;
}
// the air: each light near by glows in the dust and damp between it and the eye. Along the line of sight to what is seen, the light a
// lamp throws into the air is summed in closed form (falling off as the square of the distance, to nothing at the lamp's reach)
vec3 air(vec2 uv){
  if (airK <= 0.) return vec3(0.);
  vec4 v = projInv * vec4(uv * 2. - 1., texture2D(tDepth, uv).x * 2. - 1., 1.); vec3 p = v.xyz / v.w;
  float T = min(length(p), 70.); vec3 dir = normalize(p), s = vec3(0.);
  for (int i = 0; i < 12; i++) {
    float I = aL[i].w; if (I <= 0.) continue;
    vec3 lp = aL[i].xyz; float R = aC[i].w, b = dot(lp, dir), h2 = dot(lp, lp) - b * b + .05, k2 = R * R - h2;
    if (k2 <= 0.) continue;
    float k = sqrt(k2), h = sqrt(h2), u0 = max(-b, -k), u1 = min(T - b, k);
    if (u1 <= u0) continue;
    s += aC[i].rgb * (I * ((atan(u1 / h) - atan(u0 / h)) / h - (u1 - u0) / (R * R)));
  }
  return s * airK;
}
// ---- frozen solid (pstatus.js sets Post.frost each frame): the view through a shell of ice. tFrz: its pattern, baked once (r the
// relief of its faces, g frost, b bubbles, a old cracks). uFrz: x how far it has closed in (0..1), y the time since it broke away (s;
// < 0: not breaking), z time, w detail (1 medium, 2 high). uFrzW: x how clouded the presses of jump have left it. uFrzC: the cracks of
// those presses (x, y on the screen, age s, size)
uniform vec4 uFrz; uniform vec4 uFrzW; uniform vec4 uFrzC[6]; uniform sampler2D tFrz;
float fTh = 0., fFr = 0., fBu = 0., fCr = 0., fCl = 0., fTap = 0., fG = 0., fGe = 0., fGb = 0., fM = 1., fEd = 0., fFront = 0.; vec2 fSp = vec2(.5);
vec2 fzA(){ return vec2(res.x / res.y, 1.); }
vec2 fzQ(vec2 p){ return (p - .5) * fzA() * .62 + .5; }
// the shell at p, closed in as far as k: (thickness 0..1, frost, bubbles, old cracks). Thick and white at the edges of the view, thin
// in its middle (the foes stay in sight); its front comes in from the edges unevenly, the frost reaching ahead of the ice
vec4 fzField(vec2 p, float k){
  vec2 a = fzA(), q = (p - .5) * a;
  vec4 T = texture2D(tFrz, q * .62 + .5), T2 = texture2D(tFrz, q * 1.45 + vec2(.31, .77));
  vec2 e2 = abs(q) / (a * .5);
  float em = mix(length(e2) * .74, max(e2.x, e2.y), .55);
  float front = mix(1.3, -.08, k) - (T.r - .5) * .45 - T2.g * .18;
  float cov = smoothstep(front - .012, front + .05, em);
  fFront = cov * (1. - cov) * 4. * step(k, .999);
  float th = cov * (.1 + .9 * smoothstep(.12, 1.1, em)) * (.72 + .56 * T.r);
  return vec4(clamp(th, 0., 1.), max(T.g, T2.g * .7) * cov, T2.b * cov, T.a * cov);
}
// breaking away (t s): the shell in pieces (cells of a broken pane, 6 by 4 across), each flying out from the middle faster and
// faster and turning a little; which piece covers p, and where on it (q). m: covered (fading out); fEd: near a piece's broken edge
vec2 fzSeed(vec2 c){ return c + .5 + (vec2(hash(c), hash(c + 4.7)) - .5) * .8; }
vec2 fzShard(vec2 p, float t, out float m){
  vec2 a = fzA(), GS = vec2(6., 4.); m = 0.; fEd = 0.;
  vec2 i0 = floor(p * GS);
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 ci = i0 + vec2(float(x), float(y)), sc = fzSeed(ci) / GS;
    vec2 dir = (sc - .5) * a; float dl = length(dir); dir = dl > .02 ? dir / dl : vec2(hash(ci + 1.3) - .5, .5);
    float ang = (hash(ci + 9.1) - .5) * t * 2.4, ca = cos(ang), sa = sin(ang);
    vec2 d = (p - sc - dir / a * (t * .8 + t * t * 5.2)) * a; d = vec2(ca * d.x + sa * d.y, -sa * d.x + ca * d.y);
    vec2 q = sc + d / a, qg = q * GS, qi = floor(qg);
    // (the nearest seed to q in the pane at rest: is it this piece's?)
    float d1 = 9., d2 = 9.; vec2 best = vec2(-99.);
    for (int v = -1; v <= 1; v++) for (int u = -1; u <= 1; u++) { vec2 cj = qi + vec2(float(u), float(v)); float dd = length((qg - fzSeed(cj)) / GS * a); if (dd < d1) { d2 = d1; d1 = dd; best = cj; } else if (dd < d2) d2 = dd; }
    if (best == ci) { m = 1. - smoothstep(.22, .46, t); fEd = exp(-(d2 - d1) * res.y * .35); return q; }
  }
  return p;
}
// what the presses of jump have done to it: from where each struck, a crushed white spot, cracks running out nearly straight, each
// splitting once part-way, a broken ring of them, the ice clouding white round it
void fzCracks(vec2 p){
  vec2 a = fzA();
  for (int i = 0; i < 6; i++) {
    vec4 C = uFrzC[i]; if (C.w <= 0.) continue;
    vec2 d = (p - C.xy) * a; float r = length(d), an = atan(d.y, d.x), sd = C.w * 13.7 + float(i) * 3.1;
    float grow = min(1., C.z * 9.), L = (.07 + .36 * grow) * (.75 + .35 * C.w), px = res.y;
    float u = an / 6.2832 * 8. + sin(r * 9. + sd) * .04, k = floor(u + .5);
    float sa = (k + (hash(vec2(k, sd)) - .5) * .5) / 8. * 6.2832, Lk = L * (.45 + .55 * hash(vec2(k + .3, sd)));
    vec2 dirA = vec2(cos(sa), sin(sa));
    float along = dot(d, dirA), pd = abs(d.x * dirA.y - d.y * dirA.x);
    float line = exp(-pd * px * .8) * step(0., along) * (1. - smoothstep(Lk * .8, Lk, along)) * (1. - along / max(Lk, 1e-3) * .55);
    // (its one split: off part-way along, turned 20-35 degrees one way)
    float sg = hash(vec2(k + 7.1, sd)) < .5 ? -1. : 1., s2 = sa + sg * (.35 + .25 * hash(vec2(k + 2.2, sd)));
    vec2 B = dirA * Lk * (.35 + .2 * hash(vec2(k + 5.5, sd))), d2 = d - B, dirB = vec2(cos(s2), sin(s2));
    float al2 = dot(d2, dirB), pd2 = abs(d2.x * dirB.y - d2.y * dirB.x), L2 = Lk * .45;
    line = max(line, exp(-pd2 * px * .8) * step(0., al2) * (1. - smoothstep(L2 * .7, L2, al2)) * .8 * grow);
    float rr = abs(r - L * .38), arc = step(.5, hash(vec2(floor(an * 2.6 + sd), sd + 1.))) * grow;
    fTap += line * (.65 + .35 * C.w) + exp(-rr * px * .7) * arc * .55 + exp(-r * px * .09) * .9 * grow;
    fCl += exp(-r * r / max(L * L * .14, 1e-4)) * min(1., C.z * 4.) * .45 * C.w;
  }
}
// ahead of the frame: the shell's thickness here, and the light bent through it - by the relief of its faces (two scales), a little
// lens toward the thick edges - and, while it breaks away, through each piece where it has flown
vec2 fzPrep(vec2 uv){
  float k = uFrz.x; fSp = uv; fM = 1.;
  if (uFrz.y >= 0.) { fSp = fzShard(uv, uFrz.y, fM); k = 1.; }
  if (fM <= 0.) return uv;
  vec4 F = fzField(fSp, k) * fM;
  fTh = F.x; fFr = F.y; fBu = F.z; fCr = F.w;
  fzCracks(fSp); fTap *= fM; fCl *= fM;
  vec2 a = fzA(), q = fzQ(fSp), q2 = q * 2.35 + .13, e = vec2(.004, 0.);
  vec2 gr = vec2(texture2D(tFrz, q + e).r - texture2D(tFrz, q - e).r, texture2D(tFrz, q + e.yx).r - texture2D(tFrz, q - e.yx).r);
  vec2 g2 = vec2(texture2D(tFrz, q2 + e).r - texture2D(tFrz, q2 - e).r, texture2D(tFrz, q2 + e.yx).r - texture2D(tFrz, q2 - e.yx).r);
  return uv + ((gr * 1.1 + g2 * .55) / a + (uv - .5) * .03) * fTh * (uFrz.y >= 0. ? .15 : 1.);
}
// thick ice scatters what is behind it: a soft blur, wider where it is thicker or clouded
vec3 fzBlur(vec2 uv, vec3 c){
  float rad = fTh * .014 + fCl * .012; vec2 a = vec2(res.y / res.x, 1.); vec3 s = c; float n = 1.;
  int N = uFrz.w > 1.5 ? 8 : 4;
  for (int i = 0; i < 8; i++) { if (i >= N) break; float an = float(i) * 2.399 + .5, rr = rad * sqrt((float(i) + .5) / float(N)); s += texture2D(tScene, uv + vec2(cos(an), sin(an)) * rr * a).rgb; n += 1.; }
  return s / n;
}
// the hands and what they hold, shut in a block of the ice: the block is their outline grown out and smoothed (a lump, not a copy of
// their shape), its edge uneven; what is in it seen bent through it. fGe: its edge
vec4 fzGun(vec2 uv, vec4 g){
  if (uFrz.y >= 0.) return g;
  vec2 a = vec2(res.y / res.x, 1.); float sum = g.a, n = 1.;
  int N = uFrz.w > 1.5 ? 24 : 8;
  for (int i = 0; i < 24; i++) { if (i >= N) break; float an = float(i) * 2.399 + .3, rr = .062 * sqrt((float(i) + .5) / float(N)); sum += texture2D(tGun, uv + vec2(cos(an), sin(an)) * rr * a).a; n += 1.; }
  vec2 q = uv * vec2(res.x / res.y, 1.) * 1.3;
  vec4 T = texture2D(tFrz, q);
  float m = sum / n, th0 = .07 + T.r * .12;
  float blk = smoothstep(th0 - .04, th0 + .12, m) * smoothstep(0., .5, uFrz.x);
  fGb = blk; fG = blk * (.36 + .22 * T.r);
  fGe = blk * (1. - smoothstep(th0 + .06, th0 + .3, m)) * .6;
  vec2 e = vec2(.004, 0.), gr = vec2(texture2D(tFrz, q + e).r - texture2D(tFrz, q - e).r, texture2D(tFrz, q + e.yx).r - texture2D(tFrz, q - e.yx).r);
  return texture2D(tGun, uv + gr * .06 * blk);
}
// after the grade: the ice's own body (blue-grey, paler where light comes through it), the frost white on the thick of it, bubbles,
// old cracks, the front of the ice as it closes in, a piece's broken edge as it flies, the block's edge, the presses' cracks and white
vec3 fzLook(vec3 c){
  // (where the hands are shut in their block, the block stands for the shell: what is in it stays in sight, bent and cold)
  float th = clamp(max(fTh * (1. - fGb * .6), fG), 0., 1.);
  float l = dot(c, vec3(.2126, .7152, .0722));
  vec3 iceC = mix(vec3(.36, .43, .49), vec3(.76, .82, .86), smoothstep(0., .65, l));
  c = mix(c, iceC * (.5 + .65 * l) + vec3(.03, .04, .05), th * .55);
  vec3 wh = vec3(.86, .89, .91);
  float fr = fFr * smoothstep(.28, .85, fTh) * (1. - fGb * .75);
  float thk = smoothstep(.3, .85, fTh);
  c = mix(c, vec3(.74, .78, .81) * (.75 + .35 * l), smoothstep(.6, 1., th) * .3);   // (the thick of it, at the edges: whiter)
  c += wh * (fr * .55 + fBu * .2 * fTh + fCr * .16 * thk + fG * fCr * .3) + wh * (fFront * .35 + fEd * .55 * fM + fGe * .5);
  return mix(c, wh, clamp(fCl * .55 + fTap * .8 + uFrzW.x * th * .22, 0., .9));
}
// the shade and the glow of the air, as the world gets them, on what a scope's lens shows of the place uv (the wear on the edges is left
// off: drawn from a picture half the size and magnified, it would only smear)
vec3 lensShade(vec2 uv, vec3 c){
  float lum = dot(c, vec3(.2126, .7152, .0722));
  c *= mix(1., texture2D(tAO, uv).r, aoAmt * (1. - smoothstep(.6, 5., lum) * .7));
  return c + air(uv);
}
// smoke standing in the view (vfx.js VX.smokeCloud: Post.smoke): how much of what lies at uv is hidden by it - the length of the ray
// from the eye to it inside each cloud (an upright ellipsoid: xyz its middle, w its radius across; uSmkH: its half height, how thick it
// is per metre). The world's own shade and the wear on its edges are laid on what it hides only as much as it shows through
uniform vec4 uSmk[4]; uniform vec2 uSmkH[4]; uniform float uSmkN;
float smokeCover(vec2 uv){
  if (uSmkN < .5) return 0.;
  float d = texture2D(tDepth, uv).x; vec4 v = projInv * vec4(uv * 2. - 1., d * 2. - 1., 1.); vec3 vp = v.xyz / v.w;
  float L = length(vp); vec3 rd = normalize(mat3(uCamW) * vp); float cov = 0.;
  for (int i = 0; i < 4; i++) {
    if (float(i) >= uSmkN) break;
    vec3 sc = vec3(uSmk[i].w, uSmkH[i].x, uSmk[i].w), o = (uCamP - uSmk[i].xyz) / sc, dd = rd / sc;
    float a = dot(dd, dd), b = dot(o, dd), q = b * b - a * (dot(o, o) - 1.);
    if (q <= 0.) continue;
    q = sqrt(q); float t0 = max(0., (-b - q) / a), t1 = min(L, (-b + q) / a);
    cov = 1. - (1. - cov) * exp(-max(0., t1 - t0) * uSmkH[i].y);
  }
  return cov;
}
// the sight swings: it swells out from the place and back, twice, dying away, a ring running out over it; nothing is bent at the very
// edge of the screen, so nothing from outside it is asked for. blowE: how far the colours come apart there (uv)
vec2 blowE = vec2(0.);
vec2 blowBend(vec2 uv){
  vec2 a = vec2(res.x / res.y, 1.), d = (uv - uBlow.xy) * a; float t = uBlow.z, r = length(d); vec2 n = d / max(r, 1e-4);
  vec2 q = min(uv, 1. - uv); float e = smoothstep(0., .16, min(q.x, q.y));
  float s = sin(t * 7.6) * exp(-t * 2.5) * smoothstep(0., .05, t);
  float w = r - t * 1.9, ring = exp(-w * w * 90.) * exp(-t * 3.);
  float o = (s * .3 * r * exp(-r * r * 1.5) + ring * .045) * uBlow.w * e;
  blowE = n / a * (abs(s) * .010 * smoothstep(0., .5, r) + ring * .010) * uBlow.w * e;
  return uv - n / a * o;
}
void main(){
  vec2 uv = vUv, cc = uv - .5;
  bool blw = uBlow.z >= 0.;
  if (blw) uv = blowBend(uv);
  bool wat =uWat.x > .5 || uWatT.y > .001 || uWatT.w > .001;
  if (wat) uv = wBend(uv);
  // frozen solid: the shell of ice the view is seen through
  bool frz = uFrz.x > .001 || uFrz.y >= 0.;
  if (frz) uv = fzPrep(uv);
  vec4 g = gunOn > .5 ? texture2D(tGun, uv) : vec4(0.);
  // a scope's lens: what it shows is the middle of the world's picture as it was drawn, before the shade of the corners and the glow of
  // the lights in the air were laid on - without them the view through it was darker and greyer than the world round it. They are laid
  // on it here, taken from the part of the world it shows; the world hidden behind the glass is not worked out at all
  vec2 ld = (vUv - uLens.xy) * vec2(res.x / res.y, 1.) / max(uLens.z, 1e-4);
  bool lensIn = uLens.w > .5 && !wat && !frz && !blw && g.a > .999 && dot(ld, ld) < .9025;
  vec3 c = vec3(0.);
  if (lensIn) g.rgb = lensShade(.5 + ld * uLensK, g.rgb);
  else {
    c = world(uv);
    if (blw) { vec3 c0 = texture2D(tScene, uv).rgb; c.r = max(0., c.r + texture2D(tScene, uv + blowE).r - c0.r); c.b = max(0., c.b + texture2D(tScene, uv - blowE).b - c0.b); }
    if (frz && fTh > .03) c = fzBlur(uv, c);
    float lum = dot(c, vec3(.2126, .7152, .0722));
    vec3 aoS = texture2D(tAO, uv).rgb;
    float smk = 1. - smokeCover(uv);   // (behind smoke: as much of the shade and the wear as shows through it)
    c *= mix(1., aoS.r, aoAmt * (1. - smoothstep(.6, 5., lum) * .7) * smk);
    // wear: an edge that stands out catches a little more light, a crease holds a little more dark
    float cv = aoS.b * 2. - 1.; c *= 1. + cv * (cv > 0. ? .6 : .32) * cavAmt * step(.001, aoAmt) * smk;
    c += air(uv);
    if (uWat.x > .5) c = wView(uv, c);
  }
  if (gunOn > .5) {
    if (frz) g = fzGun(uv, g);
    // what is held, under the water: the same colour of the water on it, the same web of light playing over it
    if (wUnder > .001) {
      float k = 1. + (wCaus(uv * vec2(res.x / res.y, 1.) * 4.5, uWatT.x) * 1.6 - .5) * .45 * uWatD.z;
      vec3 gw = g.rgb * vec3(.44, .74, .7) * k + uWatC * clamp(g.a, 0., 1.) * .6;
      g.rgb = mix(g.rgb, gw, wUnder);
    }
    c = c * (1. - clamp(g.a, 0., 1.)) + g.rgb;
  }
  if (uWatT.w > .001) c = mix(c, c * .7 + uWatL * 1.5, uWatT.w * .25);   // (going in: a pale churn for a moment)
  c += texture2D(tBloom, uv).rgb * bloomAmt;
  c = max(c, vec3(0.)) * exposure;   // (never less than no light: a foe darkened by its condition, enemies.js, on a dark part of it went below, and the curve turned that bright)
  c = aces(c);
  // grade: a little more contrast, cool shadows, warm lights; the corners fall off; a fine grain
  float l = dot(c, vec3(.2126, .7152, .0722));
  c = mix(c, c * c * (3. - 2. * c), .16 * grade);
  float bk = blw ? smoothstep(0., .06, uBlow.z) * (1. - smoothstep(.4, 1., uBlow.z)) * uBlow.w : 0.;   // (its colour drawn out while the world stands)
  c = mix(vec3(l), c, (1. + .05 * grade) * sat * (1. - .45 * bk));
  c += vec3(-.004, .001, .008) * (1. - smoothstep(0., .35, l)) * grade * (cool < 0. ? step(texture2D(tDepth, uv).x, .99999) : cool);   // (under 0: black space outside the windows, left black)
  c *= mix(vec3(1.), vec3(1.025, 1.0, .965), smoothstep(.35, .95, l) * grade);
  // (the corners fall off along a curve with no bend in it anywhere - a smoothstep's start drew an ellipse on a bright even sky - and
  // less where the picture is bright)
  float vr = length(cc * vec2(1., res.y / res.x * 1.25)), v = exp(-vr * vr * 1.1);
  c *= mix(1., mix(.82, 1., v), grade * mix(1., .45, smoothstep(.5, .95, l)));
  c *= 1. - bk * .4 * smoothstep(.25, .85, length(cc) * 1.35);
  c += (hash(gl_FragCoord.xy + fract(time) * 917.) - .5) * .009 * (1. - l * .6) * grade;
  if (frz) c = fzLook(c);
  c = max(c, 0.);
  gl_FragColor = vec4(mix(c * 12.92, pow(c, vec3(1. / 2.4)) * 1.055 - .055, step(.0031308, c)), 1.);
}`;

  // the frame laid over the screen small and blurred (Post.frame soft): between its few pixels along smooth curves, no pixel's edge to be seen
  const SOFT_FS = `precision highp float; varying vec2 vUv; uniform sampler2D tSrc; uniform vec2 size;
void main(){
  vec2 p = vUv * size - .5, f = fract(p), i = p - f, q = 1. - f, w0 = q * q * q / 6., w1 = (4. - 6. * f * f + 3. * f * f * f) / 6., w3 = f * f * f / 6., g0 = w0 + w1, g1 = 1. - g0;
  vec2 a = (i - .5 + w1 / g0) / size, b = (i + 1.5 + w3 / g1) / size;
  vec3 c = (texture2D(tSrc, a).rgb * g0.x + texture2D(tSrc, vec2(b.x, a.y)).rgb * g1.x) * g0.y + (texture2D(tSrc, vec2(a.x, b.y)).rgb * g0.x + texture2D(tSrc, b).rgb * g1.x) * g1.y;
  c += (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) - .5) / 255.;
  gl_FragColor = vec4(c, 1.);
}`;

  const CAUS_FS = `precision highp float; varying vec2 vUv;
float hs(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float vn(vec2 uv, float P, float s){ vec2 x = uv * P, i = floor(x), f = fract(x); f = f * f * (3. - 2. * f);
  return mix(mix(hs(mod(i, P) + s), hs(mod(i + vec2(1., 0.), P) + s), f.x), mix(hs(mod(i + vec2(0., 1.), P) + s), hs(mod(i + 1., P) + s), f.x), f.y); }
float fb(vec2 uv, float P, float s){ return vn(uv, P, s) * .55 + vn(uv, P * 2., s + 3.) * .3 + vn(uv, P * 4., s + 7.) * .15; }
float edge(vec2 uv, float P, float s){ vec2 x = uv * P, i = floor(x), f = fract(x); float d1 = 9., d2 = 9.;
  for (int y = -1; y <= 1; y++) for (int z = -1; z <= 1; z++) { vec2 o = vec2(float(z), float(y)), c = mod(i + o, P); float d = length(o + .2 + .6 * vec2(hs(c + s), hs(c + s + 7.7)) - f); if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d; }
  return d2 - d1; }
void main(){
  vec2 uv = vUv, w = vec2(fb(uv, 4., 11.), fb(uv, 4., 23.)) - .5;
  float e1 = edge(uv + w * .08, 6., 1.), e2 = edge(uv - w * .06, 10., 5.);
  float r = exp(-e1 * 11.) * .72 + exp(-e2 * 15.) * .28;
  gl_FragColor = vec4(r, fb(uv, 5., 31.), fb(uv, 7., 41.), 1.);
}`;
  // the shell of ice's pattern (Post.frost), baked once: r the relief of its faces (slow swells and the ridges where it froze in
  // layers), g frost - fern frost: needles grown along a slowly turning grain, each with twigs off it at 50-60 degrees, in two sizes,
  // patchy - b small bubbles frozen in, a old cracks (the edges of large cells, broken off in places)
  const FROST_FS = `precision highp float; varying vec2 vUv;
float hs(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float vn(vec2 uv, float P, float s){ vec2 x = uv * P, i = floor(x), f = fract(x); f = f * f * (3. - 2. * f);
  return mix(mix(hs(mod(i, P) + s), hs(mod(i + vec2(1., 0.), P) + s), f.x), mix(hs(mod(i + vec2(0., 1.), P) + s), hs(mod(i + 1., P) + s), f.x), f.y); }
float fb(vec2 uv, float P, float s){ return vn(uv, P, s) * .5 + vn(uv, P * 2., s + 3.) * .28 + vn(uv, P * 4., s + 7.) * .14 + vn(uv, P * 8., s + 9.) * .08; }
// fern frost: in each cell a needle through a point, along the grain there (a slowly turning direction over the tile) with a cell's own
// slant, twigs off it on both sides, shorter toward its tip; some cells bare
float fern(vec2 uv, float P, float s, float w){
  vec2 x = uv * P, i = floor(x), f = fract(x); float acc = 0.;
  for (int y = -1; y <= 1; y++) for (int z = -1; z <= 1; z++) {
    vec2 o = vec2(float(z), float(y)), c = mod(i + o, P);
    if (hs(c + s + 8.8) < .3) continue;
    vec2 sp = o + .5 + (vec2(hs(c + s), hs(c + s + 7.7)) - .5) * .8, d = f - sp;
    float g = (vn((i + o + .5) / P, 3., s + 2.) - .5) * 7. + (hs(c + s + 3.3) - .5) * .9;
    vec2 dir = vec2(cos(g), sin(g)), nr = vec2(-dir.y, dir.x);
    float along = dot(d, dir), perp = dot(d, nr), len = .55 + .6 * hs(c + s + 5.1);
    float fade = 1. - smoothstep(len * .55, len, abs(along));
    float spine = exp(-abs(perp) * w) * fade;
    // twigs: off the spine every st, leaning forward 55 degrees, one side or both
    float st = .06 + .05 * hs(c + s + 9.1), a0 = along - abs(perp) * .7, a0q = floor(a0 / st) * st, rs = a0 - a0q;
    float bd = min(rs, st - rs) * .82, bl = (len - abs(a0q)) * .32 * (.6 + .4 * hs(vec2(a0q, c.x) + s));
    float br = exp(-bd * w * 1.15) * step(abs(perp) * 1.22, bl) * fade * step(.25, hs(vec2(a0q * 13., c.y) + s + sign(perp)));
    acc = max(acc, max(spine, br * .8) * (.55 + .45 * hs(c + s + 1.9)));
  }
  return acc;
}
float cells(vec2 uv, float P, float s){ vec2 x = uv * P, i = floor(x), f = fract(x); float d1 = 9., d2 = 9.;
  for (int y = -1; y <= 1; y++) for (int z = -1; z <= 1; z++) { vec2 o = vec2(float(z), float(y)), c = mod(i + o, P); float d = length(o + .2 + .6 * vec2(hs(c + s), hs(c + s + 7.7)) - f); if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d; }
  return d2 - d1; }
void main(){
  vec2 uv = vUv;
  float sw = fb(uv, 3., 11.), rd = 1. - abs(fb(uv, 6., 17.) * 2. - 1.);
  float rel = sw * .7 + rd * rd * .3;
  float pch = smoothstep(.35, .7, fb(uv, 4., 23.));
  float fr = max(fern(uv, 14., 1., 95.), fern(uv, 27., 21., 120.) * .75) * (.35 + .65 * pch);
  vec2 x = uv * 34., i = floor(x), f = fract(x) - .5 - (vec2(hs(i + 61.), hs(i + 67.)) - .5) * .5;
  float rb = .05 + .1 * hs(i + 71.), d = length(f), bub = step(.72, hs(i + 77.)) * (smoothstep(rb, rb * .7, d) * .25 + exp(-pow((d - rb * .85) / (rb * .2), 2.)) * .75);
  float e = cells(uv + (vec2(fb(uv, 3., 5.), fb(uv, 3., 9.)) - .5) * .1, 5., 3.);
  float ck = exp(-e * 70.) * step(.4, vn(uv, 6., 13.));
  gl_FragColor = vec4(rel, fr, bub, ck);
}`;
  const Post = G.Post = { active: false, ao: true, bloom: true, msaa: 4, set: { aoAmt: 0.75, aoRadius: 0.75, aoStrength: 1, bloomAmt: 0.07, thresh: 0.95, grade: 1, gain: 1.2, mblur: 0.5, cav: 0.7, air: 0.02, sat: 1 } };
  Post.mblurOn = () => !!(G.save && G.save.data && G.save.data.settings.motionBlur !== false); // (the setting: on unless turned off)
  Post.stats = { n: 0, ms: 0 }; // (warm draws: how many, how long)
  let R = null, quad, cam, scn, rtScene, rtGun, rtAO, rtAO2, rtPip, pipSize = 0, mips = [], W = 0, H = 0, curMsaa = -1;
  const mk = (fs, u) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: fs, uniforms: u, depthTest: false, depthWrite: false });
  let mAO, mBlur, mPre, mDown, mUp, mFin, mPip, mCaus, mFrostB, mSoft;
  const draw = (mat, target) => { quad.material = mat; R.setRenderTarget(target); R.render(scn, cam); };
  const col = new THREE.Color(), v2 = new THREE.Vector2();

  Post.init = function (renderer) {
    R = renderer;
    cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); scn = new THREE.Scene(); quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); quad.frustumCulled = false; scn.add(quad);
    const M4 = () => ({ value: new THREE.Matrix4() }), V2 = () => ({ value: new THREE.Vector2() }), T = () => ({ value: null });
    mAO = mk(AO_FS, { tDepth: T(), projInv: M4(), proj: M4(), res: V2(), radius: { value: 0.5 }, strength: { value: 1 } });
    mBlur = mk(BLUR_FS, { tAO: T(), dir: V2() });
    mPre = mk(PRE_FS, { tScene: T(), tGun: T(), gunOn: { value: 0 }, texel: V2(), thresh: { value: 1 }, knee: { value: 0.5 } });
    mDown = mk(DOWN_FS, { tSrc: T(), texel: V2() });
    mUp = mk(UP_FS, { tSrc: T(), tAdd: T(), texel: V2(), mixk: { value: 0.5 } });
    mPip = mk(PIP_FS, { tScene: T(), part: V2() });
    mFin = mk(FIN_FS, { tScene: T(), tGun: T(), gunOn: { value: 0 }, tAO: T(), tBloom: T(), time: { value: 0 }, aoAmt: { value: 1 }, bloomAmt: { value: 0.05 }, exposure: { value: 1 }, res: V2(), grade: { value: 1 }, sat: { value: 1 }, cool: { value: 1 }, tDepth: T(), reproj: M4(), mblur: { value: 0 }, cavAmt: { value: 0 }, airK: { value: 0 }, projInv: M4(),
      aL: { value: Array.from({ length: 12 }, () => new THREE.Vector4()) }, aC: { value: Array.from({ length: 12 }, () => new THREE.Vector4(1, 1, 1, 10)) },
      uWat: { value: new THREE.Vector4() }, uWatT: { value: new THREE.Vector4() }, uWatD: { value: new THREE.Vector4(0.3, 0, 0, 0) }, uWatC: { value: new THREE.Color() }, uWatL: { value: new THREE.Color() }, uWatA: { value: new THREE.Color() }, uWatS: { value: new THREE.Vector3(0, -1, 0) }, uWatO: { value: new THREE.Vector4() },
      uCamW: M4(), uCamP: { value: new THREE.Vector3() }, uVP: M4(), tCaus: T(), uSmk: { value: Array.from({ length: 4 }, () => new THREE.Vector4()) }, uSmkH: { value: Array.from({ length: 4 }, () => new THREE.Vector2()) }, uSmkN: { value: 0 },
      uFrz: { value: new THREE.Vector4(0, -1, 0, 1) }, uFrzW: { value: new THREE.Vector4() }, uFrzC: { value: Array.from({ length: 6 }, () => new THREE.Vector4()) }, tFrz: T(),
      uLens: { value: new THREE.Vector4() }, uLensK: V2(), uBlow: { value: new THREE.Vector4(0.5, 0.5, -1, 1) } });
    mSoft = mk(SOFT_FS, { tSrc: T(), size: V2() });
    mCaus = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: CAUS_FS, depthTest: false, depthWrite: false });
    mFrostB = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FROST_FS, depthTest: false, depthWrite: false });
  };
  // Every pass's program asked for at once, as soon as there is a renderer (game.js boot): the drivers make them side by side while the start
  // goes on, and warm() below draws with them (each made as it was first drawn, they held the start two seconds and more). The last pass is
  // drawn to the screen as well, which is another program of it
  Post.ask = function () {
    const all = new THREE.Scene(), last = new THREE.Scene(), add = (g, m) => { const q = new THREE.Mesh(quad.geometry, m); q.frustumCulled = false; g.add(q); };
    for (const m of [mFin, mAO, mBlur, mPre, mDown, mUp, mPip, mCaus, mFrostB]) add(all, m);
    add(last, mFin); add(last, mSoft);
    const prev = R.getRenderTarget(), rt0 = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false });
    try { R.setRenderTarget(rt0); R.compile(all, cam); R.setRenderTarget(null); R.compile(last, cam); } catch (e) { /* (each is then made when first drawn) */ } finally { R.setRenderTarget(prev); rt0.dispose(); }
  };
  // the web of light's pattern, baked once (a tile 256 wide, repeating): r the bright edges where cells meet, bent; g, b smooth noise
  let rtCaus = null;
  function bakeCaus() {
    if (rtCaus || !R) return rtCaus;
    rtCaus = new THREE.WebGLRenderTarget(256, 256, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping });
    draw(mCaus, rtCaus);
    return rtCaus;
  }
  Post.caustics = () => (bakeCaus() ? rtCaus.texture : null);
  // the shell of ice's pattern (frozen solid), baked once (a tile 512 wide, repeating)
  let rtFrost = null;
  function bakeFrost() {
    if (rtFrost || !R) return rtFrost;
    rtFrost = new THREE.WebGLRenderTarget(512, 512, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping });
    draw(mFrostB, rtFrost);
    return rtFrost;
  }
  Post.frostTex = () => (bakeFrost() ? rtFrost.texture : null);
  const hdr = (w, h, o) => new THREE.WebGLRenderTarget(w, h, Object.assign({ type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }, o || {}));
  Post.resize = function () {
    if (!R) return;
    R.getDrawingBufferSize(v2); const w = Math.max(2, v2.x | 0), h = Math.max(2, v2.y | 0);
    // (many pixels: fewer samples, or the two multisampled targets take more memory than is sensible)
    const ms = w * h > 3.2e6 ? Math.min(2, Post.msaa) : Post.msaa;
    if (w === W && h === H && ms === curMsaa) return; W = w; H = h; curMsaa = ms;
    for (const t of [rtScene, rtGun, rtAO, rtAO2, ...mips.flat()]) if (t) t.dispose();
    const depth = new THREE.DepthTexture(w, h); depth.type = THREE.UnsignedIntType; depth.minFilter = depth.magFilter = THREE.NearestFilter;
    rtScene = hdr(w, h, { samples: ms, depthBuffer: true, depthTexture: depth });
    rtGun = hdr(w, h, { samples: Math.min(ms, 2), depthBuffer: true });
    const hw = Math.max(2, w >> 1), hh = Math.max(2, h >> 1);
    rtAO = hdr(hw, hh); rtAO2 = hdr(hw, hh);
    mips = []; let mw = hw, mh = hh;
    for (let i = 0; i < 6 && mw > 8 && mh > 8; i++) { mips.push([hdr(mw, mh), null]); mw = Math.max(2, mw >> 1); mh = Math.max(2, mh >> 1); }
    for (let i = 0; i < mips.length - 1; i++) mips[i][1] = hdr(mips[i][0].width, mips[i][0].height);
    Post.rtScene = rtScene;
  };
  // run something (a shader warm-up) with the world's target bound, so what it compiles is what the frame will use
  Post.withTarget = function (fn) {
    if (!Post.active || !rtScene) return fn();
    const prev = R.getRenderTarget(); R.setRenderTarget(rtScene);
    try { return fn(); } finally { R.setRenderTarget(prev); }
  };
  // Draw a scene once into the frame's own kind of target, everything in it whether in view or not, a few pixels wide. Making a shader
  // (compile) is not the whole of it on some drivers: the first DRAW into a target of another kind (many samples, a wide range of
  // brightness) builds the shader again for that target, and the frame waited a third of a second on a blast's first ring.
  Post.drawWarm = function (sc, cam, held) {
    if (!Post.active || !rtScene || !sc || !cam) return;
    const t0 = performance.now();
    const rt = held ? rtGun : rtScene, vp = rt.viewport.clone(), sci = rt.scissor.clone(), list = [], prev = R.getRenderTarget();
    rt.viewport.set(0, 0, 8, 8); rt.scissor.set(0, 0, 8, 8);
    sc.traverse((o) => { if (o.frustumCulled) { o.frustumCulled = false; list.push(o); } });
    try { R.setRenderTarget(rt); R.render(sc, cam); } catch (e) { /* (the frame will make what it needs itself) */ }
    for (const o of list) o.frustumCulled = true;
    rt.viewport.copy(vp); rt.scissor.copy(sci); R.setRenderTarget(prev);
    Post.stats.n++; Post.stats.ms += Math.round(performance.now() - t0);
  };
  // draw every pass once (behind the loading screen), so none of them compiles in the middle of play
  Post.warm = function () {
    if (!Post.active || !rtScene) return;
    const prev = R.getRenderTarget();
    try { bakeCaus(); } catch (e) { /* (made when first under the water) */ }
    try { bakeFrost(); mFin.uniforms.tFrz.value = rtFrost.texture; } catch (e) { /* (made when first frozen) */ }
    try { post(null, false, 0, true); } catch (e) { /* (a driver that will not: the frame then falls back by itself) */ }
    // (and the middle of the world's picture copied for a scope's lens (Post.frame wantPip): the first look through a 2x sight made it)
    try { const size = pipSz(); if (!rtPip || pipSize !== size) { if (rtPip) rtPip.dispose(); rtPip = hdr(size, size); pipSize = size; } mPip.uniforms.tScene.value = rtScene.texture; mPip.uniforms.part.value.set(size / W, size / H); draw(mPip, rtPip); } catch (e) { /* (made at the first look through a scope) */ }
    R.setRenderTarget(prev);
  };
  let pipTex = null;
  // where a scope's lens is on the screen this frame (weapons.js render): its middle (uv), radius (screen heights), and from a point of it
  // (-1..1 across the glass) to the place in the world's picture it shows (src = .5 + p * k)
  Post.lens = { on: false, x: 0.5, y: 0.5, r: 0.3, kx: 0, ky: 0 };
  // the lights whose glow in the air is drawn: the nearest dozen. One out of sight behind a wall glows faintly (its light does not reach
  // the air on this side); which, and whether in sight, is looked at a few times a second and eased to
  const AIRN = 12, airSel = [], aV = new THREE.Vector3(), aCol = new THREE.Color(); let airT = 0;
  function airLights(camera, time) {
    const u = mFin.uniforms, w = G.world, S = w && w.lightSources, k = Post.set.air;
    if (!k || !S || !camera) { u.airK.value = 0; return; }
    const now = performance.now();
    if (now - airT > 300) {
      airT = now; const cp = aV.setFromMatrixPosition(camera.matrixWorld).clone(), list = [];
      for (const s of S) { if (s.on === false || s.emit === false || s.noLight || !(s.intensity > 0)) continue; const d2 = s.pos.distanceToSquared(cp); if (d2 < 3000) list.push([d2, s]); }
      list.sort((a, b) => a[0] - b[0]); airSel.length = 0;
      for (let i = 0; i < Math.min(AIRN, list.length); i++) {
        const s = list[i][1]; let vis = 1;
        try { aV.copy(s.pos); aV.y += 0.3; vis = w.los && !w.los(cp, aV) ? 0.28 : 1; } catch (e) { vis = 1; }
        s._airGoal = vis; if (s._air === undefined) s._air = vis; airSel.push(s);
      }
    }
    for (let i = 0; i < AIRN; i++) {
      const s = airSel[i], L = u.aL.value[i], C = u.aC.value[i];
      if (!s) { L.w = 0; continue; }
      s._air += (s._airGoal - s._air) * 0.1;
      aV.copy(s.pos); aV.y += 0.25; aV.applyMatrix4(camera.matrixWorldInverse);
      const fl = s.steady ? 1 : 0.9 + 0.07 * Math.sin(time * 8.3 + s.ph) + 0.05 * Math.sin(time * 19.7 + s.ph * 2);
      L.set(aV.x, aV.y, aV.z, (s.intensity / 9) * fl * s._air);
      aCol.set(s.color); C.set(aCol.r, aCol.g, aCol.b, (s.range || 13) * 1.1);
    }
    const fog = G.scene && G.scene.fog && G.scene.fog.density;
    u.airK.value = k * (fog ? Math.min(2.2, Math.max(0.6, fog / 0.02)) : 1);
    u.projInv.value.copy(camera.projectionMatrixInverse);
  }
  const curVP = new THREE.Matrix4(), prevVP = new THREE.Matrix4(), invVP = new THREE.Matrix4(), mbP = new THREE.Vector3(), mbLast = new THREE.Vector3(); let mbHas = false, mbT = 0;
  const pipSz = () => (G.weapons && G.weapons.pipSize ? G.weapons.pipSize(W, H) : Math.max(64, Math.min(512, W, H))); // (as many pixels as the lens covers: weapons.js)
  Post.pipTexture = function () { return pipTex; };
  function post(camera, gunOn, time, warming, soft) {
    const s = Post.set, depth = rtScene.depthTexture;
    if (camera && Post.ao) {
      const u = mAO.uniforms; u.tDepth.value = depth; u.projInv.value.copy(camera.projectionMatrixInverse); u.proj.value.copy(camera.projectionMatrix); u.res.value.set(rtAO.width, rtAO.height); u.radius.value = s.aoRadius; u.strength.value = s.aoStrength;
      draw(mAO, rtAO);
      mBlur.uniforms.tAO.value = rtAO.texture; mBlur.uniforms.dir.value.set(1 / rtAO.width, 0); draw(mBlur, rtAO2);
      mBlur.uniforms.tAO.value = rtAO2.texture; mBlur.uniforms.dir.value.set(0, 1 / rtAO.height); draw(mBlur, rtAO);
    } else if (warming) { mAO.uniforms.tDepth.value = depth; draw(mAO, rtAO); mBlur.uniforms.tAO.value = rtAO.texture; draw(mBlur, rtAO2); }
    let bloomTex = null;
    if ((Post.bloom || warming) && mips.length > 1) {
      const p = mPre.uniforms; p.tScene.value = rtScene.texture; p.tGun.value = rtGun.texture; p.gunOn.value = gunOn ? 1 : 0; p.texel.value.set(1 / W, 1 / H); p.thresh.value = s.thresh; p.knee.value = s.thresh * 0.5;
      draw(mPre, mips[0][0]);
      for (let i = 1; i < mips.length; i++) { mDown.uniforms.tSrc.value = mips[i - 1][0].texture; mDown.uniforms.texel.value.set(1 / mips[i - 1][0].width, 1 / mips[i - 1][0].height); draw(mDown, mips[i][0]); }
      let src = mips[mips.length - 1][0];
      for (let i = mips.length - 2; i >= 0; i--) {
        mUp.uniforms.tSrc.value = src.texture; mUp.uniforms.tAdd.value = mips[i][0].texture; mUp.uniforms.texel.value.set(1 / src.width, 1 / src.height); mUp.uniforms.mixk.value = 0.62;
        draw(mUp, mips[i][1]); src = mips[i][1];
      }
      bloomTex = src.texture;
    }
    const u = mFin.uniforms;
    u.tScene.value = rtScene.texture; u.tGun.value = rtGun.texture; u.gunOn.value = gunOn ? 1 : 0; u.tAO.value = rtAO.texture; u.tBloom.value = bloomTex || rtAO.texture;
    u.time.value = time; u.aoAmt.value = Post.ao && camera ? s.aoAmt : 0; u.bloomAmt.value = bloomTex && Post.bloom ? s.bloomAmt : 0; u.exposure.value = R.toneMappingExposure * s.gain; u.res.value.set(W, H); u.grade.value = s.grade; u.sat.value = s.sat; u.cool.value = G.world && G.world.field === 'backroom' ? 0 : G.world && G.world.station ? -1 : 1;
    // (motion blur: this frame's camera undone, the last frame's applied. Its length is brought to what a sixtieth of a second would give,
    // so a slow frame does not smear further; nothing on the first frame, nor when the camera has jumped - a new area, a return to life)
    let mb = 0;
    if (camera && !warming && Post.mblurOn()) {
      const now = performance.now(), dtR = (now - mbT) / 1000; mbT = now;
      curVP.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); mbP.setFromMatrixPosition(camera.matrixWorld);
      if (mbHas && dtR > 0 && dtR < 0.25 && mbP.distanceToSquared(mbLast) < 9) { mb = s.mblur * Math.min(1.5, Math.max(0.25, (1 / 60) / dtR)); u.reproj.value.multiplyMatrices(prevVP, invVP.copy(curVP).invert()); }
      prevVP.copy(curVP); mbLast.copy(mbP); mbHas = true;
    } else if (!warming) mbHas = false;
    u.tDepth.value = depth; u.mblur.value = mb; u.cavAmt.value = Post.ao && camera && !warming ? s.cav : 0;
    // smoke in the view (vfx.js sets Post.smoke each frame: [x, y, z, radius, half height, thickness per metre] for each cloud, at most 4)
    const Sm = Post.smoke; let ns = 0;
    if (Sm && Sm.length && camera && !warming) {
      for (const q of Sm) { if (ns >= 4) break; u.uSmk.value[ns].set(q[0], q[1], q[2], q[3]); u.uSmkH.value[ns].set(q[4], q[5]); ns++; }
      if (ns) { u.uCamW.value.copy(camera.matrixWorld); u.uCamP.value.setFromMatrixPosition(camera.matrixWorld); u.projInv.value.copy(camera.projectionMatrixInverse); }
    }
    u.uSmkN.value = ns;
    // under the water (water.js): its colour and thickness, where the surface is, the light through it; drops and bubbles on the eyes
    const Wd = Post.water;
    if (Wd && camera && !warming && (Wd.mode || Wd.drops > 0 || Wd.dive > 0)) {
      const tc = Post.caustics(); u.tCaus.value = tc;
      const q = G.save && G.save.data && G.save.data.settings, hi = q && q.quality === 'high';
      u.uWat.value.set(tc ? Wd.mode : 0, Wd.e, hi ? 2 : 1, q && q.bob === 0 ? 0 : 1);
      u.uWatT.value.set(time % 600, Wd.drops, Wd.since, Wd.dive); u.uWatD.value.set(Wd.dens, Wd.sy, Wd.lk, Wd.lid || 0); if (Wd.open) u.uWatO.value.copy(Wd.open);
      u.uWatC.value.copy(Wd.col); u.uWatL.value.copy(Wd.light); u.uWatA.value.copy(Wd.air); u.uWatS.value.copy(Wd.sdir);
      u.uCamW.value.copy(camera.matrixWorld); u.uCamP.value.setFromMatrixPosition(camera.matrixWorld); u.projInv.value.copy(camera.projectionMatrixInverse);
      u.uVP.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    } else { u.uWat.value.x = 0; u.uWatT.value.y = 0; u.uWatT.value.w = 0; }
    // frozen solid (pstatus.js): the shell of ice, how far closed, breaking away, the cracks of the presses of jump
    const Fz = Post.frost;
    if (Fz && camera && !warming && Post.frostTex()) {
      const q = G.save && G.save.data && G.save.data.settings;
      u.tFrz.value = rtFrost.texture; u.uFrz.value.set(Fz.k, Fz.thaw, time % 600, q && q.quality === 'high' ? 2 : 1); u.uFrzW.value.set(Fz.cloud, 0, 0, 0);
      for (let i = 0; i < 6; i++) { const t = Fz.taps[i], c = u.uFrzC.value[i]; if (t) c.set(t.x, t.y, t.age, t.s); else c.set(0, 0, 0, 0); }
    } else u.uFrz.value.set(0, -1, 0, 1);
    if (warming) u.airK.value = 0; else airLights(camera, time);
    // (a scope's lens this frame, as weapons.js render put it: see uLens)
    const L = Post.lens; u.uLens.value.set(L.x, L.y, L.r, L.on && !warming ? 1 : 0); u.uLensK.value.set(L.kx, L.ky);
    // (the last foe of the area, lastblow.js)
    { const b = G.LastBlow && camera && !warming ? G.LastBlow.view(camera) : null; if (b) u.uBlow.value.set(b.x, b.y, b.t, 1); else u.uBlow.value.z = -1; }
    if (soft && !warming && mips.length > 2) { draw(mFin, mips[0][0]); soften(mips.map((m) => m[0])); } else draw(mFin, warming ? rtAO2 : null);
  }
  // ---- the frame as the ground of a screen that lies over the game (the inventory on a PC: game.js render, invui.js UIV.soft) ----
  // Small and blurred, every frame, and never out of the GPU: the last pass drawn at half the size (a quarter of its work, so the whole is
  // cheaper than the sharp frame), brought down to 27 lines and laid over the screen from there. The targets are the glow's own, done with by then
  const SOFTH = 27; let rtSoft = null, plain = null;
  Post.softOk = true;   // (false: this machine will not - the screen over it then keeps a plain dark ground)
  function shrink(tex, to) { mDown.uniforms.tSrc.value = tex; mDown.uniforms.texel.value.set(0.5 / to.width, 0.5 / to.height); draw(mDown, to); }
  function soften(l) {
    let s = l[0]; for (let i = 1; i < l.length && s.height > SOFTH * 4; i++) { shrink(s.texture, l[i]); s = l[i]; }
    const w = Math.max(2, Math.round(SOFTH * l[0].width / l[0].height));
    if (!rtSoft || rtSoft.width !== w || rtSoft.texture.type !== s.texture.type) { if (rtSoft) rtSoft.dispose(); rtSoft = hdr(w, SOFTH, { type: s.texture.type }); }
    shrink(s.texture, rtSoft); mSoft.uniforms.tSrc.value = rtSoft.texture; mSoft.uniforms.size.value.set(w, SOFTH); draw(mSoft, null);
  }
  // the same where none of the passes run (low quality, or a GPU that will not): the frame just drawn to the screen, copied within the GPU
  Post.softPlain = function () {
    try {
      R.getDrawingBufferSize(v2); const w = v2.x | 0, h = v2.y | 0;
      if (!plain || plain.w !== w || plain.h !== h) {
        if (plain) { plain.tex.dispose(); plain.l.forEach((t) => t.dispose()); }
        plain = { w, h, tex: new THREE.FramebufferTexture(w, h), l: [] }; plain.tex.minFilter = plain.tex.magFilter = THREE.LinearFilter;
        for (let k = w >> 1, m = h >> 1; k > 8 && m > 8 && plain.l.length < 6; k >>= 1, m >>= 1) plain.l.push(hdr(k, m, { type: THREE.UnsignedByteType }));
      }
      if (!plain.l.length) return;
      R.copyFramebufferToTexture(v2.set(0, 0), plain.tex); shrink(plain.tex, plain.l[0]); soften(plain.l);
    } catch (e) { Post.softOk = false; console.warn('post: no soft ground', e); } finally { R.setRenderTarget(null); }
  };
  // one frame: the world, then (drawGun) what is held, then everything laid together on the screen.
  // wantPip: a scope is up, and its lens needs the middle of the world's picture (given to Post.pipTexture()); soft: as a ground, small and blurred
  Post.frame = function (scene, camera, drawGun, time, wantPip, soft) {
    Post.resize();
    R.setRenderTarget(rtScene); R.clear(); R.render(scene, camera);
    pipTex = null;
    Post.lens.on = false;   // (put again by weapons.js render while a scope's lens is drawn)
    if (wantPip) {
      const size = pipSz();
      if (!rtPip || pipSize !== size) { if (rtPip) rtPip.dispose(); rtPip = hdr(size, size); pipSize = size; }
      mPip.uniforms.tScene.value = rtScene.texture; mPip.uniforms.part.value.set(size / W, size / H); draw(mPip, rtPip); pipTex = rtPip.texture;
    }
    let gunOn = false;
    if (drawGun) {
      R.setRenderTarget(rtGun); R.getClearColor(col); const a = R.getClearAlpha();
      R.setClearColor(0x000000, 0); R.clear(); R.setClearColor(col, a);
      drawGun(R); gunOn = true;
    }
    post(camera, gunOn, time || 0, false, soft);
    R.setRenderTarget(null);
  };
})();
