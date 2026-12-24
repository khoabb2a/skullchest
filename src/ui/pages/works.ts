import { blueprintBlock, buildingBlock, canAfford, crewSlots, officerLevel, promoteBlock, type Profile } from "../../core/profile";
import { CREW, CREW_PAIRS, officer, OFFICERS, officerMods } from "../../data/crew";
import { BLUEPRINT_COST, BUILDINGS, type BuildingId } from "../../data/progression";
import type { Rarity } from "../../data/types";
import { ENEMY_WEAPONS, WEAPONS } from "../../data/weapons";
import { officerFace } from "../crewFace";
import { chips, costHtml, esc, ic, modChips, pips, ring } from "../kit";
import type { PopRender } from "./types";
import { allowedText, weaponChips, whyHtml } from "./yard";

// Lò rèn (bản vẽ vũ khí), Công trình của trạm, Quán rượu (sĩ quan): mỗi thứ một ô hình, chạm mới hiện mô tả và nút mua.

export const RARITY: Record<Rarity, string> = { common: "Thường", rare: "Hiếm", epic: "Sử thi" };
const RARITY_COLOR: Record<Rarity, string> = { common: "#cfd5e6", rare: "#5aa0ff", epic: "#c38cff" };

/** Tám khẩu của người chơi: bốn khẩu có sẵn, bốn khẩu phải học. */
const ARMORY = Object.values(WEAPONS).filter((w) => !(w.id in ENEMY_WEAPONS));

/** Tên gọn trên ô hình: bỏ chữ "Pháo", "Súng" khi phần sau đã đủ nghĩa. */
const tileName = (n: string): string => { const m = /^(?:Pháo|Súng) (\S+ .+)$/.exec(n); return m ? m[1]![0]!.toUpperCase() + m[1]!.slice(1) : n; };

export function forgePage(p: Profile): string {
  return `<div class="tiles t4">${ARMORY.map((w) => {
    const own = !w.blueprint || p.blueprints.includes(w.id), can = !own && !blueprintBlock(p, w.id);
    return `<button class="tileB${own ? " own" : " off"}${can ? " dot" : ""}" data-act="pop" data-id="weapon:${w.id}" style="--rc:${RARITY_COLOR[w.rarity]}">${ic(`w_${w.id}`)}<b>${esc(tileName(w.name))}</b>${own ? `<i class="mk">${ic("check")}</i>` : costHtml(BLUEPRINT_COST[w.rarity], p.res)}</button>`;
  }).join("")}</div>`;
}

const weaponPop: PopRender = (p, _ui, id) => {
  const W = WEAPONS[id];
  if (!W) return null;
  const own = !W.blueprint || p.blueprints.includes(id), why = own ? null : blueprintBlock(p, id);
  return {
    pic: ic(`w_${id}`), color: RARITY_COLOR[W.rarity], title: W.name, sub: `<span style="color:${RARITY_COLOR[W.rarity]}">${RARITY[W.rarity]}</span> · lắp ở ${allowedText(W)}`,
    body: `${weaponChips(W)}<p>${esc(W.desc)}</p>`,
    foot: own ? `<span class="badge">Đã có</span><span class="sp"></span><button data-act="pop" data-id="slots:${p.ship}">${ic("slotW")}Lắp vào tàu</button>` : `${costHtml(BLUEPRINT_COST[W.rarity], p.res)}${whyHtml(why)}<button class="pri" data-act="learn" data-id="${id}" ${why ? "disabled" : ""}>${ic("shard")}Học</button>`,
  };
};

// ---------------- công trình ----------------

const BUILD_ICON: Record<BuildingId, string> = { forge: "b_forge", shipyard: "b_shipyard", tavern: "b_tavern", harbor: "b_harbor", lighthouse: "b_lighthouse" };

export function buildPage(p: Profile): string {
  return `<div class="tiles t5">${BUILDINGS.map((B) => {
    const lv = p.buildings[B.id] ?? 0, next = B.levels[lv], can = !buildingBlock(p, B.id);
    return `<button class="tileB${lv ? " own" : " off"}${can ? " dot" : ""}" data-act="pop" data-id="build:${B.id}">${ic(BUILD_ICON[B.id])}<b>${esc(B.name)}</b>${pips(lv, B.levels.length)}${next ? costHtml(next.cost, p.res) : `<span class="cost">${ic("check")}</span>`}</button>`;
  }).join("")}</div>`;
}

const buildPop: PopRender = (p, _ui, id) => {
  const B = BUILDINGS.find((b) => b.id === id);
  if (!B) return null;
  const lv = p.buildings[B.id] ?? 0, next = B.levels[lv], why = buildingBlock(p, B.id);
  return {
    pic: ic(BUILD_ICON[B.id]), title: B.name, sub: pips(lv, B.levels.length),
    body: `<ul class="lvls">${B.levels.map((L, i) => `<li class="${i < lv ? "on" : i === lv ? "next" : ""}">${ic(i < lv ? "check" : i === lv ? "up" : "lock")}<span>${esc(L.desc)}</span></li>`).join("")}</ul>`,
    foot: next ? `${costHtml(next.cost, p.res)}${whyHtml(why)}<button class="pri" data-act="build" data-id="${B.id}" ${why ? "disabled" : ""}>${ic("up")}${lv ? "Nâng cấp" : "Xây"}</button>` : `<span class="badge">Cấp cao nhất</span>`,
  };
};

// ---------------- quán rượu ----------------

/** Phần kinh nghiệm đã có tới cấp kế (0..1). */
function crewFrac(p: Profile, id: string): number {
  const lv = officerLevel(p, id), from = CREW.need[lv - 2] ?? 0, to = CREW.need[lv - 1];
  return to === undefined ? 1 : Math.max(0, Math.min(1, ((p.crewXp[id] ?? 0) - from) / (to - from)));
}

export function tavernPage(p: Profile): string {
  const slots = crewSlots(p), max = BUILDINGS.find((b) => b.id === "tavern")!.levels.length;
  const seats = Array.from({ length: max }, (_, i) => `<i class="seat${i >= slots ? " lock" : ""}">${i < p.crew.length ? officerFace(p.crew[i]!) : ic(i < slots ? "seat" : "lock")}</i>`).join("");
  const cards = OFFICERS.map((o) => {
    const own = p.officers.includes(o.id), on = p.crew.includes(o.id), lv = officerLevel(p, o.id), dot = own ? !promoteBlock(p, o.id) : canAfford(p, o.cost);
    const pic = own ? ring(crewFrac(p, o.id), `<span class="portrait">${officerFace(o.id)}</span>`) : `<span class="portrait">${officerFace(o.id)}</span>`;
    return `<button class="offC${on ? " on" : own ? "" : " off"}${dot ? " dot" : ""}" data-act="pop" data-id="officer:${o.id}" aria-label="${esc(o.name)}">${pic}<span class="offR">${modChips(officerMods(o, lv))}${own ? pips(lv, CREW.max) : ""}${on ? `<i class="badge">Trên tàu</i>` : own ? `<i class="badge dimB">Ở quán</i>` : costHtml(o.cost, p.res)}</span></button>`;
  }).join("");
  return `<div class="tavern"><button class="offC seats" data-act="pop" data-id="build:tavern" aria-label="Chỗ trên tàu: ${p.crew.length} trên ${slots}"><span class="seatR">${seats}</span><b>${p.crew.length}/${slots}</b></button>${cards}</div>`;
}

const officerPop: PopRender = (p, _ui, id) => {
  const o = officer(id);
  if (!o) return null;
  const own = p.officers.includes(id), on = p.crew.includes(id), full = !on && p.crew.length >= crewSlots(p), lv = officerLevel(p, id), top = lv >= CREW.max, why = promoteBlock(p, id);
  // cặp ăn ý: tên người kia và chỉ số cộng thêm, sáng lên khi cả hai cùng ở trên tàu
  const pairs = CREW_PAIRS.filter((P) => P.a === id || P.b === id).map((P) => {
    const mate = P.a === id ? P.b : P.a, live = on && p.crew.includes(mate);
    return `<span class="pairT${live ? " on" : ""}"><span class="portrait">${officerFace(mate)}</span>${modChips(P.mods)}</span>`;
  }).join("");
  return {
    cls: "wide", pic: `<span class="portrait">${officerFace(id)}</span>`, title: o.name, sub: `<span class="gold">${esc(o.role)}</span>${own ? ` ${pips(lv, CREW.max)}` : ""}`,
    body: `${chips(modChips(officerMods(o, lv), "main"), own && !top ? `<span class="nx" title="Cấp ${lv + 1}">${ic("up")}</span>${modChips(officerMods(o, lv + 1))}` : "")}<p class="ax">${ic(o.talent.icon)}<span><b class="gold">${esc(o.talent.name)}:</b> ${esc(o.talent.desc(lv))}</span></p>
      <div class="pairs"><small>Ăn ý</small>${pairs}</div>${own && !top ? `<div class="meterL"><div class="meter pt"><b style="width:${crewFrac(p, id) * 100}%"></b></div><b>${p.crewXp[id] ?? 0}/${CREW.need[lv - 1]}</b></div>` : ""}`,
    foot: own
      ? `${full ? whyHtml("Hết chỗ: nâng Quán rượu hoặc cho người khác nghỉ") : ""}<button class="${on ? "" : "pri"}" data-act="crew" data-id="${id}" ${full ? "disabled" : ""}>${on ? "Cho ở lại quán" : `${ic("ship")}Đưa lên tàu`}</button>${top ? `<span class="badge">Cấp cao nhất</span>` : `${costHtml(CREW.cost[lv - 1]!, p.res)}<button class="${why ? "" : "pri"}" data-act="promote" data-id="${id}" ${why ? "disabled" : ""}>${ic("up")}Thăng cấp</button>`}`
      : `${costHtml(o.cost, p.res)}<button class="pri" data-act="hire" data-id="${id}" ${canAfford(p, o.cost) ? "" : "disabled"}>Thuê</button>`,
  };
};

export const WORK_POPS: Record<string, PopRender> = { weapon: weaponPop, build: buildPop, officer: officerPop };
