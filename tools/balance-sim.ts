// Mô phỏng cân bằng không giao diện: chạy lõi game trên Node, đo thời gian hạ gục (TTK),
// cho bot chơi cả chuyến (chọn thẻ, mua bán, đào kho báu, né xúc tu) và chơi nối nhiều chuyến
// với hồ sơ Hang ổ để xem nhịp kinh tế. Chạy: npm run sim
import { BALANCE } from "../src/data/balance";
import { SHIPS } from "../src/data/ships";
import { WEAPONS } from "../src/data/weapons";
import { chooseCard, refreshPlayer } from "../src/core/cards";
import { createGame, spawnShip, step } from "../src/core/game";
import { buyOffer } from "../src/core/happen";
import { heading } from "../src/core/math";
import { applyCommand, defaultLoadout, loadoutFromProfile, newProfile, runResult, type Command, type Profile } from "../src/core/profile";
import { emptyInput, type CardOffer, type GameEvent, type GameState, type Loadout, type PlayerInput, type Ship } from "../src/core/state";

const DT = BALANCE.fixedDt;

/** Bot lượn vòng quanh mục tiêu ở cự ly ~6 để hai mạn thay nhau bắn. */
function orbitInput(state: GameState, tx0: number, tz0: number, radius = 6): PlayerInput {
  const p = state.player;
  const dx = p.x - tx0, dz = p.z - tz0;
  const d = Math.hypot(dx, dz) || 1;
  const ang = Math.atan2(dz, dx) + 0.6;
  const tx = tx0 + Math.cos(ang) * radius, tz = tz0 + Math.sin(ang) * radius;
  return { ...emptyInput(), target: d > radius + 8 ? { x: tx0, z: tz0 } : { x: tx, z: tz } };
}

/** Né vùng đỏ báo trước: có vùng sắp đập trúng thì chạy thẳng ra khỏi tâm. */
function dodge(state: GameState): PlayerInput | null {
  const p = state.player;
  for (const g of state.telegraphs) {
    const d = Math.hypot(p.x - g.x, p.z - g.z);
    if (d < g.r + p.cls.radius + 1) {
      const k = 6 / (d || 1);
      return { ...emptyInput(), target: { x: p.x + (p.x - g.x) * k, z: p.z + (p.z - g.z) * k } };
    }
  }
  return null;
}

/** Bot chọn thẻ: sửa tàu khi máu thấp, rồi lên cấp vũ khí, vũ khí hiếm, sát thương, tốc bắn. */
function pickCard(st: GameState): number {
  const c = st.choice!;
  const score = (o: CardOffer): number => {
    if (o.kind === "heal") return st.player.hp < st.player.cls.maxHp * 0.5 ? 9 : 0.5;
    if (o.kind === "level") return 5;
    if (o.kind === "weapon") return o.rarity === "common" ? 1.5 : o.rarity === "rare" ? 4.5 : 6;
    if (o.cardId === "powder" || o.cardId === "reload") return 4;
    if (o.cardId === "hull" || o.cardId === "planks") return 3;
    if (o.kind === "element") return 3.5;
    return 2;
  };
  let best = 0;
  c.forEach((o, i) => {
    if (score(o) > score(c[best]!)) best = i;
  });
  return best;
}

function cleanSea(st: GameState, x: number, z: number): void {
  st.ships = [st.player];
  st.player.x = x;
  st.player.z = z;
  for (const I of st.islands) if (Math.hypot(I.x - x, I.z - z) < 16) I.x += 45;
}

/** Bộ giữa chuyến: ~6 lần lên cấp (sát thương, tốc bắn, máu, đại bác cấp 3). */
function midBuild(st: GameState): void {
  st.mods.damage += 0.3;
  st.mods.reload += 0.24;
  st.mods.maxHp += 0.15;
  for (const w of st.player.weapons) if (w.weaponId === "bronze_cannon") w.level = 3;
  refreshPlayer(st);
  st.player.hp = st.player.cls.maxHp;
}

function loadoutFor(ship: string, level = 1): Loadout {
  const p = newProfile();
  p.ships[ship] = { level, branch: "" };
  p.ship = ship;
  const L = loadoutFromProfile(p);
  return L;
}

function duel(cls: string, seed: number, build: boolean, ship = "sloop"): { ttk: number; playerHpLeft: number } | null {
  const st = createGame({ seed, endless: true, loadout: loadoutFor(ship) });
  cleanSea(st, 0, 30);
  if (build) midBuild(st);
  const enemy = spawnShip(st, SHIPS[cls]!, [8, 30]);
  enemy.a = heading(0, 1);
  const t0 = st.t;
  for (let i = 0; i < 30 * 150; i++) {
    if (st.choice) chooseCard(st, pickCard(st));
    step(st, orbitInput(st, enemy.x, enemy.z), DT);
    if (enemy.sinking > 0 || !st.ships.includes(enemy)) return { ttk: st.t - t0, playerHpLeft: Math.max(0, st.player.hp) };
    if (st.player.sinking > 0) return null;
  }
  return null;
}

function stats(xs: number[]): string {
  if (!xs.length) return "—";
  const s = [...xs].sort((a, b) => a - b);
  const med = s[Math.floor(s.length / 2)]!;
  return `trung vị ${med.toFixed(1)} · thấp ${s[0]!.toFixed(1)} · cao ${s[s.length - 1]!.toFixed(1)}`;
}
const median = (xs: number[]): number => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)] ?? Infinity;

function runDuels(label: string, cls: string, n: number, target: [number, number], build: boolean, ship = "sloop"): boolean {
  const ttk: number[] = [];
  const hp: number[] = [];
  let lost = 0;
  for (let i = 0; i < n; i++) {
    const r = duel(cls, 1000 + i, build, ship);
    if (r) {
      ttk.push(r.ttk);
      hp.push(r.playerHpLeft);
    } else lost++;
  }
  const med = median(ttk);
  const ok = med >= target[0] && med <= target[1];
  console.log(`${label.padEnd(30)} TTK ${stats(ttk)} · mục tiêu ${target[0]}–${target[1]} · thua ${lost}/${n} · máu còn ${stats(hp)} ${ok ? "OK" : "LỆCH"}`);
  return ok;
}

/** Trận Kraken riêng: Vực Thẳm mở ngay, không hải quân; đo từ lúc thức tới lúc hạ. */
function krakenFight(seed: number, ship: string): { ttk: number; phase2: number; sunk: number; slams: number; hits: number } | null {
  const st = createGame({ seed, loadout: { ...loadoutFor(ship), krakenEnabled: true } });
  st.ships = [st.player];
  st.happen.whale = null;
  st.happen.trader = null;
  st.happen.kraken!.at = 0;
  st.lastNavySpawn = 1e9;
  midBuild(st);
  let wake = -1, phase2 = -1, slams = 0, hits = 0;
  for (let i = 0; i < 30 * 400; i++) {
    if (st.choice) chooseCard(st, pickCard(st));
    const K = st.happen.kraken!;
    const input = dodge(st) ?? (K.phase >= 1 ? orbitInput(st, K.x, K.z, 8) : emptyInput());
    step(st, input, DT);
    for (const e of st.events) {
      if (e.type === "krakenWake" && wake < 0) wake = st.t;
      if (e.type === "krakenPhase") phase2 = st.t;
      if (e.type === "slam") {
        slams++;
        if (e.hit) hits++;
      }
    }
    if (K.phase === 4) return { ttk: st.t - wake, phase2: phase2 - wake, sunk: st.stats.timesSunk, slams, hits };
  }
  return null;
}

interface RunLog {
  st: GameState;
  levels: number;
  whaleDrops: number;
  whaleHits: number;
  traderSeen: boolean;
  admiralSeen: boolean;
  krakenWoke: boolean;
  bank: Record<string, number>;
  bonus: number;
  maxHaul: number;
}

/** Bot chơi cả chuyến: chất rương, về cất, đánh khi gặp, chọn thẻ, mua hàng, đào kho báu, né xúc tu. */
function fullRun(seed: number, loadout?: Loadout, fightKraken = true): RunLog {
  const st = createGame({ seed, loadout });
  const log: RunLog = { st, levels: 0, whaleDrops: 0, whaleHits: 0, traderSeen: false, admiralSeen: false, krakenWoke: false, bank: {}, bonus: 0, maxHaul: 0 };
  while (!st.over) {
    if (st.choice) chooseCard(st, pickCard(st));
    const p = st.player;
    const T = st.happen.trader, K = st.happen.kraken;
    const trader = T && !T.robbed && T.shipId !== null ? st.ships.find((s) => s.id === T.shipId) : undefined;
    if (T?.docked) {
      // mua: sửa tàu nếu yếu, rồi thẻ, rồi mảnh bản đồ / bản vẽ
      T.offers.forEach((o, i) => {
        if (o.id === "repair" && p.hp > p.cls.maxHp * 0.6) return;
        buyOffer(st, i);
      });
    }
    let input = dodge(st) ?? emptyInput();
    if (!input.target) {
      const full = st.cargo.length >= p.cls.cargoCapacity - 1;
      const enemy = st.ships.find((s) => s !== p && s.sinking === 0 && !s.hidden && s.faction !== "trader" && s.faction !== "monster" && Math.hypot(s.x - p.x, s.z - p.z) < 12);
      const hurt = p.hp < p.cls.maxHp * 0.35;
      if (hurt) input.target = { x: st.home.dockX, z: st.home.dockZ };
      const loot = st.loot
        .filter((L) => (L.kind === "map" || L.kind === "pearl" || L.kind === "shard" || !full) && Math.hypot(L.x - p.x, L.z - p.z) < 16)
        .sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z))[0];
      const strong = st.level >= 7 && p.hp > p.cls.maxHp * 0.7;
      if (st.happen.treasure && !full && p.hp > p.cls.maxHp * 0.5) input.target = { x: st.happen.treasure.x, z: st.happen.treasure.z };
      else if (fightKraken && strong && K && K.phase >= 1 && K.phase < 4 && st.cargo.length <= 2) input = orbitInput(st, K.x, K.z, 8);
      else if (enemy && !full) input = orbitInput(st, enemy.x, enemy.z);
      else if (loot) input.target = { x: loot.x, z: loot.z };
      else if (full) input.target = { x: st.home.dockX, z: st.home.dockZ };
      else if (st.happen.treasure) input.target = { x: st.happen.treasure.x, z: st.happen.treasure.z };
      else if (trader && st.stats.gold >= 120 && !T!.offers.every((o) => o.sold)) input.target = { x: trader.x, z: trader.z };
      else if (st.islands.every((I) => I.kind !== "treasure" || I.chests === 0)) input.target = { x: st.home.dockX, z: st.home.dockZ };
      else {
        const I = st.islands.filter((I) => I.kind === "treasure" && I.chests > 0).sort((a, b) => Math.hypot(a.dockX - p.x, a.dockZ - p.z) - Math.hypot(b.dockX - p.x, b.dockZ - p.z))[0]!;
        input.target = { x: I.dockX, z: I.dockZ };
      }
    }
    step(st, input, DT);
    for (const e of st.events as GameEvent[]) {
      if (e.type === "levelup") log.levels++;
      if (e.type === "whaleHit") {
        log.whaleHits++;
        if (e.dropped) log.whaleDrops++;
      }
      if (e.type === "trader") log.traderSeen = true;
      if (e.type === "admiral") log.admiralSeen = true;
      if (e.type === "krakenWake") log.krakenWoke = true;
      if (e.type === "bank") log.bank[e.kind] = (log.bank[e.kind] ?? 0) + e.gold;
      if (e.type === "haul") {
        log.bonus += e.bonus;
        log.maxHaul = Math.max(log.maxHaul, e.count);
      }
    }
  }
  return log;
}

// ---------------- chạy ----------------

console.log(`Rương Đầu Lâu — mô phỏng cân bằng (bước ${DT.toFixed(4)} giây)\n`);
console.log("1) Thời gian hạ gục (bot lượn vòng, không né):");
let okA = true, okB = true;
for (const ship of ["sloop", "brig", "frigate", "junk"]) {
  // Tàu Pháo một loạt mạn đã gần chìm tàu buôn (bù lại chậm, khó đuổi): cho phép 2–6 giây
  okA = runDuels(`${SHIPS[ship]!.name} vs Tàu buôn`, "merchant", 40, ship === "frigate" ? [2, 6] : [3, 6], false, ship) && okA;
  okB = runDuels(`${SHIPS[ship]!.name} vs Tuần tra`, "navy_patrol", 40, [8, 20], false, ship) && okB;
}
const okC = runDuels("Xuồng giữa chuyến vs Đô đốc Sắt", "navy_admiral", 40, [12, 28], true);
const okD = runDuels("Tàu Lướt giữa chuyến vs Đô đốc", "navy_admiral", 40, [10, 24], true, "brig");

console.log("\n2) Kraken Vực Thẳm (bộ giữa chuyến, bot né vùng đỏ):");
let okK = true;
for (const ship of ["sloop", "brig"]) {
  const fights = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => krakenFight(2000 + i, ship));
  const done = fights.filter((f): f is NonNullable<typeof f> => !!f);
  const med = median(done.map((f) => f.ttk));
  const win: [number, number] = ship === "sloop" ? [75, 130] : [45, 100];
  const ok = med >= win[0] && med <= win[1];
  okK &&= ok;
  console.log(
    `${(SHIPS[ship]!.name + " vs Kraken").padEnd(30)} TTK ${stats(done.map((f) => f.ttk))} · mục tiêu ${win[0]}–${win[1]} · giai đoạn 2 sau ${stats(done.map((f) => f.phase2))} · ` +
      `chìm ${done.reduce((s, f) => s + f.sunk, 0)} lần · xúc tu đập trúng ${done.reduce((s, f) => s + f.hits, 0)}/${done.reduce((s, f) => s + f.slams, 0)} · chưa hạ ${fights.length - done.length}/${fights.length} ${ok ? "OK" : "LỆCH"}`,
  );
}

console.log("\n3) Bot chơi cả chuyến (xuồng bậc I, không sĩ quan):");
const runs = [1, 2, 3, 4, 5, 6].map((s) => fullRun(s));
for (const r of runs) {
  const s = r.st;
  const weapons = [...new Set(s.player.weapons.map((w) => `${WEAPONS[w.weaponId]!.name} c${w.level}`))].join(", ");
  console.log(
    `seed ${s.seed}: vàng ${s.stats.gold} · lên cấp ${r.levels} · buôn ${s.stats.sunkMerchants} · hải quân ${s.stats.sunkNavy} · truy nã đỉnh ${s.stats.wantedPeak}★` +
      `${r.admiralSeen ? ` · Đô đốc ${s.stats.sunkAdmiral ? "chìm" : "gặp"}` : ""} · cá voi ${r.whaleHits ? (r.whaleDrops ? "rơi hàng" : "qua") : "—"}` +
      ` · tàu buôn lưu động ${r.traderSeen ? `mua ${s.stats.traded}` : "—"} · kho báu ${s.stats.treasures} · mảnh bản đồ ${s.pocket.maps} · ngọc ${s.pocket.pearls} · mảnh bản vẽ ${s.pocket.shards}` +
      ` · chìm ${s.stats.timesSunk} · mất ${s.stats.lostCargo} món\n    vũ khí: ${weapons}`,
  );
}
const lv = runs.map((r) => r.levels);
console.log(`Lên cấp mỗi chuyến: ${stats(lv)} (mục tiêu 7–14)`);
const okL = median(lv) >= 7 && median(lv) <= 14;

console.log("\n4) Nối 14 chuyến với hồ sơ Hang ổ (bot tiêu tiền theo thứ tự ưu tiên):");
/** Bot tiêu tiền theo thứ tự ưu tiên, mọi thay đổi qua lệnh hồ sơ như người chơi thật. */
function spend(prof: { p: Profile }): string[] {
  const did: string[] = [];
  const tryDo = (label: string, cmd: Command): void => {
    const r = applyCommand(prof.p, cmd);
    if (r.ok) {
      prof.p = r.profile;
      did.push(label);
    }
  };
  for (let guard = 0; guard < 6; guard++) {
    const before = did.length;
    tryDo(`Cấp tàu ${prof.p.ship}`, { t: "upgradeShip", ship: prof.p.ship });
    tryDo("Bến cảng", { t: "upgradeBuilding", building: "harbor" });
    if (prof.p.res.gold >= 350) tryDo("Pháo thủ", { t: "hire", officer: "gunner" });
    tryDo("Tàu Lướt", { t: "buildShip", ship: "brig" });
    tryDo("Xưởng tàu 2", { t: "upgradeBuilding", building: "shipyard" });
    tryDo("Tàu Pháo", { t: "buildShip", ship: "frigate" });
    for (const w of ["heavy_cannon", "mortar", "sea_mine", "spirit_flame"]) tryDo(`Bản vẽ ${WEAPONS[w]!.name}`, { t: "learnBlueprint", weapon: w });
    tryDo("Lò rèn", { t: "upgradeBuilding", building: "forge" });
    tryDo("Hải đăng", { t: "upgradeBuilding", building: "lighthouse" });
    if (did.length === before) break;
  }
  return did;
}
const prof = { p: applyCommand(newProfile(), { t: "chooseStarter", ship: "sloop" }).profile };
for (let i = 0; i < 14; i++) {
  const L = loadoutFromProfile(prof.p);
  const r = fullRun(500 + i, L);
  const res = applyCommand(prof.p, { t: "finishRun", result: runResult(r.st) });
  prof.p = res.profile;
  const rep = res.report!;
  const did = spend(prof);
  console.log(
    `chuyến ${String(i + 1).padStart(2)}: ${SHIPS[L.shipId]!.name} cấp ${L.level} · +${rep.gold} vàng +${rep.wood} gỗ +${rep.iron} thép +${rep.pearls} ngọc +${rep.shards} mảnh` +
      ` · thuyền trưởng cấp ${prof.p.captain.level}${r.krakenWoke ? ` · Kraken ${r.st.stats.krakenKilled ? "hạ" : "thức"}` : ""}` +
      `${did.length ? ` → mua: ${did.join(", ")}` : ""} · còn ${prof.p.res.gold} vàng ${prof.p.res.wood} gỗ ${prof.p.res.iron} thép`,
  );
  if (process.env.DBG) console.log("   ", JSON.stringify(r.bank), "thưởng chuyến lớn", r.bonus, "lớn nhất", r.maxHaul, "chìm", r.st.stats.timesSunk, "lên cấp", r.levels, "kho báu", r.st.stats.treasures);
}

const all = okA && okB && okC && okD && okK && okL;
console.log(all ? "\nKết quả: đạt các mốc." : "\nKết quả: có mốc lệch — chỉnh số trong src/data.");
void defaultLoadout;
