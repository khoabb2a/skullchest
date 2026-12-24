import * as THREE from "three";
import type { Island } from "../core/state";
import { Builder } from "./builder";
import { birdMaterial } from "./materials";
import { PAL } from "./palette";

// Drone (trước là hải âu) bay vòng quanh các thiên thể và theo sau tàu người chơi. Một InstancedMesh cho cả đàn
// (một draw call), cánh vỗ trong shader, có bóng đổ trên mặt nước.

interface Gull {
  cx: number;
  cz: number;
  r: number;
  w: number;
  a0: number;
  h: number;
  follow: boolean;
  ox: number;
  oz: number;
}

export class Birds {
  readonly mesh: THREE.InstancedMesh;
  private gulls: Gull[] = [];
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private e = new THREE.Euler(0, 0, 0, "YXZ");
  private p = new THREE.Vector3();
  private s = new THREE.Vector3(1, 1, 1);

  constructor(private max = 16) {
    // drone (thay hải âu): thân kim loại, mắt xanh lơ phía trước, bốn tay đòn chéo, bốn cánh quạt, đèn đỏ dưới bụng
    const b = new Builder();
    b.box(0.2, 0.09, 0.3, PAL.gull);
    b.box(0.14, 0.05, 0.18, PAL.gullWing, { y: 0.06 });
    b.box(0.1, 0.05, 0.04, PAL.beak, { y: 0.01, z: 0.16 }, 2);
    b.box(0.05, 0.03, 0.05, 0xff4030, { y: -0.055 }, 2);
    for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) {
      b.beam([sx * 0.06, 0.0, sz * 0.08], [sx * 0.24, 0.03, sz * 0.22], 0.018, PAL.gullWing, 4);
      b.cyl(0.11, 0.11, 0.02, 8, 0x2a2f3c, { x: sx * 0.24, y: 0.045, z: sz * 0.22 });
    }
    this.mesh = new THREE.InstancedMesh(b.build()!, birdMaterial(), max);
    this.mesh.castShadow = true;
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
  }

  /** lift: nâng cả đàn lên (trạm nhà nét cao nằm cao hơn mặt phẳng bay). */
  setWorld(islands: Island[], seed: number, lift = 0): void {
    let s = seed >>> 0 || 1;
    const rnd = (): number => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
    this.gulls = [];
    const add = (cx: number, cz: number, follow: boolean, r: number): void => {
      if (this.gulls.length >= this.max) return;
      this.gulls.push({ cx, cz, r, w: (0.25 + rnd() * 0.25) * (rnd() < 0.5 ? -1 : 1), a0: rnd() * 6.28, h: 4.2 + lift + rnd() * 2, follow, ox: (rnd() - 0.5) * 6, oz: (rnd() - 0.5) * 6 });
    };
    for (const I of islands) {
      if (I.kind === "rock") continue;
      const n = I.kind === "home" ? 3 : I.theme === 5 ? 4 : 1;
      for (let i = 0; i < n; i++) add(I.x + (rnd() - 0.5) * 2, I.z + (rnd() - 0.5) * 2, false, I.r * (0.7 + rnd() * 0.6));
    }
    for (let i = 0; i < 3; i++) add(0, 0, true, 3 + rnd() * 3);
    this.mesh.count = this.gulls.length;
  }

  update(t: number, dt: number, px: number, pz: number): void {
    const k = 1 - Math.exp(-0.6 * dt);
    this.gulls.forEach((g, i) => {
      if (g.follow) {
        g.cx += (px + g.ox - g.cx) * k;
        g.cz += (pz + g.oz - g.cz) * k;
      }
      const a = g.a0 + g.w * t;
      const x = g.cx + Math.cos(a) * g.r, z = g.cz + Math.sin(a) * g.r;
      const vx = -Math.sin(a) * g.w, vz = Math.cos(a) * g.w;
      this.e.set(0, Math.atan2(vx, vz), Math.sign(g.w) * 0.25);
      this.q.setFromEuler(this.e);
      this.p.set(x, g.h + Math.sin(t * 0.8 + i) * 0.3, z);
      this.m.compose(this.p, this.q, this.s);
      this.mesh.setMatrixAt(i, this.m);
    });
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
