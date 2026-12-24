import { BALANCE } from "../data/balance";
import { HAZARD } from "../data/hazards";
import { inNebula } from "./hazard";
import { ringMult } from "./guard";
import { markMult } from "./crew";
import { KING } from "../data/foes";
import type { Faction, HardpointDef, StatusEffectType } from "../data/types";
import { CARD_RULES, ELEMENT_DURATION, SYNERGY } from "../data/upgrades";
import { WEAPON_LEVEL, WEAPONS } from "../data/weapons";
import { angDiff, dcos, DEG, dsin, fwdX, fwdZ, heading, hypot, rightX, rightZ } from "./math";
import type { GameState, Projectile, Ship, StatusRoll, Weapon } from "./state";

/** Phe nào bắn phe nào (theo phe). Tàu buôn lưu động chỉ thành mục tiêu khi người chơi cướp. */
export function hostileFaction(a: Faction, b: Faction): boolean {
  if (a === b) return false;
  if (a === "player") return b !== "trader";
  if (b === "player") return a === "navy" || a === "rival" || a === "monster";
  return false;
}

export function hostile(state: GameState, a: Ship, b: Ship): boolean {
  if (a.faction === "player" && b.faction === "trader") return !!state.happen.trader?.robbed;
  return hostileFaction(a.faction, b.faction);
}

export function hostileTo(state: GameState, f: Faction, b: Ship): boolean {
  if (f === "player" && b.faction === "trader") return !!state.happen.trader?.robbed;
  return hostileFaction(f, b.faction);
}

/** Vị trí thế giới của một vị trí lắp vũ khí. offset.x dương = mạn phải. */
export function hardpointWorld(s: Ship, h: HardpointDef): [number, number] {
  const [ox, oz] = h.offset;
  return [s.x + rightX(s.a) * ox + fwdX(s.a) * oz, s.z + rightZ(s.a) * ox + fwdZ(s.a) * oz];
}

/** Góc của điểm (x, z) so với mũi tàu, độ: 0 = mũi, +90 = mạn phải, -90 = mạn trái. */
export function relativeBearing(s: Ship, x: number, z: number): number {
  return -angDiff(s.a, heading(x - s.x, z - s.z)) / DEG;
}

function inArc(s: Ship, h: HardpointDef, x: number, z: number): boolean {
  if (h.arcDeg >= 360) return true;
  const rel = relativeBearing(s, x, z);
  let d = rel - h.bearingDeg;
  while (d > 180) d -= 360;
  while (d < -180) d += 360;
  return Math.abs(d) <= h.arcDeg / 2;
}

/** Có thể bị nhắm và trúng đạn không. */
export function targetable(o: Ship): boolean {
  return o.alive && o.sinking === 0 && !o.hidden && !o.ghost && o.invuln <= 0;
}

/** Chọn mục tiêu cho một vị trí: mục tiêu được đánh dấu trước, rồi gần nhất. */
function pickTarget(state: GameState, s: Ship, h: HardpointDef, range: number): Ship | null {
  const [hx, hz] = hardpointWorld(s, h);
  let best: Ship | null = null;
  let bestD = Infinity;
  for (const o of state.ships) {
    if (!targetable(o) || !hostile(state, s, o)) continue;
    const d = hypot(o.x - hx, o.z - hz);
    if (d > range + o.cls.radius) continue;
    if (!inArc(s, h, o.x, o.z)) continue;
    const focused = s.faction === "player" && state.focusId === o.id;
    // địch ưu tiên bắn ảo ảnh
    const score = focused || o.id === state.decoyId ? -1 : d;
    if (score < bestD) {
      bestD = score;
      best = o;
    }
  }
  return best;
}

/** Thông số bắn thực tế của một vũ khí: gốc + cấp vũ khí + thẻ + cộng hưởng tag + nội tại tàu. */
export interface FireParams {
  damage: number;
  rate: number;
  range: number;
  crit: number;
  aoe: number;
  statuses: StatusRoll[];
  vsSlowed: number;
}

const BASE_POWER: Record<StatusEffectType, number> = { burn: 0.03, breach: 1, torn_sails: 0.4, shock: 1 };

export function fireParams(state: GameState, s: Ship, wpn: Weapon, crowd = false): FireParams {
  const W = WEAPONS[wpn.weaponId]!;
  const fog = state.hazard.zones.length && inNebula(state, s.x, s.z) ? HAZARD.nebula.rangeMult : 1;
  const base: FireParams = {
    damage: W.damage * s.dmg,
    rate: 1,
    range: W.range * fog,
    crit: BALANCE.combat.critChance,
    aoe: W.aoe ?? 0,
    statuses: W.status ? [{ ...W.status, power: BASE_POWER[W.status.type] }] : [],
    vsSlowed: 0,
  };
  if (s.faction !== "player") return base;
  const m = state.mods, T = state.tags, lv = wpn.level - 1;
  const inn = s.cls.mods;
  let damage = W.damage * (1 + (inn?.damage ?? 0)) * (1 + m.damage) * (1 + WEAPON_LEVEL.damage * lv);
  if (T.blackpowder >= 4 && W.tags.includes("blackpowder")) damage *= 1 + SYNERGY.blackpowder.four.damage;
  let rate = (1 + (inn?.reload ?? 0)) * (1 + m.reload) * (1 + WEAPON_LEVEL.reload * lv);
  if (T.rapid >= 2) rate *= 1 + SYNERGY.rapid.two.reload;
  if (crowd) rate *= 1.15;
  const range = W.range * (1 + m.range + (s.cls.passive === "longRange" ? 0.15 : 0)) * fog;
  const crit = BALANCE.combat.critChance + m.crit + (T.rapid >= 4 ? SYNERGY.rapid.four.crit : 0);
  const dur = 1 + m.statusDur + (T.seaspirit >= 2 ? SYNERGY.seaspirit.two.statusDur : 0);
  const power = (t: StatusEffectType): number =>
    t === "burn" ? BASE_POWER.burn * (T.seaspirit >= 4 ? 1 + SYNERGY.seaspirit.four.burnDamage : 1) : t === "torn_sails" ? BASE_POWER.torn_sails + (T.control >= 2 ? SYNERGY.control.two.slow : 0) : BASE_POWER[t];
  const statuses: StatusRoll[] = [];
  if (W.status) statuses.push({ type: W.status.type, chance: W.status.chance, duration: W.status.duration * dur, power: power(W.status.type) });
  for (const [t, ch] of Object.entries(state.elements) as [StatusEffectType, number][])
    if (ch > 0) statuses.push({ type: t, chance: ch, duration: ELEMENT_DURATION[t] * dur, power: power(t) });
  const aoe = (W.aoe ?? 0) * (1 + m.aoe + (T.blackpowder >= 2 ? SYNERGY.blackpowder.two.aoe : 0));
  return { damage, rate, range, crit, aoe, statuses, vsSlowed: T.control >= 4 ? SYNERGY.control.four.vsSlowed : 0 };
}

/** Bắn một vũ khí vào mục tiêu, có tính trước vị trí (dẫn đường). */
function fireAt(state: GameState, s: Ship, h: HardpointDef, wpn: Weapon, t: Ship, fp: FireParams, dmgMult: number): void {
  const w = WEAPONS[wpn.weaponId];
  if (!w) return;
  const [hx, hz] = hardpointWorld(s, h);
  if (w.mine) {
    // thả mìn sau đuôi, dàn ngang
    for (let i = 0; i < w.mine.count; i++) {
      const off = (i - (w.mine.count - 1) / 2) * 0.9;
      state.mines.push({
        id: state.nextId++, ownerId: s.id, faction: s.faction,
        x: hx + rightX(s.a) * off, z: hz + rightZ(s.a) * off, age: 0, life: w.mine.life,
        damage: fp.damage * dmgMult, armorPen: w.armorPen, aoe: fp.aoe, trigger: w.mine.trigger, crit: fp.crit,
      });
    }
    state.events.push({ type: "fire", x: hx, z: hz, a: s.a + Math.PI, faction: s.faction, weaponId: wpn.weaponId });
    return;
  }
  const dist = hypot(t.x - hx, t.z - hz);
  const tt = dist / w.projectileSpeed;
  const px = t.x + fwdX(t.a) * t.v * tt * 0.85;
  const pz = t.z + fwdZ(t.a) * t.v * tt * 0.85;
  const base = heading(px - hx, pz - hz);
  const pd = hypot(px - hx, pz - hz);
  for (let i = 0; i < w.count; i++) {
    const spread = (w.count > 1 ? (i / (w.count - 1) - 0.5) * w.spreadDeg : 0) * DEG + state.rng.range(-1, 1) * w.spreadDeg * 0.25 * DEG;
    const a = base + spread;
    // đạn cầu vồng của địch: vòng đỏ báo trước điểm rơi để người chơi kịp né
    if (w.lob && s.faction !== "player") {
      const life = Math.max(0.4, pd / w.projectileSpeed);
      state.telegraphs.push({ id: state.nextId++, x: hx + dsin(a) * w.projectileSpeed * life, z: hz + dcos(a) * w.projectileSpeed * life, r: Math.max(1.2, fp.aoe), t: life, total: life });
    }
    state.projectiles.push({
      id: state.nextId++,
      ownerId: s.id,
      faction: s.faction,
      x: hx, z: hz,
      vx: dsin(a) * w.projectileSpeed,
      vz: dcos(a) * w.projectileSpeed,
      age: 0,
      // đạn vòng cầu rơi đúng điểm ngắm; đạn thẳng bay quá tầm một chút
      life: w.lob ? Math.max(0.4, pd / w.projectileSpeed) : (fp.range + 1) / w.projectileSpeed,
      damage: fp.damage * dmgMult,
      armorPen: w.armorPen,
      weaponId: wpn.weaponId,
      lob: !!w.lob,
      aoe: fp.aoe,
      crit: fp.crit,
      statuses: fp.statuses,
      vsSlowed: fp.vsSlowed,
    });
  }
  state.events.push({ type: "fire", x: hx, z: hz, a: base, faction: s.faction, weaponId: wpn.weaponId });
}

/** Cập nhật hồi chiêu và cho mọi vũ khí có mục tiêu tự bắn. force = bắn ngay (Loạt pháo tập trung). */
export function autoFire(state: GameState, s: Ship, dt: number, force = false, dmgMult = 1): number {
  let shots = 0;
  const shocked = s.statuses.some((st) => st.type === "shock");
  const burning = s.statuses.some((st) => st.type === "burn");
  // nội tại Tàu Lướt: +15% tốc độ bắn khi có từ 2 địch trong 7 đơn vị
  const crowd = s === state.player && s.cls.passive === "crowdFire" && state.ships.filter((o) => targetable(o) && hostile(state, s, o) && hypot(o.x - s.x, o.z - s.z) < 7).length >= 2;
  for (const wpn of s.weapons) {
    const h = s.cls.hardpoints.find((hp) => hp.id === wpn.hardpointId);
    const w = WEAPONS[wpn.weaponId];
    if (!h || !w) continue;
    const fp = fireParams(state, s, wpn, crowd);
    if (s === state.player && state.anchor > 0) fp.rate *= BALANCE.skills.anchor.rate;
    if (s === state.player && state.rush) fp.rate *= 1 + state.rush.v;
    wpn.cooldown -= dt * (shocked ? 0 : fp.rate);
    const t = pickTarget(state, s, h, fp.range);
    wpn.hasTarget = !!t;
    wpn.targetId = t ? t.id : -1;
    if (t && (wpn.cooldown <= 0 || force)) {
      fireAt(state, s, h, wpn, t, fp, dmgMult);
      wpn.cooldown = w.cooldown * (burning ? 1.2 : 1);
      shots++;
    }
  }
  return shots;
}

/** Sát thương theo công thức giáp phi tuyến trong GDD. */
export function computeDamage(state: GameState, base: number, armorPen: number, target: Ship, critChance: number = BALANCE.combat.critChance): { dmg: number; crit: boolean } {
  const breach = Math.min(2, target.statuses.filter((st) => st.type === "breach").length);
  const armorEff = Math.max(0, target.cls.armor * (1 - 0.3 * breach) - armorPen);
  const crit = state.rng.next() < critChance;
  const dmg = base * (100 / (100 + armorEff)) * (crit ? BALANCE.combat.critMult : 1);
  return { dmg, crit };
}

/** Gắn trạng thái theo tỉ lệ. Thủng vỏ cộng dồn tối đa 2 tầng; Tê liệt lan sang 1 địch gần. */
export function applyStatuses(state: GameState, target: Ship, rolls: StatusRoll[], attacker: Faction, chain = true): void {
  for (const r of rolls) {
    if (state.rng.next() >= r.chance) continue;
    const same = target.statuses.filter((st) => st.type === r.type);
    if (r.type === "breach" && same.length < 2) target.statuses.push({ type: r.type, time: r.duration, power: r.power });
    else if (same.length) for (const st of same) (st.time = Math.max(st.time, r.duration)), (st.power = Math.max(st.power, r.power));
    else target.statuses.push({ type: r.type, time: r.duration, power: r.power });
    if (r.type === "shock" && chain) {
      let best: Ship | null = null, bd = CARD_RULES.shockChainRange;
      for (const o of state.ships) {
        if (o === target || !targetable(o) || !hostileTo(state, attacker, o)) continue;
        const d = hypot(o.x - target.x, o.z - target.z);
        if (d < bd) {
          bd = d;
          best = o;
        }
      }
      if (best) applyStatuses(state, best, [{ ...r, chance: 1 }], attacker, false);
    }
  }
}

export type HitFn = (target: Ship, dmg: number, faction: Faction) => void;

/** (fromX, fromZ): chỗ đòn đánh tới, để tính vành khiên của Vua Bão (mặc định là chỗ trúng; đòn nổ lan thì là tâm nổ). */
export function hitShip(state: GameState, s: Ship, base: number, pen: number, crit: number, vsSlowed: number, rolls: StatusRoll[], faction: Faction, x: number, z: number, onHit: HitFn, fromX = x, fromZ = z): void {
  const slowed = s.statuses.some((st) => st.type === "torn_sails");
  const ring = ringMult(state, s, fromX, fromZ);
  const r = computeDamage(state, base * ring * (slowed ? 1 + vsSlowed : 1) * (faction === "player" ? markMult(state, s) : 1), pen, s, crit);
  if (ring < 1) state.events.push({ type: "shield", shipId: s.id, x, z, what: "ring" });
  else applyStatuses(state, s, rolls, faction);
  state.events.push({ type: "hit", x, z, shipId: s.id, damage: Math.round(r.dmg), crit: r.crit, faction });
  onHit(s, r.dmg, faction);
}

/** Nổ lan: trúng mọi tàu thù địch trong bán kính (trừ tàu đã trúng trực tiếp). */
export function explode(state: GameState, x: number, z: number, r: number, base: number, pen: number, crit: number, rolls: StatusRoll[], faction: Faction, skip: number, onHit: HitFn): void {
  state.events.push({ type: "boom", x, z, r, faction });
  for (const s of state.ships) {
    if (s.id === skip || !targetable(s) || !hostileTo(state, faction, s)) continue;
    if (hypot(s.x - x, s.z - z) < r + s.cls.radius * 0.5) hitShip(state, s, base, pen, crit, 0, rolls, faction, s.x, s.z, onHit, x, z);
  }
}

/** Hỏa tiễn tự dẫn: xoay dần về phía địch gần nhất. */
function steerHoming(state: GameState, p: Projectile, dt: number): void {
  let best: Ship | null = null, bd = 18;
  for (const s of state.ships) {
    if (!targetable(s) || !hostileTo(state, p.faction, s)) continue;
    const d = hypot(s.x - p.x, s.z - p.z);
    if (d < bd) {
      bd = d;
      best = s;
    }
  }
  if (!best || p.age < 0.25) return;
  const a = heading(p.vx, p.vz), v = hypot(p.vx, p.vz), turn = (p.homing ?? 0) * dt;
  const na = a + Math.max(-turn, Math.min(turn, angDiff(a, heading(best.x - p.x, best.z - p.z))));
  p.vx = dsin(na) * v;
  p.vz = dcos(na) * v;
}

/** Bay đạn, kiểm tra trúng. onHit được gọi khi đạn trúng tàu. */
export function stepProjectiles(state: GameState, dt: number, onHit: HitFn): void {
  const R = BALANCE.combat.hitRadius;
  for (let i = state.projectiles.length - 1; i >= 0; i--) {
    const p = state.projectiles[i]!;
    p.age += dt;
    if (p.homing) steerHoming(state, p, dt);
    p.x += p.vx * dt;
    p.z += p.vz * dt;
    let done = false;
    if (!p.lob && p.age > 0.08) {
      for (const s of state.ships) {
        if (s.id === p.ownerId || !targetable(s) || !hostileTo(state, p.faction, s)) continue;
        // phía vành khiên còn kín thì đạn nổ ngay trên vành
        const d = hypot(s.x - p.x, s.z - p.z);
        if (d < R + s.cls.radius * 0.4 || (d < KING.ring.radius && ringMult(state, s, p.x, p.z) < 1)) {
          hitShip(state, s, p.damage, p.armorPen, p.crit, p.vsSlowed, p.statuses, p.faction, p.x, p.z, onHit);
          // Khiên đồng: bật một phần đạn về phía kẻ bắn
          const W = BALANCE.skills.bulwark;
          if (s === state.player && state.bulwark > 0 && !p.aoe && state.rng.next() < W.reflect)
            state.projectiles.push({ ...p, id: state.nextId++, ownerId: s.id, faction: "player", vx: -p.vx * 1.2, vz: -p.vz * 1.2, age: 0, life: 1.4, damage: p.damage * W.reflectDamage * (1 + state.mods.damage), statuses: [] });
          if (p.aoe > 0) explode(state, p.x, p.z, p.aoe, p.damage * 0.6, p.armorPen, p.crit, p.statuses, p.faction, s.id, onHit);
          done = true;
          break;
        }
      }
    }
    if (!done && p.age >= p.life) {
      if (p.lob) explode(state, p.x, p.z, p.aoe, p.damage, p.armorPen, p.crit, p.statuses, p.faction, -1, onHit);
      else state.events.push({ type: "splash", x: p.x, z: p.z });
      done = true;
    }
    if (done) state.projectiles.splice(i, 1);
  }
}

/** Mìn nổi: sau 0,6 giây mới kích hoạt; địch lại gần thì nổ lan; hết giờ thì chìm. */
export function stepMines(state: GameState, dt: number, onHit: HitFn): void {
  for (let i = state.mines.length - 1; i >= 0; i--) {
    const m = state.mines[i]!;
    m.age += dt;
    let boom = false;
    if (m.age > 0.6)
      for (const s of state.ships) {
        if (!targetable(s) || !hostileTo(state, m.faction, s)) continue;
        if (hypot(s.x - m.x, s.z - m.z) < m.trigger + s.cls.radius * 0.5) {
          boom = true;
          break;
        }
      }
    if (boom) explode(state, m.x, m.z, m.aoe, m.damage, m.armorPen, m.crit, m.burn ? [{ type: "burn", chance: 1, duration: m.burn, power: 0.03 }] : [], m.faction, -1, onHit);
    if (boom || m.age >= m.life) state.mines.splice(i, 1);
  }
}

/** Hệ số cho sát thương ghi bằng số cố định mức chương 1 (hiểm họa, cháy, đâm đá): tàu nào cũng mất phần máu như ở chương 1. */
export const foeMult = (state: GameState, s: Ship): number => (s.faction === "player" ? state.foe.dmg : state.foe.hp);

/** Máu tối đa tính vào Cháy (mức chương 1): boss không tan chảy vì một mồi lửa. */
const BURN_CAP = 400;

export function stepStatuses(state: GameState, s: Ship, dt: number): void {
  for (let i = s.statuses.length - 1; i >= 0; i--) {
    const st = s.statuses[i]!;
    // Cháy: % máu mỗi giây; trần lớn theo màn như máu tàu, nên lối chơi đốt phá không yếu dần về cuối
    if (st.type === "burn") s.hp -= Math.min(s.cls.maxHp, BURN_CAP * foeMult(state, s)) * st.power * dt;
    st.time -= dt;
    if (st.time <= 0) s.statuses.splice(i, 1);
  }
  s.hitFlash = Math.max(0, s.hitFlash - dt);
}
