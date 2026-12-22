import { canAfford, equipOf, featureOpen, knownWeapons, levelBlock, nextBuild, shipAt, shipBlock, shipLevel, shipMods, type Profile } from "../../core/profile";
import { skinOwned } from "../../core/meta";
import { DRONES } from "../../data/drones";
import { branchOf, EVOLVE } from "../../data/evolve";
import { ACHIEVEMENTS, SKINS } from "../../data/meta";
import { SHIP_LEVELS, SHIP_MAX_LEVEL } from "../../data/progression";
import { PLAYER_SHIPS, SHIPS, SKILL_INFO } from "../../data/ships";
import type { HardpointDef, WeaponDef } from "../../data/types";
import { ULT_INFO } from "../../data/ultimates";
import { WEAPONS } from "../../data/weapons";
import { shipOutline, shipTopColor } from "../../render/ships";
import { artImg } from "../itemArt";
import { bars, chip, chips, costHtml, esc, ic, modChips, pips, STATUS_ICON } from "../kit";
import { shipArtHtml, shipArtName } from "../shipArt";
import type { HubUi, PopRender } from "./types";

// Xưởng tàu: một con tàu lớn ở giữa, bốn tàu để chọn, chỉ số bằng vạch. Kỹ năng, ổ vũ khí, trang phục, drone, tiến hóa mở thành cửa sổ.

const PASSIVE_ICON: Record<string, string> = { lightLoad: "rope", crowdFire: "reload", longRange: "spyglass", steadyHold: "lockHold" };
const STAT_ROWS = [["speed", "Tốc độ"], ["heart", "Máu"], ["powder", "Hỏa lực"], ["reload", "Tốc độ bắn"], ["chest", "Khoang hàng"]] as const;

/** Thang 1..5 của năm chỉ số trên bốn tàu người chơi. */
function ratings(id: string): number[] {
  const raw = (k: string): number[] => {
    const S = SHIPS[k]!;
    return [S.maxSpeed, S.maxHp, 1 + (S.mods?.damage ?? 0), 1 + (S.mods?.reload ?? 0), S.cargoCapacity];
  };
  const all = PLAYER_SHIPS.map(raw);
  return raw(id).map((v, k) => {
    const col = all.map((r) => r[k]!), lo = Math.min(...col), hi = Math.max(...col);
    return hi === lo ? 3 : 1 + Math.round(((v - lo) / (hi - lo)) * 4);
  });
}

export const statRows = (id: string): string => {
  const r = ratings(id);
  return STAT_ROWS.map(([i, n], k) => `<span class="srow" title="${n}">${ic(i)}${bars(r[k]!)}</span>`).join("");
};

/** Ba nút tròn: nội tại, kỹ năng riêng, tuyệt kỹ (chạm để đọc). */
export function skillRow(id: string, level: number, branch: string): string {
  const S = shipAt(id, level, branch), sk = SKILL_INFO[S.skill ?? "focusVolley"], U = ULT_INFO[S.ultimate!];
  const b = (k: string, icon: string, name: string): string => `<button class="skB k-${k}" data-act="pop" data-id="skill:${id}/${k}" aria-label="${esc(name)}">${ic(icon)}</button>`;
  return `<div class="skRow">${b("passive", PASSIVE_ICON[S.passive ?? ""] ?? "info", "Nội tại")}${b("sig", sk.icon, sk.name)}${b("ult", U.icon, U.name)}</div>`;
}

/** Dải bốn tàu để chọn. */
export function shipPicks(p: Profile | null, cur: string): string {
  return `<div class="picks" role="tablist">${PLAYER_SHIPS.map((id) => {
    const lv = p ? shipLevel(p, id) : 1, can = p ? (lv ? !levelBlock(p, id) : !shipBlock(p, id)) : false;
    return `<button role="tab" data-act="viewShip" data-id="${id}" aria-selected="${id === cur}" class="${id === cur ? "on" : ""}${lv ? "" : " lock"}${can ? " dot" : ""}" aria-label="${esc(SHIPS[id]!.name)}">${ic(`s_${id}`)}${p?.ship === id ? `<i class="mk">${ic("check")}</i>` : ""}${lv ? "" : `<i class="mk">${ic("lock")}</i>`}</button>`;
  }).join("")}</div>`;
}

export function shipsPage(p: Profile, ui: HubUi): string {
  const id = ui.ship || p.ship, lv = shipLevel(p, id), own = lv > 0, br = p.ships[id]?.branch ?? "";
  const S = shipAt(id, Math.max(1, lv), br);
  const tool = (what: string, icon: string, name: string, dot = false): string => `<button class="tool${dot ? " dot" : ""}" data-act="pop" data-id="${what}" aria-label="${name}" title="${name}">${ic(icon)}</button>`;
  const nextDrone = DRONES.levels[p.drones];
  const tools = own
    ? `<div class="tools">${tool(`slots:${id}`, "slotW", "Lắp vũ khí")}${tool("skins:", "palette", "Trang phục")}${featureOpen(p, "drones") ? tool("drones:", "drone", "Drone hộ tống", !!nextDrone && canAfford(p, nextDrone.cost)) : ""}</div>`
    : "";
  let act = "";
  if (!own) {
    const nb = nextBuild(p), why = shipBlock(p, id);
    act = nb ? `${costHtml(nb.cost, p.res)}${whyHtml(why)}<button class="pri" data-act="buyShip" data-id="${id}" ${why ? "disabled" : ""}>${ic("hammer")}Đóng tàu</button>` : "";
  } else {
    if (lv < SHIP_MAX_LEVEL) {
      const why = levelBlock(p, id), evo = lv === EVOLVE.level - 1;
      act = `${costHtml(SHIP_LEVELS[lv - 1]!.cost, p.res)}${whyHtml(why)}`;
      act += evo
        ? `<button class="pri${why ? "" : " glow"}" data-act="pop" data-id="evolve:${id}">${ic("up")}Tiến hóa</button>`
        : `<button class="pri" data-act="level" data-id="${id}" ${why ? "disabled" : ""}>${ic("up")}Cấp ${lv + 1}</button>`;
    }
  }
  return `<div class="yard"><div class="hero${own ? "" : " off"}">${shipArtHtml(id, Math.max(1, lv), own ? p.meta.skins.on : "base", br, true)}
      <button class="heroName" data-act="pop" data-id="ship:${id}"><b>${esc(S.name)}${ic("info")}</b>${own ? pips(lv, SHIP_MAX_LEVEL) : ic("lock")}</button>${tools}${shipPicks(p, id)}</div>
    <div class="side"><button class="stats5" data-act="pop" data-id="ship:${id}" aria-label="Chi tiết tàu">${statRows(id)}</button>${skillRow(id, Math.max(1, lv), br)}<div class="buy">${act}</div></div></div>`;
}

/** Lý do chưa làm được (thiếu tài nguyên thì giá đã tô đỏ, khỏi nhắc). */
export const whyHtml = (why: string | null): string => (why && why !== "Chưa đủ tài nguyên" ? `<span class="why">${ic("lock")}${esc(why)}</span>` : "");

// ---------------- vũ khí ----------------

const POS_NAME: Record<HardpointDef["position"], string> = { bow: "mũi", deck: "giữa", port: "mạn trái", starboard: "mạn phải", stern: "đuôi" };
/** Cỡ ổ: ổ giữa thân là ổ lớn (L), mũi, đuôi và hai mạn là ổ nhỏ (S). */
const slotSize = (h: HardpointDef): "S" | "L" => (h.position === "deck" ? "L" : "S");

function hpName(h: HardpointDef): string {
  const n = Number(h.id.replace(/\D/g, "")) + 1;
  return h.position === "bow" ? "Mũi" : h.position === "stern" ? "Đuôi" : h.position === "deck" ? "Boong" : h.position === "port" ? `Mạn trái ${n}` : `Mạn phải ${n}`;
}

export function weaponChips(W: WeaponDef): string {
  const st = W.status ? STATUS_ICON[W.status.type] : undefined;
  return chips(
    chip("powder", W.count > 1 ? `${W.damage}×${W.count}` : W.damage, "sát thương mỗi phát"), chip("spyglass", String(W.range).replace(".", ","), "tầm bắn"), chip("reload", `${String(W.cooldown).replace(".", ",")}s`, "thời gian nạp"),
    W.armorPen >= 15 ? chip("planks", `−${W.armorPen}`, "xuyên giáp") : "", W.aoe ? chip("boom", String(W.aoe).replace(".", ","), "bán kính nổ lan") : "", st ? chip(st[0], `${Math.round(W.status!.chance * 100)}%`, st[1]) : "",
  );
}

/** Ổ lắp được, viết gọn: "mũi, mạn". */
export const allowedText = (W: WeaponDef): string => [...new Set(W.allowed.map((a) => (a === "port" || a === "starboard" ? "mạn" : POS_NAME[a])))].join(", ");

/** Sơ đồ ổ nhìn từ trên (mũi lên trên): bấm một ổ rồi bấm vũ khí để lắp. */
const slotsPop: PopRender = (p, ui, id) => {
  const S = shipAt(id, Math.max(1, shipLevel(p, id)), p.ships[id]?.branch);
  const eq = equipOf(p, id), sel = S.hardpoints.find((h) => h.id === ui.slot) ?? S.hardpoints[0]!;
  const X = (x: number): number => ((x + 1.8) / 3.6) * 100, Y = (z: number): number => ((2.8 - z) / 5.6) * 100;
  const col = `#${shipTopColor(S.model).toString(16).padStart(6, "0")}`;
  const paths = shipOutline(S.model).map((poly) => `<path d="M${poly.map(([x, z]) => `${(-x).toFixed(2)},${(-z).toFixed(2)}`).join("L")}Z" fill="${col}" stroke="#0b0e22" stroke-width="0.06"/>`).join("");
  const pins = S.hardpoints
    .map((h) => {
      const w = eq[h.id];
      return `<button class="slotPin${h.id === sel.id ? " on" : ""}${w ? "" : " empty"}${slotSize(h) === "L" ? " L" : ""}" data-act="slot" data-id="${h.id}" style="left:${X(h.offset[0]).toFixed(1)}%;top:${Y(h.offset[1]).toFixed(1)}%" aria-label="${esc(hpName(h))}${w ? `: ${esc(WEAPONS[w]!.name)}` : ""}">${w ? ic(`w_${w}`) : ""}</button>`;
    })
    .join("");
  const cur = eq[sel.id], W = cur ? WEAPONS[cur]! : undefined;
  const opts = knownWeapons(p).filter((w) => WEAPONS[w]!.allowed.includes(sel.position));
  const tiles = opts.map((w) => `<button class="wt r-${WEAPONS[w]!.rarity}${w === cur ? " on" : ""}" data-act="equip" data-id="${sel.id}" value="${w}" aria-label="${esc(WEAPONS[w]!.name)}" title="${esc(WEAPONS[w]!.name)}">${ic(`w_${w}`)}</button>`).join("");
  return {
    pic: "", title: `${S.name}: lắp vũ khí`, cls: "wide slotsPop",
    body: `<div class="slotEd"><div class="slotMap"><svg viewBox="-1.8 -2.8 3.6 5.6" aria-hidden="true">${paths}</svg>${pins}</div>
      <div class="slotSide"><small>${esc(hpName(sel))} · ${sel.arcDeg >= 360 ? "bắn mọi hướng" : `góc ${sel.arcDeg}°`}</small><div class="wts">${tiles}</div>${W ? `<div class="wNow"><b class="gold">${esc(W.name)}</b>${weaponChips(W)}<p>${esc(W.desc)}</p></div>` : ""}</div></div>`,
  };
};

// ---------------- chi tiết tàu, kỹ năng ----------------

const shipPop: PopRender = (p, _ui, id) => {
  const lv = shipLevel(p, id), own = lv > 0, L = Math.max(1, lv), br = p.ships[id]?.branch ?? "", S = shipAt(id, L, br), M = shipMods(id, L, br).mods;
  const hp = Math.round(S.maxHp * (1 + M.maxHp)), sh = Math.round((S.shield ?? 0) * (1 + M.shield) * (1 + M.maxHp));
  let next = "";
  if (own && lv < SHIP_MAX_LEVEL && lv !== EVOLVE.level - 1) {
    const A = shipMods(id, lv, br), B = shipMods(id, lv + 1, br), d = Object.fromEntries((Object.keys(B.mods) as (keyof typeof B.mods)[]).map((k) => [k, B.mods[k] - A.mods[k]]));
    const slots = shipAt(id, lv + 1).hardpoints.length - shipAt(id, lv).hardpoints.length;
    next = `<div class="nextL"><small>Cấp ${lv + 1}</small>${chips(modChips(d, "good"), B.armorPct > A.armorPct ? chip("planks", `+${Math.round((B.armorPct - A.armorPct) * 100)}%`, "giáp", "good") : "", slots ? chip("slotW", `+${slots}`, "ổ vũ khí", "good") : "")}</div>`;
  }
  const other = br ? branchOf(id, br === "a" ? "b" : "a")! : null;
  return {
    pic: artImg(shipArtName(id, L, own ? p.meta.skins.on : "base", br)), title: S.name, sub: `<span class="gold">${esc(S.role ?? "")}</span>`, cls: "wide",
    body: `<p>${esc(S.desc ?? "")}</p>${chips(chip("heart", hp, "máu"), chip("shield", sh, "khiên năng lượng"), chip("planks", S.armor, "giáp"), chip("speed", (S.maxSpeed * (1 + M.speed)).toFixed(1).replace(".", ","), "tốc độ"), chip("chest", S.cargoCapacity + Math.round(M.cargo), "ô hàng"), chip("slotW", S.hardpoints.length, "ổ vũ khí"))}${next}`,
    foot: other ? `<small>Đổi sang ${esc(other.name)}</small>${costHtml(EVOLVE.respec, p.res)}<button data-act="respec" data-id="${id}" ${canAfford(p, EVOLVE.respec) ? "" : "disabled"}>${ic("swap")}Đổi hướng</button>` : "",
  };
};

/** id = "tàu/passive|sig|ult". Dùng cả ở màn chọn tàu đầu (chưa có tàu nào). */
export const skillPop: PopRender = (p, _ui, id) => {
  const [ship, k] = id.split("/") as [string, string], S = shipAt(ship, Math.max(1, shipLevel(p, ship)), p.ships[ship]?.branch ?? "");
  if (k === "passive") return { pic: ic(PASSIVE_ICON[S.passive ?? ""] ?? "info"), title: "Nội tại", sub: esc(S.name), body: `<p>${esc(S.passiveDesc ?? "")}</p>` };
  if (k === "ult") {
    const U = ULT_INFO[S.ultimate!];
    return { pic: ic(U.icon), title: U.name, sub: "Tuyệt kỹ, nạp bằng sát thương gây ra", body: `<p>${esc(U.desc)}</p>` };
  }
  const sk = SKILL_INFO[S.skill ?? "focusVolley"];
  return { pic: ic(sk.icon), title: sk.name, sub: "Kỹ năng riêng của tàu", body: `<p>${esc(sk.desc)}</p>` };
};

// ---------------- tiến hóa, trang phục, drone ----------------

const evolvePop: PopRender = (p, ui, id) => {
  if (shipLevel(p, id) !== EVOLVE.level - 1) return null;
  const why = levelBlock(p, id), B = branchOf(id, ui.evo)!, sk = SKILL_INFO[B.skill];
  const cards = (["a", "b"] as const)
    .map((b) => {
      const X = branchOf(id, b)!;
      return `<button class="evoC${b === ui.evo ? " on" : ""}" data-act="evoPick" data-id="${b}">${artImg(shipArtName(id, EVOLVE.level, p.meta.skins.on, b))}<b>${esc(X.name)}</b><small>${esc(X.role)}</small></button>`;
    })
    .join("");
  return {
    pic: "", title: "Chọn hướng tiến hóa", cls: "wide",
    body: `<div class="evos">${cards}</div><div class="evoSk">${ic(sk.icon)}<p><b class="gold">${esc(sk.name)}:</b> ${esc(sk.desc)}</p></div>${chips(modChips(B.start, "good"), B.start.armorPct ? chip("planks", `+${Math.round(B.start.armorPct * 100)}%`, "giáp", "good") : "", B.shield ? chip("shield", `+${Math.round(B.shield * 100)}%`, "khiên", "good") : "")}`,
    foot: `${costHtml(SHIP_LEVELS[EVOLVE.level - 2]!.cost, p.res)}${whyHtml(why)}<button class="pri" data-act="evolve" data-id="${id}" value="${ui.evo}" ${why ? "disabled" : ""}>${ic("up")}${esc(B.name)}</button>`,
  };
};

const skinsPop: PopRender = (p, ui) => {
  const M = p.meta, ship = p.ships[ui.ship] ? ui.ship : p.ship, br = p.ships[ship]?.branch, sel = SKINS.find((s) => s.id === (ui.skin || M.skins.on)) ?? SKINS[0]!;
  const tiles = SKINS.map((S) => {
    const own = skinOwned(M, S.id), on = M.skins.on === S.id;
    return `<button class="skinT${sel.id === S.id ? " on" : ""}${own ? "" : " lock"}" data-act="skinPick" data-id="${S.id}" aria-label="${esc(S.name)}" title="${esc(S.name)}">${artImg(shipArtName(ship, S.id === "base" ? Math.max(1, shipLevel(p, ship)) : 4, S.id, br))}${on ? `<i class="mk">${ic("check")}</i>` : own ? "" : `<i class="mk">${ic("lock")}</i>`}</button>`;
  }).join("");
  const own = skinOwned(M, sel.id), A = sel.ach ? ACHIEVEMENTS.find((a) => a.id === sel.ach) : undefined;
  return {
    pic: "", title: "Trang phục", sub: `<span class="gold">${esc(sel.name)}</span>`, cls: "wide", body: `<div class="skinG">${tiles}</div>`,
    foot: own ? "" : sel.price ? `${costHtml(sel.price, p.res)}<button class="pri" data-act="buySkin" data-id="${sel.id}" ${canAfford(p, sel.price) ? "" : "disabled"}>Mua</button>` : `<span class="why">${ic("trophy")}Mở bằng thành tựu ${esc(A?.name ?? "")}: ${esc(A?.desc ?? "")}</span>`,
  };
};

const dronesPop: PopRender = (p) => {
  const cur = DRONES.levels[p.drones - 1], next = DRONES.levels[p.drones];
  const row = (L: (typeof DRONES.levels)[number], cls = ""): string => chip("drone", L.count, "số drone", cls) + chip("powder", L.damage, "sát thương mỗi phát", cls);
  return {
    pic: ic("drone"), title: "Drone hộ tống", sub: pips(p.drones, DRONES.levels.length),
    body: `<p>Bay theo tàu, bắn phụ và tự gắp hàng trôi về khoang.</p>${cur ? chips(row(cur)) : ""}${next ? `<div class="nextL"><small>Cấp ${p.drones + 1}</small>${chips(row(next, "good"))}</div>` : ""}`,
    foot: next ? `${costHtml(next.cost, p.res)}<button class="pri" data-act="drones" ${canAfford(p, next.cost) ? "" : "disabled"}>${ic("up")}${p.drones ? "Nâng cấp" : "Mua drone"}</button>` : `<span class="badge">Cấp cao nhất</span>`,
  };
};

export const YARD_POPS: Record<string, PopRender> = { ship: shipPop, skill: skillPop, slots: slotsPop, evolve: evolvePop, skins: skinsPop, drones: dronesPop };
