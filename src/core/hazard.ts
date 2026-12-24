import { BALANCE } from "../data/balance";
import { HAZARD, type HazardId } from "../data/hazards";
import { regionOfChapter } from "../data/regions";
import type { StageDef } from "../data/stages";
import { damageShip } from "./actions";
import { computeDamage, foeMult, type HitFn, targetable } from "./combat";
import { dcos, dsin, hypot, TAU } from "./math";
import type { GameState, HazardZone } from "./state";
import { islandDistance } from "./world";

// Hiểm họa không gian: mưa thiên thạch (đòn rơi trúng mọi tàu), bão điện từ (tắt khiên), tinh vân (giảm tầm bắn),
// giếng hấp dẫn (hút tàu, nghiền ở tâm). Chạy trong bước cố định, ngẫu nhiên theo RNG của trận nên chạy lại khớp.

/** Hiểm họa của một màn: đặt riêng trong dữ liệu màn, không thì theo vùng của chương từ màn HAZARD.fromStage. */
export function stageHazard(def: StageDef): HazardId | null {
  if (def.hazard !== undefined) return def.hazard;
  if (def.n < HAZARD.fromStage) return null;
  const r = regionOfChapter(def.chapter);
  return r ? (HAZARD.byRegion[r.id] ?? null) : null;
}

/** Đặt hiểm họa lúc mở trận (đám tinh vân, giếng hấp dẫn tránh trạm và tàu ta). */
export function setupHazard(state: GameState, id: HazardId | null): void {
  const H = state.hazard;
  H.id = id;
  H.zones = [];
  H.storm = 0;
  H.warned = false;
  if (!id) return;
  const rng = state.rng;
  if (id === "meteors") H.next = rng.range(4, 6);
  if (id === "storm") H.next = rng.range(...HAZARD.storm.every) * 0.6;
  const place = (kind: HazardZone["kind"], n: number, r: () => number): void => {
    for (let k = 0, tries = 0; k < n && tries < 200; tries++) {
      const R = r(), a = rng.range(0, TAU), d = rng.range(0, state.radius - R - 4);
      const x = dcos(a) * d, z = dsin(a) * d;
      if (hypot(x - state.player.x, z - state.player.z) < R + 10) continue;
      if (kind === "gravity" && state.islands.some((I) => islandDistance(I, x, z) < R * 0.6)) continue;
      if (H.zones.some((o) => hypot(o.x - x, o.z - z) < o.r + R)) continue;
      H.zones.push({ kind, x, z, r: R });
      k++;
    }
  };
  if (id === "nebula") place("nebula", rng.int(...HAZARD.nebula.clouds), () => rng.range(...HAZARD.nebula.radius));
  if (id === "gravity") place("gravity", rng.int(...HAZARD.gravity.wells), () => HAZARD.gravity.radius);
}

/** Tàu ở (x, z) có trong đám tinh vân không (giảm tầm bắn). */
export function inNebula(state: GameState, x: number, z: number): boolean {
  for (const Z of state.hazard.zones) if (Z.kind === "nebula" && hypot(Z.x - x, Z.z - z) < Z.r) return true;
  return false;
}

/** Đang có bão điện từ: khiên tắt. */
export const stormOn = (state: GameState): boolean => state.hazard.storm > 0;

export function stepHazard(state: GameState, dt: number): void {
  const H = state.hazard, id = H.id;
  if (!id || state.over) return;
  const rng = state.rng, p = state.player;
  if (id === "meteors") {
    const M = HAZARD.meteors;
    H.next -= dt;
    if (H.next > 0) return;
    H.next = rng.range(...M.every);
    const n = rng.int(...M.count);
    const foes = state.ships.filter((o) => o !== p && targetable(o));
    for (let i = 0; i < n; i++) {
      const near = p.alive && p.sinking === 0 && (rng.next() < M.nearPlayer || !foes.length) ? p : foes[rng.int(0, foes.length - 1)]!;
      const a = rng.range(0, TAU), r = rng.range(1, M.spread);
      const x = near.x + dcos(a) * r, z = near.z + dsin(a) * r;
      if (hypot(x, z) > state.radius - 2) continue;
      state.strikes.push({ id: state.nextId++, x, z, t: 0, delay: M.delay, r: M.r, damage: M.damage, armorPen: M.armorPen, faction: "monster", kind: "meteor", hazard: true });
    }
    if (!H.warned) {
      H.warned = true;
      state.events.push({ type: "hazard", hazard: id, what: "warn" });
    }
  } else if (id === "storm") {
    const S = HAZARD.storm;
    if (H.storm > 0) {
      H.storm -= dt;
      if (H.storm <= 0) state.events.push({ type: "hazard", hazard: id, what: "end" });
      return;
    }
    H.next -= dt;
    if (H.next <= S.warn && !H.warned) {
      H.warned = true;
      state.events.push({ type: "hazard", hazard: id, what: "warn" });
    }
    if (H.next > 0) return;
    H.next = rng.range(...S.every);
    H.warned = false;
    H.storm = S.duration;
    // khiên tắt hẳn: mất sạch, chỉ hồi lại sau bão
    for (const s of state.ships)
      if (s.shieldMax > 0 && s.shield > 0) {
        s.shield = 0;
        state.events.push({ type: "shield", shipId: s.id, x: s.x, z: s.z, what: "break" });
      }
    state.events.push({ type: "hazard", hazard: id, what: "start" });
  } else if (id === "gravity") {
    const G = HAZARD.gravity;
    for (const Z of H.zones) {
      if (Z.kind !== "gravity") continue;
      for (const s of state.ships) {
        if (!targetable(s) || s.faction === "monster" || s.cls.model === "tower") continue;
        const dx = Z.x - s.x, dz = Z.z - s.z, d = hypot(dx, dz);
        if (d > Z.r || d < 0.05) continue;
        const k = (G.pull * (0.35 + 0.65 * (1 - d / Z.r)) * dt) / d;
        s.x += dx * k;
        s.z += dz * k;
        if (d < G.core) damageShip(state, s, G.dps * foeMult(state, s) * dt);
      }
    }
  }
}

/** Thiên thạch của hiểm họa nổ: trúng mọi tàu trong vòng (cả tàu ta). */
export function hazardBlast(state: GameState, x: number, z: number, r: number, dmg: number, pen: number, onHit: HitFn): void {
  state.events.push({ type: "boom", x, z, r, faction: "monster" });
  for (const s of state.ships) {
    if (!targetable(s) || hypot(s.x - x, s.z - z) >= r + s.cls.radius * 0.5) continue;
    const c = computeDamage(state, dmg * foeMult(state, s), pen, s, BALANCE.combat.critChance * 0);
    state.events.push({ type: "hit", x: s.x, z: s.z, shipId: s.id, damage: Math.round(c.dmg), crit: false, faction: "monster" });
    onHit(s, c.dmg, "monster");
  }
}
