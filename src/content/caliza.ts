import type { Content } from "./types";

// caliza — arquitectura vertical e interiorismo. Una ciudad frente al agua, trazada en 3D desde la orilla opuesta:
// a street grid of towers (every lot its own footprint, setbacks, crown, facade and lamps), a quay with trees, a
// suspension bridge over the open water to the left, haze between the rows. At night every lit window, the lamps
// along the quay and the bridge's pearls, drawn out on the water; then the same skyline at sunrise, gold on the
// faces that look at the low sun, blue shade on the rest, long shadows from tower to tower (a shadow map, drawn
// once), the sky in the glass. The water reflects both by tracing the mirrored ray off its ripples.

// What the shadow map and the picture share: the lie of the land, and the building on every lot.
const COMMON = /* glsl */ `
// The camera stands on the opposite bank, 6 m above the water, with a long lens; the horizon is shifted down (a
// shift lens), so every vertical stays vertical. World: x to the right, y up, z away from the camera, in metres.
const float F = 1.75;        // focal length, in picture heights
const float HOR = -0.13;     // where the horizon sits in the picture
const vec3 CAM = vec3(0.0, 6.0, 0.0);
const float ZQ = 880.0;      // the quay wall across the water
const float XL = -300.0;     // the city's left bank: open water beyond it, and the bridge
const float QH = 3.6;        // the quay's height above the water
const float RAIL = 1.1;      // its parapet
const float ZC0 = 905.0;     // the city starts here
const float ZC1 = 2950.0;    // and is traced as far as here
const float CS = 54.0;       // one lot of the street grid
const float HMAX = 320.0;    // no roof is higher
const vec2 GC = vec2(0.84726, 0.53119); // the street grid is turned 32° from the bank: every tower shows two faces
const vec3 SUN = vec3(0.9848, 0.1392, 0.1035); // low, off the right edge: it rakes the faces that look right
const vec3 SUNCOL = vec3(1.0, 0.52, 0.19) * 3.9;
const vec2 SUP1 = vec2(15.0, 19.0), SUP2 = vec2(14.0, 29.0), SUP3 = vec2(17.0, 16.0); // the lots of the three tallest
const float ZB = 1900.0;     // the bridge's plane
const float BT1 = -470.0, BT2 = -900.0, BDECK = 40.0, BTOP = 126.0; // its towers, deck and tower tops
const vec2 MAP0 = vec2(200.0, 480.0), MAPS = vec2(2680.0, 2200.0); // the stretch of the street grid the shadow map covers

// smoothstep whose edges may run downhill (the built-in one is undefined then)
float sstep(float a, float b, float x) { float t = clamp((x - a) / (b - a), 0.0, 1.0); return t * t * (3.0 - 2.0 * t); }
vec2 toG(vec2 w) { return vec2(GC.x * w.x + GC.y * w.y, -GC.y * w.x + GC.x * w.y); } // world → street grid
vec2 toW(vec2 g) { return vec2(GC.x * g.x - GC.y * g.y, GC.y * g.x + GC.x * g.y); }

// ---------------------------------------------------------------- the city
struct Bld { vec2 c; vec2 s0; vec2 s1; vec2 s2; vec2 s3; vec2 s4; vec2 o2; vec2 o3; vec2 o4; float h0; float h1; float h2; float h3; float h4; };

// How tall the city wants to be at a point: a downtown in the middle, a lower cluster to the right, low along the water
float envelope(vec2 w) {
  vec2 a = (w - vec2(50.0, 1400.0)) / vec2(270.0, 400.0);
  vec2 b = (w - vec2(600.0, 1500.0)) / vec2(200.0, 330.0);
  vec2 c = (w - vec2(-140.0, 2100.0)) / vec2(200.0, 400.0);
  float e = 40.0 + 180.0 * exp(-dot(a, a)) + 105.0 * exp(-dot(b, b)) + 85.0 * exp(-dot(c, c));
  return mix(26.0 + 0.3 * e, e, smoothstep(ZQ + 20.0, ZQ + 300.0, w.y)) * (0.6 + 0.4 * smoothstep(XL, XL + 240.0, w.x));
}

// The building on a lot: its height (0: none), its random numbers, and the lot it is filed under: now and then
// two lots side by side carry one long building (r.w = -1), filed under the first.
float cellH(vec2 id, out vec4 r, out vec2 cid) {
  cid = id;
  float wide = 0.0;
  vec2 pr = vec2(floor(id.x * 0.5) * 2.0, id.y);
  bool sup = pr == vec2(floor(SUP1.x * 0.5) * 2.0, SUP1.y) || pr == vec2(floor(SUP2.x * 0.5) * 2.0, SUP2.y) || pr == vec2(floor(SUP3.x * 0.5) * 2.0, SUP3.y);
  if (!sup && hash(pr + vec2(411.0, 23.0)) < 0.17) {
    vec2 pc = toW((pr + vec2(1.0, 0.5)) * CS);
    if (pc.y > ZC0 + 52.0 && pc.x > XL + 60.0) { cid = pr; wide = 1.0; }
  }
  vec2 wc = toW((cid + vec2(0.5 + 0.5 * wide, 0.5)) * CS);
  r = vec4(hash3(cid + vec2(31.0, 57.0)), -wide);
  if (wc.y < ZC0 + 34.0 || wc.y > ZC1 - 40.0 || wc.x < XL + 36.0) return 0.0;
  float h = envelope(wc) * (0.36 + 0.64 * pow(r.x, 1.5));
  if (wide > 0.5) h = min(h, 150.0);
  if (r.y < 0.05) h = 8.0;
  if (id == SUP1) { h = 270.0; r.w = 1.0; }
  if (id == SUP2) { h = 214.0; r.w = 2.0; }
  if (id == SUP3) { h = 160.0; r.w = 3.0; }
  return max(h, 8.0);
}

// Its shape: up to three stacked boxes (podium, shaft, upper tier) and a crown (a plant room or a spire)
void cellShape(vec2 id, float h, vec4 r, out Bld b) {
  vec3 q = hash3(id + vec2(17.0, 91.0)), w = hash3(id + vec2(-53.0, 29.0));
  float tall = smoothstep(50.0, 170.0, h);
  vec2 s = CS * (mix(vec2(0.31), vec2(0.25), tall) + 0.14 * q.xy);
  if (q.z < 0.3 && h > 25.0) { if (w.x < 0.5) s.x *= 0.62; else s.y *= 0.62; }
  bool wide = r.w < -0.5;
  if (wide) s = CS * vec2(0.60 + 0.3 * q.x, 0.2 + 0.2 * q.y);
  float kind = floor(r.z * 4.0); // 0 plain, 1 on a podium, 2 with a setback, 3 stepped
  if (h < 45.0) kind = 0.0;
  float ck = hash(id + vec2(203.0, 11.0));
  if (r.w > 0.5) {
    w.yz = vec2(0.5);
    if (r.w < 1.5) { s = vec2(16.0); kind = 3.0; ck = 0.6; q.x = 0.3; }
    else if (r.w < 2.5) { s = vec2(12.5, 17.0); kind = 0.0; ck = 0.2; }
    else { s = vec2(17.0, 15.0); kind = 2.0; ck = 0.2; }
  }
  b.c = (id + (wide ? vec2(1.0, 0.5) : vec2(0.5))) * CS + (w.yz - 0.5) * 2.0 * (CS * 0.47 * (wide ? vec2(2.0, 1.0) : vec2(1.0)) - s);
  b.s0 = s; b.s1 = s; b.s2 = s; b.h0 = h; b.h1 = h; b.h2 = h; b.o2 = vec2(0.0);
  if (kind == 1.0) { b.h0 = 10.0 + 20.0 * q.z; b.s1 = s * (0.68 + 0.2 * w.x); b.s2 = b.s1; }
  else if (kind == 2.0) {
    b.h0 = h * (0.5 + 0.3 * q.z); b.h1 = b.h0; b.s2 = s * (0.58 + 0.3 * w.xy);
    if (wide) b.s2.x = s.x * (0.3 + 0.25 * w.x); // a tower at one end of a long base
    b.o2 = (s - b.s2) * sign(w.yz - 0.5) * step(0.4, w.x);
  }
  else if (kind == 3.0) { b.h0 = h * 0.56; b.s1 = s * 0.8; b.h1 = h * 0.82; b.s2 = s * 0.6; }
  b.s3 = b.s2 * 0.3; b.h3 = h; b.o3 = b.o2;
  // a lift overrun or a tank on most roofs
  b.s4 = 2.0 + 3.5 * vec2(q.z, w.x); b.h4 = h + 2.5 + 3.0 * q.x; b.o4 = b.o2 + (b.s2 - b.s4) * (vec2(w.z, q.y) - 0.5) * 1.7;
  if (h < 14.0 || hash(id + vec2(7.0, 401.0)) < 0.3) b.h4 = h;
  // the crown: a plant room set back from the edge, a mast, or two more steps
  if (ck < 0.4) { b.s3 = b.s2 * (0.3 + 0.25 * q.x); b.h3 = h + 3.5 + 4.0 * q.y; b.o3 = b.o2 + (b.s2 - b.s3) * (w.zx - 0.5) * 1.2; }
  else if (ck < 0.7 && h > 80.0) { b.s3 = vec2(0.7 + h * 0.003); b.h3 = h * (1.10 + 0.08 * q.x); }
  else if (ck > 0.7 && ck < 0.86 && h > 60.0) { b.s3 = b.s2 * 0.7; b.h3 = h + 3.0 + 0.035 * h; b.s4 = b.s2 * 0.4; b.o4 = b.o2; b.h4 = b.h3 + 3.0 + 0.035 * h; }
  if (r.w > 0.5) { b.h4 = h; if (ck > 0.5) { b.s3 = vec2(4.2); b.h3 = h + 14.0; b.s4 = vec2(0.85); b.o4 = b.o2; b.h4 = h + 42.0; } } // the tallest carries a mast on a plinth
}

`;

const SHADOWS = /* glsl */ `
// The shadow map: for every spot of the city's plan, the height up to which the buildings toward the sun shade it.
// One walk along the sun's direction per spot, once; the pictures only look the height up.
float shadeOf(vec2 o, vec2 inv, vec2 c, vec2 s, float top, float tanE) {
  vec2 t0 = (c - s - o) * inv, t1 = (c + s - o) * inv;
  vec2 tn = min(t0, t1), tf = max(t0, t1);
  float a = max(tn.x, tn.y), z = min(tf.x, tf.y);
  return a < z && a > 0.0 ? top - tanE * a : 0.0;
}
vec4 map(vec2 uv) {
  vec2 o = MAP0 + uv * MAPS, d = normalize(toG(SUN.xz));
  float tanE = SUN.y / length(SUN.xz);
  vec2 inv = 1.0 / d;
  vec2 cell = floor(o / CS), sg = sign(d);
  vec2 tD = CS * abs(inv), tM = ((cell + max(sg, 0.0)) * CS - o) * inv;
  float t = 0.0, H = 0.0;
  for (int i = 0; i < 96; i++) {
    float cap = cell == SUP1 || cell == SUP2 || cell == SUP3 ? 340.0 : envelope(toW((cell + 0.5) * CS)) * 1.5 + 14.0;
    if (cap - tanE * t > H) {
      vec4 r; vec2 lot;
      float h = cellH(cell, r, lot);
      if (h > 0.0) {
        Bld b; cellShape(lot, h, r, b);
        H = max(H, shadeOf(o, inv, b.c, b.s0, b.h0, tanE));
        H = max(H, shadeOf(o, inv, b.c, b.s1, b.h1, tanE));
        H = max(H, shadeOf(o, inv, b.c + b.o2, b.s2, b.h2, tanE));
        H = max(H, shadeOf(o, inv, b.c + b.o3, b.s3, b.h3, tanE));
        H = max(H, shadeOf(o, inv, b.c + b.o4, b.s4, max(b.h4, b.h2), tanE));
      }
    }
    t = min(tM.x, tM.y);
    if (340.0 - tanE * t < H) break;
    vec2 m = step(tM.xy, tM.yx);
    cell += m * sg; tM += m * tD;
  }
  return vec4(H, 0.0, 0.0, 1.0);
}
`;

const SCENE = /* glsl */ `
uint gU; // a random stream per ray
float rnd() { gU = pcg(gU); return float(gU) / 4294967296.0; }
vec2 gSpread; // how far the water smears a point of light (an angle; 0 for a ray straight from the camera)
float gGlint; // and how the ripples break that smear up into glints (1 on average)
vec3 gRd;     // the ray before the water's finest ripples shook it

// How much of the stretch w around x lies inside a repeating slot (period 1, open for "duty"): a window grid that
// can't shimmer, however small it gets.
float pulse(float x, float duty, float w) {
  w = max(w, 1e-4);
  float a = x - 0.5 * w, b = x + 0.5 * w;
  return ((floor(b) * duty + min(fract(b), duty)) - (floor(a) * duty + min(fract(a), duty))) / w;
}
// The same for one edge: 1 above e
float edge(float x, float e, float w) { return clamp((x - e) / max(w, 1e-4) + 0.5, 0.0, 1.0); }

// ---------------------------------------------------------------- sky
vec3 skyBase(vec3 rd) {
  float e = clamp(rd.y, 0.0, 1.0);
  float sa = dot(normalize(rd.xz), normalize(SUN.xz)) * 0.5 + 0.5; // 1 toward the sun's side
  if (uDay > 0.5) {
    vec3 c = mix(vec3(0.075, 0.175, 0.40), vec3(0.03, 0.08, 0.24), smoothstep(0.08, 0.7, e));
    c = mix(c, mix(vec3(0.30, 0.40, 0.50), vec3(0.62, 0.56, 0.42), sa * sa), exp(-e * 7.0) * 0.75); // a pale band over the horizon
    vec3 hor = mix(vec3(0.74, 0.52, 0.44), vec3(1.6, 0.9, 0.42), sa * sa * sa);
    c = mix(c, hor, exp(-e * 16.0));
    float mu = max(dot(rd, SUN), 0.0);
    return c + vec3(1.0, 0.5, 0.2) * 0.35 * pow(mu, 5.0);
  }
  vec3 c = mix(vec3(0.012, 0.024, 0.066), vec3(0.0025, 0.006, 0.02), smoothstep(0.0, 0.45, e));
  float front = smoothstep(-0.3, 0.8, normalize(rd.xz).y);
  float town = exp(-pow((rd.x / max(rd.z, 0.1) - 0.08) * 2.2, 2.0)); // brightest over downtown
  c += vec3(0.150, 0.078, 0.036) * exp(-e * 13.0) * (0.3 + 0.7 * front * (0.4 + 0.6 * town));
  c += vec3(0.016, 0.020, 0.044) * exp(-e * 4.0) * front * (0.4 + 0.6 * town);
  return c;
}

// The sun's own glare, as glass throws it back
vec3 sunGlare(vec3 rd) {
  float mu = max(dot(rd, SUN), 0.0);
  return vec3(1.0, 0.70, 0.42) * (0.7 * pow(mu, 14.0) + 3.0 * pow(mu, 90.0)) + vec3(1.0, 0.8, 0.6) * 30.0 * smoothstep(0.9998, 0.99995, mu);
}

vec3 sky(vec3 rd) {
  vec3 c = skyBase(rd);
  float e = max(rd.y, 0.0);
  vec3 haze = skyBase(normalize(vec3(rd.x, 0.02, rd.z)));
  // clouds: thin streaks low over the horizon, lit from the sun's side
  vec2 uv = rd.xz / (e + 0.11);
  vec2 q = uv * vec2(0.22, 0.95) + vec2(4.3, 1.7);
  float d = tfbm(q, 5), d2 = tfbm(q + vec2(0.05, -0.02), 4);
  float cov = smoothstep(0.46, 0.74, d + 0.10 * tnoise(uv * 0.07)) * smoothstep(0.0, 0.03, e) * sstep(0.20, 0.08, e);
  float lit = clamp((d - d2) * 9.0 + 0.5, 0.0, 1.0);
  vec3 cc;
  if (uDay > 0.5) cc = mix(vec3(0.22, 0.25, 0.40), vec3(1.25, 0.66, 0.40), lit * (0.5 + 0.5 * exp(-e * 5.0))) * (0.8 + 0.4 * d);
  else cc = mix(vec3(0.008, 0.010, 0.02), vec3(0.085, 0.045, 0.034), exp(-e * 7.0)) * (0.6 + 0.8 * d);
  cc = mix(cc, haze, exp(-e * 16.0));
  if (uDay < 0.5) {
    vec2 sp = rd.xy / rd.z * 300.0, si = floor(sp);
    vec3 sh = hash3(si);
    float star = step(0.992, sh.x) * sstep(0.4, 0.0, length(fract(sp) - 0.25 - 0.5 * sh.yz));
    c += star * (0.006 + 0.16 * sh.y * sh.y * sh.y) * smoothstep(0.16, 0.36, e) * mix(vec3(1.0, 0.85, 0.7), vec3(0.75, 0.87, 1.0), sh.z);
  }
  c = mix(c, cc, cov * 0.8);
  // the far shore: a low ridge, almost lost in the haze; at night a few lights along it
  float az = atan(rd.x, rd.z);
  float ridge = 0.003 + 0.011 * fbm(vec2(az * 9.0, 3.0), 4);
  float in_ = sstep(ridge, ridge - 0.0009, rd.y);
  vec3 land = uDay > 0.5 ? mix(haze, vec3(0.20, 0.24, 0.36), 0.32) : mix(haze, vec3(0.004, 0.004, 0.008), 0.6);
  if (uDay < 0.5) {
    vec2 lp = vec2(az * 2400.0, rd.y * 2400.0), li = floor(lp);
    vec3 lh = hash3(li);
    land += step(0.93, lh.x) * step(rd.y, 0.005) * sstep(0.5, 0.1, length(fract(lp) - 0.5)) * mix(vec3(1.0, 0.6, 0.25), vec3(0.8, 0.9, 1.0), step(0.85, lh.y)) * lh.z * lh.z * 0.5;
  }
  return mix(c, land, in_);
}

void box(vec3 o, vec3 inv, vec3 lo, vec3 hi, float id, inout float tb, inout vec3 nb, inout float pb) {
  vec3 t0 = (lo - o) * inv, t1 = (hi - o) * inv;
  vec3 tn = min(t0, t1), tf = max(t0, t1);
  float a = max(max(tn.x, tn.y), tn.z), z = min(min(tf.x, tf.y), tf.z);
  if (a < z && a > 1e-3 && a < tb) { tb = a; pb = id; nb = tn.x >= a ? vec3(1.0, 0.0, 0.0) : tn.z >= a ? vec3(0.0, 0.0, 1.0) : vec3(0.0, 1.0, 0.0); }
}

// Walks a ray through the lots (in the grid's own frame) and returns the distance to the first wall, or -1
float trace(vec3 ro, vec3 rd, float t0, float t1, out vec3 nrm, out vec2 cid, out float part) {
  vec3 o = vec3(toG(ro.xz), ro.y).xzy, d = vec3(toG(rd.xz), rd.y).xzy;
  d += 1e-6 * (1.0 - abs(sign(d)));
  vec3 inv = 1.0 / d;
  float t = max(t0, 0.0);
  vec2 cell = floor((o.xz + d.xz * t) / CS), sg = sign(d.xz);
  vec2 tD = CS * abs(inv.xz), tM = ((cell + max(sg, 0.0)) * CS - o.xz) * inv.xz;
  int steps = uQuality > 0.5 ? 100 : 72;
  for (int i = 0; i < steps; i++) {
    float tE = min(tM.x, tM.y);
    float yLo = o.y + d.y * (d.y > 0.0 ? t : tE);
    // first a cheap bound on how tall anything here can be; only under it is the lot worked out
    float cap = cell == SUP1 || cell == SUP2 || cell == SUP3 ? 340.0 : envelope(toW((cell + 0.5) * CS)) * 1.5 + 14.0;
    vec4 r;
    vec2 lot;
    float h = yLo < cap ? cellH(cell, r, lot) : 0.0;
    if (h > 0.0 && yLo < h * 1.2 + 10.0) {
      Bld b; cellShape(lot, h, r, b);
      float tb = 1e9, pb = -1.0; vec3 nb = vec3(0.0);
      box(o, inv, vec3(b.c.x - b.s0.x, -5.0, b.c.y - b.s0.y), vec3(b.c.x + b.s0.x, b.h0, b.c.y + b.s0.y), 0.0, tb, nb, pb);
      box(o, inv, vec3(b.c.x - b.s1.x, -5.0, b.c.y - b.s1.y), vec3(b.c.x + b.s1.x, b.h1, b.c.y + b.s1.y), 1.0, tb, nb, pb);
      vec2 c2 = b.c + b.o2, c3 = b.c + b.o3;
      box(o, inv, vec3(c2.x - b.s2.x, -5.0, c2.y - b.s2.y), vec3(c2.x + b.s2.x, b.h2, c2.y + b.s2.y), 2.0, tb, nb, pb);
      box(o, inv, vec3(c3.x - b.s3.x, b.h2 - 1.0, c3.y - b.s3.y), vec3(c3.x + b.s3.x, b.h3, c3.y + b.s3.y), 3.0, tb, nb, pb);
      vec2 c4 = b.c + b.o4;
      box(o, inv, vec3(c4.x - b.s4.x, b.h2 - 1.0, c4.y - b.s4.y), vec3(c4.x + b.s4.x, max(b.h4, b.h2), c4.y + b.s4.y), 4.0, tb, nb, pb);
      if (pb >= 0.0) { nrm = -sign(d) * nb; cid = lot; part = pb; return tb; }
    }
    t = tE;
    if (t > t1 || (d.y > 0.0 && o.y + d.y * t > HMAX)) break;
    vec2 m = step(tM.xy, tM.yx);
    cell += m * sg; tM += m * tD;
  }
  return -1.0;
}

// Limestone, brick, concrete, dark granite, white terracotta, sandstone
vec3 stone(float k) {
  k = floor(k * 6.0);
  return k < 1.0 ? vec3(0.66, 0.61, 0.52) : k < 2.0 ? vec3(0.42, 0.19, 0.11) : k < 3.0 ? vec3(0.42, 0.42, 0.41)
       : k < 4.0 ? vec3(0.15, 0.15, 0.16) : k < 5.0 ? vec3(0.78, 0.76, 0.72) : vec3(0.52, 0.37, 0.23);
}
// What a curtain wall's frame and panels are made of: dark steel, bronze, aluminium, white enamel
vec3 metal(float k) {
  return k < 0.3 ? vec3(0.07) : k < 0.55 ? vec3(0.26, 0.17, 0.09) : k < 0.8 ? vec3(0.46, 0.47, 0.48) : vec3(0.70, 0.69, 0.66);
}

// The air a ray crosses before it reaches something d metres into the scene, y metres up
vec3 air(vec3 col, float d, float y, vec3 hazeC) {
  d = max(d, 0.0);
  if (uDay > 0.5) {
    // each row of the city a little lighter and bluer than the one before it, the last ones all but gone
    float f = 1.0 - exp(-(3.0e-4 * d + 2.4e-7 * d * d) * mix(1.0, 0.55, smoothstep(0.0, 260.0, y)));
    col = mix(col, mix(hazeC, vec3(0.44, 0.52, 0.68), 0.6) * 0.92, f);
    // and a thin warm haze lying at the city's foot, just above the quay
    float low = 0.4 * exp(-max(y - QH, 0.0) / 15.0) * (1.0 - exp(-d * 4e-3));
    return mix(col, mix(vec3(0.70, 0.52, 0.44), vec3(0.95, 0.64, 0.40), hazeC.r - hazeC.b), low);
  }
  float dens = mix(1.0, 0.4, smoothstep(0.0, 260.0, y)) + 0.9 * exp(-max(y, 0.0) / 14.0);
  return mix(col, vec3(0.058, 0.036, 0.034) * (0.55 + 0.45 * min(dens, 1.0)), 1.0 - exp(-(d + 850.0) * dens * 1.8e-4));
}

// The colour of a wall where a ray met it
vec3 shade(vec3 ro, vec3 rd, float t, vec3 n, vec2 id, float part) {
  vec4 r; vec2 lot; float h = cellH(id, r, lot); Bld b; cellShape(id, h, r, b);
  vec3 pos = ro + rd * t;
  vec2 g = toG(pos.xz);
  vec2 tc = b.c, ts = b.s0; float top = b.h0;
  if (part > 0.5) { ts = b.s1; top = b.h1; }
  if (part > 1.5) { tc = b.c + b.o2; ts = b.s2; top = b.h2; }
  if (part > 2.5) { tc = b.c + b.o3; ts = b.s3; top = b.h3; }
  if (part > 3.5) { tc = b.c + b.o4; ts = b.s4; top = b.h4; }
  bool xf = abs(n.x) > 0.5;
  float u = xf ? g.y - tc.y : g.x - tc.x, hw = xf ? ts.y : ts.x;
  float v = pos.y - QH;
  vec3 nW = vec3(toW(n.xz), n.y).xzy;
  vec3 tU = xf ? vec3(toW(vec2(0.0, 1.0)), 0.0).xzy : vec3(toW(vec2(1.0, 0.0)), 0.0).xzy;
  float faceK = (xf ? 0.0 : 2.0) + (n.x + n.z > 0.0 ? 1.0 : 0.0);
  float bseed = id.x * 31.0 + id.y * 17.0;

  vec3 s1 = hash3(id + vec2(5.0, 133.0)), s2 = hash3(id + vec2(-9.0, 311.0)), s3 = hash3(id + vec2(77.0, -45.0));
  float style = floor(s1.x * 5.0); // 0 curtain wall, 1 punched windows in masonry, 2 ribbon windows, 3 piers, 4 a framed grid
  if (h > 130.0 && s1.x > 0.3) style = s1.x > 0.75 ? 4.0 : s1.x > 0.5 ? 3.0 : 0.0;
  if (h < 40.0 && s1.x < 0.7) style = 1.0;
  if (r.w > 0.5) style = r.w < 1.5 ? 3.0 : r.w < 2.5 ? 0.0 : 4.0;
  float bay = 1.5, fh = 3.9, mu = 0.04, sill = 0.27, head = 1.0, spGlass = step(s2.z, 0.45), depth = 0.08;
  vec3 wallA = metal(s2.y), wallB = metal(fract(s2.y * 3.0 + 0.2));
  if (style == 1.0) { bay = 2.4 + s2.x; fh = 3.3 + 0.3 * s2.y; mu = 0.22 + 0.08 * s2.z; sill = 0.3; head = 0.85; spGlass = 0.0; wallA = stone(s3.x); wallB = wallA; depth = 0.3; }
  else if (style == 2.0) { bay = 1.6; fh = 3.7; mu = 0.035; sill = 0.42; head = 0.96; spGlass = 0.0; wallB = stone(s3.x); wallA = wallB * 0.5; depth = 0.12; }
  else if (style == 3.0) { bay = 2.2 + 0.8 * s2.x; fh = 3.8; mu = 0.2 + 0.08 * s2.z; sill = 0.3; head = 1.0; spGlass = 0.0; wallA = stone(s3.x); wallB = mix(vec3(0.07), wallA * 0.5, s2.y); depth = 0.55; }
  else if (style == 4.0) { bay = 3.0; fh = 4.0; mu = 0.06; sill = 0.1; head = 0.94; spGlass = 0.0; wallA = mix(vec3(0.70, 0.70, 0.68), vec3(0.11), step(0.5, s2.y)); wallB = wallA; depth = 0.3; }
  if (r.w > 0.5 && r.w < 1.5) { wallA = vec3(0.62, 0.57, 0.50); wallB = vec3(0.10, 0.09, 0.08); bay = 2.6; mu = 0.24; }
  float f0 = style == 1.0 || style == 3.0 ? 0.045 : 0.10 + 0.24 * s3.y; // plain glass in masonry, coated glass in curtain walls
  float ck = hash(id + vec2(203.0, 11.0));
  vec3 crownC = (ck > 0.7 && ck < 0.86) || r.w > 0.5 ? wallA : mix(vec3(0.20, 0.205, 0.215), wallA, 0.5) * 0.8;
  vec3 tint = s3.z < 0.3 ? vec3(0.55, 0.76, 1.0) : s3.z < 0.5 ? vec3(0.62, 0.92, 0.84) : s3.z < 0.65 ? vec3(1.0, 0.78, 0.52) : vec3(0.85, 0.93, 1.0);

  // the grid of bays and floors on this face
  float nbay = max(1.0, floor(2.0 * hw / bay + 0.5)), bw = 2.0 * hw / nbay;
  float ub = (u + hw) / bw, bi = floor(ub), fu = fract(ub);
  float vf = v / fh, fi = floor(vf), fv = fract(vf);
  float fp = 0.8 * t / (F * R.y);
  float cosv = max(abs(dot(rd, nW)), 0.25);
  // seen in the water, a wall is smeared (mostly up and down): its pattern is averaged over that stretch
  float fpu = fp / cosv + 0.5 * gSpread.x * t, fpv = fp + 0.5 * gSpread.y * t;
  float wu = fpu / bw, wv = fpv / fh;
  float smear = smoothstep(0.35, 1.6, wv);
  float cu = pulse(ub - mu, 1.0 - 2.0 * mu, wu), cv = pulse(vf - sill, head - sill, wv);
  bool crown = part > 2.5;
  bool masonry = style == 1.0 || style == 3.0;
  float para = edge(pos.y, top - 1.3, fp);                                 // the parapet
  float corner = 1.0 - edge(hw - abs(u), masonry ? 0.7 : 0.18, fp / cosv); // the corner pier
  float mechN = 18.0 + floor(s2.z * 10.0);
  float mech = h > 90.0 ? pulse((fi + floor(s2.x * mechN)) / mechN, 1.0 / mechN, 1e-3) : 0.0; // a plant floor now and then
  float blank = masonry && h > 20.0 && r.w < 0.5 && hash(vec2(faceK + bseed, 5.0)) < 0.09 ? 1.0 : 0.0; // a wall without windows
  float lobby = (1.0 - edge(v, h > 60.0 ? 9.0 : 5.0, fp)) * (masonry ? step(0.5, s1.z) : 1.0); // a lobby, or shops along the street
  cu *= (1.0 - para) * (1.0 - corner) * (1.0 - blank);
  cv = mix(cv, 1.0, lobby * 0.9) * (1.0 - mech);

  // which room this is, and whether its light is on
  bool office = !masonry;
  float rb = office ? floor(1.0 + s2.x * 3.0) : s2.x < 0.4 ? 2.0 : 1.0;
  float room = floor((bi + floor(hash(vec2(fi, bseed + 9.0)) * rb)) / rb);
  vec3 wr = hash3(vec2(room + faceK * 57.0, fi) + id * 13.0);
  vec3 wr1 = hash3(vec2(bi + faceK * 57.0, fi) + id * 7.0 + 300.0);
  float fl = hash(vec2(fi, bseed + 3.0));
  float lf = 0.05 + 0.42 * s1.y * s1.y;
  if (s1.z < 0.14) lf = 0.012;
  // homes: lit rooms come in patches, never an even scatter; a stair's windows burn all the way up
  float patchy = tnoise(vec2(bi * 0.17 + bseed, fi * 0.13 + faceK * 7.0)) * (0.5 + tnoise(vec2(bi * 0.6 + faceK * 3.0, fi * 0.5 + bseed)));
  float th = min(lf * (0.04 + 5.0 * patchy * patchy), 1.0);
  bool stair = !office && hash(vec2(bi + faceK * 57.0, bseed + 40.0)) < 0.04;
  float lit = stair ? 1.0 : step(wr.x, th), litMean = th + 0.04;
  bool whole = false;
  if (office) {
    // offices: stretches of a floor left on, most floors dark, one now and then lit from end to end
    th = min(lf * (0.25 + 2.2 * tnoise(vec2(bi * 0.21 + fl * 91.0, fi * 0.45 + bseed))), 1.0);
    lit = step(wr.x, th);
    whole = fl > 0.962;
    if (fl < 0.3 - 0.25 * lf) lit = 0.0; else if (whole) lit = step(wr.x, 0.93);
    litMean = (0.675 + 0.25 * lf) * min(lf * (0.25 + 2.2 * tnoise(vec2(bi * 0.21, v * 0.02 + bseed))), 1.0) + 0.035;
  }
  // every building has its own kind of lamp; a third of its rooms have something else
  float fam = floor(s3.x * 5.0);
  vec3 fa = fam < 1.0 ? vec3(1.0, 0.56, 0.22) : fam < 2.0 ? vec3(1.0, 0.74, 0.45) : fam < 3.0 ? vec3(1.0, 0.87, 0.68) : fam < 4.0 ? vec3(0.76, 0.88, 1.0) : vec3(0.80, 0.98, 0.78);
  if (!office && fam > 2.5) fa = vec3(1.0, 0.68, 0.38);
  vec3 other = wr.y < 0.45 ? vec3(1.0, 0.60, 0.26) : wr.y < 0.72 ? vec3(1.0, 0.85, 0.64) : wr.y < 0.88 ? vec3(0.70, 0.85, 1.0) : office ? vec3(0.72, 1.0, 0.82) : vec3(0.40, 0.56, 1.0);
  vec3 lamp = mix(fa, other, step(0.66, fract(wr.y * 9.0)));
  if (whole) lamp = fl > 0.98 ? vec3(0.80, 0.90, 1.0) : vec3(1.0, 0.86, 0.66);
  if (smear > 0.0) { // the same in the water: the column's average, a little uneven from bay to bay
    lit = mix(lit, litMean * (0.5 + hash(vec2(bi + faceK * 57.0, bseed))), smear);
    lamp = mix(lamp, mix(fa, vec3(0.95, 0.74, 0.50), 0.32), smear);
  }
  float bz = fract(wr.z * 13.0 + wr.y);
  float bri = 0.12 + 1.6 * bz * bz * bz + 2.6 * step(0.965, bz); // most rooms dim, a few glaring
  if (whole) bri = 0.5 + 0.3 * fl;
  if (stair) bri = 0.3;
  float inner = (0.5 + 0.5 * fv) * (0.7 + 0.6 * wr1.x);
  if (wr1.y < 0.4) inner = fv > 1.0 - (0.3 + 0.6 * wr1.z) * (head - sill) ? 0.75 : 0.45 * inner; // a blind part of the way down
  else if (!office && wr1.z > 0.72) inner *= step(fu, 0.5 + 0.4 * (wr1.x - 0.5));               // or a curtain half drawn
  bri = mix(bri, 0.62, smear); inner = mix(inner, 0.66, smear);
  vec3 glow = lamp * bri * inner * lit * mix(1.0, gGlint * 1.3, smear);
  if (lobby > 0.0) {
    float shop = hash(vec2(floor(bi / 3.0), bseed + faceK));
    glow = mix(glow, mix(vec3(1.0, 0.62, 0.30), vec3(1.0, 0.82, 0.60), shop) * (masonry ? 0.5 : 1.0) * (0.2 + 0.8 * wr1.x * wr1.x) * (0.45 + 0.55 * fv) * step(0.45, shop) * step(0.25, s1.z), lobby);
  }

  // the glass: a mirror of the sky, each pane a little out of true, and of the buildings that stand in front
  float askew = wr1.y > 0.96 ? 4.0 : 1.0; // a window left open
  vec3 pn = normalize(nW + tU * (wr1.x - 0.5) * 0.035 * askew + vec3(0.0, 1.0, 0.0) * (wr1.z - 0.5) * 0.05 * askew);
  vec3 rr = reflect(rd, pn);
  rr.y = abs(rr.y) * 2.2 + 0.012; // leaned back a little: the glass runs from the bright horizon at its foot to deep blue at its top
  rr = normalize(rr);
  float fres = f0 + (1.0 - f0) * pow(1.0 - clamp(dot(-rd, nW), 0.0, 1.0), 5.0);
  vec3 env = skyBase(rr);
  vec3 glare = uDay > 0.5 ? sunGlare(rr) : vec3(0.0);
  float inland = smoothstep(ZQ + 60.0, ZQ + 320.0, pos.z);
  float nbx = u / 16.0 + bseed + faceK * 3.0;
  float nbh = h * (0.25 + 0.95 * hash(vec2(floor(nbx), 71.0))) * inland;
  float nb = (1.0 - edge(v, nbh, fp * 3.0)) * pulse(nbx - 0.06, 0.88, wu * bw / 16.0);

  vec3 col;
  float grime = 0.78 + 0.44 * tnoise(vec2(u * 0.7 + bseed, v * 0.05)) - 0.12 * hash(vec2(fi, bseed + 21.0));
  float panel = mix(0.9 + 0.2 * wr1.z, 1.0, smear), column = 0.93 + 0.14 * hash(vec2(bi + faceK * 57.0, bseed + 13.0));
  // where the light can't get in: the foot of a tier standing on a roof, under the cornice, low between neighbours, at the street
  float foot = part > 2.5 ? b.h2 : part > 1.5 ? b.h1 : b.h0;
  float ao = part > 0.5 ? 1.0 - 0.55 * exp(-max(pos.y - foot, 0.0) / 4.5) : 1.0;
  ao *= 1.0 - 0.3 * edge(pos.y, top - 3.2, fpv) * (1.0 - edge(pos.y, top - 1.3, fpv));
  ao *= (1.0 - 0.28 * nb) * (0.72 + 0.28 * smoothstep(0.0, 14.0, v));
  if (uDay > 0.5) {
    float ndl = max(dot(nW, SUN), 0.0), sh = 0.0;
    if (ndl > 0.0) {
      // the shadow map: how high the shade of the buildings toward the sun reaches at this spot
      float hs = textureLod(uMap0, (g + n.xz * 0.7 - MAP0) / MAPS, 0.0).r;
      sh = smoothstep(hs - 1.6, hs + 1.6, pos.y);
    }
    vec3 amb = (vec3(0.030, 0.070, 0.185) + 0.05 * skyBase(normalize(nW + vec3(0.0, 0.35, 0.0)))) * (0.5 + 0.5 * smoothstep(0.0, 110.0, v)) * ao;
    amb += SUNCOL * vec3(0.9, 0.8, 0.7) * 0.024 * (1.0 - sh) * tnoise(vec2(g.x + g.y, pos.y * 1.3) * 0.025 + bseed); // light thrown back by the sunlit walls around
    sh *= 0.55 + 0.45 * ao;
    // piers stand proud of the glass: with the sun this low they lay a shadow across each bay
    float su = dot(SUN, tU), sl = depth * abs(su) / max(ndl, 0.08) / bw;
    float rec = su > 0.0 ? pulse(ub - (1.0 - mu - sl), sl, wu) : pulse(ub - mu, sl, wu);
    vec3 light = SUNCOL * ndl * sh + amb, lightIn = SUNCOL * ndl * sh * (1.0 - rec) + amb;
    env = mix(env, vec3(0.05, 0.07, 0.12) + SUNCOL * 0.05 * hash(vec2(floor(nbx), 5.0)), nb) + glare * (0.25 + 0.75 * sh) * (1.0 - nb);
    vec3 pier = wallA * grime * column * light;
    vec3 span = spGlass > 0.5 ? env * tint * fres * 0.45 + vec3(0.02) * lightIn : wallB * grime * panel * lightIn;
    vec3 blind = vec3(0.60, 0.57, 0.52) * lightIn * (masonry ? 0.22 : 0.5) * step(wr1.y, 0.32) * step(1.0 - (0.3 + 0.6 * wr1.z) * (head - sill), fv);
    vec3 inside = vec3(0.022, 0.026, 0.03) * lightIn * (0.5 + wr1.x) + blind + glow * 0.6 * step(wr.x, lf * 0.35);
    vec3 glass = env * tint * fres + inside * (1.0 - fres) + SUNCOL * ndl * sh * 0.03; // the last term: dust on the pane, lit
    // a few panes throw the sun straight back, most of them in one patch of the face
    float hot = smoothstep(0.55, 0.8, tnoise(vec2(u * 0.09 + bseed, v * 0.035)));
    if (!masonry && wr1.y > 0.993 - 0.06 * hot - 0.03 * smear) glass += vec3(1.0, 0.86, 0.62) * 5.0 * sh * step(0.01, ndl);
    vec3 louvre = wallA * 0.5 * light * (0.7 + 0.3 * pulse(v / 0.5, 0.5, fp / 0.5));
    col = mix(pier, mix(mix(span, louvre, mech), glass, cv), cu);
    if (crown) col = crownC * grime * light * (0.75 + 0.25 * pulse(v / 0.7, 0.5, fpv / 0.7));
  } else {
    vec3 amb = (vec3(0.012, 0.018, 0.038) + vec3(0.12, 0.062, 0.024) * exp(-v / 30.0) + vec3(0.024, 0.016, 0.012)) * (0.5 + 0.5 * ao);
    // some crowns are lit from below
    float cl = hash(vec2(bseed, 77.0));
    if (h > 100.0 && cl > 0.5 && part > 1.5) {
      vec3 cc = cl > 0.95 ? vec3(0.45, 0.85, 0.95) : cl > 0.82 ? vec3(0.9, 0.95, 1.0) : vec3(1.0, 0.74, 0.42);
      amb += cc * (crown ? 0.12 : 0.3) * exp(-(b.h2 - min(pos.y, b.h2)) / 14.0) * (crown ? exp(-(pos.y - b.h2) / 12.0) : 1.0);
    }
    if (r.w > 0.5 && r.w < 1.5 && part > 0.5) { // the tallest is floodlit: each setback washes the tier above it
      float foot = part > 2.5 ? b.h2 : part > 1.5 ? b.h1 : b.h0;
      amb += vec3(1.0, 0.78, 0.50) * (part > 2.5 ? 0.9 : 0.55) * exp(-(pos.y - foot) / (part > 3.5 ? 40.0 : 22.0));
    }
    env = mix(env, vec3(0.012, 0.010, 0.010), nb);
    vec3 pier = wallA * grime * column * amb;
    vec3 span = spGlass > 0.5 ? env * tint * fres * 0.45 + vec3(0.03) * amb : wallB * grime * panel * amb;
    vec3 glass = env * tint * fres + vec3(0.04) * amb + glow * mix(vec3(1.0), tint, 0.3);
    vec3 louvre = wallA * 0.5 * amb;
    col = mix(pier, mix(mix(span, louvre, mech), glass, cv), cu);
    if (crown) col = crownC * grime * amb;
    // red lights on the corners of the tall ones
    if (h > 105.0 && !crown && top > b.h2 - 0.1 && pos.y > top - 1.5 && hw - abs(u) < 1.5) col = mix(vec3(1.0, 0.05, 0.03) * 2.2, col, smear);
  }
  return col;
}

// A row of lamps along x in a plane across the view: what a ray sees of them, sharp from the camera or drawn out
// by the water (gSpread). Returns their light; the lamp nearest the ray is at (kx, y).
float lampRow(vec3 ro, float z, float y, float gap, float r0, out float kx) {
  float t = (z - ro.z) / gRd.z;
  vec3 p = ro + gRd * t;
  kx = (floor(p.x / gap) + 0.5) * gap;
  vec2 d = vec2(p.x - kx, p.y - y), s = vec2(r0) + gSpread * t;
  return exp(-0.5 * dot(d / s, d / s)) * r0 * r0 / (s.x * s.y);
}

// The trees along the quay: crowns of four kinds and sizes that overlap into clumps and leave gaps, over low
// shrubs, with the lamp posts standing between them. p is in metres from the quay's top.
// One crown of a row: rr its smallest and largest radius, asp how tall it is for its width, keep how many stand.
void crown(vec2 p, float gap, float seed, vec2 rr, vec2 asp, float keep, float fp, inout float best, inout vec3 nrm) {
  float k = floor(p.x / gap);
  vec3 hr = hash3(vec2(k, seed)), hq = hash3(vec2(k + 31.0, seed + 5.0));
  if (hr.z > keep) return;
  float rad = mix(rr.x, rr.y, hr.y * hr.y);
  vec2 ax = rad * vec2(1.0, mix(asp.x, asp.y, hq.x));
  vec2 c = vec2((k + 0.5) * gap + (hr.x - 0.5) * max(gap - 2.3 * ax.x, 0.0), 1.2 + rad * (0.35 + 0.5 * hq.y) + 0.9 * ax.y);
  vec2 d = (p - c) / ax;
  float trunk = (1.0 - edge(abs(p.x - c.x), 0.1 + 0.035 * rad, fp)) * step(p.y, c.y);
  if (trunk > best) { best = trunk; nrm = vec3(0.0, -0.6, 0.1); }
  float ragged = 0.5 * (tnoise(p * 0.8 + seed * 13.0) - 0.5) + 0.32 * (tnoise(p * 2.4 + seed) - 0.5) + 0.18 * (tnoise(p * 6.5) - 0.5);
  float a = 1.0 - edge((length(d) - 1.0 - ragged) * min(ax.x, ax.y), 0.0, fp);
  if (a > best) { best = a; nrm = vec3(d, hq.z); }
}
// Returns how much of the pixel the trees cover; nrm.xy is where on its crown the leaf sits, nrm.z the crown's own tone.
float trees(vec2 p, float fp, out vec3 nrm) {
  float grove = tnoise(vec2(p.x * 0.019 + 5.0, 1.5)), stand = smoothstep(0.17, 0.36, grove);
  float a = 1.0 - edge(p.y, (0.5 + 2.0 * tnoise(vec2(p.x * 0.31, 7.5))) * smoothstep(0.3, 0.5, tnoise(vec2(p.x * 0.11, 2.5))) + 0.5 * (tnoise(p * 2.3) - 0.5), fp); // shrubs
  nrm = vec3(0.0, 0.1, 0.4);
  if (stand > 0.0) {
    crown(p + vec2(6.0, 0.0), 21.0, 5.0, vec2(6.0, 9.0), vec2(0.7, 1.0), 0.62 * stand, fp, a, nrm);
    crown(p + vec2(3.3, 0.0), 12.0, 8.0, vec2(3.4, 5.4), vec2(0.8, 1.25), 0.8 * stand, fp, a, nrm);
    crown(p + vec2(8.1, 0.0), 9.0, 14.0, vec2(2.6, 4.2), vec2(0.8, 1.3), 0.7 * stand, fp, a, nrm);
    crown(p, 6.5, 3.0, vec2(1.7, 2.9), vec2(0.8, 1.25), 0.7 * stand, fp, a, nrm);
    crown(p + vec2(1.7, 0.0), 6.0, 11.0, vec2(1.1, 1.7), vec2(2.8, 4.2), 0.18 * stand, fp, a, nrm);
  }
  return a;
}

// The bridge: flat in its own plane, seen side-on. Returns how much of the pixel its steel covers.
float bridge(vec2 p, float fp) {
  float x = p.x, y = p.y, a = 0.0;
  // the deck: a truss
  float deck = edge(y, BDECK - 5.5, fp) * (1.0 - edge(y, BDECK, fp));
  float truss = max(max(1.0 - edge(abs(y - BDECK + 0.5), 0.5, fp), 1.0 - edge(abs(y - BDECK + 5.0), 0.5, fp)),
                    1.0 - edge(abs(fract(x / 11.0 + (y - BDECK) / 11.0) - 0.5) * 11.0, 0.45, fp * 1.4));
  a = deck * mix(truss, 1.0, 0.35);
  // the towers and the piers of the approaches
  float tx = min(abs(x - BT1), abs(x - BT2));
  float tw = mix(5.5, 3.6, clamp(y / BTOP, 0.0, 1.0));
  a = max(a, (1.0 - edge(tx, tw, fp)) * (1.0 - edge(y, BTOP, fp)));
  a = max(a, (1.0 - edge(tx, tw + 1.5, fp)) * (1.0 - edge(abs(y - BTOP + 2.0), 2.0, fp)));
  float px = abs(fract(x / 55.0) - 0.5) * 55.0;
  if (x > BT1 + 30.0 || x < BT2 - 30.0) a = max(a, (1.0 - edge(px, 1.6, fp)) * (1.0 - edge(y, BDECK - 3.0, fp)));
  // the cables: a parabola between the towers, straight backstays outside, hangers every 11 m
  float mid = 0.5 * (BT1 + BT2), hspan = 0.5 * (BT1 - BT2);
  float yc = x < BT1 && x > BT2 ? BDECK + 5.0 + (BTOP - BDECK - 6.0) * pow((x - mid) / hspan, 2.0)
           : BTOP - 1.0 - (BTOP - BDECK - 1.0) * min((x > BT1 ? x - BT1 : BT2 - x) / 190.0, 1.0);
  float slope = x < BT1 && x > BT2 ? 2.0 * (BTOP - BDECK - 6.0) * (x - mid) / (hspan * hspan) : (BTOP - BDECK) / 190.0;
  a = max(a, 1.0 - edge(abs(y - yc) / sqrt(1.0 + slope * slope), 0.55, fp));
  float hang = (1.0 - edge(abs(fract(x / 11.0) - 0.5) * 11.0, 0.12, fp)) * step(y, yc) * step(BDECK, y);
  return max(a, hang * 0.9);
}

// Everything a ray can meet above the water
vec3 scene(vec3 ro, vec3 rd) {
  vec3 col; float t = -1.0;
  bool day = uDay > 0.5;
  float tq = (ZQ - ro.z) / rd.z, yq = ro.y + rd.y * tq, xq = ro.x + rd.x * tq;
  vec3 hazeC = skyBase(normalize(vec3(rd.x, 0.02, rd.z)));
  float fpq = tq / (F * R.y);
  if (ro.z < ZQ && xq > XL && yq < QH + RAIL) {
    // the quay wall: stone, darker where the water reaches
    t = tq;
    float course = pulse(yq / 0.75, 0.9, fpq / 0.75) * pulse(xq / 1.9 + 0.5 * floor(yq / 0.75), 0.94, fpq / 1.9);
    vec3 alb = vec3(0.30, 0.28, 0.25) * (0.7 + 0.3 * tnoise(vec2(xq * 0.5, yq * 1.5))) * mix(0.75, 1.0, course) * mix(0.4, 1.0, smoothstep(0.15, 1.1, yq));
    alb = mix(alb, vec3(0.30, 0.29, 0.27) * (0.55 + 0.45 * pulse(xq / 2.2, 0.82, fpq / 2.2)), edge(yq, QH + 0.1, fpq)); // the parapet: a rail between posts
    alb *= 1.0 - 0.5 * (1.0 - edge(abs(yq - QH), 0.12, fpq));
    col = day ? alb * (hazeC * 0.22 + vec3(0.05, 0.085, 0.18)) : alb * (vec3(0.02, 0.014, 0.01) + vec3(0.5, 0.27, 0.10) * exp(-0.5 * pow((xq - (floor(xq / 22.0) + 0.5) * 22.0) / 5.0, 2.0)) * 0.35);
  } else {
    float tg = rd.y < 0.0 ? (QH - ro.y) / rd.y : 1e9;
    vec3 n; vec2 id; float part;
    t = trace(ro, rd, (ZC0 - ro.z) / rd.z, min(tg, (ZC1 - ro.z) / rd.z), n, id, part);
    if (t > 0.0) col = shade(ro, rd, t, n, id, part);
    else if (tg < 1e8) {
      t = tg;
      vec3 gp = ro + rd * tg;
      if (gp.x > XL) { col = day ? vec3(0.05, 0.055, 0.07) : vec3(0.03, 0.018, 0.008); t = min(t, ro.z < ZQ ? 1300.0 : t); } // the promenade, in shade
      else col = skyBase(normalize(vec3(rd.x, 0.02 - rd.y, rd.z))) * 0.8; // far water beyond the bank
    }
    else col = sky(rd);
  }
  // the air between: haze by day, the city's own glow by night
  if (t > 0.0) col = air(col, (ro.z + rd.z * t - 860.0) / max(rd.z, 0.5), ro.y + rd.y * t, hazeC);
  // the bridge, across the open water to the left
  float tb = (ZB - ro.z) / rd.z;
  vec3 pb = ro + rd * tb;
  if (pb.x < XL + 80.0 && pb.y < BTOP + 4.0 && (t < 0.0 || tb < t) && tb > 0.0) {
    float fp = tb / (F * R.y);
    float br = bridge(pb.xy, fp);
    vec3 bc = day ? vec3(0.34, 0.36, 0.40) * (SUNCOL * 0.22 + vec3(0.10, 0.15, 0.27)) : vec3(0.012, 0.011, 0.012) + vec3(0.10, 0.06, 0.03) * exp(-abs(pb.y - BDECK) / 14.0) * 0.3;
    col = mix(col, air(bc, (ZB - 860.0) / max(rd.z, 0.5), 60.0, hazeC), br);
  }
  // the trees along the quay, in front of everything built
  float tt = (ZQ + 15.0 - ro.z) / rd.z;
  vec3 pt = ro + rd * tt;
  if (ro.z < ZQ && pt.x > XL + 8.0 && pt.y > QH && pt.y < QH + 24.0 && yq >= QH + RAIL) {
    float fp = tt / (F * R.y);
    vec2 tp = vec2(pt.x, pt.y - QH);
    vec3 nr;
    float a = trees(tp, fp, nr);
    float lx = pt.x - (floor(pt.x / 22.0) + 0.5) * 22.0;
    // a lamp post where no crown hides it
    float post = max((1.0 - edge(abs(lx), 0.09, fp)) * step(tp.y, 8.0), (1.0 - edge(abs(lx), 0.4, fp)) * (1.0 - edge(abs(tp.y - 8.1), 0.22, fp)));
    if (post > a) { a = post; nr = vec3(0.0, 0.0, 0.2); }
    if (a > 0.0) {
      float clump = tnoise(tp * 1.1 + 3.0) * tnoise(tp * 3.1 + 11.0), tone = 0.6 + 0.8 * nr.z;
      vec3 tc;
      if (day) {
        // at sunrise the row stands mostly in shade: dark, cool olive; only the tops that look at the sun warm up
        float catchSun = smoothstep(0.3, 1.0, 0.75 * nr.x + 0.5 * nr.y) * smoothstep(2.5, 8.0, tp.y) * min(3.0 * clump, 1.0);
        tc = vec3(0.021, 0.027, 0.013) * tone * (0.55 + 0.45 * nr.y + 1.2 * clump) + vec3(0.004, 0.008, 0.011) * (0.5 + 0.5 * nr.y) + vec3(0.12, 0.085, 0.024) * catchSun;
      } else {
        // at night near-black, but for the leaves next to a lamp
        tc = vec3(0.004, 0.005, 0.006) * tone + vec3(0.16, 0.11, 0.03) * (0.25 + 2.2 * clump) / (1.0 + 0.16 * (lx * lx + pow(tp.y - 8.0, 2.0) * 1.5));
      }
      col = mix(col, air(tc, (ZQ - 845.0) / max(rd.z, 0.5), pt.y, hazeC), a);
    }
  }
  if (!day) {
    float kx, l;
    // the bridge's lights: lamps on the deck, pearls on the cables
    l = lampRow(ro, ZB, BDECK + 7.0, 22.0, 0.75, kx);
    float tl = (ZB - ro.z) / gRd.z; vec3 pl = ro + gRd * tl;
    bool clear = t < 0.0 || t > tl; // nothing built stands in front
    if (kx < XL + 60.0 && clear) col += vec3(1.0, 0.60, 0.26) * l * 9.0 * gGlint;
    float kk = (floor(pl.x / 11.0) + 0.5) * 11.0;
    float mid = 0.5 * (BT1 + BT2), hspan = 0.5 * (BT1 - BT2);
    float yk = kk < BT1 && kk > BT2 ? BDECK + 5.0 + (BTOP - BDECK - 6.0) * pow((kk - mid) / hspan, 2.0)
             : BTOP - 1.0 - (BTOP - BDECK - 1.0) * min((kk > BT1 ? kk - BT1 : BT2 - kk) / 190.0, 1.0);
    vec2 dk = vec2(pl.x - kk, pl.y - yk), sk = vec2(0.55) + gSpread * tl;
    if (kk < BT1 + 190.0 && clear) col += vec3(0.85, 0.93, 1.0) * exp(-0.5 * dot(dk / sk, dk / sk)) * 0.3 / (sk.x * sk.y) * 5.0 * gGlint;
    // the lamps along the quay
    l = lampRow(ro, ZQ + 4.0, QH + 8.0, 22.0, 0.5, kx);
    if (kx > XL + 8.0) col += vec3(1.0, 0.58, 0.24) * l * 14.0 * step(0.07, hash(vec2(kx, 3.0))) * gGlint;
    // light caught in the low haze: over the two densest clusters, and all along the quay
    vec3 pg = ro + gRd * ((1350.0 - ro.z) / gRd.z), pq = ro + gRd * ((ZQ + 8.0 - ro.z) / gRd.z);
    float up = max(pg.y - QH, 0.0);
    col += vec3(0.95, 0.50, 0.22) * (0.034 * exp(-pow((pg.x - 60.0) / 310.0, 2.0) - up / 105.0) + 0.020 * exp(-pow((pg.x - 620.0) / 250.0, 2.0) - up / 70.0));
    col += vec3(1.0, 0.56, 0.22) * 0.05 * exp(-abs(pq.y - QH - 6.0) / 7.0) * smoothstep(XL - 10.0, XL + 40.0, pq.x);
  }
  return col;
}

// A single light, far off: a point with a small halo from the camera, a long smear in the water
float beacon(vec3 ro, vec3 P, bool wet) {
  vec3 v = P - ro;
  float t = dot(v, gRd);
  vec3 d = v - gRd * t;
  vec2 dd = vec2(length(d.xz), d.y), s = vec2(0.55) + gSpread * t;
  float l = exp(-0.5 * dot(dd / s, dd / s)) * 0.3 / (s.x * s.y) * 14.0;
  return wet ? l * 0.5 : l + 0.35 / (1.0 + dot(dd, dd) * 0.12);
}

vec3 picture(vec2 p) {
  gU = pcg(uint(gl_FragCoord.x) + pcg(uint(gl_FragCoord.y) + pcg(uint(RAY))));
  float turn = hash(gl_FragCoord.xy); // the pixel's own offset into the spread of mirrored rays
  vec3 ro = CAM, rd = normalize(vec3(p.x, p.y - HOR, F));
  rd.y += 1e-5;
  gRd = rd; gSpread = vec2(0.0); gGlint = 1.0;
  float tw = -1.0, rough = 0.0;
  vec2 sl = vec2(0.0);
  if (rd.y < 0.0) {
    float t = -ro.y / rd.y;
    vec3 w = ro + rd * t;
    if (w.z < ZQ || w.x * ZQ / w.z < XL) {
      // The water: ripples of every size that shows. The ones too small for a pixel become a blur, the ones that
      // would sprawl across the picture are flattened (a harbour, not a swell).
      float fpz = t * t / (CAM.y * F * R.y);
      float lam = 1024.0;
      vec2 q = w.xz;
      for (int i = 0; i < 14; i++) {
        float x = fpz / lam;
        float keep = 1.0 - smoothstep(0.16, 0.5, x);
        float big = mix(lam > 20.0 ? 0.0 : 0.3, 1.0, smoothstep(0.004, 0.03, x)) * (lam > 20.0 ? 0.6 : 1.0);
        float s = 0.0055;
        if (keep * big > 0.0) {
          vec2 qq = q * vec2(0.2, 1.0) / lam + float(i) * 7.3;
          qq.y += 0.9 * tnoise(qq * vec2(0.43, 0.31) + 3.7);  // bends the noise's own rows, so no two ripples are the same height
          vec3 nd = noised(qq);
          sl += keep * big * s * 2.4 * vec2(nd.y * 0.2, nd.z);
        }
        if (lam < 20.0) rough += 0.45 * s * s * (1.0 - keep * keep);
        lam *= 0.5; q = mat2(0.96, 0.28, -0.28, 0.96) * q;
      }
      rough = sqrt(rough);
      vec3 n0 = normalize(vec3(-sl.x, 1.0, -sl.y));
      gRd = reflect(rd, n0);
      if (gRd.y < 0.004) { gRd.y = 0.004 + 0.3 * abs(gRd.y); gRd = normalize(gRd); }
      gSpread = 2.0 * vec2(0.3, 1.0) * rough + vec2(0.0015, 0.004);
      tw = t;
      // glints: short dashes, a couple of pixels deep at the far shore and longer toward the camera
      float down = max(HOR - p.y - 0.011, 0.0), sc = 1.0 + down * 14.0;
      vec2 gc = vec2(p.x * 140.0 / sc, log(sc) * 60.0);
      float n1 = noise(gc + vec2(3.0 * noise(vec2(gc.y * 0.7, 2.0)), 0.0)), n2 = noise(gc * vec2(0.31, 0.23) + 9.0);
      gGlint = (0.22 + 3.4 * n1 * n1 * n1) * (0.45 + 1.1 * n2);
    }
  }
  vec3 acc = vec3(0.0), w = ro + rd * max(tw, 0.0), ro0 = tw >= 0.0 ? w : ro;
  int K = tw >= 0.0 ? (uQuality > 0.5 ? 4 : 2) : 1; // the water takes several mirrored rays for each one from the camera
  for (int k = 0; k < K; k++) {
    vec3 o2 = ro, r2 = rd; float fres = 1.0;
    if (tw >= 0.0) {
      // the mirrored rays of all the pixel's rays share one even spread of ripple slopes
      vec2 u = clamp(vec2(rnd(), fract((float(RAY * K + k) + rnd()) / float(uSamples * K) + turn)), 0.02, 0.98);
      vec2 s2 = sl + rough * vec2(0.3, 1.0) * log(u / (1.0 - u)) * 0.55;
      vec3 n = normalize(vec3(-s2.x, 1.0, -s2.y));
      fres = 0.02 + 0.98 * pow(1.0 - clamp(dot(-rd, n), 0.0, 1.0), 5.0);
      r2 = reflect(rd, n);
      if (r2.y < 0.004) { r2.y = 0.004 + 0.3 * abs(r2.y); r2 = normalize(r2); }
      o2 = w;
    }
    vec3 c = scene(o2, r2);
    if (tw >= 0.0) c = mix(uDay > 0.5 ? vec3(0.014, 0.034, 0.050) : vec3(0.0012, 0.0025, 0.005), c * 0.86, fres);
    acc += c;
  }
  acc /= float(K);
  if (tw >= 0.0) {
    vec3 hz = skyBase(normalize(vec3(gRd.x, 0.02, gRd.z)));
    acc = mix(acc, uDay > 0.5 ? mix(hz, vec3(0.40, 0.46, 0.62), 0.4) * 0.9 : vec3(0.05, 0.03, 0.028), 1.0 - exp(-tw * 1.6e-4));
  }
  if (uDay < 0.5) {
    // aircraft warning lights: on the tallest tower's mast and on the bridge's towers
    bool wet = tw >= 0.0;
    acc += vec3(1.0, 0.07, 0.04) * (beacon(ro0, vec3(149.8, 313.0, 1336.8), wet) + 0.6 * beacon(ro0, vec3(BT1, BTOP + 3.0, ZB), wet) + 0.6 * beacon(ro0, vec3(BT2, BTOP + 3.0, ZB), wet));
  } else {
    // the sun is just out of the frame to the right: a little of its light veils that side
    acc += vec3(1.0, 0.58, 0.30) * 0.045 * smoothstep(-0.6, 0.9, p.x) * exp(-abs(p.y - HOR) * 3.5);
  }
  acc = filmic(acc);
  acc = mix(acc, acc * acc * (3.0 - 2.0 * acc), 0.3); // a little more contrast, as a print would have
  return mix(vec3(luma(acc)), acc, 1.08);
}
`;

export const SITE_URL = "https://plus-nexus.pages.dev";

export const content: Content = {
  brand: "caliza",
  title: "caliza — Arquitectura Vertical e Interiorismo",
  description:
    "Despacho de arquitectura vertical, diseño corporativo e interiorismo. Transformamos el horizonte urbano con espacios eficientes y dirección integral de obra.",
  vars: {
    "--night": "#060814", "--sky": "#eea062", "--blue": "#ff9d4d", "--blue-deep": "#ee5a2c", "--blue-pale": "#ffd2a8",
    "--glow-core": "rgba(255, 224, 190, 0.95)", "--glow-edge": "rgba(244, 150, 120, 0.45)",
  },
  demoNotice: {
    eyebrow: "DEMO PLUS · NEXUS",
    title: "Vista previa de muestra",
    text: "Esta es una página demo del paquete PLUS desarrollada por NEXUS. Se aloja en un subdominio temporal solo con fines de demostración; todas las entregas finales para nuestros clientes incluyen dominio propio, arquitectura multi-página y configuración personalizada para cada empresa.",
    ctaLabel: "Explorar demo",
    secondaryLabel: "Conocer NEXUS",
    secondaryUrl: "https://mynexuspage.com",
  },
  seo: {
    home: {
      title: "caliza — Arquitectura Vertical e Interiorismo",
      description:
        "Despacho de arquitectura vertical, diseño corporativo e interiorismo. Transformamos el horizonte urbano con espacios eficientes y dirección integral de obra.",
      path: "/",
    },
    services: {
      title: "Servicios | caliza — Arquitectura, Interiorismo y Obra",
      description:
        "Arquitectura vertical, interiorismo corporativo y dirección integral de obra con modelado 3D interactivo y control de presupuesto cerrado.",
      path: "/servicios",
    },
    portfolio: {
      title: "Portafolio | caliza — Obra Reciente y Proyectos HD",
      description:
        "Explora nuestra selección de torres de usos mixtos, espacios corporativos y arquitectura residencial en alta definición.",
      path: "/portafolio",
    },
    contact: {
      title: "Contacto | caliza — Cotiza tu Proyecto Arquitectónico",
      description:
        "Agenda un diagnóstico arquitectónico o solicita una cotización preliminar con nuestro equipo de socios.",
      path: "/contacto",
    },
  },
  nav: {
    links: [
      { label: "Inicio", to: "/" },
      { label: "Servicios", to: "/servicios" },
      { label: "Portafolio", to: "/portafolio" },
      { label: "Contacto", to: "/contacto" },
    ],
    cta: "Cotizar proyecto",
    ctaTo: "/contacto",
  },
  hero: {
    eyebrow: "ARQUITECTURA VERTICAL · CORPORATIVO · INTERIORISMO",
    line1: ["Arquitectura ", "que"],
    line2: "Define Ciudades",
    lead: "Diseñamos torres, espacios corporativos e interiorismo de alto nivel — del concepto inicial a la dirección de obra.",
    demo: "Ver portafolio",
    demoTo: "/portafolio",
    discover: "Explorar estudio",
  },
  lens: {
    title: "Desempeño del proyecto",
    scoreLabel: "Índice Bioclimático",
    items: [
      {
        index: "01",
        item: "Torre Caliza Norte",
        score: 87,
        metrics: [
          { label: "Luz natural", value: "+34%" },
          { label: "Ahorro térmico", value: "+22%" },
          { label: "Plusvalía", value: "+18%" },
        ],
      },
      {
        index: "02",
        item: "Corporativo Ámbar",
        score: 92,
        metrics: [
          { label: "Luz natural", value: "+41%" },
          { label: "Ahorro térmico", value: "+26%" },
          { label: "Plusvalía", value: "+21%" },
        ],
      },
      {
        index: "03",
        item: "Residencias Mirador",
        score: 84,
        metrics: [
          { label: "Luz natural", value: "+29%" },
          { label: "Ahorro térmico", value: "+19%" },
          { label: "Plusvalía", value: "+16%" },
        ],
      },
    ],
  },
  clarity: {
    line1: ["Del ", "Boceto"],
    line2: "a la Obra",
    text: "Integramos arquitectura estructural, diseño interior y control de obra en un solo equipo. Cada proyecto se calcula desde el primer trazo para optimizar energía, tiempos y presupuesto.",
    stats: [
      { value: "+45", text: "proyectos arquitectónicos, corporativos y de interiorismo entregados en todo el país." },
      { value: "12 años", text: "combinando diseño vertical, eficiencia bioclimática y supervisión de obra en sitio." },
      { value: "98%", text: "de entregas en tiempo y presupuesto cerrado desde el anteproyecto inicial." },
    ],
  },
  services: {
    line1: ["Nuestros ", "Servicios"],
    line2: "de Estudio",
    text: "Acompañamos cada obra desde la factibilidad inicial hasta la entrega llave en mano, integrando arquitectura, interiores y control técnico bajo un mismo criterio.",
    items: [
      {
        index: "01",
        title: "Arquitectura Vertical",
        description:
          "Diseño conceptual, proyecto ejecutivo y modelado para torres residenciales y de usos mixtos.",
      },
      {
        index: "02",
        title: "Interiorismo Corporativo",
        description:
          "Espacios ejecutivos, lobbies y showrooms pensados para acústica, luz natural y marca.",
      },
      {
        index: "03",
        title: "Dirección de Obra",
        description:
          "Control de costos, licitación de contratistas y supervisión técnica hasta la entrega llave en mano.",
      },
    ],
    maquette: {
      line1: ["Explora ", "el Volumen"],
      line2: "en 3D",
      text: "Estudiamos cada torre como una maqueta viva antes de excavar el primer nivel. Rota el volumen y alterna entre luz de día, escena nocturna y estructura técnica.",
      hint: "Arrastra 360° para explorar",
      modes: [
        { id: "day", label: "Día" },
        { id: "night", label: "Noche" },
        { id: "structure", label: "Estructura" },
      ],
      loadingLabel: "Cargando maqueta 3D...",
      fallbackTitle: "Visor 3D no disponible en este dispositivo",
      fallbackText:
        "Tu navegador o GPU no habilitó WebGL para renderizar la maqueta interactiva de Torre Caliza Norte.",
    },
    cta: {
      heading: "¿Tienes un terreno o espacio por transformar?",
      text: "Revisamos normatividad, orientación solar y alcance estimado antes de iniciar el proyecto ejecutivo.",
      label: "Agendar diagnóstico",
      to: "/contacto",
    },
  },
  portfolio: {
    line1: ["Obra ", "Reciente"],
    line2: "y Proyectos",
    text: "Una selección de torres, interiores corporativos y vivienda de autor donde la estructura, el clima y el material dialogan con la ciudad.",
    filters: ["Todos", "Arquitectura Vertical", "Interiorismo", "Residencial"],
    featuredVideo: {
      projectId: "torre-caliza-norte",
      src: "/media/torre-caliza.mp4",
      poster: "/media/torre-caliza-poster.jpg",
      badge: "Video HD · Torre Caliza Norte",
      title: "Torre Caliza Norte",
      meta: "Usos Mixtos · 14,200 m² · Querétaro, Qro. · 2026",
      summary:
        "Volumetría escalonada con fachadas ventiladas en piedra caliza y control solar pasivo para reducir la carga térmica desde el diseño base.",
    },
    projects: [
      {
        id: "torre-caliza-norte",
        index: "01",
        title: "Torre Caliza Norte",
        filterCategory: "Arquitectura Vertical",
        category: "Usos Mixtos",
        location: "Querétaro, Qro.",
        area: "14,200 m²",
        year: "2026",
        scope: "Proyecto ejecutivo, fachada bioclimática y dirección de obra",
        summary:
          "Volumetría escalonada con fachadas ventiladas en piedra caliza y control solar pasivo para reducir la carga térmica desde el diseño base.",
        coverImage: "/media/torre-caliza-cover.jpg",
        gallery: [
          "/media/torre-caliza-a.jpg",
          "/media/torre-caliza-b.jpg",
          "/media/torre-caliza-c.jpg",
        ],
      },
      {
        id: "corporativo-ambar",
        index: "02",
        title: "Corporativo Ámbar",
        filterCategory: "Interiorismo",
        category: "Interiorismo Ejecutivo",
        location: "CDMX",
        area: "2,400 m²",
        year: "2025",
        scope: "Interiorismo integral, acústica y mobiliario a medida",
        summary:
          "Plantas flexibles, acústica calibrada y luz cenital que ordenan la circulación entre salas de consejo y terrazas de trabajo.",
        coverImage: "/media/proyecto-1.jpg",
        gallery: [
          "/media/proyecto-1-a.jpg",
          "/media/proyecto-1-b.jpg",
          "/media/proyecto-1-c.jpg",
        ],
      },
      {
        id: "residencias-mirador",
        index: "03",
        title: "Residencias Mirador",
        filterCategory: "Arquitectura Vertical",
        category: "Torre Habitacional",
        location: "Querétaro, Qro.",
        area: "8,600 m²",
        year: "2025",
        scope: "Arquitectura vertical, amenidades y supervisión técnica",
        summary:
          "Vivienda en altura con terrazas profundas orientadas al poniente para abrir vistas largas y moderar el asoleamiento.",
        coverImage: "/media/proyecto-2.jpg",
        gallery: [
          "/media/proyecto-2-a.jpg",
          "/media/proyecto-2-b.jpg",
          "/media/proyecto-2-c.jpg",
        ],
      },
      {
        id: "pabellon-piedra",
        index: "04",
        title: "Pabellón Piedra",
        filterCategory: "Interiorismo",
        category: "Espacio Cultural y Comercial",
        location: "San Miguel de Allende",
        area: "1,850 m²",
        year: "2024",
        scope: "Diseño interior, iluminación escénica y dirección de obra",
        summary:
          "Muros de mampostería aparente, patios sombreados y recorrido continuo entre galería, café y terraza pública.",
        coverImage: "/media/proyecto-3.jpg",
        gallery: [
          "/media/proyecto-3-a.jpg",
          "/media/proyecto-3-b.jpg",
          "/media/proyecto-3-c.jpg",
        ],
      },
      {
        id: "loft-juriquilla",
        index: "05",
        title: "Loft Juriquilla",
        filterCategory: "Residencial",
        category: "Arquitectura Residencial",
        location: "Querétaro, Qro.",
        area: "480 m²",
        year: "2024",
        scope: "Arquitectura residencial, paisajismo y carpintería",
        summary:
          "Doble altura en concreto aparente y carpintería de nogal con ventilación cruzada integrada a un jardín interior.",
        coverImage: "/media/proyecto-4.jpg",
        gallery: [
          "/media/proyecto-4-a.jpg",
          "/media/proyecto-4-b.jpg",
          "/media/proyecto-4-c.jpg",
        ],
      },
    ],
  },
  contact: {
    line1: ["Inicia ", "tu"],
    line2: "Proyecto",
    text: "Cuéntanos sobre tu terreno, oficina o residencia. Respondemos con una agenda de diagnóstico y una primera lectura de alcance.",
    studio: {
      title: "Taller Caliza",
      locationsLabel: "Sedes",
      locations: "Querétaro / CDMX",
      hoursLabel: "Horario",
      hours: "Lunes a viernes · 9:00 a 18:30 h",
      emailLabel: "Correo",
      email: "hola@tallercaliza.mx",
      note: "Atendemos proyectos verticales, corporativos y residenciales con visita técnica en sitio.",
    },
    form: {
      nameLabel: "Nombre",
      namePlaceholder: "Tu nombre o empresa",
      emailLabel: "Correo",
      emailPlaceholder: "nombre@empresa.mx",
      typeLabel: "Tipo de proyecto",
      types: [
        "Arquitectura vertical",
        "Interiorismo corporativo",
        "Residencial",
        "Dirección de obra",
      ],
      messageLabel: "Mensaje",
      messagePlaceholder: "Ubicación aproximada, superficie estimada y objetivos del proyecto.",
      submitLabel: "Enviar solicitud",
      successTitle: "Solicitud registrada",
      successText:
        "Gracias por escribir a Taller Caliza. Esta es una confirmación local de demostración: en producción tu mensaje se envía directo al equipo.",
      resetLabel: "Enviar otra consulta",
    },
  },
  chatbot: {
    triggerLabel: "Asistente 24/7",
    headerTitle: "Asistente caliza",
    headerSubtitle: "Respuesta inmediata 24/7",
    step1: {
      prompt:
        "Hola. Te ayudo a perfilar tu proyecto en menos de un minuto. ¿Qué tipo de obra planeas?",
      options: [
        "Torre / Usos mixtos",
        "Interiorismo corporativo",
        "Casa residencial",
        "Supervisión de obra",
      ],
    },
    step2: {
      prompt: "Perfecto. ¿Cuál es la superficie aproximada?",
      options: ["Menos de 300 m²", "300 a 1,500 m²", "Más de 1,500 m²"],
    },
    step3: {
      prompt: "¿En qué etapa te encuentras hoy?",
      options: [
        "Ya tengo terreno / inmueble",
        "Busco cotización preliminar",
        "Proyecto listo para obra",
      ],
    },
    step4: {
      prompt: "Compártenos tu correo o WhatsApp y un arquitecto socio te dará seguimiento:",
      placeholder: "correo@empresa.mx o 442 000 0000",
      submitLabel: "Enviar",
    },
    confirmation: {
      message:
        "Listo. Un arquitecto socio revisará tu perfil y te contactará en menos de 24 h",
      ctaLabel: "Ir a formulario completo",
      ctaTo: "/contacto",
    },
  },
  footer: {
    creditPrefix: "Demo PLUS - Powered by ",
    creditLinkLabel: "NEXUS",
    creditLinkUrl: "https://mynexuspage.com",
  },
  art: { common: COMMON, maps: [{ size: 2048, glsl: SHADOWS }], glsl: SCENE, samples: [8, 4] },
};
