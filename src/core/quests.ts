import { QUESTS, type QuestDef, type QuestKind } from "../data/quests";
import type { Profile } from "./profile";
import type { GameState } from "./state";
import { hypot } from "./math";

// Nhật ký thuyền trưởng: tiến độ nhiệm vụ dẫn dắt. Nhiệm vụ trong trận đếm dồn qua các màn (bộ đếm trong hồ sơ,
// cộng khi hết màn); khi đang chơi thì cộng thêm phần của màn hiện tại (live) để HUD báo ngay.

export type CounterKind = "play" | "chests" | "merchants" | "cards" | "delivered" | "skills" | "merge" | "market" | "dungeon";
export const COUNTERS: readonly CounterKind[] = ["play", "chests", "merchants", "cards", "delivered", "skills", "merge", "market", "dungeon"];

export interface QuestState {
  /** Nhiệm vụ đang làm (chỉ số trong QUESTS); hết danh sách = xong nhật ký. */
  step: number;
  /** Người chơi bỏ qua hướng dẫn. */
  skip: boolean;
  counters: Record<CounterKind, number>;
}

export function newQuestState(): QuestState {
  const counters = {} as Record<CounterKind, number>;
  for (const k of COUNTERS) counters[k] = 0;
  return { step: 0, skip: false, counters };
}

export function currentQuest(p: Profile): QuestDef | null {
  if (p.quest.skip) return null;
  return QUESTS[p.quest.step] ?? null;
}

const isCounter = (k: QuestKind): k is CounterKind => (COUNTERS as readonly string[]).includes(k);

/** Tiến độ một nhiệm vụ (live = phần đếm của màn đang chơi). */
export function questProgress(p: Profile, q: QuestDef, live?: Partial<Record<CounterKind, number>>): number {
  if (isCounter(q.kind)) return (p.quest.counters[q.kind] ?? 0) + (live?.[q.kind] ?? 0);
  switch (q.kind) {
    case "win":
      return (p.campaign.stars[q.stage ?? ""] ?? 0) > 0 ? 1 : 0;
    case "stars3":
      return Object.values(p.campaign.stars).some((s) => s >= 3) ? 1 : 0;
    case "equip":
      return Object.keys(p.gear.equipped).length;
    case "shipLevel":
      return p.ships[p.ship]?.level ?? 0;
    case "enhance":
      return Object.values(p.gear.slotLv).filter((l) => l > 0).length;
    case "blueprint":
      return p.blueprints.length;
    case "ships":
      return Object.keys(p.ships).length;
    case "crew":
      return p.crew.length;
    case "crewLv":
      return Math.max(0, ...p.officers.map((id) => p.crewLv[id] ?? 1));
    case "evolve":
      return Object.values(p.ships).filter((s) => s.branch).length;
    case "tower":
      return p.meta.trials.tower;
    case "hunts":
      return p.meta.stats.hunts;
    case "duels":
      return p.meta.stats.duels;
    default:
      return 0;
  }
}

export function questDone(p: Profile, q: QuestDef, live?: Partial<Record<CounterKind, number>>): boolean {
  return questProgress(p, q, live) >= q.n;
}

/**
 * Mục tiêu mũi tên của nhiệm vụ trên biển: id nhãn HUD ("i<id>" đảo còn rương, "home" bến, "s<id>" tàu buôn) gần nhất,
 * null nếu nhiệm vụ không cần chỉ đường.
 */
export function questTarget(state: GameState, q: QuestDef | null): string | null {
  const p = state.player;
  if (!q || p.sinking > 0) return null;
  let best = "";
  let bd = Infinity;
  const consider = (id: string, x: number, z: number): void => {
    const d = hypot(x - p.x, z - p.z);
    if (d < bd) {
      bd = d;
      best = id;
    }
  };
  const chests = (): void => {
    for (const I of state.islands) if (I.kind === "treasure" && !I.fort && I.chests > 0) consider(`i${I.id}`, I.dockX, I.dockZ);
  };
  const merchants = (): void => {
    for (const s of state.ships) if (s.faction === "merchant" && s.sinking === 0 && !s.hidden && s.cls.id !== "gold_ship") consider(`s${s.id}`, s.x, s.z);
  };
  switch (q.kind) {
    case "chests":
      chests();
      break;
    case "merchants":
    case "cards":
      merchants();
      break;
    case "delivered":
      if (state.cargo.length > 0) return "home";
      chests();
      break;
    default:
      return null;
  }
  return best || null;
}
