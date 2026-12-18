import type { Cost } from "./progression";

// Drone hộ tống: bay vòng quanh tàu ta, tự bay đi nhặt hàng trôi xa rồi mang về khoang, bắn tia nhỏ vào tàu địch gần.
// Mua và nâng ở Xưởng (3 cấp). Mọi con số ở đây; lõi ở core/drones.ts.

export const DRONES = {
  /** Mỗi cấp: số drone, sát thương mỗi phát, giá nâng lên cấp này. */
  levels: [
    { count: 1, damage: 6, cost: { gold: 300, iron: 10 } as Cost },
    { count: 2, damage: 7, cost: { gold: 700, iron: 25 } as Cost },
    { count: 2, damage: 10, cost: { gold: 1400, iron: 45, wood: 20 } as Cost },
  ],
  /** Bán kính bay vòng, tốc độ bay, tầm đi nhặt hàng (tính từ tàu ta), tầm bắn, nhịp bắn (giây), tốc độ đạn. */
  orbit: 1.9,
  speed: 10,
  fetchRange: 8,
  fireRange: 7,
  cooldown: 0.9,
  projectileSpeed: 18,
} as const;
