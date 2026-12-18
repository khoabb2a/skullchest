import * as THREE from "three";
import type { LootKind, ShipClassDef } from "../data/types";
import { Builder } from "./builder";
import { litMaterial } from "./materials";
import { PAL } from "./palette";

// Tàu dựng bằng code: thân vuốt theo các mặt cắt (loft), boong ván, lan can, lâu đuôi có cửa sổ,
// cột buồm, buồm cong ô màu theo bitmap (đầu lâu, sọc, chữ thập), cần mũi, buồm tam giác, cờ, pháo.
// Cả con tàu là MỘT mesh (một draw call); chồng hàng trên boong là mesh thứ hai, dựng lại khi đổi.

type Kind = "pirate" | "merchant" | "navy" | "admiral" | "trader" | "junk";

interface HullSpec {
  len: number;
  beam: number;
  deck: number;
  hull: number;
  hullDark: number;
  trim: number;
  sails: { main: string[]; top: string[]; pal: Record<string, number>; fore?: string[]; glow?: Record<string, number> };
  flag: string[];
  flagPal: Record<string, number>;
  /** Cột buồm: vị trí dọc thân (z), chiều cao, tỉ lệ buồm. Cột đầu tiên mang cờ. */
  masts: { z: number; h: number; s: number }[];
  /** Độ dài lâu đuôi. */
  quarter: number;
  /** Góc bẻ buồm. */
  brace: number;
  /** Chỗ đặt chồng hàng trên boong (giữa lâu đuôi và cột buồm gần nhất). */
  cargoZ?: number;
}

// Buồm vẽ như tranh pixel: mỗi ký tự là một ô màu trên mặt buồm cong.
const SAIL_PIRATE_MAIN = [
  "rrrrrrrrrrrrr",
  "rrrrrwwwrrrrr",
  "rrrrwwwwwrrrr",
  "rrrrwkwkwrrrr",
  "rrrrwwwwwrrrr",
  "rrrrrwkwrrrrr",
  "rrrwrrrrrwrrr",
  "rrrrwrrrwrrrr",
  "rrrrrrrrrrrrr",
];
const SAIL_PIRATE_TOP = ["wwwwwwwww", "rrrrrrrrr", "rrrrrrrrr", "rrrrrrrrr", "rrrrrrrrr"];
const SAIL_PIRATE_FORE = ["rrrrrrrrrrrrr", "rrrrrrrrrrrrr", "rrrrrrrrrrrrr", "kkkkkkkkkkkkk", "rrrrrrrrrrrrr", "rrrrrrrrrrrrr", "rrrrrrrrrrrrr", "rrrrrrrrrrrrr", "rrrrrrrrrrrrr"];
const SAIL_MERCHANT_MAIN = ["wwrrwwrrwwrrw", "wwrrwwrrwwrrw", "wwrrwwrrwwrrw", "wwrrwwrrwwrrw", "wwrrwwrrwwrrw", "wwrrwwrrwwrrw", "wwrrwwrrwwrrw", "wwrrwwrrwwrrw", "wwrrwwrrwwrrw"];
const SAIL_MERCHANT_TOP = ["wrrwwrrww", "wrrwwrrww", "wrrwwrrww", "wrrwwrrww", "wrrwwrrww"];
const SAIL_NAVY_MAIN = ["wwwwwbbwwwwww", "wwwwwbbwwwwww", "wwwwwbbwwwwww", "wwwwwbbwwwwww", "bbbbbbbbbbbbb", "wwwwwbbwwwwww", "wwwwwbbwwwwww", "wwwwwbbwwwwww", "wwwwwbbwwwwww"];
const SAIL_NAVY_TOP = ["wwwwbwwww", "wwwwbwwww", "bbbbbbbbb", "wwwwbwwww", "wwwwbwwww"];
// Đô đốc Sắt: buồm trắng viền vàng, mỏ neo sắt giữa buồm
const SAIL_ADMIRAL_MAIN = [
  "yyyyyyyyyyyyy",
  "ywwwwwkwwwwwy",
  "ywwwwkkkwwwwy",
  "ywwwwwkwwwwwy",
  "ywwwwwkwwwwwy",
  "ywkwwwkwwwkwy",
  "ywwkkkkkkkwwy",
  "ywwwwwwwwwwwy",
  "yyyyyyyyyyyyy",
];
const SAIL_ADMIRAL_TOP = ["yyyyyyyyy", "ywwwwwwwy", "ywwwkwwwy", "ywwwwwwwy", "yyyyyyyyy"];
// tàu buôn lưu động: buồm sọc xanh ngọc, đồng xu vàng ở giữa
const SAIL_TRADER_MAIN = [
  "ttwwttwwttwwt",
  "ttwwttwwttwwt",
  "ttwwtyyyttwwt",
  "ttwwyydyytwwt",
  "ttwwydyydywwt",
  "ttwwyydyytwwt",
  "ttwwtyyyttwwt",
  "ttwwttwwttwwt",
  "ttwwttwwttwwt",
];
const SAIL_TRADER_TOP = ["twwttwwtt", "twwttwwtt", "twwttwwtt", "twwttwwtt", "twwttwwtt"];

// Thuyền vàng: buồm vàng kem, đồng xu lớn giữa buồm chính
const SAIL_GOLD_MAIN = ["yywwyywwyyw", "yywwyywwyyw", "yywwdddwyyw", "yywdyyydwyw", "yywdyddydyw", "yywdyyydwyw", "yywwdddwyyw", "yywwyywwyyw"];
const SAIL_GOLD_TOP = ["ywwyywwyy", "ywwyywwyy", "ywwyywwyy", "ywwyywwyy"];
// tàu chỉ huy hải quân: buồm trắng viền xanh, sọc xanh giữa
const SAIL_CAPTAIN_MAIN = ["bbbbbbbbbbb", "bwwwwwwwwwb", "bwwwbbbwwwb", "bwwwwwwwwwb", "bwwwbbbwwwb", "bwwwwwwwwwb", "bbbbbbbbbbb"];

// Thuyền Mành: buồm vải nâu đỏ có nẹp tre ngang (kiểu thuyền buồm phương Đông), buồm chính có mặt trời
const SAIL_JUNK = ["rrrrrrr", "rrrrrrr", "kkkkkkk", "rrrrrrr", "rrrrrrr", "kkkkkkk", "rrrrrrr", "rrrrrrr", "kkkkkkk", "rrrrrrr", "rrrrrrr"];
const SAIL_JUNK_MAIN = ["rrrrrrr", "rrrrrrr", "kkkkkkk", "rrryrrr", "rryyyrr", "kkyyykk", "rryyyrr", "rrryrrr", "kkkkkkk", "rrrrrrr", "rrrrrrr"];

// Buồm năng lượng (không gian): ô màu chính tự phát sáng (aEmit > 1), hình đầu lâu giữ màu xương.
const GLOW = 1.5;
const PIRATE_SAILS = { main: SAIL_PIRATE_MAIN, top: SAIL_PIRATE_TOP, fore: SAIL_PIRATE_FORE, pal: { r: PAL.plasma, w: PAL.cream, k: 0x0f3550 }, glow: { r: GLOW } };
const PIRATE_FLAG = { flag: ["kkkkk", "kwkwk", "kkwkk", "kkkkk"], flagPal: { k: PAL.black, w: PAL.bone } };

/** Mô hình theo dòng tàu (ModelKind trong dữ liệu). */
const SPECS: Record<string, HullSpec & { kind: Kind }> = {
  sloop: {
    kind: "pirate", len: 3.4, beam: 0.78, deck: 0.62, hull: PAL.hullPlayer, hullDark: PAL.hullPlayerDark, trim: PAL.trimGold,
    sails: PIRATE_SAILS, ...PIRATE_FLAG, masts: [{ z: 0.35, h: 3.9, s: 1 }], quarter: 0.8, brace: 0.55,
  },
  brig: {
    kind: "pirate", len: 3.9, beam: 0.88, deck: 0.64, hull: PAL.hullPlayer, hullDark: PAL.hullPlayerDark, trim: PAL.trimGold,
    sails: PIRATE_SAILS, ...PIRATE_FLAG, masts: [{ z: -0.3, h: 4.15, s: 1.05 }, { z: 0.95, h: 3.6, s: 0.85 }], quarter: 0.85, brace: 0.55, cargoZ: -0.72,
  },
  frigate: {
    kind: "pirate", len: 4.4, beam: 0.98, deck: 0.68, hull: 0x3f2a2c, hullDark: 0x2a1c22, trim: PAL.trimGold,
    sails: PIRATE_SAILS, ...PIRATE_FLAG, masts: [{ z: 0.0, h: 4.45, s: 1.12 }, { z: 1.25, h: 3.85, s: 0.9 }, { z: -1.15, h: 3.6, s: 0.8 }], quarter: 0.95, brace: 0.55, cargoZ: -0.58,
  },
  junk: {
    kind: "junk", len: 3.9, beam: 0.95, deck: 0.6, hull: 0x6e3b26, hullDark: 0x4a2618, trim: PAL.crimson,
    sails: { main: SAIL_JUNK_MAIN, top: SAIL_JUNK, fore: SAIL_JUNK, pal: { r: PAL.plasma, k: 0x0f3550, y: PAL.gold }, glow: { r: GLOW } },
    flag: ["rrrrr", "ryyyr", "rrrr."], flagPal: { r: PAL.crimson, y: PAL.gold },
    masts: [{ z: -0.05, h: 4.0, s: 1 }, { z: 1.0, h: 3.25, s: 0.78 }, { z: -1.2, h: 2.95, s: 0.68 }], quarter: 1.1, brace: 0.5, cargoZ: 0.45,
  },
  goldship: {
    kind: "merchant", len: 4.0, beam: 0.95, deck: 0.62, hull: 0x5a3a52, hullDark: 0x3c2438, trim: PAL.gold,
    sails: { main: SAIL_GOLD_MAIN, top: SAIL_GOLD_TOP, pal: { y: PAL.gold, w: PAL.cream, d: PAL.goldDark }, glow: { y: GLOW } },
    flag: ["yyyyy", "ydddy", "yyyyy"], flagPal: { y: PAL.gold, d: PAL.goldDark },
    masts: [{ z: -0.2, h: 4.0, s: 1.02 }, { z: 1.05, h: 3.5, s: 0.84 }], quarter: 1.0, brace: 0.55,
  },
  captain: {
    kind: "navy", len: 4.0, beam: 0.86, deck: 0.66, hull: PAL.hullNavy, hullDark: PAL.hullNavyDark, trim: PAL.trimGold,
    sails: { main: SAIL_CAPTAIN_MAIN, top: SAIL_NAVY_TOP, pal: { w: PAL.energyFoe, b: PAL.energyFoeDark }, glow: { w: GLOW } },
    flag: ["rrrrrrrr", "ryyyyrr.", "rrrrrr.."], flagPal: { r: PAL.red, y: PAL.gold },
    masts: [{ z: -0.2, h: 4.4, s: 1.06 }, { z: 1.05, h: 3.8, s: 0.86 }], quarter: 0.9, brace: -0.5,
  },
  merchant: {
    kind: "merchant", len: 3.6, beam: 0.86, deck: 0.6, hull: PAL.hullMerchant, hullDark: PAL.hullMerchantDark, trim: PAL.trimGreen,
    // sọc vàng đất: khác hẳn buồm đỏ thẫm của người chơi
    sails: { main: SAIL_MERCHANT_MAIN, top: SAIL_MERCHANT_TOP, pal: { r: PAL.energyAmber, w: PAL.cream }, glow: { r: GLOW } },
    flag: ["ggggg", "wwwww", "ggggg"], flagPal: { g: PAL.trimGreen, w: PAL.cream },
    masts: [{ z: 0.2, h: 3.9, s: 1 }], quarter: 0.95, brace: 0.55,
  },
  navy: {
    kind: "navy", len: 3.6, beam: 0.8, deck: 0.64, hull: PAL.hullNavy, hullDark: PAL.hullNavyDark, trim: PAL.crimson,
    sails: { main: SAIL_NAVY_MAIN, top: SAIL_NAVY_TOP, pal: { w: PAL.energyFoe, b: PAL.energyFoeDark }, glow: { w: GLOW } },
    flag: ["rrrrrrr", "rrrrrr.", "rrrrr.."], flagPal: { r: PAL.red },
    masts: [{ z: 0.35, h: 4.1, s: 1 }], quarter: 0.8, brace: -0.5,
  },
  admiral: {
    kind: "admiral", len: 4.4, beam: 0.98, deck: 0.7, hull: 0x2a2a34, hullDark: 0x18161e, trim: PAL.trimGold,
    sails: { main: SAIL_ADMIRAL_MAIN, top: SAIL_ADMIRAL_TOP, pal: { w: PAL.energyFoe, y: PAL.trimGold, k: PAL.ironDark }, glow: { w: GLOW } },
    flag: ["rrrrrrrrr", "rrryyyrrr", "rrrrrrrr.", "rrrrrrr.."], flagPal: { r: PAL.red, y: PAL.gold },
    masts: [{ z: -0.15, h: 4.7, s: 1.15 }, { z: 1.15, h: 4.0, s: 0.92 }], quarter: 1.0, brace: -0.5,
  },
  trader: {
    kind: "trader", len: 3.8, beam: 0.92, deck: 0.6, hull: 0x7a4f8a, hullDark: 0x553665, trim: PAL.gold,
    sails: { main: SAIL_TRADER_MAIN, top: SAIL_TRADER_TOP, pal: { t: PAL.roofTeal, w: PAL.cream, y: PAL.gold, d: PAL.goldDark }, glow: { t: GLOW } },
    flag: ["yyyyy", "ydddy", "yyyyy"], flagPal: { y: PAL.gold, d: PAL.goldDark },
    masts: [{ z: -0.35, h: 3.9, s: 1 }], quarter: 0.9, brace: 0.55,
  },
};

/** Độ dài thân của một dòng tàu (để vẽ vệt sóng sau đuôi). */
/** Miệng phun động cơ theo mô hình, toạ độ cục bộ của tàu (+z là mũi): x, y, z của mặt phun và bán kính ống. */
export function engineMounts(model: string): { x: number; y: number; z: number; r: number }[] {
  const S = SPECS[model] ?? SPECS.merchant!;
  const r = 0.15 * Math.max(1, S.beam / 0.85);
  const xs = S.masts.length > 1 || S.kind === "admiral" ? [-1, 1] : [0];
  return xs.map((sg) => ({ x: sg * S.beam * 0.45, y: 0.14, z: -S.len / 2 - 0.42, r }));
}

/** Màu lửa động cơ theo phe: phe ta xanh lơ, hải quân và đô đốc đỏ, tàu buôn hổ phách. */
export function engineColor(model: string): number {
  const k = (SPECS[model] ?? SPECS.merchant!).kind;
  return k === "pirate" || k === "junk" ? PAL.plasma : k === "navy" || k === "admiral" ? PAL.engineFoe : PAL.energyAmber;
}

export function hullLength(model: string): number {
  return SPECS[model]?.len ?? 3.5;
}

/** Nửa bề rộng thân theo t (0 = đuôi, 1 = mũi). */
function halfWidth(t: number, beam: number): number {
  if (t < 0.42) return beam * (0.74 + 0.26 * Math.sin((t / 0.42) * Math.PI * 0.5));
  const k = (t - 0.42) / 0.58;
  return beam * (1 - Math.pow(k, 1.9));
}

/** Độ cao mép boong theo t: vồng lên ở mũi và đuôi. */
function sheer(t: number, deck: number): number {
  return deck + 0.42 * (t - 0.45) * (t - 0.45);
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
      // hai mặt cùng hình vẽ (vải buồm thấy được cả từ phía sau)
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

function hull(b: Builder, S: HullSpec): void {
  const N = 12;
  const z0 = -S.len / 2, z1 = S.len / 2 + 0.05;
  // mặt cắt: [x tỉ lệ theo nửa bề rộng, y], từ mép boong xuống sống thuyền
  const sec = (t: number): number[][] => {
    const w = halfWidth(t, S.beam), yd = sheer(t, S.deck);
    return [
      [w, yd],
      [w * 1.0, yd - 0.13],
      [w * 0.98, 0.3],
      [w * 0.8, 0.02],
      [w * 0.35, -0.28],
      [0, -0.34],
    ];
  };
  const bandColor = [S.trim, S.hull, S.hullDark, PAL.iron, PAL.ironDark];
  for (let i = 0; i < N; i++) {
    const ta = i / N, tb = (i + 1) / N;
    const za = z0 + ta * (z1 - z0), zb = z0 + tb * (z1 - z0);
    const A = sec(ta), B = sec(tb);
    for (let k = 0; k < A.length - 1; k++) {
      const col = bandColor[k]!;
      for (const s of [1, -1]) {
        const a0 = [A[k]![0]! * s, A[k]![1]!, za], a1 = [A[k + 1]![0]! * s, A[k + 1]![1]!, za];
        const b0 = [B[k]![0]! * s, B[k]![1]!, zb], b1 = [B[k + 1]![0]! * s, B[k + 1]![1]!, zb];
        if (s === 1) b.quad(a0, b0, b1, a1, col);
        else b.quad(a0, a1, b1, b0, col);
      }
    }
    // boong: ván chạy dọc thân, bốn dải màu xen kẽ
    const wa = halfWidth(ta, S.beam) * 0.94, wb = halfWidth(tb, S.beam) * 0.94;
    const ya = sheer(ta, S.deck) - 0.03, yb = sheer(tb, S.deck) - 0.03;
    for (let k = 0; k < 4; k++) {
      const u0 = -1 + k * 0.5, u1 = u0 + 0.5;
      b.quad([wa * u0, ya, za], [wb * u0, yb, zb], [wb * u1, yb, zb], [wa * u1, ya, za], k % 2 ? PAL.plank : PAL.plankDark);
    }
    // lan can: dải gỗ tối dựng đứng trên mép boong
    for (const s of [1, -1]) {
      const pa = [halfWidth(ta, S.beam) * s, sheer(ta, S.deck), za], pb = [halfWidth(tb, S.beam) * s, sheer(tb, S.deck), zb];
      const qa = [pa[0]! * 0.97, pa[1]! + 0.11, za], qb = [pb[0]! * 0.97, pb[1]! + 0.11, zb];
      if (s === 1) b.quad2(pa, pb, qb, qa, PAL.woodDark, S.hullDark);
      else b.quad2(pa, qa, qb, pb, PAL.woodDark, S.hullDark);
    }
  }
  // tấm đuôi (transom)
  const T = sec(0);
  const cy = (T[0]![1]! + T[T.length - 1]![1]!) / 2;
  for (let k = 0; k < T.length - 1; k++)
    for (const s of [1, -1]) {
      const a = [T[k]![0]! * s, T[k]![1]!, z0], c = [T[k + 1]![0]! * s, T[k + 1]![1]!, z0];
      if (s === 1) b.tri([0, cy, z0], a, c, k === 0 ? S.trim : S.hullDark);
      else b.tri([0, cy, z0], c, a, k === 0 ? S.trim : S.hullDark);
    }
  b.tri([-T[0]![0]!, T[0]![1]!, z0], [T[0]![0]!, T[0]![1]!, z0], [0, cy, z0], S.hullDark);
}

export interface ShipModel {
  group: THREE.Group;
  /** Mesh chính (đổi vật liệu khi trúng đạn). */
  body: THREE.Mesh;
  /** Nhóm chồng hàng trên boong (chỉ tàu người chơi dùng). */
  cargo: THREE.Group;
  /** Độ cao boong chỗ đặt chồng hàng. */
  cargoY: number;
}

export function makeShip(cls: ShipClassDef, tier = 1): ShipModel {
  const S = SPECS[cls.model] ?? SPECS.merchant!;
  const kind = S.kind;
  const b = new Builder();
  hull(b, S);
  const L = S.len;
  const deckY = (z: number): number => sheer((z + L / 2) / L, S.deck);

  // lâu đuôi: khối nâng cao ở đuôi tàu, cửa sổ phát sáng ban đêm, đèn lồng
  const qz0 = -L / 2 + 0.02, qz1 = -L / 2 + S.quarter;
  const qw = halfWidth(0.12, S.beam) * 0.92;
  const qy = sheer(0.1, S.deck) - 0.03;
  const qd = qz1 - qz0, qc = (qz0 + qz1) / 2;
  b.block(qw * 2, 0.4, qd, kind === "navy" ? PAL.trimWhite : kind === "admiral" ? PAL.iron : S.hull, { y: qy, z: qc });
  // sàn lâu đuôi lát ván, viền mép màu trang trí
  b.block(qw * 2 - 0.02, 0.03, qd - 0.02, PAL.plank, { y: qy + 0.4, z: qc });
  for (const s of [-1, 1]) b.block(0.05, 0.1, qd, S.trim, { x: s * qw, y: qy + 0.4, z: qc });
  b.block(qw * 2, 0.1, 0.05, S.trim, { y: qy + 0.4, z: qz0 + 0.02 });
  for (const x of [-qw * 0.5, 0, qw * 0.5]) b.box(0.16, 0.13, 0.03, PAL.window, { x, y: qy + 0.22, z: qz0 - 0.01 }, 1);
  b.box(0.16, 0.13, 0.03, PAL.window, { x: qw + 0.01, y: qy + 0.22, z: qc, ry: Math.PI / 2 }, 1);
  b.box(0.16, 0.13, 0.03, PAL.window, { x: -qw - 0.01, y: qy + 0.22, z: qc, ry: Math.PI / 2 }, 1);
  b.cyl(0.02, 0.02, 0.35, 4, PAL.woodDark, { x: 0, y: qy + 0.42, z: qz0 + 0.05 });
  b.box(0.13, 0.15, 0.13, PAL.lamp, { x: 0, y: qy + 0.8, z: qz0 + 0.05 }, 1);
  // bánh lái trên lâu đuôi
  b.cyl(0.13, 0.13, 0.03, 8, PAL.woodDark, { y: qy + 0.62, z: qz1 - 0.15, rx: Math.PI / 2 });
  // bậc Tinh nhuệ: hai đèn đuôi
  if (tier >= 3)
    for (const s of [-1, 1]) {
      b.cyl(0.02, 0.02, 0.3, 4, PAL.woodDark, { x: s * qw, y: qy + 0.45, z: qz0 + 0.05 });
      b.box(0.12, 0.14, 0.12, PAL.lamp, { x: s * qw, y: qy + 0.78, z: qz0 + 0.05 }, 1);
    }

  // cột buồm, xà ngang, buồm; xà và buồm xoay chéo quanh cột (như khi bẻ buồm đón gió) để nhìn từ trên
  // không bao giờ thấy buồm mỏng dẹt thành một vạch, dù tàu chạy hướng nào
  S.masts.forEach((m, i) => {
    const sc = m.s;
    const mastH = m.h + (tier >= 4 && i === 0 ? 0.35 : 0);
    const dy = deckY(m.z);
    b.cyl(0.055 * Math.max(1, sc), 0.075 * Math.max(1, sc), mastH - dy, 6, PAL.iron, { y: dy, z: m.z });
    b.push({ z: m.z, ry: S.brace });
    const yard = (y: number, w: number): void => {
      b.add(new THREE.CylinderGeometry(0.035, 0.035, w, 5), PAL.ironDark, { y, z: 0.07, rz: Math.PI / 2 });
    };
    if (kind === "junk") {
      // buồm cánh dơi: một tấm cao, nẹp ngang, lệch về sau cột; xà trên chếch lên
      const top = mastH - 0.2, h = (mastH - dy) * 0.74, w = 1.55 * sc;
      yard(top, w * 1.02);
      yard(top - h, w * 1.05);
      b.push({ y: top - 0.02, z: -0.05 });
      sail(b, w, h, 0.18 * sc, i === 0 ? S.sails.main : (S.sails.fore ?? S.sails.main), S.sails.pal, S.sails.glow);
      b.pop();
      b.pop();
      if (i === 0) {
        b.push({ y: mastH + 0.02, z: m.z });
        flag(b, tier >= 4 ? 0.7 : 0.5, tier >= 4 ? 0.48 : 0.34, S.flag, S.flagPal);
        b.pop();
      }
      return;
    }
    const mainH = 1.1 * sc, topH = 0.7 * sc;
    const mainTop = mastH - 1.05 * sc, topTop = mastH - 0.3;
    yard(mainTop, 2.05 * sc);
    yard(mainTop - mainH, 1.85 * sc);
    yard(topTop, 1.5 * sc);
    const mainBmp = i === 0 ? S.sails.main : (S.sails.fore ?? S.sails.main);
    b.push({ y: mainTop - 0.02, z: 0.09 });
    sail(b, 1.95 * sc, mainH - 0.05, 0.32 * sc, mainBmp, S.sails.pal, S.sails.glow);
    b.pop();
    b.push({ y: topTop - 0.02, z: 0.09 });
    sail(b, 1.4 * sc, topH, 0.22 * sc, S.sails.top, S.sails.pal, S.sails.glow);
    b.pop();
    b.pop();
    // tổ quạ (đài quan sát) và cờ trên đỉnh cột chính
    b.cyl(0.17 * sc, 0.13 * sc, 0.14, 8, PAL.woodDark, { y: mainTop + 0.2, z: m.z });
    if (i === 0) {
      const big = tier >= 4 ? 1.4 : 1;
      const wide = kind === "navy" || kind === "admiral" ? 0.7 : 0.5;
      b.push({ y: mastH + 0.02, z: m.z });
      flag(b, wide * big, (kind === "navy" ? 0.3 : 0.34) * big, S.flag, S.flagPal);
      b.pop();
    }
  });

  // cần mũi và buồm tam giác (nối tới cột gần mũi nhất)
  const bowY = sheer(1, S.deck);
  const fore = S.masts.reduce((a, m) => (m.z > a.z ? m : a), S.masts[0]!);
  if (kind !== "junk") {
    b.beam([0, bowY - 0.04, L / 2 - 0.15], [0, bowY + 0.32, L / 2 + 0.75], 0.04, PAL.woodDark);
    const jibCol = kind === "navy" || kind === "admiral" ? PAL.energyFoe : kind === "pirate" ? PAL.plasma : PAL.energyAmber;
    b.quad2([0, bowY + 0.32, L / 2 + 0.7], [0, fore.h - 0.55, fore.z + 0.12], [0, 1.55, fore.z + 0.35], [0, bowY + 0.32, L / 2 + 0.7], jibCol, jibCol, GLOW);
  } else {
    // mắt thuyền vẽ hai bên mũi (lòng trắng, con ngươi đen), bánh lái lớn sau đuôi
    for (const side of [1, -1]) {
      const z = L / 2 - 0.55, t = (z + L / 2) / L, x = side * (halfWidth(t, S.beam) + 0.012);
      b.box(0.02, 0.16, 0.26, PAL.bone, { x, y: sheer(t, S.deck) - 0.2, z });
      b.box(0.025, 0.1, 0.1, PAL.black, { x: x + side * 0.004, y: sheer(t, S.deck) - 0.2, z: z + 0.04 });
    }
    b.box(0.08, 0.6, 0.34, S.hullDark, { y: 0.05, z: -L / 2 - 0.12 });
  }

  const tipCol = kind === "pirate" || kind === "junk" ? PAL.plasma : kind === "navy" || kind === "admiral" ? PAL.engineFoe : PAL.energyAmber;
  // pháo: nòng sắt thò ra mạn, đầu nòng phát sáng theo phe; theo vị trí lắp trong dữ liệu (offset.x dương = mạn phải = -x của mô hình)
  for (const h of cls.hardpoints) {
    const x = -h.offset[0], z = h.offset[1];
    if (h.position === "deck") {
      b.cyl(0.05, 0.06, 0.22, 5, PAL.woodDark, { x, y: deckY(z) - 0.03, z });
      b.add(new THREE.CylinderGeometry(0.045, 0.06, 0.4, 6), PAL.ironDark, { x, y: deckY(z) + 0.24, z: z + 0.05, rx: Math.PI / 2 });
      b.box(0.07, 0.07, 0.04, tipCol, { x, y: deckY(z) + 0.24, z: z + 0.26 }, 2.2);
      continue;
    }
    const t = (z + L / 2) / L;
    const y = sheer(t, S.deck) - 0.1;
    if (h.position === "bow") {
      b.add(new THREE.CylinderGeometry(0.06, 0.08, 0.5, 6), PAL.ironDark, { x, y: y + 0.12, z: z - 0.05, rx: Math.PI / 2 });
      b.box(0.08, 0.08, 0.04, tipCol, { x, y: y + 0.12, z: z + 0.21 }, 2.2);
      continue;
    }
    if (h.position === "stern") {
      b.add(new THREE.CylinderGeometry(0.06, 0.07, 0.4, 6), PAL.black, { x, y: qy + 0.15, z: qz0 - 0.12, rx: Math.PI / 2 });
      continue;
    }
    const side = Math.sign(x) || 1;
    const hw = halfWidth(t, S.beam);
    b.box(0.03, 0.15, 0.18, PAL.black, { x: side * (hw + 0.005), y: y - 0.05, z });
    b.add(new THREE.CylinderGeometry(0.055, 0.07, 0.34, 6), PAL.ironDark, { x: side * (hw + 0.1), y: y - 0.05, z, rz: Math.PI / 2 });
    b.box(0.04, 0.07, 0.07, tipCol, { x: side * (hw + 0.28), y: y - 0.05, z }, 2.2);
  }
  // ô cửa pháo trang trí dọc mạn tàu hải quân và tàu lớn
  const ports = kind === "navy" ? [0.95, -0.1, -0.9] : kind === "admiral" || cls.model === "frigate" ? [1.5, 0.95, 0.4, -0.15, -0.7, -1.25] : [];
  for (const z of ports)
    for (const side of [1, -1]) {
      const t = (z + L / 2) / L;
      b.box(0.03, 0.13, 0.16, PAL.black, { x: side * (halfWidth(t, S.beam) + 0.005), y: sheer(t, S.deck) - 0.15, z });
    }
  // Đô đốc Sắt: đai thép dọc thân
  if (kind === "admiral")
    for (let z = -L / 2 + 0.35; z < L / 2 - 0.4; z += 0.42)
      for (const side of [1, -1]) {
        const t = (z + L / 2) / L;
        b.box(0.035, 0.42, 0.07, PAL.ironDark, { x: side * (halfWidth(t, S.beam) + 0.01), y: sheer(t, S.deck) - 0.35, z });
      }
  // bậc Gia cố trở lên: nẹp đồng dọc mạn
  if (tier >= 2 && (kind === "pirate" || kind === "junk"))
    for (let z = -L / 2 + 0.45; z < L / 2 - 0.5; z += 0.38)
      for (const side of [1, -1]) {
        const t = (z + L / 2) / L;
        b.box(0.03, 0.36, 0.06, PAL.goldDark, { x: side * (halfWidth(t, S.beam) + 0.012), y: sheer(t, S.deck) - 0.34, z });
      }
  // hàng hoá cố định trên boong tàu buôn
  if (cls.model === "goldship") {
    lootInto(b, "chest", { x: 0.28, y: S.deck - 0.03, z: 0.35, ry: 0.2 });
    lootInto(b, "chest", { x: -0.26, y: S.deck - 0.03, z: 0.2, ry: -0.3 });
    lootInto(b, "chest", { x: 0.0, y: S.deck + 0.3, z: 0.28, ry: 0.5 });
  } else if (kind === "merchant") {
    lootInto(b, "crate", { x: 0.32, y: S.deck - 0.03, z: 0.95 });
    lootInto(b, "crate", { x: -0.3, y: S.deck - 0.03, z: 1.05, ry: 0.4 });
    lootInto(b, "ironbox", { x: 0.05, y: S.deck - 0.03, z: -0.35, ry: 0.2 });
  }
  // tàu buôn lưu động: mái che sọc ở mũi, rương hàng, dây đèn lồng
  if (kind === "trader") {
    const az = 0.85, ay = deckY(az);
    for (const x of [-0.42, 0.42]) for (const z of [az - 0.45, az + 0.45]) b.cyl(0.025, 0.025, 0.75, 4, PAL.woodDark, { x, y: ay, z });
    for (let i = 0; i < 6; i++) b.box(0.15, 0.04, 1.0, i % 2 ? PAL.cream : PAL.roofTeal, { x: -0.38 + i * 0.152, y: ay + 0.77 - Math.abs(i - 2.5) * 0.02, z: az });
    lootInto(b, "chest", { x: 0.18, y: ay - 0.03, z: az - 0.1, ry: 0.3 });
    lootInto(b, "crate", { x: -0.22, y: ay - 0.03, z: az + 0.2 });
    for (let i = 0; i < 5; i++) b.box(0.07, 0.09, 0.07, i % 2 ? PAL.lamp : PAL.ruby, { x: 0, y: 2.0 - Math.abs(i - 2) * 0.12, z: -0.35 + 0.25 + i * 0.24 }, 1);
  }
  // động cơ phi thuyền: ống sắt sau đuôi (thân chìm một phần vào đuôi tàu), vành viền, miệng phun tự phát sáng theo phe.
  // Vị trí miệng phun lấy từ engineMounts() để phần vẽ phun lửa đúng chỗ.
  const engCol = engineColor(cls.model);
  for (const m of engineMounts(cls.model)) {
    b.cyl(m.r, m.r * 1.15, 0.62, 8, PAL.iron, { x: m.x, y: m.y, z: m.z + 0.04, rx: Math.PI / 2 });
    b.cyl(m.r * 1.22, m.r * 1.22, 0.09, 8, S.trim, { x: m.x, y: m.y, z: m.z + 0.02, rx: Math.PI / 2 });
    b.cyl(m.r * 0.82, m.r * 0.82, 0.05, 8, engCol, { x: m.x, y: m.y, z: m.z - 0.02, rx: Math.PI / 2 }, 2.4);
  }
  // cuộn dây thừng trên boong
  b.cyl(0.14, 0.14, 0.07, 8, PAL.straw, { x: -0.38, y: S.deck - 0.02, z: L * 0.27 });

  const g = new THREE.Group();
  g.rotation.order = "YXZ";
  const body = new THREE.Mesh(b.build()!, litMaterial());
  body.castShadow = true;
  body.receiveShadow = true;
  g.add(body);
  const cargo = new THREE.Group();
  const cz = S.cargoZ ?? -0.35;
  const cargoY = sheer((cz + L / 2) / L, S.deck) - 0.03;
  cargo.position.set(0, cargoY, cz);
  g.add(cargo);
  if (kind === "navy") g.scale.setScalar(cls.model === "captain" ? 1.2 : 1.12);
  if (kind === "admiral") g.scale.setScalar(1.1);
  return { group: g, body, cargo, cargoY };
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
