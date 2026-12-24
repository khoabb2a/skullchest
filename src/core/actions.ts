import { BALANCE } from "../data/balance";
import type { CargoKind, LootKind, ShipClassDef } from "../data/types";
import { openChoice } from "./cards";
import { dcos, dsin, TAU } from "./math";
import { createShip, randomTarget } from "./ship";
import type { GameState, Ship } from "./state";
import { freeSeaPoint } from "./world";
import { stagePlayerSunk } from "./stage";
import { chargeKill } from "./ultimate";
import { carrierShielded } from "./carrier";
import { holdCargo } from "./crew";
import { bomberBlast, flipMines, wardenMult } from "./foes";
import { ARENA } from "../data/trials";
import { affixSunk } from "./rivals";

// Hành động dùng chung giữa vòng chơi chính và các sự kiện lớn: sinh tàu, gây sát thương, đánh chìm,
// rơi đồ, Ngọc Biển, truy nã.

export const CARGO_KINDS: readonly LootKind[] = ["chest", "crate", "ironbox"];
export const isCargo = (k: LootKind): k is CargoKind => CARGO_KINDS.includes(k);

export function spawnShip(state: GameState, cls: ShipClassDef, at?: [number, number]): Ship {
  const p = state.player;
  const minAway = cls.faction === "navy" ? 32 : 20;
  const [x, z] = at ?? freeSeaPoint(state.rng, state.islands, Math.min(25, state.radius * 0.4), state.radius - 10, p.x, p.z, Math.min(minAway, state.radius * 0.55));
  // địch mạnh theo màn: nhân máu (tàu buôn cũng dày hơn) và sát thương
  const F = state.foe, scaled = F.hp !== 1 ? { ...cls, maxHp: Math.round(cls.maxHp * F.hp) } : cls;
  const s = createShip(state.nextId++, scaled, x, z, state.rng.range(0, TAU));
  s.dmg = F.dmg;
  s.v = cls.maxSpeed > 0 ? 2 : 0;
  randomTarget(state.rng, state, s);
  state.ships.push(s);
  return s;
}

export function addCargo(state: GameState, kind: CargoKind): boolean {
  if (state.cargo.length >= state.player.cls.cargoCapacity) {
    state.events.push({ type: "full" });
    return false;
  }
  state.cargo.push(kind);
  return true;
}

export function dropLoot(state: GameState, x: number, z: number, kinds: LootKind[], grace: number, spread = 1.9): void {
  for (const kind of kinds) {
    const a = state.rng.range(0, TAU), d = state.rng.range(1.2, 1.2 + spread * 0.75);
    state.loot.push({ id: state.nextId++, kind, x: x + dcos(a) * d, z: z + dsin(a) * d, age: 0, grace });
  }
}

export function gainXp(state: GameState, n: number): void {
  state.xp += n;
  state.runXp += n;
  while (state.xp >= state.nextLevelXp) {
    state.xp -= state.nextLevelXp;
    state.level++;
    state.nextLevelXp = Math.round(state.nextLevelXp * BALANCE.xp.growth);
    state.pendingLevels++;
    state.events.push({ type: "levelup", level: state.level });
  }
  openChoice(state);
}

/** Cộng sao truy nã (chế độ biển êm không có hải quân nên không tính). */
/** Tàu lớn trả kinh nghiệm dần theo máu mất; phần còn lại trả khi hạ (sinkShip). */
function payXp(state: GameState, s: Ship): void {
  const X = BALANCE.xp;
  if (s.cls.xp < X.big || s === state.player) return;
  const due = Math.min(X.parts - 1, Math.floor((1 - s.hp / s.cls.maxHp) * X.parts));
  if (due <= s.xpPaid) return;
  gainXp(state, (s.cls.xp * (due - s.xpPaid)) / X.parts);
  s.xpPaid = due;
}

export function addWanted(state: GameState, n: number): void {
  if (state.endless) return;
  const W = BALANCE.wanted;
  const before = Math.floor(state.wanted);
  state.wanted = Math.min(W.max, state.wanted + n);
  state.lastCrime = state.t;
  state.stats.wantedPeak = Math.max(state.stats.wantedPeak, Math.floor(state.wanted));
  if (Math.floor(state.wanted) !== before) state.events.push({ type: "wanted", stars: Math.floor(state.wanted) });
}

export function damageShip(state: GameState, s: Ship, dmg: number): void {
  if (!s.alive || s.sinking > 0 || s.invuln > 0) return;
  // mẫu hạm còn khoang phóng: khiên thân chặn phần lớn sát thương
  if (s.cls.carrier && carrierShielded(state, s)) {
    dmg *= s.cls.carrier.shieldMult;
    state.events.push({ type: "shield", shipId: s.id, x: s.x, z: s.z, what: "hit" });
  }
  dmg *= wardenMult(state, s);
  if (state.ring) dmg *= ARENA.damage;
  // kỹ năng tiến hóa: Khiên đồng, Thả neo
  if (s === state.player) {
    if (state.bulwark > 0) dmg *= BALANCE.skills.bulwark.mult;
    if (state.anchor > 0) dmg *= BALANCE.skills.anchor.mult;
  }
  if (s.id === state.decoyId) return;
  if (s.shieldMax > 0 && state.hazard.storm <= 0) {
    const B = BALANCE.shield;
    if (s.shield > 0) {
      const took = Math.min(s.shield, dmg);
      s.shield -= took;
      dmg -= took;
      const broke = s.shield <= 0;
      s.shieldWait = broke ? B.breakDelay : B.delay;
      state.events.push({ type: "shield", shipId: s.id, x: s.x, z: s.z, what: broke ? "break" : "hit" });
    } else s.shieldWait = B.breakDelay;
    if (dmg <= 0) {
      if (s === state.player) state.calm = 0;
      return;
    }
  }
  // Đoàn tàu vàng: không chìm, chỉ cộng sát thương (đã chia hệ số máu địch) thành điểm
  if (s.cls.id === "gold_convoy" && state.stage) {
    state.stage.score += dmg / state.foe.hp;
    dmg = 0;
  }
  s.hp -= dmg;
  s.hitFlash = 0.12;
  payXp(state, s);
  if (s === state.player) {
    state.calm = 0;
    // trúng đạn: rơi món trên cùng (Bến cảng cấp 2 giữ món dưới cùng; Khóa kho giữ hết;
    // Thuyền Mành rơi tối đa 1 lần mỗi vài giây)
    const steady = s.cls.passive === "steadyHold" && state.t - state.lastDrop < BALANCE.steadyHoldGap;
    if (state.holdLock <= 0 && !steady && state.cargo.length > (state.loadout.safeSlot ? 1 : 0) && !holdCargo(state)) {
      state.lastDrop = state.t;
      const top = state.cargo.pop()!;
      dropLoot(state, s.x, s.z, [top], 1.2);
      state.events.push({ type: "drop", kind: top });
    }
  } else {
    s.ai.flee = 5;
  }
}

export function sinkShip(state: GameState, s: Ship): void {
  s.sinking = 0.001;
  s.hidden = false;
  state.events.push({ type: "sunk", x: s.x, z: s.z, shipId: s.id, faction: s.faction });
  if (s === state.ally) {
    state.allyRespawn = BALANCE.respawn.base;
    return;
  }
  if (s === state.player) {
    const lost = state.cargo.length;
    state.stats.lostCargo += lost;
    state.stats.timesSunk++;
    dropLoot(state, s.x, s.z, state.cargo.splice(0), 0.5);
    const R = BALANCE.respawn;
    state.respawnTotal = state.respawnTimer = Math.min(R.max, R.base + R.perExtra * (state.stats.timesSunk - 1));
    // màn chơi: chìm quá số lần hồi sinh là thua màn, không ra khơi lại
    if (stagePlayerSunk(state)) state.respawnTotal = state.respawnTimer = 999;
    // chìm tàu: hải quân mất dấu một sao; hợp đồng "truy nã mà vẫn sống" tính lại từ đầu
    const before = Math.floor(state.wanted);
    state.wanted = Math.max(0, state.wanted - 1);
    if (Math.floor(state.wanted) !== before) state.events.push({ type: "wanted", stars: Math.floor(state.wanted) });
    state.events.push({ type: "playerSunk", seconds: state.respawnTotal, lost });
    return;
  }
  if (s.cls.ai === "charge") bomberBlast(state, s);
  if (s.cls.ai === "layer") flipMines(state, s);
  if (s.affix) affixSunk(state, s);
  chargeKill(state, s);
  const drops: LootKind[] = [...s.cls.drops];
  const E = BALANCE.events;
  // mảnh bản đồ kho báu: chỉ rơi khi chưa đủ mảnh và chưa có kho báu đang chờ đào
  const mapCh = E.mapDrop[s.faction] ?? 0;
  if (!state.stage && !state.happen.treasure && state.pocket.maps < state.loadout.mapPieces && state.rng.next() < mapCh) drops.push("map");
  if ((s.faction === "navy" || s.faction === "merchant") && state.rng.next() < E.shardDrop) drops.push("shard");
  dropLoot(state, s.x, s.z, drops, 0.5, s.cls.radius * 1.6);
  if (s.faction === "merchant") {
    state.stats.sunkMerchants++;
    addWanted(state, BALANCE.wanted.perMerchant);
  }
  if (s.cls.id === "fighter") state.stats.sunkFighters++;
  else if (s.faction === "navy" && !s.attach && s.cls.id !== "ghost_decoy") {
    state.stats.sunkNavy++;
    addWanted(state, BALANCE.wanted.perNavy);
    if (s.cls.id === "navy_admiral") state.stats.sunkAdmiral++;
  }
  if (s.faction === "trader" && state.happen.trader) state.happen.trader.shipId = null;
  const K = state.happen.kraken;
  if (K && s.cls.id === "tentacle") K.kills++;
  if (K && s.cls.id === "kraken") {
    K.phase = 4;
    state.stats.krakenKilled++;
    for (const t of K.tentacles) {
      const ts = state.ships.find((o) => o.id === t.shipId);
      if (ts && ts.sinking === 0) ts.sinking = 0.001;
    }
    K.tentacles = [];
    state.telegraphs = [];
    // quà Kraken: một bản vẽ hiếm chưa học (nếu còn)
    const left = state.loadout.unlearned.filter((w) => !state.blueprints.includes(w));
    if (left.length) {
      const w = left[Math.floor(state.rng.next() * left.length)]!;
      state.blueprints.push(w);
      state.events.push({ type: "blueprint", weaponId: w });
    }
    state.events.push({ type: "krakenDead", x: s.x, z: s.z });
  }
  gainXp(state, s.cls.xp * (1 - s.xpPaid / BALANCE.xp.parts));
}

export function respawnPlayer(state: GameState): void {
  const p = state.player;
  p.sinking = 0;
  p.alive = true;
  p.hp = p.cls.maxHp;
  p.shield = p.shieldMax;
  p.shieldWait = 0;
  p.statuses = [];
  p.x = state.home.dockX;
  p.z = state.home.dockZ + 1;
  p.a = 0;
  p.v = 0;
  p.invuln = BALANCE.respawn.invuln;
  state.events.push({ type: "respawn" });
}
