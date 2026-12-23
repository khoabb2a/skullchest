import { loadNumber, loadText, saveNumber, saveText } from "../platform/storage";

// Cách vẽ, chốt một lần lúc mở game:
//  - "hd": nét cao, bản chính (Khoa chọn 24/12/2026). Vật liệu PBR, ánh sáng môi trường, bóng mềm, quầng sáng (src/render/hd/);
//  - "pixel": đường vẽ gốc, ~300 dòng rồi phóng to theo lưới. Người chơi không chọn được nữa, chỉ còn là bản nhẹ dự phòng cho máy
//    không chạy nổi nét cao, và để kiểm bằng `?gfx=pixel`.
// Lõi game, mô hình (Builder) và giao diện dùng chung; chỉ cách dựng bề mặt và đường vẽ khác nhau.

export type GfxMode = "pixel" | "hd";

/** Tên file bản build (có mã băm): máy đã lùi về bản nhẹ thì mỗi bản build mới lại được thử nét cao một lần. */
const BUILD = import.meta.url.replace(/\?.*/, "").split("/").pop() ?? "";
/** Sập chừng này lần thì thôi nét cao. */
const MAX_CRASH = 3;

const asked = typeof window === "undefined" ? "pixel" : new URLSearchParams(location.search).get("gfx");

function read(): GfxMode {
  if (asked === "hd" || asked === "pixel") return asked;
  return loadText("gfxfail") === BUILD ? "pixel" : "hd";
}

export const GFX = { mode: read() };
export const HD = GFX.mode === "hd";

/** Nét cao không chạy được trên máy này: ghi nhớ rồi tải lại trang bằng bản nhẹ. */
export function fallBack(): void {
  if (!HD) return;
  saveText("gfxfail", BUILD);
  saveText("gfxsay", "1");
  saveNumber("hdcrash", 0);
  const u = new URL(location.href);
  // bộ nhớ trình duyệt bị chặn (hoặc đang ép ?gfx=hd) thì mang lựa chọn theo địa chỉ trang
  if (loadText("gfxfail") === BUILD && !asked) location.reload();
  else {
    u.searchParams.set("gfx", "pixel");
    location.replace(u);
  }
}

/** Ghi thêm một lần sập; tới ngưỡng thì trả true (người gọi lùi về bản nhẹ). */
export function crashed(): boolean {
  const n = loadNumber("hdcrash") + 1;
  saveNumber("hdcrash", n);
  return n >= MAX_CRASH;
}

/**
 * Canh sập ngầm: máy yếu hết bộ nhớ thì trình duyệt giết trang rồi tự mở lại, không báo gì. Trang còn sống và đang hiện thì cờ "hdlive"
 * bật; đóng trang hay chuyển ứng dụng bình thường đều kịp tắt cờ, nên lúc mở mà cờ còn bật là lần trước đã sập.
 */
export function watchCrash(): void {
  if (!HD || asked) return;
  if (loadText("hdlive") === "1" && crashed()) {
    saveText("hdlive", "0");
    fallBack();
    return;
  }
  const live = (): void => saveText("hdlive", document.hidden ? "0" : "1");
  live();
  document.addEventListener("visibilitychange", live);
  addEventListener("pagehide", () => saveText("hdlive", "0"));
  // chơi êm năm phút thì xoá sổ những lần sập cũ
  setTimeout(() => saveNumber("hdcrash", 0), 300_000);
}
