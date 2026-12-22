import * as THREE from "three";
import { Builder } from "./builder";
import { decal, fin, mx, rect, slab, strip, type P2, type Scheme, type Spec } from "./hull";
import { PAL } from "./palette";

// Tám dáng tàu tiến hóa (data/evolve.ts): dựng trên thân tàu gốc ở cấp 4 rồi thêm phần riêng của hướng — Cánh Én, Ong Lửa,
// Tinh Ưng, Khiên Đồng, Thành Nổi, Long Pháo, Phú Thương, Mành Hỏa Tiễn. Ổ vũ khí giữ nguyên chỗ như tàu gốc.

export interface EvoKit {
  sloop: (b: Builder, C: Scheme, tier: number) => void;
  brig: (b: Builder, C: Scheme, tier: number) => void;
  frigate: (b: Builder, C: Scheme, tier: number) => void;
  junk: (b: Builder, C: Scheme, tier: number, sails?: boolean) => void;
  goldMast: (b: Builder, z: number, h: number, w: number, big: boolean) => void;
  redMast: (b: Builder, z: number, h: number, w: number) => void;
}

const BRONZE = 0xc88a4a, BRONZE_D = 0x8a5a30, STEEL = 0x8a94ac, STEEL_D = 0x4c566e;
const COIN = [".yyy.", "yydyy", "ydydy", "yydyy", ".yyy."];
const FLAME = ["..r..", ".ryr.", "ryyyr", "ryyyr", ".rrr."];

export function evoSpecs(base: Record<string, Spec>, kit: EvoKit): Record<string, Spec> {
  // Cánh Én: hai cánh lưỡi liềm dài vuốt ngược, đuôi én chẻ đôi, mép cánh sáng
  const sloopA = (b: Builder, C: Scheme): void => {
    kit.sloop(b, C, 4);
    const wing: P2[] = [[0.5, 0.35], [1.5, -0.7], [2.15, -1.95], [1.35, -1.35], [0.6, -0.95]];
    for (const w of [wing, mx(wing)]) slab(b, w, 0.02, 0.07, 0.12, C.top, { dt: 0.05, side: C.hull, low: C.dark });
    const tail: P2[] = [[0.12, -1.5], [0.42, -1.6], [0.95, -2.75], [0.62, -2.55], [0.16, -1.85]];
    for (const w of [tail, mx(tail)]) slab(b, w, 0.05, 0.09, 0.14, C.hull, { dt: 0.04, low: C.dark });
    for (const s of [1, -1]) {
      strip(b, [s * 1.45, -0.72], [s * 2.08, -1.9], 0.125, 0.06, C.glow, 2.0);
      strip(b, [s * 0.4, -1.68], [s * 0.88, -2.66], 0.145, 0.05, C.glow, 1.9);
    }
    fin(b, 0, 0.32, [[-0.7, 0], [-1.35, 0.55], [-1.6, 0.55], [-1.45, 0]], 0.06, C.hull);
  };
  // Ong Lửa: mũi húc thép, sọc vàng đen, bốn bình plasma cam trên cánh, ống xả lớn
  const sloopB = (b: Builder, C: Scheme): void => {
    kit.sloop(b, C, 4);
    slab(b, [[0, 2.5], [0.2, 1.95], [0.3, 1.35], [-0.3, 1.35], [-0.2, 1.95]], -0.1, 0.08, 0.3, STEEL, { dt: 0.09, side: STEEL_D, low: C.dark });
    for (let i = 0; i < 4; i++) slab(b, rect(0, 0.42 - i * 0.42, 0.66 - i * 0.02, 0.17), 0.2, 0.3, 0.37, i % 2 ? 0x1c1820 : PAL.hazard, { dt: 0.05 });
    for (const s of [1, -1])
      for (const z of [-0.45, -0.98]) {
        b.cyl(0.17, 0.17, 0.4, 8, 0xff8a2a, { x: s * 1.0, y: 0.08, z }, 1.45);
        b.cyl(0.2, 0.2, 0.06, 8, C.dark, { x: s * 1.0, y: 0.1, z });
        b.cyl(0.2, 0.2, 0.06, 8, C.dark, { x: s * 1.0, y: 0.36, z });
        b.cyl(0.06, 0.06, 0.07, 6, 0xffe0a0, { x: s * 1.0, y: 0.48, z }, 2.2);
      }
    decal(b, FLAME, { r: 0xff5a2a, y: 0xffd36a }, 0, 0.375, -1.15, 0.08, { r: 1.4, y: 1.8 });
  };
  // Tinh Ưng: hai càng tia kéo vươn ra trước cánh, vuốt móc thép, mép đỏ
  const brigA = (b: Builder, C: Scheme): void => {
    kit.brig(b, C, 4);
    const w2: P2[] = [[1.45, 0.4], [2.0, 0.05], [2.25, -0.9], [1.5, -0.75]];
    for (const w of [w2, mx(w2)]) slab(b, w, -0.02, 0.05, 0.11, C.accent, { dt: 0.05, side: C.hull, low: C.dark });
    for (const s of [1, -1]) {
      b.beam([s * 1.55, 0.1, 0.2], [s * 1.75, 0.16, 1.2], 0.1, C.hull, 6);
      b.cyl(0.16, 0.2, 0.22, 8, C.dark, { x: s * 1.75, y: 0.08, z: 1.3 });
      b.ico(0.13, 0x7affc8, { x: s * 1.75, y: 0.36, z: 1.3 }, 0, 2.3);
      for (const k of [-1, 1]) {
        b.beam([s * 1.75 + k * 0.12, 0.16, 1.35], [s * 1.75 + k * 0.32, 0.16, 1.75], 0.05, STEEL, 5);
        b.beam([s * 1.75 + k * 0.32, 0.16, 1.75], [s * 1.75 + k * 0.08, 0.16, 2.05], 0.045, STEEL, 5);
      }
      strip(b, [s * 1.62, 0.1], [s * 2.1, -0.75], 0.115, 0.06, C.trim);
    }
  };
  // Khiên Đồng: vách giáp đồng dày hai mạn, khiên tròn lớn trước mũi, đinh tán
  const brigB = (b: Builder, C: Scheme): void => {
    kit.brig(b, C, 4);
    const wall: P2[] = [[1.42, 1.35], [1.75, 1.05], [1.86, -1.15], [1.55, -1.5], [1.42, -1.3]];
    for (const w of [wall, mx(wall)]) slab(b, w, -0.2, 0.1, 0.42, BRONZE, { dt: 0.07, side: BRONZE_D, low: 0x4a3020 });
    for (const s of [1, -1]) {
      for (let i = 0; i < 5; i++) b.box(0.09, 0.05, 0.09, 0xffd8a0, { x: s * 1.63, y: 0.44, z: 0.9 - i * 0.48 });
      strip(b, [s * 1.52, 1.05], [s * 1.55, -1.2], 0.425, 0.06, C.glow, 1.7);
      b.beam([s * 0.95, 0.08, 0.55], [s * 1.5, 0.16, 0.55], 0.09, C.dark, 5);
      b.beam([s * 0.95, 0.08, -0.7], [s * 1.5, 0.16, -0.7], 0.09, C.dark, 5);
    }
    b.push({ y: 0.12, z: 2.3, rx: 1.15 });
    b.cyl(0.62, 0.66, 0.14, 14, BRONZE, { y: 0 });
    b.cyl(0.42, 0.46, 0.08, 12, BRONZE_D, { y: 0.14 });
    b.ico(0.17, C.glow, { y: 0.26 }, 0, 2.1);
    b.pop();
  };
  // Thành Nổi: thêm tầng pháo, bốn khối giáp góc, tháp chỉ huy cao có cờ
  const frigateA = (b: Builder, C: Scheme): void => {
    kit.frigate(b, C, 4);
    for (const s of [1, -1])
      for (const z of [1.35, -1.55]) {
        slab(b, rect(s * 1.22, z, 0.72, 0.86), -0.22, 0.12, 0.46, STEEL, { dt: 0.1, side: STEEL_D, low: C.dark });
        b.cyl(0.14, 0.16, 0.14, 8, STEEL_D, { x: s * 1.22, y: 0.46, z });
        b.cyl(0.05, 0.06, 0.42, 6, C.dark, { x: s * 1.22, y: 0.55, z: z + 0.04, rx: Math.PI / 2 });
        b.box(0.09, 0.09, 0.06, C.glow, { x: s * 1.22, y: 0.55, z: z + 0.47 }, 2.2);
      }
    slab(b, rect(0, -1.62, 1.12, 0.78), 0.5, 0.66, 0.78, STEEL, { dt: 0.07, side: STEEL_D, low: C.dark });
    slab(b, rect(0, -1.62, 0.8, 0.5), 0.78, 0.8, 0.9, C.glass, { emit: 1.4 });
    slab(b, rect(0, -1.62, 0.9, 0.6), 0.9, 0.94, 1.0, STEEL_D, { dt: 0.05 });
    b.cyl(0.03, 0.04, 0.8, 5, C.dark, { x: 0.3, y: 1.0, z: -1.72 });
    b.box(0.02, 0.26, 0.42, PAL.crimson, { x: 0.3, y: 1.62, z: -1.95 });
  };
  // Long Pháo: nòng đại pháo dọc sống lưng vươn quá mũi, đầu rồng mắt lửa, vây lưng
  const frigateB = (b: Builder, C: Scheme): void => {
    kit.frigate(b, C, 4);
    b.cyl(0.2, 0.26, 3.6, 10, STEEL_D, { y: 0.5, z: -0.7, rx: Math.PI / 2 });
    for (let i = 0; i < 5; i++) b.cyl(0.29, 0.29, 0.12, 10, PAL.trimGold, { y: 0.5, z: -0.35 + i * 0.62, rx: Math.PI / 2 });
    // đầu rồng
    slab(b, [[0.16, 3.35], [0.34, 2.95], [0.42, 2.3], [-0.42, 2.3], [-0.34, 2.95], [-0.16, 3.35]], 0.28, 0.52, 0.78, 0xb8863a, { dt: 0.1, side: 0x8a6228, low: 0x5a3e18 });
    b.cyl(0.15, 0.15, 0.1, 8, C.glow, { y: 0.46, z: 3.3, rx: Math.PI / 2 }, 2.6);
    for (const s of [1, -1]) {
      b.ico(0.08, 0xff6a2a, { x: s * 0.27, y: 0.76, z: 2.86 }, 0, 2.5);
      b.beam([s * 0.24, 0.76, 2.5], [s * 0.52, 1.12, 2.0], 0.06, PAL.cream, 5);
      b.beam([s * 0.52, 1.12, 2.0], [s * 0.5, 1.18, 1.7], 0.035, PAL.cream, 5);
      b.beam([s * 0.3, 0.5, 3.1], [s * 0.75, 0.4, 2.7], 0.025, 0xb8863a, 4);
    }
    for (let i = 0; i < 4; i++) fin(b, 0, 0.72, [[1.2 - i * 0.72, 0], [0.95 - i * 0.72, 0.28], [0.8 - i * 0.72, 0.28], [0.75 - i * 0.72, 0]], 0.05, PAL.crimson);
  };
  // Phú Thương: ba buồm vàng, dây đèn lồng hai mạn, đồng xu lớn ở mũi
  const junkA = (b: Builder, C: Scheme): void => {
    kit.junk(b, C, 4, false);
    kit.goldMast(b, 1.5, 1.6, 1.0, false);
    kit.goldMast(b, 0.25, 2.3, 1.45, true);
    kit.goldMast(b, -1.05, 1.8, 1.1, false);
    for (const s of [1, -1]) {
      b.beam([s * 0.88, 0.62, 1.5], [s * 0.88, 0.62, -1.5], 0.018, C.dark, 4);
      for (let i = 0; i < 6; i++) b.box(0.13, 0.17, 0.13, i % 2 ? PAL.lamp : 0xff5a4a, { x: s * 0.88, y: 0.5, z: 1.35 - i * 0.52 }, 1.7);
      strip(b, [s * 0.8, 1.6], [s * 0.82, -1.5], 0.25, 0.09, PAL.gold, 1.1);
    }
    b.push({ y: 0.28, z: 2.02, rx: 1.2 });
    b.cyl(0.36, 0.36, 0.1, 14, PAL.gold, {}, 1.2);
    b.pop();
    decal(b, COIN, { y: PAL.gold, d: 0xa06a18 }, 0, 0.27, 1.0, 0.1, { y: 1.15 });
  };
  // Mành Hỏa Tiễn: hai giàn phóng bốn ống mỗi bên thay buồm trước, buồm đỏ thẫm phía sau
  const junkB = (b: Builder, C: Scheme): void => {
    kit.junk(b, C, 4, false);
    kit.redMast(b, -1.0, 2.1, 1.3);
    for (const s of [1, -1]) {
      b.push({ x: s * 0.48, y: 0.52, z: 0.75, rx: -0.42 });
      b.box(0.78, 0.5, 1.15, 0x6a2430);
      b.box(0.86, 0.12, 0.28, C.dark, { y: 0, z: -0.2 });
      for (const x of [-0.2, 0.2]) for (const y of [-0.12, 0.12]) {
        b.cyl(0.13, 0.13, 0.12, 8, C.dark, { x, y, z: 0.54, rx: Math.PI / 2 });
        b.cone(0.1, 0.3, 7, 0xff8a3a, { x, y, z: 0.6, rx: Math.PI / 2 }, 1.7);
      }
      b.pop();
      b.beam([s * 0.48, 0.24, 0.4], [s * 0.48, 0.5, 0.6], 0.1, C.dark, 6);
      strip(b, [s * 0.8, 1.6], [s * 0.82, -1.5], 0.25, 0.08, 0xff8a3a, 1.5);
    }
    b.add(new THREE.TorusGeometry(0.2, 0.05, 5, 12), 0xff8a3a, { y: 0.29, z: 1.75, rx: Math.PI / 2 }, 1.7);
  };

  const from = (id: string, build: Spec["build"], o: Partial<Spec> & { colors?: Partial<Scheme> } = {}): Spec => {
    const B = base[id]!, { colors, ...rest } = o;
    return { ...B, ...rest, scheme: { ...B.scheme, ...colors }, build };
  };
  return {
    sloopA: from("sloop", sloopA, { colors: { top: 0x6e86b8, hull: 0x4c5f8a } }),
    sloopB: from("sloop", sloopB, { len: 3.9, flame: 0xff9a3c, colors: { top: 0x5a4a44, hull: 0x40332e, dark: 0x221a18, glow: 0xff9a3c, glass: 0xffc890 }, engines: [{ x: 0, y: 0.03, z: -2.05, r: 0.3 }, { x: 0.62, y: 0.03, z: -1.4, r: 0.13 }, { x: -0.62, y: 0.03, z: -1.4, r: 0.13 }] }),
    brigA: from("brig", brigA, { colors: { top: 0x557a80, accent: 0xb8323a } }),
    brigB: from("brig", brigB, { len: 4.2, colors: { top: 0x5e7066, hull: 0x44544c } }),
    frigateA: from("frigate", frigateA, { colors: { top: 0x5c6478, hull: 0x424a5e, dark: 0x262b3a } }),
    frigateB: from("frigate", frigateB, { len: 5.4, colors: { top: 0x4a3e4e, hull: 0x342a3a } }),
    junkA: from("junk", junkA, { colors: { top: 0xa0522d, hull: 0x7e3e22 } }),
    junkB: from("junk", junkB, { flame: 0xff9a3c, colors: { top: 0x6e2e32, hull: 0x522226, dark: 0x321418, glow: 0xff9a3c } }),
  };
}
