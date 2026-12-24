import { BALANCE } from "../data/balance";
import { atLv, officer } from "../data/crew";
import { WEAPON_LEVEL, WEAPONS } from "../data/weapons";
import type { Loadout } from "./state";

// Lực chiến: một con số gom sức đánh (sát thương mỗi giây của các khẩu đang lắp), độ trâu (máu, khiên, giáp, hồi máu)
// và tốc độ. Dùng để so với lực chiến gợi ý của màn; lái giỏi vẫn qua được khi thiếu khoảng 20%.

export function combatPower(L: Loadout): number {
  const S = L.ship, m = L.mods;
  let dps = 0;
  for (const w of Object.values(L.weapons)) {
    const W = WEAPONS[w];
    if (!W) continue;
    dps += ((W.damage * W.count) / W.cooldown) * (W.aoe ? 1.3 : 1) * (W.status ? 1.1 : 1);
  }
  const crit = BALANCE.combat.critChance + m.crit;
  const elem = Object.values(L.elements ?? {}).reduce((s, c) => s + (c ?? 0), 0);
  dps *= (1 + (S.mods?.damage ?? 0)) * (1 + (S.mods?.reload ?? 0)) * (1 + m.damage) * (1 + m.reload) * (1 + crit * (BALANCE.combat.critMult - 1)) * (1 + WEAPON_LEVEL.damage * (L.weaponLevel - 1)) * (1 + elem * 0.6);
  const hp = (S.maxHp + (S.shield ?? 0) * (1 + m.shield)) * (1 + m.maxHp) * (1 + (S.armor + m.armor) / 100) * (1 + m.regen * 25);
  const spd = (S.maxSpeed * (1 + m.speed)) / 6;
  // tài lẻ của sĩ quan: phần cộng ghi sẵn trong bảng (đo bằng trận mô phỏng)
  const crew = (L.crew ?? []).reduce((s, c) => s + atLv(officer(c.id)?.talent.power ?? [], c.lv), 0);
  return Math.round((Math.sqrt(dps * hp) * (0.8 + 0.2 * spd) * (1 + crew)) / 1.73);
}
