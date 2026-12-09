import { BALANCE } from "../data/balance";
import {
  BLUEPRINT_COST,
  BUILDINGS,
  CAPTAIN,
  CONTRACT_SLOTS,
  CONTRACTS,
  OFFICERS,
  SHIP_COST,
  SHIP_YARD_LEVEL,
  TIERS,
  type BuildingId,
  type Cost,
} from "../data/progression";
import { PLAYER_SHIPS, SHIPS } from "../data/ships";
import { ZERO_MODS, type Mods } from "../data/upgrades";
import { STARTER_WEAPONS, WEAPONS } from "../data/weapons";
import type { Contract, GameState, Loadout } from "./state";

// Hồ sơ người chơi giữa các chuyến (Hang ổ): tài nguyên, tàu, bản vẽ, sĩ quan, công trình, hợp đồng.
// Thuần dữ liệu và hàm, không đụng tới bộ nhớ trình duyệt (src/platform/storage.ts lo việc lưu).

export const PROFILE_VERSION = 1;

export interface Resources {
  gold: number;
  wood: number;
  iron: number;
  pearls: number;
  shards: number;
}

export interface Profile {
  v: number;
  res: Resources;
  /** Bậc tàu đã có (0 = chưa đóng). */
  ships: Record<string, number>;
  ship: string;
  /** Vũ khí lắp sẵn khi ra khơi, theo tàu và vị trí. */
  equip: Record<string, Record<string, string>>;
  /** Bản vẽ đã học (ngoài 4 khẩu thường). */
  blueprints: string[];
  buildings: Record<BuildingId, number>;
  officers: string[];
  crew: string[];
  captain: { xp: number; level: number };
  contracts: Contract[];
  contractSeed: number;
  best: number;
  runs: number;
  sound: boolean;
}

export function newProfile(): Profile {
  const buildings = {} as Record<BuildingId, number>;
  for (const b of BUILDINGS) buildings[b.id] = b.start;
  const p: Profile = {
    v: PROFILE_VERSION,
    res: { gold: 0, wood: 0, iron: 0, pearls: 0, shards: 0 },
    ships: { sloop: 1, brig: 0, frigate: 0 },
    ship: "sloop",
    equip: {},
    blueprints: [],
    buildings,
    officers: [],
    crew: [],
    captain: { xp: 0, level: 1 },
    contracts: [],
    contractSeed: 12345,
    best: 0,
    runs: 0,
    sound: true,
  };
  fillContracts(p);
  return p;
}

/** Đọc hồ sơ từ JSON (thiếu trường nào thì lấy mặc định, sai kiểu thì bỏ). */
export function parseProfile(json: string | null): Profile {
  const base = newProfile();
  if (!json) return base;
  try {
    const o = JSON.parse(json) as Partial<Profile>;
    const num = (v: unknown, d: number): number => (typeof v === "number" && Number.isFinite(v) ? v : d);
    const p: Profile = { ...base };
    if (o.res) for (const k of Object.keys(base.res) as (keyof Resources)[]) p.res[k] = Math.max(0, num(o.res[k], 0));
    if (o.ships) for (const id of PLAYER_SHIPS) p.ships[id] = Math.max(0, Math.min(3, num(o.ships[id], base.ships[id] ?? 0)));
    p.ships.sloop = Math.max(1, p.ships.sloop ?? 1);
    p.ship = typeof o.ship === "string" && (p.ships[o.ship] ?? 0) > 0 ? o.ship : "sloop";
    if (o.equip && typeof o.equip === "object") p.equip = o.equip;
    if (Array.isArray(o.blueprints)) p.blueprints = o.blueprints.filter((w) => typeof w === "string" && WEAPONS[w]?.blueprint);
    if (o.buildings) for (const b of BUILDINGS) p.buildings[b.id] = Math.max(b.start, Math.min(b.levels.length, num(o.buildings[b.id], b.start)));
    if (Array.isArray(o.officers)) p.officers = o.officers.filter((id) => OFFICERS.some((x) => x.id === id));
    if (Array.isArray(o.crew)) p.crew = o.crew.filter((id) => p.officers.includes(id)).slice(0, crewSlots(p));
    if (o.captain) p.captain = { xp: num(o.captain.xp, 0), level: Math.max(1, num(o.captain.level, 1)) };
    if (Array.isArray(o.contracts)) p.contracts = o.contracts.filter((c) => CONTRACTS.some((d) => d.kind === c.kind)).map((c) => ({ ...c, progress: 0, done: false }));
    p.contractSeed = num(o.contractSeed, base.contractSeed);
    p.best = num(o.best, 0);
    p.runs = num(o.runs, 0);
    p.sound = o.sound !== false;
    fillContracts(p);
    return p;
  } catch {
    return base;
  }
}

// ---------------- tài nguyên ----------------

export function canAfford(p: Profile, c: Cost): boolean {
  return (c.gold ?? 0) <= p.res.gold && (c.wood ?? 0) <= p.res.wood && (c.iron ?? 0) <= p.res.iron && (c.pearls ?? 0) <= p.res.pearls && (c.shards ?? 0) <= p.res.shards;
}

function pay(p: Profile, c: Cost): boolean {
  if (!canAfford(p, c)) return false;
  p.res.gold -= c.gold ?? 0;
  p.res.wood -= c.wood ?? 0;
  p.res.iron -= c.iron ?? 0;
  p.res.pearls -= c.pearls ?? 0;
  p.res.shards -= c.shards ?? 0;
  return true;
}

export function give(p: Profile, c: Cost): void {
  p.res.gold += c.gold ?? 0;
  p.res.wood += c.wood ?? 0;
  p.res.iron += c.iron ?? 0;
  p.res.pearls += c.pearls ?? 0;
  p.res.shards += c.shards ?? 0;
}

// ---------------- xưởng tàu ----------------

export function crewSlots(p: Profile): number {
  return p.buildings.tavern ?? 1;
}

/** Lý do chưa làm được (null = làm được). */
export function shipBlock(p: Profile, id: string): string | null {
  if ((p.ships[id] ?? 0) > 0) return null;
  if ((p.buildings.shipyard ?? 0) < (SHIP_YARD_LEVEL[id] ?? 9)) return `Cần Xưởng đóng tàu cấp ${SHIP_YARD_LEVEL[id]}`;
  if (!canAfford(p, SHIP_COST[id] ?? {})) return "Chưa đủ tài nguyên";
  return null;
}

export function buyShip(p: Profile, id: string): boolean {
  if ((p.ships[id] ?? 0) > 0 || shipBlock(p, id) || !pay(p, SHIP_COST[id] ?? {})) return false;
  p.ships[id] = 1;
  p.ship = id;
  return true;
}

export function selectShip(p: Profile, id: string): boolean {
  if ((p.ships[id] ?? 0) <= 0) return false;
  p.ship = id;
  return true;
}

export function tierBlock(p: Profile, id: string): string | null {
  const tier = p.ships[id] ?? 0;
  if (tier <= 0) return "Chưa có tàu";
  if (tier >= 3) return "Đã bậc cao nhất";
  const T = TIERS[tier - 1]!;
  if ((p.buildings.shipyard ?? 0) < T.yard) return `Cần Xưởng đóng tàu cấp ${T.yard}`;
  if (!canAfford(p, T.cost)) return "Chưa đủ tài nguyên";
  return null;
}

export function upgradeTier(p: Profile, id: string): boolean {
  if (tierBlock(p, id)) return false;
  const tier = p.ships[id] ?? 0;
  if (!pay(p, TIERS[tier - 1]!.cost)) return false;
  p.ships[id] = tier + 1;
  return true;
}

// ---------------- lò rèn, trang bị ----------------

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

export function learnBlueprint(p: Profile, weaponId: string): boolean {
  if (blueprintBlock(p, weaponId)) return false;
  if (!pay(p, BLUEPRINT_COST[WEAPONS[weaponId]!.rarity])) return false;
  p.blueprints.push(weaponId);
  return true;
}

/** Vũ khí lắp sẵn của một tàu (mặc định theo lớp tàu, đè bằng lựa chọn ở Lò rèn). */
export function equipOf(p: Profile, shipId: string): Record<string, string> {
  const cls = SHIPS[shipId]!;
  const out: Record<string, string> = { ...cls.loadout };
  const known = knownWeapons(p);
  for (const [hp, w] of Object.entries(p.equip[shipId] ?? {})) {
    const h = cls.hardpoints.find((x) => x.id === hp);
    const W = WEAPONS[w];
    if (h && W && known.includes(w) && W.allowed.includes(h.position)) out[hp] = w;
  }
  return out;
}

/** Đổi vũ khí lắp sẵn (miễn phí, GDD: "Vũ khí tháo ra lắp sang tàu khác được, miễn phí"). */
export function equip(p: Profile, shipId: string, hardpointId: string, weaponId: string): boolean {
  const h = SHIPS[shipId]?.hardpoints.find((x) => x.id === hardpointId);
  const W = WEAPONS[weaponId];
  if (!h || !W || !W.allowed.includes(h.position) || !knownWeapons(p).includes(weaponId)) return false;
  (p.equip[shipId] ??= {})[hardpointId] = weaponId;
  return true;
}

// ---------------- quán rượu ----------------

export function hire(p: Profile, id: string): boolean {
  const o = OFFICERS.find((x) => x.id === id);
  if (!o || p.officers.includes(id) || !pay(p, o.cost)) return false;
  p.officers.push(id);
  if (p.crew.length < crewSlots(p)) p.crew.push(id);
  return true;
}

/** Cho sĩ quan lên tàu / ở lại quán. Trả về false nếu tàu đã đủ người. */
export function toggleCrew(p: Profile, id: string): boolean {
  if (!p.officers.includes(id)) return false;
  if (p.crew.includes(id)) {
    p.crew = p.crew.filter((x) => x !== id);
    return true;
  }
  if (p.crew.length >= crewSlots(p)) return false;
  p.crew.push(id);
  return true;
}

// ---------------- công trình ----------------

export function buildingBlock(p: Profile, id: BuildingId): string | null {
  const B = BUILDINGS.find((b) => b.id === id)!;
  const lv = p.buildings[id] ?? 0;
  if (lv >= B.levels.length) return "Đã cấp cao nhất";
  if (!canAfford(p, B.levels[lv]!.cost)) return "Chưa đủ tài nguyên";
  return null;
}

export function upgradeBuilding(p: Profile, id: BuildingId): boolean {
  if (buildingBlock(p, id)) return false;
  const B = BUILDINGS.find((b) => b.id === id)!;
  const lv = p.buildings[id] ?? 0;
  if (!pay(p, B.levels[lv]!.cost)) return false;
  p.buildings[id] = lv + 1;
  if (id === "lighthouse") fillContracts(p);
  return true;
}

// ---------------- hợp đồng ----------------

function nextRand(p: Profile): number {
  p.contractSeed = (Math.imul(p.contractSeed, 1664525) + 1013904223) >>> 0;
  return p.contractSeed / 4294967296;
}

export function contractSlots(p: Profile): number {
  return CONTRACT_SLOTS + ((p.buildings.lighthouse ?? 0) >= 1 ? 1 : 0);
}

/** Bổ sung hợp đồng mới cho đủ số ô (không trùng loại với hợp đồng đang có). */
export function fillContracts(p: Profile): void {
  let guard = 0;
  while (p.contracts.length < contractSlots(p) && guard++ < 50) {
    const pool = CONTRACTS.filter((d) => (d.minCaptain ?? 0) <= p.captain.level && !p.contracts.some((c) => c.kind === d.kind));
    if (!pool.length) break;
    const d = pool[Math.floor(nextRand(p) * pool.length)]!;
    const t = d.tiers[Math.min(d.tiers.length - 1, Math.floor(nextRand(p) * d.tiers.length))]!;
    p.contracts.push({ kind: d.kind, n: t.n, title: d.title.replace("{n}", String(t.n)), reward: t.reward, progress: 0, done: false });
  }
}

// ---------------- ra khơi ----------------

/** Cấu hình chuyến mặc định (không hồ sơ): xuồng bậc I, 4 vũ khí thường, không sĩ quan, không Kraken. */
export function defaultLoadout(): Loadout {
  return {
    shipId: "sloop",
    ship: structuredClone(SHIPS.sloop!),
    tier: 1,
    weapons: { ...SHIPS.sloop!.loadout },
    weaponLevel: 1,
    mods: { ...ZERO_MODS },
    pool: [...STARTER_WEAPONS],
    unloadMult: 1,
    safeSlot: false,
    mapPieces: BALANCE.events.mapPieces,
    krakenEnabled: false,
    contracts: [],
    captainLevel: 1,
    unlearned: Object.values(WEAPONS).filter((w) => w.blueprint).map((w) => w.id),
  };
}

export function loadoutFromProfile(p: Profile): Loadout {
  const id = (p.ships[p.ship] ?? 0) > 0 ? p.ship : "sloop";
  const tier = Math.max(1, p.ships[id] ?? 1);
  const ship = structuredClone(SHIPS[id]!);
  const mods: Mods = { ...ZERO_MODS };
  const add = (m: Partial<Mods>): void => {
    for (const [k, v] of Object.entries(m) as [keyof Mods, number][]) mods[k] += v;
  };
  for (let t = 1; t < tier; t++) {
    const T = TIERS[t - 1]!;
    add(T.stats);
    ship.armor = Math.round(ship.armor * (1 + T.armorPct));
  }
  for (const id2 of p.crew) {
    const o = OFFICERS.find((x) => x.id === id2);
    if (o) add(o.stats);
  }
  const harbor = p.buildings.harbor ?? 0;
  return {
    shipId: id,
    ship,
    tier,
    weapons: equipOf(p, id),
    weaponLevel: (p.buildings.forge ?? 1) >= 2 ? 2 : 1,
    mods,
    pool: knownWeapons(p),
    unloadMult: harbor >= 2 ? 1.6 : harbor >= 1 ? 1.3 : 1,
    safeSlot: harbor >= 2,
    mapPieces: (p.buildings.lighthouse ?? 0) >= 2 ? 1 : BALANCE.events.mapPieces,
    krakenEnabled: p.captain.level >= CAPTAIN.krakenLevel,
    contracts: p.contracts.map((c) => ({ ...c, progress: 0, done: false })),
    captainLevel: p.captain.level,
    unlearned: Object.values(WEAPONS).filter((w) => w.blueprint && !p.blueprints.includes(w.id)).map((w) => w.id),
  };
}

// ---------------- hết chuyến ----------------

export interface RunReport {
  gold: number;
  wood: number;
  iron: number;
  pearls: number;
  shards: number;
  captainXp: number;
  captainLevels: number;
  contracts: { title: string; done: boolean; reward: Cost }[];
  blueprints: string[];
  duplicateShards: number;
  best: boolean;
}

export function captainNeed(level: number): number {
  return Math.round(CAPTAIN.base * Math.pow(CAPTAIN.growth, level - 1));
}

/** Cộng kết quả chuyến vào hồ sơ, trả thưởng hợp đồng, thay hợp đồng đã xong. */
export function applyRun(p: Profile, s: GameState): RunReport {
  const r: RunReport = {
    gold: s.stats.gold, wood: s.stats.wood, iron: s.stats.iron, pearls: s.pocket.pearls, shards: s.pocket.shards,
    captainXp: 0, captainLevels: 0, contracts: [], blueprints: [], duplicateShards: 0, best: false,
  };
  give(p, { gold: r.gold, wood: r.wood, iron: r.iron, pearls: r.pearls, shards: r.shards });
  for (const w of s.blueprints) {
    if (p.blueprints.includes(w)) {
      r.duplicateShards += 3;
      give(p, { shards: 3 });
    } else {
      p.blueprints.push(w);
      r.blueprints.push(w);
    }
  }
  if (!s.endless) {
    for (const c of s.contracts) {
      r.contracts.push({ title: c.title, done: c.done, reward: c.reward });
      if (c.done) give(p, c.reward);
    }
    const done = new Set(s.contracts.filter((c) => c.done).map((c) => c.kind));
    p.contracts = p.contracts.filter((c) => !done.has(c.kind));
  }
  r.captainXp = Math.round(s.runXp + s.stats.gold / CAPTAIN.goldPerXp);
  p.captain.xp += r.captainXp;
  while (p.captain.xp >= captainNeed(p.captain.level)) {
    p.captain.xp -= captainNeed(p.captain.level);
    p.captain.level++;
    r.captainLevels++;
    give(p, CAPTAIN.reward);
  }
  fillContracts(p);
  if (!s.endless && s.stats.gold > p.best) {
    p.best = s.stats.gold;
    r.best = true;
  }
  p.runs++;
  return r;
}
