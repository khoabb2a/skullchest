import { ACHIEVEMENTS, DAILY_COUNT, DAILY_POOL, LOGIN_REWARDS, SKINS, STAT_KEYS, STAT_MAX, type StatKey } from "../data/meta";
import type { Cost } from "../data/progression";

// Thống kê trọn đời, nhiệm vụ hằng ngày, quà đăng nhập, thành tựu, danh hiệu, trang phục, kỷ lục vô tận.
// Hàm thuần trên hồ sơ (gọi từ applyCommand); ngày hôm nay đi vào lệnh dưới dạng chuỗi YYYY-MM-DD (lõi không đọc giờ).

export interface MetaState {
  stats: Record<StatKey, number>;
  daily: { date: string; quests: { id: string; prog: number; claimed: boolean }[]; streak: number; last: string; login: string; ads: number };
  ach: { done: string[]; claimed: string[]; title: string };
  skins: { owned: string[]; on: string };
  endless: { best: number; wave: number; runs: number };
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

/** Sang ngày mới: rút 3 nhiệm vụ ngày, tính chuỗi đăng nhập. */
export function dailyCheck(m: MetaState, date: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || m.daily.date === date) return false;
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
  m.stats.streak = Math.max(m.stats.streak, D.streak);
  checkAch(m);
  return true;
}

export const loginReward = (m: MetaState): Cost => LOGIN_REWARDS[Math.max(0, m.daily.streak - 1) % LOGIN_REWARDS.length]!;
export const loginReady = (m: MetaState): boolean => !!m.daily.date && m.daily.login !== m.daily.date;
export const dailyReady = (m: MetaState): boolean => m.daily.quests.some((q) => !q.claimed && q.prog >= (DAILY_POOL.find((d) => d.id === q.id)?.n ?? 1));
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
