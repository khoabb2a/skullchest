import { BALANCE } from "../data/balance";
import { atLv, CREW, officer, type OfficerId } from "../data/crew";
import { WEAPONS } from "../data/weapons";
import { hostile, targetable } from "./combat";
import { hypot } from "./math";
import type { GameState, Ship } from "./state";

// Tài lẻ của sĩ quan (data/crew.ts): tự kích hoạt khi gặp đúng lúc, mỗi người một kiểu. Chỉ tàu của người chơi (chơi chung: tàu chủ phòng).
// Phát sự kiện "crew" để giao diện hiện chân dung và câu hô.

export interface CrewMate {
  id: OfficerId;
  lv: number;
  /** Giây còn phải chờ. */
  cd: number;
  /** Số lần đã dùng (Thầy bói: số lần lên cấp đã qua). */
  n: number;
}

export function setupCrew(state: GameState): void {
  state.crew = (state.loadout.crew ?? []).filter((c) => officer(c.id)).map((c) => ({ id: c.id as OfficerId, lv: c.lv, cd: 0, n: 0 }));
}

const mate = (state: GameState, id: OfficerId): CrewMate | undefined => state.crew.find((m) => m.id === id);
const value = (m: CrewMate): number => atLv(officer(m.id)!.talent.v, m.lv);

/** Dùng tài lẻ: đặt lại giờ chờ, báo cho giao diện. */
function act(state: GameState, m: CrewMate): void {
  m.cd = atLv(officer(m.id)!.talent.cd, m.lv);
  state.events.push({ type: "crew", id: m.id });
}

/** Tàu địch bắn được trong tầm r quanh tàu ta. */
const foesNear = (state: GameState, r: number): Ship[] => {
  const p = state.player;
  return state.ships.filter((o) => o !== p && targetable(o) && hostile(state, p, o) && hypot(o.x - p.x, o.z - p.z) < r);
};

export function stepCrew(state: GameState, dt: number): void {
  if (state.rush && (state.rush.t -= dt) <= 0) state.rush = null;
  if (state.mark && ((state.mark.t -= dt) <= 0 || !state.ships.some((s) => s.id === state.mark!.id && s.sinking === 0))) state.mark = null;
  if (!state.crew.length) return;
  const p = state.player;
  for (const m of state.crew) m.cd = Math.max(0, m.cd - dt);
  if (!p.alive || p.sinking > 0 || state.stage?.result) return;
  const hurt = p.hp < p.cls.maxHp * CREW.danger;
  for (const m of state.crew) {
    if (m.cd > 0) continue;
    if (m.id === "navigator") {
      // bị móc, hoặc nguy mà địch còn gần: bật Tăng tốc miễn phí (Tăng tốc cũng giật đứt móc)
      if (state.windSurge > 0 || !(state.tethers.some((T) => T.to === p.id) || (hurt && foesNear(state, CREW.meet).length))) continue;
      state.windSurge = BALANCE.skills.windSurge.duration;
      p.statuses = p.statuses.filter((st) => st.type !== "torn_sails");
      act(state, m);
    } else if (m.id === "gunner") {
      const wait = p.weapons.filter((w) => w.hasTarget && w.cooldown > (WEAPONS[w.weaponId]?.cooldown ?? 1) * 0.4);
      if (wait.length < 2 || !foesNear(state, CREW.meet).length) continue;
      for (const w of p.weapons) w.cooldown = 0;
      state.rush = { t: CREW.rushTime, v: value(m) };
      act(state, m);
    } else if (m.id === "carpenter") {
      if (!hurt) continue;
      p.hp = Math.min(p.cls.maxHp, p.hp + p.cls.maxHp * value(m));
      p.statuses = p.statuses.filter((st) => st.type !== "burn");
      act(state, m);
    } else if (m.id === "marksman") {
      const big = foesNear(state, CREW.spot).reduce<Ship | null>((b, o) => (o.cls.id !== "fighter" && (!b || o.hp > b.hp) ? o : b), null);
      if (!big) continue;
      state.mark = { id: big.id, t: CREW.markTime, v: value(m) };
      act(state, m);
    }
  }
}

/** Trúng đạn sắp rơi hàng: Chú Rùa giữ lại nếu đang sẵn sàng. */
export function holdCargo(state: GameState): boolean {
  const m = mate(state, "bosun");
  if (!m || m.cd > 0) return false;
  act(state, m);
  return true;
}

/** Hệ số thưởng của một chuyến hàng n món (Cô Tư chốt sổ). */
export function haulTalent(state: GameState, n: number): number {
  const m = mate(state, "purser");
  if (!m || n < CREW.haul) return 1;
  act(state, m);
  return 1 + value(m);
}

/** Lần lên cấp này Thầy Lù có hứa một thẻ Hiếm trở lên không. */
export function luckyDraw(state: GameState): boolean {
  const m = mate(state, "seer");
  if (!m || ++m.n % value(m) !== 0) return false;
  act(state, m);
  return true;
}

/** Tàu đang bị Mắt Ưng chỉ điểm chịu thêm sát thương từ phe ta. */
export const markMult = (state: GameState, s: Ship): number => (state.mark?.id === s.id ? 1 + state.mark.v : 1);
