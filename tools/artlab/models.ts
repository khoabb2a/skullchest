import * as THREE from "three";
import { SHIPS } from "../../src/data/ships";
import { shipAt } from "../../src/core/profile";
import { Builder, rng } from "../../src/render/builder";
import { skullRock } from "../../src/render/islands";
import { litMaterial } from "../../src/render/materials";
import { PAL } from "../../src/render/palette";
import { engineMounts, lootInto, makeShip, mountPoint, socketOpen } from "../../src/render/ships";
import { SIZE, turretFamily, turretGeometry } from "../../src/render/turrets";
import { WEAPONS } from "../../src/data/weapons";

// Mô hình dựng riêng cho tranh ngoài trận: thiên thạch, bãi đáp, sáu công trình của trạm nhà, trang bị.

export const TAU = Math.PI * 2;
const M = { wall: 0x8d95aa, wallDark: 0x5c6478, iron: 0x3c4356, ironDark: 0x262b3c, plate: 0x767e94, seam: 0x565e74, bone: PAL.bone, cyan: PAL.plasma, gold: 0xf0c04a, goldDark: 0xb07a20, warm: 0xffcf7a, orange: 0xff8a2a };

export function mesh(b: Builder): THREE.Mesh {
  const m = new THREE.Mesh(b.build()!, litMaterial());
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

export function group(...o: THREE.Object3D[]): THREE.Group {
  const g = new THREE.Group();
  g.add(...o);
  return g;
}

/** Tảng thiên thạch góc cạnh, màu theo hướng mặt. */
export function rock(b: Builder, seed: number, x: number, y: number, z: number, r: number, pal: [number, number, number], squash = 0.8): void {
  const geo = new THREE.IcosahedronGeometry(1, 1), p = geo.attributes.position!, rnd = rng(seed);
  const seen = new Map<string, number>();
  for (let i = 0; i < p.count; i++) {
    const k = `${p.getX(i).toFixed(3)},${p.getY(i).toFixed(3)},${p.getZ(i).toFixed(3)}`;
    let s = seen.get(k);
    if (s === undefined) seen.set(k, (s = 0.76 + rnd() * 0.42));
    p.setXYZ(i, p.getX(i) * s, p.getY(i) * s, p.getZ(i) * s);
  }
  b.addFn(geo, (n) => (n.y > 0.5 ? pal[0] : n.y > -0.15 ? pal[1] : pal[2]), { x, y, z, sx: r, sy: r * squash, sz: r * (0.85 + rnd() * 0.3), ry: rnd() * 6, rz: (rnd() - 0.5) * 0.7 });
}

export function crystals(b: Builder, seed: number, x: number, y: number, z: number, s: number, col: number, dark: number, n = 5, emit = 1.35): void {
  const r = rng(seed);
  for (let i = 0; i < n; i++) {
    const a = r() * TAU, d = i ? r() * 0.55 * s : 0, h = (i ? 0.55 + r() * 0.7 : 1.5) * s, w = (0.13 + r() * 0.1) * s;
    b.push({ x: x + Math.cos(a) * d, y, z: z + Math.sin(a) * d, rx: Math.sin(a) * d * 0.7, rz: -Math.cos(a) * d * 0.7 });
    b.cyl(w, w * 0.8, h * 0.7, 5, i % 2 ? dark : col, {}, emit);
    b.cone(w, h * 0.35, 5, col, { y: h * 0.7 }, emit + 0.25);
    b.pop();
  }
}

/** Bãi đáp tròn có đèn viền. */
export function pad(b: Builder, x: number, z: number, r: number, y = 0): void {
  b.cyl(r, r * 1.04, 0.22, 16, M.ironDark, { x, y, z });
  b.cyl(r * 0.93, r * 0.93, 0.05, 16, M.plate, { x, y: y + 0.21, z });
  b.cyl(r * 0.72, r * 0.72, 0.03, 16, M.seam, { x, y: y + 0.25, z });
  b.cyl(r * 0.66, r * 0.66, 0.03, 16, M.plate, { x, y: y + 0.26, z });
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU;
    b.box(0.16, 0.08, 0.16, i % 3 ? M.cyan : M.gold, { x: x + Math.cos(a) * r * 0.97, y: y + 0.26, z: z + Math.sin(a) * r * 0.97 }, 1.9);
  }
}

/** Lối đi kim loại có đèn hai bên. */
export function walkway(b: Builder, x0: number, z0: number, x1: number, z1: number, w: number, y = 0): void {
  const dx = x1 - x0, dz = z1 - z0, l = Math.hypot(dx, dz), a = Math.atan2(dx, dz);
  b.push({ x: (x0 + x1) / 2, y: y + 0.06, z: (z0 + z1) / 2, ry: a });
  b.box(w + 0.24, 0.12, l, M.ironDark);
  b.box(w, 0.06, l, M.wallDark, { y: 0.08 });
  for (let k = -l / 2 + 0.35; k < l / 2; k += 0.7) {
    b.box(w * 0.94, 0.02, 0.08, M.iron, { y: 0.12, z: k });
    for (const s of [-1, 1]) b.box(0.1, 0.1, 0.12, M.cyan, { x: (s * (w + 0.12)) / 2, y: 0.12, z: k + 0.3 }, 1.8);
  }
  b.pop();
}

export function sign(b: Builder, bmp: string[], pal: Record<string, number>, x: number, y: number, z: number, cell: number, emit = 1.9, back?: number): void {
  const R = bmp.length, C = bmp[0]!.length;
  if (back !== undefined) b.box((C + 1.4) * cell, (R + 1.4) * cell, 0.08, back, { x, y, z: z - 0.07 });
  bmp.forEach((row, r) => {
    for (let c = 0; c < C; c++) {
      const p = pal[row[c]!];
      if (p !== undefined) b.box(cell, cell, 0.06, p, { x: x + (c - (C - 1) / 2) * cell, y: y + ((R - 1) / 2 - r) * cell, z }, emit);
    }
  });
}

const SKULL = [".wwwww.", "wwwwwww", "wkkwkkw", "wkkwkkw", "wwwkwww", ".wwwww.", ".w.w.w."];
const MUG = ["wwwww..", "yyyyy..", "yyyyyyy", "yyyyy.y", "yyyyyyy", "yyyyy.."];
const COIN = [".yyy.", "yydyy", "ydydy", "yydyy", ".yyy."];

function base(b: Builder, r = 2.25): void {
  b.cyl(r, r * 1.05, 0.24, 14, M.ironDark);
  b.cyl(r * 0.95, r * 0.95, 0.06, 14, M.wallDark, { y: 0.22 });
  for (let i = 0; i < 14; i++) {
    const a = ((i + 0.5) / 14) * TAU;
    b.box(0.12, 0.08, 0.12, M.cyan, { x: Math.cos(a) * r * 1.0, y: 0.2, z: Math.sin(a) * r * 1.0 }, 1.8);
  }
}

const Y = 0.28;

export function observatory(): THREE.Object3D {
  const b = new Builder();
  base(b);
  b.cyl(1.55, 1.72, 1.25, 12, M.wall, { y: Y });
  b.cyl(1.66, 1.66, 0.16, 12, M.iron, { y: Y + 1.2 });
  for (let i = 0; i < 7; i++) {
    const a = -0.35 + (i / 6) * (Math.PI + 0.7);
    b.box(0.34, 0.5, 0.1, M.warm, { x: Math.cos(a) * 1.63, y: Y + 0.68, z: Math.sin(a) * 1.63, ry: Math.PI / 2 - a }, 1.5);
  }
  b.box(0.7, 0.9, 0.2, M.iron, { y: Y + 0.45, z: 1.7 });
  b.box(0.46, 0.72, 0.1, 0x1a1d2c, { y: Y + 0.38, z: 1.78 });
  b.addFn(new THREE.SphereGeometry(1.5, 14, 6, 0, TAU, 0, Math.PI / 2), (n) => (n.y > 0.75 ? 0xbfe6f2 : n.x < -0.1 ? 0x9cc8dc : 0x78a4bc), { y: Y + 1.34 });
  // khe mái và ống kính lớn chĩa lên trời
  b.push({ y: Y + 1.34, ry: 0.55 });
  b.push({ rx: -0.72 });
  b.box(0.84, 0.3, 2.0, 0x20263a, { y: 1.0, z: 0.0, rx: 0 });
  b.pop();
  b.push({ y: 0.55, z: 0.3, rx: 0.78 });
  b.cyl(0.42, 0.36, 2.0, 10, M.wallDark);
  b.cyl(0.52, 0.52, 0.34, 10, M.gold, { y: 1.75 });
  b.cyl(0.4, 0.4, 0.06, 10, M.cyan, { y: 2.08 }, 2.2);
  b.cyl(0.46, 0.46, 0.14, 10, M.iron, { y: 0.6 });
  b.pop();
  b.pop();
  // bản đồ sao nổi: vòng sáng và các chấm sao
  b.push({ x: -1.75, y: Y + 2.75, z: 0.5, rx: 0.5 });
  b.add(new THREE.TorusGeometry(0.72, 0.055, 4, 22), M.cyan, {}, 2.1);
  b.add(new THREE.TorusGeometry(0.4, 0.045, 4, 16), M.cyan, {}, 2.1);
  for (const [x, y] of [[0.2, 0.52], [-0.5, 0.18], [0.32, -0.3], [-0.1, -0.05]] as const) b.box(0.13, 0.13, 0.13, 0xffffff, { x, y }, 2.2);
  b.pop();
  b.beam([-1.6, Y, 0.9], [-1.75, Y + 1.95, 0.5], 0.06, M.iron);
  b.beam([1.5, Y, -0.6], [1.62, Y + 3.2, -0.6], 0.05, M.iron);
  b.box(0.16, 0.16, 0.16, 0xff5a5a, { x: 1.62, y: Y + 3.25, z: -0.6 }, 2.2);
  return mesh(b);
}

export function forgeB(): THREE.Object3D {
  const b = new Builder();
  base(b);
  b.block(2.9, 1.55, 2.1, 0x5a4a52, { y: Y, z: -0.35 });
  b.block(3.05, 0.2, 2.25, M.iron, { y: Y + 1.5, z: -0.35 });
  b.push({ y: Y + 1.7, z: -0.35 });
  b.block(2.3, 0.45, 1.5, 0x6e5a5e);
  b.block(1.5, 0.35, 1.0, 0x5a4a52, { y: 0.45 });
  b.pop();
  // cửa lò: vòm sắt, than hồng, dòng plasma chảy ra khuôn
  b.box(1.5, 1.15, 0.18, M.iron, { x: -0.5, y: Y + 0.6, z: 0.74 });
  b.box(1.16, 0.86, 0.1, 0xffb040, { x: -0.5, y: Y + 0.52, z: 0.84 }, 2.4);
  b.box(0.8, 0.5, 0.06, 0xfff0b0, { x: -0.5, y: Y + 0.42, z: 0.9 }, 2.8);
  b.box(0.42, 0.07, 1.0, M.orange, { x: -0.5, y: Y + 0.05, z: 1.35 }, 2.3);
  b.block(0.95, 0.14, 0.5, M.ironDark, { x: -0.5, y: Y, z: 1.72 });
  b.box(0.75, 0.06, 0.32, 0xffb040, { x: -0.5, y: Y + 0.15, z: 1.72 }, 2.2);
  // ống khói có lửa xanh
  for (const [x, h] of [[0.95, 2.0], [0.4, 1.5]] as const) {
    b.cyl(0.24, 0.3, h, 8, M.iron, { x, y: Y + 1.6, z: -0.9 });
    b.cyl(0.32, 0.32, 0.16, 8, M.wallDark, { x, y: Y + 1.6 + h - 0.1, z: -0.9 });
    b.cone(0.2, 0.55, 6, M.orange, { x, y: Y + 1.6 + h, z: -0.9 }, 2.3);
  }
  for (const x of [-1.46, 1.46]) for (const z of [-1.2, -0.2]) b.box(0.08, 0.5, 0.3, M.warm, { x, y: Y + 0.8, z }, 1.5);
  // cần cẩu giữ thỏi kim loại
  b.beam([1.65, Y, 0.9], [1.65, Y + 2.35, 0.9], 0.11, M.gold);
  b.beam([1.65, Y + 2.3, 0.9], [0.55, Y + 2.6, 1.3], 0.09, M.gold);
  b.beam([0.55, Y + 2.6, 1.3], [0.55, Y + 1.75, 1.3], 0.03, M.ironDark);
  b.box(0.5, 0.24, 0.3, 0xff8a4a, { x: 0.55, y: Y + 1.62, z: 1.3 }, 1.8);
  // đe và thùng nước làm nguội
  b.block(0.5, 0.35, 0.34, M.ironDark, { x: 0.85, y: Y, z: 1.55 });
  b.block(0.74, 0.16, 0.36, M.wall, { x: 0.85, y: Y + 0.35, z: 1.55 });
  b.cyl(0.3, 0.26, 0.42, 9, M.wallDark, { x: -1.65, y: Y, z: 1.1 });
  b.cyl(0.24, 0.24, 0.04, 9, M.cyan, { x: -1.65, y: Y + 0.42, z: 1.1 }, 1.7);
  return mesh(b);
}

export function vault(): THREE.Object3D {
  const b = new Builder();
  base(b);
  b.cyl(1.75, 2.0, 1.7, 8, 0x4a5470, { y: Y, z: -0.3, ry: Math.PI / 8 });
  b.cyl(1.4, 1.78, 0.5, 8, 0x5c6888, { y: Y + 1.7, z: -0.3, ry: Math.PI / 8 });
  b.cyl(1.42, 1.42, 0.12, 8, M.gold, { y: Y + 2.18, z: -0.3, ry: Math.PI / 8 });
  // cửa hầm tròn khổng lồ hé sáng vàng
  b.push({ y: Y + 1.02, z: 1.42, rx: Math.PI / 2 });
  b.cyl(1.12, 1.12, 0.22, 18, M.ironDark, { y: -0.1 });
  b.cyl(0.98, 0.98, 0.08, 18, 0xffd46a, { y: 0.1 }, 2.0);
  b.cyl(0.86, 0.86, 0.16, 18, M.wall, { y: 0.12 });
  b.cyl(0.6, 0.6, 0.06, 16, M.wallDark, { y: 0.27 });
  b.cyl(0.2, 0.2, 0.2, 10, M.gold, { y: 0.27 });
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU;
    b.box(0.14, 0.12, 0.56, M.gold, { x: Math.cos(a) * 0.34, y: 0.34, z: Math.sin(a) * 0.34, ry: Math.PI / 2 - a });
    b.cyl(0.08, 0.08, 0.08, 6, M.ironDark, { x: Math.cos(a + 0.5) * 0.74, y: 0.27, z: Math.sin(a + 0.5) * 0.74 });
  }
  b.pop();
  skullRock(b, { y: Y + 2.24, z: -0.35 }, 0.5);
  // vàng tràn ra cửa
  const r = rng(7);
  for (let i = 0; i < 46; i++) {
    const a = r() * Math.PI, d = Math.sqrt(r()) * 0.95;
    b.cyl(0.13, 0.13, 0.06, 7, r() < 0.7 ? M.gold : 0xffe08a, { x: 1.2 + Math.cos(a) * d * 0.7, y: Y + 0.34 * (1 - d) + r() * 0.06, z: 1.15 + Math.sin(a) * d * 0.75, rx: (r() - 0.5) * 0.9, rz: (r() - 0.5) * 0.9 }, 1.12);
  }
  lootInto(b, "chest", { x: -1.35, y: Y, z: 1.45, ry: 0.35, s: 1.5 });
  for (const x of [-1.62, 1.62]) {
    b.beam([x, Y, 0.3], [x, Y + 1.35, 0.3], 0.07, M.iron);
    b.box(0.2, 0.26, 0.2, M.warm, { x, y: Y + 1.45, z: 0.3 }, 1.9);
  }
  return mesh(b);
}

export function shipyard(): THREE.Object3D {
  const b = new Builder();
  base(b, 2.45);
  // hai khung cổng trục
  for (const z of [-1.25, 1.0]) {
    for (const s of [-1, 1]) {
      b.beam([s * 1.95, Y, z], [s * 1.6, Y + 2.7, z], 0.12, M.gold);
      b.box(0.5, 0.16, 0.5, M.ironDark, { x: s * 1.95, y: Y + 0.05, z });
      for (let k = 0; k < 3; k++) b.box(0.13, 0.22, 0.27, M.ironDark, { x: s * (1.87 - k * 0.11), y: Y + 0.65 + k * 0.8, z });
    }
    b.box(3.5, 0.26, 0.3, M.gold, { y: Y + 2.75, z });
    b.box(0.5, 0.28, 0.32, M.ironDark, { x: -0.8, y: Y + 2.75, z });
    b.box(0.5, 0.28, 0.32, M.ironDark, { x: 0.8, y: Y + 2.75, z });
  }
  b.box(0.3, 0.2, 2.6, M.wallDark, { x: 0.3, y: Y + 2.98, z: -0.1 });
  b.box(0.7, 0.36, 0.6, M.iron, { x: 0.3, y: Y + 3.1, z: 0.35 });
  b.box(0.3, 0.14, 0.1, M.cyan, { x: 0.3, y: Y + 3.12, z: 0.68 }, 2);
  b.beam([0.3, Y + 2.9, 0.35], [0.3, Y + 2.0, 0.35], 0.035, M.ironDark);
  b.block(0.9, 0.12, 0.5, M.wall, { x: 0.3, y: Y + 1.85, z: 0.35 });
  // giá đỡ tàu
  for (const z of [-0.8, 0.55]) b.block(1.5, 0.4, 0.24, M.iron, { y: Y, z });
  // tia hàn
  for (const [x, y, z] of [[-0.75, 1.02, 0.85], [0.82, 0.95, -0.35]] as const) {
    b.box(0.16, 0.16, 0.16, 0xffffff, { x, y: Y + y, z }, 2.8);
    for (let i = 0; i < 5; i++) b.box(0.07, 0.07, 0.07, 0xffc860, { x: x + Math.cos(i * 1.3) * 0.28, y: Y + y + Math.sin(i * 1.3) * 0.24, z: z + 0.08 }, 2.6);
  }
  for (let i = 0; i < 3; i++) b.box(0.9, 0.12, 0.3, i % 2 ? M.wall : M.wallDark, { x: -1.55, y: Y + 0.08 + i * 0.12, z: 1.65, ry: 0.15 });
  const ship = makeShip(SHIPS.sloop!, 1).group;
  ship.position.set(0, Y + 0.72, -0.05);
  ship.rotation.y = 0.0;
  ship.scale.setScalar(0.92);
  return group(mesh(b), ship);
}

export function market(): THREE.Object3D {
  const b = new Builder();
  base(b);
  const stall = (x: number, z: number, w: number, c: number, ry: number, goods: number[]): void => {
    b.push({ x, y: Y, z, ry });
    for (const px of [-w / 2, w / 2]) for (const pz of [-0.55, 0.55]) b.cyl(0.05, 0.06, pz > 0 ? 1.45 : 1.8, 5, M.iron, { x: px, z: pz });
    b.block(w + 0.05, 0.55, 0.5, 0x6e4a3a, { z: 0.35 });
    b.block(w + 0.2, 0.08, 0.62, 0x8a6048, { y: 0.55, z: 0.35 });
    const n = Math.round(w / 0.26);
    for (let i = 0; i < n; i++) {
      const X = -w / 2 + ((i + 0.5) * w) / n, C = i % 2 ? 0xf2ead6 : c;
      b.push({ x: X, y: 1.66, rx: 0.26 });
      b.box(w / n + 0.01, 0.07, 1.62, C);
      b.box(w / n + 0.01, 0.26, 0.06, C, { y: -0.13, z: 0.82 });
      b.pop();
    }
    goods.forEach((g, i) => {
      const X = -w / 2 + 0.25 + (i * (w - 0.5)) / Math.max(1, goods.length - 1);
      b.ico(0.17, g, { x: X, y: 0.72, z: 0.38 }, 0, g === M.cyan || g === 0xff6ad0 ? 1.8 : 1.05);
    });
    b.pop();
  };
  stall(-0.75, -0.75, 2.2, 0x2f9a94, 0.12, [0xff8a4a, 0x9ad64a, 0xffd05a, 0xd05a7a]);
  stall(1.05, 0.35, 1.7, 0xc8504a, -0.35, [M.cyan, 0xff6ad0, M.cyan]);
  lootInto(b, "crate", { x: -1.55, y: Y, z: 0.85, s: 1.35, ry: 0.3 });
  lootInto(b, "crate", { x: -0.9, y: Y, z: 1.35, s: 1.2, ry: -0.2 });
  lootInto(b, "crate", { x: -1.4, y: Y + 0.6, z: 0.95, s: 1.0, ry: 0.6 });
  lootInto(b, "chest", { x: 0.1, y: Y, z: 1.6, s: 1.3, ry: 0.15 });
  b.cyl(0.26, 0.22, 0.5, 8, 0x7a4a34, { x: 1.7, y: Y, z: 1.35 });
  // cột biển đồng xu, dây đèn lồng
  b.beam([0.35, Y, -1.5], [0.35, Y + 3.3, -1.5], 0.07, M.iron);
  sign(b, COIN, { y: M.gold, d: M.goldDark }, 0.35, Y + 3.15, -1.36, 0.2, 1.7, M.ironDark);
  for (let i = 0; i < 6; i++) {
    const k = i / 5;
    b.box(0.17, 0.22, 0.17, i % 2 ? M.warm : 0xff6a5a, { x: -1.9 + k * 3.9, y: Y + 2.25 - Math.sin(k * Math.PI) * 0.35, z: -0.1 + k * 0.5 }, 1.9);
  }
  b.beam([-1.95, Y, 0.0], [-1.95, Y + 2.4, 0.0], 0.05, M.iron);
  b.beam([2.05, Y, 0.45], [2.05, Y + 2.4, 0.45], 0.05, M.iron);
  return mesh(b);
}

export function tavern(): THREE.Object3D {
  const b = new Builder();
  base(b);
  b.cyl(1.62, 1.75, 1.45, 14, 0x7a4a5a, { y: Y, z: -0.3 });
  b.cyl(1.72, 1.72, 0.14, 14, M.iron, { y: Y + 1.42, z: -0.3 });
  b.cyl(0.7, 1.78, 0.75, 14, 0x3f6a86, { y: Y + 1.55, z: -0.3 });
  b.cyl(0.5, 0.62, 0.5, 10, M.wallDark, { y: Y + 2.25, z: -0.3 });
  b.cyl(0.4, 0.4, 0.2, 10, M.warm, { y: Y + 2.45, z: -0.3 }, 1.8);
  b.cyl(0.6, 0.6, 0.1, 10, M.iron, { y: Y + 2.72, z: -0.3 });
  for (const a of [0.25, 0.8, 2.35, 2.9]) {
    const x = Math.cos(a) * 1.7, z = Math.sin(a) * 1.7 - 0.3;
    b.cyl(0.36, 0.36, 0.12, 12, M.iron, { x, y: Y + 0.8, z, rx: Math.PI / 2, ry: 0, rz: 0 });
    b.push({ x: Math.cos(a) * 1.72, y: Y + 0.82, z: Math.sin(a) * 1.72 - 0.3, ry: Math.PI / 2 - a });
    b.box(0.6, 0.6, 0.1, M.iron);
    b.box(0.44, 0.44, 0.14, M.warm, {}, 1.7);
    b.box(0.06, 0.46, 0.16, M.iron);
    b.pop();
  }
  // cửa, mái hiên
  b.box(0.86, 1.1, 0.24, M.iron, { y: Y + 0.55, z: 1.42 });
  b.box(0.58, 0.9, 0.12, 0xffb85a, { y: Y + 0.46, z: 1.52 }, 1.7);
  for (let i = 0; i < 5; i++) b.box(0.26, 0.07, 0.62, i % 2 ? 0xf2ead6 : 0xc8504a, { x: -0.52 + i * 0.26, y: Y + 1.2, z: 1.7, rx: 0.3 });
  // biển cốc rượu đèn nê-ông
  b.beam([-1.75, Y, 0.95], [-1.75, Y + 2.7, 0.95], 0.08, M.iron);
  sign(b, MUG, { w: 0xffffff, y: 0xffb13d }, -1.6, Y + 2.75, 1.05, 0.17, 2.1, 0x1a1530);
  // bàn thùng, thùng rượu
  b.cyl(0.42, 0.42, 0.08, 10, 0x9a6a48, { x: 1.45, y: Y + 0.55, z: 1.25 });
  b.cyl(0.14, 0.2, 0.55, 7, M.iron, { x: 1.45, y: Y, z: 1.25 });
  b.box(0.13, 0.18, 0.13, 0xffd36a, { x: 1.35, y: Y + 0.7, z: 1.2 }, 1.7);
  b.box(0.13, 0.18, 0.13, M.cyan, { x: 1.62, y: Y + 0.7, z: 1.32 }, 1.7);
  for (const [x, y, z] of [[-1.1, 0, 1.75], [-0.62, 0, 1.95], [-0.86, 0.46, 1.85]] as const) b.cyl(0.22, 0.22, 0.46, 9, 0x8a5a3a, { x, y: Y + y, z });
  b.beam([1.3, Y + 1.5, -0.9], [1.42, Y + 3.3, -0.95], 0.045, M.iron);
  b.box(0.14, 0.14, 0.14, 0xff5a5a, { x: 1.42, y: Y + 3.32, z: -0.95 }, 2.2);
  return mesh(b);
}

// ---------------- phi thuyền ----------------

/** Tàu người chơi có đủ súng mặc định, theo cấp và trang phục. */
export function playerShip(id: string, tier: number, skin = "base", loadout?: Record<string, string>, branch = ""): THREE.Group {
  const cls = shipAt(id, tier, branch);
  const g = makeShip(cls, tier, skin).group;
  const eq = loadout ?? cls.loadout;
  for (const h of cls.hardpoints) {
    if (!socketOpen(h, tier)) continue;
    const w = eq[h.id] ?? (h.position === "deck" ? "bronze_cannon" : "swivel_gun");
    const W = WEAPONS[w];
    if (!W) continue;
    const m = new THREE.Mesh(turretGeometry(turretFamily(W.look), true), litMaterial());
    m.castShadow = true;
    m.position.set(...mountPoint(cls.model, h));
    m.rotation.y = (-h.bearingDeg * Math.PI) / 180;
    m.scale.setScalar(SIZE[w] ?? 1);
    g.add(m);
  }
  return g;
}

export function foeShip(id: string): THREE.Group {
  const cls = SHIPS[id]!;
  const g = makeShip(cls).group;
  for (const h of cls.hardpoints) {
    const W = WEAPONS[cls.loadout[h.id] ?? ""];
    if (!W) continue;
    const m = new THREE.Mesh(turretGeometry(turretFamily(W.look), false), litMaterial());
    m.position.set(...mountPoint(cls.model, h));
    m.rotation.y = (-h.bearingDeg * Math.PI) / 180;
    g.add(m);
  }
  if (cls.carrier)
    for (const [ox, oz] of cls.carrier.bays) {
      const bay = makeShip(SHIPS[cls.carrier.bay]!).group;
      bay.position.set(-ox, 0, oz);
      g.add(bay);
    }
  return g;
}

/** Song Sinh Sấm Sét bay cặp: hai nửa vầng trăng quay lưng ra ngoài, khép thành một vòng. */
export function twinsGroup(): THREE.Group {
  const g = new THREE.Group(), a = foeShip("storm_twins"), b = foeShip("storm_twin_b");
  a.position.set(1.25, 0, 0);
  b.position.set(-1.25, 0, 0);
  g.add(a, b);
  return g;
}

export { engineMounts, SKULL, M };

// ---------------- trang bị ----------------

type Mk = (b: Builder) => void;
const cannon = (body: number, dark: number, tip: number, o: { twin?: boolean; long?: number; coils?: number; storm?: boolean }): Mk => (b) => {
  b.cyl(0.62, 0.72, 0.22, 10, dark);
  b.cyl(0.5, 0.5, 0.1, 10, tip, { y: 0.2 }, 1.8);
  b.push({ y: 0.3, rx: -0.22 });
  b.box(0.86, 0.62, 1.0, body, { y: 0.32 });
  b.box(0.96, 0.18, 0.7, dark, { y: 0.52 });
  b.box(0.5, 0.2, 0.3, dark, { y: 0.32, z: -0.6 });
  const L = o.long ?? 1.2;
  for (const x of o.twin ? [-0.24, 0.24] : [0]) {
    b.cyl(o.twin ? 0.14 : 0.2, o.twin ? 0.17 : 0.25, L, 9, dark, { x, y: 0.32, z: 0.4, rx: Math.PI / 2 });
    b.cyl(o.twin ? 0.19 : 0.27, o.twin ? 0.19 : 0.27, 0.2, 9, body, { x, y: 0.32, z: 0.4 + L - 0.22, rx: Math.PI / 2 });
    b.cyl(o.twin ? 0.12 : 0.17, o.twin ? 0.12 : 0.17, 0.05, 9, tip, { x, y: 0.32, z: 0.42 + L, rx: Math.PI / 2 }, 2.4);
    for (let i = 0; i < (o.coils ?? 0); i++) b.cyl(0.3, 0.3, 0.09, 9, tip, { x, y: 0.32, z: 0.62 + i * 0.27, rx: Math.PI / 2 }, 1.9);
  }
  b.pop();
  if (o.storm)
    for (const [x0, y0, z0, x1, y1, z1] of [[0.5, 0.9, 0.3, 0.86, 1.5, 0.3], [0.86, 1.5, 0.3, 0.6, 1.55, 0.4], [0.6, 1.55, 0.4, 0.95, 2.1, 0.4], [-0.5, 0.9, 0.2, -0.85, 1.35, 0.2], [-0.85, 1.35, 0.2, -0.6, 1.45, 0.3], [-0.6, 1.45, 0.3, -0.92, 1.95, 0.3]] as const)
      b.beam([x0, y0, z0], [x1, y1, z1], 0.06, 0xe8d0ff, 4, 2.4);
};

const solarSail = (a: number, bnd: number, frame: number, emblem?: string[], pal: Record<string, number> = {}): Mk => (b) => {
  const w = 2.0, h = 2.3, n = 6;
  b.cyl(0.09, 0.12, 2.9, 7, frame, { x: 0, z: -0.12 });
  b.box(w + 0.3, 0.12, 0.14, frame, { y: 0.4 });
  b.box(w + 0.3, 0.12, 0.14, frame, { y: 0.4 + h });
  for (let r = 0; r < n; r++)
    for (let c = 0; c < 5; c++) {
      const bulge = 0.34 * Math.sin(((c + 0.5) / 5) * Math.PI) * (0.6 + 0.4 * Math.sin(((r + 0.5) / n) * Math.PI));
      b.box(w / 5 - 0.03, h / n - 0.05, 0.05, r % 2 ? a : bnd, { x: -w / 2 + ((c + 0.5) * w) / 5, y: 0.46 + ((r + 0.5) * h) / n, z: bulge }, r % 2 ? 1.05 : 1.3);
    }
  if (emblem) sign(b, emblem, pal, 0, 1.6, 0.46, 0.17, 1.7);
  for (const s of [-1, 1]) b.box(0.14, 0.14, 0.14, 0x5ff0ff, { x: s * (w / 2 + 0.12), y: 0.4 + h }, 2.2);
};

const armour = (c0: number, c1: number, c2: number, glow?: number): Mk => (b) => {
  b.push({ y: 1.25, rx: -0.15 });
  const P: [number, number][] = [[0, 0.74], [-0.72, 0.4], [0.72, 0.4], [-0.72, -0.4], [0.72, -0.4], [0, -0.78], [0, 0]];
  P.forEach(([x, y], i) => {
    b.push({ x, y, z: i === 6 ? 0.14 : 0, rx: Math.PI / 2, ry: 0 });
    b.cyl(0.5, 0.54, 0.24, 6, c2, { y: -0.12, ry: Math.PI / 6 });
    b.cyl(0.4, 0.46, 0.1, 6, i % 2 ? c0 : c1, { y: 0.12, ry: Math.PI / 6 });
    b.cyl(0.1, 0.1, 0.08, 6, glow ?? c2, { y: 0.2 }, glow ? 2.1 : 0);
    b.pop();
  });
  b.pop();
};

const ram: Mk = (b) => {
  b.push({ y: 0.85, rx: 0.1 });
  b.block(1.5, 0.7, 0.7, 0x5c6478, { y: -0.35, z: -0.75 });
  b.cyl(0.42, 0.72, 0.9, 8, 0x8d95aa, { z: -0.4, rx: Math.PI / 2 });
  b.cyl(0.52, 0.52, 0.14, 8, 0xf0c04a, { z: 0.36, rx: Math.PI / 2 });
  b.cone(0.42, 1.3, 8, 0xc8d0e0, { z: 0.5, rx: Math.PI / 2 });
  b.cone(0.13, 0.36, 6, 0xff8a4a, { z: 1.46, rx: Math.PI / 2 }, 2.0);
  for (const [x, y] of [[-0.62, 0.2], [0.62, 0.2], [0, -0.56], [0, 0.62]] as const) b.cone(0.16, 0.8, 6, 0xc8d0e0, { x, y, z: 0.0, rx: Math.PI / 2 });
  for (const s of [-1, 1]) b.box(0.12, 0.3, 0.12, 0x5ff0ff, { x: s * 0.76, z: -0.42 }, 1.9);
  b.pop();
};

const holoSkull: Mk = (b) => {
  b.cyl(0.8, 0.95, 0.28, 12, 0x3c4356);
  b.cyl(0.66, 0.66, 0.08, 12, 0x5ff0ff, { y: 0.28 }, 2.1);
  for (let i = 0; i < 4; i++) b.box(0.16, 0.22, 0.16, 0xf0c04a, { x: Math.cos(i * 1.57 + 0.78) * 0.84, y: 0.26, z: Math.sin(i * 1.57 + 0.78) * 0.84 });
  b.push({ y: 0.72 });
  const c = 0x7fe8ff, d = 0x2f9ad0, k = 0x0a2038;
  b.ico(0.78, c, { y: 0.95, sy: 0.92, sz: 0.88 }, 1, 1.45);
  b.box(0.86, 0.42, 0.7, d, { y: 0.2, z: 0.1 }, 1.4);
  for (const x of [-0.3, 0.3]) b.ico(0.25, k, { x, y: 0.9, z: 0.6, sz: 0.5 }, 1);
  b.cone(0.12, 0.2, 3, k, { y: 0.5, z: 0.68 });
  for (let i = 0; i < 4; i++) b.box(0.05, 0.26, 0.04, k, { x: -0.27 + i * 0.18, y: 0.14, z: 0.46 });
  b.pop();
};

const tablet: Mk = (b) => {
  b.push({ y: 1.0, rx: -0.5 });
  b.box(2.1, 1.5, 0.18, 0x3c4356);
  b.box(1.86, 1.26, 0.06, 0x10284a, { z: 0.1 });
  b.add(new THREE.TorusGeometry(0.44, 0.035, 4, 20), 0x5ff0ff, { z: 0.16 }, 2.0);
  b.add(new THREE.TorusGeometry(0.22, 0.03, 4, 14), 0x5ff0ff, { z: 0.16 }, 2.0);
  const st: [number, number][] = [[-0.7, 0.36], [-0.35, 0.1], [0.05, 0.3], [0.45, -0.1], [0.75, 0.34]];
  st.forEach(([x, y], i) => {
    b.box(0.12, 0.12, 0.05, i === 4 ? 0xffd36a : 0xffffff, { x, y, z: 0.18 }, 2.2);
    if (i) b.beam([st[i - 1]![0], st[i - 1]![1], 0.16], [x, y, 0.16], 0.022, 0x9ff6ff, 4, 1.8);
  });
  b.box(0.3, 0.14, 0.06, 0xff6a5a, { x: -0.72, y: -0.5, z: 0.14 }, 1.7);
  b.box(0.3, 0.14, 0.06, 0xffd36a, { x: -0.3, y: -0.5, z: 0.14 }, 1.7);
  b.pop();
};

const globe = (frame: number, ringC: number, core: number, gold: boolean): Mk => (b) => {
  b.cyl(0.5, 0.74, 0.24, 10, frame);
  b.cyl(0.1, 0.14, 0.5, 7, frame, { y: 0.24 });
  b.push({ y: 1.55 });
  b.ico(0.52, core, {}, 1, 1.5);
  for (const [rx, rz, r] of [[1.2, 0.3, 0.92], [0.5, -0.6, 0.98]] as const) b.add(new THREE.TorusGeometry(r, gold ? 0.085 : 0.06, 5, 26), ringC, { rx, rz }, gold ? 1.12 : 1.5);
  b.add(new THREE.TorusGeometry(1.06, 0.1, 6, 26), frame, { ry: 0.5 });
  for (const [x, y, z] of [[0.92, 0.28, 0.1], [-0.6, 0.7, 0.2], [-0.4, -0.7, 0.45]] as const) b.box(0.16, 0.16, 0.16, 0xffffff, { x, y, z }, 2.2);
  b.pop();
};

const gravAnchor: Mk = (b) => {
  b.cyl(0.13, 0.13, 1.7, 8, 0x8d95aa, { y: 0.5 });
  b.add(new THREE.TorusGeometry(0.28, 0.09, 6, 14), 0x5c6478, { y: 2.4 });
  b.box(1.3, 0.16, 0.18, 0x5c6478, { y: 1.95 });
  b.add(new THREE.TorusGeometry(0.95, 0.15, 6, 16, Math.PI), 0x8d95aa, { y: 1.3, rz: Math.PI });
  for (const s of [-1, 1]) b.cone(0.26, 0.46, 6, 0xb070ff, { x: s * 0.95, y: 1.22 }, 1.9);
  b.ico(0.34, 0xb070ff, { y: 0.42 }, 1, 2.0);
};

const SK = [".www.", "wwwww", "wkwkw", "wwwww", ".w.w."];
export const GEAR: Record<string, Mk> = {
  "g-cannon-bronze": cannon(0xb0764a, 0x5a4038, PAL.plasma, { long: 1.0 }),
  "g-cannon-iron": cannon(0x9aa6be, 0x4a5168, PAL.plasma, { long: 1.35, coils: 2 }),
  "g-cannon-double": cannon(0x6e86a8, 0x3a4560, 0xffb13d, { twin: true, long: 1.2 }),
  "g-cannon-storm": cannon(0xf0c04a, 0x6a3a8a, 0xc88aff, { long: 1.4, coils: 3, storm: true }),
  "g-sail-canvas": solarSail(0xa8b4c8, 0x6e7e9c, 0x5c6478),
  "g-sail-red": solarSail(0xc83c4a, 0x8a2436, 0x5c6478),
  "g-sail-skull": solarSail(0x5a2a7a, 0x3a1a56, 0x3c4356, SK, { w: 0xf4ecff, k: 0x1a1024 }),
  "g-sail-gold": solarSail(0xffd36a, 0xd89a30, 0xfff0b0, SK, { w: 0xffffff, k: 0x8a5a10 }),
  "g-hull-wood": armour(0xb07a50, 0x98643e, 0x5a4038),
  "g-hull-iron": armour(0x9aa6be, 0x7c88a4, 0x3c4660, PAL.plasma),
  "g-bow-ram": ram,
  "g-bow-figure": holoSkull,
  "g-spyglass": tablet,
  "g-wheel-wood": globe(0x5c6478, PAL.plasma, 0x3a9ae0, false),
  "g-wheel-brass": globe(0xc89a30, 0xffe08a, 0xb070ff, true),
  "g-anchor": gravAnchor,
};

// ---------------- thử thách ----------------

/** Tháp Vực Thẳm: chồng vòng trạm nhỏ dần lên cao, sàn sáng, đầu lâu và ngọn sáng ở đỉnh, xúc tu ôm chân tháp. */
export function abyssTower(): THREE.Mesh {
  const b = new Builder();
  b.cyl(2.6, 3.3, 0.9, 12, 0x3a3260, { y: -0.4 });
  for (let i = 0; i < 9; i++) {
    const r = 2.1 - i * 0.16, y = 0.5 + i * 1.12;
    b.cyl(r * 0.86, r * 0.94, 0.8, 10, i % 2 ? 0x4c4478 : 0x5a5288, { y });
    b.cyl(r * 1.08, r * 1.14, 0.2, 12, 0x2a2448, { y: y + 0.8 });
    b.add(new THREE.TorusGeometry(r * 1.08, 0.07, 5, 26), i % 3 === 2 ? 0xffe45a : 0x9a6cff, { y: y + 0.92, rx: Math.PI / 2 }, 2.0);
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2 + i * 0.4;
      b.box(0.24, 0.34, 0.12, (k + i) % 3 ? 0xffd48a : 0x5ff0ff, { x: Math.sin(a) * r * 0.9, y: y + 0.4, z: Math.cos(a) * r * 0.9, ry: a }, 1.9);
    }
  }
  skullRockAt(b, 0, 10.5, 0, 0.62);
  b.cone(0.26, 1.3, 6, 0xb48aff, { y: 11.75 }, 2.4);
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * Math.PI * 2 + 0.3;
    let px = Math.sin(a) * 3.0, py = -0.3, pz = Math.cos(a) * 3.0;
    for (let j = 1; j <= 7; j++) {
      const t = j / 7, aa = a + t * 1.1, rr = 3.0 - t * 1.1;
      const nx = Math.sin(aa) * rr, ny = -0.3 + t * 3.1, nz = Math.cos(aa) * rr;
      b.beam([px, py, pz], [nx, ny, nz], 0.3 * (1 - t) + 0.07, 0x7a4fb0, 6);
      px = nx;
      py = ny;
      pz = nz;
    }
  }
  return mesh(b);
}

function skullRockAt(b: Builder, x: number, y: number, z: number, s: number): void {
  b.push({ x, y, z });
  b.ico(1.1 * s, 0xe8dcc0, { y: 1.1 * s, sy: 0.94, sz: 0.9 }, 1);
  b.box(1.1 * s, 0.5 * s, 0.9 * s, 0xd8caa8, { y: 0.2 * s, z: 0.18 * s });
  for (const q of [-1, 1]) b.ico(0.32 * s, 0x5fffd0, { x: q * 0.42 * s, y: 1.05 * s, z: 0.86 * s, sz: 0.5 }, 1, 2.2);
  b.pop();
}

/** Quái Xúc Tu: đầu và ba xúc tu quây trước mặt. */
export function krakenGroup(head: THREE.Object3D, arms: THREE.Object3D[]): THREE.Group {
  const g = new THREE.Group();
  g.add(head);
  arms.forEach((a, i) => {
    const t = [-0.95, 0.95, 2.5, -2.5][i]!;
    a.position.set(Math.sin(t) * 4.1, 0, Math.cos(t) * 3.4);
    a.rotation.y = t + 0.6;
    g.add(a);
  });
  return g;
}
