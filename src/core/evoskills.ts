import { BALANCE } from "../data/balance";
import { applyStatuses, hostile, targetable } from "./combat";
import { dropLoot } from "./actions";
import { dcos, DEG, dsin, fwdX, fwdZ, heading, hypot, rightX, rightZ } from "./math";
import { createShip } from "./ship";
import type { GameState, Ship, SkillId } from "./state";

// Tám kỹ năng của tàu đã tiến hóa (data/evolve.ts, số ở BALANCE.skills): Ảo ảnh, Bè lửa, Tia kéo, Khiên đồng, Thả neo,
// Đại pháo mũi, Mua chuộc, Giàn hỏa tiễn. Gọi từ useSkill; phần kéo dài chạy trong stepEvoSkills.

const S = BALANCE.skills;

/** Dùng kỹ năng tiến hóa; false nếu lúc này không dùng được. null nếu không phải kỹ năng tiến hóa. */
export function useEvoSkill(state: GameState, sk: SkillId): boolean | null {
  const p = state.player;
  switch (sk) {
    case "decoy": {
      const h = createShip(state.nextId++, { ...p.cls, id: "hologram", hardpoints: [], loadout: {}, maxHp: 99999, shield: 0, drops: [], xp: 0 }, p.x, p.z, p.a);
      h.faction = "player";
      h.v = S.decoy.speed;
      state.ships.push(h);
      state.decoyId = h.id;
      state.decoyT = S.decoy.duration;
      // tàu ta hiện mờ một nhịp để lách ra
      p.invuln = Math.max(p.invuln, 0.35);
      return true;
    }
    case "fireraft": {
      const F = S.fireraft;
      for (let i = 0; i < F.count; i++) {
        const back = 2.2 + Math.abs(i - (F.count - 1) / 2) * 0.4, off = (i - (F.count - 1) / 2) * 2.1;
        state.mines.push({
          id: state.nextId++, ownerId: p.id, faction: "player", x: p.x - fwdX(p.a) * back + rightX(p.a) * off, z: p.z - fwdZ(p.a) * back + rightZ(p.a) * off,
          age: 0, life: F.life, damage: F.damage * (1 + state.mods.damage), armorPen: F.armorPen, aoe: F.aoe * (1 + state.mods.aoe), trigger: F.trigger, crit: BALANCE.combat.critChance + state.mods.crit,
          burn: F.burn * (1 + state.mods.statusDur),
        });
      }
      return true;
    }
    case "hook": {
      state.hook = S.hook.duration;
      let best: Ship | null = null, bd: number = S.hook.merchant;
      for (const o of state.ships) {
        if (o.faction !== "merchant" || !targetable(o) || o.ai.step >= S.hook.steal * 2) continue;
        const d = hypot(o.x - p.x, o.z - p.z);
        if (d < bd) {
          bd = d;
          best = o;
        }
      }
      // tia còn khóa chặt vài tàu địch gần nhất: tê liệt và hở vỏ
      const G = S.hook.grab;
      const foes = state.ships
        .filter((o) => targetable(o) && hostile(state, p, o) && o.faction !== "merchant" && hypot(o.x - p.x, o.z - p.z) < G.range + o.cls.radius)
        .sort((a, b) => hypot(a.x - p.x, a.z - p.z) - hypot(b.x - p.x, b.z - p.z))
        .slice(0, G.n);
      for (const o of foes) {
        applyStatuses(state, o, [{ type: "shock", chance: 1, duration: G.stun, power: 1 }, { type: "breach", chance: 1, duration: G.breach, power: 1 }], "player", false);
        state.events.push({ type: "steal", x: p.x, z: p.z, tx: o.x, tz: o.z });
      }
      if (best) {
        best.ai.step += S.hook.steal;
        const kinds = best.cls.drops.slice(0, S.hook.steal);
        dropLoot(state, best.x, best.z, kinds.length ? kinds : ["crate"], 0.1, 0.6);
        state.events.push({ type: "steal", x: p.x, z: p.z, tx: best.x, tz: best.z });
      } else if (!foes.length && !state.loot.some((L) => hypot(L.x - p.x, L.z - p.z) < S.hook.radius)) {
        state.hook = 0;
        return false;
      }
      return true;
    }
    case "bulwark":
      state.bulwark = S.bulwark.duration;
      return true;
    case "anchor":
      state.anchor = S.anchor.duration;
      return true;
    case "lance": {
      const L = S.lance;
      state.beams.push({
        id: state.nextId++, ownerId: p.id, faction: "player", kind: "rail", x: p.x, z: p.z, a: p.a, len: L.length, w: L.width, warn: L.warn, warnTotal: L.warn, time: 0.3, spin: 0,
        damage: L.damage * (1 + state.mods.damage), armorPen: L.armorPen, tick: 0, fired: false,
      });
      return true;
    }
    case "bribe": {
      const B = S.bribe;
      const list = state.ships.filter((o) => o.faction === "navy" && targetable(o) && !o.cls.boss && !o.cls.carrier && !o.attach && hypot(o.x - p.x, o.z - p.z) < B.radius);
      if (!list.length && state.wanted < 1) return false;
      const gold = Math.min(B.gold, state.stats.gold);
      state.stats.gold -= gold;
      for (const o of list) o.truce = B.truce;
      if (state.wanted >= 1) {
        state.wanted = Math.max(0, state.wanted - 1);
        state.events.push({ type: "wanted", stars: Math.floor(state.wanted) });
      }
      state.events.push({ type: "bribed", n: list.length, gold });
      return true;
    }
    case "rockets": {
      const R = S.rockets;
      for (let i = 0; i < R.count; i++) {
        const a = p.a + ((i / (R.count - 1)) - 0.5) * R.spreadDeg * DEG;
        state.projectiles.push({
          id: state.nextId++, ownerId: p.id, faction: "player", x: p.x, z: p.z, vx: dsin(a) * R.speed, vz: dcos(a) * R.speed, age: 0, life: R.life + (i % 3) * 0.12,
          damage: R.damage * (1 + state.mods.damage), armorPen: R.armorPen, weaponId: "rocket", lob: false, aoe: R.aoe * (1 + state.mods.aoe),
          crit: BALANCE.combat.critChance + state.mods.crit, statuses: [], vsSlowed: 0, homing: R.turn,
        });
      }
      state.events.push({ type: "fire", x: p.x, z: p.z, a: p.a, faction: "player", weaponId: "rocket" });
      return true;
    }
    default:
      return null;
  }
}

export function stepEvoSkills(state: GameState, dt: number): void {
  const p = state.player;
  state.bulwark = Math.max(0, state.bulwark - dt);
  state.anchor = Math.max(0, state.anchor - dt);
  if (state.hook > 0) {
    state.hook -= dt;
    for (const L of state.loot) {
      const dx = p.x - L.x, dz = p.z - L.z, d = hypot(dx, dz);
      if (d > S.hook.radius || d < 0.4) continue;
      const k = Math.min(d, S.hook.pull * dt) / d;
      L.x += dx * k;
      L.z += dz * k;
      L.grace = Math.min(L.grace, 0.05);
      L.age = Math.min(L.age, 20);
    }
  }
  if (state.decoyId >= 0) {
    const h = state.ships.find((o) => o.id === state.decoyId);
    state.decoyT -= dt;
    if (h && state.decoyT > 0) {
      h.x += fwdX(h.a) * h.v * dt;
      h.z += fwdZ(h.a) * h.v * dt;
      return;
    }
    if (h) {
      // tan vỡ: tê liệt địch sát nó
      for (const o of state.ships)
        if (targetable(o) && hostile(state, p, o) && hypot(o.x - h.x, o.z - h.z) < S.decoy.shockRadius + o.cls.radius) applyStatuses(state, o, [{ type: "shock", chance: 1, duration: S.decoy.shock, power: 1 }], "player", false);
      state.events.push({ type: "holoEnd", x: h.x, z: h.z, r: S.decoy.shockRadius });
      state.ships.splice(state.ships.indexOf(h), 1);
    }
    state.decoyId = -1;
  }
}

/** Tàu địch bị mua chuộc: ngừng bắn, lảng ra xa. */
export function truceHeading(s: Ship, p: Ship): number {
  return heading(s.x - p.x, s.z - p.z) + (s.id % 2 ? 0.5 : -0.5);
}
