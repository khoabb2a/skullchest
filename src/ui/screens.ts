import {
  blueprintBlock, buildingBlock, canAfford, captainNeed, crewSlots, equipOf, knownWeapons, levelBlock, nextBuild, RES_KEYS, shipAt, shipBlock,
  shipLevel, shipMods, type Command, type CommandResult, type Profile, type Resources, type RunReport,
} from "../core/profile";
import type { CardOffer, GameState } from "../core/state";
import { BLUEPRINT_COST, BUILDINGS, CAPTAIN, OFFICERS, SHIP_GROWTH, SHIP_LEVELS, SHIP_MAX_LEVEL, type BuildingId, type Cost } from "../data/progression";
import { PLAYER_SHIPS, SHIPS, SKILL_INFO } from "../data/ships";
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

export type HubTab = "ships" | "forge" | "tavern" | "build";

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
  tab: HubTab = "ships";
  constructor(
    private getProfile: () => Profile,
    /** Chạy một lệnh hồ sơ (main lưu, dựng lại đảo); trả về kết quả để báo người chơi. */
    private run: (cmd: Command, okMsg: string) => CommandResult,
  ) {
    $("hubTabs").querySelectorAll<HTMLButtonElement>("button[data-tab]").forEach((b) => {
      b.onclick = () => {
        this.tab = b.dataset.tab as HubTab;
        this.render();
      };
    });
  }

  render(): void {
    const p = this.getProfile();
    $("hubRes").innerHTML = resHtml(p.res);
    const need = captainNeed(p.captain.level);
    const next = p.captain.level < CAPTAIN.krakenLevel ? ` · cấp ${CAPTAIN.krakenLevel}: mở Kraken Vực Thẳm` : "";
    $("hubCap").innerHTML = `<span>Thuyền trưởng cấp ${p.captain.level}</span><div class="meter xp" title="${Math.floor(p.captain.xp)}/${need} kinh nghiệm"><b style="width:${Math.min(100, (p.captain.xp / need) * 100)}%"></b></div><span class="note wideOnly">${Math.floor(p.captain.xp)}/${need}${next}</span>`;
    $("hubTabs").querySelectorAll<HTMLButtonElement>("button[data-tab]").forEach((b) => {
      b.classList.toggle("on", b.dataset.tab === this.tab);
      b.setAttribute("aria-selected", String(b.dataset.tab === this.tab));
    });
    const body = $("hubBody");
    body.innerHTML = this.tab === "ships" ? this.ships(p) : this.tab === "forge" ? this.forge(p) : this.tab === "tavern" ? this.tavern(p) : this.build(p);
    body.querySelectorAll<HTMLElement>("[data-act]").forEach((el) => {
      const go = (): void => this.act(el.dataset.act!, el.dataset.id ?? "", (el as HTMLSelectElement).value);
      if (el.tagName === "SELECT") el.onchange = go;
      else el.onclick = go;
    });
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
