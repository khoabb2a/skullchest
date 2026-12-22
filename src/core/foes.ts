import { FOE_AI } from "../data/foes";
import { hitShip, hostileTo, targetable, type HitFn } from "./combat";
import { angDiff, dcos, dsin, heading, hypot } from "./math";
import { avoidHeading, steerToward } from "./ship";
import type { Beam, GameState, Ship } from "./state";

// Lối đánh riêng của địch chương 2–4: U Linh (hoá bóng), Cảm Tử (lao vào nổ), Bắn Tỉa (ngắm rồi bắn tia xuyên),
// Sửa Chữa (hồi máu đồng đội), Tàu Khiên (che tàu quanh nó). Tia năng lượng (rail, sweep) dùng chung với boss.

/** Tàu phe địch còn sống (không tính khoang, trụ gắn trên boss). */
const mates = (state: GameState, s: Ship): Ship[] => state.ships.filter((o) => o !== s && o.faction === s.faction && o.alive && o.sinking === 0);

/** Lái ngang quanh mục tiêu ở cự ly cho trước (giữ xa để bắn tỉa, sửa chữa). */
function keepAway(state: GameState, s: Ship, p: Ship, keep: number, dt: number, speed = 1): void {
  const dx = s.x - p.x, dz = s.z - p.z, d = hypot(dx, dz) || 1;
  const nx = dx / d, nz = dz / d;
  // xa quá thì tiến lại, gần quá thì lùi, đúng cự ly thì chạy vòng
  const k = d < keep - 1.5 ? 1 : d > keep + 2 ? -1 : 0;
  // sát mép bản đồ thì vòng vào trong
  const edge = hypot(s.x, s.z) > state.radius - 8 ? 1 : 0;
  const tx = s.x + (nx * k * 1.2 - nz * s.ai.side * (k ? 0.5 : 1) - (edge * s.x) / state.radius) * 8;
  const tz = s.z + (nz * k * 1.2 + nx * s.ai.side * (k ? 0.5 : 1) - (edge * s.z) / state.radius) * 8;
  if (edge && s.ai.t > 0 && state.rng.next() < dt * 0.8) s.ai.side = -s.ai.side;
  steerToward(state, s, avoidHeading(state, s, tx, tz), s.cls.maxSpeed * speed, dt);
}

/** Lối đánh riêng; trả về true nếu đã lái xong (không chạy AI thường). */
export function stepFoe(state: GameState, s: Ship, p: Ship, playerUp: boolean, dt: number): boolean {
  switch (s.cls.ai) {
    case "blink": {
      const B = FOE_AI.blink;
      s.ai.t -= dt;
      if (s.ai.t <= 0) {
        s.ghost = !s.ghost;
        s.ai.t = s.ghost ? B.ghost : B.solid * (s.ai.step++ ? 1 : 0.5 + state.rng.next() * 0.5);
        if (s.ghost) state.events.push({ type: "bossFade", x: s.x, z: s.z });
      }
      if (!s.ghost || !playerUp) return false;
      // là bóng: vụt qua phía bên kia tàu ta
      const a = heading(p.x - s.x, p.z - s.z);
      steerToward(state, s, avoidHeading(state, s, p.x + dsin(a) * 7, p.z + dcos(a) * 7), s.cls.maxSpeed, dt);
      s.x += dsin(s.a) * s.v * (B.speed - 1) * dt;
      s.z += dcos(s.a) * s.v * (B.speed - 1) * dt;
      return true;
    }
    case "charge": {
      const C = FOE_AI.charge;
      if (s.ai.step === 1) {
        s.ai.t -= dt;
        steerToward(state, s, s.a, s.cls.maxSpeed * 0.45, dt);
        const g = state.telegraphs.find((x) => x.id === s.ai.link);
        if (g) {
          g.x = s.x;
          g.z = s.z;
        }
        if (s.ai.t <= 0) {
          s.ai.step = 2;
          s.hp = 0;
        }
        return true;
      }
      if (!playerUp) return false;
      const d = hypot(p.x - s.x, p.z - s.z);
      if (d < C.arm + p.cls.radius) {
        s.ai.step = 1;
        s.ai.t = C.fuse;
        s.ai.link = state.nextId++;
        state.telegraphs.push({ id: s.ai.link, x: s.x, z: s.z, r: C.radius, t: C.fuse, total: C.fuse });
        state.events.push({ type: "aim", x: s.x, z: s.z });
        return true;
      }
      // đón đầu hướng chạy của tàu ta
      const lead = Math.min(1.4, d / 9);
      steerToward(state, s, avoidHeading(state, s, p.x + dsin(p.a) * p.v * lead, p.z + dcos(p.a) * p.v * lead), s.cls.maxSpeed, dt);
      return true;
    }
    case "sniper": {
      const S = FOE_AI.sniper;
      if (!playerUp) {
        s.ai.t = S.rest * 0.5;
        return false;
      }
      const aiming = state.beams.find((b) => b.ownerId === s.id && b.warn > 0);
      if (aiming) {
        steerToward(state, s, heading(p.x - s.x, p.z - s.z), 0, dt);
        return true;
      }
      s.ai.t -= dt;
      const d = hypot(p.x - s.x, p.z - s.z);
      if (s.ai.t <= 0 && d < S.range) {
        s.ai.t = S.rest * (0.85 + state.rng.next() * 0.3);
        state.beams.push({
          id: state.nextId++, ownerId: s.id, faction: s.faction, kind: "rail", x: s.x, z: s.z, a: heading(p.x - s.x, p.z - s.z), len: S.length, w: S.width,
          warn: S.aim, warnTotal: S.aim, time: 0.22, spin: 0, damage: S.damage * s.dmg, armorPen: S.armorPen, tick: 0, fired: false,
        });
        state.events.push({ type: "aim", x: s.x, z: s.z });
        return true;
      }
      keepAway(state, s, p, S.keep, dt);
      return true;
    }
    case "mender": {
      const M = FOE_AI.mender;
      let best: Ship | null = null, worst = 0.985;
      for (const o of mates(state, s)) {
        if (o.cls.ai === "mender" || o.ghost || hypot(o.x - s.x, o.z - s.z) > 45) continue;
        const f = o.hp / o.cls.maxHp;
        if (f < worst) {
          worst = f;
          best = o;
        }
      }
      s.ai.link = -1;
      if (best) {
        const d = hypot(best.x - s.x, best.z - s.z);
        if (d < M.range + best.cls.radius) {
          const big = best.cls.boss || best.cls.carrier || best.attach || best.cls.maxSpeed === 0;
          best.hp = Math.min(best.cls.maxHp, best.hp + best.cls.maxHp * (big ? M.healBig : M.heal) * dt);
          s.ai.link = best.id;
        }
        // nấp phía sau tàu đang sửa, xa tàu ta
        const a = heading(best.x - p.x, best.z - p.z);
        const tx = best.x + dsin(a) * M.keep, tz = best.z + dcos(a) * M.keep;
        steerToward(state, s, avoidHeading(state, s, tx, tz), hypot(tx - s.x, tz - s.z) < 1.5 ? 0.5 : s.cls.maxSpeed, dt);
      } else if (playerUp) keepAway(state, s, p, 11, dt, 0.8);
      else return false;
      return fireOnly(state, s, dt);
    }
    case "warden": {
      // bám giữa đám tàu mình che; một mình thì đánh như thường
      let cx = 0, cz = 0, n = 0;
      for (const o of mates(state, s)) {
        if (o.cls.ai === "warden" || o.attach || hypot(o.x - s.x, o.z - s.z) > 40) continue;
        cx += o.x;
        cz += o.z;
        n++;
      }
      if (!n || !playerUp) return false;
      cx /= n;
      cz /= n;
      // đứng chếch về phía tàu ta để che đạn
      const a = heading(p.x - cx, p.z - cz);
      steerToward(state, s, avoidHeading(state, s, cx + dsin(a) * 2.2, cz + dcos(a) * 2.2), s.cls.maxSpeed, dt);
      return fireOnly(state, s, dt);
    }
    default:
      return false;
  }
}

/** Tàu đã lái theo lối riêng nhưng vẫn tự bắn (gọi autoFire ở vòng ngoài). */
let fire: (state: GameState, s: Ship, dt: number) => number = () => 0;
export function bindFire(f: typeof fire): void {
  fire = f;
}
function fireOnly(state: GameState, s: Ship, dt: number): boolean {
  fire(state, s, dt);
  return true;
}

/** Phần sát thương lọt qua khi tàu đang được Tàu Khiên che. */
export function wardenMult(state: GameState, s: Ship): number {
  if (s.faction === "player" || s.cls.ai === "warden") return 1;
  const W = FOE_AI.warden;
  for (const o of state.ships) if (o.cls.ai === "warden" && o.alive && o.sinking === 0 && o.faction === s.faction && hypot(o.x - s.x, o.z - s.z) < W.radius + s.cls.radius * 0.5) return W.mult;
  return 1;
}

/** Cảm Tử nổ: tự châm ngòi thì nổ trúng ta; bị bắn hạ trước đó thì nổ ngược vào phe nó. */
export function bomberBlast(state: GameState, s: Ship): void {
  const C = FOE_AI.charge, own = s.ai.step === 2;
  const i = state.telegraphs.findIndex((g) => g.id === s.ai.link);
  if (i >= 0) state.telegraphs.splice(i, 1);
  state.strikes.push({ id: state.nextId++, x: s.x, z: s.z, t: 0, delay: 0.01, r: C.radius, damage: own ? C.damage * s.dmg : C.backfire * state.foe.hp, armorPen: 10, faction: own ? s.faction : "player", kind: "blast" });
}

/** Tàu này có nằm trong đường tia không (khoảng cách tới đoạn thẳng). */
function inBeam(b: Beam, o: Ship): boolean {
  const dx = o.x - b.x, dz = o.z - b.z, fx = dsin(b.a), fz = dcos(b.a);
  const along = dx * fx + dz * fz;
  if (along < 0 || along > b.len) return false;
  return Math.abs(dx * fz - dz * fx) < b.w / 2 + o.cls.radius * 0.6;
}

const SWEEP_TICK = 0.2;

export function stepBeams(state: GameState, dt: number, onHit: HitFn): void {
  if (!state.beams.length) return;
  const keep: Beam[] = [];
  for (const b of state.beams) {
    const o = state.ships.find((s) => s.id === b.ownerId);
    if (!o || !o.alive || o.sinking > 0) continue;
    b.x = o.x;
    b.z = o.z;
    if (b.warn > 0) {
      b.warn -= dt;
      if (b.kind === "rail" && b.warn > FOE_AI.sniper.lock) {
        const p = nearestTarget(state, b);
        if (p) b.a += Math.max(-1.6 * dt, Math.min(1.6 * dt, angDiff(b.a, heading(p.x - b.x, p.z - b.z))));
      }
      if (b.warn > 0) {
        keep.push(b);
        continue;
      }
    }
    if (b.kind === "rail") {
      if (!b.fired) {
        b.fired = true;
        let hit = false;
        for (const s of state.ships) {
          if (!targetable(s) || !hostileTo(state, b.faction, s) || !inBeam(b, s)) continue;
          hitShip(state, s, b.damage, b.armorPen, 0, 0, [], b.faction, s.x, s.z, onHit);
          hit = true;
        }
        state.events.push({ type: "rail", x: b.x, z: b.z, a: b.a, len: b.len, hit });
      }
    } else {
      if (!b.fired) {
        b.fired = true;
        state.events.push({ type: "sweep", x: b.x, z: b.z });
      }
      b.a += b.spin * dt;
      b.tick -= dt;
      if (b.tick <= 0) {
        b.tick += SWEEP_TICK;
        for (const s of state.ships) {
          if (!targetable(s) || !hostileTo(state, b.faction, s) || !inBeam(b, s)) continue;
          hitShip(state, s, b.damage * SWEEP_TICK, b.armorPen, 0, 0, [], b.faction, s.x, s.z, onHit);
        }
      }
    }
    b.time -= dt;
    if (b.time > 0) keep.push(b);
  }
  state.beams = keep;
}

function nearestTarget(state: GameState, b: Beam): Ship | null {
  let best: Ship | null = null, bd = Infinity;
  for (const s of state.ships) {
    if (s.faction !== "player" || !targetable(s)) continue;
    const d = hypot(s.x - b.x, s.z - b.z);
    if (d < bd) {
      bd = d;
      best = s;
    }
  }
  return best;
}

