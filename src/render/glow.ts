import * as THREE from "three";
import { PAL } from "./palette";

/** Đồng phục chung: độ sáng đèn (0 ban ngày, ~1.4 ban đêm) và mức chuyển kính → đèn (0..1). */
export const glowUniforms = {
  uGlow: { value: 0 },
  uGlowMix: { value: 0 },
  uGlass: { value: new THREE.Color(PAL.glass) },
  uT: { value: 0 },
};
