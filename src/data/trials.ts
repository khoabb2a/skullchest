import { AFFIX_IDS, type AffixId } from "./affixes";
import type { HazardId } from "./hazards";
import type { Cost } from "./progression";
import type { StageDef } from "./stages";

// Chế độ thử thách (GDD v2, mục "Chế độ phụ"): hai phó bản ngày, Tháp Vực Thẳm 100 tầng, săn boss ba độ khó, đấu trường
// với 100 băng cướp máy. Mỗi trận là một StageDef sinh từ id ("dg-gold:395", "tw-12", "bh-ghost_ship-2", "ar-37:640"),
// nên trận, nhật ký chạy lại và chơi chung dùng lại nguyên hệ màn.

const R_TIGHT = 62;
const HAZ: (HazardId | null)[] = [null, "meteors", null, "nebula", "storm", null, "gravity"];

const base = (o: Partial<StageDef> & Pick<StageDef, "id" | "name" | "kind" | "power">): StageDef => ({
  chapter: 0, n: 0, seed: 1, time: 150, hazard: null,
  map: { radius: R_TIGHT, islands: 1, chests: 1, dist: [32, 40], rocks: 12 },
  goal: 1, merchants: 0, patrols: [], wanted: false, star3: { kind: "hp", value: 50 }, reward: {}, first: {}, tip: "", ...o,
});

// ---------------- phó bản ngày ----------------

export type DungeonId = "gold" | "forge";

export interface DungeonDef {
  id: DungeonId;
  name: string;
  icon: string;
  desc: string;
  reward: string;
}

export const DUNGEON_RUNS = 2;
export const DUNGEONS: DungeonDef[] = [
  { id: "gold", name: "Đột kích đoàn tàu vàng", icon: "coin", desc: "45 giây bắn đoàn tàu chở vàng khổng lồ. Gây càng nhiều sát thương, vàng rơi càng nhiều.", reward: "Vàng" },
  { id: "forge", name: "Xưởng đúc bị nguyền", icon: "b_forge", desc: "Sống qua 5 đợt tàu tinh nhuệ, mỗi đợt một tính chất. Thua vẫn được phần của các đợt đã qua.", reward: "Carbon, thép, trang bị" },
];

/** Thưởng phó bản theo lực chiến p của trận. score: sát thương lên đoàn tàu vàng đã chia hệ số máu địch (bot giỏi đạt cỡ mốc `par`). */
const par = (p: number): number => Math.max(1500, 3500 - p * 1.6);
export const DUNGEON_REWARD = {
  gold: (p: number, score: number): Cost => ({ gold: Math.round(Math.min(1.6, score / par(p)) * (240 + p * 1.5)) }),
  forge: (p: number, waves: number): Cost => ({ wood: Math.round((waves / 5) * (14 + p * 0.09)), iron: Math.round((waves / 5) * (18 + p * 0.12)), gold: Math.round((waves / 5) * p * 0.6) }),
};

function dungeonStage(kind: DungeonId, power: number): StageDef {
  if (kind === "gold")
    return base({
      id: `dg-gold:${power}`, name: "Đột kích đoàn tàu vàng", kind: "goldrush", power, seed: 700, time: 45, tone: 2, escorts: 2, lives: 9,
      map: { radius: 58, islands: 1, chests: 0, dist: [40, 46], rocks: 9 },
      tip: "Bám sát mạn đoàn tàu, giữ tuyệt kỹ cho đợt cuối. Hộ tống cứ kệ nó nếu chưa bắn trúng bạn.",
    });
  return base({
    id: `dg-forge:${power}`, name: "Xưởng đúc bị nguyền", kind: "fleet", power, foePower: Math.round(power * (power > 500 ? 0.8 : 0.9)), seed: 710, time: 240, goal: 5, tone: 3, waveDelay: 4, merchants: 1, lives: 1,
    map: { radius: R_TIGHT, islands: 2, chests: 2, dist: [28, 38], rocks: 12 },
    waves: [
      ["navy_patrol*swift", "navy_patrol*swift"],
      ["bomber*fierce", "bomber*fierce", "navy_patrol*armored"],
      ["ghost_skiff*shielded", "ghost_skiff*shielded", "sniper*fierce"],
      ["navy_captain*regen", "mender*swift", "bomber*volatile"],
      ["arc_frigate*volatile", "warden*armored", "navy_captain*fierce"],
    ],
    tip: "Màu hào quang báo tính chất: xanh lơ nhanh, đỏ hung bạo, cam nổ khi chết, lục tự lành, lam có khiên.",
  });
}

// ---------------- Tháp Vực Thẳm ----------------

export const TOWER_FLOORS = 100;
export const towerPower = (f: number): number => Math.round(215 + f * 15 + f ** 1.55 * 0.9);
export const TOWER_BOSSES = ["navy_admiral", "ghost_ship", "mothership", "kraken", "storm_fort"] as const;
/** Từ tầng 55, vòng boss có thêm hai boss chương 5–6. */
const TOWER_BOSSES_HIGH = [...TOWER_BOSSES, "storm_twins", "storm_king"] as const;
export const towerBoss = (f: number): string => {
  const L = f >= 55 ? TOWER_BOSSES_HIGH : TOWER_BOSSES;
  return L[(f / 5 - 1) % L.length]!;
};

/** Tính chất tinh nhuệ của một tầng (tầng 1–3 không có). */
export function towerAffixes(f: number): AffixId[] {
  if (f <= 3) return [];
  const a = AFFIX_IDS[(f * 7 + Math.floor(f / 6)) % AFFIX_IDS.length]!;
  const b = AFFIX_IDS[(f * 5 + 2 + Math.floor(f / 4)) % AFFIX_IDS.length]!;
  return f > 40 && a !== b ? [a, b] : [a];
}

export function towerReward(f: number): Cost {
  const boss = f % 5 === 0;
  return { gold: Math.round((90 + f * 16) * (boss ? 2 : 1)), shards: f % 2 ? 1 : 0, pearls: boss ? 1 + Math.floor(f / 25) : 0, rubies: f % 10 === 0 ? 10 : 0, iron: 4 + Math.floor(f * 0.7) };
}
/** Tầng boss tặng một món trang bị (phẩm chất tăng theo tầng). */
export const towerGear = (f: number): number | null => (f % 5 ? null : f >= 60 ? 4 : f >= 20 ? 3 : 2);

export function towerStage(f: number): StageDef {
  const power = towerPower(f), af = towerAffixes(f), tag = (id: string, k = 0): string => (af.length ? `${id}*${af[k % af.length]}` : id);
  const hazard = f > 8 ? HAZ[(f * 3) % HAZ.length]! : null, tone = 1 + (Math.floor((f - 1) / 5) % 4);
  // lực chiến địch tăng chậm hơn lực chiến gợi ý để tầng cao vẫn vừa sức với một mạng
  const foePower = Math.round(240 * (power / 240) ** 0.8);
  const common = { id: `tw-${f}`, power, foePower, seed: 8000 + f, hazard, tone, lives: 0, n: f, map: { radius: 56, islands: 1, chests: 1, dist: [34, 40] as [number, number], rocks: 10 + (f % 5) } };
  if (f % 5 === 0) {
    const boss = towerBoss(f);
    return base({ ...common, foePower: Math.round(foePower * (boss === "ghost_ship" ? 0.74 : boss === "navy_admiral" ? 0.9 : 0.95)), name: `Tầng ${f} · Hộ pháp`, kind: "boss", time: 200, waveDelay: 5, waves: [[boss]], hazard: null, tip: "Tầng boss: chỉ có một mạng. Tuyệt kỹ và kỹ năng riêng để dành cho nửa máu sau." });
  }
  const pool = ["navy_patrol", "ghost_skiff", "bomber", "sniper", "arc_frigate", "mender", "navy_captain", "warden", "minelayer", "hooker", "siege"];
  // bước nhảy không chia hết cho số loại đang mở, để một tầng không chỉ toàn hai loại địch
  const hi = Math.min(pool.length, 2 + Math.floor(f / 4)), hop = hi % 5 ? 5 : 3, pick = (k: number): string => pool[(f * 3 + k * hop) % hi]!;
  const m = f % 5;
  if (m === 2) return base({ ...common, name: `Tầng ${f} · Truy đuổi`, kind: "chase", time: 110, escorts: 2, escort: pick(0), tip: "Hạ thuyền vàng trước khi hết giờ." });
  if (m === 4) return base({ ...common, name: `Tầng ${f} · Pháo đài`, kind: "fort", time: 140, goal: 3, map: { ...common.map, towers: 3, islands: 1 }, patrols: [{ at: 20, count: 1 }], patrol: pick(1), tip: "Ba tháp pháo, tuần tra tới sau 20 giây." });
  const n = Math.min(4, 2 + Math.floor(f / 18)), waves = [0, 1].map((w) => Array.from({ length: n + (w && f > 30 ? 1 : 0) }, (_, i) => tag(pick(w * 3 + i), i)));
  return base({ ...common, foePower: Math.round(foePower * (f > 40 ? 0.92 : 1)), name: `Tầng ${f} · Vây hãm`, kind: "fleet", time: 130, goal: 2, waves, waveDelay: 3, tip: "Hai đợt, một mạng." });
}

// ---------------- săn boss ----------------

export interface HuntDef {
  boss: string;
  name: string;
  /** Màn của chiến dịch phải thắng mới được săn. */
  after: string;
  /** Bộ trang bị rơi ra (data/gear.ts GEAR_SETS). */
  set: string;
}

export const HUNTS: HuntDef[] = [
  { boss: "mothership", name: "Mẫu hạm Đô đốc Sắt", after: "1-10", set: "iron" },
  { boss: "ghost_ship", name: "Tàu Ma Vô Chủ", after: "2-10", set: "ghost" },
  { boss: "kraken", name: "Quái Xúc Tu Vực Thẳm", after: "3-10", set: "abyss" },
  { boss: "storm_fort", name: "Pháo Đài Sấm", after: "4-10", set: "storm" },
  { boss: "storm_twins", name: "Song Sinh Sấm Sét", after: "5-10", set: "twins" },
  { boss: "storm_king", name: "Vua Bão", after: "6-10", set: "king" },
];
export const HUNT_TIERS = [
  { name: "Thường", power: 420, odds: [0, 0.25, 0.65, 0.1, 0], pearls: 1, gold: 400 },
  { name: "Khó", power: 760, odds: [0, 0, 0.35, 0.6, 0.05], pearls: 2, gold: 800 },
  { name: "Ác mộng", power: 1250, odds: [0, 0, 0, 0.7, 0.3], pearls: 3, gold: 1500 },
];
/** Số lần thắng có thưởng mỗi ngày (thắng thêm vẫn chơi được, không rơi đồ). */
export const HUNT_REWARDS = 3;

function huntStage(boss: string, tier: number): StageDef {
  const H = HUNTS.find((h) => h.boss === boss) ?? HUNTS[0]!, T = HUNT_TIERS[tier] ?? HUNT_TIERS[0]!;
  const foePower = Math.round(T.power * [0.95, 0.84, 0.7][tier]! * (H.boss === "ghost_ship" ? 0.86 : H.boss === "storm_fort" ? 0.93 : 1));
  const guard = ["navy_patrol*swift", "ghost_skiff*fierce", "arc_frigate*shielded"][tier]!;
  return base({
    id: `bh-${H.boss}-${tier}`, name: `${H.name} · ${T.name}`, kind: "boss", power: T.power, foePower, seed: 9000 + HUNTS.indexOf(H) * 10 + tier, time: 270, waveDelay: 12, merchants: 2, lives: 1,
    tone: HUNTS.indexOf(H) + 1, waves: [[H.boss], [guard, guard]],
    map: { radius: R_TIGHT, islands: 1, chests: 2, dist: [40, 46], rocks: 9 },
    tip: tier ? "Chỉ hồi sinh được một lần. Viện binh tinh nhuệ tới khi boss còn nửa máu." : "Chỉ hồi sinh được một lần. Cướp vài tàu buôn để lên cấp trước khi boss tới.",
  });
}

// ---------------- đấu trường ----------------

export const ARENA = {
  crews: 100,
  fights: 5,
  /** Vòng bão bắt đầu thu hẹp, bán kính đầu và cuối, tốc độ thu, sát thương mỗi giây ngoài vòng (phần máu). */
  ring: { at: 45, from: 34, to: 7, speed: 0.75, dps: 0.07 },
  /** Lực chiến của băng hạng k (1 mạnh nhất). */
  power: (rank: number): number => Math.round(200 + 1900 * ((ARENA.crews - rank) / (ARENA.crews - 1)) ** 1.35),
  /** Thưởng mỗi ngày theo hạng cao nhất đang giữ. */
  daily: (rank: number): Cost => (rank <= 1 ? { pearls: 4, rubies: 30, gold: 1500 } : rank <= 10 ? { pearls: 3, rubies: 15, gold: 1000 } : rank <= 30 ? { pearls: 2, rubies: 8, gold: 700 } : rank <= 60 ? { pearls: 1, rubies: 4, gold: 450 } : { gold: 250, rubies: 2 }),
  win: { gold: 150 } as Cost,
  /** Mọi sát thương trong đấu trường nhân hệ số này (trận kéo dài 40–70 giây); đối thủ máy yếu hơn hạng một chút. */
  damage: 0.3,
  rival: 0.86,
};

const FIRST = ["Hắc", "Xích", "Lam", "Bạch", "Kim", "Mộc", "Hỏa", "Phong", "Lôi", "Nguyệt", "Tinh", "Cuồng"];
const LAST = ["Râu Rậm", "Sẹo Dài", "Một Mắt", "Mắt Lửa", "Tay Sắt", "Răng Vàng", "Bóng Ma", "Quạ Đen", "Cá Mập", "Sói Sao", "Bão Táp", "Đại Bàng", "Lưỡi Dao", "Hố Đen"];
const SHIPS4 = ["sloop", "brig", "frigate", "junk"];
const SKIN_IDS = ["base", "crimson", "emerald", "night", "ice", "neon", "gold", "bone"];

export interface ArenaCrew {
  rank: number;
  name: string;
  ship: string;
  level: number;
  branch: "" | "a" | "b";
  skin: string;
  power: number;
}

/** Băng cướp máy ở hạng cho trước (tất định, máy nào cũng như nhau). */
export function arenaCrew(rank: number): ArenaCrew {
  const h = (rank * 2654435761) >>> 0, power = ARENA.power(rank);
  const level = power < 260 ? 3 : power < 420 ? 4 : power < 650 ? 5 : power < 950 ? 6 : power < 1400 ? 7 : 8;
  return {
    rank, power, level, name: `${FIRST[h % FIRST.length]} ${LAST[(h >>> 5) % LAST.length]}`, ship: SHIPS4[(h >>> 9) % 4]!,
    branch: level >= 5 ? ((h >>> 12) % 2 ? "a" : "b") : "", skin: SKIN_IDS[(h >>> 14) % SKIN_IDS.length]!,
  };
}

function arenaStage(rank: number): StageDef {
  const C = arenaCrew(rank);
  return base({
    id: `ar-${rank}`, name: `Hạng ${rank} · ${C.name}`, kind: "duel", power: C.power, seed: 9500 + (rank % 9), time: 120, tone: (rank % 4) + 1, lives: 0, merchants: 0,
    map: { radius: 40, islands: 0, chests: 0, dist: [30, 34], rocks: 7 },
    tip: "Một chọi một, một mạng. Sau 45 giây vòng bão thu hẹp: ở ngoài vòng là mất máu.",
  });
}

/** Dựng màn thử thách từ id (undefined nếu không phải). */
export function trialStage(id: string): StageDef | undefined {
  let m = /^dg-(gold|forge):(\d+)$/.exec(id);
  if (m) return dungeonStage(m[1] as DungeonId, Math.max(100, Math.min(6000, Number(m[2]))));
  m = /^tw-(\d+)$/.exec(id);
  if (m) return Number(m[1]) >= 1 && Number(m[1]) <= TOWER_FLOORS ? towerStage(Number(m[1])) : undefined;
  m = /^bh-([a-z_]+)-([0-2])$/.exec(id);
  if (m) return HUNTS.some((h) => h.boss === m![1]) ? huntStage(m[1]!, Number(m[2])) : undefined;
  m = /^ar-(\d+)$/.exec(id);
  if (m) return Number(m[1]) >= 1 && Number(m[1]) <= ARENA.crews ? arenaStage(Number(m[1])) : undefined;
  return undefined;
}
