import * as THREE from "three";
import { Builder } from "./builder";
import { PAL } from "./palette";
import { HD } from "./gfx";
import { emblem, engineHd, slabHd, socketHd } from "./hd/hullhd";

// Bộ dựng hình chung cho mọi phi thuyền: tấm đa giác vát cạnh, vạch, vây, huy hiệu ô màu, ống động cơ, ổ lắp vũ khí.

export type Kind = "pirate" | "merchant" | "navy" | "admiral" | "trader" | "junk";
/** Điểm trên mặt bằng (x, z), nhìn từ trên. */
export type P2 = [number, number];

/** Bộ màu một dòng tàu: mặt trên, sườn, phần tối dưới bụng, đèn phe, kính buồng lái, viền, màu nhấn. */
export interface Scheme {
  top: number;
  hull: number;
  dark: number;
  glow: number;
  glass: number;
  trim: number;
  accent: number;
}

export interface Eng {
  x: number;
  y: number;
  /** Mặt miệng phun (lửa phun ra phía sau điểm này). */
  z: number;
  r: number;
}

export interface Spec {
  kind: Kind;
  len: number;
  scheme: Scheme;
  engines: Eng[];
  cargoZ: number;
  cargoY: number;
  scale?: number;
  /** Màu lửa động cơ riêng (mặc định theo phe). */
  flame?: number;
  /** Độ cao mặt lắp vũ khí theo vị trí ổ (side = hai mạn). */
  mount: { bow?: number; deck?: number; stern?: number; side?: number };
  build: (b: Builder, C: Scheme, tier: number) => void;
}

// ---------------- hình học ----------------

export function area2(poly: P2[]): number {
  let s = 0;
  for (let i = 0; i < poly.length; i++) {
    const [x0, z0] = poly[i]!, [x1, z1] = poly[(i + 1) % poly.length]!;
    s += x0 * z1 - x1 * z0;
  }
  return s;
}

/** Co đa giác vào trong một khoảng d (góc nối kiểu miter, chặn mũi nhọn để không vọt ra ngoài). */
export function inset(poly: P2[], d: number): P2[] {
  if (!d) return poly;
  const sg = area2(poly) > 0 ? 1 : -1;
  const n = poly.length;
  return poly.map((p, i) => {
    const a = poly[(i + n - 1) % n]!, c = poly[(i + 1) % n]!;
    const e1x = p[0] - a[0], e1z = p[1] - a[1], l1 = Math.hypot(e1x, e1z) || 1;
    const e2x = c[0] - p[0], e2z = c[1] - p[1], l2 = Math.hypot(e2x, e2z) || 1;
    const n1x = (-e1z / l1) * sg, n1z = (e1x / l1) * sg;
    const n2x = (-e2z / l2) * sg, n2z = (e2x / l2) * sg;
    let mx = n1x + n2x, mz = n1z + n2z;
    const ml = Math.hypot(mx, mz) || 1;
    mx /= ml;
    mz /= ml;
    const cos = Math.max(0.34, mx * n1x + mz * n1z);
    return [p[0] + (mx * d) / cos, p[1] + (mz * d) / cos] as P2;
  });
}

/** Mặt phẳng nằm ngang theo đa giác, quay lên (up) hoặc xuống. */
export function cap(b: Builder, poly: P2[], y: number, col: number, up: boolean, emit = 0): void {
  const tris = THREE.ShapeUtils.triangulateShape(poly.map(([x, z]) => new THREE.Vector2(x, z)), []);
  for (const [i, j, k] of tris) {
    const A = poly[i!]!, B = poly[j!]!, C = poly[k!]!;
    const ny = (B[1] - A[1]) * (C[0] - A[0]) - (B[0] - A[0]) * (C[1] - A[1]);
    const a = [A[0], y, A[1]], bb = [B[0], y, B[1]], c = [C[0], y, C[1]];
    if (up === ny > 0) b.tri(a, bb, c, col, emit);
    else b.tri(a, c, bb, col, emit);
  }
}

/** Mặt bên (tứ giác) quay ra ngoài theo pháp tuyến ngang (ox, oz) của cạnh. */
export function side(b: Builder, a: number[], c: number[], d: number[], e: number[], ox: number, oz: number, col: number, emit: number): void {
  const ux = c[0]! - a[0]!, uy = c[1]! - a[1]!, uz = c[2]! - a[2]!;
  const vx = d[0]! - a[0]!, vy = d[1]! - a[1]!, vz = d[2]! - a[2]!;
  const nx = uy * vz - uz * vy, nz = ux * vy - uy * vx;
  if (nx * ox + nz * oz >= 0) b.quad(a, c, d, e, col, emit);
  else b.quad(a, e, d, c, col, emit);
}

export interface SlabOpt {
  /** Độ vát mép trên / mép dưới. */
  dt?: number;
  db?: number;
  /** Màu sườn trên, sườn dưới (mặc định theo màu mặt trên). */
  side?: number;
  low?: number;
  emit?: number;
}

/**
 * Tấm đa giác vát cạnh: đáy (co db) ở y0, mép đầy ở ym, mặt trên (co dt) ở y1. Mọi mặt phẳng tuyệt đối
 * nên toon ra mảng màu sạch; mặt trên sáng nhất, sườn dưới chìm trong bóng tạo độ dày.
 */
export function slab(b: Builder, poly: P2[], y0: number, ym: number, y1: number, top: number, o: SlabOpt = {}): void {
  if (HD) return slabHd(b, poly, y0, ym, y1, top, o);
  const T = inset(poly, o.dt ?? 0), B = inset(poly, o.db ?? 0);
  const sideC = o.side ?? top, low = o.low ?? sideC, emit = o.emit ?? 0;
  cap(b, T, y1, top, true, emit);
  cap(b, B, y0, low, false, emit);
  const n = poly.length, sg = area2(poly) > 0 ? 1 : -1;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const P = poly[i]!, Q = poly[j]!;
    const ox = (Q[1] - P[1]) * sg, oz = -(Q[0] - P[0]) * sg;
    if (y1 > ym) side(b, [P[0], ym, P[1]], [Q[0], ym, Q[1]], [T[j]![0], y1, T[j]![1]], [T[i]![0], y1, T[i]![1]], ox, oz, sideC, emit);
    if (ym > y0) side(b, [B[i]![0], y0, B[i]![1]], [B[j]![0], y0, B[j]![1]], [Q[0], ym, Q[1]], [P[0], ym, P[1]], ox, oz, low, emit);
  }
}

/** Đối xứng qua trục dọc thân. */
export const mx = (p: P2[]): P2[] => p.map(([x, z]) => [-x, z] as P2);
/** Hình chữ nhật tâm (cx, cz), rộng w (theo x), dài d (theo z). */
export const rect = (cx: number, cz: number, w: number, d: number): P2[] => [
  [cx - w / 2, cz - d / 2],
  [cx + w / 2, cz - d / 2],
  [cx + w / 2, cz + d / 2],
  [cx - w / 2, cz + d / 2],
];

/** Dải phẳng dán sát mặt (sọc, vệt sáng) từ a tới c, bề rộng w, ở độ cao y. */
export function strip(b: Builder, a: P2, c: P2, y: number, w: number, col: number, emit = 0): void {
  const dx = c[0] - a[0], dz = c[1] - a[1], l = Math.hypot(dx, dz) || 1;
  const px = (-dz / l) * (w / 2), pz = (dx / l) * (w / 2);
  if (HD) y += 0.014; // nằm trên các tấm giáp ốp thêm
  cap(b, [[a[0] + px, a[1] + pz], [c[0] + px, c[1] + pz], [c[0] - px, c[1] - pz], [a[0] - px, a[1] - pz]], y, col, true, emit);
}

/** Vây đứng: mặt cắt dọc theo (z, độ cao), dày t theo x. */
export function fin(b: Builder, x: number, y0: number, prof: P2[], t: number, col: number): void {
  b.push({ x, y: y0, rz: Math.PI / 2 });
  slab(b, prof.map(([z, h]) => [h, z] as P2), -t / 2, -t / 2, t / 2, col);
  b.pop();
}

/** Huy hiệu ô màu dán phẳng trên mặt ở độ cao y; hàng đầu của bitmap quay về mũi tàu. */
export function decal(b: Builder, bmp: string[], pal: Record<string, number>, cx: number, y: number, cz: number, cell: number, glow: Record<string, number> = {}): void {
  if (HD && emblem(b, bmp, pal, cx, y, cz, cell, glow)) return;
  const rows = bmp.length, cols = bmp[0]!.length;
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      const ch = bmp[r]![c]!;
      if (ch === ".") continue;
      const x0 = cx + (cols / 2 - c) * cell, z0 = cz + (rows / 2 - r) * cell;
      cap(b, [[x0, z0], [x0 - cell, z0], [x0 - cell, z0 - cell], [x0, z0 - cell]], y, pal[ch] ?? 0xff00ff, true, glow[ch] ?? 0);
    }
}

/** Ống động cơ nằm dọc thân, miệng phun tự phát sáng ở mặt sau (z của Eng). */
export function engine(b: Builder, e: Eng, flame: number, ring: number, boost: boolean): void {
  if (HD) return engineHd(b, e, flame, ring, boost);
  b.cyl(e.r, e.r * 1.12, 0.7, 8, PAL.iron, { x: e.x, y: e.y, z: e.z + 0.04, rx: Math.PI / 2 });
  b.cyl(e.r * 1.2, e.r * 1.2, 0.1, 8, ring, { x: e.x, y: e.y, z: e.z + 0.03, rx: Math.PI / 2 });
  b.cyl(e.r * 0.84, e.r * 0.84, 0.05, 8, flame, { x: e.x, y: e.y, z: e.z - 0.02, rx: Math.PI / 2 }, 2.4);
  if (boost) b.cyl(e.r * 1.3, e.r * 1.3, 0.05, 8, flame, { x: e.x, y: e.y, z: e.z + 0.22, rx: Math.PI / 2 }, 1.8);
}

/** Ổ lắp vũ khí: bệ tròn và vòng sáng màu phe (ổ trống vẫn thấy chỗ cắm). */
export function socket(b: Builder, x: number, y: number, z: number, C: Scheme, r: number): void {
  if (HD) return socketHd(b, x, y, z, C, r);
  b.cyl(r * 1.15, r * 1.25, 0.05, 8, C.dark, { x, y, z });
  b.cyl(r, r, 0.02, 8, C.glow, { x, y: y + 0.04, z }, 1.4);
}
