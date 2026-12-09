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
    id: "navigator", name: "Bà Ba Hải Đồ", role: "Hoa tiêu", desc: "+10% tốc độ tàu", cost: { gold: 300 }, stats: { speed: 0.1 },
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
    id: "bosun", name: "Chú Rùa", role: "Thủy thủ trưởng", desc: "+1 sức chở", cost: { gold: 500 }, stats: { cargo: 1 },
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
      { cost: { gold: 600, iron: 15 }, desc: "Vũ khí lắp sẵn ra khơi ở cấp 2" },
      { cost: { gold: 1400, iron: 30, pearls: 2 }, desc: "Học được bản vẽ sử thi" },
    ],
  },
  {
    id: "shipyard", name: "Xưởng đóng tàu", start: 1,
    levels: [
      { cost: {}, desc: "Đóng Tàu Lướt, nâng tàu lên bậc II" },
      { cost: { gold: 900, wood: 30 }, desc: "Đóng Tàu Pháo, nâng tàu lên bậc III" },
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
    id: "harbor", name: "Bến cảng mở rộng", start: 0,
    levels: [
      { cost: { gold: 350, wood: 15 }, desc: "Cất hàng nhanh hơn 30%" },
      { cost: { gold: 800, wood: 25, iron: 10 }, desc: "Thêm 1 ô khoang an toàn: món dưới cùng không rơi khi trúng đạn" },
    ],
  },
  {
    id: "lighthouse", name: "Hải đăng", start: 0,
    levels: [
      { cost: { gold: 400, wood: 10, iron: 10 }, desc: "Nhận 4 hợp đồng thay vì 3" },
      { cost: { gold: 900, iron: 20 }, desc: "Chỉ cần 1 mảnh bản đồ để tìm kho báu bí mật" },
    ],
  },
];

// ---------------- tàu và bậc tàu ----------------

export const SHIP_COST: Record<string, Cost> = {
  sloop: {},
  brig: { gold: 1200, wood: 20, iron: 10 },
  frigate: { gold: 2600, wood: 40, iron: 30, pearls: 2 },
};
/** Cần cấp Xưởng đóng tàu tối thiểu để đóng tàu. */
export const SHIP_YARD_LEVEL: Record<string, number> = { sloop: 0, brig: 1, frigate: 2 };

export interface TierDef {
  name: string;
  cost: Cost;
  /** Cộng dồn vào chỉ số chuyến. */
  stats: Partial<Mods>;
  /** +% giáp gốc của tàu (khác thẻ Ván gỗ lim cộng giáp thẳng). */
  armorPct: number;
  desc: string;
  yard: number;
}

/** Bậc II, III (bậc I là nguyên bản). Mỗi bậc đổi ngoại hình tàu. */
export const TIERS: TierDef[] = [
  { name: "Gia cố", cost: { gold: 500, wood: 15, iron: 10 }, stats: { maxHp: 0.2, pickup: 0.5 }, armorPct: 0.15, desc: "+20% máu, +15% giáp, móc vớt hàng xa hơn 50%, nẹp đồng dọc mạn", yard: 1 },
  { name: "Tinh nhuệ", cost: { gold: 1200, wood: 25, iron: 25, pearls: 3 }, stats: { maxHp: 0.2, speed: 0.05 }, armorPct: 0.15, desc: "+20% máu, +15% giáp, +5% tốc độ, cột buồm cao, cờ lớn, đèn đuôi", yard: 2 },
];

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
  /** Kinh nghiệm cần cho cấp n+1 = base × growth^(n−1). */
  base: 100,
  growth: 1.5,
  /** Thưởng mỗi lần lên cấp thuyền trưởng. */
  reward: { gold: 100, shards: 1 } as Cost,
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
  { kind: "sinkNavy", title: "Đánh chìm {n} tàu hải quân", tiers: [{ n: 2, reward: { gold: 150, shards: 1 } }, { n: 3, reward: { gold: 230, shards: 1 } }, { n: 5, reward: { gold: 380, shards: 2 } }] },
  { kind: "sinkMerchant", title: "Cướp {n} tàu buôn", tiers: [{ n: 3, reward: { gold: 100 } }, { n: 5, reward: { gold: 180, shards: 1 } }, { n: 8, reward: { gold: 300, shards: 1 } }] },
  { kind: "bigHaul", title: "Cất {n} món trong một lần cập bến", tiers: [{ n: 4, reward: { gold: 150 } }, { n: 5, reward: { gold: 220, shards: 1 } }, { n: 6, reward: { gold: 320, shards: 1 } }] },
  { kind: "bankGold", title: "Cất {n} vàng trong một chuyến", tiers: [{ n: 400, reward: { gold: 120 } }, { n: 700, reward: { gold: 200, shards: 1 } }, { n: 1100, reward: { gold: 320, shards: 2 } }] },
  { kind: "noSink", title: "Không để tàu chìm cả chuyến", tiers: [{ n: 1, reward: { gold: 160, shards: 1 } }] },
  { kind: "treasure", title: "Đào kho báu bí mật", tiers: [{ n: 1, reward: { gold: 200, pearls: 1 } }] },
  { kind: "kraken", title: "Hạ Kraken Vực Thẳm", tiers: [{ n: 1, reward: { gold: 450, pearls: 2 } }], minCaptain: 2 },
  { kind: "wanted", title: "Bị truy nã {n} sao mà vẫn sống", tiers: [{ n: 2, reward: { gold: 150 } }, { n: 3, reward: { gold: 260, shards: 1 } }] },
  { kind: "trade", title: "Mua hàng của tàu buôn lưu động", tiers: [{ n: 1, reward: { gold: 90, shards: 1 } }] },
  { kind: "admiral", title: "Đánh chìm Đô đốc Sắt", tiers: [{ n: 1, reward: { gold: 320, pearls: 1 } }] },
];

/** Số hợp đồng đang nhận (Hải đăng cấp 1 thêm 1). */
export const CONTRACT_SLOTS = 3;

// ---------------- chuyến đầu ----------------

/** Hồ sơ mới: tài nguyên khởi đầu. */
export const START_PROFILE: Cost = { gold: 0, wood: 0, iron: 0, pearls: 0, shards: 0 };
