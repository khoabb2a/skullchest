import type { HazardId } from "./hazards";
import type { Cost } from "./progression";

// Chương và màn chơi (GDD v2, mục "Màn chơi và chương"). Mỗi màn là một vùng biển kín, bản đồ cố định theo
// seed của màn, dài 2–4 phút. Hàng xếp chồng trên boong ở mọi màn; hết màn hàng còn trên boong đổi thành thưởng.

export type StageKind = "raid" | "fleet" | "chase" | "fort" | "boss" | "endless";

export const KIND_INFO: Record<StageKind, { name: string; icon: string; desc: string }> = {
  raid: { name: "Cướp hàng", icon: "chest", desc: "Gom hàng trên các trạm và tàu buôn, chở về cảng trước khi hết giờ." },
  fleet: { name: "Diệt hạm", icon: "volley", desc: "Sống sót qua các đợt tàu địch, đợt cuối có tàu đầu sỏ." },
  chase: { name: "Đuổi tàu", icon: "coin", desc: "Hạ thuyền vàng đang bỏ chạy, tàu hộ tống sẽ chặn đường." },
  fort: { name: "Chiếm trạm", icon: "b_lighthouse", desc: "Phá hết tháp pháo canh trạm. Né vòng đỏ đạn cối." },
  boss: { name: "Boss chương", icon: "star", desc: "Đánh bại kẻ cầm đầu vùng không gian." },
  endless: { name: "Vô tận", icon: "swords", desc: "Đợt địch mạnh dần không giới hạn, hiểm họa đổi theo đợt. Chìm lần 3 là hết, tính điểm." },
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
  patrols: { at: number; count: number }[];
  /** Truy nã leo thang (thêm tuần tra khi cướp nhiều). */
  wanted: boolean;
  /** Diệt hạm, Boss: các đợt địch (id lớp tàu); đợt sau ra khi đợt trước chìm hết. */
  waves?: string[][];
  /** Diệt hạm, Boss: giây trước khi đợt đầu ra (mặc định 4). */
  waveDelay?: number;
  /** Đuổi tàu: số tàu hộ tống thuyền vàng. */
  escorts?: number;
  /** Sự kiện trong màn (giây): cá voi, tàu buôn lưu động. */
  whaleAt?: number;
  traderAt?: number;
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
    id: "1-1", chapter: 1, n: 1, name: "Cảng Cá Voi Sao", kind: "raid", seed: 101, time: 180,
    map: { radius: R, islands: 3, chests: 2, dist: [42, 56], rocks: 7 },
    goal: 6, merchants: 2, patrols: [], wanted: false,
    star3: { kind: "time", value: 150 }, power: 110,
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
    tip: "Thuyền vàng chạy vòng quanh vịnh. Cắt đường, đừng đuổi sau đuôi.",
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
    tip: "Cướp nhiều là bị truy nã. Cá voi sao trồi lên thì giảm buồm năng lượng giữ hàng.",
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
];

/** Tên các vùng biển sau (chưa làm): hiện trên bản đồ là "sắp mở". */
export const NEXT_CHAPTERS = ["Quần Trạm Đá Ngầm", "Vùng Xoáy Bão", "Hắc Hải"];

export function stageById(id: string): StageDef | undefined {
  return id === ENDLESS_STAGE.id ? ENDLESS_STAGE : STAGES.find((s) => s.id === id);
}

/** Chế độ vô tận: một "màn" riêng, không thuộc chương nào (số liệu đợt ở data/meta.ts ENDLESS). */
export const ENDLESS_STAGE: StageDef = {
  id: "endless", chapter: 0, n: 0, name: "Vô Tận", kind: "endless", seed: 900, time: 99999, hazard: null,
  map: { radius: 70, islands: 3, chests: 3, dist: [30, 50], rocks: 14 },
  goal: 0, merchants: 3, patrols: [], wanted: false, waveDelay: 8, waves: [],
  star3: { kind: "hp", value: 50 }, power: 0, reward: {}, first: {},
  tip: "Đợt địch mạnh dần không giới hạn; hiểm họa đổi mỗi 3 đợt. Chìm lần thứ 3 là hết, điểm tính theo đợt, tàu hạ và hàng chở về.",
};

/** Màn kế tiếp trong danh sách (null nếu là màn cuối đã làm). */
export function nextStage(id: string): StageDef | null {
  const i = STAGES.findIndex((s) => s.id === id);
  return i >= 0 ? (STAGES[i + 1] ?? null) : null;
}
