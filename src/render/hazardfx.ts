import * as THREE from "three";
import type { GameState } from "../core/state";
import { Builder } from "./builder";
import { litMaterial } from "./materials";
import type { Sparks } from "./sparks";
import { S } from "./hd/sprites";

// Hiểm họa vùng: đám tinh vân (đĩa sương đỏ tím mờ + hạt lấp lánh), giếng hấp dẫn (cầu đen + đĩa bồi tụ + hạt xoáy),
// bão điện từ (sét ngẫu nhiên quanh tàu ta, rung nhẹ). Đọc từ state.hazard.

const HOVER = 0.5;

interface Host {
  addShake(s: number): void;
}

function flatDisc(geo: THREE.BufferGeometry, color: number): THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial> {
  const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0, depthTest: false, depthWrite: false, side: THREE.DoubleSide }));
  m.rotation.x = -Math.PI / 2;
  m.renderOrder = 1;
  m.visible = false;
  return m;
}

export class HazardFx {
  private readonly fog: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>[] = [];
  private readonly wells: { body: THREE.Group; disk: THREE.Mesh; ring: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial> }[] = [];
  private zonesKey = "";
  private boltT = 0;

  constructor(private readonly world: THREE.Object3D, private readonly overlay: THREE.Object3D, private readonly sparks: Sparks, private readonly host: Host) {}

  private rebuild(state: GameState): void {
    for (const f of this.fog) {
      this.overlay.remove(f);
      f.geometry.dispose();
      f.material.dispose();
    }
    this.fog.length = 0;
    for (const w of this.wells) {
      this.world.remove(w.body);
      this.overlay.remove(w.ring);
    }
    this.wells.length = 0;
    for (const Z of state.hazard.zones) {
      if (Z.kind === "nebula") {
        for (const [k, col, op] of [[1, 0xb0407a, 0.13], [0.72, 0xd0508a, 0.12], [0.45, 0xff7ab0, 0.1]] as const) {
          const m = flatDisc(new THREE.CircleGeometry(Z.r * k, 40), col);
          m.position.set(Z.x + (1 - k) * 0.6, 0.05, Z.z - (1 - k) * 0.4);
          m.material.opacity = op;
          m.visible = true;
          this.overlay.add(m);
          this.fog.push(m);
        }
      } else {
        const b = new Builder();
        b.ico(0.9, 0x06040c, {}, 1);
        const d = new Builder();
        d.add(new THREE.TorusGeometry(1.45, 0.2, 6, 24), 0x9a5cff, { rx: Math.PI / 2 }, 1.9);
        d.add(new THREE.TorusGeometry(2.0, 0.07, 4, 28), 0x4fe0d8, { rx: Math.PI / 2 }, 1.5);
        const body = new THREE.Group(), disk = new THREE.Mesh(d.build()!, litMaterial());
        disk.rotation.order = "YXZ";
        body.add(new THREE.Mesh(b.build()!, litMaterial()), disk);
        body.position.set(Z.x, HOVER, Z.z);
        this.world.add(body);
        const ring = flatDisc(new THREE.RingGeometry(Z.r * 0.95, Z.r, 48), 0x9a5cff);
        ring.position.set(Z.x, 0.05, Z.z);
        ring.visible = true;
        this.overlay.add(ring);
        this.wells.push({ body, disk, ring });
      }
    }
  }

  update(state: GameState, t: number, dt: number): void {
    const H = state.hazard;
    const key = H.zones.map((z) => `${z.kind}${z.x.toFixed(1)},${z.z.toFixed(1)}`).join("|");
    if (key !== this.zonesKey) {
      this.zonesKey = key;
      this.rebuild(state);
    }
    const hd = this.sparks.hd;
    if (hd) {
      for (const f of this.fog) f.visible = false;
      let q = 0;
      for (const Z of H.zones) {
        const sd = (Math.abs(Z.x * 7 + Z.z * 3) % 10) / 10;
        if (Z.kind === "nebula") {
          hd.cloud(Z.x, Z.z, Z.r * 1.18, 0xff4a94, 1.1, sd);
          hd.cloud(Z.x + 0.6, Z.z - 0.4, Z.r * 0.75, 0xffa0c8, 0.8, sd + 0.4);
          hd.groundRing(Z.x, Z.z, Z.r, 0xff6aa8, 0.22);
          continue;
        }
        const w = this.wells[q++];
        if (w) w.disk.visible = w.ring.visible = false;
        hd.batch.add(0, S.disk, Z.x, HOVER, Z.z, 3.5, 3.5, 0x9a5cff, 1.1, 1, sd, 2, 0);
        hd.batch.add(2, S.ring, Z.x, HOVER, Z.z, 1.06, 1.06, 0xffd8b0, 1.4, 1, 0.5);
        hd.groundRing(Z.x, Z.z, Z.r, 0x9a5cff, 0.4 + 0.12 * Math.sin(t * 4));
        hd.hole(Z.x, HOVER, Z.z, 1.6, 0.42);
      }
    }
    // tinh vân: lấp lánh hạt tinh thể
    for (const Z of H.zones) {
      if (Z.kind === "nebula" && Math.random() < dt * Z.r * 1.2) {
        const a = Math.random() * Math.PI * 2, r = Math.random() * Z.r;
        this.sparks.spawn(Z.x + Math.cos(a) * r, 0.4 + Math.random() * 0.8, Z.z + Math.sin(a) * r, { vx: 0, vy: 0.3, vz: 0, life: 0.9, size: 0.14, grow: -0.1, color: Math.random() < 0.5 ? 0xff7ab0 : 0xffd0e4 });
      }
    }
    // giếng hấp dẫn: đĩa xoay, vòng nhấp nháy, hạt xoáy vào tâm
    let i = 0;
    for (const Z of H.zones) {
      if (Z.kind !== "gravity") continue;
      const w = this.wells[i++];
      if (!w) continue;
      w.disk.rotation.set(0.25, t * 1.6, 0);
      w.ring.material.opacity = 0.22 + 0.1 * Math.sin(t * 4);
      if (Math.random() < dt * 14) {
        const a = Math.random() * Math.PI * 2, R = Z.r * (0.6 + Math.random() * 0.4);
        this.sparks.spawn(Z.x + Math.cos(a) * R, HOVER, Z.z + Math.sin(a) * R, { vx: -Math.sin(a) * 2.5 - Math.cos(a) * 2.5, vy: 0, vz: Math.cos(a) * 2.5 - Math.sin(a) * 2.5, life: 1.1, size: 0.15, grow: -0.1, color: Math.random() < 0.6 ? 0x9a5cff : 0x4fe0d8 });
      }
    }
    // bão điện từ: sét ngẫu nhiên quanh tàu ta
    if (H.storm > 0) {
      this.boltT -= dt;
      if (this.boltT <= 0) {
        this.boltT = 0.12 + Math.random() * 0.25;
        const p = state.player, a = Math.random() * Math.PI * 2, r = 3 + Math.random() * 10;
        const x0 = p.x + Math.cos(a) * r, z0 = p.z + Math.sin(a) * r, x1 = x0 + (Math.random() - 0.5) * 6, z1 = z0 + (Math.random() - 0.5) * 6;
        const n = 14;
        let off = 0;
        if (hd) hd.lightning(x0, 1.2, z0, x1, 1.3, z1, 0xb58cff, 0.26, 0.2);
        else for (let k = 0; k <= n; k++) {
          off = k === 0 || k === n ? 0 : Math.max(-0.6, Math.min(0.6, off + (Math.random() - 0.5) * 0.5));
          const f = k / n;
          this.sparks.spawn(x0 + (x1 - x0) * f + off, 1.2 + Math.random() * 0.3, z0 + (z1 - z0) * f - off, { vx: 0, vy: 0, vz: 0, life: 0.18, size: k % 3 ? 0.16 : 0.24, grow: -0.4, color: k % 3 ? 0xb58cff : 0xf0e6ff });
        }
        if (Math.random() < 0.3) this.host.addShake(0.06);
      }
    }
  }
}
