import * as THREE from "three";
import { Builder } from "../builder";
import { litMaterial } from "../materials";
import { PAL } from "../palette";
import type { Sparks } from "../sparks";
import type { Glow } from "./haze";
import { MAX_WARP, type HDRenderer } from "./pipe";
import { Ribbons, S, SpriteBatch } from "./sprites";

// Trung tâm hiệu ứng nét cao: nổ nhiều lớp (chớp, cầu lửa, khói, vòng sóng, tia lửa, mảnh vỡ, ánh sáng hắt lên tàu gần đó,
// sóng bẻ cong hình), khiên, sét, tia năng lượng, đạn, lửa động cơ. Mọi tấm sáng đi chung một SpriteBatch.

interface Boom {
  kind: "fire" | "flash" | "smoke" | "ring" | "shield" | "arc";
  x: number;
  y: number;
  z: number;
  size: number;
  t: number;
  life: number;
  delay: number;
  color: number;
  seed: number;
  /** Trôi (đơn vị/giây); sét: điểm cuối. */
  vx: number;
  vy: number;
  vz: number;
  gain: number;
}

interface Chunk {
  p: THREE.Vector3;
  v: THREE.Vector3;
  ax: THREE.Vector3;
  a: number;
  w: number;
  s: number;
  t: number;
  life: number;
}

const MAX_CHUNK = 90;
const TAU = Math.PI * 2;

export class HdFx {
  readonly batch: SpriteBatch;
  readonly ribbons: Ribbons;
  sparks: Sparks | null = null;
  private readonly list: Boom[] = [];
  private readonly chunks: Chunk[] = [];
  private readonly chunkMesh: THREE.InstancedMesh;
  private readonly lights: { l: THREE.PointLight; k: number; base: number; dur: number }[] = [];
  private readonly waves: { x: number; z: number; r: number; t: number; life: number; k: number }[] = [];
  private readonly holes: { x: number; y: number; z: number; r: number; k: number }[] = [];
  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly sv = new THREE.Vector3();

  constructor(scene: THREE.Scene, private readonly px: HDRenderer, noise: THREE.Texture | null, camR: THREE.Vector3, camU: THREE.Vector3, camF: THREE.Vector3) {
    this.batch = new SpriteBatch(2600, noise, camR, camU, camF);
    this.ribbons = new Ribbons(camF);
    const b = new Builder(0, 9, false);
    b.box(1, 0.35, 0.7, PAL.iron);
    b.box(0.5, 0.2, 0.9, PAL.ironDark, { y: 0.2, ry: 0.5 });
    this.chunkMesh = new THREE.InstancedMesh(b.build()!, litMaterial(), MAX_CHUNK);
    this.chunkMesh.count = 0;
    this.chunkMesh.frustumCulled = false;
    this.chunkMesh.castShadow = true;
    scene.add(this.batch.mesh, this.ribbons.mesh, this.chunkMesh);
    for (let i = 0; i < 2; i++) {
      const l = new THREE.PointLight(0xffa050, 0, 11, 1.7);
      l.position.set(0, -50, 0);
      scene.add(l);
      this.lights.push({ l, k: 0, base: 0, dur: 1 });
    }
  }

  set noise(t: THREE.Texture) {
    this.batch.mesh.material.uniforms.tN!.value = t;
  }

  clear(): void {
    this.list.length = this.chunks.length = this.waves.length = 0;
    for (const L of this.lights) L.k = 0;
    this.ribbons.clear();
  }

  private put(kind: Boom["kind"], x: number, y: number, z: number, size: number, life: number, color: number, o: Partial<Boom> = {}): void {
    if (this.list.length > 260) this.list.shift();
    this.list.push({ kind, x, y, z, size, t: 0, life, delay: 0, color, seed: Math.random(), vx: 0, vy: 0, vz: 0, gain: 1, ...o });
  }

  private light(x: number, y: number, z: number, color: number, k: number, dur: number): void {
    const L = this.lights.reduce((a, b) => (a.k * a.base <= b.k * b.base ? a : b));
    L.l.position.set(x, y + 1.1, z);
    L.l.color.setHex(color);
    L.base = k;
    L.dur = dur;
    L.k = 1;
  }

  /** Nổ. size 1 = trúng đòn chí mạng, 2,4 = nổ tàu; plasma: nổ xanh. */
  boom(x: number, y: number, z: number, size: number, plasma = false): void {
    const R = Math.random, hot = plasma ? 0x7fdcff : 0xffa040;
    this.put("flash", x, y, z, 1.9 * size, 0.2 + 0.05 * size, plasma ? 0xbff4ff : 0xffd8a0);
    this.put("fire", x, y, z, 1.15 * size, 0.62 + 0.22 * size, plasma ? 0x3a90ff : 0xff8030);
    const n = size > 1.5 ? 5 : 2;
    for (let i = 0; i < n; i++) {
      const a = R() * TAU, d = size * (0.35 + R() * 0.55);
      this.put("fire", x + Math.cos(a) * d, y + (R() - 0.2) * size * 0.4, z + Math.sin(a) * d, size * (0.45 + R() * 0.45), 0.5 + R() * 0.35 + 0.1 * size, plasma ? 0x3a90ff : 0xff8030, { delay: 0.03 + R() * 0.16 * size, vx: Math.cos(a) * 0.7, vz: Math.sin(a) * 0.7, vy: 0.3 });
    }
    if (size > 0.8) this.put("ring", x, 0.06, z, size * 2.1, 0.5 + 0.12 * size, hot, { gain: 0.9 });
    for (let i = 0; i < (size > 1.5 ? 6 : 2); i++) {
      const a = R() * TAU;
      this.put("smoke", x + Math.cos(a) * size * 0.4, y + 0.2, z + Math.sin(a) * size * 0.4, size * (0.6 + R() * 0.5), 1.1 + R() * 0.9, 0x5a5468, { delay: 0.18 + R() * 0.2, vx: Math.cos(a) * 0.5, vz: Math.sin(a) * 0.5, vy: 0.5 });
    }
    this.scatter(x, y, z, Math.round(12 * size), 3 + size * 2.4, plasma ? [0xbff4ff, 0x5ff0ff] : [0xffe0a0, 0xffa040, 0xff6a2a]);
    if (size > 0.8) this.debris(x, y, z, Math.round(3.4 * size), size);
    this.light(x, y, z, hot, 26 * size, 0.34 + 0.12 * size);
    if (size > 1.2) this.wave(x, z, size * 2.6, 0.55, 0.8);
  }

  /** Tia lửa bắn toé (vệt dài theo hướng bay). */
  scatter(x: number, y: number, z: number, n: number, v: number, colors: number[]): void {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU, s = v * (0.45 + Math.random() * 0.9);
      this.sparks?.spawn(x, y, z, { vx: Math.cos(a) * s, vy: (Math.random() - 0.15) * s * 0.55, vz: Math.sin(a) * s, life: 0.3 + Math.random() * 0.45, size: 0.13 + Math.random() * 0.1, grow: -0.12, color: colors[i % colors.length]! });
    }
  }

  debris(x: number, y: number, z: number, n: number, size: number): void {
    for (let i = 0; i < n; i++) {
      if (this.chunks.length >= MAX_CHUNK) this.chunks.shift();
      const a = Math.random() * TAU, s = 1.4 + Math.random() * 2.8;
      this.chunks.push({
        p: new THREE.Vector3(x, y + 0.2, z), v: new THREE.Vector3(Math.cos(a) * s, 0.6 + Math.random() * 1.8, Math.sin(a) * s), ax: new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize(),
        a: Math.random() * 6, w: 3 + Math.random() * 8, s: (0.07 + Math.random() * 0.13) * Math.sqrt(size), t: 0, life: 0.9 + Math.random() * 0.9,
      });
    }
  }

  /** Sóng bẻ cong hình lan ra trên màn hình. */
  wave(x: number, z: number, r: number, life: number, k: number): void {
    if (this.waves.length >= 5) this.waves.shift();
    this.waves.push({ x, z, r, t: 0, life, k });
  }

  /** Hố đen: bẻ cong hình quanh tâm (gọi mỗi khung). */
  hole(x: number, y: number, z: number, r: number, k: number): void {
    this.holes.push({ x, y, z, r, k });
  }

  muzzle(x: number, y: number, z: number, a: number, ally: boolean): void {
    const c = ally ? 0x8ff0ff : 0xff6a80;
    this.put("flash", x + Math.sin(a) * 0.25, y, z + Math.cos(a) * 0.25, 0.62, 0.11, c, { gain: 0.8 });
    for (let i = 0; i < 4; i++) {
      const s = 3.5 + Math.random() * 4, b = a + (Math.random() - 0.5) * 0.7;
      this.sparks?.spawn(x + Math.sin(a) * 0.3, y, z + Math.cos(a) * 0.3, { vx: Math.sin(b) * s, vy: (Math.random() - 0.4) * 0.8, vz: Math.cos(b) * s, life: 0.12 + Math.random() * 0.1, size: 0.1, grow: -0.2, color: c });
    }
  }

  hit(x: number, y: number, z: number, crit: boolean, byPlayer: boolean): void {
    const c = byPlayer ? 0xa8f4ff : 0xff7a8a;
    this.put("flash", x, y, z, crit ? 1.15 : 0.7, 0.13, c, { gain: 0.9 });
    this.scatter(x, y, z, crit ? 12 : 6, crit ? 6 : 4.4, byPlayer ? [0xd8fbff, 0x6fe8ff, 0xffd8a0] : [0xffd0c0, 0xff6a5a, 0xffa060]);
    this.debris(x, y, z, crit ? 3 : 1, 0.7);
  }

  shield(x: number, y: number, z: number, r: number, what: "hit" | "break" | "up"): void {
    this.put("shield", x, y, z, r * (what === "break" ? 1.35 : 1.18), what === "hit" ? 0.42 : 0.7, 0x5ff0ff, { gain: what === "hit" ? 0.8 : 1.5 });
    if (what === "break") {
      this.scatter(x, y, z, 26, 6, [0xe8ffff, 0x5ff0ff]);
      this.put("ring", x, 0.06, z, r * 2, 0.5, 0x5ff0ff);
      this.wave(x, z, r * 2, 0.4, 0.45);
    }
  }

  ring(x: number, z: number, r: number, color: number, life: number, gain = 1): void {
    this.put("ring", x, 0.06, z, r, life, color, { gain });
  }

  /** Tia sét gấp khúc giữa hai điểm, có nhánh, sáng loé rồi tắt. */
  lightning(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, color: number, life = 0.26, w = 0.2): void {
    const n = Math.max(4, Math.ceil(Math.hypot(x1 - x0, y1 - y0, z1 - z0) / 0.75));
    let px = x0, py = y0, pz = z0;
    for (let i = 1; i <= n; i++) {
      const k = i / n, j = i === n ? 0 : 0.42;
      const nx = x0 + (x1 - x0) * k + (Math.random() - 0.5) * 2 * j, ny = y0 + (y1 - y0) * k + (Math.random() - 0.5) * j, nz = z0 + (z1 - z0) * k + (Math.random() - 0.5) * 2 * j;
      this.put("arc", px, py, pz, w, life * (0.7 + Math.random() * 0.5), color, { vx: nx, vy: ny, vz: nz });
      if (Math.random() < 0.28 && i < n) this.put("arc", nx, ny, nz, w * 0.6, life * 0.7, color, { vx: nx + (Math.random() - 0.5) * 2, vy: ny, vz: nz + (Math.random() - 0.5) * 2 });
      px = nx;
      py = ny;
      pz = nz;
    }
    this.put("flash", x1, y1, z1, 0.9, 0.16, color);
    this.light(x1, y1, z1, color, 22, 0.25);
  }

  /** Cụm khói bay lên. */
  puff(x: number, y: number, z: number, size: number, life: number, color: number, vx: number, vy: number, vz: number): void {
    this.put("smoke", x, y, z, size, life, color, { vx, vy, vz });
  }

  /** Đèn giữ sáng (lò rèn, quán rượu ở trạm nhà); null là trả hai ngọn đèn về cho hiệu ứng nổ. */
  hold: { x: number; y: number; z: number; color: number; k: number }[] | null = null;

  // ---------------- gọi mỗi khung ----------------

  /** Ngọn lửa đứng ở miệng ống khói. */
  flame(x: number, y: number, z: number, r: number, color: number, seed: number): void {
    this.batch.add(2, S.flame, x, y, z, r, r * 1.5, color, 1, 1, seed);
    this.batch.add(2, S.glow, x, y, z, r * 2.6, r * 2.6, color, 0.5);
  }

  /** Đoạn sáng nằm ngang nối hai điểm (tia ngắm, dây hồi máu). */
  line(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, w: number, color: number, alpha: number, beam = false, seed = 0): void {
    const dx = x1 - x0, dy = y1 - y0, dz = z1 - z0, L = Math.hypot(dx, dy, dz);
    if (L > 1e-3) this.batch.add(2, beam ? S.beam : S.arc, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, w, L / 2, color, 1, alpha, seed, 1, dx, dy, dz);
  }

  groundRing(x: number, z: number, r: number, color: number, alpha: number, seed = 0): void {
    this.batch.add(0, S.ring, x, 0.05, z, r / 0.93, r / 0.93, color, 1, alpha, seed, 2);
  }

  groundGlow(x: number, z: number, r: number, color: number, gain: number): void {
    this.batch.add(0, S.glow, x, 0.05, z, r, r, color, gain, 1, 0, 2);
  }

  cloud(x: number, z: number, r: number, color: number, alpha: number, seed: number): void {
    this.batch.add(0, S.cloud, x, 0.05, z, r, r, color, 1, alpha, seed, 2);
  }

  halo(x: number, z: number, r: number, color: number, k: number, rot: number): void {
    this.batch.add(0, S.halo, x, 0.04, z, r, r, color, 1, k, 0, 2, rot);
  }

  plume(x: number, y: number, z: number, dx: number, dz: number, r: number, thr: number, color: number, seed: number): void {
    const hl = r * (2.1 + thr * 4.6), w = r * (2.0 + thr * 0.5);
    this.batch.add(2, S.plume, x + dx * hl, y, z + dz * hl, w, hl, color, 1, 0.55 + 0.6 * thr, seed, 1, dx, 0, dz);
    this.batch.add(2, S.glow, x + dx * r * 0.4, y, z + dz * r * 0.4, r * 2.6, r * 2.6, color, 0.5 + thr * 0.7);
  }

  shot(look: string, ally: boolean, x: number, y: number, z: number, vx: number, vz: number, id: number, big = 1): void {
    const B = this.batch, c = ally ? (look === "flame" ? 0x9a6bff : 0x46d2ff) : look === "flame" ? 0xff6a2a : 0xff2d5a, seed = (id % 97) / 97, L = Math.hypot(vx, vz) || 1, ux = vx / L, uz = vz / L;
    if (look === "flame") B.add(2, S.flame, x, y, z, 0.42 * big, 0.42 * big, c, 1, 1, seed);
    else if (look === "chain") B.add(2, S.chain, x, y, z, 0.42 * big, 0.42 * big, c, 1, 1, seed, 0, this.batch.t * 16 + id);
    else if (look === "mortar") B.add(2, S.mortar, x, y, z, 0.6 * big, 0.6 * big, c, 1, 1, seed);
    else if (ally) {
      const g = look === "grape" ? 0.62 : 1;
      B.add(2, S.bolt, x - ux * 0.35 * g, y, z - uz * 0.35 * g, 0.2 * g * big, 0.92 * g * big, c, 1, 1, seed, 1, ux, 0, uz);
    } else {
      const g = look === "grape" ? 0.66 : 1;
      B.add(2, S.orb, x, y, z, 0.5 * g * big, 0.5 * g * big, c, 1, 1, seed);
    }
    // ánh hắt nhẹ xuống mặt sương ngay dưới viên đạn
    B.add(0, S.glow, x, 0.05, z, 0.8 * big, 0.8 * big, c, 0.16, 1, 0, 2);
  }

  update(dt: number, project: (x: number, y: number, z: number) => { x: number; y: number }, cssW: number, cssH: number, wpp: number): void {
    const B = this.batch;
    for (let i = this.list.length - 1; i >= 0; i--) {
      const b = this.list[i]!;
      if (b.delay > 0) {
        b.delay -= dt;
        continue;
      }
      b.t += dt;
      const k = b.t / b.life;
      if (k >= 1) {
        this.list.splice(i, 1);
        continue;
      }
      switch (b.kind) {
        case "arc":
          this.line(b.x, b.y, b.z, b.vx, b.vy, b.vz, b.size * (1 - k * 0.5), b.color, (1 - k) * (0.6 + 0.4 * Math.random()));
          break;
        case "ring":
          B.add(0, S.ring, b.x, b.y, b.z, b.size * (0.25 + 0.75 * Math.sqrt(k)) / 0.93, b.size * (0.25 + 0.75 * Math.sqrt(k)) / 0.93, b.color, b.gain * 1.5, (1 - k) * (1 - k), b.seed, 2);
          break;
        case "shield":
          B.add(2, S.shield, b.x, b.y, b.z, b.size, b.size, b.color, b.gain, k, b.seed, 0, 0, 0.6);
          break;
        case "smoke": {
          const g = b.size * (0.6 + k * 1.3);
          B.add(1, S.smoke, b.x + b.vx * b.t, b.y + b.vy * b.t, b.z + b.vz * b.t, g, g, b.color, 1, Math.min(1, k * 5) * (1 - k), b.seed, 0, b.seed * 6 + b.t * 0.3);
          break;
        }
        case "fire":
          B.add(1, S.fire, b.x + b.vx * b.t, b.y + b.vy * b.t, b.z + b.vz * b.t, b.size * 1.15, b.size * 1.15, b.color, b.gain, k, b.seed, 0, b.seed * 6.28);
          break;
        default:
          B.add(2, S.flash, b.x, b.y, b.z, b.size, b.size, b.color, b.gain, k, b.seed, 0, b.seed * 3);
      }
    }
    // mảnh vỡ
    let n = 0;
    for (let i = this.chunks.length - 1; i >= 0; i--) {
      const c = this.chunks[i]!;
      c.t += dt;
      if (c.t >= c.life) {
        this.chunks.splice(i, 1);
        continue;
      }
      c.v.multiplyScalar(Math.exp(-0.9 * dt));
      c.v.y -= 1.6 * dt;
      c.p.addScaledVector(c.v, dt);
      c.a += c.w * dt;
      this.q.setFromAxisAngle(c.ax, c.a);
      this.sv.setScalar(c.s * Math.min(1, (1 - c.t / c.life) * 3));
      this.chunkMesh.setMatrixAt(n++, this.m.compose(c.p, this.q, this.sv));
    }
    this.chunkMesh.count = n;
    this.chunkMesh.visible = n > 0;
    if (n) this.chunkMesh.instanceMatrix.needsUpdate = true;
    // đèn nổ
    this.lights.forEach((L, i) => {
      const H = this.hold?.[i];
      if (H) {
        L.l.position.set(H.x, H.y, H.z);
        L.l.color.setHex(H.color);
        L.l.intensity = H.k;
        return;
      }
      L.k = Math.max(0, L.k - dt / L.dur);
      L.l.intensity = L.base * L.k * L.k;
    });
    // sóng bẻ cong và hố đen, đổi sang toạ độ màn hình
    const W = this.px.warps;
    let w = 0;
    for (const h of this.holes) {
      if (w >= MAX_WARP) break;
      const p = project(h.x, h.y, h.z);
      W[w++]!.set(p.x / cssW, 1 - p.y / cssH, h.r / wpp / this.px.bufH, -h.k);
    }
    this.holes.length = 0;
    for (let i = this.waves.length - 1; i >= 0; i--) {
      const v = this.waves[i]!;
      v.t += dt;
      const k = v.t / v.life;
      if (k >= 1) {
        this.waves.splice(i, 1);
        continue;
      }
      if (w >= MAX_WARP) continue;
      const p = project(v.x, 0.5, v.z);
      W[w++]!.set(p.x / cssW, 1 - p.y / cssH, (v.r * (0.15 + 0.85 * Math.sqrt(k))) / wpp / this.px.bufH, v.k * (1 - k));
    }
    this.px.warpN = w;
  }

  /** Đèn đang sáng (nổ, lò rèn, quán rượu): sương quanh đó sáng theo. */
  lamps(out: Glow[]): void {
    for (const { l } of this.lights) if (l.intensity > 0.2) out.push({ x: l.position.x, y: l.position.y, z: l.position.z, c: l.color, k: l.intensity * 0.012, r: 7 });
  }

  /** Cuối khung, sau khi mọi lớp đã thêm tấm sáng. */
  flush(dt: number): void {
    this.batch.flush();
    this.ribbons.flush(dt);
  }
}
