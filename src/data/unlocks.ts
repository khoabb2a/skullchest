// Mở tính năng theo cấp thuyền trưởng (GDD v2, mục "Mở tính năng và nhiệm vụ dẫn dắt"): 5 phút đầu chỉ có lái tàu
// và bắn; mỗi tính năng mới mở kèm 1–2 nhiệm vụ giới thiệu. Ô trang bị mở theo src/data/gear.ts.

export type FeatureId = "drones" | "forge" | "merge" | "tavern" | "market" | "dungeon" | "evolve" | "tower" | "bosshunt" | "arena";

export interface FeatureDef {
  id: FeatureId;
  level: number;
  name: string;
  /** Đã làm trong bản này chưa (chưa làm thì hiện "sắp có"). */
  ready: boolean;
}

export const FEATURES: FeatureDef[] = [
  { id: "drones", level: 4, name: "Drone hộ tống", ready: true },
  { id: "forge", level: 3, name: "Lò rèn: học bản vẽ, đổi vũ khí lắp sẵn", ready: true },
  { id: "merge", level: 5, name: "Ghép đồ", ready: true },
  { id: "tavern", level: 7, name: "Quán rượu: sĩ quan đi cùng", ready: true },
  { id: "market", level: 7, name: "Chợ trạm", ready: false },
  { id: "dungeon", level: 10, name: "Phó bản ngày", ready: false },
  { id: "evolve", level: 12, name: "Tiến hóa tàu", ready: false },
  { id: "tower", level: 15, name: "Tháp Vực Thẳm", ready: false },
  { id: "bosshunt", level: 15, name: "Săn boss", ready: false },
  { id: "arena", level: 20, name: "Đấu trường", ready: false },
];

export function featureLevel(id: FeatureId): number {
  return FEATURES.find((f) => f.id === id)?.level ?? 1;
}
