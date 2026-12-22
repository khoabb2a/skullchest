// Tính chất tinh nhuệ của địch ở phó bản, tháp và săn boss: một chữ thêm vào lớp tàu ("navy_patrol*swift" trong đợt địch).
// Hào quang dưới tàu báo tính chất (màu ở render/foefx.ts).

export type AffixId = "swift" | "armored" | "fierce" | "volatile" | "regen" | "shielded";

export interface AffixDef {
  id: AffixId;
  name: string;
  desc: string;
  hp?: number;
  armor?: number;
  speed?: number;
  dmg?: number;
  /** Hồi máu mỗi giây (phần máu tối đa). */
  regen?: number;
  /** Khiên bằng phần máu tối đa. */
  shield?: number;
  /** Nổ khi bị hạ: bán kính, sát thương, thời gian báo. */
  blast?: { r: number; damage: number; delay: number };
}

export const AFFIXES: Record<AffixId, AffixDef> = {
  swift: { id: "swift", name: "Nhanh nhẹn", desc: "chạy và quay nhanh hơn 35%", speed: 0.35 },
  armored: { id: "armored", name: "Giáp dày", desc: "giáp +25, máu +15%", armor: 25, hp: 0.15 },
  fierce: { id: "fierce", name: "Hung bạo", desc: "sát thương +35%", dmg: 0.35 },
  volatile: { id: "volatile", name: "Bất ổn", desc: "nổ tung khi bị hạ, tránh xa vòng đỏ", blast: { r: 3, damage: 60, delay: 0.9 } },
  regen: { id: "regen", name: "Tự lành", desc: "hồi 2% máu mỗi giây", regen: 0.02 },
  shielded: { id: "shielded", name: "Có khiên", desc: "khiên năng lượng bằng 40% máu", shield: 0.4 },
};
export const AFFIX_IDS = Object.keys(AFFIXES) as AffixId[];
