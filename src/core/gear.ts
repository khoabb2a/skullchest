import { ENHANCE, GEAR_PASSIVES, GEAR_SETS, GEAR_SLOTS, RARITIES, SUB_BASE, type GearSlot } from "../data/gear";
import type { StatusEffectType } from "../data/types";
import { ZERO_MODS, type Mods } from "../data/upgrades";

// Trang bị tàu: tạo món (RNG có seed nằm trong hồ sơ, nên máy chủ tính lại ra đúng món), chỉ số, ghép, cường hóa.
// Thuần dữ liệu và hàm; mọi thay đổi đi qua lệnh trong profile.ts.

export interface GearItem {
  uid: string;
  slot: GearSlot;
  /** 0 Trắng … 4 Vàng. */
  rarity: number;
  /** Tên chỉ số của các dòng phụ (giá trị suy từ phẩm chất). */
  subs: (keyof Mods)[];
  /** Dòng nội tại (từ Tím). */
  passive?: string;
  /** Thuộc bộ nào (rơi khi săn boss). */
  set?: string;
}

export interface GearState {
  items: GearItem[];
  equipped: Partial<Record<GearSlot, string>>;
  /** Cấp cường hóa của từng ô (giữ nguyên khi thay món). */
  slotLv: Record<GearSlot, number>;
  /** Seed RNG tạo đồ (tiến lên mỗi lần tạo). */
  seed: number;
  nextId: number;
}

export function newGear(): GearState {
  const slotLv = {} as Record<GearSlot, number>;
  for (const s of GEAR_SLOTS) slotLv[s.id] = 0;
  return { items: [], equipped: {}, slotLv, seed: 20261209, nextId: 1 };
}

/** Số ngẫu nhiên 0..1 từ seed trong hồ sơ (LCG, tất định). */
export function gearRand(g: GearState): number {
  g.seed = (Math.imul(g.seed, 1664525) + 1013904223) >>> 0;
  return g.seed / 4294967296;
}

export function slotDef(slot: GearSlot) {
  return GEAR_SLOTS.find((s) => s.id === slot)!;
}

/** Thêm dòng phụ ngẫu nhiên cho đủ số dòng của phẩm chất (không trùng dòng, không trùng chỉ số chính). */
function fillSubs(g: GearState, it: GearItem): void {
  const S = slotDef(it.slot);
  const want = RARITIES[it.rarity]!.subs;
  let guard = 0;
  while (it.subs.length < want && guard++ < 30) {
    const pool = S.subs.filter((x) => x !== S.main && !it.subs.includes(x));
    const all = pool.length ? pool : (Object.keys(SUB_BASE) as (keyof Mods)[]).filter((x) => x !== S.main && !it.subs.includes(x));
    it.subs.push(all[Math.floor(gearRand(g) * all.length)]!);
  }
  if (RARITIES[it.rarity]!.passive && !it.passive) it.passive = GEAR_PASSIVES[Math.floor(gearRand(g) * GEAR_PASSIVES.length)]!.id;
}

/** Tạo một món mới ở một ô và phẩm chất cho trước. */
export function makeItem(g: GearState, slot: GearSlot, rarity: number, set?: string): GearItem {
  const it: GearItem = { uid: String(g.nextId++), slot, rarity: Math.max(0, Math.min(RARITIES.length - 1, rarity)), subs: [] };
  if (set) it.set = set;
  fillSubs(g, it);
  return it;
}

/** Số món cùng bộ đang lắp (ở các ô đã mở). */
export function setCounts(gear: GearState, open: (slot: GearSlot) => boolean): Record<string, number> {
  const n: Record<string, number> = {};
  for (const S of GEAR_SLOTS) {
    const it = open(S.id) ? gear.items.find((x) => x.uid === gear.equipped[S.id]) : undefined;
    if (it?.set) n[it.set] = (n[it.set] ?? 0) + 1;
  }
  return n;
}

/** Bốc phẩm chất theo bảng tỉ lệ, tối thiểu min. */
export function rollRarity(g: GearState, odds: readonly number[], min = 0): number {
  let r = gearRand(g), k = 0;
  for (; k < odds.length - 1; k++) {
    if (r < odds[k]!) break;
    r -= odds[k]!;
  }
  return Math.max(min, k);
}

/** Giá trị chỉ số chính của một món ở một cấp cường hóa ô (ô phụ trợ lớn chậm lại sau mốc `soft.knee`). */
export function mainValue(it: GearItem, slotLv: number): number {
  const S = slotDef(it.slot), q = S.soft, over = q ? Math.max(0, slotLv - q.knee) : 0;
  return S.base * RARITIES[it.rarity]!.main * (1 + ENHANCE.perLevel * (slotLv - over) + (q?.after ?? 0) * over);
}

/** Phần cường hóa vượt mốc của ô phụ trợ: thành máu hoặc sát thương. */
export function extraValue(it: GearItem, slotLv: number): { stat: keyof Mods; v: number } | null {
  const q = slotDef(it.slot).soft;
  return q && slotLv > q.knee ? { stat: q.extra, v: q.per * RARITIES[it.rarity]!.main * (slotLv - q.knee) } : null;
}

export function subValue(it: GearItem, stat: keyof Mods): number {
  return (SUB_BASE[stat] ?? 0) * RARITIES[it.rarity]!.sub;
}

/** Cộng chỉ số và nguyên tố của các món đang lắp ở các ô đã mở. */
export function gearMods(gear: GearState, open: (slot: GearSlot) => boolean): { mods: Mods; elements: Partial<Record<StatusEffectType, number>> } {
  const mods: Mods = { ...ZERO_MODS };
  const elements: Partial<Record<StatusEffectType, number>> = {};
  for (const S of GEAR_SLOTS) {
    if (!open(S.id)) continue;
    const it = gear.items.find((x) => x.uid === gear.equipped[S.id]);
    if (!it) continue;
    mods[S.main] += mainValue(it, gear.slotLv[S.id] ?? 0);
    const X = extraValue(it, gear.slotLv[S.id] ?? 0);
    if (X) mods[X.stat] += X.v;
    for (const st of it.subs) mods[st] += subValue(it, st);
    const P = GEAR_PASSIVES.find((x) => x.id === it.passive);
    if (P?.mods) for (const [k, v] of Object.entries(P.mods) as [keyof Mods, number][]) mods[k] += v;
    if (P?.element) elements[P.element.type] = (elements[P.element.type] ?? 0) + P.element.chance;
  }
  const counts = setCounts(gear, open);
  for (const S of GEAR_SETS)
    for (const B of S.bonus) {
      if ((counts[S.id] ?? 0) < B.n) continue;
      if (B.mods) for (const [k, v] of Object.entries(B.mods) as [keyof Mods, number][]) mods[k] += v;
      if (B.element) elements[B.element.type] = (elements[B.element.type] ?? 0) + B.element.chance;
    }
  return { mods, elements };
}

/** Ghép 3 món cùng ô, cùng phẩm chất (không phải món đang lắp) thành 1 món phẩm chất cao hơn. */
export function mergeItems(g: GearState, uids: string[]): GearItem | string {
  if (new Set(uids).size !== 3) return "Cần đúng 3 món";
  const its = uids.map((u) => g.items.find((x) => x.uid === u));
  if (its.some((x) => !x)) return "Không có món này";
  const a = its[0]!, b = its[1]!, c = its[2]!;
  if (a.slot !== b.slot || a.slot !== c.slot || a.rarity !== b.rarity || a.rarity !== c.rarity) return "Cần 3 món cùng ô, cùng phẩm chất";
  if (a.rarity >= RARITIES.length - 1) return "Đã phẩm chất cao nhất";
  if (Object.values(g.equipped).some((u) => uids.includes(u!))) return "Tháo món đang lắp trước";
  g.items = g.items.filter((x) => !uids.includes(x.uid));
  const it: GearItem = { uid: String(g.nextId++), slot: a.slot, rarity: a.rarity + 1, subs: [...a.subs], passive: a.passive };
  // ghép có món thuộc bộ thì giữ bộ (ưu tiên món đầu)
  const set = a.set ?? b.set ?? c.set;
  if (set) it.set = set;
  fillSubs(g, it);
  g.items.push(it);
  return it;
}

/** Các bộ 3 món ghép được (theo ô, theo phẩm chất), không tính món đang lắp. */
export function mergeGroups(g: GearState): string[][] {
  const eq = new Set(Object.values(g.equipped));
  const out: string[][] = [];
  for (const S of GEAR_SLOTS)
    for (let r = 0; r < RARITIES.length - 1; r++) {
      const list = g.items.filter((x) => x.slot === S.id && x.rarity === r && !eq.has(x.uid));
      for (let i = 0; i + 2 < list.length; i += 3) out.push([list[i]!.uid, list[i + 1]!.uid, list[i + 2]!.uid]);
    }
  return out;
}

/** Kiểm một món đọc từ hồ sơ (sai thì bỏ). */
export function validItem(o: unknown): o is GearItem {
  const it = o as GearItem;
  return !!it && typeof it.uid === "string" && GEAR_SLOTS.some((s) => s.id === it.slot) && Number.isInteger(it.rarity) && it.rarity >= 0 && it.rarity < RARITIES.length && Array.isArray(it.subs) && it.subs.every((s) => s in SUB_BASE);
}
