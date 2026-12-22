import { dungeonPower, dungeonRunsLeft, featureOpen, loadoutFromProfile, progressTier, shipLevel, type Profile, type RunReport } from "../../core/profile";
import { marketGift } from "../../core/meta";
import { combatPower } from "../../core/power";
import { AFFIXES, type AffixId } from "../../data/affixes";
import { GEAR_SETS, RARITIES } from "../../data/gear";
import { HAZARD_INFO, type HazardId } from "../../data/hazards";
import { MARKET, OFFER_POOL } from "../../data/market";
import { ENDLESS } from "../../data/meta";
import { KIND_INFO, stageById, type StageKind } from "../../data/stages";
import { ARENA, arenaCrew, DUNGEON_REWARD, DUNGEON_RUNS, DUNGEONS, HUNT_REWARDS, HUNT_TIERS, HUNTS, TOWER_FLOORS, towerAffixes, towerGear, towerReward } from "../../data/trials";
import { featureLevel } from "../../data/unlocks";
import type { GameState } from "../../core/state";
import { ART, type ArtName } from "../art";
import { artImg, CHEST_ART } from "../itemArt";
import { adIcon, chip, chips, costHtml, esc, ic, pips, RES_ICON, RES_NAME, short } from "../kit";
import { shipArtHtml, shipArtName } from "../shipArt";
import type { PopRender } from "./types";

// Thử thách (vô tận, phó bản ngày, Tháp Vực Thẳm, săn boss, đấu trường) và Chợ trạm. Chỉ dựng HTML từ hồ sơ; nút mang data-act,
// HubScreen chuyển thành lệnh hồ sơ hoặc mở trận. Mỗi tab vừa một màn hình; mô tả nằm trong cửa sổ chi tiết.

export type TrialTab = "endless" | "dungeon" | "tower" | "bosshunt" | "arena";
export const TRIAL_TABS: { id: TrialTab; name: string; icon: string; text: string }[] = [
  { id: "endless", name: "Vô tận", icon: "infinity", text: "Địch kéo tới không ngừng và mạnh dần. Có kỷ lục riêng và bảng xếp hạng tuần." },
  { id: "dungeon", name: "Phó bản ngày", icon: "cave", text: "Hai phó bản, mỗi ngày hai lượt: bắn đoàn tàu vàng, sống sót trong xưởng đúc." },
  { id: "tower", name: "Tháp Vực Thẳm", icon: "tower", text: "Một trăm tầng, mỗi năm tầng một boss. Thua đánh lại thoải mái." },
  { id: "bosshunt", name: "Săn boss", icon: "skull", text: "Săn lại các boss đã hạ ở ba độ khó, rơi trang bị theo bộ." },
  { id: "arena", name: "Đấu trường", icon: "swords", text: "Đấu tay đôi với một trăm băng cướp, leo hạng nhận thưởng mỗi ngày." },
];

export const HAZARD_ICON: Record<HazardId, string> = { meteors: "ultMeteor", storm: "shock", nebula: "cloud", gravity: "ultHole" };
export const KIND_ICON: Record<StageKind, string> = { raid: "crate", fleet: "foe", chase: "coin", fort: "tower", boss: "skull", goldrush: "coin", duel: "swords", endless: "infinity" };
const AFFIX_ICON: Record<AffixId, string> = { swift: "speed", armored: "planks", fierce: "fire", volatile: "boom", regen: "regen", shielded: "shield" };

const art = (n: string, cls = ""): string => (n in ART ? artImg(n as ArtName, cls) : "");

/** Lực chiến gợi ý: xanh nếu đủ, vàng nếu gần đủ, đỏ nếu thiếu nhiều. */
export function powerChip(p: Profile, need: number): string {
  const pw = combatPower(loadoutFromProfile(p));
  return chip("pow", short(need), `Lực chiến gợi ý ${need}, của bạn ${pw}`, pw >= need ? "okc" : pw >= need * 0.8 ? "gold" : "noc");
}

/** Tab nào đang có việc: còn lượt phó bản, còn lần săn có thưởng, thưởng đấu trường chưa nhận. */
export function trialDots(p: Profile): Record<TrialTab, boolean> {
  const T = p.meta.trials;
  return {
    endless: false,
    dungeon: featureOpen(p, "dungeon") && DUNGEONS.some((d) => dungeonRunsLeft(p, d.id) > 0),
    tower: false,
    bosshunt: featureOpen(p, "bosshunt") && T.hunts < HUNT_REWARDS && HUNTS.some((h) => (p.campaign.stars[h.after] ?? 0) > 0),
    arena: featureOpen(p, "arena") && (T.fights < ARENA.fights || (!T.arenaClaimed && T.rank <= ARENA.crews)),
  };
}

const tabLevel = (t: TrialTab): number => (t === "endless" ? ENDLESS.unlock : featureLevel(t));
export const trialOpen = (p: Profile, t: TrialTab): boolean => p.captain.level >= tabLevel(t);

/** Trang khóa: ổ khóa, cấp mở, một câu. */
export const lockPage = (icon: string, level: number, text: string): string => `<div class="lockP">${ic(icon)}<b>${ic("lock")} Cấp ${level}</b><p>${esc(text)}</p></div>`;

export function trialPage(p: Profile, tab: TrialTab): string {
  const T = TRIAL_TABS.find((t) => t.id === tab)!;
  if (!trialOpen(p, tab)) return lockPage(T.icon, tabLevel(tab), T.text);
  return tab === "endless" ? endlessHtml(p) : tab === "dungeon" ? dungeonHtml(p) : tab === "tower" ? towerHtml(p) : tab === "bosshunt" ? huntHtml(p) : arenaHtml(p);
}

// ---------------- vô tận ----------------

function endlessHtml(p: Profile): string {
  const E = p.meta.endless, br = p.ships[p.ship]?.branch ?? "", lv = Math.max(1, shipLevel(p, p.ship));
  return `<div class="endl"><div class="hero">${shipArtHtml(p.ship, lv, p.meta.skins.on, br, true)}<div class="recs">${chip("trophy", short(E.best), "kỷ lục điểm", "gold")}${chip("foe", E.wave, "đợt xa nhất")}</div><button class="pri glow play" data-act="playEndless">${ic("rocket")}Xuất kích</button></div>
    <div class="lbW"><div class="lbTop">${ic("trophy")}${ic("calendar")}<button class="chip" data-act="pop" data-id="name:" aria-label="Đổi tên trên bảng"><b>${esc(p.meta.name || `Thuyền trưởng ${p.id.slice(-4)}`)}</b>${ic("pencil")}</button></div><div id="lbBox" class="lb"><p class="note">Đang tải…</p></div></div></div>`;
}

const namePop: PopRender = (p) => ({
  pic: ic("pencil"), title: "Tên trên bảng xếp hạng", body: `<input id="lbName" maxlength="16" value="${esc(p.meta.name)}" aria-label="Tên trên bảng xếp hạng" autocomplete="off">`,
  foot: `<button class="pri" data-act="setName">${ic("check")}Lưu</button>`,
});

// ---------------- phó bản ngày ----------------

function dungeonHtml(p: Profile): string {
  const power = dungeonPower(p);
  return `<div class="tiles t2">${DUNGEONS.map((D) => {
    const left = dungeonRunsLeft(p, D.id), extra = (p.meta.trials.extra[D.id] ?? 0) === 0;
    const best = D.id === "gold" ? DUNGEON_REWARD.gold(power, 99999) : DUNGEON_REWARD.forge(power, 5);
    const btn = left > 0
      ? `<button class="pri glow" data-act="playTrial" data-id="dg-${D.id}:${power}">${ic("rocket")}Vào</button>`
      : `<button data-act="extraRun" data-id="${D.id}" ${extra ? "" : "disabled"}>${extra ? `${adIcon(p.noAds)}+1 lượt` : "Hết lượt"}</button>`;
    return `<div class="cardT"><button class="tpic" data-act="pop" data-id="dungeon:${D.id}" aria-label="${esc(D.name)}">${art(D.id === "gold" ? "t-convoy" : "b-forge")}<i class="more">${ic("info")}</i></button><b class="tn">${esc(D.name)}</b><div class="tline">${costHtml(best)}${D.id === "forge" ? ic("gear") : ""}</div><div class="tline">${powerChip(p, power)}${pips(left, Math.max(left, DUNGEON_RUNS), "runs")}</div>${btn}</div>`;
  }).join("")}</div>`;
}

const dungeonPop: PopRender = (_p, _ui, id) => {
  const D = DUNGEONS.find((d) => d.id === id);
  return D ? { pic: art(id === "gold" ? "t-convoy" : "b-forge"), title: D.name, body: `<p>${esc(D.desc)}</p><p class="note">Hai lượt mỗi ngày. Độ khó và phần thưởng theo màn xa nhất bạn đang đánh.</p>` } : null;
};

// ---------------- Tháp Vực Thẳm ----------------

const floorKind = (f: number): string => KIND_ICON[stageById(`tw-${f}`)!.kind];
const chestArt = (g: number): ArtName => CHEST_ART[Math.min(2, Math.max(0, g - 2))]!;

function towerHtml(p: Profile): string {
  const best = p.meta.trials.tower, done = best >= TOWER_FLOORS, f = Math.min(TOWER_FLOORS, best + 1), def = stageById(`tw-${f}`)!, g = towerGear(f);
  const af = def.kind === "chase" || def.kind === "fort" ? [] : towerAffixes(f);
  const next: string[] = [];
  for (let k = f + 1; k <= Math.min(TOWER_FLOORS, f + 5); k++) next.push(`<button class="flT${k % 5 ? "" : " boss"}" data-act="pop" data-id="floor:${k}" aria-label="Tầng ${k}"><b>${k}</b>${ic(floorKind(k))}${towerGear(k) !== null ? artImg(chestArt(towerGear(k)!)) : ""}</button>`);
  return `<div class="tower"><div class="twPic">${art("t-tower")}<i class="twMark" style="bottom:${8 + (best / TOWER_FLOORS) * 74}%">${best}</i></div>
    <div class="twInfo"><h3>${done ? "Đỉnh tháp!" : `Tầng ${f}`}</h3><div class="tline">${chip(KIND_ICON[def.kind], esc(def.name.split("· ")[1] ?? KIND_INFO[def.kind].name))}${powerChip(p, def.power)}</div>
      <div class="tline afxs">${af.map((a) => `<button class="afx a-${a}" data-act="pop" data-id="affix:${a}" aria-label="${esc(AFFIXES[a].name)}">${ic(AFFIX_ICON[a])}</button>`).join("")}${def.hazard ? `<button class="afx a-haz" data-act="pop" data-id="hazard:${def.hazard}" aria-label="${esc(HAZARD_INFO[def.hazard].name)}">${ic(HAZARD_ICON[def.hazard])}</button>` : ""}<button class="afx" data-act="pop" data-id="floor:${f}" aria-label="Mẹo và luật">${ic("info")}</button></div>
      <div class="tline">${costHtml(towerReward(f))}${g !== null ? artImg(chestArt(g), "chI") : ""}</div>${done ? `<span class="badge">Đủ 100 tầng</span>` : `<button class="pri glow" data-act="playTrial" data-id="tw-${f}">${ic("up")}Leo tầng ${f}</button>`}</div>
    <div class="flTs">${next.reverse().join("")}</div></div>`;
}

const floorPop: PopRender = (p, _ui, id) => {
  const f = Number(id), def = stageById(`tw-${f}`);
  if (!def) return null;
  const af = def.kind === "chase" || def.kind === "fort" ? [] : towerAffixes(f), g = towerGear(f);
  return {
    pic: ic(KIND_ICON[def.kind]), title: def.name, sub: powerChip(p, def.power),
    body: `<p>${esc(def.tip)}</p>${af.map((a) => `<p class="ax">${ic(AFFIX_ICON[a])}<span><b class="gold">${esc(AFFIXES[a].name)}:</b> ${esc(AFFIXES[a].desc)}</span></p>`).join("")}${def.hazard ? `<p class="ax">${ic(HAZARD_ICON[def.hazard])}<span><b class="gold">${esc(HAZARD_INFO[def.hazard].name)}:</b> ${esc(HAZARD_INFO[def.hazard].desc)}</span></p>` : ""}<div class="rw">${costHtml(towerReward(f))}${g !== null ? `${artImg(chestArt(g), "chI")}<small style="color:${RARITIES[g]!.color}">1 trang bị ${RARITIES[g]!.name}</small>` : ""}</div>`,
  };
};

// ---------------- săn boss ----------------

function huntHtml(p: Profile): string {
  const pw = combatPower(loadoutFromProfile(p));
  return `<div class="huntP"><div class="tline">${chip("gift", `${Math.max(0, HUNT_REWARDS - p.meta.trials.hunts)}/${HUNT_REWARDS}`, "lần thắng có thưởng còn lại hôm nay")}${chip("pow", short(pw), "lực chiến của bạn")}</div><div class="tiles t4">${HUNTS.map((H) => {
    const open = (p.campaign.stars[H.after] ?? 0) > 0, S = GEAR_SETS.find((x) => x.id === H.set)!;
    const tiers = HUNT_TIERS.map((T, i) => `<button class="tier ${pw >= T.power ? "okB" : pw >= T.power * 0.8 ? "midB" : ""}" data-act="playTrial" data-id="bh-${H.boss}-${i}" aria-label="${T.name}, lực chiến ${T.power}">${ic("skull").repeat(i + 1)}<b>${short(T.power)}</b></button>`).join("");
    return `<div class="cardT hunt${open ? "" : " off"}"><button class="tpic" data-act="pop" data-id="hunt:${H.boss}" aria-label="${esc(H.name)}">${art(`boss-${H.boss}`)}<i class="setD" style="--sc:${S.color}">${ic("gear")}</i></button>${open ? tiers : `<span class="lk">${ic("lock")}<b>${H.after}</b></span>`}</div>`;
  }).join("")}</div></div>`;
}

const huntPop: PopRender = (p, _ui, id) => {
  const H = HUNTS.find((h) => h.boss === id);
  if (!H) return null;
  const S = GEAR_SETS.find((x) => x.id === H.set)!, open = (p.campaign.stars[H.after] ?? 0) > 0;
  return {
    pic: art(`boss-${H.boss}`), title: H.name, sub: open ? "" : `${ic("lock")} Thắng màn ${H.after} trước`, color: S.color, cls: "wide",
    body: `<div class="setL" style="--sc:${S.color}"><b>Rơi bộ ${esc(S.name)}</b>${S.bonus.map((b) => `<span class="on">${b.n} món: ${esc(b.desc)}</span>`).join("")}</div><p class="note">Mỗi ngày ${HUNT_REWARDS} lần thắng đầu có thưởng: một món của bộ, vàng, Ngọc Sao.</p>`,
  };
};

// ---------------- đấu trường ----------------

/** Ba đối thủ có thể thách đấu: hạng ngay trên và hai hạng cao hơn. */
export function arenaRivals(rank: number): number[] {
  const step = Math.max(1, Math.round(rank * 0.06));
  return [...new Set([rank - 1, rank - 1 - step, rank - 1 - step * 2].map((r) => Math.max(1, Math.min(ARENA.crews, r))))];
}

function arenaHtml(p: Profile): string {
  const T = p.meta.trials, left = Math.max(0, ARENA.fights - T.fights), ranked = T.rank <= ARENA.crews;
  const cards = (T.rank <= 1 ? [] : arenaRivals(T.rank)).map((r) => {
    const C = arenaCrew(r);
    return `<div class="cardT"><div class="tpic">${artImg(shipArtName(C.ship, Math.min(4, C.level), C.skin, C.branch))}<b class="rk">#${r}</b></div><b class="tn">${esc(C.name)}</b><div class="tline">${powerChip(p, C.power)}</div><button class="pri" data-act="playTrial" data-id="ar-${r}" ${left ? "" : "disabled"}>${ic("swords")}Đấu</button></div>`;
  }).join("");
  const can = ranked && !T.arenaClaimed;
  return `<div class="arenaP"><div class="arTop"><span class="rank">${ic("crown")}<b>${ranked ? `#${T.rank}` : "—"}</b></span><button class="rwB${can ? " can" : ""}" data-act="${can ? "claimArena" : "pop"}" data-id="arena:" aria-label="Thưởng hạng mỗi ngày${can ? ", nhận" : ""}">${artImg(CHEST_ART[ranked && T.rank <= 10 ? 2 : ranked && T.rank <= 60 ? 1 : 0]!)}${T.arenaClaimed ? ic("check") : costHtml(ARENA.daily(ranked ? T.rank : ARENA.crews))}</button><span class="chip" title="lượt đấu còn lại hôm nay">${ic("swords")}${pips(left, ARENA.fights, "runs")}</span><button class="ib" data-act="pop" data-id="arena:" aria-label="Luật đấu trường">${ic("info")}</button></div>
    ${cards ? `<div class="tiles t3">${cards}</div>` : `<div class="none">${ic("crown")}<small>Bạn đứng đầu bảng!</small></div>`}</div>`;
}

const arenaPop: PopRender = (p) => {
  const T = p.meta.trials, ranked = T.rank <= ARENA.crews;
  return { pic: ic("swords"), title: "Đấu trường", sub: ranked ? `Hạng của bạn: ${T.rank}` : "Thắng một trận để vào bảng", body: `<p>Một chọi một, một mạng. Sau ${ARENA.ring.at} giây vòng bão thu hẹp. Đối thủ do máy lái.</p><div class="rw"><small>Mỗi ngày</small>${costHtml(ARENA.daily(ranked ? T.rank : ARENA.crews))}</div>` };
};

const affixPop: PopRender = (_p, _ui, id) => ({ pic: ic(AFFIX_ICON[id as AffixId]), title: AFFIXES[id as AffixId].name, sub: "Tính chất của tàu địch", body: `<p>Địch ${esc(AFFIXES[id as AffixId].desc)}.</p>` });
export const hazardPop: PopRender = (_p, _ui, id) => ({ pic: ic(HAZARD_ICON[id as HazardId]), title: HAZARD_INFO[id as HazardId].name, sub: "Hiểm họa của vùng", body: `<p>${esc(HAZARD_INFO[id as HazardId].desc)}.</p>` });

// ---------------- chợ ----------------

const GIVE_ART: Record<string, [ArtName, number]> = { gear1: ["g-hull-wood", 1], gear2: ["g-cannon-iron", 2], gear3: ["g-sail-skull", 3], gear4: ["g-cannon-storm", 4] };

function offer(p: Profile, i: number) {
  const o = p.meta.market.stock[i]!, gift = o.id === "gift", D = OFFER_POOL.find((x) => x.id === o.id);
  const { gear, ...res } = gift ? { ...marketGift(p.meta, o.k), gear: undefined } : D!.give(o.k);
  const price = gift ? {} : D!.price(o.k), can = Object.entries(price).every(([k, v]) => p.res[k as keyof Profile["res"]] >= (v ?? 0));
  const [k, n] = (Object.entries(res)[0] ?? ["gold", 0]) as [keyof typeof RES_ICON, number];
  const g = GIVE_ART[o.id];
  return { o, gift, name: gift ? "Quà hôm nay" : D!.name, gear, price, can, color: g ? RARITIES[g[1]]!.color : undefined, pic: g ? artImg(g[0]) : ic(RES_ICON[k]), amount: g ? "" : short(n), what: g ? `Một món trang bị phẩm chất ${RARITIES[g[1]]!.name}, ô ngẫu nhiên.` : `${n.toLocaleString("vi-VN")} ${RES_NAME[k]}.` };
}

export function marketPage(p: Profile): string {
  const M = p.meta.market;
  const cards = M.stock.map((_, i) => {
    const O = offer(p, i), done = O.o.sold;
    return `<div class="offT${done ? " got" : ""}${O.gift && !done ? " can" : ""}"${O.color ? ` style="--rc:${O.color}"` : ""}><button class="offPic" data-act="pop" data-id="offer:${i}" aria-label="${esc(O.name)}">${O.pic}${O.amount ? `<b>${O.amount}</b>` : ""}</button><button class="${O.gift && !done ? "pri glow" : ""}" data-act="marketBuy" data-id="${i}" ${done || !O.can ? "disabled" : ""} aria-label="${done ? "Đã mua" : `Mua ${esc(O.name)}`}">${done ? ic("check") : O.gift ? "Nhận" : costHtml(O.price, p.res)}</button></div>`;
  }).join("");
  return `<div class="market"><div class="offs">${cards}</div><div class="tline mkB">${M.ads < MARKET.adRefresh ? `<button data-act="marketAd">${ic("replay")}${adIcon(p.noAds) || "Miễn phí"}</button>` : ""}<button data-act="marketRefresh" ${p.res.rubies >= MARKET.refreshRubies ? "" : "disabled"} aria-label="Làm mới hàng">${ic("replay")}${costHtml({ rubies: MARKET.refreshRubies }, p.res)}</button><span class="chip" title="Hàng đổi mỗi ngày">${ic("calendar")}<b>mỗi ngày</b></span></div></div>`;
}

const offerPop: PopRender = (p, _ui, id) => {
  if (!p.meta.market.stock[Number(id)]) return null;
  const O = offer(p, Number(id));
  return {
    pic: O.pic, color: O.color, title: O.name, sub: `Giá theo chương ${progressTier(p)}`, body: `<p>${esc(O.what)}</p>`,
    foot: O.o.sold ? `<span class="badge">${O.gift ? "Đã nhận" : "Đã mua"}</span>` : `${O.gift ? "" : costHtml(O.price, p.res)}<button class="pri" data-act="marketBuy" data-id="${id}" ${O.can ? "" : "disabled"}>${O.gift ? "Nhận" : "Mua"}</button>`,
  };
};

export const TRIAL_POPS: Record<string, PopRender> = { name: namePop, dungeon: dungeonPop, floor: floorPop, hunt: huntPop, arena: arenaPop, affix: affixPop, hazard: hazardPop, offer: offerPop };

// ---------------- kết quả trận thử thách ----------------

/** Dòng riêng của trận thử thách trên bảng kết quả: sát thương, số đợt, hạng mới. */
export function trialEndLine(state: GameState, rankBefore: number, rankNow: number): string {
  const S = state.stage!, won = S.result === "won", id = S.def.id;
  if (id.startsWith("dg-gold")) return chips(chip("boom", Math.round(S.score).toLocaleString("vi-VN"), "sát thương", "main"));
  if (id.startsWith("dg-forge")) return chips(chip("foe", `${won ? 5 : S.progress}/5`, "số đợt đã qua", "main"));
  if (id.startsWith("ar-") && won) return chips(chip("crown", `${rankBefore <= ARENA.crews && rankNow < rankBefore ? `#${rankBefore} → ` : ""}#${rankNow}`, "hạng đấu trường", "main"));
  return "";
}

/** Thắng mà không có thưởng: nói vì sao. */
export function trialNote(state: GameState, r: RunReport | null): string {
  const S = state.stage!, id = S.def.id, some = Object.values(r?.stage?.reward ?? {}).some((v) => (v ?? 0) > 0);
  return some || S.result !== "won" ? "" : id.startsWith("bh-") ? "Hết lần thắng có thưởng hôm nay" : id.startsWith("tw-") ? "Tầng này đã nhận thưởng" : "";
}
