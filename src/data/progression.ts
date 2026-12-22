import type { Mods } from "./upgrades";
import type { Rarity } from "./types";

// Tiến trình giữa các chuyến (GDD: "Tiến trình giữa các chuyến", "Kinh tế ngoài chuyến").
// Vàng, gỗ, thép, Ngọc Hải Linh, mảnh bản vẽ giữ lại sau mỗi chuyến; tiêu ở Hang ổ.

export interface Cost {
  gold?: number;
  wood?: number;
  iron?: number;
  pearls?: number;
  shards?: number;
  rubies?: number;
}

// ---------------- sĩ quan (Quán rượu) ----------------

export interface OfficerDef {
  id: string;
  name: string;
  role: string;
  desc: string;
  cost: Cost;
  /** Cộng vào chỉ số chuyến khi sĩ quan đi cùng. */
  stats: Partial<Mods>;
  /** Chân dung pixel 10×10 (ký tự → màu trong src/ui/icons.ts). */
  portrait: string[];
}

export const OFFICERS: OfficerDef[] = [
  {
    id: "navigator", name: "Bà Ba Tinh Đồ", role: "Hoa tiêu", desc: "+10% tốc độ tàu", cost: { gold: 300 }, stats: { speed: 0.1 },
    portrait: ["...rrrr...", "..rrrrrr..", "..ssssss..", ".sseesees.", ".ssssssss.", "..ssmmss..", "...ssss...", "..bbbbbb..", ".bbbwwbbb.", ".bbbbbbbb."],
  },
  {
    id: "gunner", name: "Lão Sẹo", role: "Pháo thủ", desc: "+10% tốc độ bắn", cost: { gold: 350 }, stats: { reload: 0.1 },
    portrait: ["..kkkkkk..", ".kkkkkkkk.", "..ssssss..", ".skkesses.", ".ssssssrs.", "..sgggss..", "...gggg...", "..rrrrrr..", ".rrrkkrrr.", ".rrrrrrrr."],
  },
  {
    id: "carpenter", name: "Út Đục", role: "Thợ mộc", desc: "Tự hồi 1% máu mỗi giây khi không giao tranh", cost: { gold: 400 }, stats: { regen: 0.01 },
    portrait: ["...yyyy...", "..yyyyyy..", "..ssssss..", ".sseesses.", ".ssssssss.", "..ssmmss..", "...ssss...", "..oooooo..", ".ooOOOOoo.", ".oooooooo."],
  },
  {
    id: "purser", name: "Cô Tư Sổ Sách", role: "Kế toán", desc: "+10% vàng khi cất hàng", cost: { gold: 450 }, stats: { bankGold: 0.1 },
    portrait: ["..kkkkkk..", ".kkkkkkkk.", ".kssssssk.", ".kseesesk.", ".kssssssk.", "..ssmmss..", "...ssss...", "..gggggg..", ".ggyyyygg.", ".gggggggg."],
  },
  {
    id: "bosun", name: "Chú Rùa", role: "Phi hành đoàn trưởng", desc: "+1 sức chở", cost: { gold: 500 }, stats: { cargo: 1 },
    portrait: ["..bbbbbb..", ".bbbbbbbb.", "..ssssss..", ".sseesees.", ".ssssssss.", ".sggggggs.", "..gggggg..", "..wwbbww..", ".wwbbbbww.", ".wbbbbbbw."],
  },
  {
    id: "seer", name: "Thầy Lù", role: "Thầy bói", desc: "Lên cấp có 4 thẻ để chọn", cost: { gold: 600 }, stats: { extraChoice: 1 },
    portrait: ["....pp....", "...pppp...", "..pppppp..", "..ssssss..", ".sseesees.", ".ssssssss.", "..swwwws..", "...wwww...", "..pppppp..", ".pppyyppp."],
  },
  {
    id: "marksman", name: "Mắt Ưng", role: "Xạ thủ", desc: "+8% tỉ lệ chí mạng", cost: { gold: 550 }, stats: { crit: 0.08 },
    portrait: ["..rrrrrr..", ".rrrrrrrr.", "..ssssss..", ".skkkssks.", ".ssssssss.", "..ssmmss..", "...ssss...", "..kkkkkk..", ".kkkrrkkk.", ".kkkkkkkk."],
  },
];

// ---------------- công trình Hang ổ ----------------

export type BuildingId = "forge" | "shipyard" | "tavern" | "harbor" | "lighthouse";

export interface BuildingDef {
  id: BuildingId;
  name: string;
  /** Mô tả từng cấp (cấp 1 là cấp đầu tiên sau khi xây). */
  levels: { cost: Cost; desc: string }[];
  /** Cấp có sẵn khi bắt đầu game. */
  start: number;
}

export const BUILDINGS: BuildingDef[] = [
  {
    id: "forge", name: "Lò rèn", start: 1,
    levels: [
      { cost: {}, desc: "Học bản vẽ vũ khí hiếm bằng mảnh bản vẽ" },
      { cost: { gold: 600, iron: 15 }, desc: "Vũ khí lắp sẵn xuất kích ở cấp 2" },
      { cost: { gold: 1400, iron: 30, pearls: 2 }, desc: "Học được bản vẽ sử thi" },
    ],
  },
  {
    id: "shipyard", name: "Xưởng phi thuyền", start: 1,
    levels: [
      { cost: {}, desc: "Đóng tàu thứ 2, nâng tàu tới cấp 3" },
      { cost: { gold: 900, wood: 30 }, desc: "Đóng tàu thứ 3 và 4, nâng tàu tới cấp 4" },
    ],
  },
  {
    id: "tavern", name: "Quán rượu", start: 1,
    levels: [
      { cost: {}, desc: "1 sĩ quan đi cùng mỗi chuyến" },
      { cost: { gold: 400, wood: 10 }, desc: "2 sĩ quan đi cùng" },
      { cost: { gold: 900, wood: 20 }, desc: "3 sĩ quan đi cùng" },
    ],
  },
  {
    id: "harbor", name: "Cảng sao mở rộng", start: 0,
    levels: [
      { cost: { gold: 350, wood: 15 }, desc: "Cất hàng nhanh hơn 30%" },
      { cost: { gold: 800, wood: 25, iron: 10 }, desc: "Thêm 1 ô khoang an toàn: món dưới cùng không rơi khi trúng đạn" },
    ],
  },
  {
    id: "lighthouse", name: "Đài thiên văn", start: 0,
    levels: [
      { cost: { gold: 400, wood: 10, iron: 10 }, desc: "Nhận 4 hợp đồng thay vì 3" },
      { cost: { gold: 900, iron: 20 }, desc: "Chỉ cần 1 mảnh bản đồ để tìm kho báu bí mật" },
    ],
  },
];

// ---------------- tàu và cấp tàu ----------------

/**
 * Đóng thêm tàu ở Xưởng: giá theo số tàu đã có (tàu thứ 2, 3, 4), nên chọn tàu đầu nào cũng như nhau.
 * Tàu đầu chọn miễn phí khi mới vào game.
 */
export const SHIP_BUILD: { cost: Cost; yard: number }[] = [
  { cost: { gold: 1000, wood: 20, iron: 10 }, yard: 1 },
  { cost: { gold: 1800, wood: 35, iron: 25, pearls: 1 }, yard: 2 },
  { cost: { gold: 2800, wood: 50, iron: 40, pearls: 2 }, yard: 2 },
];

/** Cấp tàu tối đa; cấp 5 là tiến hóa (chọn hướng ở data/evolve.ts). */
export const SHIP_MAX_LEVEL = 8;

/** Giá lên cấp tàu (phần tử 0 = lên cấp 2), dùng chung cho mọi dòng tàu; cần Xưởng đóng tàu đủ cấp. */
export const SHIP_LEVELS: { cost: Cost; yard: number }[] = [
  { cost: { gold: 300, wood: 10, iron: 5 }, yard: 1 },
  { cost: { gold: 700, wood: 20, iron: 15 }, yard: 1 },
  { cost: { gold: 1400, wood: 30, iron: 30, pearls: 1 }, yard: 2 },
  // cấp 5 (tiến hóa) tới cấp 8
  { cost: { gold: 2600, wood: 50, iron: 60, pearls: 2 }, yard: 2 },
  { cost: { gold: 4000, wood: 70, iron: 90, pearls: 2 }, yard: 2 },
  { cost: { gold: 6000, wood: 100, iron: 130, pearls: 3 }, yard: 2 },
  { cost: { gold: 9000, wood: 140, iron: 180, pearls: 4 }, yard: 2 },
];

/** Mỗi cấp tàu trên cấp 1 cộng thêm (theo dòng tàu: mỗi tàu mạnh lên đúng chỉ số đặc trưng). armorPct: +% giáp gốc. */
export const SHIP_GROWTH: Record<string, Partial<Mods> & { armorPct?: number }> = {
  sloop: { speed: 0.05, reload: 0.06, maxHp: 0.14, damage: 0.04, shield: 0.06 },
  brig: { maxHp: 0.07, damage: 0.03, reload: 0.02, shield: 0.04 },
  frigate: { maxHp: 0.08, damage: 0.04, armorPct: 0.06 },
  junk: { cargo: 1, maxHp: 0.12, pickup: 0.05, damage: 0.04, shield: 0.06 },
};

// ---------------- bản vẽ ----------------

/** Học bản vẽ ở Lò rèn: mảnh bản vẽ + vàng theo độ hiếm; sử thi cần Lò rèn cấp 3. */
export const BLUEPRINT_COST: Record<Rarity, Cost> = {
  common: {},
  rare: { shards: 3, gold: 200 },
  epic: { shards: 3, gold: 500, pearls: 1 },
};

// ---------------- cấp thuyền trưởng ----------------

/** Kinh nghiệm thuyền trưởng sau chuyến = Ngọc Biển nhặt được + vàng cất / 40. */
export const CAPTAIN = {
  goldPerXp: 40,
  /** Kinh nghiệm cần cho cấp n+1 = base × growth^(n−1); từ cấp `late` trở đi tăng chậm hơn (growthLate). */
  base: 100,
  growth: 1.5,
  late: 6,
  growthLate: 1.13,
  /** Thưởng mỗi lần lên cấp thuyền trưởng. */
  reward: { gold: 100, shards: 1 } as Cost,
  /** Kinh nghiệm thuyền trưởng khi thắng màn: base + perStage × số thứ tự màn tính từ đầu game (lần đầu nhân firstMult). */
  stageXp: { base: 20, perStage: 8, firstMult: 2 },
  /** Kraken Vực Thẳm chỉ xuất hiện từ cấp này (chuyến đầu không gặp boss). */
  krakenLevel: 2,
};

// ---------------- hợp đồng (bảng nhiệm vụ ở Hang ổ) ----------------

export type ContractKind = "sinkNavy" | "sinkMerchant" | "bigHaul" | "bankGold" | "noSink" | "treasure" | "kraken" | "wanted" | "trade" | "admiral";

export interface ContractDef {
  kind: ContractKind;
  /** Mẫu tên; {n} là mốc cần đạt. */
  title: string;
  /** Các mốc có thể và phần thưởng tương ứng. */
  tiers: { n: number; reward: Cost }[];
  /** Chỉ giao khi đạt cấp thuyền trưởng này. */
  minCaptain?: number;
}

export const CONTRACTS: ContractDef[] = [
  { kind: "sinkNavy", title: "Bắn hạ {n} tàu tuần tra", tiers: [{ n: 2, reward: { gold: 150, shards: 1 } }, { n: 3, reward: { gold: 230, shards: 1 } }, { n: 5, reward: { gold: 380, shards: 2 } }] },
  { kind: "sinkMerchant", title: "Cướp {n} tàu buôn", tiers: [{ n: 3, reward: { gold: 100 } }, { n: 5, reward: { gold: 180, shards: 1 } }, { n: 8, reward: { gold: 300, shards: 1 } }] },
  { kind: "bigHaul", title: "Cất {n} món trong một lần cập cảng", tiers: [{ n: 4, reward: { gold: 150 } }, { n: 5, reward: { gold: 220, shards: 1 } }, { n: 6, reward: { gold: 320, shards: 1 } }] },
  { kind: "bankGold", title: "Cất {n} vàng trong một chuyến", tiers: [{ n: 400, reward: { gold: 120 } }, { n: 700, reward: { gold: 200, shards: 1 } }, { n: 1100, reward: { gold: 320, shards: 2 } }] },
  { kind: "noSink", title: "Không để nổ tàu cả chuyến", tiers: [{ n: 1, reward: { gold: 160, shards: 1 } }] },
  { kind: "treasure", title: "Đào kho báu bí mật", tiers: [{ n: 1, reward: { gold: 200, pearls: 1 } }] },
  { kind: "kraken", title: "Hạ Quái Xúc Tu Vực Thẳm", tiers: [{ n: 1, reward: { gold: 450, pearls: 2 } }], minCaptain: 2 },
  { kind: "wanted", title: "Bị truy nã {n} sao mà vẫn sống", tiers: [{ n: 2, reward: { gold: 150 } }, { n: 3, reward: { gold: 260, shards: 1 } }] },
  { kind: "trade", title: "Mua hàng của tàu buôn lưu động", tiers: [{ n: 1, reward: { gold: 90, shards: 1 } }] },
  { kind: "admiral", title: "Bắn hạ Đô đốc Sắt", tiers: [{ n: 1, reward: { gold: 320, pearls: 1 } }] },
];

/** Số hợp đồng đang nhận (Hải đăng cấp 1 thêm 1). */
export const CONTRACT_SLOTS = 3;

// ---------------- chuyến đầu ----------------

/** Hồ sơ mới: tài nguyên khởi đầu. */
export const START_PROFILE: Cost = { gold: 0, wood: 0, iron: 0, pearls: 0, shards: 0 };
