// Lưu dữ liệu nhỏ trên máy. Bản app sẽ đổi sang Capacitor Preferences; giao diện hàm giữ nguyên.

const PREFIX = "rdl:";

export function loadNumber(key: string, fallback = 0): number {
  try {
    const v = localStorage.getItem(PREFIX + key);
    return v === null ? fallback : Number(v) || fallback;
  } catch {
    return fallback;
  }
}

export function saveNumber(key: string, value: number): void {
  saveText(key, String(value));
}

/** Chuỗi đã lưu (null nếu chưa có hoặc bộ nhớ bị chặn). */
export function loadText(key: string): string | null {
  try {
    return localStorage.getItem(PREFIX + key);
  } catch {
    return null;
  }
}

export function saveText(key: string, value: string): void {
  try {
    localStorage.setItem(PREFIX + key, value);
  } catch {
    /* bộ nhớ trình duyệt có thể bị chặn hoặc đầy: bỏ qua, game vẫn chạy */
  }
}
