import { BALANCE } from "../data/balance";
import { DRONES } from "../data/drones";
import type { CargoKind } from "../data/types";
import { WEAPONS } from "../data/weapons";
import { isCargo } from "./actions";
import { hostile, targetable } from "./combat";
import { heading } from "./math";
import type { GameState } from "./state";

// Drone hộ tống: bay vòng quanh tàu ta; thấy hàng trôi trong tầm thì bay đi gắp rồi mang về khoang (khoang đầy thì thôi);
// có tàu địch gần thì bắn tia nhỏ. Chạy trong bước cố định của lõi, không dùng ngẫu nhiên.

export interface Drone {
  id: number;
  x: number;
  z: number;
  mode: "orbit" | "fetch" | "back";
  /** Hàng đang nhắm (id trong state.loot) và hàng đang mang. */
  loot: number;
  carry: CargoKind | null;
  cd: number;
}

export function setupDrones(state: GameState): void {
  const L = DRONES.levels[state.loadout.drones - 1];
  state.drones = [];
  if (!L) return;
  const p = state.player;
  for (let i = 0; i < L.count; i++) state.drones.push({ id: state.nextId++, x: p.x + (i ? -1 : 1) * DRONES.orbit, z: p.z, mode: "orbit", loot: -1, carry: null, cd: 0.5 * i });
}

const moveTo = (d: Drone, x: number, z: number, step: number): number => {
  const dx = x - d.x, dz = z - d.z, dist = Math.hypot(dx, dz);
  if (dist <= step || dist === 0) {
    d.x = x;
    d.z = z;
    return 0;
  }
  d.x += (dx / dist) * step;
  d.z += (dz / dist) * step;
  return dist - step;
};

export function stepDrones(state: GameState, dt: number): void {
  if (!state.drones.length) return;
  const p = state.player, L = DRONES.levels[state.loadout.drones - 1]!;
  const up = p.alive && p.sinking === 0;
  const step = DRONES.speed * dt;
  state.drones.forEach((d, i) => {
    if (!up) {
      d.mode = "orbit";
      return;
    }
    if (d.mode === "orbit" && !d.carry && state.cargo.length < p.cls.cargoCapacity) {
      // gắp hàng trôi ngoài tầm nhặt của tàu, trong tầm drone, chưa drone nào nhắm
      const R0 = BALANCE.cargo.pickupRadius * (1 + state.mods.pickup);
      let best = -1, bd: number = DRONES.fetchRange;
      for (const Lt of state.loot) {
        if (Lt.grace > 0 || !isCargo(Lt.kind) || state.drones.some((o) => o.loot === Lt.id)) continue;
        const dp = Math.hypot(Lt.x - p.x, Lt.z - p.z);
        if (dp < R0 || dp > bd) continue;
        bd = dp;
        best = Lt.id;
      }
      if (best >= 0) {
        d.mode = "fetch";
        d.loot = best;
      }
    }
    if (d.mode === "fetch") {
      const Lt = state.loot.find((o) => o.id === d.loot);
      if (!Lt || state.cargo.length >= p.cls.cargoCapacity) {
        d.mode = "orbit";
        d.loot = -1;
      } else if (moveTo(d, Lt.x, Lt.z, step * 1.2) === 0) {
        state.loot.splice(state.loot.indexOf(Lt), 1);
        d.carry = Lt.kind as CargoKind;
        d.loot = -1;
        d.mode = "back";
      }
    } else if (d.mode === "back") {
      if (moveTo(d, p.x, p.z, step * 1.2) < p.cls.radius) {
        if (d.carry && state.cargo.length < p.cls.cargoCapacity) {
          state.cargo.push(d.carry);
          state.events.push({ type: "pickup", kind: d.carry });
        } else if (d.carry) state.loot.push({ id: state.nextId++, kind: d.carry, x: d.x, z: d.z, age: 0, grace: 1.5 });
        d.carry = null;
        d.mode = "orbit";
      }
    } else {
      // bay vòng: điểm trên vòng tròn quanh tàu, mỗi drone lệch pha
      const a = state.t * 1.7 + (i * Math.PI * 2) / state.drones.length;
      moveTo(d, p.x + Math.cos(a) * DRONES.orbit, p.z + Math.sin(a) * DRONES.orbit, step);
    }
    // bắn tia nhỏ vào tàu địch gần nhất
    d.cd -= dt;
    if (d.cd > 0) return;
    let t = null, td: number = DRONES.fireRange;
    for (const o of state.ships) {
      if (!targetable(o) || !hostile(state, p, o)) continue;
      const dd = Math.hypot(o.x - d.x, o.z - d.z) - o.cls.radius * 0.5;
      if (dd < td) {
        td = dd;
        t = o;
      }
    }
    if (!t) return;
    d.cd = DRONES.cooldown;
    const W = WEAPONS.drone_laser!, a = heading(t.x - d.x, t.z - d.z), v = DRONES.projectileSpeed;
    const dist = Math.hypot(t.x - d.x, t.z - d.z);
    state.projectiles.push({
      id: state.nextId++, ownerId: p.id, faction: "player", x: d.x, z: d.z, vx: Math.sin(a) * v, vz: Math.cos(a) * v, age: 0, life: dist / v + 0.15,
      damage: L.damage * (1 + state.mods.damage), armorPen: W.armorPen, weaponId: "drone_laser", lob: false, aoe: 0,
      crit: BALANCE.combat.critChance + state.mods.crit, statuses: [], vsSlowed: 0,
    });
  });
}
