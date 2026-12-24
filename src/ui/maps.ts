import { ART, type ArtName } from "./art";
import { hdSrc } from "./artHd";

// Bố cục các màn 2D vẽ trên ảnh (đảo nhà, hải đồ, bản đồ chương). Mọi toạ độ là % của ảnh nền,
// nên nút luôn nằm đúng chỗ trên tranh dù khung ảnh phóng to, cắt mép theo cỡ màn hình nào.

/**
 * Đặt ảnh nền vào khung cảnh. Khung giữ đúng tỉ lệ ảnh và phủ kín màn hình (CSS .scene),
 * ảnh hiện kiểu pixel (không làm mịn) vì đã được hạ về lưới pixel thật ở tools/art.mjs.
 */
/** Trình duyệt cũ (Safari) trả khung của phần tử có zoom theo đơn vị đã chia cho zoom; đo thử một lần để quy về điểm màn hình. */
let zoomQuirk: boolean | null = null;
function screenRect(e: Element): DOMRect {
  if (zoomQuirk === null) {
    const t = document.createElement("i");
    t.style.cssText = "position:fixed;left:0;top:0;width:100px;height:1px;zoom:0.5;visibility:hidden";
    document.body.append(t);
    zoomQuirk = t.getBoundingClientRect().width > 75;
    t.remove();
  }
  const r = e.getBoundingClientRect();
  if (!zoomQuirk) return r;
  let z = 1;
  for (let n: Element | null = e; n; n = n.parentElement) z *= Number(getComputedStyle(n).zoom) || 1;
  return z === 1 ? r : new DOMRect(r.x * z, r.y * z, r.width * z, r.height * z);
}

/** Màn hình cắt mép tranh (quá hẹp hoặc quá dẹt): kéo các nút sát mép vào trong, không chui dưới thanh nút (avoid). */
export function keepIn(els: Iterable<HTMLElement>, avoid: Iterable<Element>): void {
  const W = innerWidth, H = innerHeight, A = [...avoid].filter((e) => !e.closest("[hidden]")).map(screenRect).filter((r) => r.width > 0);
  for (const b of els) {
    b.style.marginLeft = b.style.marginTop = "";
    const r = screenRect(b);
    const dx = r.left < 6 ? 6 - r.left : r.right > W - 6 ? W - 6 - r.right : 0;
    let dy = r.top < 6 ? 6 - r.top : r.bottom > H - 6 ? H - 6 - r.bottom : 0;
    for (const a of A)
      if (r.left + dx < a.right + 3 && r.right + dx > a.left - 3 && r.top + dy < a.bottom + 3 && r.bottom + dy > a.top - 3) dy = a.top < H / 2 ? a.bottom + 4 - r.top : a.top - 4 - r.bottom;
    if (dx) b.style.marginLeft = `${Math.round(dx)}px`;
    if (dy) b.style.marginTop = `${Math.round(dy)}px`;
  }
}

export function mountScene(el: HTMLElement, art?: ArtName): void {
  const name = (art ?? el.dataset.art) as ArtName;
  const A = ART[name];
  el.style.setProperty("--ar", `${A.w} / ${A.h}`);
  el.style.setProperty("--arn", String(A.w / A.h));
  // khung có cảnh động tự vẽ hết các lớp thì không cần ảnh nền
  if (el.dataset.live !== undefined) return;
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
    img.src = hdSrc(name) ?? A.src;
    img.dataset.name = name;
  }
}

/** Độ rộng một sprite tính theo % độ rộng ảnh nền (cùng cỡ pixel nghệ thuật nên ghép vào khớp nét). */
export function widthPct(sprite: ArtName, bg: ArtName): number {
  return (ART[sprite].w / ART[bg].w) * 100;
}

/** Dải tranh tàu bay (fly-*): cỡ mỗi ô, số hướng mũi (hướng 0 quay về người xem), góc cúi camera (độ). tools/artlab vẽ theo đúng số này. */
export const FLY = { cell: 40, dirs: 16, pitch: 40 };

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
  2: { box: [16, 4, 48, 46], label: [42, 45] },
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

/** Hạt giống tinh lộ của từng chương: tranh nền (tools/artlab) và cảnh động dùng chung nên đường cong trùng khít. */
export const LANE_SEED: Record<number, number> = { 1: 4, 2: 9, 3: 15, 4: 23, 5: 31, 6: 37 };

function seeded(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export type Curve = [ax: number, ay: number, mx: number, my: number, cx: number, cy: number];
/** Điểm trên đường cong bậc hai, và hướng đi (đạo hàm). */
export const onCurve = ([ax, ay, mx, my, cx, cy]: Curve, t: number): [number, number, number, number] => {
  const u = 1 - t;
  return [u * u * ax + 2 * t * u * mx + t * t * cx, u * u * ay + 2 * t * u * my + t * t * cy, 2 * u * (mx - ax) + 2 * t * (cx - mx), 2 * u * (my - ay) + 2 * t * (cy - my)];
};

/** Các đoạn tinh lộ của một chương (% tranh). */
export function lanes(chapter: number): Curve[] {
  const nodes = CHAPTER_MAPS[chapter]?.nodes ?? [], r = seeded((LANE_SEED[chapter] ?? 1) + 3), out: Curve[] = [];
  for (let i = 0; i + 1 < nodes.length; i++) {
    const a = nodes[i]!, c = nodes[i + 1]!, mx = (a[0] + c[0]) / 2 + (r() - 0.5) * 7, my = (a[1] + c[1]) / 2 + (r() - 0.5) * 12;
    out.push([a[0], a[1], mx, my, c[0], c[1]]);
  }
  return out;
}

/** Tinh lộ nối sáu vùng trên tinh đồ (% tranh): tâm vùng và đường cong giữa hai vùng liền nhau. */
export const WORLD_HUBS: [number, number][] = [[14, 64], [32, 26], [44, 74], [73, 24], [69, 61], [89.5, 59]];
export const WORLD_LANES: Curve[] = WORLD_HUBS.slice(0, -1).map((a, i) => {
  const c = WORLD_HUBS[i + 1]!;
  return [a[0], a[1], (a[0] + c[0]) / 2 + (i % 2 ? 4 : -4), (a[1] + c[1]) / 2 - 7, c[0], c[1]];
});

export const CHAPTER_MAPS: Record<number, ChapterMap> = {
  1: {
    art: "region-1-1",
    nodes: [[14.5, 76], [24.7, 66.8], [34.5, 57], [31, 42.5], [28, 28.5], [44, 40.7], [55.5, 46], [65, 59], [75, 70], [86, 32]],
  },
  2: { art: "region-1-2", nodes: [[10, 32], [19.5, 48], [28, 67], [41, 79], [50, 61], [43.5, 37], [58, 26], [70, 40], [77, 62], [90, 74]] },
  3: { art: "region-1-3", nodes: [[90, 26], [78.5, 38], [67, 24], [56.5, 40], [63, 60], [49.5, 74], [36.5, 58], [30, 78], [19, 62], [13, 32]] },
  4: { art: "region-2-1", nodes: [[12, 74], [22, 56], [13.5, 34], [30, 25], [41, 44], [52, 64], [65, 76], [73, 55], [66, 32], [87, 29]] },
  // Mắt Bão: đường xoáy vòng quanh rồi vào tâm
  5: { art: "region-2-2", nodes: [[10.5, 62], [16, 37], [31, 25], [49, 23], [67, 26], [83, 40], [85, 63], [69, 76], [50, 77], [47, 50]] },
  // Ngai Sấm Sét: leo dần tới ngai ở mép phải
  6: { art: "region-2-3", nodes: [[12, 31], [20.5, 52], [13, 74], [31, 77], [43, 61], [33.5, 38], [49, 27], [62, 45], [70, 70], [87, 45]] },
};
