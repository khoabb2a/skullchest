import * as THREE from "three";
import { HD } from "./gfx";
import { glowUniforms } from "./glow";
import { hdMaterial } from "./hd/lit";

// Vật liệu toon dùng chung. Mọi mô hình dựng bằng Builder dùng MỘT vật liệu màu theo đỉnh,
// có thêm thuộc tính aEmit: phần đèn và cửa sổ ban ngày là kính tối, chạng vạng sáng dần lên.

function gradient(levels: number[]): THREE.DataTexture {
  const t = new THREE.DataTexture(new Uint8Array(levels), levels.length, 1, THREE.RedFormat);
  t.minFilter = t.magFilter = THREE.NearestFilter;
  t.needsUpdate = true;
  return t;
}

/** Bốn bậc sáng: mặt khuất không tối hẳn để màu vẫn tươi như tranh vẽ tay. */
export const TOON_GRADIENT = gradient([120, 170, 218, 255]);

export { glowUniforms };

function patchLit(m: THREE.MeshToonMaterial, extraVertex = "", key = "rdl-lit"): THREE.MeshToonMaterial {
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, glowUniforms);
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\nattribute float aEmit;\nvarying float vEmit;\nuniform float uT;")
      .replace("#include <begin_vertex>", `#include <begin_vertex>\nvEmit = aEmit;\n${extraVertex}`);
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform float uGlow;\nuniform float uGlowMix;\nuniform vec3 uGlass;\nvarying float vEmit;")
      // aEmit 0..1: đèn, cửa sổ (ban ngày là kính tối, đêm sáng dần); aEmit > 1: luôn tự phát sáng (mắt quái, lửa, ngọc)
      .replace("#include <color_fragment>", "#include <color_fragment>\nif (vEmit <= 1.0) diffuseColor.rgb = mix(diffuseColor.rgb, uGlass, vEmit * (1.0 - uGlowMix));")
      .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance += vColor.rgb * (vEmit <= 1.0 ? vEmit * uGlow : vEmit - 1.0);");
  };
  m.customProgramCacheKey = () => key;
  return m;
}

// drone: cánh quạt rung nhẹ khi lơ lửng (trước là hải âu vỗ cánh), pha lấy theo vị trí từng con
const BIRD_VERTEX = `#ifdef USE_INSTANCING
        float ph = instanceMatrix[3].x * 1.7 + instanceMatrix[3].z * 0.9;
      #else
        float ph = 0.0;
      #endif
      float wing = max(0.0, abs(transformed.x) - 0.08);
      transformed.y += sin(uT * 34.0 + ph) * wing * 0.12;`;

// nét cao: bóng ma là lớp khói lục trong, đậm ở mép; ảo ảnh là hình chiếu xanh có vạch quét chạy dọc thân
// vừa trúng đạn: loé trắng nóng dọc mép và chỗ khuất, vẫn nhìn ra màu tàu
const FLASH_END = `outgoingLight = outgoingLight * 1.25 + vec3(1.0, 0.42, 0.28) * (0.16 + 1.1 * pow(1.0 - ndv, 1.7));`;
const GHOST_END = `float gk = pow(1.0 - ndv, 1.6);
  outgoingLight = outgoingLight * 0.35 + vec3(0.12, 1.0, 0.62) * (0.12 + gk * 1.3);
  diffuseColor.a = 0.22 + 0.6 * gk;`;
const HOLO_END = `float hk = pow(1.0 - ndv, 1.5), sl = 0.55 + 0.45 * sin(vOP.z * 38.0 - uT * 9.0);
  outgoingLight = outgoingLight * 0.25 + vec3(0.2, 0.9, 1.0) * (0.18 + hk * 1.5) * sl;
  diffuseColor.a = (0.3 + 0.6 * hk) * (0.6 + 0.4 * sl);`;

type Mat = THREE.MeshToonMaterial | THREE.MeshStandardMaterial;

let lit: Mat | null = null;
/** Vật liệu chung cho mọi khối dựng bằng Builder. */
export function litMaterial(): Mat {
  if (!lit) lit = HD ? hdMaterial({ key: "lit" }) : patchLit(new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: TOON_GRADIENT }));
  return lit;
}

let flash: Mat | null = null;
/** Cùng vật liệu nhưng ửng đỏ: tàu vừa trúng đạn. */
export function flashMaterial(): Mat {
  if (!flash) flash = HD ? hdMaterial({ key: "flash", end: FLASH_END }) : patchLit(new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: TOON_GRADIENT, emissive: new THREE.Color(0xd8d2c8) }));
  return flash;
}

let ghost: Mat | null = null;
/** Tàu đang hoá bóng: ô bàn cờ trong suốt theo pixel cảnh, ửng lục. */
export function ghostMaterial(): Mat {
  if (!ghost && HD) ghost = hdMaterial({ key: "ghost", emissive: 0x0c4a34, transparent: true, end: GHOST_END });
  if (!ghost) {
    ghost = patchLit(new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: TOON_GRADIENT, emissive: new THREE.Color(0x1a7a58) }), "", "rdl-ghost");
    const g = ghost, base = g.onBeforeCompile;
    g.onBeforeCompile = (sh, r) => {
      base.call(g, sh, r);
      sh.fragmentShader = sh.fragmentShader.replace("void main() {", "void main() {\nif (mod(floor(gl_FragCoord.x) + floor(gl_FragCoord.y), 2.0) < 1.0) discard;");
    };
  }
  return ghost;
}

let holo: Mat | null = null;
/** Ảo ảnh của Cánh Én: vạch quét ngang trong suốt, ửng xanh lơ. */
export function holoMaterial(): Mat {
  if (!holo && HD) holo = hdMaterial({ key: "holo", emissive: 0x0a5a70, transparent: true, end: HOLO_END });
  if (!holo) {
    holo = patchLit(new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: TOON_GRADIENT, emissive: new THREE.Color(0x2ab8d8) }), "", "rdl-holo");
    const h = holo, base = h.onBeforeCompile;
    h.onBeforeCompile = (sh, r) => {
      base.call(h, sh, r);
      sh.fragmentShader = sh.fragmentShader.replace("void main() {", "void main() {\nif (mod(floor(gl_FragCoord.y), 2.0) < 1.0) discard;");
    };
  }
  return holo;
}

let bird: Mat | null = null;
/** Chim hải âu: cánh vỗ trong shader (đỉnh càng xa thân càng nâng hạ nhiều), pha lấy theo vị trí từng con. */
export function birdMaterial(): Mat {
  if (!bird && HD) bird = hdMaterial({ key: "bird", vertex: BIRD_VERTEX });
  if (!bird)
    bird = patchLit(
      new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: TOON_GRADIENT }),
      BIRD_VERTEX,
      "rdl-bird",
    );
  return bird;
}

/** Mesh dùng vật liệu chung, đổ và nhận bóng. */
export function litMesh(geo: THREE.BufferGeometry, cast = true): THREE.Mesh {
  const m = new THREE.Mesh(geo, litMaterial());
  m.castShadow = cast;
  m.receiveShadow = true;
  return m;
}
