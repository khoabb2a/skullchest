import * as THREE from "three";
import { ringGaps } from "../core/guard";
import type { GameState, Ship } from "../core/state";
import { KING, TWINS } from "../data/foes";
import { Builder } from "./builder";
import type { FoeFxHost } from "./foefx";
import { S } from "./hd/sprites";
import { litMaterial } from "./materials";
import type { Sparks } from "./sparks";

// Hiệu ứng của địch chương 5–6: dây sét nối hai tàu, xích và càng của Tàu Móc Kéo, vòng báo mìn theo phe, pháo lôi, Song Sinh gục và sống
// lại, vành khiên có khe hở của Vua Bão và lúc nó hút. Đọc từ trạng thái lõi; chỉ phần trang trí là ngẫu nhiên.

const HOVER = 0.5, TAU = Math.PI * 2, LINK = 0.24, MAX_LINKS = 190;
const VOLT = 0xffd23a, VOLT_HOT = 0xfff3b0, GAP = 0x5ff0ff;
const fract = (x: number): number => x - Math.floor(x);
const h1 = (x: number): number => fract(Math.sin(x * 91.17) * 43758.5453);

type Pos = (id: number) => THREE.Object3D | null;
type Flat = THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;

/** Tường khiên lục giác quanh Vua Bão, hở ở các khe; viền khe sáng nhất, chỗ vừa bị bắn loé lên. */
function wallMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    uniforms: { uT: { value: 0 }, uGap: { value: 0 }, uN: { value: 1 }, uHalf: { value: 0.6 }, uK: { value: 0 }, uHit: { value: new THREE.Vector2(0, 0) } },
    vertexShader: "varying vec2 vU; void main() { vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: /* glsl */ `
      varying vec2 vU; uniform float uT, uGap, uN, uHalf, uK; uniform vec2 uHit;
      void main() {
        float a = vU.x * 6.2831853, per = 6.2831853 / uN, d = abs(mod(a - uGap + per * 0.5, per) - per * 0.5);
        float m = smoothstep(uHalf - 0.01, uHalf + 0.03, d);
        if (m < 0.01) discard;
        vec2 u = vec2(a * 7.4803, vU.y * 2.4), s = vec2(1.0, 1.7320508), ga = mod(u, s) - s * 0.5, gb = mod(u - s * 0.5, s) - s * 0.5, g = dot(ga, ga) < dot(gb, gb) ? ga : gb;
        vec2 ag = abs(g);
        float ln = smoothstep(0.09, 0.0, 0.5 - max(ag.x, dot(ag, s * 0.5)));
        float lo = (vU.y - 0.03) / 0.045, hi = (vU.y - 0.97) / 0.045, rim = exp(-lo * lo) + exp(-hi * hi);
        float e = (d - uHalf - 0.03) / 0.03, edge = exp(-e * e), run = 0.5 + 0.5 * sin(a * 9.0 - uT * 5.0);
        float dh = abs(mod(a - uHit.x + 3.1415927, 6.2831853) - 3.1415927), hit = uHit.y * exp(-dh * dh * 10.0);
        vec3 c = vec3(1.0, 0.66, 0.16) * (0.13 + 0.1 * vU.y + ln * (0.34 + 0.3 * run + 2.2 * hit) + rim * (1.3 + 0.8 * run) + hit * 0.5) + vec3(1.0, 0.92, 0.7) * edge * 3.2;
        gl_FragColor = vec4(c * m * uK, 1.0);
      }`,
  });
}

function flat(geo: THREE.BufferGeometry, color: number): Flat {
  const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0, depthTest: false, depthWrite: false, side: THREE.DoubleSide }));
  m.renderOrder = 2;
  m.visible = false;
  return m;
}

export class StormFx {
  private readonly links: THREE.InstancedMesh;
  private readonly claw: THREE.InstancedMesh;
  private readonly wall: THREE.Mesh<THREE.CylinderGeometry, THREE.ShaderMaterial>;
  private readonly strips: Flat[] = [];
  private readonly rings: Flat[] = [];
  private readonly stripGeo: THREE.BufferGeometry;
  private readonly ringGeo = new THREE.RingGeometry(0.9, 1, 36).rotateX(-Math.PI / 2);
  private readonly m = new THREE.Matrix4();
  private readonly p = new THREE.Vector3();
  private readonly q = new THREE.Quaternion();
  private readonly e = new THREE.Euler(0, 0, 0, "YXZ");
  private readonly sv = new THREE.Vector3(1, 1, 1);
  private flights: { x: number; z: number; a: number; len: number; t: number; hit: boolean }[] = [];
  /** Đang vẽ: số mắt xích, số càng, số dải và vòng của bản nhẹ. */
  private nl = 0;
  private nc = 0;
  private ns = 0;
  private nr = 0;
  private wallK = 0;
  private hitK = 0;
  private hitA = 0;
  private kingAt: [number, number] = [0, 0];

  constructor(world: THREE.Object3D, private readonly overlay: THREE.Object3D, private readonly sparks: Sparks, private readonly host: FoeFxHost) {
    const lk = new Builder();
    lk.add(new THREE.TorusGeometry(0.1, 0.034, 5, 10), 0xc4cad6, { rx: Math.PI / 2, sy: 1.55 });
    this.links = new THREE.InstancedMesh(lk.build()!, litMaterial(), MAX_LINKS);
    const cl = new Builder();
    cl.cyl(0.13, 0.17, 0.26, 8, 0x4a4e5c, { z: -0.02, rx: Math.PI / 2 });
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * TAU, c = Math.cos(a), s = Math.sin(a);
      cl.beam([c * 0.1, s * 0.1, 0.2], [c * 0.36, s * 0.36, 0.42], 0.055, 0xd8b04a, 5);
      cl.beam([c * 0.36, s * 0.36, 0.42], [c * 0.16, s * 0.16, 0.78], 0.045, 0xc4cad6, 5);
    }
    this.claw = new THREE.InstancedMesh(cl.build()!, litMaterial(), 4);
    for (const x of [this.links, this.claw]) {
      x.count = 0;
      x.visible = false;
      x.frustumCulled = false;
      x.castShadow = true;
      world.add(x);
    }
    this.wall = new THREE.Mesh(new THREE.CylinderGeometry(KING.ring.radius, KING.ring.radius, 1.35, 96, 1, true), wallMaterial());
    this.wall.position.y = 0.72;
    this.wall.visible = false;
    this.wall.frustumCulled = false;
    this.wall.renderOrder = 5;
    (sparks.hd ? world : overlay).add(this.wall);
    const g = new THREE.PlaneGeometry(1, 1);
    g.rotateX(-Math.PI / 2);
    g.translate(0, 0, 0.5);
    this.stripGeo = g;
  }

  /** Bản nhẹ: dải phẳng từ a tới b. */
  private strip(ax: number, az: number, bx: number, bz: number, w: number, color: number, op: number): void {
    if (this.ns >= this.strips.length) {
      const m = flat(this.stripGeo, color);
      this.overlay.add(m);
      this.strips.push(m);
    }
    const m = this.strips[this.ns++]!;
    m.visible = true;
    m.position.set(ax, 0.08, az);
    m.rotation.y = Math.atan2(bx - ax, bz - az);
    m.scale.set(w, 1, Math.hypot(bx - ax, bz - az));
    m.material.color.setHex(color);
    m.material.opacity = op;
  }

  /** Vòng trên mặt phẳng (cả hai bản). */
  private ring(x: number, z: number, r: number, color: number, op: number): void {
    const hd = this.sparks.hd;
    if (hd) return hd.groundRing(x, z, r, color, op);
    if (this.nr >= this.rings.length) {
      const m = flat(this.ringGeo, color);
      this.overlay.add(m);
      this.rings.push(m);
    }
    const m = this.rings[this.nr++]!;
    m.visible = true;
    m.position.set(x, 0.07, z);
    m.scale.setScalar(r);
    m.material.color.setHex(color);
    m.material.opacity = op;
  }

  /** Dây sét gấp khúc giữa hai điểm, đổi dáng mấy chục lần mỗi giây. */
  private volt(ax: number, az: number, bx: number, bz: number, live: boolean, t: number, seed: number): void {
    const hd = this.sparks.hd, dx = bx - ax, dz = bz - az, L = Math.hypot(dx, dz) || 1, y = HOVER + 0.45, a = Math.atan2(dx, dz);
    if (!live) {
      const k = 0.35 + 0.3 * Math.sin(t * 34);
      if (hd) {
        hd.line(ax, y, az, bx, y, bz, 0.13, 0xffb03a, k);
        hd.batch.add(0, S.glow, (ax + bx) / 2, 0.05, (az + bz) / 2, 0.55, L * 0.54, 0xff7a2a, 0.35, 1, 0, 2, a + Math.PI);
      } else this.strip(ax, az, bx, bz, 0.1, 0xffb03a, k);
      return;
    }
    if (!hd) {
      this.strip(ax, az, bx, bz, 0.34 + 0.12 * Math.sin(t * 50), 0xffb03a, 0.55);
      this.strip(ax, az, bx, bz, 0.14, 0xfff6c8, 0.95);
      return;
    }
    const n = Math.max(4, Math.round(L / 0.72)), tick = Math.floor(t * 24), nx = dz / L, nz = -dx / L;
    for (let s = 0; s < 2; s++) {
      let px = ax, py = y, pz = az;
      for (let i = 1; i <= n; i++) {
        const k = i / n, amp = i === n ? 0 : 0.2 + 0.42 * Math.sin(k * Math.PI), r = seed * 3.1 + s * 57 + i * 7.3 + tick * 13.7;
        const o = (h1(r) - 0.5) * 2 * amp, x = ax + dx * k + nx * o, z = az + dz * k + nz * o, yy = y + (h1(r + 5) - 0.5) * amp * 0.9;
        hd.line(px, py, pz, x, yy, z, s ? 0.17 : 0.3, s ? 0xfff6d8 : VOLT, s ? 0.75 : 1);
        px = x;
        py = yy;
        pz = z;
      }
    }
    hd.line(ax, y, az, bx, y, bz, 0.42, 0xffa030, 0.4, true, seed);
    hd.batch.add(0, S.glow, (ax + bx) / 2, 0.05, (az + bz) / 2, 1.3, L * 0.56, 0xffa030, 0.6, 1, 0, 2, a + Math.PI);
    for (const [x, z] of [[ax, az], [bx, bz]] as const) hd.batch.add(2, S.flash, x, y, z, 0.9, 0.9, VOLT, 0.8, 0.3, h1(tick + x));
    if (Math.random() < 0.5) {
      const k = Math.random();
      hd.scatter(ax + dx * k, y, az + dz * k, 1, 3, [VOLT_HOT, VOLT]);
    }
  }

  /** Dây xích từ a tới b: mắt xích xoay so le, hơi võng, đầu là càng kẹp. */
  private cable(ax: number, az: number, bx: number, bz: number, slack: number, seed: number, t: number): void {
    const dx = bx - ax, dz = bz - az, L = Math.hypot(dx, dz) || 1, n = Math.max(2, Math.round(L / LINK)), a = Math.atan2(dx, dz), shake = Math.sin(t * 30 + seed) * 0.05;
    for (let i = 0; i < n && this.nl < MAX_LINKS; i++) {
      const k = (i + 0.5) / n, sag = Math.sin(k * Math.PI);
      this.p.set(ax + dx * k + Math.cos(a) * sag * shake, HOVER + 0.4 - sag * slack, az + dz * k - Math.sin(a) * sag * shake);
      this.e.set(0, a, i % 2 ? Math.PI / 2 : 0);
      this.links.setMatrixAt(this.nl++, this.m.compose(this.p, this.q.setFromEuler(this.e), this.sv));
    }
    if (this.nc < 4) {
      this.p.set(bx - (dx / L) * 0.35, HOVER + 0.4, bz - (dz / L) * 0.35);
      this.e.set(0, a, t * 2);
      this.claw.setMatrixAt(this.nc++, this.m.compose(this.p, this.q.setFromEuler(this.e), this.sv));
    }
  }

  update(state: GameState, posOf: Pos, t: number, dt: number): void {
    const hd = this.sparks.hd;
    this.nl = this.nc = this.ns = this.nr = 0;
    const at = (s: Ship): [number, number] => {
      const o = posOf(s.id);
      return o ? [o.position.x, o.position.z] : [s.x, s.z];
    };
    const ship = (id: number): Ship | undefined => state.ships.find((o) => o.id === id && o.alive && o.sinking === 0);

    for (const A of state.arcs) {
      const a = ship(A.a), b = ship(A.b);
      if (!a || !b) continue;
      const [ax, az] = at(a), [bx, bz] = at(b);
      this.volt(ax, az, bx, bz, A.warn <= 0, t, A.id % 31);
    }

    // xích: đang giữ, và đang phóng ra hoặc thu về
    for (const T of state.tethers) {
      const a = ship(T.from), b = ship(T.to);
      if (!a || !b) continue;
      const [ax, az] = at(a), [bx, bz] = at(b), r = a.cls.radius * 1.9;
      this.cable(ax + Math.sin(a.a) * r * 0.5, az + Math.cos(a.a) * r * 0.5, bx, bz, 0.1, T.id, t);
      this.ring(bx, bz, b.cls.radius * (1.6 + 0.15 * Math.sin(t * 14)), 0xffa040, 0.7);
      if (Math.random() < dt * 22) this.sparks.spawn(bx, HOVER + 0.5, bz, { vx: (Math.random() - 0.5) * 5, vy: 1.5, vz: (Math.random() - 0.5) * 5, life: 0.3, size: 0.15, grow: -0.3, color: 0xffd8a0 });
    }
    this.flights = this.flights.filter((F) => {
      F.t += dt;
      const out = Math.min(1, F.t / 0.12), k = F.hit ? out : out * Math.max(0, 1 - Math.max(0, F.t - 0.14) / 0.3);
      if (k <= 0 || F.t > (F.hit ? 0.13 : 0.45)) return false;
      const x0 = F.x + Math.sin(F.a) * 1.2, z0 = F.z + Math.cos(F.a) * 1.2, d = Math.max(0.3, (F.len - 1.2) * k);
      this.cable(x0, z0, x0 + Math.sin(F.a) * d, z0 + Math.cos(F.a) * d, 0, 1, t);
      return true;
    });
    for (const [mesh, n] of [[this.links, this.nl], [this.claw, this.nc]] as const) {
      mesh.count = n;
      mesh.visible = n > 0;
      if (n) mesh.instanceMatrix.needsUpdate = true;
    }

    // mìn: vòng theo phe, nhấp nháy khi đã kích hoạt
    for (const M of state.mines) {
      if (M.burn) continue;
      const foe = M.faction !== "player", on = M.age > 0.6, r = M.trigger + 0.45;
      if (hd) {
        hd.groundRing(M.x, M.z, r, foe ? 0xff4a3a : GAP, on ? 0.45 + 0.25 * Math.sin(t * 7 + M.id) : 0.18);
        if (on && fract(t * 1.4 + M.id * 0.37) < 0.22) hd.batch.add(2, S.flash, M.x, 0.75, M.z, 0.55, 0.55, foe ? 0xff4a3a : GAP, 1, 0.2, (M.id % 7) / 7);
      } else this.ring(M.x, M.z, r, foe ? 0xff4a3a : GAP, on ? 0.55 + 0.25 * Math.sin(t * 7 + M.id) : 0.25);
    }

    this.boss(state, at, t, dt);
    for (let i = this.ns; i < this.strips.length; i++) this.strips[i]!.visible = false;
    for (let i = this.nr; i < this.rings.length; i++) this.rings[i]!.visible = false;
  }

  private boss(state: GameState, at: (s: Ship) => [number, number], t: number, dt: number): void {
    const hd = this.sparks.hd, B = state.boss, s = B ? state.ships.find((o) => o.id === B.id && o.sinking === 0) : undefined;
    const king = !!B && !!s && B.kind === "king";
    // vành khiên: hiện dần, vỡ thì tắt nhanh
    this.wallK += ((king && B.phase < 2 ? 1 : 0) - this.wallK) * Math.min(1, dt * (king && B.phase < 2 ? 3 : 9));
    this.hitK = Math.max(0, this.hitK - dt * 4);
    this.wall.visible = this.wallK > 0.02;
    if (this.wall.visible) {
      if (king) this.kingAt = at(s);
      const u = this.wall.material.uniforms, G = king && B.phase < 2 ? ringGaps(state) : null, [x, z] = this.kingAt;
      this.wall.position.set(x, 0.72, z);
      u.uT!.value = t;
      u.uK!.value = this.wallK * (hd ? 1 : 0.9);
      (u.uHit!.value as THREE.Vector2).set(this.hitA, this.hitK);
      if (G) {
        u.uGap!.value = G.at[0]!;
        u.uN!.value = G.at.length;
        u.uHalf!.value = G.half;
        // chỉ lối: quạt sáng xanh lơ ở khe hở, ngay trên mặt phẳng
        const R = KING.ring.radius;
        for (const g of G.at) {
          const gx = x + Math.sin(g) * (R + 1.3), gz = z + Math.cos(g) * (R + 1.3), k = 0.6 + 0.25 * Math.sin(t * 6);
          if (hd) hd.batch.add(0, S.glow, gx, 0.05, gz, R * G.half * 0.95, 2.1, GAP, 1.1 * k, 1, 0, 2, g);
          for (const e of [-G.half, G.half]) {
            const a = g + e, x0 = x + Math.sin(a) * R, z0 = z + Math.cos(a) * R, x1 = x + Math.sin(a) * (R + 2.4), z1 = z + Math.cos(a) * (R + 2.4);
            if (hd) hd.line(x0, 0.12, z0, x1, 0.12, z1, 0.15, GAP, 1.2 * k);
            else this.strip(x0, z0, x1, z1, 0.09, GAP, 0.7 * k);
          }
        }
      }
    }
    if (king && B.mode === "pull") {
      const [x, z] = at(s), P = KING.pull;
      if (hd) hd.batch.add(0, S.glow, x, 0.05, z, 6.5, 6.5, 0x7a4aff, 0.5 + 0.2 * Math.sin(t * 9), 1, 0, 2);
      for (let i = 0; i < 4; i++) {
        const f = fract(t * 0.85 + i / 4);
        this.ring(x, z, P.range * (1 - f) + 2.2 * f, 0xb48aff, 0.55 * Math.sin(f * Math.PI));
      }
      for (let i = 0; i < 3; i++) {
        const a = Math.random() * TAU, r = 5 + Math.random() * 9, v = 9;
        this.sparks.spawn(x + Math.sin(a) * r, HOVER + Math.random() * 0.8, z + Math.cos(a) * r, { vx: -Math.sin(a) * v + Math.cos(a) * 2.5, vy: 0, vz: -Math.cos(a) * v - Math.sin(a) * 2.5, life: r / v, size: 0.16, grow: -0.05, color: Math.random() < 0.6 ? 0xb48aff : VOLT_HOT });
      }
    }
    // Song Sinh: chiếc đang gục bốc khói, vòng vàng thu lại theo giây còn lại
    if (B?.kind === "twins" && B.down >= 0) {
      const d = state.ships.find((o) => o.id === B.down);
      if (d) {
        const [x, z] = at(d), k = Math.max(0, B.rebuild / TWINS.down), soon = B.rebuild < 3.5;
        this.ring(x, z, 1.7 + 2.6 * k, soon ? 0xff5a3a : VOLT, soon ? 0.55 + 0.4 * Math.sin(t * 16) : 0.6);
        this.ring(x, z, 1.7, 0xffffff, 0.28);
        if (Math.random() < dt * 16) this.sparks.spawn(x + (Math.random() - 0.5) * 2, HOVER + 0.6, z + (Math.random() - 0.5) * 3, { vx: (Math.random() - 0.5) * 2, vy: 1.6, vz: (Math.random() - 0.5) * 2, life: 0.4, size: 0.16, grow: -0.3, color: Math.random() < 0.5 ? VOLT : 0xffffff });
        if (hd && Math.random() < dt * 5) hd.puff(x + (Math.random() - 0.5) * 1.6, HOVER + 0.6, z + (Math.random() - 0.5) * 2, 0.7, 1.4, 0x4a4458, 0.2, 0.9, -0.1);
      }
    }
  }

  // ---------------- sự kiện ----------------

  hook(x: number, z: number, a: number, len: number, hit: boolean): void {
    this.flights.push({ x, z, a, len, t: 0, hit });
    if (hit) {
      const ex = x + Math.sin(a) * len, ez = z + Math.cos(a) * len;
      if (this.sparks.hd) this.sparks.hd.hit(ex, 0.9, ez, true, false);
      this.host.addShake(0.3);
    }
  }

  unhook(x: number, z: number): void {
    const hd = this.sparks.hd;
    if (hd) hd.scatter(x, HOVER + 0.4, z, 12, 5, [0xffe0a0, 0xc4cad6]);
    this.host.pulse(x, z, 2, 0xffd8a0, 0.35);
  }

  /** Pháo Hạm Lôi khai hỏa: luồng sét phóng vọt lên trời. */
  siege(x: number, z: number, a: number): void {
    const hd = this.sparks.hd, mx = x + Math.sin(a) * 1.6, mz = z + Math.cos(a) * 1.6;
    if (hd) {
      hd.lightning(x + Math.sin(a) * 5, 13, z + Math.cos(a) * 5, mx, 1.9, mz, 0xffe45a, 0.3, 0.3);
      hd.scatter(mx, 2, mz, 10, 4, [VOLT_HOT, VOLT]);
    } else for (let i = 0; i < 14; i++) this.sparks.spawn(mx + Math.sin(a) * i * 0.3, 1.6 + i * 0.6, mz + Math.cos(a) * i * 0.3, { vy: 2, life: 0.25, size: 0.26, grow: -0.5, color: i % 2 ? VOLT : 0xffffff });
    this.host.pulse(x, z, 2.6, 0xffe45a, 0.4);
  }

  /** Mìn đổi phe: chớp xanh lơ. */
  flip(x: number, z: number): void {
    this.host.pulse(x, z, 1.9, GAP, 0.55);
    if (this.sparks.hd) this.sparks.hd.scatter(x, 0.7, z, 6, 3, [0xe8ffff, GAP]);
  }

  /** Đạn bị vành khiên chặn: loé ở đúng chỗ trúng. */
  block(x: number, z: number): void {
    this.hitA = Math.atan2(x - this.kingAt[0], z - this.kingAt[1]);
    this.hitK = 1;
    if (this.sparks.hd) this.sparks.hd.scatter(x, HOVER + 0.5, z, 4, 3.4, [VOLT_HOT, VOLT]);
    else for (let i = 0; i < 4; i++) this.sparks.spawn(x, HOVER + 0.5, z, { vx: (Math.random() - 0.5) * 6, vy: 1, vz: (Math.random() - 0.5) * 6, life: 0.2, size: 0.15, grow: -0.4, color: VOLT });
  }

  twin(x: number, z: number, up: boolean): void {
    const hd = this.sparks.hd;
    this.host.pulse(x, z, up ? 5 : 3.4, up ? VOLT : 0xff7a3a, 0.7);
    this.host.addShake(up ? 0.35 : 0.5);
    if (hd && up) {
      for (let i = 0; i < 3; i++) hd.lightning(x + (Math.random() - 0.5) * 7, 13, z - 3 + (Math.random() - 0.5) * 5, x + (Math.random() - 0.5) * 2, 0.8, z + (Math.random() - 0.5) * 2, 0xffe45a, 0.4, 0.34);
      hd.wave(x, z, 5, 0.5, 0.6);
    } else if (hd) hd.boom(x, HOVER + 0.4, z, 1.5);
  }

  king(x: number, z: number, what: "gaps" | "break" | "pull"): void {
    const hd = this.sparks.hd, R = KING.ring.radius;
    if (what === "pull") {
      this.host.pulse(x, z, KING.pull.radius, 0xb48aff, 0.8);
      return;
    }
    this.host.addShake(what === "break" ? 0.8 : 0.45);
    this.host.pulse(x, z, R * 2, VOLT, 0.8);
    const n = what === "break" ? 26 : 10;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU, px = x + Math.sin(a) * R, pz = z + Math.cos(a) * R;
      if (hd) hd.scatter(px, HOVER + 0.5, pz, what === "break" ? 5 : 2, 6, [VOLT_HOT, VOLT, 0xffffff]);
      else this.sparks.spawn(px, HOVER + 0.5, pz, { vx: Math.sin(a) * 5, vy: 2, vz: Math.cos(a) * 5, life: 0.6, size: 0.24, grow: -0.3, color: VOLT });
    }
    if (hd && what === "break") hd.wave(x, z, 9, 0.7, 0.9);
  }

  /** Vua Bão nổ lớn sau khi hút. */
  nova(x: number, z: number, r: number): void {
    const hd = this.sparks.hd;
    this.host.addShake(0.8);
    if (!hd) return;
    hd.boom(x, HOVER + 0.5, z, 2.6, true);
    hd.wave(x, z, r * 1.6, 0.6, 1);
    hd.ring(x, z, r, 0xb48aff, 0.7, 1.4);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU + Math.random();
      hd.lightning(x, 1.4, z, x + Math.sin(a) * r, 0.4, z + Math.cos(a) * r, 0xd8c0ff, 0.4, 0.26);
    }
  }
}
