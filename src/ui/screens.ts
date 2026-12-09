import {
  blueprintBlock, buildingBlock, buyShip, canAfford, captainNeed, contractSlots, crewSlots, equip, equipOf, hire, knownWeapons,
  learnBlueprint, selectShip, shipBlock, tierBlock, toggleCrew, upgradeBuilding, upgradeTier, type Profile, type Resources, type RunReport,
} from "../core/profile";
import type { CardOffer, Contract, GameState } from "../core/state";
import { BLUEPRINT_COST, BUILDINGS, CAPTAIN, OFFICERS, SHIP_COST, TIERS, type BuildingId, type Cost } from "../data/progression";
import { PLAYER_SHIPS, SHIPS } from "../data/ships";
import type { HardpointDef, Rarity } from "../data/types";
import { WEAPONS } from "../data/weapons";
import { icon, portrait } from "./icons";

// Các màn DOM ngoài HUD: thẻ lên cấp, tàu buôn lưu động, Hang ổ (5 thẻ), báo cáo cuối chuyến, danh sách hợp đồng.

const $ = <T extends HTMLElement = HTMLElement>(id: string): T => document.getElementById(id) as T;
const esc = (s: string): string => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const ic = (name: string): string => `<i class="ic">${icon(name)}</i>`;

export const RARITY: Record<Rarity, string> = { common: "Thường", rare: "Hiếm", epic: "Sử thi" };
const ROMAN = ["", "I", "II", "III"];
const RES_ICON: Record<keyof Resources, string> = { gold: "coin", wood: "wood", iron: "iron", pearls: "pearl", shards: "shard" };
const RES_NAME: Record<keyof Resources, string> = { gold: "vàng", wood: "gỗ", iron: "thép", pearls: "Ngọc Hải Linh", shards: "mảnh bản vẽ" };

/** Giá: từng loại tài nguyên một biểu tượng; thiếu thì tô đỏ. */
export function costHtml(c: Cost, have?: Resources): string {
  const parts = (Object.keys(RES_ICON) as (keyof Resources)[])
    .filter((k) => (c[k] ?? 0) > 0)
    .map((k) => `<span class="${have && have[k] < (c[k] ?? 0) ? "no" : ""}" title="${RES_NAME[k]}">${ic(RES_ICON[k])}${c[k]}</span>`);
  return parts.length ? `<span class="cost">${parts.join("")}</span>` : `<span class="cost">Miễn phí</span>`;
}

function resHtml(r: Resources): string {
  return (Object.keys(RES_ICON) as (keyof Resources)[]).map((k) => `<span title="${RES_NAME[k]}">${ic(RES_ICON[k])}${Math.floor(r[k])}</span>`).join("");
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

// ---------------- hợp đồng ----------------

function contractProgress(c: Contract, live: boolean): string {
  if (c.done) return "Xong";
  if (c.kind === "noSink") return live ? (c.progress >= 1 ? "Đang giữ" : "Hỏng") : "";
  if (c.kind === "wanted") return live ? `${c.progress}/${c.n} sao` : "";
  if (!live) return "";
  return `${Math.min(c.n, c.progress)}/${c.n}`;
}

export function contractsHtml(list: Contract[], live: boolean, rewards = true): string {
  if (!list.length) return `<p class="note">Không có hợp đồng${live ? " (Biển êm không nhận hợp đồng)" : ""}.</p>`;
  return list
    .map((c) => {
      const pg = contractProgress(c, live);
      const cls = c.done ? "ok" : pg === "Hỏng" ? "no" : "";
      return `<div class="c ${cls}"><span>${c.done ? ic("check") : ""}${esc(c.title)}</span><span class="pg">${pg ? esc(pg) + " · " : ""}${rewards ? costHtml(c.reward) : ""}</span></div>`;
    })
    .join("");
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
      return `<div class="item${o.sold ? " dim" : ""}"><h3>${ic(ico)}${esc(o.name)}</h3><p>${esc(o.desc)}</p><div class="row2">${costHtml({ gold: o.price }, { gold: state.stats.gold, wood: 0, iron: 0, pearls: 0, shards: 0 })}<button data-i="${i}" ${can ? "" : "disabled"}>${o.sold ? "Đã mua" : "Mua"}</button></div></div>`;
    })
    .join("");
  $("tradeRow").querySelectorAll<HTMLButtonElement>("button[data-i]").forEach((b) => (b.onclick = () => onBuy(Number(b.dataset.i))));
}

// ---------------- Hang ổ ----------------

export type HubTab = "ships" | "forge" | "tavern" | "build" | "contracts";

export class HubScreen {
  tab: HubTab = "ships";
  constructor(
    private getProfile: () => Profile,
    /** Gọi sau mỗi thay đổi hồ sơ (lưu, dựng lại đảo Hang ổ, toast). */
    private onChange: (msg: string) => void,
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
    body.innerHTML = this.tab === "ships" ? this.ships(p) : this.tab === "forge" ? this.forge(p) : this.tab === "tavern" ? this.tavern(p) : this.tab === "build" ? this.build(p) : this.contracts(p);
    body.querySelectorAll<HTMLElement>("[data-act]").forEach((el) => {
      const run = (): void => this.act(el.dataset.act!, el.dataset.id ?? "", (el as HTMLSelectElement).value);
      if (el.tagName === "SELECT") el.onchange = run;
      else el.onclick = run;
    });
  }

  private act(act: string, id: string, value: string): void {
    const p = this.getProfile();
    let msg = "";
    if (act === "buyShip" && buyShip(p, id)) msg = `Đã đóng ${SHIPS[id]!.name}!`;
    else if (act === "select" && selectShip(p, id)) msg = `Ra khơi bằng ${SHIPS[id]!.name}`;
    else if (act === "tier" && upgradeTier(p, id)) msg = `${SHIPS[id]!.name} lên bậc ${ROMAN[p.ships[id] ?? 1]}`;
    else if (act === "learn" && learnBlueprint(p, id)) msg = `Đã học bản vẽ ${WEAPONS[id]!.name}`;
    else if (act === "equip" && equip(p, p.ship, id, value)) msg = `Đã lắp ${WEAPONS[value]!.name}`;
    else if (act === "hire" && hire(p, id)) msg = `${OFFICERS.find((o) => o.id === id)!.name} gia nhập!`;
    else if (act === "crew" && toggleCrew(p, id)) msg = p.crew.includes(id) ? "Lên tàu" : "Ở lại quán";
    else if (act === "build" && upgradeBuilding(p, id as BuildingId)) msg = `${BUILDINGS.find((b) => b.id === id)!.name} cấp ${p.buildings[id as BuildingId]}`;
    this.onChange(msg);
    this.render();
  }

  private ships(p: Profile): string {
    const items = PLAYER_SHIPS.map((id) => {
      const S = SHIPS[id]!;
      const tier = p.ships[id] ?? 0;
      const own = tier > 0;
      const cur = p.ship === id;
      const guns = S.hardpoints.length;
      let act = "";
      if (!own) {
        const why = shipBlock(p, id);
        act = `<div class="row2">${costHtml(SHIP_COST[id] ?? {}, p.res)}<button data-act="buyShip" data-id="${id}" ${why ? "disabled" : ""}>Đóng tàu</button></div>${why ? `<span class="why">${esc(why)}</span>` : ""}`;
      } else {
        act = cur ? `<div class="row2"><span class="badge">Đang dùng</span></div>` : `<div class="row2"><button data-act="select" data-id="${id}">Chọn tàu này</button></div>`;
        if (tier < 3) {
          const T = TIERS[tier - 1]!;
          const why = tierBlock(p, id);
          act += `<p>Bậc ${ROMAN[tier + 1]} «${esc(T.name)}»: ${esc(T.desc)}</p><div class="row2">${costHtml(T.cost, p.res)}<button data-act="tier" data-id="${id}" ${why ? "disabled" : ""}>Nâng bậc ${ROMAN[tier + 1]}</button></div>${why && why !== "Chưa đủ tài nguyên" ? `<span class="why">${esc(why)}</span>` : ""}`;
        }
      }
      const blocked = !own && !!shipBlock(p, id);
      return `<div class="item${cur ? " cur" : ""}${blocked ? " dim" : ""}"><h3>${ic(`s_${id}`)}${esc(S.name)} ${own ? `<span class="badge">Bậc ${ROMAN[tier]}</span>` : ""}</h3>
        <p class="stats">Máu ${S.maxHp} · Giáp ${S.armor} · Tốc độ ${S.maxSpeed} · Chở ${S.cargoCapacity} món · ${guns} chỗ lắp vũ khí</p><p>${esc(S.desc ?? "")}</p>${act}</div>`;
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
    const S = SHIPS[p.ship]!;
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

  private contracts(p: Profile): string {
    return `<p>Bảng hợp đồng (${p.contracts.length}/${contractSlots(p)}): làm trong chuyến thường, xong thì nhận thưởng khi hết chuyến; hợp đồng xong được thay bằng hợp đồng mới.</p>
      <div class="contracts">${contractsHtml(p.contracts, false)}</div>
      <p class="note">Kinh nghiệm thuyền trưởng = Ngọc Biển trong chuyến + vàng cất về chia ${CAPTAIN.goldPerXp}. Mỗi cấp thưởng ${costHtml(CAPTAIN.reward)}.</p>`;
  }
}

// ---------------- báo cáo cuối chuyến ----------------

export function endReport(state: GameState, r: RunReport | null): string {
  if (!r) return `<h3>Biển êm</h3><p>Chế độ luyện tập: không mang tài nguyên, không tính hợp đồng.</p>`;
  const got = costHtml({ gold: r.gold, wood: r.wood, iron: r.iron, pearls: r.pearls, shards: r.shards });
  const bps = r.blueprints.length ? `<h3>Bản vẽ mới</h3><p>${r.blueprints.map((w) => esc(WEAPONS[w]?.name ?? w)).join(", ")}</p>` : "";
  const dup = r.duplicateShards ? `<p class="note">Bản vẽ trùng đổi thành ${r.duplicateShards} mảnh.</p>` : "";
  const cap = `<h3>Thuyền trưởng</h3><p>+${r.captainXp} kinh nghiệm${r.captainLevels ? ` · <b>lên cấp ${r.captainLevels > 1 ? `${r.captainLevels} lần` : ""}!</b>` : ""}</p>`;
  const ctr = r.contracts.length
    ? `<h3>Hợp đồng</h3><div class="contracts">${r.contracts.map((c) => `<div class="c ${c.done ? "ok" : "no"}"><span>${ic(c.done ? "check" : "cross")}${esc(c.title)}</span>${c.done ? costHtml(c.reward) : ""}</div>`).join("")}</div>`
    : "";
  void state;
  return `<h3>Mang về Hang ổ</h3><p>${got}</p>${ctr}${cap}${bps}${dup}`;
}
