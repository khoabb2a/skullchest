import { ART, type ArtName } from "./art";

// Ảnh tranh dùng để vẽ lên canvas (cảnh động, phi thuyền ở Xưởng): mỗi tranh tải một lần, dùng chung.

const cache = new Map<ArtName, HTMLImageElement>();

export function pic(name: ArtName): HTMLImageElement {
  let im = cache.get(name);
  if (!im) {
    im = new Image();
    im.decoding = "async";
    im.src = ART[name].src;
    cache.set(name, im);
  }
  return im;
}

export const ready = (im: HTMLImageElement): boolean => im.complete && im.naturalWidth > 0;

/** Máy bật "giảm chuyển động": cảnh động chỉ vẽ một khung tĩnh. */
export const still = (): boolean => matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Số giả ngẫu nhiên 0..1 cố định theo chỉ số: vẽ lại trang thì sao, hạt không nhảy chỗ. */
export function rnd(i: number, s = 0): number {
  let h = (Math.imul(i + 1, 374761393) + Math.imul(s + 7, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
