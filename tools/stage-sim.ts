// Mô phỏng chương 1 không giao diện: bot chơi từng màn với từng dòng tàu, đo thắng/thua, thời gian, sao,
// số lần lên cấp, tài nguyên mang về; rồi chơi nối cả chương với hồ sơ (bot tiêu tiền qua lệnh) để xem nhịp
// kinh tế. Chạy: npm run stage-sim
import { BALANCE } from "../src/data/balance";
import { SHIPS } from "../src/data/ships";
import { STAGES, type StageDef } from "../src/data/stages";
import { chooseCard } from "../src/core/cards";
import { useUltimate } from "../src/core/ultimate";
import { ULT } from "../src/data/ultimates";
import { angDiff, heading } from "../src/core/math";
import { createGame, step } from "../src/core/game";
import { applyCommand, loadoutFromProfile, newProfile, slotOpen, type Command, type Profile } from "../src/core/profile";
import { mergeGroups } from "../src/core/gear";
import { combatPower } from "../src/core/power";
import { GEAR_SLOTS } from "../src/data/gear";
import { stageResult } from "../src/core/result";
import { starCount } from "../src/core/stage";
import { quantize, Recorder, replay, stateHash } from "../src/core/replay";
import { emptyInput, type CardOffer, type GameState, type Loadout, type PlayerInput } from "../src/core/state";
import { currentQuest } from "../src/core/quests";
import { QUESTS } from "../src/data/quests";
import { WEAPONS } from "../src/data/weapons";
import { SHIP_LEVELS } from "../src/data/progression";

const DT = BALANCE.fixedDt;

function orbit(st: GameState, tx: number, tz: number, radius = 6): PlayerInput {
  const p = st.player;
  const dx = p.x - tx, dz = p.z - tz;
  const d = Math.hypot(dx, dz) || 1;
  const ang = Math.atan2(dz, dx) + 0.6;
  return { ...emptyInput(), target: d > radius + 8 ? { x: tx, z: tz } : { x: tx + Math.cos(ang) * radius, z: tz + Math.sin(ang) * radius } };
}

function dodge(st: GameState): PlayerInput | null {
  const p = st.player;
  const away = (x: number, z: number, d: number): PlayerInput => {
    const k = 6 / (d || 1);
    return { ...emptyInput(), target: { x: p.x + (p.x - x) * k, z: p.z + (p.z - z) * k } };
  };
  for (const s of st.strikes) {
    const d = Math.hypot(p.x - s.x, p.z - s.z);
    if (s.hazard && d < s.r + p.cls.radius + 0.8) return away(s.x, s.z, d);
  }
  for (const Z of st.hazard.zones) {
    const d = Math.hypot(p.x - Z.x, p.z - Z.z);
    if (Z.kind === "gravity" && d < Z.r * 0.55) return away(Z.x, Z.z, d);
  }
  // tia ngắm / tia quét: chạy vuông góc ra khỏi đường tia, cùng chiều quay
  for (const b of st.beams) {
    if (b.faction === "player") continue;
    const dx = p.x - b.x, dz = p.z - b.z, d = Math.hypot(dx, dz) || 1;
    if (d > b.len + 2) continue;
    const off = angDiff(b.a, heading(dx, dz));
    if (b.kind === "rail" ? Math.abs(off) * d < 1.8 && b.warn > 0 : Math.abs(off) < 0.75) {
      // off > 0: tàu đang ở phía góc lớn hơn; tia quay dương thì chạy về phía góc lớn
      const dir = b.kind === "sweep" ? Math.sign(b.spin) || 1 : Math.sign(off) || 1;
      const a = heading(dx, dz) + dir * 1.35;
      return { ...emptyInput(), target: { x: p.x + Math.sin(a) * 7, z: p.z + Math.cos(a) * 7 } };
    }
  }
  for (const s of st.strikes) {
    const d = Math.hypot(p.x - s.x, p.z - s.z);
    if (s.faction !== "player" && !s.hazard && d < s.r + p.cls.radius + 0.6) return away(s.x, s.z, d);
  }
  for (const g of st.telegraphs) {
    const d = Math.hypot(p.x - g.x, p.z - g.z);
    if (d < g.r + p.cls.radius + 1) {
      const k = 6 / (d || 1);
      return { ...emptyInput(), target: { x: p.x + (p.x - g.x) * k, z: p.z + (p.z - g.z) * k } };
    }
  }
  return null;
}

/** Phía trước mũi tàu trống (không đảo, không đá) trong một quãng: dùng Lướt sóng mới an toàn. */
function clearAhead(st: GameState, dist: number): boolean {
  const p = st.player;
  for (let k = 2; k <= dist; k += 2) {
    const x = p.x + Math.sin(p.a) * k, z = p.z + Math.cos(p.a) * k;
    if (st.islands.some((I) => Math.hypot(x - I.x, z - I.z) < I.r * 1.25 + 2)) return false;
  }
  return true;
}

function pickCard(st: GameState): number {
  const c = st.choice!;
  const score = (o: CardOffer): number => {
    if (o.kind === "heal") return st.player.hp < st.player.cls.maxHp * 0.5 ? 9 : 0.5;
    if (o.kind === "level") return 5;
    if (o.kind === "weapon") return o.rarity === "common" ? 1.5 : o.rarity === "rare" ? 4.5 : 6;
    if (o.cardId === "powder" || o.cardId === "reload") return 4;
    if (o.cardId === "hull" || o.cardId === "planks") return 3;
    return 2;
  };
  let best = 0;
  c.forEach((o, i) => {
    if (score(o) > score(c[best]!)) best = i;
  });
  return best;
}

export interface StageLog {
  st: GameState;
  won: boolean;
  stars: number;
  time: number;
  levels: number;
}

/** Bot chơi một màn: mục tiêu theo loại màn, né vòng đỏ, về bến sửa khi yếu, dùng kỹ năng riêng khi có địch. */
export function playStage(def: StageDef, seed: number, loadout: Loadout, rec?: Recorder): StageLog {
  const st = createGame({ seed, loadout: structuredClone(loadout), stage: def });
  let levels = 0;
  while (!st.over) {
    if (st.choice) {
      const i = pickCard(st);
      rec?.action("card", i);
      chooseCard(st, i);
    }
    // tuyệt kỹ: dùng ngay khi đầy và có tàu địch trong 9 đơn vị (Hố Đen, Pháo Đầu Lâu cần địch phía trước)
    if (st.ult.charge >= ULT.max && st.ult.time === 0) {
      const p0 = st.player, u = st.baseCls.ultimate;
      const foe = st.ships.find((o) => o !== p0 && o.sinking === 0 && !o.hidden && !o.ghost && o.faction !== "merchant" && o.faction !== "trader" && Math.hypot(o.x - p0.x, o.z - p0.z) < 9);
      const ahead = foe && (u === "chain" || u === "meteor" || Math.abs(angDiff(p0.a, heading(foe.x - p0.x, foe.z - p0.z))) < 0.6);
      if (ahead && useUltimate(st)) rec?.action("ult");
    }
    const p = st.player, S = st.stage!;
    let input = dodge(st) ?? emptyInput();
    if (!input.target) {
      const hostile = st.ships
        .filter((s) => s !== p && s.sinking === 0 && !s.hidden && !s.ghost && (s.faction === "navy" || s.faction === "monster"))
        .sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z));
      const near = hostile.find((s) => Math.hypot(s.x - p.x, s.z - p.z) < 12);
      const full = st.cargo.length >= p.cls.cargoCapacity - 1;
      const home = { x: st.home.dockX, z: st.home.dockZ };
      const need = def.goal - S.progress;
      const target = S.targets.map((id) => st.ships.find((s) => s.id === id && s.sinking === 0)).find(Boolean);
      if (p.hp < p.cls.maxHp * 0.3 && def.kind !== "boss") input.target = home;
      else if (def.kind === "raid") {
        const loot = st.loot.filter((L) => !full && (L.kind === "chest" || L.kind === "crate" || L.kind === "ironbox") && Math.hypot(L.x - p.x, L.z - p.z) < 14)[0];
        const merchant = st.ships.find((s) => s.cls.id === "merchant" && s.sinking === 0 && Math.hypot(s.x - p.x, s.z - p.z) < 14);
        if ((st.cargo.length >= need && st.cargo.length > 0) || full) input.target = home;
        else if (near) input = orbit(st, near.x, near.z);
        else if (loot) input.target = { x: loot.x, z: loot.z };
        else if (merchant) input = orbit(st, merchant.x, merchant.z);
        else {
          const I = st.islands.filter((x) => x.kind === "treasure" && x.chests > 0).sort((a, b) => Math.hypot(a.dockX - p.x, a.dockZ - p.z) - Math.hypot(b.dockX - p.x, b.dockZ - p.z))[0];
          input.target = I ? { x: I.dockX, z: I.dockZ } : home;
        }
      } else if (def.kind === "chase") {
        // áp sát song song bên mạn thuyền vàng để cả loạt mạn cùng bắn (không đuổi sau đuôi)
        if (near && target && Math.hypot(near.x - p.x, near.z - p.z) < 8) input = orbit(st, near.x, near.z);
        else if (target) {
          const side = (p.x - target.x) * Math.cos(target.a) - (p.z - target.z) * Math.sin(target.a) >= 0 ? 1 : -1;
          input.target = { x: target.x + Math.cos(target.a) * 5 * side + Math.sin(target.a) * 1.5, z: target.z - Math.sin(target.a) * 5 * side + Math.cos(target.a) * 1.5 };
        }
      } else if (def.kind === "fort") {
        if (near && Math.hypot(near.x - p.x, near.z - p.z) < 9) input = orbit(st, near.x, near.z);
        else if (target) input = orbit(st, target.x, target.z, 7.5);
      } else if (def.kind === "boss" && target?.cls.boss === "storm") {
        // pháo đài: đánh trụ gần nhất, hết trụ thì đánh thân
        const py = hostile.find((s) => s.attach) ?? target;
        input = orbit(st, py.x, py.z, 7);
      } else if (hostile[0]) {
        // hạ Tàu Khiên và Sửa Chữa trước khi chúng ở gần
        const pri = hostile.find((s) => (s.cls.ai === "warden" || s.cls.ai === "mender") && Math.hypot(s.x - p.x, s.z - p.z) < 14) ?? hostile[0];
        if (st.focusId !== pri.id) input.focusId = pri.id;
        input = { ...orbit(st, pri.x, pri.z, p.cls.maxSpeed > 7 ? 8 : 6.5), focusId: pri.id };
      }
      else input.target = home;
      // kỹ năng riêng khi có địch gần; Vá tàu khi yếu. Lướt sóng chỉ để thoát thân (máu dưới nửa, phía trước trống),
      // không dùng khi đánh boss: lướt ra xa là mất nhịp bắn.
      const sig = st.loadout.signature;
      const evoOk = sig === "hook" ? st.loot.length > 0 || st.ships.some((s) => s.faction === "merchant" && Math.hypot(s.x - p.x, s.z - p.z) < 12) : sig === "lance" ? !!near && Math.abs(angDiff(p.a, heading(near.x - p.x, near.z - p.z))) < 0.2 : true;
      if (evoOk && (near || sig === "hook") && (sig !== "dash" || (def.kind !== "boss" && p.hp < p.cls.maxHp * 0.5 && clearAhead(st, 12)))) input.skills = [sig];
      if (p.hp < p.cls.maxHp * 0.35 && st.cargo.length) input.skills = [...input.skills, "patch"];
    }
    const q = quantize(input);
    rec?.input(q);
    step(st, q, DT);
    for (const e of st.events) if (e.type === "levelup") levels++;
  }
  const S = st.stage!;
  return { st, won: S.result === "won", stars: starCount(S), time: S.doneAt, levels };
}

export function loadoutFor(ship: string, level: number, branch: "" | "a" | "b" = ""): Loadout {
  const p = newProfile();
  p.ships[ship] = { level, branch: level >= 5 ? branch || "a" : "" };
  p.ship = ship;
  return loadoutFromProfile(p);
}

/** Cấu hình có lực chiến đúng bằng mức cho trước: cộng đều sát thương, máu, tốc độ bắn như trang bị thật. */
export function loadoutAt(ship: string, level: number, power: number, branch: "" | "a" | "b" = ""): Loadout {
  const base = loadoutFor(ship, level, branch);
  let lo = 0, hi = 12;
  const make = (g: number): Loadout => {
    const L = structuredClone(base);
    L.mods.damage += g;
    L.mods.maxHp += g;
    L.mods.reload += g * 0.7;
    L.mods.armor += Math.min(40, g * 14);
    L.mods.crit += Math.min(0.25, g * 0.05);
    L.drones = level >= 4 ? 2 : 0;
    return L;
  };
  if (combatPower(base) >= power) return base;
  for (let i = 0; i < 30; i++) {
    const m = (lo + hi) / 2;
    if (combatPower(make(m)) < power) lo = m;
    else hi = m;
  }
  return make(hi);
}

const median = (xs: number[]): number => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)] ?? NaN;

console.log("Bot chơi từng màn (4 lần mỗi tàu; chương 1: tàu cấp theo tiến độ, chương sau: đúng lực chiến gợi ý):\n");
const SHIPS4 = ["sloop", "brig", "frigate", "junk"];
let bad = 0;
const only = process.env.ONLY?.split(",");
for (const def of STAGES.filter((s) => !only || only.includes(s.id) || only.includes(`c${s.chapter}`))) {
  const level = def.chapter > 3 ? 7 : def.chapter > 2 ? 5 : def.chapter > 1 ? 4 : def.n <= 2 ? 1 : def.n <= 5 ? 2 : def.n <= 8 ? 3 : 4;
  const parts: string[] = [];
  for (const ship of SHIPS4) {
    const logs = [1, 2, 3, 4].map((k) => playStage(def, 7000 + def.chapter * 1000 - 1000 + def.n * 31 + k, def.chapter > 1 ? loadoutAt(ship, level, def.power, k % 2 ? "a" : "b") : loadoutFor(ship, level)));
    const wins = logs.filter((l) => l.won);
    const t = median(wins.map((l) => l.time));
    parts.push(`${ship.slice(0, 4)} ${wins.length}/4 · ${Number.isFinite(t) ? Math.round(t) + "s" : "—"} · ${median(logs.map((l) => l.stars))}★ · nổ ${logs.map((l) => l.st.stats.timesSunk).join("")} · máu ${Math.round(100 * median(logs.map((l) => l.st.stage!.hpAtEnd)))}% · lv ${median(logs.map((l) => l.levels))}`);
    if (wins.length < 2) bad++;
  }
  console.log(`${def.id.padEnd(5)} ${def.name.padEnd(18)} (tàu cấp ${level}, ${def.time}s): ${parts.join(" | ")}`);
}

if (process.env.QUICK) process.exit(0);
console.log("\nCả bốn chương với hồ sơ (bot tiêu tiền qua lệnh; thiếu lực chiến thì cày lại màn cũ):");
function spend(prof: { p: Profile }): string[] {
  const did: string[] = [];
  const tryDo = (label: string, cmd: Command): void => {
    const r = applyCommand(prof.p, cmd);
    if (r.ok) {
      prof.p = r.profile;
      did.push(label);
    }
  };
  for (let guard = 0; guard < 14; guard++) {
    const before = did.length;
    // nhiệm vụ đóng tàu thứ hai: để dành vàng, không nâng cấp khác
    const saving = currentQuest(prof.p)?.kind === "ships";
    if (!saving) tryDo(`Cấp tàu ${prof.p.ships[prof.p.ship]!.level + 1}`, { t: "upgradeShip", ship: prof.p.ship });
    tryDo("Tiến hóa", { t: "evolve", ship: prof.p.ship, branch: "a" });
    for (const [o, g] of [["gunner", 350], ["marksman", 900], ["carpenter", 1400]] as const) if (prof.p.res.gold >= g) tryDo(`Sĩ quan ${o}`, { t: "hire", officer: o });
    if (prof.p.res.gold > 1200) tryDo("Quán rượu", { t: "upgradeBuilding", building: "tavern" });
    if (prof.p.res.gold > 1200) tryDo("Lò rèn", { t: "upgradeBuilding", building: "forge" });
    if (prof.p.res.gold > 1500) tryDo("Drone", { t: "upgradeDrones" });
    tryDo("Bến cảng", { t: "upgradeBuilding", building: "harbor" });
    tryDo("Xưởng tàu 2", { t: "upgradeBuilding", building: "shipyard" });
    // trang bị: ghép hết, lắp món tốt nhất mỗi ô, cường hóa ô khi còn dư vàng
    for (const g of mergeGroups(prof.p.gear)) tryDo("Ghép đồ", { t: "mergeGear", uids: g });
    for (const S of GEAR_SLOTS) {
      if (!slotOpen(prof.p, S.id)) continue;
      const best = prof.p.gear.items.filter((x) => x.slot === S.id).sort((a, b) => b.rarity - a.rarity)[0];
      if (best && prof.p.gear.equipped[S.id] !== best.uid) tryDo("Lắp đồ", { t: "equipGear", uid: best.uid });
      // để dành cho lên cấp tàu nếu sắp đủ, còn lại dồn vào ô cấp thấp nhất trước
      const next = SHIP_LEVELS[prof.p.ships[prof.p.ship]!.level - 1]?.cost.gold ?? 0;
      const lv = prof.p.gear.slotLv[S.id] ?? 0, low = Math.min(...GEAR_SLOTS.filter((x) => slotOpen(prof.p, x.id)).map((x) => prof.p.gear.slotLv[x.id] ?? 0));
      for (let g = 0; g < 3 && lv + g <= low + 2 && prof.p.res.gold > Math.min(600, 300 + next * 0.2) && !saving; g++) tryDo("Cường hóa", { t: "enhanceSlot", slot: S.id });
    }
    // làm theo nhật ký thuyền trưởng: học bản vẽ, đóng tàu thứ hai, cường hóa lần đầu
    const q = currentQuest(prof.p);
    if (q?.kind === "blueprint")
      for (const w of Object.values(WEAPONS).filter((x) => x.blueprint).sort((a, b) => (a.rarity === "common" ? 0 : 1) - (b.rarity === "common" ? 0 : 1)))
        if (!prof.p.blueprints.length) tryDo(`Bản vẽ ${w.name}`, { t: "learnBlueprint", weapon: w.id });
    if (q?.kind === "ships") tryDo("Đóng tàu thứ hai", { t: "buildShip", ship: "brig" });
    if (q?.kind === "enhance") for (const S of GEAR_SLOTS) if (!Object.values(prof.p.gear.slotLv).some((l) => l > 0)) tryDo("Cường hóa", { t: "enhanceSlot", slot: S.id });
    // đóng tàu thứ hai đổi tàu đang dùng: quay lại Xuồng
    if (prof.p.ship !== (process.env.SHIP ?? "sloop")) tryDo("Dùng lại tàu chính", { t: "selectShip", ship: process.env.SHIP ?? "sloop" });
    for (let g = 0; g < 20; g++) {
      const cq = currentQuest(prof.p);
      const r = applyCommand(prof.p, { t: "claimQuest" });
      if (!cq || !r.ok) break;
      prof.p = r.profile;
      did.push(`✓${cq.id}`);
    }
    if (did.length === before) break;
  }
  return did;
}
const prof = { p: applyCommand(newProfile(), { t: "chooseStarter", ship: process.env.SHIP ?? "sloop" }).profile };
let plays = 0;
/** Chơi lại màn cũ khi lực chiến còn thiếu nhiều: mỗi lần một màn đã thắng gần nhất loại chở hàng. */
let farmed = 0;
for (const def of STAGES) {
  let log: StageLog | null = null, tries = 0;
  const did: string[] = [];
  for (let f = 0; f < 6 && combatPower(loadoutFromProfile(prof.p)) < def.power * 0.9; f++) {
    const old = [...STAGES].slice(0, STAGES.indexOf(def)).reverse().find((s) => s.kind !== "boss" && (prof.p.campaign.stars[s.id] ?? 0) > 0);
    if (!old) break;
    plays++;
    farmed++;
    const L = playStage(old, 9000 + plays, loadoutFromProfile(prof.p));
    prof.p = applyCommand(prof.p, { t: "finishStage", result: stageResult(L.st) }).profile;
    did.push(...spend(prof));
  }
  for (; tries < 4; tries++) {
    plays++;
    log = playStage(def, 9000 + plays, loadoutFromProfile(prof.p));
    const res = applyCommand(prof.p, { t: "finishStage", result: stageResult(log.st) });
    prof.p = res.profile;
    did.push(...spend(prof));
    if (log.won) break;
  }
  if (!log!.won) bad++;
  const short = [...new Set(did)].filter((x) => !x.startsWith("✓") && x !== "Lắp đồ" && x !== "Ghép đồ").join(", ");
  console.log(
    `${def.id.padEnd(5)} ${log!.won ? "thắng" : "THUA "} ${log!.stars}★ ${Math.round(log!.time)}s lần ${tries + 1} · lượt ${plays} (cày ${farmed}) · lực chiến ${combatPower(loadoutFromProfile(prof.p))}/${def.power} · tt ${prof.p.captain.level} · tàu ${prof.p.ships[prof.p.ship]!.level} · ô ${GEAR_SLOTS.map((g) => prof.p.gear.slotLv[g.id] ?? 0).join("/")} · đồ ${GEAR_SLOTS.map((g) => prof.p.gear.items.find((x) => x.uid === prof.p.gear.equipped[g.id])?.rarity ?? "-").join("")} · ` +
      `${prof.p.res.gold}v ${prof.p.res.wood}c ${prof.p.res.iron}t ${prof.p.res.pearls}n${short ? ` → ${short}` : ""}`,
  );
}
console.log("\nNhật ký đầu vào: ghi lại trận của bot, chạy lại từ seed + đầu vào, so dấu vân tay:");
let replayBad = 0;
for (const id of ["1-1", "1-3", "1-5", "1-8", "1-10"]) {
  const def = STAGES.find((s) => s.id === id)!;
  const L = loadoutFor("brig", 3);
  const rec = new Recorder(4242, id, L);
  const log = playStage(def, 4242, L, rec);
  const R = rec.finish(log.st);
  const again = replay(R);
  const ok = stateHash(again) === R.hash;
  if (!ok) replayBad++;
  console.log(`${id}: ${R.steps} bước · ${R.frames.length} khung · ${R.actions.length} hành động · ${(JSON.stringify(R).length / 1024).toFixed(1)} KB · ${ok ? "khớp" : "LỆCH"}`);
}
if (replayBad) console.log(`Có ${replayBad} trận chạy lại không khớp!`);

console.log(bad ? `\nCó ${bad} cặp màn/tàu thắng dưới 2/4 lần — chỉnh số trong src/data/stages.ts.` : "\nMọi màn đều thắng được với cả 4 tàu.");
