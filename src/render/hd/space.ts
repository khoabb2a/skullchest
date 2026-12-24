import * as THREE from "three";
import { FullScreenQuad } from "three/addons/postprocessing/Pass.js";
import type { Island } from "../../core/state";
import type { WaterMesh } from "../water";
import type { Tone } from "./tones";

// Nền không gian nét cao. Mọi lớp mây vẽ sẵn một lần ra ảnh lặp liền mạch rồi chỉ lấy mẫu lúc chơi (rẻ hơn tính nhiễu từng
// điểm ảnh): tinh vân xa trôi chậm theo camera, mây giữa, sương sát mặt phẳng cuộn quanh chân thiên thể và nhận bóng tàu.
// Sao là điểm riêng nhiều tầng; hành tinh lớn là một tấm phẳng tính cầu trong shader.

const NOISE = /* glsl */ `
float hh(vec2 p, float per, float s) { p = mod(p, per); vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973) + s * 0.1379); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float vn(vec2 p, float per, float s) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  return mix(mix(hh(i, per, s), hh(i + vec2(1.0, 0.0), per, s), f.x), mix(hh(i + vec2(0.0, 1.0), per, s), hh(i + vec2(1.0, 1.0), per, s), f.x), f.y);
}
float fb(vec2 uv, float per, float s) {
  float a = 0.5, r = 0.0, w = 0.0;
  for (int i = 0; i < 7; i++) { r += a * vn(uv * per, per, s); w += a; per *= 2.0; a *= 0.52; s += 1.7; }
  return r / w;
}
float ridge(vec2 uv, float per, float s) {
  float a = 0.5, r = 0.0, w = 0.0;
  for (int i = 0; i < 6; i++) { float n = 1.0 - abs(vn(uv * per, per, s) * 2.0 - 1.0); r += a * n * n; w += a; per *= 2.0; a *= 0.52; s += 2.3; }
  return r / w;
}`;

const VERT = "varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }";

/** Ảnh tinh vân xa: màu mã hoá căn bậc hai cho vùng tối đỡ vằn; a = độ dày mây (sao mờ sau mây). */
const FAR = /* glsl */ `
precision highp float;
uniform vec3 cBase, cA, cB, cHot, cDust; varying vec2 vUv;
${NOISE}
void main() {
  vec2 uv = vUv;
  vec2 q = vec2(fb(uv, 3.0, 1.0), fb(uv, 3.0, 7.0)) - 0.5;
  vec2 r = vec2(fb(uv + q * 0.26, 4.0, 13.0), fb(uv + q * 0.26, 4.0, 17.0)) - 0.5;
  float f = fb(uv + r * 0.42, 4.0, 23.0);
  float fil = ridge(uv + r * 0.3 + q * 0.1, 5.0, 29.0);
  float d = smoothstep(0.36, 0.74, f * 0.8 + fil * 0.32 - 0.06);
  float reg = smoothstep(0.38, 0.62, fb(uv + q * 0.35 + 0.37, 2.0, 41.0));
  float glow = smoothstep(0.52, 0.82, fb(uv + r * 0.3 + 0.61, 3.0, 47.0));
  vec3 cloud = mix(cA, cB, reg);
  vec3 c = cBase * (0.7 + 0.6 * f);
  c = mix(c, cloud * 0.5, d * 0.85);
  c += cloud * pow(d, 2.0) * smoothstep(0.35, 0.8, fil) * 0.95;
  // lõi rực và sợi sáng
  float core = pow(clamp(d * 1.05, 0.0, 1.0), 3.0) * glow;
  c += mix(cloud * 1.25, cHot, 0.42) * core * (0.3 + 0.75 * smoothstep(0.45, 0.85, fil));
  c += mix(cHot, vec3(1.0), 0.15) * pow(core * fil * 1.25, 3.0) * 0.55;
  // dải bụi tối cắt ngang mây
  float lane = smoothstep(0.5, 0.78, ridge(uv + r * 0.36 + 0.6, 3.0, 53.0)) * smoothstep(0.1, 0.6, d);
  c = mix(c, cDust, lane * 0.72);
  // sao li ti xa xôi, dày hơn ở chỗ mây rực
  float st = hh(floor(uv * 2048.0), 2048.0, 3.0), st2 = hh(floor(uv * 1024.0), 1024.0, 5.0);
  float th = 0.9968 - core * 0.004;
  if (st > th) c += vec3(0.5, 0.58, 0.75) * (st - th) / (1.0 - th) * (1.0 - lane) * 0.7;
  if (st2 > 0.9988) c += vec3(0.9, 0.85, 1.0) * 0.4 * (1.0 - lane);
  gl_FragColor = vec4(sqrt(clamp(c, 0.0, 1.0)), d);
}`;

/** Ảnh sương: r = mây mềm, g = sợi mảnh, b = nhiễu mịn, a = mảng lớn. */
const NEAR = /* glsl */ `
precision highp float;
varying vec2 vUv;
${NOISE}
void main() {
  vec2 uv = vUv;
  vec2 q = vec2(fb(uv, 4.0, 3.0), fb(uv, 4.0, 9.0)) - 0.5;
  vec2 r = vec2(fb(uv + q * 0.3, 6.0, 15.0), fb(uv + q * 0.3, 6.0, 21.0)) - 0.5;
  gl_FragColor = vec4(fb(uv + r * 0.34, 5.0, 33.0), ridge(uv + r * 0.26 + q * 0.14, 7.0, 39.0), fb(uv, 32.0, 45.0), fb(uv + q * 0.4, 2.0, 51.0));
}`;

function bake(r: THREE.WebGLRenderer, size: number, m: THREE.ShaderMaterial): THREE.Texture {
  const rt = new THREE.WebGLRenderTarget(size, size, {
    depthBuffer: false, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, anisotropy: 2,
  });
  const q = new FullScreenQuad(m), old = r.getRenderTarget();
  r.setRenderTarget(rt);
  q.render(r);
  r.setRenderTarget(old);
  q.dispose();
  return rt.texture;
}

const farOf = new Map<number, THREE.Texture>();
let near: THREE.Texture | null = null;
/** Cạnh ảnh tinh vân (máy yếu hoặc bộ kiểm có thể hạ xuống). */
export const BAKE = { far: 2048, near: 1024 };

const C = (h: number): THREE.Color => new THREE.Color(h);

let mats: { far: THREE.ShaderMaterial; near: THREE.ShaderMaterial } | null = null;
/** Hai vật liệu vẽ mây, giữ lại dùng cho mọi vùng (view.ts gửi dịch sớm cùng loạt vân bề mặt). */
export function cloudMats(): { far: THREE.ShaderMaterial; near: THREE.ShaderMaterial } {
  const mk = (fragmentShader: string, uniforms: Record<string, THREE.IUniform>): THREE.ShaderMaterial => new THREE.ShaderMaterial({ uniforms, vertexShader: VERT, fragmentShader, depthTest: false, depthWrite: false });
  return (mats ??= { far: mk(FAR, { cBase: { value: C(0) }, cA: { value: C(0) }, cB: { value: C(0) }, cHot: { value: C(0) }, cDust: { value: C(0) } }), near: mk(NEAR, {}) });
}

function textures(r: THREE.WebGLRenderer, id: number, T: Tone): { far: THREE.Texture; near: THREE.Texture } {
  const M = cloudMats();
  near ??= bake(r, BAKE.near, M.near);
  let far = farOf.get(id);
  if (!far) {
    const u = M.far.uniforms;
    for (const [k, v] of [["cBase", T.base], ["cA", T.a], ["cB", T.b], ["cHot", T.hot], ["cDust", T.dust]] as const) (u[k]!.value as THREE.Color).setHex(v);
    farOf.set(id, (far = bake(r, BAKE.far, M.far)));
  }
  return { far, near };
}

const FIELD = 512;
/** Khoảng cách tới bờ thiên thể gần nhất trên cả bản đồ (r = 0..16 đơn vị), vẽ một lần khi dựng cảnh. */
function field(r: THREE.WebGLRenderer, islands: Island[], half: number): THREE.WebGLRenderTarget {
  const n = Math.max(1, Math.min(48, islands.length));
  const I = Array.from({ length: n }, (_, i) => (islands[i] ? new THREE.Vector4(islands[i]!.x, islands[i]!.z, islands[i]!.r, islands[i]!.kind === "rock" ? 1 : 0) : new THREE.Vector4(1e4, 1e4, 0, 0)));
  const P = Array.from({ length: n }, (_, i) => new THREE.Vector2(islands[i]?.pa ?? 0, islands[i]?.pb ?? 0));
  const rt = new THREE.WebGLRenderTarget(FIELD, FIELD, { depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, type: THREE.HalfFloatType });
  const m = new THREE.ShaderMaterial({
    uniforms: { uI: { value: I }, uP: { value: P }, uH: { value: half } }, vertexShader: VERT, depthTest: false, depthWrite: false,
    fragmentShader: /* glsl */ `uniform vec4 uI[${n}]; uniform vec2 uP[${n}]; uniform float uH; varying vec2 vUv;
      void main() {
        vec2 p = (vUv * 2.0 - 1.0) * uH; float d = 40.0, k = 0.0;
        for (int i = 0; i < ${n}; i++) {
          vec2 e = p - uI[i].xy; float a = atan(e.y, e.x), r = uI[i].z * (1.0 + 0.13 * sin(3.0 * a + uP[i].x) + 0.07 * sin(5.0 * a + uP[i].y));
          float q = length(e) - r;
          if (q < d) { d = q; k = uI[i].w; }
        }
        gl_FragColor = vec4(d, k, 0.0, 1.0);
      }`,
  });
  const q = new FullScreenQuad(m), old = r.getRenderTarget();
  r.setRenderTarget(rt);
  q.render(r);
  r.setRenderTarget(old);
  m.dispose();
  q.dispose();
  return rt;
}

export interface Space {
  mesh: WaterMesh;
  /** Vật thể đi kèm (sao, hành tinh) để thêm vào cảnh. */
  extras: THREE.Object3D;
  /** Ảnh nhiễu dùng chung cho hiệu ứng. */
  noise: THREE.Texture;
  update(cam: THREE.Vector3, t: number, sinP: number): void;
  dispose(): void;
}

export function makeSpace(r: THREE.WebGLRenderer, islands: Island[], toneId: number, T: Tone, half: number, sun: THREE.Vector3, seed: number): Space {
  const tex = textures(r, toneId, T), fd = field(r, islands, half);
  const mat = new THREE.ShaderMaterial({
    lights: true,
    uniforms: THREE.UniformsUtils.merge([
      THREE.UniformsLib.lights,
      {
        uT: { value: 0 }, uNight: { value: 0 }, uTint: { value: C(0xffffff) }, uCam: { value: new THREE.Vector2() }, uHalf: { value: half },
        // giữ các đồng phục mà view.ts vẫn đặt cho nền pixel
        uCamR: { value: new THREE.Vector3() }, uCamU: { value: new THREE.Vector3() }, uWpp: { value: 0 }, uSinP: { value: 0.8 }, uS: { value: Array.from({ length: 16 }, () => new THREE.Vector4()) }, uSN: { value: 0 },
        uLair: { value: new THREE.Vector4() }, uVortex: { value: 0 }, uWave: { value: new THREE.Vector4() }, uWhale: { value: new THREE.Vector4() },
        cBase: { value: C(T.base) }, cA: { value: C(T.a) }, cB: { value: C(T.b) }, cHot: { value: C(T.hot) }, cMist: { value: C(T.mist) },
      },
    ]),
    vertexShader: /* glsl */ `
      #include <common>
      #include <shadowmap_pars_vertex>
      varying vec3 vWP;
      void main() {
        vec3 transformed = position;
        vec3 transformedNormal = normalMatrix * normal;
        vec4 worldPosition = modelMatrix * vec4(transformed, 1.0);
        vWP = worldPosition.xyz;
        gl_Position = projectionMatrix * viewMatrix * worldPosition;
        #include <shadowmap_vertex>
      }`,
    fragmentShader: /* glsl */ `
      #include <common>
      #include <packing>
      #include <lights_pars_begin>
      #include <shadowmap_pars_fragment>
      #include <shadowmask_pars_fragment>
      uniform sampler2D tFar, tNear, tField;
      uniform float uT, uNight, uHalf, uVortex;
      uniform vec2 uCam;
      uniform vec3 uTint, cBase, cA, cB, cHot, cMist;
      uniform vec4 uLair, uWave, uWhale;
      varying vec3 vWP;
      void main() {
        vec2 p = vWP.xz;
        // tầng xa: trôi bằng 1/4 tốc độ camera
        vec4 F = texture2D(tFar, (p - uCam * 0.76) / 92.0 + vec2(uT * 0.00035, -uT * 0.0002));
        vec3 c = F.rgb * F.rgb * 0.92;
        // mây giữa
        vec2 pm = p - uCam * 0.42;
        vec4 M = texture2D(tNear, pm / 74.0 + vec2(uT * 0.0009, uT * 0.0005) + 0.31);
        vec3 mid = mix(cA, cB, smoothstep(0.35, 0.65, M.a));
        float md = smoothstep(0.44, 0.76, M.r + (M.g - 0.4) * 0.35);
        c = mix(c, mid * (0.24 + 0.5 * M.g) + c * 0.45, md * 0.55);
        // sương sát mặt phẳng, cuộn chậm
        vec4 N1 = texture2D(tNear, p / 43.0 + vec2(uT * 0.0016, uT * 0.0011));
        vec4 N2 = texture2D(tNear, p / 17.0 + vec2(-uT * 0.0032, uT * 0.0021) + (N1.rg - 0.5) * 0.07);
        float mist = smoothstep(0.42, 0.86, N1.r * 0.62 + N2.r * 0.46);
        // quanh thiên thể: bóng tiếp xúc rồi quầng sương sáng ôm chân, sợi tơ tản ra ngoài
        vec2 f = texture2D(tField, p / uHalf * 0.5 + 0.5).rg;
        float d = f.x, rock = f.y;
        // bụi mỏng quanh thiên thể có trọng lực: mềm, không sợi, để không ra dáng bọt sóng; thiên thạch nhỏ thì không có
        float soft = smoothstep(0.34, 0.72, N2.r * 0.6 + N1.r * 0.4);
        float dw = max(d + (N1.r - 0.5) * 2.2, 0.0);
        float dust = (1.0 - rock) * exp(-dw * 0.42) * step(d, 16.0);
        float k = clamp(mist * 0.24 + dust * (0.08 + 0.34 * soft), 0.0, 0.6);
        vec3 lit = cMist * (0.42 + 0.3 * mist + 0.5 * dust * soft);
        // bóng tàu chỉ thoáng trên lớp sương: gợi độ cao mà không biến nền thành mặt đất
        float sh = getShadowMask();
        c = mix(c, lit, k);
        c += cMist * exp(-max(d, 0.0) * mix(0.95, 2.2, rock)) * mix(0.3, 0.1, rock);
        c *= mix(0.74, 1.0, sh);
        c *= 1.0 - 0.3 * exp(-max(d, 0.0) * 4.2);

        // Vực Thẳm: xoáy tối nuốt mây, tay xoáy rực dần ở giai đoạn 2
        if (uLair.w > 0.001) {
          vec2 e = p - uLair.xy; float L = length(e);
          if (L < uLair.z * 1.35) {
            float in1 = (1.0 - smoothstep(uLair.z * 0.2, uLair.z * 1.25, L)) * uLair.w;
            float a = atan(e.y, e.x), spin = uT * (0.35 + 2.2 * uVortex);
            float arm = sin(a * 3.0 + log(L + 0.4) * (3.5 + 3.0 * uVortex) + spin * 2.0 + (N2.r - 0.5) * 3.0);
            c *= 1.0 - 0.86 * in1;
            c += mix(vec3(0.32, 0.14, 0.75), vec3(0.2, 0.95, 0.9), uVortex) * smoothstep(0.25, 1.0, arm) * in1 * smoothstep(0.6, 3.0, L) * (0.5 + 1.1 * uVortex) * (0.5 + N2.g);
          }
        }
        if (uWhale.z > 0.001) c *= 1.0 - 0.6 * uWhale.z * smoothstep(4.2, 1.2, length((p - uWhale.xy) * vec2(1.0, 0.8)));
        if (uWave.w > 0.001) {
          float dr = length(p - uWave.xy) - uWave.z + (N2.r - 0.5) * 0.8;
          c += mix(cMist * 1.6, vec3(1.0), 0.16) * uWave.w * (exp(-dr * dr * 3.0) * 1.3 + step(dr, 0.0) * exp(dr * 0.5) * 0.35 * N2.g * 2.0);
        }
        c *= uTint;
        c *= 1.0 - 0.3 * uNight;
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
  // UniformsUtils.merge sao chép ảnh: gắn ảnh sau khi gộp
  mat.uniforms.tFar = { value: tex.far };
  mat.uniforms.tNear = { value: tex.near };
  mat.uniforms.tField = { value: fd.texture };
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(150, 150), mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  mesh.renderOrder = -10;

  const extras = new THREE.Group();
  const stars = makeStars(seed, fd.texture, half), planet = makePlanet(T, tex.near, sun, seed);
  extras.add(stars, planet);
  return {
    mesh: mesh as WaterMesh,
    extras,
    noise: tex.near,
    update(cam, t, sinP) {
      (mat.uniforms.uCam!.value as THREE.Vector2).set(cam.x, cam.z);
      for (const o of [stars, planet]) {
        const u = (o.material as THREE.ShaderMaterial).uniforms;
        (u.uCam!.value as THREE.Vector2).set(cam.x, cam.z);
        u.uT!.value = t;
        u.uSinP!.value = sinP;
      }
      (stars.material as THREE.ShaderMaterial).uniforms.uPx!.value = r.getPixelRatio();
    },
    dispose() {
      mesh.geometry.dispose();
      mat.dispose();
      fd.dispose();
      for (const o of [stars, planet]) {
        o.geometry.dispose();
        (o.material as THREE.Material).dispose();
      }
    },
  };
}

function rnd(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
}

const TILE = 96;
/** Sao nhiều tầng: mỗi sao trôi theo độ sâu của nó, quấn vòng quanh camera nên phủ mọi nơi. */
function makeStars(seed: number, fieldTex: THREE.Texture, half: number, n = 1500): THREE.Points {
  const R = rnd(seed + 77), pos = new Float32Array(n * 3), inf = new Float32Array(n * 4), col = new Float32Array(n * 3), c = new THREE.Color();
  for (let i = 0; i < n; i++) {
    const near = Math.pow(R(), 2.2);
    pos.set([(R() - 0.5) * TILE, 0, (R() - 0.5) * TILE], i * 3);
    const big = R() < 0.022;
    // độ sâu (tốc độ trôi), cỡ, pha nhấp nháy, sao chữ thập
    inf.set([0.14 + near * 0.5, big ? 9 + R() * 9 : 1.1 + near * 1.5 + R() * 0.7, R() * 6.28, big ? 1 : 0], i * 4);
    const k = R();
    c.setHex(k < 0.18 ? 0xffd2a0 : k < 0.3 ? 0xffb0a0 : k < 0.62 ? 0xffffff : 0xa8ccff).multiplyScalar(big ? 1.9 : 0.35 + R() * R() * 1.9);
    col.set([c.r, c.g, c.b], i * 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setAttribute("aInf", new THREE.BufferAttribute(inf, 4));
  g.setAttribute("color", new THREE.BufferAttribute(col, 3));
  const m = new THREE.ShaderMaterial({
    uniforms: { uCam: { value: new THREE.Vector2() }, uT: { value: 0 }, uSinP: { value: 0.64 }, uPx: { value: 1 }, tField: { value: fieldTex }, uHalf: { value: half } },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `attribute vec4 aInf; attribute vec3 color; uniform vec2 uCam; uniform float uT, uPx, uHalf; uniform sampler2D tField; varying vec3 vC; varying float vB;
      void main() {
        vec2 rel = mod(position.xz - uCam * aInf.x + ${TILE / 2}.0, ${TILE}.0) - ${TILE / 2}.0;
        vC = color * (0.72 + 0.28 * sin(uT * (0.6 + aInf.x * 3.0) + aInf.z * 7.0));
        vB = aInf.w;
        vec2 at = uCam + rel;
        if (texture2D(tField, at / uHalf * 0.5 + 0.5).r < 0.9) vC = vec3(0.0); // không lấm lên chân thiên thể
        // nhích về phía mắt để mặt phẳng nền không cắt mất nửa dưới của sao
        vec4 vp = viewMatrix * vec4(at.x, 0.0, at.y, 1.0);
        vp.z += 0.62;
        gl_Position = projectionMatrix * vp;
        gl_PointSize = aInf.y * max(1.0, uPx) * (aInf.w > 0.5 ? 1.9 : 1.6);
      }`,
    fragmentShader: /* glsl */ `varying vec3 vC; varying float vB;
      void main() {
        vec2 q = gl_PointCoord * 2.0 - 1.0; float r = length(q), a;
        if (vB > 0.5) {
          vec2 b = abs(q);
          a = exp(-r * r * 46.0) * 1.5 + exp(-r * 5.2) * 0.16;
          a += exp(-b.y * 26.0) * exp(-b.x * 4.4) * 0.5 + exp(-b.x * 26.0) * exp(-b.y * 4.4) * 0.5;
          a *= smoothstep(1.0, 0.55, r);
        } else a = exp(-r * r * 3.6) * smoothstep(1.0, 0.7, r);
        gl_FragColor = vec4(vC * a, a);
      }`,
  });
  const o = new THREE.Points(g, m);
  o.frustumCulled = false;
  o.renderOrder = -8;
  return o;
}

/** Hành tinh lớn phía xa, có khí quyển, dải mây, vành; trôi chậm bằng 1/5 tốc độ camera. */
function makePlanet(T: Tone, noise: THREE.Texture, sun: THREE.Vector3, seed: number): THREE.Mesh {
  // đặt lệch phải (nắng từ trái) để phần sáng quay về giữa màn hình
  const R = rnd(seed + 5), radius = 7.5 + R() * 2.5;
  const g = new THREE.PlaneGeometry(2, 2);
  const m = new THREE.ShaderMaterial({
    uniforms: {
      uCam: { value: new THREE.Vector2() }, uT: { value: 0 }, uSinP: { value: 0.64 }, tN: { value: noise },
      uAt: { value: new THREE.Vector2(12 + R() * 6, -8 + R() * 12) }, uR: { value: radius }, uRing: { value: T.ring ? 1 : 0 },
      c0: { value: C(T.planet[0]) }, c1: { value: C(T.planet[1]) }, c2: { value: C(T.planet[2]) }, cAt: { value: C(T.rim) }, cSun: { value: C(T.sun) },
      // nắng trong hệ màn hình (x phải, y lên, z về phía mắt)
      uSun: { value: new THREE.Vector3(sun.x, 0, 0).set(sun.x, sun.y * 0.77 - sun.z * 0.64, sun.y * 0.64 + sun.z * 0.77).normalize() },
      uTilt: { value: 0.35 + R() * 0.3 }, uSeed: { value: R() },
    },
    transparent: true, depthWrite: false,
    vertexShader: /* glsl */ `uniform vec2 uCam, uAt; uniform float uR, uSinP; varying vec2 vQ;
      void main() {
        vQ = position.xy * 2.6;
        vec2 rel = uAt - uCam * 0.2;
        gl_Position = projectionMatrix * viewMatrix * vec4(uCam.x + rel.x + vQ.x * uR, 0.012, uCam.y + rel.y - vQ.y * uR / uSinP, 1.0);
      }`,
    fragmentShader: /* glsl */ `uniform sampler2D tN; uniform vec3 c0, c1, c2, cAt, cSun, uSun; uniform float uT, uRing, uTilt, uSeed; varying vec2 vQ;
      float bandN(float x) { return texture2D(tN, vec2(x, uSeed)).r; }
      void main() {
        float r = length(vQ), aa = fwidth(r) * 1.2;
        float ct = cos(uTilt), st = sin(uTilt);
        vec3 col = vec3(0.0); float al = 0.0;
        vec3 ax = normalize(vec3(st, ct, 0.42)); // trục quay
        if (r < 1.0 + aa) {
          vec3 n = vec3(vQ, sqrt(max(0.0, 1.0 - r * r)));
          float lat = dot(n, ax);
          vec3 ex = normalize(cross(ax, vec3(0.0, 0.0, 1.0))), ey = cross(ax, ex);
          float lon = atan(dot(n, ey), dot(n, ex)) / 6.2832;
          // mức chi tiết cố định: kinh độ quấn vòng làm đạo hàm nhảy, để tự chọn mức thì lộ đường may; gần cực thì nhạt vân
          vec2 w = vec2(lon * 2.0 + uT * 0.0012, lat * 0.6 + uSeed);
          float pole = smoothstep(0.97, 0.7, abs(lat));
          vec4 t0 = mix(vec4(0.5), textureLod(tN, w * vec2(1.0, 0.9), 1.0), pole), t1 = mix(vec4(0.45), textureLod(tN, w * vec2(3.0, 2.4) + t0.rg * 0.12, 1.5), pole);
          float b = lat * 5.5 + (t0.r - 0.5) * 1.5 + (t1.r - 0.5) * 0.7;
          float s1 = 0.5 + 0.5 * sin(b * 2.1), s2 = 0.5 + 0.5 * sin(b * 5.3 + 1.7);
          vec3 a = mix(c1, c0, smoothstep(0.15, 0.85, s1));
          a = mix(a, c2, smoothstep(0.55, 1.0, s2 * 0.7 + t1.g * 0.5) * 0.55);
          a *= 0.8 + 0.5 * t1.g;
          float l = dot(n, uSun), day = smoothstep(-0.12, 0.6, l);
          col = a * a * cSun * day * 0.95 + a * vec3(0.012, 0.018, 0.035);
          // khí quyển: mép sáng về phía nắng
          float fr = pow(1.0 - n.z, 2.4);
          col += cAt * fr * smoothstep(-0.35, 0.7, l) * 0.85;
          // bóng vành in lên thân
          if (uRing > 0.5) { float k = -dot(n, ax) / max(0.15, dot(uSun, ax)); vec3 hp = n + uSun * k; float rr = length(hp); if (k > 0.0) col *= 1.0 - 0.55 * smoothstep(1.35, 1.45, rr) * (1.0 - smoothstep(2.1, 2.25, rr)) * (0.5 + 0.8 * bandN(rr * 0.9)); }
          al = 1.0 - smoothstep(1.0 - aa, 1.0 + aa, r);
        }
        float out1 = max(0.0, r - 1.0);
        float halo = exp(-out1 * 11.0) * smoothstep(-0.5, 0.9, dot(normalize(vec3(vQ, 0.0)), uSun)) * step(1.0, r + aa);
        vec3 hc = cAt * halo * 0.55;
        float ha = 0.0;
        // vành: mặt phẳng vuông góc trục quay
        if (uRing > 0.5) {
          float z = -(ax.x * vQ.x + ax.y * vQ.y) / ax.z;
          vec3 q = vec3(vQ, z); float rr = length(q);
          float bn = bandN(rr * 0.9), bn2 = bandN(rr * 3.1 + 0.3);
          float a = smoothstep(1.34, 1.42, rr) * (1.0 - smoothstep(2.2, 2.34, rr)) * (0.25 + 0.85 * smoothstep(0.35, 0.62, bn)) * (0.55 + 0.7 * bn2);
          a *= 1.0 - 0.9 * smoothstep(0.02, 0.0, abs(rr - 1.86));
          float shd = 1.0; float along = dot(q, uSun); if (along < 0.0) shd = smoothstep(0.93, 1.05, length(q - uSun * along));
          vec3 rc = mix(c2, c0, bn2) * (0.1 + 0.62 * shd);
          float front = step(0.0, z) + step(1.0, r);
          a *= min(1.0, front) * 0.55;
          col = mix(col, rc, a);
          al = max(al, a);
        }
        float A = al;
        // sương không gian: hành tinh ở rất xa nên nhạt và ngả màu nền, tàu phía trước nổi lên
        col = mix(col, cAt * 0.05, 0.22) * 0.72;
        gl_FragColor = vec4(col * A + hc * (1.0 - A), A);
      }`,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  });
  const o = new THREE.Mesh(g, m);
  o.frustumCulled = false;
  o.renderOrder = -9;
  return o;
}
