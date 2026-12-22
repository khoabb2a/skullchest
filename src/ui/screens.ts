import {
  blueprintBlock, buildingBlock, canAfford, captainNeed, crewSlots, equipOf, knownWeapons, levelBlock, nextBuild, RES_KEYS, shipAt, shipBlock,
  shipLevel, shipMods, type Command, type CommandResult, type Profile, type Resources, type RunReport,
} from "../core/profile";
import type { CardOffer, GameState } from "../core/state";
import { BLUEPRINT_COST, BUILDINGS, CAPTAIN, OFFICERS, SHIP_LEVELS, SHIP_MAX_LEVEL, type BuildingId, type Cost } from "../data/progression";
import { PLAYER_SHIPS, SHIPS, SKILL_INFO } from "../data/ships";
import { CHAPTERS, KIND_INFO, stageById, STAGES, type StageDef, type Star3 } from "../data/stages";
import { chapterStars, currentStage, enhanceBlock, enhanceMax, featureOpen, loadoutFromProfile, slotOpen, stageUnlocked } from "../core/profile";
import { currentQuest, questProgress } from "../core/quests";
import { QUESTS, type QuestDef } from "../data/quests";
import { FEATURES, type FeatureId } from "../data/unlocks";
import { ENHANCE, GEAR_PASSIVES, GEAR_SLOTS, MERGE_LEVEL, RARITIES, SALVAGE, STAT_NAME, type GearSlot } from "../data/gear";
import { mainValue, mergeGroups, slotDef, subValue, type GearItem } from "../core/gear";
import { combatPower } from "../core/power";
import type { HardpointDef, Rarity } from "../data/types";
import { WEAPONS } from "../data/weapons";
import { DRONES } from "../data/drones";
import { branchOf, EVOLVE } from "../data/evolve";
import { ACHIEVEMENTS, DAILY_POOL, ENDLESS, LOGIN_REWARDS, SKINS } from "../data/meta";
import { achReady, dailyReady, loginReady, skinOwned, titlesOf } from "../core/meta";
import { topScores } from "../platform/leaderboard";
import { icon, portrait } from "./icons";
import { ART } from "./art";
import { artImg, CHEST_ART, gearArt } from "./itemArt";
import { CHAPTER_MAPS, HOME_BUILDINGS, mountScene, widthPct, WORLD_LAYOUT } from "./maps";
import { mountShips, shipArtHtml, shipArtName } from "./shipArt";
import { marketHtml, trialDots, trialHtml, trialOpen, weeklyHtml, type TrialTab, type UiKit } from "./trialScreens";
import { setCounts } from "../core/gear";
import { GEAR_SETS } from "../data/gear";
import { shipOutline, shipTopColor } from "../render/ships";
import { CHAPTER_NAMES, REGIONS, regionOfChapter } from "../data/regions";

// Các màn DOM ngoài HUD: chọn tàu đầu, thẻ lên cấp, tàu buôn lưu động, Hang ổ, báo cáo cuối chuyến.

const $ = <T extends HTMLElement = HTMLElement>(id: string): T => document.getElementById(id) as T;
const esc = (s: string): string => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const ic = (name: string): string => `<i class="ic">${icon(name)}</i>`;

export const RARITY: Record<Rarity, string> = { common: "Thường", rare: "Hiếm", epic: "Sử thi" };
const RES_ICON: Record<keyof Resources, string> = { gold: "coin", wood: "wood", iron: "iron", pearls: "pearl", shards: "shard", rubies: "ruby" };
const RES_NAME: Record<keyof Resources, string> = { gold: "vàng", wood: "sợi carbon", iron: "thép", pearls: "Ngọc Sao", shards: "mảnh bản vẽ", rubies: "Hồng Ngọc" };

/** Giá: từng loại tài nguyên một biểu tượng; thiếu thì tô đỏ. */
export function costHtml(c: Cost, have?: Resources): string {
  const parts = RES_KEYS
    .filter((k) => (c[k] ?? 0) > 0)
    .map((k) => `<span class="${have && have[k] < (c[k] ?? 0) ? "no" : ""}" title="${RES_NAME[k]}">${ic(RES_ICON[k])}${c[k]}</span>`);
  return parts.length ? `<span class="cost">${parts.join("")}</span>` : `<span class="cost">Miễn phí</span>`;
}

function resHtml(r: Resources): string {
  return RES_KEYS.filter((k) => k !== "rubies" || r.rubies > 0).map((k) => `<span title="${RES_NAME[k]}">${ic(RES_ICON[k])}${Math.floor(r[k])}</span>`).join("");
}

const POS_NAME: Record<HardpointDef["position"], string> = { bow: "mũi", deck: "giữa", port: "mạn trái", starboard: "mạn phải", stern: "đuôi" };
/** Điền bảng xếp hạng tuần vào trang Vô tận (máy chủ, hoặc bảng trong máy khi không có mạng). */
async function fillLeaderboard(me: string): Promise<void> {
  const { rows, online } = await topScores(me);
  const box = document.getElementById("lbBox");
  if (!box) return;
  box.innerHTML =
    (rows.length
      ? rows.map((r, i) => `<div class="lrow${r.me || r.name === me ? " me" : ""}"><b>#${i + 1}</b><span>${esc(r.name)}</span><span>đợt ${r.wave}</span><b>${r.score}</b></div>`).join("")
      : `<p class="note">Tuần này chưa có điểm nào. Chơi một lượt để lên bảng.</p>`) + (online ? "" : `<p class="note">Không nối được máy chủ: đang xem điểm trong máy này.</p>`);
}

/** Cỡ ổ: ổ giữa thân là ổ lớn (L), mũi, đuôi và hai mạn là ổ nhỏ (S). */
const slotSize = (h: HardpointDef): "S" | "L" => (h.position === "deck" ? "L" : "S");

function hpName(h: HardpointDef): string {
  const n = Number(h.id.replace(/\D/g, "")) + 1;
  return h.position === "bow" ? "Mũi" : h.position === "stern" ? "Đuôi" : h.position === "deck" ? "Boong" : h.position === "port" ? `Mạn trái ${n}` : `Mạn phải ${n}`;
}

export function weaponStats(id: string): string {
  const W = WEAPONS[id]!;
  const dmg = W.count > 1 ? `${W.damage}×${W.count}` : `${W.damage}`;
  return `${dmg} sát thương · tầm ${W.range} · nạp ${W.cooldown} giây${W.aoe ? ` · nổ lan ${W.aoe}` : ""}`;
}

// ---------------- thẻ lên cấp ----------------

export function showChoice(offers: CardOffer[] | null, onPick: (i: number) => void): void {
  const box = $("choiceO");
  if (!offers) {
    box.hidden = true;
    return;
  }
  box.hidden = false;
  const row = $("choiceRow");
  row.innerHTML = offers
    .map(
      (o, i) =>
        `<button class="cardC ${o.rarity}" data-i="${i}"><span class="k">${i + 1}</span><i class="ic">${icon(o.icon)}</i><b>${esc(o.name)}</b><span>${esc(o.desc)}</span><span class="rar">${RARITY[o.rarity]}</span></button>`,
    )
    .join("");
  row.querySelectorAll<HTMLButtonElement>(".cardC").forEach((b) =>
    b.addEventListener("pointerdown", (e) => {
      e.stopPropagation();
      onPick(Number(b.dataset.i));
    }),
  );
}

// ---------------- tàu buôn lưu động ----------------

export function showTrade(state: GameState, onBuy: (i: number) => void): void {
  const T = state.happen.trader;
  $("tradeGold").innerHTML = `Trả bằng vàng đã cất trong chuyến này: ${ic("coin")} <b>${state.stats.gold}</b>`;
  $("tradeRow").innerHTML = (T?.offers ?? [])
    .map((o, i) => {
      const can = !o.sold && state.stats.gold >= o.price;
      const ico = o.id === "card" ? "xp" : o.id === "repair" ? "patch" : o.id === "map" ? "map" : o.id === "blueprint" ? `w_${o.weaponId}` : "shard";
      return `<div class="item${o.sold ? " dim" : ""}"><h3>${ic(ico)}${esc(o.name)}</h3><p>${esc(o.desc)}</p><div class="row2">${costHtml({ gold: o.price }, { gold: state.stats.gold, wood: 0, iron: 0, pearls: 0, shards: 0, rubies: 0 })}<button data-i="${i}" ${can ? "" : "disabled"}>${o.sold ? "Đã mua" : "Mua"}</button></div></div>`;
    })
    .join("");
  $("tradeRow").querySelectorAll<HTMLButtonElement>("button[data-i]").forEach((b) => (b.onclick = () => onBuy(Number(b.dataset.i))));
}

// ---------------- chọn tàu đầu ----------------

/** Thang 1..5 của một chỉ số trên 4 tàu người chơi (để vẽ thanh so sánh). */
function ratings(): Record<string, number[]> {
  const raw = (id: string): number[] => {
    const S = SHIPS[id]!;
    return [S.maxSpeed, S.maxHp, 1 + (S.mods?.damage ?? 0), 1 + (S.mods?.reload ?? 0), S.cargoCapacity];
  };
  const all = PLAYER_SHIPS.map(raw);
  const out: Record<string, number[]> = {};
  for (const id of PLAYER_SHIPS)
    out[id] = raw(id).map((v, k) => {
      const col = all.map((r) => r[k]!);
      const lo = Math.min(...col), hi = Math.max(...col);
      return hi === lo ? 3 : 1 + Math.round(((v - lo) / (hi - lo)) * 4);
    });
  return out;
}

const STAT_NAMES = ["Tốc độ", "Máu", "Hỏa lực", "Tốc độ bắn", "Khoang hàng"];

function bars(n: number): string {
  return `<span class="bars">${[1, 2, 3, 4, 5].map((i) => `<b class="${i <= n ? "on" : ""}"></b>`).join("")}</span>`;
}

/** Thẻ giới thiệu một dòng tàu: thanh chỉ số, nội tại, kỹ năng riêng, số ô vũ khí. */
export function shipCardHtml(id: string, level = 1, skin = "base", branch = ""): string {
  const S = shipAt(id, level, branch);
  const r = ratings()[id]!;
  const sk = SKILL_INFO[S.skill ?? "focusVolley"];
  const slots = shipAt(id, level).hardpoints.length;
  return `<div class="shipPic">${shipArtHtml(id, level, skin, branch)}</div><h3>${ic(`s_${id}`)}<span>${esc(S.name)}<br><span class="note">${esc(S.role ?? "")}</span></span></h3>
    <div class="statbars">${STAT_NAMES.map((n, k) => `<span>${n}</span>${bars(r[k]!)}`).join("")}</div>
    <p class="stats">Máu ${S.maxHp} · Giáp ${S.armor} · Chở ${S.cargoCapacity} món · ${slots} ô vũ khí</p>
    <p><b class="gold">Nội tại:</b> ${esc(S.passiveDesc ?? "")}</p>
    <p class="skillL">${ic(sk.icon)}<span><b class="gold">${esc(sk.name)}:</b> ${esc(sk.desc)}</span></p>`;
}

/** Màn chọn tàu đầu (lần đầu vào game). onHover để đổi tàu đậu ở bến phía sau; onPick khi chốt. */
export function showStarter(onHover: (id: string) => void, onPick: (id: string) => void): void {
  const row = $("starterRow");
  row.innerHTML = PLAYER_SHIPS.map((id) => `<div class="item pick" data-id="${id}" tabindex="0">${shipCardHtml(id)}<button class="pri" data-id="${id}">Chọn tàu này</button></div>`).join("");
  row.querySelectorAll<HTMLElement>(".item.pick").forEach((el) => {
    const id = el.dataset.id!;
    el.onpointerenter = el.onfocus = () => {
      row.querySelectorAll(".item.pick").forEach((x) => x.classList.toggle("cur", x === el));
      onHover(id);
    };
    el.querySelector("button")!.onclick = (e) => {
      e.stopPropagation();
      onPick(id);
    };
  });
  $("starterO").hidden = false;
  mountShips(row);
}

// ---------------- Hang ổ ----------------

/** Thẻ con của Xưởng tàu. */
export type HubTab = "ships" | "gear" | "forge" | "build";
/** Trang mở từ đảo: Xưởng tàu (4 thẻ), Quán rượu, Thử thách, Chợ. Hải đồ là màn riêng. */
export type HubNav = "yard" | "crew" | "trial" | "market" | "daily" | "ach";

const SHEET_TITLE: Record<HubNav, string> = { yard: "Xưởng tàu", crew: "Quán rượu", trial: "Thử thách", market: "Chợ trạm", daily: "Hằng ngày", ach: "Thành tựu" };
const TAB_TITLE: Record<HubTab, string> = { ships: "Xưởng tàu", gear: "Kho báu", forge: "Lò rèn", build: "Công trình" };

/** Nhãn nút "Đi" của nhiệm vụ theo nơi làm. */
const QUEST_GO: Record<QuestDef["where"], string> = { sea: "Xuất kích", map: "Hành trình", shipyard: "Xưởng tàu", gear: "Trang bị", forge: "Vũ khí", tavern: "Quán rượu", market: "Chợ trạm", dungeon: "Phó bản", tower: "Tháp", bosshunt: "Săn boss", arena: "Đấu trường" };

/** Trang khóa: tính năng mở ở cấp nào, có gì. */
function lockHtml(p: Profile, title: string, ids: FeatureId[]): string {
  const rows = ids
    .map((id) => {
      const f = FEATURES.find((x) => x.id === id)!;
      const ok = p.captain.level >= f.level;
      return `<li class="${ok ? "ok" : ""}">${ic(ok ? "check" : "lock")}<span>Cấp ${f.level}: ${esc(f.name)}${f.ready ? "" : ` <span class="note">(bản sau)</span>`}</span></li>`;
    })
    .join("");
  return `<div class="lockP">${ic("lock")}<h3>${esc(title)}</h3><ul>${rows}</ul><p class="note">Thuyền trưởng đang cấp ${p.captain.level}. Thắng màn ở Hành trình để lên cấp.</p></div>`;
}

/** Chấm đỏ: chỗ nào trên đảo đang có việc làm được ngay. */
export function hubDots(p: Profile): Record<string, boolean> {
  const ships = PLAYER_SHIPS.some((id) => (p.ships[id] ? !levelBlock(p, id) : !shipBlock(p, id)));
  const worn = new Set(Object.values(p.gear.equipped));
  const gear =
    GEAR_SLOTS.some((S) => {
      if (!slotOpen(p, S.id)) return false;
      const cur = p.gear.items.find((x) => x.uid === p.gear.equipped[S.id]);
      return p.gear.items.some((x) => x.slot === S.id && !worn.has(x.uid) && (!cur || x.rarity > cur.rarity));
    }) ||
    (p.captain.level >= MERGE_LEVEL && mergeGroups(p.gear).length > 0);
  const forge = featureOpen(p, "forge") && Object.values(WEAPONS).some((w) => w.blueprint && !blueprintBlock(p, w.id));
  const build = BUILDINGS.some((b) => !buildingBlock(p, b.id));
  const crew = featureOpen(p, "tavern") && OFFICERS.some((o) => !p.officers.includes(o.id) && canAfford(p, o.cost));
  const C = CHAPTERS[0]!;
  const voyage = C.chests.some((t, i) => !p.campaign.chests.includes(`${C.id}:${i}`) && chapterStars(p, C.id) >= t.stars);
  return { ships, gear, forge, build, yard: ships || gear || forge || build, crew, voyage };
}

/** Lực chiến hiện tại của tàu đang dùng (tàu, cấp, trang bị, sĩ quan, vũ khí). */
export function powerOf(p: Profile): number {
  return combatPower(loadoutFromProfile(p));
}

const pct = (v: number, stat: string): string => (stat === "armor" ? `+${Math.round(v)}` : stat === "regen" ? `+${(v * 100).toFixed(2).replace(".", ",")}%` : `+${(v * 100).toFixed(1).replace(".", ",").replace(",0", "")}%`);

export function itemName(it: GearItem): string {
  const B = GEAR_SETS.find((x) => x.id === it.set);
  return `${slotDef(it.slot).name} ${B ? `${B.name} · ` : ""}${RARITIES[it.rarity]!.name}`;
}

/** Các dòng chỉ số của một món (ở cấp cường hóa ô đang có). */
export function itemLines(it: GearItem, slotLv: number): string {
  const S = slotDef(it.slot);
  const lines = [`<b>${pct(mainValue(it, slotLv), S.main)} ${STAT_NAME[S.main]}</b>`, ...it.subs.map((st) => `${pct(subValue(it, st), st)} ${STAT_NAME[st]}`)];
  const P = GEAR_PASSIVES.find((x) => x.id === it.passive);
  if (P) lines.push(`<span class="gold">${esc(P.name)}: ${esc(P.desc)}</span>`);
  const B = GEAR_SETS.find((x) => x.id === it.set);
  if (B) lines.push(`<span style="color:${B.color}">Bộ ${esc(B.name)}: ${B.bonus.map((b) => `${b.n} món ${esc(b.desc)}`).join(" · ")}</span>`);
  return lines.join("<br>");
}

function itemTile(it: GearItem, sel: boolean, worn: boolean): string {
  const set = GEAR_SETS.find((x) => x.id === it.set);
  return `<button class="gtile${sel ? " sel" : ""}${set ? " set" : ""}" data-act="pickGear" data-id="${it.uid}" style="--rc:${RARITIES[it.rarity]!.color}${set ? `;--sc:${set.color}` : ""}" title="${esc(itemName(it))}" aria-label="${esc(itemName(it))}${worn ? ", đang lắp" : ""}">${artImg(gearArt(it.slot, it.rarity))}${worn ? `<span class="worn">${ic("check")}</span>` : ""}</button>`;
}

/** Phần cộng thêm khi lên một cấp tàu (tăng trưởng dòng tàu + hướng tiến hóa). */
function growthText(id: string, to: number, branch: string): string {
  const A = shipMods(id, to - 1, branch), B = shipMods(id, to, branch);
  const out = (Object.keys(B.mods) as (keyof typeof B.mods)[])
    .map((k) => [k, B.mods[k] - A.mods[k]] as const)
    .filter(([, v]) => v > 0.0005)
    .map(([k, v]) => (k === "cargo" ? `+${v} ô hàng` : `+${(v * 100).toFixed(v < 0.01 ? 1 : 0)}% ${STAT_NAME[k]}`));
  if (B.armorPct > A.armorPct) out.push(`+${Math.round((B.armorPct - A.armorPct) * 100)}% giáp`);
  return out.join(", ");
}

/** Bộ đồ nghề HTML dùng chung cho các trang ở trialScreens.ts. */
export const KIT: UiKit = { esc, ic, cost: (c, have) => costHtml(c, have) };

/** Gắn hành động cho các nút data-act trong một khối HTML (select thì theo onchange). */
function bindActs(box: HTMLElement, f: (act: string, id: string, value: string) => void): void {
  box.querySelectorAll<HTMLElement>("[data-act]").forEach((el) => {
    const go = (): void => f(el.dataset.act!, el.dataset.id ?? "", (el as HTMLSelectElement).value);
    if (el.tagName === "SELECT") el.onchange = go;
    else el.onclick = go;
  });
}

export class HubScreen {
  nav: HubNav = "yard";
  tab: HubTab = "ships";
  /** Trang đang mở đè lên đảo (null: chỉ thấy đảo). */
  sheet: HubNav | null = null;
  /** Tab đang mở ở trang Thử thách. */
  trialTab: TrialTab = "endless";
  /** Món đang xem trong túi đồ. */
  private sel = "";
  /** Ổ vũ khí đang chọn trên sơ đồ ở Xưởng. */
  private slotSel = "";
  constructor(
    private getProfile: () => Profile,
    /** Chạy một lệnh hồ sơ (main lưu, dựng lại đảo); trả về kết quả để báo người chơi. */
    private run: (cmd: Command, okMsg: string) => CommandResult,
    /** Báo một dòng ở góc Hang ổ. */
    private say: (msg: string) => void = () => {},
    /** Rời đảo: mở hải đồ (world), bản đồ chương đang đi (map) hoặc ra khơi ngay màn kế tiếp (sail). */
    private go: (where: "world" | "map" | "sail" | "endless" | "trial" | "extraRun" | "marketAd", id?: string) => void = () => {},
  ) {
    $("hubTabs").querySelectorAll<HTMLButtonElement>("button[data-tab]").forEach((b) => {
      b.onclick = () => {
        this.tab = b.dataset.tab as HubTab;
        this.render();
      };
    });
    // công trình trên đảo: tranh đặt đúng bãi đất của ảnh đảo, chạm để mở chức năng
    mountScene($("homeScene"));
    const box = $("homeBlds");
    box.innerHTML = HOME_BUILDINGS.map(
      (B) =>
        `<button class="bld" data-b="${B.id}" style="left:${B.x}%;top:${B.y}%;width:${widthPct(B.art, "home").toFixed(2)}%" aria-label="${esc(B.name)}: ${esc(B.sub)}">${artImg(B.art)}</button>`,
    ).join("") +
      // bảng tên nằm ở lớp riêng phía trên để công trình hàng trước không che
      HOME_BUILDINGS.map((B) => `<span class="plate" data-p="${B.id}" style="left:${B.x}%;top:${B.y}%"><b>${esc(B.name)}</b><small>${esc(B.sub)}<i class="ic lk">${icon("lock")}</i></small></span>`).join("");
    box.querySelectorAll<HTMLButtonElement>(".bld").forEach((b) => (b.onclick = () => this.tapBuilding(b.dataset.b!)));
    document.querySelectorAll<HTMLButtonElement>(".homeSide button[data-nav]").forEach((b) => (b.onclick = () => this.open(b.dataset.nav as HubNav)));
    $("mapB").onclick = () => this.go("world");
    $("hubHomeB").onclick = () => this.close();
  }

  private tapBuilding(id: string): void {
    const B = HOME_BUILDINGS.find((x) => x.id === id);
    if (!B) return;
    const g = B.go;
    if (g.to === "map") return this.go("world");
    if (g.to === "yard") return this.open("yard", g.tab);
    this.open(g.to);
  }

  /** Mở một trang đè lên đảo (Xưởng tàu ở thẻ cho trước, Quán rượu, Thử thách, Chợ). */
  open(nav: HubNav, tab?: HubTab): void {
    this.nav = nav;
    if (tab) this.tab = tab;
    this.sheet = nav;
    this.render();
  }

  /** Đóng trang, về đảo. */
  close(): void {
    this.sheet = null;
    this.render();
  }

  render(): void {
    const p = this.getProfile();
    $("hubRes").innerHTML = resHtml(p.res);
    $("sheetRes").innerHTML = resHtml(p.res);
    const need = captainNeed(p.captain.level);
    const nf = FEATURES.find((f) => f.level > p.captain.level);
    const next = nf ? `Cấp ${nf.level}: ${nf.name.split(":")[0]}` : "";
    $("hubCap").innerHTML = `<span class="lvl" title="Cấp thuyền trưởng"><small>Cấp</small><b>${p.captain.level}</b></span><span class="capInfo">${p.meta.ach.title ? `<small class="title">${esc(p.meta.ach.title)}</small>` : ""}<span class="power" title="Lực chiến">${ic("volley")}${powerOf(p)}</span><span class="meter xp" title="${Math.floor(p.captain.xp)}/${need} kinh nghiệm${next ? ` · ${esc(next)}` : ""}"><b style="width:${Math.min(100, (p.captain.xp / need) * 100)}%"></b></span></span>`;
    const D = hubDots(p);
    // công trình: chấm đỏ chỗ có việc làm được, khóa theo cấp thuyền trưởng
    const bDot: Record<string, boolean> = { lighthouse: !!D.voyage, forge: !!D.forge, vault: !!D.gear, shipyard: !!(D.ships || D.build), market: featureOpen(p, "market") && !!p.meta.market.stock.find((o) => o.id === "gift" && !o.sold), tavern: !!D.crew };
    $("homeBlds").querySelectorAll<HTMLButtonElement>(".bld").forEach((b) => {
      const B = HOME_BUILDINGS.find((x) => x.id === b.dataset.b)!;
      const locked = !!B.feature && (!featureOpen(p, B.feature) || !FEATURES.find((f) => f.id === B.feature)!.ready);
      b.classList.toggle("dot", !!bDot[B.id] && !locked);
      b.classList.toggle("lock", locked);
      const plate = $("homeBlds").querySelector(`.plate[data-p="${B.id}"]`)!;
      plate.classList.toggle("dot", !!bDot[B.id] && !locked);
      plate.classList.toggle("lock", locked);
      const lv = B.building ? p.buildings[B.building] ?? 0 : 0;
      b.title = `${B.name}${lv ? ` cấp ${lv}` : ""}: ${B.sub}${locked ? " (chưa mở)" : ""}`;
    });
    document.querySelectorAll<HTMLButtonElement>(".homeSide button[data-nav]").forEach((b) => {
      const nav = b.dataset.nav;
      b.classList.toggle("lock", nav === "trial" && !trialOpen(p, "endless"));
      b.classList.toggle("dot", (nav === "daily" && (loginReady(p.meta) || dailyReady(p.meta))) || (nav === "ach" && achReady(p.meta)) || (nav === "trial" && Object.values(trialDots(p)).some(Boolean)));
    });
    // nút Ra khơi: màn kế tiếp, lực chiến so với đề xuất
    const sd = stageById(currentStage(p));
    const pw = powerOf(p);
    $("sailNext").innerHTML = sd ? `${esc(sd.id)} ${esc(sd.name)} · <span class="${pw < sd.power ? "no" : ""}">${ic("volley")}${sd.power}</span>` : "";
    $("mapB").classList.toggle("dot", !!D.voyage);
    const qb = $("hubQuest");
    qb.innerHTML = this.questHtml(p);
    qb.hidden = !qb.innerHTML;
    // trang đè lên đảo
    $("hubO").hidden = !this.sheet;
    if (this.sheet) {
      $("hubH").textContent = this.nav === "yard" ? TAB_TITLE[this.tab] : SHEET_TITLE[this.nav];
      const tabs = $("hubTabs");
      tabs.hidden = this.nav !== "yard";
      tabs.querySelectorAll<HTMLButtonElement>("button[data-tab]").forEach((b) => {
        const t = b.dataset.tab!;
        b.classList.toggle("on", t === this.tab);
        b.classList.toggle("dot", !!D[t]);
        b.classList.toggle("lock", t === "forge" && !featureOpen(p, "forge"));
        b.setAttribute("aria-selected", String(t === this.tab));
      });
      const body = $("hubBody");
      if (this.nav === "crew") body.innerHTML = featureOpen(p, "tavern") ? this.tavern(p) : lockHtml(p, "Quán rượu", ["tavern"]);
      else if (this.nav === "trial") {
        body.innerHTML = trialHtml(p, this.trialTab, KIT, this.trialTab === "endless" ? this.endless(p) : "");
        if (this.trialTab === "endless" && trialOpen(p, "endless")) void fillLeaderboard(p.meta.name || `Thuyền trưởng ${p.id.slice(-4)}`);
      }
      else if (this.nav === "market") body.innerHTML = featureOpen(p, "market") ? marketHtml(p, KIT) : lockHtml(p, "Chợ trạm", ["market"]);
      else if (this.nav === "daily") body.innerHTML = this.daily(p);
      else if (this.nav === "ach") body.innerHTML = this.achievements(p);
      else if (this.tab === "forge" && !featureOpen(p, "forge")) body.innerHTML = lockHtml(p, "Lò rèn", ["forge"]);
      else body.innerHTML = this.tab === "ships" ? this.ships(p) : this.tab === "gear" ? this.gear(p) : this.tab === "forge" ? this.forge(p) : this.build(p);
      bindActs(body, (a, id, v) => this.act(a, id, v));
      mountShips(body);
    }
    bindActs(qb, (a, id, v) => this.act(a, id, v));
  }

  /** Bảng Nhật ký thuyền trưởng: nhiệm vụ đang làm, tiến độ, nút nhận thưởng hoặc nút dẫn tới nơi làm. */
  private questHtml(p: Profile): string {
    if (p.quest.skip) return `<span class="note">Nhật ký thuyền trưởng đang tắt.</span><button class="link" data-act="questOn">Bật lại hướng dẫn</button>`;
    const q = currentQuest(p);
    if (!q) return "";
    const prog = Math.min(q.n, questProgress(p, q));
    const done = prog >= q.n;
    const R = q.gear !== undefined ? RARITIES[q.gear] : undefined;
    const reward = `${costHtml(q.reward)}${R ? ` <span class="cost"><span style="color:${R.color}">${ic("chest")}${esc(R.name)}</span></span>` : ""}`;
    const meter = q.n > 1 ? `<div class="meter"><b style="width:${(prog / q.n) * 100}%"></b></div><span class="qn">${prog}/${q.n}</span>` : "";
    const btn = done ? `<button class="pri glow" data-act="claimQuest">Nhận thưởng</button>` : `<button data-act="questGo">${QUEST_GO[q.where]}</button>`;
    return `<div class="qBox${done ? " done" : ""}">${ic("log")}<div class="qt"><small>Nhật ký thuyền trưởng ${p.quest.step + 1}/${QUESTS.length}${done ? " · xong!" : ""}</small><b>${esc(q.text)}</b><div class="qp">${meter}<span class="qr">${reward}</span></div></div>${btn}<button class="link" data-act="questOff">Bỏ qua hướng dẫn</button></div>`;
  }

  private act(act: string, id: string, value: string): void {
    const p = this.getProfile();
    if (act === "buyShip") this.run({ t: "buildShip", ship: id }, `Đã đóng ${SHIPS[id]!.name}!`);
    else if (act === "select") this.run({ t: "selectShip", ship: id }, `Xuất kích bằng ${SHIPS[id]!.name}`);
    else if (act === "level") this.run({ t: "upgradeShip", ship: id }, `${SHIPS[id]!.name} lên cấp ${shipLevel(p, id) + 1}`);
    else if (act === "evolve") this.run({ t: "evolve", ship: id, branch: value as "a" | "b" }, `Tiến hóa thành ${branchOf(id, value)?.name ?? ""}!`);
    else if (act === "respec") this.run({ t: "respec", ship: id }, "Đã đổi hướng tiến hóa");
    else if (act === "learn") this.run({ t: "learnBlueprint", weapon: id }, `Đã học bản vẽ ${WEAPONS[id]!.name}`);
    else if (act === "claimDaily") this.run({ t: "claimDaily", i: Number(id) }, "Đã nhận thưởng nhiệm vụ ngày");
    else if (act === "claimWeekly") this.run({ t: "claimWeekly", i: Number(id) }, "Đã nhận thưởng nhiệm vụ tuần");
    else if (act === "claimDayChest") this.run({ t: "claimDayChest" }, "Mở rương ngày!");
    else if (act === "claimWeekChest") {
      const r = this.run({ t: "claimWeekChest", i: Number(id) }, "Mở rương tuần!");
      if (r.report?.gear[0]) this.say(`Rương tuần: ${itemName(r.report.gear[0])}`);
    } else if (act === "marketBuy") {
      const r = this.run({ t: "marketBuy", i: Number(id) }, "Đã nhận hàng");
      if (r.report?.gear[0]) this.say(`Nhận ${itemName(r.report.gear[0])}`);
    } else if (act === "marketRefresh") this.run({ t: "marketRefresh", by: "rubies" }, "Hàng mới về");
    else if (act === "marketAd") return this.go("marketAd");
    else if (act === "extraRun") return this.go("extraRun", id);
    else if (act === "claimArena") this.run({ t: "claimArena" }, "Đã nhận thưởng đấu trường");
    else if (act === "trialTab") this.trialTab = id as TrialTab;
    else if (act === "playTrial") return this.go("trial", id);
    else if (act === "claimLogin") this.run({ t: "claimLogin" }, "Đã nhận quà đăng nhập");
    else if (act === "claimAch") this.run({ t: "claimAch", id }, "Đã nhận thưởng thành tựu");
    else if (act === "setTitle") this.run({ t: "setTitle", title: value }, value ? `Danh hiệu: ${value}` : "Bỏ danh hiệu");
    else if (act === "setName") this.run({ t: "setName", name: ($("lbName") as HTMLInputElement).value }, "Đã lưu tên");
    else if (act === "playEndless") this.go("endless");
    else if (act === "buySkin") this.run({ t: "buySkin", id }, "Đã mua trang phục");
    else if (act === "setSkin") this.run({ t: "setSkin", id }, "Đã đổi trang phục");
    else if (act === "drones") this.run({ t: "upgradeDrones" }, p.drones ? `Drone lên cấp ${p.drones + 1}` : "Đã có drone hộ tống!");
    else if (act === "slot") {
      this.slotSel = id;
      this.render();
    } else if (act === "equip") this.run({ t: "equipWeapon", ship: p.ship, hardpoint: id, weapon: value }, `Đã lắp ${WEAPONS[value]?.name ?? ""}`);
    else if (act === "hire") this.run({ t: "hire", officer: id }, `${OFFICERS.find((o) => o.id === id)!.name} gia nhập!`);
    else if (act === "crew") this.run({ t: "toggleCrew", officer: id }, p.crew.includes(id) ? "Ở lại quán" : "Lên tàu");
    else if (act === "build") this.run({ t: "upgradeBuilding", building: id as BuildingId }, `${BUILDINGS.find((b) => b.id === id)!.name} cấp ${(p.buildings[id as BuildingId] ?? 0) + 1}`);
    else if (act === "pickGear") this.sel = this.sel === id ? "" : id;
    else if (act === "equipGear") this.run({ t: "equipGear", uid: id }, "Đã lắp");
    else if (act === "unequipGear") this.run({ t: "unequipGear", slot: id as GearSlot }, "Đã tháo");
    else if (act === "enhance") this.run({ t: "enhanceSlot", slot: id as GearSlot }, `${slotDef(id as GearSlot).name} cấp ${(p.gear.slotLv[id as GearSlot] ?? 0) + 1}`);
    else if (act === "salvage") {
      if (this.run({ t: "salvageGear", uids: [id] }, "Đã phân rã").ok) this.sel = "";
    } else if (act === "mergeAll") {
      let n = 0;
      for (let guard = 0; guard < 40; guard++) {
        const g = mergeGroups(this.getProfile().gear)[0];
        if (!g || !this.run({ t: "mergeGear", uids: g }, "").ok) break;
        n++;
      }
      this.say(n ? `Ghép được ${n} món mới` : "Chưa đủ 3 món cùng loại để ghép");
    } else if (act === "claimQuest") {
      const q = currentQuest(p);
      if (this.run({ t: "claimQuest" }, "Nhận thưởng nhiệm vụ!").ok && q?.gear !== undefined) this.say(`Nhận thưởng! Có trang bị mới trong túi đồ`);
    } else if (act === "questOff") this.run({ t: "skipTutorial", skip: true }, "Đã tắt hướng dẫn");
    else if (act === "questOn") this.run({ t: "skipTutorial", skip: false }, "Đã bật hướng dẫn");
    else if (act === "questGo") {
      const q = currentQuest(p);
      if (q?.where === "sea") return this.go("sail");
      if (q?.where === "map") return this.go("map");
      if (q?.where === "tavern") return this.open("crew");
      if (q?.where === "market") return this.open("market");
      if (q?.where === "dungeon" || q?.where === "tower" || q?.where === "bosshunt" || q?.where === "arena") {
        this.trialTab = q.where;
        return this.open("trial");
      }
      return this.open("yard", q?.where === "gear" ? "gear" : q?.where === "forge" ? "forge" : "ships");
    }
    this.render();
  }

  private ships(p: Profile): string {
    const nb = nextBuild(p);
    const items = PLAYER_SHIPS.map((id) => {
      const lv = shipLevel(p, id), br = p.ships[id]?.branch ?? "";
      const own = lv > 0;
      const cur = p.ship === id;
      let act = "";
      if (!own) {
        const why = shipBlock(p, id);
        act = nb ? `<div class="row2">${costHtml(nb.cost, p.res)}<button data-act="buyShip" data-id="${id}" ${why ? "disabled" : ""}>Đóng tàu</button></div>${why && why !== "Chưa đủ tài nguyên" ? `<span class="why">${esc(why)}</span>` : ""}` : "";
      } else {
        act = cur ? `<div class="row2"><span class="badge">Đang dùng</span></div>` : `<div class="row2"><button data-act="select" data-id="${id}">Dùng tàu này</button></div>`;
        if (lv === EVOLVE.level - 1) act += this.evolveHtml(p, id);
        else if (lv < SHIP_MAX_LEVEL) {
          const L = SHIP_LEVELS[lv - 1]!;
          const why = levelBlock(p, id);
          const newSlots = shipAt(id, lv + 1).hardpoints.length - shipAt(id, lv).hardpoints.length;
          act += `<p>Cấp ${lv + 1}: ${esc(growthText(id, lv + 1, br))}${newSlots ? `, <b class="gold">+${newSlots} ô vũ khí</b>` : ""}</p><div class="row2">${costHtml(L.cost, p.res)}<button data-act="level" data-id="${id}" ${why ? "disabled" : ""}>Lên cấp ${lv + 1}</button></div>${why && why !== "Chưa đủ tài nguyên" ? `<span class="why">${esc(why)}</span>` : ""}`;
        } else act += `<p class="note">Đã cấp cao nhất.</p>`;
        if (br) {
          const other = branchOf(id, br === "a" ? "b" : "a")!;
          act += `<div class="row2 respec"><small class="note">Đổi sang ${esc(other.name)}:</small>${costHtml(EVOLVE.respec, p.res)}<button data-act="respec" data-id="${id}" ${canAfford(p, EVOLVE.respec) ? "" : "disabled"}>Đổi hướng</button></div>`;
        }
      }
      void shipMods;
      return `<div class="item${cur ? " cur" : ""}${!own ? " dim" : ""}">${shipCardHtml(id, Math.max(1, lv), own ? p.meta.skins.on : "base", br).replace("</h3>", own ? ` <span class="badge">Cấp ${lv}</span></h3>` : "</h3>")}${act}</div>`;
    });
    return `${p.ships[p.ship] ? this.slots(p) : ""}${this.dronesHtml(p)}${this.skinsHtml(p)}<div class="items">${items.join("")}</div><p class="note">Xưởng phi thuyền cấp ${p.buildings.shipyard}. Vũ khí tháo ra lắp sang tàu khác được, miễn phí.</p>`;
  }

  /** Cấp 5: hai hướng tiến hóa cạnh nhau (dáng tàu, lối chơi, kỹ năng mới), giá chung. */
  private evolveHtml(p: Profile, id: string): string {
    const L = SHIP_LEVELS[EVOLVE.level - 2]!, why = levelBlock(p, id);
    const cards = (["a", "b"] as const)
      .map((b) => {
        const B = branchOf(id, b)!, sk = SKILL_INFO[B.skill];
        return `<div class="evo">${artImg(shipArtName(id, EVOLVE.level, p.meta.skins.on, b), "evoPic")}<b>${esc(B.name)}</b><small class="gold">${esc(B.role)}</small><small>${esc(B.desc)}</small><small class="evoSk">${ic(sk.icon)}<span><b class="gold">${esc(sk.name)}:</b> ${esc(sk.desc)}</span></small><button data-act="evolve" data-id="${id}" value="${b}" ${why ? "disabled" : ""}>Tiến hóa</button></div>`;
      })
      .join("");
    return `<p><b class="gold">Tiến hóa cấp 5:</b> chọn một hướng, sau này đổi được</p><div class="row2">${costHtml(L.cost, p.res)}</div><div class="evos">${cards}</div>${why && why !== "Chưa đủ tài nguyên" ? `<span class="why">${esc(why)}</span>` : ""}`;
  }

  /** Hằng ngày: quà đăng nhập 7 ngày (chuỗi ngày liền) và 3 nhiệm vụ của hôm nay. */
  private daily(p: Profile): string {
    const D = p.meta.daily, day = Math.max(1, D.streak);
    const row = LOGIN_REWARDS.map((c, i) => {
      const n = i + 1, now = n === day, past = n < day || (now && !loginReady(p.meta));
      return `<div class="lday${now ? " now" : ""}${past ? " got" : ""}"><small>Ngày ${n}</small>${costHtml(c)}${past ? ic("check") : ""}</div>`;
    }).join("");
    const qs = D.quests.map((q, i) => {
      const Q = DAILY_POOL.find((d) => d.id === q.id)!, done = q.prog >= Q.n;
      const btn = q.claimed ? `<span class="badge">Đã nhận</span>` : `<button ${done ? 'class="pri glow"' : "disabled"} data-act="claimDaily" data-id="${i}">Nhận</button>`;
      return `<div class="item${done && !q.claimed ? " cur" : ""}"><h3>${esc(Q.text.replace("{n}", String(Q.n)))}</h3><div class="meter"><b style="width:${(q.prog / Q.n) * 100}%"></b></div><p class="stats">${q.prog}/${Q.n} · thưởng ${costHtml(Q.reward)}</p><div class="row2">${btn}</div></div>`;
    }).join("");
    return `<div class="sect">Quà đăng nhập · chuỗi ${D.streak} ngày liền</div><div class="logins">${row}</div>
      <div class="row2">${loginReady(p.meta) ? `<button class="pri glow" data-act="claimLogin">Nhận quà ngày ${day}</button>` : `<span class="note">Hôm nay đã nhận. Mai quay lại để giữ chuỗi.</span>`}</div>
      <div class="sect">Nhiệm vụ hôm nay</div><div class="items">${qs || `<p class="note">Mở lại trạm để nhận nhiệm vụ hôm nay.</p>`}</div>${weeklyHtml(p, KIT)}`;
  }

  /** Thành tựu: tiến độ, nút nhận thưởng, danh hiệu đang mang. */
  private achievements(p: Profile): string {
    const M = p.meta, titles = titlesOf(M);
    const items = ACHIEVEMENTS.map((A) => {
      const done = M.ach.done.includes(A.id), got = M.ach.claimed.includes(A.id), v = Math.min(A.n, M.stats[A.stat]);
      const btn = got ? `<span class="badge">Đã nhận</span>` : done ? `<button class="pri glow" data-act="claimAch" data-id="${A.id}">Nhận</button>` : `<span class="qn">${v}/${A.n}</span>`;
      return `<div class="item${done && !got ? " cur" : ""}${!done ? " dim" : ""}"><h3>${ic(done ? "star" : "starOff")}${esc(A.name)}</h3><p>${esc(A.desc)}${A.title ? ` · danh hiệu <b class="gold">${esc(A.title)}</b>` : ""}</p><p class="stats">Thưởng ${costHtml(A.reward)}</p><div class="row2">${btn}</div></div>`;
    }).join("");
    const pick = titles.length ? `<select data-act="setTitle" aria-label="Danh hiệu"><option value="">Không mang danh hiệu</option>${titles.map((t) => `<option value="${esc(t)}" ${M.ach.title === t ? "selected" : ""}>${esc(t)}</option>`).join("")}</select>` : `<span class="note">Nhận thưởng thành tựu để mở danh hiệu.</span>`;
    return `<p>Đã đạt <b>${M.ach.done.length}/${ACHIEVEMENTS.length}</b> thành tựu. Danh hiệu: ${pick}</p><div class="items">${items}</div>`;
  }

  /** Vô tận: kỷ lục, nút chơi, bảng xếp hạng tuần. */
  private endless(p: Profile): string {
    const E = p.meta.endless;
    return `<div class="item cur"><h3>${ic("swords")}Vô tận</h3><p>${esc(KIND_INFO.endless.desc)}</p><p class="stats">Kỷ lục ${E.best} điểm · xa nhất đợt ${E.wave} · đã chơi ${E.runs} lần</p>
      <div class="row2"><button class="pri glow" data-act="playEndless">Xuất kích vô tận</button></div></div>
      <div class="sect">Bảng xếp hạng tuần</div><div id="lbBox" class="lb"><p class="note">Đang tải…</p></div>
      <div class="row2"><input id="lbName" maxlength="16" placeholder="Tên trên bảng xếp hạng" value="${esc(p.meta.name)}" aria-label="Tên trên bảng xếp hạng"><button data-act="setName">Lưu tên</button></div>`;
  }

  /** Trang phục phi thuyền: mua bằng tài nguyên hoặc mở bằng thành tựu, áp cho tàu đang dùng. */
  private skinsHtml(p: Profile): string {
    const M = p.meta, hex = (n: number): string => `#${n.toString(16).padStart(6, "0")}`;
    const cards = SKINS.map((S) => {
      const own = skinOwned(M, S.id), on = M.skins.on === S.id;
      const ship = p.ship || "sloop", art = shipArtName(ship, S.id === "base" ? Math.max(1, shipLevel(p, ship)) : 4, S.id, p.ships[ship]?.branch);
      const lock = S.ach ? (ACHIEVEMENTS.find((a) => a.id === S.ach)?.name ?? "") : "";
      const btn = on
        ? `<span class="badge">Đang dùng</span>`
        : own
          ? `<button data-act="setSkin" data-id="${S.id}">Dùng</button>`
          : S.price
            ? `${costHtml(S.price, p.res)}<button data-act="buySkin" data-id="${S.id}" ${canAfford(p, S.price) ? "" : "disabled"}>Mua</button>`
            : `<span class="note">Thành tựu: ${esc(lock)}</span>`;
      return `<div class="skin item${on ? " on" : ""}">${artImg(art, "skinPic")}<i style="background:${hex(S.glow)}"></i><b>${esc(S.name)}</b>${btn}</div>`;
    }).join("");
    return `<div class="sect">Trang phục phi thuyền</div><div class="skins">${cards}</div>`;
  }

  /** Drone hộ tống: cấp hiện tại và nút nâng cấp (mở theo cấp thuyền trưởng). */
  private dronesHtml(p: Profile): string {
    if (!featureOpen(p, "drones")) return "";
    const cur = DRONES.levels[p.drones - 1], next = DRONES.levels[p.drones];
    const now = cur ? `${cur.count} drone · ${cur.damage} sát thương mỗi phát` : "Chưa có drone";
    const btn = next
      ? `<div class="row2">${costHtml(next.cost, p.res)}<button data-act="drones" ${canAfford(p, next.cost) ? "" : "disabled"}>${p.drones ? `Nâng lên cấp ${p.drones + 1}` : "Mua drone"}</button></div>`
      : `<span class="badge">Cấp cao nhất</span>`;
    return `<div class="item drones"><h3>${ic("drone")}Drone hộ tống <span class="badge">Cấp ${p.drones}/${DRONES.levels.length}</span></h3><p>${now}. Drone bay theo tàu, bắn phụ và tự gắp hàng trôi về khoang.</p>${btn}</div>`;
  }

  /** Sơ đồ ổ vũ khí của tàu đang dùng (nhìn từ trên, mũi lên trên): bấm một ổ rồi chọn vũ khí khởi đầu hợp với ổ đó. */
  private slots(p: Profile): string {
    const S = shipAt(p.ship, Math.max(1, shipLevel(p, p.ship)), p.ships[p.ship]?.branch);
    const eq = equipOf(p, p.ship), known = knownWeapons(p);
    const sel = S.hardpoints.find((h) => h.id === this.slotSel) ?? S.hardpoints[0]!;
    const X = (x: number): number => ((x + 1.8) / 3.6) * 100, Y = (z: number): number => ((2.8 - z) / 5.6) * 100;
    const col = `#${shipTopColor(S.model).toString(16).padStart(6, "0")}`;
    const paths = shipOutline(S.model)
      .map((poly) => `<path d="M${poly.map(([x, z]) => `${(-x).toFixed(2)},${(-z).toFixed(2)}`).join("L")}Z" fill="${col}" stroke="#0b0e22" stroke-width="0.06"/>`)
      .join("");
    const pins = S.hardpoints
      .map((h) => {
        const w = eq[h.id];
        return `<button class="slotPin${h.id === sel.id ? " on" : ""}${w ? "" : " empty"}" data-act="slot" data-id="${h.id}" style="left:${X(h.offset[0]).toFixed(1)}%;top:${Y(h.offset[1]).toFixed(1)}%" aria-label="${esc(hpName(h))}${w ? `: ${esc(WEAPONS[w]!.name)}` : ""}">${w ? ic(`w_${w}`) : ""}<i>${slotSize(h)}</i></button>`;
      })
      .join("");
    const opts = known.filter((w) => WEAPONS[w]!.allowed.includes(sel.position));
    const pick = opts
      .map((w) => {
        const W = WEAPONS[w]!, cur = eq[sel.id] === w;
        return `<button class="wPick${cur ? " cur" : ""}" data-act="equip" data-id="${sel.id}" value="${w}" ${cur ? "disabled" : ""}>${ic(`w_${w}`)}<b>${esc(W.name)}</b><small>${weaponStats(w)}</small><small>Lắp được: ${W.allowed.map((a) => POS_NAME[a]).join(", ")}</small></button>`;
      })
      .join("");
    return `<div class="sect">Lắp vũ khí theo ổ: ${esc(S.name)} cấp ${Math.max(1, shipLevel(p, p.ship))}</div>
      <div class="slotEd"><div class="slotMap"><svg viewBox="-1.8 -2.8 3.6 5.6" aria-hidden="true">${paths}</svg>${pins}</div>
      <div class="slotPick"><p><b>${esc(hpName(sel))}</b> · ổ ${slotSize(sel) === "L" ? "lớn" : "nhỏ"} (${slotSize(sel)}) · bắn ${sel.arcDeg >= 360 ? "mọi hướng" : `góc ${sel.arcDeg}°`}</p>${pick || `<p class="note">Chưa biết vũ khí nào hợp với ổ này. Học thêm bản vẽ ở Lò rèn.</p>`}
      <p class="note">Vũ khí khởi đầu cho mỗi ổ khi xuất kích; trong màn, thẻ lên cấp vẫn lắp thêm hoặc nâng cấp.</p></div></div>`;
  }

  private gear(p: Profile): string {
    const G = p.gear;
    const slots = GEAR_SLOTS.map((S) => {
      const open = slotOpen(p, S.id);
      const lv = G.slotLv[S.id] ?? 0;
      if (!open) return `<div class="item dim gslot"><h3>${ic(S.icon)}${esc(S.name)}</h3><p class="note">Mở ở cấp thuyền trưởng ${S.unlock}</p></div>`;
      const it = G.items.find((x) => x.uid === G.equipped[S.id]);
      const why = enhanceBlock(p, S.id);
      return `<div class="item gslot${it ? " cur" : ""}"><h3><span class="gpic" style="--rc:${it ? RARITIES[it.rarity]!.color : "#3b4378"}">${artImg(gearArt(S.id, it?.rarity ?? 0), it ? "" : "ghost")}</span>${esc(S.name)} <span class="badge">Cấp ${lv}/${enhanceMax(p)}</span></h3>
        ${it ? `<p style="color:${RARITIES[it.rarity]!.color}">${esc(itemName(it))}</p><p class="stats">${itemLines(it, lv)}</p><div class="row2"><button data-act="unequipGear" data-id="${S.id}">Tháo</button></div>` : `<p class="note">Trống: chọn một món ${esc(S.name.toLowerCase())} trong túi để lắp.</p>`}
        <div class="row2">${costHtml(ENHANCE.cost(lv), p.res)}<button data-act="enhance" data-id="${S.id}" ${why ? "disabled" : ""}>Cường hóa +${Math.round(ENHANCE.perLevel * 100)}%</button></div>${why && why !== "Chưa đủ tài nguyên" ? `<span class="why">${esc(why)}</span>` : ""}</div>`;
    }).join("");
    const worn = new Set(Object.values(G.equipped));
    const bag = [...G.items].sort((a, b) => b.rarity - a.rarity || GEAR_SLOTS.findIndex((s) => s.id === a.slot) - GEAR_SLOTS.findIndex((s) => s.id === b.slot));
    const sel = G.items.find((x) => x.uid === this.sel);
    let detail = "";
    if (sel) {
      const lv = G.slotLv[sel.slot] ?? 0;
      const cur = G.items.find((x) => x.uid === G.equipped[sel.slot]);
      const isWorn = worn.has(sel.uid);
      detail = `<div class="item gdetail" style="border-color:${RARITIES[sel.rarity]!.color}"><h3 style="color:${RARITIES[sel.rarity]!.color}"><span class="gpic" style="--rc:${RARITIES[sel.rarity]!.color}">${artImg(gearArt(sel.slot, sel.rarity))}</span>${esc(itemName(sel))}</h3><p class="stats">${itemLines(sel, lv)}</p>
        ${cur && cur !== sel ? `<p class="note">Đang lắp: ${esc(itemName(cur))}</p>` : ""}
        <div class="row2">${isWorn ? `<span class="badge">Đang lắp</span>` : `<button class="pri" data-act="equipGear" data-id="${sel.uid}" ${slotOpen(p, sel.slot) ? "" : "disabled"}>Lắp</button><button data-act="salvage" data-id="${sel.uid}">Phân rã ${costHtml(SALVAGE[sel.rarity] ?? {})}</button>`}</div></div>`;
    }
    const canMerge = p.captain.level >= MERGE_LEVEL;
    // bộ trang bị đang có món nào thì hiện mốc 2/4/6, mốc đạt sáng màu bộ
    const cnt = setCounts(G, (s) => slotOpen(p, s));
    const sets = GEAR_SETS.filter((S) => cnt[S.id])
      .map((S) => `<p class="setL"><b style="color:${S.color}">Bộ ${esc(S.name)} (${cnt[S.id]}/6)</b> ${S.bonus.map((b) => `<span class="${cnt[S.id]! >= b.n ? "on" : ""}" style="--sc:${S.color}">${b.n}: ${esc(b.desc)}</span>`).join("")}</p>`)
      .join("");
    return `<div class="items gslots">${slots}</div>${sets}
      <div class="sect">Túi đồ (${G.items.length}) <button data-act="mergeAll" ${canMerge ? "" : "disabled"} title="Ghép 3 món cùng ô, cùng phẩm chất thành 1 món cao hơn">Ghép hết</button>${canMerge ? "" : ` <span class="note">Ghép đồ mở ở cấp thuyền trưởng ${MERGE_LEVEL}</span>`}</div>
      ${detail}
      <div class="bag">${bag.map((it) => itemTile(it, it.uid === this.sel, worn.has(it.uid))).join("") || `<p class="note">Chưa có món nào. Thắng màn để nhận trang bị.</p>`}</div>
      <p class="note">Cường hóa nâng cấp của ô, không phải của món: thay món mới vào ô vẫn giữ cấp cường hóa.</p>`;
  }

  private forge(p: Profile): string {
    const known = knownWeapons(p);
    const bps = Object.values(WEAPONS)
      .filter((w) => w.blueprint)
      .map((w) => {
        const learned = p.blueprints.includes(w.id);
        const why = blueprintBlock(p, w.id);
        return `<div class="item${learned ? " cur" : ""}"><h3>${ic(`w_${w.id}`)}${esc(w.name)} <span class="badge">${RARITY[w.rarity]}</span></h3><p>${esc(w.desc)}</p><p class="stats">${weaponStats(w.id)}</p>
          ${learned ? `<span class="badge">Đã học</span>` : `<div class="row2">${costHtml(BLUEPRINT_COST[w.rarity], p.res)}<button data-act="learn" data-id="${w.id}" ${why ? "disabled" : ""}>Học bản vẽ</button></div>${why && why !== "Chưa đủ tài nguyên" ? `<span class="why">${esc(why)}</span>` : ""}`}</div>`;
      });
    const S = shipAt(p.ship, Math.max(1, shipLevel(p, p.ship)));
    const eq = equipOf(p, p.ship);
    const rows = S.hardpoints
      .map((h) => {
        const opts = known.filter((w) => WEAPONS[w]!.allowed.includes(h.position));
        if (eq[h.id] && !opts.includes(eq[h.id]!)) opts.unshift(eq[h.id]!);
        return `<span>${hpName(h)}</span><select data-act="equip" data-id="${h.id}" aria-label="${hpName(h)}">${opts.map((w) => `<option value="${w}" ${eq[h.id] === w ? "selected" : ""}>${esc(WEAPONS[w]!.name)}</option>`).join("")}</select>`;
      })
      .join("");
    const lv = p.buildings.forge ?? 1;
    return `<div class="sect">Bản vẽ vũ khí</div><div class="items">${bps.join("")}</div>
      <div class="sect">Lắp sẵn trên ${esc(S.name)}</div><div class="equip">${rows}</div>
      <p class="note">Lò rèn cấp ${lv}${lv >= 2 ? ": vũ khí lắp sẵn xuất kích ở cấp 2" : ""}. Ghép 3 mảnh bản vẽ (rơi từ tàu địch, Đô đốc Sắt, Quái Xúc Tu, kho báu) để học một bản vẽ.</p>`;
  }

  private tavern(p: Profile): string {
    const slots = crewSlots(p);
    const items = OFFICERS.map((o) => {
      const own = p.officers.includes(o.id);
      const onb = p.crew.includes(o.id);
      const btn = !own
        ? `${costHtml(o.cost, p.res)}<button data-act="hire" data-id="${o.id}" ${canAfford(p, o.cost) ? "" : "disabled"}>Thuê</button>`
        : `<button data-act="crew" data-id="${o.id}" ${!onb && p.crew.length >= slots ? "disabled" : ""}>${onb ? "Cho ở lại quán" : "Đưa lên tàu"}</button>${onb ? `<span class="badge">Trên tàu</span>` : ""}`;
      return `<div class="item${onb ? " cur" : ""}"><h3><span class="portrait">${portrait(o.portrait)}</span><span>${esc(o.name)}<br><span class="note">${esc(o.role)}</span></span></h3><p>${esc(o.desc)}</p><div class="row2">${btn}</div></div>`;
    });
    return `<p>Sĩ quan đi cùng: <b>${p.crew.length}/${slots}</b> (nâng Quán rượu để thêm chỗ).</p><div class="items">${items.join("")}</div>`;
  }

  private build(p: Profile): string {
    const ICON: Record<BuildingId, string> = { forge: "b_forge", shipyard: "b_shipyard", tavern: "b_tavern", harbor: "b_harbor", lighthouse: "b_lighthouse" };
    const items = BUILDINGS.map((B) => {
      const lv = p.buildings[B.id] ?? 0;
      const max = B.levels.length;
      const cur = lv > 0 ? B.levels[lv - 1]!.desc : "Chưa xây";
      const why = buildingBlock(p, B.id);
      const next = lv < max ? `<p>Cấp ${lv + 1}: ${esc(B.levels[lv]!.desc)}</p><div class="row2">${costHtml(B.levels[lv]!.cost, p.res)}<button data-act="build" data-id="${B.id}" ${why ? "disabled" : ""}>${lv ? "Nâng cấp" : "Xây"}</button></div>` : `<span class="badge">Cấp cao nhất</span>`;
      return `<div class="item${lv || !why ? "" : " dim"}"><h3>${ic(ICON[B.id])}${esc(B.name)} <span class="badge">Cấp ${lv}/${max}</span></h3><p class="stats">${esc(cur)}</p>${next}</div>`;
    });
    return `<div class="items">${items.join("")}</div><p class="note">Công trình mới hiện ngay trên trạm Hang ổ.</p>`;
  }
}

// ---------------- báo cáo cuối chuyến ----------------

export function endReport(state: GameState, r: RunReport | null): string {
  if (!r) return `<h3>Vùng lặng</h3><p>Chế độ luyện tập: không mang tài nguyên về.</p>`;
  const got = costHtml({ gold: r.gold, wood: r.wood, iron: r.iron, pearls: r.pearls, shards: r.shards });
  const bps = r.blueprints.length ? `<h3>Bản vẽ mới</h3><p>${r.blueprints.map((w) => esc(WEAPONS[w]?.name ?? w)).join(", ")}</p>` : "";
  const dup = r.duplicateShards ? `<p class="note">Bản vẽ trùng đổi thành ${r.duplicateShards} mảnh.</p>` : "";
  const cap = `<h3>Thuyền trưởng</h3><p>+${r.captainXp} kinh nghiệm${r.captainLevels ? ` · <b>lên cấp ${r.captainLevels > 1 ? `${r.captainLevels} lần` : ""}!</b>` : ""}</p>`;
  void state;
  return `<h3>Mang về Hang ổ</h3><p>${got}</p>${cap}${bps}${dup}`;
}

// ---------------- hải trình: bản đồ chương ----------------

export function fmtTime(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

export function star3Text(s: Star3): string {
  return s.kind === "hp" ? `Còn từ ${s.value}% máu khi thắng` : s.kind === "time" ? `Xong trong ${fmtTime(s.value)}` : `Một lần cập cảng cất từ ${s.value} món`;
}

/** Mục tiêu của màn, viết cho người chơi. */
export function goalText(d: StageDef): string {
  switch (d.kind) {
    case "raid":
      return `Chở ${d.goal} món hàng về cảng`;
    case "fleet":
      return `Sống sót qua ${d.goal} đợt tàu địch`;
    case "chase":
      return "Hạ thuyền vàng";
    case "endless":
      return "Sống sót càng lâu càng tốt, hạ càng nhiều tàu càng tốt";
    case "fort":
      return `Phá ${d.goal} tháp pháo`;
    case "goldrush":
      return "Gây càng nhiều sát thương lên đoàn tàu vàng càng tốt";
    case "duel":
      return "Hạ tàu đối thủ";
    case "boss":
      return `Hạ ${SHIPS[d.waves?.[0]?.[0] ?? ""]?.name ?? "boss"}`;
  }
}

/** Tổng sao và sao tối đa của các chương đã có màn. */
function campaignStars(p: Profile): [number, number] {
  let got = 0, max = 0;
  for (const C of CHAPTERS) {
    got += chapterStars(p, C.id);
    max += STAGES.filter((s) => s.chapter === C.id).length * 3;
  }
  return [got, max];
}

/** Chương đang đi (chương của màn kế tiếp). */
export function currentChapter(p: Profile): number {
  return stageById(currentStage(p))?.chapter ?? 1;
}

// ---------------- hải đồ thế giới ----------------

/**
 * Mây tinh vân tím phủ các vùng chưa mở: nhiễu giá trị 2 tầng, mờ dần ra mép khung vùng, 3 bậc màu (không hoà sắc),
 * vẽ ở nửa độ phân giải tranh rồi phóng kiểu pixel. Vẽ bằng code, không cần ảnh.
 */
function drawFog(cv: HTMLCanvasElement, w: number, h: number, boxes: [number, number, number, number][]): void {
  const W = Math.ceil(w / 2), H = Math.ceil(h / 2);
  cv.width = W;
  cv.height = H;
  const ctx = cv.getContext("2d");
  if (!ctx) return;
  const img = ctx.createImageData(W, H);
  const hash = (x: number, y: number): number => {
    let n = (x * 374761393 + y * 668265263) | 0;
    n = (n ^ (n >>> 13)) * 1274126177;
    return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
  };
  const noise = (x: number, y: number): number => {
    const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi;
    const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
    const a = hash(xi, yi), b = hash(xi + 1, yi), c = hash(xi, yi + 1), d = hash(xi + 1, yi + 1);
    return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
  };
  const tones: [number, number, number, number][] = [[46, 38, 104, 120], [66, 54, 138, 176], [92, 78, 172, 206]];
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      let v = -1;
      for (const [x0, y0, x1, y1] of boxes) {
        const cx = ((x0 + x1) / 200) * W, cy = ((y0 + y1) / 200) * H, rx = ((x1 - x0) / 200) * W, ry = ((y1 - y0) / 200) * H;
        const dx = (x - cx) / rx, dy = (y - cy) / ry;
        const e = 1 - Math.sqrt(dx * dx + dy * dy);
        if (e < -0.25) continue;
        const n = noise(x * 0.09, y * 0.12) * 0.65 + noise(x * 0.23 + 7, y * 0.27 + 3) * 0.35;
        v = Math.max(v, e * 1.25 + (n - 0.5) * 0.95);
      }
      const k = v > 0.55 ? 2 : v > 0.28 ? 1 : v > 0.08 ? 0 : -1;
      if (k < 0) continue;
      const t = tones[k]!, o = (y * W + x) * 4;
      img.data[o] = t[0];
      img.data[o + 1] = t[1];
      img.data[o + 2] = t[2];
      img.data[o + 3] = t[3];
    }
  ctx.putImageData(img, 0, 0);
}

export class WorldScreen {
  /** Vùng đang chọn trên hải đồ. */
  sel = 1;
  private fogKey = "";
  constructor(
    private getProfile: () => Profile,
    /** Vào bản đồ chương của vùng (chương đang đi nếu thuộc vùng, không thì chương đầu). */
    private onEnter: (region: number) => void,
    onBack: () => void,
  ) {
    $("worldBackB").onclick = onBack;
  }

  render(): void {
    const p = this.getProfile();
    mountScene($("worldScene"));
    const [got, max] = campaignStars(p);
    $("worldStars").innerHTML = `${ic("star")}${got}/${max}`;
    const cur = regionOfChapter(currentChapter(p))?.id ?? 1;
    const open = (id: number): boolean => REGIONS.find((r) => r.id === id)!.chapters.some((c) => CHAPTERS.some((C) => C.id === c));
    $("worldMarks").innerHTML =
      REGIONS.map((R) => {
        const L = WORLD_LAYOUT[R.id]!;
        const ok = open(R.id);
        const st = R.chapters.reduce((a, c) => a + chapterStars(p, c), 0);
        const mx = R.chapters.reduce((a, c) => a + STAGES.filter((s) => s.chapter === c).length * 3, 0);
        return `<button class="rmark${ok ? "" : " locked"}${R.id === this.sel ? " sel" : ""}" data-r="${R.id}" style="left:${L.label[0]}%;top:${L.label[1]}%"><b>${R.id} · ${esc(R.name)}</b><small>${ok ? `${ic("star")}${st}/${mx}` : `${ic("lock")}Sắp mở`}</small></button>`;
      }).join("") + (() => {
        const L = WORLD_LAYOUT[cur]!;
        return `<span class="shipMark" style="left:${(L.box[0] + L.box[2]) / 2}%;top:${(L.box[1] + L.box[3]) / 2}%" aria-hidden="true">${ic(`s_${p.ship || "sloop"}`)}</span>`;
      })();
    $("worldMarks").querySelectorAll<HTMLButtonElement>(".rmark").forEach((b) => {
      // máy hẹp (iPhone SE) cắt hai mép tranh: nhãn sát mép thì kéo vào trong màn hình
      const r = b.getBoundingClientRect(), dx = r.left < 6 ? 6 - r.left : r.right > window.innerWidth - 6 ? window.innerWidth - 6 - r.right : 0;
      if (dx) b.style.marginLeft = `${Math.round(dx)}px`;
      b.onclick = () => {
        this.sel = Number(b.dataset.r);
        this.render();
      };
    });
    const locked = REGIONS.filter((r) => !open(r.id)).map((r) => WORLD_LAYOUT[r.id]!.box);
    const key = locked.map((b) => b.join()).join("|");
    if (key !== this.fogKey) {
      this.fogKey = key;
      drawFog($("worldFog") as HTMLCanvasElement, ART.world.w, ART.world.h, locked);
    }
    // thẻ vùng đang chọn: tên, giới thiệu, các chương, nút vào vùng
    const R = REGIONS.find((r) => r.id === this.sel) ?? REGIONS[0]!;
    const ok = open(R.id);
    const chaps = R.chapters
      .map((c) => {
        const C = CHAPTERS.find((x) => x.id === c);
        const name = C?.name ?? CHAPTER_NAMES[c];
        if (!name) return "";
        const n = STAGES.filter((s) => s.chapter === c).length;
        return `<li class="${C ? "" : "dim"}">Chương ${c}: ${esc(name)} <span class="note">${C ? `${ic("star")}${chapterStars(p, c)}/${n * 3}` : "sắp mở"}</span></li>`;
      })
      .join("");
    const card = $("worldCard");
    card.hidden = false;
    card.innerHTML = `<div class="wcInfo"><h3>${esc(R.name)}</h3><p>${esc(R.desc)}</p>${chaps ? `<ul class="wcChaps">${chaps}</ul>` : ""}</div>${ok ? `<button class="pri" id="worldGoB">Vào vùng</button>` : `<span class="badge">Sắp mở</span>`}`;
    const gb = document.getElementById("worldGoB");
    if (gb) gb.onclick = () => this.onEnter(R.id);
  }
}

// ---------------- bản đồ chương ----------------

export class MapScreen {
  /** Chương đang xem. */
  chapter = 1;
  constructor(
    private getProfile: () => Profile,
    private onSail: (id: string) => void,
    private run: (cmd: Command, okMsg: string) => CommandResult,
    onBack: () => void,
  ) {
    $("mapBackB").onclick = onBack;
  }

  render(selected?: string): void {
    const p = this.getProfile();
    if (selected) this.chapter = stageById(selected)?.chapter ?? this.chapter;
    const C = CHAPTERS.find((c) => c.id === this.chapter);
    const R = regionOfChapter(this.chapter) ?? REGIONS[0]!;
    const M = CHAPTER_MAPS[this.chapter] ?? CHAPTER_MAPS[R.chapters[0]!] ?? CHAPTER_MAPS[1]!;
    mountScene($("mapScene"), M.art);
    // các chương của vùng: chương có màn thì chọn được, chương chưa làm hiện tranh kèm "sắp mở"
    $("mapChaps").innerHTML = R.chapters
      .filter((c) => CHAPTERS.some((x) => x.id === c) || CHAPTER_NAMES[c])
      .map((c) => `<button role="tab" data-ch="${c}" class="${c === this.chapter ? "on" : ""}${CHAPTERS.some((x) => x.id === c) ? "" : " lock"}" aria-selected="${c === this.chapter}">Ch.${c}</button>`)
      .join("");
    $("mapChaps").querySelectorAll<HTMLButtonElement>("button[data-ch]").forEach((b) => {
      b.onclick = () => {
        this.chapter = Number(b.dataset.ch);
        this.render();
      };
    });
    $("stageP").hidden = true;
    if (!C) {
      $("mapH").textContent = `Chương ${this.chapter}: ${CHAPTER_NAMES[this.chapter] ?? "?"}`;
      $("mapStars").innerHTML = "";
      $("mapChests").innerHTML = "";
      $("mapPath").innerHTML = "";
      $("mapRoute").innerHTML = "";
      const lock = $("mapLock");
      lock.hidden = false;
      lock.innerHTML = `${ic("lock")}<b>Sắp mở</b><span>Chương ${this.chapter} của ${esc(R.name)} đang được dựng. Đi hết chương trước để sẵn sàng.</span>`;
      return;
    }
    $("mapLock").hidden = true;
    const stars = chapterStars(p, C.id);
    const list = STAGES.filter((s) => s.chapter === C.id);
    $("mapH").textContent = `Chương ${C.id}: ${C.name}`;
    $("mapStars").innerHTML = `${ic("star")}${stars}/${list.length * 3}`;
    $("mapChests").innerHTML = C.chests
      .map((t, i) => {
        const done = p.campaign.chests.includes(`${C.id}:${i}`);
        const can = !done && stars >= t.stars;
        return `<button data-chest="${i}" class="chest${done ? " done" : can ? " can" : ""}" ${can ? "" : "disabled"} title="Rương chương ${t.stars} sao: ${done ? "đã mở" : "chưa mở"}" aria-label="Rương ${t.stars} sao${done ? ", đã mở" : can ? ", mở được" : ""}">${artImg(CHEST_ART[i] ?? "i-chest-wood")}<span>${t.stars}${ic("star")}</span></button>`;
      })
      .join("");
    $("mapChests").querySelectorAll<HTMLButtonElement>("button[data-chest]").forEach((b) => {
      b.onclick = () => {
        this.run({ t: "claimChest", chapter: C.id, index: Number(b.dataset.chest) }, "Mở rương chương!");
        this.render();
      };
    });
    const cur = currentStage(p);
    const pts = list.map((_, i) => M.nodes[i] ?? [50, 50]);
    // đường hải trình: đoạn đã đi màu vàng, đoạn sau trắng mờ
    const reached = Math.max(0, list.findIndex((d) => d.id === cur));
    const seg = (a: number, b: number, cls: string): string =>
      b > a ? `<polyline class="${cls}" points="${pts.slice(a, b + 1).map(([x, y]) => `${x},${y}`).join(" ")}" vector-effect="non-scaling-stroke"/>` : "";
    $("mapRoute").innerHTML = seg(0, reached, "done") + seg(reached, pts.length - 1, "todo");
    $("mapPath").innerHTML = list
      .map((d, i) => {
        const [x, y] = pts[i]!;
        const open = stageUnlocked(p, d.id);
        const st = p.campaign.stars[d.id] ?? 0;
        const cls = `node${d.kind === "boss" ? " boss" : ""}${open ? "" : " locked"}${d.id === cur ? " cur" : ""}${st ? " won" : ""}`;
        const starRow = open && st ? `<span class="st">${[0, 1, 2].map((k) => `<i class="ic">${icon(k < st ? "star" : "starOff")}</i>`).join("")}</span>` : "";
        return `<button class="${cls}" style="left:${x}%;top:${y}%" data-stage="${d.id}" ${open ? "" : "disabled"} aria-label="Màn ${d.id} ${esc(d.name)}${open ? "" : ", chưa mở"}"><i class="ic">${icon(KIND_INFO[d.kind].icon)}</i><b>${d.id}</b>${starRow}</button>`;
      })
      .join("");
    $("mapPath").querySelectorAll<HTMLButtonElement>(".node[data-stage]").forEach((b) => (b.onclick = () => this.showStage(b.dataset.stage!)));
    if (selected) this.showStage(selected);
  }

  /** Thẻ màn trượt lên từ đáy: loại, mục tiêu, giới hạn giờ, 3 sao, thưởng, lực chiến, nút ra khơi. */
  showStage(id: string): void {
    const p = this.getProfile();
    const d = STAGES.find((s) => s.id === id);
    if (!d) return;
    const st = p.campaign.stars[id] ?? 0;
    const K = KIND_INFO[d.kind];
    const starRow = (on: boolean, text: string): string => `<span><i class="ic">${icon(on ? "star" : "starOff")}</i>${esc(text)}</span>`;
    const pw = powerOf(p);
    const ok = pw >= d.power, near = pw >= d.power * 0.8;
    const box = $("stageP");
    box.innerHTML = `<button class="x" id="closeStageB" aria-label="Đóng">${ic("cross")}</button>
      <div class="spMain">
        <h3><i class="ic">${icon(K.icon)}</i>${d.id} · ${esc(d.name)} <span class="badge">${esc(K.name)}</span></h3>
        <p class="tip">${esc(d.tip)}</p>
        <p><b class="gold">Mục tiêu:</b> ${esc(goalText(d))} · ${fmtTime(d.time)}</p>
        <div class="starsL">${starRow(st >= 1, "Thắng màn")}${starRow(st >= 2, "Không nổ tàu lần nào")}${starRow(st >= 3, star3Text(d.star3))}</div>
      </div>
      <div class="spSide">
        <p><b class="gold">Thưởng:</b> ${costHtml(d.reward)}</p>
        ${st === 0 ? `<p><b class="gold">Lần đầu:</b> ${costHtml(d.first)}</p>` : ""}
        <p class="pw">Lực chiến ${d.power} · của bạn <b class="${ok ? "okc" : near ? "gold" : "noc"}">${pw}</b></p>
        ${ok ? "" : `<p class="note">${near ? "Lái khéo vẫn qua được" : "Nên nâng tàu, trang bị trước"}</p>`}
        <button class="pri sailS" id="sailStageB"><span>XUẤT KÍCH</span></button>
      </div>`;
    box.hidden = false;
    $("mapPath").querySelectorAll<HTMLButtonElement>(".node").forEach((b) => b.classList.toggle("sel", b.dataset.stage === id));
    $("sailStageB").onclick = () => this.onSail(id);
    $("closeStageB").onclick = () => {
      box.hidden = true;
      $("mapPath").querySelectorAll(".node.sel").forEach((b) => b.classList.remove("sel"));
    };
  }
}

// ---------------- kết quả màn ----------------

/** Trang bị rơi trong trận vừa xong (bảng kết quả). */
export function gearDropHtml(r: RunReport | null): string {
  if (!r) return "";
  return r.gear.length ? `<h3>Trang bị</h3><p class="gearDrop">${r.gear.map((it) => `<span class="drop" style="--rc:${RARITIES[it.rarity]!.color}">${artImg(gearArt(it.slot, it.rarity))}<span>${esc(itemName(it))}</span></span>`).join("")}</p>` : "";
}

export function stageEndHtml(d: StageDef, stars: [boolean, boolean, boolean], won: boolean, r: RunReport | null): string {
  const starRow = (on: boolean, text: string): string => `<span><i class="ic">${icon(on ? "star" : "starOff")}</i>${esc(text)}</span>`;
  const list = `<div class="starsL">${starRow(won && stars[0], "Thắng màn")}${starRow(won && stars[1], "Không nổ tàu lần nào")}${starRow(won && stars[2], star3Text(d.star3))}</div>`;
  if (!r) return list;
  const S = r.stage;
  const got = r.gold + r.wood + r.iron + r.pearls + r.shards > 0 ? costHtml({ gold: r.gold, wood: r.wood, iron: r.iron, pearls: r.pearls, shards: r.shards }) : "Không có hàng nào";
  const keep = S && !S.won ? `<p class="note">Thua màn: giữ lại ${Math.round(S.kept * 100)}% số đã cất về cảng.</p>` : "";
  const rw = S && S.won ? `<h3>Thưởng màn</h3><p>${costHtml(S.reward)}${Object.keys(S.first).length ? ` · <b class="gold">Lần đầu:</b> ${costHtml(S.first)}` : ""}</p>` : "";
  const cap = `<p>Thuyền trưởng +${r.captainXp} kinh nghiệm${r.captainLevels ? ` · <b class="gold">lên cấp!</b>` : ""}</p>`;
  const gear = gearDropHtml(r);
  const bps = r.blueprints.length ? `<p>Bản vẽ mới: ${r.blueprints.map((w) => esc(WEAPONS[w]?.name ?? w)).join(", ")}</p>` : "";
  return `${list}<h3>Mang về</h3><p>${got}</p>${keep}${rw}${gear}${cap}${bps}`;
}
