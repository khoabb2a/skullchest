import { ART, type ArtName } from "./art";

// Bố cục các màn 2D vẽ trên ảnh (đảo nhà, hải đồ, bản đồ chương). Mọi toạ độ là % của ảnh nền,
// nên nút luôn nằm đúng chỗ trên tranh dù khung ảnh phóng to, cắt mép theo cỡ màn hình nào.

/**
 * Đặt ảnh nền vào khung cảnh. Khung giữ đúng tỉ lệ ảnh và phủ kín màn hình (CSS .scene),
 * ảnh hiện kiểu pixel (không làm mịn) vì đã được hạ về lưới pixel thật ở tools/art.mjs.
 */
export function mountScene(el: HTMLElement, art?: ArtName): void {
  const name = (art ?? el.dataset.art) as ArtName;
  const A = ART[name];
  el.style.setProperty("--ar", `${A.w} / ${A.h}`);
  el.style.setProperty("--arn", String(A.w / A.h));
  let img = el.querySelector<HTMLImageElement>(":scope > img.art");
  if (!img) {
    img = document.createElement("img");
    img.className = "art";
    img.alt = "";
    img.draggable = false;
    img.decoding = "async";
    el.prepend(img);
  }
  if (img.dataset.name !== name) {
    img.src = A.src;
    img.dataset.name = name;
  }
}

/** Độ rộng một sprite tính theo % độ rộng ảnh nền (cùng cỡ pixel nghệ thuật nên ghép vào khớp nét). */
export function widthPct(sprite: ArtName, bg: ArtName): number {
  return (ART[sprite].w / ART[bg].w) * 100;
}

// ---------------- đảo nhà ----------------

/** Đi tới đâu khi chạm công trình: bản đồ, một thẻ của Xưởng tàu, hay một trang riêng. */
export type BuildingGo = { to: "map" } | { to: "yard"; tab: "ships" | "gear" | "forge" | "build" } | { to: "crew" } | { to: "market" };

export interface HomeBuilding {
  id: string;
  art: ArtName;
  name: string;
  /** Dòng nhỏ dưới tên: chức năng. */
  sub: string;
  /** Tâm đáy công trình (% ảnh đảo). Hàng trên đặt ở mép sau bãi đất để không bị hàng trước che. */
  x: number;
  y: number;
  go: BuildingGo;
  /** Tính năng khóa theo cấp thuyền trưởng (data/unlocks.ts). */
  feature?: "forge" | "tavern" | "market";
  /** Công trình trong data/progression.ts để hiện cấp. */
  building?: "lighthouse" | "forge" | "shipyard" | "tavern";
}

export const HOME_BUILDINGS: HomeBuilding[] = [
  { id: "lighthouse", art: "b-lighthouse", name: "Đài thiên văn", sub: "Tinh đồ", x: 35.3, y: 37.6, go: { to: "map" }, building: "lighthouse" },
  { id: "forge", art: "b-forge", name: "Lò rèn", sub: "Vũ khí", x: 50.4, y: 37.6, go: { to: "yard", tab: "forge" }, feature: "forge", building: "forge" },
  { id: "vault", art: "b-vault", name: "Kho báu", sub: "Trang bị", x: 65.4, y: 37.6, go: { to: "yard", tab: "gear" } },
  { id: "shipyard", art: "b-shipyard", name: "Xưởng tàu", sub: "Tàu", x: 34.3, y: 61.2, go: { to: "yard", tab: "ships" }, building: "shipyard" },
  { id: "market", art: "b-market", name: "Chợ", sub: "Cửa hàng", x: 50.3, y: 61.2, go: { to: "market" }, feature: "market" },
  { id: "tavern", art: "b-tavern", name: "Quán rượu", sub: "Phi hành đoàn", x: 66.5, y: 61.2, go: { to: "crew" }, feature: "tavern", building: "tavern" },
];

// ---------------- hải đồ thế giới ----------------

export interface WorldRegionLayout {
  /** Khung vùng trên tranh (% ảnh): x0, y0, x1, y1 — để phủ sương khi chưa mở. */
  box: [number, number, number, number];
  /** Chỗ đặt bảng tên vùng (vùng nước trống gần đảo). */
  label: [number, number];
}

export const WORLD_LAYOUT: Record<number, WorldRegionLayout> = {
  1: { box: [0, 43, 27, 86], label: [14, 40] },
  2: { box: [16, 4, 48, 46], label: [32, 45] },
  3: { box: [30, 57, 58, 92], label: [46, 60] },
  4: { box: [52, 3, 92, 40], label: [73, 12] },
  5: { box: [58, 42, 80, 79], label: [69, 45] },
  6: { box: [80, 36, 99, 82], label: [87.5, 32] },
};

// ---------------- bản đồ chương ----------------

export interface ChapterMap {
  art: ArtName;
  /** Vị trí nút màn theo thứ tự (màn lẻ trên bãi đất của đảo, màn chẵn ngoài biển giữa hai đảo, màn cuối ở hang trùm). */
  nodes: [number, number][];
}

export const CHAPTER_MAPS: Record<number, ChapterMap> = {
  1: {
    art: "region-1-1",
    nodes: [[14.5, 76], [24.7, 66.8], [34.5, 57], [31, 42.5], [28, 28.5], [44, 40.7], [55.5, 46], [65, 59], [75, 70], [86, 32]],
  },
  2: { art: "region-1-2", nodes: [[10, 32], [19.5, 48], [28, 67], [41, 79], [50, 61], [43.5, 37], [58, 26], [70, 40], [77, 62], [90, 74]] },
  3: { art: "region-1-3", nodes: [[90, 26], [78.5, 38], [67, 24], [56.5, 40], [63, 60], [49.5, 74], [36.5, 58], [30, 78], [19, 62], [13, 32]] },
  4: { art: "region-2-1", nodes: [[12, 74], [22, 56], [13.5, 34], [30, 25], [41, 44], [52, 64], [65, 76], [73, 55], [66, 32], [87, 29]] },
};
