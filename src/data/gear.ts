import { featureLevel } from "./unlocks";
import type { Cost } from "./progression";
import type { StatusEffectType } from "./types";
import type { Mods } from "./upgrades";

// Trang bị tàu (GDD v2, mục "Trang bị"): 6 ô, 5 phẩm chất, ghép 3 → 1, cường hóa theo ô (không theo món).
// Vũ khí lắp ở ụ pháo quyết định kiểu bắn và góc bắn; trang bị quyết định chỉ số nền.

export type GearSlot = "ordnance" | "hull" | "loader" | "sails" | "figurehead" | "compass";

export interface SlotDef {
  id: GearSlot;
  name: string;
  icon: string;
  /** Chỉ số chính và giá trị ở phẩm chất Trắng, cường hóa cấp 0. armor là số cộng thẳng, còn lại là tỉ lệ. */
  main: keyof Mods;
  base: number;
  /** Dòng phụ có thể ra ở ô này. */
  subs: (keyof Mods)[];
  /** Cấp thuyền trưởng mở ô. */
  unlock: number;
  /**
   * Ô phụ trợ (tốc độ, hồi kỹ năng, chí mạng): lớn mãi theo cấp thì tàu nhanh tới mức không lái nổi, chí mạng và hồi chiêu chạm trần. Quá cấp
   * `knee`, chỉ số chính chỉ thêm `after` mỗi cấp, phần còn lại thành chỉ số `extra` (mỗi cấp cộng `per` × hệ số phẩm chất).
   */
  soft?: { knee: number; after: number; extra: "maxHp" | "damage"; per: number };
}

export const GEAR_SLOTS: SlotDef[] = [
  { id: "ordnance", name: "Hỏa lực", icon: "powder", main: "damage", base: 0.05, subs: ["crit", "aoe", "range", "reload"], unlock: 1 },
  { id: "hull", name: "Giáp vỏ tàu", icon: "planks", main: "maxHp", base: 0.06, subs: ["armor", "regen", "damage"], unlock: 1 },
  { id: "loader", name: "Cơ cấu nạp đạn", icon: "reload", main: "reload", base: 0.05, subs: ["crit", "damage", "statusDur"], unlock: 3 },
  { id: "sails", name: "Buồm năng lượng", icon: "sail", main: "speed", base: 0.035, subs: ["cargoSlow", "pickup", "maxHp"], unlock: 3, soft: { knee: 15, after: 0.01, extra: "maxHp", per: 0.002 } },
  { id: "figurehead", name: "Mũi húc", icon: "hull", main: "skillCd", base: 0.04, subs: ["regen", "pickup", "bankGold"], unlock: 5, soft: { knee: 15, after: 0.01, extra: "damage", per: 0.0017 } },
  { id: "compass", name: "Bản đồ sao", icon: "spyglass", main: "crit", base: 0.025, subs: ["statusDur", "aoe", "range"], unlock: 5, soft: { knee: 25, after: 0.015, extra: "damage", per: 0.0017 } },
];

/** Giá trị một dòng phụ ở phẩm chất Trắng (phẩm chất cao hơn nhân thêm). armor là số cộng thẳng. */
export const SUB_BASE: Partial<Record<keyof Mods, number>> = {
  damage: 0.02, reload: 0.02, maxHp: 0.03, speed: 0.015, armor: 2, crit: 0.015, range: 0.03, pickup: 0.06,
  cargoSlow: 0.008, aoe: 0.06, statusDur: 0.06, regen: 0.0015, bankGold: 0.03, skillCd: 0.02,
};

export const STAT_NAME: Record<keyof Mods, string> = {
  damage: "sát thương", reload: "tốc độ bắn", range: "tầm bắn", speed: "tốc độ", armor: "giáp", maxHp: "máu", cargo: "ô hàng",
  pickup: "tầm vớt hàng", crit: "chí mạng", skillCd: "hồi kỹ năng nhanh", cargoSlow: "đỡ nặng hàng", aoe: "nổ lan", statusDur: "hiệu ứng lâu",
  regen: "hồi máu mỗi giây", bankGold: "vàng khi cất", extraChoice: "thẻ chọn thêm", ultCharge: "nạp tuyệt kỹ", ultPower: "sức mạnh tuyệt kỹ", ultTime: "tuyệt kỹ kéo dài", shield: "khiên",
};

export interface RarityDef {
  name: string;
  color: string;
  /** Nhân chỉ số chính, nhân dòng phụ, số dòng phụ, có dòng nội tại không. */
  main: number;
  sub: number;
  subs: number;
  passive: boolean;
}

/** Trắng → Lục → Lam → Tím → Vàng. */
export const RARITIES: RarityDef[] = [
  { name: "Trắng", color: "#d9d6cc", main: 1, sub: 1, subs: 0, passive: false },
  { name: "Lục", color: "#5fd38a", main: 1.6, sub: 1.2, subs: 1, passive: false },
  { name: "Lam", color: "#5aa9f0", main: 2.4, sub: 1.45, subs: 2, passive: false },
  { name: "Tím", color: "#b77ce8", main: 3.4, sub: 1.75, subs: 3, passive: true },
  { name: "Vàng", color: "#ffd84a", main: 4.6, sub: 2.1, subs: 4, passive: true },
];

/** Dòng nội tại (từ phẩm chất Tím): nguyên tố gắn vào mọi vũ khí hoặc chỉ số lớn. */
export interface GearPassive {
  id: string;
  name: string;
  desc: string;
  mods?: Partial<Mods>;
  element?: { type: StatusEffectType; chance: number };
}

export const GEAR_PASSIVES: GearPassive[] = [
  { id: "fire", name: "Đạn Lửa", desc: "Mọi phát bắn có 8% gây Cháy", element: { type: "burn", chance: 0.08 } },
  { id: "storm", name: "Sét Tinh Đồ", desc: "Mọi phát bắn có 7% gây Tê liệt", element: { type: "shock", chance: 0.07 } },
  { id: "breach", name: "Thép Xé Vỏ", desc: "Mọi phát bắn có 10% gây Thủng vỏ", element: { type: "breach", chance: 0.1 } },
  { id: "wind", name: "Gió Mặt Trời", desc: "+6% tốc độ, kỹ năng hồi nhanh hơn 6%", mods: { speed: 0.06, skillCd: 0.06 } },
  { id: "ward", name: "Thần Hộ Mệnh", desc: "+8% máu, hồi 0,5% máu mỗi giây khi yên", mods: { maxHp: 0.08, regen: 0.005 } },
];

/** Bộ trang bị (rơi khi săn boss): đủ 2, 4, 6 món cùng bộ thì cộng thêm. */
export interface GearSetDef {
  id: string;
  name: string;
  color: string;
  bonus: { n: number; desc: string; mods?: Partial<Mods>; element?: { type: StatusEffectType; chance: number } }[];
}

export const GEAR_SETS: GearSetDef[] = [
  { id: "iron", name: "Đô Đốc Sắt", color: "#ff8a6a", bonus: [{ n: 2, desc: "+12% máu", mods: { maxHp: 0.12 } }, { n: 4, desc: "+20 giáp", mods: { armor: 20 } }, { n: 6, desc: "+18% tốc độ bắn", mods: { reload: 0.18 } }] },
  { id: "ghost", name: "U Linh", color: "#5fffb0", bonus: [{ n: 2, desc: "+8% chí mạng", mods: { crit: 0.08 } }, { n: 4, desc: "+8% tốc độ, kỹ năng hồi nhanh 10%", mods: { speed: 0.08, skillCd: 0.1 } }, { n: 6, desc: "+45% sát thương tuyệt kỹ", mods: { ultPower: 0.45 } }] },
  { id: "abyss", name: "Vực Thẳm", color: "#b48aff", bonus: [{ n: 2, desc: "+18% nổ lan", mods: { aoe: 0.18 } }, { n: 4, desc: "hồi 0,7% máu mỗi giây khi yên", mods: { regen: 0.007 } }, { n: 6, desc: "+20% sát thương", mods: { damage: 0.2 } }] },
  { id: "storm", name: "Bão Sấm", color: "#ffe45a", bonus: [{ n: 2, desc: "+10% tốc độ bắn", mods: { reload: 0.1 } }, { n: 4, desc: "mọi phát bắn có 8% gây Tê liệt", element: { type: "shock", chance: 0.08 } }, { n: 6, desc: "tuyệt kỹ nạp nhanh 45%", mods: { ultCharge: 0.45 } }] },
  { id: "twins", name: "Song Lôi", color: "#7fe8ff", bonus: [{ n: 2, desc: "+9% sát thương", mods: { damage: 0.09 } }, { n: 4, desc: "+12% tầm bắn", mods: { range: 0.12 } }, { n: 6, desc: "+22% tốc độ bắn", mods: { reload: 0.22 } }] },
  { id: "king", name: "Vương Miện Bão", color: "#ffb24a", bonus: [{ n: 2, desc: "+30% khiên", mods: { shield: 0.3 } }, { n: 4, desc: "+10% máu, +12 giáp", mods: { maxHp: 0.1, armor: 12 } }, { n: 6, desc: "tuyệt kỹ kéo dài 40%", mods: { ultTime: 0.4 } }] },
];

/** Cường hóa ô: mỗi cấp +8% chỉ số chính của món đang lắp; cấp tối đa = 5 × cấp thuyền trưởng. Từ cấp `late`, giá bớt vàng, thêm thép và carbon. */
export const ENHANCE = {
  perLevel: 0.08,
  perCaptain: 5,
  late: 30,
  cost: (lv: number): Cost => {
    const k = Math.max(0, lv - ENHANCE.late), n = lv - k;
    return { gold: 30 + 25 * n + 17 * k, iron: 1 + Math.floor(n / 2 + k * 1.1), ...(k ? { wood: Math.ceil(k * 0.5) } : {}) };
  },
};

/** Ghép 3 món cùng ô, cùng phẩm chất → 1 món phẩm chất cao hơn; mở từ cấp thuyền trưởng này. */
export const MERGE_LEVEL = featureLevel("merge");
/** Phân rã một món: nhận vàng và thép theo phẩm chất. */
export const SALVAGE: Cost[] = [{ gold: 15, iron: 1 }, { gold: 40, iron: 2 }, { gold: 100, iron: 5 }, { gold: 250, iron: 10 }, { gold: 600, iron: 20 }];
/** Túi đồ tối đa (đầy thì món mới tự phân rã). */
export const BAG_SIZE = 60;

/** Rơi đồ khi thắng màn: số món và tỉ lệ phẩm chất theo chương. */
export const GEAR_DROPS = {
  perWin: 1,
  bonusPerStar3: 1,
  /** Tỉ lệ Trắng, Lục, Lam, Tím, Vàng theo chương (chương sau bảng cuối dùng bảng cuối). */
  odds: [
    [0.62, 0.28, 0.08, 0.02, 0],
    [0.4, 0.36, 0.18, 0.06, 0],
    [0.22, 0.36, 0.28, 0.125, 0.015],
    [0.1, 0.29, 0.36, 0.205, 0.045],
    [0.05, 0.22, 0.38, 0.27, 0.08],
    [0, 0.16, 0.38, 0.33, 0.13],
  ],
  /** Lần thắng đầu chắc chắn ít nhất phẩm chất này, theo chương (màn thường, màn boss). */
  firstMin: [1, 1, 2, 2, 2, 3],
  bossFirstMin: [2, 3, 3, 4, 4, 4],
};
/** Bảng rơi đồ của một chương. */
export const dropTable = (chapter: number): { odds: number[]; first: number; boss: number } => {
  const i = Math.max(0, Math.min(GEAR_DROPS.odds.length, chapter) - 1);
  return { odds: GEAR_DROPS.odds[i]!, first: GEAR_DROPS.firstMin[i]!, boss: GEAR_DROPS.bossFirstMin[i]! };
};
