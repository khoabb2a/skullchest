import type { Cost } from "./progression";

// Nhật ký thuyền trưởng (GDD v2): chuỗi nhiệm vụ dẫn dắt cố định, mỗi lúc một nhiệm vụ, có mũi tên chỉ mục tiêu
// và phần thưởng nhỏ. Nhiệm vụ trong trận đếm dồn qua nhiều màn; nhiệm vụ ở đảo xét theo hồ sơ.

export type QuestKind =
  | "play" // ra khơi bất kỳ màn nào
  | "chests" // chất rương ở đảo kho báu
  | "merchants" // đánh chìm tàu buôn
  | "cards" // chọn thẻ lên cấp
  | "delivered" // chở hàng về bến
  | "skills" // dùng kỹ năng riêng của tàu
  | "win" // thắng một màn (stage)
  | "stars3" // đạt 3 sao một màn bất kỳ
  | "equip" // lắp trang bị
  | "shipLevel" // nâng tàu đang dùng lên cấp n
  | "enhance" // cường hóa ô trang bị
  | "blueprint" // học bản vẽ
  | "ships" // có n tàu
  | "merge"; // ghép đồ

export interface QuestDef {
  id: string;
  kind: QuestKind;
  n: number;
  /** Màn cần thắng (kind win). */
  stage?: string;
  text: string;
  /** Gợi ý nơi làm (hiện dưới dòng nhiệm vụ ở đảo). */
  where: "sea" | "shipyard" | "gear" | "forge" | "map";
  reward: Cost;
  /** Thưởng thêm một món trang bị phẩm chất này. */
  gear?: number;
}

export const QUESTS: QuestDef[] = [
  { id: "q_sail", kind: "play", n: 1, text: "Xuất kích màn 1-1", where: "map", reward: { gold: 50 } },
  { id: "q_chest", kind: "chests", n: 3, text: "Chất 3 rương ở trạm kho báu", where: "sea", reward: { gold: 60, wood: 5 } },
  { id: "q_merchant", kind: "merchants", n: 2, text: "Đánh chìm 2 tàu buôn", where: "sea", reward: { gold: 80 } },
  { id: "q_card", kind: "cards", n: 1, text: "Lên cấp trong trận và chọn 1 thẻ", where: "sea", reward: { gold: 40 } },
  { id: "q_bank", kind: "delivered", n: 6, text: "Chở 6 món hàng về cảng", where: "sea", reward: { gold: 100 } },
  { id: "q_win1", kind: "win", n: 1, stage: "1-1", text: "Thắng màn 1-1", where: "map", reward: { gold: 60 }, gear: 1 },
  { id: "q_equip", kind: "equip", n: 1, text: "Lắp một món trang bị (Xưởng tàu › Trang bị)", where: "gear", reward: { gold: 60 } },
  { id: "q_level2", kind: "shipLevel", n: 2, text: "Nâng tàu lên cấp 2 (Xưởng tàu)", where: "shipyard", reward: { wood: 6, iron: 6 } },
  { id: "q_skill", kind: "skills", n: 3, text: "Dùng kỹ năng riêng của tàu 3 lần (nút lớn)", where: "sea", reward: { gold: 80 } },
  { id: "q_win3", kind: "win", n: 1, stage: "1-3", text: "Thắng màn 1-3 Bãi Thiên Thạch Mồ Côi", where: "map", reward: { gold: 150 } },
  { id: "q_3star", kind: "stars3", n: 1, text: "Đạt 3 sao ở một màn", where: "map", reward: { rubies: 10 } },
  { id: "q_enhance", kind: "enhance", n: 1, text: "Cường hóa một ô trang bị", where: "gear", reward: { iron: 8 } },
  { id: "q_blueprint", kind: "blueprint", n: 1, text: "Học một bản vẽ ở Lò rèn (mở ở cấp 3)", where: "forge", reward: { shards: 2 } },
  { id: "q_win5", kind: "win", n: 1, stage: "1-5", text: "Phá Pháo Đài Cát Sao (1-5)", where: "map", reward: { gold: 200 }, gear: 1 },
  { id: "q_ship2", kind: "ships", n: 2, text: "Đóng con tàu thứ hai ở Xưởng", where: "shipyard", reward: { pearls: 1 } },
  { id: "q_merge", kind: "merge", n: 1, text: "Ghép đồ lần đầu (mở ở cấp 5)", where: "gear", reward: { gold: 100 }, gear: 2 },
  { id: "q_win10", kind: "win", n: 1, stage: "1-10", text: "Hạ Đô đốc Sắt (1-10)", where: "map", reward: { rubies: 30 } },
];
