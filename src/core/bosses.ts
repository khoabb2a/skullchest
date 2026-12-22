import { GHOST, STORM_FORT } from "../data/foes";
import { SHIPS } from "../data/ships";
import { spawnShip } from "./actions";
import { liveBays, spawnCarrier } from "./carrier";
import { dcos, dsin, heading, hypot, TAU } from "./math";
import type { BossState, GameState, Ship } from "./state";
import { islandDistance } from "./world";

// Kịch bản boss: Tàu Ma Vô Chủ (đánh, tan vào bóng tối, hiện lại quanh tàu ta cùng bóng giả) và Pháo Đài Sấm (bốn trụ
// khiên dựng lại, tia quét xoay, vòng cầu năng lượng có khe hở, sét đánh). Chạy trong bước cố định, RNG của trận.

export function startBoss(state: GameState, s: Ship): void {
  const kind = s.cls.boss;
  if (!kind) return;
  state.boss = { id: s.id, kind, mode: kind === "ghost" ? "fight" : "rest", t: kind === "ghost" ? GHOST.fight[0] : 3, k: 0, left: 0, tick: 0, dir: 1, spots: [], decoys: [], rebuild: 0 };
}

const phase2 = (s: Ship): boolean => s.hp < s.cls.maxHp * 0.5;

function orb(state: GameState, s: Ship, a: number, speed: number, damage: number, pen: number): void {
  state.projectiles.push({
    id: state.nextId++, ownerId: s.id, faction: s.faction, x: s.x + dsin(a) * s.cls.radius * 0.8, z: s.z + dcos(a) * s.cls.radius * 0.8, vx: dsin(a) * speed, vz: dcos(a) * speed,
    age: 0, life: 22 / speed, damage: damage * s.dmg, armorPen: pen, weaponId: "orb", lob: false, aoe: 0, crit: 0, statuses: [], vsSlowed: 0,
  });
}

/** Vòng cầu năng lượng quanh một tàu, chừa một khe hở để lách qua. */
export function orbRing(state: GameState, s: Ship, count: number, hole: number, speed: number, damage: number, pen: number): void {
  const a0 = state.rng.range(0, TAU);
  for (let i = 0; i < count - hole; i++) orb(state, s, a0 + (i / count) * TAU, speed, damage, pen);
}

export function stepBoss(state: GameState, dt: number): void {
  const B = state.boss;
  if (!B) return;
  const s = state.ships.find((o) => o.id === B.id);
  if (!s || !s.alive || s.sinking > 0) {
    // boss bị hạ: bóng giả tan theo
    for (const id of B.decoys) {
      const d = state.ships.find((o) => o.id === id);
      if (d && d.alive && d.sinking === 0) d.sinking = 0.001;
    }
    state.boss = null;
    return;
  }
  if (B.kind === "ghost") stepGhost(state, B, s, dt);
  else stepStorm(state, B, s, dt);
}

const target = (state: GameState): Ship | null => {
  const p = state.player, a = state.ally;
  if (p.alive && p.sinking === 0) return p;
  return a && a.alive && a.sinking === 0 ? a : null;
};

// ---------------- Tàu Ma ----------------

function stepGhost(state: GameState, B: BossState, s: Ship, dt: number): void {
  B.t -= dt;
  B.decoys = B.decoys.filter((id) => state.ships.some((o) => o.id === id && o.alive && o.sinking === 0));
  if (B.t > 0) return;
  const p = target(state), two = phase2(s);
  if (B.mode === "fight") {
    if (!p) {
      B.t = 1;
      return;
    }
    // tan biến: bóng giả cũ mất, chọn chỗ hiện lại quanh tàu ta
    for (const id of B.decoys) {
      const d = state.ships.find((o) => o.id === id);
      if (d) d.sinking = 0.001;
    }
    B.decoys = [];
    s.ghost = true;
    B.mode = "fade";
    B.t = GHOST.fade;
    state.events.push({ type: "bossFade", x: s.x, z: s.z });
    const n = 1 + GHOST.decoys[two ? 1 : 0], a0 = state.rng.range(0, TAU);
    B.spots = [];
    for (let i = 0; i < n; i++) {
      const a = a0 + (i / n) * TAU;
      let x = p.x + dcos(a) * GHOST.ring, z = p.z + dsin(a) * GHOST.ring;
      const r = hypot(x, z), R = state.radius - 3;
      if (r > R) {
        x *= R / r;
        z *= R / r;
      }
      // không hiện lên trên đảo
      for (const I of state.islands) {
        const d = islandDistance(I, x, z);
        if (d < 2.5) {
          const L = hypot(x - I.x, z - I.z) || 1;
          x += ((x - I.x) / L) * (2.5 - d);
          z += ((z - I.z) / L) * (2.5 - d);
        }
      }
      B.spots.push([x, z]);
      state.telegraphs.push({ id: state.nextId++, x, z, r: 1.9, t: GHOST.fade, total: GHOST.fade });
    }
    return;
  }
  // hiện lại: thân thật ở một chỗ ngẫu nhiên, bóng giả ở các chỗ còn lại, quay mạn về tàu ta
  const at = Math.floor(state.rng.next() * B.spots.length);
  const px = p?.x ?? s.x, pz = p?.z ?? s.z;
  B.spots.forEach(([x, z], i) => {
    let o = s;
    if (i !== at) {
      const base = SHIPS.ghost_decoy!;
      o = spawnShip(state, { ...base, maxHp: Math.round((s.cls.maxHp / state.foe.hp) * GHOST.decoyHp) }, [x, z]);
      o.dmg = s.dmg * GHOST.decoyDmg;
      B.decoys.push(o.id);
    }
    o.x = x;
    o.z = z;
    o.a = heading(px - x, pz - z) + (state.rng.next() < 0.5 ? 1 : -1) * (Math.PI / 2);
    o.v = o.cls.maxSpeed * 0.6;
    for (const w of o.weapons) w.cooldown = 0.35 + state.rng.next() * 0.4;
    state.events.push({ type: "bossAppear", x, z });
  });
  s.ghost = false;
  B.mode = "fight";
  B.k++;
  B.t = GHOST.fight[two ? 1 : 0];
  if (two) for (let i = 0; i < GHOST.orbs; i++) orb(state, s, (i / GHOST.orbs) * TAU, GHOST.orbSpeed, GHOST.orbDamage, 4);
}

// ---------------- Pháo Đài Sấm ----------------

function stepStorm(state: GameState, B: BossState, s: Ship, dt: number): void {
  const F = STORM_FORT, two = phase2(s) ? 1 : 0;
  // trụ khiên: phá hết thì thân hở ra một lúc rồi trụ dựng lại
  if (!liveBays(state, s.id).length) {
    if (B.rebuild <= 0) {
      B.rebuild = F.rebuild;
      state.events.push({ type: "pylons", up: false });
    }
    B.rebuild -= dt;
    if (B.rebuild <= 0) {
      B.rebuild = 0;
      state.carriers = state.carriers.filter((c) => c.id !== s.id);
      const n = state.ships.length;
      spawnCarrier(state, s);
      for (const b of state.ships.slice(n)) b.hp = Math.round(b.cls.maxHp * F.rebuildHp);
      state.events.push({ type: "pylons", up: true });
    }
  }
  const p = target(state);
  if (B.mode === "rest") {
    B.t -= dt;
    if (B.t > 0 || !p || hypot(p.x - s.x, p.z - s.z) > 26) return;
    const kind = (["sweep", "bolts", "orbs", "bolts"] as const)[B.k++ % 4]!;
    B.mode = kind;
    B.tick = 0;
    B.dir = -B.dir;
    if (kind === "sweep") {
      const S = F.sweep, arms = S.arms[two]!, a0 = heading(p.x - s.x, p.z - s.z) + 0.7 * B.dir;
      for (let i = 0; i < arms; i++)
        state.beams.push({
          id: state.nextId++, ownerId: s.id, faction: s.faction, kind: "sweep", x: s.x, z: s.z, a: a0 + (i / arms) * TAU, len: S.length, w: S.width,
          warn: S.warn, warnTotal: S.warn, time: S.time, spin: -B.dir * S.spin * (two ? 1.2 : 1), damage: S.dps * s.dmg, armorPen: S.armorPen, tick: 0, fired: false,
        });
      B.t = S.warn + S.time;
      state.events.push({ type: "aim", x: s.x, z: s.z });
    } else B.left = kind === "orbs" ? F.orbs.rings + two : F.bolts.count[two]!;
    return;
  }
  if (B.mode === "sweep") {
    B.t -= dt;
    if (B.t <= 0) rest(B, two);
    return;
  }
  B.tick -= dt;
  if (B.tick > 0) return;
  if (B.left <= 0) {
    rest(B, two);
    return;
  }
  B.left--;
  if (B.mode === "orbs") {
    const O = F.orbs;
    orbRing(state, s, O.count, O.hole, O.speed, O.damage, O.armorPen);
    B.tick = O.gap * 2;
    state.events.push({ type: "sweep", x: s.x, z: s.z });
  } else if (p) {
    const L = F.bolts, lead = state.rng.range(0.2, 1.1);
    const x = p.x + dsin(p.a) * p.v * lead + state.rng.range(-2.2, 2.2), z = p.z + dcos(p.a) * p.v * lead + state.rng.range(-2.2, 2.2);
    state.strikes.push({ id: state.nextId++, x, z, t: 0, delay: L.delay, r: L.radius, damage: L.damage * s.dmg, armorPen: L.armorPen, faction: s.faction, kind: "bolt" });
    B.tick = L.every;
  }
}

function rest(B: BossState, two: number): void {
  B.mode = "rest";
  B.t = STORM_FORT.pause[two]!;
}
