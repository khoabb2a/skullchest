import { dungeonPower, dungeonRunsLeft, featureOpen, loadoutFromProfile, progressTier, type Profile, type RunReport } from "../core/profile";
import { marketGift, weekChestReady, dayChestReady } from "../core/meta";
import { combatPower } from "../core/power";
import { AFFIXES, type AffixId } from "../data/affixes";
import { GEAR_SETS } from "../data/gear";
import { HAZARD_INFO } from "../data/hazards";
import { MARKET, OFFER_POOL } from "../data/market";
import { ENDLESS, POINTS, WEEKLY_POOL } from "../data/meta";
import type { Cost } from "../data/progression";
import { KIND_INFO, stageById, type StageDef } from "../data/stages";
import { ARENA, arenaCrew, DUNGEON_REWARD, DUNGEONS, HUNT_REWARDS, HUNT_TIERS, HUNTS, TOWER_FLOORS, towerAffixes, towerGear, towerReward } from "../data/trials";
import { featureLevel } from "../data/unlocks";
import type { GameState } from "../core/state";
import { ART, type ArtName } from "./art";
import { artImg, CHEST_ART } from "./itemArt";
import { shipArtName } from "./shipArt";

// Trang Thử thách (phó bản ngày, Tháp Vực Thẳm, săn boss, đấu trường), Chợ trạm và phần tuần của trang Hằng ngày.
// Chỉ dựng HTML từ hồ sơ; nút bấm mang data-act, HubScreen chuyển thành lệnh hồ sơ hoặc mở trận.

export type TrialTab = "endless" | "dungeon" | "tower" | "bosshunt" | "arena";
export const TRIAL_TABS: { id: TrialTab; name: string }[] = [
  { id: "endless", name: "Vô tận" },
  { id: "dungeon", name: "Phó bản" },
  { id: "tower", name: "Tháp" },
  { id: "bosshunt", name: "Săn boss" },
  { id: "arena", name: "Đấu trường" },
];

export interface UiKit {
  esc: (s: string) => string;
  ic: (name: string) => string;
  cost: (c: Cost, have?: Profile["res"]) => string;
}

const art = (n: string, cls: string): string => (n in ART ? artImg(n as ArtName, cls) : "");

/** Lực chiến gợi ý so với của mình: xanh nếu đủ, vàng nếu gần đủ. */
function powerLine(p: Profile, need: number): string {
  const pw = combatPower(loadoutFromProfile(p));
  return `<span class="pwl">Lực chiến ${need} · của bạn <b class="${pw >= need ? "okc" : pw >= need * 0.8 ? "gold" : "noc"}">${pw}</b></span>`;
}

const affixChips = (ids: AffixId[], K: UiKit): string => ids.map((a) => `<span class="afx a-${a}" title="${K.esc(AFFIXES[a].desc)}">${K.esc(AFFIXES[a].name)}: ${K.esc(AFFIXES[a].desc)}</span>`).join("");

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

/** Cấp thuyền trưởng mở tab. */
const tabLevel = (t: TrialTab): number => (t === "endless" ? ENDLESS.unlock : featureLevel(t));
export const trialOpen = (p: Profile, t: TrialTab): boolean => p.captain.level >= tabLevel(t);

/** `endless`: thân tab Vô tận (kỷ lục, bảng xếp hạng) do HubScreen dựng vì cần tải bảng qua mạng. */
export function trialHtml(p: Profile, tab: TrialTab, K: UiKit, endless: string): string {
  const dots = trialDots(p);
  const segs = TRIAL_TABS.map((t) => {
    const open = trialOpen(p, t.id);
    return `<button role="tab" data-act="trialTab" data-id="${t.id}" class="${t.id === tab ? "on" : ""}${open ? "" : " lock"}${dots[t.id] ? " dot" : ""}" aria-selected="${t.id === tab}">${open ? "" : K.ic("lock")}${t.name}</button>`;
  }).join("");
  const body = !trialOpen(p, tab)
    ? `<div class="lockP">${K.ic("lock")}<h3>${TRIAL_TABS.find((t) => t.id === tab)!.name}</h3><p>Mở ở cấp thuyền trưởng ${tabLevel(tab)}. Bạn đang cấp ${p.captain.level}.</p><p class="note">${LOCK_TEXT[tab]}</p></div>`
    : tab === "endless" ? endless : tab === "dungeon" ? dungeonHtml(p, K) : tab === "tower" ? towerHtml(p, K) : tab === "bosshunt" ? huntHtml(p, K) : arenaHtml(p, K);
  return `<div class="segs" role="tablist">${segs}</div>${body}`;
}

const LOCK_TEXT: Record<TrialTab, string> = {
  endless: "Địch kéo tới không ngừng và mạnh dần. Có kỷ lục riêng và bảng xếp hạng tuần.",
  dungeon: "Hai phó bản mỗi ngày: bắn đoàn tàu vàng lấy vàng, sống sót trong xưởng đúc lấy vật liệu.",
  tower: "Một trăm tầng, mỗi năm tầng một boss, mỗi tầng một tính chất. Không giới hạn lượt.",
  bosshunt: "Săn lại các boss đã hạ ở ba độ khó, rơi trang bị theo bộ.",
  arena: "Đấu tay đôi với một trăm băng cướp, leo hạng nhận thưởng mỗi ngày.",
};

// ---------------- phó bản ngày ----------------

function dungeonHtml(p: Profile, K: UiKit): string {
  const power = dungeonPower(p);
  const cards = DUNGEONS.map((D) => {
    const left = dungeonRunsLeft(p, D.id), extra = (p.meta.trials.extra[D.id] ?? 0) === 0;
    const best = D.id === "gold" ? DUNGEON_REWARD.gold(power, 99999) : DUNGEON_REWARD.forge(power, 5);
    const btn = left > 0
      ? `<button class="pri glow" data-act="playTrial" data-id="dg-${D.id}:${power}">Vào (còn ${left} lượt)</button>`
      : extra
        ? `<button data-act="extraRun" data-id="${D.id}">${p.noAds ? "Thêm 1 lượt" : "Thêm 1 lượt (xem quảng cáo)"}</button>`
        : `<span class="badge">Hết lượt hôm nay</span>`;
    return `<div class="item trial"><div class="tpic">${art(D.id === "gold" ? "t-convoy" : "b-forge", "")}</div><div class="tinfo"><h3>${K.ic(D.icon)}${K.esc(D.name)}</h3><p>${K.esc(D.desc)}</p>
      <p class="stats">Tối đa ${K.cost(best)}${D.id === "forge" ? " + 1 trang bị" : ""}</p><p>${powerLine(p, power)}</p><div class="row2">${btn}</div></div></div>`;
  }).join("");
  return `<div class="items">${cards}</div><p class="note">Lượt về lại 2 mỗi ngày. Độ khó và phần thưởng theo màn xa nhất bạn đang đánh.</p>`;
}

// ---------------- Tháp Vực Thẳm ----------------

function floorLine(def: StageDef, f: number, K: UiKit, now: boolean): string {
  const g = towerGear(f);
  return `<li class="${now ? "cur" : ""}${f % 5 ? "" : " boss"}"><b>${f}</b><span>${K.ic(KIND_INFO[def.kind].icon)}${K.esc(def.name.split("· ")[1] ?? "")}</span><span class="fr">${K.cost(towerReward(f))}${g !== null ? artImg((CHEST_ART[Math.min(2, Math.max(0, g - 2))] ?? "i-chest-wood") as ArtName, "chI") : ""}</span></li>`;
}

function towerHtml(p: Profile, K: UiKit): string {
  const best = p.meta.trials.tower, f = Math.min(TOWER_FLOORS, best + 1), def = stageById(`tw-${f}`)!;
  const af = def.kind === "chase" || def.kind === "fort" ? [] : towerAffixes(f), done = best >= TOWER_FLOORS;
  const list: string[] = [];
  for (let k = f; k < f + 6 && k <= TOWER_FLOORS; k++) list.unshift(floorLine(stageById(`tw-${k}`)!, k, K, k === f));
  return `<div class="tower"><div class="twPic">${art("t-tower", "")}<i class="twMark" style="bottom:${8 + (best / TOWER_FLOORS) * 74}%"><b>${best}</b></i></div>
    <div class="twInfo"><h3>${done ? "Đã lên đỉnh tháp" : K.esc(def.name)}</h3><p>${K.esc(def.tip)}</p>
    <div class="afxs">${affixChips(af, K)}${def.hazard ? `<span class="afx a-haz">${K.esc(HAZARD_INFO[def.hazard].name)}</span>` : ""}</div>
    <p>${powerLine(p, def.power)}</p><p class="stats">Thưởng lần đầu ${K.cost(towerReward(f))}</p>
    <div class="row2">${done ? `<span class="badge">Hoàn thành 100 tầng</span>` : `<button class="pri glow" data-act="playTrial" data-id="tw-${f}">Leo tầng ${f}</button>`}</div>
    <ul class="floors">${list.join("")}</ul><p class="note">Một mạng mỗi tầng, thua thì đánh lại thoải mái. Rương ở tầng boss là một món trang bị.</p></div></div>`;
}

// ---------------- săn boss ----------------

function huntHtml(p: Profile, K: UiKit): string {
  const left = Math.max(0, HUNT_REWARDS - p.meta.trials.hunts);
  const cards = HUNTS.map((H) => {
    const open = (p.campaign.stars[H.after] ?? 0) > 0, S = GEAR_SETS.find((x) => x.id === H.set)!;
    const tiers = HUNT_TIERS.map((T, i) => `<button ${open ? "" : "disabled"} ${i === 0 ? 'class="pri"' : ""} data-act="playTrial" data-id="bh-${H.boss}-${i}"><span>${T.name}</span><small>${T.power}</small></button>`).join("");
    return `<div class="item trial hunt${open ? "" : " dim"}"><div class="tpic">${art(`boss-${H.boss}`, "")}</div><div class="tinfo"><h3>${K.esc(H.name)}</h3>
      <p>Rơi bộ <b style="color:${S.color}">${K.esc(S.name)}</b>: ${S.bonus.map((b) => `${b.n} món ${K.esc(b.desc)}`).join(" · ")}</p>
      ${open ? `<div class="tiers">${tiers}</div>` : `<p class="why">${K.ic("lock")} Thắng màn ${H.after} trước</p>`}</div></div>`;
  }).join("");
  return `<p>Hôm nay còn <b class="gold">${left}</b> lần thắng có thưởng (1 món trang bị của bộ, vàng, Ngọc Sao). Lực chiến của bạn <b>${combatPower(loadoutFromProfile(p))}</b>.</p><div class="items">${cards}</div>`;
}

// ---------------- đấu trường ----------------

/** Ba đối thủ có thể thách đấu: hạng ngay trên và hai hạng cao hơn. */
export function arenaRivals(rank: number): number[] {
  const step = Math.max(1, Math.round(rank * 0.06));
  return [...new Set([rank - 1, rank - 1 - step, rank - 1 - step * 2].map((r) => Math.max(1, Math.min(ARENA.crews, r))))];
}

function arenaHtml(p: Profile, K: UiKit): string {
  const T = p.meta.trials, left = Math.max(0, ARENA.fights - T.fights), ranked = T.rank <= ARENA.crews;
  const rows = (T.rank <= 1 ? [] : arenaRivals(T.rank)).map((r) => {
    const C = arenaCrew(r);
    return `<div class="item trial foe"><div class="tpic">${artImg(shipArtName(C.ship, Math.min(4, C.level), C.skin, C.branch), "")}</div><div class="tinfo"><h3>Hạng ${r} · ${K.esc(C.name)}</h3><p>${K.ic(`s_${C.ship}`)} tàu cấp ${C.level}</p><p>${powerLine(p, C.power)}</p>
      <div class="row2"><button class="pri" data-act="playTrial" data-id="ar-${r}" ${left ? "" : "disabled"}>Thách đấu</button></div></div></div>`;
  }).join("");
  const claim = !ranked ? `<span class="note">Thắng một trận để vào bảng</span>` : T.arenaClaimed ? `<span class="badge">Hôm nay đã nhận</span>` : `<button class="pri glow" data-act="claimArena">Nhận thưởng hạng</button>`;
  return `<div class="arenaTop"><div class="rank"><small>Hạng của bạn</small><b>${ranked ? T.rank : "—"}</b></div><div><p>Thưởng mỗi ngày: ${ranked ? K.cost(ARENA.daily(T.rank)) : K.cost(ARENA.daily(ARENA.crews))}</p><div class="row2">${claim}</div></div><div class="note">Còn ${left}/${ARENA.fights} lượt đấu hôm nay</div></div>
    ${rows ? `<div class="items">${rows}</div>` : `<p class="gold">Bạn đang đứng đầu bảng. Chờ mùa sau có kẻ thách thức.</p>`}
    <p class="note">Một chọi một, một mạng. Sau ${ARENA.ring.at} giây vòng bão thu hẹp. Đối thủ là thuyền trưởng máy; đấu với người thật sẽ mở khi có máy chủ.</p>`;
}

// ---------------- chợ ----------------

const GIVE_ICON: Record<string, string> = { gear1: "g-hull-wood", gear2: "g-cannon-iron", gear3: "g-sail-skull", gear4: "g-cannon-storm" };

export function marketHtml(p: Profile, K: UiKit): string {
  const M = p.meta.market, tier = progressTier(p);
  const cards = M.stock.map((o, i) => {
    const gift = o.id === "gift", D = OFFER_POOL.find((x) => x.id === o.id);
    const { gear, ...res } = gift ? { ...marketGift(p.meta, o.k), gear: undefined } : D!.give(o.k);
    const price = gift ? {} : D!.price(o.k), afford = Object.entries(price).every(([k, v]) => p.res[k as keyof Profile["res"]] >= (v ?? 0));
    const pic = GIVE_ICON[o.id] ? artImg(GIVE_ICON[o.id] as ArtName, "offPic") : `<div class="offRes">${K.cost(res)}</div>`;
    const btn = o.sold ? `<span class="badge">${gift ? "Đã nhận" : "Đã mua"}</span>` : gift ? `<button class="pri glow" data-act="marketBuy" data-id="${i}">Nhận miễn phí</button>` : `<button data-act="marketBuy" data-id="${i}" ${afford ? "" : "disabled"}>${K.cost(price, p.res)}</button>`;
    return `<div class="item offer${o.sold ? " dim" : ""}${gift && !o.sold ? " cur" : ""}"><h3>${gift ? "Quà hôm nay" : K.esc(D!.name)}</h3>${pic}${gear !== undefined ? `<small class="note">Ô ngẫu nhiên</small>` : ""}${btn}</div>`;
  }).join("");
  const ad = M.ads < MARKET.adRefresh;
  return `<div class="items offers">${cards}</div>
    <div class="row2">${ad ? `<button data-act="marketAd">${p.noAds ? "Làm mới miễn phí" : "Làm mới (xem quảng cáo)"}</button>` : ""}<button data-act="marketRefresh" ${p.res.rubies >= MARKET.refreshRubies ? "" : "disabled"}>Làm mới: ${K.cost({ rubies: MARKET.refreshRubies }, p.res)}</button><span class="note">Hàng đổi mỗi ngày, giá theo chương ${tier}</span></div>`;
}

// ---------------- tuần ----------------

/** Điểm ngày và tuần, rương mốc, bốn nhiệm vụ tuần. */
export function weeklyHtml(p: Profile, K: UiKit): string {
  const D = p.meta.day, W = p.meta.weekly, top = POINTS.week[POINTS.week.length - 1]!.need;
  const chest = (ready: boolean, got: boolean, need: number, a: string, act: string, id: number): string =>
    `<button class="pchest${got ? " done" : ready ? " can" : ""}" ${ready ? "" : "disabled"} data-act="${act}" data-id="${id}" aria-label="Rương ${need} điểm${got ? ", đã mở" : ready ? ", mở được" : ""}">${artImg(a as ArtName, "")}<small>${need}</small></button>`;
  const qs = W.quests.map((q, i) => {
    const Q = WEEKLY_POOL.find((d) => d.id === q.id)!, done = q.prog >= Q.n, prog = Math.min(q.prog, Q.n);
    const btn = q.claimed ? `<span class="badge">Đã nhận</span>` : `<div class="row2"><button ${done ? 'class="pri glow"' : "disabled"} data-act="claimWeekly" data-id="${i}">Nhận</button></div>`;
    return `<div class="item${done && !q.claimed ? " cur" : ""}"><h3>${K.esc(Q.text.replace("{n}", String(Q.n)))}</h3><div class="meter"><b style="width:${(prog / Q.n) * 100}%"></b></div><p class="stats">${prog}/${Q.n} · thưởng ${K.cost(Q.reward)} · +${POINTS.perWeekly} điểm</p>${btn}</div>`;
  }).join("");
  return `<div class="points"><div class="pbar"><span>Hôm nay ${Math.min(D.points, POINTS.day.need)}/${POINTS.day.need} điểm</span><div class="meter"><b style="width:${Math.min(100, (D.points / POINTS.day.need) * 100)}%"></b></div>${chest(dayChestReady(p.meta), D.chest, POINTS.day.need, CHEST_ART[0]!, "claimDayChest", 0)}</div>
    <div class="pbar"><span>Tuần này ${W.points}/${top} điểm</span><div class="meter"><b style="width:${Math.min(100, (W.points / top) * 100)}%"></b></div>${POINTS.week.map((C, i) => chest(weekChestReady(p.meta, i), W.chests.includes(i), C.need, CHEST_ART[Math.min(2, i)]!, "claimWeekChest", i)).join("")}</div></div>
    <div class="sect">Nhiệm vụ tuần · đổi mỗi thứ Hai</div><div class="items">${qs}</div>`;
}

// ---------------- kết quả ----------------

/** Thân bảng kết quả trận thử thách: điểm hoặc đợt, thưởng, trang bị rơi, hạng mới. */
export function trialEndHtml(state: GameState, r: RunReport | null, rankBefore: number, rankNow: number, K: UiKit): string {
  const S = state.stage!, won = S.result === "won", id = S.def.id;
  const rw = r?.stage?.reward ?? {}, some = Object.values(rw).some((v) => (v ?? 0) > 0);
  const line = id.startsWith("dg-gold")
    ? `<p class="big gold">${Math.round(S.score).toLocaleString("vi-VN")} sát thương</p>`
    : id.startsWith("dg-forge")
      ? `<p>Qua ${won ? 5 : S.progress}/5 đợt</p>`
      : id.startsWith("ar-") && won
        ? `<p class="big gold">Hạng ${rankNow}${rankNow < rankBefore && rankBefore <= ARENA.crews ? ` <small>(trước là ${rankBefore})</small>` : ""}</p>`
        : "";
  const got = r ? { gold: r.gold, wood: r.wood, iron: r.iron, pearls: r.pearls, shards: r.shards } : {};
  const loot = Object.values(got).some((v) => v > 0) ? `<h3>Nhặt trong trận</h3><p>${K.cost(got)}</p>` : "";
  const reward = some ? `<h3>Thưởng</h3><p>${K.cost(rw)}</p>` : won ? `<p class="note">${id.startsWith("bh-") ? "Hết lần thắng có thưởng hôm nay." : id.startsWith("tw-") ? "Tầng này đã nhận thưởng." : ""}</p>` : "";
  return `${line}${reward}${loot}${r && r.captainXp > 0 ? `<p>Thuyền trưởng +${r.captainXp} kinh nghiệm${r.captainLevels ? ` · <b class="gold">lên cấp!</b>` : ""}</p>` : ""}`;
}
