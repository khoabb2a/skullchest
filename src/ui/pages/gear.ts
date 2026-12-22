import { enhanceBlock, enhanceMax, slotOpen, type Profile } from "../../core/profile";
import { mainValue, mergeGroups, setCounts, slotDef, subValue, type GearItem } from "../../core/gear";
import { BAG_SIZE, ENHANCE, GEAR_PASSIVES, GEAR_SETS, GEAR_SLOTS, MERGE_LEVEL, RARITIES, SALVAGE, type GearSlot } from "../../data/gear";
import { artImg, gearArt } from "../itemArt";
import { chip, chips, costHtml, esc, ic, modChip, modChips, STATUS_ICON } from "../kit";
import type { PopView } from "../pop";
import type { HubUi, PopRender } from "./types";
import { whyHtml } from "./yard";

// Trang bị: sáu ô bên trái, túi đồ chia trang bên phải (không cuộn). Chạm một ô hay một món mới hiện chỉ số, bộ, nút lắp và cường hóa.

export function itemName(it: GearItem): string {
  const B = GEAR_SETS.find((x) => x.id === it.set);
  return `${slotDef(it.slot).name} ${B ? `${B.name} · ` : ""}${RARITIES[it.rarity]!.name}`;
}

/** Chỉ số một món: dòng chính nổi, dòng phụ, nội tại, bộ. */
function itemBody(it: GearItem, slotLv: number, worn = 0): string {
  const S = slotDef(it.slot), P = GEAR_PASSIVES.find((x) => x.id === it.passive), B = GEAR_SETS.find((x) => x.id === it.set);
  const passive = P
    ? `<div class="passL">${P.element ? chip(STATUS_ICON[P.element.type][0], `${Math.round(P.element.chance * 100)}%`, STATUS_ICON[P.element.type][1], "gold") : modChips(P.mods ?? {}, "gold")}<p><b class="gold">${esc(P.name)}</b> ${esc(P.desc)}</p></div>`
    : "";
  const set = B ? `<div class="setL" style="--sc:${B.color}"><b>Bộ ${esc(B.name)}</b>${B.bonus.map((b) => `<span class="${worn >= b.n ? "on" : ""}">${b.n} món: ${esc(b.desc)}</span>`).join("")}</div>` : "";
  return `${chips(modChip(mainValue(it, slotLv), S.main, "main"), ...it.subs.map((s) => modChip(subValue(it, s), s)))}${passive}${set}`;
}

function tile(it: GearItem, worn: boolean, act = "pop", id = `item:${it.uid}`): string {
  const set = GEAR_SETS.find((x) => x.id === it.set);
  return `<button class="gtile${set ? " set" : ""}" data-act="${act}" data-id="${id}" style="--rc:${RARITIES[it.rarity]!.color}${set ? `;--sc:${set.color}` : ""}" title="${esc(itemName(it))}" aria-label="${esc(itemName(it))}${worn ? ", đang lắp" : ""}">${artImg(gearArt(it.slot, it.rarity))}${worn ? `<i class="mk">${ic("check")}</i>` : ""}</button>`;
}

const equipped = (p: Profile, s: GearSlot): GearItem | undefined => p.gear.items.find((x) => x.uid === p.gear.equipped[s]);
const sorted = (items: GearItem[]): GearItem[] => [...items].sort((a, b) => b.rarity - a.rarity || GEAR_SLOTS.findIndex((s) => s.id === a.slot) - GEAR_SLOTS.findIndex((s) => s.id === b.slot));

/** Món tốt nhất trong túi cho từng ô (phẩm chất cao hơn món đang lắp): nút "lắp đồ xịn nhất". */
export function betterGear(p: Profile): GearItem[] {
  return GEAR_SLOTS.filter((S) => slotOpen(p, S.id)).flatMap((S) => {
    const cur = equipped(p, S.id), best = sorted(p.gear.items.filter((x) => x.slot === S.id))[0];
    return best && best !== cur && best.rarity > (cur?.rarity ?? -1) ? [best] : [];
  });
}

/** Chia túi đồ: cỡ ô, số ô mỗi trang vừa khít phần trống. */
export function bagGrid(ui: HubUi): { t: number; per: number } {
  const gap = 5, big = ui.h > 400, left = big ? 290 : 196, bar = big ? 52 : 44;
  const W = Math.max(150, ui.w - left - 12), H = Math.max(100, ui.h - bar - 4);
  const t = big ? 72 : 50, cols = Math.max(3, Math.floor((W + gap) / (t + gap))), rows = Math.max(2, Math.floor((H + gap) / (t + gap)));
  return { t, per: cols * rows };
}

export function gearPage(p: Profile, ui: HubUi): string {
  const G = p.gear, worn = new Set(Object.values(G.equipped));
  const slots = GEAR_SLOTS.map((S) => {
    const open = slotOpen(p, S.id), it = open ? equipped(p, S.id) : undefined, lv = G.slotLv[S.id] ?? 0;
    const dot = open && (betterGear(p).some((x) => x.slot === S.id) || (!!it && !enhanceBlock(p, S.id)));
    return `<button class="gslot${open ? "" : " lock"}${dot ? " dot" : ""}${ui.bagSlot === S.id ? " on" : ""}" data-act="pop" data-id="slot:${S.id}" style="--rc:${it ? RARITIES[it.rarity]!.color : "#3b4378"}" aria-label="${esc(S.name)}${it ? `: ${esc(itemName(it))}` : ""}" title="${esc(S.name)}">${artImg(gearArt(S.id, it?.rarity ?? 0), it ? "" : "ghost")}${open ? (lv ? `<b>+${lv}</b>` : "") : `<b>${ic("lock")}${S.unlock}</b>`}</button>`;
  }).join("");
  const cnt = setCounts(G, (s) => slotOpen(p, s));
  const sets = GEAR_SETS.filter((S) => cnt[S.id]).map((S) => `<button class="setB" data-act="pop" data-id="set:${S.id}" style="--sc:${S.color}">${ic("gear")}<b>${cnt[S.id]}/6</b></button>`).join("");
  const bag = sorted(ui.bagSlot ? G.items.filter((x) => x.slot === ui.bagSlot) : G.items);
  const { t, per } = bagGrid(ui), pages = Math.max(1, Math.ceil(bag.length / per)), pg = Math.min(ui.bagPage, pages - 1);
  const merges = p.captain.level >= MERGE_LEVEL ? mergeGroups(G).length : 0, best = betterGear(p).length;
  const pager = pages > 1 ? `<span class="pager"><button data-act="bagPage" data-id="${pg - 1}" ${pg ? "" : "disabled"} aria-label="Trang trước">‹</button><b>${pg + 1}/${pages}</b><button data-act="bagPage" data-id="${pg + 1}" ${pg < pages - 1 ? "" : "disabled"} aria-label="Trang sau">›</button></span>` : "";
  return `<div class="gearP"><div class="gearL"><div class="gslots">${slots}</div>${sets ? `<div class="setBs">${sets}</div>` : ""}</div>
    <div class="gearR"><div class="bagBar">${chip("sack", `${G.items.length}/${BAG_SIZE}`, "túi đồ")}<button class="ib${best ? " glow" : ""}" data-act="autoGear" ${best ? "" : "disabled"} title="Lắp đồ xịn nhất" aria-label="Lắp đồ xịn nhất">${ic("wand")}</button><button class="ib${merges ? " glow" : ""}" data-act="mergeAll" ${merges ? "" : "disabled"} title="Ghép 3 món giống nhau thành 1 món xịn hơn" aria-label="Ghép hết">${ic(p.captain.level >= MERGE_LEVEL ? "merge" : "lock")}${p.captain.level >= MERGE_LEVEL ? (merges ? `<b>${merges}</b>` : "") : `<b>${MERGE_LEVEL}</b>`}</button>${pager}</div>
    <div class="bag" style="--t:${t}px">${bag.slice(pg * per, (pg + 1) * per).map((it) => tile(it, worn.has(it.uid))).join("") || `<div class="none">${ic("sack")}<small>Thắng màn để nhận trang bị</small></div>`}</div></div></div>`;
}

// ---------------- cửa sổ ----------------

const slotPop: PopRender = (p, _ui, id) => {
  const S = slotDef(id as GearSlot);
  if (!slotOpen(p, S.id)) return { pic: artImg(gearArt(S.id), "ghost"), title: S.name, sub: `${ic("lock")} Mở ở cấp thuyền trưởng ${S.unlock}` };
  const it = equipped(p, S.id), lv = p.gear.slotLv[S.id] ?? 0, why = enhanceBlock(p, S.id), others = sorted(p.gear.items.filter((x) => x.slot === S.id && x !== it));
  return {
    pic: artImg(gearArt(S.id, it?.rarity ?? 0), it ? "" : "ghost"), color: it ? RARITIES[it.rarity]!.color : undefined, title: it ? itemName(it) : S.name, sub: `<b class="gold">+${lv}</b><small>/${enhanceMax(p)}</small>`, cls: "wide",
    body: `${it ? itemBody(it, lv, setCounts(p.gear, (s) => slotOpen(p, s))[it.set ?? ""] ?? 0) : `<p class="note">Ô trống</p>`}${others.length ? `<div class="cand">${others.slice(0, 7).map((x) => tile(x, false)).join("")}${others.length > 7 ? `<button class="gtile moreT" data-act="bagSlot" data-id="${S.id}" aria-label="Xem hết trong túi">+${others.length - 7}</button>` : ""}</div>` : ""}`,
    foot: `${it ? `<button data-act="unequipGear" data-id="${S.id}">Tháo</button>` : ""}<span class="sp"></span>${costHtml(ENHANCE.cost(lv), p.res)}${whyHtml(why)}<button class="pri" data-act="enhance" data-id="${S.id}" ${why ? "disabled" : ""} title="Mỗi cấp thêm ${Math.round(ENHANCE.perLevel * 100)}% chỉ số chính, đổi món vẫn giữ cấp">${ic("hammer")}+${lv + 1}</button>`,
  };
};

const itemPop: PopRender = (p, ui, id) => {
  const it = p.gear.items.find((x) => x.uid === id);
  if (!it) return null;
  const lv = p.gear.slotLv[it.slot] ?? 0, cur = equipped(p, it.slot), worn = cur === it, S = slotDef(it.slot);
  const diff = cur && !worn ? mainValue(it, lv) - mainValue(cur, lv) : 0;
  return {
    pic: artImg(gearArt(it.slot, it.rarity)), color: RARITIES[it.rarity]!.color, title: itemName(it), cls: "wide",
    sub: worn ? `<span class="badge">Đang lắp</span>` : diff ? `<span class="${diff > 0 ? "okc" : "noc"}">${diff > 0 ? "▲" : "▼"} ${Math.abs(diff * 100).toFixed(1).replace(".", ",")}%</span> <small>so với món đang lắp</small>` : "",
    body: itemBody(it, lv, setCounts(p.gear, (s) => slotOpen(p, s))[it.set ?? ""] ?? 0),
    foot: worn
      ? `<button data-act="unequipGear" data-id="${it.slot}">Tháo</button>`
      : `${ui.sure === it.uid ? `<button class="danger" data-act="salvage" data-id="${it.uid}">Phân rã lấy ${costHtml(SALVAGE[it.rarity] ?? {})}</button>` : `<button data-act="salvageAsk" data-id="${it.uid}">${ic("hammer")}Phân rã</button>`}<span class="sp"></span>${slotOpen(p, it.slot) ? "" : whyHtml(`Cấp ${S.unlock}`)}<button class="pri" data-act="equipGear" data-id="${it.uid}" ${slotOpen(p, it.slot) ? "" : "disabled"}>${ic("check")}Lắp</button>`,
  };
};

/** Món vừa rơi trên bảng kết quả (chưa có nút lắp). */
export const dropView = (it: GearItem): PopView => ({ pic: artImg(gearArt(it.slot, it.rarity)), color: RARITIES[it.rarity]!.color, title: itemName(it), sub: "Đã vào túi đồ", body: itemBody(it, 0) });

const setPop: PopRender = (p, _ui, id) => {
  const B = GEAR_SETS.find((x) => x.id === id);
  if (!B) return null;
  const n = setCounts(p.gear, (s) => slotOpen(p, s))[B.id] ?? 0;
  return { pic: ic("gear"), color: B.color, title: `Bộ ${B.name}`, sub: `Đang lắp ${n}/6 món`, body: `<div class="setL" style="--sc:${B.color}">${B.bonus.map((b) => `<span class="${n >= b.n ? "on" : ""}">${b.n} món: ${esc(b.desc)}</span>`).join("")}</div>` };
};

export const GEAR_POPS: Record<string, PopRender> = { slot: slotPop, item: itemPop, set: setPop };
