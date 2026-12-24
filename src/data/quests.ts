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
  | "merge" // ghép đồ
  | "crew" // có sĩ quan trên tàu
  | "crewLv" // có sĩ quan đạt cấp n
  | "market" // nhận hoặc mua hàng ở Chợ trạm
  | "dungeon" // đánh phó bản ngày
  | "evolve" // tiến hóa một con tàu
  | "tower" // leo tới tầng n của Tháp Vực Thẳm
  | "hunts" // thắng Săn boss
  | "duels"; // thắng Đấu trường

export interface QuestDef {
  id: string;
  kind: QuestKind;
  n: number;
  /** Màn cần thắng (kind win). */
  stage?: string;
  text: string;
  /** Câu rất ngắn cho thẻ ở trạm và dòng nhiệm vụ trong trận (câu đủ hiện khi chạm vào). */
  short: string;
  /** Gợi ý nơi làm (hiện dưới dòng nhiệm vụ ở đảo). */
  where: "sea" | "shipyard" | "gear" | "forge" | "map" | "tavern" | "market" | "dungeon" | "tower" | "bosshunt" | "arena";
  reward: Cost;
  /** Thưởng thêm một món trang bị phẩm chất này. */
  gear?: number;
}

export const QUESTS: QuestDef[] = [
  { id: "q_sail", kind: "play", n: 1, text: "Xuất kích màn 1-1", short: "Xuất kích 1-1", where: "map", reward: { gold: 50 } },
  { id: "q_chest", kind: "chests", n: 3, text: "Chất 3 rương ở trạm kho báu", short: "Chất 3 rương", where: "sea", reward: { gold: 60, wood: 5 } },
  { id: "q_merchant", kind: "merchants", n: 2, text: "Bắn hạ 2 tàu buôn", short: "Hạ 2 tàu buôn", where: "sea", reward: { gold: 80 } },
  { id: "q_card", kind: "cards", n: 1, text: "Lên cấp trong trận và chọn 1 thẻ", short: "Chọn 1 thẻ", where: "sea", reward: { gold: 40 } },
  { id: "q_bank", kind: "delivered", n: 6, text: "Chở 6 món hàng về cảng", short: "Chở 6 món về cảng", where: "sea", reward: { gold: 100 } },
  { id: "q_win1", kind: "win", n: 1, stage: "1-1", text: "Thắng màn 1-1", short: "Thắng 1-1", where: "map", reward: { gold: 60 }, gear: 1 },
  { id: "q_equip", kind: "equip", n: 1, text: "Lắp một món trang bị (Xưởng tàu › Trang bị)", short: "Lắp trang bị", where: "gear", reward: { gold: 60 } },
  { id: "q_level2", kind: "shipLevel", n: 2, text: "Nâng tàu lên cấp 2 (Xưởng tàu)", short: "Nâng tàu cấp 2", where: "shipyard", reward: { wood: 6, iron: 6 } },
  { id: "q_skill", kind: "skills", n: 3, text: "Dùng kỹ năng riêng của tàu 3 lần (nút lớn)", short: "Dùng kỹ năng riêng", where: "sea", reward: { gold: 80 } },
  { id: "q_win3", kind: "win", n: 1, stage: "1-3", text: "Thắng màn 1-3 Bãi Thiên Thạch Mồ Côi", short: "Thắng 1-3", where: "map", reward: { gold: 150 } },
  { id: "q_3star", kind: "stars3", n: 1, text: "Đạt 3 sao ở một màn", short: "Đạt 3 sao", where: "map", reward: { rubies: 10 } },
  { id: "q_enhance", kind: "enhance", n: 1, text: "Cường hóa một ô trang bị", short: "Cường hóa 1 ô", where: "gear", reward: { iron: 8 } },
  { id: "q_blueprint", kind: "blueprint", n: 1, text: "Học một bản vẽ ở Lò rèn (mở ở cấp 3)", short: "Học bản vẽ", where: "forge", reward: { shards: 2 } },
  { id: "q_win5", kind: "win", n: 1, stage: "1-5", text: "Phá Pháo Đài Cát Sao (1-5)", short: "Thắng 1-5", where: "map", reward: { gold: 200 }, gear: 1 },
  { id: "q_ship2", kind: "ships", n: 2, text: "Đóng con tàu thứ hai ở Xưởng", short: "Đóng tàu thứ hai", where: "shipyard", reward: { pearls: 1 } },
  { id: "q_merge", kind: "merge", n: 1, text: "Ghép đồ lần đầu (mở ở cấp 5)", short: "Ghép đồ", where: "gear", reward: { gold: 100 }, gear: 2 },
  { id: "q_win10", kind: "win", n: 1, stage: "1-10", text: "Hạ Đô đốc Sắt (1-10)", short: "Hạ Đô đốc Sắt", where: "map", reward: { rubies: 30 } },
  // từ đây: giới thiệu các tính năng mở theo cấp thuyền trưởng, xen với boss từng chương
  { id: "q_crew", kind: "crew", n: 1, text: "Thuê một sĩ quan ở Quán rượu (mở ở cấp 7)", short: "Thuê sĩ quan", where: "tavern", reward: { gold: 200 } },
  { id: "q_market", kind: "market", n: 1, text: "Nhận quà miễn phí ở Chợ trạm (mở ở cấp 7)", short: "Nhận quà ở chợ", where: "market", reward: { shards: 3 } },
  { id: "q_win25", kind: "win", n: 1, stage: "2-5", text: "Thắng màn 2-5 Tháp Trên Xác Tàu", short: "Thắng 2-5", where: "map", reward: { gold: 300 }, gear: 2 },
  { id: "q_dungeon", kind: "dungeon", n: 1, text: "Đánh một phó bản ngày (Thử thách, mở ở cấp 10)", short: "Đánh phó bản", where: "dungeon", reward: { iron: 30, wood: 30 } },
  { id: "q_win210", kind: "win", n: 1, stage: "2-10", text: "Hạ Tàu Ma Vô Chủ (2-10)", short: "Hạ Tàu Ma", where: "map", reward: { rubies: 30 } },
  { id: "q_evolve", kind: "evolve", n: 1, text: "Tiến hóa một tàu cấp 4 ở Xưởng tàu (mở ở cấp 12)", short: "Tiến hóa tàu", where: "shipyard", reward: { pearls: 2 } },
  { id: "q_tower", kind: "tower", n: 3, text: "Leo tới tầng 3 Tháp Vực Thẳm (mở ở cấp 15)", short: "Leo tháp tầng 3", where: "tower", reward: { shards: 4 } },
  { id: "q_hunt", kind: "hunts", n: 1, text: "Thắng một trận Săn boss (mở ở cấp 15)", short: "Săn một boss", where: "bosshunt", reward: { pearls: 2 } },
  { id: "q_win310", kind: "win", n: 1, stage: "3-10", text: "Hạ Quái Xúc Tu (3-10)", short: "Hạ Quái Xúc Tu", where: "map", reward: { rubies: 30 } },
  { id: "q_duel", kind: "duels", n: 1, text: "Thắng một trận Đấu trường (mở ở cấp 20)", short: "Thắng đấu trường", where: "arena", reward: { rubies: 20 } },
  { id: "q_win410", kind: "win", n: 1, stage: "4-10", text: "Hạ Pháo Đài Sấm (4-10)", short: "Hạ Pháo Đài Sấm", where: "map", reward: { rubies: 50 }, gear: 3 },
  // chương 5–6
  { id: "q_win52", kind: "win", n: 1, stage: "5-2", text: "Cắt đứt Lưới Sét (5-2)", short: "Thắng 5-2", where: "map", reward: { gold: 1500 } },
  { id: "q_win510", kind: "win", n: 1, stage: "5-10", text: "Hạ Song Sinh Sấm Sét (5-10)", short: "Hạ Song Sinh", where: "map", reward: { rubies: 50, pearls: 4 } },
  { id: "q_win65", kind: "win", n: 1, stage: "6-5", text: "Phá Đồn Cận Vệ (6-5)", short: "Thắng 6-5", where: "map", reward: { gold: 3000 }, gear: 3 },
  { id: "q_win610", kind: "win", n: 1, stage: "6-10", text: "Lật đổ Vua Bão (6-10)", short: "Hạ Vua Bão", where: "map", reward: { rubies: 80 }, gear: 4 },
  { id: "q_crew4", kind: "crewLv", n: 4, text: "Thăng một sĩ quan lên cấp 4 ở Quán rượu", short: "Sĩ quan cấp 4", where: "tavern", reward: { pearls: 5 } },
];
