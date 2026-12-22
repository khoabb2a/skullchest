// Toán dùng chung cho lõi. Không import three, không dùng window/document.
//
// Math.sin, cos, atan2, hypot, pow của trình duyệt được phép sai khác nhau ở bit cuối (V8 trên Android/PC, JavaScriptCore
// trên iPhone), nên hai máy chơi chung hoặc máy chủ chạy lại nhật ký sẽ lệch dần. Lõi chỉ dùng các hàm dưới đây: chúng
// chỉ gồm cộng, trừ, nhân, chia và căn bậc hai theo chuẩn IEEE 754 nên ra đúng từng bit trên mọi máy (hệ số của fdlibm).
// tools/coop-check.ts làm nhiễu Math.* để chắc chắn lõi không gọi nhầm hàm của trình duyệt.

const PIO2_HI = 1.57079632673412561417;
const PIO2_LO = 6.07710050650619224932e-11;

function kSin(x: number): number {
  const z = x * x;
  return x + x * z * (-1.66666666666666324348e-1 + z * (8.33333333332248946124e-3 + z * (-1.98412698298579493134e-4 + z * (2.75573137070700676789e-6 + z * (-2.50507602534068634195e-8 + z * 1.58969099521155010221e-10)))));
}

function kCos(x: number): number {
  const z = x * x;
  return 1 - 0.5 * z + z * z * (4.16666666666666019037e-2 + z * (-1.38888888888741095749e-3 + z * (2.48015872894767294178e-5 + z * (-2.75573143513906633035e-7 + z * (2.0875723212981748279e-9 + z * -1.13596475577881948265e-11)))));
}

export function dsin(x: number): number {
  const n = Math.round(x / 1.5707963267948966), r = x - n * PIO2_HI - n * PIO2_LO;
  const q = ((n % 4) + 4) % 4;
  return q === 0 ? kSin(r) : q === 1 ? kCos(r) : q === 2 ? -kSin(r) : -kCos(r);
}

export function dcos(x: number): number {
  const n = Math.round(x / 1.5707963267948966), r = x - n * PIO2_HI - n * PIO2_LO;
  const q = ((n % 4) + 4) % 4;
  return q === 0 ? kCos(r) : q === 1 ? -kSin(r) : q === 2 ? -kCos(r) : kSin(r);
}

/** atan của số không âm. */
function datan(v: number): number {
  let x = v, hi = 0, lo = 0, red = true;
  if (x < 0.4375) red = false;
  else if (x < 0.6875) {
    x = (2 * x - 1) / (2 + x);
    hi = 0.463647609000806093515;
    lo = 2.26987774529616870924e-17;
  } else if (x < 1.1875) {
    x = (x - 1) / (x + 1);
    hi = 0.785398163397448278999;
    lo = 3.06161699786838301793e-17;
  } else if (x < 2.4375) {
    x = (x - 1.5) / (1 + 1.5 * x);
    hi = 0.982793723247329054082;
    lo = 1.39033110312309984516e-17;
  } else {
    x = -1 / x;
    hi = 1.5707963267948965580;
    lo = 6.12323399573676603587e-17;
  }
  const z = x * x, w = z * z;
  const a = z * (3.33333333333329318027e-1 + w * (1.42857142725034663711e-1 + w * (9.09088713343650656196e-2 + w * (6.66107313738753120669e-2 + w * (4.97687799461593236017e-2 + w * 1.62858201153657823623e-2)))));
  const b = w * (-1.99999999998764832476e-1 + w * (-1.11111104054623557880e-1 + w * (-7.69187620504482999495e-2 + w * (-5.83357013379057348645e-2 + w * -3.65315727442169155270e-2))));
  return red ? hi - (x * (a + b) - lo - x) : x - x * (a + b);
}

export function datan2(y: number, x: number): number {
  if (x === 0) return y > 0 ? Math.PI / 2 : y < 0 ? -Math.PI / 2 : 0;
  const a = datan(Math.abs(y / x)), t = x > 0 ? a : Math.PI - a;
  return y >= 0 ? t : -t;
}

export const hypot = (x: number, y: number): number => Math.sqrt(x * x + y * y);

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
export const fwdX = (a: number): number => dsin(a);
export const fwdZ = (a: number): number => dcos(a);
/** Mạn phải của tàu theo góc a. */
export const rightX = (a: number): number => -dcos(a);
export const rightZ = (a: number): number => dsin(a);

/** Hướng (góc) của vector (dx, dz) theo quy ước trên. */
export const heading = (dx: number, dz: number): number => datan2(dx, dz);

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
