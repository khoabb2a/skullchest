// Kiểm tra các chế độ thử thách không giao diện: phó bản, tháp, săn boss, đấu trường. Bot dùng tàu đúng lực chiến gợi ý
// (trang bị giả lập), in tỉ lệ thắng, thời gian, điểm và thưởng. Chạy: npm run trial-sim (ONLY=tw,ar chạy riêng).
import { stageById } from "../src/data/stages";
import { ARENA, arenaCrew, DUNGEON_REWARD, HUNT_TIERS, HUNTS, towerPower } from "../src/data/trials";
import { loadoutAt, playStage } from "./bot";

const SHIPS4 = ["sloop", "brig", "frigate", "junk"];
const only = process.env.ONLY?.split(",");
const want = (k: string): boolean => !only || only.includes(k);
const levelFor = (p: number): number => (p < 180 ? 2 : p < 260 ? 3 : p < 420 ? 4 : p < 600 ? 5 : p < 850 ? 6 : 7);
let bad = 0;

function row(id: string, power: number, min = 2, runs = 4): void {
  const def = stageById(id)!;
  const parts = SHIPS4.map((ship) => {
    const logs = Array.from({ length: runs }, (_, i) => i + 1).map((k) => playStage(def, 5000 + k * 17 + id.length * 31, loadoutAt(ship, levelFor(power), power, k % 2 ? "a" : "b")));
    const wins = logs.filter((l) => l.won);
    if (wins.length < min) bad++;
    const med = (xs: number[]): number => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)] ?? 0;
    const score = med(logs.map((l) => l.st.stage!.score));
    return `${ship.slice(0, 4)} ${wins.length}/${runs} · ${Math.round(med((wins.length ? wins : logs).map((l) => l.time)))}s · máu ${Math.round(100 * med(logs.map((l) => l.st.stage!.hpAtEnd)))}%${score ? ` · điểm ${Math.round(score)} → ${JSON.stringify(DUNGEON_REWARD.gold(power, score))}` : ""}`;
  });
  console.log(`${id.padEnd(18)} ${String(power).padStart(5)} · ${parts.join(" | ")}`);
}

if (want("dg")) {
  console.log("Phó bản ngày:");
  for (const p of [250, 400, 700, 1000]) {
    row(`dg-gold:${p}`, p);
    row(`dg-forge:${p}`, p);
  }
}
if (want("tw")) {
  console.log("\nTháp Vực Thẳm (đúng lực chiến gợi ý, một mạng):");
  for (const f of [1, 2, 3, 4, 5, 6, 7, 9, 10, 12, 13, 14, 15, 20, 21, 22, 24, 25, 33, 36, 39, 40, 50, 51, 60, 65, 70, 75, 85, 100]) row(`tw-${f}`, towerPower(f), 1);
}
if (want("bh")) {
  console.log("\nSăn boss (hồi sinh một lần):");
  for (const H of HUNTS) for (let t = 0; t < 3; t++) row(`bh-${H.boss}-${t}`, HUNT_TIERS[t]!.power);
}
if (want("ar")) {
  console.log("\nĐấu trường (cùng lực chiến với đối thủ):");
  for (const r of [100, 95, 88, 75, 60, 45, 30, 18, 9, 4, 1]) {
    const C = arenaCrew(r);
    process.stdout.write(`${C.name.padEnd(16)} ${C.ship}${C.branch} cấp ${C.level} · `);
    // đấu tay đôi may rủi hơn các chế độ khác: đo nhiều lần hơn
    row(`ar-${r}`, ARENA.power(r), 1, 8);
  }
}
console.log(bad ? `\nCó ${bad} cặp dưới mức thắng tối thiểu.` : "\nMọi chế độ thử thách đều thắng được.");
