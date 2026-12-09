import {
  blueprintBlock, buildingBlock, canAfford, captainNeed, crewSlots, equipOf, knownWeapons, levelBlock, nextBuild, RES_KEYS, shipAt, shipBlock,
  shipLevel, shipMods, type Command, type CommandResult, type Profile, type Resources, type RunReport,
} from "../core/profile";
import type { CardOffer, GameState } from "../core/state";
import { BLUEPRINT_COST, BUILDINGS, CAPTAIN, OFFICERS, SHIP_GROWTH, SHIP_LEVELS, SHIP_MAX_LEVEL, type BuildingId, type Cost } from "../data/progression";
import { PLAYER_SHIPS, SHIPS, SKILL_INFO } from "../data/ships";
import { CHAPTERS, KIND_INFO, NEXT_CHAPTERS, stageById, STAGES, type StageDef, type Star3 } from "../data/stages";
import { chapterStars, currentStage, enhanceBlock, enhanceMax, featureOpen, loadoutFromProfile, slotOpen, stageUnlocked } from "../core/profile";
import { currentQuest, questProgress } from "../core/quests";
import { QUESTS, type QuestDef } from "../data/quests";
import { FEATURES, type FeatureId } from "../data/unlocks";
import { ENHANCE, GEAR_PASSIVES, GEAR_SLOTS, MERGE_LEVEL, RARITIES, SALVAGE, STAT_NAME, type GearSlot } from "../data/gear";
import { mainValue, mergeGroups, slotDef, subValue, type GearItem } from "../core/gear";
import { combatPower } from "../core/power";
import type { HardpointDef, Rarity } from "../data/types";
import { WEAPONS } from "../data/weapons";
import { icon, portrait } from "./icons";

// Các màn DOM ngoài HUD: chọn tàu đầu, thẻ lên cấp, tàu buôn lưu động, Hang ổ, báo cáo cuối chuyến.

const $ = <T extends HTMLElement = HTMLElement>(id: string): T => document.getElementById(id) as T;
const esc = (s: string): string => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const ic = (name: string): string => `<i class="ic">${icon(name)}</i>`;

export const RARITY: Record<Rarity, string> = { common: "Thường", rare: "Hiếm", epic: "Sử thi" };
const RES_ICON: Record<keyof Resources, string> = { gold: "coin", wood: "wood", iron: "iron", pearls: "pearl", shards: "shard", rubies: "ruby" };
const RES_NAME: Record<keyof Resources, string> = { gold: "vàng", wood: "gỗ", iron: "thép", pearls: "Ngọc Biển", shards: "mảnh bản vẽ", rubies: "Hồng Ngọc" };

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
export function shipCardHtml(id: string, level = 1): string {
  const S = SHIPS[id]!;
  const r = ratings()[id]!;
  const sk = SKILL_INFO[S.skill ?? "focusVolley"];
  const slots = shipAt(id, level).hardpoints.length;
  return `<h3>${ic(`s_${id}`)}<span>${esc(S.name)}<br><span class="note">${esc(S.role ?? "")}</span></span></h3>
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
}

// ---------------- Hang ổ ----------------

/** Thẻ con của Xưởng tàu. */
export type HubTab = "ships" | "gear" | "forge" | "build";
/** Thanh điều hướng dưới đáy đảo (Hải trình mở bản đồ nên không là trang). */
export type HubNav = "yard" | "crew" | "trial" | "market";

/** Nhãn nút "Đi" của nhiệm vụ theo nơi làm. */
const QUEST_GO: Record<QuestDef["where"], string> = { sea: "Ra khơi", map: "Hải trình", shipyard: "Xưởng tàu", gear: "Trang bị", forge: "Vũ khí" };

/** Trang khóa: tính năng mở ở cấp nào, có gì. */
function lockHtml(p: Profile, title: string, ids: FeatureId[]): string {
  const rows = ids
    .map((id) => {
      const f = FEATURES.find((x) => x.id === id)!;
      const ok = p.captain.level >= f.level;
      return `<li class="${ok ? "ok" : ""}">${ic(ok ? "check" : "lock")}<span>Cấp ${f.level}: ${esc(f.name)}${f.ready ? "" : ` <span class="note">(bản sau)</span>`}</span></li>`;
    })
    .join("");
  return `<div class="lockP">${ic("lock")}<h3>${esc(title)}</h3><ul>${rows}</ul><p class="note">Thuyền trưởng đang cấp ${p.captain.level}. Thắng màn ở Hải trình để lên cấp.</p></div>`;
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
  return `${slotDef(it.slot).name} ${RARITIES[it.rarity]!.name}`;
}

/** Các dòng chỉ số của một món (ở cấp cường hóa ô đang có). */
export function itemLines(it: GearItem, slotLv: number): string {
  const S = slotDef(it.slot);
  const lines = [`<b>${pct(mainValue(it, slotLv), S.main)} ${STAT_NAME[S.main]}</b>`, ...it.subs.map((st) => `${pct(subValue(it, st), st)} ${STAT_NAME[st]}`)];
  const P = GEAR_PASSIVES.find((x) => x.id === it.passive);
  if (P) lines.push(`<span class="gold">${esc(P.name)}: ${esc(P.desc)}</span>`);
  return lines.join("<br>");
}

function itemTile(it: GearItem, sel: boolean, worn: boolean): string {
  return `<button class="gtile${sel ? " sel" : ""}" data-act="pickGear" data-id="${it.uid}" style="--rc:${RARITIES[it.rarity]!.color}" title="${esc(itemName(it))}">${ic(slotDef(it.slot).icon)}${worn ? `<span class="worn">${ic("check")}</span>` : ""}</button>`;
}

const SHIP_TEXT: Record<string, string> = {
  speed: "tốc độ", reload: "tốc độ bắn", maxHp: "máu", damage: "sát thương", armorPct: "giáp", cargo: "ô hàng", pickup: "tầm vớt hàng",
};

/** Mô tả phần cộng thêm mỗi cấp tàu của một dòng tàu. */
function growthText(id: string): string {
  return Object.entries(SHIP_GROWTH[id] ?? {})
    .map(([k, v]) => (k === "cargo" ? `+${v} ${SHIP_TEXT[k]}` : `+${Math.round(v * 100)}% ${SHIP_TEXT[k] ?? k}`))
    .join(", ");
}

export class HubScreen {
  nav: HubNav = "yard";
  tab: HubTab = "ships";
  /** Món đang xem trong túi đồ. */
  private sel = "";
  constructor(
    private getProfile: () => Profile,
    /** Chạy một lệnh hồ sơ (main lưu, dựng lại đảo); trả về kết quả để báo người chơi. */
    private run: (cmd: Command, okMsg: string) => CommandResult,
    /** Báo một dòng ở góc Hang ổ. */
    private say: (msg: string) => void = () => {},
    /** Rời đảo: mở bản đồ Hải trình hoặc ra khơi ngay màn kế tiếp. */
    private go: (where: "map" | "sail") => void = () => {},
  ) {
    $("hubTabs").querySelectorAll<HTMLButtonElement>("button[data-tab]").forEach((b) => {
      b.onclick = () => {
        this.tab = b.dataset.tab as HubTab;
        this.render();
      };
    });
    $("hubNav").querySelectorAll<HTMLButtonElement>("button[data-nav]").forEach((b) => {
      b.onclick = () => {
        const n = b.dataset.nav!;
        if (n === "voyage") return this.go("map");
        this.nav = n as HubNav;
        this.render();
      };
    });
  }

  render(): void {
    const p = this.getProfile();
    $("hubRes").innerHTML = resHtml(p.res);
    const need = captainNeed(p.captain.level);
    const nf = FEATURES.find((f) => f.level > p.captain.level);
    const next = nf ? ` · cấp ${nf.level}: ${nf.name.split(":")[0]}` : "";
    $("hubCap").innerHTML = `<span>Thuyền trưởng cấp ${p.captain.level}</span><span class="power" title="Lực chiến">${ic("volley")}${powerOf(p)}</span><div class="meter xp" title="${Math.floor(p.captain.xp)}/${need} kinh nghiệm"><b style="width:${Math.min(100, (p.captain.xp / need) * 100)}%"></b></div><span class="note wideOnly">${Math.floor(p.captain.xp)}/${need}${esc(next)}</span>`;
    const D = hubDots(p);
    const lockNav: Record<string, boolean> = { crew: !featureOpen(p, "tavern"), trial: true, market: true };
    $("hubNav").querySelectorAll<HTMLButtonElement>("button[data-nav]").forEach((b) => {
      const n = b.dataset.nav!;
      b.classList.toggle("on", n === this.nav);
      b.classList.toggle("dot", !!D[n]);
      b.classList.toggle("lock", !!lockNav[n]);
      b.setAttribute("aria-current", String(n === this.nav));
    });
    const tabs = $("hubTabs");
    tabs.hidden = this.nav !== "yard";
    tabs.querySelectorAll<HTMLButtonElement>("button[data-tab]").forEach((b) => {
      const t = b.dataset.tab!;
      b.classList.toggle("on", t === this.tab);
      b.classList.toggle("dot", !!D[t]);
      b.classList.toggle("lock", t === "forge" && !featureOpen(p, "forge"));
      b.setAttribute("aria-selected", String(t === this.tab));
    });
    // nút Ra khơi: màn kế tiếp, lực chiến so với đề xuất
    const sd = stageById(currentStage(p));
    const pw = powerOf(p);
    $("sailNext").innerHTML = sd ? `${esc(sd.id)} ${esc(sd.name)} · <span class="${pw < sd.power ? "no" : ""}">${ic("volley")}${sd.power}</span>` : "";
    const qb = $("hubQuest");
    qb.innerHTML = this.questHtml(p);
    qb.hidden = !qb.innerHTML;
    const body = $("hubBody");
    if (this.nav === "crew") body.innerHTML = featureOpen(p, "tavern") ? this.tavern(p) : lockHtml(p, "Thủy thủ", ["tavern"]);
    else if (this.nav === "trial") body.innerHTML = lockHtml(p, "Thử thách", ["dungeon", "tower", "bosshunt", "arena"]);
    else if (this.nav === "market") body.innerHTML = lockHtml(p, "Chợ đảo", ["market"]);
    else if (this.tab === "forge" && !featureOpen(p, "forge")) body.innerHTML = lockHtml(p, "Lò rèn", ["forge"]);
    else body.innerHTML = this.tab === "ships" ? this.ships(p) : this.tab === "gear" ? this.gear(p) : this.tab === "forge" ? this.forge(p) : this.build(p);
    for (const box of [body, qb])
      box.querySelectorAll<HTMLElement>("[data-act]").forEach((el) => {
        const go = (): void => this.act(el.dataset.act!, el.dataset.id ?? "", (el as HTMLSelectElement).value);
        if (el.tagName === "SELECT") el.onchange = go;
        else el.onclick = go;
      });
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
    else if (act === "select") this.run({ t: "selectShip", ship: id }, `Ra khơi bằng ${SHIPS[id]!.name}`);
    else if (act === "level") this.run({ t: "upgradeShip", ship: id }, `${SHIPS[id]!.name} lên cấp ${shipLevel(p, id) + 1}`);
    else if (act === "learn") this.run({ t: "learnBlueprint", weapon: id }, `Đã học bản vẽ ${WEAPONS[id]!.name}`);
    else if (act === "equip") this.run({ t: "equipWeapon", ship: p.ship, hardpoint: id, weapon: value }, `Đã lắp ${WEAPONS[value]?.name ?? ""}`);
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
      this.nav = "yard";
      this.tab = q?.where === "gear" ? "gear" : q?.where === "forge" ? "forge" : "ships";
    }
    this.render();
  }

  private ships(p: Profile): string {
    const nb = nextBuild(p);
    const items = PLAYER_SHIPS.map((id) => {
      const lv = shipLevel(p, id);
      const own = lv > 0;
      const cur = p.ship === id;
      let act = "";
      if (!own) {
        const why = shipBlock(p, id);
        act = nb ? `<div class="row2">${costHtml(nb.cost, p.res)}<button data-act="buyShip" data-id="${id}" ${why ? "disabled" : ""}>Đóng tàu</button></div>${why && why !== "Chưa đủ tài nguyên" ? `<span class="why">${esc(why)}</span>` : ""}` : "";
      } else {
        act = cur ? `<div class="row2"><span class="badge">Đang dùng</span></div>` : `<div class="row2"><button data-act="select" data-id="${id}">Dùng tàu này</button></div>`;
        if (lv < SHIP_MAX_LEVEL) {
          const L = SHIP_LEVELS[lv - 1]!;
          const why = levelBlock(p, id);
          const newSlots = shipAt(id, lv + 1).hardpoints.length - shipAt(id, lv).hardpoints.length;
          act += `<p>Cấp ${lv + 1}: ${esc(growthText(id))}${newSlots ? `, <b class="gold">+${newSlots} ô vũ khí</b>` : ""}</p><div class="row2">${costHtml(L.cost, p.res)}<button data-act="level" data-id="${id}" ${why ? "disabled" : ""}>Lên cấp ${lv + 1}</button></div>${why && why !== "Chưa đủ tài nguyên" ? `<span class="why">${esc(why)}</span>` : ""}`;
        } else act += `<p class="note">Cấp cao nhất hiện có. Tiến hóa hai hướng mở ở bản sau.</p>`;
      }
      void shipMods;
      return `<div class="item${cur ? " cur" : ""}${!own ? " dim" : ""}">${shipCardHtml(id, Math.max(1, lv)).replace("</h3>", own ? ` <span class="badge">Cấp ${lv}</span></h3>` : "</h3>")}${act}</div>`;
    });
    return `<div class="items">${items.join("")}</div><p class="note">Xưởng đóng tàu cấp ${p.buildings.shipyard}. Vũ khí tháo ra lắp sang tàu khác được, miễn phí.</p>`;
  }

  private gear(p: Profile): string {
    const G = p.gear;
    const slots = GEAR_SLOTS.map((S) => {
      const open = slotOpen(p, S.id);
      const lv = G.slotLv[S.id] ?? 0;
      if (!open) return `<div class="item dim gslot"><h3>${ic(S.icon)}${esc(S.name)}</h3><p class="note">Mở ở cấp thuyền trưởng ${S.unlock}</p></div>`;
      const it = G.items.find((x) => x.uid === G.equipped[S.id]);
      const why = enhanceBlock(p, S.id);
      return `<div class="item gslot${it ? " cur" : ""}"><h3>${ic(S.icon)}${esc(S.name)} <span class="badge">Cấp ${lv}/${enhanceMax(p)}</span></h3>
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
      detail = `<div class="item gdetail" style="border-color:${RARITIES[sel.rarity]!.color}"><h3 style="color:${RARITIES[sel.rarity]!.color}">${ic(slotDef(sel.slot).icon)}${esc(itemName(sel))}</h3><p class="stats">${itemLines(sel, lv)}</p>
        ${cur && cur !== sel ? `<p class="note">Đang lắp: ${esc(itemName(cur))}</p>` : ""}
        <div class="row2">${isWorn ? `<span class="badge">Đang lắp</span>` : `<button class="pri" data-act="equipGear" data-id="${sel.uid}" ${slotOpen(p, sel.slot) ? "" : "disabled"}>Lắp</button><button data-act="salvage" data-id="${sel.uid}">Phân rã ${costHtml(SALVAGE[sel.rarity] ?? {})}</button>`}</div></div>`;
    }
    const canMerge = p.captain.level >= MERGE_LEVEL;
    return `<div class="items gslots">${slots}</div>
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
      <p class="note">Lò rèn cấp ${lv}${lv >= 2 ? ": vũ khí lắp sẵn ra khơi ở cấp 2" : ""}. Ghép 3 mảnh bản vẽ (rơi từ tàu địch, Đô đốc Sắt, Kraken, kho báu) để học một bản vẽ.</p>`;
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
    return `<div class="items">${items.join("")}</div><p class="note">Công trình mới hiện ngay trên đảo Hang ổ.</p>`;
  }
}

// ---------------- báo cáo cuối chuyến ----------------

export function endReport(state: GameState, r: RunReport | null): string {
  if (!r) return `<h3>Biển êm</h3><p>Chế độ luyện tập: không mang tài nguyên về.</p>`;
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
  return s.kind === "hp" ? `Còn từ ${s.value}% máu khi thắng` : s.kind === "time" ? `Xong trong ${fmtTime(s.value)}` : `Một lần cập bến cất từ ${s.value} món`;
}

/** Mục tiêu của màn, viết cho người chơi. */
export function goalText(d: StageDef): string {
  switch (d.kind) {
    case "raid":
      return `Chở ${d.goal} món hàng về bến`;
    case "fleet":
      return `Sống sót qua ${d.goal} đợt tàu địch`;
    case "chase":
      return "Hạ thuyền vàng";
    case "fort":
      return `Phá ${d.goal} tháp pháo`;
    case "boss":
      return `Hạ ${SHIPS[d.waves?.[0]?.[0] ?? ""]?.name ?? "boss"}`;
  }
}

/** Vị trí các nút màn trên bản đồ (phần trăm): đường hải trình uốn lượn từ trái sang phải. */
const NODE_POS: [number, number][] = [
  [7, 70], [16, 42], [26, 66], [35, 36], [45, 62], [54, 32], [63, 58], [72, 30], [81, 56], [92, 38],
];

export class MapScreen {
  constructor(
    private getProfile: () => Profile,
    private onSail: (id: string) => void,
    private run: (cmd: Command, okMsg: string) => CommandResult,
  ) {}

  render(selected?: string): void {
    const p = this.getProfile();
    const C = CHAPTERS[0]!;
    const stars = chapterStars(p, C.id);
    $("mapH").textContent = `Chương ${C.id}: ${C.name}`;
    $("mapStars").innerHTML = `<span>${ic("star")}${stars}/${STAGES.filter((s) => s.chapter === C.id).length * 3}</span>`;
    $("mapChests").innerHTML = C.chests
      .map((t, i) => {
        const done = p.campaign.chests.includes(`${C.id}:${i}`);
        const can = !done && stars >= t.stars;
        return `<button data-chest="${i}" class="${done ? "done" : can ? "pri" : ""}" ${can ? "" : "disabled"} title="Rương chương: ${t.stars} sao">${ic("chest")}${t.stars}${ic("star")} <span class="chR">${done ? "Đã mở" : costHtml(t.reward)}</span></button>`;
      })
      .join("");
    $("mapChests").querySelectorAll<HTMLButtonElement>("button[data-chest]").forEach((b) => {
      b.onclick = () => {
        this.run({ t: "claimChest", chapter: C.id, index: Number(b.dataset.chest) }, "Mở rương chương!");
        this.render();
      };
    });
    const cur = currentStage(p);
    const list = STAGES.filter((s) => s.chapter === C.id);
    const pts = list.map((_, i) => NODE_POS[i] ?? [50, 50]);
    const route = `<svg class="route" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><polyline points="${pts.map(([x, y]) => `${x},${y}`).join(" ")}" fill="none" stroke="#f4f1e6" stroke-width="0.6" stroke-dasharray="1.6 1.4" opacity="0.65"/></svg>`;
    const nodes = list
      .map((d, i) => {
        const [x, y] = pts[i]!;
        const open = stageUnlocked(p, d.id);
        const st = p.campaign.stars[d.id] ?? 0;
        const cls = `node${d.kind === "boss" ? " boss" : ""}${open ? "" : " locked"}${d.id === cur ? " cur" : ""}`;
        const starRow = open ? `<span class="st">${[0, 1, 2].map((k) => `<i class="ic">${icon(k < st ? "star" : "starOff")}</i>`).join("")}</span>` : "";
        return `<button class="${cls}" style="left:${x}%;top:${y}%" data-stage="${d.id}" ${open ? "" : "disabled"} aria-label="Màn ${d.id} ${esc(d.name)}"><i class="ic">${icon(open ? KIND_INFO[d.kind].icon : "cross")}</i><b>${d.id}</b>${starRow}</button>`;
      })
      .join("");
    $("mapPath").innerHTML = route + nodes + `<span class="mapNext">Sắp mở: ${esc(NEXT_CHAPTERS[0]!)}</span>`;
    $("stageP").hidden = true;
    $("mapPath").querySelectorAll<HTMLButtonElement>(".node[data-stage]").forEach((b) => (b.onclick = () => this.showStage(b.dataset.stage!)));
    if (selected) this.showStage(selected);
  }

  /** Bảng thông tin màn: loại, mục tiêu, giới hạn giờ, 3 sao, thưởng, nút ra khơi. */
  showStage(id: string): void {
    const p = this.getProfile();
    const d = STAGES.find((s) => s.id === id);
    if (!d) return;
    const st = p.campaign.stars[id] ?? 0;
    const K = KIND_INFO[d.kind];
    const starRow = (on: boolean, text: string): string => `<span><i class="ic">${icon(on ? "star" : "starOff")}</i>${esc(text)}</span>`;
    const box = $("stageP");
    box.innerHTML = `<h3><i class="ic">${icon(K.icon)}</i>${d.id} · ${esc(d.name)} <span class="badge">${esc(K.name)}</span></h3>
      <p>${esc(d.tip)}</p>
      <p><b class="gold">Mục tiêu:</b> ${esc(goalText(d))} · giới hạn ${fmtTime(d.time)}</p>
      <div class="starsL">${starRow(st >= 1, "Thắng màn")}${starRow(st >= 2, "Không chìm lần nào")}${starRow(st >= 3, star3Text(d.star3))}</div>
      <p><b class="gold">Thưởng:</b> ${costHtml(d.reward)}${st === 0 ? ` · <b class="gold">Lần đầu:</b> ${costHtml(d.first)}` : ""} · trang bị</p>
      ${(() => {
        const pw = powerOf(p);
        const ok = pw >= d.power, near = pw >= d.power * 0.8;
        return `<p><b class="gold">Lực chiến gợi ý:</b> ${d.power} · của bạn <b class="${ok ? "okc" : near ? "gold" : "noc"}">${pw}</b>${ok ? "" : near ? " (lái khéo vẫn qua được)" : " (nên nâng cấp tàu, trang bị)"}</p>`;
      })()}
      <div class="row"><button class="pri" id="sailStageB">Ra khơi</button><button id="closeStageB">Đóng</button></div>`;
    box.hidden = false;
    $("sailStageB").onclick = () => this.onSail(id);
    $("closeStageB").onclick = () => (box.hidden = true);
  }
}

// ---------------- kết quả màn ----------------

export function stageEndHtml(d: StageDef, stars: [boolean, boolean, boolean], won: boolean, r: RunReport | null): string {
  const starRow = (on: boolean, text: string): string => `<span><i class="ic">${icon(on ? "star" : "starOff")}</i>${esc(text)}</span>`;
  const list = `<div class="starsL">${starRow(won && stars[0], "Thắng màn")}${starRow(won && stars[1], "Không chìm lần nào")}${starRow(won && stars[2], star3Text(d.star3))}</div>`;
  if (!r) return list;
  const S = r.stage;
  const got = r.gold + r.wood + r.iron + r.pearls + r.shards > 0 ? costHtml({ gold: r.gold, wood: r.wood, iron: r.iron, pearls: r.pearls, shards: r.shards }) : "Không có hàng nào";
  const keep = S && !S.won ? `<p class="note">Thua màn: giữ lại ${Math.round(S.kept * 100)}% số đã cất về bến.</p>` : "";
  const rw = S && S.won ? `<h3>Thưởng màn</h3><p>${costHtml(S.reward)}${Object.keys(S.first).length ? ` · <b class="gold">Lần đầu:</b> ${costHtml(S.first)}` : ""}</p>` : "";
  const cap = `<p>Thuyền trưởng +${r.captainXp} kinh nghiệm${r.captainLevels ? ` · <b class="gold">lên cấp!</b>` : ""}</p>`;
  const gear = r.gear.length ? `<h3>Trang bị</h3><p class="gearDrop">${r.gear.map((it) => `<span style="color:${RARITIES[it.rarity]!.color}">${ic(slotDef(it.slot).icon)}${esc(itemName(it))}</span>`).join(" ")}</p>` : "";
  const bps = r.blueprints.length ? `<p>Bản vẽ mới: ${r.blueprints.map((w) => esc(WEAPONS[w]?.name ?? w)).join(", ")}</p>` : "";
  return `${list}<h3>Mang về</h3><p>${got}</p>${keep}${rw}${gear}${cap}${bps}`;
}
