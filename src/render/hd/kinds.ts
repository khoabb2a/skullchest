import { PAL } from "../palette";
import { LAYER } from "./surface";

// Chất liệu của từng mặt trong mô hình (thuộc tính aMat). Mô hình cũ chỉ khai màu, nên chất liệu suy từ màu trong
// bảng màu; màu lạ thì dùng chất liệu mặc định của bộ dựng (tàu: sơn, đảo: đá).

export const K = { paint: 0, metal: 1, rock: 2, soil: 3, crystal: 4, glass: 5, gold: 6, plate: 7, deck: 8, cloth: 9, skin: 10, wood: 11, light: 12, solar: 13, bone: 14, rough: 15, canopy: 16, dust: 17 } as const;
export type Kind = (typeof K)[keyof typeof K];

interface Def {
  /** Lớp vân (-1 = trơn), số đơn vị thế giới trên một ô vân, độ gồ. */
  layer: number;
  tile: number;
  bump: number;
  rough: number;
  metal: number;
  /** Vân ảnh hưởng màu tới mức nào; viền sáng ngược sáng. */
  tint: number;
  rim: number;
  /** Trộn ba mặt chiếu (khối cong) thay vì lấy một mặt (khối phẳng). */
  blend: boolean;
}

const d = (layer: number, tile: number, bump: number, rough: number, metal: number, tint: number, rim: number, blend = false): Def => ({ layer, tile, bump, rough, metal, tint, rim, blend });

export const KIND_DEFS: Def[] = [
  d(LAYER.panel, 2.3, 1.0, 0.42, 0.28, 0.85, 0.5), // paint
  d(LAYER.metal, 1.6, 0.8, 0.44, 0.5, 0.9, 0.45), // metal
  d(LAYER.rock, 3.4, 1.35, 0.94, 0.0, 1.15, 0.35, true), // rock
  d(LAYER.soil, 2.6, 0.9, 0.96, 0.0, 1.1, 0.25, true), // soil
  d(-1, 1, 0, 0.12, 0.05, 0, 1.6), // crystal
  d(-1, 1, 0, 0.06, 0.2, 0, 1.0), // glass
  d(LAYER.metal, 1.1, 0.6, 0.34, 0.62, 0.7, 0.6), // gold
  d(LAYER.panel, 4.2, 1.1, 0.5, 0.4, 1.0, 0.3), // plate
  d(LAYER.deck, 4.6, 0.9, 0.56, 0.35, 0.85, 0.15), // deck
  d(LAYER.metal, 2.0, 0.3, 0.8, 0.0, 0.5, 0.5), // cloth
  d(LAYER.skin, 1.7, 1.1, 0.34, 0.0, 1.2, 1.2, true), // skin
  d(LAYER.metal, 0.9, 1.0, 0.62, 0.05, 1.3, 0.3), // wood
  d(-1, 1, 0, 0.5, 0.0, 0, 0), // light
  d(LAYER.solar, 1.5, 0.8, 0.22, 0.55, 1.2, 0.4), // solar
  d(LAYER.rock, 5.0, 0.4, 0.62, 0.0, 0.4, 0.5, true), // bone
  d(LAYER.metal, 2.0, 0.5, 0.7, 0.1, 0.6, 0.3), // rough
  d(-1, 1, 0, 0.07, 0.75, 0, 1.4), // canopy
  d(LAYER.soil, 5.2, 0.48, 0.97, 0.0, 0.95, 0.2, true), // dust: đất mịn trên mặt rộng
];

/** Chất liệu cho ánh sáng đi xuyên: màu ngả thêm khi xuyên qua (tuyến tính), độ mạnh. Chất liệu không kể ở đây thì đặc. */
export const SOFT: Partial<Record<Kind, [number, number, number, number]>> = {
  [K.skin]: [0.55, 0.07, 0.18, 2.2], // thịt: ửng đỏ hồng
  [K.crystal]: [0, 0, 0, 1.4],
  [K.cloth]: [0.02, 0.012, 0.006, 0.8],
};

const M = new Map<number, Kind>();
const put = (k: Kind, ...c: number[]): void => c.forEach((x) => M.set(x, k));
put(K.metal, PAL.iron, PAL.ironDark, PAL.black, PAL.gull, PAL.gullWing, 0x2a2f3c, 0x262c40, 0x5c6a8e, 0x4a4e5e, 0x9a9eb0, 0x2a2024);
put(K.gold, PAL.gold, PAL.goldDark, PAL.trimGold, 0xb07a20);
put(K.rock, PAL.rock, PAL.rockLight, PAL.rockDark, PAL.stone, PAL.stoneDark, PAL.dirt, PAL.dirtDark);
put(K.soil, PAL.grass, PAL.grassLight, PAL.grassDark, PAL.grassDeep, PAL.moss, PAL.sand, PAL.sandShade, PAL.sandWet);
put(K.crystal, PAL.palmA, PAL.palmB, PAL.leaf, PAL.leafDark, PAL.leafLight, PAL.pine, PAL.pineLight, PAL.gem, PAL.ruby);
put(K.glass, PAL.glass, PAL.winDark);
put(K.plate, PAL.hullPanel, PAL.hullPanelLight, PAL.hullPanelDark, PAL.rust);
put(K.deck, PAL.deck);
put(K.solar, PAL.solar);
put(K.metal, PAL.solarLine, PAL.deckSeam);
put(K.wood, PAL.wood, PAL.woodDark, PAL.woodLight, PAL.plank, PAL.plankDark);
put(K.bone, PAL.bone, PAL.boneShade);
put(K.cloth, PAL.cream, PAL.creamShade, PAL.crimson, PAL.crimsonDark);
put(K.rough, PAL.trunk, PAL.trunkLight, PAL.blossom, PAL.blossomLight, PAL.hazard, PAL.breach, PAL.socket);

export function kindOf(hex: number, fallback: Kind, emit: number): Kind {
  if (emit > 1.02) return M.get(hex) === K.crystal ? K.crystal : K.light;
  return M.get(hex) ?? fallback;
}
