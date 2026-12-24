import { FOE_AI } from "../data/foes";
import { hitShip, hostileTo, targetable, type HitFn } from "./combat";
import { angDiff, dcos, dsin, fwdX, fwdZ, heading, hypot, rightX, rightZ } from "./math";
import { avoidHeading, collide, steerToward } from "./ship";
import type { Arc, Beam, GameState, Ship } from "./state";

// Lối đánh riêng của địch. Chương 2–4: U Linh (hoá bóng), Cảm Tử (lao vào nổ), Bắn Tỉa (ngắm rồi bắn tia xuyên), Sửa Chữa (hồi máu đồng
// đội), Tàu Khiên (che tàu quanh nó). Chương 5–6: Tàu Rải Mìn (cắt mũi thả mìn), Tàu Xích Điện (đi cặp, kéo dây sét quét qua), Tàu Móc Kéo
// (phóng móc lôi lại), Pháo Hạm Lôi (nã sét đón đường từ xa). Tia năng lượng (rail, sweep, hook) và dây sét (Arc) dùng chung với boss.

/** Tàu phe địch còn sống (không tính khoang, trụ gắn trên boss). */
const mates = (state: GameState, s: Ship): Ship[] => state.ships.filter((o) => o !== s && o.faction === s.faction && o.alive && o.sinking === 0);

/** Lái ngang quanh mục tiêu ở cự ly cho trước (giữ xa để bắn tỉa, sửa chữa). */
export function keepAway(state: GameState, s: Ship, p: Ship, keep: number, dt: number, speed = 1): void {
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
        if (o.cls.ai === "mender" || o.ghost || o.invuln > 0 || hypot(o.x - s.x, o.z - s.z) > 45) continue;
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
    case "layer": {
      const L = FOE_AI.layer;
      if (!playerUp) return false;
      if (s.ai.step === 0) {
        s.ai.step = 1;
        s.ai.side = s.id % 2 ? 1 : -1;
        s.ai.t = L.every * 0.6;
      }
      // cắt ngang trước mũi tàu ta: tới điểm lệch bên này rồi đổi sang bên kia
      const ahead = L.ahead + p.v * 0.4;
      const tx = p.x + fwdX(p.a) * ahead + rightX(p.a) * s.ai.side * 5.5, tz = p.z + fwdZ(p.a) * ahead + rightZ(p.a) * s.ai.side * 5.5;
      if (hypot(tx - s.x, tz - s.z) < 2.6) s.ai.side = -s.ai.side;
      steerToward(state, s, avoidHeading(state, s, tx, tz), s.cls.maxSpeed, dt);
      s.ai.t -= dt;
      if (s.ai.t <= 0 && hypot(p.x - s.x, p.z - s.z) < L.reach && state.mines.filter((m) => m.ownerId === s.id).length < L.max) {
        s.ai.t = L.every;
        const back = s.cls.radius * 1.5, x = s.x - fwdX(s.a) * back, z = s.z - fwdZ(s.a) * back;
        state.mines.push({ id: state.nextId++, ownerId: s.id, faction: s.faction, x, z, age: 0, life: L.life, damage: L.damage * s.dmg, armorPen: L.armorPen, aoe: L.aoe, trigger: L.trigger, crit: 0 });
        state.events.push({ type: "fire", x, z, a: s.a + Math.PI, faction: s.faction, weaponId: "sea_mine" });
      }
      return fireOnly(state, s, dt);
    }
    case "chain":
      return stepChainer(state, s, p, playerUp, dt);
    case "hook": {
      const H = FOE_AI.hook;
      if (!playerUp) {
        s.ai.t = H.rest * 0.5;
        return false;
      }
      if (s.ai.step === 0) {
        s.ai.step = 1;
        s.ai.t = 1.5;
      }
      if (state.beams.some((b) => b.ownerId === s.id && b.warn > 0)) {
        steerToward(state, s, heading(p.x - s.x, p.z - s.z), 0, dt);
        return true;
      }
      // đang móc được: vừa lùi vừa bắn
      if (state.tethers.some((T) => T.from === s.id)) {
        keepAway(state, s, p, H.keep + 3, dt, 0.8);
        return fireOnly(state, s, dt);
      }
      s.ai.t -= dt;
      if (s.ai.t <= 0 && hypot(p.x - s.x, p.z - s.z) < H.range && !state.tethers.some((T) => T.to === p.id)) {
        s.ai.t = H.rest * (0.85 + state.rng.next() * 0.3);
        state.beams.push({
          id: state.nextId++, ownerId: s.id, faction: s.faction, kind: "hook", x: s.x, z: s.z, a: heading(p.x - s.x, p.z - s.z), len: H.length, w: H.width,
          warn: H.aim, warnTotal: H.aim, time: 0.2, spin: 0, damage: H.damage * s.dmg, armorPen: 6, tick: 0, fired: false,
        });
        state.events.push({ type: "aim", x: s.x, z: s.z });
        return true;
      }
      keepAway(state, s, p, H.keep, dt);
      return fireOnly(state, s, dt);
    }
    case "siege": {
      const S = FOE_AI.siege;
      if (!playerUp) {
        s.ai.t = S.rest * 0.5;
        return false;
      }
      if (s.ai.step === 0) {
        s.ai.step = 1;
        s.ai.t = 1.8;
      }
      s.ai.t -= dt;
      const d = hypot(p.x - s.x, p.z - s.z);
      if (s.ai.t <= 0 && d > S.min && d < S.range) {
        s.ai.t = S.rest * (0.85 + state.rng.next() * 0.3);
        // mỗi quả nhắm chỗ tàu ta sẽ tới đúng lúc nó rơi, nếu cứ chạy thẳng
        for (let i = 0; i < S.shots; i++) {
          const lead = p.v * (S.lead[i] ?? 1), q = S.scatter;
          state.strikes.push({
            id: state.nextId++, x: p.x + fwdX(p.a) * lead + state.rng.range(-q, q), z: p.z + fwdZ(p.a) * lead + state.rng.range(-q, q), t: 0, delay: S.delay + i * S.gap,
            r: S.radius, damage: S.damage * s.dmg, armorPen: S.armorPen, faction: s.faction, kind: "bolt",
          });
        }
        state.events.push({ type: "siege", x: s.x, z: s.z, a: heading(p.x - s.x, p.z - s.z) });
      }
      keepAway(state, s, p, S.keep, dt);
      return true;
    }
    case "twin":
    case "king":
      // boss tự lái trong core/bosses.ts
      return !!state.boss;
    default:
      return false;
  }
}

/** Tàu còn nổi và hiện hình (đầu dây sét, đầu dây móc). */
const upShip = (state: GameState, id: number): Ship | undefined => state.ships.find((o) => o.id === id && o.alive && o.sinking === 0 && !o.ghost && !o.hidden && o.invuln <= 0);

/**
 * Tàu Xích Điện: bắt cặp với chiếc lẻ gần nhất, bay song song hai bên một đường thẳng xuyên qua tàu ta rồi vòng lại; dây sét giữa hai chiếc quét
 * qua mọi thứ trên đường. Chiếc có id nhỏ giữ điểm ngắm chung. Một mình thì đánh như thường.
 */
function stepChainer(state: GameState, s: Ship, p: Ship, playerUp: boolean, dt: number): boolean {
  const C = FOE_AI.chain;
  let mate = upShip(state, s.ai.link);
  if (!mate || mate.ai.link !== s.id) {
    mate = undefined;
    s.ai.link = -1;
    let bd = Infinity;
    for (const o of mates(state, s)) {
      if (o.cls.ai !== "chain" || o.ai.link >= 0) continue;
      const d = hypot(o.x - s.x, o.z - s.z);
      if (d < bd) {
        bd = d;
        mate = o;
      }
    }
    if (mate) {
      s.ai.link = mate.id;
      mate.ai.link = s.id;
      s.ai.t = mate.ai.t = 0;
    }
  }
  if (!mate || !playerUp) return false;
  const lead = s.id < mate.id ? s : mate, cx = (s.x + mate.x) / 2, cz = (s.z + mate.z) / 2;
  if (s === lead) {
    s.ai.t -= dt;
    if (s.ai.t <= 0 || hypot(s.ai.tx - cx, s.ai.tz - cz) < 3) {
      // lượt quét mới: xuyên qua chỗ tàu ta sắp tới, đi quá thêm một đoạn
      const ax = p.x + fwdX(p.a) * p.v * 0.6, az = p.z + fwdZ(p.a) * p.v * 0.6, a = heading(ax - cx, az - cz), R = state.radius - 6;
      s.ai.tx = ax + dsin(a) * C.over;
      s.ai.tz = az + dcos(a) * C.over;
      const r = hypot(s.ai.tx, s.ai.tz);
      if (r > R) {
        s.ai.tx *= R / r;
        s.ai.tz *= R / r;
      }
      s.ai.t = hypot(s.ai.tx - cx, s.ai.tz - cz) / (s.cls.maxSpeed * 0.7) + 1;
    }
  }
  const a = heading(lead.ai.tx - cx, lead.ai.tz - cz), fx = fwdX(a), fz = fwdZ(a), rx = rightX(a), rz = rightZ(a);
  const k = (s.x - cx) * rx + (s.z - cz) * rz >= 0 ? 1 : -1;
  // giữ hàng ngang: chiếc đang vượt trước thì hãm bớt
  const front = (s.x - cx) * fx + (s.z - cz) * fz;
  steerToward(state, s, avoidHeading(state, s, cx + fx * 7 + rx * k * C.spread, cz + fz * 7 + rz * k * C.spread), s.cls.maxSpeed * (front > 0.4 ? 0.72 : 1), dt);
  if (s === lead && hypot(mate.x - s.x, mate.z - s.z) < C.range * 0.9 && !state.arcs.some((A) => A.a === s.id))
    state.arcs.push({ id: state.nextId++, a: s.id, b: mate.id, warn: C.warn, range: C.range, w: C.width, dps: C.dps * s.dmg, armorPen: C.armorPen, shock: C.shock, tick: 0 });
  return fireOnly(state, s, dt);
}

/** Tàu đã lái theo lối riêng nhưng vẫn tự bắn (gọi autoFire ở vòng ngoài). */
let fire: (state: GameState, s: Ship, dt: number) => number = () => 0;
export function bindFire(f: typeof fire): void {
  fire = f;
}
export function fireOnly(state: GameState, s: Ship, dt: number): boolean {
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

/** Tàu Rải Mìn bị hạ: mìn của nó đổi sang phe ta, nổ khi địch chạm vào. */
export function flipMines(state: GameState, s: Ship): void {
  let n = 0;
  for (const m of state.mines) {
    if (m.ownerId !== s.id) continue;
    m.faction = "player";
    m.ownerId = state.player.id;
    m.damage = FOE_AI.layer.backfire * state.foe.hp;
    m.age = Math.max(0, m.age - 4);
    state.events.push({ type: "mineFlip", x: m.x, z: m.z, n: ++n });
  }
}

const ARC_TICK = 0.2;

/** Dây sét giữa hai tàu: hết giờ báo trước thì chạm vào là trúng; một đầu mất hoặc quá xa thì đứt. */
export function stepArcs(state: GameState, dt: number, onHit: HitFn): void {
  if (!state.arcs.length) return;
  const keep: Arc[] = [];
  for (const A of state.arcs) {
    const a = upShip(state, A.a), b = upShip(state, A.b);
    if (!a || !b || hypot(a.x - b.x, a.z - b.z) > A.range) continue;
    keep.push(A);
    if (A.warn > 0) {
      A.warn -= dt;
      if (A.warn <= 0) state.events.push({ type: "arc", x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 });
      continue;
    }
    A.tick -= dt;
    if (A.tick > 0) continue;
    A.tick += ARC_TICK;
    const dx = b.x - a.x, dz = b.z - a.z, L = dx * dx + dz * dz || 1;
    for (const s of state.ships) {
      if (!targetable(s) || !hostileTo(state, a.faction, s)) continue;
      const k = Math.max(0, Math.min(1, ((s.x - a.x) * dx + (s.z - a.z) * dz) / L));
      if (hypot(s.x - a.x - dx * k, s.z - a.z - dz * k) > A.w / 2 + s.cls.radius * 0.6) continue;
      hitShip(state, s, A.dps * ARC_TICK, A.armorPen, 0, 0, A.shock ? [{ type: "shock", chance: A.shock, duration: 0.7, power: 1 }] : [], a.faction, s.x, s.z, onHit);
    }
  }
  state.arcs = keep;
}

/** Tàu phe ta đang tăng tốc (dây móc nào cũng đứt). */
const boosted = (state: GameState, s: Ship): boolean => (s === state.player ? state.windSurge > 0 || state.dash > 0 : s === state.ally && state.allySurge > 0);

/** Dây móc: lôi tàu ta về phía Tàu Móc Kéo; đứt khi hết giờ, tàu kéo nổ, ra quá xa hoặc tàu ta tăng tốc. */
export function stepTethers(state: GameState, dt: number): void {
  if (!state.tethers.length) return;
  const H = FOE_AI.hook;
  state.tethers = state.tethers.filter((T) => {
    const a = upShip(state, T.from), b = upShip(state, T.to);
    T.t -= dt;
    const d = a && b ? hypot(a.x - b.x, a.z - b.z) : 0;
    if (!a || !b || T.t <= 0 || d > H.snap || boosted(state, b)) {
      if (b) state.events.push({ type: "unhook", x: b.x, z: b.z });
      return false;
    }
    if (d > H.near) {
      const k = (H.pull * dt) / d;
      b.x += (a.x - b.x) * k;
      b.z += (a.z - b.z) * k;
      collide(state, b);
    }
    return true;
  });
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
      if (b.kind !== "sweep" && b.warn > (b.kind === "rail" ? FOE_AI.sniper.lock : FOE_AI.hook.lock)) {
        const p = nearestTarget(state, b);
        if (p) b.a += Math.max(-1.6 * dt, Math.min(1.6 * dt, angDiff(b.a, heading(p.x - b.x, p.z - b.z))));
      }
      if (b.warn > 0) {
        keep.push(b);
        continue;
      }
    }
    if (b.kind === "hook") {
      if (!b.fired) {
        b.fired = true;
        // móc trúng tàu đầu tiên trên đường
        let best: Ship | null = null, bd = b.len;
        for (const s of state.ships) {
          if (!targetable(s) || !hostileTo(state, b.faction, s) || !inBeam(b, s)) continue;
          const d = hypot(s.x - b.x, s.z - b.z);
          if (d < bd) {
            bd = d;
            best = s;
          }
        }
        state.events.push({ type: "hook", x: b.x, z: b.z, a: b.a, len: bd, hit: !!best });
        if (best) {
          hitShip(state, best, b.damage, b.armorPen, 0, 0, [], b.faction, best.x, best.z, onHit);
          if (!boosted(state, best)) state.tethers.push({ id: state.nextId++, from: o.id, to: best.id, t: FOE_AI.hook.hold });
        }
      }
    } else if (b.kind === "rail") {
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

