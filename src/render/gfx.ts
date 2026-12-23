import { loadText, saveText } from "../platform/storage";

// Chế độ đồ họa, chốt một lần lúc mở game (đổi chế độ thì tải lại trang):
//  - "pixel": đường vẽ gốc, ~300 dòng rồi phóng to theo lưới;
//  - "hd": nét cao, vật liệu PBR, ánh sáng môi trường, bóng mềm, quầng sáng (src/render/hd/).
// Lõi game, mô hình (Builder) và giao diện dùng chung; chỉ cách dựng bề mặt và đường vẽ khác nhau.

export type GfxMode = "pixel" | "hd";

function read(): GfxMode {
  if (typeof window === "undefined") return "pixel";
  const q = new URLSearchParams(location.search).get("gfx") ?? loadText("gfx");
  return q === "hd" || q === "pixel" ? q : "hd";
}

export const GFX = { mode: read() };
export const HD = GFX.mode === "hd";

/** Đổi chế độ: lưu lại rồi tải lại trang (hình, vật liệu dựng theo chế độ ngay từ đầu). */
export function setGfx(mode: GfxMode): void {
  saveText("gfx", mode);
  const u = new URL(location.href);
  // bộ nhớ trình duyệt bị chặn thì mang lựa chọn theo địa chỉ trang
  if (loadText("gfx") === mode) u.searchParams.delete("gfx");
  else u.searchParams.set("gfx", mode);
  try {
    history.replaceState(null, "", u);
    location.reload();
  } catch {
    location.replace(u);
  }
}
