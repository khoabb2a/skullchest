import * as THREE from "three";
import type { HardpointDef, LootKind, ShipClassDef } from "../data/types";
import { Builder } from "./builder";
import { litMaterial } from "./materials";
import { PAL } from "./palette";
import { SKINS } from "../data/meta";

// Phi thuyền dựng bằng code, nhìn chéo từ trên xuống: thân là các tấm đa giác vát cạnh xếp tầng (thân dưới, sống lưng,
// buồng lái kính phát sáng), cánh, ray súng, ống động cơ, ổ lắp vũ khí đặt đúng vị trí trong dữ liệu, huy hiệu vẽ ô màu
// trên lưng hoặc cánh. Thuyền Mành và Thuyền vàng giữ dáng thuyền buồm: buồm mặt trời phát sáng trên cột.
// Cả phi thuyền là MỘT mesh (một draw call); chồng hàng là mesh thứ hai; đầu súng xoay theo địch vẽ chung bằng
// InstancedMesh ở turrets.ts (vị trí lấy từ mountPoint()).

type Kind = "pirate" | "merchant" | "navy" | "admiral" | "trader" | "junk";
/** Điểm trên mặt bằng (x, z), nhìn từ trên. */
type P2 = [number, number];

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

interface Eng {
  x: number;
  y: number;
  /** Mặt miệng phun (lửa phun ra phía sau điểm này). */
  z: number;
  r: number;
}

interface Spec {
  kind: Kind;
  len: number;
  scheme: Scheme;
  engines: Eng[];
  cargoZ: number;
  cargoY: number;
  scale?: number;
  /** Độ cao mặt lắp vũ khí theo vị trí ổ (side = hai mạn). */
  mount: { bow?: number; deck?: number; stern?: number; side?: number };
  build: (b: Builder, C: Scheme, tier: number) => void;
}

// ---------------- hình học ----------------

function area2(poly: P2[]): number {
  let s = 0;
  for (let i = 0; i < poly.length; i++) {
    const [x0, z0] = poly[i]!, [x1, z1] = poly[(i + 1) % poly.length]!;
    s += x0 * z1 - x1 * z0;
  }
  return s;
}

/** Co đa giác vào trong một khoảng d (góc nối kiểu miter, chặn mũi nhọn để không vọt ra ngoài). */
function inset(poly: P2[], d: number): P2[] {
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
function cap(b: Builder, poly: P2[], y: number, col: number, up: boolean, emit = 0): void {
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
function side(b: Builder, a: number[], c: number[], d: number[], e: number[], ox: number, oz: number, col: number, emit: number): void {
  const ux = c[0]! - a[0]!, uy = c[1]! - a[1]!, uz = c[2]! - a[2]!;
  const vx = d[0]! - a[0]!, vy = d[1]! - a[1]!, vz = d[2]! - a[2]!;
  const nx = uy * vz - uz * vy, nz = ux * vy - uy * vx;
  if (nx * ox + nz * oz >= 0) b.quad(a, c, d, e, col, emit);
  else b.quad(a, e, d, c, col, emit);
}

interface SlabOpt {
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
function slab(b: Builder, poly: P2[], y0: number, ym: number, y1: number, top: number, o: SlabOpt = {}): void {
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
const mx = (p: P2[]): P2[] => p.map(([x, z]) => [-x, z] as P2);
/** Hình chữ nhật tâm (cx, cz), rộng w (theo x), dài d (theo z). */
const rect = (cx: number, cz: number, w: number, d: number): P2[] => [
  [cx - w / 2, cz - d / 2],
  [cx + w / 2, cz - d / 2],
  [cx + w / 2, cz + d / 2],
  [cx - w / 2, cz + d / 2],
];

/** Dải phẳng dán sát mặt (sọc, vệt sáng) từ a tới c, bề rộng w, ở độ cao y. */
function strip(b: Builder, a: P2, c: P2, y: number, w: number, col: number, emit = 0): void {
  const dx = c[0] - a[0], dz = c[1] - a[1], l = Math.hypot(dx, dz) || 1;
  const px = (-dz / l) * (w / 2), pz = (dx / l) * (w / 2);
  cap(b, [[a[0] + px, a[1] + pz], [c[0] + px, c[1] + pz], [c[0] - px, c[1] - pz], [a[0] - px, a[1] - pz]], y, col, true, emit);
}

/** Vây đứng: mặt cắt dọc theo (z, độ cao), dày t theo x. */
function fin(b: Builder, x: number, y0: number, prof: P2[], t: number, col: number): void {
  b.push({ x, y: y0, rz: Math.PI / 2 });
  slab(b, prof.map(([z, h]) => [h, z] as P2), -t / 2, -t / 2, t / 2, col);
  b.pop();
}

/** Huy hiệu ô màu dán phẳng trên mặt ở độ cao y; hàng đầu của bitmap quay về mũi tàu. */
function decal(b: Builder, bmp: string[], pal: Record<string, number>, cx: number, y: number, cz: number, cell: number, glow: Record<string, number> = {}): void {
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
function engine(b: Builder, e: Eng, flame: number, ring: number, boost: boolean): void {
  b.cyl(e.r, e.r * 1.12, 0.7, 8, PAL.iron, { x: e.x, y: e.y, z: e.z + 0.04, rx: Math.PI / 2 });
  b.cyl(e.r * 1.2, e.r * 1.2, 0.1, 8, ring, { x: e.x, y: e.y, z: e.z + 0.03, rx: Math.PI / 2 });
  b.cyl(e.r * 0.84, e.r * 0.84, 0.05, 8, flame, { x: e.x, y: e.y, z: e.z - 0.02, rx: Math.PI / 2 }, 2.4);
  if (boost) b.cyl(e.r * 1.3, e.r * 1.3, 0.05, 8, flame, { x: e.x, y: e.y, z: e.z + 0.22, rx: Math.PI / 2 }, 1.8);
}

/** Ổ lắp vũ khí: bệ tròn và vòng sáng màu phe (ổ trống vẫn thấy chỗ cắm). */
function socket(b: Builder, x: number, y: number, z: number, C: Scheme, r: number): void {
  b.cyl(r * 1.15, r * 1.25, 0.05, 8, C.dark, { x, y, z });
  b.cyl(r, r, 0.02, 8, C.glow, { x, y: y + 0.04, z }, 1.4);
}

// ---------------- huy hiệu, buồm ----------------

const SKULL = [".www.", "wwwww", "wkwkw", "wwwww", ".w.w."];
const SKULL_PAL = { w: PAL.bone, k: 0x15121c };
const STAR = ["..r..", ".rwr.", "rwwwr", ".rwr.", "..r.."];
const WINGS = ["yy.r.yy", ".yyryy.", "...y..."];
const COIN = [".yyy.", "yydyy", "ydydy", "yydyy", ".yyy."];
const EYE = [".www.", "wwkww", ".www."];
const PIRATE_FLAG = ["kkkkk", "kwkwk", "kkwkk", "kkkkk"];

// Buồm vẽ như tranh pixel: mỗi ký tự là một ô màu trên mặt buồm cong; ô có trong bảng glow tự phát sáng.
// Thuyền Mành: buồm mặt trời kiểu thuyền buồm phương Đông, nẹp ngang sáng màu phe ta, mặt trời giữa buồm chính.
const SAIL_JUNK = ["rrrrrrr", "rrrrrrr", "kkkkkkk", "rrrrrrr", "rrrrrrr", "kkkkkkk", "rrrrrrr", "rrrrrrr", "kkkkkkk", "rrrrrrr", "rrrrrrr"];
const SAIL_JUNK_MAIN = ["rrrrrrr", "rrrrrrr", "kkkkkkk", "rrryrrr", "rryyyrr", "kkyyykk", "rryyyrr", "rrryrrr", "kkkkkkk", "rrrrrrr", "rrrrrrr"];
const JUNK_SAIL = { pal: { r: 0x7a2430, k: PAL.plasma, y: 0xffcf6a }, glow: { k: 1.6, y: 1.8, r: 1.05 } };
// Thuyền vàng: buồm mặt trời vàng kem, đồng xu lớn giữa buồm chính
const SAIL_GOLD_MAIN = ["yywwyywwyyw", "yywwyywwyyw", "yywwdddwyyw", "yywdyyydwyw", "yywdyddydyw", "yywdyyydwyw", "yywwdddwyyw", "yywwyywwyyw"];
const SAIL_GOLD_TOP = ["ywwyywwyy", "ywwyywwyy", "ywwyywwyy", "ywwyywwyy"];
const GOLD_SAIL = { pal: { y: 0xffd36a, w: PAL.cream, d: 0xb07a20 }, glow: { y: 1.5 } };

/** Cột buồm có hai xà và một tấm buồm (xoay chéo để nhìn từ trên không bị dẹt thành vạch). */
function solarMast(b: Builder, z: number, h: number, w: number, bmp: string[], s: { pal: Record<string, number>; glow: Record<string, number> }, mast: number, y0: number): void {
  b.cyl(0.045, 0.06, h, 6, mast, { y: y0, z });
  b.push({ z, ry: 0.5 });
  const top = y0 + h - 0.1, sh = h * 0.66;
  for (const [y, ww] of [[top, w * 1.04], [top - sh, w * 1.06]] as const) b.add(new THREE.CylinderGeometry(0.03, 0.03, ww, 5), mast, { y, z: -0.05, rz: Math.PI / 2 });
  b.push({ y: top - 0.02, z: -0.08 });
  sail(b, w, sh, 0.14, bmp, s.pal, s.glow);
  b.pop();
  b.pop();
}

// ---------------- từng dòng tàu ----------------

// Mặt bằng thân và cánh của bốn tàu người chơi (dùng chung cho mô hình 3D và sơ đồ ổ vũ khí ở Xưởng).
const HULL: Record<string, P2[]> = {
  sloop: [[0, 1.95], [0.2, 1.4], [0.36, 0.6], [0.46, -0.6], [0.42, -1.5], [0.3, -1.72], [-0.3, -1.72], [-0.42, -1.5], [-0.46, -0.6], [-0.36, 0.6], [-0.2, 1.4]],
  brig: [[0, 2.2], [0.26, 1.7], [0.48, 0.95], [0.56, -0.3], [0.56, -1.6], [0.44, -2.0], [-0.44, -2.0], [-0.56, -1.6], [-0.56, -0.3], [-0.48, 0.95], [-0.26, 1.7]],
  frigate: [[0.3, 2.45], [0.62, 1.9], [0.78, 1.0], [0.8, -1.7], [0.66, -2.3], [-0.66, -2.3], [-0.8, -1.7], [-0.78, 1.0], [-0.62, 1.9], [-0.3, 2.45]],
  junk: [[0.42, 2.05], [0.74, 1.7], [0.86, 1.0], [0.86, -1.55], [0.7, -1.95], [-0.7, -1.95], [-0.86, -1.55], [-0.86, 1.0], [-0.74, 1.7], [-0.42, 2.05]],
};
const WING: Record<string, P2[]> = {
  sloop: [[0.34, 0.8], [1.42, -0.85], [1.48, -1.22], [0.42, -1.25]],
  brig: [[0.5, 0.95], [1.5, 0.3], [1.56, -0.95], [0.52, -1.25]],
  frigate: [[0.7, 1.2], [1.06, 1.08], [1.2, 0.75], [1.2, -1.2], [1.05, -1.42], [0.7, -1.48]],
};

/** Đường viền mặt bằng (thân + hai cánh) của tàu người chơi, toạ độ mô hình (x, z); rỗng nếu không có. */
export function shipOutline(model: string): P2[][] {
  const h = HULL[model], w = WING[model];
  return h ? [h, ...(w ? [w, mx(w)] : [])] : [];
}

/** Màu mặt trên thân tàu (sơ đồ ở Xưởng). */
export function shipTopColor(model: string): number {
  return (SPECS[model] ?? SPECS.merchant!).scheme.top;
}

// Xuồng Tia Chớp: phi tiêu nhẹ, cánh tam giác vuốt ngược, một động cơ lớn giữa và hai động cơ phụ trên cánh.
function buildSloop(b: Builder, C: Scheme, tier: number): void {
  slab(b, HULL.sloop!, -0.16, 0.04, 0.2, C.top, { dt: 0.1, db: 0.12, side: C.hull, low: C.dark });
  const wing = WING.sloop!;
  for (const w of [wing, mx(wing)]) slab(b, w, -0.03, 0.02, 0.07, C.top, { dt: 0.03, side: C.hull, low: C.dark });
  for (const s of [1, -1]) {
    strip(b, [s * 0.5, -1.19], [s * 1.44, -1.17], 0.075, 0.05, C.glow, 2.0);
    slab(b, rect(s * 0.75, 0, 0.36, 0.44), 0.0, 0.08, 0.17, C.hull, { dt: 0.03, low: C.dark });
    decal(b, SKULL, SKULL_PAL, s * 1.02, 0.075, -0.78, 0.075);
  }
  slab(b, [[0.18, 0.55], [0.24, -1.3], [0.16, -1.5], [-0.16, -1.5], [-0.24, -1.3], [-0.18, 0.55]], 0.19, 0.26, 0.33, C.hull, { dt: 0.05, low: C.dark });
  slab(b, [[0, 1.32], [0.15, 1.05], [0.16, 0.6], [-0.16, 0.6], [-0.15, 1.05]], 0.18, 0.3, 0.4, C.glass, { dt: 0.06, emit: 1.35 });
  if (tier >= 2) for (const s of [1, -1]) strip(b, [s * 0.27, 0.9], [s * 0.35, -1.45], 0.205, 0.05, C.trim);
  if (tier >= 3) for (const s of [1, -1]) fin(b, s * 1.1, 0.07, [[-0.85, 0], [-1.12, 0.36], [-1.3, 0.38], [-1.24, 0]], 0.05, C.hull);
  if (tier >= 4) for (const s of [1, -1]) b.box(0.1, 0.08, 0.4, C.glow, { x: s * 1.46, y: 0.09, z: -1.02 }, 1.8);
}

// Tàu Lướt: thân dài cân đối, cánh thẳng có ray súng hai ổ mỗi bên, ống ở mút cánh, hai động cơ.
function buildBrig(b: Builder, C: Scheme, tier: number): void {
  slab(b, HULL.brig!, -0.16, 0.04, 0.22, C.top, { dt: 0.1, db: 0.12, side: C.hull, low: C.dark });
  const wing = WING.brig!;
  for (const w of [wing, mx(wing)]) slab(b, w, -0.02, 0.03, 0.08, C.top, { dt: 0.03, side: C.hull, low: C.dark });
  for (const s of [1, -1]) {
    slab(b, rect(s * 0.85, -0.05, 0.38, 1.46), 0.02, 0.1, 0.17, C.hull, { dt: 0.03, low: C.dark });
    b.cyl(0.085, 0.085, 1.5, 6, C.hull, { x: s * 1.53, y: 0.08, z: -1.15, rx: Math.PI / 2 });
    b.box(0.06, 0.06, 0.12, C.glow, { x: s * 1.53, y: 0.08, z: 0.4 }, 1.8);
    decal(b, SKULL, SKULL_PAL, s * 1.26, 0.085, -0.42, 0.075);
  }
  slab(b, [[0.22, 0.9], [0.3, -1.2], [0.2, -1.48], [-0.2, -1.48], [-0.3, -1.2], [-0.22, 0.9]], 0.21, 0.29, 0.36, C.hull, { dt: 0.05, low: C.dark });
  slab(b, [[0, 1.68], [0.17, 1.35], [0.19, 0.95], [-0.19, 0.95], [-0.17, 1.35]], 0.2, 0.32, 0.42, C.glass, { dt: 0.06, emit: 1.35 });
  for (const s of [1, -1]) strip(b, [s * 0.62, -1.22], [s * 1.5, -0.93], 0.085, 0.05, C.glow, 2.0);
  if (tier >= 2) for (const s of [1, -1]) strip(b, [s * 0.36, 1.0], [s * 0.44, -1.75], 0.225, 0.05, C.trim);
  if (tier >= 3) for (const s of [1, -1]) fin(b, s * 1.53, 0.14, [[-0.75, 0], [-1.0, 0.4], [-1.2, 0.42], [-1.15, 0]], 0.05, C.hull);
  if (tier >= 4) for (const s of [1, -1]) b.box(0.08, 0.07, 0.3, C.glow, { x: s * 1.53, y: 0.17, z: -0.2 }, 1.8);
}

// Tàu Pháo: thân dày mũi tù, hai sườn pháo ba ổ mỗi bên, giáp mũi, đài chỉ huy, bốn động cơ.
function buildFrigate(b: Builder, C: Scheme, tier: number): void {
  slab(b, HULL.frigate!, -0.2, 0.06, 0.28, C.top, { dt: 0.12, db: 0.14, side: C.hull, low: C.dark });
  const spon = WING.frigate!;
  for (const w of [spon, mx(spon)]) slab(b, w, -0.12, 0.04, 0.18, C.top, { dt: 0.04, side: C.hull, low: C.dark });
  slab(b, [[0.28, 1.92], [0.5, 1.6], [0.52, 1.15], [-0.52, 1.15], [-0.5, 1.6], [-0.28, 1.92]], 0.27, 0.33, 0.38, C.hull, { dt: 0.04, low: C.dark });
  decal(b, SKULL, SKULL_PAL, 0, 0.385, 1.52, 0.085);
  slab(b, rect(0, 0.45, 0.82, 0.95), 0.27, 0.29, 0.3, C.dark);
  slab(b, rect(0, -1.58, 0.82, 0.56), 0.27, 0.4, 0.5, C.hull, { dt: 0.05, low: C.dark });
  slab(b, rect(0, -1.58, 0.66, 0.42), 0.5, 0.5, 0.56, C.glass, { emit: 1.35 });
  slab(b, rect(0, -1.58, 0.74, 0.5), 0.56, 0.58, 0.62, C.top, { dt: 0.03 });
  for (const s of [1, -1]) strip(b, [s * 1.12, 0.7], [s * 1.12, -1.2], 0.185, 0.05, C.glow, 1.8);
  if (tier >= 2) for (const s of [1, -1]) strip(b, [s * 0.6, 1.0], [s * 0.66, -1.8], 0.285, 0.06, C.trim);
  if (tier >= 3) for (const s of [1, -1]) for (const z of [0.35, -0.55]) slab(b, rect(s * 0.98, z, 0.3, 0.28), 0.18, 0.22, 0.26, C.hull, { dt: 0.03, low: C.dark });
  if (tier >= 4)
    for (const s of [1, -1]) {
      b.cyl(0.02, 0.025, 0.55, 4, C.dark, { x: s * 0.26, y: 0.62, z: -1.7 });
      b.box(0.05, 0.05, 0.05, C.glow, { x: s * 0.26, y: 1.17, z: -1.7 }, 2);
    }
}

// Thuyền Mành: xà lan chở hàng mũi vuông, sàn hàng phẳng có lan can, lâu đuôi buồng lái, hai buồm mặt trời.
function buildJunk(b: Builder, C: Scheme, tier: number): void {
  slab(b, HULL.junk!, -0.18, 0.05, 0.24, C.top, { dt: 0.08, db: 0.14, side: C.hull, low: C.dark });
  slab(b, rect(0, 0.1, 1.2, 2.5), 0.23, 0.25, 0.26, C.dark);
  for (const s of [1, -1]) {
    slab(b, rect(s * 0.66, 0.1, 0.06, 2.5), 0.24, 0.24, 0.34, C.trim);
    slab(b, rect(s * 0.92, 0.05, 0.36, 0.46), 0.0, 0.1, 0.2, C.hull, { dt: 0.03, low: C.dark });
    decal(b, EYE, SKULL_PAL, s * 0.48, 0.245, 1.74, 0.07);
  }
  slab(b, rect(0, -1.6, 1.24, 0.62), 0.24, 0.44, 0.52, C.hull, { dt: 0.05, low: C.dark });
  slab(b, rect(0, -1.6, 1.0, 0.36), 0.52, 0.52, 0.58, C.glass, { emit: 1.3 });
  decal(b, SKULL, SKULL_PAL, 0, 0.585, -1.6, 0.06);
  solarMast(b, 1.42, 1.65, 1.0, SAIL_JUNK, JUNK_SAIL, C.dark, 0.25);
  solarMast(b, -0.95, 2.05, 1.25, SAIL_JUNK_MAIN, JUNK_SAIL, C.dark, 0.25);
  if (tier >= 2) for (const s of [1, -1]) strip(b, [s * 0.74, 1.65], [s * 0.78, -1.5], 0.245, 0.06, PAL.gold);
  if (tier >= 3)
    for (const s of [1, -1]) {
      b.cyl(0.02, 0.02, 0.3, 4, C.dark, { x: s * 0.55, y: 0.58, z: -1.85 });
      b.box(0.1, 0.12, 0.1, PAL.lamp, { x: s * 0.55, y: 0.92, z: -1.85 }, 1.8);
    }
  b.push({ y: 0.25 + 2.05 + 0.02, z: -0.95, ry: 0.5 });
  flag(b, tier >= 4 ? 0.62 : 0.42, tier >= 4 ? 0.44 : 0.3, PIRATE_FLAG, { k: 0x15121c, w: PAL.bone });
  b.pop();
}

// Tàu buôn: buồng lái phía trước, sống dọc chở sáu công-te-nơ nhiều màu, khối động cơ phía sau.
function buildMerchant(b: Builder, C: Scheme): void {
  slab(b, [[0, 1.95], [0.32, 1.7], [0.45, 1.05], [-0.45, 1.05], [-0.32, 1.7]], -0.1, 0.1, 0.36, C.top, { dt: 0.08, db: 0.08, side: C.hull, low: C.dark });
  slab(b, [[0, 1.75], [0.22, 1.55], [0.26, 1.25], [-0.26, 1.25], [-0.22, 1.55]], 0.34, 0.4, 0.46, C.glass, { dt: 0.04, emit: 1.3 });
  slab(b, rect(0, -0.25, 0.42, 2.7), -0.06, 0.06, 0.16, C.hull, { dt: 0.04, low: C.dark });
  const cols = [0xd8762e, 0x2f8f8a, 0x3e5f9a, 0xc9a23a, 0x8a3a3a, 0x2f8f8a];
  let k = 0;
  for (const z of [0.6, -0.05, -0.7])
    for (const s of [1, -1]) {
      slab(b, rect(s * 0.44, z, 0.44, 0.58), -0.1, 0.24, 0.3, cols[k++ % cols.length]!, { dt: 0.03, low: C.dark });
      strip(b, [s * 0.24, z], [s * 0.64, z], 0.305, 0.04, C.dark);
    }
  slab(b, rect(0, -1.6, 0.9, 0.5), -0.12, 0.1, 0.26, C.hull, { dt: 0.05, low: C.dark });
  for (const s of [1, -1]) strip(b, [s * 0.3, -1.4], [s * 0.3, -1.8], 0.265, 0.06, C.accent);
}

// Thuyền vàng: thân thon mạ vàng, cánh nhỏ, hai buồm mặt trời vàng, rương vàng trên boong.
function buildGold(b: Builder, C: Scheme): void {
  slab(b, [[0, 2.25], [0.3, 1.55], [0.5, 0.45], [0.52, -1.2], [0.38, -1.92], [-0.38, -1.92], [-0.52, -1.2], [-0.5, 0.45], [-0.3, 1.55]], -0.14, 0.05, 0.22, C.top, { dt: 0.08, db: 0.1, side: C.hull, low: C.dark });
  const wing: P2[] = [[0.48, -0.2], [1.1, -0.9], [1.12, -1.2], [0.5, -1.25]];
  for (const w of [wing, mx(wing)]) slab(b, w, -0.02, 0.02, 0.06, C.top, { dt: 0.02, side: C.hull, low: C.dark });
  for (const s of [1, -1]) strip(b, [s * 0.34, 1.2], [s * 0.38, -1.55], 0.225, 0.05, PAL.cream);
  slab(b, [[0, 1.65], [0.14, 1.4], [0.16, 1.0], [-0.16, 1.0], [-0.14, 1.4]], 0.2, 0.3, 0.38, C.glass, { dt: 0.05, emit: 1.3 });
  solarMast(b, 0.55, 1.8, 1.25, SAIL_GOLD_MAIN, GOLD_SAIL, C.dark, 0.22);
  solarMast(b, -0.75, 1.45, 0.95, SAIL_GOLD_TOP, GOLD_SAIL, C.dark, 0.22);
  lootInto(b, "chest", { x: 0.22, y: 0.22, z: -0.05, ry: 0.2 });
  lootInto(b, "chest", { x: -0.22, y: 0.22, z: -0.22, ry: -0.3 });
  lootInto(b, "chest", { x: 0, y: 0.22, z: -1.35, ry: 0.5 });
}

// Tàu tuần tra: thân xám trắng sọc đỏ, mũi chẻ hai ngạnh, ray súng hai mạn, vây lưng, kính buồng lái đỏ.
function buildNavy(b: Builder, C: Scheme): void {
  slab(b, [[0, 1.4], [0.3, 0.95], [0.5, -0.2], [0.5, -1.6], [0.36, -2.0], [-0.36, -2.0], [-0.5, -1.6], [-0.5, -0.2], [-0.3, 0.95]], -0.15, 0.04, 0.2, C.top, { dt: 0.09, db: 0.1, side: C.hull, low: C.dark });
  const prong: P2[] = [[0.2, 2.1], [0.4, 1.65], [0.46, 0.5], [0.2, 0.7]];
  for (const w of [prong, mx(prong)]) slab(b, w, -0.1, 0.04, 0.16, C.top, { dt: 0.05, side: C.hull, low: C.dark });
  const rail: P2[] = [[0.45, 0.62], [0.9, 0.5], [0.98, 0.2], [0.98, -0.75], [0.45, -0.9]];
  for (const w of [rail, mx(rail)]) slab(b, w, -0.08, 0.04, 0.17, C.hull, { dt: 0.04, low: C.dark });
  for (const s of [1, -1]) {
    strip(b, [s * 0.31, 1.9], [s * 0.38, 0.8], 0.165, 0.05, C.accent);
    strip(b, [s * 0.36, -0.3], [s * 0.36, -1.7], 0.205, 0.05, C.accent);
  }
  slab(b, [[0, 1.1], [0.16, 0.8], [0.18, 0.35], [-0.18, 0.35], [-0.16, 0.8]], 0.18, 0.28, 0.36, C.glass, { dt: 0.05, emit: 1.35 });
  fin(b, 0, 0.2, [[-1.9, 0], [-1.3, 0], [-1.62, 0.4], [-1.96, 0.42]], 0.06, C.accent);
  decal(b, STAR, { r: C.accent, w: 0xf4f4f8 }, 0, 0.205, -0.75, 0.075);
}

// Tàu chỉ huy: như tàu tuần tra nhưng nặng hơn, viền vàng, tháp chỉ huy có kính đỏ và ăng-ten.
function buildCaptain(b: Builder, C: Scheme): void {
  slab(b, [[0, 2.15], [0.3, 1.6], [0.5, 0.8], [0.55, -1.2], [0.42, -1.85], [-0.42, -1.85], [-0.55, -1.2], [-0.5, 0.8], [-0.3, 1.6]], -0.16, 0.04, 0.22, C.top, { dt: 0.1, db: 0.1, side: C.hull, low: C.dark });
  const rail: P2[] = [[0.48, 0.95], [1.0, 0.8], [1.12, 0.45], [1.12, -0.6], [0.95, -0.82], [0.5, -0.9]];
  for (const w of [rail, mx(rail)]) slab(b, w, -0.08, 0.04, 0.18, C.hull, { dt: 0.04, low: C.dark });
  for (const s of [1, -1]) strip(b, [s * 0.36, 1.45], [s * 0.42, -1.55], 0.225, 0.05, C.trim);
  slab(b, [[0, 1.5], [0.13, 1.3], [0.14, 1.0], [-0.14, 1.0], [-0.13, 1.3]], 0.2, 0.28, 0.34, C.glass, { dt: 0.04, emit: 1.35 });
  slab(b, rect(0, -1.15, 0.64, 0.62), 0.21, 0.42, 0.5, C.hull, { dt: 0.05, low: C.dark });
  slab(b, rect(0, -1.15, 0.5, 0.48), 0.5, 0.5, 0.57, C.glass, { emit: 1.35 });
  slab(b, rect(0, -1.15, 0.56, 0.54), 0.57, 0.59, 0.64, C.top, { dt: 0.03 });
  b.cyl(0.02, 0.025, 0.5, 4, C.dark, { x: 0.18, y: 0.64, z: -1.25 });
  b.box(0.05, 0.05, 0.05, C.glow, { x: 0.18, y: 1.14, z: -1.25 }, 2);
  decal(b, STAR, { r: C.accent, w: PAL.gold }, 0, 0.225, 0.25, 0.085);
}

// Đô đốc Sắt: chiến hạm thép đen hình mũi tên, sườn pháo ba ổ mỗi bên, giáp lưng, tháp chỉ huy ba tầng, ba động cơ.
function buildAdmiral(b: Builder, C: Scheme): void {
  slab(b, [[0, 2.55], [0.4, 1.9], [0.72, 0.9], [0.82, -1.5], [0.7, -2.3], [-0.7, -2.3], [-0.82, -1.5], [-0.72, 0.9], [-0.4, 1.9]], -0.22, 0.06, 0.3, C.top, { dt: 0.12, db: 0.14, side: C.hull, low: C.dark });
  const spon: P2[] = [[0.7, 1.02], [1.1, 0.92], [1.22, 0.6], [1.22, -1.25], [1.08, -1.42], [0.75, -1.5]];
  for (const w of [spon, mx(spon)]) slab(b, w, -0.12, 0.04, 0.19, C.top, { dt: 0.04, side: C.hull, low: C.dark });
  slab(b, [[0, 1.92], [0.42, 1.4], [0.5, 0.3], [-0.5, 0.3], [-0.42, 1.4]], 0.29, 0.36, 0.42, C.hull, { dt: 0.05, low: C.dark });
  decal(b, WINGS, { y: C.trim, r: C.accent }, 0, 0.425, 1.05, 0.085);
  for (const s of [1, -1]) {
    strip(b, [s * 0.64, 0.8], [s * 0.7, -1.6], 0.305, 0.05, C.accent, 1.5);
    strip(b, [s * 1.14, 0.6], [s * 1.14, -1.2], 0.195, 0.05, C.trim);
  }
  slab(b, rect(0, -1.3, 0.9, 0.9), 0.29, 0.5, 0.6, C.hull, { dt: 0.06, low: C.dark });
  slab(b, rect(0, -1.35, 0.66, 0.6), 0.6, 0.68, 0.74, C.hull, { dt: 0.04, low: C.dark });
  slab(b, rect(0, -1.35, 0.54, 0.46), 0.74, 0.74, 0.8, C.glass, { emit: 1.4 });
  slab(b, rect(0, -1.35, 0.6, 0.52), 0.8, 0.82, 0.88, C.top, { dt: 0.03 });
  for (const x of [-0.2, 0.22]) {
    b.cyl(0.02, 0.025, 0.6, 4, C.dark, { x, y: 0.88, z: -1.45 });
    b.box(0.05, 0.05, 0.05, C.glow, { x, y: 1.48, z: -1.45 }, 2);
  }
}

// Tàu buôn lưu động: thân tím, mái che sọc chợ trời ở boong trước, dây đèn lồng, buồng lái sau, đồng xu trên lưng.
function buildTrader(b: Builder, C: Scheme): void {
  slab(b, [[0, 2.0], [0.4, 1.5], [0.62, 0.6], [0.62, -1.3], [0.48, -1.9], [-0.48, -1.9], [-0.62, -1.3], [-0.62, 0.6], [-0.4, 1.5]], -0.15, 0.05, 0.22, C.top, { dt: 0.08, db: 0.1, side: C.hull, low: C.dark });
  const az = 0.85, ay = 0.22;
  for (const x of [-0.42, 0.42]) for (const z of [az - 0.45, az + 0.45]) b.cyl(0.025, 0.025, 0.72, 4, C.dark, { x, y: ay, z });
  for (let i = 0; i < 6; i++) b.box(0.15, 0.04, 1.0, i % 2 ? PAL.cream : PAL.roofTeal, { x: -0.38 + i * 0.152, y: ay + 0.74 - Math.abs(i - 2.5) * 0.02, z: az });
  lootInto(b, "chest", { x: 0.18, y: ay, z: az - 0.1, ry: 0.3 });
  lootInto(b, "crate", { x: -0.22, y: ay, z: az + 0.2 });
  for (let i = 0; i < 5; i++) b.box(0.07, 0.09, 0.07, i % 2 ? PAL.lamp : PAL.ruby, { x: 0, y: 0.95 - Math.abs(i - 2) * 0.08, z: 0.25 - i * 0.28 }, 1.6);
  slab(b, rect(0, -1.2, 0.8, 0.7), 0.21, 0.38, 0.46, C.hull, { dt: 0.05, low: C.dark });
  slab(b, rect(0, -1.2, 0.62, 0.5), 0.46, 0.46, 0.52, C.glass, { emit: 1.3 });
  decal(b, COIN, { y: PAL.gold, d: 0xb07a20 }, 0, 0.225, -0.3, 0.075);
}

// Mẫu hạm Đô đốc Sắt: thân thép đen dài, sàn bay giữa thân có đèn đường băng đỏ, bốn bệ khoang phóng (khoang là tàu riêng
// gắn lên), tháp chỉ huy phía sau, huy hiệu cánh vàng ở mũi, bốn động cơ.
function buildMothership(b: Builder, C: Scheme): void {
  slab(b, [[0, 3.9], [0.9, 3.1], [1.55, 1.6], [1.95, -0.4], [1.9, -2.6], [1.5, -3.5], [-1.5, -3.5], [-1.9, -2.6], [-1.95, -0.4], [-1.55, 1.6], [-0.9, 3.1]], -0.3, 0.08, 0.42, C.top, { dt: 0.16, db: 0.2, side: C.hull, low: C.dark });
  slab(b, rect(0, 0.2, 0.9, 6.0), 0.41, 0.42, 0.45, C.dark);
  for (let z = -2.4; z <= 2.9; z += 0.5) for (const x of [-0.36, 0.36]) b.box(0.07, 0.03, 0.12, C.glow, { x, y: 0.46, z }, 1.8);
  for (const [ox, oz] of [[1.3, 1.1], [-1.3, 1.1], [1.35, -1.5], [-1.35, -1.5]] as const) slab(b, rect(-ox, oz, 1.2, 1.4), 0.4, 0.42, 0.45, 0x15121c);
  for (const s of [1, -1]) {
    strip(b, [s * 1.5, 1.4], [s * 1.62, -2.5], 0.425, 0.06, C.accent, 1.5);
    strip(b, [s * 0.75, 3.0], [s * 1.35, 1.7], 0.425, 0.06, C.trim);
  }
  decal(b, WINGS, { y: C.trim, r: C.accent }, 0, 0.455, 2.55, 0.12);
  slab(b, rect(0, -2.75, 1.2, 0.8), 0.42, 0.66, 0.78, C.hull, { dt: 0.06, low: C.dark });
  slab(b, rect(0, -2.78, 0.96, 0.56), 0.78, 0.78, 0.85, C.glass, { emit: 1.4 });
  slab(b, rect(0, -2.78, 1.04, 0.64), 0.85, 0.87, 0.93, C.top, { dt: 0.03 });
  for (const x of [-0.3, 0.32]) {
    b.cyl(0.025, 0.03, 0.7, 4, C.dark, { x, y: 0.93, z: -2.9 });
    b.box(0.06, 0.06, 0.06, C.glow, { x, y: 1.63, z: -2.9 }, 2);
  }
}

// Khoang phóng: khối thép ngồi trên bệ của mẫu hạm, cửa hangar đỏ phát sáng trên nóc, đèn bốn góc.
function buildBay(b: Builder, C: Scheme): void {
  const y = 0.42;
  slab(b, rect(0, 0, 1.0, 1.2), y, y + 0.12, y + 0.32, C.hull, { dt: 0.06, low: C.dark });
  slab(b, rect(0, 0.05, 0.6, 0.72), y + 0.32, y + 0.32, y + 0.36, 0x3a0f16);
  for (let i = 0; i < 3; i++) strip(b, [-0.24, -0.2 + i * 0.22], [0.24, -0.2 + i * 0.22], y + 0.365, 0.06, C.glow, 1.8);
  for (const [x, z] of [[0.45, 0.55], [-0.45, 0.55], [0.45, -0.55], [-0.45, -0.55]] as const) b.box(0.08, 0.08, 0.08, C.glow, { x, y: y + 0.34, z }, 2.0);
}

// ---------------- bảng dòng tàu ----------------

const ALLY = { glow: PAL.plasma, glass: 0x9ff6ff, trim: PAL.trimGold, accent: PAL.plasma };
const FOE = { glow: PAL.energyFoe, glass: 0xff8a8a, accent: 0xc8283c };
const AMBER = { glow: PAL.energyAmber, glass: 0xffd48a, accent: PAL.hazard };

const SPECS: Record<string, Spec> = {
  sloop: {
    kind: "pirate", len: 3.4, scheme: { top: 0x56658a, hull: 0x3c4a66, dark: 0x232a3c, ...ALLY },
    engines: [{ x: 0, y: 0.03, z: -2.05, r: 0.24 }, { x: 0.62, y: 0.03, z: -1.4, r: 0.11 }, { x: -0.62, y: 0.03, z: -1.4, r: 0.11 }],
    cargoZ: -0.98, cargoY: 0.33, mount: { bow: 0.14, deck: 0.33, stern: 0.2, side: 0.17 }, build: buildSloop,
  },
  brig: {
    kind: "pirate", len: 3.9, scheme: { top: 0x557a80, hull: 0x3d5a62, dark: 0x22343a, ...ALLY },
    engines: [{ x: 0.32, y: 0.03, z: -2.3, r: 0.2 }, { x: -0.32, y: 0.03, z: -2.3, r: 0.2 }],
    cargoZ: -1.1, cargoY: 0.36, mount: { bow: 0.16, deck: 0.36, stern: 0.22, side: 0.17 }, build: buildBrig,
  },
  frigate: {
    kind: "pirate", len: 4.4, scheme: { top: 0x524a5e, hull: 0x3a3442, dark: 0x221e2a, ...ALLY },
    engines: [{ x: 0.38, y: 0.04, z: -2.62, r: 0.24 }, { x: -0.38, y: 0.04, z: -2.62, r: 0.24 }, { x: 0.95, y: 0.03, z: -1.76, r: 0.13 }, { x: -0.95, y: 0.03, z: -1.76, r: 0.13 }],
    cargoZ: 0.45, cargoY: 0.3, mount: { bow: 0.28, deck: 0.28, stern: 0.28, side: 0.18 }, build: buildFrigate,
  },
  junk: {
    kind: "junk", len: 3.9, scheme: { top: 0x8a4e34, hull: 0x6e3b26, dark: 0x4a2618, ...ALLY, trim: PAL.crimson },
    engines: [{ x: 0.48, y: 0.04, z: -2.25, r: 0.2 }, { x: -0.48, y: 0.04, z: -2.25, r: 0.2 }],
    cargoZ: 0.3, cargoY: 0.26, mount: { bow: 0.24, deck: 0.26, stern: 0.24, side: 0.2 }, build: buildJunk,
  },
  goldship: {
    kind: "merchant", len: 4.0, scheme: { top: 0xf0d27a, hull: 0xd8a838, dark: 0x8a6420, ...AMBER, glass: 0xffe6a0, trim: PAL.cream },
    engines: [{ x: 0.3, y: 0.04, z: -2.2, r: 0.18 }, { x: -0.3, y: 0.04, z: -2.2, r: 0.18 }],
    cargoZ: 0, cargoY: 0.22, mount: {}, build: buildGold,
  },
  merchant: {
    kind: "merchant", len: 3.6, scheme: { top: 0xa8977a, hull: 0x8a7a62, dark: 0x5a4e3e, ...AMBER, trim: PAL.gold },
    engines: [{ x: 0.3, y: 0.06, z: -2.0, r: 0.18 }, { x: -0.3, y: 0.06, z: -2.0, r: 0.18 }],
    cargoZ: 0, cargoY: 0.3, mount: {}, build: buildMerchant,
  },
  navy: {
    kind: "navy", len: 4.0, scale: 1.12, scheme: { top: 0xd8dbe6, hull: 0xb3b7c8, dark: 0x6e7286, ...FOE, trim: 0xc8283c },
    engines: [{ x: 0.28, y: 0.03, z: -2.3, r: 0.18 }, { x: -0.28, y: 0.03, z: -2.3, r: 0.18 }],
    cargoZ: -1.0, cargoY: 0.2, mount: { bow: 0.2, side: 0.17 }, build: buildNavy,
  },
  captain: {
    kind: "navy", len: 3.6, scale: 1.2, scheme: { top: 0xe2e5ee, hull: 0xbcc0d0, dark: 0x737890, ...FOE, trim: PAL.trimGold },
    engines: [{ x: 0, y: 0.03, z: -2.1, r: 0.2 }, { x: 0.38, y: 0.03, z: -2.05, r: 0.14 }, { x: -0.38, y: 0.03, z: -2.05, r: 0.14 }],
    cargoZ: -1.0, cargoY: 0.22, mount: { bow: 0.16, side: 0.18 }, build: buildCaptain,
  },
  admiral: {
    kind: "admiral", len: 4.4, scale: 1.1, scheme: { top: 0x3a3a48, hull: 0x2a2a34, dark: 0x18161e, ...FOE, trim: PAL.trimGold },
    engines: [{ x: 0, y: 0.04, z: -2.62, r: 0.26 }, { x: 0.5, y: 0.04, z: -2.55, r: 0.2 }, { x: -0.5, y: 0.04, z: -2.55, r: 0.2 }],
    cargoZ: -1.0, cargoY: 0.3, mount: { bow: 0.3, deck: 0.42, side: 0.19 }, build: buildAdmiral,
  },
  mothership: {
    kind: "admiral", len: 7.4, scheme: { top: 0x3a3a48, hull: 0x2a2a34, dark: 0x18161e, ...FOE, trim: PAL.trimGold },
    engines: [{ x: 0.6, y: 0.05, z: -3.78, r: 0.32 }, { x: -0.6, y: 0.05, z: -3.78, r: 0.32 }, { x: 1.25, y: 0.05, z: -3.62, r: 0.26 }, { x: -1.25, y: 0.05, z: -3.62, r: 0.26 }],
    cargoZ: 0, cargoY: 0.45, mount: { bow: 0.42, deck: 0.46 }, build: buildMothership,
  },
  bay: {
    kind: "admiral", len: 1.2, scheme: { top: 0x3a3a48, hull: 0x2a2a34, dark: 0x18161e, ...FOE, trim: PAL.trimGold },
    engines: [], cargoZ: 0, cargoY: 0.8, mount: {}, build: buildBay,
  },
  trader: {
    kind: "trader", len: 3.8, scheme: { top: 0x9a6aaa, hull: 0x7a4f8a, dark: 0x553665, ...AMBER, trim: PAL.gold },
    engines: [{ x: 0.36, y: 0.05, z: -2.15, r: 0.18 }, { x: -0.36, y: 0.05, z: -2.15, r: 0.18 }],
    cargoZ: 0, cargoY: 0.22, mount: {}, build: buildTrader,
  },
};

const specOf = (model: string): Spec => SPECS[model] ?? SPECS.merchant!;

/** Tiêm kích (vẽ chung bằng InstancedMesh): phi tiêu trắng sọc đỏ, kính đỏ, một động cơ. */
export function fighterGeometry(): THREE.BufferGeometry {
  const b = new Builder(), C = SPECS.navy!.scheme;
  slab(b, [[0, 0.75], [0.16, 0.2], [0.18, -0.5], [-0.18, -0.5], [-0.16, 0.2]], -0.06, 0.02, 0.12, C.top, { dt: 0.04, side: C.hull, low: C.dark });
  const wing: P2[] = [[0.15, 0.1], [0.62, -0.35], [0.62, -0.55], [0.16, -0.45]];
  for (const w of [wing, mx(wing)]) slab(b, w, -0.02, 0.01, 0.04, C.top, { dt: 0.02, side: C.hull, low: C.dark });
  for (const s of [1, -1]) strip(b, [s * 0.3, -0.45], [s * 0.6, -0.5], 0.045, 0.05, C.accent);
  slab(b, [[0, 0.45], [0.07, 0.25], [0.07, 0.05], [-0.07, 0.05], [-0.07, 0.25]], 0.1, 0.14, 0.18, C.glass, { dt: 0.02, emit: 1.4 });
  engine(b, { x: 0, y: 0.02, z: -0.62, r: 0.09 }, PAL.engineFoe, C.dark, false);
  return b.build()!;
}

/** Mô hình có trong bảng phi thuyền (quái, tháp pháo thì không). */
export const hasSpec = (model: string): boolean => model in SPECS;

/** Miệng phun động cơ theo mô hình, toạ độ cục bộ của tàu đã nhân tỉ lệ (+z là mũi): x, y, z của mặt phun và bán kính ống. */
export function engineMounts(model: string): Eng[] {
  const S = specOf(model), k = S.scale ?? 1;
  return S.engines.map((e) => ({ x: e.x * k, y: e.y * k, z: e.z * k, r: e.r * k }));
}

/** Màu lửa động cơ theo phe: phe ta xanh lơ, hải quân và đô đốc đỏ, tàu buôn hổ phách. */
export function engineColor(model: string): number {
  const k = specOf(model).kind;
  return k === "pirate" || k === "junk" ? PAL.plasma : k === "navy" || k === "admiral" ? PAL.engineFoe : PAL.energyAmber;
}

export function hullLength(model: string): number {
  return SPECS[model]?.len ?? 3.5;
}

/** Điểm gắn đầu súng của một ổ, toạ độ cục bộ chưa nhân tỉ lệ (mạn phải trong dữ liệu là -x của mô hình). */
export function mountPoint(model: string, h: HardpointDef): [number, number, number] {
  const m = specOf(model).mount;
  const y = h.position === "bow" ? m.bow : h.position === "stern" ? m.stern : h.position === "deck" ? m.deck : m.side;
  return [-h.offset[0], (y ?? 0.2) + 0.05, h.offset[1]];
}

/** Ổ có mở ở cấp tàu này không (ổ khoá theo cấp vẫn để trống, chưa vẽ bệ). */
export function socketOpen(h: HardpointDef, tier: number): boolean {
  return (h.minLevel ?? 1) <= tier;
}

export interface ShipModel {
  group: THREE.Group;
  /** Mesh chính (đổi vật liệu khi trúng đạn). */
  body: THREE.Mesh;
  /** Nhóm chồng hàng trên lưng (chỉ tàu người chơi dùng). */
  cargo: THREE.Group;
  /** Độ cao khoang hàng chỗ đặt chồng hàng. */
  cargoY: number;
}

/** Màu lửa động cơ tàu người chơi theo trang phục. */
export function playerFlame(model: string, skin: string): number {
  const sk = skin !== "base" ? SKINS.find((s) => s.id === skin) : undefined;
  return sk ? sk.flame : engineColor(model);
}

export function makeShip(cls: ShipClassDef, tier = 1, skin = "base"): ShipModel {
  const S = specOf(cls.model);
  const sk = skin !== "base" ? SKINS.find((s) => s.id === skin) : undefined;
  const C = sk ? { ...S.scheme, top: sk.top, hull: sk.hull, dark: sk.dark, glow: sk.glow, glass: sk.glass, accent: sk.glow } : S.scheme;
  const b = new Builder();
  S.build(b, C, tier);
  const big = S.len >= 4.3;
  for (const h of cls.hardpoints) {
    if (!socketOpen(h, tier)) continue;
    const [x, y, z] = mountPoint(cls.model, h);
    socket(b, x, y - 0.05, z, C, big ? 0.2 : 0.17);
  }
  const flame = sk ? sk.flame : engineColor(cls.model), ally = S.kind === "pirate" || S.kind === "junk";
  for (const e of S.engines) engine(b, e, flame, ally ? C.trim : C.dark, ally && tier >= 4);

  const g = new THREE.Group();
  g.rotation.order = "YXZ";
  const body = new THREE.Mesh(b.build()!, litMaterial());
  body.castShadow = true;
  body.receiveShadow = true;
  g.add(body);
  const cargo = new THREE.Group();
  cargo.position.set(0, S.cargoY, S.cargoZ);
  g.add(cargo);
  if (S.scale) g.scale.setScalar(S.scale);
  return { group: g, body, cargo, cargoY: S.cargoY };
}

/** Dựng buồm cong ô màu theo bitmap. Gốc: giữa mép trên. Buồm phồng về phía +z (mũi tàu). */
export function sail(b: Builder, w: number, h: number, bulge: number, bmp: string[], pal: Record<string, number>, glow: Record<string, number> = {}): void {
  const rows = bmp.length, cols = bmp[0]!.length;
  const P = (u: number, v: number): number[] => {
    const x = (u - 0.5) * w;
    const z = bulge * (1 - (2 * u - 1) * (2 * u - 1)) * (0.45 + 0.55 * v);
    return [x, -v * h, z];
  };
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      const ch = bmp[r]![c]!;
      if (ch === ".") continue;
      const col = pal[ch] ?? 0xff00ff;
      const u0 = c / cols, u1 = (c + 1) / cols, v0 = r / rows, v1 = (r + 1) / rows;
      b.quad2(P(u0, v0), P(u0, v1), P(u1, v1), P(u1, v0), col, col, glow[ch] ?? 0);
    }
}

/** Cờ phẳng ô màu, gốc ở mép cán cờ, bay về phía -x. */
export function flag(b: Builder, w: number, h: number, bmp: string[], pal: Record<string, number>): void {
  const rows = bmp.length, cols = bmp[0]!.length;
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      const ch = bmp[r]![c]!;
      if (ch === ".") continue;
      const col = pal[ch] ?? 0xff00ff;
      const x0 = -(c / cols) * w, x1 = -((c + 1) / cols) * w;
      const wave = (x: number): number => Math.sin(x * 5) * 0.05;
      const y0 = -(r / rows) * h, y1 = -((r + 1) / rows) * h;
      b.quad2([x0, y0, wave(x0)], [x0, y1, wave(x0)], [x1, y1, wave(x1)], [x1, y0, wave(x1)], col);
    }
}

// ---------------- hàng hoá ----------------

/** Dựng một món hàng vào builder (đáy món hàng ở y của khung đặt). */
export function lootInto(b: Builder, kind: LootKind, p: { x?: number; y?: number; z?: number; ry?: number; rz?: number; s?: number }): void {
  b.push(p);
  if (kind === "chest") {
    b.block(0.6, 0.27, 0.42, PAL.wood);
    b.block(0.62, 0.15, 0.44, PAL.woodLight, { y: 0.27 });
    b.block(0.64, 0.05, 0.46, PAL.goldDark, { y: 0.25 });
    for (const x of [-0.2, 0.2]) b.block(0.06, 0.44, 0.45, PAL.gold, { x, y: -0.01 });
    b.box(0.12, 0.13, 0.05, PAL.gold, { y: 0.26, z: 0.23 });
    b.box(0.05, 0.05, 0.02, PAL.black, { y: 0.25, z: 0.26 });
  } else if (kind === "crate") {
    b.cyl(0.22, 0.2, 0.46, 8, PAL.wood);
    b.cyl(0.235, 0.235, 0.05, 8, PAL.ironDark, { y: 0.07 });
    b.cyl(0.235, 0.235, 0.05, 8, PAL.ironDark, { y: 0.34 });
    b.cyl(0.19, 0.19, 0.02, 8, PAL.woodLight, { y: 0.455 });
  } else if (kind === "map") {
    // chai thủy tinh nằm nghiêng, cuộn bản đồ bên trong
    b.push({ y: 0.13, rz: Math.PI / 2 });
    b.cyl(0.13, 0.13, 0.34, 7, 0x6fc7b8, { y: -0.17 });
    b.cyl(0.075, 0.13, 0.07, 7, 0x6fc7b8, { y: 0.17 });
    b.cyl(0.06, 0.06, 0.1, 6, 0x6fc7b8, { y: 0.24 });
    b.cyl(0.055, 0.055, 0.07, 6, PAL.wood, { y: 0.33 });
    b.cyl(0.08, 0.08, 0.26, 6, PAL.cream, { y: -0.13 }, 1.25);
    b.cyl(0.083, 0.083, 0.035, 6, PAL.crimson, { y: -0.02 });
    b.pop();
  } else if (kind === "pearl") {
    // vỏ sò mở, Ngọc Hải Linh phát sáng ở giữa
    b.cyl(0.26, 0.2, 0.08, 9, PAL.blossomLight);
    b.cyl(0.25, 0.25, 0.05, 9, PAL.blossom, { y: 0.02, z: -0.12, rx: -1.05 });
    b.ico(0.12, 0xdffcff, { y: 0.17 }, 1, 1.7);
  } else if (kind === "shard") {
    // cuộn bản vẽ giấy xanh buộc dây
    b.push({ y: 0.1, rz: Math.PI / 2, ry: 0.4 });
    b.cyl(0.095, 0.095, 0.5, 7, PAL.navyBlue, { y: -0.25 });
    b.cyl(0.1, 0.1, 0.04, 7, PAL.white, { y: -0.27 });
    b.cyl(0.1, 0.1, 0.04, 7, PAL.white, { y: 0.23 });
    b.cyl(0.103, 0.103, 0.05, 7, PAL.gold, { y: -0.03 });
    b.pop();
  } else {
    b.block(0.54, 0.34, 0.4, PAL.iron);
    b.block(0.56, 0.06, 0.42, PAL.ironDark, { y: 0.28 });
    b.block(0.56, 0.06, 0.42, PAL.ironDark, { y: 0.02 });
    for (const x of [-0.2, 0, 0.2]) b.box(0.05, 0.05, 0.02, PAL.rockLight, { x, y: 0.17, z: 0.21 });
    b.box(0.14, 0.12, 0.03, PAL.gold, { y: 0.17, z: 0.215 });
  }
  b.pop();
}

/** Chiều cao một món hàng khi xếp chồng. */
export const LOOT_H: Record<LootKind, number> = { chest: 0.44, crate: 0.47, ironbox: 0.36, map: 0.26, pearl: 0.3, shard: 0.2 };

/** Mesh của một món hàng (trôi trên biển). */
export function makeLoot(kind: LootKind): THREE.Mesh {
  const b = new Builder();
  lootInto(b, kind, {});
  const m = new THREE.Mesh(b.build()!, litMaterial());
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

/** Mesh chồng hàng (một draw call cho cả chồng). */
export function makeStack(kinds: LootKind[], seed = 0): THREE.Mesh | null {
  if (!kinds.length) return null;
  const b = new Builder();
  let y = 0;
  kinds.forEach((k, i) => {
    lootInto(b, k, { y, ry: (((i * 7 + seed) % 5) - 2) * 0.09 });
    y += LOOT_H[k];
  });
  const m = new THREE.Mesh(b.build()!, litMaterial());
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}
