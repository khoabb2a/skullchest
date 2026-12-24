import type { Cost } from "./progression";

// Chợ trạm (mở ở cấp thuyền trưởng 7): sáu món đổi mỗi ngày, rút theo ngày và hồ sơ (tất định), giá theo chương đang đi.
// Không bán gì bằng tiền thật; làm mới thêm bằng quảng cáo (1 lần/ngày) hoặc Hồng Ngọc.

export const MARKET = { slots: 6, refreshRubies: 10, adRefresh: 1 };

export interface OfferDef {
  id: string;
  weight: number;
  name: string;
  /** Hàng nhận và giá theo bậc chương k (1..6). gear: phẩm chất món trang bị ngẫu nhiên. */
  give: (k: number) => Cost & { gear?: number };
  price: (k: number) => Cost;
}

export const OFFER_POOL: OfferDef[] = [
  { id: "gear1", weight: 10, name: "Trang bị Lục", give: () => ({ gear: 1 }), price: (k) => ({ gold: 180 + 60 * k }) },
  { id: "gear2", weight: 9, name: "Trang bị Lam", give: () => ({ gear: 2 }), price: (k) => ({ gold: 620 + 140 * k }) },
  { id: "gear3", weight: 5, name: "Trang bị Tím", give: () => ({ gear: 3 }), price: (k) => ({ gold: 2000 + 300 * k, pearls: 2 }) },
  { id: "gear4", weight: 1.2, name: "Trang bị Vàng", give: () => ({ gear: 4 }), price: () => ({ rubies: 60, pearls: 8 }) },
  { id: "shards", weight: 9, name: "3 mảnh bản vẽ", give: () => ({ shards: 3 }), price: (k) => ({ gold: 260 + 60 * k }) },
  { id: "pearl", weight: 7, name: "2 Ngọc Sao", give: () => ({ pearls: 2 }), price: (k) => ({ gold: 520 + 160 * k }) },
  { id: "iron", weight: 8, name: "Kiện thép", give: (k) => ({ iron: 25 * k + 10 }), price: (k) => ({ gold: 130 * k + 60 }) },
  { id: "swap", weight: 9, name: "Đổi carbon lấy thép", give: (k) => ({ iron: 18 * k + 8 }), price: (k) => ({ wood: 40 * k + 10 }) },
  { id: "sellwood", weight: 8, name: "Bán carbon", give: (k) => ({ gold: 170 * k + 60 }), price: (k) => ({ wood: 55 * k + 15 }) },
  { id: "selliron", weight: 6, name: "Bán thép", give: (k) => ({ gold: 220 * k + 60 }), price: (k) => ({ iron: 50 * k + 10 }) },
  { id: "ruby", weight: 4, name: "Rương vàng", give: (k) => ({ gold: 900 * k + 400 }), price: () => ({ rubies: 15 }) },
];

/** Ô đầu luôn là quà miễn phí. */
export const FREE_GIFT = (k: number, day: number): Cost => [{ gold: 80 * k + 40 }, { wood: 12 * k + 6 }, { iron: 8 * k + 4 }, { shards: 1 }][day % 4]!;
