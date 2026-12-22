import { BALANCE } from "../data/balance";
import { SHIPS } from "../data/ships";
import type { CargoKind, LootKind } from "../data/types";
import { WEAPONS } from "../data/weapons";
import { addCargo, addWanted, damageShip, dropLoot, gainXp, spawnShip } from "./actions";
import { orbRing } from "./bosses";
import { KRAKEN_BOSS } from "../data/foes";
import { openChoice } from "./cards";
import { datan2, dcos, dsin, fwdX, fwdZ, hypot, TAU } from "./math";
import { maxSpeed } from "./ship";
import type { GameState, Happenings, TentacleState, TradeOffer } from "./state";
import { freeSeaPoint, islandDistance, islandRadiusAt } from "./world";

// Sự kiện lớn trong chuyến (GDD "Sự kiện trong chuyến", "Kẻ thù bản đầu"):
// cá voi và sóng lớn, tàu buôn lưu động, mảnh bản đồ → kho báu bí mật, Kraken Vực Thẳm hai giai đoạn.

export function planHappenings(state: GameState): Happenings {
  const E = BALANCE.events, rng = state.rng;
  if (state.endless) return { whale: null, trader: null, treasure: null, kraken: null };
  const D = state.stage?.def;
  if (D)
    return {
      whale: D.whaleAt !== undefined ? { at: D.whaleAt, phase: "wait", t: 0, x: 0, z: 0, r: 0, passed: false } : null,
      trader: D.traderAt !== undefined ? { at: D.traderAt, shipId: null, until: 0, offers: [], robbed: false, docked: false, left: false } : null,
      treasure: null,
      kraken: null,
    };
  return {
    whale: { at: rng.range(E.whaleWindow[0], E.whaleWindow[1]), phase: "wait", t: 0, x: 0, z: 0, r: 0, passed: false },
    trader: rng.next() < E.traderChance ? { at: rng.range(E.traderWindow[0], E.traderWindow[1]), shipId: null, until: 0, offers: [], robbed: false, docked: false, left: false } : null,
    treasure: null,
    kraken: state.loadout.krakenEnabled ? { at: BALANCE.kraken.lairAt, phase: 0, x: 0, z: 0, headId: null, tentacles: [], t: 0, away: 0, kills: 0, regrow: 0, vortex: 0 } : null,
  };
}

export function stepHappenings(state: GameState, dt: number): void {
  for (let i = state.telegraphs.length - 1; i >= 0; i--) {
    const g = state.telegraphs[i]!;
    g.t -= dt;
    if (g.t < -0.3) state.telegraphs.splice(i, 1);
  }
  stepWhale(state, dt);
  stepTrader(state);
  stepTreasure(state, dt);
  stepKraken(state, dt);
}

/** Điểm ngoài biển cách các đảo ít nhất minIsland, trong vòng tròn quanh (cx, cz). */
function openWater(state: GameState, cx: number, cz: number, rMin: number, rMax: number, minIsland: number, minHome = 0): [number, number] {
  let best: [number, number] = [cx + rMin, cz], bestD = -1;
  for (let k = 0; k < 60; k++) {
    const a = state.rng.range(0, TAU), d = state.rng.range(rMin, rMax);
    const x = cx + dcos(a) * d, z = cz + dsin(a) * d;
    if (hypot(x, z) > state.radius - 12 || hypot(x - state.home.x, z - state.home.z) < minHome) continue;
    const di = Math.min(...state.islands.map((I) => islandDistance(I, x, z)));
    if (di >= minIsland) return [x, z];
    if (di > bestD) {
      bestD = di;
      best = [x, z];
    }
  }
  return best;
}

// ---------------- cá voi ----------------

function stepWhale(state: GameState, dt: number): void {
  const W = state.happen.whale;
  if (!W || W.phase === "done") return;
  const p = state.player, E = BALANCE.events;
  if (W.phase === "wait") {
    if (state.t < W.at || p.sinking > 0) return;
    [W.x, W.z] = openWater(state, p.x, p.z, E.whaleDistance, E.whaleDistance + 3, 3);
    W.phase = "warn";
    W.t = E.whaleWarn;
    state.events.push({ type: "whaleWarn", x: W.x, z: W.z });
  } else if (W.phase === "warn") {
    W.t -= dt;
    if (W.t <= 0) {
      W.phase = "wave";
      W.r = 0;
      state.events.push({ type: "whaleWave", x: W.x, z: W.z });
    }
  } else {
    W.r += E.waveSpeed * dt;
    const d = hypot(p.x - W.x, p.z - W.z);
    if (!W.passed && d < W.r && p.sinking === 0) {
      W.passed = true;
      // sóng lớn: chở nhiều mà chạy nhanh thì rơi 1 món (giảm tốc để giữ chồng hàng)
      const dropped = state.cargo.length >= E.waveCargo && p.v > maxSpeed(state, p) * E.waveSpeedFrac;
      if (dropped) {
        const top = state.cargo.pop()!;
        dropLoot(state, p.x, p.z, [top], 1.2);
      }
      state.events.push({ type: "whaleHit", dropped });
    }
    if (W.r > E.waveMaxRadius) W.phase = "done";
  }
}

// ---------------- tàu buôn lưu động ----------------

function makeOffers(state: GameState): TradeOffer[] {
  const P = BALANCE.events.traderPrices;
  const out: TradeOffer[] = [
    { id: "card", name: "Thẻ nâng cấp", desc: "Chọn ngay 1 trong 3 thẻ", price: P.card, sold: false },
    { id: "repair", name: "Sửa tàu", desc: "Hồi đầy máu, xoá Cháy và Thủng vỏ", price: P.repair, sold: false },
  ];
  const left = state.loadout.unlearned.filter((w) => !state.blueprints.includes(w));
  if (left.length && state.rng.next() < 0.6) {
    const w = left[Math.floor(state.rng.next() * left.length)]!;
    out.push({ id: "blueprint", name: `Bản vẽ ${WEAPONS[w]!.name}`, desc: "Học luôn khi về Hang ổ", price: P.blueprint, sold: false, weaponId: w });
  } else if (!state.happen.treasure && state.pocket.maps < state.loadout.mapPieces) {
    out.push({ id: "map", name: "Mảnh bản đồ kho báu", desc: "Đủ mảnh thì hiện kho báu bí mật", price: P.map, sold: false });
  } else {
    out.push({ id: "shards", name: "2 mảnh bản vẽ", desc: "Ghép 3 mảnh học 1 bản vẽ ở Lò rèn", price: P.shards, sold: false });
  }
  return out;
}

function stepTrader(state: GameState): void {
  const T = state.happen.trader;
  if (!T || T.left) return;
  const E = BALANCE.events, p = state.player;
  if (T.shipId === null && T.until === 0) {
    if (state.t < T.at) return;
    const [x, z] = openWater(state, p.x, p.z, 16, 30, 6);
    const s = spawnShip(state, SHIPS.trader!, [x, z]);
    s.v = 0;
    T.shipId = s.id;
    T.until = state.t + E.traderStay;
    T.offers = makeOffers(state);
    state.events.push({ type: "trader", x, z });
    return;
  }
  const s = state.ships.find((o) => o.id === T.shipId);
  if (!s || s.sinking > 0) return;
  if (T.robbed) return;
  if (state.t > T.until && !T.docked) {
    state.ships.splice(state.ships.indexOf(s), 1);
    T.shipId = null;
    T.left = true;
    state.events.push({ type: "traderLeft" });
    return;
  }
  const d = hypot(p.x - s.x, p.z - s.z);
  if (!T.docked && p.sinking === 0 && d < E.traderDock + s.cls.radius && p.v < BALANCE.cargo.dockMaxSpeed) {
    T.docked = true;
    state.events.push({ type: "traderOpen" });
  } else if (T.docked && d > E.traderDock + s.cls.radius + 3) T.docked = false;
}

/** Cướp tàu buôn lưu động (nút trong bảng hàng): +1 sao truy nã, một tàu hải quân tới hộ tống, tàu buôn thành mục tiêu. */
export function robTrader(state: GameState): boolean {
  const T = state.happen.trader;
  const s = T && state.ships.find((o) => o.id === T.shipId);
  if (!T || !s || T.robbed || s.sinking > 0) return false;
  T.robbed = true;
  T.docked = false;
  state.focusId = s.id;
  addWanted(state, BALANCE.wanted.perRob);
  spawnShip(state, SHIPS.navy_patrol!, openWater(state, s.x, s.z, 14, 20, 4));
  state.events.push({ type: "robbed" });
  return true;
}

/** Mua một món ở tàu buôn lưu động bằng vàng đã cất trong chuyến. Trả về lý do nếu không mua được. */
export function buyOffer(state: GameState, i: number): string | null {
  const T = state.happen.trader;
  const o = T?.offers[i];
  if (!T || T.robbed) return "Tàu buôn không bán cho kẻ cướp";
  if (!o || o.sold) return "Hết hàng";
  if (state.stats.gold < o.price) return "Chưa đủ vàng đã cất trong chuyến này";
  const p = state.player;
  if (o.id === "repair" && p.hp >= p.cls.maxHp && !p.statuses.length) return "Tàu đang lành lặn";
  state.stats.gold -= o.price;
  o.sold = true;
  state.stats.traded++;
  if (o.id === "card") {
    state.pendingLevels++;
    openChoice(state);
  } else if (o.id === "repair") {
    p.hp = p.cls.maxHp;
    p.statuses = [];
  } else if (o.id === "shards") state.pocket.shards += 2;
  else if (o.id === "map") addMapPiece(state);
  else if (o.id === "blueprint" && o.weaponId) {
    state.blueprints.push(o.weaponId);
    state.events.push({ type: "blueprint", weaponId: o.weaponId });
  }
  state.events.push({ type: "trade", name: o.name });
  return null;
}

// ---------------- bản đồ và kho báu bí mật ----------------

export function addMapPiece(state: GameState): void {
  state.pocket.maps++;
  const need = state.loadout.mapPieces;
  state.events.push({ type: "mapPiece", have: Math.min(state.pocket.maps, need), need });
  if (state.pocket.maps >= need && !state.happen.treasure) revealTreasure(state);
}

function revealTreasure(state: GameState): void {
  const p = state.player;
  // bãi đá ở xa (25–65 đơn vị), chưa từng có kho báu gần đó
  const rocks = state.islands.filter((I) => I.kind === "rock");
  if (!rocks.length) return;
  const score = (d: number): number => -Math.abs(d - 40);
  const I = rocks.slice().sort((a, b) => score(hypot(b.x - p.x, b.z - p.z)) - score(hypot(a.x - p.x, a.z - p.z)))[0]!;
  // chỗ đào ở mép cát quay về phía tâm vịnh (tàu tới được)
  const th = datan2(-I.z, -I.x);
  const r = islandRadiusAt(I, th) * 0.92;
  state.happen.treasure = { islandId: I.id, x: I.x + dcos(th) * r, z: I.z + dsin(th) * r, dig: 0 };
  state.events.push({ type: "treasureMap", x: state.happen.treasure.x, z: state.happen.treasure.z });
}

function stepTreasure(state: GameState, dt: number): void {
  const T = state.happen.treasure;
  if (!T) return;
  const p = state.player, E = BALANCE.events;
  if (p.sinking === 0 && hypot(p.x - T.x, p.z - T.z) < E.digRadius + p.cls.radius && p.v < E.digMaxSpeed) {
    T.dig += dt;
    if (T.dig >= E.digSeconds) {
      const extra: LootKind[] = [];
      for (let i = 0; i < E.treasureChests; i++) if (!addCargo(state, "chest" as CargoKind)) extra.push("chest");
      dropLoot(state, T.x, T.z, [...extra, "pearl", "shard"], 0.3);
      state.stats.treasures++;
      state.pocket.maps = 0;
      state.happen.treasure = null;
      gainXp(state, BALANCE.xp.treasure);
      state.events.push({ type: "dug", x: T.x, z: T.z });
    }
  } else T.dig = Math.max(0, T.dig - dt * 2);
}

// ---------------- Kraken Vực Thẳm ----------------

type K = NonNullable<Happenings["kraken"]>;

function stepKraken(state: GameState, dt: number): void {
  const K = state.happen.kraken;
  if (!K) return;
  const B = BALANCE.kraken, p = state.player;
  if (K.phase === 0) {
    if (state.t < K.at) return;
    if (K.boss) {
      // boss chương: trồi lên cách tàu ta một quãng, đánh tới khi một bên gục
      [K.x, K.z] = openWater(state, 0, 0, state.radius * 0.45, state.radius * 0.62, B.vortexRadius * 0.7, 16);
      awaken(state, K);
      return;
    }
    // xa đảo (xoáy nước không trùm lên bờ) và xa Hang ổ
    [K.x, K.z] = openWater(state, p.x, p.z, 28, 55, B.vortexRadius * 0.8, 30);
    K.phase = 1;
    state.events.push({ type: "krakenLair", x: K.x, z: K.z });
    return;
  }
  if (K.phase === 4) {
    K.vortex = Math.max(0, K.vortex - dt * 0.5);
    return;
  }
  const alive = p.sinking === 0 && p.alive;
  const dP = hypot(p.x - K.x, p.z - K.z);
  if (K.phase === 1) {
    if (alive && dP < B.awakenRadius) awaken(state, K);
    return;
  }
  K.t += dt;
  // ra khỏi vùng Kraken đủ lâu thì nó lặn xuống ngủ lại (trận đánh là lựa chọn, không bắt buộc)
  if (!K.boss && (!alive || dP > B.leaveRadius)) {
    K.away += dt;
    if (K.away > B.sleepAfter) {
      sleep(state, K);
      return;
    }
  } else K.away = 0;
  const head = state.ships.find((o) => o.id === K.headId);
  if (K.phase === 2 && ((K.kills >= B.phase2Kills && K.t > B.phase2Min) || K.t > B.phase2After)) {
    K.phase = 3;
    K.regrow = 1;
    if (head) head.hidden = false;
    state.events.push({ type: "krakenPhase" });
  }
  if (head) head.rise += ((K.phase === 3 ? 1 : 0.12) - head.rise) * Math.min(1, dt * 1.5);
  K.vortex += ((K.phase === 3 ? 1 : 0) - K.vortex) * Math.min(1, dt * 0.5);
  // xoáy nước: kéo tàu vào tâm và cuốn vòng; đầu Kraken chắn giữa không cho đi xuyên
  if (alive && dP > 0.5 && dP < B.vortexRadius && K.vortex > 0.01) {
    const k = K.vortex * (1 - dP / B.vortexRadius);
    const nx = (K.x - p.x) / dP, nz = (K.z - p.z) / dP;
    p.x += (nx * B.vortexPull - nz * B.vortexSwirl) * k * dt;
    p.z += (nz * B.vortexPull + nx * B.vortexSwirl) * k * dt;
  }
  const minD = SHIPS.kraken!.radius + p.cls.radius * 0.8;
  if (alive && dP < minD && dP > 0.01) {
    p.x = K.x + ((p.x - K.x) / dP) * minD;
    p.z = K.z + ((p.z - K.z) / dP) * minD;
  }
  // xúc tu
  K.tentacles = K.tentacles.filter((t) => {
    const s = state.ships.find((o) => o.id === t.shipId);
    if (s && s.sinking === 0) return true;
    removeTelegraph(state, t.telegraphId);
    return false;
  });
  // boss chương: đầu trồi lên thì phun vòng cầu tím có khe hở
  if (K.boss && K.phase === 3 && head && head.sinking === 0 && alive) {
    const O = KRAKEN_BOSS;
    K.orb = (K.orb ?? O.first) - dt;
    if (K.orb <= 0) {
      K.orb = O.every;
      orbRing(state, head, O.count, O.hole, O.speed, O.damage, O.armorPen);
      state.events.push({ type: "sweep", x: K.x, z: K.z });
    }
  }
  if (K.phase === 3) {
    K.regrow -= dt;
    if (K.tentacles.length < (K.boss ? KRAKEN_BOSS.tentacles : B.phase2Tentacles) && K.regrow <= 0) {
      addTentacle(state, K, 0);
      K.regrow = B.regrow;
    }
  }
  for (const t of K.tentacles) stepTentacle(state, K, t, dt);
}

function awaken(state: GameState, K: K): void {
  const head = spawnShip(state, SHIPS.kraken!, [K.x, K.z]);
  head.v = 0;
  head.hidden = true;
  head.rise = 0;
  K.headId = head.id;
  for (let i = 0; i < BALANCE.kraken.tentacles; i++) addTentacle(state, K, i * 0.7);
  K.phase = 2;
  K.t = 0;
  K.away = 0;
  K.kills = 0;
  state.events.push({ type: "krakenWake" });
}

function addTentacle(state: GameState, K: K, delay: number): void {
  const s = spawnShip(state, SHIPS.tentacle!, [K.x, K.z]);
  s.v = 0;
  s.hidden = true;
  s.rise = 0;
  const D = BALANCE.kraken.downTime;
  K.tentacles.push({ shipId: s.id, mode: "down", t: delay + state.rng.range(D[0], D[1]), tx: K.x, tz: K.z, telegraphId: -1 });
}

function sleep(state: GameState, K: K): void {
  const ids = new Set([K.headId, ...K.tentacles.map((t) => t.shipId)]);
  state.ships = state.ships.filter((s) => !ids.has(s.id));
  for (const t of K.tentacles) removeTelegraph(state, t.telegraphId);
  K.tentacles = [];
  K.headId = null;
  K.phase = 1;
  K.vortex = 0;
  K.t = 0;
  K.away = 0;
}

function removeTelegraph(state: GameState, id: number): void {
  const i = state.telegraphs.findIndex((g) => g.id === id);
  if (i >= 0) state.telegraphs.splice(i, 1);
}

function stepTentacle(state: GameState, K: K, t: TentacleState, dt: number): void {
  const s = state.ships.find((o) => o.id === t.shipId);
  if (!s) return;
  const B = BALANCE.kraken, p = state.player;
  const alive = p.sinking === 0 && p.alive;
  t.t -= dt;
  if (t.mode === "down") {
    s.hidden = true;
    s.rise = Math.max(0, s.rise - dt * 3);
    if (t.t <= 0 && alive && hypot(p.x - K.x, p.z - K.z) < B.leaveRadius + (K.boss ? 6 : 0)) {
      // nhắm vào chỗ tàu sắp tới, trong vùng Kraken với tới
      let tx = p.x + fwdX(p.a) * p.v * 0.9 + state.rng.range(-1.2, 1.2);
      let tz = p.z + fwdZ(p.a) * p.v * 0.9 + state.rng.range(-1.2, 1.2);
      const d = hypot(tx - K.x, tz - K.z);
      if (d > B.domain) {
        tx = K.x + ((tx - K.x) / d) * B.domain;
        tz = K.z + ((tz - K.z) / d) * B.domain;
      }
      t.tx = tx;
      t.tz = tz;
      s.x = tx;
      s.z = tz;
      t.mode = "warn";
      t.t = B.telegraph;
      t.telegraphId = state.nextId++;
      state.telegraphs.push({ id: t.telegraphId, x: tx, z: tz, r: B.slamRadius, t: B.telegraph, total: B.telegraph });
    }
  } else if (t.mode === "warn") {
    if (t.t <= 0) {
      removeTelegraph(state, t.telegraphId);
      const hit = alive && hypot(p.x - t.tx, p.z - t.tz) < B.slamRadius + p.cls.radius * 0.6;
      if (hit) damageShip(state, p, B.slamDamage * state.foe.dmg);
      state.events.push({ type: "slam", x: t.tx, z: t.tz, hit });
      t.mode = "up";
      t.t = B.upTime;
      s.hidden = false;
    }
  } else {
    s.rise = Math.min(1, s.rise + dt * 5);
    if (t.t <= 0) {
      const D = B.downTime;
      t.mode = "down";
      t.t = state.rng.range(D[0], D[1]) * (K.phase === 3 ? 0.7 : 1);
      s.hidden = true;
    }
  }
}
