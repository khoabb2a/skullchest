// Mô phỏng các chương không giao diện: bot chơi từng màn với từng dòng tàu, đo thắng/thua, thời gian, sao, máu còn, số lần
// lên cấp; rồi chơi nối cả bốn chương với hồ sơ (bot tiêu tiền qua lệnh) để xem nhịp kinh tế. Chạy: npm run stage-sim
// (ONLY=1-10 hoặc ONLY=c2,c3 chạy riêng; QUICK=1 bỏ phần hồ sơ)
import { STAGES } from "../src/data/stages";
import { applyCommand, loadoutFromProfile, newProfile, slotOpen, type Command, type Profile } from "../src/core/profile";
import { mergeGroups } from "../src/core/gear";
import { combatPower } from "../src/core/power";
import { GEAR_SLOTS } from "../src/data/gear";
import { stageResult } from "../src/core/result";
import { Recorder, replay, stateHash } from "../src/core/replay";
import { currentQuest } from "../src/core/quests";
import { WEAPONS } from "../src/data/weapons";
import { SHIP_LEVELS } from "../src/data/progression";
import { loadoutAt, loadoutFor, playStage, type StageLog } from "./bot";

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
