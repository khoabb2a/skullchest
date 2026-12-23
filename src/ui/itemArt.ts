import type { GearSlot } from "../data/gear";
import { ART, type ArtName } from "./art";
import { hdSrc } from "./artHd";

// Tranh vật phẩm (ảnh AI đã hạ lưới pixel) cho trang bị, rương chương, chiến lợi phẩm.

/** Ảnh trang bị theo ô và phẩm chất (Trắng → Vàng): phẩm chất cao đổi sang tranh "xịn" hơn. */
const GEAR_ART: Record<GearSlot, [ArtName, ArtName, ArtName, ArtName, ArtName]> = {
  ordnance: ["g-cannon-bronze", "g-cannon-bronze", "g-cannon-iron", "g-cannon-iron", "g-cannon-storm"],
  hull: ["g-hull-wood", "g-hull-wood", "g-hull-iron", "g-hull-iron", "g-hull-iron"],
  loader: ["g-cannon-double", "g-cannon-double", "g-cannon-double", "g-cannon-double", "g-cannon-double"],
  sails: ["g-sail-canvas", "g-sail-canvas", "g-sail-red", "g-sail-skull", "g-sail-gold"],
  figurehead: ["g-bow-ram", "g-bow-ram", "g-bow-ram", "g-bow-figure", "g-bow-figure"],
  compass: ["g-spyglass", "g-spyglass", "g-wheel-wood", "g-wheel-brass", "g-wheel-brass"],
};

export function gearArt(slot: GearSlot, rarity = 0): ArtName {
  return GEAR_ART[slot][Math.max(0, Math.min(4, rarity))]!;
}

/** Rương chương theo mốc sao (gỗ → sắt → vàng). */
export const CHEST_ART: ArtName[] = ["i-chest-wood", "i-chest-iron", "i-chest-gold"];

/** Thẻ <img> cho một tranh pixel; cỡ hiển thị do CSS quyết định. */
export function artImg(name: ArtName, cls = "", alt = ""): string {
  const A = ART[name], hd = hdSrc(name);
  if (hd) return `<img class="hdP${cls ? ` ${cls}` : ""}" src="${hd}" width="${A.w}" height="${A.h}" alt="${alt}" draggable="false">`;
  return `<img class="px${cls ? ` ${cls}` : ""}" src="${A.src}" width="${A.w}" height="${A.h}" alt="${alt}" draggable="false">`;
}
