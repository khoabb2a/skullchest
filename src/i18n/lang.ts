import { loadText, saveText } from "../platform/storage";

// Ngôn ngữ của game, chốt một lần lúc mở trang. Bản gốc là tiếng Việt: chữ nằm ngay trong mã và dữ liệu như trước giờ.
// Bản tiếng Anh dịch ở tầng DOM (dom.ts + en.ts), nên viết tính năng mới cứ viết tiếng Việt rồi thêm câu dịch vào en.ts (`npm run lang-check`).

export type Lang = "vi" | "en";

function pick(): Lang {
  if (typeof window === "undefined" || typeof location === "undefined") return "vi"; // lõi chạy trên Node
  const asked = new URLSearchParams(location.search).get("lang") ?? loadText("lang");
  if (asked === "vi" || asked === "en") return asked;
  const first = guess();
  saveText("lang", first); // chốt từ lần mở đầu, lần sau không đoán lại
  return first;
}

/** Lần đầu mở: đoán theo máy. */
function guess(): Lang {
  if (loadText("profile") !== null) return "vi"; // đã chơi từ trước khi có bản tiếng Anh
  // ở Việt Nam nhiều máy để tiếng Anh: đang ở múi giờ Việt Nam thì vẫn mở tiếng Việt (Windows ghi múi giờ này là Bangkok)
  const all = navigator.languages ?? [navigator.language], zone = Intl.DateTimeFormat().resolvedOptions().timeZone ?? "";
  if (all.some((l) => /^vi\b/i.test(l)) || /Ho_Chi_Minh|Saigon/.test(zone)) return "vi";
  return /Bangkok/.test(zone) && !all.some((l) => /^th\b/i.test(l)) ? "vi" : "en";
}

export const LANG: Lang = pick();

/** Đổi sang ngôn ngữ kia: nhớ lại rồi tải lại trang. */
export function switchLang(): void {
  saveText("lang", LANG === "vi" ? "en" : "vi");
  const u = new URL(location.href);
  if (!u.searchParams.has("lang")) return location.reload();
  u.searchParams.delete("lang");
  location.replace(u);
}

/** Số lẻ: 1,5 (vi) hay 1.5 (en). */
export const dec = (v: number | string): string => (LANG === "vi" ? String(v).replace(".", ",") : String(v));
/** Số lớn có dấu ngăn hàng nghìn: 12.500 (vi) hay 12,500 (en). */
export const big = (v: number): string => v.toLocaleString(LANG === "vi" ? "vi-VN" : "en-US");

/** Dịch ngay phần chữ vừa ghi vào trang, gọi trước khi đo bề rộng chữ (dom.ts gắn vào; tiếng Việt thì không làm gì). */
export const lang = { flush: (): void => {} };
