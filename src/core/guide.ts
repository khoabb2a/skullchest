import { BALANCE } from "../data/balance";
import { ULT } from "../data/ultimates";
import { hypot } from "./math";
import type { GameState, Ship } from "./state";

// Dẫn tay người mới (chỉ đọc trạng thái trận, không đổi gì): đang cần dạy điều gì, mục tiêu ở đâu, đường đi tránh đảo.
// ui/coach.ts vẽ bàn tay và viên chữ, render/flatlayers.ts vẽ vệt mũi tên.

export type Hint = "steer" | "fetch" | "dock" | "bank" | "shoot" | "card" | "skill" | "ult" | "patch" | "dodge";

export interface Pt {
  x: number;
  z: number;
}

export interface Guide {
  /** Điều cần dạy lúc này (null = không nhắc). */
  hint: Hint | null;
  /** Nhãn trên HUD cần sáng lên: "home", "i3" (đảo), "s12" (tàu). */
  mark: string | null;
  /** Nơi vệt sáng dẫn tới (null = không vẽ vệt). */
  to: Pt | null;
}

/** Quãng đường lái được tính là đã biết lái. */
const STEER_DONE = 7;

const foeNear = (st: GameState, p: Ship, d: number): Ship | undefined =>
  st.ships.find((s) => s !== p && s.sinking === 0 && !s.hidden && !s.ghost && s.faction !== "player" && s.faction !== "merchant" && s.faction !== "trader" && hypot(s.x - p.x, s.z - p.z) < d);

function nearest<T extends Pt>(p: Pt, list: T[]): T | undefined {
  let best: T | undefined, bd = Infinity;
  for (const o of list) {
    const d = hypot(o.x - p.x, o.z - p.z);
    if (d < bd) {
      bd = d;
      best = o;
    }
  }
  return best;
}

/**
 * Bước dẫn tay kế tiếp. seen: những điều người chơi đã làm được; moved: quãng đường đã lái trong màn này;
 * lead: có dẫn đường tới mục tiêu không (chỉ ở màn đầu tiên của người mới).
 */
export function guideStep(st: GameState, seen: ReadonlySet<Hint>, moved: number, lead: boolean): Guide {
  const p = st.player, none: Guide = { hint: null, mark: null, to: null };
  if (st.over || st.stage?.result || p.sinking > 0 || !p.alive) return none;
  if (st.choice) return { ...none, hint: seen.has("card") ? null : "card" };

  // việc gấp trước: né vòng đỏ, vá tàu, tuyệt kỹ, kỹ năng riêng
  if (!seen.has("dodge") && st.telegraphs.some((t) => t.t < t.total && hypot(t.x - p.x, t.z - p.z) < t.r + 1)) return { ...none, hint: "dodge" };
  const S = st.stage, foe = foeNear(st, p, 11);
  if (!seen.has("patch") && p.hp < p.cls.maxHp * 0.5 && st.cargo.length > 0 && st.skillCooldown.patch <= 0) return { ...none, hint: "patch" };
  if (!seen.has("ult") && st.ult.charge >= ULT.max && st.ult.time <= 0 && foe) return { ...none, hint: "ult" };

  if (lead && S?.def.kind === "raid") {
    const boxes = st.islands.filter((I) => I.kind === "treasure" && !I.fort && I.chests > 0).map((I) => ({ x: I.dockX, z: I.dockZ, mark: `i${I.id}`, I }));
    const prey = nearest(p, st.ships.filter((s) => s.faction === "merchant" && s.sinking === 0 && !s.hidden));
    const n = st.cargo.length, here = boxes.find((b) => hypot(b.x - p.x, b.z - p.z) < BALANCE.cargo.dockRadius + 1.6);
    const home = { x: st.home.dockX, z: st.home.dockZ };
    // đang cập trạm còn rương: ở lại chất cho hết
    if (here && n < p.cls.cargoCapacity) return { hint: !seen.has("dock") && p.v > BALANCE.cargo.dockMaxSpeed ? "dock" : seen.has("steer") ? (seen.has("fetch") ? null : "fetch") : "steer", mark: here.mark, to: here };
    if (!seen.has("steer") && moved < STEER_DONE) {
      const b = nearest(p, boxes);
      return { hint: "steer", mark: b?.mark ?? null, to: b ?? home };
    }
    const need = S.def.goal - S.progress, prize = n >= Math.min(need, 2) && n > 0;
    if (prize) return { hint: seen.has("bank") ? null : "bank", mark: "home", to: home };
    // đã chở về một chuyến: dạy bắn tàu buôn
    if (seen.has("bank") && !seen.has("shoot") && prey) return { hint: "shoot", mark: `s${prey.id}`, to: prey };
    const b = nearest(p, boxes);
    if (b) return { hint: seen.has("fetch") ? null : "fetch", mark: b.mark, to: b };
    if (prey) return { hint: seen.has("shoot") ? null : "shoot", mark: `s${prey.id}`, to: prey };
    return { hint: null, mark: "home", to: n ? home : null };
  }
  if (!seen.has("skill") && foe && seen.has("shoot") && st.skillCooldown[st.loadout.signature] <= 0) return { ...none, hint: "skill" };
  return none;
}

/** Đường từ a tới b, vòng ra ngoài đảo chắn giữa đường (để vệt mũi tên không đâm xuyên đảo). */
export function guideRoute(st: GameState, a: Pt, b: Pt): Pt[] {
  const pts: Pt[] = [a, b];
  for (let k = 0; k < 4; k++) {
    let cut = false;
    for (let i = 0; i + 1 < pts.length && !cut; i++) {
      const p = pts[i]!, q = pts[i + 1]!, dx = q.x - p.x, dz = q.z - p.z, L = hypot(dx, dz);
      if (L < 3) continue;
      for (const I of st.islands) {
        const t = ((I.x - p.x) * dx + (I.z - p.z) * dz) / (L * L), R = I.r * 1.2 + 1.4;
        if (t < 0.04 || t > 0.96) continue;
        const cx = p.x + dx * t - I.x, cz = p.z + dz * t - I.z, d = hypot(cx, cz);
        if (d >= R - 0.3) continue;
        // đẩy điểm gần tâm đảo nhất ra ngoài mép, về phía đường đang lệch sẵn
        const nx = d > 0.05 ? cx / d : dz / L, nz = d > 0.05 ? cz / d : -dx / L;
        pts.splice(i + 1, 0, { x: I.x + nx * (R + 0.8), z: I.z + nz * (R + 0.8) });
        cut = true;
        break;
      }
    }
    if (!cut) break;
  }
  // bo góc hai lượt cho đường cong mềm
  for (let k = 0; k < 2 && pts.length > 2; k++) {
    const out: Pt[] = [pts[0]!];
    for (let i = 0; i + 1 < pts.length; i++) {
      const p = pts[i]!, q = pts[i + 1]!;
      if (i > 0) out.push({ x: p.x * 0.75 + q.x * 0.25, z: p.z * 0.75 + q.z * 0.25 });
      if (i + 2 < pts.length) out.push({ x: p.x * 0.25 + q.x * 0.75, z: p.z * 0.25 + q.z * 0.75 });
    }
    out.push(pts[pts.length - 1]!);
    pts.splice(0, pts.length, ...out);
  }
  return pts;
}
