// Bot tiêu tài nguyên giữa các trận qua lệnh hồ sơ (dùng chung cho stage-sim và life-sim): nâng tàu, tiến hóa, thuê người,
// xây công trình, ghép và lắp trang bị, cường hóa, làm và nhận thưởng nhật ký thuyền trưởng.
import { applyCommand, slotOpen, type Command, type Profile } from "../src/core/profile";
import { mergeGroups } from "../src/core/gear";
import { currentQuest } from "../src/core/quests";
import { GEAR_SLOTS } from "../src/data/gear";
import { SHIP_LEVELS } from "../src/data/progression";
import { WEAPONS } from "../src/data/weapons";

export function spend(prof: { p: Profile }): string[] {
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
    for (const o of prof.p.crew) if (prof.p.res.gold > 1000) tryDo(`${o} cấp ${(prof.p.crewLv[o] ?? 1) + 1}`, { t: "promote", officer: o });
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
    if (q?.kind === "ships") tryDo("Đóng tàu thứ hai", { t: "buildShip", ship: prof.p.ships.brig ? "sloop" : "brig" });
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
