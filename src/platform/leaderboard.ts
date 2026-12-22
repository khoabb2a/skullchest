import { loadText, saveText } from "./storage";

// Bảng xếp hạng tuần của chế độ vô tận. Máy chủ: bảng public.rdl_scores trên Supabase (chỉ đọc và thêm, có RLS).
// Khoá publishable là khoá công khai cho ứng dụng chạy trên máy khách; đặt VITE_SUPABASE_URL / VITE_SUPABASE_KEY để đổi.
// Không gọi được máy chủ thì dùng bảng trong máy (các lần chơi của chính người chơi).

const env: Record<string, string | undefined> = (import.meta as unknown as { env?: Record<string, string | undefined> }).env ?? {};
const URL = env.VITE_SUPABASE_URL ?? "https://conuowirffpxtbthcvpl.supabase.co";
const KEY = env.VITE_SUPABASE_KEY ?? "sb_publishable_zomLzMGVHNHqfl-fNbNAoA_s8CSuY2w";
const LOCAL = "lbLocal";

export interface LbRow {
  name: string;
  score: number;
  wave: number;
  ship: string;
  me?: boolean;
}

/** Tuần ISO dạng 2026-W51 (bảng xếp hạng làm mới mỗi thứ Hai). */
export function weekKey(d = new Date()): string {
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const day = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - day);
  const y = t.getUTCFullYear();
  const w = Math.ceil(((t.getTime() - Date.UTC(y, 0, 1)) / 86400000 + 1) / 7);
  return `${y}-W${String(w).padStart(2, "0")}`;
}

function localRows(week: string): LbRow[] {
  try {
    const all = JSON.parse(loadText(LOCAL) ?? "[]") as (LbRow & { week: string })[];
    return all.filter((r) => r.week === week).sort((a, b) => b.score - a.score).slice(0, 20).map((r) => ({ ...r, me: true }));
  } catch {
    return [];
  }
}

/** Gửi điểm (luôn lưu thêm một bản trong máy). */
export async function submitScore(playerId: string, row: LbRow): Promise<boolean> {
  const week = weekKey();
  try {
    const all = JSON.parse(loadText(LOCAL) ?? "[]") as unknown[];
    all.push({ ...row, week });
    saveText(LOCAL, JSON.stringify(all.slice(-60)));
  } catch {
    /* bỏ qua */
  }
  if (!URL || !KEY || !row.name) return false;
  try {
    const r = await fetch(`${URL}/rest/v1/rdl_scores`, {
      method: "POST",
      headers: { apikey: KEY, "Content-Type": "application/json", Prefer: "return=minimal" },
      body: JSON.stringify({ player_id: playerId, name: row.name.slice(0, 16), score: Math.floor(row.score), wave: Math.floor(row.wave), ship: row.ship.slice(0, 16), week }),
    });
    return r.ok;
  } catch {
    return false;
  }
}

/** 20 điểm cao nhất tuần này (online = lấy được từ máy chủ). */
export async function topScores(myName: string): Promise<{ rows: LbRow[]; online: boolean }> {
  const week = weekKey();
  try {
    const r = await fetch(`${URL}/rest/v1/rdl_scores?week=eq.${week}&select=name,score,wave,ship&order=score.desc&limit=20`, { headers: { apikey: KEY } });
    if (!r.ok) throw new Error(String(r.status));
    const rows = (await r.json()) as LbRow[];
    return { rows: rows.map((x) => ({ ...x, me: !!myName && x.name === myName })), online: true };
  } catch {
    return { rows: localRows(week), online: false };
  }
}
