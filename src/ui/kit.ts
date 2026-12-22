import { RES_KEYS, type Resources } from "../core/profile";
import type { Cost } from "../data/progression";
import { STAT_NAME, type GearSetDef } from "../data/gear";
import type { StatusEffectType } from "../data/types";
import type { Mods } from "../data/upgrades";
import { icon } from "./icons";

// Đồ nghề dựng HTML dùng chung cho mọi trang: biểu tượng, chip chỉ số, vạch cấp, vòng tiến độ, giá.
// Quy tắc giao diện (22/12/2026): trên trang chỉ có hình và số; câu chữ nằm trong cửa sổ chi tiết (ui/pop.ts), chạm mới hiện.

export const $ = <T extends HTMLElement = HTMLElement>(id: string): T => document.getElementById(id) as T;
export const esc = (s: string): string => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
export const ic = (name: string): string => `<i class="ic">${icon(name)}</i>`;

export const RES_ICON: Record<keyof Resources, string> = { gold: "coin", wood: "wood", iron: "iron", pearls: "pearl", shards: "shard", rubies: "ruby" };
export const RES_NAME: Record<keyof Resources, string> = { gold: "vàng", wood: "sợi carbon", iron: "thép", pearls: "Ngọc Sao", shards: "mảnh bản vẽ", rubies: "Hồng Ngọc" };

/** Số gọn: 9.500 · 20K · 12,5K · 1,2M. */
export function short(n: number): string {
  const v = Math.floor(n);
  if (v < 10000) return v.toLocaleString("vi-VN");
  const [q, u] = v < 1e6 ? [v / 1000, "K"] : [v / 1e6, "M"];
  return `${(q >= 100 ? Math.floor(q) : Math.floor(q * 10) / 10).toString().replace(".", ",")}${u}`;
}

/** Giá hoặc phần thưởng: từng loại tài nguyên một biểu tượng; thiếu thì tô đỏ. */
export function costHtml(c: Cost, have?: Resources): string {
  const parts = RES_KEYS.filter((k) => (c[k] ?? 0) > 0).map((k) => `<span class="${have && have[k] < (c[k] ?? 0) ? "no" : ""}" title="${RES_NAME[k]}">${ic(RES_ICON[k])}${short(c[k]!)}</span>`);
  return `<span class="cost">${parts.length ? parts.join("") : ic("gift")}</span>`;
}

export function resHtml(r: Resources): string {
  return RES_KEYS.filter((k) => k !== "rubies" || r.rubies > 0).map((k) => `<span title="${Math.floor(r[k]).toLocaleString("vi-VN")} ${RES_NAME[k]}">${ic(RES_ICON[k])}${short(r[k])}</span>`).join("");
}

/** Biểu tượng của từng chỉ số (tên đầy đủ ở STAT_NAME, hiện khi giữ hoặc rê chuột). */
export const STAT_ICON: Record<keyof Mods, string> = {
  damage: "powder", reload: "reload", range: "spyglass", speed: "speed", armor: "planks", maxHp: "heart", cargo: "chest", pickup: "magnet", crit: "crit",
  skillCd: "clock", cargoSlow: "rope", aoe: "boom", statusDur: "fire", regen: "regen", bankGold: "coin", extraChoice: "cards", ultCharge: "ultCharge",
  ultPower: "ultPower", ultTime: "ultTime", shield: "shield",
};
export const STATUS_ICON: Record<StatusEffectType, [string, string]> = { burn: ["fire", "gây Cháy"], breach: ["breach", "gây Thủng vỏ"], torn_sails: ["speed", "gây Hỏng động cơ"], shock: ["shock", "gây Tê liệt"] };

/** Chip: một biểu tượng, một con số. tip là tên đầy đủ cho trình đọc màn hình và khi rê chuột. */
export const chip = (icon: string, text: string | number, tip = "", cls = ""): string => `<span class="chip${cls ? ` ${cls}` : ""}"${tip ? ` title="${esc(tip)}"` : ""}>${ic(icon)}<b>${text}</b></span>`;
export const chips = (...c: string[]): string => `<div class="chips">${c.filter(Boolean).join("")}</div>`;

/** Giá trị một chỉ số cộng thêm: +15% · +6 · +0,3%. */
export function modText(v: number, stat: string): string {
  if (stat === "armor" || stat === "cargo" || stat === "extraChoice") return `+${String(Math.round(v * 10) / 10).replace(".", ",")}`;
  const p = v * 100;
  return `+${(p < 1 ? p.toFixed(2) : p.toFixed(1)).replace(/\.?0+$/, "").replace(".", ",")}%`;
}
export const modChip = (v: number, stat: keyof Mods, cls = ""): string => chip(STAT_ICON[stat], modText(v, stat), STAT_NAME[stat], cls);
export const modChips = (m: Partial<Mods>, cls = ""): string => (Object.entries(m) as [keyof Mods, number][]).filter(([, v]) => v > 0.0005).map(([k, v]) => modChip(v, k, cls)).join("");

/** Thưởng của bộ trang bị: mốc 2, 4, 6 món rồi chỉ số; mốc đã đủ món thì sáng lên. */
export const setBonus = (B: GearSetDef, worn: number): string => `<div class="setL" style="--sc:${B.color}">${B.bonus.map((b) => `<span class="${worn >= b.n ? "on" : ""}" title="Đủ ${b.n} món"><b>${b.n}</b>${b.mods ? modChips(b.mods) : ""}${b.element ? chip(STATUS_ICON[b.element.type][0], `${Math.round(b.element.chance * 100)}%`, STATUS_ICON[b.element.type][1]) : ""}</span>`).join("")}</div>`;

/** Vạch cấp: n ô sáng trên tổng số. */
export const pips = (n: number, max: number, cls = ""): string => `<span class="pips${cls ? ` ${cls}` : ""}" role="img" aria-label="${n} trên ${max}">${Array.from({ length: max }, (_, i) => `<i class="${i < n ? "on" : ""}"></i>`).join("")}</span>`;

/** Thanh 5 nấc so sánh. */
export const bars = (n: number): string => `<span class="bars">${[1, 2, 3, 4, 5].map((i) => `<b class="${i <= n ? "on" : ""}"></b>`).join("")}</span>`;

/** Vòng tiến độ quanh một biểu tượng. */
export const ring = (frac: number, inner: string): string => `<span class="ring" style="--p:${Math.round(Math.max(0, Math.min(1, frac)) * 100)}%">${inner}</span>`;

/** Nút quảng cáo hoặc nút thường tuỳ gói bỏ quảng cáo. */
export const adIcon = (noAds: boolean): string => (noAds ? "" : ic("film"));

/** Gắn hành động cho các nút data-act trong một khối HTML. */
export function bindActs(box: HTMLElement, f: (act: string, id: string, value: string) => void): void {
  box.querySelectorAll<HTMLElement>("[data-act]").forEach((el) => {
    el.onclick = (e) => {
      e.stopPropagation();
      f(el.dataset.act!, el.dataset.id ?? "", (el as HTMLButtonElement).value ?? "");
    };
  });
}
