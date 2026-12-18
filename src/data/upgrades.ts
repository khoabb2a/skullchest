import type { Rarity, StatusEffectType } from "./types";

// Kho thẻ nâng cấp trong chuyến (GDD: "Nâng cấp trong chuyến: chọn 1 trong 3").
// Thẻ vũ khí (lắp mới / lên cấp) được sinh từ danh sách vũ khí đã biết; ở đây là thẻ chỉ số, nguyên tố, sửa tàu.
// Mọi nâng cấp mất khi chuyến kết thúc.

/** Chỉ số cộng dồn trong chuyến (sĩ quan, bậc tàu và thẻ cùng ghi vào đây). */
export interface Mods {
  /** +% sát thương mọi vũ khí. */
  damage: number;
  /** +% tốc độ bắn. */
  reload: number;
  /** +% tầm bắn. */
  range: number;
  /** +% tốc độ tàu. */
  speed: number;
  /** +giáp (cộng thẳng). */
  armor: number;
  /** +% máu tối đa. */
  maxHp: number;
  /** +sức chở (món). */
  cargo: number;
  /** +% tầm nhặt hàng trôi. */
  pickup: number;
  /** +tỉ lệ chí mạng. */
  crit: number;
  /** −% hồi chiêu kỹ năng. */
  skillCd: number;
  /** Giảm độ chậm mỗi món hàng (trừ thẳng vào 0,06). */
  cargoSlow: number;
  /** +% bán kính nổ lan. */
  aoe: number;
  /** +% thời gian hiệu ứng trạng thái. */
  statusDur: number;
  /** Tự hồi % máu tối đa mỗi giây khi không giao tranh. */
  regen: number;
  /** +% vàng khi cất hàng. */
  bankGold: number;
  /** Thêm số lựa chọn thẻ mỗi lần lên cấp. */
  extraChoice: number;
  /** +% khiên năng lượng tối đa. */
  shield: number;
  /** +% tốc độ nạp tuyệt kỹ. */
  ultCharge: number;
  /** +% sát thương tuyệt kỹ. */
  ultPower: number;
  /** +% thời gian tuyệt kỹ (Xích Lôi: thêm mục tiêu). */
  ultTime: number;
}

export const ZERO_MODS: Mods = {
  damage: 0, reload: 0, range: 0, speed: 0, armor: 0, maxHp: 0, cargo: 0, pickup: 0, crit: 0,
  skillCd: 0, cargoSlow: 0, aoe: 0, statusDur: 0, regen: 0, bankGold: 0, extraChoice: 0, ultCharge: 0, ultPower: 0, ultTime: 0, shield: 0,
};

export type CardEffect =
  | { type: "stat"; stat: keyof Mods; value: number }
  | { type: "heal"; frac: number }
  | { type: "element"; status: StatusEffectType; chance: number };

export interface CardDef {
  id: string;
  name: string;
  desc: string;
  rarity: Rarity;
  /** Trọng số rút thẻ (vũ khí dùng trọng số theo độ hiếm trong CARD_RULES). */
  weight: number;
  /** Số lần tối đa nhận trong một chuyến. */
  max: number;
  icon: string;
  effect: CardEffect;
  /** Chỉ xuất hiện khi điều kiện đúng (kiểm trong lõi). */
  when?: "hurt" | "hasAoe";
}

export const CARDS: CardDef[] = [
  { id: "powder", name: "Lõi năng lượng hảo hạng", desc: "+15% sát thương mọi vũ khí", rarity: "common", weight: 10, max: 5, icon: "powder", effect: { type: "stat", stat: "damage", value: 0.15 } },
  { id: "reload", name: "Nạp đạn nhanh", desc: "+12% tốc độ bắn", rarity: "common", weight: 10, max: 5, icon: "reload", effect: { type: "stat", stat: "reload", value: 0.12 } },
  { id: "spyglass", name: "Ống ngắm laser", desc: "+12% tầm bắn", rarity: "common", weight: 7, max: 3, icon: "spyglass", effect: { type: "stat", stat: "range", value: 0.12 } },
  { id: "sails", name: "Động cơ mới", desc: "+8% tốc độ tàu", rarity: "common", weight: 7, max: 3, icon: "sail", effect: { type: "stat", stat: "speed", value: 0.08 } },
  { id: "planks", name: "Giáp hợp kim", desc: "+6 giáp", rarity: "common", weight: 7, max: 4, icon: "planks", effect: { type: "stat", stat: "armor", value: 6 } },
  { id: "hull", name: "Thân tàu gia cố", desc: "+15% máu tối đa", rarity: "common", weight: 8, max: 4, icon: "hull", effect: { type: "stat", stat: "maxHp", value: 0.15 } },
  { id: "hold", name: "Khoang mở rộng", desc: "+1 sức chở", rarity: "rare", weight: 5, max: 3, icon: "chest", effect: { type: "stat", stat: "cargo", value: 1 } },
  { id: "net", name: "Lưới vớt hàng", desc: "+60% tầm nhặt hàng trôi", rarity: "common", weight: 5, max: 2, icon: "net", effect: { type: "stat", stat: "pickup", value: 0.6 } },
  { id: "hawkeye", name: "Mắt diều hâu", desc: "+6% tỉ lệ chí mạng", rarity: "rare", weight: 5, max: 3, icon: "eye", effect: { type: "stat", stat: "crit", value: 0.06 } },
  { id: "shieldGen", name: "Máy phát khiên", desc: "+30% khiên năng lượng", rarity: "common", weight: 7, max: 3, icon: "shield", effect: { type: "stat", stat: "shield", value: 0.3 } },
  { id: "ultCharge", name: "Tụ điện lượng tử", desc: "Tuyệt kỹ nạp nhanh hơn 25%", rarity: "common", weight: 6, max: 3, icon: "ultCharge", effect: { type: "stat", stat: "ultCharge", value: 0.25 } },
  { id: "ultPower", name: "Lõi siêu tân tinh", desc: "+30% sát thương tuyệt kỹ", rarity: "rare", weight: 5, max: 3, icon: "ultPower", effect: { type: "stat", stat: "ultPower", value: 0.3 } },
  { id: "ultTime", name: "Ổn định trường", desc: "Tuyệt kỹ kéo dài thêm 25% (Xích Lôi: thêm 2 mục tiêu)", rarity: "rare", weight: 4, max: 2, icon: "ultTime", effect: { type: "stat", stat: "ultTime", value: 0.25 } },
  { id: "crew", name: "Phi hành đoàn lành nghề", desc: "Kỹ năng hồi nhanh hơn 15%", rarity: "common", weight: 6, max: 3, icon: "crew", effect: { type: "stat", stat: "skillCd", value: 0.15 } },
  { id: "lashing", name: "Kẹp từ chắc", desc: "Mỗi món hàng chỉ làm chậm 4%", rarity: "rare", weight: 4, max: 1, icon: "rope", effect: { type: "stat", stat: "cargoSlow", value: 0.02 } },
  { id: "rum", name: "Rượu rum cứu thương", desc: "Hồi 40% máu ngay", rarity: "common", weight: 9, max: 99, icon: "rum", effect: { type: "heal", frac: 0.4 }, when: "hurt" },
  { id: "firebomb", name: "Đạn lửa", desc: "Mọi vũ khí: 12% gây Cháy", rarity: "rare", weight: 4, max: 2, icon: "fire", effect: { type: "element", status: "burn", chance: 0.12 } },
  { id: "breaker", name: "Đạn phá vỏ", desc: "Mọi vũ khí: 12% gây Thủng vỏ", rarity: "rare", weight: 4, max: 2, icon: "breach", effect: { type: "element", status: "breach", chance: 0.12 } },
  { id: "thunder", name: "Đạn sấm", desc: "Mọi vũ khí: 8% gây Tê liệt, lan sang 1 địch", rarity: "epic", weight: 2, max: 2, icon: "shock", effect: { type: "element", status: "shock", chance: 0.08 } },
  { id: "blast", name: "Thuốc nổ đậm", desc: "+20% bán kính nổ lan", rarity: "rare", weight: 4, max: 2, icon: "powder", effect: { type: "stat", stat: "aoe", value: 0.2 }, when: "hasAoe" },
  { id: "spirit", name: "Bùa Tinh Linh", desc: "Hiệu ứng trạng thái kéo dài thêm 25%", rarity: "rare", weight: 3, max: 2, icon: "pearl", effect: { type: "stat", stat: "statusDur", value: 0.25 } },
];

/** Luật rút thẻ: trọng số thẻ vũ khí theo độ hiếm, số thẻ mỗi lần, độ chậm thời gian khi chọn. */
export const CARD_RULES = {
  choices: 3,
  weaponWeight: { common: 8, rare: 5, epic: 3 } as Record<Rarity, number>,
  /** Thẻ lên cấp vũ khí đang lắp. */
  levelWeight: 7,
  /** Thời gian trong game chạy chậm còn bao nhiêu khi đang chọn thẻ. */
  slowMo: 0.25,
  /** Thời gian trạng thái Tê liệt lan sang (giây) và bán kính lan. */
  shockChainRange: 5,
};

/** Thời gian hiệu ứng nguyên tố gắn từ thẻ (giây). */
export const ELEMENT_DURATION: Record<StatusEffectType, number> = { burn: 5, breach: 6, torn_sails: 4, shock: 1.5 };

/** Cộng hưởng theo tag (GDD, mốc 2 và 4 khẩu). */
export const SYNERGY = {
  blackpowder: { two: { aoe: 0.15 }, four: { damage: 0.2 } },
  rapid: { two: { reload: 0.12 }, four: { crit: 0.15 } },
  seaspirit: { two: { statusDur: 0.3 }, four: { burnDamage: 0.25 } },
  control: { two: { slow: 0.15 }, four: { vsSlowed: 0.25 } },
} as const;
