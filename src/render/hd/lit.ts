import * as THREE from "three";
import { glowUniforms } from "../glow";
import { KIND_DEFS } from "./kinds";

// Vật liệu PBR dùng chung cho mọi mô hình ở chế độ nét cao: màu và chất liệu theo đỉnh, vân lấy từ hai mảng ảnh sinh bằng
// code (surface.ts), khe tối tính sẵn (aAO), viền sáng ngược sáng, chân vật thể chìm dần vào sương tinh vân.

const NK = KIND_DEFS.length;

export const hdUniforms = {
  uSA: { value: null as THREE.Texture | null },
  uSN: { value: null as THREE.Texture | null },
  uKA: { value: KIND_DEFS.map((k) => new THREE.Vector4(k.layer, 1 / k.tile, k.bump, k.rough)) },
  uKB: { value: KIND_DEFS.map((k) => new THREE.Vector4(k.metal, k.tint, k.rim, k.blend ? 1 : 0)) },
  /** Màu viền ngược sáng, màu sương dưới chân. */
  uRim: { value: new THREE.Color(0x6fb4ff) },
  uMist: { value: new THREE.Color(0x1c4a78) },
  uMistK: { value: 0.75 },
  /** Độ sáng phần tự phát sáng. */
  uEmitK: { value: 3.4 },
};

const VERT_HEAD = /* glsl */ `#include <common>
attribute vec4 aX;
varying float vEmit, vAO, vWY;
flat varying float vMat;
varying vec3 vOP, vON;
flat varying mat3 vO2V;
uniform float uT;`;

const VERT_BODY = /* glsl */ `#include <begin_vertex>
vEmit = aX.x * 4.0; vMat = floor(aX.y * 255.0 + 0.5); vAO = aX.z; vOP = position; vON = normal;
vColor.rgb *= vColor.rgb; // màu lưu dạng căn bậc hai
mat3 o2w = mat3(modelMatrix);
#ifdef USE_INSTANCING
  o2w = o2w * mat3(instanceMatrix);
#endif
o2w = mat3(normalize(o2w[0]), normalize(o2w[1]), normalize(o2w[2]));
vO2V = mat3(viewMatrix) * o2w;`;

const FRAG_HEAD = /* glsl */ `#include <common>
precision highp sampler2DArray;
uniform sampler2DArray uSA, uSN;
uniform vec4 uKA[${NK}], uKB[${NK}];
uniform vec3 uRim, uMist, uGlass;
uniform float uGlow, uGlowMix, uMistK, uEmitK, uT;
varying float vEmit, vAO, vWY;
flat varying float vMat;
varying vec3 vOP, vON;
flat varying mat3 vO2V;
vec4 gA; vec3 gN; float gCav; vec4 gKA, gKB; int gK;
void surfAt(vec2 uv, float layer, vec3 T, vec3 B, float w) {
  vec4 a = texture(uSA, vec3(uv, layer)), n = texture(uSN, vec3(uv, layer));
  gA += a * w; gCav += n.a * w;
  vec2 b = (n.rg * 2.0 - 1.0) * w;
  gN += T * b.x + B * b.y;
}`;

// màu, chất liệu, vân
const FRAG_COLOR = /* glsl */ `#include <color_fragment>
gK = int(vMat + 0.5);
gKA = uKA[gK]; gKB = uKB[gK];
gA = vec4(0.0); gN = vec3(0.0); gCav = 0.0;
if (gKA.x > -0.5) {
  vec3 on = normalize(vON), an = abs(on), op = vOP * gKA.y;
  if (gKB.w > 0.5) {
    vec3 w = pow(an, vec3(5.0)); w /= w.x + w.y + w.z;
    if (w.y > 0.02) surfAt(op.xz, gKA.x, vec3(1.0, 0.0, 0.0), vec3(0.0, 0.0, 1.0), w.y);
    if (w.x > 0.02) surfAt(op.zy, gKA.x, vec3(0.0, 0.0, 1.0), vec3(0.0, 1.0, 0.0), w.x);
    if (w.z > 0.02) surfAt(op.xy, gKA.x, vec3(1.0, 0.0, 0.0), vec3(0.0, 1.0, 0.0), w.z);
  } else if (an.y >= an.x && an.y >= an.z) surfAt(op.xz, gKA.x, vec3(1.0, 0.0, 0.0), vec3(0.0, 0.0, 1.0), 1.0);
  else if (an.x > an.z) surfAt(op.zy, gKA.x, vec3(0.0, 0.0, 1.0), vec3(0.0, 1.0, 0.0), 1.0);
  else surfAt(op.xy, gKA.x, vec3(1.0, 0.0, 0.0), vec3(0.0, 1.0, 0.0), 1.0);
} else { gA = vec4(0.5, 0.5, 0.0, 0.0); gCav = 1.0; }
vec3 baseC = diffuseColor.rgb;
float wear = gA.b * step(vMat, 0.5) + gA.b * 0.6 * step(6.5, vMat) * step(vMat, 8.5);
diffuseColor.rgb *= max(0.0, 1.0 + (gA.r * 2.0 - 1.0) * gKB.y);
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.62, 0.64, 0.68), wear * 0.75);
if (vEmit <= 1.0) diffuseColor.rgb = mix(diffuseColor.rgb, uGlass, vEmit * (1.0 - uGlowMix) * 0.6);
if (gK == 1) diffuseColor.rgb = pow(diffuseColor.rgb, vec3(0.6)) * 1.08; // kim loại tối: nâng sáng để còn thấy khối
if (gK == 0) diffuseColor.rgb = pow(diffuseColor.rgb, vec3(0.84)) * 1.06; // sơn tàu: nâng sáng màu tối cho khỏi chìm vào nền
if (gK == 12) diffuseColor.rgb *= 0.25;
if (gK == 16) diffuseColor.rgb *= 0.5;`;

const FRAG_NORMAL = /* glsl */ `#include <normal_fragment_maps>
normal = normalize(normal - vO2V * gN * gKA.z);`;

const FRAG_EMIT = /* glsl */ `#include <emissivemap_fragment>
float ndv = clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0);
float e0 = vEmit <= 1.0 ? vEmit * (0.35 + uGlow * 0.6) : vEmit - 1.0;
if (gK == 16) { // vòm kính buồng lái: trong tối, ngoài bắt sáng, mép và đáy rực đèn trong khoang
  totalEmissiveRadiance += vColor.rgb * (0.05 + 0.5 * pow(1.0 - ndv, 1.8) + 0.5 * smoothstep(0.75, 0.1, normalize(vON).y));
  e0 = 0.0;
}
totalEmissiveRadiance += vColor.rgb * e0 * uEmitK;
if (gK == 4) { // tinh thể: sáng từ bên trong, mép rực
  float up = clamp(vOP.y * 0.0 + 0.5, 0.0, 1.0);
  totalEmissiveRadiance += vColor.rgb * (0.16 + 1.1 * pow(1.0 - ndv, 2.5)) * (0.7 + up * 0.6);
}
if (gK == 7) totalEmissiveRadiance += vec3(1.0, 0.78, 0.45) * gA.a * 2.2 * step(abs(normalize(vON).y), 0.6);`;

const FRAG_AO = /* glsl */ `#include <aomap_fragment>
float ao = mix(1.0, vAO, 0.92) * mix(1.0, gCav * 0.6 + 0.5, 0.7);
reflectedLight.indirectDiffuse *= ao;
reflectedLight.indirectSpecular *= ao * ao;
reflectedLight.directDiffuse *= mix(1.0, vAO, 0.35);
reflectedLight.directSpecular *= mix(1.0, vAO, 0.5);`;

const FRAG_OUT = /* glsl */ `
float rimK = pow(1.0 - ndv, 3.0) * gKB.z * (0.35 + 0.65 * vAO);
outgoingLight += uRim * rimK * (0.35 + 0.65 * clamp(normal.y * 0.5 + 0.6, 0.0, 1.0));
outgoingLight = mix(outgoingLight, uMist, smoothstep(0.42, -0.25, vWY) * uMistK * (1.0 - min(1.0, e0)));
#include <opaque_fragment>`;

export interface LitOpt {
  key: string;
  /** Thêm vào sau begin_vertex, đầu main của mảnh, ngay trước khi ra màu. */
  vertex?: string;
  start?: string;
  end?: string;
  emissive?: number;
  transparent?: boolean;
}

export function hdMaterial(o: LitOpt): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1, transparent: !!o.transparent });
  if (o.emissive !== undefined) m.emissive.setHex(o.emissive);
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, glowUniforms, hdUniforms);
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", VERT_HEAD)
      .replace("#include <begin_vertex>", `${VERT_BODY}\n${o.vertex ?? ""}`)
      .replace("#include <project_vertex>", `#include <project_vertex>\nvec4 wpY = vec4(transformed, 1.0);\n#ifdef USE_INSTANCING\nwpY = instanceMatrix * wpY;\n#endif\nvWY = (modelMatrix * wpY).y;`);
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", FRAG_HEAD)
      .replace("void main() {", `void main() {\n${o.start ?? ""}`)
      .replace("#include <color_fragment>", FRAG_COLOR)
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor = clamp(gKA.w + (gA.g - 0.5) * 0.7 * step(-0.5, gKA.x) + wear * 0.05, 0.045, 1.0);")
      .replace("#include <metalnessmap_fragment>", "float metalnessFactor = mix(gKB.x, 1.0, wear * 0.8);")
      .replace("#include <normal_fragment_maps>", FRAG_NORMAL)
      .replace("#include <emissivemap_fragment>", FRAG_EMIT)
      .replace("#include <aomap_fragment>", FRAG_AO)
      .replace("#include <opaque_fragment>", `${o.end ?? ""}\n${FRAG_OUT}`);
  };
  m.customProgramCacheKey = () => `rdl-hd-${o.key}`;
  return m;
}
