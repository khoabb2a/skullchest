import * as THREE from "three";
import type { Island } from "../core/state";
import { PAL } from "./palette";

// Nền không gian (thay mặt biển từ 18/12/2026): một tấm phẳng, một shader, vẽ thẳng ở độ phân giải thấp nên mỗi mảnh = một pixel cảnh.
//  - nước sâu hai tông theo mảng lớn trôi chậm;
//  - vùng nông quanh đảo thành các dải màu đặc, chỉ hoà vào nhau bằng một đường hoà sắc (dither) hẹp;
//  - nét sóng ngắn cong như nét vẽ tay, hiện rồi mờ dần; lấp lánh; bóng mây;
//  - bọt ôm sát bờ cát + một vòng sóng vỗ lan ra;
//  - nhận bóng đổ thật (tàu, chim, cây, đạn) từ đèn mặt trời.
// Hoà sắc khoá theo lưới pixel của thế giới (không theo màn hình) nên không "bò" khi camera chạy.

const MAX_ISLANDS = 24;

export type WaterMesh = THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;

/** Tông không gian theo chương: nền sâu, nền hai, tinh vân lớn, tinh vân nhỏ (0 = mặc định trong bảng màu). */
export const SPACE_TONES: Record<number, [number, number, number, number]> = {
  0: [PAL.deep, PAL.deep2, PAL.mid, PAL.shallow],
  1: [PAL.deep, PAL.deep2, 0x1f5a5e, 0x2c8a78],
  2: [0x0a1626, 0x0f2030, 0x2a4a3a, 0x1f5a62],
  3: [0x170f2c, 0x221338, 0x6a2a4a, 0x7a4a2e],
  4: [0x100c30, 0x191344, 0x45288a, 0x2c4ab8],
  5: [0x0a1026, 0x141c3a, 0x5a4420, 0x2c4c8a],
  6: [0x160a2a, 0x241040, 0x6a2468, 0x4a34a8],
};

export function makeWater(islands: Island[], tone = 0): WaterMesh {
  const T = SPACE_TONES[tone] ?? SPACE_TONES[0]!;
  const isl: THREE.Vector4[] = [];
  const ph: THREE.Vector4[] = [];
  for (let i = 0; i < MAX_ISLANDS; i++) {
    const I = islands[i];
    isl.push(I ? new THREE.Vector4(I.x, I.z, I.r, 0) : new THREE.Vector4());
    ph.push(I ? new THREE.Vector4(I.pa, I.pb, 0, 0) : new THREE.Vector4());
  }
  const col = (h: number): { value: THREE.Color } => ({ value: new THREE.Color(h) });
  const mat = new THREE.ShaderMaterial({
    lights: true,
    uniforms: THREE.UniformsUtils.merge([
      THREE.UniformsLib.lights,
      {
        uT: { value: 0 },
        uNight: { value: 0 },
        uN: { value: Math.min(islands.length, MAX_ISLANDS) },
        uI: { value: isl },
        uP: { value: ph },
        uCamR: { value: new THREE.Vector3(1, 0, 0) },
        uCamU: { value: new THREE.Vector3(0, 0.8, -0.6) },
        uWpp: { value: 0.08 },
        uSinP: { value: 0.83 },
        uTint: { value: new THREE.Color(1, 1, 1) },
        // Vực Thẳm của Kraken (x, z, bán kính, độ hiện) và độ xoáy giai đoạn 2
        uLair: { value: new THREE.Vector4(0, 0, 0, 0) },
        uVortex: { value: 0 },
        // sóng lớn của cá voi (x, z, bán kính, độ hiện) và bóng cá voi dưới nước (x, z, độ hiện)
        uWave: { value: new THREE.Vector4(0, 0, 0, 0) },
        uWhale: { value: new THREE.Vector4(0, 0, 0, 0) },
        uNightTint: { value: new THREE.Color(0.34, 0.42, 0.74) },
        cDeep: col(T[0]),
        cDeep2: col(T[1]),
        cMid: col(T[2]),
        cShallow: col(T[3]),
        cShallow2: col(PAL.shallow2),
        cFoam: col(PAL.foam),
        cSq: col(PAL.squiggle),
        cSqHi: col(PAL.squiggleHi),
        cGlowA: col(PAL.glowAlly),
        cGlowF: col(PAL.glowFoe),
        uS: { value: Array.from({ length: 16 }, () => new THREE.Vector4()) },
        uSN: { value: 0 },
      },
    ]),
    vertexShader: /* glsl */ `
      #include <common>
      #include <shadowmap_pars_vertex>
      varying vec3 vWP;
      void main() {
        vec3 transformed = vec3(position);
        vec3 objectNormal = vec3(normal);
        vec3 transformedNormal = normalMatrix * objectNormal;
        vec4 worldPosition = modelMatrix * vec4(transformed, 1.0);
        vec4 mvPosition = viewMatrix * worldPosition;
        vWP = worldPosition.xyz;
        gl_Position = projectionMatrix * mvPosition;
        #include <shadowmap_vertex>
      }`,
    fragmentShader: /* glsl */ `
      #include <common>
      #include <packing>
      #include <lights_pars_begin>
      #include <shadowmap_pars_fragment>
      #include <shadowmask_pars_fragment>
      uniform float uT, uNight, uWpp, uSinP;
      uniform int uN;
      uniform vec4 uI[${MAX_ISLANDS}];
      uniform vec4 uP[${MAX_ISLANDS}];
      uniform vec3 uCamR, uCamU, uTint, uNightTint;
      uniform vec4 uLair, uWave, uWhale;
      uniform float uVortex;
      uniform vec3 cDeep, cDeep2, cMid, cShallow, cShallow2, cFoam, cSq, cSqHi, cGlowA, cGlowF;
      uniform vec4 uS[16];
      uniform int uSN;
      varying vec3 vWP;

      float h1(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      vec2 h2(vec2 p) { return fract(sin(vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)))) * 43758.5453); }
      float vnoise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(h1(i), h1(i + vec2(1.0, 0.0)), f.x), mix(h1(i + vec2(0.0, 1.0)), h1(i + vec2(1.0, 1.0)), f.x), f.y);
      }
      float fbm(vec2 p) { return vnoise(p) * 0.55 + vnoise(p * 2.03 + 7.1) * 0.3 + vnoise(p * 4.11 + 3.7) * 0.15; }
      float bayer2(vec2 a) { a = floor(a); return fract(a.x / 2.0 + a.y * a.y * 0.75); }
      float bayer4(vec2 a) { return bayer2(0.5 * a) * 0.25 + bayer2(a); }

      void main() {
        vec2 p = vWP.xz;
        vec2 pix = floor(vec2(dot(vWP, uCamR), dot(vWP, uCamU)) / uWpp);
        float th = bayer4(pix) + 0.03125;
        float lineZ = uWpp / uSinP;

        // khoảng cách tới bờ gần nhất (cùng hàm hình dạng với lõi game)
        float d = 1e3;
        for (int i = 0; i < ${MAX_ISLANDS}; i++) {
          if (i >= uN) break;
          vec2 e = p - uI[i].xy;
          float L = length(e);
          if (L - uI[i].z * 1.25 > d) continue;
          float a = atan(e.y, e.x);
          float r = uI[i].z * (1.0 + 0.13 * sin(3.0 * a + uP[i].x) + 0.07 * sin(5.0 * a + uP[i].y));
          d = min(d, L - r);
        }
        float dw = d + (fbm(p * 0.33) - 0.5) * 1.3;

        // không gian: nền xanh than hai tông, tinh vân tím và xanh lơ trôi rất chậm (thay nước sâu)
        float pn = fbm(p * 0.05 + vec2(uT * 0.004, -uT * 0.003));
        vec3 c = pn + (th - 0.5) * 0.05 > 0.56 ? cDeep2 : cDeep;
        float nb = fbm(p * 0.028 + vec2(-uT * 0.003, uT * 0.002) + 11.0);
        if (nb + (th - 0.5) * 0.06 > 0.6) c = mix(c, cMid, 0.55);
        if (nb + (th - 0.5) * 0.06 > 0.68) c = mix(c, cMid, 0.8);
        float nt = fbm(p * 0.035 + vec2(uT * 0.002, uT * 0.003) + 37.0);
        if (nt + (th - 0.5) * 0.06 > 0.64) c = mix(c, cShallow, 0.45);

        // sao: một pixel, khoá theo lưới thế giới; vài sao lớn nhấp nháy
        float hs = h1(pix * 0.7 + 3.1);
        if (hs > 0.9965) c = mix(c, cSqHi, 0.85);
        else if (hs > 0.991) c = mix(c, cSq, 0.6);
        if (hs > 0.99965 && sin(uT * 2.0 + hs * 900.0) > 0.0) c = cFoam;

        // bụi và đá vụn thưa dần quanh thiên thể: hạt rời, không thành mảng (nhìn như nước nông)
        if (dw < 1.3 && (1.0 - dw / 1.3) * 0.5 > th) c = mix(c, cShallow2, 0.13);
        if (dw < 3.4) {
          float g = h1(floor(pix / 2.0) * 1.37 + 5.0), g1 = h1(pix * 1.91 + 2.0), f = 1.0 - max(dw, 0.0) / 3.4;
          if (g > 1.0 - 0.05 * f) c = mix(c, cShallow2, 0.42);
          else if (g1 > 1.0 - 0.055 * f) c = mix(c, cShallow2, 0.3);
        }

        // quầng sáng dưới tàu (thay bóng đổ): xanh lơ phe ta, đỏ phe địch
        for (int i = 0; i < 16; i++) {
          if (i >= uSN) break;
          float k = 1.0 - length(p - uS[i].xy) / uS[i].z;
          if (k <= 0.0) continue;
          vec3 g = uS[i].w > 0.0 ? cGlowA : cGlowF;
          if (k * 0.9 > th) c = mix(c, g, 0.18 + 0.22 * k);
        }

        // Vực Thẳm: nước tối dần vào tâm theo bậc hoà sắc, tay xoáy trôi chậm; giai đoạn 2 xoáy nhanh, sủi bọt
        if (uLair.w > 0.001) {
          vec2 e = p - uLair.xy;
          float L = length(e);
          if (L < uLair.z * 1.2) {
            float k = (1.0 - smoothstep(uLair.z * 0.25, uLair.z * 1.1, L)) * uLair.w;
            vec3 abyss = vec3(0.07, 0.07, 0.2);
            if (k > th * 0.85) c = mix(c, abyss, 0.45);
            if (k > 0.45 + th * 0.35) c = mix(c, abyss * 0.6, 0.6);
            float a = atan(e.y, e.x);
            float spin = uT * (0.35 + 2.2 * uVortex);
            float arm = sin(a * 3.0 + log(L + 0.4) * (3.5 + 3.0 * uVortex) + spin * 2.0);
            float band = (1.0 - smoothstep(uLair.z * 0.75, uLair.z * 1.15, L)) * step(1.4, L);
            if (arm > 0.82 - 0.22 * uVortex && band * uLair.w > th) c = mix(c, uVortex > 0.15 ? cFoam : cSqHi, 0.3 + 0.38 * uVortex);
            if (h1(pix + floor(uT * 6.0) * 7.0) > 0.992 - 0.01 * uVortex && L < uLair.z * 0.8) c = mix(c, cFoam, 0.8);
          }
        }

        // bóng cá voi dưới nước và sóng lớn lan ra
        if (uWhale.z > 0.001) {
          float L = length((p - uWhale.xy) * vec2(1.0, 0.75));
          if (L < 3.2 && th < uWhale.z * (1.15 - L / 3.2)) c = mix(c, cDeep * 0.55, 0.7);
        }
        if (uWave.w > 0.001) {
          float dr = length(p - uWave.xy) - uWave.z;
          if (abs(dr) < 0.42 && th < uWave.w * 1.3) c = cFoam;
          else if (dr < 0.0 && dr > -1.8 && th < uWave.w * 0.7 * (1.0 + dr / 1.8)) c = mix(c, cDeep2 * 0.8, 0.55);
          else if (dr > 0.0 && dr < 0.9 && th < uWave.w * 0.6 * (1.0 - dr / 0.9)) c = mix(c, cShallow2, 0.6);
        }

        // bóng đổ thật
        if (getShadowMask() < 0.5) c *= vec3(0.82, 0.84, 0.9);

        c *= uTint;
        c = mix(c, c * uNightTint, uNight);
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(120, 120), mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  return mesh;
}
