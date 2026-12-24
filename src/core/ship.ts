import { BALANCE } from "../data/balance";
import { FOE_AI } from "../data/foes";
import type { ShipClassDef } from "../data/types";
import { angDiff, clamp, datan2, dcos, DEG, dsin, fwdX, fwdZ, heading, hypot, type Rng } from "./math";
import type { GameState, Island, Ship } from "./state";
import { islandDistance, islandRadiusAt } from "./world";
import { ULT } from "../data/ultimates";

export function createShip(id: number, cls: ShipClassDef, x: number, z: number, a: number, loadout: Record<string, string> = cls.loadout, level = 1): Ship {
  return {
    id, cls, faction: cls.faction, x, z, a, v: 0,
    hp: cls.maxHp,
    weapons: cls.hardpoints
      .filter((h) => loadout[h.id])
      .map((h) => ({ hardpointId: h.id, weaponId: loadout[h.id] as string, cooldown: 0, hasTarget: false, targetId: -1, level })),
    statuses: [],
    alive: true,
    sinking: 0,
    ai: { tx: x, tz: z, flee: 0, side: 1, t: 0, step: 0, link: -1 },
    dmg: 1,
    ghost: false,
    truce: 0,
    affix: "",
    hitFlash: 0,
    attach: null,
    shield: cls.shield ?? 0,
    shieldMax: cls.shield ?? 0,
    shieldWait: 0,
    xpPaid: 0,
    hidden: false,
    rise: 1,
    invuln: 0,
  };
}

export function hasStatus(s: Ship, type: string): boolean {
  return s.statuses.some((st) => st.type === type);
}

/** Phần tốc độ mất vì Rách buồm (0 nếu không bị). */
function tornSails(s: Ship): number {
  let p = 0;
  for (const st of s.statuses) if (st.type === "torn_sails") p = Math.max(p, st.power);
  return Math.min(0.8, p);
}

/** Tốc độ tối đa thực tế, đã tính hàng trên boong và hiệu ứng. */
export function maxSpeed(state: GameState, s: Ship): number {
  let v = s.cls.maxSpeed;
  if (s === state.player) {
    const C = BALANCE.cargo;
    // nội tại Xuồng Tia Chớp: 2 món đầu không làm chậm
    const n = Math.max(0, state.cargo.length - (s.cls.passive === "lightLoad" ? 2 : 0));
    v *= 1 - Math.min(C.maxSlow, Math.max(0, C.slowPerItem - state.mods.cargoSlow) * n);
    // Lướt sóng: phóng vụt, bỏ qua sức nặng hàng
    if (state.dash > 0) return s.cls.maxSpeed * BALANCE.skills.dash.speedMult;
    // Căng buồm miễn làm chậm (GDD)
    if (state.windSurge > 0) return v * BALANCE.skills.windSurge.speedMult;
    // Thả neo: gần như đứng yên
    if (state.anchor > 0) return v * BALANCE.skills.anchor.speed;
  }
  // Pháo Đầu Lâu: tàu chậm lại trong lúc bắn tia
  const firing = (s === state.player && state.ult.time > 0) || (s === state.ally && state.allyUlt.time > 0);
  const beam = firing && s.cls.ultimate === "beam" ? ULT.beam.slow : 1;
  if (s === state.ally && state.allySurge > 0) return v * BALANCE.skills.windSurge.speedMult * beam;
  // bị Tàu Móc Kéo giữ: ì lại (tăng tốc thì dây đứt nên các nhánh trên không tính)
  const held = state.tethers.length > 0 && state.tethers.some((T) => T.to === s.id) ? 1 - FOE_AI.hook.slow : 1;
  return v * (1 - tornSails(s)) * beam * held;
}

function turnRate(state: GameState, s: Ship): number {
  let r = s.cls.turnDegPerSec * DEG;
  if (s === state.player && state.windSurge > 0) r *= BALANCE.skills.windSurge.turnMult;
  else r *= 1 - tornSails(s);
  // đứng yên vẫn xoay được 65%, chạy nhanh xoay đủ
  const k = BALANCE.ship.standstillTurn;
  return r * (k + (1 - k) * Math.min(1, s.v / 3));
}

/**
 * Lái kiểu bàn phím: turn -1..1 (+ là quay trái), throttle -1..1.
 * Trả về true nếu va mạnh vào đảo.
 */
export function steerManual(state: GameState, s: Ship, turn: number, throttle: number, dt: number): boolean {
  const vmax = maxSpeed(state, s);
  if (throttle > 0) s.v += s.cls.acceleration * throttle * dt;
  else if (throttle < 0) s.v -= BALANCE.ship.brake * dt;
  else s.v -= BALANCE.ship.drag * dt;
  s.v = clamp(s.v, 0, vmax);
  s.a += clamp(turn, -1, 1) * turnRate(state, s) * dt;
  return move(state, s, dt);
}

/** Lái về một hướng mong muốn với tốc độ mong muốn (AI và chạm-giữ-để-lái). */
export function steerToward(state: GameState, s: Ship, desiredA: number, desiredSpeed: number, dt: number): boolean {
  const vmax = maxSpeed(state, s);
  const target = clamp(desiredSpeed, 0, vmax);
  if (s.v < target) s.v = Math.min(target, s.v + s.cls.acceleration * dt);
  else s.v = Math.max(target, s.v - BALANCE.ship.brake * 0.5 * dt);
  const r = turnRate(state, s) * dt;
  s.a += clamp(angDiff(s.a, desiredA), -r, r);
  return move(state, s, dt);
}

function move(state: GameState, s: Ship, dt: number): boolean {
  s.x += fwdX(s.a) * s.v * dt;
  s.z += fwdZ(s.a) * s.v * dt;
  return collide(state, s);
}

/**
 * Điểm dò va chạm dọc thân tàu: [khoảng lệch theo mũi tàu, bán kính] theo tỉ lệ bán kính va chạm.
 * Thân tàu dài gấp ~3,8 lần bán kính, một vòng tròn ở giữa để mũi tàu chọc sâu vào bờ; thêm điểm mũi và đuôi.
 */
const PROBES: [number, number][] = [
  [0, 0.8],
  [1.4, 0.38],
  [-1.3, 0.5],
];

/** Đẩy tàu ra khỏi đảo, trượt theo mép. Trả về true nếu va mạnh. */
export function collide(state: GameState, s: Ship): boolean {
  let hard = false;
  const fx = dsin(s.a), fz = dcos(s.a), r = s.cls.radius;
  for (const I of state.islands) {
    if (hypot(s.x - I.x, s.z - I.z) > I.r * 1.25 + r * 2.5) continue;
    // mỗi đảo chỉ xử lý điểm dò lún sâu nhất (để lực đẩy và hãm tốc không cộng dồn)
    let pen = 0, nx = 0, nz = 0;
    for (const [off, pr] of PROBES) {
      const px = s.x + fx * off * r, pz = s.z + fz * off * r;
      const dx = px - I.x, dz = pz - I.z;
      const d = hypot(dx, dz) || 0.001;
      const lim = islandRadiusAt(I, datan2(dz, dx)) * (I.kind === "rock" ? 1 : 0.92) + pr * r;
      if (lim - d > pen) {
        pen = lim - d;
        nx = dx / d;
        nz = dz / d;
      }
    }
    if (pen <= 0) continue;
    // đẩy cả tàu ra theo pháp tuyến tại điểm chạm, rồi trượt: bỏ thành phần vận tốc đâm vào bờ
    s.x += nx * pen;
    s.z += nz * pen;
    const into = -(fx * nx + fz * nz);
    if (into > 0.2 && s.v > BALANCE.ship.hardHitSpeed) hard = true;
    s.v *= 1 - clamp(into, 0, 1) * 0.65;
  }
  const R = state.radius;
  const d = hypot(s.x, s.z);
  if (d > R) {
    s.x *= R / d;
    s.z *= R / d;
  }
  return hard;
}

/** Hướng lái tới (tx, tz), có né đảo đơn giản. */
export function avoidHeading(state: GameState, s: Ship, tx: number, tz: number): number {
  let dx = tx - s.x, dz = tz - s.z;
  const L = hypot(dx, dz) || 1;
  dx /= L;
  dz /= L;
  for (const I of state.islands) {
    const dist = islandDistance(I, s.x, s.z);
    const lim = 5 + I.r * 0.3;
    if (dist < lim) {
      const ex = s.x - I.x, ez = s.z - I.z, e = hypot(ex, ez) || 1;
      const w = ((lim - dist) / lim) * 2.4;
      dx += (ex / e) * w;
      dz += (ez / e) * w;
    }
  }
  return heading(dx, dz);
}

export function randomTarget(rng: Rng, state: GameState, s: Ship): void {
  for (let k = 0; k < 60; k++) {
    const a = rng.range(0, Math.PI * 2), d = rng.range(15, state.radius - 12);
    const x = dcos(a) * d, z = dsin(a) * d;
    if (state.islands.every((I) => islandDistance(I, x, z) > 5)) {
      s.ai.tx = x;
      s.ai.tz = z;
      return;
    }
  }
}

export function nearIsland(I: Island, x: number, z: number, r: number): boolean {
  return hypot(I.dockX - x, I.dockZ - z) < r;
}
