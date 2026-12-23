import * as THREE from "three";
import type { GameState } from "../core/state";
import { ULT, type UltId } from "../data/ultimates";
import { Builder } from "./builder";
import { litMaterial } from "./materials";
import { PAL } from "./palette";
import type { Sparks } from "./sparks";
import { S } from "./hd/sprites";

// Hiệu ứng tuyệt kỹ: tia Pháo Đầu Lâu (khối phát sáng kéo dài từ mũi tàu), Hố Đen (quả cầu đen, đĩa bồi tụ xoay, hạt
// xoắn vào tâm), thiên thạch rơi (khối cầu nóng + vệt lửa, vòng báo chỗ rơi), sét Xích Lôi (hạt sáng theo đường gấp khúc).
// Mọi thứ đọc từ state.ult / state.strikes nên đúng với lõi; chỉ phần trang trí là ngẫu nhiên.

const HOVER = 0.5;

interface Host {
  pulse(x: number, z: number, r: number, color: number, life?: number): void;
  addShake(s: number): void;
}

function flatRing(color: number): THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial> {
  const m = new THREE.Mesh(new THREE.RingGeometry(0.86, 1, 36), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0, depthTest: false, depthWrite: false, side: THREE.DoubleSide }));
  m.rotation.x = -Math.PI / 2;
  m.renderOrder = 2;
  m.visible = false;
  return m;
}

export class UltFx {
  private readonly beam = new THREE.Group();
  private readonly beamBody: THREE.Mesh;
  private readonly hole = new THREE.Group();
  private readonly holeDisk: THREE.Mesh;
  private readonly holeArea = flatRing(0xb070ff);
  private readonly rocks: THREE.InstancedMesh;
  private readonly warn: THREE.InstancedMesh;
  private readonly warnC = new THREE.Color();
  private readonly warnQ = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2);
  private readonly warnS = new THREE.Vector3();
  private readonly m = new THREE.Matrix4();
  private readonly v = new THREE.Vector3();
  private readonly q = new THREE.Quaternion();
  private readonly one = new THREE.Vector3(1, 1, 1);
  private holeK = 0;

  constructor(world: THREE.Object3D, overlay: THREE.Object3D, private readonly sparks: Sparks, private readonly host: Host, private readonly ally = false) {
    // tia: lõi trắng xanh nhô cao hơn lớp ngoài xanh lơ (nhìn từ trên thấy sọc sáng giữa), dài 1 đơn vị theo +z rồi nhân tỉ lệ
    const b = new Builder();
    b.box(1, 0.2, 1, PAL.plasma, { y: 0, z: 0.5 }, 2.0);
    b.box(0.42, 0.34, 1, PAL.plasmaHot, { y: 0.02, z: 0.5 }, 2.6);
    this.beamBody = new THREE.Mesh(b.build()!, litMaterial());
    const mz = new Builder();
    mz.ico(0.55, PAL.plasmaHot, {}, 1, 2.6);
    mz.ico(0.8, PAL.plasma, { y: -0.12 }, 0, 1.8);
    this.beam.add(this.beamBody, new THREE.Mesh(mz.build()!, litMaterial()));
    this.beam.rotation.order = "YXZ";
    this.beam.visible = false;
    world.add(this.beam);
    // hố đen: cầu đen, đĩa bồi tụ tím, vành ngoài xanh ngọc
    const hb = new Builder();
    hb.ico(1.15, 0x06040c, {}, 1);
    const disk = new Builder();
    disk.add(new THREE.TorusGeometry(1.85, 0.26, 6, 28), 0xb070ff, { rx: Math.PI / 2 }, 2.1);
    disk.add(new THREE.TorusGeometry(2.55, 0.1, 4, 32), 0x4fe0d8, { rx: Math.PI / 2 }, 1.7);
    this.holeDisk = new THREE.Mesh(disk.build()!, litMaterial());
    this.holeDisk.rotation.order = "YXZ";
    this.hole.add(new THREE.Mesh(hb.build()!, litMaterial()), this.holeDisk);
    this.hole.visible = false;
    world.add(this.hole);
    overlay.add(this.holeArea);
    // thiên thạch
    const rb = new Builder();
    rb.ico(0.34, 0xffb46b, {}, 0, 2.3);
    rb.ico(0.22, 0xfff0c0, { y: 0.12, z: 0.1 }, 0, 2.8);
    this.rocks = new THREE.InstancedMesh(rb.build()!, litMaterial(), 48);
    this.rocks.count = 0;
    this.rocks.frustumCulled = false;
    world.add(this.rocks);
    // vòng báo chỗ rơi: vẽ chung một lượt
    this.warn = new THREE.InstancedMesh(new THREE.RingGeometry(0.86, 1, 32), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.6, depthTest: false, depthWrite: false, side: THREE.DoubleSide }), 48);
    this.warn.renderOrder = 2;
    this.warn.frustumCulled = false;
    this.warn.visible = false;
    overlay.add(this.warn);
  }

  /** Lúc kích hoạt (sự kiện "ult"). */
  start(ult: UltId, x: number, z: number, pts: number[]): void {
    if (ult === "chain") {
      for (let i = 0; i + 3 < pts.length; i += 2) this.bolt(pts[i]!, pts[i + 1]!, pts[i + 2]!, pts[i + 3]!);
      for (let i = 2; i + 1 < pts.length; i += 2) this.host.pulse(pts[i]!, pts[i + 1]!, 1.6, 0x9ff6ff, 0.5);
      this.host.addShake(0.28);
    } else if (ult === "beam") {
      this.host.addShake(0.3);
    } else if (ult === "meteor") {
      this.host.pulse(x, z, ULT.meteor.spread + 1, 0xffa040, 0.9);
    } else {
      this.host.pulse(x, z, ULT.hole.radius, 0xb070ff, 0.8);
      this.host.addShake(0.35);
      this.holeK = 0;
    }
  }

  /** Thiên thạch chạm đất (sự kiện "strike"). */
  impact(x: number, z: number, r: number): void {
    this.host.addShake(0.16);
    if (this.sparks.hd) return this.sparks.hd.boom(x, 0.4, z, r * 0.72);
    this.host.pulse(x, z, r * 1.2, 0xffa040, 0.45);
    for (let i = 0; i < 10; i++) {
      const a = Math.random() * Math.PI * 2, s = 1.5 + Math.random() * 3;
      this.sparks.spawn(x, HOVER * 0.4, z, { vx: Math.cos(a) * s, vy: 1 + Math.random() * 2, vz: Math.sin(a) * s, life: 0.5, size: 0.28, grow: -0.4, color: Math.random() < 0.5 ? 0xffd36a : 0xff7a2a });
    }
  }

  /** Sét gấp khúc giữa hai điểm, vẽ bằng hạt sáng ngắn ngủi. */
  private bolt(x0: number, z0: number, x1: number, z1: number): void {
    if (this.sparks.hd) return this.sparks.hd.lightning(x0, HOVER + 0.4, z0, x1, HOVER + 0.5, z1, 0x7fdcff, 0.4, 0.26);
    const dx = x1 - x0, dz = z1 - z0, L = Math.hypot(dx, dz) || 1, n = Math.max(4, Math.ceil(L / 0.22));
    const px = -dz / L, pz = dx / L;
    let off = 0;
    for (let i = 0; i <= n; i++) {
      const k = i / n;
      off = i === 0 || i === n ? 0 : Math.max(-0.55, Math.min(0.55, off + (Math.random() - 0.5) * 0.4));
      const hot = i % 3 === 0;
      this.sparks.spawn(x0 + dx * k + px * off, HOVER + 0.55, z0 + dz * k + pz * off, { vx: 0, vy: 0, vz: 0, life: 0.22 + Math.random() * 0.18, size: hot ? 0.24 : 0.16, grow: -0.3, color: hot ? 0xe8ffff : 0x7fdcff });
    }
  }

  update(state: GameState, player: THREE.Object3D | null, t: number, dt: number): void {
    const me = this.ally && state.ally ? state.ally : state.player;
    const U = this.ally ? state.allyUlt : state.ult, id = this.ally ? me.cls.ultimate : state.baseCls.ultimate, on = U.time > 0 && !!player && me.sinking === 0;
    // tia Pháo Đầu Lâu
    const beamOn = on && id === "beam";
    const hd = this.sparks.hd;
    this.beam.visible = beamOn && !hd;
    if (beamOn && player) {
      const a = player.rotation.y, r = me.cls.radius;
      this.beam.position.set(player.position.x + Math.sin(a) * r, player.position.y + 0.15, player.position.z + Math.cos(a) * r);
      this.beam.rotation.y = a;
      const w = ULT.beam.width * (0.86 + 0.14 * Math.sin(t * 46));
      this.beamBody.scale.set(w, 1, ULT.beam.length);
      if (hd) {
        const B = this.beam.position, sx = Math.sin(a), cz = Math.cos(a), L = ULT.beam.length;
        hd.line(B.x, B.y, B.z, B.x + sx * L, B.y, B.z + cz * L, w * 1.25, PAL.plasma, 1, true, 0.3);
        hd.batch.add(2, S.flash, B.x, B.y, B.z, w * 2.1, w * 2.1, PAL.plasma, 1.1, 0.25 + 0.1 * Math.random(), Math.random());
        hd.batch.add(0, S.glow, B.x + sx * L * 0.5, 0.05, B.z + cz * L * 0.5, w * 2.6, L * 0.62, PAL.plasma, 0.5, 1, 0, 2, a + Math.PI);
      }
      this.host.addShake(0.05);
      for (let i = 0; i < 3; i++) {
        const k = Math.random() * ULT.beam.length, side = (Math.random() - 0.5) * w;
        const bx = this.beam.position.x + Math.sin(a) * k + Math.cos(a) * side, bz = this.beam.position.z + Math.cos(a) * k - Math.sin(a) * side;
        this.sparks.spawn(bx, this.beam.position.y, bz, { vx: Math.sin(a) * 4, vy: 0.6, vz: Math.cos(a) * 4, life: 0.25, size: 0.2, grow: -0.5, color: Math.random() < 0.5 ? PAL.plasmaHot : PAL.plasma });
      }
    }
    // Hố Đen
    const holeOn = on && id === "hole";
    this.holeK = holeOn ? Math.min(1, this.holeK + dt * 3) : Math.max(0, this.holeK - dt * 4);
    this.hole.visible = this.holeK > 0.01;
    this.holeArea.visible = this.hole.visible;
    if (this.hole.visible) {
      const k = this.holeK * (U.time < 0.4 && holeOn ? Math.max(0.2, U.time / 0.4) : 1);
      this.hole.position.set(U.x, HOVER + 0.2, U.z);
      this.hole.scale.setScalar(k);
      this.holeDisk.rotation.set(0.25, t * 2.4, 0);
      this.holeArea.position.set(U.x, 0.06, U.z);
      this.holeArea.scale.setScalar(ULT.hole.radius);
      this.holeArea.material.opacity = 0.35 + 0.15 * Math.sin(t * 10);
      if (hd) {
        this.holeDisk.visible = this.holeArea.visible = false;
        hd.batch.add(0, S.disk, U.x, HOVER + 0.05, U.z, 4.4 * k, 4.4 * k, 0xb070ff, 1.2, 1, 0.2, 2, 0);
        hd.batch.add(2, S.ring, U.x, HOVER + 0.2, U.z, 1.36 * k, 1.36 * k, 0xffd8b0, 1.6, 1, 0.5);
        hd.groundRing(U.x, U.z, ULT.hole.radius, 0xb070ff, 0.5 + 0.15 * Math.sin(t * 6));
        hd.hole(U.x, HOVER + 0.2, U.z, 2.1 * k, 0.5);
      }
      if (holeOn)
        for (let i = 0; i < 5; i++) {
          const ang = Math.random() * Math.PI * 2, R = ULT.hole.radius * (0.55 + Math.random() * 0.45);
          const sx = U.x + Math.cos(ang) * R, sz = U.z + Math.sin(ang) * R;
          // vận tốc: xoáy tiếp tuyến + hút vào tâm
          const tx = -Math.sin(ang), tz = Math.cos(ang), ix = -Math.cos(ang), iz = -Math.sin(ang);
          this.sparks.spawn(sx, HOVER, sz, { vx: tx * 4 + ix * 5, vy: 0, vz: tz * 4 + iz * 5, life: 0.7, size: 0.18, grow: -0.2, color: Math.random() < 0.6 ? 0xb070ff : 0x4fe0d8 });
        }
    }
    // thiên thạch đang rơi và vòng báo chỗ rơi (dùng chung cả đội: chỉ bộ của tàu ta vẽ)
    if (this.ally) return;
    let n = 0;
    for (const s of state.strikes) {
      if (s.kind !== "meteor") continue;
      const k = Math.min(1, s.t / s.delay);
      const x = s.x + (1 - k) * -5, y = HOVER * 0.4 + (1 - k) * 16, z = s.z + (1 - k) * -6;
      if (hd) {
        const vx = 5, vy = -16, vz = 6;
        hd.batch.add(2, S.plume, x - vx * 0.13, y - vy * 0.13, z - vz * 0.13, 0.85, 2.4, 0xff8a3a, 1.2, 1, (s.id % 9) / 9, 1, -vx, -vy, -vz);
        hd.batch.add(2, S.flame, x, y, z, 0.62, 0.62, 0xffa040, 1.3, 1, (s.id % 7) / 7);
        continue;
      }
      if (n < this.rocks.instanceMatrix.count) {
        this.v.set(x, y, z);
        this.q.setFromAxisAngle(this.one, t * 6 + s.id);
        this.m.compose(this.v, this.q, this.one);
        this.rocks.setMatrixAt(n++, this.m);
      }
      this.sparks.spawn(x, y, z, { vx: 5 + Math.random(), vy: 14, vz: 6 + Math.random(), life: 0.18, size: 0.3, grow: -0.6, color: Math.random() < 0.5 ? 0xffd36a : 0xff7a2a });
    }
    this.rocks.count = n;
    this.rocks.visible = n > 0;
    if (n) this.rocks.instanceMatrix.needsUpdate = true;
    let w = 0;
    for (const s of state.strikes) {
      if (s.kind === "blast" || w >= this.warn.instanceMatrix.count) continue;
      if (hd) {
        const c = s.kind === "bolt" ? 0xffe45a : s.hazard ? 0xff3b3b : 0xffa040, q = Math.min(1, s.t / s.delay);
        hd.groundRing(s.x, s.z, s.r, c, 0.7 + 0.2 * Math.sin(t * 20));
        hd.groundRing(s.x, s.z, s.r * q, c, 0.4);
        hd.groundGlow(s.x, s.z, s.r * 1.1, c, 0.12 + 0.35 * q * q);
        continue;
      }
      this.v.set(s.x, 0.06, s.z);
      this.warnS.setScalar(s.r * (0.6 + 0.4 * Math.min(1, s.t / s.delay)));
      this.warn.setMatrixAt(w, this.m.compose(this.v, this.warnQ, this.warnS));
      this.warn.setColorAt(w++, this.warnC.setHex(s.kind === "bolt" ? 0xffe45a : s.hazard ? 0xff3b3b : 0xffa040));
    }
    this.warn.count = w;
    this.warn.visible = w > 0;
    if (w) {
      (this.warn.material as THREE.MeshBasicMaterial).opacity = 0.5 + 0.3 * Math.sin(t * 20);
      this.warn.instanceMatrix.needsUpdate = true;
      this.warn.instanceColor!.needsUpdate = true;
    }
  }
}
