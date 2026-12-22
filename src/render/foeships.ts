import * as THREE from "three";
import { Builder } from "./builder";
import { decal, fin, mx, rect, slab, strip, type P2, type Scheme, type Spec } from "./hull";
import { PAL } from "./palette";

// Mô hình địch chương 2–4 và boss: U Linh, Cảm Tử, Bắn Tỉa, Sửa Chữa, Tàu Khiên, Chiến Hạm Sấm, Tàu Ma Vô Chủ,
// Pháo Đài Sấm cùng trụ khiên. Mỗi loại một dáng và một màu đèn để nhìn thoáng là biết cách đối phó.

const SKULL = [".www.", "wwwww", "wkwkw", "wwwww", ".w.w."];
const CROSS = [".g.", "ggg", ".g."];
const BOLT = ["..yy", ".yy.", "yyyy", ".yy.", "yy.."];

// U Linh: xương tàu nhọn rách nát, sườn hở, đèn lục, cánh vỡ lệch bên.
function buildGhostSkiff(b: Builder, C: Scheme): void {
  slab(b, [[0, 1.85], [0.22, 1.1], [0.34, 0.1], [0.3, -1.1], [0.16, -1.6], [-0.16, -1.6], [-0.3, -1.1], [-0.34, 0.1], [-0.22, 1.1]], -0.12, 0.04, 0.18, C.top, { dt: 0.09, db: 0.1, side: C.hull, low: C.dark });
  const w1: P2[] = [[0.3, 0.55], [1.25, -0.5], [1.05, -0.62], [1.2, -1.05], [0.32, -0.75]];
  const w2: P2[] = [[-0.3, 0.55], [-0.95, -0.15], [-1.3, -0.85], [-0.8, -0.8], [-0.32, -0.75]];
  for (const w of [w1, w2]) slab(b, w, -0.03, 0.02, 0.07, C.hull, { dt: 0.03, low: C.dark });
  for (let i = 0; i < 4; i++) for (const s of [1, -1]) b.beam([s * 0.1, 0.2, 0.5 - i * 0.42], [s * 0.42, 0.02, 0.36 - i * 0.42], 0.035, PAL.bone, 4);
  slab(b, [[0, 1.05], [0.12, 0.78], [0.12, 0.42], [-0.12, 0.42], [-0.12, 0.78]], 0.16, 0.24, 0.3, C.glass, { dt: 0.04, emit: 1.7 });
  strip(b, [0.35, 0.25], [1.05, -0.5], 0.075, 0.05, C.glow, 1.8);
  strip(b, [-0.35, 0.25], [-1.05, -0.62], 0.075, 0.05, C.glow, 1.8);
  decal(b, SKULL, { w: 0xd8f0e0, k: 0x0c1a18 }, 0, 0.185, -0.55, 0.075, { w: 1.05 });
}

// Cảm Tử: quả cầu nổ gắn động cơ, sọc cảnh báo, ngòi đỏ nhấp nháy ở mũi.
function buildBomber(b: Builder, C: Scheme): void {
  b.ico(0.52, C.top, { y: 0.12, z: 0.25, sy: 0.8 }, 1);
  b.add(new THREE.TorusGeometry(0.5, 0.08, 5, 18), PAL.hazard, { y: 0.14, z: 0.25, rx: Math.PI / 2 }, 1.05);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.3;
    b.cyl(0.045, 0.07, 0.24, 5, C.dark, { x: Math.cos(a) * 0.52, y: 0.14, z: 0.25 + Math.sin(a) * 0.52, rz: -Math.PI / 2 * Math.cos(a), rx: Math.PI / 2 * Math.sin(a) });
  }
  b.ico(0.17, 0xff3b2a, { y: 0.55, z: 0.25 }, 0, 2.6);
  slab(b, [[0.24, -0.1], [0.3, -0.9], [0.18, -1.15], [-0.18, -1.15], [-0.3, -0.9], [-0.24, -0.1]], -0.1, 0.02, 0.16, C.hull, { dt: 0.05, low: C.dark });
  for (const s of [1, -1]) fin(b, s * 0.3, 0.02, [[-0.55, 0], [-1.05, 0.3], [-1.2, 0.3], [-1.1, 0]], 0.06, C.accent);
  for (let i = 0; i < 3; i++) strip(b, [-0.2, -0.35 - i * 0.24], [0.2, -0.45 - i * 0.24], 0.165, 0.07, PAL.hazard);
}

// Bắn Tỉa: thân mảnh dài, nòng ray chạy suốt thân ra trước mũi, kính ngắm đỏ lớn.
function buildSniper(b: Builder, C: Scheme): void {
  slab(b, [[0.12, 1.0], [0.26, 0.3], [0.34, -1.3], [0.22, -1.75], [-0.22, -1.75], [-0.34, -1.3], [-0.26, 0.3], [-0.12, 1.0]], -0.12, 0.02, 0.16, C.top, { dt: 0.07, db: 0.08, side: C.hull, low: C.dark });
  const w: P2[] = [[0.3, -0.6], [1.15, -1.25], [1.15, -1.5], [0.32, -1.4]];
  for (const p of [w, mx(w)]) slab(b, p, -0.03, 0.01, 0.06, C.hull, { dt: 0.03, low: C.dark });
  for (const s of [1, -1]) b.box(0.07, 0.1, 3.0, C.dark, { x: s * 0.13, y: 0.24, z: 0.75 });
  strip(b, [0, -0.6], [0, 2.2], 0.215, 0.09, C.glow, 2.1);
  for (let i = 0; i < 4; i++) b.box(0.42, 0.16, 0.12, i % 2 ? C.accent : C.trim, { y: 0.24, z: -0.2 + i * 0.6 });
  b.cyl(0.17, 0.17, 0.4, 8, C.dark, { x: -0.02, y: 0.36, z: -0.95, rx: Math.PI / 2 });
  b.cyl(0.14, 0.14, 0.05, 8, 0xff5a5a, { x: -0.02, y: 0.36, z: -0.54, rx: Math.PI / 2 }, 2.3);
}

// Sửa Chữa: thân tròn xanh lục, chữ thập phát sáng, hai cần hàn, bình năng lượng hai bên.
function buildMender(b: Builder, C: Scheme): void {
  slab(b, [[0.3, 1.35], [0.62, 0.8], [0.7, -0.5], [0.45, -1.4], [-0.45, -1.4], [-0.7, -0.5], [-0.62, 0.8], [-0.3, 1.35]], -0.14, 0.05, 0.22, C.top, { dt: 0.1, db: 0.1, side: C.hull, low: C.dark });
  b.cyl(0.36, 0.42, 0.12, 12, C.hull, { y: 0.21, z: 0.1 });
  decal(b, CROSS, { g: C.glow }, 0, 0.335, 0.1, 0.17, { g: 2.0 });
  for (const s of [1, -1]) {
    b.cyl(0.17, 0.17, 1.0, 8, C.glow, { x: s * 0.86, y: 0.08, z: -0.65, rx: Math.PI / 2 }, 1.35);
    for (const z of [-0.65, -0.18, 0.3]) b.cyl(0.2, 0.2, 0.08, 8, C.dark, { x: s * 0.86, y: 0.08, z, rx: Math.PI / 2 });
    b.beam([s * 0.35, 0.2, 0.9], [s * 0.75, 0.42, 1.35], 0.05, C.dark, 5);
    b.beam([s * 0.75, 0.42, 1.35], [s * 0.3, 0.3, 1.85], 0.045, C.trim, 5);
    b.ico(0.09, C.glow, { x: s * 0.3, y: 0.3, z: 1.85 }, 0, 2.4);
  }
  slab(b, rect(0, -0.95, 0.5, 0.4), 0.21, 0.3, 0.36, C.glass, { dt: 0.05, emit: 1.35 });
}

// Tàu Khiên: thân lục giác rộng, vòng phát khiên lớn trên lưng, bốn cột phát.
function buildWarden(b: Builder, C: Scheme): void {
  const hex: P2[] = [[0, 1.6], [0.95, 0.9], [1.05, -0.8], [0.45, -1.55], [-0.45, -1.55], [-1.05, -0.8], [-0.95, 0.9]];
  slab(b, hex, -0.18, 0.05, 0.24, C.top, { dt: 0.12, db: 0.14, side: C.hull, low: C.dark });
  b.cyl(0.62, 0.7, 0.14, 14, C.dark, { y: 0.23 });
  b.add(new THREE.TorusGeometry(0.66, 0.07, 6, 22), C.glow, { y: 0.42, rx: Math.PI / 2 }, 2.1);
  b.ico(0.27, C.glass, { y: 0.5 }, 1, 2.0);
  for (const [x, z] of [[0.75, 0.6], [-0.75, 0.6], [0.72, -0.75], [-0.72, -0.75]] as const) {
    b.cyl(0.05, 0.08, 0.46, 6, C.dark, { x, y: 0.22, z });
    b.ico(0.1, C.glow, { x, y: 0.74, z }, 0, 2.2);
    b.beam([x, 0.7, z], [x * 0.45, 0.5, z * 0.45], 0.025, C.glow, 4, 1.7);
  }
  for (const s of [1, -1]) strip(b, [s * 0.85, 0.75], [s * 0.94, -0.65], 0.245, 0.06, C.trim);
}

// Chiến Hạm Sấm: thân tím đen góc cạnh, hai cuộn dây phóng điện, tia sét vàng trên lưng.
function buildArc(b: Builder, C: Scheme): void {
  slab(b, [[0, 2.3], [0.34, 1.6], [0.56, 0.7], [0.6, -1.3], [0.4, -1.95], [-0.4, -1.95], [-0.6, -1.3], [-0.56, 0.7], [-0.34, 1.6]], -0.16, 0.04, 0.22, C.top, { dt: 0.1, db: 0.12, side: C.hull, low: C.dark });
  const pod: P2[] = [[0.55, 0.95], [1.02, 0.75], [1.14, 0.2], [1.12, -0.85], [0.9, -1.1], [0.55, -1.0]];
  for (const p of [pod, mx(pod)]) slab(b, p, -0.08, 0.04, 0.18, C.hull, { dt: 0.04, low: C.dark });
  for (const z of [0.95, -1.05]) {
    b.cyl(0.13, 0.17, 0.4, 8, C.dark, { y: 0.2, z });
    for (let i = 0; i < 3; i++) b.add(new THREE.TorusGeometry(0.17, 0.035, 4, 12), C.glow, { y: 0.28 + i * 0.12, z, rx: Math.PI / 2 }, 2.0);
    b.ico(0.13, 0xffffff, { y: 0.68, z }, 0, 2.5);
  }
  b.beam([0, 0.68, 0.95], [0.1, 0.8, 0.3], 0.03, C.glow, 4, 2.4);
  b.beam([0.1, 0.8, 0.3], [-0.1, 0.72, -0.35], 0.03, C.glow, 4, 2.4);
  b.beam([-0.1, 0.72, -0.35], [0, 0.68, -1.05], 0.03, C.glow, 4, 2.4);
  decal(b, BOLT, { y: C.trim }, 0, 0.225, -0.05, 0.1, { y: 1.5 });
  slab(b, [[0, 1.85], [0.13, 1.6], [0.13, 1.3], [-0.13, 1.3], [-0.13, 1.6]], 0.2, 0.27, 0.33, C.glass, { dt: 0.04, emit: 1.4 });
}

// Tàu Ma Vô Chủ: thuyền buồm vũ trụ mục nát khổng lồ, sườn xương hở, ba buồm rách phát sáng lục, đầu lâu ở mũi.
function buildGhostShip(b: Builder, C: Scheme): void {
  slab(b, [[0.3, 3.1], [0.78, 2.3], [1.08, 0.9], [1.1, -1.7], [0.86, -2.7], [-0.86, -2.7], [-1.1, -1.7], [-1.08, 0.9], [-0.78, 2.3], [-0.3, 3.1]], -0.42, 0.02, 0.3, C.top, { dt: 0.12, db: 0.26, side: C.hull, low: C.dark });
  slab(b, [[0.2, 2.5], [0.55, 1.9], [0.72, 0.8], [0.72, -1.4], [-0.72, -1.4], [-0.72, 0.8], [-0.55, 1.9], [-0.2, 2.5]], 0.28, 0.29, 0.3, C.dark);
  for (let i = 0; i < 6; i++) for (const s of [1, -1]) {
    const z = 1.7 - i * 0.62;
    b.beam([s * 0.7, 0.3, z], [s * 1.28, 0.42, z - 0.1], 0.05, PAL.bone, 5);
    b.beam([s * 1.28, 0.42, z - 0.1], [s * 1.36, -0.1, z - 0.14], 0.045, PAL.bone, 5);
  }
  strip(b, [0, 2.2], [0, -1.3], 0.31, 0.16, C.glow, 1.5);
  // đuôi tàu cao hai tầng, cửa sổ lục
  slab(b, rect(0, -2.1, 1.5, 0.95), 0.3, 0.62, 0.74, C.hull, { dt: 0.07, low: C.dark });
  for (let i = 0; i < 4; i++) b.box(0.18, 0.18, 0.05, C.glow, { x: -0.48 + i * 0.32, y: 0.54, z: -1.61 }, 2.1);
  slab(b, rect(0, -2.2, 1.1, 0.65), 0.74, 0.9, 0.98, C.top, { dt: 0.05, low: C.dark });
  // ba cột buồm rách
  for (const [z, h, w] of [[1.45, 2.0, 1.5], [0.1, 2.5, 1.9], [-1.15, 1.9, 1.4]] as const) {
    b.cyl(0.06, 0.09, h, 6, C.dark, { y: 0.28, z });
    b.push({ z, ry: 0.42 });
    b.box(w, 0.07, 0.07, C.dark, { y: 0.28 + h - 0.12 });
    b.box(w * 0.9, 0.07, 0.07, C.dark, { y: 0.28 + h * 0.42 });
    const n = 7;
    for (let c = 0; c < n; c++) {
      // mỗi dải buồm dài ngắn khác nhau: mép dưới rách
      const len = h * (0.34 + 0.2 * ((c * 37) % 5) / 5), x = -w / 2 + ((c + 0.5) * w) / n;
      if ((c * 13 + Math.round(z * 10)) % 6 === 0) continue;
      b.box(w / n - 0.04, len, 0.04, c % 2 ? C.accent : C.glow, { x, y: 0.28 + h - 0.16 - len / 2, z: -0.06 - 0.05 * Math.sin((c / n) * Math.PI) }, c % 2 ? 1.15 : 1.5);
    }
    b.pop();
  }
  // đầu lâu ở mũi
  b.push({ y: 0.34, z: 2.72, rx: 0.35 });
  b.ico(0.42, PAL.bone, { y: 0.16, sy: 0.9 }, 1);
  b.box(0.42, 0.2, 0.3, PAL.bone, { y: -0.14, z: 0.14 });
  for (const x of [-0.16, 0.16]) b.ico(0.12, C.glow, { x, y: 0.18, z: 0.34 }, 0, 2.4);
  b.pop();
}

// Pháo Đài Sấm: đĩa trạm nhiều tầng, vòng cuộn điện lớn, tháp giữa có lõi sấm, bốn cánh tay nối tới bệ trụ khiên.
function buildStormFort(b: Builder, C: Scheme): void {
  const ring = (n: number, r: number, off = 0): P2[] => Array.from({ length: n }, (_, i) => [Math.sin((i / n) * Math.PI * 2 + off) * r, Math.cos((i / n) * Math.PI * 2 + off) * r] as P2);
  slab(b, ring(12, 2.9), -0.55, 0.0, 0.34, C.top, { dt: 0.22, db: 0.7, side: C.hull, low: C.dark });
  slab(b, ring(12, 2.1), 0.34, 0.5, 0.62, C.hull, { dt: 0.14, low: C.dark });
  for (const [ox, oz] of [[1, 1], [-1, 1], [1, -1], [-1, -1]] as const) {
    b.beam([ox * 1.7, 0.18, oz * 1.7], [ox * 3.1, 0.18, oz * 3.1], 0.16, C.dark, 6);
    strip(b, [ox * 1.8, oz * 1.8], [ox * 3.0, oz * 3.0], 0.36, 0.08, C.glow, 1.7);
    slab(b, ring(8, 0.72).map(([x, z]) => [x + ox * 3.4, z + oz * 3.4] as P2), -0.12, 0.08, 0.26, C.hull, { dt: 0.08, low: C.dark });
  }
  b.add(new THREE.TorusGeometry(2.45, 0.09, 6, 40), C.glow, { y: 0.42, rx: Math.PI / 2 }, 2.0);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 + 0.26;
    b.box(0.16, 0.1, 0.16, i % 3 ? C.trim : C.accent, { x: Math.sin(a) * 2.7, y: 0.36, z: Math.cos(a) * 2.7 }, 1.6);
  }
  b.cyl(0.95, 1.25, 0.6, 10, C.hull, { y: 0.6 });
  for (let i = 0; i < 3; i++) b.add(new THREE.TorusGeometry(1.0 - i * 0.14, 0.09, 6, 26), i % 2 ? C.trim : C.glow, { y: 1.28 + i * 0.26, rx: Math.PI / 2 }, 2.0);
  b.cyl(0.4, 0.62, 0.95, 8, C.dark, { y: 1.15 });
  b.ico(0.62, C.glass, { y: 2.35 }, 1, 2.2);
  b.ico(0.4, 0xffffff, { y: 2.45, z: 0.2 }, 0, 2.8);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    b.beam([Math.sin(a) * 0.9, 1.2, Math.cos(a) * 0.9], [Math.sin(a) * 0.95, 2.5, Math.cos(a) * 0.95], 0.055, C.trim, 5);
  }
}

// Trụ khiên: cột pha lê điện trên bệ thép, ngồi trên bốn bệ của pháo đài.
function buildPylon(b: Builder, C: Scheme): void {
  b.cyl(0.42, 0.55, 0.34, 8, C.hull, { y: 0.2 });
  b.cyl(0.2, 0.32, 0.5, 6, C.glow, { y: 0.52 }, 1.9);
  b.cone(0.22, 0.7, 6, C.glass, { y: 1.0 }, 2.2);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    b.beam([Math.sin(a) * 0.42, 0.4, Math.cos(a) * 0.42], [Math.sin(a) * 0.36, 1.25, Math.cos(a) * 0.36], 0.045, C.trim, 5);
  }
  b.add(new THREE.TorusGeometry(0.4, 0.05, 5, 18), C.trim, { y: 1.2, rx: Math.PI / 2 }, 1.3);
}

const GHOSTLY = { glow: 0x5fffb0, glass: 0xb8ffd8, accent: 0x2fae86, trim: 0x8fd8b8 };
const MERC = { glow: 0xff5a4a, glass: 0xff9a7a, accent: 0xd8742a, trim: PAL.hazard };
const STORM = { glow: 0xffe45a, glass: 0xfff3b0, accent: 0x8a5cff, trim: 0xb48aff };

// Đoàn tàu vàng (phó bản Đột kích): đầu kéo bọc vàng, ba khoang hở chất đầy tiền và rương nối nhau bằng khớp sáng, đuôi ba động cơ.
function buildGoldTrain(b: Builder, C: Scheme): void {
  slab(b, [[0, 4.3], [0.42, 3.75], [0.72, 2.9], [0.7, 2.15], [-0.7, 2.15], [-0.72, 2.9], [-0.42, 3.75]], -0.26, 0.04, 0.36, C.top, { dt: 0.14, db: 0.16, side: C.hull, low: C.dark });
  slab(b, [[0, 3.7], [0.2, 3.35], [0.24, 2.85], [-0.24, 2.85], [-0.2, 3.35]], 0.34, 0.46, 0.56, C.glass, { dt: 0.06, emit: 1.6 });
  for (const s of [1, -1]) {
    fin(b, s * 0.66, 0.1, [[2.9, 0], [2.3, 0.55], [2.0, 0.55], [2.15, 0]], 0.08, C.hull);
    strip(b, [s * 0.46, 3.35], [s * 0.56, 2.35], 0.37, 0.07, C.glow, 1.5);
  }
  for (let k = 0; k < 3; k++) {
    const z = 1.05 - k * 1.85, w = 1.02;
    // khớp nối
    b.cyl(0.16, 0.16, 0.5, 8, C.dark, { y: 0.06, z: z + 1.16, rx: Math.PI / 2 });
    b.add(new THREE.TorusGeometry(0.2, 0.05, 5, 12), C.glow, { y: 0.06, z: z + 0.98 }, 2.0);
    // thùng khoang: đáy, bốn thành
    slab(b, rect(0, z, w * 2, 1.6), -0.3, -0.05, 0.08, C.hull, { dt: 0.04, db: 0.18, low: C.dark });
    for (const s of [1, -1]) {
      b.box(0.14, 0.34, 1.6, C.top, { x: s * (w - 0.07), y: 0.24, z });
      b.box(w * 2, 0.34, 0.14, C.top, { y: 0.24, z: z + s * 0.73 });
      strip(b, [s * (w - 0.07), z - 0.62], [s * (w - 0.07), z + 0.62], 0.415, 0.06, C.glow, 1.4);
      // chân lơ lửng hai bên
      b.cyl(0.12, 0.16, 0.7, 7, C.dark, { x: s * (w + 0.12), y: -0.06, z, rx: Math.PI / 2 });
      b.box(0.1, 0.08, 0.5, C.glow, { x: s * (w + 0.12), y: -0.2, z }, 1.9);
    }
    // đống vàng, thỏi, rương
    b.ico(0.72, PAL.gold, { y: 0.24, z, sx: 1.12, sy: 0.62, sz: 0.88 }, 1, 1.12);
    for (let i = 0; i < 9; i++) {
      const a = i * 2.4 + k, r = 0.18 + ((i * 37) % 10) * 0.05;
      b.box(0.2, 0.1, 0.12, i % 3 ? 0xffe27a : 0xfff4c0, { x: Math.sin(a) * r, y: 0.72 - r * 0.42, z: z + Math.cos(a) * r * 0.8, ry: a, rx: 0.3 }, 1.35);
    }
    if (k === 1) {
      b.box(0.5, 0.26, 0.34, 0x8a5a2a, { x: 0.3, y: 0.62, z: z - 0.24, ry: 0.4 });
      b.box(0.52, 0.12, 0.36, 0xa8743a, { x: 0.3, y: 0.8, z: z - 0.24, ry: 0.4 });
      b.box(0.1, 0.14, 0.38, PAL.gold, { x: 0.3, y: 0.72, z: z - 0.24, ry: 0.4 }, 1.2);
    } else b.ico(0.14, k ? 0xff5a7a : 0x6ff0ff, { x: -0.22, y: 0.7, z: z + 0.2 }, 0, 2.2);
  }
  // đuôi: bệ động cơ và mão vàng
  slab(b, [[0.8, -3.35], [0.66, -4.1], [-0.66, -4.1], [-0.8, -3.35]], -0.24, 0.04, 0.32, C.top, { dt: 0.1, db: 0.12, side: C.hull, low: C.dark });
  for (const x of [-0.3, 0, 0.3]) b.cone(0.1, x ? 0.34 : 0.48, 5, PAL.gold, { x, y: x ? 0.48 : 0.55, z: -3.62 }, 1.3);
}

export const FOE_SPECS: Record<string, Spec> = {
  ghostskiff: {
    kind: "navy", len: 3.4, flame: 0x5fffb0, scheme: { top: 0x3f5a58, hull: 0x2c4442, dark: 0x162624, ...GHOSTLY },
    engines: [{ x: 0, y: 0.02, z: -1.9, r: 0.17 }], cargoZ: 0, cargoY: 0.2, mount: { bow: 0.12, side: 0.1 }, build: buildGhostSkiff,
  },
  bomber: {
    kind: "navy", len: 2.4, scale: 1.1, flame: 0xff7a2a, scheme: { top: 0x5a2a2a, hull: 0x44343a, dark: 0x1e181c, ...MERC, accent: 0xff5a3a },
    engines: [{ x: 0, y: 0.03, z: -1.45, r: 0.2 }], cargoZ: 0, cargoY: 0.2, mount: {}, build: buildBomber,
  },
  sniper: {
    kind: "navy", len: 3.8, scale: 1.05, flame: 0xff8a4a, scheme: { top: 0x8a7a58, hull: 0x6a5c42, dark: 0x3a3226, ...MERC },
    engines: [{ x: 0.12, y: 0.02, z: -2.05, r: 0.12 }, { x: -0.12, y: 0.02, z: -2.05, r: 0.12 }], cargoZ: 0, cargoY: 0.2, mount: {}, build: buildSniper,
  },
  mender: {
    kind: "navy", len: 3.0, scale: 1.05, flame: 0x7aff8a, scheme: { top: 0xb8c4a8, hull: 0x8a9a7a, dark: 0x4a5a44, glow: 0x7aff8a, glass: 0xc8ffc0, accent: 0x3fae5a, trim: 0xe8d070 },
    engines: [{ x: 0.24, y: 0.03, z: -1.7, r: 0.15 }, { x: -0.24, y: 0.03, z: -1.7, r: 0.15 }], cargoZ: 0, cargoY: 0.2, mount: { deck: 0.36 }, build: buildMender,
  },
  warden: {
    kind: "navy", len: 3.4, scale: 1.12, flame: 0x6ab8ff, scheme: { top: 0xaab4d0, hull: 0x7c88ac, dark: 0x465072, glow: 0x6ab8ff, glass: 0xc0e4ff, accent: 0x4a7ae0, trim: 0xf0c04a },
    engines: [{ x: 0.3, y: 0.03, z: -1.85, r: 0.18 }, { x: -0.3, y: 0.03, z: -1.85, r: 0.18 }], cargoZ: 0, cargoY: 0.2, mount: { deck: 0.6 }, build: buildWarden,
  },
  arc: {
    kind: "navy", len: 4.2, scale: 1.08, flame: 0xb48aff, scheme: { top: 0x54467e, hull: 0x3a3060, dark: 0x1e1838, ...STORM },
    engines: [{ x: 0.3, y: 0.03, z: -2.25, r: 0.18 }, { x: -0.3, y: 0.03, z: -2.25, r: 0.18 }], cargoZ: 0, cargoY: 0.2, mount: { bow: 0.18, side: 0.19 }, build: buildArc,
  },
  ghostship: {
    kind: "admiral", len: 6.0, flame: 0x5fffb0, scheme: { top: 0x4a5e58, hull: 0x33463f, dark: 0x16211e, ...GHOSTLY },
    engines: [{ x: 0.45, y: 0.0, z: -3.0, r: 0.26 }, { x: -0.45, y: 0.0, z: -3.0, r: 0.26 }], cargoZ: 0, cargoY: 0.3, mount: { bow: 0.3, side: 0.36 }, build: buildGhostShip,
  },
  stormfort: {
    kind: "admiral", len: 8, scheme: { top: 0x4a4072, hull: 0x352c58, dark: 0x1a1430, ...STORM },
    engines: [], cargoZ: 0, cargoY: 0.6, mount: { deck: 0.6 }, build: buildStormFort,
  },
  goldtrain: {
    kind: "merchant", len: 8.2, flame: 0xffc23a, scheme: { top: 0xf0d27a, hull: 0xd8a838, dark: 0x8a6420, glow: 0xffb43a, glass: 0xffe6a0, accent: 0xff8a2a, trim: PAL.cream },
    engines: [{ x: 0.42, y: 0.04, z: -4.3, r: 0.22 }, { x: 0, y: 0.08, z: -4.35, r: 0.24 }, { x: -0.42, y: 0.04, z: -4.3, r: 0.22 }], cargoZ: 0, cargoY: 0.4, mount: {}, build: buildGoldTrain,
  },
  pylon: {
    kind: "admiral", len: 1.4, scheme: { top: 0x4a4072, hull: 0x453a70, dark: 0x1a1430, glow: 0x6ab8ff, glass: 0xc0e4ff, accent: 0x8a5cff, trim: 0xffe45a },
    engines: [], cargoZ: 0, cargoY: 0.6, mount: {}, build: buildPylon,
  },
};
