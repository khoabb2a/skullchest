import type { HazardId } from "./hazards";
import type { Cost } from "./progression";

// Phần giữ chân: nhiệm vụ hằng ngày, quà đăng nhập 7 ngày, thành tựu và danh hiệu, trang phục phi thuyền, chế độ vô tận.
// Mọi con số ở đây; lõi ở core/meta.ts (thống kê trọn đời trong hồ sơ, cộng sau mỗi trận).

export type StatKey =
  | "plays" | "wins" | "stars" | "merchants" | "navy" | "bosses" | "ults" | "delivered" | "gold" | "chests" | "cards"
  | "fighters" | "kraken" | "dailies" | "streak" | "endless" | "wave" | "trials" | "tower" | "hunts" | "duels" | "rank";
export const STAT_KEYS: StatKey[] = ["plays", "wins", "stars", "merchants", "navy", "bosses", "ults", "delivered", "gold", "chests", "cards", "fighters", "kraken", "dailies", "streak", "endless", "wave", "trials", "tower", "hunts", "duels", "rank"];
/** Chỉ số lấy giá trị lớn nhất (kỷ lục) thay vì cộng dồn. */
export const STAT_MAX: StatKey[] = ["streak", "endless", "wave", "tower", "rank"];

export interface DailyDef {
  id: string;
  text: string;
  stat: StatKey;
  n: number;
  reward: Cost;
}

export const DAILY_POOL: DailyDef[] = [
  { id: "d_navy", text: "Hạ {n} tàu tuần tra", stat: "navy", n: 6, reward: { gold: 150, iron: 6 } },
  { id: "d_merchants", text: "Cướp {n} tàu buôn", stat: "merchants", n: 4, reward: { gold: 150, wood: 6 } },
  { id: "d_delivered", text: "Chở {n} món về cảng", stat: "delivered", n: 10, reward: { gold: 180 } },
  { id: "d_ults", text: "Dùng tuyệt kỹ {n} lần", stat: "ults", n: 3, reward: { gold: 120, pearls: 1 } },
  { id: "d_wins", text: "Thắng {n} màn", stat: "wins", n: 2, reward: { gold: 200 } },
  { id: "d_stars", text: "Lấy {n} sao", stat: "stars", n: 5, reward: { gold: 150, iron: 8 } },
  { id: "d_chests", text: "Chất {n} rương lên tàu", stat: "chests", n: 6, reward: { gold: 120, wood: 8 } },
  { id: "d_cards", text: "Chọn {n} thẻ lên cấp", stat: "cards", n: 10, reward: { gold: 120, iron: 5 } },
  { id: "d_fighters", text: "Bắn hạ {n} tiêm kích", stat: "fighters", n: 8, reward: { gold: 150, iron: 6 } },
];
export const DAILY_COUNT = 3;

/** Nhiệm vụ tuần (bốn cái, đổi mỗi thứ Hai) và điểm: mỗi nhiệm vụ ngày/tuần nhận xong cộng điểm, đủ mốc mở rương. */
export const WEEKLY_POOL: DailyDef[] = [
  { id: "w_navy", text: "Hạ {n} tàu địch", stat: "navy", n: 60, reward: { gold: 600, iron: 30 } },
  { id: "w_merchants", text: "Cướp {n} tàu buôn", stat: "merchants", n: 35, reward: { gold: 600, wood: 30 } },
  { id: "w_delivered", text: "Chở {n} món về cảng", stat: "delivered", n: 80, reward: { gold: 800 } },
  { id: "w_wins", text: "Thắng {n} màn", stat: "wins", n: 15, reward: { gold: 700, pearls: 1 } },
  { id: "w_stars", text: "Lấy {n} sao", stat: "stars", n: 35, reward: { pearls: 2 } },
  { id: "w_boss", text: "Thắng {n} màn boss", stat: "bosses", n: 3, reward: { pearls: 2, gold: 300 } },
  { id: "w_ults", text: "Dùng tuyệt kỹ {n} lần", stat: "ults", n: 25, reward: { gold: 500, shards: 3 } },
  { id: "w_trials", text: "Chơi {n} lượt thử thách", stat: "trials", n: 10, reward: { pearls: 2, iron: 30 } },
];
export const WEEKLY_COUNT = 4;
export const POINTS = {
  perDaily: 10,
  perWeekly: 25,
  /** Rương ngày khi đủ điểm trong ngày; rương tuần theo mốc điểm trong tuần (gear: phẩm chất món kèm theo). */
  day: { need: 30, reward: { gold: 250, rubies: 3 } as Cost },
  week: [
    { need: 60, reward: { gold: 500, iron: 25, rubies: 5 } as Cost, gear: 2 },
    { need: 130, reward: { gold: 900, pearls: 2, rubies: 10 } as Cost, gear: 3 },
    { need: 220, reward: { gold: 1500, pearls: 4, rubies: 25 } as Cost, gear: 3 },
  ],
};

/** Quà đăng nhập theo chuỗi ngày liền (ngày 1..7, hết 7 ngày quay lại ngày 1). */
export const LOGIN_REWARDS: Cost[] = [
  { gold: 100 },
  { gold: 150, wood: 10 },
  { gold: 200, iron: 10 },
  { gold: 250, pearls: 1 },
  { gold: 300, iron: 20 },
  { gold: 400, wood: 20, iron: 20 },
  { gold: 600, rubies: 20 },
];

export interface AchDef {
  id: string;
  name: string;
  desc: string;
  stat: StatKey;
  n: number;
  reward: Cost;
  /** Danh hiệu thuyền trưởng mở khi nhận thưởng. */
  title?: string;
}

export const ACHIEVEMENTS: AchDef[] = [
  { id: "a_win1", name: "Chuyến đầu", desc: "Thắng 1 màn", stat: "wins", n: 1, reward: { gold: 100 } },
  { id: "a_win10", name: "Dày dạn", desc: "Thắng 10 màn", stat: "wins", n: 10, reward: { gold: 300, rubies: 10 }, title: "Thuyền Trưởng Dày Dạn" },
  { id: "a_win50", name: "Huyền thoại", desc: "Thắng 50 màn", stat: "wins", n: 50, reward: { rubies: 30 }, title: "Huyền Thoại Tinh Lộ" },
  { id: "a_star10", name: "Mười sao", desc: "Lấy 10 sao", stat: "stars", n: 10, reward: { gold: 200 } },
  { id: "a_star30", name: "Sao sáng", desc: "Lấy 30 sao", stat: "stars", n: 30, reward: { rubies: 20 }, title: "Sao Sáng" },
  { id: "a_star90", name: "Chín mươi sao", desc: "Lấy 90 sao", stat: "stars", n: 90, reward: { pearls: 5 } },
  { id: "a_star150", name: "Bầu trời riêng", desc: "Lấy 150 sao", stat: "stars", n: 150, reward: { rubies: 80 }, title: "Kẻ Thắp Sao" },
  { id: "a_merch10", name: "Tập sự", desc: "Cướp 10 tàu buôn", stat: "merchants", n: 10, reward: { gold: 150 }, title: "Cướp Biển Tập Sự" },
  { id: "a_merch100", name: "Cướp biển không gian", desc: "Cướp 100 tàu buôn", stat: "merchants", n: 100, reward: { gold: 500 }, title: "Cướp Biển Không Gian" },
  { id: "a_merch500", name: "Nỗi kinh hoàng", desc: "Cướp 500 tàu buôn", stat: "merchants", n: 500, reward: { rubies: 40 }, title: "Nỗi Kinh Hoàng Tàu Buôn" },
  { id: "a_navy10", name: "Chạm trán", desc: "Hạ 10 tàu tuần tra", stat: "navy", n: 10, reward: { gold: 150 } },
  { id: "a_navy100", name: "Kẻ săn tuần tra", desc: "Hạ 100 tàu tuần tra", stat: "navy", n: 100, reward: { iron: 40 }, title: "Kẻ Săn Tuần Tra" },
  { id: "a_navy500", name: "Ác mộng", desc: "Hạ 500 tàu tuần tra", stat: "navy", n: 500, reward: { rubies: 40 }, title: "Ác Mộng Đội Tuần Tra" },
  { id: "a_boss1", name: "Hạ mẫu hạm", desc: "Thắng 1 màn boss", stat: "bosses", n: 1, reward: { gold: 400 }, title: "Kẻ Hạ Mẫu Hạm" },
  { id: "a_boss5", name: "Thợ săn boss", desc: "Thắng 5 màn boss", stat: "bosses", n: 5, reward: { rubies: 30 } },
  { id: "a_ult1", name: "Tuyệt kỹ đầu tiên", desc: "Dùng tuyệt kỹ 1 lần", stat: "ults", n: 1, reward: { gold: 100 } },
  { id: "a_ult25", name: "Quen tay", desc: "Dùng tuyệt kỹ 25 lần", stat: "ults", n: 25, reward: { pearls: 2 } },
  { id: "a_ult100", name: "Bậc thầy tuyệt kỹ", desc: "Dùng tuyệt kỹ 100 lần", stat: "ults", n: 100, reward: { rubies: 30 }, title: "Bậc Thầy Tuyệt Kỹ" },
  { id: "a_del50", name: "Chở hàng", desc: "Chở 50 món về cảng", stat: "delivered", n: 50, reward: { gold: 200 } },
  { id: "a_del500", name: "Thương nhân bóng đêm", desc: "Chở 500 món về cảng", stat: "delivered", n: 500, reward: { rubies: 30 }, title: "Thương Nhân Bóng Đêm" },
  { id: "a_gold5k", name: "Rương đầy", desc: "Cất 5.000 vàng", stat: "gold", n: 5000, reward: { wood: 30 } },
  { id: "a_gold50k", name: "Phú hộ", desc: "Cất 50.000 vàng", stat: "gold", n: 50000, reward: { rubies: 40 }, title: "Phú Hộ Hố Đen" },
  { id: "a_chest50", name: "Săn rương", desc: "Chất 50 rương lên tàu", stat: "chests", n: 50, reward: { gold: 200 } },
  { id: "a_cards100", name: "Trăm lá bài", desc: "Chọn 100 thẻ lên cấp", stat: "cards", n: 100, reward: { iron: 20 } },
  { id: "a_fight100", name: "Diệt tiêm kích", desc: "Bắn hạ 100 tiêm kích", stat: "fighters", n: 100, reward: { iron: 30 } },
  { id: "a_daily10", name: "Đều đặn", desc: "Xong 10 nhiệm vụ hằng ngày", stat: "dailies", n: 10, reward: { rubies: 10 } },
  { id: "a_daily50", name: "Siêng năng", desc: "Xong 50 nhiệm vụ hằng ngày", stat: "dailies", n: 50, reward: { rubies: 30 }, title: "Siêng Năng" },
  { id: "a_streak7", name: "Một tuần liền", desc: "Đăng nhập 7 ngày liền", stat: "streak", n: 7, reward: { rubies: 20 } },
  { id: "a_end10", name: "Đợt thứ mười", desc: "Chế độ vô tận: tới đợt 10", stat: "wave", n: 10, reward: { gold: 300 } },
  { id: "a_end20", name: "Sống sót", desc: "Chế độ vô tận: tới đợt 20", stat: "wave", n: 20, reward: { rubies: 30 }, title: "Kẻ Sống Sót Vô Tận" },
  { id: "a_end5k", name: "Năm nghìn điểm", desc: "Chế độ vô tận: 5.000 điểm", stat: "endless", n: 5000, reward: { gold: 400 } },
  { id: "a_boss15", name: "Săn boss chuyên nghiệp", desc: "Thắng 15 màn boss", stat: "bosses", n: 15, reward: { rubies: 40 }, title: "Khắc Tinh Boss" },
  { id: "a_boss40", name: "Kẻ lật ngai", desc: "Thắng 40 màn boss", stat: "bosses", n: 40, reward: { rubies: 60 }, title: "Kẻ Lật Ngai" },
  { id: "a_tower10", name: "Leo tháp", desc: "Qua tầng 10 Tháp Vực Thẳm", stat: "tower", n: 10, reward: { pearls: 2 } },
  { id: "a_tower30", name: "Kẻ leo tháp", desc: "Qua tầng 30 Tháp Vực Thẳm", stat: "tower", n: 30, reward: { rubies: 30 }, title: "Kẻ Leo Tháp" },
  { id: "a_tower60", name: "Chạm đỉnh mây", desc: "Qua tầng 60 Tháp Vực Thẳm", stat: "tower", n: 60, reward: { rubies: 60 }, title: "Chúa Tháp Vực Thẳm" },
  { id: "a_hunt10", name: "Thợ săn", desc: "Săn boss thành công 10 lần", stat: "hunts", n: 10, reward: { pearls: 3 }, title: "Thợ Săn Hố Đen" },
  { id: "a_hunt40", name: "Bậc thầy săn boss", desc: "Săn boss thành công 40 lần", stat: "hunts", n: 40, reward: { rubies: 40 }, title: "Bậc Thầy Săn Boss" },
  { id: "a_duel1", name: "Trận đầu", desc: "Thắng 1 trận đấu trường", stat: "duels", n: 1, reward: { gold: 300 } },
  { id: "a_duel25", name: "Võ sĩ", desc: "Thắng 25 trận đấu trường", stat: "duels", n: 25, reward: { rubies: 30 }, title: "Võ Sĩ Tinh Hà" },
  { id: "a_rank50", name: "Nửa bảng trên", desc: "Đạt hạng 50 đấu trường", stat: "rank", n: 51, reward: { pearls: 3 } },
  { id: "a_rank10", name: "Mười băng đầu", desc: "Đạt hạng 10 đấu trường", stat: "rank", n: 91, reward: { rubies: 40 }, title: "Thuyền Trưởng Huyền Thoại" },
  { id: "a_rank1", name: "Vua cướp biển không gian", desc: "Đạt hạng 1 đấu trường", stat: "rank", n: 100, reward: { rubies: 100 }, title: "Chúa Tể Tinh Lộ" },
  { id: "a_kraken", name: "Thuần phục xúc tu", desc: "Hạ Quái Xúc Tu Vực Thẳm", stat: "kraken", n: 1, reward: { rubies: 20 }, title: "Kẻ Thuần Phục Xúc Tu" },
];

export interface SkinDef {
  id: string;
  name: string;
  top: number;
  hull: number;
  dark: number;
  /** Đèn, kính buồng lái, lửa động cơ. */
  glow: number;
  glass: number;
  flame: number;
  /** Mua bằng tài nguyên, hoặc mở bằng thành tựu. */
  price?: Cost;
  ach?: string;
}

/** "base" là màu gốc của từng tàu (không đè). */
export const SKINS: SkinDef[] = [
  { id: "base", name: "Màu gốc", top: 0, hull: 0, dark: 0, glow: 0x5ff0ff, glass: 0x9ff6ff, flame: 0x5ff0ff },
  { id: "crimson", name: "Đỏ Rực Lửa", top: 0x9a3040, hull: 0x6e2030, dark: 0x3a1018, glow: 0xff9a3c, glass: 0xffc890, flame: 0xff7a2a, price: { gold: 1500 } },
  { id: "emerald", name: "Lục Bảo", top: 0x3f8f6a, hull: 0x2a6a4e, dark: 0x173a2c, glow: 0x5fffa0, glass: 0xb0ffd0, flame: 0x5fffa0, price: { gold: 1500 } },
  { id: "night", name: "Bóng Đêm", top: 0x2e2a40, hull: 0x1d1a2a, dark: 0x0f0d18, glow: 0xb070ff, glass: 0xd0a0ff, flame: 0xb070ff, price: { rubies: 30 } },
  { id: "ice", name: "Băng Giá", top: 0xd8e8f4, hull: 0xa8c4dc, dark: 0x5a7a96, glow: 0x9ff6ff, glass: 0xe0ffff, flame: 0xbff8ff, price: { rubies: 30 } },
  { id: "neon", name: "Hồng Neon", top: 0x4a2a5a, hull: 0x34204a, dark: 0x1c1028, glow: 0xff5ad8, glass: 0xffb0f0, flame: 0xff5ad8, price: { rubies: 40 } },
  { id: "gold", name: "Hoàng Kim", top: 0xf0d27a, hull: 0xc89a30, dark: 0x7a5a18, glow: 0xffd36a, glass: 0xfff0b0, flame: 0xffb13d, ach: "a_boss1" },
  { id: "bone", name: "Đầu Lâu Xương", top: 0xe8e0c8, hull: 0xc8bea4, dark: 0x6a604c, glow: 0x5ff0ff, glass: 0x9ff6ff, flame: 0x5ff0ff, ach: "a_merch100" },
];

/** Chế độ vô tận: đợt địch mạnh dần, hiểm họa đổi mỗi vài đợt, tính điểm. */
export const ENDLESS = {
  /** Cấp thuyền trưởng mở chế độ. */
  unlock: 3,
  /** Giây trước đợt đầu, giây giữa các đợt (đợt kế ra sớm nếu đã hạ hết địch). */
  first: 8,
  gap: 32,
  hazardEvery: 3,
  hazards: ["meteors", "storm", "nebula", "gravity"] as HazardId[],
  /** Lực chiến của địch ở đợt k (đếm từ 0), nhân máu và sát thương như màn chương (foeScale): đợt 10 cỡ chương 2, đợt 25 cỡ cuối chương 4, đợt 40 cỡ chương 6. */
  power: (k: number): number => 240 + 1.3 * k * k,
  /** Địch có lối đánh riêng xen vào từ đợt `poolFrom`, mở dần theo thứ tự này. */
  poolFrom: 3,
  pool: ["bomber", "ghost_skiff", "minelayer", "sniper", "mender", "arc_frigate", "chainer", "hooker", "warden", "siege"],
  /** Boss mỗi 10 đợt (đợt 10, 20, 30, 40...), quay vòng. */
  bosses: ["mothership", "ghost_ship", "storm_twins", "storm_king"],
  score: { wave: 100, navy: 30, merchant: 10, fighter: 5, delivered: 20, boss: 300 },
  /** Vàng thưởng: điểm / goldPer. */
  goldPer: 25,
};
