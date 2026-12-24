import * as THREE from "three";
import type { GameState } from "../core/state";
import { BALANCE } from "../data/balance";
import { FOE_AI } from "../data/foes";
import { Builder } from "./builder";
import { litMaterial } from "./materials";
import type { Sparks } from "./sparks";
import { S } from "./hd/sprites";

// Hiệu ứng của địch chương 2–4 và boss (chương 5–6 ở stormfx.ts): tia ngắm và tia bắn của Bắn Tỉa, tia quét xoay của Pháo Đài Sấm, vòm khiên của
// Tàu Khiên, tia hồi máu của Sửa Chữa, hào quang tinh nhuệ. Đọc từ trạng thái lõi.

const HOVER = 0.5;

export interface FoeFxHost {
  addShake(s: number): void;
  pulse(x: number, z: number, r: number, color: number, life?: number): void;
}

type Flat = THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;

/** Tấm phẳng mờ ở lớp phủ (đường ngắm, vòng khiên). */
function flatMesh(geo: THREE.BufferGeometry, color: number): Flat {
  const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0, depthTest: false, depthWrite: false, side: THREE.DoubleSide }));
  m.renderOrder = 2;
  m.visible = false;
  return m;
}

/** Dải dài 1 theo +z từ gốc, rộng 1, nằm trên mặt phẳng. */
function stripGeo(): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(1, 1);
  g.rotateX(-Math.PI / 2);
  g.translate(0, 0, 0.5);
  return g;
}

export class FoeFx {
  private readonly beams: { body: THREE.Group; core: THREE.Mesh; line: Flat; kind: string }[] = [];
  private readonly links: Flat[] = [];
  private readonly domes: { ring: Flat; fill: Flat }[] = [];
  private readonly auras: Flat[] = [];
  private readonly strip = stripGeo();
  private readonly ringGeo = new THREE.RingGeometry(0.94, 1, 40).rotateX(-Math.PI / 2);
  private readonly discGeo = new THREE.CircleGeometry(1, 40).rotateX(-Math.PI / 2);
  private readonly auraGeo = new THREE.RingGeometry(0.8, 1, 24).rotateX(-Math.PI / 2);
  private readonly beamGeo: Record<string, THREE.BufferGeometry>;

  constructor(private readonly world: THREE.Object3D, private readonly overlay: THREE.Object3D, private readonly sparks: Sparks, private readonly host: FoeFxHost) {
    const make = (c: number, hot: number): THREE.BufferGeometry => {
      const b = new Builder();
      b.box(1, 0.2, 1, c, { z: 0.5 }, 2.0);
      b.box(0.4, 0.34, 1, hot, { y: 0.02, z: 0.5 }, 2.7);
      return b.build()!;
    };
    this.beamGeo = { rail: make(0xff5a3a, 0xffe0c8), sweep: make(0xb48aff, 0xfff3b0), lance: make(0x5ff0ff, 0xffffff) };
  }

  private pool<T>(list: T[], n: number, make: () => T): void {
    while (list.length < n) list.push(make());
  }

  update(state: GameState, posOf: (id: number) => THREE.Object3D | null, t: number, dt: number): void {
    const hd = this.sparks.hd;
    // tia ngắm (vạch mờ nhấp nháy, sáng dần tới lúc bắn) và tia bắn
    this.pool(this.beams, state.beams.length, () => {
      const body = new THREE.Group(), core = new THREE.Mesh(this.beamGeo.rail!, litMaterial()), line = flatMesh(this.strip, 0xff4a3a);
      body.add(core);
      body.visible = false;
      this.world.add(body);
      this.overlay.add(line);
      return { body, core, line, kind: "rail" };
    });
    this.beams.forEach((B, i) => {
      const b = state.beams[i];
      B.body.visible = !!b && b.warn <= 0 && b.kind !== "hook";
      B.line.visible = !!b && b.warn > 0;
      if (!b) return;
      const o = posOf(b.ownerId), x = o?.position.x ?? b.x, z = o?.position.z ?? b.z, r = b.kind === "rail" ? 1.7 : 1.4;
      const sx = x + Math.sin(b.a) * r, sz = z + Math.cos(b.a) * r;
      if (b.warn > 0) {
        const k = 1 - b.warn / b.warnTotal, thin = b.kind !== "sweep", lock = (b.kind === "rail" && b.warn < FOE_AI.sniper.lock) || (b.kind === "hook" && b.warn < FOE_AI.hook.lock);
        B.line.position.set(sx, 0.07, sz);
        B.line.rotation.y = b.a;
        B.line.scale.set(thin ? (lock ? 0.24 : 0.1) : b.w * (0.35 + 0.65 * k), 1, b.len);
        B.line.material.color.setHex(b.faction === "player" ? 0x5ff0ff : thin ? (lock ? 0xffd0a0 : b.kind === "hook" ? 0xffa040 : 0xff4a3a) : 0xb48aff);
        B.line.material.opacity = lock ? 0.6 + 0.4 * Math.sin(t * 60) : (0.2 + 0.35 * k) * (0.75 + 0.25 * Math.sin(t * 24));
        if (hd) {
          B.line.visible = false;
          const w = B.line.scale.x, c = B.line.material.color.getHex(), ex = sx + Math.sin(b.a) * b.len, ez = sz + Math.cos(b.a) * b.len;
          hd.line(sx, HOVER + 0.25, sz, ex, HOVER + 0.25, ez, Math.max(0.12, w * 0.8), c, B.line.material.opacity * (lock ? 0.9 : 0.55));
          if (!thin) hd.batch.add(0, S.glow, (sx + ex) / 2, 0.05, (sz + ez) / 2, w * 0.7, b.len * 0.6, c, 0.4 * k, 1, 0, 2, b.a + Math.PI);
        }
        return;
      }
      if (b.kind === "hook") return;
      const gk = b.faction === "player" ? "lance" : b.kind;
      if (B.kind !== gk) {
        B.kind = gk;
        B.core.geometry = this.beamGeo[gk]!;
      }
      B.body.position.set(sx, HOVER + 0.3, sz);
      B.body.rotation.y = b.a;
      const w = b.kind === "rail" ? b.w * Math.max(0.15, b.time / 0.22) * 1.3 : b.w * (0.84 + 0.16 * Math.sin(t * 40 + i));
      B.core.scale.set(w, 1, b.len);
      if (hd) {
        const c = gk === "rail" ? 0xff6a3a : gk === "sweep" ? 0xb48aff : 0x5ff0ff;
        B.body.visible = false;
        hd.line(sx, HOVER + 0.3, sz, sx + Math.sin(b.a) * b.len, HOVER + 0.3, sz + Math.cos(b.a) * b.len, w * 1.15, c, 1, true, 0.6);
        hd.batch.add(2, S.flash, sx, HOVER + 0.3, sz, w * 1.8, w * 1.8, c, 1, 0.25, Math.random());
        hd.batch.add(0, S.glow, sx + (Math.sin(b.a) * b.len) / 2, 0.05, sz + (Math.cos(b.a) * b.len) / 2, w * 2.2, b.len * 0.6, c, 0.45, 1, 0, 2, b.a + Math.PI);
      }
      if (b.kind === "sweep")
        for (let k = 0; k < 2; k++) {
          const d = Math.random() * b.len;
          this.sparks.spawn(sx + Math.sin(b.a) * d, HOVER + 0.4, sz + Math.cos(b.a) * d, { vx: (Math.random() - 0.5) * 3, vy: 1, vz: (Math.random() - 0.5) * 3, life: 0.3, size: 0.18, grow: -0.4, color: Math.random() < 0.5 ? 0xfff3b0 : 0xb48aff });
        }
    });

    // tia hồi máu của Sửa Chữa, dây năng lượng từ trụ khiên
    let n = 0;
    const link = (ax: number, az: number, bx: number, bz: number, color: number, w: number): void => {
      if (hd) return hd.line(ax, HOVER + 0.3, az, bx, HOVER + 0.3, bz, w * 1.6, color, 0.5 + 0.2 * Math.sin(t * 12 + ax), true, 0.8);
      this.pool(this.links, n + 1, () => {
        const m = flatMesh(this.strip, color);
        this.overlay.add(m);
        return m;
      });
      const m = this.links[n++]!;
      const dx = bx - ax, dz = bz - az;
      m.visible = true;
      m.position.set(ax, 0.08, az);
      m.rotation.y = Math.atan2(dx, dz);
      m.scale.set(w * (0.8 + 0.3 * Math.sin(t * 18 + n)), 1, Math.hypot(dx, dz));
      m.material.color.setHex(color);
      m.material.opacity = 0.45 + 0.2 * Math.sin(t * 12 + n);
    };
    for (const s of state.ships) {
      if (s.sinking > 0 || !s.alive) continue;
      if (s.cls.ai === "mender" && s.ai.link >= 0) {
        const o = state.ships.find((q) => q.id === s.ai.link);
        if (o) {
          link(s.x, s.z, o.x, o.z, 0x7aff8a, 0.22);
          if (Math.random() < dt * 18) this.sparks.spawn(o.x + (Math.random() - 0.5) * 1.6, HOVER + 0.6, o.z + (Math.random() - 0.5) * 1.6, { vy: 1.4, life: 0.5, size: 0.2, grow: -0.2, color: 0x7aff8a });
        }
      }
    }
    // Tinh Ưng: tia kéo tới các món hàng trôi gần
    const p = state.player;
    if (state.hook > 0 && p.sinking === 0) {
      let k = 0;
      for (const L of state.loot) if (k < 5 && Math.hypot(L.x - p.x, L.z - p.z) < BALANCE.skills.hook.radius) link(p.x, p.z, L.x, L.z, 0x7affc8, 0.16), k++;
    }
    for (let i = n; i < this.links.length; i++) this.links[i]!.visible = false;

    // vòm khiên: Tàu Khiên và pháo đài còn trụ
    let d = 0;
    const dome = (x: number, z: number, r: number, k: number): void => {
      if (hd) {
        hd.groundRing(x, z, r, 0x6ab8ff, 0.5 * k + 0.1 * Math.sin(t * 5 + x));
        hd.batch.add(2, S.shield, x, HOVER * 0.5, z, r, r, 0x4a90ff, 0.2 + 0.12 * k, 0.12 + 0.1 * Math.sin(t * 1.3 + x), 0, 0, 0, 0.2);
        return;
      }
      this.pool(this.domes, d + 1, () => {
        const ring = flatMesh(this.ringGeo, 0x6ab8ff), fill = flatMesh(this.discGeo, 0x4a90ff);
        this.overlay.add(ring, fill);
        return { ring, fill };
      });
      const D = this.domes[d++]!;
      for (const m of [D.ring, D.fill]) {
        m.visible = true;
        m.position.set(x, 0.06, z);
        m.scale.setScalar(r);
      }
      D.ring.material.opacity = 0.5 * k + 0.15 * Math.sin(t * 5 + d);
      D.fill.material.opacity = 0.05 * k;
    };
    const W = FOE_AI.warden;
    if (p.sinking === 0 && state.bulwark > 0) dome(p.x, p.z, p.cls.radius * 2.1, 1.9);
    if (p.sinking === 0 && state.anchor > 0) dome(p.x, p.z, p.cls.radius * 1.8, 1.4);
    for (const s of state.ships) {
      if (s.sinking > 0 || !s.alive) continue;
      if (s.cls.ai === "warden") dome(s.x, s.z, W.radius, 1);
      else if (s.cls.boss === "storm" && state.ships.some((b) => b.attach?.to === s.id && b.sinking === 0)) dome(s.x, s.z, s.cls.radius + 0.7, 1.2);
    }
    for (let i = d; i < this.domes.length; i++) this.domes[i]!.ring.visible = this.domes[i]!.fill.visible = false;

    // hào quang tàu tinh nhuệ
    let a = 0;
    for (const s of state.ships) {
      if ((!s.affix && s.truce <= 0) || s.sinking > 0 || s.ghost || s.hidden) continue;
      if (hd) {
        const c = s.truce > 0 ? 0xffd84a : (AURA[s.affix] ?? 0xffd84a), r = s.cls.radius * (1.75 + 0.1 * Math.sin(t * 6 + s.id));
        hd.groundRing(s.x, s.z, r, c, 0.75);
        hd.cloud(s.x, s.z, r * 1.25, c, 0.7, (s.id % 13) / 13);
        continue;
      }
      this.pool(this.auras, a + 1, () => {
        const m = flatMesh(this.auraGeo, 0xffd84a);
        this.overlay.add(m);
        return m;
      });
      const m = this.auras[a++]!;
      m.visible = true;
      m.position.set(s.x, 0.06, s.z);
      m.scale.setScalar(s.cls.radius * (1.75 + 0.12 * Math.sin(t * 6 + s.id)));
      m.material.color.setHex(s.truce > 0 ? 0xffd84a : (AURA[s.affix] ?? 0xffd84a));
      m.material.opacity = 0.7;
    }
    for (let i = a; i < this.auras.length; i++) this.auras[i]!.visible = false;
  }

  /** Bắn Tỉa bắn: vệt sáng dọc tia, rung nhẹ khi trúng. */
  rail(x: number, z: number, a: number, len: number, hit: boolean): void {
    if (this.sparks.hd) {
      const hd = this.sparks.hd, c = 0xff8a4a;
      for (let i = 0; i < 14; i++) hd.scatter(x + Math.sin(a) * (i / 14) * len, HOVER + 0.3, z + Math.cos(a) * (i / 14) * len, 1, 2, [c, 0xffe0c8]);
      if (hit) this.host.addShake(0.3);
      return;
    }
    for (let i = 0; i < 26; i++) {
      const d = (i / 26) * len + Math.random();
      this.sparks.spawn(x + Math.sin(a) * d, HOVER + 0.3, z + Math.cos(a) * d, { vx: (Math.random() - 0.5) * 1.5, vy: 0.6, vz: (Math.random() - 0.5) * 1.5, life: 0.35, size: 0.2, grow: -0.4, color: i % 2 ? 0xff7a4a : 0xffe0c8 });
    }
    if (hit) this.host.addShake(0.3);
  }

  /** Sét đánh từ trên xuống. */
  bolt(x: number, z: number, r: number): void {
    if (this.sparks.hd) {
      this.sparks.hd.lightning(x + 1.5, 13, z - 3, x, 0.3, z, 0xffe45a, 0.34, 0.34);
      this.host.pulse(x, z, r * 1.2, 0xffe45a, 0.45);
      this.host.addShake(0.14);
      return;
    }
    let ox = 0, oz = 0;
    for (let i = 0; i < 22; i++) {
      ox = i < 2 ? 0 : Math.max(-1.2, Math.min(1.2, ox + (Math.random() - 0.5) * 0.7));
      oz = i < 2 ? 0 : Math.max(-1.2, Math.min(1.2, oz + (Math.random() - 0.5) * 0.7));
      this.sparks.spawn(x + ox, i * 0.55, z + oz, { vx: 0, vy: 0, vz: 0, life: 0.2 + Math.random() * 0.14, size: i % 3 ? 0.26 : 0.4, grow: -0.6, color: i % 3 ? 0xffe45a : 0xffffff });
    }
    this.host.pulse(x, z, r * 1.2, 0xffe45a, 0.4);
    this.host.addShake(0.14);
  }

  /** Hoá bóng / hiện hình: làn khói lục xoắn. */
  ghost(x: number, z: number, big: boolean): void {
    const n = big ? 26 : 9;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, r = Math.random() * (big ? 2.4 : 1), v = big ? 2.4 : 1.4;
      this.sparks.spawn(x + Math.cos(a) * r, HOVER + Math.random() * 0.8, z + Math.sin(a) * r, { vx: -Math.sin(a) * v, vy: 0.8, vz: Math.cos(a) * v, life: 0.7, size: 0.26, grow: -0.2, color: Math.random() < 0.6 ? 0x5fffb0 : 0x2f8a6a });
    }
    if (big) this.host.pulse(x, z, 3.4, 0x5fffb0, 0.6);
  }
}

/** Màu hào quang theo tính chất tinh nhuệ (data/affixes.ts). */
const AURA: Record<string, number> = { swift: 0x5ff0ff, armored: 0xb8c4d8, fierce: 0xff5a4a, volatile: 0xffa040, regen: 0x7aff8a, shielded: 0x6ab8ff };
