import * as THREE from "three";
import type { Island } from "../core/state";
import { PAL } from "./palette";

// Mặt biển: một tấm phẳng, một shader, vẽ thẳng ở độ phân giải thấp nên mỗi mảnh = một pixel cảnh.
//  - nước sâu hai tông theo mảng lớn trôi chậm;
//  - vùng nông quanh đảo thành các dải màu đặc, chỉ hoà vào nhau bằng một đường hoà sắc (dither) hẹp;
//  - nét sóng ngắn cong như nét vẽ tay, hiện rồi mờ dần; lấp lánh; bóng mây;
//  - bọt ôm sát bờ cát + một vòng sóng vỗ lan ra;
//  - nhận bóng đổ thật (tàu, chim, cây, đạn) từ đèn mặt trời.
// Hoà sắc khoá theo lưới pixel của thế giới (không theo màn hình) nên không "bò" khi camera chạy.

const MAX_ISLANDS = 24;

export type WaterMesh = THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;

export function makeWater(islands: Island[]): WaterMesh {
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
        cDeep: col(PAL.deep),
        cDeep2: col(PAL.deep2),
        cMid: col(PAL.mid),
        cShallow: col(PAL.shallow),
        cShallow2: col(PAL.shallow2),
        cFoam: col(PAL.foam),
        cSq: col(PAL.squiggle),
        cSqHi: col(PAL.squiggleHi),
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
      uniform vec3 cDeep, cDeep2, cMid, cShallow, cShallow2, cFoam, cSq, cSqHi;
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

        // nước sâu: hai tông, mảng lớn trôi chậm
        float pn = fbm(p * 0.05 + vec2(uT * 0.008, -uT * 0.005));
        vec3 c = pn + (th - 0.5) * 0.05 > 0.56 ? cDeep2 : cDeep;

        // dải nước nông
        if (dw < 4.3 + (th - 0.5) * 0.4) c = cMid;
        if (dw < 2.35 + (th - 0.5) * 0.28) c = cShallow;
        if (dw < 0.95 + (th - 0.5) * 0.2) c = cShallow2;

        // nét sóng: mỗi ô lưới một nét cong ngắn, hiện lên rồi tan
        if (dw > 3.0) {
          float sq = 0.0;
          vec2 cell = floor(p / 3.4);
          for (int j = -1; j <= 1; j++) {
            for (int i = -1; i <= 1; i++) {
              vec2 id = cell + vec2(float(i), float(j));
              vec2 hh = h2(id);
              float life = fract(uT * 0.085 + hh.x * 5.3);
              vec2 q = p - ((id + 0.15 + 0.7 * hh) * 3.4 + vec2(life * 0.6, 0.0));
              float len = 0.7 + 0.55 * hh.y;
              if (abs(q.x) > len) continue;
              float y = 0.17 * sin(q.x * 3.2 + hh.y * 6.2831);
              float fade = sin(life * 3.14159) * 1.35 - abs(q.x) / len * 0.75;
              if (abs(q.y - y) < lineZ * 0.55 && th < fade) sq = max(sq, (hh.x > 0.7 && life > 0.35 && life < 0.6) ? 2.0 : 1.0);
            }
          }
          if (sq > 1.5) c = cSqHi;
          else if (sq > 0.5) c = cSq;
        }

        // bọt ôm bờ (thở nhẹ) và vòng sóng vỗ lan ra
        float fb = 0.17 + 0.07 * sin(uT * 1.8 + p.x * 0.6 + p.y * 0.45);
        if (d < fb) c = cFoam;
        float ring = fract(uT * 0.26 + vnoise(p * 0.22) * 0.7);
        if (abs(d - (0.38 + ring * 1.4)) < lineZ * 0.6 && th < (1.0 - ring) * 1.15) c = mix(c, cFoam, 0.75);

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

        // lấp lánh
        if (dw > 2.0 && h1(pix + floor(uT * 2.5) * 13.0) > 0.9986) c = mix(c, vec3(1.0), 0.7);

        // bóng mây
        float cl = fbm(p * 0.022 + vec2(uT * 0.012, uT * 0.006));
        if (cl + (th - 0.5) * 0.04 > 0.6) c *= 0.9;

        // bóng đổ thật
        if (getShadowMask() < 0.5) c *= vec3(0.64, 0.72, 0.86);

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
