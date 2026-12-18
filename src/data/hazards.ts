// Hiểm họa không gian theo vùng (GDD bản không gian): mỗi vùng một loại, bật từ màn thứ `fromStage` của mỗi chương.
// Mọi con số ở đây; lõi ở core/hazard.ts. Hiểm họa trúng cả ta lẫn địch.

export type HazardId = "meteors" | "storm" | "nebula" | "gravity";

export const HAZARD_INFO: Record<HazardId, { name: string; desc: string }> = {
  meteors: { name: "Mưa thiên thạch", desc: "Thiên thạch rơi theo đợt, vòng đỏ báo chỗ rơi; trúng cả ta lẫn địch" },
  storm: { name: "Bão điện từ", desc: "Từng cơn bão tắt mọi khiên năng lượng; có báo trước vài giây" },
  nebula: { name: "Tinh vân", desc: "Trong đám tinh vân, tầm bắn của mọi tàu giảm 40%" },
  gravity: { name: "Giếng hấp dẫn", desc: "Hố hấp dẫn kéo mọi tàu vào tâm; sát tâm bị nghiền nát dần" },
};

export const HAZARD = {
  /** Mưa thiên thạch: mỗi đợt cách nhau, số viên, toả quanh tàu ta (phần còn lại rơi quanh địch), thời gian báo, bán kính nổ, sát thương. */
  meteors: { every: [7, 10] as [number, number], count: [3, 5] as [number, number], spread: 8, nearPlayer: 0.6, delay: 1.7, r: 1.8, damage: 36, armorPen: 6 },
  /** Bão điện từ: cách nhau, báo trước, kéo dài. */
  storm: { every: [20, 26] as [number, number], warn: 3, duration: 6 },
  /** Tinh vân: số đám, bán kính, hệ số tầm bắn trong đám. */
  nebula: { clouds: [3, 5] as [number, number], radius: [5, 8] as [number, number], rangeMult: 0.6 },
  /** Giếng hấp dẫn: số giếng, bán kính hút, tốc độ hút tối đa, bán kính nghiền, sát thương mỗi giây trong lõi. */
  gravity: { wells: [1, 2] as [number, number], radius: 9, pull: 3.2, core: 1.4, dps: 25 },
  /** Vùng (REGIONS.id) → hiểm họa. */
  byRegion: { 1: "meteors", 2: "storm", 3: "nebula", 4: "meteors", 5: "storm", 6: "gravity" } as Record<number, HazardId>,
  /** Bật từ màn thứ mấy của chương (các màn đầu để học chơi). */
  fromStage: 4,
};
