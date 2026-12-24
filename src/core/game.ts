import { BALANCE, haulBonus, LOOT } from "../data/balance";
import { SHIPS } from "../data/ships";
import { addCargo, damageShip, gainXp, isCargo, respawnPlayer, sinkShip, spawnShip } from "./actions";
import { refreshPlayer, skillCooldown } from "./cards";
import { autoFire, hostile, stepMines, stepProjectiles, stepStatuses, targetable } from "./combat";
import { WEAPONS } from "../data/weapons";
import { addMapPiece, planHappenings, stepHappenings } from "./happen";
import { angDiff, dcos, dsin, heading, hypot, makeRng } from "./math";
import { defaultLoadout } from "./profile";
import { avoidHeading, createShip, maxSpeed, nearIsland, randomTarget, steerManual, steerToward } from "./ship";
import { emptyInput, type GameState, type Loadout, type PlayerInput, type Ship, type SkillId } from "./state";
import { newStageState, setupStage, stageDelivered, stepStage } from "./stage";
import { generateIslands, islandDistance, OPEN_SEA } from "./world";
import { hitter, stepStrikes, stepUltimate } from "./ultimate";
import { setupHazard, stageHazard, stepHazard, stormOn } from "./hazard";
import { setupDrones, stepDrones } from "./drones";
import { haulTalent, setupCrew, stepCrew } from "./crew";
import { stepCarriers } from "./carrier";
import { catchFall, stepBoss } from "./bosses";
import { stepEvoSkills, truceHeading, useEvoSkill } from "./evoskills";
import { bindFire, stepArcs, stepBeams, stepFoe, stepTethers } from "./foes";
import { foeScale } from "../data/foes";
import { ARENA } from "../data/trials";
import { stepAffix, stepRing, stepRival } from "./rivals";
import { ZERO_MODS } from "../data/upgrades";
import type { StageDef } from "../data/stages";

export { spawnShip } from "./actions";
bindFire(autoFire);

export interface NewGameOptions {
  seed?: number;
  endless?: boolean;
  /** Cấu hình chuyến từ hồ sơ; bỏ trống = xuồng cấp 1, vũ khí thường. */
  loadout?: Loadout;
  /** Màn chơi (bản đồ, mục tiêu, địch theo màn). Bỏ trống = biển mở (Biển êm). */
  stage?: StageDef;
  /** Chơi chung: cấu hình tàu của người chơi thứ hai (đồng đội). */
  ally?: Loadout;
}

export function createGame(opts: NewGameOptions = {}): GameState {
  const seed = opts.seed ?? 1;
  const endless = !!opts.endless;
  const loadout = opts.loadout ?? defaultLoadout();
  const stage = opts.stage;
  const layout = stage ? { ...stage.map, fort: stage.kind === "fort" } : OPEN_SEA;
  const islands = generateIslands(stage ? stage.seed : seed, layout);
  const home = islands[0]!;
  // đấu trường: không có trạm nhà giữa sân (dời ra ngoài tầm)
  if (stage?.kind === "duel") {
    home.x = home.dockX = 0;
    home.z = 600;
    home.dockZ = 610;
  }
  const player = createShip(1, loadout.ship, home.dockX, stage?.kind === "duel" ? 10 : home.dockZ + 1, stage?.kind === "duel" ? Math.PI : 0, loadout.weapons, loadout.weaponLevel);
  const state: GameState = {
    seed,
    radius: layout.radius,
    stage: stage ? newStageState(stage) : null,
    rng: makeRng(seed),
    t: 0,
    endless,
    over: false,
    nextId: 2,
    islands,
    home,
    ships: [player],
    player,
    baseCls: loadout.ship,
    loadout,
    projectiles: [],
    mines: [],
    telegraphs: [],
    loot: [],
    cargo: [],
    haul: 0,
    loadTimer: 0,
    unloadTimer: 0,
    respawnTimer: 0,
    respawnTotal: 0,
    skillCooldown: Object.fromEntries(Object.keys(BALANCE.skills).map((k) => [k, 0])) as Record<SkillId, number>,
    windSurge: 0,
    hook: 0,
    bulwark: 0,
    anchor: 0,
    decoyId: -1,
    decoyT: 0,
    ult: { charge: 0, time: 0, tick: 0, x: 0, z: 0, target: -1, left: 0, used: 0 },
    strikes: [],
    beams: [],
    boss: null,
    tethers: [],
    arcs: [],
    ring: stage?.kind === "duel" ? { r: ARENA.ring.from, tick: 0, warned: false } : null,
    foe: foeScale(stage ? (stage.foePower ?? stage.power) : 0),
    hazard: { id: null, next: 0, storm: 0, warned: false, zones: [] },
    drones: [],
    crew: [],
    mark: null,
    rush: null,
    extraLives: 0,
    ally: null,
    allyLoadout: null,
    allyRespawn: 0,
    allyUlt: { charge: 0, time: 0, tick: 0, x: 0, z: 0, target: -1, left: 0, used: 0 },
    allySurge: 0,
    allySurgeCd: 0,
    carriers: [],
    focusId: null,
    xp: 0,
    level: 1,
    nextLevelXp: BALANCE.xp.firstLevel,
    runXp: 0,
    mods: { ...ZERO_MODS, ...loadout.mods },
    elements: { ...loadout.elements },
    tags: { blackpowder: 0, rapid: 0, seaspirit: 0, control: 0 },
    cardsTaken: {},
    choice: null,
    pendingLevels: 0,
    wanted: 0,
    lastCrime: -999,
    admiralSpawned: false,
    lastNavySpawn: -999,
    pocket: { pearls: 0, shards: 0, maps: 0 },
    blueprints: [],
    happen: { whale: null, trader: null, treasure: null, kraken: null },
    dash: 0,
    holdLock: 0,
    lastDrop: -99,
    calm: 0,
    stats: {
      gold: 0, wood: 0, iron: 0, sunkMerchants: 0, sunkFighters: 0, sunkNavy: 0, biggestHaul: 0, lostCargo: 0,
      sunkAdmiral: 0, krakenKilled: 0, treasures: 0, timesSunk: 0, traded: 0, wantedPeak: 0, goldBanked: 0, chests: 0, cards: 0, skills: 0,
    },
    events: [],
  };
  refreshPlayer(state);
  player.hp = player.cls.maxHp;
  if (opts.ally) {
    const A = opts.ally;
    const ally = createShip(state.nextId++, A.ship, home.dockX + 2.6, home.dockZ + 1, 0, A.weapons, A.weaponLevel);
    state.ally = ally;
    state.allyLoadout = A;
    state.ships.push(ally);
  }
  state.happen = planHappenings(state);
  if (state.stage) setupStage(state);
  else for (let i = 0; i < BALANCE.spawn.merchants; i++) spawnShip(state, SHIPS.merchant!);
  setupHazard(state, state.stage ? stageHazard(state.stage.def) : null);
  setupDrones(state);
  setupCrew(state);
  return state;
}

/** Một bước mô phỏng cố định. Sự kiện cho phần vẽ/âm thanh nằm trong state.events (xóa đầu mỗi bước). */
export function step(state: GameState, input: PlayerInput, dt: number = BALANCE.fixedDt, allyInput: PlayerInput | null = null): void {
  state.events.length = 0;
  if (state.over) return;
  state.t += dt;
  if (!state.stage && !state.endless && state.t >= BALANCE.runSeconds) {
    endRun(state);
    return;
  }
  if (input.focusId !== null) state.focusId = input.focusId;
  if (allyInput && allyInput.focusId !== null) state.focusId = allyInput.focusId;
  state.calm += dt;

  stepPlayer(state, input, dt);
  if (state.ally) stepAlly(state, allyInput ?? emptyInput(), dt);
  stepDocks(state, dt);
  stepEvoSkills(state, dt);
  for (const s of state.ships) if (s !== state.player && s !== state.ally && s.id !== state.decoyId) stepAi(state, s, dt);
  stepHappenings(state, dt);
  stepHazard(state, dt);
  stepDrones(state, dt);
  stepCrew(state, dt);
  stepCarriers(state, dt);
  stepBoss(state, dt);
  stepRing(state, dt);
  const onHit = hitter(state);
  stepUltimate(state, dt, onHit);
  stepProjectiles(state, dt, onHit);
  stepMines(state, dt, onHit);
  stepStrikes(state, dt, onHit);
  stepBeams(state, dt, onHit);
  stepArcs(state, dt, onHit);
  stepTethers(state, dt);
  for (const s of state.ships) {
    stepShield(state, s, dt);
    stepStatuses(state, s, dt);
    if (s.affix) stepAffix(s, dt);
    if (s.alive && s.sinking === 0 && s.hp <= 0 && !catchFall(state, s)) sinkShip(state, s);
  }
  stepSinking(state, dt);
  stepLoot(state, dt);
  if (state.stage) stepStage(state, dt);
  else stepSpawns(state, dt);
}

export function endRun(state: GameState): void {
  if (state.over) return;
  // rút lui giữa màn: tính là thua
  const S = state.stage;
  if (S && !S.result) {
    S.result = "lost";
    S.reason = "Rút lui";
    S.doneAt = state.t;
  }
  state.over = true;
  state.choice = null;
  state.stats.lostCargo += state.cargo.length;
  state.stats.biggestHaul = Math.max(state.stats.biggestHaul, state.haul);
  state.events.push({ type: "end" });
}

// ---------------- người chơi ----------------

/**
 * Hỗ trợ men bờ: sát đảo mà hướng muốn đi chĩa vào bờ thì bỏ phần chĩa vào, tàu trượt dọc bờ thay vì
 * húc đầu đứng im. Lao gần như thẳng vào bờ thì chọn phía tiếp tuyến gần mũi tàu hiện tại.
 */
function coastAssist(state: GameState, s: Ship, want: number): number {
  let dx = dsin(want), dz = dcos(want);
  for (const I of state.islands) {
    if (islandDistance(I, s.x, s.z) > BALANCE.steer.coastAssist) continue;
    const L = hypot(s.x - I.x, s.z - I.z) || 1;
    const nx = (s.x - I.x) / L, nz = (s.z - I.z) / L;
    const dot = dx * nx + dz * nz;
    if (dot >= 0) continue;
    let tx = dx - nx * dot, tz = dz - nz * dot;
    if (hypot(tx, tz) < 0.2) {
      const side = Math.sign(dsin(s.a) * -nz + dcos(s.a) * nx) || 1;
      tx = -nz * side;
      tz = nx * side;
    }
    const k = hypot(tx, tz) || 1;
    dx = tx / k;
    dz = tz / k;
  }
  return heading(dx, dz);
}

function stepPlayer(state: GameState, input: PlayerInput, dt: number): void {
  const p = state.player;
  for (const k of Object.keys(state.skillCooldown) as SkillId[]) state.skillCooldown[k] = Math.max(0, state.skillCooldown[k] - dt);
  state.windSurge = Math.max(0, state.windSurge - dt);
  state.dash = Math.max(0, state.dash - dt);
  state.holdLock = Math.max(0, state.holdLock - dt);
  p.invuln = Math.max(0, p.invuln - dt);

  if (!p.alive || p.sinking > 0) {
    state.respawnTimer -= dt;
    if (state.respawnTimer <= 0 && p.sinking > 0) respawnPlayer(state);
    return;
  }

  const hard = drive(state, p, input, dt);
  if (hard) {
    damageShip(state, p, BALANCE.ship.rockDamage * state.foe.dmg);
    state.events.push({ type: "rock" });
  }

  for (const sk of input.skills) useSkill(state, sk);
  autoFire(state, p, dt);
  if (p.weapons.some((w) => w.hasTarget)) state.calm = 0;
  // Thợ mộc: tự hồi máu khi không giao tranh
  if (state.mods.regen > 0 && state.calm > BALANCE.ship.calmRegenAfter && p.hp < p.cls.maxHp)
    p.hp = Math.min(p.cls.maxHp, p.hp + p.cls.maxHp * state.mods.regen * dt);
}

/** Lái một tàu theo đầu vào (hướng cần lái, điểm chuột, hoặc ga + bánh lái). Trả về true nếu va đá. */
function drive(state: GameState, p: Ship, input: PlayerInput, dt: number): boolean {
  const mv = input.move;
  const m = mv ? Math.min(1, hypot(mv.x, mv.z)) : 0;
  if (mv && m > 0.01) {
    // lái theo hướng: quay mũi về hướng muốn đi; lệch nhiều thì tự giảm ga để vòng quay hẹp lại
    const want = coastAssist(state, p, heading(mv.x, mv.z));
    const off = Math.abs(angDiff(p.a, want));
    const S = BALANCE.steer;
    const k = off > S.sharpTurn ? S.sharpTurnSpeed : 1 - (off / S.sharpTurn) * S.turnSlow;
    return steerToward(state, p, want, maxSpeed(state, p) * m * k, dt);
  }
  if (input.target) {
    const dx = input.target.x - p.x, dz = input.target.z - p.z;
    const d = hypot(dx, dz);
    return d > 1.2 ? steerToward(state, p, coastAssist(state, p, heading(dx, dz)), d > 3 ? 99 : 1.2, dt) : steerToward(state, p, p.a, 0, dt);
  }
  return steerManual(state, p, input.turn, input.throttle, dt);
}

/** Đồng đội (chơi chung): lái theo đầu vào thứ hai, tự bắn, chìm thì về Hang ổ hồi sinh. Hàng nhặt được vào kho chung. */
function stepAlly(state: GameState, input: PlayerInput, dt: number): void {
  const a = state.ally!;
  a.invuln = Math.max(0, a.invuln - dt);
  state.allySurge = Math.max(0, state.allySurge - dt);
  state.allySurgeCd = Math.max(0, state.allySurgeCd - dt);
  if (!a.alive || a.sinking > 0) {
    state.allyRespawn -= dt;
    if (state.allyRespawn <= 0 && a.sinking > 0) {
      a.sinking = 0;
      a.alive = true;
      a.hp = a.cls.maxHp;
      a.shield = a.shieldMax;
      a.statuses = [];
      a.x = state.home.dockX + 2.6;
      a.z = state.home.dockZ + 1;
      a.a = 0;
      a.v = 0;
      a.invuln = BALANCE.respawn.invuln;
    }
    return;
  }
  if (drive(state, a, input, dt)) damageShip(state, a, BALANCE.ship.rockDamage * state.foe.dmg);
  if (input.skills.includes("windSurge") && state.allySurgeCd <= 0) {
    state.allySurge = BALANCE.skills.windSurge.duration;
    state.allySurgeCd = skillMax(state, "windSurge");
    a.statuses = a.statuses.filter((st) => st.type !== "torn_sails");
  }
  autoFire(state, a, dt);
  if (a.weapons.some((w) => w.hasTarget)) state.calm = 0;
}

/** Tàu phe ta mà tàu địch s nhắm: tàu gần hơn giữa người chơi và đồng đội (đang nổi). */
function targetFor(state: GameState, s: Ship): Ship {
  const p = state.player, a = state.ally;
  // ảo ảnh của Cánh Én kéo mọi tàu ở gần
  if (state.decoyId >= 0) {
    const h = state.ships.find((o) => o.id === state.decoyId);
    if (h && hypot(h.x - s.x, h.z - s.z) < 22) return h;
  }
  if (!a || !a.alive || a.sinking > 0) return p;
  if (!p.alive || p.sinking > 0) return a;
  return hypot(a.x - s.x, a.z - s.z) < hypot(p.x - s.x, p.z - s.z) ? a : p;
}

/** Thời gian hồi đầy của một kỹ năng sau thẻ Thủy thủ lành nghề (HUD dùng để vẽ vòng hồi chiêu). */
export function skillMax(state: GameState, sk: SkillId): number {
  return skillCooldown(state, BALANCE.skills[sk].cooldown);
}

/** Kỹ năng người chơi được dùng: hai kỹ năng chung + kỹ năng riêng của dòng tàu đang lái. */
export function skillAllowed(state: GameState, sk: SkillId): boolean {
  return sk === "windSurge" || sk === "patch" || sk === state.loadout.signature;
}

export function useSkill(state: GameState, sk: SkillId): boolean {
  const p = state.player;
  if (state.over || !p.alive || p.sinking > 0 || state.skillCooldown[sk] > 0 || !skillAllowed(state, sk)) return false;
  const S = BALANCE.skills;
  const evo = useEvoSkill(state, sk);
  if (evo === false) return false;
  if (evo) {
    // kỹ năng tàu tiến hóa: đã chạy trong evoskills.ts
  } else if (sk === "windSurge") {
    state.windSurge = S.windSurge.duration;
    p.statuses = p.statuses.filter((st) => st.type !== "torn_sails");
  } else if (sk === "focusVolley") {
    if (autoFire(state, p, 0, true, S.focusVolley.damageMult) === 0) return false;
  } else if (sk === "dash") {
    // Lướt sóng: phóng vụt theo hướng mũi tàu, miễn thương trong lúc phóng
    state.dash = S.dash.duration;
    p.v = p.cls.maxSpeed * S.dash.speedMult;
    p.invuln = Math.max(p.invuln, S.dash.invuln);
  } else if (sk === "barrage") {
    if (!barrage(state)) return false;
  } else if (sk === "lockHold") {
    state.holdLock = S.lockHold.duration;
  } else {
    // Vá tàu tốn 1 món trên boong (GDD: đổi chiến lợi phẩm lấy mạng sống)
    if (state.cargo.length === 0 || p.hp >= p.cls.maxHp) return false;
    state.cargo.pop();
    p.hp = Math.min(p.cls.maxHp, p.hp + p.cls.maxHp * S.patch.healFrac);
    p.statuses = p.statuses.filter((st) => st.type !== "burn" && st.type !== "breach");
  }
  state.skillCooldown[sk] = skillMax(state, sk);
  if (sk === state.loadout.signature) state.stats.skills++;
  state.events.push({ type: "skill", skill: sk });
  return true;
}

/** Pháo kích (Tàu Pháo): đạn cối rơi rải quanh mục tiêu (đánh dấu, hoặc gần nhất trong tầm). */
function barrage(state: GameState): boolean {
  const p = state.player, B = BALANCE.skills.barrage;
  let t: Ship | null = null;
  let bd = B.range;
  for (const o of state.ships) {
    if (!targetable(o) || !hostile(state, p, o)) continue;
    const d = hypot(o.x - p.x, o.z - p.z);
    if (state.focusId === o.id && d <= B.range) {
      t = o;
      break;
    }
    if (d < bd) {
      bd = d;
      t = o;
    }
  }
  if (!t) return false;
  const W = WEAPONS.mortar!;
  for (let i = 0; i < B.shells; i++) {
    const a = state.rng.range(0, Math.PI * 2), r = i === 0 ? 0 : state.rng.range(0.4, B.spread);
    const tx = t.x + dcos(a) * r, tz = t.z + dsin(a) * r;
    const flight = state.rng.range(B.minFlight, B.maxFlight);
    state.projectiles.push({
      id: state.nextId++, ownerId: p.id, faction: "player", x: p.x, z: p.z,
      vx: (tx - p.x) / flight, vz: (tz - p.z) / flight, age: 0, life: flight,
      damage: B.damage * (1 + state.mods.damage), armorPen: W.armorPen, weaponId: "mortar", lob: true, aoe: B.aoe,
      crit: BALANCE.combat.critChance + state.mods.crit, statuses: [], vsSlowed: 0,
    });
  }
  state.events.push({ type: "fire", x: p.x, z: p.z, a: heading(t.x - p.x, t.z - p.z), faction: "player", weaponId: "mortar" });
  return true;
}

function bank(state: GameState, gold: number): void {
  state.stats.gold += gold;
  state.stats.goldBanked += gold;
}

function stepDocks(state: GameState, dt: number): void {
  const crew = [state.player, state.ally].filter((o): o is Ship => !!o && o.alive && o.sinking === 0);
  if (!crew.length) return;
  const C = BALANCE.cargo;
  // chất rương ở bến đảo kho báu
  const dock = state.islands.find((I) => I.kind === "treasure" && I.chests > 0 && crew.some((p) => p.v < C.dockMaxSpeed && nearIsland(I, p.x, p.z, C.dockRadius)));
  if (dock) {
    state.loadTimer += dt;
    if (state.loadTimer >= C.loadInterval) {
      state.loadTimer = 0;
      if (addCargo(state, "chest")) {
        dock.chests--;
        state.stats.chests++;
        state.events.push({ type: "load", kind: "chest" });
      }
    }
  } else state.loadTimer = 0;

  // cất hàng ở Hang ổ (Bến cảng mở rộng cất nhanh hơn; Kế toán cộng vàng)
  const atHome = crew.some((p) => nearIsland(state.home, p.x, p.z, C.dockRadius + 0.3) && p.v < C.dockMaxSpeed + 0.6);
  if (atHome && state.cargo.length > 0) {
    state.unloadTimer += dt;
    if (state.unloadTimer >= C.unloadInterval / state.loadout.unloadMult) {
      state.unloadTimer = 0;
      const kind = state.cargo.pop()!;
      const L = LOOT[kind];
      const gold = Math.round(L.gold * (1 + state.mods.bankGold));
      bank(state, gold);
      state.stats.wood += L.wood;
      state.stats.iron += L.iron;
      state.haul++;
      state.events.push({ type: "bank", kind, gold });
      gainXp(state, BALANCE.xp.perBanked);
      stageDelivered(state);
    }
  } else state.unloadTimer = 0;

  // một lần cập bến = một chuyến hàng: rời bến hoặc cất hết thì chốt thưởng
  if (state.haul > 0 && (state.cargo.length === 0 || !atHome)) {
    const bonus = Math.round(haulBonus(state.haul) * (1 + state.mods.bankGold) * haulTalent(state, state.haul));
    bank(state, bonus);
    state.stats.biggestHaul = Math.max(state.stats.biggestHaul, state.haul);
    state.events.push({ type: "haul", count: state.haul, bonus });
    state.haul = 0;
  }

  // sửa tàu gần Hang ổ
  for (const p of crew)
    if (hypot(p.x - state.home.x, p.z - state.home.z) < state.home.r + 6 && p.hp < p.cls.maxHp) p.hp = Math.min(p.cls.maxHp, p.hp + p.cls.maxHp * BALANCE.ship.homeRepair * dt);
}

function stepSinking(state: GameState, dt: number): void {
  for (let i = state.ships.length - 1; i >= 0; i--) {
    const s = state.ships[i]!;
    if (s.sinking <= 0) continue;
    s.sinking += dt;
    s.v *= 0.95;
    if (s !== state.player && s !== state.ally && s.sinking > 3) {
      s.alive = false;
      state.ships.splice(i, 1);
    }
  }
}

function stepLoot(state: GameState, dt: number): void {
  const p = state.player;
  const C = BALANCE.cargo;
  const R = C.pickupRadius * (1 + state.mods.pickup);
  for (let i = state.loot.length - 1; i >= 0; i--) {
    const L = state.loot[i]!;
    L.age += dt;
    L.grace -= dt;
    if (L.age > C.floatSeconds) {
      state.loot.splice(i, 1);
      continue;
    }
    if (L.grace > 0 || p.sinking > 0 || !p.alive) continue;
    const al = state.ally, nearAlly = !!al && al.alive && al.sinking === 0 && hypot(L.x - al.x, L.z - al.z) < R;
    if (hypot(L.x - p.x, L.z - p.z) >= R && !nearAlly) continue;
    collectLoot(state, i);
  }
}

/** Khiên tự hồi khi đã ngớt trúng đạn một lúc (bão điện từ của hiểm họa vùng làm khiên tắt hẳn). */
function stepShield(state: GameState, s: Ship, dt: number): void {
  if (s.shieldMax <= 0 || !s.alive || s.sinking > 0 || stormOn(state)) return;
  if (s.shieldWait > 0) {
    s.shieldWait -= dt;
    return;
  }
  if (s.shield >= s.shieldMax) return;
  s.shield = Math.min(s.shieldMax, s.shield + s.shieldMax * BALANCE.shield.regenFrac * dt);
  if (s.shield >= s.shieldMax && s === state.player) state.events.push({ type: "shield", shipId: s.id, x: s.x, z: s.z, what: "up" });
}

/** Nhặt món hàng trôi thứ i vào khoang hoặc túi (false nếu khoang đầy). */
export function collectLoot(state: GameState, i: number): boolean {
  const L = state.loot[i]!;
  if (isCargo(L.kind)) {
    if (state.cargo.length >= state.player.cls.cargoCapacity) return false;
    state.cargo.push(L.kind);
  } else if (L.kind === "map") addMapPiece(state);
  else if (L.kind === "pearl") state.pocket.pearls++;
  else state.pocket.shards++;
  state.loot.splice(i, 1);
  state.events.push({ type: "pickup", kind: L.kind });
  return true;
}

// ---------------- AI ----------------

function stepAi(state: GameState, s: Ship, dt: number): void {
  // tàu buôn lưu động và Kraken do src/core/happen.ts điều khiển
  if (s.sinking > 0 || s.faction === "trader" || s.faction === "monster" || s.attach) return;
  const p = targetFor(state, s);
  const playerUp = p.alive && p.sinking === 0;
  const dP = hypot(s.x - p.x, s.z - p.z);

  if (s.faction === "merchant") {
    const gold = s.cls.id === "gold_ship" || s.cls.id === "gold_convoy";
    if (playerUp && dP < (gold ? 11 : 7) && s.ai.flee <= 0) s.ai.flee = gold ? 5 : 4;
    if (s.ai.flee > 0) {
      s.ai.flee -= dt;
      // chạy ra xa người chơi; sát mép bản đồ thì pha thêm hướng vào trong để chạy vòng theo mép
      let fx = s.x - p.x, fz = s.z - p.z;
      const r = hypot(s.x, s.z), m = BALANCE.fleeEdgeMargin;
      if (r > state.radius - m && r > 0) {
        const k = Math.min(1, (r - (state.radius - m)) / m) * 2 * (hypot(fx, fz) || 1);
        fx -= (s.x / r) * k;
        fz -= (s.z / r) * k;
      }
      steerToward(state, s, avoidHeading(state, s, s.x + fx, s.z + fz), s.cls.maxSpeed, dt);
    } else {
      if (hypot(s.ai.tx - s.x, s.ai.tz - s.z) < 4) randomTarget(state.rng, state, s);
      steerToward(state, s, avoidHeading(state, s, s.ai.tx, s.ai.tz), s.cls.maxSpeed * 0.6, dt);
    }
    return;
  }

  // hộ tống: bám theo thuyền vàng tới khi người chơi lại gần (16 đơn vị)
  if (s.ai.guard !== undefined) {
    const g = state.ships.find((o) => o.id === s.ai.guard && o.sinking === 0);
    if (!g) s.ai.guard = undefined;
    else if (!playerUp || (dP > 16 && hypot(g.x - p.x, g.z - p.z) > 16)) {
      const bx = g.x - dsin(g.a) * 3 + dcos(g.a) * s.ai.side * 2.5, bz = g.z - dcos(g.a) * 3 - dsin(g.a) * s.ai.side * 2.5;
      steerToward(state, s, avoidHeading(state, s, bx, bz), Math.min(s.cls.maxSpeed, g.v + 1.2), dt);
      autoFire(state, s, dt);
      return;
    }
  }
  // đối thủ đấu trường
  if (s.faction === "rival") {
    stepRival(state, s, p, playerUp, dt);
    return;
  }
  // bị mua chuộc: ngừng bắn, lảng ra
  if (s.truce > 0) {
    s.truce -= dt;
    steerToward(state, s, avoidHeading(state, s, s.x + dsin(truceHeading(s, p)) * 8, s.z + dcos(truceHeading(s, p)) * 8), s.cls.maxSpeed * 0.5, dt);
    return;
  }
  if (s.cls.ai && stepFoe(state, s, p, playerUp, dt)) return;
  if (s.ghost) return;
  // pháo đài đứng yên: chỉ bắn
  if (s.cls.maxSpeed === 0) {
    autoFire(state, s, dt);
    return;
  }
  // hải quân: giữ mình ngang mạn người chơi ở cự ly ~7 để xoay mạn bắn
  if (!playerUp) {
    if (hypot(s.ai.tx - s.x, s.ai.tz - s.z) < 4) randomTarget(state.rng, state, s);
    steerToward(state, s, avoidHeading(state, s, s.ai.tx, s.ai.tz), s.cls.maxSpeed * 0.5, dt);
  } else {
    const rx = -dcos(p.a), rz = dsin(p.a);
    s.ai.side = (s.x - p.x) * rx + (s.z - p.z) * rz >= 0 ? 1 : -1;
    const K = BALANCE.spawn.navyKeepDistance;
    const tx = p.x + rx * s.ai.side * K, tz = p.z + rz * s.ai.side * K;
    const far = dP > 16;
    steerToward(state, s, avoidHeading(state, s, tx, tz), far ? s.cls.maxSpeed : s.cls.maxSpeed * 0.75, dt);
  }
  autoFire(state, s, dt);
}

function stepSpawns(state: GameState, dt: number): void {
  const S = BALANCE.spawn, W = BALANCE.wanted;
  const merchants = state.ships.filter((s) => s.faction === "merchant" && s.sinking === 0).length;
  if (merchants < S.merchants && state.rng.next() < dt / S.merchantRespawn) spawnShip(state, SHIPS.merchant!);

  if (state.endless) return;
  // truy nã giảm dần khi yên ắng đủ lâu
  if (state.wanted > 0 && state.t - state.lastCrime > W.calmAfter) {
    const before = Math.floor(state.wanted);
    state.wanted = Math.max(0, state.wanted - dt / W.decaySeconds);
    if (Math.floor(state.wanted) !== before) state.events.push({ type: "wanted", stars: Math.floor(state.wanted) });
  }
  const stars = Math.floor(state.wanted);
  // mỗi sao truy nã thêm 1 tàu tuần tra và tới dồn dập hơn
  let want = stars;
  for (const e of S.navySchedule) if (state.t >= e.at) want = e.count + stars;
  want = Math.min(W.maxPatrols, want);
  const navy = state.ships.filter((s) => s.cls.id === "navy_patrol" && s.sinking === 0).length;
  const gap = S.navyMinGap * Math.max(0.4, 1 - W.gapPerStar * stars);
  if (navy < want && state.t - state.lastNavySpawn > gap) {
    state.lastNavySpawn = state.t;
    spawnShip(state, SHIPS.navy_patrol!);
    state.events.push({ type: "navy" });
  }
  if (!state.admiralSpawned && stars >= W.admiralStars && state.t >= W.admiralAfter) {
    state.admiralSpawned = true;
    spawnShip(state, SHIPS.navy_admiral!);
    state.events.push({ type: "admiral" });
  }
}
