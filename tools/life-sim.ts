// Mô phỏng cả đời hồ sơ không giao diện: mỗi "ngày" chơi một số trận chiến dịch rồi làm hết việc hằng ngày (phó bản, tháp,
// săn boss, đấu trường, chợ, nhiệm vụ ngày và tuần, thành tựu). Xem nhịp: qua màn nào ở ngày thứ mấy, lực chiến so với gợi ý,
// tiền từ đâu, nhật ký thuyền trưởng có đi hết không. Chạy: npm run life-sim (PLAYS=8 trận chiến dịch mỗi ngày, SHIP=sloop)
import { applyCommand, dungeonPower, dungeonRunsLeft, featureOpen, loadoutFromProfile, newProfile, type Command, type Profile } from "../src/core/profile";
import { combatPower } from "../src/core/power";
import { currentQuest } from "../src/core/quests";
import { stageResult } from "../src/core/result";
import { ACHIEVEMENTS } from "../src/data/meta";
import { QUESTS } from "../src/data/quests";
import { CHAPTERS, STAGES, stageById } from "../src/data/stages";
import { ARENA, arenaCrew, HUNT_REWARDS, HUNT_TIERS, HUNTS, TOWER_FLOORS } from "../src/data/trials";
import { playStage } from "./bot";
import { spend } from "./spend";

const SHIP = process.env.SHIP ?? "sloop", PLAYS = Number(process.env.PLAYS ?? 8), DAYS = Number(process.env.DAYS ?? 14);
const prof: { p: Profile } = { p: applyCommand(newProfile(), { t: "chooseStarter", ship: SHIP }).profile };
let seed = 40000;
const power = (): number => combatPower(loadoutFromProfile(prof.p));
const src: Record<string, number> = {};
/** Chạy một lệnh, ghi vàng thu được theo nguồn. */
function run(cmd: Command, from: string): boolean {
  const g = prof.p.res.gold, r = applyCommand(prof.p, cmd);
  if (!r.ok) return false;
  prof.p = r.profile;
  src[from] = (src[from] ?? 0) + Math.max(0, prof.p.res.gold - g);
  return true;
}
function fight(id: string, from: string): boolean {
  const L = playStage(stageById(id)!, seed++, loadoutFromProfile(prof.p)), S = L.st.stage!;
  const trial = /^(dg|tw|bh|ar)-/.test(id);
  run(trial ? { t: "finishTrial", result: stageResult(L.st), score: S.score, wave: S.progress } : { t: "finishStage", result: stageResult(L.st) }, from);
  return L.won;
}

let next = 0;
const ratio: number[] = [];
for (let day = 0; day < DAYS; day++) {
  const date = new Date(Date.UTC(2026, 0, 5 + day)).toISOString().slice(0, 10);
  run({ t: "dailyCheck", date }, "");
  run({ t: "claimLogin" }, "hằng ngày");
  const from = STAGES[next]?.id ?? "xong", tried: string[] = [];
  let wins = 0, losses = 0, side = 0;
  for (let k = 0; k < PLAYS; k++) {
    // thiếu lực chiến nhiều, hoặc đã xong chiến dịch, thì chơi lại màn cũ
    const over = next >= STAGES.length, def = STAGES[Math.min(next, STAGES.length - 1)]!;
    const weak = over || (power() < def.power * 0.85 && next > 0);
    const id = weak ? [...STAGES].slice(0, next).reverse().find((s) => s.kind !== "boss")!.id : def.id;
    if (!weak) ratio.push(power() / def.power);
    if (fight(id, "chiến dịch")) {
      wins++;
      if (!weak) next++;
    } else losses++;
    spend(prof);
  }
  // rương chương
  for (const { id: c } of CHAPTERS) for (let i = 0; i < 3; i++) run({ t: "claimChest", chapter: c, index: i }, "rương");
  if (featureOpen(prof.p, "market")) prof.p.meta.market.stock.forEach((o, i) => o.id === "gift" && run({ t: "marketBuy", i }, "chợ"));
  if (featureOpen(prof.p, "dungeon")) for (const d of ["gold", "forge"] as const) while (dungeonRunsLeft(prof.p, d) > 0 && side++ < 40) fight(`dg-${d}:${dungeonPower(prof.p)}`, "phó bản");
  spend(prof);
  if (featureOpen(prof.p, "tower"))
    for (let fail = 0; fail < 2 && side++ < 60 && prof.p.meta.trials.tower < TOWER_FLOORS; ) {
      const id = `tw-${prof.p.meta.trials.tower + 1}`;
      if (stageById(id)!.power > power() * 1.15 || !fight(id, "tháp")) fail++;
    }
  if (featureOpen(prof.p, "bosshunt"))
    for (let k = 0; k < HUNT_REWARDS + 1 && prof.p.meta.trials.hunts < HUNT_REWARDS; k++) {
      const open = HUNTS.filter((h) => (prof.p.campaign.stars[h.after] ?? 0) > 0), H = open[k % Math.max(1, open.length)];
      if (!H) break;
      const t = HUNT_TIERS.reduce((b, T, i) => (T.power <= power() * 1.05 ? i : b), 0);
      side++;
      fight(`bh-${H.boss}-${t}`, "săn boss");
    }
  if (featureOpen(prof.p, "arena")) {
    for (let k = 0; k < ARENA.fights && prof.p.meta.trials.rank > 1; k++) {
      let r = prof.p.meta.trials.rank - 1;
      while (r > 1 && arenaCrew(r - 1).power < power() * 1.05 && prof.p.meta.trials.rank - r < 12) r--;
      side++;
      fight(`ar-${Math.min(ARENA.crews, r)}`, "đấu trường");
    }
    run({ t: "claimArena" }, "đấu trường");
  }
  for (let i = 0; i < 3; i++) run({ t: "claimDaily", i }, "hằng ngày");
  for (let i = 0; i < 4; i++) run({ t: "claimWeekly", i }, "tuần");
  run({ t: "claimDayChest" }, "hằng ngày");
  for (let i = 0; i < 3; i++) run({ t: "claimWeekChest", i }, "tuần");
  for (const A of ACHIEVEMENTS) if (run({ t: "claimAch", id: A.id }, "thành tựu")) tried.push(A.name);
  spend(prof);
  const T = prof.p.meta.trials, sets = Object.values(prof.p.gear.equipped).map((u) => prof.p.gear.items.find((x) => x.uid === u)).filter((x) => x?.set).length;
  console.log(
    `Ngày ${String(day + 1).padStart(2)}: ${from.padEnd(4)} → ${(STAGES[next]?.id ?? "xong").padEnd(4)} (${wins} thắng ${losses} thua, ${side} trận phụ) · thuyền trưởng ${prof.p.captain.level} · tàu ${prof.p.ships[prof.p.ship]!.level}${prof.p.ships[prof.p.ship]!.branch} · lực chiến ${power()}/${STAGES[Math.min(next, STAGES.length - 1)]!.power}` +
      ` · tháp ${T.tower} · hạng ${T.rank > ARENA.crews ? "—" : T.rank} · đồ bộ ${sets} · sĩ quan ${prof.p.crew.map((c) => prof.p.crewLv[c] ?? 1).join("")} · nhật ký ${prof.p.quest.step}/${QUESTS.length} · ${prof.p.res.gold}v ${prof.p.res.wood}c ${prof.p.res.iron}t ${prof.p.res.pearls}n ${prof.p.res.rubies}h`,
  );
}
const total = Object.values(src).reduce((a, b) => a + b, 0);
console.log(`\nVàng theo nguồn: ${Object.entries(src).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v} (${Math.round((v / total) * 100)}%)`).join(" · ")}`);
const q = currentQuest(prof.p);
console.log(`Lực chiến / gợi ý khi vào màn mới: thấp nhất ${Math.min(...ratio).toFixed(2)}, giữa ${[...ratio].sort((a, b) => a - b)[ratio.length >> 1]!.toFixed(2)}, cao nhất ${Math.max(...ratio).toFixed(2)}`);
console.log(q ? `Nhật ký thuyền trưởng dừng ở ${prof.p.quest.step + 1}/${QUESTS.length}: ${q.text}` : `Nhật ký thuyền trưởng đi hết ${QUESTS.length} nhiệm vụ.`);
if (next < STAGES.length) console.log(`Chưa qua được ${STAGES[next]!.id} sau ${DAYS} ngày.`);
