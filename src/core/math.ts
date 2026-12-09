// Toán dùng chung cho lõi. Không import three, không dùng window/document.

export const TAU = Math.PI * 2;
export const DEG = Math.PI / 180;

export const clamp = (v: number, a: number, b: number): number => (v < a ? a : v > b ? b : v);

/** Hiệu góc ngắn nhất từ a tới b, trong khoảng (-π, π]. */
export function angDiff(a: number, b: number): number {
  let d = (b - a) % TAU;
  if (d > Math.PI) d -= TAU;
  if (d <= -Math.PI) d += TAU;
  return d;
}

/** Hướng mũi tàu: góc a, mũi quay về (sin a, cos a) trên mặt phẳng x–z. */
export const fwdX = (a: number): number => Math.sin(a);
export const fwdZ = (a: number): number => Math.cos(a);
/** Mạn phải của tàu theo góc a. */
export const rightX = (a: number): number => -Math.cos(a);
export const rightZ = (a: number): number => Math.sin(a);

/** Hướng (góc) của vector (dx, dz) theo quy ước trên. */
export const heading = (dx: number, dz: number): number => Math.atan2(dx, dz);

export interface Rng {
  next(): number;
  range(a: number, b: number): number;
  int(a: number, b: number): number;
  pick<T>(arr: readonly T[]): T;
}

/** mulberry32: mọi ngẫu nhiên trong lõi đi qua seed để mô phỏng lặp lại được. */
export function makeRng(seed: number): Rng {
  let s = seed >>> 0;
  const next = (): number => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    range: (a, b) => a + next() * (b - a),
    int: (a, b) => Math.floor(a + next() * (b - a + 1)),
    pick: (arr) => arr[Math.floor(next() * arr.length) % arr.length] as (typeof arr)[number],
  };
}
