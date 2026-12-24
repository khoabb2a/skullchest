import type { Profile } from "../../core/profile";
import type { GearSlot } from "../../data/gear";
import type { StatKey } from "../../data/meta";
import type { QuestKind } from "../../data/quests";
import type { PopView } from "../pop";

// Trạng thái giao diện của trạm (không lưu vào hồ sơ) và kiểu chung cho các trang trong ui/pages/.

export interface HubUi {
  /** Tàu đang xem ở Xưởng (có thể khác tàu đang dùng). */
  ship: string;
  /** Ổ vũ khí đang chọn trên sơ đồ tàu. */
  slot: string;
  /** Trang phục đang xem giá. */
  skin: string;
  /** Hướng tiến hóa đang xem. */
  evo: "a" | "b";
  bagPage: number;
  /** Chỉ hiện đồ của một ô trong túi ("" = tất cả). */
  bagSlot: GearSlot | "";
  /** Món đang hỏi lại trước khi phân rã (chạm lần hai mới làm). */
  sure: string;
  /** Khổ trống của thân trang (px), để chia lưới vừa khít, không phải cuộn. */
  w: number;
  h: number;
}

/** Cửa sổ chi tiết theo loại: id là phần sau dấu hai chấm ("weapon:mortar" → "mortar"). null = tự đóng. */
export type PopRender = (p: Profile, ui: HubUi, id: string) => PopView | null;

/** Biểu tượng của việc cần làm trong nhiệm vụ ngày, tuần và thành tựu. */
export const GOAL_ICON: Record<StatKey, string> = {
  plays: "ship", wins: "trophy", stars: "star", merchants: "sack", navy: "foe", bosses: "skull", ults: "ultPower", delivered: "crate", gold: "coin", chests: "chest",
  cards: "cards", fighters: "fighter", kraken: "tentacle", dailies: "sun", streak: "calendar", endless: "infinity", wave: "infinity", trials: "cave", tower: "tower",
  hunts: "target", duels: "swords", rank: "crown",
};

/** Biểu tượng của nhiệm vụ trong Nhật ký thuyền trưởng. */
export const QUEST_ICON: Record<QuestKind, string> = {
  play: "ship", chests: "chest", merchants: "sack", cards: "cards", delivered: "crate", skills: "volley", win: "trophy", stars3: "star", equip: "gear", shipLevel: "up",
  enhance: "hammer", blueprint: "shard", ships: "ship", merge: "merge", crew: "pilot", crewLv: "pilot", market: "gift", dungeon: "cave", evolve: "up", tower: "tower", hunts: "target", duels: "swords",
};
