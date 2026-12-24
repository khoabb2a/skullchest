import { ADS } from "../data/ads";
import { ACHIEVEMENTS, DAILY_POOL, ENDLESS, POINTS, SKINS, WEEKLY_POOL, type StatKey } from "../data/meta";
import { MARKET, OFFER_POOL } from "../data/market";
import { ARENA, DUNGEON_REWARD, DUNGEON_RUNS, HUNT_REWARDS, HUNT_TIERS, HUNTS, towerGear, towerReward, type DungeonId } from "../data/trials";
import { addStats, dailyCheck, dayChestReady, loginReady, loginReward, marketGift, newMeta, parseMeta, rollMarket, skinOwned, titlesOf, weekChestReady, type MetaState } from "./meta";
import { DRONES } from "../data/drones";
import { atLv, CREW, CREW_PAIRS, officer, OFFICERS, officerMods } from "../data/crew";
import { branchOf, EVOLVE } from "../data/evolve";
import { BALANCE } from "../data/balance";
import {
  BLUEPRINT_COST,
  BUILDINGS,
  CAPTAIN,
  SHIP_BUILD,
  SHIP_GROWTH,
  SHIP_LEVELS,
  SHIP_MAX_LEVEL,
  type BuildingId,
  type Cost,
} from "../data/progression";
import { PLAYER_SHIPS, SHIPS } from "../data/ships";
import type { ShipClassDef, SkillId } from "../data/types";
import { ZERO_MODS, type Mods } from "../data/upgrades";
import { STARTER_WEAPONS, WEAPONS } from "../data/weapons";
import { CHAPTERS, LOSE_KEEP, REPLAY_3STAR, stageById, STAGES } from "../data/stages";
import type { RunResult, StageResult } from "./result";
import { BAG_SIZE, dropTable, ENHANCE, GEAR_DROPS, GEAR_SLOTS, MERGE_LEVEL, SALVAGE, type GearSlot } from "../data/gear";
import { gearMods, makeItem, mergeItems, newGear, rollRarity, slotDef, validItem, type GearItem, type GearState } from "./gear";
import { COUNTERS, currentQuest, newQuestState, questDone, type QuestState } from "./quests";
import { featureLevel, type FeatureId } from "../data/unlocks";
import type { Loadout } from "./state";
export { runResult, stageResult, type RunResult, type StageResult } from "./result";

// Hồ sơ người chơi (Đảo chính): tài nguyên, tàu, bản vẽ, sĩ quan, công trình, cấp thuyền trưởng.
// Thuần dữ liệu và hàm, không đụng bộ nhớ trình duyệt (src/platform/storage.ts lo việc lưu).
//
// Mọi thay đổi hồ sơ đi qua applyCommand(hồ sơ, lệnh) → hồ sơ mới. Lệnh là dữ liệu thuần (JSON), nên sau
// này máy chủ chạy cùng hàm này để xác nhận được (chống sửa save, đồng bộ đám mây) — GDD v2, phần kiến trúc.

export const PROFILE_VERSION = 2;

export interface Resources {
  gold: number;
  wood: number;
  iron: number;
  pearls: number;
  shards: number;
  /** Hồng Ngọc: tiền cao cấp (kiếm trong game; sau này mua được). */
  rubies: number;
}

export interface OwnedShip {
  /** Cấp tàu 1..SHIP_MAX_LEVEL (cấp 5–8 là tàu đã tiến hóa). */
  level: number;
  /** Hướng tiến hóa đã chọn ("" = chưa tới cấp 5). */
  branch: "" | "a" | "b";
}

export interface Profile {
  v: number;
  /** Id khách tạo trong máy (sau này nối tài khoản). */
  id: string;
  res: Resources;
  /** Tàu đã đóng (chưa có = không có khóa). */
  ships: Record<string, OwnedShip>;
  /** Tàu đang dùng; "" = chưa chọn tàu đầu (lần đầu vào game). */
  ship: string;
  /** Vũ khí lắp sẵn khi ra khơi, theo tàu và vị trí. */
  equip: Record<string, Record<string, string>>;
  /** Cấp drone hộ tống (0 = chưa có). */
  drones: number;
  /** Thống kê trọn đời, nhiệm vụ ngày, thành tựu, trang phục, kỷ lục vô tận. */
  meta: MetaState;
  /** Đã mua gói bỏ quảng cáo (thưởng quảng cáo nhận thẳng, không phải xem). */
  noAds: boolean;
  /** Phần thưởng màn vừa xong, chờ nhân đôi bằng quảng cáo (một lần). */
  adBonus: { gold: number; wood: number; iron: number } | null;
  /** Bản vẽ đã học (ngoài 4 khẩu thường). */
  blueprints: string[];
  buildings: Record<BuildingId, number>;
  officers: string[];
  crew: string[];
  /** Kinh nghiệm đi cùng và cấp (1..5) của từng sĩ quan; chưa có khóa là 0 và cấp 1. */
  crewXp: Record<string, number>;
  crewLv: Record<string, number>;
  captain: { xp: number; level: number };
  /** Trang bị tàu: túi đồ, món đang lắp mỗi ô, cấp cường hóa ô. */
  gear: GearState;
  /** Nhật ký thuyền trưởng (nhiệm vụ dẫn dắt). */
  quest: QuestState;
  /** Hải trình: số sao cao nhất mỗi màn (đã thắng ≥ 1), rương chương đã mở ("1:0" = chương 1, mốc đầu). */
  campaign: { stars: Record<string, number>; chests: string[]; last: string };
  best: number;
  runs: number;
  sound: boolean;
  /** Nhạc nền (riêng với tiếng động). */
  music: boolean;
}

export const RES_KEYS: readonly (keyof Resources)[] = ["gold", "wood", "iron", "pearls", "shards", "rubies"];

function newId(): string {
  return `g${Date.now().toString(36)}${Math.floor(Math.random() * 1e6).toString(36)}`;
}

export function newProfile(): Profile {
  const buildings = {} as Record<BuildingId, number>;
  for (const b of BUILDINGS) buildings[b.id] = b.start;
  return {
    v: PROFILE_VERSION,
    id: newId(),
    res: { gold: 0, wood: 0, iron: 0, pearls: 0, shards: 0, rubies: 0 },
    ships: {},
    ship: "",
    equip: {},
    drones: 0,
    meta: newMeta(),
    noAds: false,
    adBonus: null,
    blueprints: [],
    buildings,
    officers: [],
    crew: [],
    crewXp: {},
    crewLv: {},
    captain: { xp: 0, level: 1 },
    campaign: { stars: {}, chests: [], last: "" },
    gear: newGear(),
    quest: newQuestState(),
    best: 0,
    runs: 0,
    sound: true,
    music: true,
  };
}

const num = (v: unknown, d: number): number => (typeof v === "number" && Number.isFinite(v) ? v : d);

/**
 * Đọc hồ sơ từ JSON: thiếu trường nào lấy mặc định, sai kiểu thì bỏ. Hồ sơ bản 1 (bậc tàu I–III, hợp đồng)
 * được chuyển sang: bậc II → cấp 3, bậc III → cấp 4 (cấp cao nhất hiện có), hợp đồng bỏ (thay bằng nhiệm vụ ngày).
 */
export function parseProfile(json: string | null): Profile {
  const base = newProfile();
  if (!json) return base;
  try {
    const o = JSON.parse(json) as Record<string, unknown> & Partial<Profile>;
    const p: Profile = { ...base };
    if (typeof o.id === "string" && o.id) p.id = o.id;
    const res = (o.res ?? {}) as Partial<Resources>;
    for (const k of RES_KEYS) p.res[k] = Math.max(0, num(res[k], 0));
    const ships = (o.ships ?? {}) as Record<string, unknown>;
    const v1 = num(o.v, 1) < 2;
    for (const id of PLAYER_SHIPS) {
      const s = ships[id];
      if (v1) {
        const tier = num(s, 0);
        if (tier > 0) p.ships[id] = { level: tier >= 3 ? 4 : tier === 2 ? 3 : 1, branch: "" };
      } else if (s && typeof s === "object") {
        const os = s as Partial<OwnedShip>;
        const branch = os.branch === "a" || os.branch === "b" ? os.branch : "";
        p.ships[id] = { level: Math.max(1, Math.min(branch ? SHIP_MAX_LEVEL : EVOLVE.level - 1, num(os.level, 1))), branch };
      }
    }
    p.ship = typeof o.ship === "string" && p.ships[o.ship] ? o.ship : (Object.keys(p.ships)[0] ?? "");
    if (o.equip && typeof o.equip === "object") p.equip = o.equip;
    p.meta = parseMeta((o as { meta?: unknown }).meta);
    p.noAds = (o as { noAds?: unknown }).noAds === true;
    if (typeof o.drones === "number") p.drones = Math.max(0, Math.min(DRONES.levels.length, Math.floor(o.drones)));
    if (Array.isArray(o.blueprints)) p.blueprints = o.blueprints.filter((w) => typeof w === "string" && WEAPONS[w]?.blueprint);
    const bld = (o.buildings ?? {}) as Partial<Record<BuildingId, number>>;
    for (const b of BUILDINGS) p.buildings[b.id] = Math.max(b.start, Math.min(b.levels.length, num(bld[b.id], b.start)));
    if (Array.isArray(o.officers)) p.officers = o.officers.filter((id) => OFFICERS.some((x) => x.id === id));
    if (Array.isArray(o.crew)) p.crew = o.crew.filter((id) => p.officers.includes(id)).slice(0, crewSlots(p));
    for (const id of p.officers) {
      p.crewXp[id] = Math.max(0, Math.floor(num(o.crewXp?.[id], 0)));
      p.crewLv[id] = Math.max(1, Math.min(CREW.max, Math.floor(num(o.crewLv?.[id], 1))));
    }
    if (o.captain) p.captain = { xp: num(o.captain.xp, 0), level: Math.max(1, num(o.captain.level, 1)) };
    const cp = (o.campaign ?? {}) as Partial<Profile["campaign"]>;
    p.campaign = { stars: {}, chests: [], last: typeof cp.last === "string" ? cp.last : "" };
    for (const [id, n] of Object.entries(cp.stars ?? {})) if (stageById(id)) p.campaign.stars[id] = Math.max(0, Math.min(3, num(n, 0)));
    if (Array.isArray(cp.chests)) p.campaign.chests = cp.chests.filter((c) => typeof c === "string");
    const gr = (o.gear ?? {}) as Partial<GearState>;
    p.gear = newGear();
    if (Array.isArray(gr.items)) p.gear.items = gr.items.filter(validItem).slice(0, BAG_SIZE + 6);
    for (const S of GEAR_SLOTS) {
      const u = gr.equipped?.[S.id];
      if (u && p.gear.items.some((x) => x.uid === u && x.slot === S.id)) p.gear.equipped[S.id] = u;
      p.gear.slotLv[S.id] = Math.max(0, Math.floor(num(gr.slotLv?.[S.id], 0)));
    }
    p.gear.seed = num(gr.seed, p.gear.seed) >>> 0;
    p.gear.nextId = Math.max(num(gr.nextId, 1), ...p.gear.items.map((x) => Number(x.uid) + 1 || 1));
    const qs = (o.quest ?? {}) as Partial<QuestState>;
    p.quest = newQuestState();
    p.quest.step = Math.max(0, Math.floor(num(qs.step, 0)));
    p.quest.skip = qs.skip === true;
    for (const k of COUNTERS) p.quest.counters[k] = Math.max(0, num(qs.counters?.[k], 0));
    p.best = num(o.best, 0);
    p.runs = num(o.runs, 0);
    p.sound = o.sound !== false;
    p.music = o.music !== false;
    return p;
  } catch {
    return base;
  }
}

// ---------------- tài nguyên ----------------

export function canAfford(p: Profile, c: Cost): boolean {
  return RES_KEYS.every((k) => (c[k] ?? 0) <= p.res[k]);
}

function pay(p: Profile, c: Cost): boolean {
  if (!canAfford(p, c)) return false;
  for (const k of RES_KEYS) p.res[k] -= c[k] ?? 0;
  return true;
}

export function give(p: Profile, c: Cost): void {
  for (const k of RES_KEYS) p.res[k] += c[k] ?? 0;
}

// ---------------- tàu ----------------

export function crewSlots(p: Profile): number {
  return p.buildings.tavern ?? 1;
}

/** Cấp của một sĩ quan (1..5). */
export const officerLevel = (p: Profile, id: string): number => p.crewLv[id] ?? 1;

/** Vì sao chưa thăng cấp được ("" = được). */
export function promoteBlock(p: Profile, id: string): string {
  const lv = officerLevel(p, id);
  if (!p.officers.includes(id)) return "Chưa thuê";
  if (lv >= CREW.max) return "Đã cấp cao nhất";
  const need = CREW.need[lv - 1]! - (p.crewXp[id] ?? 0);
  if (need > 0) return `Còn thiếu ${need} kinh nghiệm: đưa đi cùng thêm vài trận`;
  return canAfford(p, CREW.cost[lv - 1]!) ? "" : "Chưa đủ tài nguyên";
}

/** Sĩ quan trên tàu lên kinh nghiệm sau một trận; trả về số vừa cộng cho mỗi người (0 nếu tất cả đã đủ). */
function crewSail(p: Profile, won: boolean, time: number): number {
  const n = won ? CREW.xp.win : time >= CREW.xp.minTime ? CREW.xp.lose : 0, max = CREW.need[CREW.need.length - 1]!;
  let got = 0;
  for (const id of p.crew) {
    const old = p.crewXp[id] ?? 0;
    p.crewXp[id] = Math.min(max, old + n);
    got = Math.max(got, p.crewXp[id]! - old);
  }
  return got;
}

export function shipLevel(p: Profile, id: string): number {
  return p.ships[id]?.level ?? 0;
}

/** Giá và cấp Xưởng cần để đóng tàu tiếp theo (null = đã đủ 4 tàu). */
export function nextBuild(p: Profile): { cost: Cost; yard: number } | null {
  const owned = Object.keys(p.ships).length;
  return owned === 0 ? { cost: {}, yard: 0 } : (SHIP_BUILD[owned - 1] ?? null);
}

/** Lý do chưa đóng được tàu (null = đóng được). */
export function shipBlock(p: Profile, id: string): string | null {
  if (!SHIPS[id] || !(PLAYER_SHIPS as readonly string[]).includes(id)) return "Không có tàu này";
  if (p.ships[id]) return "Đã có tàu này";
  if (!p.ship) return "Chọn tàu đầu trước";
  const b = nextBuild(p);
  if (!b) return "Đã đủ tàu";
  if ((p.buildings.shipyard ?? 0) < b.yard) return `Cần Xưởng phi thuyền cấp ${b.yard}`;
  if (!canAfford(p, b.cost)) return "Chưa đủ tài nguyên";
  return null;
}

/** Lý do chưa lên cấp tàu được (null = được). */
export function levelBlock(p: Profile, id: string): string | null {
  const lv = shipLevel(p, id);
  if (lv <= 0) return "Chưa có tàu";
  if (lv >= SHIP_MAX_LEVEL) return "Đã cấp cao nhất";
  if (lv + 1 === EVOLVE.level && p.captain.level < EVOLVE.captain) return `Tiến hóa mở ở cấp thuyền trưởng ${EVOLVE.captain}`;
  const L = SHIP_LEVELS[lv - 1]!;
  if ((p.buildings.shipyard ?? 0) < L.yard) return `Cần Xưởng phi thuyền cấp ${L.yard}`;
  if (!canAfford(p, L.cost)) return "Chưa đủ tài nguyên";
  return null;
}

/** Chỉ số cộng thêm của một tàu ở một cấp (dòng tàu + tăng trưởng theo cấp + hướng tiến hóa). */
export function shipMods(id: string, level: number, branch = ""): { mods: Mods; armorPct: number } {
  const mods: Mods = { ...ZERO_MODS };
  const S = SHIPS[id];
  // sát thương và tốc độ bắn bẩm sinh của dòng tàu nhân riêng lúc bắn (combat.ts, power.ts): cộng chung với trang bị thì
  // tàu nạp chậm được lợi gấp đôi từ mỗi phần trăm tốc độ bắn
  for (const [k, v] of Object.entries(S?.mods ?? {}) as [keyof Mods, number][]) if (k !== "damage" && k !== "reload") mods[k] += v;
  const G = SHIP_GROWTH[id] ?? {};
  let armorPct = 0;
  for (let l = 1; l < level; l++) {
    for (const [k, v] of Object.entries(G) as [string, number][]) {
      // tốc độ và ô hàng chỉ tăng tới cấp 4 (sau đó theo hướng tiến hóa)
      if (l >= EVOLVE.level - 1 && (k === "speed" || k === "cargo")) continue;
      if (k === "armorPct") armorPct += v;
      else mods[k as keyof Mods] += v;
    }
  }
  const B = level >= EVOLVE.level ? branchOf(id, branch) : undefined;
  if (B)
    for (let l = EVOLVE.level; l <= level; l++)
      for (const [k, v] of Object.entries(l === EVOLVE.level ? B.start : B.perLevel) as [string, number][]) {
        if (k === "armorPct") armorPct += v;
        else mods[k as keyof Mods] += v;
      }
  return { mods, armorPct };
}

/** Lớp tàu ở một cấp: chỉ giữ ô vũ khí đã mở, giáp cộng theo cấp (máu, tốc độ… cộng qua mods). */
export function shipAt(id: string, level: number, branch = ""): ShipClassDef {
  const S = structuredClone(SHIPS[id] ?? SHIPS.sloop!);
  S.hardpoints = S.hardpoints.filter((h) => (h.minLevel ?? 1) <= level);
  const { armorPct } = shipMods(id, level, branch);
  S.armor = Math.round(S.armor * (1 + armorPct));
  const B = level >= EVOLVE.level ? branchOf(id, branch) : undefined;
  if (B) {
    S.name = B.name;
    S.model = B.model;
    S.skill = B.skill;
    S.role = B.role;
    S.desc = B.desc;
    S.shield = Math.round((S.shield ?? 0) * (1 + (B.shield ?? 0)));
  }
  return S;
}

// ---------------- lò rèn, vũ khí ----------------

export function knownWeapons(p: Profile): string[] {
  return [...STARTER_WEAPONS, ...p.blueprints.filter((w) => !STARTER_WEAPONS.includes(w))];
}

export function blueprintBlock(p: Profile, weaponId: string): string | null {
  const w = WEAPONS[weaponId];
  if (!w || !w.blueprint) return "Không cần bản vẽ";
  if (p.blueprints.includes(weaponId)) return "Đã học";
  if (w.rarity === "epic" && (p.buildings.forge ?? 1) < 3) return "Cần Lò rèn cấp 3";
  if (!canAfford(p, BLUEPRINT_COST[w.rarity])) return "Chưa đủ tài nguyên";
  return null;
}

/** Vũ khí lắp sẵn của một tàu ở cấp hiện tại (mặc định theo lớp tàu, đè bằng lựa chọn ở Lò rèn). */
export function equipOf(p: Profile, shipId: string): Record<string, string> {
  const cls = shipAt(shipId, Math.max(1, shipLevel(p, shipId)));
  const out: Record<string, string> = {};
  const known = knownWeapons(p);
  for (const h of cls.hardpoints) {
    const def = cls.loadout[h.id];
    if (def) out[h.id] = def;
    const w = p.equip[shipId]?.[h.id];
    const W = w ? WEAPONS[w] : undefined;
    if (w && W && known.includes(w) && W.allowed.includes(h.position)) out[h.id] = w;
  }
  return out;
}

// ---------------- công trình ----------------

export function buildingBlock(p: Profile, id: BuildingId): string | null {
  const B = BUILDINGS.find((b) => b.id === id)!;
  const lv = p.buildings[id] ?? 0;
  if (lv >= B.levels.length) return "Đã cấp cao nhất";
  if (!canAfford(p, B.levels[lv]!.cost)) return "Chưa đủ tài nguyên";
  return null;
}

// ---------------- mở tính năng ----------------

/** Tính năng đã mở theo cấp thuyền trưởng. */
export function featureOpen(p: Profile, id: FeatureId): boolean {
  return p.captain.level >= featureLevel(id);
}

// ---------------- trang bị ----------------

/** Ô trang bị đã mở theo cấp thuyền trưởng. */
export function slotOpen(p: Profile, slot: GearSlot): boolean {
  return p.captain.level >= slotDef(slot).unlock;
}

/** Cấp cường hóa tối đa của ô (theo cấp thuyền trưởng). */
export function enhanceMax(p: Profile): number {
  return ENHANCE.perCaptain * p.captain.level;
}

export function enhanceBlock(p: Profile, slot: GearSlot): string | null {
  if (!slotOpen(p, slot)) return `Mở ở cấp thuyền trưởng ${slotDef(slot).unlock}`;
  const lv = p.gear.slotLv[slot] ?? 0;
  if (lv >= enhanceMax(p)) return "Cần lên cấp thuyền trưởng";
  if (!canAfford(p, ENHANCE.cost(lv))) return "Chưa đủ tài nguyên";
  return null;
}

/** Thêm một món vào túi; túi đầy thì món tự phân rã thành vàng, thép. */
function addItem(p: Profile, it: GearItem, report?: RunReport): void {
  if (p.gear.items.length >= BAG_SIZE) {
    give(p, SALVAGE[it.rarity] ?? {});
    if (report) report.salvaged++;
    return;
  }
  p.gear.items.push(it);
  report?.gear.push(it);
}

/** Một món rơi ở ô ngẫu nhiên trong các ô đã mở. */
function dropItem(p: Profile, rarity: number): GearItem {
  const open = GEAR_SLOTS.filter((s) => slotOpen(p, s.id));
  const S = open[Math.floor(gearPick(p, open.length))]!;
  return makeItem(p.gear, S.id, rarity);
}

function gearPick(p: Profile, n: number): number {
  p.gear.seed = (Math.imul(p.gear.seed, 1664525) + 1013904223) >>> 0;
  return (p.gear.seed / 4294967296) * n;
}

// ---------------- lệnh ----------------

export type Command =
  | { t: "chooseStarter"; ship: string }
  | { t: "buildShip"; ship: string }
  | { t: "selectShip"; ship: string }
  | { t: "upgradeShip"; ship: string }
  | { t: "evolve"; ship: string; branch: "a" | "b" }
  | { t: "respec"; ship: string }
  | { t: "learnBlueprint"; weapon: string }
  | { t: "equipWeapon"; ship: string; hardpoint: string; weapon: string }
  | { t: "hire"; officer: string }
  | { t: "upgradeDrones" }
  | { t: "dailyCheck"; date: string }
  | { t: "claimDaily"; i: number }
  | { t: "claimWeekly"; i: number }
  | { t: "claimDayChest" }
  | { t: "claimWeekChest"; i: number }
  | { t: "marketBuy"; i: number }
  | { t: "marketRefresh"; by: "ad" | "rubies" }
  | { t: "extraRun"; dungeon: DungeonId }
  | { t: "finishTrial"; result: StageResult; score: number; wave: number }
  | { t: "claimArena" }
  | { t: "claimLogin" }
  | { t: "claimAch"; id: string }
  | { t: "setTitle"; title: string }
  | { t: "buySkin"; id: string }
  | { t: "setSkin"; id: string }
  | { t: "setName"; name: string }
  | { t: "adBonus" }
  | { t: "setNoAds"; on: boolean }
  | { t: "finishEndless"; result: StageResult; score: number; wave: number }
  | { t: "toggleCrew"; officer: string }
  | { t: "promote"; officer: string }
  | { t: "upgradeBuilding"; building: BuildingId }
  | { t: "setSound"; on: boolean }
  | { t: "setMusic"; on: boolean }
  | { t: "finishRun"; result: RunResult }
  | { t: "finishStage"; result: StageResult }
  | { t: "claimChest"; chapter: number; index: number }
  | { t: "equipGear"; uid: string }
  | { t: "unequipGear"; slot: GearSlot }
  | { t: "enhanceSlot"; slot: GearSlot }
  | { t: "mergeGear"; uids: string[] }
  | { t: "salvageGear"; uids: string[] }
  | { t: "claimQuest" }
  | { t: "skipTutorial"; skip: boolean };

// ---------------- hải trình ----------------

/** Màn mở khi màn trước đã thắng (màn đầu luôn mở). */
export function stageUnlocked(p: Profile, id: string): boolean {
  const i = STAGES.findIndex((s) => s.id === id);
  if (i < 0) return false;
  return i === 0 || (p.campaign.stars[STAGES[i - 1]!.id] ?? 0) > 0;
}

/** Tổng sao trong một chương. */
export function chapterStars(p: Profile, chapter: number): number {
  return STAGES.filter((s) => s.chapter === chapter).reduce((n, s) => n + (p.campaign.stars[s.id] ?? 0), 0);
}

/** Màn nên đánh tiếp: màn mở đầu tiên chưa thắng, hoặc màn cuối. */
export function currentStage(p: Profile): string {
  const s = STAGES.find((x) => stageUnlocked(p, x.id) && !(p.campaign.stars[x.id] ?? 0));
  return s?.id ?? STAGES[STAGES.length - 1]!.id;
}

export interface RunReport {
  gold: number;
  wood: number;
  iron: number;
  pearls: number;
  shards: number;
  captainXp: number;
  /** Kinh nghiệm mỗi sĩ quan trên tàu vừa nhận. */
  crewXp?: number;
  captainLevels: number;
  blueprints: string[];
  duplicateShards: number;
  best: boolean;
  /** Trang bị rơi (và số món tự phân rã vì túi đầy). */
  gear: GearItem[];
  salvaged: number;
  /** Màn chơi: thưởng màn, thưởng lần đầu, sao (cũ → mới), thua giữ lại phần nào. */
  stage?: { id: string; won: boolean; reward: Cost; first: Cost; starsBefore: number; stars: number; kept: number };
}

export interface CommandResult {
  ok: boolean;
  /** Hồ sơ sau lệnh (lệnh hỏng: chính hồ sơ cũ, không đổi gì). */
  profile: Profile;
  /** Lý do lệnh hỏng (để báo người chơi). */
  reason?: string;
  /** Báo cáo khi lệnh là finishRun. */
  report?: RunReport;
  /** Thành tựu vừa đạt sau lệnh. */
  ach?: string[];
}

export function captainNeed(level: number): number {
  let v: number = CAPTAIN.base;
  for (let i = 1; i < level; i++) v *= i < CAPTAIN.late ? CAPTAIN.growth : CAPTAIN.growthLate;
  return Math.round(v);
}

/** Áp một lệnh lên bản sao hồ sơ. Không bao giờ sửa hồ sơ truyền vào. */
export function applyCommand(prev: Profile, cmd: Command): CommandResult {
  const p = structuredClone(prev);
  const fail = (reason: string): CommandResult => ({ ok: false, profile: prev, reason });
  switch (cmd.t) {
    case "chooseStarter": {
      if (p.ship || Object.keys(p.ships).length) return fail("Đã chọn tàu đầu");
      if (!(PLAYER_SHIPS as readonly string[]).includes(cmd.ship)) return fail("Không có tàu này");
      p.ships[cmd.ship] = { level: 1, branch: "" };
      p.ship = cmd.ship;
      return { ok: true, profile: p };
    }
    case "buildShip": {
      const why = shipBlock(p, cmd.ship);
      if (why) return fail(why);
      pay(p, nextBuild(p)!.cost);
      p.ships[cmd.ship] = { level: 1, branch: "" };
      p.ship = cmd.ship;
      return { ok: true, profile: p };
    }
    case "selectShip": {
      if (!p.ships[cmd.ship]) return fail("Chưa có tàu này");
      p.ship = cmd.ship;
      return { ok: true, profile: p };
    }
    case "upgradeDrones": {
      if (!featureOpen(p, "drones")) return fail(`Drone hộ tống mở ở cấp thuyền trưởng ${featureLevel("drones")}`);
      const L = DRONES.levels[p.drones];
      if (!L) return fail("Drone đã cấp cao nhất");
      if (!pay(p, L.cost)) return fail("Chưa đủ tài nguyên");
      p.drones++;
      return { ok: true, profile: p };
    }
    case "upgradeShip": {
      const why = levelBlock(p, cmd.ship);
      if (why) return fail(why);
      const own = p.ships[cmd.ship]!;
      if (own.level + 1 === EVOLVE.level) return fail("Chọn hướng tiến hóa");
      pay(p, SHIP_LEVELS[own.level - 1]!.cost);
      own.level++;
      return { ok: true, profile: p };
    }
    case "evolve": {
      const own = p.ships[cmd.ship];
      if (!own || own.level !== EVOLVE.level - 1 || !branchOf(cmd.ship, cmd.branch)) return fail("Chưa tiến hóa được");
      const why = levelBlock(p, cmd.ship);
      if (why) return fail(why);
      pay(p, SHIP_LEVELS[own.level - 1]!.cost);
      own.level++;
      own.branch = cmd.branch;
      return { ok: true, profile: p };
    }
    case "respec": {
      const own = p.ships[cmd.ship];
      if (!own || !own.branch) return fail("Tàu chưa tiến hóa");
      if (!pay(p, EVOLVE.respec)) return fail("Chưa đủ Ngọc Sao");
      own.branch = own.branch === "a" ? "b" : "a";
      return { ok: true, profile: p };
    }
    case "learnBlueprint": {
      if (!featureOpen(p, "forge")) return fail(`Lò rèn mở ở cấp thuyền trưởng ${featureLevel("forge")}`);
      const why = blueprintBlock(p, cmd.weapon);
      if (why) return fail(why);
      pay(p, BLUEPRINT_COST[WEAPONS[cmd.weapon]!.rarity]);
      p.blueprints.push(cmd.weapon);
      return { ok: true, profile: p };
    }
    case "equipWeapon": {
      const h = shipAt(cmd.ship, Math.max(1, shipLevel(p, cmd.ship))).hardpoints.find((x) => x.id === cmd.hardpoint);
      const W = WEAPONS[cmd.weapon];
      if (!p.ships[cmd.ship] || !h || !W || !W.allowed.includes(h.position) || !knownWeapons(p).includes(cmd.weapon)) return fail("Không lắp được");
      (p.equip[cmd.ship] ??= {})[cmd.hardpoint] = cmd.weapon;
      return { ok: true, profile: p };
    }
    case "hire": {
      if (!featureOpen(p, "tavern")) return fail(`Quán rượu mở ở cấp thuyền trưởng ${featureLevel("tavern")}`);
      const o = OFFICERS.find((x) => x.id === cmd.officer);
      if (!o || p.officers.includes(cmd.officer)) return fail("Không thuê được");
      if (!pay(p, o.cost)) return fail("Chưa đủ tài nguyên");
      p.officers.push(cmd.officer);
      if (p.crew.length < crewSlots(p)) p.crew.push(cmd.officer);
      return { ok: true, profile: p };
    }
    case "toggleCrew": {
      if (!p.officers.includes(cmd.officer)) return fail("Chưa thuê");
      if (p.crew.includes(cmd.officer)) p.crew = p.crew.filter((x) => x !== cmd.officer);
      else if (p.crew.length >= crewSlots(p)) return fail("Tàu đã đủ người");
      else p.crew.push(cmd.officer);
      return { ok: true, profile: p };
    }
    case "promote": {
      const why = promoteBlock(p, cmd.officer), lv = officerLevel(p, cmd.officer);
      if (why) return fail(why);
      pay(p, CREW.cost[lv - 1]!);
      p.crewLv[cmd.officer] = lv + 1;
      return { ok: true, profile: p };
    }
    case "upgradeBuilding": {
      const why = buildingBlock(p, cmd.building);
      if (why) return fail(why);
      const B = BUILDINGS.find((b) => b.id === cmd.building)!;
      const lv = p.buildings[cmd.building] ?? 0;
      pay(p, B.levels[lv]!.cost);
      p.buildings[cmd.building] = lv + 1;
      return { ok: true, profile: p };
    }
    case "setMusic":
      p.music = cmd.on;
      return { ok: true, profile: p };
    case "setSound":
      p.sound = cmd.on;
      return { ok: true, profile: p };
    case "claimChest": {
      const C = CHAPTERS.find((c) => c.id === cmd.chapter);
      const tier = C?.chests[cmd.index];
      const key = `${cmd.chapter}:${cmd.index}`;
      if (!C || !tier) return fail("Không có rương này");
      if (p.campaign.chests.includes(key)) return fail("Đã mở rương này");
      if (chapterStars(p, cmd.chapter) < tier.stars) return fail(`Cần ${tier.stars} sao`);
      p.campaign.chests.push(key);
      give(p, tier.reward);
      if (tier.gear !== undefined) addItem(p, dropItem(p, tier.gear));
      return { ok: true, profile: p };
    }
    case "finishStage": {
      const R = cmd.result;
      const def = stageById(R.stage);
      if (!def) return fail("Không có màn này");
      if (!stageUnlocked(p, R.stage)) return fail("Màn chưa mở");
      const before = p.campaign.stars[R.stage] ?? 0;
      // thua: giữ một nửa số đã cất về bến (đồ bỏ túi, bản vẽ giữ hết)
      const keep = R.won ? 1 : LOSE_KEEP;
      // thắng màn: thêm kinh nghiệm thuyền trưởng theo thứ tự màn (lần đầu gấp đôi)
      const X = CAPTAIN.stageXp;
      const nth = STAGES.findIndex((s) => s.id === def.id) + 1;
      const xp = R.won ? (X.base + X.perStage * nth) * (before === 0 ? X.firstMult : 1) : 0;
      const loot: RunResult = { ...R, runXp: R.runXp + xp, gold: Math.floor(R.gold * keep), wood: Math.floor(R.wood * keep), iron: Math.floor(R.iron * keep) };
      const r = collect(p, loot);
      const reward: Cost = {}, first: Cost = {};
      if (R.won) {
        const k = before >= 3 ? REPLAY_3STAR : 1;
        for (const [key, v] of Object.entries(def.reward) as [keyof Cost, number][]) reward[key] = Math.round(v * k);
        give(p, reward);
        if (before === 0) {
          Object.assign(first, def.first);
          give(p, first);
        }
        p.campaign.stars[R.stage] = Math.max(before, Math.max(1, Math.min(3, R.stars)));
        // trang bị rơi: mỗi lần thắng 1 món, thêm 1 món nếu 3 sao; lần đầu có món ≥ Lục (boss ≥ Lam)
        const n = GEAR_DROPS.perWin + (R.stars >= 3 ? GEAR_DROPS.bonusPerStar3 : 0), T = dropTable(def.chapter);
        for (let k = 0; k < n; k++) {
          const min = k === 0 && before === 0 ? (def.kind === "boss" ? T.boss : T.first) : 0;
          addItem(p, dropItem(p, rollRarity(p.gear, T.odds, min)), r);
        }
      }
      r.crewXp = crewSail(p, R.won, R.time);
      p.campaign.last = R.stage;
      for (const k of COUNTERS) p.quest.counters[k] += Math.max(0, Math.floor(R.counts?.[k] ?? 0));
      r.stage = { id: R.stage, won: R.won, reward, first, starsBefore: before, stars: p.campaign.stars[R.stage] ?? 0, kept: keep };
      p.adBonus = r.gold + r.wood + r.iron > 0 ? { gold: r.gold, wood: r.wood, iron: r.iron } : null;
      const ach = addStats(p.meta, cmd.result.meta ?? {});
      return { ok: true, profile: p, report: r, ach };
    }
    case "finishRun": {
      const report = collect(p, cmd.result);
      report.crewXp = crewSail(p, true, 0);
      return { ok: true, profile: p, report, ach: addStats(p.meta, cmd.result.meta ?? {}) };
    }
    case "finishEndless": {
      if (p.captain.level < ENDLESS.unlock) return fail(`Vô tận mở ở cấp thuyền trưởng ${ENDLESS.unlock}`);
      const R = cmd.result, score = Math.max(0, Math.floor(cmd.score)), wave = Math.max(0, Math.floor(cmd.wave));
      const report = collect(p, { gold: R.gold + Math.floor(score / ENDLESS.goldPer), wood: R.wood, iron: R.iron, pearls: R.pearls, shards: R.shards, runXp: R.runXp, blueprints: [] });
      const E = p.meta.endless;
      report.crewXp = crewSail(p, wave >= 5, R.time);
      E.runs++;
      E.best = Math.max(E.best, score);
      E.wave = Math.max(E.wave, wave);
      return { ok: true, profile: p, report, ach: addStats(p.meta, { ...(R.meta ?? {}), endless: score, wave }) };
    }
    case "dailyCheck":
      dailyCheck(p.meta, cmd.date, p.id, progressTier(p));
      return { ok: true, profile: p };
    case "claimDaily": {
      const q = p.meta.daily.quests[cmd.i], D = q && DAILY_POOL.find((d) => d.id === q.id);
      if (!q || !D || q.claimed || q.prog < D.n) return fail("Chưa xong nhiệm vụ này");
      q.claimed = true;
      give(p, D.reward);
      p.meta.day.points += POINTS.perDaily;
      p.meta.weekly.points += POINTS.perDaily;
      return { ok: true, profile: p, ach: addStats(p.meta, { dailies: 1 }) };
    }
    case "claimWeekly": {
      const q = p.meta.weekly.quests[cmd.i], D = q && WEEKLY_POOL.find((d) => d.id === q.id);
      if (!q || !D || q.claimed || q.prog < D.n) return fail("Chưa xong nhiệm vụ này");
      q.claimed = true;
      give(p, D.reward);
      p.meta.weekly.points += POINTS.perWeekly;
      return { ok: true, profile: p };
    }
    case "claimDayChest":
      if (!dayChestReady(p.meta)) return fail("Chưa đủ điểm trong ngày");
      p.meta.day.chest = true;
      give(p, POINTS.day.reward);
      return { ok: true, profile: p };
    case "claimWeekChest": {
      if (!weekChestReady(p.meta, cmd.i)) return fail("Chưa đủ điểm tuần");
      const C = POINTS.week[cmd.i]!, r = emptyReport();
      p.meta.weekly.chests.push(cmd.i);
      give(p, C.reward);
      addItem(p, dropItem(p, C.gear), r);
      return { ok: true, profile: p, report: r };
    }
    case "marketBuy": {
      if (!featureOpen(p, "market")) return fail(`Chợ trạm mở ở cấp thuyền trưởng ${featureLevel("market")}`);
      const o = p.meta.market.stock[cmd.i];
      if (!o || o.sold) return fail("Món này đã bán");
      const r = emptyReport();
      if (o.id === "gift") give(p, marketGift(p.meta, o.k));
      else {
        const D = OFFER_POOL.find((x) => x.id === o.id)!, { gear, ...res } = D.give(o.k);
        if (!pay(p, D.price(o.k))) return fail("Chưa đủ tài nguyên");
        give(p, res);
        if (gear !== undefined) addItem(p, dropItem(p, gear), r);
      }
      o.sold = true;
      p.quest.counters.market++;
      return { ok: true, profile: p, report: r };
    }
    case "marketRefresh": {
      if (!featureOpen(p, "market")) return fail(`Chợ trạm mở ở cấp thuyền trưởng ${featureLevel("market")}`);
      const M = p.meta.market;
      if (cmd.by === "ad") {
        if (M.ads >= MARKET.adRefresh) return fail("Hôm nay đã làm mới bằng quảng cáo");
        M.ads++;
      } else if (!pay(p, { rubies: MARKET.refreshRubies })) return fail("Chưa đủ Hồng Ngọc");
      M.rolls++;
      rollMarket(p.meta, p.meta.daily.date, p.id, progressTier(p));
      return { ok: true, profile: p };
    }
    case "extraRun": {
      const X = p.meta.trials.extra;
      if ((X[cmd.dungeon] ?? 0) >= 1) return fail("Hôm nay đã thêm lượt");
      X[cmd.dungeon] = 1;
      return { ok: true, profile: p };
    }
    case "claimArena": {
      const T = p.meta.trials;
      if (T.arenaClaimed || T.rank > ARENA.crews) return fail(T.arenaClaimed ? "Hôm nay đã nhận" : "Chưa có hạng");
      T.arenaClaimed = true;
      give(p, ARENA.daily(T.rank));
      return { ok: true, profile: p };
    }
    case "finishTrial":
      return finishTrial(p, cmd.result, cmd.score, cmd.wave, fail);
    case "claimLogin": {
      if (!loginReady(p.meta)) return fail("Hôm nay đã nhận quà");
      give(p, loginReward(p.meta));
      p.meta.daily.login = p.meta.daily.date;
      return { ok: true, profile: p };
    }
    case "claimAch": {
      const A = ACHIEVEMENTS.find((a) => a.id === cmd.id);
      if (!A || !p.meta.ach.done.includes(A.id) || p.meta.ach.claimed.includes(A.id)) return fail("Chưa nhận được thành tựu này");
      p.meta.ach.claimed.push(A.id);
      give(p, A.reward);
      if (A.title && !p.meta.ach.title) p.meta.ach.title = A.title;
      return { ok: true, profile: p };
    }
    case "setTitle":
      if (cmd.title && !titlesOf(p.meta).includes(cmd.title)) return fail("Chưa có danh hiệu này");
      p.meta.ach.title = cmd.title;
      return { ok: true, profile: p };
    case "buySkin": {
      const S = SKINS.find((s) => s.id === cmd.id);
      if (!S || !S.price) return fail("Không mua được trang phục này");
      if (skinOwned(p.meta, S.id)) return fail("Đã có");
      if (!pay(p, S.price)) return fail("Chưa đủ tài nguyên");
      p.meta.skins.owned.push(S.id);
      return { ok: true, profile: p };
    }
    case "setSkin":
      if (!skinOwned(p.meta, cmd.id)) return fail("Chưa có trang phục này");
      p.meta.skins.on = cmd.id;
      return { ok: true, profile: p };
    case "adBonus": {
      const B = p.adBonus;
      if (!B) return fail("Không còn phần thưởng để nhân đôi");
      if (p.meta.daily.ads >= ADS.dailyLimit) return fail(`Hôm nay đã nhân đôi ${ADS.dailyLimit} lần`);
      give(p, B);
      p.adBonus = null;
      p.meta.daily.ads++;
      return { ok: true, profile: p };
    }
    case "setNoAds":
      // gọi khi cửa hàng xác nhận mua (hoặc khôi phục giao dịch) gói bỏ quảng cáo
      p.noAds = cmd.on;
      return { ok: true, profile: p };
    case "setName":
      p.meta.name = cmd.name.replace(/[<>&"]/g, "").trim().slice(0, 16);
      return { ok: true, profile: p };
    case "equipGear": {
      const it = p.gear.items.find((x) => x.uid === cmd.uid);
      if (!it) return fail("Không có món này");
      if (!slotOpen(p, it.slot)) return fail(`Ô mở ở cấp thuyền trưởng ${slotDef(it.slot).unlock}`);
      p.gear.equipped[it.slot] = it.uid;
      return { ok: true, profile: p };
    }
    case "unequipGear": {
      if (!p.gear.equipped[cmd.slot]) return fail("Ô trống");
      delete p.gear.equipped[cmd.slot];
      return { ok: true, profile: p };
    }
    case "enhanceSlot": {
      const why = enhanceBlock(p, cmd.slot);
      if (why) return fail(why);
      pay(p, ENHANCE.cost(p.gear.slotLv[cmd.slot] ?? 0));
      p.gear.slotLv[cmd.slot] = (p.gear.slotLv[cmd.slot] ?? 0) + 1;
      return { ok: true, profile: p };
    }
    case "mergeGear": {
      if (p.captain.level < MERGE_LEVEL) return fail(`Ghép đồ mở ở cấp thuyền trưởng ${MERGE_LEVEL}`);
      const r = mergeItems(p.gear, cmd.uids);
      if (typeof r === "string") return fail(r);
      p.quest.counters.merge++;
      return { ok: true, profile: p };
    }
    case "claimQuest": {
      const q = currentQuest(p);
      if (!q) return fail("Không có nhiệm vụ");
      if (!questDone(p, q)) return fail("Chưa xong nhiệm vụ");
      give(p, q.reward);
      if (q.gear !== undefined) addItem(p, dropItem(p, q.gear));
      p.quest.step++;
      return { ok: true, profile: p };
    }
    case "skipTutorial":
      p.quest.skip = cmd.skip;
      return { ok: true, profile: p };
    case "salvageGear": {
      const eq = new Set(Object.values(p.gear.equipped));
      const list = p.gear.items.filter((x) => cmd.uids.includes(x.uid) && !eq.has(x.uid));
      if (!list.length) return fail("Không có món nào để phân rã");
      for (const it of list) give(p, SALVAGE[it.rarity] ?? {});
      const gone = new Set(list.map((x) => x.uid));
      p.gear.items = p.gear.items.filter((x) => !gone.has(x.uid));
      return { ok: true, profile: p };
    }
  }
}

const emptyReport = (): RunReport => ({ gold: 0, wood: 0, iron: 0, pearls: 0, shards: 0, captainXp: 0, captainLevels: 0, blueprints: [], duplicateShards: 0, best: false, gear: [], salvaged: 0 });

/** Bậc tiến độ 1..4 (chương của màn đang tới): giá và hàng chợ, lực chiến phó bản theo bậc này. */
export function progressTier(p: Profile): number {
  return Math.max(1, Math.min(CHAPTERS.length, stageById(currentStage(p))?.chapter ?? 1));
}

/** Lực chiến của phó bản: theo màn xa nhất đang đánh, không dưới lực chiến màn đầu chương 2. */
export function dungeonPower(p: Profile): number {
  return Math.max(250, stageById(currentStage(p))?.power ?? 250);
}

export function dungeonRunsLeft(p: Profile, id: string): number {
  const T = p.meta.trials;
  return DUNGEON_RUNS + (T.extra[id] ?? 0) - (T.runs[id] ?? 0);
}

/** Hết một trận thử thách: phó bản, tháp, săn boss, đấu trường. */
function finishTrial(p: Profile, R: StageResult, score: number, wave: number, fail: (why: string) => CommandResult): CommandResult {
  const def = stageById(R.stage), T = p.meta.trials;
  if (!def) return fail("Không có trận này");
  const kind = R.stage.slice(0, 2);
  const stats: Partial<Record<StatKey, number>> = { ...(R.meta ?? {}), trials: 1 };
  const loot = (keep: number): RunResult => ({ ...R, blueprints: R.blueprints, gold: Math.floor(R.gold * keep), wood: Math.floor(R.wood * keep), iron: Math.floor(R.iron * keep) });
  let r: RunReport, reward: Cost = {};
  if (kind === "dg") {
    if (!featureOpen(p, "dungeon")) return fail(`Phó bản mở ở cấp thuyền trưởng ${featureLevel("dungeon")}`);
    const id = R.stage.slice(3).split(":")[0] as DungeonId;
    if (dungeonRunsLeft(p, id) <= 0) return fail("Hết lượt hôm nay");
    T.runs[id] = (T.runs[id] ?? 0) + 1;
    p.quest.counters.dungeon++;
    r = collect(p, loot(1));
    if (id === "gold") reward = DUNGEON_REWARD.gold(def.power, Math.max(0, score));
    else {
      reward = DUNGEON_REWARD.forge(def.power, Math.max(0, Math.min(5, R.won ? 5 : wave)));
      if (R.won) addItem(p, dropItem(p, rollRarity(p.gear, dropTable(progressTier(p) + 1).odds, 1)), r);
    }
  } else if (kind === "tw") {
    if (!featureOpen(p, "tower")) return fail(`Tháp mở ở cấp thuyền trưởng ${featureLevel("tower")}`);
    const f = def.n;
    if (f > T.tower + 1) return fail("Qua tầng trước đã");
    r = collect(p, loot(R.won ? 0.5 : 0));
    if (R.won && f === T.tower + 1) {
      T.tower = f;
      reward = towerReward(f);
      const g = towerGear(f);
      if (g !== null) addItem(p, dropItem(p, g), r);
      stats.tower = f;
    }
  } else if (kind === "bh") {
    if (!featureOpen(p, "bosshunt")) return fail(`Săn boss mở ở cấp thuyền trưởng ${featureLevel("bosshunt")}`);
    const H = HUNTS.find((h) => R.stage.startsWith(`bh-${h.boss}-`))!, tier = HUNT_TIERS[Number(R.stage.slice(-1))]!;
    if (!(p.campaign.stars[H.after] ?? 0)) return fail(`Thắng màn ${H.after} trước`);
    r = collect(p, loot(R.won ? 1 : LOSE_KEEP));
    if (R.won) {
      stats.hunts = 1;
      if (T.hunts < HUNT_REWARDS) {
        T.hunts++;
        reward = { gold: tier.gold, pearls: tier.pearls };
        const open = GEAR_SLOTS.filter((s) => slotOpen(p, s.id));
        addItem(p, makeItem(p.gear, open[Math.floor(gearPick(p, open.length))]!.id, rollRarity(p.gear, tier.odds, 1), H.set), r);
      }
    }
  } else {
    if (!featureOpen(p, "arena")) return fail(`Đấu trường mở ở cấp thuyền trưởng ${featureLevel("arena")}`);
    if (T.fights >= ARENA.fights) return fail("Hết lượt đấu hôm nay");
    T.fights++;
    const rank = Number(R.stage.slice(3));
    r = collect(p, loot(0));
    if (R.won) {
      stats.duels = 1;
      reward = { ...ARENA.win };
      if (rank < T.rank) T.rank = rank;
      stats.rank = ARENA.crews + 1 - T.rank;
    }
  }
  give(p, reward);
  r.crewXp = crewSail(p, R.won, R.time);
  r.stage = { id: R.stage, won: R.won, reward, first: {}, starsBefore: 0, stars: R.won ? 1 : 0, kept: 1 };
  p.adBonus = null;
  return { ok: true, profile: p, report: r, ach: addStats(p.meta, stats) };
}

/** Cộng tài nguyên, bản vẽ, kinh nghiệm thuyền trưởng của một chuyến/màn vào hồ sơ (đã sao chép). */
function collect(p: Profile, R: RunResult): RunReport {
  const r: RunReport = {
    gold: R.gold, wood: R.wood, iron: R.iron, pearls: R.pearls, shards: R.shards,
    captainXp: 0, captainLevels: 0, blueprints: [], duplicateShards: 0, best: false, gear: [], salvaged: 0,
  };
  give(p, { gold: r.gold, wood: r.wood, iron: r.iron, pearls: r.pearls, shards: r.shards });
  for (const w of R.blueprints) {
    if (!WEAPONS[w]?.blueprint) continue;
    if (p.blueprints.includes(w)) {
      r.duplicateShards += 3;
      give(p, { shards: 3 });
    } else {
      p.blueprints.push(w);
      r.blueprints.push(w);
    }
  }
  r.captainXp = Math.round(R.runXp + R.gold / CAPTAIN.goldPerXp);
  p.captain.xp += r.captainXp;
  while (p.captain.xp >= captainNeed(p.captain.level)) {
    p.captain.xp -= captainNeed(p.captain.level);
    p.captain.level++;
    r.captainLevels++;
    give(p, CAPTAIN.reward);
  }
  if (R.gold > p.best) {
    p.best = R.gold;
    r.best = true;
  }
  p.runs++;
  return r;
}

// ---------------- ra khơi ----------------

/** Kỹ năng ở ô thứ ba của một dòng tàu (tàu đã tiến hóa dùng kỹ năng của hướng). */
export function signatureSkill(shipId: string, level = 1, branch = ""): SkillId {
  if (level >= EVOLVE.level) return branchOf(shipId, branch)?.skill ?? SHIPS[shipId]?.skill ?? "focusVolley";
  return SHIPS[shipId]?.skill ?? "focusVolley";
}

/** Cấu hình chuyến mặc định (không hồ sơ): xuồng cấp 1, vũ khí thường, không sĩ quan, không Kraken. */
export function defaultLoadout(shipId = "sloop"): Loadout {
  const { mods } = shipMods(shipId, 1);
  const ship = shipAt(shipId, 1);
  return {
    shipId,
    ship,
    level: 1,
    branch: "",
    elements: {},
    weapons: { ...ship.loadout },
    weaponLevel: 1,
    mods,
    pool: [...STARTER_WEAPONS],
    unloadMult: 1,
    safeSlot: false,
    mapPieces: BALANCE.events.mapPieces,
    krakenEnabled: false,
    captainLevel: 1,
    skin: "base",
    drones: 0,
    signature: signatureSkill(shipId),
    unlearned: Object.values(WEAPONS).filter((w) => w.blueprint).map((w) => w.id),
  };
}

export function loadoutFromProfile(p: Profile): Loadout {
  const id = p.ships[p.ship] ? p.ship : "sloop";
  const level = Math.max(1, shipLevel(p, id));
  const branch = p.ships[id]?.branch ?? "";
  const ship = shipAt(id, level, branch);
  const { mods } = shipMods(id, level, branch);
  const plus = (m: Partial<Mods>): void => { for (const [k, v] of Object.entries(m) as [keyof Mods, number][]) mods[k] += v; };
  const aboard = p.crew.filter((x) => officer(x));
  for (const x of aboard) plus(officerMods(officer(x)!, officerLevel(p, x)));
  for (const P of CREW_PAIRS) if (aboard.includes(P.a) && aboard.includes(P.b)) plus(P.mods);
  const G = gearMods(p.gear, (s) => slotOpen(p, s));
  for (const [k, v] of Object.entries(G.mods) as [keyof Mods, number][]) mods[k] += v;
  const harbor = p.buildings.harbor ?? 0;
  return {
    shipId: id,
    ship,
    level,
    branch,
    elements: G.elements,
    weapons: equipOf(p, id),
    weaponLevel: (p.buildings.forge ?? 1) >= 2 ? 2 : 1,
    mods,
    pool: knownWeapons(p),
    unloadMult: harbor >= 2 ? 1.6 : harbor >= 1 ? 1.3 : 1,
    safeSlot: harbor >= 2,
    mapPieces: (p.buildings.lighthouse ?? 0) >= 2 ? 1 : BALANCE.events.mapPieces,
    krakenEnabled: p.captain.level >= CAPTAIN.krakenLevel,
    captainLevel: p.captain.level,
    signature: signatureSkill(id, level, branch),
    drones: p.drones,
    crew: aboard.map((x) => ({ id: x, lv: officerLevel(p, x) })),
    skin: p.meta.skins.on,
    unlearned: Object.values(WEAPONS).filter((w) => w.blueprint && !p.blueprints.includes(w.id)).map((w) => w.id),
  };
}
