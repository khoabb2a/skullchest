import * as THREE from "three";
import type { GameState } from "../core/state";
import type { Sparks } from "./sparks";
import { HD } from "./gfx";

// Vòng bão của đấu trường: trong vòng trong suốt, mép là dải điện sáng nhấp nháy, ngoài vòng là sương tím hoà sắc
// (Bayer 4×4 khoá theo toạ độ thế giới như mặt không gian) trôi chậm. Một tấm phẳng, một draw call.

// nét cao: bức tường điện mảnh sáng rực, phía ngoài là mây bão tím cuộn chậm có chớp ngầm
const STORM_F = /* glsl */ `
  varying vec2 vP; uniform float uR, uT, uHot;
  float h1(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h1(i), h1(i + vec2(1.0, 0.0)), f.x), mix(h1(i + vec2(0.0, 1.0)), h1(i + vec2(1.0, 1.0)), f.x), f.y); }
  float fb(vec2 p) { return vn(p) * 0.5 + vn(p * 2.1 + 3.7) * 0.3 + vn(p * 4.3 + 9.1) * 0.2; }
  void main() {
    float d = length(vP), an = atan(vP.x, vP.y), e = d - uR;
    if (e < -2.2) discard;
    float wob = (vn(vec2(an * 40.0, uT * 6.0)) - 0.5) * 0.5 + (vn(vec2(an * 90.0, uT * 11.0)) - 0.5) * 0.22;
    float ln = exp(-pow((e + wob) / 0.09, 2.0)), gl = exp(-abs(e) * 1.7);
    vec3 edge = mix(vec3(0.62, 0.4, 1.0), vec3(1.0, 0.78, 0.4), uHot);
    vec2 q = vec2(fb(vP * 0.16 + uT * 0.05), fb(vP * 0.16 - uT * 0.04 + 7.0));
    float n = fb(vP * 0.3 + q * 2.2 + vec2(uT * 0.12, -uT * 0.08));
    float out1 = smoothstep(0.0, 5.0, e), fl = pow(vn(vec2(uT * 2.3, floor(an * 3.0))), 14.0);
    vec3 cl = mix(vec3(0.07, 0.03, 0.16), vec3(0.42, 0.18, 0.8), smoothstep(0.35, 0.8, n)) + vec3(0.6, 0.5, 1.0) * fl * smoothstep(0.4, 0.9, n);
    float a = out1 * (0.5 + 0.38 * n);
    vec3 c = cl * a + edge * (ln * 4.0 + gl * 0.5);
    gl_FragColor = vec4(c / max(0.02, a + ln * 0.6 + gl * 0.2), min(0.95, a + ln * 0.6 + gl * 0.2));
  }`;

export class StormRing {
  private readonly mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private boltT = 0;

  constructor(private readonly overlay: THREE.Object3D, private readonly sparks: Sparks) {
    const m = new THREE.ShaderMaterial({
      transparent: true,
      depthTest: false,
      depthWrite: false,
      uniforms: { uR: { value: 30 }, uT: { value: 0 }, uHot: { value: 0 } },
      vertexShader: "varying vec2 vP; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vP = w.xz; gl_Position = projectionMatrix * viewMatrix * w; }",
      ...(HD ? { depthTest: true } : {}),
      fragmentShader: HD ? STORM_F : /* glsl */ `
        varying vec2 vP;
        uniform float uR, uT, uHot;
        float h1(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float vn(vec2 p) {
          vec2 i = floor(p), f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(mix(h1(i), h1(i + vec2(1.0, 0.0)), f.x), mix(h1(i + vec2(0.0, 1.0)), h1(i + vec2(1.0, 1.0)), f.x), f.y);
        }
        float bayer(vec2 c) {
          ivec2 q = ivec2(mod(c, 4.0));
          int i = q.x + q.y * 4;
          int m[16] = int[16](0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5);
          return (float(m[i]) + 0.5) / 16.0;
        }
        void main() {
          vec2 c = floor(vP / 0.12);
          vec2 p = c * 0.12;
          float d = length(p), ang = atan(p.x, p.y);
          // mép răng cưa nhẹ, nhấp nhô theo góc
          float e = d - uR + (vn(vec2(ang * 9.0, uT * 1.4)) - 0.5) * 0.7;
          if (e < -0.35) discard;
          if (e < 0.0) {
            // viền trong mờ, thưa
            if (bayer(c) > 0.35) discard;
            gl_FragColor = vec4(0.70, 0.50, 1.0, 0.45);
            return;
          }
          if (e < 0.28) {
            float z = step(0.5, vn(vec2(ang * 26.0 - uT * 5.0, uT * 2.0)));
            gl_FragColor = vec4(mix(vec3(0.62, 0.36, 1.0), vec3(1.0, 0.92, 0.55), z * (0.55 + 0.45 * uHot)), 0.95);
            return;
          }
          float n = vn(p * 0.16 + vec2(uT * 0.22, -uT * 0.13)) * 0.6 + vn(p * 0.45 - vec2(uT * 0.3, 0.0)) * 0.4;
          float dens = clamp(0.25 + n * 0.55 + min(1.0, (e - 0.28) * 0.12) * 0.28, 0.0, 1.0);
          if (bayer(c) > dens) discard;
          vec3 col = mix(vec3(0.20, 0.08, 0.40), vec3(0.42, 0.18, 0.72), step(0.55, n));
          gl_FragColor = vec4(col, 0.62);
        }`,
    });
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(260, 260), m);
    this.mesh.rotation.x = -Math.PI / 2;
    this.mesh.position.y = 0.04;
    this.mesh.renderOrder = 1;
    this.mesh.visible = false;
    this.mesh.frustumCulled = false;
    overlay.add(this.mesh);
  }

  update(state: GameState, t: number, dt: number): void {
    const G = state.ring;
    this.mesh.visible = !!G;
    if (!G) return;
    const u = this.mesh.material.uniforms;
    u.uR!.value = G.r;
    u.uT!.value = t;
    u.uHot!.value = G.warned ? 1 : 0;
    // sét ngắn chạy dọc mép vòng khi đang thu hẹp
    this.boltT -= dt;
    if (G.warned && this.boltT <= 0) {
      this.boltT = 0.1 + Math.random() * 0.15;
      const a = Math.random() * Math.PI * 2, n = 9, span = 0.12 + Math.random() * 0.1;
      for (let k = 0; k <= n; k++) {
        const b = a + (k / n) * span, r = G.r + (Math.random() - 0.5) * 0.7;
        this.sparks.spawn(Math.sin(b) * r, 0.7 + Math.random() * 0.5, Math.cos(b) * r, { vx: 0, vy: 0, vz: 0, life: 0.2, size: k % 3 ? 0.16 : 0.24, grow: -0.4, color: k % 3 ? 0xb58cff : 0xfff0b0 });
      }
    }
  }

  dispose(): void {
    this.overlay.remove(this.mesh);
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
