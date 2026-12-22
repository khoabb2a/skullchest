// So sức bốn dòng tàu. GDD: ở cấp 1, sát thương mỗi giây × độ trâu × tốc độ chênh nhau không quá 10%; Thuyền Mành bù bằng thu
// nhập. Từ cấp 5 mỗi hướng tiến hóa một vai nên cho lệch tới 25% theo công thức, phần 2 đo thật mới là chốt.
// Phần 1 tính theo công thức ở các mốc cấp. Phần 2 đo thật (BATTLE=1): cùng cấp, cùng mức trang bị, tìm lực chiến địch mà bot
// thắng được một nửa số trận; con số càng cao tàu càng mạnh. Chạy: npm run ship-balance
import { BALANCE } from "../src/data/balance";
import { stageById, type StageDef } from "../src/data/stages";
import { WEAPONS } from "../src/data/weapons";
import { combatPower } from "../src/core/power";
import type { Loadout } from "../src/core/state";
import { loadoutAt, loadoutFor, playStage } from "./bot";

const SHIPS4 = ["sloop", "brig", "frigate", "junk"];

/** Sức mạnh tổng: loạt mạn mạnh nhất + pháo giữa + một phần mũi và đuôi, nhân độ trâu (máu, khiên, giáp), nhân tốc độ. */
export function strength(L: Loadout): number {
  const m = L.mods, by: Record<string, number> = {};
  for (const h of L.ship.hardpoints) {
    const W = WEAPONS[L.weapons[h.id] ?? ""];
    if (W) by[h.position] = (by[h.position] ?? 0) + (W.damage * W.count) / W.cooldown;
  }
  const dps = (Math.max(by.port ?? 0, by.starboard ?? 0) + (by.deck ?? 0) + 0.35 * ((by.bow ?? 0) + (by.stern ?? 0))) * (1 + (L.ship.mods?.damage ?? 0)) * (1 + (L.ship.mods?.reload ?? 0)) * (1 + m.damage) * (1 + m.reload) * (1 + (BALANCE.combat.critChance + m.crit) * (BALANCE.combat.critMult - 1));
  const ehp = (L.ship.maxHp + (L.ship.shield ?? 0) * (1 + m.shield)) * (1 + m.maxHp) * (1 + (L.ship.armor + m.armor) / 100);
  return dps * ehp * L.ship.maxSpeed * (1 + m.speed);
}

const pct = (xs: number[]): string => {
  const avg = xs.reduce((a, b) => a + b, 0) / xs.length;
  return xs.map((x, i) => `${SHIPS4[i]!.padEnd(7)} ${(x / avg).toFixed(2)}`).join(" · ");
};
let bad = 0;
console.log("Sức mạnh tổng so với trung bình bốn tàu (sát thương mỗi giây × độ trâu × tốc độ):");
for (const [lv, br] of [[1, ""], [2, ""], [3, ""], [4, ""], [5, "a"], [5, "b"], [8, "a"], [8, "b"]] as const) {
  const L = SHIPS4.map((s) => loadoutFor(s, lv, br)), xs = L.map(strength), avg = xs.reduce((a, b) => a + b, 0) / 4;
  const off = xs.filter((x) => Math.abs(x / avg - 1) > (lv >= 5 ? 0.25 : lv > 1 ? 0.12 : 0.1)).length;
  bad += off;
  console.log(`  cấp ${lv}${br || " "}  ${pct(xs)}   lực chiến ${L.map(combatPower).join(" / ")}${off ? "  ← lệch" : ""}`);
}

if (process.env.BATTLE) {
  console.log("\nLực chiến địch bot thắng được một nửa số trận (cùng cấp, cùng trang bị):");
  const SEEDS = Number(process.env.SEEDS ?? 8);
  const rate = (def: StageDef, L: Loadout, foe: number): number => {
    let w = 0;
    for (let k = 0; k < SEEDS; k++) if (playStage({ ...def, foePower: Math.round(foe), lives: 0 }, 600 + k * 13, L).won) w++;
    return w / SEEDS;
  };
  const rows = (process.env.ROWS?.split(",") ?? ["1-7:3", "1-10:4", "2-6:4", "3-6:5a", "3-6:5b", "4-6:7a", "4-6:7b"]).map((r) => r.split(":") as [string, string]);
  for (const [id, lvb] of rows) {
    const def = stageById(id)!, lv = Number(lvb[0]), br = (lvb[1] ?? "") as "" | "a" | "b";
    // mức trang bị: đủ để Tàu Lướt chạm lực chiến gợi ý của màn, áp y hệt cho cả bốn
    const ref = loadoutAt("brig", lv, def.power, br), b0 = loadoutFor("brig", lv, br);
    const xs = SHIPS4.map((s) => {
      const L = loadoutFor(s, lv, br);
      for (const k of ["damage", "maxHp", "reload", "armor", "crit"] as const) L.mods[k] += ref.mods[k] - b0.mods[k];
      L.drones = ref.drones;
      let lo = 60, hi = 6000;
      for (let i = 0; i < 8; i++) {
        const mid = Math.sqrt(lo * hi);
        if (rate(def, L, mid) >= 0.5) lo = mid;
        else hi = mid;
      }
      return Math.sqrt(lo * hi);
    });
    console.log(`  ${id.padEnd(5)} cấp ${lvb.padEnd(2)}  ${pct(xs)}   địch ${xs.map((x) => Math.round(x)).join(" / ")}`);
  }
}
console.log(bad ? `\nCó ${bad} mốc lệch quá mức.` : "\nBốn tàu nằm trong mức cho phép.");
