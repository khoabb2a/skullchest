import { big } from "../../i18n/lang";
import { currentQuest, questProgress } from "../../core/quests";
import type { Profile } from "../../core/profile";
import { achReady, dayChestReady, loginReady, titlesOf, weekChestReady } from "../../core/meta";
import { RARITIES } from "../../data/gear";
import { ACHIEVEMENTS, DAILY_POOL, LOGIN_REWARDS, POINTS, WEEKLY_POOL, type AchDef } from "../../data/meta";
import { QUESTS, type QuestDef } from "../../data/quests";
import type { ArtName } from "../art";
import { artImg, CHEST_ART } from "../itemArt";
import { costHtml, esc, ic, ring } from "../kit";
import { GOAL_ICON, QUEST_ICON, type PopRender } from "./types";

// Hằng ngày (quà 7 ngày, nhiệm vụ ngày và tuần, rương điểm), Thành tựu, Nhật ký thuyền trưởng. Mỗi việc là một biểu tượng có
// vòng tiến độ; chạm để đọc, xong rồi thì chạm là nhận thưởng luôn.

type Q = { id: string; prog: number; claimed: boolean };

function questTile(q: Q, i: number, week: boolean): string {
  const D = (week ? WEEKLY_POOL : DAILY_POOL).find((d) => d.id === q.id)!, done = q.prog >= D.n, prog = Math.min(q.prog, D.n);
  const act = done && !q.claimed ? `data-act="${week ? "claimWeekly" : "claimDaily"}" data-id="${i}"` : `data-act="pop" data-id="${week ? "week" : "day"}:${i}"`;
  return `<button class="qT${q.claimed ? " got" : done ? " can" : ""}" ${act} aria-label="${esc(D.text.replace("{n}", String(D.n)))}: ${prog}/${D.n}${done && !q.claimed ? ", nhận thưởng" : ""}">${ring(prog / D.n, ic(GOAL_ICON[D.stat]))}<b>${q.claimed ? ic("check") : done ? "Nhận" : `${prog}/${D.n}`}</b></button>`;
}

const chest = (ready: boolean, got: boolean, need: number, art: ArtName, act: string, id: string): string =>
  `<button class="pchest${got ? " done" : ready ? " can" : ""}" data-act="${ready ? act : "pop"}" data-id="${ready ? id.split(":")[1] : id}" aria-label="Rương ${need} điểm${got ? ", đã mở" : ready ? ", mở được" : ""}">${artImg(art)}<small>${got ? ic("check") : need}</small></button>`;

export function dailyPage(p: Profile): string {
  const D = p.meta.daily, day = Math.max(1, D.streak), ready = loginReady(p.meta), A = p.meta.day, W = p.meta.weekly, top = POINTS.week[POINTS.week.length - 1]!.need;
  const login = LOGIN_REWARDS.map((c, i) => {
    const n = i + 1, now = n === day && ready, past = n < day || (n === day && !ready);
    return `<button class="lday${now ? " can" : ""}${past ? " got" : ""}" ${now ? `data-act="claimLogin"` : `data-act="pop" data-id="login:${i}"`} aria-label="Quà ngày ${n}${now ? ", nhận" : past ? ", đã nhận" : ""}"><small>${n}</small>${costHtml(c)}${past ? `<i class="mk">${ic("check")}</i>` : ""}</button>`;
  }).join("");
  const meter = (v: number, max: number): string => `<div class="meter pt"><b style="width:${Math.min(100, (v / max) * 100)}%"></b></div>`;
  return `<div class="dailyP"><div class="dRow">${tag("calendar", "Quà đăng nhập")}<div class="logins">${login}</div></div>
    <div class="dRow">${tag("sun", "Nhiệm vụ hôm nay")}<div class="qTs">${D.quests.map((q, i) => questTile(q, i, false)).join("")}</div>
      <div class="ptB"><b>${Math.min(A.points, POINTS.day.need)}</b>${meter(A.points, POINTS.day.need)}${chest(dayChestReady(p.meta), A.chest, POINTS.day.need, CHEST_ART[0]!, "claimDayChest", "chestD:0")}</div></div>
    <div class="dRow">${tag("star", "Nhiệm vụ tuần")}<div class="qTs">${W.quests.map((q, i) => questTile(q, i, true)).join("")}</div>
      <div class="ptB"><b>${W.points}</b>${meter(W.points, top)}${POINTS.week.map((C, i) => chest(weekChestReady(p.meta, i), W.chests.includes(i), C.need, CHEST_ART[Math.min(2, i)]!, "claimWeekChest", `chestW:${i}`)).join("")}</div></div></div>`;
}
const tag = (icon: string, name: string): string => `<span class="dTag" title="${name}" aria-label="${name}">${ic(icon)}</span>`;

const questPopOf = (week: boolean): PopRender => (p, _ui, id) => {
  const q = (week ? p.meta.weekly : p.meta.daily).quests[Number(id)];
  if (!q) return null;
  const D = (week ? WEEKLY_POOL : DAILY_POOL).find((d) => d.id === q.id)!, prog = Math.min(q.prog, D.n);
  return {
    pic: ic(GOAL_ICON[D.stat]), title: D.text.replace("{n}", String(D.n)), sub: week ? "Đổi mỗi thứ Hai" : "Đổi mỗi ngày",
    body: `<div class="meterL"><div class="meter pt"><b style="width:${(prog / D.n) * 100}%"></b></div><b>${prog}/${D.n}</b></div><div class="rw">${costHtml(D.reward)}<span class="chip">${ic("star")}<b>+${week ? POINTS.perWeekly : POINTS.perDaily}</b></span></div>`,
    foot: q.claimed ? `<span class="badge">Đã nhận</span>` : q.prog >= D.n ? `<button class="pri glow" data-act="${week ? "claimWeekly" : "claimDaily"}" data-id="${id}">Nhận</button>` : "",
  };
};

const loginPop: PopRender = (_p, _ui, id) => ({ pic: ic("gift"), title: `Quà ngày ${Number(id) + 1}`, sub: "Bỏ một ngày là đếm lại từ đầu", body: `<div class="rw">${costHtml(LOGIN_REWARDS[Number(id)]!)}</div>` });
const chestPop = (week: boolean): PopRender => (p, _ui, id) => {
  const C = week ? POINTS.week[Number(id)]! : { ...POINTS.day, gear: -1 }, got = week ? p.meta.weekly.chests.includes(Number(id)) : p.meta.day.chest;
  return { pic: artImg(CHEST_ART[week ? Math.min(2, Number(id)) : 0]!), title: week ? "Rương tuần" : "Rương ngày", sub: got ? "Đã mở" : `Mở khi đủ ${C.need} điểm nhiệm vụ`, body: `<div class="rw">${costHtml(C.reward)}${C.gear >= 0 ? `<span class="chip" style="color:${RARITIES[C.gear]!.color}">${ic("gear")}<b>${RARITIES[C.gear]!.name}</b></span>` : ""}</div>` };
};

// ---------------- thành tựu ----------------

const state = (p: Profile, A: AchDef): "got" | "can" | "" => (p.meta.ach.claimed.includes(A.id) ? "got" : p.meta.ach.done.includes(A.id) ? "can" : "");

export function achPage(p: Profile): string {
  const M = p.meta, n = M.ach.done.length, ready = ACHIEVEMENTS.filter((A) => state(p, A) === "can").length;
  // xếp cùng loại cạnh nhau, dễ thấy bậc kế tiếp
  const list = [...ACHIEVEMENTS].sort((a, b) => Object.keys(GOAL_ICON).indexOf(a.stat) - Object.keys(GOAL_ICON).indexOf(b.stat) || a.n - b.n);
  const tiles = list.map((A) => {
    const st = state(p, A), v = Math.min(A.n, M.stats[A.stat]);
    return `<button class="aT ${st}" ${st === "can" ? `data-act="claimAch" data-id="${A.id}"` : `data-act="pop" data-id="ach:${A.id}"`} aria-label="${esc(A.name)}: ${esc(A.desc)}${st === "can" ? ", nhận thưởng" : st ? ", đã nhận" : `, ${v}/${A.n}`}">${ring(v / A.n, ic(GOAL_ICON[A.stat]))}${A.title ? `<i class="cr">${ic("crown")}</i>` : ""}</button>`;
  }).join("");
  return `<div class="achP"><div class="achBar"><span class="chip">${ic("trophy")}<b>${n}/${ACHIEVEMENTS.length}</b></span><button class="chip" data-act="pop" data-id="titles:">${ic("crown")}<b>${esc(M.ach.title || "Danh hiệu")}</b></button>${ready > 1 ? `<button class="pri glow" data-act="claimAllAch">Nhận hết (${ready})</button>` : ""}</div><div class="aG">${tiles}</div></div>`;
}

const achPop: PopRender = (p, _ui, id) => {
  const A = ACHIEVEMENTS.find((a) => a.id === id);
  if (!A) return null;
  const v = Math.min(A.n, p.meta.stats[A.stat]), st = state(p, A);
  return {
    pic: ic(GOAL_ICON[A.stat]), color: st ? "#ffd84a" : undefined, title: A.name, sub: esc(A.desc),
    body: `<div class="meterL"><div class="meter pt"><b style="width:${(v / A.n) * 100}%"></b></div><b>${big(v)}/${big(A.n)}</b></div><div class="rw">${costHtml(A.reward)}${A.title ? `<span class="chip gold">${ic("crown")}<b>${esc(A.title)}</b></span>` : ""}</div>`,
    foot: st === "can" ? `<button class="pri glow" data-act="claimAch" data-id="${id}">Nhận</button>` : st ? `<span class="badge">Đã nhận</span>` : "",
  };
};

const titlesPop: PopRender = (p) => {
  const T = titlesOf(p.meta), cur = p.meta.ach.title;
  return {
    pic: ic("crown"), title: "Danh hiệu", sub: T.length ? "Hiện cạnh cấp thuyền trưởng" : "Nhận thưởng thành tựu có vương miện để mở", cls: "wide",
    body: T.length ? `<div class="titles">${["", ...T].map((t) => `<button class="chip${t === cur ? " main" : ""}" data-act="setTitle" value="${esc(t)}"><b>${esc(t || "Không mang")}</b></button>`).join("")}</div>` : "",
  };
};

// ---------------- Nhật ký thuyền trưởng ----------------

/** Nhãn nút dẫn tới nơi làm nhiệm vụ. */
const GO: Record<QuestDef["where"], string> = { sea: "Xuất kích", map: "Bản đồ", shipyard: "Xưởng tàu", gear: "Trang bị", forge: "Lò rèn", tavern: "Quán rượu", market: "Chợ", dungeon: "Phó bản", tower: "Tháp", bosshunt: "Săn boss", arena: "Đấu trường" };

/** Thẻ nhiệm vụ ở góc trạm: biểu tượng có vòng tiến độ, câu rất ngắn. Xong thì chạm là nhận thưởng. */
export function questCard(p: Profile): string {
  const q = currentQuest(p);
  if (!q) return "";
  const prog = Math.min(q.n, questProgress(p, q)), done = prog >= q.n;
  return `<button class="qCard${done ? " done glow" : ""}" data-act="${done ? "claimQuest" : "pop"}" data-id="quest:">${ring(prog / q.n, ic(QUEST_ICON[q.kind]))}<span><b>${esc(q.short)}</b>${done ? `<small>Nhận ${costHtml(q.reward)}</small>` : q.n > 1 ? `<small>${prog}/${q.n}</small>` : ""}</span></button>`;
}

const questPop: PopRender = (p) => {
  const q = currentQuest(p);
  if (!q) return null;
  const prog = Math.min(q.n, questProgress(p, q)), done = prog >= q.n, R = q.gear !== undefined ? RARITIES[q.gear] : undefined;
  return {
    pic: ic(QUEST_ICON[q.kind]), title: q.text, sub: `Nhật ký thuyền trưởng ${p.quest.step + 1}/${QUESTS.length}`,
    body: `${q.n > 1 ? `<div class="meterL"><div class="meter pt"><b style="width:${(prog / q.n) * 100}%"></b></div><b>${prog}/${q.n}</b></div>` : ""}<div class="rw">${costHtml(q.reward)}${R ? `<span class="chip" style="color:${R.color}">${ic("gear")}<b>${R.name}</b></span>` : ""}</div>`,
    foot: `<button class="link" data-act="questOff">Tắt hướng dẫn</button><span class="sp"></span>${done ? `<button class="pri glow" data-act="claimQuest">Nhận</button>` : `<button class="pri" data-act="questGo">${GO[q.where]}</button>`}`,
  };
};

export const achDot = (p: Profile): boolean => achReady(p.meta);
export const DAILY_POPS: Record<string, PopRender> = { day: questPopOf(false), week: questPopOf(true), login: loginPop, chestD: chestPop(false), chestW: chestPop(true), ach: achPop, titles: titlesPop, quest: questPop };
