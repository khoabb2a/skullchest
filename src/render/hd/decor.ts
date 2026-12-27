import * as THREE from "three";
import type { LootKind } from "../../data/types";
import { rng, type Builder, type Place } from "../builder";
import { PAL, type PlanetPal } from "../palette";
import { shade } from "./hullhd";
import { K } from "./kinds";
import { boulder, weldNormals } from "./shapes";

// Đồ vật dựng riêng cho chế độ nét cao: đầu lâu đá tạc bằng hàm khoảng cách, mô-đun ở, đầu súng, rương và hàng hoá, đồ rải
// trên hành tinh, vạch sơn và lan can trạm. Chỗ đặt và kích thước giữ như bản pixel để khớp với lõi game.

const TAU = Math.PI * 2;

// ---------------- đầu lâu ----------------

type P3 = [number, number, number];
const ell = (x: number, y: number, z: number, c: P3, r: P3): number => {
  const a = (x - c[0]) / r[0], b = (y - c[1]) / r[1], d = (z - c[2]) / r[2], k = Math.hypot(a, b, d);
  return (k - 1) * Math.min(r[0], r[1], r[2]) * (0.6 + 0.4 * Math.min(1, k));
};
const smin = (a: number, b: number, k: number): number => {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
};
const smax = (a: number, b: number, k: number): number => -smin(-a, -b, k);

function skullField(x: number, y: number, z: number): number {
  const s = Math.abs(x);
  let d = ell(x, y, z, [0, 0.42, -0.14], [1.0, 0.92, 1.14]);
  d = smin(d, ell(x, y, z, [0, -0.08, 0.42], [0.7, 0.66, 0.62]), 0.3);
  d = smin(d, ell(s, y, z, [0.6, -0.12, 0.5], [0.26, 0.2, 0.34]), 0.2); // gò má
  d = smin(d, ell(s, y, z, [0.34, 0.36, 0.86], [0.42, 0.13, 0.2]), 0.16); // gờ mày
  d = smin(d, ell(x, y, z, [0, -0.6, 0.52], [0.46, 0.34, 0.42]), 0.22); // hàm trên
  d = smax(d, -ell(s, y, z, [0.37, 0.07, 0.98], [0.27, 0.25, 0.42]), 0.1); // hốc mắt
  d = smax(d, -ell(s, y, z, [0.075, -0.24, 1.08], [0.09, 0.17, 0.24]), 0.05); // hốc mũi
  d = smax(d, -ell(s, y, z, [1.16, 0.12, 0.36], [0.3, 0.42, 0.44]), 0.3); // thái dương lõm
  return d;
}

interface SkullData {
  pos: Float32Array;
  nor: Float32Array;
  col: Float32Array;
  mat: Float32Array;
}
const skullData = new Map<number, SkullData>();

/** detail: độ mịn của lưới (đầu lâu khổng lồ 20, đầu lâu nhỏ trên nóc nhà 11). */
function skullMesh(detail: number): SkullData {
  const had = skullData.get(detail);
  if (had) return had;
  const g = new THREE.IcosahedronGeometry(1, detail), p = g.attributes.position as THREE.BufferAttribute, n = p.count;
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3), mat = new Float32Array(n).fill(K.bone);
  const bone = new THREE.Color(0xf0e6cc), dark = new THREE.Color(0x120d18), stain = new THREE.Color(0x9a8a6c), c = new THREE.Color();
  for (let i = 0; i < n; i++) {
    const dx = p.getX(i), dy = p.getY(i), dz = p.getZ(i);
    let t = 2.2;
    for (let k = 0; k < 26; k++) {
      const d = skullField(dx * t, dy * t, 0.1 + dz * t);
      if (d < 0.0015) break;
      t -= d * 0.9;
      if (t < 0.15) break;
    }
    const x = dx * t, y = dy * t, z = 0.1 + dz * t, e = 0.012, f = skullField(x, y, z);
    const nx = skullField(x + e, y, z) - f, ny = skullField(x, y + e, z) - f, nz = skullField(x, y, z + e) - f, l = Math.hypot(nx, ny, nz) || 1;
    pos.set([x, y, z], i * 3);
    nor.set([nx / l, ny / l, nz / l], i * 3);
    const s = Math.abs(x), eye = ell(s, y, z, [0.37, 0.07, 0.94], [0.29, 0.27, 0.46]), nose = ell(s, y, z, [0.075, -0.24, 1.08], [0.1, 0.18, 0.26]), h = Math.max(0, 1 - Math.min(Math.abs(Math.min(eye, 0.2)), 1));
    c.copy(bone).lerp(stain, Math.max(0, Math.min(0.75, 0.55 - y * 0.55)) * (0.5 + 0.5 * h));
    c.lerp(dark, Math.max(0, Math.min(1, (0.045 - Math.min(eye, nose)) / 0.09)));
    col.set([c.r, c.g, c.b], i * 3);
  }
  g.dispose();
  const out = { pos, nor, col, mat };
  skullData.set(detail, out);
  return out;
}

/** Đầu lâu đá khổng lồ, mắt rực; gốc ở chân, cao ~2,6 (như khối cũ). eye: màu mắt. */
export function skullHd(b: Builder, p: Place, s: number, eye: number, ears: boolean): void {
  b.push({ ...p, s: (p.s ?? 1) * s, rx: -0.22 });
  b.push({ y: 1.5, s: 1.22 });
  const M = skullMesh(s < 0.8 ? 11 : 20);
  b.addRaw(M.pos, M.nor, M.col, M.mat);
  for (const x of [-0.37, 0.37]) {
    b.ico(0.12, eye, { x, y: 0.07, z: 0.76 }, 1, 2.2);
    b.ico(0.05, 0xffffff, { x, y: 0.08, z: 0.86 }, 1, 3);
  }
  // hàng răng
  for (let i = 0; i < 7; i++) {
    const u = (i - 3) / 3, a = u * 0.62;
    b.box(0.105, 0.24, 0.1, PAL.bone, { x: Math.sin(a) * 0.6, y: -0.9 + Math.abs(u) * 0.05, z: 0.42 + Math.cos(a) * 0.42, ry: a });
  }
  // nứt vá bằng nẹp vàng, dây xích quấn chân
  b.beam([0.42, 0.98, 0.62], [0.6, 0.72, 0.72], 0.03, PAL.gold);
  b.beam([0.56, 0.98, 0.46], [0.46, 0.78, 0.76], 0.03, PAL.gold);
  if (ears)
    for (const x of [-1, 1]) {
      b.cyl(0.4, 0.44, 0.14, 12, PAL.bone, { x: x * 1.02, y: 0.45, z: -0.05, rz: -x * 1.4 });
      b.cyl(0.24, 0.24, 0.17, 12, PAL.blossom, { x: x * 1.03, y: 0.45, z: -0.05, rz: -x * 1.4 });
    }
  b.pop();
  b.pop();
}

// ---------------- mô-đun ở ----------------

export function houseHd(b: Builder, p: Place, w: number, d: number, h: number, roof: number, roofDark: number, tower: boolean): void {
  b.push(p);
  const f = b.force;
  b.block(w + 0.24, 0.1, d + 0.24, PAL.ironDark);
  b.force = K.plate;
  b.addHd(boxAt(w, h * 0.86, d, 0.09), () => 0xaab2c4, { y: 0.1 + h * 0.43 }, 0, K.plate);
  b.force = f;
  // dải cửa sổ ấm chạy quanh mặt tiền và hông
  const y = 0.1 + h * 0.56, nW = Math.max(2, Math.round(w / 0.3));
  for (let i = 0; i < nW; i++) {
    const x = ((i + 0.5) / nW - 0.5) * (w - 0.24);
    if (Math.abs(x) < 0.2) continue;
    b.box((w - 0.24) / nW - 0.05, h * 0.26, 0.03, i % 3 === 1 ? 0xffe2a8 : 0xffb860, { x, y, z: d / 2 + 0.006 }, 1.55);
  }
  for (const s of [1, -1]) for (let i = 0; i < 2; i++) b.box(0.03, h * 0.24, d * 0.3, 0xffb860, { x: s * (w / 2 + 0.006), y, z: (i - 0.5) * d * 0.42 }, 1.5);
  // cửa khoá khí
  b.box(0.36, h * 0.72, 0.07, PAL.ironDark, { y: 0.1 + h * 0.36, z: d / 2 + 0.01 });
  b.box(0.24, h * 0.56, 0.05, 0x3a4660, { y: 0.1 + h * 0.3, z: d / 2 + 0.035 });
  b.box(0.3, 0.035, 0.04, PAL.plasma, { y: 0.1 + h * 0.74, z: d / 2 + 0.055 }, 2.1);
  b.box(0.42, 0.05, 0.2, PAL.iron, { y: 0.03, z: d / 2 + 0.2 });
  // vành mái và vòm sơn màu có gân
  b.addHd(boxAt(w + 0.07, 0.09, d + 0.07, 0.03), () => shade(roofDark, 0.8), { y: 0.1 + h * 0.88 }, 0, K.paint);
  const R = 1, top = 0.1 + h * 0.9, sx = w * 0.45, sy = Math.min(w, d) * 0.42, sz = d * 0.45;
  b.addHd(domeGeo(), (n) => (n.y > 0.86 ? roofDark : roof), { y: top, sx, sy, sz }, 0, K.paint);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI + 0.39;
    const pt = (t: number): P3 => [Math.cos(a) * Math.cos(t) * sx * 1.015 * R, top + Math.sin(t) * sy * 1.02, Math.sin(a) * Math.cos(t) * sz * 1.015 * R];
    for (let k = 0; k < 8; k++) b.beam(pt((k / 8) * Math.PI), pt(((k + 1) / 8) * Math.PI), 0.018, roofDark);
  }
  b.cyl(0.1, 0.13, 0.09, 10, PAL.iron, { y: top + sy });
  b.ico(0.055, 0xffd890, { y: top + sy + 0.12 }, 1, 2.2);
  // bồn khí và ống bên hông, hộp điều hoà
  b.addHd(new THREE.CapsuleGeometry(0.1, d * 0.42, 4, 12).rotateX(Math.PI / 2), () => 0xd8dce6, { x: w / 2 + 0.16, y: 0.2, z: 0 }, 0, K.paint);
  for (const z of [-0.14, 0.14]) b.box(0.24, 0.04, 0.04, PAL.ironDark, { x: w / 2 + 0.14, y: 0.12, z: z * d });
  b.beam([w / 2 + 0.16, 0.2, -d * 0.3], [w / 2, h * 0.7, -d * 0.36], 0.022, PAL.iron);
  if (tower) {
    b.cyl(0.05, 0.075, 0.62, 8, PAL.iron, { x: w * 0.3, y: top, z: -d * 0.24 });
    b.cyl(0.085, 0.085, 0.05, 8, PAL.ironDark, { x: w * 0.3, y: top + 0.6, z: -d * 0.24 });
    b.ico(0.045, PAL.engineFoe, { x: w * 0.3, y: top + 0.7, z: -d * 0.24 }, 0, 2.4);
  }
  b.pop();
}

export function boxAt(w: number, h: number, d: number, bevel: number): THREE.BufferGeometry {
  // hộp bo góc dày: vát hai nấc bằng cách chồng hai hộp là quá tốn, một nấc rộng đã đủ bắt sáng
  const g = new THREE.BoxGeometry(w, h, d, 1, 1, 1), P = g.toNonIndexed();
  g.dispose();
  P.deleteAttribute("uv");
  const pos = P.attributes.position as THREE.BufferAttribute, nor = P.attributes.normal as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    // co đỉnh theo hai trục không phải pháp tuyến: tạo khe ở mép, sau đó lấp bằng các dải vát
    const n = [nor.getX(i), nor.getY(i), nor.getZ(i)], v = [pos.getX(i), pos.getY(i), pos.getZ(i)];
    for (let k = 0; k < 3; k++) if (Math.abs(n[k]!) < 0.5) v[k]! -= Math.sign(v[k]!) * bevel;
    pos.setXYZ(i, v[0]!, v[1]!, v[2]!);
  }
  const p: number[] = Array.from(pos.array as Float32Array), q: number[] = Array.from(nor.array as Float32Array), H = [w / 2, h / 2, d / 2];
  const at = (k: number, s: number, i: number, a: number, j: number, c: number): P3 => {
    const o: P3 = [0, 0, 0];
    o[k] = s * H[k]!;
    o[i] = a * (H[i]! - bevel);
    o[j] = c * (H[j]! - bevel);
    return o;
  };
  const nn = (k: number, s: number): P3 => {
    const o: P3 = [0, 0, 0];
    o[k] = s;
    return o;
  };
  const face = (A: P3[], N: P3[]): void => {
    const u = [0, 1, 2].map((c) => A[1]![c]! - A[0]![c]!), v = [0, 1, 2].map((c) => A[2]![c]! - A[0]![c]!);
    const cr = [u[1]! * v[2]! - u[2]! * v[1]!, u[2]! * v[0]! - u[0]! * v[2]!, u[0]! * v[1]! - u[1]! * v[0]!];
    const ok = cr[0]! * A[0]![0] + cr[1]! * A[0]![1] + cr[2]! * A[0]![2] > 0;
    for (const t of ok ? [0, 1, 2] : [0, 2, 1]) {
      p.push(...A[t]!);
      q.push(...N[t]!);
    }
  };
  for (let k = 0; k < 3; k++) {
    const i = (k + 1) % 3, j = (k + 2) % 3;
    for (const s of [1, -1]) for (const t of [1, -1]) {
      const a = at(k, s, i, t, j, -1), c = at(k, s, i, t, j, 1), e = at(i, t, k, s, j, -1), f = at(i, t, k, s, j, 1);
      face([a, c, f], [nn(k, s), nn(k, s), nn(i, t)]);
      face([a, f, e], [nn(k, s), nn(i, t), nn(i, t)]);
    }
  }
  for (const x of [1, -1]) for (const y of [1, -1]) for (const z of [1, -1]) face([at(0, x, 1, y, 2, z), at(1, y, 2, z, 0, x), at(2, z, 0, x, 1, y)], [nn(0, x), nn(1, y), nn(2, z)]);
  const o = new THREE.BufferGeometry();
  o.setAttribute("position", new THREE.Float32BufferAttribute(p, 3));
  o.setAttribute("normal", new THREE.Float32BufferAttribute(q, 3));
  P.dispose();
  return o;
}

export function domeGeo(): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(1, 28, 10, 0, TAU, 0, Math.PI / 2);
  g.userData.smooth = true;
  return g;
}

// ---------------- đầu súng ----------------

export function turretHd(b: Builder, fam: string, ally: boolean): void {
  const metal = ally ? 0x7e8fb8 : 0xc6cad8, dark = ally ? 0x39435e : 0x5e6272, tip = ally ? PAL.plasma : PAL.energyFoe, q = Math.PI / 2;
  b.cyl(0.135, 0.155, 0.05, 12, PAL.ironDark);
  b.cyl(0.11, 0.12, 0.04, 12, dark, { y: 0.05 });
  if (fam === "gun") {
    b.addHd(boxAt(0.23, 0.12, 0.27, 0.035), () => metal, { y: 0.145, z: -0.02 }, 0, K.paint);
    b.box(0.13, 0.05, 0.12, dark, { y: 0.21, z: -0.05 });
    b.box(0.05, 0.03, 0.05, tip, { x: 0.06, y: 0.225, z: 0.02 }, 2.0);
    b.cyl(0.05, 0.055, 0.1, 10, PAL.ironDark, { y: 0.15, z: 0.1, rx: q });
    b.cyl(0.03, 0.034, 0.34, 10, dark, { y: 0.15, z: 0.16, rx: q });
    for (let i = 0; i < 3; i++) b.cyl(0.041, 0.041, 0.016, 10, tip, { y: 0.15, z: 0.23 + i * 0.05, rx: q }, 1.7);
    b.cyl(0.046, 0.046, 0.07, 10, PAL.iron, { y: 0.15, z: 0.44, rx: q });
    b.cyl(0.024, 0.024, 0.012, 8, tip, { y: 0.15, z: 0.506, rx: q }, 2.8);
  } else if (fam === "spread") {
    b.addHd(boxAt(0.32, 0.12, 0.22, 0.035), () => metal, { y: 0.145, z: -0.01 }, 0, K.paint);
    b.box(0.2, 0.04, 0.1, dark, { y: 0.21, z: -0.04 });
    for (const x of [-0.095, 0, 0.095]) {
      b.cyl(0.028, 0.034, 0.22, 9, dark, { x, y: 0.15, z: 0.09, rx: q });
      b.cyl(0.036, 0.036, 0.045, 9, PAL.iron, { x, y: 0.15, z: 0.28, rx: q });
      b.cyl(0.02, 0.02, 0.012, 8, tip, { x, y: 0.15, z: 0.325, rx: q }, 2.8);
    }
  } else {
    b.push({ y: 0.17, rx: -0.4 });
    b.addHd(boxAt(0.3, 0.17, 0.3, 0.03), () => metal, {}, 0, K.paint);
    b.box(0.32, 0.19, 0.05, dark, { z: 0.04 });
    for (const x of [-0.072, 0.072]) for (const y of [-0.042, 0.042]) {
      b.cyl(0.036, 0.036, 0.03, 10, PAL.ironDark, { x, y, z: 0.142, rx: q });
      b.cyl(0.024, 0.024, 0.016, 10, tip, { x, y, z: 0.162, rx: q }, 2.6);
    }
    b.pop();
  }
}

// ---------------- hàng hoá ----------------

/** Rương nắp cong nẹp kim loại, khe nắp hắt sáng. Bậc: 0 gỗ, 1 thép, 2 vàng, 3 bị nguyền (gai, mắt đỏ). */
export function chestHd(b: Builder, tier: number): void {
  const q = Math.PI / 2, W = 0.6, D = 0.42;
  const [body, lid, band, dark, glow] = [[0x8a5230, 0x9c6238, PAL.gold, PAL.goldDark, 0xffc850], [0x6c7a98, 0x7e8dad, 0xdfe6f4, 0x59657f, 0x5fe6ff], [0xd89a2c, 0xf0b840, 0xfff0b8, 0xa86a14, 0xfff0a0], [0x3a2a52, 0x4c3870, 0x8a7ca8, 0x2a1c3e, 0xc060ff]][tier] as [number, number, number, number, number], wood = tier === 0 ? K.wood : tier === 2 ? K.gold : K.paint, metal = tier === 0 ? K.gold : tier === 2 ? K.gold : K.metal;
  b.addHd(boxAt(W, 0.24, D, 0.02), () => body, { y: 0.12 }, 0, wood);
  b.addHd(new THREE.CylinderGeometry(D / 2, D / 2, W, 24, 1, false, 0, Math.PI).rotateZ(q), () => lid, { y: 0.255, sy: 0.72 }, 0, wood);
  for (const x of [-0.27, -0.12, 0.12, 0.27]) {
    b.addHd(boxAt(0.045, 0.26, D + 0.025, 0.006), () => band, { x, y: 0.12 }, 0, metal);
    b.addHd(new THREE.CylinderGeometry(D / 2 + 0.014, D / 2 + 0.014, 0.045, 24, 1, false, 0, Math.PI).rotateZ(q), () => band, { x, y: 0.255, sy: 0.74 }, 0, metal);
    if (tier === 3) for (const a of [0.5, 1.2, 1.95, 2.64]) b.cone(0.022, 0.09, 6, 0xb8a8d8, { x, y: 0.255 + Math.sin(a) * D * 0.38, z: Math.cos(a) * D * 0.53, rx: q - a });
  }
  b.box(W + 0.03, 0.035, D + 0.03, dark, { y: 0.245 });
  // khe nắp hắt sáng, ổ khoá
  b.box(W * 0.96, 0.014, D + 0.036, glow, { y: 0.27 }, 1.8);
  b.addHd(boxAt(0.12, 0.13, 0.035, 0.01), () => band, { y: 0.24, z: D / 2 + 0.022 }, 0, metal);
  b.ico(0.028, tier === 1 ? 0x5fe6ff : 0xff5a5a, { y: 0.25, z: D / 2 + 0.045 }, 1, 2.0);
}

export function lootHd(b: Builder, kind: LootKind): boolean {
  const q = Math.PI / 2;
  if (kind === "chest") {
    chestHd(b, 0);
    return true;
  }
  if (kind === "crate") {
    b.cyl(0.21, 0.21, 0.42, 16, 0xb8763c, { y: 0.02 });
    for (const y of [0.0, 0.4]) b.cyl(0.235, 0.235, 0.06, 16, PAL.iron, { y });
    b.cyl(0.222, 0.222, 0.05, 16, PAL.plasma, { y: 0.205 }, 1.6);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU;
      b.box(0.03, 0.36, 0.03, PAL.ironDark, { x: Math.cos(a) * 0.215, y: 0.23, z: Math.sin(a) * 0.215, ry: -a });
    }
    b.cyl(0.08, 0.1, 0.03, 12, PAL.ironDark, { y: 0.45 });
    return true;
  }
  if (kind === "ironbox") {
    b.addHd(boxAt(0.54, 0.3, 0.4, 0.03), () => 0x7f8aa6, { y: 0.17 }, 0, K.plate);
    for (const x of [-0.2, 0.2]) b.box(0.07, 0.33, 0.43, PAL.iron, { x, y: 0.17 });
    b.box(0.2, 0.05, 0.02, 0xff9a3c, { y: 0.2, z: 0.21 }, 2.0);
    b.box(0.3, 0.03, 0.12, PAL.ironDark, { y: 0.335 });
    return true;
  }
  return false;
}

// ---------------- rải trên hành tinh, trạm ----------------

/** Sỏi, tinh thể mọc nghiêng ở mép vách, mầm sáng: cho mặt hành tinh dày chi tiết. */
export function scatterPlanet(b: Builder, R: (t: number) => number, top: number, P: PlanetPal, avoid: number[][], seed: number, gem: [number, number]): void {
  const r = rng(seed * 101 + 9);
  const free = (x: number, z: number, m: number): boolean => !avoid.some((a) => Math.hypot(a[0]! - x, a[1]! - z) < a[2]! + m);
  for (let i = 0; i < 46; i++) {
    const t = r() * TAU, k = Math.sqrt(r()) * 0.76, e = R(t) * k, x = Math.cos(t) * e, z = Math.sin(t) * e, s = 0.04 + Math.pow(r(), 3) * 0.24;
    if (!free(x, z, s)) continue;
    b.addHd(boulder(s, Math.floor(r() * 900), s > 0.12 ? 3 : 1), (n) => (n.y > 0.45 ? P.rim : P.bands[3]!), { x, y: top - 0.02 + s * 0.2, z, sy: 0.8 }, 0, K.rock);
  }
  // cụm tinh thể ở mép vách, chĩa ra ngoài
  const nC = 9;
  for (let i = 0; i < nC; i++) {
    const t = ((i + r() * 0.8) / nC) * TAU, e = R(t) * (0.78 + r() * 0.05), x = Math.cos(t) * e, z = Math.sin(t) * e;
    if (!free(x, z, 0.5)) continue;
    const n = 3 + Math.floor(r() * 3);
    for (let j = 0; j < n; j++) {
      const h = (0.24 + r() * 0.5) * (j ? 0.75 : 1.2), lean = 0.35 + r() * 0.5, a = t + (r() - 0.5) * 1.5;
      b.add(new THREE.OctahedronGeometry(1, 0), j % 2 ? gem[1] : gem[0], { x: x + (r() - 0.5) * 0.3, y: top - 0.08 + h * 0.4, z: z + (r() - 0.5) * 0.3, sx: h * 0.2, sy: h, sz: h * 0.2, rx: Math.sin(a) * lean, rz: -Math.cos(a) * lean, ry: r() * 3 }, 1.06, K.crystal);
    }
  }
  // cỏ sáng: chùm mầm nhỏ
  for (let i = 0; i < 26; i++) {
    const t = r() * TAU, k = Math.sqrt(r()) * 0.7, e = R(t) * k, x = Math.cos(t) * e, z = Math.sin(t) * e;
    if (!free(x, z, 0.12)) continue;
    for (let j = 0; j < 3; j++) {
      const h = 0.1 + r() * 0.14, a = r() * TAU;
      b.beam([x, top - 0.03, z], [x + Math.cos(a) * h * 0.5, top + h, z + Math.sin(a) * h * 0.5], 0.012, shade(P.top, 1.2));
      b.ico(0.024, gem[j % 2]!, { x: x + Math.cos(a) * h * 0.5, y: top + h, z: z + Math.sin(a) * h * 0.5 }, 0, 2.0);
    }
  }
}

/** Vạch sơn bãi đáp, lan can có đèn, ống dẫn, hộp kỹ thuật trên sàn trạm. */
export function stationDetail(b: Builder, R: (t: number) => number, top: number, seg: number, phi: number, seed: number): void {
  const r = rng(seed * 77 + 3);
  // vòng sơn ở giữa sàn và mũi tên về phía cảng
  const y = top + 0.012, f = b.force;
  b.force = K.rough;
  b.add(new THREE.RingGeometry(2.0, 2.12, 64), 0xe0a83c, { y, rx: -Math.PI / 2 });
  b.add(new THREE.RingGeometry(1.72, 1.76, 64), 0xd8dce6, { y, rx: -Math.PI / 2 });
  for (let i = 0; i < 3; i++) {
    const e = 2.5 + i * 0.4, x = Math.cos(phi) * e, z = Math.sin(phi) * e;
    if (e < R(phi) * 0.8) for (const s of [1, -1]) b.box(0.34, 0.012, 0.09, 0xe0a83c, { x: x - Math.sin(phi) * s * 0.1, y, z: z + Math.cos(phi) * s * 0.1, ry: -phi + s * 0.7 });
  }
  b.force = f;
  // lan can quanh mép, chừa lối ra cảng
  const at = (t: number, k: number): P3 => [Math.cos(t) * R(t) * k, 0, Math.sin(t) * R(t) * k];
  for (let i = 0; i < seg; i++) {
    const t0 = (i / seg) * TAU, t1 = ((i + 1) / seg) * TAU, mid = (t0 + t1) / 2;
    if (Math.abs(((mid - phi + Math.PI * 3) % TAU) - Math.PI) < 0.5) continue;
    const A = at(t0, 0.955), B = at(t1, 0.955), L = Math.hypot(B[0] - A[0], B[2] - A[2]), n = Math.max(2, Math.round(L / 0.75));
    for (const h of [0.16, 0.3]) b.beam([A[0], top + h, A[2]], [B[0], top + h, B[2]], 0.014, PAL.iron);
    for (let k = 0; k < n; k++) {
      const u = k / n, x = A[0] + (B[0] - A[0]) * u, z = A[2] + (B[2] - A[2]) * u;
      b.box(0.035, 0.32, 0.035, PAL.ironDark, { x, y: top + 0.16, z });
      if (k % 2 === 0) b.box(0.05, 0.03, 0.05, 0xffc070, { x, y: top + 0.335, z }, 1.9);
    }
    // ống dẫn chạy dọc chân tường
    const C = at(t0, 0.985), D = at(t1, 0.985);
    b.beam([C[0], 0.72, C[2]], [D[0], 0.72, D[2]], 0.035, PAL.iron);
    if (r() < 0.6) b.beam([C[0], 1.72, C[2]], [D[0], 1.72, D[2]], 0.02, 0xe0a83c);
  }
  // hộp máy nhỏ rải trên sàn
  for (let i = 0; i < 12; i++) {
    const t = r() * TAU, e = R(t) * (0.5 + r() * 0.34), x = Math.cos(t) * e, z = Math.sin(t) * e, w = 0.14 + r() * 0.22;
    b.box(w, 0.1 + r() * 0.12, w * (0.7 + r()), r() < 0.4 ? 0xb8602c : PAL.hullPanelLight, { x, y: top + 0.06, z, ry: Math.round(r() * 4) * 0.785 });
  }
}

// ---------------- quái xúc tu ----------------

/** Ống mềm quét theo đường cong: màu theo (dọc thân 0..1, góc quanh thân), pháp tuyến mịn. up: hướng "lưng" để góc 0 quay về đó. */
export function tubeHd(b: Builder, at: (t: number) => P3, rad: (t: number) => number, color: (t: number, a: number) => THREE.Color, segs: number, sides: number, up: P3 = [0, 0, 1]): void {
  const T = new THREE.Vector3(), N = new THREE.Vector3(), B = new THREE.Vector3(), U = new THREE.Vector3(...up), rings: { p: P3; n: P3; c: THREE.Color }[][] = [];
  for (let i = 0; i <= segs; i++) {
    const t = i / segs, p = at(t), q = at(Math.min(1, t + 0.01)), o = at(Math.max(0, t - 0.01)), r = rad(t), dr = (rad(Math.min(1, t + 0.01)) - rad(Math.max(0, t - 0.01))) / Math.max(1e-4, Math.hypot(q[0] - o[0], q[1] - o[1], q[2] - o[2]));
    T.set(q[0] - o[0], q[1] - o[1], q[2] - o[2]).normalize();
    N.copy(U).addScaledVector(T, -U.dot(T)).normalize();
    B.crossVectors(T, N);
    rings.push(Array.from({ length: sides + 1 }, (_, k) => {
      const a = (k / sides) * TAU, ca = Math.cos(a), sa = Math.sin(a), n = new THREE.Vector3().copy(N).multiplyScalar(ca).addScaledVector(B, sa);
      const P: P3 = [p[0] + n.x * r, p[1] + n.y * r, p[2] + n.z * r];
      n.addScaledVector(T, -dr).normalize();
      return { p: P, n: [n.x, n.y, n.z] as P3, c: color(t, a) };
    }));
  }
  const pos: number[] = [], nor: number[] = [], col: number[] = [];
  for (let i = 0; i < segs; i++)
    for (let k = 0; k < sides; k++) {
      const A = rings[i]![k]!, C = rings[i]![k + 1]!, D = rings[i + 1]![k]!, E = rings[i + 1]![k + 1]!;
      for (const v of [A, C, E, A, E, D]) {
        pos.push(...v.p);
        nor.push(...v.n);
        col.push(v.c.r, v.c.g, v.c.b);
      }
    }
  b.addRaw(new Float32Array(pos), new Float32Array(nor), new Float32Array(col), new Float32Array(pos.length / 3).fill(K.skin));
}

const SKIN = new THREE.Color(0x4a2f86), BELLY = new THREE.Color(0xc79bff), SPOTC = new THREE.Color(0x3fe8d8), DEEP = new THREE.Color(0x1c1240);
const mixc = (a: THREE.Color, b: THREE.Color, k: number): THREE.Color => a.clone().lerp(b, Math.max(0, Math.min(1, k)));

/** Xúc tu: gốc dày, thon dần, cuộn ở đầu; mặt trong hai hàng giác hút, lưng có đốm phát quang. Cùng cỡ với bản cũ (cao ~3,1). */
export function tentacleHd(b: Builder, seed: number): void {
  const bend = 0.55 + ((seed * 37) % 10) * 0.02;
  const at = (t: number): P3 => {
    const c = Math.max(0, (t - 0.66) / 0.34), w = c * c * 4.6, r = 0.52 * (1 - c * 0.55);
    const x = Math.sin(t * 2.2) * bend * t * 1.4, y = Math.min(t, 0.66) * 3.7;
    return c > 0 ? [Math.sin(0.66 * 2.2) * bend * 0.66 * 1.4 - r + Math.cos(w) * r - c * 0.12, y + Math.sin(w) * r, Math.sin(t * 3.1) * 0.25] : [x, y, Math.sin(t * 3.1) * 0.25];
  };
  const rad = (t: number): number => 0.42 * Math.pow(1 - t, 0.8) + 0.045 + 0.1 * Math.exp(-t * 14);
  tubeHd(b, at, rad, (t, a) => {
    const back = Math.cos(a) * 0.5 + 0.5, stripe = Math.sin(t * 46) * 0.5 + 0.5; // a = 0: lưng (+x)
    return mixc(mixc(SKIN, DEEP, stripe * 0.35 * back), BELLY, Math.pow(1 - back, 3) * 0.75);
  }, 64, 18, [1, 0, 0]);
  for (let i = 0; i < 17; i++) {
    const t = 0.05 + (i / 17) * 0.86, p = at(t), r = rad(t);
    for (const s of [-1, 1]) {
      const x = p[0] - r * 0.86, z = p[2] + s * r * 0.44;
      b.ico(r * 0.24, 0xe6c8ff, { x, y: p[1], z, sx: 0.5 }, 1, 1.35);
      b.ico(r * 0.12, 0x7a3ad8, { x: x - r * 0.1, y: p[1], z, sx: 0.5 }, 1, 1.9);
    }
    if (i % 2 === 0) b.ico(r * 0.2, 0x4fe0d8, { x: p[0] + r * 0.9, y: p[1], z: p[2] + (((i * 7) % 5) / 5 - 0.4) * r, sx: 0.45 }, 1, 2.1);
  }
}

/** Đầu quái: vòm có nếp nhăn và gờ mày, đốm phát quang, mắt đồng tử dọc, hàm răng, chùm xúc tu ngắn quanh chân. */
export function krakenHd(b: Builder): void {
  const SX = 1.9, SY = 2.1, SZ = 2.15, g = new THREE.IcosahedronGeometry(1, 26), P = g.attributes.position as THREE.BufferAttribute;
  const shape = (x: number, y: number, z: number): number => {
    const th = Math.atan2(x, z), fold = Math.sin(th * 9 + Math.sin(y * 5) * 0.8) * 0.018 * (1 - y) + Math.sin(y * 17 + Math.cos(th * 3)) * 0.012;
    const brow = 0.13 * Math.exp(-(((Math.abs(th) - 0.44) / 0.3) ** 2) - ((y - 0.72) / 0.12) ** 2), eye = -0.08 * Math.exp(-(((Math.abs(th) - 0.42) / 0.2) ** 2) - ((y - 0.52) / 0.15) ** 2);
    return 1 + fold + brow + eye - 0.05 * Math.exp(-(((Math.abs(th) - 1.9) / 0.5) ** 2)) + 0.05 * Math.sin(th * 2) * Math.sin(y * 4);
  };
  const pos: number[] = [], col: number[] = [];
  for (let i = 0; i < P.count; i += 3) {
    const Y = [0, 1, 2].map((k) => P.getY(i + k));
    if (Math.max(...Y) < -0.22) continue;
    for (let k = 0; k < 3; k++) {
      const x = P.getX(i + k), y = P.getY(i + k), z = P.getZ(i + k), s = shape(x, y, z);
      pos.push(x * SX * s, y * SY * s, z * SZ * s);
      const c = mixc(mixc(DEEP, SKIN, 0.25 + y * 0.9), new THREE.Color(0x8a5ad8), Math.max(0, y - 0.55) * 0.9);
      col.push(c.r, c.g, c.b);
    }
  }
  const h = new THREE.BufferGeometry();
  h.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  weldNormals(h, 400);
  b.addRaw(new Float32Array(pos), h.attributes.normal!.array as Float32Array, new Float32Array(col), new Float32Array(pos.length / 3).fill(K.skin));
  h.dispose();
  g.dispose();
  const surf = (th: number, ph: number, k = 1): P3 => {
    const x = Math.sin(ph) * Math.sin(th), y = Math.cos(ph), z = Math.sin(ph) * Math.cos(th), s = shape(x, y, z) * k;
    return [x * SX * s, y * SY * s, z * SZ * s];
  };
  const R = rng(5);
  for (let i = 0; i < 26; i++) {
    const th = 0.95 + R() * (TAU - 1.9), ph = 0.15 + R() * 1.1, p = surf(th, ph, 0.985);
    b.ico(0.06 + R() * R() * 0.2, 0x4fe0d8, { x: p[0], y: p[1], z: p[2], sy: 0.7 }, 1, 1.9);
  }
  for (const s of [-1, 1]) {
    const e = surf(s * 0.42, 1.0, 0.95);
    b.ico(0.46, 0x240a30, { x: e[0], y: e[1], z: e[2], sz: 0.66 }, 2);
    b.ico(0.41, 0xff3ad0, { x: e[0] + s * 0.02, y: e[1] + 0.02, z: e[2] + 0.07, sz: 0.66 }, 2, 1.7);
    b.ico(0.3, 0xffb0f0, { x: e[0] + s * 0.03, y: e[1] + 0.03, z: e[2] + 0.17, sz: 0.5 }, 2, 1.9);
    b.box(0.09, 0.44, 0.1, PAL.black, { x: e[0] + s * 0.03, y: e[1] + 0.03, z: e[2] + 0.3 });
  }
  const m = surf(0, 1.42, 0.98);
  b.ico(0.66, 0x2a0a20, { x: 0, y: m[1] + 0.02, z: m[2] - 0.12, sy: 0.24, sz: 0.4 }, 2);
  for (let i = 0; i < 9; i++) {
    const u = (i - 4) / 4;
    for (const d of [1, -1]) b.cone(0.055, 0.2 - Math.abs(u) * 0.07, 6, PAL.bone, { x: u * 0.54, y: m[1] + 0.02 + d * 0.13, z: m[2] + 0.1 - u * u * 0.12, rx: d > 0 ? Math.PI : 0 });
  }
  for (let i = 0; i < 8; i++) {
    const a = Math.PI * 0.8 + (i / 7) * Math.PI * 1.4 + 0.09, cx = Math.sin(a), cz = Math.cos(a), k = 1 + (i % 3) * 0.16;
    tubeHd(b, (t) => {
      const d = 0.9 + t * 1.5 * k, w = Math.sin(t * 5 + i) * 0.34 * t;
      return [cx * SX * d + cz * w, 0.12 + Math.sin(t * 2.6) * 0.5 * (1 - t * 0.4), cz * SZ * d - cx * w];
    }, (t) => 0.32 * Math.pow(1 - t, 0.7) + 0.04, (t, q) => mixc(SKIN, BELLY, Math.pow(0.5 - Math.cos(q) * 0.5, 3) * 0.7 + t * 0.1), 26, 12, [0, 1, 0]);
  }
}
