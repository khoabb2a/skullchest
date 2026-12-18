import { SHIPS } from "../data/ships";
import { spawnShip } from "./actions";
import { TAU } from "./math";
import type { GameState, Ship } from "./state";

// Mẫu hạm (boss chương 1): khoang phóng gắn quanh thân, thả tiêm kích và tàu tuần tra theo nhịp; còn khoang nào thì
// thân có khiên (chỉ một phần sát thương lọt qua). Mẫu hạm chìm thì khoang và tiêm kích của nó chìm theo.

/** Gắn các khoang phóng quanh mẫu hạm vừa ra. */
export function spawnCarrier(state: GameState, s: Ship): void {
  const C = s.cls.carrier;
  if (!C) return;
  for (const [ox, oz] of C.bays) {
    const b = spawnShip(state, SHIPS[C.bay]!, [s.x, s.z]);
    b.attach = { to: s.id, x: ox, z: oz };
    b.v = 0;
    placeAttached(state, b, s);
  }
  state.carriers.push({ id: s.id, launch: C.launchEvery, patrol: C.patrolEvery * 0.6, k: 0, fighters: [], patrols: [] });
}

function placeAttached(state: GameState, b: Ship, parent: Ship): void {
  const A = b.attach!;
  // offset.x dương = mạn phải: phải = (−cos a, sin a), mũi = (sin a, cos a)
  const ca = Math.cos(parent.a), sa = Math.sin(parent.a);
  b.x = parent.x - ca * A.x + sa * A.z;
  b.z = parent.z + sa * A.x + ca * A.z;
  b.a = parent.a;
  b.v = 0;
  void state;
}

/** Khoang phóng còn sống của một mẫu hạm. */
export function liveBays(state: GameState, carrierId: number): Ship[] {
  return state.ships.filter((b) => b.attach?.to === carrierId && b.alive && b.sinking === 0);
}

/** Thân mẫu hạm còn khiên (còn khoang phóng). */
export function carrierShielded(state: GameState, s: Ship): boolean {
  return !!s.cls.carrier && liveBays(state, s.id).length > 0;
}

export function stepCarriers(state: GameState, dt: number): void {
  // khoang bám theo thân
  for (const b of state.ships) {
    if (!b.attach || b.sinking > 0) continue;
    const parent = state.ships.find((o) => o.id === b.attach!.to);
    if (!parent || !parent.alive || parent.sinking > 0) {
      if (b.alive && b.sinking === 0) b.sinking = 0.001;
      continue;
    }
    placeAttached(state, b, parent);
  }
  for (const K of state.carriers) {
    const s = state.ships.find((o) => o.id === K.id);
    if (!s || s.sinking > 0 || !s.alive) {
      // mẫu hạm chìm: tiêm kích chìm theo
      for (const id of K.fighters) {
        const f = state.ships.find((o) => o.id === id);
        if (f && f.alive && f.sinking === 0) f.sinking = 0.001;
      }
      K.fighters = [];
      continue;
    }
    const C = s.cls.carrier!;
    const bays = liveBays(state, s.id);
    K.fighters = K.fighters.filter((id) => state.ships.some((o) => o.id === id && o.alive && o.sinking === 0));
    K.patrols = K.patrols.filter((id) => state.ships.some((o) => o.id === id && o.alive && o.sinking === 0));
    if (!bays.length) continue;
    K.launch -= dt;
    if (K.launch <= 0) {
      K.launch = C.launchEvery;
      if (K.fighters.length < C.maxFighters) {
        const b = bays[K.k++ % bays.length]!;
        const a = state.rng.range(0, TAU);
        const f = spawnShip(state, SHIPS[C.fighter]!, [b.x + Math.cos(a) * 0.8, b.z + Math.sin(a) * 0.8]);
        f.a = Math.atan2(b.x - s.x, b.z - s.z);
        f.v = SHIPS[C.fighter]!.maxSpeed * 0.8;
        K.fighters.push(f.id);
        state.events.push({ type: "launch", x: b.x, z: b.z });
      }
    }
    K.patrol -= dt;
    if (K.patrol <= 0) {
      K.patrol = C.patrolEvery;
      if (K.patrols.length < C.maxPatrols) {
        const b = bays[K.k++ % bays.length]!;
        const pt = spawnShip(state, SHIPS[C.patrol]!, [b.x + (b.x - s.x) * 1.6, b.z + (b.z - s.z) * 1.6]);
        pt.a = Math.atan2(b.x - s.x, b.z - s.z);
        K.patrols.push(pt.id);
        state.events.push({ type: "launch", x: b.x, z: b.z });
      }
    }
  }
}
