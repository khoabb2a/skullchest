import * as THREE from "three";
import type { Island } from "../core/state";
import { Builder, rng, type Place } from "./builder";
import { litMaterial } from "./materials";
import { PAL } from "./palette";
import { flag, lootInto } from "./ships";

// Đảo dựng bằng code: bãi cát thoai thoải → vách đá xếp viên → mép cỏ nhô ra → mặt cỏ loang màu.
// Bến gỗ, bậc đá lên đỉnh, đường mòn, cây (dừa, cây tròn, thông, hoa), nhà, đèn lồng sáng ban đêm.
// Mỗi đảo kho báu có một cột mốc riêng theo tên (Đảo Dừa, Sọ Khỉ, Vịnh Rùa, Đảo Bão, Đảo Chuông,
// Mũi Hải Âu) để nhìn là nhận ra. Hang ổ có tảng đá đầu lâu, quán rượu, chòi canh và đống vàng lớn dần.
// Phần tĩnh của một đảo gộp thành một mesh; phần động (cờ, chuông) và đống rương/vàng là mesh riêng.

const TAU = Math.PI * 2;
const TOP = 2.12;

export interface IslandModel {
  group: THREE.Group;
  setChests(n: number): void;
  setGold(gold: number): void;
  update(t: number): void;
}

type Rnd = () => number;
type R = (th: number) => number;

function shapeOf(I: Island): R {
  return (th) => I.r * (1 + 0.13 * Math.sin(3 * th + I.pa) + 0.07 * Math.sin(5 * th + I.pb));
}

function hash(a: number, b: number): number {
  const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return s - Math.floor(s);
}

/** Toạ độ cục bộ (x, z) ở góc th, tỉ lệ k bán kính bờ. */
function at(R: R, th: number, k: number): [number, number] {
  const r = R(th) * k;
  return [Math.cos(th) * r, Math.sin(th) * r];
}

// ---------------- địa hình ----------------

interface Ring {
  k: number;
  y: number;
  jit?: number;
}

function terrain(b: Builder, R: R, rings: Ring[], color: (band: number, seg: number) => number, cap: { y: number; color: (x: number, z: number, i: number) => number }, seg = 48): void {
  const pts = rings.map((r, ri) => {
    const row: number[][] = [];
    for (let s = 0; s < seg; s++) {
      const th = (s / seg) * TAU;
      const j = 1 + (r.jit ? (hash(s, ri) - 0.5) * 2 * r.jit : 0);
      const rad = R(th) * r.k * j;
      row.push([Math.cos(th) * rad, r.y, Math.sin(th) * rad]);
    }
    return row;
  });
  for (let ri = 0; ri < rings.length - 1; ri++)
    for (let s = 0; s < seg; s++) {
      const s1 = (s + 1) % seg;
      b.quad(pts[ri]![s]!, pts[ri + 1]![s]!, pts[ri + 1]![s1]!, pts[ri]![s1]!, color(ri, s));
    }
  // mặt trên phẳng tuyệt đối (lệch chút xíu là ánh sáng toon ra các tam giác loang lổ)
  const last = pts[pts.length - 1]!;
  for (let s = 0; s < seg; s++) {
    const s1 = (s + 1) % seg;
    const a = last[s]!, c = last[s1]!;
    b.tri([0, cap.y, 0], [c[0]!, cap.y, c[2]!], [a[0]!, cap.y, a[2]!], cap.color(a[0]!, a[2]!, s));
  }
}

/** Mảng cỏ đậm hình bất định, nằm sát mặt đất: tạo vân cho mặt cỏ mà không làm gãy mặt phẳng. */
function patch(b: Builder, rnd: Rnd, x: number, y: number, z: number, r: number, color: number): void {
  const n = 9;
  const pts: number[][] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU;
    const rr = r * (0.65 + rnd() * 0.5);
    pts.push([x + Math.cos(a) * rr, y, z + Math.sin(a) * rr * 0.85]);
  }
  for (let i = 0; i < n; i++) b.tri([x, y, z], pts[(i + 1) % n]!, pts[i]!, color);
}

/** Gò đất nhỏ hai tầng (vách đá thấp + mặt cỏ) để mặt đảo có tầng lớp; cột mốc đứng trên gò. */
function hill(b: Builder, x: number, z: number, r: number, h: number, seed: number): void {
  const pa = seed * 1.7, pb = seed * 2.9;
  const Rh: R = (th) => r * (1 + 0.12 * Math.sin(3 * th + pa) + 0.06 * Math.sin(5 * th + pb));
  b.push({ x, y: TOP - 0.02, z });
  terrain(
    b,
    Rh,
    [
      { k: 1.04, y: 0 },
      { k: 1.0, y: h * 0.5, jit: 0.05 },
      { k: 0.99, y: h - 0.1, jit: 0.04 },
      { k: 1.03, y: h - 0.06, jit: 0.02 },
      { k: 1.03, y: h, jit: 0.02 },
      { k: 0.97, y: h + 0.02 },
    ],
    (band, s) => (band === 0 ? ((s % 3 === 0) ? PAL.rockLight : PAL.rock) : band === 1 ? PAL.dirt : band === 2 ? PAL.grassDeep : PAL.grassLight),
    { y: h + 0.02, color: () => PAL.grass },
    24,
  );
  b.pop();
}

/** Vách đá xếp viên: màu từng ô xen kẽ như xây gạch, dải trên là đất. */
function cliffColor(band: number, s: number): number {
  const brick = (s + (band % 2) * 1) % 3 === 0;
  switch (band) {
    case 0:
      return PAL.sandWet;
    case 1:
      return PAL.sand;
    case 2:
      return hash(s, 3) < 0.25 ? PAL.sandShade : PAL.sand;
    case 3:
      return PAL.sandShade;
    case 4:
      return brick ? PAL.rock : PAL.rockDark;
    case 5:
      return brick ? PAL.rockLight : PAL.rock;
    case 6:
      return hash(s, 6) < 0.3 ? PAL.dirtDark : PAL.dirt;
    case 7:
      return PAL.grassDeep;
    case 8:
      return PAL.grassLight;
    default:
      return PAL.grassLight;
  }
}

function grassColor(): number {
  return PAL.grass;
}

const ISLAND_RINGS: Ring[] = [
  { k: 1.02, y: -0.08 },
  { k: 0.97, y: 0.1 },
  { k: 0.9, y: 0.25 },
  { k: 0.84, y: 0.33 },
  { k: 0.8, y: 0.35, jit: 0.02 },
  { k: 0.79, y: 0.95, jit: 0.035 },
  { k: 0.78, y: 1.5, jit: 0.035 },
  { k: 0.775, y: 1.92, jit: 0.02 },
  { k: 0.8, y: 2.0, jit: 0.012 },
  { k: 0.8, y: TOP - 0.02, jit: 0.012 },
  { k: 0.765, y: TOP },
];

// ---------------- cây cối, đồ vật nhỏ ----------------

function palm(b: Builder, rnd: Rnd, p: Place, h = 2.0, fruit: number = PAL.coconut): void {
  b.push(p);
  const lean = 0.18 + rnd() * 0.3, dir = rnd() * TAU;
  let x = 0, y = 0, z = 0;
  const segs = 5;
  for (let i = 0; i < segs; i++) {
    const t = (i + 1) / segs;
    const nx = Math.cos(dir) * lean * t * t * h, nz = Math.sin(dir) * lean * t * t * h, ny = t * h;
    b.beam([x, y, z], [nx, ny, nz], 0.11 - i * 0.012, i % 2 ? PAL.trunk : PAL.trunkLight, 6);
    x = nx;
    y = ny;
    z = nz;
  }
  const n = 7;
  for (let k = 0; k < n; k++) {
    const a = (k / n) * TAU + rnd() * 0.5;
    const ca = Math.cos(a), sa = Math.sin(a);
    const px = -sa, pz = ca;
    const A = [x, y + 0.05, z];
    const B = [x + ca * 0.7, y + 0.2, z + sa * 0.7];
    const C = [x + ca * 1.35, y - 0.25 - rnd() * 0.15, z + sa * 1.35];
    const w1 = 0.2, w2 = 0.17;
    const c1 = k % 2 ? PAL.palmA : PAL.palmB;
    b.quad2([A[0]! - px * 0.05, A[1]!, A[2]! - pz * 0.05], [B[0]! - px * w1, B[1]!, B[2]! - pz * w1], [B[0]! + px * w1, B[1]!, B[2]! + pz * w1], [A[0]! + px * 0.05, A[1]!, A[2]! + pz * 0.05], c1);
    b.quad2([B[0]! - px * w1, B[1]!, B[2]! - pz * w1], [C[0]! - px * 0.03, C[1]!, C[2]! - pz * 0.03], [C[0]! + px * 0.03, C[1]!, C[2]! + pz * 0.03], [B[0]! + px * w2, B[1]!, B[2]! + pz * w2], k % 2 ? PAL.palmB : PAL.leafDark);
  }
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * TAU + 0.4;
    if (fruit === PAL.banana) b.box(0.14, 0.24, 0.1, fruit, { x: x + Math.cos(a) * 0.15, y: y - 0.12, z: z + Math.sin(a) * 0.15, ry: a });
    else b.ico(0.1, fruit, { x: x + Math.cos(a) * 0.15, y: y - 0.08, z: z + Math.sin(a) * 0.15 });
  }
  b.pop();
}

function roundTree(b: Builder, rnd: Rnd, p: Place, blossom = false): void {
  b.push(p);
  const s = 0.85 + rnd() * 0.35;
  b.cyl(0.08 * s, 0.13 * s, 0.85 * s, 6, PAL.trunk);
  const [c1, c2, c3] = blossom ? [PAL.blossom, PAL.blossomLight, 0xe06f9f] : [PAL.leaf, PAL.leafLight, PAL.leafDark];
  b.ico(0.6 * s, c1, { y: 1.15 * s }, 1);
  b.ico(0.44 * s, c3, { x: 0.38 * s, y: 0.95 * s, z: 0.12 * s }, 1);
  b.ico(0.4 * s, c2, { x: -0.18 * s, y: 1.5 * s, z: -0.05 * s }, 1);
  b.pop();
}

function pine(b: Builder, rnd: Rnd, p: Place): void {
  b.push(p);
  const s = 0.85 + rnd() * 0.4;
  b.cyl(0.07, 0.1, 0.5 * s, 5, PAL.trunk);
  for (let i = 0; i < 3; i++) b.cone((0.62 - i * 0.15) * s, 0.75 * s, 7, i % 2 ? PAL.pineLight : PAL.pine, { y: (0.35 + i * 0.45) * s, ry: i * 0.4 });
  b.pop();
}

function deadTree(b: Builder, rnd: Rnd, p: Place): void {
  b.push(p);
  const c = 0x8a7a6a;
  b.beam([0, 0, 0], [0.1, 1.5, 0], 0.09, c, 5);
  for (let i = 0; i < 4; i++) {
    const a = rnd() * TAU, y = 0.7 + i * 0.22;
    b.beam([0.05, y, 0], [Math.cos(a) * 0.6, y + 0.4, Math.sin(a) * 0.6], 0.04, c, 4);
  }
  b.pop();
}

function bush(b: Builder, rnd: Rnd, p: Place): void {
  b.push(p);
  const c = rnd() < 0.5 ? PAL.leaf : PAL.leafDark;
  b.ico(0.32, c, { y: 0.2 }, 1);
  b.ico(0.24, PAL.leafLight, { x: 0.25, y: 0.16, z: 0.08 }, 0);
  if (rnd() < 0.5) for (let i = 0; i < 3; i++) b.box(0.06, 0.06, 0.06, rnd() < 0.5 ? 0xffffff : PAL.blossom, { x: (rnd() - 0.5) * 0.5, y: 0.42, z: (rnd() - 0.5) * 0.4 });
  b.pop();
}

function rockLump(b: Builder, rnd: Rnd, p: Place, r: number, mossy = false): void {
  // tảng đá tròn méo (khối 80 mặt), đỉnh sáng hoặc phủ rêu, chân tối
  const geo = new THREE.IcosahedronGeometry(r, 1);
  const sx = 0.85 + rnd() * 0.35, sz = 0.85 + rnd() * 0.35;
  b.addFn(geo, (n) => (n.y > 0.62 ? (mossy ? PAL.moss : PAL.rockLight) : n.y > 0.25 ? PAL.rockLight : n.y < -0.2 ? PAL.rockDark : PAL.rock), { ...p, sx: (p.sx ?? 1) * sx, sz: (p.sz ?? 1) * sz, ry: rnd() * 3 });
}

function lantern(b: Builder, p: Place, h = 1.0): void {
  b.push(p);
  b.cyl(0.04, 0.05, h, 5, PAL.woodDark);
  b.box(0.3, 0.04, 0.04, PAL.woodDark, { x: 0.1, y: h });
  b.box(0.15, 0.2, 0.15, PAL.lamp, { x: 0.2, y: h - 0.14 }, 1);
  b.pop();
}

function barrel(b: Builder, p: Place): void {
  lootInto(b, "crate", p);
}

function crate(b: Builder, p: Place): void {
  b.push(p);
  b.block(0.42, 0.42, 0.42, PAL.woodLight);
  b.block(0.44, 0.06, 0.44, PAL.wood, { y: 0.0 });
  b.block(0.44, 0.06, 0.44, PAL.wood, { y: 0.36 });
  b.box(0.06, 0.4, 0.44, PAL.wood, { y: 0.21 });
  b.pop();
}

/** Nhà: tường kem, mái dốc hai mái lợp từng hàng ngói, cửa, cửa sổ sáng ban đêm. Mặt tiền nhìn về +z. */
function house(b: Builder, p: Place, w: number, d: number, h: number, roof: number, roofDark: number, opts: { chimney?: boolean; wall?: number } = {}): void {
  b.push(p);
  const wall = opts.wall ?? PAL.wall;
  // mái: sống mái song song trục x; tường dựng tới đúng mặt mái để không hở
  const rh = 0.62 * Math.min(1.2, d), ex = w / 2 + 0.12, ez = d / 2 + 0.16, ey = h - 0.04;
  const yw = ey + rh * (1 - d / 2 / ez);
  b.block(w, yw, d, wall);
  b.block(w + 0.04, 0.14, d + 0.04, PAL.stoneDark);
  const rows = 4;
  for (const s of [1, -1]) {
    for (let i = 0; i < rows; i++) {
      const t0 = i / rows, t1 = (i + 1) / rows;
      const z0 = s * ez * (1 - t0), z1 = s * ez * (1 - t1);
      const y0 = ey + rh * t0, y1 = ey + rh * t1;
      const col = s === 1 ? (i % 2 ? roof : roofDark) : roofDark;
      if (s === 1) b.quad2([-ex, y0, z0], [ex, y0, z0], [ex, y1, z1], [-ex, y1, z1], col);
      else b.quad2([-ex, y0, z0], [-ex, y1, z1], [ex, y1, z1], [ex, y0, z0], col);
    }
  }
  // đầu hồi
  const ridge = ey + rh - 0.01;
  for (const s of [1, -1]) {
    const x = s * (w / 2);
    if (s === 1) b.tri([x, yw, d / 2], [x, yw, -d / 2], [x, ridge, 0], wall);
    else b.tri([x, yw, -d / 2], [x, yw, d / 2], [x, ridge, 0], wall);
  }
  b.block(0.3, 0.55, 0.05, PAL.woodDark, { y: 0.05, z: d / 2 + 0.01 });
  for (const x of [-w * 0.3, w * 0.3]) {
    if (Math.abs(x) < 0.3) continue;
    b.box(0.22, 0.2, 0.04, PAL.window, { x, y: h * 0.62, z: d / 2 + 0.02 }, 1);
    b.box(0.28, 0.04, 0.05, PAL.woodDark, { x, y: h * 0.62 - 0.13, z: d / 2 + 0.03 });
  }
  b.box(0.04, 0.2, 0.22, PAL.window, { x: w / 2 + 0.02, y: h * 0.62 }, 1);
  if (opts.chimney) b.block(0.2, 0.55, 0.2, PAL.stoneDark, { x: w * 0.25, y: ey + rh * 0.55, z: -d * 0.15 });
  b.pop();
}

function watchtower(b: Builder, p: Place): void {
  b.push(p);
  const H = 2.2;
  for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) b.beam([x * 0.38, 0, z * 0.38], [x * 0.3, H + 0.55, z * 0.3], 0.05, PAL.woodDark, 5);
  b.beam([-0.36, 0.5, 0.36], [0.33, 1.4, 0.33], 0.03, PAL.wood, 4);
  b.beam([0.36, 0.5, 0.36], [-0.33, 1.4, 0.33], 0.03, PAL.wood, 4);
  b.block(0.95, 0.08, 0.95, PAL.plank, { y: H });
  for (const z of [-0.45, 0.45]) b.box(0.95, 0.06, 0.04, PAL.wood, { y: H + 0.3, z });
  for (const x of [-0.45, 0.45]) b.box(0.04, 0.06, 0.95, PAL.wood, { x, y: H + 0.3 });
  b.cone(0.82, 0.55, 4, PAL.roofRed, { y: H + 0.55, ry: Math.PI / 4 });
  b.box(0.18, 0.22, 0.18, PAL.lamp, { y: H + 0.32 }, 1);
  b.pop();
}

function xMark(b: Builder, p: Place): void {
  b.push(p);
  b.box(0.85, 0.03, 0.16, PAL.red, { ry: Math.PI / 4 });
  b.box(0.85, 0.03, 0.16, PAL.red, { ry: -Math.PI / 4 });
  b.pop();
}

function flowers(b: Builder, rnd: Rnd, R: R, n: number, avoid: number[][]): void {
  const cols = [0xffffff, 0xffe066, PAL.blossom, 0xb18cff];
  for (let i = 0; i < n; i++) {
    const th = rnd() * TAU, k = Math.sqrt(rnd()) * 0.68;
    const [x, z] = at(R, th, k);
    if (avoid.some((a) => Math.hypot(a[0]! - x, a[1]! - z) < a[2]!)) continue;
    if (rnd() < 0.55) b.cone(0.05, 0.16, 3, rnd() < 0.5 ? PAL.grassLight : PAL.grassDeep, { x, y: TOP, z, ry: rnd() * 3 });
    else b.box(0.07, 0.07, 0.07, cols[Math.floor(rnd() * cols.length)]!, { x, y: TOP + 0.04, z });
  }
}

function beachBits(b: Builder, rnd: Rnd, R: R, n: number, avoidTh: number): void {
  for (let i = 0; i < n; i++) {
    const th = rnd() * TAU;
    if (Math.abs(((th - avoidTh + Math.PI * 3) % TAU) - Math.PI) < 0.35) continue;
    const [x, z] = at(R, th, 0.88 + rnd() * 0.05);
    const r = rnd();
    if (r < 0.35) rockLump(b, rnd, { x, y: 0.28, z }, 0.12 + rnd() * 0.1);
    else if (r < 0.6) b.box(0.1, 0.03, 0.1, rnd() < 0.5 ? 0xff9f80 : 0xffffff, { x, y: 0.3, z, ry: rnd() * 3 });
    else if (r < 0.75) b.beam([x - 0.25, 0.3, z], [x + 0.25, 0.32, z + (rnd() - 0.5) * 0.3], 0.05, 0x9c8266, 4);
  }
}

// ---------------- bến, bậc đá, đường mòn ----------------

function dockAndStairs(b: Builder, R: R, phi: number, opts: { lamp: boolean; props: boolean }): void {
  const edge = R(phi);
  const ux = Math.cos(phi), uz = Math.sin(phi);
  const ry = Math.PI / 2 - phi;
  // bậc đá dốc men theo vách, từ mép cỏ xuống bãi cát
  const steps = 7, yA = TOP - 0.05, yB = 0.42;
  for (let i = 0; i < steps; i++) {
    const r = edge * (0.785 + i * 0.019);
    const yTop = yA - (i * (yA - yB)) / (steps - 1);
    b.block(0.72, yTop - 0.15, 0.22, i % 2 ? PAL.stone : PAL.stoneDark, { x: ux * r, y: 0.15, z: uz * r, ry });
  }
  for (const s of [-1, 1]) {
    const tx = -uz * s * 0.42, tz = ux * s * 0.42;
    b.beam([ux * edge * 0.77 + tx, TOP + 0.1, uz * edge * 0.77 + tz], [ux * edge * 0.92 + tx, 0.5, uz * edge * 0.92 + tz], 0.05, PAL.stoneDark, 4);
  }
  // cầu tàu
  const r0 = edge * 0.9, r1 = edge + 2.7;
  const n = Math.round((r1 - r0) / 0.3);
  for (let i = 0; i < n; i++) {
    const r = r0 + (i + 0.5) * ((r1 - r0) / n);
    b.box(1.0, 0.07, 0.26, i % 2 ? PAL.iron : PAL.ironDark, { x: ux * r, y: 0.44, z: uz * r, ry });
  }
  // trạm cập cảng (không gian): sàn kim loại, trụ sắt, đèn dẫn đường xanh lơ dọc hai mép
  for (const s of [-1, 1]) {
    const tx = -uz * s * 0.46, tz = ux * s * 0.46;
    b.beam([ux * r0 + tx, 0.36, uz * r0 + tz], [ux * r1 + tx, 0.36, uz * r1 + tz], 0.05, PAL.ironDark, 4);
    for (let r = r0 + 0.5; r <= r1 + 0.01; r += 0.95) {
      b.cyl(0.065, 0.075, 0.95, 5, PAL.ironDark, { x: ux * r + tx, y: -0.4, z: uz * r + tz });
      b.box(0.08, 0.06, 0.08, PAL.plasma, { x: ux * r + tx, y: 0.5, z: uz * r + tz }, 2.2);
    }
  }
  // cọc buộc thuyền và đèn cuối bến
  for (const s of [-1, 1]) b.cyl(0.07, 0.08, 0.16, 6, PAL.ironDark, { x: ux * (r1 - 0.2) - uz * s * 0.33, y: 0.47, z: uz * (r1 - 0.2) + ux * s * 0.33 });
  if (opts.lamp) lantern(b, { x: ux * (r1 - 0.1) - uz * 0.46, y: 0.47, z: uz * (r1 - 0.1) + ux * 0.46, ry: -phi }, 0.95);
  if (opts.props) {
    barrel(b, { x: ux * (r0 + 0.5) + uz * 0.25, y: 0.47, z: uz * (r0 + 0.5) - ux * 0.25 });
    crate(b, { x: ux * (r0 + 0.95) + uz * 0.22, y: 0.47, z: uz * (r0 + 0.95) - ux * 0.22, ry: 0.3 });
  }
}

/** Đường mòn cát từ tâm đảo tới đầu bậc đá. */
function path(b: Builder, R: R, phi: number, fromK: number): void {
  const edge = R(phi);
  const ux = Math.cos(phi), uz = Math.sin(phi), px = -uz, pz = ux;
  const n = 6;
  for (let i = 0; i < n; i++) {
    const k0 = fromK + ((0.74 - fromK) * i) / n, k1 = fromK + ((0.74 - fromK) * (i + 1)) / n;
    const w0 = Math.sin(i * 1.7) * 0.15, w1 = Math.sin((i + 1) * 1.7) * 0.15;
    const c0 = [ux * edge * k0 + px * w0, TOP + 0.02, uz * edge * k0 + pz * w0];
    const c1 = [ux * edge * k1 + px * w1, TOP + 0.02, uz * edge * k1 + pz * w1];
    const hw = 0.4;
    b.quad([c0[0]! - px * hw, c0[1]!, c0[2]! - pz * hw], [c1[0]! - px * hw, c1[1]!, c1[2]! - pz * hw], [c1[0]! + px * hw, c1[1]!, c1[2]! + pz * hw], [c0[0]! + px * hw, c0[1]!, c0[2]! + pz * hw], i % 2 ? PAL.sandShade : PAL.sand);
  }
}

// ---------------- cột mốc ----------------

function skullRock(b: Builder, p: Place, s = 1, tint: number = PAL.bone, ears = false): void {
  // ngửa mặt lên ~17° để camera (cúi 56°) nhìn thấy hốc mắt
  b.push({ ...p, s: (p.s ?? 1) * s, rx: -0.3 });
  const shade = tint === PAL.bone ? PAL.boneShade : 0x9a9488;
  const col = (n: THREE.Vector3): number => (n.y < -0.2 ? shade : n.y > 0.5 ? tint : n.z > 0.2 ? tint : shade);
  b.addFn(new THREE.IcosahedronGeometry(1.25, 1), col, { y: 1.55, sx: 1.08, sy: 0.95, sz: 0.92 });
  // gò má, hàm, răng
  b.addFn(new THREE.IcosahedronGeometry(0.7, 1), col, { x: 0, y: 0.85, z: 0.35, sx: 1.25, sy: 0.75, sz: 0.9 });
  b.block(1.25, 0.42, 0.9, tint, { y: 0.0, z: 0.25 });
  for (let i = 0; i < 6; i++) b.block(0.14, 0.22, 0.08, PAL.bone, { x: -0.43 + i * 0.172, y: 0.38, z: 0.72 });
  b.block(1.2, 0.08, 0.05, PAL.socket, { y: 0.34, z: 0.7 });
  // hốc mắt, mũi
  for (const x of [-0.47, 0.47]) b.ico(0.43, PAL.socket, { x, y: 1.5, z: 1.0, sx: 1.0, sy: 1.1, sz: 0.6 }, 1);
  b.add(new THREE.ConeGeometry(0.2, 0.36, 3), PAL.socket, { y: 1.0, z: 1.12, rx: Math.PI });
  if (ears)
    for (const x of [-1.25, 1.25]) {
      b.add(new THREE.CylinderGeometry(0.42, 0.42, 0.14, 10), tint, { x, y: 1.7, z: -0.1, rz: Math.PI / 2 });
      b.add(new THREE.CylinderGeometry(0.26, 0.26, 0.16, 10), PAL.blossom, { x: x * 1.03, y: 1.7, z: -0.06, rz: Math.PI / 2 });
    }
  b.pop();
}

function turtle(b: Builder, p: Place): void {
  b.push(p);
  const shell = [0x4f8f3a, 0x6aa84a, 0x3f7a32, 0x88b85a];
  b.addFn(new THREE.IcosahedronGeometry(1.05, 1), (n, _c, f) => (n.y < 0 ? 0x5a6b3a : shell[f % shell.length]!), { y: 0.5, sx: 1.25, sy: 0.62, sz: 1.0 });
  b.cyl(1.32, 1.32, 0.14, 14, 0xc9b06a, { y: 0.38, sx: 1.0, sz: 0.82 });
  b.ico(0.38, 0x8fb85a, { y: 0.55, z: 1.15, sz: 1.2 }, 1);
  for (const x of [-0.16, 0.16]) b.box(0.07, 0.07, 0.04, PAL.black, { x, y: 0.66, z: 1.52 });
  for (const [x, z, a] of [[-1, 0.6, 0.6], [1, 0.6, -0.6], [-0.9, -0.6, -0.5], [0.9, -0.6, 0.5]] as const)
    b.box(0.75, 0.1, 0.34, 0x8fb85a, { x: x * 1.1, y: 0.35, z: z, ry: a });
  b.pop();
}

function ruinTower(b: Builder, rnd: Rnd, p: Place): void {
  b.push(p);
  for (let i = 0; i < 4; i++) {
    const y = i * 0.6;
    b.cyl(0.78 - i * 0.04, 0.8 - i * 0.04, 0.6, 9, i % 2 ? PAL.stone : PAL.stoneDark, { y });
  }
  for (let k = 0; k < 7; k++) {
    const a = (k / 7) * TAU;
    const hh = 0.2 + rnd() * 0.55;
    b.block(0.34, hh, 0.28, k % 2 ? PAL.stone : PAL.stoneDark, { x: Math.cos(a) * 0.6, y: 2.4, z: Math.sin(a) * 0.6, ry: -a });
  }
  for (const y of [0.8, 1.6]) b.box(0.1, 0.32, 0.05, PAL.socket, { y, z: 0.78 });
  b.block(0.5, 0.3, 0.4, PAL.stoneDark, { x: 1.1, y: 0, z: 0.5, ry: 0.5, rz: 0.15 });
  b.block(0.36, 0.22, 0.3, PAL.stone, { x: -0.9, y: 0, z: 0.8, ry: 1.2 });
  b.pop();
}

function bellTower(b: Builder, p: Place): void {
  b.push(p);
  const H = 2.3;
  for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) b.cyl(0.06, 0.07, H, 5, PAL.woodDark, { x: x * 0.5, z: z * 0.5 });
  b.box(1.15, 0.1, 0.12, PAL.wood, { y: H - 0.05, z: 0 });
  b.block(1.3, 0.08, 1.3, PAL.wood, { y: H });
  b.cone(1.0, 0.75, 4, PAL.roofRed, { y: H + 0.08, ry: Math.PI / 4 });
  b.block(1.2, 0.12, 1.2, PAL.stoneDark, {});
  b.pop();
}

function bell(): THREE.BufferGeometry {
  const b = new Builder();
  b.cyl(0.13, 0.36, 0.5, 10, PAL.gold, { y: -0.58 });
  b.cyl(0.39, 0.39, 0.06, 10, PAL.goldDark, { y: -0.62 });
  b.ico(0.08, PAL.goldDark, { y: -0.66 });
  b.cyl(0.03, 0.03, 0.1, 4, PAL.ironDark, { y: -0.1 });
  return b.build()!;
}

function gullSpire(b: Builder, rnd: Rnd, p: Place): void {
  b.push(p);
  const parts = [[0, 0.5, 0.9], [0.1, 1.45, 0.72], [-0.05, 2.25, 0.55], [0.05, 2.9, 0.4]] as const;
  for (const [x, y, r] of parts)
    b.addFn(new THREE.DodecahedronGeometry(r, 0), (n, _c, f) => (n.y > 0.5 ? (hash(f, 9) < 0.5 ? 0xf4f4ee : PAL.rockLight) : n.y < -0.3 ? PAL.rockDark : hash(f, 4) < 0.25 ? 0xe8e8e0 : PAL.rock), { x, y, z: 0, ry: rnd() * 3, sy: 1.15 });
  b.cyl(0.32, 0.26, 0.14, 8, PAL.strawDark, { x: 0.05, y: 3.28 });
  for (const x of [-0.08, 0.14]) {
    b.box(0.12, 0.1, 0.24, PAL.gull, { x, y: 3.45, z: 0.02 });
    b.box(0.05, 0.04, 0.08, PAL.beak, { x, y: 3.47, z: 0.16 });
  }
  b.pop();
}

function shipwreck(b: Builder, p: Place): void {
  b.push(p);
  for (let i = 0; i < 5; i++) {
    const z = -0.9 + i * 0.45;
    b.beam([-0.55, 0, z], [-0.62, 0.65 - Math.abs(i - 2) * 0.08, z], 0.05, PAL.woodDark, 4);
    b.beam([0.55, 0, z], [0.6, 0.55 - Math.abs(i - 2) * 0.08, z], 0.05, PAL.woodDark, 4);
  }
  b.box(1.15, 0.08, 2.0, PAL.wood, { y: 0.05 });
  b.box(0.08, 0.3, 1.6, PAL.woodLight, { x: -0.56, y: 0.22, rz: 0.15 });
  b.beam([0, 0.05, 0.3], [0.5, 1.3, -0.2], 0.06, PAL.woodDark, 5);
  b.pop();
}

function hammock(b: Builder, a: number[], c: number[]): void {
  const n = 6;
  const pts: number[][] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    pts.push([a[0]! + (c[0]! - a[0]!) * t, a[1]! + (c[1]! - a[1]!) * t - Math.sin(t * Math.PI) * 0.35, a[2]! + (c[2]! - a[2]!) * t]);
  }
  const dx = c[0]! - a[0]!, dz = c[2]! - a[2]!, L = Math.hypot(dx, dz) || 1;
  const px = (-dz / L) * 0.22, pz = (dx / L) * 0.22;
  for (let i = 0; i < n; i++) {
    const p0 = pts[i]!, p1 = pts[i + 1]!;
    b.quad2([p0[0]! - px, p0[1]!, p0[2]! - pz], [p1[0]! - px, p1[1]!, p1[2]! - pz], [p1[0]! + px, p1[1]!, p1[2]! + pz], [p0[0]! + px, p0[1]!, p0[2]! + pz], i % 2 ? PAL.red : PAL.cream);
  }
}

// ---------------- đặt đồ trên mặt đảo ----------------

class Spots {
  private taken: number[][] = [];
  constructor(private R: R, private rnd: Rnd) {}
  block(x: number, z: number, r: number): void {
    this.taken.push([x, z, r]);
  }
  /** Tìm chỗ trống trên mặt cỏ (kMax: tỉ lệ bán kính bờ tối đa). */
  find(r: number, kMin = 0, kMax = 0.62, tries = 40): [number, number] | null {
    for (let i = 0; i < tries; i++) {
      const th = this.rnd() * TAU, k = kMin + Math.sqrt(this.rnd()) * (kMax - kMin);
      const [x, z] = at(this.R, th, k);
      if (this.taken.some((t) => Math.hypot(t[0]! - x, t[1]! - z) < t[2]! + r)) continue;
      this.taken.push([x, z, r]);
      return [x, z];
    }
    return null;
  }
  get list(): number[][] {
    return this.taken;
  }
}

/** Góc đặt cột mốc: xa bến, ưu tiên phía sau đảo (−z, xa camera) để không che bến và tàu. */
function backAngle(phi: number): number {
  let best = 0, bestS = -1e9;
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * TAU;
    const away = Math.abs(((a - phi + Math.PI * 3) % TAU) - Math.PI);
    const s = away * 1.0 - Math.sin(a) * 1.2;
    if (s > bestS) {
      bestS = s;
      best = a;
    }
  }
  return best;
}

// ---------------- dựng đảo ----------------

/** Cấp công trình Hang ổ (lò rèn, xưởng tàu, quán rượu, bến cảng, hải đăng) để dựng đúng những gì đã xây. */
export type HomeLevels = Partial<Record<"forge" | "shipyard" | "tavern" | "harbor" | "lighthouse", number>>;

export function makeIsland(I: Island, home: HomeLevels = {}): IslandModel {
  const g = new THREE.Group();
  g.position.set(I.x, 0, I.z);
  const R = shapeOf(I);
  const rnd = rng(I.id * 7919 + 17 + Math.round(I.pa * 1000));
  const b = new Builder();
  const model: IslandModel = { group: g, setChests: () => {}, setGold: () => {}, update: () => {} };
  const anim: ((t: number) => void)[] = [];

  if (I.kind === "rock") {
    terrain(b, R, [{ k: 1.02, y: -0.08 }, { k: 0.9, y: 0.1 }, { k: 0.74, y: 0.18 }], (band, s) => (band === 0 ? PAL.sandWet : hash(s, band) < 0.3 ? PAL.sandShade : PAL.sand), { y: 0.2, color: () => PAL.sand }, 28);
    const n = 2 + Math.floor(rnd() * 2);
    rockLump(b, rnd, { y: I.r * 0.28, sy: 1.25 + rnd() * 0.35 }, I.r * 0.52, true);
    for (let i = 0; i < n; i++) {
      const th = rnd() * TAU;
      const [x, z] = at(R, th, 0.48);
      rockLump(b, rnd, { x, y: I.r * 0.12, z }, I.r * (0.22 + rnd() * 0.12), rnd() < 0.5);
    }
    beachBits(b, rnd, R, 6, 99);
    g.add(mesh(b));
    return model;
  }

  terrain(b, R, ISLAND_RINGS, cliffColor, { y: TOP, color: grassColor });
  const phi = I.dockAngle;
  dockAndStairs(b, R, phi, { lamp: true, props: true });
  path(b, R, phi, I.kind === "home" ? 0.15 : 0.3);
  const spots = new Spots(R, rnd);
  // giữ trống lối đi và đầu bậc
  for (let k = 0.15; k <= 0.8; k += 0.13) {
    const [x, z] = at(R, phi, k);
    spots.block(x, z, 0.55);
  }
  beachBits(b, rnd, R, 14, phi);

  if (I.kind === "home") {
    buildHome(b, g, I, R, rnd, spots, model, anim, home);
  } else {
    buildTreasure(b, g, I, R, rnd, spots, model, anim);
  }
  for (let i = 0; i < 7; i++) {
    const th = rnd() * TAU, k = 0.12 + rnd() * 0.38;
    const [x, z] = at(R, th, k);
    patch(b, rnd, x, TOP + 0.006 + i * 0.0015, z, 0.35 + rnd() * 0.4, i % 3 === 0 ? PAL.grassLight : PAL.grassDark);
  }
  flowers(b, rnd, R, 80, spots.list);
  g.add(mesh(b));
  model.update = (t) => {
    for (const f of anim) f(t);
  };
  return model;
}

function mesh(b: Builder): THREE.Mesh {
  const m = new THREE.Mesh(b.build()!, litMaterial());
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

function buildHome(b: Builder, g: THREE.Group, I: Island, R: R, rnd: Rnd, spots: Spots, model: IslandModel, anim: ((t: number) => void)[], home: HomeLevels): void {
  // tảng đá đầu lâu trên một gò đất ở phía sau, nhìn về bến (về phía camera)
  const [sx, sz] = at(R, -Math.PI / 2, 0.42);
  const HH = 0.55;
  hill(b, sx, sz + 0.2, 2.05, HH, 3);
  skullRock(b, { x: sx, y: TOP + HH - 0.05, z: sz - 0.2 }, 1.0);
  spots.block(sx, sz + 0.2, 2.2);
  // quán rượu, lán, chòi canh
  const [hx, hz] = at(R, Math.PI * 0.95, 0.45);
  house(b, { x: hx, y: TOP, z: hz, ry: 0.25 }, 1.5, 1.15, 0.95, PAL.roofRed, PAL.roofRedDark, { chimney: true });
  spots.block(hx, hz, 1.1);
  const [ax, az] = at(R, -0.15, 0.5);
  house(b, { x: ax, y: TOP, z: az, ry: -0.35 }, 1.1, 0.9, 0.8, PAL.roofTeal, PAL.roofTealDark);
  spots.block(ax, az, 0.9);
  const [tx, tz] = at(R, Math.PI * 0.3, 0.6);
  if ((home.lighthouse ?? 0) >= 1) lighthouse(b, { x: tx, y: TOP, z: tz }, home.lighthouse ?? 1);
  else watchtower(b, { x: tx, y: TOP, z: tz });
  spots.block(tx, tz, 0.8);
  // lò rèn sau lán: lò lửa, đe, giá vũ khí (cấp 2), ống khói bốc lửa vàng (cấp 3)
  const [ox, oz] = at(R, -0.78, 0.7);
  forge(b, { x: ox, y: TOP, z: oz, ry: -0.6 }, home.forge ?? 1);
  spots.block(ox, oz, 0.9);
  // quán rượu cấp 2: dây đèn lồng; cấp 3: bàn thùng gỗ ngoài sân
  if ((home.tavern ?? 1) >= 2) {
    const [qx, qz] = at(R, Math.PI * 0.82, 0.3);
    b.cyl(0.04, 0.05, 1.3, 5, PAL.woodDark, { x: qx, y: TOP, z: qz });
    for (let i = 0; i < 5; i++) {
      const k = (i + 0.5) / 5;
      b.box(0.1, 0.12, 0.1, i % 2 ? PAL.lamp : PAL.ruby, { x: hx + (qx - hx) * k, y: TOP + 1.25 - Math.sin(k * Math.PI) * 0.22, z: hz + 0.35 + (qz - hz - 0.35) * k }, 1);
    }
  }
  if ((home.tavern ?? 1) >= 3)
    for (const [dx, dz] of [[-0.9, 1.1], [0.1, 1.35]] as [number, number][]) {
      lootInto(b, "crate", { x: hx + dx, y: TOP, z: hz + dz });
      for (const s of [-1, 1]) b.cyl(0.09, 0.09, 0.22, 6, PAL.wood, { x: hx + dx + s * 0.38, y: TOP, z: hz + dz + 0.1 });
    }
  // cột cờ cạnh đầu lâu, cờ bay (mesh riêng để phất phơ)
  const fx = sx + 1.5, fz = sz - 0.1;
  b.cyl(0.05, 0.06, 3.6, 5, PAL.woodDark, { x: fx, y: TOP + HH, z: fz });
  const fb = new Builder();
  flag(fb, 1.0, 0.68, ["kkkkkkk", "kkwwwkk", "kwkwkwk", "kkwwwkk", "kwkkkwk"], { k: PAL.black, w: PAL.bone });
  const fl = new THREE.Mesh(fb.build()!, litMaterial());
  fl.castShadow = true;
  fl.position.set(fx, TOP + HH + 3.55, fz);
  g.add(fl);
  // cờ bay về phía phải (ra xa đầu lâu)
  anim.push((t) => (fl.rotation.y = Math.PI + Math.sin(t * 2.6) * 0.22 + Math.sin(t * 7.1) * 0.05));
  // đèn dọc đường, thùng gỗ, cây
  for (const k of [0.32, 0.6]) {
    const [lx, lz] = at(R, Math.PI / 2 + 0.22, k);
    lantern(b, { x: lx, y: TOP, z: lz });
  }
  const [cx, cz] = at(R, Math.PI / 2 + 0.7, 0.56);
  barrel(b, { x: cx, y: TOP, z: cz });
  barrel(b, { x: cx + 0.45, y: TOP, z: cz - 0.1 });
  crate(b, { x: cx + 0.2, y: TOP, z: cz + 0.4, ry: 0.4 });
  spots.block(cx, cz, 0.8);
  for (let i = 0; i < 3; i++) {
    const s = spots.find(0.75, 0.2, 0.66);
    if (s) palm(b, rnd, { x: s[0], y: TOP, z: s[1] }, 1.9 + rnd() * 0.4);
  }
  for (let i = 0; i < 3; i++) {
    const s = spots.find(0.45, 0.2, 0.68);
    if (s) bush(b, rnd, { x: s[0], y: TOP, z: s[1] });
  }
  // phao đỏ trắng hai bên lối vào bến
  for (const s of [-1, 1]) {
    const e = R(I.dockAngle) + 2.4;
    const bx = Math.cos(I.dockAngle) * e - Math.sin(I.dockAngle) * s * 2.2, bz = Math.sin(I.dockAngle) * e + Math.cos(I.dockAngle) * s * 2.2;
    b.cyl(0.22, 0.26, 0.4, 8, PAL.red, { x: bx, y: -0.1, z: bz });
    b.cyl(0.2, 0.22, 0.14, 8, PAL.white, { x: bx, y: 0.3, z: bz });
    b.box(0.1, 0.12, 0.1, PAL.lamp, { x: bx, y: 0.5, z: bz }, 1);
  }
  // xưởng tàu trên bãi: cấp 1 thuyền nhỏ và giá cưa; cấp 2 khung sườn tàu lớn trên đường trượt, cần cẩu
  const [rx, rz] = at(R, Math.PI * 0.72, 0.9);
  if ((home.shipyard ?? 1) >= 2) shipFrame(b, { x: rx, y: 0.3, z: rz, ry: 0.85 });
  else {
    b.push({ x: rx, y: 0.28, z: rz, ry: 0.8, rz: 0.12 });
    b.block(0.55, 0.18, 1.1, PAL.wood);
    b.block(0.45, 0.04, 0.95, PAL.plank, { y: 0.15 });
    b.box(0.04, 0.04, 0.9, PAL.woodLight, { x: 0.2, y: 0.3, ry: 0.1 });
    b.pop();
    for (const s of [-1, 1]) b.beam([rx - 0.9 + s * 0.2, 0.3, rz - 0.6], [rx - 0.9 + s * 0.2, 0.62, rz - 0.6], 0.04, PAL.woodDark, 4);
    b.box(0.6, 0.06, 0.12, PAL.plank, { x: rx - 0.9, y: 0.64, z: rz - 0.6 });
  }
  // bến cảng mở rộng: cầu tàu thứ hai; cấp 2 thêm cần cẩu và hàng chất đống
  if ((home.harbor ?? 0) >= 1) pier(b, R, I.dockAngle + 0.62, home.harbor ?? 1);

  // đống vàng trước miệng đầu lâu: lớn dần theo số vàng đã cất
  const pileAt = { x: sx, z: sz + 1.05 };
  const PY = TOP + HH + 0.02;
  let level = -1, pile: THREE.Mesh | null = null;
  model.setGold = (gold: number) => {
    const L = Math.min(9, Math.floor(gold / 120));
    if (L === level) return;
    level = L;
    if (pile) {
      g.remove(pile);
      pile.geometry.dispose();
    }
    const pb = new Builder();
    const r0 = 0.28 + L * 0.06;
    pb.cone(r0, 0.16 + L * 0.05, 9, PAL.gold, { x: pileAt.x, y: PY, z: pileAt.z });
    pb.cone(r0 * 0.6, 0.1 + L * 0.04, 7, PAL.goldDark, { x: pileAt.x + r0 * 0.5, y: PY, z: pileAt.z + 0.1 });
    const pr = rng(7);
    for (let i = 0; i < 4 + L * 2; i++) {
      const a = pr() * TAU, d = r0 * (0.6 + pr() * 0.7);
      pb.cyl(0.07, 0.07, 0.025, 6, pr() < 0.8 ? PAL.gold : PAL.goldDark, { x: pileAt.x + Math.cos(a) * d, y: PY + 0.01, z: pileAt.z + Math.sin(a) * d * 0.8 });
    }
    for (let i = 0; i < Math.min(3, Math.floor(L / 2)); i++) lootInto(pb, "chest", { x: pileAt.x - 0.75 + i * 0.6, y: PY, z: pileAt.z - 0.25 + (i % 2) * 0.15, ry: (i - 1) * 0.3 });
    if (L >= 3) pb.ico(0.09, PAL.gem, { x: pileAt.x, y: PY + 0.2 + L * 0.05, z: pileAt.z }, 0);
    if (L >= 5) pb.ico(0.09, PAL.ruby, { x: pileAt.x + 0.2, y: PY + 0.12 + L * 0.04, z: pileAt.z + 0.1 }, 0);
    pile = mesh(pb);
    g.add(pile);
  };
  model.setGold(0);
}

/** Hải đăng sọc đỏ trắng, ban công, buồng đèn sáng ban đêm. Cấp 2 cao hơn, đèn lớn hơn. */
function lighthouse(b: Builder, p: Place, level: number): void {
  b.push(p);
  const H = level >= 2 ? 3.4 : 2.6;
  const n = level >= 2 ? 5 : 4;
  for (let i = 0; i < n; i++) {
    const y0 = (i / n) * H, y1 = ((i + 1) / n) * H;
    const r0 = 0.55 - (i / n) * 0.18, r1 = 0.55 - ((i + 1) / n) * 0.18;
    b.cyl(r1, r0, y1 - y0, 10, i % 2 ? PAL.red : PAL.white, { y: y0 });
  }
  b.box(0.22, 0.32, 0.05, PAL.woodDark, { y: 0.16, z: 0.52 });
  b.cyl(0.55, 0.55, 0.08, 10, PAL.ironDark, { y: H });
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU;
    b.box(0.04, 0.22, 0.04, PAL.ironDark, { x: Math.cos(a) * 0.5, y: H + 0.15, z: Math.sin(a) * 0.5 });
  }
  b.cyl(0.3, 0.3, 0.45, 8, PAL.lamp, { y: H + 0.08 }, 1);
  b.cone(0.42, 0.42, 8, PAL.roofRed, { y: H + 0.53 });
  b.pop();
}

/** Lò rèn: lò đá miệng lửa, đe sắt, thùng nước; cấp 2 giá vũ khí; cấp 3 ống khói cao viền vàng. */
function forge(b: Builder, p: Place, level: number): void {
  b.push(p);
  b.block(0.9, 0.75, 0.7, PAL.stoneDark);
  b.block(0.96, 0.08, 0.76, PAL.stone, { y: 0.75 });
  b.box(0.42, 0.3, 0.04, 0xff7a2a, { y: 0.3, z: 0.36 }, 1.6);
  b.block(0.3, level >= 3 ? 1.4 : 0.9, 0.3, PAL.stone, { x: -0.22, y: 0.8, z: -0.12 });
  if (level >= 3) b.block(0.36, 0.08, 0.36, PAL.gold, { x: -0.22, y: 2.2, z: -0.12 });
  // đe và búa
  b.block(0.2, 0.25, 0.16, PAL.woodDark, { x: 0.85, z: 0.25 });
  b.block(0.4, 0.13, 0.18, PAL.iron, { x: 0.85, y: 0.25, z: 0.25 });
  b.box(0.06, 0.06, 0.3, PAL.woodDark, { x: 0.8, y: 0.42, z: 0.25, ry: 0.5 });
  lootInto(b, "crate", { x: -0.75, z: 0.35 });
  if (level >= 2) {
    b.block(0.06, 0.7, 0.06, PAL.woodDark, { x: 1.25, z: -0.3 });
    b.block(0.06, 0.7, 0.06, PAL.woodDark, { x: 1.25, z: 0.35 });
    b.box(0.06, 0.06, 0.7, PAL.woodDark, { x: 1.25, y: 0.62, z: 0.02 });
    for (let i = 0; i < 3; i++) b.box(0.05, 0.55, 0.05, PAL.iron, { x: 1.2, y: 0.35, z: -0.18 + i * 0.2, rx: 0.15 });
  }
  b.pop();
}

/** Khung sườn tàu lớn đang đóng trên đường trượt gỗ, cạnh cần cẩu. */
function shipFrame(b: Builder, p: Place): void {
  b.push(p);
  b.block(0.9, 0.06, 2.6, PAL.plankDark);
  b.box(0.08, 0.12, 2.5, PAL.woodDark, { y: 0.25 });
  for (let i = 0; i < 6; i++) {
    const z = -1.05 + i * 0.42, w = 0.5 - Math.abs(i - 2.5) * 0.06;
    for (const s of [-1, 1]) b.beam([0, 0.25, z], [s * w, 0.85, z], 0.035, PAL.wood, 4);
  }
  b.box(0.06, 0.06, 2.3, PAL.woodLight, { y: 0.85, x: 0.42 });
  b.box(0.06, 0.06, 2.3, PAL.woodLight, { y: 0.85, x: -0.42 });
  // cần cẩu gỗ
  b.beam([0.9, 0, -0.9], [0.9, 2.1, -0.9], 0.06, PAL.woodDark, 5);
  b.beam([0.9, 2.0, -0.9], [0.1, 2.25, -0.2], 0.04, PAL.woodDark, 4);
  b.beam([0.12, 2.22, -0.22], [0.12, 1.3, -0.22], 0.015, PAL.straw, 3);
  lootInto(b, "crate", { x: 0.12, y: 1.05, z: -0.22, s: 0.6 });
  b.pop();
}

/** Cầu tàu phụ của Bến cảng mở rộng; cấp 2 có cần cẩu và hàng chất đống. */
function pier(b: Builder, R: R, phi: number, level: number): void {
  const edge = R(phi);
  const ux = Math.cos(phi), uz = Math.sin(phi);
  const ry = Math.PI / 2 - phi;
  const r0 = edge * 0.92, r1 = edge + 2.2;
  const n = Math.round((r1 - r0) / 0.3);
  for (let i = 0; i < n; i++) {
    const r = r0 + (i + 0.5) * ((r1 - r0) / n);
    b.box(0.8, 0.07, 0.26, i % 2 ? PAL.iron : PAL.ironDark, { x: ux * r, y: 0.44, z: uz * r, ry });
  }
  for (const s of [-1, 1]) {
    const tx = -uz * s * 0.36, tz = ux * s * 0.36;
    for (let r = r0 + 0.4; r <= r1 + 0.01; r += 0.9) {
      b.cyl(0.06, 0.07, 0.95, 5, PAL.ironDark, { x: ux * r + tx, y: -0.4, z: uz * r + tz });
      b.box(0.07, 0.05, 0.07, PAL.plasma, { x: ux * r + tx, y: 0.5, z: uz * r + tz }, 2.2);
    }
  }
  const ex = ux * (r1 - 0.35), ez = uz * (r1 - 0.35);
  lootInto(b, "chest", { x: ex, y: 0.47, z: ez, ry });
  if (level >= 2) {
    lootInto(b, "ironbox", { x: ux * (r0 + 0.6), y: 0.47, z: uz * (r0 + 0.6), ry });
    lootInto(b, "crate", { x: ux * (r0 + 0.6) - uz * 0.05, y: 0.83, z: uz * (r0 + 0.6) + ux * 0.05, ry });
    const cx = ux * (r1 - 0.9) + uz * 0.3, cz = uz * (r1 - 0.9) - ux * 0.3;
    b.beam([cx, 0.47, cz], [cx, 2.2, cz], 0.06, PAL.woodDark, 5);
    b.beam([cx, 2.1, cz], [cx + ux * 0.9, 2.3, cz + uz * 0.9], 0.04, PAL.woodDark, 4);
    b.beam([cx + ux * 0.88, 2.28, cz + uz * 0.88], [cx + ux * 0.88, 1.2, cz + uz * 0.88], 0.015, PAL.straw, 3);
    lootInto(b, "crate", { x: cx + ux * 0.88, y: 0.95, z: cz + uz * 0.88, s: 0.6 });
  }
}

function buildTreasure(b: Builder, g: THREE.Group, I: Island, R: R, rnd: Rnd, spots: Spots, model: IslandModel, anim: ((t: number) => void)[]): void {
  const phi = I.dockAngle;
  const la = backAngle(phi);
  const [lx, lz] = at(R, la, I.theme === 3 ? 0.4 : 0.36);
  // cột mốc quay mặt về phía camera (nam, +z), nghiêng nhẹ về tâm đảo để không quay lưng ra biển
  const toCenter = -la + Math.PI / 2 + Math.PI;
  const dc = Math.atan2(Math.sin(toCenter), Math.cos(toCenter));
  const face = Math.max(-0.6, Math.min(0.6, dc));
  const treeKind = I.theme;
  // cột mốc đứng trên gò đất (trừ Đảo Dừa: rừng dừa trên bãi bằng)
  const HH = I.theme === 0 ? 0 : 0.5;
  const hr = [0, 1.55, 1.75, 1.45, 1.3, 1.35][I.theme] ?? 1.4;
  if (HH) hill(b, lx, lz, hr, HH, I.id + 1);
  const ly = TOP + HH;
  switch (I.theme) {
    case 0: {
      // Đảo Dừa: rừng dừa, võng, chòi lá, đống dừa
      const [hx, hz] = at(R, la + 0.9, 0.42);
      house(b, { x: hx, y: TOP, z: hz, ry: rnd() * 0.6 - 0.3 }, 1.0, 0.85, 0.7, PAL.straw, PAL.strawDark, { wall: PAL.woodLight });
      spots.block(hx, hz, 0.9);
      const p1 = at(R, la - 0.35, 0.45), p2 = at(R, la + 0.2, 0.47);
      palm(b, rnd, { x: p1[0], y: TOP, z: p1[1] }, 2.1);
      palm(b, rnd, { x: p2[0], y: TOP, z: p2[1] }, 2.0);
      hammock(b, [p1[0], TOP + 1.0, p1[1]], [p2[0], TOP + 1.0, p2[1]]);
      spots.block(p1[0], p1[1], 0.6);
      spots.block(p2[0], p2[1], 0.6);
      for (let i = 0; i < 6; i++) b.ico(0.12, PAL.coconut, { x: lx + (rnd() - 0.5) * 0.5, y: TOP + 0.1 + (i > 3 ? 0.15 : 0), z: lz + (rnd() - 0.5) * 0.4 });
      break;
    }
    case 1:
      // Đảo Sọ Khỉ: đầu lâu khỉ tai tròn, chuối
      skullRock(b, { x: lx, y: ly - 0.05, z: lz, ry: face }, 0.8, 0xd9d2bf, true);
      spots.block(lx, lz, hr + 0.2);
      break;
    case 2:
      // Vịnh Rùa: tảng đá rùa khổng lồ
      turtle(b, { x: lx, y: ly, z: lz, ry: face });
      spots.block(lx, lz, hr + 0.2);
      break;
    case 3: {
      // Đảo Bão: tháp đèn đổ nát, cây chết, xác tàu trên bãi
      ruinTower(b, rnd, { x: lx, y: ly, z: lz });
      spots.block(lx, lz, hr + 0.2);
      const [wx, wz] = at(R, la + 1.4, 0.88);
      shipwreck(b, { x: wx, y: 0.25, z: wz, ry: -la - 1.0, rz: 0.2 });
      break;
    }
    case 4: {
      // Đảo Chuông: tháp chuông, chuông vàng đung đưa, nhà nguyện mái xanh
      bellTower(b, { x: lx, y: ly, z: lz, ry: face });
      spots.block(lx, lz, hr + 0.2);
      const bl = new THREE.Mesh(bell(), litMaterial());
      bl.castShadow = true;
      bl.position.set(lx, ly + 2.25, lz);
      bl.rotation.order = "YXZ";
      bl.rotation.y = face;
      g.add(bl);
      anim.push((t) => (bl.rotation.x = Math.sin(t * 1.6) * 0.32));
      const [hx, hz] = at(R, la + 1.0, 0.42);
      house(b, { x: hx, y: TOP, z: hz, ry: rnd() * 0.4 - 0.2 }, 1.2, 0.9, 0.85, PAL.roofBlue, PAL.roofBlueDark);
      spots.block(hx, hz, 1.0);
      break;
    }
    default:
      // Mũi Hải Âu: cột đá cao, tổ chim
      gullSpire(b, rnd, { x: lx, y: ly - 0.1, z: lz });
      spots.block(lx, lz, hr + 0.2);
      break;
  }

  // dấu X
  const xs = spots.find(0.5, 0.1, 0.4);
  if (xs) xMark(b, { x: xs[0], y: TOP + 0.02, z: xs[1] });

  // cây theo chủ đề
  const nTrees = treeKind === 0 ? 7 : 6;
  for (let i = 0; i < nTrees; i++) {
    const s = spots.find(treeKind === 0 ? 0.7 : 0.6, 0.15, 0.64);
    if (!s) continue;
    const p = { x: s[0], y: TOP, z: s[1] };
    if (treeKind === 0) palm(b, rnd, p, 1.8 + rnd() * 0.5);
    else if (treeKind === 1) i % 2 ? palm(b, rnd, p, 1.8, PAL.banana) : roundTree(b, rnd, p);
    else if (treeKind === 2) i % 2 ? roundTree(b, rnd, p, true) : palm(b, rnd, p, 1.9);
    else if (treeKind === 3) i % 2 ? deadTree(b, rnd, p) : pine(b, rnd, p);
    else if (treeKind === 4) roundTree(b, rnd, p, i % 3 === 0);
    else pine(b, rnd, p);
  }
  for (let i = 0; i < 5; i++) {
    const s = spots.find(0.4, 0.2, 0.7);
    if (s) treeKind === 3 && i % 2 ? rockLump(b, rnd, { x: s[0], y: TOP + 0.1, z: s[1] }, 0.25) : bush(b, rnd, { x: s[0], y: TOP, z: s[1] });
  }

  // đống rương ở đầu bậc đá; dựng lại khi số rương đổi
  const [cx, cz] = at(R, phi + 0.38, 0.55);
  spots.block(cx, cz, 0.8);
  let count = -1, pile: THREE.Mesh | null = null;
  model.setChests = (n: number) => {
    if (n === count) return;
    count = n;
    if (pile) {
      g.remove(pile);
      pile.geometry.dispose();
      pile = null;
    }
    if (n <= 0) return;
    const pb = new Builder();
    for (let i = 0; i < n; i++) lootInto(pb, "chest", { x: cx + (i % 2) * 0.66 - 0.33, y: TOP + Math.floor(i / 2) * 0.44, z: cz, ry: -phi + Math.PI / 2 + ((i * 3) % 5) * 0.05 });
    pile = mesh(pb);
    g.add(pile);
  };
  model.setChests(I.chests);
}
