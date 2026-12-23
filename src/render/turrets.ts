import * as THREE from "three";
import type { GameState } from "../core/state";
import { WEAPONS } from "../data/weapons";
import { Builder } from "./builder";
import { litMaterial } from "./materials";
import { PAL } from "./palette";
import { HD } from "./gfx";
import { turretHd } from "./hd/decor";
import { hasSpec, mountPoint } from "./ships";

// Đầu súng xoay theo địch: mỗi họ đầu súng (nòng đơn, nòng chùm, hộp phóng) × phe là một InstancedMesh, đặt lên ổ lắp
// của tàu (mountPoint) theo ma trận thế giới của thân tàu và xoay về mục tiêu trong góc bắn (Weapon.targetId);
// không có mục tiêu thì quay dần về hướng gốc của ổ. Sáu mesh, chỉ vẽ khi có đầu súng.

type Fam = "gun" | "spread" | "launcher";
const FAMS: Fam[] = ["gun", "spread", "launcher"];
const DEG = Math.PI / 180;

export function turretFamily(look: string): Fam {
  return look === "grape" || look === "flame" ? "spread" : look === "ball" ? "gun" : "launcher";
}

/** Tỉ lệ đầu súng theo vũ khí: khẩu nặng to hơn, súng xoay nhỏ. */
export const SIZE: Record<string, number> = { heavy_cannon: 1.3, swivel_gun: 0.82, mortar: 1.15, ghost_cannon: 1.35, arc_gun: 1.1 };

export function turretGeometry(fam: Fam, ally: boolean): THREE.BufferGeometry {
  const b = new Builder();
  if (HD) {
    turretHd(b, fam, ally);
    return b.build()!;
  }
  const metal = ally ? 0x5c6a8e : 0x9a9eb0, dark = ally ? 0x262c40 : 0x4a4e5e, tip = ally ? PAL.plasma : PAL.energyFoe;
  b.cyl(0.13, 0.15, 0.07, 8, dark);
  if (fam === "gun") {
    b.box(0.22, 0.13, 0.28, metal, { y: 0.13 });
    b.cyl(0.04, 0.05, 0.36, 6, dark, { y: 0.14, z: 0.1, rx: Math.PI / 2 });
    b.box(0.075, 0.075, 0.05, tip, { y: 0.14, z: 0.47 }, 2.2);
  } else if (fam === "spread") {
    b.box(0.3, 0.13, 0.24, metal, { y: 0.13 });
    for (const x of [-0.09, 0, 0.09]) {
      b.cyl(0.03, 0.035, 0.24, 5, dark, { x, y: 0.14, z: 0.08, rx: Math.PI / 2 });
      b.box(0.05, 0.05, 0.04, tip, { x, y: 0.14, z: 0.33 }, 2.2);
    }
  } else {
    b.push({ y: 0.16, rx: -0.4 });
    b.box(0.28, 0.16, 0.3, metal);
    for (const x of [-0.07, 0.07]) for (const y of [-0.04, 0.04]) b.box(0.06, 0.06, 0.03, tip, { x, y, z: 0.155 }, 2.2);
    b.pop();
  }
  return b.build()!;
}

const wrap = (x: number): number => {
  while (x > Math.PI) x -= Math.PI * 2;
  while (x < -Math.PI) x += Math.PI * 2;
  return x;
};

export class TurretLayer {
  private readonly meshes: THREE.InstancedMesh[] = [];
  private readonly counts: number[] = [];
  private readonly aims = new Map<number, { yaw: number; seen: number }>();
  private frame = 0;
  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly p = new THREE.Vector3();
  private readonly sc = new THREE.Vector3();
  private readonly e = new THREE.Euler(0, 0, 0, "YXZ");

  constructor(parent: THREE.Object3D) {
    for (const f of FAMS)
      for (const ally of [true, false]) {
        const mesh = new THREE.InstancedMesh(turretGeometry(f, ally), litMaterial(), 96);
        mesh.count = 0;
        mesh.visible = false;
        mesh.frustumCulled = false;
        mesh.receiveShadow = true;
        parent.add(mesh);
        this.meshes.push(mesh);
        this.counts.push(0);
      }
  }

  /** groupOf: nhóm mô hình đã đặt vị trí khung này của một tàu (null nếu không có). */
  update(state: GameState, groupOf: (id: number) => THREE.Object3D | null, dt: number): void {
    this.frame++;
    this.counts.fill(0);
    for (const s of state.ships) {
      if (!s.weapons.length || s.sinking > 0 || !hasSpec(s.cls.model)) continue;
      const g = groupOf(s.id);
      if (!g || !g.visible) continue;
      g.updateMatrixWorld();
      const a = g.rotation.y, scale = g.scale.x, ally = s.faction === "player";
      for (const w of s.weapons) {
        const def = WEAPONS[w.weaponId];
        const hi = s.cls.hardpoints.findIndex((hp) => hp.id === w.hardpointId);
        const h = s.cls.hardpoints[hi];
        if (!def || !h) continue;
        const slot = FAMS.indexOf(turretFamily(def.look)) * 2 + (ally ? 0 : 1);
        const mesh = this.meshes[slot]!, n = this.counts[slot]!;
        if (n >= mesh.instanceMatrix.count) continue;
        const [lx, ly, lz] = mountPoint(s.cls.model, h);
        this.p.set(lx, ly, lz).applyMatrix4(g.matrixWorld);
        const beta = h.bearingDeg * DEG, half = h.arcDeg >= 360 ? Infinity : (h.arcDeg / 2) * DEG;
        let want = a - beta;
        const tg = w.targetId >= 0 ? groupOf(w.targetId) : null;
        if (tg) {
          let d = wrap(a - Math.atan2(tg.position.x - this.p.x, tg.position.z - this.p.z) - beta);
          if (Math.abs(d) > half) d = Math.sign(d) * half;
          want = a - beta - d;
        }
        const key = s.id * 32 + hi;
        let aim = this.aims.get(key);
        if (!aim) this.aims.set(key, (aim = { yaw: want, seen: 0 }));
        aim.yaw = wrap(aim.yaw + wrap(want - aim.yaw) * Math.min(1, dt * 9));
        aim.seen = this.frame;
        this.e.set(0, aim.yaw, 0);
        this.q.setFromEuler(this.e);
        const k = scale * (SIZE[w.weaponId] ?? 1);
        this.sc.set(k, k, k);
        mesh.setMatrixAt(n, this.m.compose(this.p, this.q, this.sc));
        this.counts[slot] = n + 1;
      }
    }
    this.meshes.forEach((mesh, i) => {
      const n = this.counts[i]!;
      mesh.count = n;
      mesh.visible = n > 0;
      if (n) mesh.instanceMatrix.needsUpdate = true;
    });
    if (this.frame % 240 === 0) for (const [k, v] of this.aims) if (this.frame - v.seen > 120) this.aims.delete(k);
  }
}
