import * as THREE from "three";
import { PAL } from "./palette";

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

/** Đồng phục chung: độ sáng đèn (0 ban ngày, ~1.4 ban đêm) và mức chuyển kính → đèn (0..1). */
export const glowUniforms = {
  uGlow: { value: 0 },
  uGlowMix: { value: 0 },
  uGlass: { value: new THREE.Color(PAL.glass) },
  uT: { value: 0 },
};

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

let lit: THREE.MeshToonMaterial | null = null;
/** Vật liệu chung cho mọi khối dựng bằng Builder. */
export function litMaterial(): THREE.MeshToonMaterial {
  if (!lit) lit = patchLit(new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: TOON_GRADIENT }));
  return lit;
}

let flash: THREE.MeshToonMaterial | null = null;
/** Cùng vật liệu nhưng ửng đỏ: tàu vừa trúng đạn. */
export function flashMaterial(): THREE.MeshToonMaterial {
  if (!flash) flash = patchLit(new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: TOON_GRADIENT, emissive: new THREE.Color(0xd8d2c8) }));
  return flash;
}

let ghost: THREE.MeshToonMaterial | null = null;
/** Tàu đang hoá bóng: ô bàn cờ trong suốt theo pixel cảnh, ửng lục. */
export function ghostMaterial(): THREE.MeshToonMaterial {
  if (!ghost) {
    ghost = patchLit(new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: TOON_GRADIENT, emissive: new THREE.Color(0x1a7a58) }), "", "rdl-ghost");
    const base = ghost.onBeforeCompile;
    ghost.onBeforeCompile = (sh, r) => {
      base.call(ghost!, sh, r);
      sh.fragmentShader = sh.fragmentShader.replace("void main() {", "void main() {\nif (mod(floor(gl_FragCoord.x) + floor(gl_FragCoord.y), 2.0) < 1.0) discard;");
    };
  }
  return ghost;
}

let holo: THREE.MeshToonMaterial | null = null;
/** Ảo ảnh của Cánh Én: vạch quét ngang trong suốt, ửng xanh lơ. */
export function holoMaterial(): THREE.MeshToonMaterial {
  if (!holo) {
    holo = patchLit(new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: TOON_GRADIENT, emissive: new THREE.Color(0x2ab8d8) }), "", "rdl-holo");
    const base = holo.onBeforeCompile;
    holo.onBeforeCompile = (sh, r) => {
      base.call(holo!, sh, r);
      sh.fragmentShader = sh.fragmentShader.replace("void main() {", "void main() {\nif (mod(floor(gl_FragCoord.y), 2.0) < 1.0) discard;");
    };
  }
  return holo;
}

let bird: THREE.MeshToonMaterial | null = null;
/** Chim hải âu: cánh vỗ trong shader (đỉnh càng xa thân càng nâng hạ nhiều), pha lấy theo vị trí từng con. */
export function birdMaterial(): THREE.MeshToonMaterial {
  if (!bird)
    bird = patchLit(
      new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: TOON_GRADIENT }),
      `#ifdef USE_INSTANCING
        float ph = instanceMatrix[3].x * 1.7 + instanceMatrix[3].z * 0.9;
      #else
        float ph = 0.0;
      #endif
      float wing = max(0.0, abs(transformed.x) - 0.08);
      // drone: cánh quạt rung nhẹ khi lơ lửng (trước là hải âu vỗ cánh)
      transformed.y += sin(uT * 34.0 + ph) * wing * 0.12;`,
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
