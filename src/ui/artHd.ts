import { HD } from "../render/gfx";

// Ảnh phi thuyền nét cao (tools/art3d-hd.mjs → src/art/hd): tên trùng tranh pixel, khung rộng hơn mỗi bên HD_PAD đơn vị pixel gốc.

const FILES = import.meta.glob<string>("../art/hd/*.webp", { eager: true, query: "?url", import: "default" });
const SRC = new Map(Object.entries(FILES).map(([p, u]) => [p.slice(p.lastIndexOf("/") + 1, -5), u]));

/** Khung gốc 176×116, lề thêm mỗi bên. */
export const HD_PAD = [22, 14] as const;
export const HD_BOX = [176, 116] as const;

/** Địa chỉ ảnh nét cao của một tranh (undefined: chế độ pixel, hoặc tranh này chưa có bản nét cao). */
export const hdSrc = (name: string): string | undefined => (HD ? SRC.get(name) : undefined);

const cache = new Map<string, HTMLImageElement>();
/** Ảnh nét cao để vẽ lên canvas, mỗi ảnh tải một lần. */
export function hdPic(name: string): HTMLImageElement | null {
  const src = hdSrc(name);
  if (!src) return null;
  let im = cache.get(name);
  if (!im) {
    im = new Image();
    im.decoding = "async";
    im.src = src;
    cache.set(name, im);
  }
  return im;
}
