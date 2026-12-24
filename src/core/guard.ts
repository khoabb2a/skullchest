import { KING } from "../data/foes";
import { angDiff, heading, hypot, TAU } from "./math";
import type { GameState, Ship } from "./state";

// Vành khiên xoay của Vua Bão: chỉ đòn bay tới từ phía khe hở mới trúng trọn, phía còn lại bị vành chặn. Tách riêng để cách tính trúng đạn
// (combat.ts) và kịch bản boss (bosses.ts) cùng dùng mà không nạp vòng nhau.

/** Vành khiên của tàu này còn nguyên không. */
export function ringUp(state: GameState, s: Ship): boolean {
  const B = state.boss;
  return !!B && B.kind === "king" && B.id === s.id && B.phase < 2;
}

/** Các khe hở của vành khiên: hướng tâm khe (rad) và nửa góc mở. */
export function ringGaps(state: GameState): { at: number[]; half: number } {
  const B = state.boss!, R = KING.ring, n = R.gaps[B.phase] ?? 1;
  return { at: Array.from({ length: n }, (_, i) => B.gap + (i / n) * TAU), half: R.half[B.phase] ?? 0 };
}

/** Phần sát thương lọt qua vành khi đòn tới từ (x, z). Đòn nổ ngay giữa thân thì tính theo hướng tàu ta. */
export function ringMult(state: GameState, s: Ship, x: number, z: number): number {
  if (!ringUp(state, s)) return 1;
  const near = hypot(x - s.x, z - s.z) < 0.6, p = state.player;
  const a = near ? heading(p.x - s.x, p.z - s.z) : heading(x - s.x, z - s.z);
  const G = ringGaps(state);
  return G.at.some((g) => Math.abs(angDiff(g, a)) < G.half) ? 1 : KING.ring.mult;
}
