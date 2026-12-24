import { BALANCE } from "../data/balance";
import type { HardpointPosition, WeaponTag } from "../data/types";
import { CARD_RULES, CARDS, ELEMENT_DURATION } from "../data/upgrades";
import { WEAPON_LEVEL, WEAPONS } from "../data/weapons";
import { luckyDraw } from "./crew";
import type { CardOffer, GameState, Ship } from "./state";

// Thẻ lên cấp trong chuyến: rút 3 (hoặc 4 với Thầy bói) lựa chọn có trọng số, áp dụng lựa chọn,
// tính lại chỉ số tàu và cộng hưởng tag.

const POS_NAME: Record<HardpointPosition, string> = { bow: "mũi", port: "mạn", starboard: "mạn", stern: "đuôi", deck: "boong" };

/** Nhóm vị trí lắp: hai mạn đi theo cặp (một trái một phải). */
function slotsFor(p: Ship, weaponId: string): string[] | null {
  const W = WEAPONS[weaponId];
  if (!W) return null;
  const hps = p.cls.hardpoints.filter((h) => W.allowed.includes(h.position));
  if (!hps.length) return null;
  const cur = (id: string): string => p.weapons.find((w) => w.hardpointId === id)?.weaponId ?? "";
  // điểm "dễ thay": vị trí trống hoặc đang lắp vũ khí kém hơn được ưu tiên
  const score = (id: string): number => {
    const w = p.weapons.find((x) => x.hardpointId === id);
    if (!w) return -10;
    const r = WEAPONS[w.weaponId]?.rarity;
    return (r === "epic" ? 3 : r === "rare" ? 2 : 1) * 2 + w.level;
  };
  const broad = hps.filter((h) => h.position === "port" || h.position === "starboard");
  if (broad.length) {
    const ports = broad.filter((h) => h.position === "port" && cur(h.id) !== weaponId).sort((a, b) => score(a.id) - score(b.id));
    const stars = broad.filter((h) => h.position === "starboard" && cur(h.id) !== weaponId).sort((a, b) => score(a.id) - score(b.id));
    const out = [ports[0]?.id, stars[0]?.id].filter((x): x is string => !!x);
    return out.length ? out : null;
  }
  const free = hps.filter((h) => cur(h.id) !== weaponId).sort((a, b) => score(a.id) - score(b.id));
  return free[0] ? [free[0].id] : null;
}

/** Rút các lựa chọn cho một lần lên cấp. */
export function rollCards(state: GameState): CardOffer[] {
  const p = state.player;
  const cands: { offer: CardOffer; w: number }[] = [];
  // thẻ chỉ số, nguyên tố, sửa tàu
  const hasAoe = p.weapons.some((w) => WEAPONS[w.weaponId]?.aoe);
  for (const c of CARDS) {
    if ((state.cardsTaken[c.id] ?? 0) >= c.max) continue;
    if (c.when === "hurt" && p.hp > p.cls.maxHp * 0.8) continue;
    if (c.when === "hasAoe" && !hasAoe) continue;
    if (c.effect.type === "stat" && c.effect.stat === "cargo" && state.loadout.ship.cargoCapacity + state.mods.cargo >= 14) continue;
    cands.push({ offer: { key: c.id, kind: c.effect.type, name: c.name, desc: c.desc, rarity: c.rarity, icon: c.icon, cardId: c.id }, w: c.weight });
  }
  // thẻ vũ khí: lên cấp vũ khí đang lắp, hoặc lắp vũ khí mới đã biết
  for (const wid of state.loadout.pool) {
    const W = WEAPONS[wid];
    if (!W) continue;
    const mine = p.weapons.filter((w) => w.weaponId === wid);
    if (mine.length) {
      const lv = Math.max(...mine.map((w) => w.level));
      if (lv < WEAPON_LEVEL.max)
        cands.push({
          offer: { key: `lv:${wid}`, kind: "level", name: `${W.name} cấp ${lv + 1}`, desc: `+${Math.round(WEAPON_LEVEL.damage * 100)}% sát thương, nạp nhanh hơn ${Math.round(WEAPON_LEVEL.reload * 100)}%`, rarity: W.rarity, icon: `w_${wid}`, weaponId: wid, slots: mine.map((w) => w.hardpointId) },
          w: CARD_RULES.levelWeight,
        });
    }
    const slots = slotsFor(p, wid);
    if (!slots) continue;
    const h = p.cls.hardpoints.find((x) => x.id === slots[0]);
    const old = p.weapons.find((w) => w.hardpointId === slots[0]);
    const where = h ? (slots.length > 1 ? "hai mạn" : POS_NAME[h.position]) : "";
    const replaced = old ? ` thay ${WEAPONS[old.weaponId]?.name.toLowerCase()}` : "";
    cands.push({
      offer: { key: `w:${wid}`, kind: "weapon", name: `Lắp ${W.name}`, desc: `${W.desc}. Ở ${where}${replaced}`, rarity: W.rarity, icon: `w_${wid}`, weaponId: wid, slots },
      w: CARD_RULES.weaponWeight[W.rarity] * (mine.length ? 0.35 : 1),
    });
  }
  const n = CARD_RULES.choices + Math.round(state.mods.extraChoice);
  const out: CardOffer[] = [];
  // Thầy Lù báo điềm lành: thẻ đầu tiên chỉ bốc trong nhóm Hiếm trở lên
  const lucky = luckyDraw(state);
  while (out.length < n && cands.length) {
    const fine = lucky && !out.length ? cands.filter((c) => c.offer.rarity !== "common") : [], from = fine.length ? fine : cands;
    const total = from.reduce((s, c) => s + c.w, 0);
    let r = state.rng.next() * total;
    let i = 0;
    for (; i < from.length - 1; i++) {
      r -= from[i]!.w;
      if (r <= 0) break;
    }
    const pick = cands.splice(cands.indexOf(from[i]!), 1)[0]!;
    // không cho hai thẻ cùng một vũ khí (lắp + lên cấp) trong một lần
    if (pick.offer.weaponId) for (let k = cands.length - 1; k >= 0; k--) if (cands[k]!.offer.weaponId === pick.offer.weaponId) cands.splice(k, 1);
    out.push(pick.offer);
  }
  return out;
}

/** Mở lượt chọn thẻ nếu đang có lần lên cấp chờ. */
export function openChoice(state: GameState): void {
  if (state.choice || state.pendingLevels <= 0 || state.stage?.result) return;
  state.pendingLevels--;
  state.choice = rollCards(state);
  if (!state.choice.length) state.choice = null;
  else state.events.push({ type: "choice" });
}

/** Chọn một thẻ (theo thứ tự hiển thị). */
export function chooseCard(state: GameState, index: number): boolean {
  const offer = state.choice?.[index];
  if (!offer) return false;
  applyOffer(state, offer);
  state.choice = null;
  state.stats.cards++;
  state.events.push({ type: "card", name: offer.name });
  openChoice(state);
  return true;
}

export function applyOffer(state: GameState, o: CardOffer): void {
  const p = state.player;
  if (o.cardId) {
    const c = CARDS.find((x) => x.id === o.cardId);
    if (!c) return;
    state.cardsTaken[c.id] = (state.cardsTaken[c.id] ?? 0) + 1;
    const e = c.effect;
    if (e.type === "stat") state.mods[e.stat] += e.value;
    else if (e.type === "heal") p.hp = Math.min(p.cls.maxHp, p.hp + p.cls.maxHp * e.frac);
    else state.elements[e.status] = (state.elements[e.status] ?? 0) + e.chance;
  } else if (o.kind === "level" && o.weaponId) {
    for (const w of p.weapons) if (w.weaponId === o.weaponId) w.level = Math.min(WEAPON_LEVEL.max, w.level + 1);
  } else if (o.kind === "weapon" && o.weaponId && o.slots) {
    for (const hp of o.slots) {
      const w = p.weapons.find((x) => x.hardpointId === hp);
      if (w) {
        w.weaponId = o.weaponId;
        w.level = state.loadout.weaponLevel;
        w.cooldown = 0;
      } else p.weapons.push({ hardpointId: hp, weaponId: o.weaponId, cooldown: 0, hasTarget: false, targetId: -1, level: state.loadout.weaponLevel });
    }
  }
  refreshPlayer(state);
}

/** Tính lại lớp tàu đang dùng từ lớp gốc + chỉ số chuyến, giữ tỉ lệ máu; đếm tag cho cộng hưởng. */
export function refreshPlayer(state: GameState): void {
  const p = state.player, b = state.baseCls, m = state.mods;
  const frac = p.cls.maxHp > 0 ? p.hp / p.cls.maxHp : 1;
  const oldMax = p.cls.maxHp;
  p.cls = {
    ...b,
    maxHp: Math.round(b.maxHp * (1 + m.maxHp)),
    armor: b.armor + m.armor,
    maxSpeed: b.maxSpeed * (1 + m.speed),
    cargoCapacity: b.cargoCapacity + Math.round(m.cargo),
  };
  // khiên lớn theo cả +máu (cấp tàu, trang bị) để tàu khiên dày không bị tụt lại ở chương sau
  const sMax = Math.round((b.shield ?? 0) * (1 + m.shield) * (1 + Math.max(0, m.maxHp)));
  p.shield = p.shieldMax > 0 ? Math.min(sMax, p.shield + Math.max(0, sMax - p.shieldMax)) : sMax;
  p.shieldMax = sMax;
  // thêm máu tối đa thì phần thêm được hồi luôn
  p.hp = p.cls.maxHp > oldMax ? p.hp + (p.cls.maxHp - oldMax) : Math.min(p.cls.maxHp, frac * p.cls.maxHp);
  const tags: Record<WeaponTag, number> = { blackpowder: 0, rapid: 0, seaspirit: 0, control: 0 };
  for (const w of p.weapons) for (const t of WEAPONS[w.weaponId]?.tags ?? []) tags[t]++;
  state.tags = tags;
}

/** Thời gian hiệu ứng nguyên tố từ thẻ (để phần vẽ / HUD mô tả). */
export function elementDuration(type: keyof typeof ELEMENT_DURATION): number {
  return ELEMENT_DURATION[type];
}

/** Tốc độ hồi kỹ năng sau thẻ (dùng trong game.ts). */
export function skillCooldown(state: GameState, base: number): number {
  return base * Math.max(0.4, 1 - state.mods.skillCd);
}

/** Độ chậm mỗi món hàng sau thẻ Dây chằng chắc. */
export function slowPerItem(state: GameState): number {
  return Math.max(0, BALANCE.cargo.slowPerItem - state.mods.cargoSlow);
}
