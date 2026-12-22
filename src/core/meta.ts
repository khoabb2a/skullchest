import { ACHIEVEMENTS, DAILY_COUNT, DAILY_POOL, LOGIN_REWARDS, POINTS, SKINS, STAT_KEYS, STAT_MAX, WEEKLY_COUNT, WEEKLY_POOL, type StatKey } from "../data/meta";
import { ARENA } from "../data/trials";
import { FREE_GIFT, MARKET, OFFER_POOL } from "../data/market";
import type { Cost } from "../data/progression";

// Thống kê trọn đời, nhiệm vụ hằng ngày, quà đăng nhập, thành tựu, danh hiệu, trang phục, kỷ lục vô tận.
// Hàm thuần trên hồ sơ (gọi từ applyCommand); ngày hôm nay đi vào lệnh dưới dạng chuỗi YYYY-MM-DD (lõi không đọc giờ).

export interface MetaState {
  stats: Record<StatKey, number>;
  daily: { date: string; quests: { id: string; prog: number; claimed: boolean }[]; streak: number; last: string; login: string; ads: number };
  ach: { done: string[]; claimed: string[]; title: string };
  skins: { owned: string[]; on: string };
  endless: { best: number; wave: number; runs: number };
  /** Điểm hoạt động trong ngày, rương ngày đã mở. */
  day: { points: number; chest: boolean };
  /** Nhiệm vụ tuần: tuần (ngày thứ Hai), nhiệm vụ, điểm tuần, các rương đã mở. */
  weekly: { week: string; quests: { id: string; prog: number; claimed: boolean }[]; points: number; chests: number[] };
  /** Thử thách: lượt phó bản đã dùng và lượt thêm hôm nay, lần săn boss có thưởng hôm nay, tầng tháp cao nhất, hạng đấu trường. */
  trials: { runs: Record<string, number>; extra: Record<string, number>; hunts: number; tower: number; rank: number; fights: number; arenaClaimed: boolean };
  /** Chợ trạm hôm nay: các món (id trong OFFER_POOL, "gift" = quà miễn phí), đã mua, số lần làm mới. */
  market: { stock: { id: string; k: number; sold: boolean }[]; rolls: number; ads: number };
  /** Tên hiện trên bảng xếp hạng. */
  name: string;
}

const zeroStats = (): Record<StatKey, number> => Object.fromEntries(STAT_KEYS.map((k) => [k, 0])) as Record<StatKey, number>;

export function newMeta(): MetaState {
  return {
    stats: zeroStats(),
    daily: { date: "", quests: [], streak: 0, last: "", login: "", ads: 0 },
    ach: { done: [], claimed: [], title: "" },
    skins: { owned: ["base"], on: "base" },
    endless: { best: 0, wave: 0, runs: 0 },
    day: { points: 0, chest: false },
    weekly: { week: "", quests: [], points: 0, chests: [] },
    trials: { runs: {}, extra: {}, hunts: 0, tower: 0, rank: ARENA.crews + 1, fights: 0, arenaClaimed: false },
    market: { stock: [], rolls: 0, ads: 0 },
    name: "",
  };
}

/** Đọc phần meta từ hồ sơ đã lưu (thiếu gì thì lấy mặc định). */
export function parseMeta(o: unknown): MetaState {
  const m = newMeta();
  if (!o || typeof o !== "object") return m;
  const x = o as Partial<MetaState>;
  for (const k of STAT_KEYS) m.stats[k] = Math.max(0, Number(x.stats?.[k]) || 0);
  if (x.daily && typeof x.daily === "object") {
    const d = x.daily;
    m.daily = {
      date: String(d.date ?? ""), streak: Number(d.streak) || 0, last: String(d.last ?? ""), login: String(d.login ?? ""), ads: Number(d.ads) || 0,
      quests: Array.isArray(d.quests) ? d.quests.filter((q) => DAILY_POOL.some((p) => p.id === q?.id)).map((q) => ({ id: q.id, prog: Number(q.prog) || 0, claimed: !!q.claimed })) : [],
    };
  }
  if (x.ach) m.ach = { done: (x.ach.done ?? []).filter((id) => ACHIEVEMENTS.some((a) => a.id === id)), claimed: (x.ach.claimed ?? []).filter((id) => ACHIEVEMENTS.some((a) => a.id === id)), title: String(x.ach.title ?? "") };
  if (x.skins) {
    m.skins.owned = ["base", ...(x.skins.owned ?? []).filter((id) => id !== "base" && SKINS.some((s) => s.id === id))];
    m.skins.on = m.skins.owned.includes(String(x.skins.on)) ? String(x.skins.on) : "base";
  }
  if (x.endless) m.endless = { best: Number(x.endless.best) || 0, wave: Number(x.endless.wave) || 0, runs: Number(x.endless.runs) || 0 };
  if (x.day) m.day = { points: Number(x.day.points) || 0, chest: !!x.day.chest };
  if (x.weekly && typeof x.weekly === "object")
    m.weekly = {
      week: String(x.weekly.week ?? ""), points: Number(x.weekly.points) || 0, chests: Array.isArray(x.weekly.chests) ? x.weekly.chests.filter((n) => Number.isInteger(n)) : [],
      quests: Array.isArray(x.weekly.quests) ? x.weekly.quests.filter((q) => WEEKLY_POOL.some((p) => p.id === q?.id)).map((q) => ({ id: q.id, prog: Number(q.prog) || 0, claimed: !!q.claimed })) : [],
    };
  if (x.trials && typeof x.trials === "object") {
    const t = x.trials, rec = (o: unknown): Record<string, number> => Object.fromEntries(Object.entries((o ?? {}) as Record<string, unknown>).map(([k, v]) => [k, Number(v) || 0]));
    m.trials = {
      runs: rec(t.runs), extra: rec(t.extra), hunts: Number(t.hunts) || 0, tower: Math.max(0, Number(t.tower) || 0),
      rank: Math.max(1, Math.min(ARENA.crews + 1, Number(t.rank) || ARENA.crews + 1)), fights: Number(t.fights) || 0, arenaClaimed: !!t.arenaClaimed,
    };
  }
  if (x.market && Array.isArray(x.market.stock))
    m.market = {
      stock: x.market.stock.filter((o) => o?.id === "gift" || OFFER_POOL.some((p) => p.id === o?.id)).map((o) => ({ id: o.id, k: Math.max(1, Number(o.k) || 1), sold: !!o.sold })),
      rolls: Number(x.market.rolls) || 0, ads: Number(x.market.ads) || 0,
    };
  m.name = typeof x.name === "string" ? x.name.slice(0, 16) : "";
  return m;
}

/** Cộng thống kê sau trận: cập nhật nhiệm vụ ngày và thành tựu (trả về thành tựu vừa đạt). */
export function addStats(m: MetaState, delta: Partial<Record<StatKey, number>>): string[] {
  for (const k of STAT_KEYS) {
    const v = Math.max(0, Math.floor(delta[k] ?? 0));
    if (!v) continue;
    m.stats[k] = STAT_MAX.includes(k) ? Math.max(m.stats[k], v) : m.stats[k] + v;
    for (const q of m.daily.quests) {
      const D = DAILY_POOL.find((d) => d.id === q.id);
      if (D && D.stat === k) q.prog = Math.min(D.n, q.prog + v);
    }
    for (const q of m.weekly.quests) {
      const D = WEEKLY_POOL.find((d) => d.id === q.id);
      if (D && D.stat === k) q.prog = Math.min(D.n, q.prog + v);
    }
  }
  return checkAch(m);
}

function checkAch(m: MetaState): string[] {
  const fresh: string[] = [];
  for (const A of ACHIEVEMENTS)
    if (!m.ach.done.includes(A.id) && m.stats[A.stat] >= A.n) {
      m.ach.done.push(A.id);
      fresh.push(A.id);
    }
  return fresh;
}

/** Ngày trước đó của chuỗi YYYY-MM-DD. */
function prevDay(date: string): string {
  const [y, mo, d] = date.split("-").map(Number);
  const t = Date.UTC(y!, (mo ?? 1) - 1, d ?? 1) - 86400000;
  return new Date(t).toISOString().slice(0, 10);
}

/** Băm ngày thành số (chọn nhiệm vụ ngày giống nhau trên mọi máy). */
function hashDate(date: string): number {
  let h = 2166136261;
  for (const c of date) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
  return h;
}

/** Thứ Hai của tuần chứa ngày này (YYYY-MM-DD). */
export function weekOf(date: string): string {
  const [y, mo, d] = date.split("-").map(Number);
  const t = new Date(Date.UTC(y!, (mo ?? 1) - 1, d ?? 1));
  const back = (t.getUTCDay() + 6) % 7;
  return new Date(t.getTime() - back * 86400000).toISOString().slice(0, 10);
}

/** Rút hàng chợ theo ngày, hồ sơ và số lần làm mới (không trùng món); ô đầu là quà miễn phí. */
export function rollMarket(m: MetaState, date: string, who: string, k: number): void {
  let h = hashDate(`${date}|${who}|${m.market.rolls}`);
  const next = (): number => {
    h = Math.imul(h ^ (h >>> 15), 2246822507) >>> 0;
    h = Math.imul(h ^ (h >>> 13), 3266489909) >>> 0;
    return (h >>> 0) / 4294967296;
  };
  const keepGift = m.market.rolls > 0 ? m.market.stock.find((o) => o.id === "gift") : undefined;
  const pool = [...OFFER_POOL], out = [keepGift ?? { id: "gift", k, sold: false }];
  while (out.length < MARKET.slots && pool.length) {
    let r = next() * pool.reduce((s, o) => s + o.weight, 0), i = 0;
    while (i < pool.length - 1 && r > pool[i]!.weight) r -= pool[i++]!.weight;
    out.push({ id: pool.splice(i, 1)[0]!.id, k, sold: false });
  }
  m.market.stock = out;
}

/** Quà miễn phí của chợ hôm nay. */
export const marketGift = (m: MetaState, k: number): Cost => FREE_GIFT(k, hashDate(m.daily.date) >>> 3);

/** Sang ngày mới: rút nhiệm vụ ngày và tuần, tính chuỗi đăng nhập, trả lượt phó bản, đổi hàng chợ. */
export function dailyCheck(m: MetaState, date: string, who = "", k = 1): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  if (m.daily.date === date) {
    // hồ sơ cũ đã điểm danh hôm nay trước khi có chợ và nhiệm vụ tuần: bù phần còn trống
    if (!m.market.stock.length) rollMarket(m, date, who, k);
    rollWeek(m, date);
    return false;
  }
  const D = m.daily;
  D.streak = D.last === prevDay(date) ? (D.streak % LOGIN_REWARDS.length) + 1 : 1;
  D.last = date;
  D.date = date;
  D.ads = 0;
  const pool = DAILY_POOL.map((d) => d.id);
  let h = hashDate(date);
  D.quests = [];
  for (let i = 0; i < DAILY_COUNT && pool.length; i++) {
    h = Math.imul(h ^ (h >>> 15), 2246822507) >>> 0;
    D.quests.push({ id: pool.splice(h % pool.length, 1)[0]!, prog: 0, claimed: false });
  }
  m.day = { points: 0, chest: false };
  Object.assign(m.trials, { runs: {}, extra: {}, hunts: 0, fights: 0, arenaClaimed: false });
  m.market.rolls = 0;
  m.market.ads = 0;
  rollMarket(m, date, who, k);
  rollWeek(m, date);
  m.stats.streak = Math.max(m.stats.streak, D.streak);
  checkAch(m);
  return true;
}

/** Sang tuần mới (thứ Hai) thì phát bốn nhiệm vụ tuần theo ngày đầu tuần, điểm tuần về 0. */
function rollWeek(m: MetaState, date: string): void {
  const week = weekOf(date);
  if (m.weekly.week === week) return;
  const pool = WEEKLY_POOL.map((d) => d.id), quests = [];
  let w = hashDate(week);
  for (let i = 0; i < WEEKLY_COUNT && pool.length; i++) {
    w = Math.imul(w ^ (w >>> 15), 2246822507) >>> 0;
    quests.push({ id: pool.splice(w % pool.length, 1)[0]!, prog: 0, claimed: false });
  }
  m.weekly = { week, quests, points: 0, chests: [] };
}

export const loginReward = (m: MetaState): Cost => LOGIN_REWARDS[Math.max(0, m.daily.streak - 1) % LOGIN_REWARDS.length]!;
export const loginReady = (m: MetaState): boolean => !!m.daily.date && m.daily.login !== m.daily.date;
export const dayChestReady = (m: MetaState): boolean => !m.day.chest && m.day.points >= POINTS.day.need;
export const weekChestReady = (m: MetaState, i: number): boolean => !m.weekly.chests.includes(i) && m.weekly.points >= (POINTS.week[i]?.need ?? Infinity);
export const dailyReady = (m: MetaState): boolean =>
  m.daily.quests.some((q) => !q.claimed && q.prog >= (DAILY_POOL.find((d) => d.id === q.id)?.n ?? 1)) ||
  m.weekly.quests.some((q) => !q.claimed && q.prog >= (WEEKLY_POOL.find((d) => d.id === q.id)?.n ?? 1)) ||
  dayChestReady(m) || POINTS.week.some((_, i) => weekChestReady(m, i));
export const achReady = (m: MetaState): boolean => m.ach.done.some((id) => !m.ach.claimed.includes(id));

/** Danh hiệu đã mở (từ thành tựu đã nhận). */
export function titlesOf(m: MetaState): string[] {
  return ACHIEVEMENTS.filter((a) => a.title && m.ach.claimed.includes(a.id)).map((a) => a.title!);
}

/** Trang phục có được dùng không (đã mua, hoặc mở bằng thành tựu đã đạt). */
export function skinOwned(m: MetaState, id: string): boolean {
  const S = SKINS.find((s) => s.id === id);
  if (!S) return false;
  return m.skins.owned.includes(id) || (!!S.ach && m.ach.done.includes(S.ach));
}
