import { BALANCE } from "../data/balance";
import { ULT, type UltId } from "../data/ultimates";
import { damageShip } from "./actions";
import { explode, hitShip, hostile, hostileTo, targetable, type HitFn } from "./combat";
import { collectLoot } from "./game";
import { hazardBlast } from "./hazard";
import type { GameState, Ship, UltState } from "./state";
import { dcos, dsin, hypot } from "./math";

// Tuyệt kỹ: thanh năng lượng nạp bằng giao tranh (sát thương gây ra, tàu địch bị hạ, hàng chở về), đầy thì dùng một lần.
// Kích hoạt là hành động ngoài bước (main.ts gọi qua act() và ghi "ult" vào nhật ký trận) nên chạy lại khớp.

/** Người dùng tuyệt kỹ: tàu ta, và tàu đồng đội khi chơi chung (mỗi tàu một thanh năng lượng riêng). */
interface Caster {
  ship: Ship;
  U: UltState;
  id: UltId;
}

function casters(state: GameState): Caster[] {
  const out: Caster[] = [];
  if (state.baseCls.ultimate) out.push({ ship: state.player, U: state.ult, id: state.baseCls.ultimate });
  if (state.ally?.cls.ultimate) out.push({ ship: state.ally, U: state.allyUlt, id: state.ally.cls.ultimate });
  return out;
}

/** Hàm trúng đạn chung: đạn phe ta nạp năng lượng theo sát thương gây ra. */
export function hitter(state: GameState): HitFn {
  return (target, dmg, faction) => {
    if (faction === "player" && target.faction !== "player" && target.alive && target.sinking === 0 && target.invuln <= 0) chargeUlt(state, (dmg * ULT.perDamage) / state.foe.ult);
    damageShip(state, target, dmg);
  };
}

export function chargeUlt(state: GameState, amount: number): void {
  for (const { ship, U } of casters(state)) {
    if (U.time > 0 || U.charge >= ULT.max) continue;
    U.charge = Math.min(ULT.max, U.charge + amount * (1 + state.mods.ultCharge));
    if (U.charge >= ULT.max) state.events.push({ type: "ultReady", ally: ship === state.ally });
  }
}

/** Tàu bị hạ: nạp theo tàu địch của người chơi (tàu lớn gấp 3; so bằng máu gốc, chưa nhân theo màn). */
export function chargeKill(state: GameState, s: Ship): void {
  if (s.faction === "player" || !hostileTo(state, "player", s)) return;
  chargeUlt(state, ULT.perKill * (s.cls.maxHp >= 1000 * state.foe.hp ? 3 : 1));
}

const power = (state: GameState): number => (1 + state.mods.damage) * (1 + state.mods.ultPower);
const crit = (state: GameState): number => BALANCE.combat.critChance + state.mods.crit;

/** Mục tiêu: tàu đánh dấu nếu trong tầm, không thì tàu thù gần nhất (bỏ qua tàu bị loại bởi skip). */
function nearestFoe(state: GameState, x: number, z: number, range: number, skip?: (o: Ship) => boolean): Ship | null {
  const p = state.player;
  let best: Ship | null = null, bd = range;
  for (const o of state.ships) {
    if (!targetable(o) || !hostile(state, p, o) || skip?.(o)) continue;
    const d = hypot(o.x - x, o.z - z);
    if (!skip && state.focusId === o.id && d <= range) return o;
    if (d < bd) {
      bd = d;
      best = o;
    }
  }
  return best;
}

export function useUltimate(state: GameState, ally = false): boolean {
  const c = casters(state).find((o) => (o.ship === state.ally) === ally);
  if (!c) return false;
  const { ship: p, U, id } = c;
  if (state.over || !p.alive || p.sinking > 0 || U.charge < ULT.max || U.time > 0) return false;
  const stretch = 1 + state.mods.ultTime;
  let ex = p.x, ez = p.z;
  const pts: number[] = [];
  if (id === "chain") {
    const C = ULT.chain, onHit = hitter(state), hits = new Map<number, number>();
    let cur = nearestFoe(state, p.x, p.z, C.range);
    if (!cur) return false;
    pts.push(p.x, p.z);
    let dmg = C.damage * power(state);
    const n = C.targets + Math.floor(state.mods.ultTime * ULT.chainPerTime);
    for (let i = 0; i < n && cur; i++) {
      hits.set(cur.id, (hits.get(cur.id) ?? 0) + 1);
      pts.push(cur.x, cur.z);
      hitShip(state, cur, dmg, C.armorPen, crit(state), 0, [], "player", cur.x, cur.z, onHit);
      cur.statuses = cur.statuses.filter((st) => st.type !== "shock");
      cur.statuses.push({ type: "shock", time: C.stun * (1 + state.mods.statusDur), power: 1 });
      dmg *= C.falloff;
      // nhảy sang tàu chưa trúng gần nhất; hết tàu mới thì dội lại tàu cũ (không trúng một tàu quá maxHits lần, không dội tại chỗ)
      const from: Ship = cur;
      cur = nearestFoe(state, from.x, from.z, C.jump, (o) => hits.has(o.id)) ?? nearestFoe(state, from.x, from.z, C.jump, (o) => o === from || (hits.get(o.id) ?? 0) >= C.maxHits) ?? ((hits.get(from.id) ?? 0) < C.maxHits ? from : null);
    }
    U.time = 0.35;
  } else if (id === "beam") {
    U.time = ULT.beam.duration * stretch;
    U.tick = 0;
  } else if (id === "meteor") {
    const t = nearestFoe(state, p.x, p.z, ULT.meteor.range);
    if (!t) return false;
    U.x = ex = t.x;
    U.z = ez = t.z;
    U.target = t.id;
    U.left = Math.round(ULT.meteor.count * stretch);
    U.time = ULT.meteor.duration * stretch;
    U.tick = 0;
  } else {
    U.x = ex = p.x + dsin(p.a) * ULT.hole.ahead;
    U.z = ez = p.z + dcos(p.a) * ULT.hole.ahead;
    U.time = ULT.hole.duration * stretch;
    U.tick = 0;
  }
  U.charge = 0;
  U.used++;
  state.events.push({ type: "ult", ult: id, x: ex, z: ez, pts, ally });
  return true;
}

/** Tàu không bị Hố Đen kéo: quái, tháp, tàu lớn (Đô đốc, tàu chỉ huy, boss). */
const anchored = (o: Ship): boolean => o.faction === "monster" || o.cls.model === "tower" || o.cls.radius >= 1.2;

export function stepUltimate(state: GameState, dt: number, onHit: HitFn): void {
  for (const c of casters(state)) stepCaster(state, c, dt, onHit);
}

function stepCaster(state: GameState, c: Caster, dt: number, onHit: HitFn): void {
  const { U, id, ship: p } = c;
  if (U.time <= 0) return;
  if (!p.alive || p.sinking > 0) {
    U.time = 0;
    return;
  }
  U.time = Math.max(0, U.time - dt);
  const pw = power(state);
  if (id === "beam") {
    const B = ULT.beam;
    U.tick -= dt;
    if (U.tick > 0) return;
    U.tick += B.tick;
    const fx = dsin(p.a), fz = dcos(p.a);
    const x0 = p.x + fx * p.cls.radius, z0 = p.z + fz * p.cls.radius;
    for (const o of state.ships) {
      if (!targetable(o) || !hostile(state, p, o)) continue;
      const rx = o.x - x0, rz = o.z - z0, along = rx * fx + rz * fz;
      if (along < -o.cls.radius || along > B.length + o.cls.radius) continue;
      if (Math.abs(rx * fz - rz * fx) > B.width / 2 + o.cls.radius * 0.7) continue;
      hitShip(state, o, B.dps * B.tick * pw, B.armorPen, crit(state), 0, [], "player", o.x, o.z, onHit);
    }
  } else if (id === "meteor") {
    const M = ULT.meteor, every = (M.duration * (1 + state.mods.ultTime)) / Math.max(1, Math.round(M.count * (1 + state.mods.ultTime)));
    U.tick -= dt;
    while (U.left > 0 && U.tick <= 0) {
      U.tick += every;
      const t = state.ships.find((o) => o.id === U.target && targetable(o));
      if (t) {
        U.x = t.x;
        U.z = t.z;
      }
      const a = state.rng.range(0, Math.PI * 2), r = U.left === 1 ? 0 : state.rng.range(0, M.spread);
      state.strikes.push({ id: state.nextId++, x: U.x + dcos(a) * r, z: U.z + dsin(a) * r, t: 0, delay: M.fall, r: M.aoe, damage: M.damage * pw, armorPen: M.armorPen, faction: "player", kind: "meteor" });
      U.left--;
    }
  } else if (id === "hole") {
    const H = ULT.hole;
    for (const o of state.ships) {
      if (!targetable(o) || !hostile(state, p, o) || anchored(o)) continue;
      const dx = U.x - o.x, dz = U.z - o.z, d = hypot(dx, dz);
      if (d > H.radius || d < 0.35) continue;
      const k = (H.pull * (1 - d / H.radius) * dt) / d;
      o.x += dx * k;
      o.z += dz * k;
    }
    U.tick -= dt;
    if (U.tick <= 0) {
      U.tick += H.tick;
      for (const o of state.ships) {
        if (!targetable(o) || !hostile(state, p, o)) continue;
        if (hypot(o.x - U.x, o.z - U.z) < H.radius * 0.6 + o.cls.radius * 0.5) hitShip(state, o, H.dps * H.tick * pw, H.armorPen, crit(state), 0, [], "player", o.x, o.z, onHit);
      }
    }
    for (let i = state.loot.length - 1; i >= 0; i--) {
      const L = state.loot[i]!;
      const dx = U.x - L.x, dz = U.z - L.z, d = hypot(dx, dz);
      if (d > H.lootRadius) continue;
      if (d < H.collect) {
        if (collectLoot(state, i)) continue;
      } else {
        const k = Math.min(1, (H.lootPull * dt) / d);
        L.x += dx * k;
        L.z += dz * k;
      }
    }
  }
}

/** Đòn từ trên trời (thiên thạch): rơi sau `delay` giây rồi nổ lan. */
export function stepStrikes(state: GameState, dt: number, onHit: HitFn): void {
  if (!state.strikes.length) return;
  let landed = false;
  for (const s of state.strikes) {
    s.t += dt;
    if (s.t >= s.delay) landed = true;
  }
  if (!landed) return;
  const keep = [];
  for (const s of state.strikes) {
    if (s.t < s.delay) {
      keep.push(s);
      continue;
    }
    state.events.push({ type: "strike", x: s.x, z: s.z, r: s.r, kind: s.kind });
    if (s.hazard) hazardBlast(state, s.x, s.z, s.r, s.damage, s.armorPen, onHit);
    else explode(state, s.x, s.z, s.r, s.damage, s.armorPen, crit(state), [], s.faction, -1, onHit);
  }
  state.strikes = keep;
}
