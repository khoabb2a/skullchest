import { BALANCE, LOOT } from "../data/balance";
import { SHIPS } from "../data/ships";
import { STAGE_RESPAWNS, SWEEP_RADIUS, type StageDef } from "../data/stages";
import type { CargoKind } from "../data/types";
import { isCargo, spawnShip } from "./actions";
import { datan2, dcos, dsin, hypot, TAU } from "./math";
import type { GameState, Ship, StageState } from "./state";
import { freeSeaPoint, islandRadiusAt } from "./world";
import { chargeUlt } from "./ultimate";
import { ARENA } from "../data/trials";
import { openChoice } from "./cards";
import { spawnFoe, spawnRival } from "./rivals";
import { startBoss } from "./bosses";
import { spawnCarrier } from "./carrier";
import { setupHazard } from "./hazard";
import { foeScale } from "../data/foes";
import { ENDLESS } from "../data/meta";
import { ADS } from "../data/ads";
import { ULT } from "../data/ultimates";

// Màn chơi (GDD v2): mục tiêu theo loại màn, đợt địch, tháp pháo, thuyền vàng, thắng/thua, tính sao.
// Lõi thuần: không DOM, không three. main.ts đọc state.stage để vẽ HUD và bảng kết quả.

export function newStageState(def: StageDef): StageState {
  return {
    def, progress: 0, wave: -1, waveIds: [], nextWaveAt: def.waveDelay ?? 4, targets: [], delivered: 0,
    result: "", reason: "", endT: 0, doneAt: 0, hpAtEnd: 0, swept: [], stars: [false, false, false], score: 0, revive: 0, reviveUsed: def.kind === "duel" || def.kind === "goldrush",
  };
}

/** Độ dài màn (hoặc chuyến biển mở) tính bằng giây. */
export function runLength(state: GameState): number {
  return state.stage ? state.stage.def.time : BALANCE.runSeconds;
}

const alive = (state: GameState, id: number): Ship | undefined => state.ships.find((s) => s.id === id && s.alive && s.sinking === 0);

/** Đặt địch ban đầu của màn: tàu buôn, tháp pháo, thuyền vàng và hộ tống. */
export function setupStage(state: GameState): void {
  const S = state.stage!;
  const D = S.def;
  for (let i = 0; i < D.merchants; i++) spawnShip(state, SHIPS.merchant!);
  if (D.kind === "fort") {
    const I = state.islands.find((x) => x.fort)!;
    const n = D.map.towers ?? D.goal;
    // tháp đứng trên bãi đá ngầm sát bờ, rải đều quanh đảo, mặt quay ra biển
    for (let k = 0; k < n; k++) {
      const a = I.dockAngle + Math.PI / n + (k / n) * TAU;
      const r = islandRadiusAt(I, a) + 1.3;
      const t = spawnShip(state, SHIPS.fort_tower!, [I.x + dcos(a) * r, I.z + dsin(a) * r]);
      t.v = 0;
      t.a = datan2(dcos(a), dsin(a));
      S.targets.push(t.id);
    }
  }
  if (D.kind === "goldrush") {
    const g = spawnShip(state, SHIPS.gold_convoy!, [0, -14]);
    S.targets.push(g.id);
    for (let k = 0; k < (D.escorts ?? 0); k++) {
      const e = spawnFoe(state, D.escort ?? "navy_patrol", [g.x + (k ? -4 : 4), g.z - 3]);
      e.ai.guard = g.id;
    }
    // chọn hai thẻ ngay đầu trận cho đáng 45 giây
    state.pendingLevels += 2;
    openChoice(state);
  }
  if (D.kind === "duel") {
    const s = spawnRival(state, Number(D.id.split("-")[1]) || ARENA.crews);
    S.targets.push(s.id);
  }
  if (D.kind === "chase") {
    const [x, z] = freeSeaPoint(state.rng, state.islands, state.radius * 0.45, state.radius - 14, 0, 0, 0);
    const g = spawnShip(state, SHIPS.gold_ship!, [x, z]);
    S.targets.push(g.id);
    for (let k = 0; k < (D.escorts ?? 0); k++) {
      const ang = (k / (D.escorts ?? 1)) * TAU + 0.6;
      const e = spawnFoe(state, D.escort ?? "navy_patrol", [x + dcos(ang) * 3.6, z + dsin(ang) * 3.6]);
      e.ai.guard = g.id;
      e.ai.side = k % 2 ? -1 : 1;
    }
  }
}

/** Danh sách tàu của đợt vô tận thứ k (0 = đợt đầu). */
/** Tàu địch của đợt vô tận thứ k (đếm từ 0): tuần tra, xen dần các loại có lối đánh riêng; mỗi 3 đợt một Tàu chỉ huy, 5 đợt một Đô đốc, 10 đợt một boss. */
export function endlessWave(k: number): string[] {
  const E = ENDLESS, n = Math.min(7, 2 + Math.floor(k / 3)), list: string[] = [];
  const open = k < E.poolFrom ? 0 : Math.min(E.pool.length, 1 + Math.floor((k - E.poolFrom) / 2));
  for (let i = 0; i < n; i++) {
    if (!open || (i % 2 === 0 && k < 14)) list.push("navy_patrol");
    else {
      const id = E.pool[(k * 3 + i * 5) % open]!;
      list.push(id);
      // Tàu Xích Điện đi cặp
      if (id === "chainer") list.push(id);
    }
  }
  if (k % 10 === 9) list.push(E.bosses[Math.floor(k / 10) % E.bosses.length]!);
  else if (k % 5 === 4) list.push("navy_admiral");
  else if (k % 3 === 2) list.push("navy_captain");
  return list;
}

/** Điểm vô tận: đợt đã qua, tàu hạ, hàng chở về, boss. */
export function endlessScore(state: GameState): number {
  const S = state.stage!, E = ENDLESS.score, st = state.stats;
  return Math.max(0, S.wave) * E.wave + st.sunkNavy * E.navy + st.sunkMerchants * E.merchant + st.sunkFighters * E.fighter + S.delivered * E.delivered + st.sunkAdmiral * E.boss;
}

/** Vô tận: đợt kế ra theo nhịp (hoặc 4 giây sau khi hạ hết đợt trước); máu địch tăng dần; hiểm họa đổi mỗi vài đợt. */
function stepEndless(state: GameState): void {
  const S = state.stage!, E = ENDLESS;
  S.score = endlessScore(state);
  if (S.wave >= 0 && S.waveIds.length && S.waveIds.every((id) => !alive(state, id)) && S.nextWaveAt > state.t + 4) S.nextWaveAt = state.t + 4;
  if (state.t < S.nextWaveAt) return;
  S.wave++;
  S.progress = S.wave + 1;
  S.nextWaveAt = state.t + E.gap;
  if (S.wave > 0 && S.wave % E.hazardEvery === 0) setupHazard(state, E.hazards[(S.wave / E.hazardEvery - 1) % E.hazards.length]!);
  // boss trước còn sống thì đợt này không ra thêm boss (mỗi trận chỉ chạy một kịch bản boss)
  const p = state.player, list = endlessWave(S.wave).filter((id) => !state.boss || !SHIPS[id]?.boss);
  state.foe = foeScale(E.power(S.wave));
  const [cx, cz] = freeSeaPoint(state.rng, state.islands, state.radius * 0.5, state.radius - 10, p.x, p.z, state.radius * 0.55);
  S.waveIds = list.map((id, k) => {
    const a = (k / list.length) * TAU, r = k > 4 ? 6.5 : 3.5;
    const s = spawnShip(state, SHIPS[id]!, [cx + dcos(a) * r * Math.min(1, k), cz + dsin(a) * r * Math.min(1, k)]);
    s.a = datan2(p.x - s.x, p.z - s.z);
    if (s.cls.carrier) spawnCarrier(state, s);
    if (s.cls.boss) startBoss(state, s);
    return s.id;
  });
  state.events.push({ type: "wave", n: S.wave + 1, total: 0 });
}

/** Ra một đợt địch ở mép biển, phía xa người chơi. */
function spawnWave(state: GameState): void {
  const S = state.stage!;
  const list = S.def.waves?.[S.wave] ?? [];
  const p = state.player;
  // Quái Xúc Tu không phải tàu: trồi lên tại chỗ, đầu nó là mục tiêu
  if (list[0] === "kraken") {
    state.happen.kraken = { at: 0, phase: 0, x: 0, z: 0, headId: null, tentacles: [], t: 0, away: 0, kills: 0, regrow: 0, vortex: 0, boss: true };
    S.waveIds = [];
    state.events.push({ type: "wave", n: 1, total: S.def.waves?.length ?? 1 });
    return;
  }
  const big = list.some((id) => (SHIPS[id.split("*")[0]!]?.radius ?? 1) > 2);
  const [cx, cz] = freeSeaPoint(state.rng, state.islands, state.radius * (big ? 0.5 : 0.55), state.radius - (big ? 16 : 10), p.x, p.z, state.radius * (big ? 0.45 : 0.6));
  S.waveIds = list.map((id, k) => {
    const a = (k / Math.max(1, list.length)) * TAU;
    const r = list.length > 4 && k > 3 ? 6.5 : 3.5;
    const s = spawnFoe(state, id, [cx + dcos(a) * r * Math.min(1, k), cz + dsin(a) * r * Math.min(1, k)]);
    s.a = datan2(p.x - s.x, p.z - s.z);
    if (s.cls.carrier) spawnCarrier(state, s);
    if (s.cls.boss) startBoss(state, s);
    return s.id;
  });
  if (S.def.kind === "boss" && S.wave === 0) S.targets = [S.waveIds[0]!];
  state.events.push({ type: "wave", n: S.wave + 1, total: S.def.waves?.length ?? 1 });
}

/** Hồi sinh thêm một lần sau khi xem quảng cáo (hành động ngoài bước, ghi vào nhật ký trận). */
export function reviveNow(state: GameState): boolean {
  const S = state.stage;
  if (!S || S.revive <= 0) return false;
  S.revive = 0;
  state.extraLives++;
  state.respawnTotal = state.respawnTimer = 1.5;
  return true;
}

/** Không xem quảng cáo: thua luôn. */
export function giveUp(state: GameState): boolean {
  const S = state.stage;
  if (!S || S.revive <= 0) return false;
  S.revive = 0;
  lose(state, `Tàu nổ lần thứ ${state.stats.timesSunk}`);
  return true;
}

/** Một món vừa chở về bến (gọi từ stepDocks). */
export function stageDelivered(state: GameState): void {
  chargeUlt(state, ULT.perDelivery);
  const S = state.stage;
  if (!S || S.result) return;
  S.delivered++;
  if (S.def.kind === "raid") {
    S.progress = S.delivered;
    state.events.push({ type: "goalUp", progress: S.progress, goal: S.def.goal });
  }
}

/** Tàu người chơi chìm: quá số lần hồi sinh thì thua màn. Trả về true nếu màn đã thua. */
export function stagePlayerSunk(state: GameState): boolean {
  const S = state.stage;
  if (!S || S.result) return false;
  if (state.stats.timesSunk > (S.def.lives ?? STAGE_RESPAWNS) + state.extraLives) {
    // lần chìm cuối: mời xem quảng cáo hồi sinh thêm một lần (mỗi màn một lần), hết giờ thì thua
    if (!S.reviveUsed) {
      S.reviveUsed = true;
      S.revive = ADS.reviveOffer;
      state.events.push({ type: "reviveOffer" });
      return true;
    }
    lose(state, `Tàu nổ lần thứ ${state.stats.timesSunk}`);
    return true;
  }
  return false;
}

/** Màn đã ngã ngũ: bỏ thẻ lên cấp đang chờ (chọn lúc này không còn ích gì, lại làm chậm bảng kết quả). */
function dropChoice(state: GameState): void {
  state.choice = null;
  state.pendingLevels = 0;
}

function lose(state: GameState, reason: string): void {
  const S = state.stage!;
  dropChoice(state);
  S.result = "lost";
  S.reason = reason;
  S.doneAt = state.t;
  S.endT = state.t + 2.6;
  state.events.push({ type: "stageEnd", won: false, reason });
}

function win(state: GameState): void {
  const S = state.stage!;
  const p = state.player;
  dropChoice(state);
  S.result = "won";
  S.doneAt = state.t;
  S.endT = state.t + 2.2;
  S.hpAtEnd = p.sinking > 0 ? 0 : Math.max(0, p.hp / p.cls.maxHp);
  p.invuln = 99;
  // hàng trên boong và hàng trôi quanh đó đổi thành thưởng (thủy thủ vớt nốt)
  S.swept = [...state.cargo];
  state.cargo = [];
  for (let i = state.loot.length - 1; i >= 0; i--) {
    const L = state.loot[i]!;
    if (isCargo(L.kind) && hypot(L.x - p.x, L.z - p.z) < SWEEP_RADIUS) {
      S.swept.push(L.kind as CargoKind);
      state.loot.splice(i, 1);
    }
  }
  const st3 = S.def.star3;
  S.stars = [
    true,
    state.stats.timesSunk === 0,
    st3.kind === "hp" ? S.hpAtEnd * 100 >= st3.value : st3.kind === "time" ? state.t <= st3.value : state.stats.biggestHaul >= st3.value,
  ];
  state.events.push({ type: "stageEnd", won: true, reason: "" });
}

/** Số sao đạt được (0 nếu chưa thắng). */
export function starCount(S: StageState): number {
  return S.result === "won" ? S.stars.filter(Boolean).length : 0;
}

/** Sao đang giữ được trong lúc chơi (để HUD sáng/tắt): thắng, không chìm, mục tiêu riêng. */
export function liveStars(state: GameState): [boolean, boolean, boolean] {
  const S = state.stage!;
  if (S.result) return S.stars;
  const st3 = S.def.star3, p = state.player;
  return [
    false,
    state.stats.timesSunk === 0,
    st3.kind === "hp" ? p.hp / p.cls.maxHp * 100 >= st3.value : st3.kind === "time" ? state.t <= st3.value : Math.max(state.stats.biggestHaul, state.haul) >= st3.value,
  ];
}

/** Giá trị hàng (vàng đã cộng Kế toán, gỗ, sắt) của một danh sách món. */
export function cargoValue(state: GameState, kinds: CargoKind[]): { gold: number; wood: number; iron: number } {
  let gold = 0, wood = 0, iron = 0;
  for (const k of kinds) {
    const L = LOOT[k];
    gold += Math.round(L.gold * (1 + state.mods.bankGold));
    wood += L.wood;
    iron += L.iron;
  }
  return { gold, wood, iron };
}

/** Một bước của màn: giữ tàu buôn, tuần tra, đợt địch, kiểm tra thắng/thua. */
export function stepStage(state: GameState, dt: number): void {
  const S = state.stage!;
  const D = S.def;
  if (S.revive > 0) {
    S.revive -= dt;
    if (S.revive <= 0) {
      S.revive = 0;
      lose(state, `Tàu nổ lần thứ ${state.stats.timesSunk}`);
    }
    return;
  }
  if (S.result) {
    if (state.t >= S.endT) {
      state.over = true;
      state.choice = null;
      state.events.push({ type: "end" });
    }
    return;
  }
  // tàu buôn: giữ đủ số (chỉ tàu buôn thường, không tính thuyền vàng)
  const merchants = state.ships.filter((s) => s.cls.id === "merchant" && s.sinking === 0).length;
  if (merchants < D.merchants && state.rng.next() < dt / BALANCE.spawn.merchantRespawn) spawnShip(state, SHIPS.merchant!);
  // tuần tra theo lịch của màn (+ truy nã nếu màn có)
  stepPatrols(state, dt);

  const waves = D.waves ?? [];
  if (D.kind === "endless") stepEndless(state);
  if (D.kind === "fleet") {
    if (S.wave < 0) {
      if (state.t >= S.nextWaveAt) {
        S.wave = 0;
        spawnWave(state);
      }
    } else if (S.waveIds.every((id) => !alive(state, id))) {
      if (S.progress < S.wave + 1) {
        // đợt vừa sạch: tính tiến độ, nghỉ 3 giây rồi ra đợt kế
        S.progress = S.wave + 1;
        state.events.push({ type: "goalUp", progress: S.progress, goal: waves.length });
        if (S.progress >= waves.length) {
          win(state);
          return;
        }
        S.nextWaveAt = state.t + 3;
      } else if (state.t >= S.nextWaveAt) {
        S.wave++;
        spawnWave(state);
      }
    }
  }
  if (D.kind === "boss") {
    if (S.wave < 0) {
      if (state.t >= S.nextWaveAt) {
        S.wave = 0;
        spawnWave(state);
      }
    } else {
      // đợt 2 ra khi boss còn nửa máu; thắng khi boss chìm
      const K = state.happen.kraken;
      if (K?.boss) {
        if (K.headId === null) return;
        S.targets = [K.headId];
      }
      const boss = state.ships.find((s) => s.id === S.targets[0]);
      if (S.wave === 0 && boss && boss.hp < boss.cls.maxHp * 0.5 && waves.length > 1) {
        S.wave = 1;
        spawnWave(state);
      }
      if (!alive(state, S.targets[0] ?? -1)) {
        S.progress = 1;
        win(state);
        return;
      }
    }
  }
  if (D.kind === "fort") {
    const left = S.targets.filter((id) => alive(state, id)).length;
    const down = S.targets.length - left;
    if (down !== S.progress) {
      S.progress = down;
      state.events.push({ type: "towerDown", left });
    }
    if (left === 0) {
      win(state);
      return;
    }
  }
  if (D.kind === "chase" && S.targets.length && !alive(state, S.targets[0]!)) {
    S.progress = 1;
    win(state);
    return;
  }
  if (D.kind === "raid" && S.progress >= D.goal) {
    win(state);
    return;
  }
  if (D.kind === "duel") {
    const foe = state.ships.find((s) => s.id === S.targets[0]);
    if (!alive(state, S.targets[0]!)) {
      S.progress = 1;
      win(state);
      return;
    }
    // hết giờ: ai còn nhiều máu hơn (theo phần trăm) thì thắng
    if (state.t >= D.time && foe) {
      const p = state.player;
      if (p.sinking === 0 && p.hp / p.cls.maxHp > foe.hp / foe.cls.maxHp) win(state);
      else lose(state, "Hết giờ, đối thủ còn khoẻ hơn");
      return;
    }
  }
  if (state.t >= D.time) {
    if (D.kind === "goldrush") win(state);
    else lose(state, "Hết giờ");
  }
}

function stepPatrols(state: GameState, dt: number): void {
  const D = state.stage!.def, S = BALANCE.spawn, W = BALANCE.wanted;
  if (D.wanted && state.wanted > 0 && state.t - state.lastCrime > W.calmAfter) {
    const before = Math.floor(state.wanted);
    state.wanted = Math.max(0, state.wanted - dt / W.decaySeconds);
    if (Math.floor(state.wanted) !== before) state.events.push({ type: "wanted", stars: Math.floor(state.wanted) });
  }
  if (!D.patrols.length) return;
  const stars = D.wanted ? Math.floor(state.wanted) : 0;
  const gap = S.navyMinGap * Math.max(0.4, 1 - W.gapPerStar * stars);
  if (state.t - state.lastNavySpawn <= gap) return;
  // tàu của đợt / hộ tống không tính vào tuần tra
  const busy = new Set([...(state.stage!.waveIds ?? [])]);
  // mỗi lớp tàu tuần tra đếm riêng; truy nã chỉ thêm tàu của lớp chính
  const main = D.patrol ?? "navy_patrol";
  for (const kind of new Set(D.patrols.map((e) => e.id ?? main))) {
    let want = 0;
    for (const e of D.patrols) if ((e.id ?? main) === kind && state.t >= e.at) want = e.count;
    if (want === 0) continue;
    want = Math.min(W.maxPatrols, want + (kind === main ? stars : 0));
    const navy = state.ships.filter((s) => s.cls.id === kind && s.sinking === 0 && !busy.has(s.id) && s.ai.guard === undefined).length;
    if (navy >= want) continue;
    state.lastNavySpawn = state.t;
    const s = spawnFoe(state, kind);
    // Tàu Xích Điện luôn ra đủ cặp
    if (s.cls.ai === "chain" && navy + 1 < want) spawnFoe(state, kind, [s.x + 3.5, s.z]);
    state.events.push({ type: "navy" });
    return;
  }
}
