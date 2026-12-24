import type { HazardId } from "./hazards";
import type { Cost } from "./progression";
import { trialStage } from "./trials";

// Chương và màn chơi (GDD v2, mục "Màn chơi và chương"). Mỗi màn là một vùng biển kín, bản đồ cố định theo
// seed của màn, dài 2–4 phút. Hàng xếp chồng trên boong ở mọi màn; hết màn hàng còn trên boong đổi thành thưởng.

export type StageKind = "raid" | "fleet" | "chase" | "fort" | "boss" | "endless" | "goldrush" | "duel";

export const KIND_INFO: Record<StageKind, { name: string; icon: string; desc: string }> = {
  raid: { name: "Cướp hàng", icon: "chest", desc: "Gom hàng trên các trạm và tàu buôn, chở về cảng trước khi hết giờ." },
  fleet: { name: "Diệt hạm", icon: "volley", desc: "Sống sót qua các đợt tàu địch, đợt cuối có tàu đầu sỏ." },
  chase: { name: "Đuổi tàu", icon: "coin", desc: "Hạ thuyền vàng đang bỏ chạy, tàu hộ tống sẽ chặn đường." },
  fort: { name: "Chiếm trạm", icon: "b_lighthouse", desc: "Phá hết tháp pháo canh trạm. Né vòng đỏ đạn cối." },
  boss: { name: "Boss chương", icon: "star", desc: "Đánh bại kẻ cầm đầu vùng không gian." },
  goldrush: { name: "Đột kích", icon: "coin", desc: "Gây càng nhiều sát thương lên đoàn tàu vàng càng tốt." },
  duel: { name: "Đấu tay đôi", icon: "swords", desc: "Một chọi một với tàu của băng cướp khác." },
  endless: { name: "Vô tận", icon: "swords", desc: "Đợt địch mạnh dần không giới hạn, hiểm họa đổi theo đợt. Nổ tàu lần 3 là hết, tính điểm." },
};

/** Sao thứ 3 của màn: còn ≥ value% máu lúc thắng, xong trong value giây, hoặc một lần cập bến cất ≥ value món. */
export interface Star3 {
  kind: "hp" | "time" | "haul";
  value: number;
}

export interface StageDef {
  id: string;
  chapter: number;
  /** Thứ tự trong chương (1..10). */
  n: number;
  name: string;
  kind: StageKind;
  /** Hiểm họa riêng của màn (null = không có); bỏ trống thì theo vùng của chương. */
  hazard?: HazardId | null;
  /** Tông màu không gian (mặc định theo chương). */
  tone?: number;
  /** Seed bản đồ (đảo cố định mỗi lần chơi lại). */
  seed: number;
  /** Giới hạn thời gian (giây). */
  time: number;
  map: {
    /** Bán kính vùng biển. */
    radius: number;
    /** Số đảo kho báu, số rương mỗi đảo, khoảng cách từ bến. */
    islands: number;
    chests: number;
    dist: [number, number];
    rocks: number;
    /** Màn Chiếm đảo: số tháp pháo trên đảo pháo đài. */
    towers?: number;
  };
  /** Mục tiêu: Cướp hàng = số món chở về bến; Diệt hạm = số đợt; Chiếm đảo = số tháp; còn lại = 1. */
  goal: number;
  /** Số tàu buôn giữ trên biển. */
  merchants: number;
  /** Tuần tra hải quân theo thời gian màn (số tàu mong muốn từ giây at). */
  patrols: { at: number; count: number; /** Lớp tàu khác với `patrol` của màn (đếm riêng). */ id?: string }[];
  /** Truy nã leo thang (thêm tuần tra khi cướp nhiều). */
  wanted: boolean;
  /** Diệt hạm, Boss: các đợt địch (id lớp tàu); đợt sau ra khi đợt trước chìm hết. */
  waves?: string[][];
  /** Diệt hạm, Boss: giây trước khi đợt đầu ra (mặc định 4). */
  waveDelay?: number;
  /** Đuổi tàu: số tàu hộ tống thuyền vàng, lớp tàu hộ tống (mặc định tàu tuần tra). */
  escorts?: number;
  escort?: string;
  /** Lớp tàu tuần tra của màn (mặc định navy_patrol). */
  patrol?: string;
  /** Sự kiện trong màn (giây): cá voi, tàu buôn lưu động. */
  whaleAt?: number;
  traderAt?: number;
  /** Số lần được hồi sinh (mặc định STAGE_RESPAWNS). */
  lives?: number;
  /** Lực chiến dùng để nhân máu, sát thương địch (mặc định = power). */
  foePower?: number;
  star3: Star3;
  /** Lực chiến gợi ý (giai đoạn A đợt 4 mới tính). */
  power: number;
  /** Thưởng mỗi lần thắng, và thêm lần thắng đầu tiên. */
  reward: Cost;
  first: Cost;
  /** Một câu giới thiệu trên bảng màn. */
  tip: string;
}

/** Tỉ lệ thưởng màn khi đã đạt 3 sao (đánh lại để kiếm tài nguyên: nhanh qua nhưng ít hơn). */
export const REPLAY_3STAR = 0.7;
/** Thua màn vẫn giữ phần này của số đã cất về bến. */
export const LOSE_KEEP = 0.5;
/** Số lần được hồi sinh mỗi màn (chìm lần thứ 3 là thua). */
export const STAGE_RESPAWNS = 2;
/** Thắng màn: thủy thủ vớt nốt hàng đang trôi trong bán kính này. */
export const SWEEP_RADIUS = 30;

/** Bán kính bản đồ màn (18/12/2026: 54 → 75, bản đồ không gian rộng hơn; khoảng cách và số thiên thạch nhân theo). */
const R = 75;
/** Màn đuổi thuyền vàng và đánh boss: bản đồ vừa (62) để đuổi kịp và giao tranh dồn dập. */
const R_TIGHT = 62;

export const STAGES: StageDef[] = [
  {
    id: "1-1", chapter: 1, n: 1, name: "Cảng Cá Voi Sao", kind: "raid", seed: 101, time: 240, // màn dạy lái: dư giờ cho người mới
    map: { radius: R, islands: 3, chests: 2, dist: [42, 56], rocks: 7 },
    goal: 6, merchants: 2, patrols: [], wanted: false,
    star3: { kind: "time", value: 170 }, power: 110,
    reward: { gold: 80, wood: 4 }, first: { gold: 150, wood: 10, iron: 4 },
    tip: "Chất rương ở trạm, chở về cảng. Trúng đạn là rơi món trên cùng.",
  },
  {
    id: "1-2", chapter: 1, n: 2, name: "Eo Gió Mặt Trời", kind: "raid", seed: 102, time: 210,
    map: { radius: R, islands: 3, chests: 3, dist: [44, 58], rocks: 10 },
    goal: 8, merchants: 3, patrols: [{ at: 50, count: 1 }], wanted: false,
    star3: { kind: "hp", value: 50 }, power: 120,
    reward: { gold: 90, wood: 5 }, first: { gold: 160, wood: 10, iron: 6 },
    tip: "Một tàu tuần tra xuất kích giữa màn. Xoay mạn để pháo tự bắn.",
  },
  {
    id: "1-3", chapter: 1, n: 3, name: "Bãi Thiên Thạch Mồ Côi", kind: "fleet", seed: 103, time: 210,
    map: { radius: R, islands: 2, chests: 2, dist: [33, 42], rocks: 12 },
    goal: 3, merchants: 1, patrols: [], wanted: false,
    waves: [["navy_patrol"], ["navy_patrol"], ["navy_captain"]],
    star3: { kind: "time", value: 150 }, power: 135,
    reward: { gold: 100, iron: 5 }, first: { gold: 180, wood: 8, iron: 10 },
    tip: "Ba đợt đội tuần tra kéo tới, đợt cuối là tàu chỉ huy.",
  },
  {
    id: "1-4", chapter: 1, n: 4, name: "Đuổi Thuyền Vàng", kind: "chase", seed: 104, time: 170,
    map: { radius: R_TIGHT, islands: 2, chests: 2, dist: [27, 36], rocks: 10 },
    goal: 1, merchants: 1, patrols: [], wanted: false, escorts: 1,
    star3: { kind: "time", value: 105 }, power: 145,
    reward: { gold: 140 }, first: { gold: 220, iron: 8 },
    tip: "Thuyền vàng chạy vòng quanh khu vực. Cắt đường, đừng đuổi sau đuôi.",
  },
  {
    id: "1-5", chapter: 1, n: 5, name: "Pháo Đài Cát Sao", kind: "fort", seed: 105, time: 210,
    map: { radius: R, islands: 2, chests: 3, dist: [36, 44], rocks: 8, towers: 3 },
    goal: 3, merchants: 2, patrols: [{ at: 60, count: 1 }], wanted: false,
    star3: { kind: "hp", value: 50 }, power: 155,
    reward: { gold: 120, iron: 8 }, first: { gold: 240, wood: 12, iron: 14, pearls: 1 },
    tip: "Ba tháp pháo canh trạm. Đạn cối có vòng đỏ báo trước: lái ra khỏi vòng.",
  },
  {
    id: "1-6", chapter: 1, n: 6, name: "Trạm Buôn Lậu", kind: "raid", seed: 106, time: 240,
    map: { radius: R, islands: 3, chests: 4, dist: [47, 61], rocks: 12 },
    goal: 10, merchants: 4, patrols: [{ at: 50, count: 1 }, { at: 160, count: 2 }], wanted: true, whaleAt: 95,
    star3: { kind: "haul", value: 5 }, power: 175,
    reward: { gold: 130, wood: 8 }, first: { gold: 260, wood: 16, iron: 10 },
    tip: "Cướp nhiều là bị truy nã. Cá voi sao trồi lên thì giảm ga để giữ hàng.",
  },
  {
    id: "1-7", chapter: 1, n: 7, name: "Tinh Lộ Sương Mù", kind: "fleet", seed: 107, time: 230,
    map: { radius: R, islands: 2, chests: 2, dist: [33, 44], rocks: 14 },
    goal: 3, merchants: 1, patrols: [], wanted: false, traderAt: 25,
    waves: [["navy_patrol", "navy_patrol"], ["navy_patrol", "navy_patrol"], ["navy_captain"]],
    star3: { kind: "hp", value: 40 }, power: 190,
    reward: { gold: 140, iron: 8 }, first: { gold: 280, wood: 10, iron: 16, pearls: 1 },
    tip: "Tàu buôn lưu động ghé đầu màn: mua thẻ trước khi đội tuần tra tới.",
  },
  {
    id: "1-8", chapter: 1, n: 8, name: "Trạm Vòm Rùa", kind: "chase", seed: 108, time: 185,
    map: { radius: R_TIGHT, islands: 3, chests: 2, dist: [27, 39], rocks: 14 },
    goal: 1, merchants: 1, patrols: [{ at: 70, count: 1 }], wanted: false, escorts: 2,
    star3: { kind: "time", value: 125 }, power: 200,
    reward: { gold: 170 }, first: { gold: 300, iron: 14, pearls: 1 },
    tip: "Hai tàu hộ tống bám sát thuyền vàng. Hạ hộ tống trước hay lao thẳng vào?",
  },
  {
    id: "1-9", chapter: 1, n: 9, name: "Đồn Thiên Thạch Đen", kind: "fort", seed: 109, time: 240,
    map: { radius: R, islands: 2, chests: 3, dist: [36, 47], rocks: 12, towers: 4 },
    goal: 4, merchants: 2, patrols: [{ at: 30, count: 1 }, { at: 120, count: 2 }], wanted: false,
    star3: { kind: "time", value: 180 }, power: 220,
    reward: { gold: 150, iron: 12 }, first: { gold: 320, wood: 16, iron: 20, pearls: 1 },
    tip: "Bốn tháp và tuần tra đi kèm. Dùng kỹ năng riêng của tàu.",
  },
  {
    id: "1-10", chapter: 1, n: 10, name: "Mẫu Hạm Đô Đốc Sắt", kind: "boss", seed: 110, time: 240,
    map: { radius: R_TIGHT, islands: 2, chests: 2, dist: [30, 36], rocks: 10 },
    goal: 1, merchants: 2, patrols: [], wanted: false, waveDelay: 25,
    waves: [["mothership"], ["navy_patrol", "navy_patrol"]],
    star3: { kind: "hp", value: 50 }, power: 240,
    reward: { gold: 220, iron: 15 }, first: { gold: 450, wood: 20, iron: 30, pearls: 2, rubies: 20 },
    tip: "Mẫu hạm tới sau 25 giây, thân có khiên khi còn khoang phóng: phá 4 khoang phóng trước, rồi đánh thân. Cướp vài tàu buôn để lên cấp trước.",
  },
  // ---- chương 2 · Bãi Xác Tàu: xác tàu trôi, U Linh thoắt ẩn thoắt hiện, Tàu Cảm Tử lao vào nổ ----
  {
    id: "2-1", chapter: 2, n: 1, name: "Cửa Bãi Xác", kind: "raid", seed: 201, time: 210,
    map: { radius: R, islands: 3, chests: 3, dist: [42, 56], rocks: 14 },
    goal: 8, merchants: 3, patrols: [{ at: 40, count: 1 }], patrol: "ghost_skiff", wanted: false,
    star3: { kind: "time", value: 150 }, power: 250,
    reward: { gold: 210, wood: 10 }, first: { gold: 420, wood: 18, iron: 14 },
    tip: "Có thứ gì thoắt ẩn thoắt hiện quanh các xác tàu: U Linh hoá bóng thì đạn bay xuyên qua, chờ nó hiện hình.",
  },
  {
    id: "2-2", chapter: 2, n: 2, name: "Ngòi Nổ Trôi", kind: "fleet", seed: 202, time: 220,
    map: { radius: R, islands: 2, chests: 2, dist: [33, 44], rocks: 14 },
    goal: 3, merchants: 2, patrols: [], wanted: false,
    waves: [["bomber", "bomber", "bomber"], ["navy_patrol", "bomber", "bomber"], ["navy_captain", "bomber", "bomber", "bomber"]],
    star3: { kind: "hp", value: 50 }, power: 262,
    reward: { gold: 220, iron: 14 }, first: { gold: 440, wood: 12, iron: 24 },
    tip: "Tàu Cảm Tử lao thẳng vào tàu bạn. Bắn hạ nó giữa đội hình địch: vụ nổ trúng chính phe nó.",
  },
  {
    id: "2-3", chapter: 2, n: 3, name: "Kho Chìm Tối", kind: "raid", seed: 203, time: 230, hazard: "nebula",
    map: { radius: R, islands: 3, chests: 4, dist: [45, 60], rocks: 16 },
    goal: 10, merchants: 3, patrols: [{ at: 45, count: 1 }, { at: 130, count: 2 }], patrol: "ghost_skiff", wanted: false,
    star3: { kind: "haul", value: 5 }, power: 275,
    reward: { gold: 230, wood: 14 }, first: { gold: 460, wood: 24, iron: 16 },
    tip: "Trong đám tinh vân mọi tàu bắn gần hơn. Dụ địch vào đó rồi vòng ra ngoài.",
  },
  {
    id: "2-4", chapter: 2, n: 4, name: "Chuyến Tàu Tang", kind: "chase", seed: 204, time: 180,
    map: { radius: R_TIGHT, islands: 2, chests: 2, dist: [27, 36], rocks: 14 },
    goal: 1, merchants: 1, patrols: [], wanted: false, escorts: 3, escort: "ghost_skiff",
    star3: { kind: "time", value: 110 }, power: 288,
    reward: { gold: 330 }, first: { gold: 560, iron: 20, pearls: 1 },
    tip: "Ba U Linh đi theo thuyền vàng. Chúng hoá bóng cùng nhịp: tranh thủ lúc đó đánh thuyền.",
  },
  {
    id: "2-5", chapter: 2, n: 5, name: "Tháp Trên Xác Tàu", kind: "fort", seed: 205, time: 230,
    map: { radius: R, islands: 2, chests: 3, dist: [36, 46], rocks: 14, towers: 4 },
    goal: 4, merchants: 2, patrols: [{ at: 35, count: 2 }], patrol: "bomber", wanted: false,
    star3: { kind: "hp", value: 50 }, power: 300,
    reward: { gold: 260, iron: 18 }, first: { gold: 540, wood: 22, iron: 30, pearls: 1 },
    tip: "Tàu Cảm Tử canh tháp. Lái chúng tới sát tháp rồi bắn: nổ một phát trúng cả hai.",
  },
  {
    id: "2-6", chapter: 2, n: 6, name: "Hồn Tàu Vây Bọc", kind: "fleet", seed: 206, time: 240,
    map: { radius: R, islands: 2, chests: 2, dist: [33, 44], rocks: 16 },
    goal: 4, merchants: 2, patrols: [], wanted: false, traderAt: 20,
    waves: [["ghost_skiff", "ghost_skiff"], ["ghost_skiff", "ghost_skiff", "bomber"], ["navy_captain", "ghost_skiff"], ["ghost_skiff", "ghost_skiff", "ghost_skiff", "bomber"]],
    star3: { kind: "time", value: 170 }, power: 315,
    reward: { gold: 270, iron: 18 }, first: { gold: 560, wood: 16, iron: 30, pearls: 1 },
    tip: "Bốn đợt U Linh. Súng laser xoay và Loạt đạn tập trung bắt chúng nhanh khi vừa hiện hình.",
  },
  {
    id: "2-7", chapter: 2, n: 7, name: "Chợ Đồng Nát", kind: "raid", seed: 207, time: 250,
    map: { radius: R, islands: 4, chests: 4, dist: [44, 60], rocks: 16 },
    goal: 12, merchants: 4, patrols: [{ at: 40, count: 1 }, { at: 120, count: 2 }], wanted: true, whaleAt: 90,
    star3: { kind: "haul", value: 6 }, power: 330,
    reward: { gold: 300, wood: 18 }, first: { gold: 600, wood: 30, iron: 24, pearls: 1 },
    tip: "Hàng nhiều mà truy nã cũng leo nhanh. Về trạm cất bớt trước khi đội tuần tra kéo tới đông.",
  },
  {
    id: "2-8", chapter: 2, n: 8, name: "Thuyền Vàng Quan Tài", kind: "chase", seed: 208, time: 195,
    map: { radius: R_TIGHT, islands: 3, chests: 2, dist: [27, 39], rocks: 16 },
    goal: 1, merchants: 1, patrols: [{ at: 50, count: 2 }], patrol: "bomber", wanted: false, escorts: 2,
    star3: { kind: "time", value: 120 }, power: 348,
    reward: { gold: 390 }, first: { gold: 660, iron: 28, pearls: 1 },
    tip: "Cảm Tử đuổi theo sau. Chạy ngang mũi thuyền vàng để chúng nổ trúng thuyền.",
  },
  {
    id: "2-9", chapter: 2, n: 9, name: "Nghĩa Địa Pháo Đài", kind: "fort", seed: 209, time: 250,
    map: { radius: R, islands: 2, chests: 3, dist: [36, 47], rocks: 16, towers: 5 },
    goal: 5, merchants: 2, patrols: [{ at: 25, count: 1 }, { at: 100, count: 2 }], patrol: "ghost_skiff", wanted: false,
    star3: { kind: "time", value: 180 }, power: 368,
    reward: { gold: 330, iron: 24 }, first: { gold: 700, wood: 28, iron: 40, pearls: 2 },
    tip: "Năm tháp rải quanh pháo đài hoang, U Linh tuần tra. Phá tháp ngoài rìa trước.",
  },
  {
    id: "2-10", chapter: 2, n: 10, name: "Tàu Ma Vô Chủ", kind: "boss", seed: 210, time: 260, hazard: null,
    map: { radius: R_TIGHT, islands: 2, chests: 2, dist: [30, 36], rocks: 12 },
    goal: 1, merchants: 2, patrols: [], wanted: false, waveDelay: 18,
    waves: [["ghost_ship"], ["ghost_skiff", "ghost_skiff"]],
    star3: { kind: "hp", value: 50 }, power: 395,
    reward: { gold: 480, iron: 28 }, first: { gold: 1000, wood: 36, iron: 60, pearls: 3, rubies: 25 },
    tip: "Tàu Ma tan vào bóng tối rồi hiện lại cùng bóng giả. Thân thật có thanh máu: tìm nó trong đám vòng đỏ.",
  },
  // ---- chương 3 · Hành Tinh Sọ Khỉ: lính đánh thuê có Bắn Tỉa, Sửa Chữa; Quái Xúc Tu dưới hố thẳm ----
  {
    id: "3-1", chapter: 3, n: 1, name: "Quỹ Đạo Rừng", kind: "raid", seed: 301, time: 220,
    map: { radius: R, islands: 4, chests: 3, dist: [42, 56], rocks: 12 },
    goal: 10, merchants: 3, patrols: [{ at: 35, count: 1 }, { at: 120, count: 2 }], patrol: "sniper", wanted: false,
    star3: { kind: "time", value: 165 }, power: 415,
    reward: { gold: 350, wood: 18 }, first: { gold: 720, wood: 30, iron: 24, pearls: 1 },
    tip: "Tia ngắm đỏ mảnh là Bắn Tỉa đang khoá hướng: tia đứng yên là sắp bắn, bẻ lái ngang ngay.",
  },
  {
    id: "3-2", chapter: 3, n: 2, name: "Thợ Máy Đánh Thuê", kind: "fleet", seed: 302, time: 240,
    map: { radius: R, islands: 2, chests: 2, dist: [33, 44], rocks: 12 },
    goal: 3, merchants: 2, patrols: [], wanted: false,
    waves: [["navy_patrol", "navy_patrol", "mender"], ["navy_captain", "mender"], ["navy_captain", "navy_patrol", "mender", "mender"]],
    star3: { kind: "hp", value: 50 }, power: 435,
    reward: { gold: 370, iron: 22 }, first: { gold: 760, wood: 20, iron: 40, pearls: 1 },
    tip: "Tàu Sửa Chữa nối tia lục hồi máu cho đồng đội. Bấm đánh dấu nó, hạ nó trước.",
  },
  {
    id: "3-3", chapter: 3, n: 3, name: "Đàn Khỉ Cướp Hàng", kind: "chase", seed: 303, time: 190,
    map: { radius: R_TIGHT, islands: 3, chests: 2, dist: [27, 38], rocks: 14 },
    goal: 1, merchants: 1, patrols: [], wanted: false, escorts: 3, escort: "sniper",
    star3: { kind: "time", value: 115 }, power: 455,
    reward: { gold: 480 }, first: { gold: 840, iron: 30, pearls: 1 },
    tip: "Ba tay súng tỉa bảo vệ thuyền vàng: áp thật sát, chúng ngắm không kịp.",
  },
  {
    id: "3-4", chapter: 3, n: 4, name: "Đền Trôi", kind: "raid", seed: 304, time: 250, hazard: "gravity",
    map: { radius: R, islands: 4, chests: 4, dist: [45, 60], rocks: 12 },
    goal: 12, merchants: 4, patrols: [{ at: 40, count: 1 }, { at: 120, count: 2 }], wanted: true,
    star3: { kind: "haul", value: 6 }, power: 475,
    reward: { gold: 400, wood: 24 }, first: { gold: 820, wood: 40, iron: 30, pearls: 1 },
    tip: "Giếng hấp dẫn kéo cả tàu lẫn hàng. Đi men mép ngoài, dụ địch vào giữa.",
  },
  {
    id: "3-5", chapter: 3, n: 5, name: "Pháo Đài Sọ Khỉ", kind: "fort", seed: 305, time: 250,
    map: { radius: R, islands: 2, chests: 3, dist: [36, 46], rocks: 12, towers: 5 },
    goal: 5, merchants: 2, patrols: [{ at: 30, count: 1 }, { at: 110, count: 2 }], patrol: "mender", wanted: false,
    star3: { kind: "hp", value: 45 }, power: 498,
    reward: { gold: 420, iron: 28 }, first: { gold: 880, wood: 34, iron: 50, pearls: 2 },
    tip: "Thợ máy vá tháp đang bắn dở. Hạ thợ máy, hoặc dồn hoả lực dứt điểm từng tháp.",
  },
  {
    id: "3-6", chapter: 3, n: 6, name: "Vòng Vây Lính Thuê", kind: "fleet", seed: 306, time: 260,
    map: { radius: R, islands: 2, chests: 2, dist: [33, 44], rocks: 14 },
    goal: 4, merchants: 2, patrols: [], wanted: false, traderAt: 20,
    waves: [["sniper", "navy_patrol"], ["bomber", "bomber", "sniper"], ["navy_captain", "sniper", "mender"], ["navy_captain", "ghost_skiff", "sniper", "mender"]],
    star3: { kind: "time", value: 190 }, power: 520,
    reward: { gold: 440, iron: 30 }, first: { gold: 920, wood: 26, iron: 54, pearls: 2 },
    tip: "Đủ mặt lính đánh thuê. Thứ tự nên hạ: thợ máy, tay súng tỉa, rồi tới tàu chỉ huy.",
  },
  {
    id: "3-7", chapter: 3, n: 7, name: "Mỏ Pha Lê Khỉ", kind: "raid", seed: 307, time: 260,
    map: { radius: R, islands: 4, chests: 5, dist: [46, 60], rocks: 16 },
    goal: 14, merchants: 4, patrols: [{ at: 35, count: 1 }, { at: 100, count: 2 }], patrol: "sniper", wanted: false, whaleAt: 80,
    star3: { kind: "haul", value: 7 }, power: 545,
    reward: { gold: 470, wood: 28 }, first: { gold: 960, wood: 46, iron: 36, pearls: 2 },
    tip: "Chở nhiều thì chậm, chậm thì trúng tia tỉa. Tăng tốc ngay khi thấy tia ngắm.",
  },
  {
    id: "3-8", chapter: 3, n: 8, name: "Cuộc Đua Vành Đai", kind: "chase", seed: 308, time: 200,
    map: { radius: R_TIGHT, islands: 3, chests: 2, dist: [27, 39], rocks: 18 },
    goal: 1, merchants: 2, patrols: [{ at: 60, count: 1 }], patrol: "mender", wanted: false, escorts: 3,
    star3: { kind: "time", value: 130 }, power: 570,
    reward: { gold: 580 }, first: { gold: 1040, iron: 44, pearls: 2 },
    tip: "Thiên thạch dày đặc trên đường đua. Cắt góc trong, đừng để thợ máy vá kịp thuyền vàng.",
  },
  {
    id: "3-9", chapter: 3, n: 9, name: "Cổng Hố Thẳm", kind: "fort", seed: 309, time: 260,
    map: { radius: R, islands: 2, chests: 3, dist: [36, 47], rocks: 14, towers: 6 },
    goal: 6, merchants: 2, patrols: [{ at: 25, count: 1 }, { at: 90, count: 2 }], patrol: "sniper", wanted: false,
    star3: { kind: "time", value: 200 }, power: 600,
    reward: { gold: 500, iron: 34 }, first: { gold: 1080, wood: 40, iron: 64, pearls: 2 },
    tip: "Sáu tháp canh cổng hố thẳm. Tuyệt kỹ để dành cho hai tháp đứng gần nhau.",
  },
  {
    id: "3-10", chapter: 3, n: 10, name: "Quái Xúc Tu Vực Thẳm", kind: "boss", seed: 310, time: 270, hazard: null,
    map: { radius: R_TIGHT, islands: 1, chests: 2, dist: [40, 46], rocks: 8 },
    goal: 1, merchants: 2, patrols: [], wanted: false, waveDelay: 15,
    waves: [["kraken"], ["bomber", "bomber"]],
    star3: { kind: "hp", value: 45 }, power: 640,
    reward: { gold: 720, iron: 40 }, first: { gold: 1500, wood: 50, iron: 90, pearls: 4, rubies: 30 },
    tip: "Vòng đỏ là chỗ xúc tu sắp đập. Bắn đứt xúc tu cho đầu nó trồi lên, rồi đánh thẳng vào đầu.",
  },
  // ---- chương 4 · Cổng Bão: hạm đội Vệ Binh Sấm, bão điện từ tắt khiên, Tàu Khiên che chắn ----
  {
    id: "4-1", chapter: 4, n: 1, name: "Rìa Cơn Bão", kind: "raid", seed: 401, time: 230, hazard: "storm",
    map: { radius: R, islands: 3, chests: 4, dist: [42, 56], rocks: 12 },
    goal: 11, merchants: 3, patrols: [{ at: 30, count: 1 }, { at: 110, count: 2 }], patrol: "arc_frigate", wanted: false,
    star3: { kind: "time", value: 170 }, power: 665,
    reward: { gold: 520, wood: 28 }, first: { gold: 1080, wood: 44, iron: 40, pearls: 2 },
    tip: "Bão điện từ tắt mọi khiên. Đạn sấm làm pháo ngừng nạp: đừng đứng yên trong góc mạn của chúng.",
  },
  {
    id: "4-2", chapter: 4, n: 2, name: "Bức Tường Khiên", kind: "fleet", seed: 402, time: 250,
    map: { radius: R, islands: 2, chests: 2, dist: [33, 44], rocks: 12 },
    goal: 3, merchants: 2, patrols: [], wanted: false,
    waves: [["navy_patrol", "navy_patrol", "warden"], ["arc_frigate", "warden"], ["navy_captain", "navy_patrol", "warden"]],
    star3: { kind: "hp", value: 45 }, power: 695,
    reward: { gold: 550, iron: 36 }, first: { gold: 1140, wood: 32, iron: 66, pearls: 2 },
    tip: "Trong vòng sáng của Tàu Khiên, địch chỉ chịu chưa tới nửa sát thương. Hạ Tàu Khiên trước, hoặc kéo địch ra xa nó.",
  },
  {
    id: "4-3", chapter: 4, n: 3, name: "Chuyến Hàng Bọc Khiên", kind: "chase", seed: 403, time: 200,
    map: { radius: R_TIGHT, islands: 2, chests: 2, dist: [27, 37], rocks: 14 },
    goal: 1, merchants: 1, patrols: [], wanted: false, escorts: 3, escort: "arc_frigate",
    star3: { kind: "time", value: 125 }, power: 725,
    reward: { gold: 700 }, first: { gold: 1260, iron: 50, pearls: 2 },
    tip: "Ba Chiến Hạm Sấm hộ tống. Kỹ năng riêng để thoát khi pháo bị tê liệt.",
  },
  {
    id: "4-4", chapter: 4, n: 4, name: "Thành Phố Mây Điện", kind: "raid", seed: 404, time: 260,
    map: { radius: R, islands: 4, chests: 5, dist: [45, 60], rocks: 14 },
    goal: 14, merchants: 4, patrols: [{ at: 30, count: 1 }, { at: 100, count: 2 }], wanted: true, traderAt: 60,
    star3: { kind: "haul", value: 7 }, power: 760,
    reward: { gold: 600, wood: 36 }, first: { gold: 1240, wood: 60, iron: 48, pearls: 2 },
    tip: "Bão báo trước ba giây. Lúc bão nổi thì khiên địch cũng tắt: phản công đúng lúc đó.",
  },
  {
    id: "4-5", chapter: 4, n: 5, name: "Đồn Thu Lôi", kind: "fort", seed: 405, time: 260,
    map: { radius: R, islands: 2, chests: 3, dist: [36, 46], rocks: 12, towers: 6 },
    goal: 6, merchants: 2, patrols: [{ at: 30, count: 1 }, { at: 100, count: 2 }], patrol: "warden", wanted: false,
    star3: { kind: "hp", value: 45 }, power: 795,
    reward: { gold: 630, iron: 42 }, first: { gold: 1320, wood: 50, iron: 80, pearls: 3 },
    tip: "Tàu Khiên che cho tháp. Kéo nó ra khỏi đồn rồi quay lại phá tháp.",
  },
  {
    id: "4-6", chapter: 4, n: 6, name: "Hạm Đội Sấm", kind: "fleet", seed: 406, time: 270,
    map: { radius: R, islands: 2, chests: 2, dist: [33, 44], rocks: 14 },
    goal: 4, merchants: 2, patrols: [], wanted: false, traderAt: 20,
    waves: [["arc_frigate", "bomber"], ["arc_frigate", "navy_patrol"], ["sniper", "sniper", "warden"], ["navy_captain", "arc_frigate", "warden"]],
    star3: { kind: "time", value: 200 }, power: 830,
    reward: { gold: 660, iron: 46 }, first: { gold: 1380, wood: 38, iron: 86, pearls: 3 },
    tip: "Bốn đợt phối hợp: Tàu Khiên che, Bắn Tỉa ở xa. Chia chúng ra mà đánh.",
  },
  {
    id: "4-7", chapter: 4, n: 7, name: "Xưởng Đúc Sét", kind: "raid", seed: 407, time: 270,
    map: { radius: R, islands: 4, chests: 5, dist: [46, 60], rocks: 16 },
    goal: 16, merchants: 4, patrols: [{ at: 30, count: 1 }, { at: 90, count: 2 }], patrol: "arc_frigate", wanted: false, whaleAt: 85,
    star3: { kind: "haul", value: 8 }, power: 870,
    reward: { gold: 700, wood: 42 }, first: { gold: 1440, wood: 70, iron: 56, pearls: 3 },
    tip: "Mười sáu món trong bốn phút rưỡi: tính đường đi hai trạm một chuyến.",
  },
  {
    id: "4-8", chapter: 4, n: 8, name: "Thuyền Vàng Trong Bão", kind: "chase", seed: 408, time: 210,
    map: { radius: R_TIGHT, islands: 3, chests: 2, dist: [27, 39], rocks: 18 },
    goal: 1, merchants: 2, patrols: [{ at: 50, count: 1 }], patrol: "warden", wanted: false, escorts: 4, escort: "ghost_skiff",
    star3: { kind: "time", value: 135 }, power: 910,
    reward: { gold: 860 }, first: { gold: 1560, iron: 70, pearls: 3 },
    tip: "Tàu Khiên tới tiếp viện sau 50 giây. Hạ thuyền vàng trước lúc đó thì nhẹ nhất.",
  },
  {
    id: "4-9", chapter: 4, n: 9, name: "Vành Đai Trụ Sét", kind: "fort", seed: 409, time: 280,
    map: { radius: R, islands: 2, chests: 3, dist: [36, 47], rocks: 14, towers: 6 },
    goal: 6, merchants: 2, patrols: [{ at: 30, count: 1 }, { at: 120, count: 2 }], patrol: "arc_frigate", wanted: false,
    star3: { kind: "time", value: 220 }, power: 955,
    reward: { gold: 760, iron: 54 }, first: { gold: 1620, wood: 60, iron: 100, pearls: 3 },
    tip: "Sáu tháp canh Cổng Bão. Vòng quanh ngoài tầm đạn cối, phá từng tháp một.",
  },
  {
    id: "4-10", chapter: 4, n: 10, name: "Pháo Đài Sấm", kind: "boss", seed: 410, time: 290, hazard: null,
    map: { radius: R_TIGHT, islands: 1, chests: 2, dist: [42, 48], rocks: 8 },
    goal: 1, merchants: 2, patrols: [], wanted: false, waveDelay: 15,
    waves: [["storm_fort"], ["arc_frigate", "bomber", "bomber"]],
    star3: { kind: "hp", value: 45 }, power: 1000,
    reward: { gold: 1100, iron: 60 }, first: { gold: 2400, wood: 80, iron: 140, pearls: 5, rubies: 40 },
    tip: "Phá bốn trụ khiên thì thân hở ra 15 giây. Tia quét xoay một chiều: chạy cùng chiều với nó. Vòng cầu có khe hở để lách.",
  },
  // ---------------- Chương 5 · Mắt Bão ----------------
  {
    id: "5-1", chapter: 5, n: 1, name: "Bãi Mìn Trôi", kind: "raid", seed: 501, time: 250,
    map: { radius: R, islands: 3, chests: 5, dist: [43, 57], rocks: 14 },
    goal: 14, merchants: 4, patrols: [{ at: 25, count: 1 }, { at: 100, count: 2 }], patrol: "minelayer", wanted: false,
    star3: { kind: "time", value: 185 }, power: 1110,
    reward: { gold: 1040, wood: 46 }, first: { gold: 2210, wood: 70, iron: 64, pearls: 3 },
    tip: "Tàu Rải Mìn cắt ngang mũi rồi thả mìn. Hạ nó thì mìn đổi sang xanh và nổ khi địch chạm vào.",
  },
  {
    id: "5-2", chapter: 5, n: 2, name: "Lưới Sét", kind: "fleet", seed: 502, time: 260,
    map: { radius: R, islands: 2, chests: 2, dist: [33, 44], rocks: 12 },
    goal: 3, merchants: 2, patrols: [], wanted: false,
    waves: [["chainer", "chainer"], ["navy_patrol", "chainer", "chainer"], ["arc_frigate", "chainer", "chainer"]],
    star3: { kind: "hp", value: 45 }, power: 1165,
    reward: { gold: 1090, iron: 58 }, first: { gold: 2310, wood: 50, iron: 100, pearls: 3 },
    tip: "Tàu Xích Điện đi cặp, dây sét nối giữa hai chiếc quét qua bạn rồi vòng lại. Bay ra ngoài hai đầu dây; hạ một chiếc là dây đứt.",
  },
  {
    id: "5-3", chapter: 5, n: 3, name: "Đoàn Vàng Thả Mìn", kind: "chase", seed: 503, time: 205,
    map: { radius: R_TIGHT, islands: 2, chests: 2, dist: [27, 37], rocks: 15 },
    goal: 1, merchants: 1, patrols: [], wanted: false, escorts: 3, escort: "minelayer",
    star3: { kind: "time", value: 130 }, power: 1220,
    reward: { gold: 1360 }, first: { gold: 2570, iron: 78, pearls: 3 },
    tip: "Đừng đuổi thẳng sau đuôi: đường đó đầy mìn. Đi chéo bên sườn rồi áp vào.",
  },
  {
    id: "5-4", chapter: 5, n: 4, name: "Phố Đèn Trong Mắt Bão", kind: "raid", seed: 504, time: 270,
    map: { radius: R, islands: 4, chests: 5, dist: [46, 60], rocks: 14 },
    goal: 16, merchants: 4, patrols: [{ at: 35, count: 2 }], patrol: "chainer", wanted: true, traderAt: 60,
    star3: { kind: "haul", value: 8 }, power: 1280,
    reward: { gold: 1170, wood: 54 }, first: { gold: 2520, wood: 90, iron: 74, pearls: 3 },
    tip: "Chở nặng thì khó thoát dây sét. Cất hàng khi thấy một cặp Tàu Xích Điện đang vòng lại.",
  },
  {
    id: "5-5", chapter: 5, n: 5, name: "Đồn Vành Mắt Bão", kind: "fort", seed: 505, time: 275,
    map: { radius: R, islands: 2, chests: 3, dist: [36, 46], rocks: 12, towers: 6 },
    goal: 6, merchants: 2, patrols: [{ at: 25, count: 1 }, { at: 110, count: 2 }], patrol: "minelayer", wanted: false,
    star3: { kind: "hp", value: 45 }, power: 1340,
    reward: { gold: 1240, iron: 66 }, first: { gold: 2680, wood: 76, iron: 122, pearls: 4 },
    tip: "Vừa né đạn cối vừa né mìn: chừa một lối sạch quanh đồn và chạy theo lối đó.",
  },
  {
    id: "5-6", chapter: 5, n: 6, name: "Vòng Vây Mắt Bão", kind: "fleet", seed: 506, time: 285,
    map: { radius: R, islands: 2, chests: 2, dist: [33, 44], rocks: 14 },
    goal: 4, merchants: 2, patrols: [], wanted: false, traderAt: 20,
    waves: [["minelayer", "bomber"], ["chainer", "chainer", "mender"], ["sniper", "minelayer", "warden"], ["navy_captain", "chainer", "chainer"]],
    star3: { kind: "time", value: 215 }, power: 1400,
    reward: { gold: 1300, iron: 72 }, first: { gold: 2810, wood: 58, iron: 132, pearls: 4 },
    tip: "Tàu Sửa Chữa nối dây hồi máu cho cặp Xích Điện: hạ nó trước, rồi mới hạ cặp dây.",
  },
  {
    id: "5-7", chapter: 5, n: 7, name: "Kho Pin Sét", kind: "raid", seed: 507, time: 285,
    map: { radius: R, islands: 4, chests: 5, dist: [46, 60], rocks: 16 },
    goal: 18, merchants: 4, patrols: [{ at: 30, count: 1 }, { at: 120, count: 2 }, { at: 80, count: 2, id: "chainer" }], patrol: "minelayer", wanted: false, whaleAt: 85,
    star3: { kind: "haul", value: 9 }, power: 1465,
    reward: { gold: 1360, wood: 62 }, first: { gold: 2940, wood: 106, iron: 86, pearls: 4 },
    tip: "Mười tám món. Dụ cặp Xích Điện bay qua bãi mìn đã đổi phe.",
  },
  {
    id: "5-8", chapter: 5, n: 8, name: "Thuyền Vàng Giăng Dây", kind: "chase", seed: 508, time: 215,
    map: { radius: R_TIGHT, islands: 3, chests: 2, dist: [27, 39], rocks: 17 },
    goal: 1, merchants: 2, patrols: [{ at: 55, count: 1 }], patrol: "warden", wanted: false, escorts: 4, escort: "chainer",
    star3: { kind: "time", value: 140 }, power: 1530,
    reward: { gold: 1660 }, first: { gold: 3170, iron: 108, pearls: 4 },
    tip: "Hai cặp Xích Điện canh thuyền vàng. Hạ mỗi cặp một chiếc là mất hết dây.",
  },
  {
    id: "5-9", chapter: 5, n: 9, name: "Vành Đai Thu Sét", kind: "fort", seed: 509, time: 290,
    map: { radius: R, islands: 2, chests: 3, dist: [36, 47], rocks: 14, towers: 7 },
    goal: 7, merchants: 2, patrols: [{ at: 30, count: 1 }, { at: 100, count: 2, id: "chainer" }], patrol: "arc_frigate", wanted: false,
    star3: { kind: "time", value: 230 }, power: 1600,
    reward: { gold: 1480, iron: 84 }, first: { gold: 3300, wood: 92, iron: 154, pearls: 4 },
    tip: "Bảy tháp. Từ giây 100 có cặp Xích Điện tới: phá cho xong nửa vành trước lúc đó.",
  },
  {
    id: "5-10", chapter: 5, n: 10, name: "Song Sinh Sấm Sét", kind: "boss", seed: 510, time: 300, hazard: null,
    map: { radius: R_TIGHT, islands: 1, chests: 2, dist: [42, 48], rocks: 8 },
    goal: 1, merchants: 2, patrols: [], wanted: false, waveDelay: 15,
    waves: [["storm_twins"], ["arc_frigate", "minelayer"]],
    star3: { kind: "hp", value: 45 }, power: 1670,
    reward: { gold: 2140, iron: 94 }, first: { gold: 4810, wood: 122, iron: 214, pearls: 6, rubies: 45 },
    tip: "Hạ một chiếc thì nó gục 14 giây rồi sống lại: bắn cho hai chiếc cạn máu gần bằng nhau, rồi hạ nốt cả đôi.",
  },
  // ---------------- Chương 6 · Ngai Sấm Sét ----------------
  {
    id: "6-1", chapter: 6, n: 1, name: "Cửa Ngõ Ngai Sét", kind: "raid", seed: 601, time: 260,
    map: { radius: R, islands: 3, chests: 5, dist: [43, 57], rocks: 14 },
    goal: 16, merchants: 4, patrols: [{ at: 25, count: 1 }, { at: 110, count: 2 }], patrol: "hooker", wanted: false,
    star3: { kind: "time", value: 200 }, power: 1750,
    reward: { gold: 1510, wood: 68 }, first: { gold: 3380, wood: 106, iron: 98, pearls: 4 },
    tip: "Tàu Móc Kéo ngắm một giây rồi phóng móc. Bị móc thì bấm tăng tốc hoặc kỹ năng lướt để giật đứt dây.",
  },
  {
    id: "6-2", chapter: 6, n: 2, name: "Trận Địa Pháo Lôi", kind: "fleet", seed: 602, time: 270,
    map: { radius: R, islands: 2, chests: 2, dist: [33, 44], rocks: 13 },
    goal: 3, merchants: 2, patrols: [], wanted: false,
    waves: [["navy_patrol", "siege"], ["warden", "siege", "siege"], ["navy_captain", "siege", "bomber"]],
    star3: { kind: "hp", value: 45 }, power: 1830,
    reward: { gold: 1570, iron: 88 }, first: { gold: 3540, wood: 78, iron: 152, pearls: 4 },
    tip: "Pháo Hạm Lôi nã sét đón đường bạn chạy: đổi hướng ngay khi thấy ba vòng đỏ. Áp sát thì nó không bắn được.",
  },
  {
    id: "6-3", chapter: 6, n: 3, name: "Thuyền Vàng Có Móc", kind: "chase", seed: 603, time: 230,
    map: { radius: R_TIGHT, islands: 2, chests: 2, dist: [27, 37], rocks: 15 },
    goal: 1, merchants: 1, patrols: [], wanted: false, escorts: 3, escort: "hooker",
    star3: { kind: "time", value: 140 }, power: 1915,
    reward: { gold: 1920 }, first: { gold: 3870, iron: 118, pearls: 4 },
    tip: "Ba chiếc thay nhau móc giữ bạn lại. Để dành tăng tốc cho lúc bị móc, đừng phí khi đang đuổi.",
  },
  {
    id: "6-4", chapter: 6, n: 4, name: "Lò Rèn Sấm", kind: "raid", seed: 604, time: 285,
    map: { radius: R, islands: 4, chests: 5, dist: [46, 60], rocks: 15 },
    goal: 18, merchants: 4, patrols: [{ at: 30, count: 1 }, { at: 120, count: 2 }], patrol: "siege", wanted: true, traderAt: 60,
    star3: { kind: "haul", value: 9 }, power: 2000,
    reward: { gold: 1680, wood: 80 }, first: { gold: 3820, wood: 134, iron: 112, pearls: 4 },
    tip: "Đứng yên ở trạm lấy hàng là mồi ngon cho pháo sét. Hạ Pháo Hạm Lôi rồi hãy vét rương.",
  },
  {
    id: "6-5", chapter: 6, n: 5, name: "Đồn Cận Vệ", kind: "fort", seed: 605, time: 285,
    map: { radius: R, islands: 2, chests: 3, dist: [36, 46], rocks: 12, towers: 7 },
    goal: 7, merchants: 2, patrols: [{ at: 30, count: 1 }, { at: 130, count: 2 }], patrol: "hooker", wanted: false,
    star3: { kind: "hp", value: 45 }, power: 2090,
    reward: { gold: 1760, iron: 98 }, first: { gold: 4030, wood: 114, iron: 184, pearls: 5 },
    tip: "Móc sẽ lôi bạn vào tầm đạn cối. Hạ Tàu Móc Kéo ở xa đồn, rồi mới quay lại phá tháp.",
  },
  {
    id: "6-6", chapter: 6, n: 6, name: "Đại Hạm Đội Bão", kind: "fleet", seed: 606, time: 300,
    map: { radius: R, islands: 2, chests: 2, dist: [33, 44], rocks: 14 },
    goal: 4, merchants: 2, patrols: [], wanted: false, traderAt: 20,
    waves: [["hooker", "minelayer"], ["siege", "chainer", "chainer"], ["arc_frigate", "hooker", "mender"], ["navy_captain", "siege", "warden"]],
    star3: { kind: "time", value: 235 }, power: 2180,
    reward: { gold: 1850, iron: 106 }, first: { gold: 4210, wood: 88, iron: 198, pearls: 5 },
    tip: "Mỗi đợt một kiểu phối hợp. Đợt nào cũng có một chiếc phải hạ trước: móc, pháo, sửa chữa, khiên.",
  },
  {
    id: "6-7", chapter: 6, n: 7, name: "Kho Báu Hoàng Gia", kind: "raid", seed: 607, time: 300,
    map: { radius: R, islands: 4, chests: 6, dist: [46, 60], rocks: 16 },
    goal: 20, merchants: 4, patrols: [{ at: 30, count: 1 }, { at: 100, count: 1, id: "siege" }, { at: 160, count: 2 }], patrol: "hooker", wanted: false, whaleAt: 85,
    star3: { kind: "haul", value: 10 }, power: 2275,
    reward: { gold: 1950, wood: 94 }, first: { gold: 4420, wood: 158, iron: 130, pearls: 5 },
    tip: "Hai mươi món, mỗi trạm sáu rương: chọn trạm gần cảng trước, trạm xa để dành khi đã sạch địch.",
  },
  {
    id: "6-8", chapter: 6, n: 8, name: "Thuyền Vàng Của Vua", kind: "chase", seed: 608, time: 220,
    map: { radius: R_TIGHT, islands: 3, chests: 2, dist: [27, 39], rocks: 17 },
    goal: 1, merchants: 2, patrols: [{ at: 50, count: 1 }], patrol: "siege", wanted: false, escorts: 2, escort: "arc_frigate",
    star3: { kind: "time", value: 150 }, power: 2370,
    reward: { gold: 2340 }, first: { gold: 4730, iron: 162, pearls: 5 },
    tip: "Hai Chiến Hạm Sấm, thêm Pháo Hạm Lôi sau 50 giây. Bám sát thuyền vàng: pháo lôi không dám bắn gần.",
  },
  {
    id: "6-9", chapter: 6, n: 9, name: "Bậc Thềm Ngai Bão", kind: "fort", seed: 609, time: 300,
    map: { radius: R, islands: 2, chests: 3, dist: [36, 47], rocks: 14, towers: 8 },
    goal: 8, merchants: 2, patrols: [{ at: 45, count: 1 }, { at: 130, count: 1, id: "siege" }], patrol: "hooker", wanted: false,
    star3: { kind: "time", value: 250 }, power: 2470, foePower: 2370,
    reward: { gold: 2110, iron: 124 }, first: { gold: 4970, wood: 138, iron: 230, pearls: 5 },
    tip: "Tám tháp canh thềm ngai. Trận dài nhất vùng này, giữ máu cho nửa sau.",
  },
  {
    id: "6-10", chapter: 6, n: 10, name: "Vua Bão", kind: "boss", seed: 610, time: 320, hazard: null,
    map: { radius: R_TIGHT, islands: 1, chests: 2, dist: [42, 48], rocks: 8 },
    goal: 1, merchants: 2, patrols: [], wanted: false, waveDelay: 15,
    waves: [["storm_king"], ["arc_frigate", "bomber", "bomber"]],
    star3: { kind: "hp", value: 40 }, power: 2580, foePower: 2450,
    reward: { gold: 2990, iron: 138 }, first: { gold: 7280, wood: 184, iron: 320, pearls: 8, rubies: 60 },
    tip: "Vành khiên xoay quanh Vua Bão: chạy theo khe hở mà bắn. Bị hút thì quay mũi ra ngoài và chạy hết ga trước khi nó nổ.",
  },
];

export interface ChapterDef {
  id: number;
  name: string;
  /** Rương chương: mở khi tổng sao trong chương đạt mốc. */
  chests: { stars: number; reward: Cost; gear?: number }[];
}

export const CHAPTERS: ChapterDef[] = [
  {
    id: 1,
    name: "Tinh Vân Ngọc Bích",
    chests: [
      { stars: 10, reward: { gold: 200, wood: 15, iron: 10 } },
      { stars: 20, reward: { gold: 350, iron: 20, pearls: 1, rubies: 10 }, gear: 2 },
      { stars: 30, reward: { gold: 600, wood: 30, iron: 30, pearls: 2, rubies: 30 }, gear: 3 },
    ],
  },
  {
    id: 2,
    name: "Bãi Xác Tàu",
    chests: [
      { stars: 10, reward: { gold: 500, wood: 30, iron: 30 }, gear: 2 },
      { stars: 20, reward: { gold: 800, iron: 50, pearls: 2, rubies: 15 }, gear: 3 },
      { stars: 30, reward: { gold: 1400, wood: 60, iron: 60, pearls: 3, rubies: 40 }, gear: 3 },
    ],
  },
  {
    id: 3,
    name: "Hành Tinh Sọ Khỉ",
    chests: [
      { stars: 10, reward: { gold: 900, wood: 50, iron: 50 }, gear: 3 },
      { stars: 20, reward: { gold: 1500, iron: 80, pearls: 3, rubies: 20 }, gear: 3 },
      { stars: 30, reward: { gold: 2400, wood: 90, iron: 90, pearls: 4, rubies: 50 }, gear: 4 },
    ],
  },
  {
    id: 4,
    name: "Cổng Bão",
    chests: [
      { stars: 10, reward: { gold: 1500, wood: 80, iron: 80 }, gear: 3 },
      { stars: 20, reward: { gold: 2400, iron: 120, pearls: 4, rubies: 25 }, gear: 4 },
      { stars: 30, reward: { gold: 4000, wood: 140, iron: 140, pearls: 5, rubies: 60 }, gear: 4 },
    ],
  },
  {
    id: 5,
    name: "Mắt Bão",
    chests: [
      { stars: 10, reward: { gold: 2400, wood: 120, iron: 120 }, gear: 3 },
      { stars: 20, reward: { gold: 3800, iron: 180, pearls: 5, rubies: 30 }, gear: 4 },
      { stars: 30, reward: { gold: 6000, wood: 200, iron: 200, pearls: 6, rubies: 70 }, gear: 4 },
    ],
  },
  {
    id: 6,
    name: "Ngai Sấm Sét",
    chests: [
      { stars: 10, reward: { gold: 3600, wood: 180, iron: 180 }, gear: 4 },
      { stars: 20, reward: { gold: 5400, iron: 260, pearls: 6, rubies: 35 }, gear: 4 },
      { stars: 30, reward: { gold: 9000, wood: 280, iron: 280, pearls: 8, rubies: 80 }, gear: 4 },
    ],
  },
];

export function stageById(id: string): StageDef | undefined {
  return id === ENDLESS_STAGE.id ? ENDLESS_STAGE : (STAGES.find((s) => s.id === id) ?? trialStage(id));
}

/** Chế độ vô tận: một "màn" riêng, không thuộc chương nào (số liệu đợt ở data/meta.ts ENDLESS). */
export const ENDLESS_STAGE: StageDef = {
  id: "endless", chapter: 0, n: 0, name: "Vô Tận", kind: "endless", seed: 900, time: 99999, hazard: null,
  map: { radius: 70, islands: 3, chests: 3, dist: [30, 50], rocks: 14 },
  goal: 0, merchants: 3, patrols: [], wanted: false, waveDelay: 8, waves: [],
  star3: { kind: "hp", value: 50 }, power: 0, reward: {}, first: {},
  tip: "Đợt địch mạnh dần không giới hạn; hiểm họa đổi mỗi 3 đợt. Nổ tàu lần thứ 3 là hết, điểm tính theo đợt, tàu hạ và hàng chở về.",
};

/** Màn kế tiếp trong danh sách (null nếu là màn cuối đã làm). */
export function nextStage(id: string): StageDef | null {
  const i = STAGES.findIndex((s) => s.id === id);
  return i >= 0 ? (STAGES[i + 1] ?? null) : null;
}
