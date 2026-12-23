import * as THREE from "three";
import { FullScreenQuad } from "three/addons/postprocessing/Pass.js";

// Vân bề mặt sinh bằng code, vẽ một lần trên GPU lúc mở game: mỗi lớp của hai mảng ảnh là một chất liệu lặp liền mạch.
//  - uSA: r = sáng tối của màu (0,5 = giữ nguyên), g = độ nhám, b = tróc sơn lộ kim loại, a = ô đèn cửa sổ;
//  - uSN: rg = pháp tuyến, b = độ cao, a = khe tối.
// Vật liệu (lit.ts) chiếu vân theo toạ độ của chính mô hình nên không cần UV.

export const LAYER = { panel: 0, metal: 1, rock: 2, soil: 3, deck: 4, skin: 5, solar: 6 } as const;
const LAYERS = 7;

const FRAG = /* glsl */ `
precision highp float;
uniform int uLayer, uMode;
uniform float uPx;
varying vec2 vUv;

float hh(vec2 p, float per, float s) {
  p = mod(p, per);
  vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973) + s * 0.1379);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
float vn(vec2 p, float per, float s) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  return mix(mix(hh(i, per, s), hh(i + vec2(1.0, 0.0), per, s), f.x), mix(hh(i + vec2(0.0, 1.0), per, s), hh(i + vec2(1.0, 1.0), per, s), f.x), f.y);
}
float fb(vec2 uv, float per, float s) {
  float a = 0.5, r = 0.0, w = 0.0;
  for (int i = 0; i < 5; i++) { r += a * vn(uv * per, per, s); w += a; per *= 2.0; a *= 0.5; s += 1.7; }
  return r / w;
}
float ridge(vec2 uv, float per, float s) {
  float a = 0.5, r = 0.0, w = 0.0;
  for (int i = 0; i < 5; i++) { float n = 1.0 - abs(vn(uv * per, per, s) * 2.0 - 1.0); r += a * n * n; w += a; per *= 2.0; a *= 0.5; s += 2.3; }
  return r / w;
}
// Voronoi lặp: x = khoảng tới tâm gần nhất, y = khoảng tới biên, z = mã ô
vec3 voro(vec2 uv, float per, float s) {
  vec2 p = uv * per, c = floor(p), f = fract(p);
  float a = 9.0, b = 9.0, id = 0.0;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec2 g = vec2(float(i), float(j));
    vec2 o = vec2(hh(c + g, per, s), hh(c + g, per, s + 9.0)) * 0.8 + 0.1;
    float d = length(g + o - f);
    if (d < a) { b = a; a = d; id = hh(c + g, per, s + 21.0); } else if (d < b) b = d;
  }
  return vec3(a, b - a, id);
}
float box(vec2 p, vec2 b, float r) { vec2 q = abs(p) - b + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }

struct S { float h, alb, rough, wear, lit; };

// Vỏ tàu: tấm ghép lệch hàng, tấm chẻ đôi, vài tấm có khe thoáng hoặc nắp nổi, đinh tán ở góc
S panels(vec2 uv) {
  const float N = 4.0;
  S s;
  vec2 p = uv * N;
  float row = floor(p.y);
  p.x += step(0.5, hh(vec2(mod(row, N), 1.0), 64.0, 3.0)) * 0.5;
  vec2 c = mod(floor(p), N), f = fract(p), k = vec2(1.0);
  float id = hh(c, 64.0, 5.0), cut = 0.3 + 0.4 * hh(c, 64.0, 6.0);
  if (id < 0.36) { if (f.x < cut) { f.x /= cut; k.x = cut; id = fract(id * 7.3 + 0.11); } else { f.x = (f.x - cut) / (1.0 - cut); k.x = 1.0 - cut; id = fract(id * 5.1 + 0.47); } }
  else if (id < 0.66) { if (f.y < cut) { f.y /= cut; k.y = cut; id = fract(id * 7.3 + 0.21); } else { f.y = (f.y - cut) / (1.0 - cut); k.y = 1.0 - cut; id = fract(id * 5.1 + 0.67); } }
  float id2 = fract(id * 13.7 + 0.31), id3 = fract(id * 31.1 + 0.77);
  vec2 q = (f - 0.5) * k, hb = 0.5 * k;
  float d = -box(q, hb, 0.05); // vào trong tấm là dương, đơn vị ô
  float g = smoothstep(0.0, 0.055, d);
  s.h = g * 0.8 + (id - 0.5) * 0.4 * smoothstep(0.03, 0.07, d);
  s.alb = 0.5 + (id - 0.5) * 0.3;
  s.rough = 0.5 + (id2 - 0.5) * 0.34;
  s.lit = 0.0;
  if (id2 < 0.24 && min(k.x, k.y) > 0.45) { // khe thoáng
    float in1 = smoothstep(0.02, 0.05, -box(q, hb - 0.14, 0.03));
    float sl = smoothstep(0.32, 0.5, abs(fract(f.y * k.y * 9.0) - 0.5));
    s.h -= in1 * (1.0 - sl) * 0.75;
    s.alb *= 1.0 - in1 * (1.0 - sl) * 0.5;
  } else if (id2 < 0.52) { // nắp nổi
    float b1 = -box(q, hb * vec2(0.62, 0.6), 0.04);
    float up = smoothstep(0.0, 0.04, b1);
    s.h += up * 0.45;
    s.alb += up * (id3 - 0.4) * 0.16;
  } else if (id2 > 0.8) { // hàng đèn cửa sổ nhỏ
    vec2 w = vec2(fract(f.x * k.x * 7.0) - 0.5, (f.y - 0.5) * k.y);
    float win = smoothstep(0.02, -0.02, box(w, vec2(0.26, 0.07), 0.03)) * step(0.35, hh(vec2(floor(f.x * k.x * 7.0), id * 60.0), 64.0, 8.0));
    s.lit = win * step(0.05, d);
  }
  vec2 rv = abs(q) - (hb - 0.085);
  float riv = smoothstep(0.036, 0.018, length(rv));
  s.h += riv * 0.35;
  float fine = fb(uv, 24.0, 2.0), dirt = fb(uv * vec2(1.0, 1.0), 6.0, 11.0);
  s.alb *= mix(0.42, 1.0, g);
  s.alb += (fine - 0.5) * 0.1 + (dirt - 0.5) * 0.22;
  s.rough += (dirt - 0.5) * 0.5;
  float edge = 1.0 - smoothstep(0.03, 0.12, d);
  s.wear = clamp(edge * smoothstep(0.52, 0.66, fb(uv, 20.0, 31.0)) * g + smoothstep(0.74, 0.8, fb(uv, 34.0, 5.0)) * 0.6, 0.0, 1.0);
  return s;
}
// Kim loại trần: vệt mài dọc, vết xước, lõm nhẹ
S metal(vec2 uv) {
  S s;
  float br = vn(vec2(uv.x * 128.0, uv.y * 8.0), 128.0, 1.0), dent = fb(uv, 7.0, 4.0), n = fb(uv, 30.0, 9.0);
  float sc = smoothstep(0.985, 1.0, 1.0 - abs(fract(uv.x * 3.0 + uv.y * 5.0 + 0.1 * fb(uv, 4.0, 3.0)) - 0.5) * 2.0);
  s.h = dent * 0.5 + br * 0.06 - sc * 0.1;
  s.alb = 0.5 + (br - 0.5) * 0.14 + (dent - 0.5) * 0.24;
  s.rough = 0.5 + (n - 0.5) * 0.6 + (br - 0.5) * 0.2;
  s.wear = 0.0; s.lit = 0.0;
  return s;
}
// Đá: khối gãy, nếp gấp, khe nứt, hố nhỏ
S rock(vec2 uv) {
  S s;
  vec2 w = uv + (vec2(fb(uv, 4.0, 2.0), fb(uv, 4.0, 7.0)) - 0.5) * 0.16;
  float a = ridge(w, 4.0, 1.0), b = fb(w, 9.0, 5.0), c = fb(uv, 36.0, 8.0);
  vec3 v = voro(w, 7.0, 3.0), v2 = voro(uv, 17.0, 6.0);
  float crack = smoothstep(0.0, 0.09, v.y);
  float pit = smoothstep(0.34, 0.16, v2.x) * step(0.72, v2.z);
  s.h = a * 0.55 + b * 0.5 + (v.z - 0.5) * 0.24 + c * 0.16 - (1.0 - crack) * 0.24 - pit * 0.22;
  s.alb = 0.5 + (s.h - 0.55) * 0.55 + (v.z - 0.5) * 0.14 - (1.0 - crack) * 0.14;
  s.rough = 0.55 + (c - 0.5) * 0.3;
  s.wear = 0.0; s.lit = 0.0;
  return s;
}
// Mặt đất: bụi mịn, sỏi, gợn
S soil(vec2 uv) {
  S s;
  vec3 v = voro(uv, 22.0, 2.0), v2 = voro(uv, 46.0, 5.0);
  float peb = smoothstep(0.42, 0.1, v.x) * step(0.66, v.z), gr = smoothstep(0.5, 0.1, v2.x) * step(0.5, v2.z);
  float big = fb(uv, 5.0, 3.0), fine = fb(uv, 40.0, 6.0);
  s.h = big * 0.6 + peb * 0.42 + gr * 0.16 + fine * 0.18;
  s.alb = 0.5 + (big - 0.5) * 0.5 + (fine - 0.5) * 0.26 + peb * 0.14 - gr * 0.05;
  s.rough = 0.6 + (fine - 0.5) * 0.3;
  s.wear = 0.0; s.lit = 0.0;
  return s;
}
// Sàn trạm: ô vuông lớn có khe, trong ô là vân chống trượt
S deck(vec2 uv) {
  S s;
  vec2 p = uv * 4.0, c = floor(p), f = fract(p);
  float id = hh(c, 4.0, 5.0), d = -box(f - 0.5, vec2(0.5), 0.03), g = smoothstep(0.0, 0.035, d);
  vec2 r = f * 8.0; vec2 ri = floor(r), rf = fract(r) - 0.5;
  if (mod(ri.x + ri.y, 2.0) < 1.0) rf = rf.yx;
  float stud = smoothstep(0.03, -0.03, box(rf, vec2(0.36, 0.11), 0.1)) * step(0.32, id) * smoothstep(0.06, 0.1, d);
  float dirt = fb(uv, 6.0, 11.0), fine = fb(uv, 30.0, 2.0);
  s.h = g * 0.8 + stud * 0.12 + (id - 0.5) * 0.12;
  s.alb = (0.5 + (id - 0.5) * 0.26 + stud * 0.02) * mix(0.4, 1.0, g) + (dirt - 0.5) * 0.3 + (fine - 0.5) * 0.08;
  s.rough = 0.5 + (dirt - 0.5) * 0.6;
  s.wear = smoothstep(0.64, 0.74, fb(uv, 18.0, 21.0)) * 0.7;
  s.lit = 0.0;
  return s;
}
// Da quái: vảy mềm và gân
S skin(vec2 uv) {
  S s;
  vec3 v = voro(uv + (vec2(fb(uv, 5.0, 2.0), fb(uv, 5.0, 4.0)) - 0.5) * 0.08, 14.0, 3.0);
  float b = fb(uv, 6.0, 9.0);
  s.h = smoothstep(0.0, 0.5, v.y) * 0.5 + b * 0.5;
  s.alb = 0.42 + smoothstep(0.0, 0.3, v.y) * 0.14 + (v.z - 0.5) * 0.18 + (b - 0.5) * 0.3;
  s.rough = 0.4 + (b - 0.5) * 0.4;
  s.wear = 0.0; s.lit = 0.0;
  return s;
}
// Pin mặt trời: lưới ô, dây dẫn bạc
S solar(vec2 uv) {
  S s;
  vec2 p = uv * 4.0, c = floor(p), f = fract(p);
  float id = hh(c, 4.0, 2.0), d = -box(f - 0.5, vec2(0.48), 0.06), g = smoothstep(0.0, 0.03, d);
  float wire = smoothstep(0.06, 0.02, abs(fract(f.x * 3.0) - 0.5)) * 0.6;
  s.h = g * 0.4;
  s.alb = mix(0.95, 0.42 + (id - 0.5) * 0.24 + wire * 0.24, g);
  s.rough = 0.35;
  s.wear = (1.0 - g) * 0.8; s.lit = 0.0;
  return s;
}
S at(vec2 uv) {
  uv = fract(uv);
  if (uLayer == 0) return panels(uv);
  if (uLayer == 1) return metal(uv);
  if (uLayer == 2) return rock(uv);
  if (uLayer == 3) return soil(uv);
  if (uLayer == 4) return deck(uv);
  if (uLayer == 5) return skin(uv);
  return solar(uv);
}
void main() {
  S s = at(vUv);
  if (uMode == 0) { gl_FragColor = vec4(s.alb, s.rough, s.wear, s.lit); return; }
  float e = uPx, k = uLayer == 0 || uLayer == 4 || uLayer == 6 ? 0.022 : uLayer == 1 ? 0.012 : 0.05;
  float dx = at(vUv + vec2(e, 0.0)).h - at(vUv - vec2(e, 0.0)).h;
  float dy = at(vUv + vec2(0.0, e)).h - at(vUv - vec2(0.0, e)).h;
  vec2 n = vec2(dx, dy) / (2.0 * e) * k;
  float cav = clamp(0.5 + (s.h - 0.25) * 0.9, 0.0, 1.0);
  gl_FragColor = vec4(clamp(n * 0.5 + 0.5, 0.0, 1.0), clamp(s.h, 0.0, 1.0), cav);
}`;

export interface Surfaces {
  a: THREE.Texture;
  n: THREE.Texture;
}

let made: Surfaces | null = null;

/** Vẽ các lớp vân (một lần). size: cạnh mỗi lớp, điểm ảnh. */
export function bakeSurfaces(r: THREE.WebGLRenderer, size = 512): Surfaces {
  if (made) return made;
  const mk = (): THREE.WebGLArrayRenderTarget =>
    new THREE.WebGLArrayRenderTarget(size, size, LAYERS, {
      depthBuffer: false, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter,
      generateMipmaps: true, anisotropy: Math.min(4, r.capabilities.getMaxAnisotropy()),
    });
  const A = mk(), N = mk();
  const mat = new THREE.ShaderMaterial({
    uniforms: { uLayer: { value: 0 }, uMode: { value: 0 }, uPx: { value: 1 / size } },
    vertexShader: "varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }",
    fragmentShader: FRAG, depthTest: false, depthWrite: false,
  });
  const q = new FullScreenQuad(mat), old = r.getRenderTarget();
  for (const [mode, rt] of [[0, A], [1, N]] as const)
    for (let i = 0; i < LAYERS; i++) {
      mat.uniforms.uLayer!.value = i;
      mat.uniforms.uMode!.value = mode;
      r.setRenderTarget(rt, i);
      q.render(r);
    }
  r.setRenderTarget(old);
  mat.dispose();
  q.dispose();
  made = { a: A.texture, n: N.texture };
  return made;
}
