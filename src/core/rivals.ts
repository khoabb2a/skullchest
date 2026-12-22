import { AFFIXES, type AffixId } from "../data/affixes";
import { SHIPS } from "../data/ships";
import { ARENA, arenaCrew } from "../data/trials";
import { damageShip, spawnShip } from "./actions";
import { orbRing } from "./bosses";
import { autoFire, targetable } from "./combat";
import { dcos, dsin, heading, hypot, TAU } from "./math";
import { combatPower } from "./power";
import { defaultLoadout, shipAt, shipMods } from "./profile";
import { avoidHeading, steerToward } from "./ship";
import type { GameState, Loadout, Ship } from "./state";

// Tàu tinh nhuệ (tính chất gắn vào lớp tàu), đấu trường: tàu của băng cướp máy có chỉ số khớp lực chiến của hạng,
// biết né vòng đỏ, tung loạt pháo, tự vá, dùng tuyệt kỹ theo dòng tàu; vòng bão thu hẹp.

/** Sinh địch theo chữ trong đợt: "navy_patrol" hoặc "navy_patrol*swift". */
export function spawnFoe(state: GameState, spec: string, at?: [number, number]): Ship {
  const [id, affix] = spec.split("*") as [string, AffixId | undefined];
  const s = spawnShip(state, SHIPS[id]!, at);
  const A = affix ? AFFIXES[affix] : undefined;
  if (!A) return s;
  s.affix = A.id;
  const c = { ...s.cls };
  c.maxHp = Math.round(c.maxHp * (1 + (A.hp ?? 0)));
  c.armor += A.armor ?? 0;
  c.maxSpeed *= 1 + (A.speed ?? 0);
  c.turnDegPerSec *= 1 + (A.speed ?? 0);
  s.cls = c;
  s.hp = c.maxHp;
  s.dmg *= 1 + (A.dmg ?? 0);
  if (A.shield) s.shield = s.shieldMax = Math.round(c.maxHp * A.shield);
  return s;
}

/** Tự lành mỗi bước; gọi cho mọi tàu tinh nhuệ. */
export function stepAffix(s: Ship, dt: number): void {
  const A = AFFIXES[s.affix as AffixId];
  if (A?.regen && s.hp > 0) s.hp = Math.min(s.cls.maxHp, s.hp + s.cls.maxHp * A.regen * dt);
}

/** Tàu Bất ổn bị hạ: vòng đỏ rồi nổ. */
export function affixSunk(state: GameState, s: Ship): void {
  const B = AFFIXES[s.affix as AffixId]?.blast;
  if (!B) return;
  state.telegraphs.push({ id: state.nextId++, x: s.x, z: s.z, r: B.r, t: B.delay, total: B.delay });
  state.strikes.push({ id: state.nextId++, x: s.x, z: s.z, t: 0, delay: B.delay, r: B.r, damage: B.damage * s.dmg, armorPen: 8, faction: s.faction, kind: "blast" });
}

// ---------------- đấu trường ----------------

const RIVAL = { keep: 6.6, volley: 9, heal: 0.18, ult: 20 };

/** Thả tàu đối thủ của trận đấu hạng `rank`. */
export function spawnRival(state: GameState, rank: number): Ship {
  const C = arenaCrew(rank);
  const cls = shipAt(C.ship, C.level, C.branch), { mods } = shipMods(C.ship, C.level, C.branch);
  // hệ số để máu × sát thương khớp lực chiến của hạng
  const L: Loadout = { ...defaultLoadout(C.ship), ship: cls, level: C.level, branch: C.branch, mods, weapons: { ...cls.loadout } };
  const k = (C.power * ARENA.rival) / Math.max(1, combatPower(L));
  cls.faction = "rival";
  cls.name = C.name;
  cls.maxHp = Math.round((cls.maxHp * (1 + mods.maxHp) * k) / state.foe.hp);
  cls.maxSpeed *= 1 + mods.speed;
  cls.drops = ["chest", "pearl"];
  cls.xp = 10;
  const p = state.player, a = state.rng.range(0, TAU);
  const s = spawnShip(state, cls, [dcos(a) * 20, dsin(a) * 20]);
  s.dmg = k * (1 + (cls.mods?.damage ?? 0)) * (1 + (cls.mods?.reload ?? 0) * 0.8) * (1 + mods.damage) * (1 + mods.reload * 0.8);
  s.shield = s.shieldMax = Math.round((cls.shield ?? 0) * Math.max(1, k * 0.7));
  s.a = heading(p.x - s.x, p.z - s.z);
  s.ai.t = RIVAL.volley;
  s.ai.link = 0;
  return s;
}

/** Né vòng đỏ, thiên thạch và mìn gần nhất. */
function threat(state: GameState, s: Ship): [number, number] | null {
  for (const k of state.strikes) if (k.faction !== s.faction && hypot(k.x - s.x, k.z - s.z) < k.r + s.cls.radius + 0.8) return [k.x, k.z];
  for (const m of state.mines) if (m.faction !== s.faction && hypot(m.x - s.x, m.z - s.z) < 4) return [m.x, m.z];
  return null;
}

export function stepRival(state: GameState, s: Ship, p: Ship, playerUp: boolean, dt: number): void {
  // ai.t: hồi loạt pháo; ai.step: đã vá chưa; ai.link: năng lượng tuyệt kỹ (giây)
  s.ai.t -= dt;
  s.ai.link += dt;
  const R = state.ring?.r ?? 99, d = hypot(p.x - s.x, p.z - s.z), out = hypot(s.x, s.z) > R - 2.5;
  const T = threat(state, s);
  if (T) steerToward(state, s, avoidHeading(state, s, s.x * 2 - T[0], s.z * 2 - T[1]), s.cls.maxSpeed, dt);
  else if (out) steerToward(state, s, avoidHeading(state, s, 0, 0), s.cls.maxSpeed, dt);
  else {
    // chạy vòng quanh ở cự ly mạn; đổi chiều thỉnh thoảng cho khó đoán
    if (state.rng.next() < dt * 0.12) s.ai.side = -s.ai.side;
    const a = heading(s.x - p.x, s.z - p.z) + s.ai.side * 0.7;
    const tx = p.x + dsin(a) * RIVAL.keep, tz = p.z + dcos(a) * RIVAL.keep;
    steerToward(state, s, avoidHeading(state, s, tx, tz), d > 13 ? s.cls.maxSpeed : s.cls.maxSpeed * 0.85, dt);
  }
  if (!playerUp) return;
  autoFire(state, s, dt);
  if (s.ai.t <= 0 && s.weapons.some((w) => w.hasTarget)) {
    s.ai.t = RIVAL.volley * state.rng.range(0.85, 1.25);
    autoFire(state, s, 0, true, 1.2);
    state.events.push({ type: "aim", x: s.x, z: s.z });
  }
  if (!s.ai.step && s.hp < s.cls.maxHp * 0.4) {
    s.ai.step = 1;
    s.hp = Math.min(s.cls.maxHp, s.hp + s.cls.maxHp * RIVAL.heal);
    s.statuses = [];
    state.events.push({ type: "rivalHeal", x: s.x, z: s.z });
  }
  if (s.ai.link >= RIVAL.ult && d < 12) {
    s.ai.link = 0;
    rivalUlt(state, s, p);
  }
}

/** Tuyệt kỹ của đối thủ theo dòng tàu (bản nhẹ, luôn có báo trước để né). */
function rivalUlt(state: GameState, s: Ship, p: Ship): void {
  const id = SHIPS[s.cls.id]?.ultimate ?? "chain";
  state.events.push({ type: "rivalUlt", ult: id, x: s.x, z: s.z });
  if (id === "beam")
    state.beams.push({ id: state.nextId++, ownerId: s.id, faction: s.faction, kind: "rail", x: s.x, z: s.z, a: heading(p.x - s.x, p.z - s.z), len: 24, w: 1.3, warn: 0.95, warnTotal: 0.95, time: 0.3, spin: 0, damage: 85 * s.dmg, armorPen: 18, tick: 0, fired: false });
  else if (id === "hole") orbRing(state, s, 20, 4, 5.4, 15, 4);
  else
    for (let i = 0; i < (id === "meteor" ? 8 : 4); i++) {
      const lead = 0.4 + i * 0.16, sp = id === "meteor" ? 3 : 1.4;
      state.strikes.push({
        id: state.nextId++, x: p.x + dsin(p.a) * p.v * lead + state.rng.range(-sp, sp), z: p.z + dcos(p.a) * p.v * lead + state.rng.range(-sp, sp), t: -i * 0.18, delay: 0.95, r: 1.9,
        damage: (id === "meteor" ? 26 : 34) * s.dmg, armorPen: 10, faction: s.faction, kind: id === "meteor" ? "meteor" : "bolt",
      });
    }
}

/** Vòng bão đấu trường: thu hẹp dần, ở ngoài mất máu theo phần trăm. */
export function stepRing(state: GameState, dt: number): void {
  const G = state.ring;
  if (!G) return;
  const A = ARENA.ring;
  if (state.t > A.at) {
    if (!G.warned) {
      G.warned = true;
      state.events.push({ type: "ringShrink" });
    }
    G.r = Math.max(A.to, G.r - A.speed * dt);
  }
  G.tick -= dt;
  if (G.tick > 0) return;
  G.tick = 0.5;
  for (const s of state.ships) if (targetable(s) && hypot(s.x, s.z) > G.r) damageShip(state, s, (s.cls.maxHp * A.dps * 0.5) / ARENA.damage);
}

