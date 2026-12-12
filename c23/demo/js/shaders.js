// docs の Web 版実装仕様書（iOS 版 v1.0.1 準拠）のコードから生成
export const FULLSCREEN_VS = "#version 300 es\nprecision highp float;\nprecision highp int;\n" + `
out vec2 vUv;
void main() {
  vec2 p = (gl_VertexID == 0) ? vec2(-1.0, -1.0) : (gl_VertexID == 1) ? vec2(3.0, -1.0) : vec2(-1.0, 3.0);
  vUv = vec2(p.x * 0.5 + 0.5, 0.5 - p.y * 0.5);      // Metal: (0,1) (2,1) (0,-1)
  gl_Position = vec4(p, -1.0, 1.0);
}
`;

export const MODULE_VS = "#version 300 es\nprecision highp float;\nprecision highp int;\n" + `
layout(location = 0) in vec3 aL0;
layout(location = 1) in vec3 aL1;
layout(location = 2) in vec3 aNormal;
layout(location = 3) in vec3 aBary;
layout(location = 4) in vec3 aReveal;
layout(location = 5) in mat4 aModel;      // location 5〜8、divisor = 1
layout(location = 9) in vec4 aMeta;       // x: energy, y: instanceId, z: ghostAlpha, w: subdivision、divisor = 1
uniform mat4 uViewProj;
out vec3 vNormal; out vec3 vBary; out vec3 vReveal;
out float vEnergy; out float vInstanceId; out float vGhost; out float vSub;
void main() {
  float sub = smoothstep(0.0, 1.0, clamp(aMeta.w, 0.0, 1.0));
  vec3 lp = mix(aL0, aL1, sub);
  vec4 wp = aModel * vec4(lp, 1.0);
  vNormal = normalize((aModel * vec4(aNormal, 0.0)).xyz);
  vBary = aBary; vReveal = aReveal;
  vEnergy = aMeta.x; vInstanceId = aMeta.y; vGhost = aMeta.z; vSub = aMeta.w;
  gl_Position = uViewProj * wp;
}
`;

export const MODULE_FS = "#version 300 es\nprecision highp float;\nprecision highp int;\n" + `
in vec3 vNormal; in vec3 vBary; in vec3 vReveal;
in float vEnergy; in float vInstanceId; in float vGhost; in float vSub;
uniform vec3 uPrimary, uAccent;
uniform float uPulse, uResonance, uTension, uFlash;
out vec4 fragColor;
void main() {
  vec3 vis = vec3(smoothstep(vReveal.x - 0.18, vReveal.x + 0.12, vSub),
                  smoothstep(vReveal.y - 0.18, vReveal.y + 0.12, vSub),
                  smoothstep(vReveal.z - 0.18, vReveal.z + 0.12, vSub));
  vec3 dB = fwidth(vBary);
  vec3 edgeDist = smoothstep(vec3(0.0), dB * 1.45, vBary);
  vec3 edgeMask = (1.0 - edgeDist) * vis;
  float edgeStrength = max(edgeMask.x, max(edgeMask.y, edgeMask.z));

  vec3 baseTint = mix(uPrimary, uAccent, clamp(vInstanceId * 0.65 + uResonance * 0.5, 0.0, 1.0));
  float whiteHot = clamp(uTension * 0.85 + uFlash * 0.95, 0.0, 1.0);
  vec3 edgeColor = mix(baseTint, vec3(1.0, 0.99, 0.98), whiteHot * 0.78);

  if (vGhost > 0.001) {                                  // ゴースト: 骨格のエッジだけ
    if (edgeStrength < 0.08) discard;
    fragColor = vec4(uAccent * edgeStrength * vGhost * 1.4, edgeStrength * vGhost);
    return;
  }
  vec3 L = normalize(vec3(0.4, 0.8, 0.55));
  float ndl = abs(dot(normalize(vNormal), L));
  vec3 faceFill = uPrimary * (0.025 + ndl * 0.075 + uTension * 0.08);
  float edgeGain = 0.95 + vEnergy * 0.55 + uPulse * 0.35 + whiteHot * 0.9;
  fragColor = vec4(mix(faceFill, edgeColor * edgeGain, edgeStrength), 1.0);
}
`;

export const WIRE_VS = "#version 300 es\nprecision highp float;\nprecision highp int;\n" + `
// 頂点
layout(location = 0) in vec4 aPosLayer;           // xyz, w = layer（1: 核, 2: 空間マーカー, 3: シナプス）
layout(location = 1) in float aGlow;              // 音を鳴らした接続線の光（0〜1）。核とマーカーは 0
uniform mat4 uViewProj;
uniform vec3 uPrimary, uAccent, uAnchor;
uniform float uTime, uPulse, uResonance, uTension, uFlash, uMeter;
out vec4 vColor;
void main() {
  vec3 pos = aPosLayer.xyz; float layer = aPosLayer.w;
  if (layer < 1.5) {                                // 中心核
    float a = -uTime * (0.5 + uMeter * 1.6 + uTension * 3.0);
    float c = cos(a), s = sin(a);
    vec3 r = vec3(c * pos.x + s * pos.z, pos.y, -s * pos.x + c * pos.z);
    float sc = (0.85 + uMeter * 0.35 + uPulse * 0.22 + uFlash * 0.6) * (1.0 - uTension * 0.42);
    gl_Position = uViewProj * vec4(uAnchor + r * sc, 1.0);
    vec3 col = mix(uAccent, vec3(1.0), clamp(uTension + uFlash, 0.0, 1.0));
    vColor = vec4(col * (1.05 + uMeter * 0.5 + uPulse * 0.7), 0.92);
  } else if (layer < 2.5) {                         // 空間マーカー
    gl_Position = uViewProj * vec4(pos, 1.0);
    vColor = vec4(mix(uPrimary, vec3(0.85, 0.92, 1.0), 0.55) * 0.75, 0.20 + uPulse * 0.08);
  } else {                                          // シナプス線（ワールド座標）
    gl_Position = uViewProj * vec4(pos, 1.0);
    float glow = clamp(aGlow, 0.0, 1.0);
    vec3 col = mix(mix(uPrimary, uAccent, 0.5 + 0.5 * uResonance), vec3(1.0), glow * 0.7);
    float alpha = min(1.0, 0.24 + uPulse * 0.14 + uResonance * 0.32 + uTension * 0.45 + glow * 0.7);
    vColor = vec4(col * (0.85 + uResonance * 0.65 + glow * 2.2), alpha);
  }
}

`;

export const WIRE_FS = "#version 300 es\nprecision highp float;\nprecision highp int;\n" + `
in vec4 vColor; out vec4 fragColor;
void main() { fragColor = vColor; }
`;

export const PARTICLE_VS = "#version 300 es\nprecision highp float;\nprecision highp int;\n" + `
// 頂点（属性なし。gl_VertexID を使う。drawArrays(POINTS, 0, count)）
uniform mat4 uViewProj;
uniform vec3 uPrimary, uAccent, uAnchor;
uniform float uTime, uPulse;
uniform vec2 uMeta;                               // x: density, y: tapShock
out vec4 vColor;
void main() {
  float fi = float(gl_VertexID);
  float density = uMeta.x, shock = uMeta.y;
  float y = 1.0 - 2.0 * (fi + 0.5) / 256.0;
  float rBase = sqrt(max(0.0, 1.0 - y * y));
  float theta = fi * 2.3999632 + uTime * (0.12 + 0.08 * sin(fi * 0.7));
  float radial = (1.35 + 1.85 * fract(sin(fi * 12.9898) * 43758.5453))
               + sin(uTime * 0.9 + fi) * 0.28
               + shock * (0.65 + 0.5 * fract(fi * 0.37));
  vec3 localP = vec3(cos(theta) * rBase, y, sin(theta) * rBase) * radial;
  gl_Position = uViewProj * vec4(uAnchor + localP, 1.0);
  float twinkle = 0.45 + 0.55 * sin(uTime * 3.1 + fi * 1.7);
  float visible = step(fi / 256.0, density);
  gl_PointSize = (2.2 + twinkle * 2.8 + shock * 2.5) * visible;
  vec3 col = mix(uPrimary, uAccent, fract(fi * 0.13));
  vColor = vec4(col * (0.85 + uPulse * 0.5 + shock * 0.8), visible * twinkle * (0.45 + shock * 0.45));
}
`;

export const PARTICLE_FS = "#version 300 es\nprecision highp float;\nprecision highp int;\n" + `
in vec4 vColor; out vec4 fragColor;
void main() {
  float d = length(gl_PointCoord - vec2(0.5));
  if (d > 0.5) discard;
  float soft = pow(1.0 - d * 2.0, 1.8);
  fragColor = vec4(vColor.rgb * soft, vColor.a * soft);
}
`;

export const BALL_FS = "#version 300 es\nprecision highp float;\nprecision highp int;\n" + `
in vec2 vUv; out vec4 fragColor;
uniform vec4 uCamRight, uCamUp, uCamFwd, uAnchorT, uPrimaryPulse, uAccentInter;
uniform vec4 uBalls[16];

float smin(float a, float b, float k) { float h = max(k - abs(a - b), 0.0) / k; return min(a, b) - h * h * k * 0.25; }
float sdf(vec3 p) {
  float d = 1e5, k = 0.62 + uPrimaryPulse.w * 0.14;
  for (int i = 0; i < 16; ++i) d = smin(d, length(p - uBalls[i].xyz) - uBalls[i].w, k);
  return d;
}
vec3 nrm(vec3 p) {
  const float e = 0.008; vec2 k = vec2(1.0, -1.0);
  return normalize(k.xyy * sdf(p + k.xyy * e) + k.yyx * sdf(p + k.yyx * e) + k.yxy * sdf(p + k.yxy * e) + k.xxx * sdf(p + k.xxx * e));
}
void main() {
  float weight = uCamFwd.w;
  if (weight < 0.05) discard;
  vec2 ndc = vec2(vUv.x * 2.0 - 1.0, 1.0 - vUv.y * 2.0);
  vec3 rd = normalize(uCamFwd.xyz + uCamRight.xyz * (ndc.x * uCamRight.w) + uCamUp.xyz * (ndc.y * uCamUp.w));

  vec3 anchor = uAnchorT.xyz;
  float proj = dot(anchor, rd);
  if (proj < 0.0) discard;
  float distSq = dot(anchor, anchor) - proj * proj;
  if (distSq > 3.2 * 3.2) discard;
  float halfChord = sqrt(max(0.0, 3.2 * 3.2 - distSq));
  float t = max(0.1, proj - halfChord), tMax = proj + halfChord;

  bool hit = false; vec3 lh = vec3(0.0);
  for (int s = 0; s < 28; ++s) {
    vec3 p = rd * t - anchor;
    float d = sdf(p);
    if (d < 0.006) { hit = true; lh = p; break; }
    t += max(d, 0.02);
    if (t > tMax) break;
  }
  if (!hit) discard;

  vec3 n = nrm(lh), vd = -rd;
  float fres = pow(1.0 - max(0.0, dot(n, vd)), 2.6);
  vec3 L = normalize(vec3(0.4, 0.85, 0.5));
  float spec = pow(max(0.0, dot(reflect(-L, n), vd)), 28.0);
  float contour = smoothstep(0.92, 0.99, abs(sin(lh.y * 16.0 - uAnchorT.w * 2.4)));
  vec3 P = uPrimaryPulse.xyz, A = uAccentInter.xyz;
  vec3 dark = P * (0.04 + 0.08 * max(0.0, dot(n, L)));
  vec3 rim = mix(P, A, fres) * (fres * 1.45 + spec * 0.95);
  vec3 line = A * contour * 0.45;
  vec3 rgb = (dark + rim + line) * (0.75 + uPrimaryPulse.w * 0.35);
  fragColor = vec4(rgb * weight, clamp(0.88 * weight, 0.0, 1.0));
}
`;

export const RIPPLE_FS = "#version 300 es\nprecision highp float;\nprecision highp int;\n" + `
in vec2 vUv; out vec4 fragColor;
uniform vec4 uRipples[8];          // xy: origin(NDC), z: age(0..1, <0 で非アクティブ), w: intensity
uniform vec4 uColorAspect;         // xyz: color, w: aspect
void main() {
  vec2 ndc = vec2(vUv.x * 2.0 - 1.0, 1.0 - vUv.y * 2.0);
  float aspect = uColorAspect.w; vec3 base = uColorAspect.xyz;
  float total = 0.0;
  for (int i = 0; i < 8; ++i) {
    float age = uRipples[i].z;
    if (age < 0.0 || age >= 1.0) continue;
    vec2 o = uRipples[i].xy; float inten = uRipples[i].w;
    vec2 delta = vec2((ndc.x - o.x) * aspect, ndc.y - o.y);
    float dist = length(delta);
    float ease = pow(age, 0.72);
    float fade = pow(1.0 - age, 1.6) * inten;
    float r1 = 0.025 + ease * 0.58;
    float ring1 = smoothstep(0.0042, 0.0008, abs(dist - r1));
    float r2 = 0.015 + ease * 0.36;
    float ring2 = smoothstep(0.0032, 0.0006, abs(dist - r2)) * smoothstep(0.55, 0.95, inten) * 0.65;
    float crossFade = max(0.0, 1.0 - age * 4.2) * inten;
    float cH = smoothstep(0.0025, 0.0005, abs(delta.y)) * step(abs(delta.x), 0.028);
    float cV = smoothstep(0.0025, 0.0005, abs(delta.x)) * step(abs(delta.y), 0.028);
    total += (ring1 + ring2) * fade + max(cH, cV) * crossFade * 0.75;
  }
  if (total < 0.002) discard;
  vec3 rgb = mix(base, vec3(1.0), clamp(total * 0.45, 0.0, 0.75)) * (total * 1.15);
  fragColor = vec4(rgb, clamp(total, 0.0, 1.0));
}
`;

export const BLOOM_H_FS = "#version 300 es\nprecision highp float;\nprecision highp int;\n" + `
uniform sampler2D uTex; uniform vec2 uTexel;
in vec2 vUv; out vec4 fragColor;
const float W[5] = float[5](0.227027, 0.1945946, 0.1216216, 0.054054, 0.016216);
vec4 S(sampler2D t, vec2 uv) { return texture(t, vec2(uv.x, 1.0 - uv.y)); }
void main() {
  vec3 sum = vec3(0.0);
  for (int i = -4; i <= 4; ++i) {
    vec3 c = S(uTex, vUv + uTexel * float(i) * 1.5).rgb;
    float luma = dot(c, vec3(0.2126, 0.7152, 0.0722));
    sum += c * smoothstep(0.65, 1.35, luma) * W[abs(i)];
  }
  fragColor = vec4(sum, 1.0);
}
`;

export const BLOOM_V_FS = "#version 300 es\nprecision highp float;\nprecision highp int;\n" + `
uniform sampler2D uTex; uniform vec2 uTexel;
in vec2 vUv; out vec4 fragColor;
const float W[5] = float[5](0.227027, 0.1945946, 0.1216216, 0.054054, 0.016216);
vec4 S(sampler2D t, vec2 uv) { return texture(t, vec2(uv.x, 1.0 - uv.y)); }
void main() {
  vec3 sum = vec3(0.0);
  for (int i = -4; i <= 4; ++i) {
    vec3 c = S(uTex, vUv + uTexel * float(i) * 1.5).rgb;
    sum += c * W[abs(i)];
  }
  fragColor = vec4(sum, 1.0);
}
`;

export const COMPOSITE_FS = "#version 300 es\nprecision highp float;\nprecision highp int;\n" + `
in vec2 vUv; out vec4 fragColor;
uniform sampler2D uScene, uBloom;
uniform float uBloomIntensity, uChroma, uFlashAmount, uBug, uTime, uPulse;

vec4 S(sampler2D t, vec2 uv) { return texture(t, vec2(uv.x, 1.0 - uv.y)); }
vec3 aces(vec3 x) { return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }

void main() {
  vec2 uv = vUv;
  if (uBug > 0.01) {                                 // アノマリー: 水平スライスのズレ
    float band = floor(uv.y * 28.0);
    float trig = step(0.84, fract(sin(band * 91.7 + floor(uTime * 10.0) * 17.3) * 43758.5453));
    float shift = (fract(sin(band * 12.9 + uTime) * 12345.6) - 0.5) * 0.065 * uBug * trig * (0.4 + uPulse);
    uv.x = clamp(uv.x + shift, 0.0, 1.0);
  }
  vec2 off = (uv - 0.5) * uChroma;
  vec3 scene = vec3(S(uScene, uv + off).r, S(uScene, uv).g, S(uScene, uv - off).b);
  vec3 bloom = S(uBloom, uv).rgb;
  vec3 hdr = scene + bloom * uBloomIntensity + vec3(uFlashAmount * 0.45);
  vec3 mapped = aces(hdr);
  if (uBug > 0.01) {                                 // 走査線とコントラスト
    float scan = 0.86 + 0.14 * sin(uv.y * 420.0 + uTime * 14.0);
    mapped *= mix(1.0, scan, uBug);
    mapped = pow(max(mapped, 0.0), vec3(1.0 - uBug * 0.14));
  }
  float dist = length(vUv - 0.5);
  mapped *= (0.78 + 0.22 * smoothstep(0.98, 0.35, dist));
  fragColor = vec4(mapped, 1.0);
}
`;
