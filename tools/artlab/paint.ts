// Vẽ 2D từng pixel cho nền tranh: nhiễu, tinh vân hoà sắc Bayer, sao, hành tinh, hố đen, sét, quầng sáng.
// Mọi thứ theo seed nên chạy lại ra đúng tranh cũ.

export type RGB = [number, number, number];
export const hex = (n: number): RGB => [(n >> 16) & 255, (n >> 8) & 255, n & 255];

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);
export const bayer = (x: number, y: number): number => BAYER[(y & 3) * 4 + (x & 3)]!;

export function hash2(x: number, y: number, s: number): number {
  let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(s | 0, 2147483647)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export function noise(x: number, y: number, s: number): number {
  const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0;
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  const a = hash2(x0, y0, s), b = hash2(x0 + 1, y0, s), c = hash2(x0, y0 + 1, s), d = hash2(x0 + 1, y0 + 1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

export function fbm(x: number, y: number, s: number, oct = 4): number {
  let v = 0, a = 0.5, n = 0;
  for (let i = 0; i < oct; i++) {
    v += a * noise(x, y, s + i * 17);
    n += a;
    a *= 0.5;
    x = x * 2.03 + 11.7;
    y = y * 2.03 + 5.3;
  }
  return v / n;
}

export const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);
export const smooth = (a: number, b: number, v: number): number => {
  const t = clamp01((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};

export function rand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Ảnh RGBA thấp độ phân giải. */
export class Layer {
  readonly d: Uint8ClampedArray;
  constructor(readonly w: number, readonly h: number, d?: Uint8ClampedArray) {
    this.d = d ?? new Uint8ClampedArray(w * h * 4);
  }

  /** Đặt màu (a = độ phủ 0..1, pha với màu đang có). */
  px(x: number, y: number, c: RGB, a = 1): void {
    x |= 0;
    y |= 0;
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    const i = (y * this.w + x) * 4, d = this.d;
    if (a >= 1 || d[i + 3] === 0) {
      d[i] = c[0];
      d[i + 1] = c[1];
      d[i + 2] = c[2];
      d[i + 3] = 255;
      return;
    }
    d[i] = d[i]! + (c[0] - d[i]!) * a;
    d[i + 1] = d[i + 1]! + (c[1] - d[i + 1]!) * a;
    d[i + 2] = d[i + 2]! + (c[2] - d[i + 2]!) * a;
  }

  /** Cộng sáng (quầng, tia). */
  add(x: number, y: number, c: RGB, a: number): void {
    x |= 0;
    y |= 0;
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    const i = (y * this.w + x) * 4, d = this.d;
    if (!d[i + 3]) return;
    d[i] = Math.min(255, d[i]! + c[0] * a);
    d[i + 1] = Math.min(255, d[i + 1]! + c[1] * a);
    d[i + 2] = Math.min(255, d[i + 2]! + c[2] * a);
  }

  /** Dán ảnh khác lên (alpha 0 hoặc 1). */
  blit(o: Layer, dx = 0, dy = 0): this {
    for (let y = 0; y < o.h; y++)
      for (let x = 0; x < o.w; x++) {
        const i = (y * o.w + x) * 4;
        if (o.d[i + 3]! > 127) this.px(x + dx, y + dy, [o.d[i]!, o.d[i + 1]!, o.d[i + 2]!]);
      }
    return this;
  }

  /** Chọn bậc màu của dải theo giá trị 0..1 với hoà sắc Bayer. */
  ramp(x: number, y: number, ramp: number[], v: number, a = 1): void {
    const k = v * (ramp.length - 1), i = Math.min(ramp.length - 1, Math.max(0, Math.floor(k + bayer(x, y))));
    this.px(x, y, hex(ramp[i]!), a);
  }

  each(f: (x: number, y: number) => void): this {
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) f(x, y);
    return this;
  }

  /** Quầng sáng tròn hoà sắc từng bậc. */
  glow(cx: number, cy: number, r: number, c: number, k: number, sy = 1): this {
    const C = hex(c);
    for (let y = Math.floor(cy - r * sy); y <= cy + r * sy; y++)
      for (let x = Math.floor(cx - r); x <= cx + r; x++) {
        const d = Math.hypot(x - cx, (y - cy) / sy) / r;
        if (d >= 1) continue;
        const v = (1 - d) * (1 - d) * 5;
        const s = Math.floor(v + bayer(x, y)) / 5;
        if (s > 0) this.add(x, y, C, s * k);
      }
    return this;
  }

  line(x0: number, y0: number, x1: number, y1: number, c: number, w = 1, a = 1): this {
    const n = Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))) || 1, C = hex(c);
    for (let i = 0; i <= n; i++) {
      const x = Math.round(x0 + ((x1 - x0) * i) / n), y = Math.round(y0 + ((y1 - y0) * i) / n);
      for (let k = 0; k < w; k++) for (let j = 0; j < w; j++) this.px(x + k - ((w - 1) >> 1), y + j - ((w - 1) >> 1), C, a);
    }
    return this;
  }

  /** Bitmap chữ → ô vuông cell×cell. */
  bitmap(bmp: string[], pal: Record<string, number>, x0: number, y0: number, cell = 1, a = 1): this {
    bmp.forEach((row, r) => {
      for (let c = 0; c < row.length; c++) {
        const p = pal[row[c]!];
        if (p === undefined) continue;
        for (let j = 0; j < cell; j++) for (let i = 0; i < cell; i++) this.px(x0 + c * cell + i, y0 + r * cell + j, hex(p), a);
      }
    });
    return this;
  }

  url(): string {
    const cv = document.createElement("canvas");
    cv.width = this.w;
    cv.height = this.h;
    cv.getContext("2d")!.putImageData(new ImageData(new Uint8ClampedArray(this.d), this.w, this.h), 0, 0);
    return cv.toDataURL("image/png");
  }
}

export interface Cloud {
  /** Dải màu từ rìa đám tới lõi. */
  ramp: number[];
  scale: number;
  seed: number;
  /** Ngưỡng bắt đầu có mây, và độ dày. */
  thr: number;
  gain: number;
  /** Mặt nạ theo (u, v) 0..1. */
  mask?: (u: number, v: number) => number;
  warp?: number;
}

export interface SpaceOpt {
  seed: number;
  /** Dải nền từ tối tới sáng. */
  base: number[];
  baseMask?: (u: number, v: number) => number;
  clouds?: Cloud[];
  /** Số sao trên 10.000 pixel. */
  stars?: number;
}

/** Nền vũ trụ: nền xanh than hai ba bậc, tinh vân nhiều lớp hoà sắc, sao nhỏ và vài sao chữ thập. */
export function space(w: number, h: number, o: SpaceOpt): Layer {
  const L = new Layer(w, h), k = 1 / Math.max(w, h);
  L.each((x, y) => {
    const u = x / w, v = y / h;
    const m = o.baseMask ? o.baseMask(u, v) : 0.5;
    L.ramp(x, y, o.base, clamp01(m * 0.7 + (fbm(x * k * 3, y * k * 3, o.seed) - 0.5) * 0.9));
  });
  for (const C of o.clouds ?? [])
    L.each((x, y) => {
      const m = C.mask ? C.mask(x / w, y / h) : 1;
      if (m <= 0) return;
      const px = x / C.scale, py = y / C.scale;
      const wx = C.warp ? (fbm(px * 0.7 + 3, py * 0.7, C.seed + 91) - 0.5) * C.warp : 0, wy = C.warp ? (fbm(px * 0.7, py * 0.7 + 7, C.seed + 57) - 0.5) * C.warp : 0;
      const n = (fbm(px + wx, py + wy, C.seed, 5) - C.thr) * C.gain * m;
      if (n <= 0) return;
      const i = Math.floor(n * C.ramp.length - bayer(x, y));
      if (i < 0) return;
      L.px(x, y, hex(C.ramp[Math.min(C.ramp.length - 1, i)]!));
    });
  stars(L, o.seed + 5, ((o.stars ?? 22) * w * h) / 10000);
  return L;
}

export function stars(L: Layer, seed: number, n: number, skip?: (x: number, y: number) => boolean): void {
  const r = rand(seed);
  for (let i = 0; i < n; i++) {
    const x = Math.floor(r() * L.w), y = Math.floor(r() * L.h), t = r(), c = r();
    if (skip?.(x, y)) continue;
    const col = c < 0.6 ? 0xcfe0ff : c < 0.8 ? 0x8fb4ff : c < 0.92 ? 0xffe6b0 : 0xffb0c8;
    if (t < 0.72) L.px(x, y, hex(col), 0.55);
    else if (t < 0.965) L.px(x, y, hex(col));
    else {
      L.px(x, y, [255, 255, 255]);
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) L.px(x + dx, y + dy, hex(col), 0.75);
      if (t > 0.988) for (const [dx, dy] of [[2, 0], [-2, 0], [0, 2], [0, -2]] as const) L.px(x + dx, y + dy, hex(col), 0.4);
    }
  }
}

export interface PlanetOpt {
  /** Dải màu đất từ tối tới sáng cho hai loại bề mặt. */
  a: number[];
  b?: number[];
  scale?: number;
  seed: number;
  /** Mức chia hai loại bề mặt; bands = sọc khí ngang. */
  mix?: number;
  bands?: boolean;
  light?: [number, number, number];
  ring?: { ramp: number[]; r0: number; r1: number; tilt: number; rot: number };
  /** Khe nứt phát sáng (hành tinh dung nham). */
  cracks?: number[];
  halo?: number;
}

/** Hành tinh kiểu tranh pixel: khối cầu tô bậc, bề mặt nhiễu, viền tối, vành đai trước và sau. */
export function planet(L: Layer, cx: number, cy: number, r: number, o: PlanetOpt): void {
  const l = o.light ?? [-0.55, -0.6, 0.58], ll = Math.hypot(...l), S = o.scale ?? 2.4;
  if (o.halo) L.glow(cx, cy, r * 1.55, o.halo, 0.42);
  const ring = (front: boolean): void => {
    const R = o.ring;
    if (!R) return;
    const M = r * R.r1, ca = Math.cos(R.rot), sa = Math.sin(R.rot);
    for (let y = Math.floor(cy - M); y <= cy + M; y++)
      for (let x = Math.floor(cx - M); x <= cx + M; x++) {
        const dx = x - cx, dy = y - cy, u = dx * ca + dy * sa, v = (-dx * sa + dy * ca) / R.tilt;
        if (v > 0 !== front) continue;
        const d = Math.hypot(u, v) / r;
        if (d < R.r0 || d > R.r1) continue;
        const k = (d - R.r0) / (R.r1 - R.r0), gap = Math.abs(k - 0.62) < 0.06;
        if (gap || hash2(Math.floor(k * 14), 3, o.seed) < 0.12) continue;
        // bóng hành tinh đổ lên vành phía sau
        const sh = !front && Math.hypot(dx + l[0] * r * 0.6, dy + l[1] * r * 0.6) < r * 1.02 ? 0.45 : 1;
        L.ramp(x, y, R.ramp, clamp01((0.35 + 0.65 * noise(k * 9, 1.5, o.seed + 3)) * sh));
      }
  };
  ring(false);
  for (let y = Math.floor(cy - r); y <= cy + r; y++)
    for (let x = Math.floor(cx - r); x <= cx + r; x++) {
      const nx = (x + 0.5 - cx) / r, ny = (y + 0.5 - cy) / r, rr = nx * nx + ny * ny;
      if (rr >= 1) continue;
      const nz = Math.sqrt(1 - rr);
      const lam = (nx * l[0] + ny * l[1] + nz * l[2]) / ll;
      const lon = Math.atan2(nx, nz), tex = o.bands ? fbm(lon * 0.7 + 4, ny * S * 2.2 + fbm(lon * 2, ny * 5, o.seed + 9) * 0.6, o.seed) : fbm(lon * S + 4, ny * S * 1.4 + 2, o.seed, 5);
      const useB = o.b && tex > (o.mix ?? 0.52);
      let t = clamp01(lam * 0.85 + 0.18 + (tex - 0.5) * 0.35);
      if (rr > 0.9) t *= 0.75;
      if (rr > 1 - 2.4 / r) L.px(x, y, hex(0x0b0e22));
      else L.ramp(x, y, useB ? o.b! : o.a, t);
      if (o.cracks && rr < 0.93) {
        const q = Math.abs(fbm(lon * S * 1.7 + 9, ny * S * 2.2, o.seed + 21, 4) - 0.5);
        if (q < 0.022) L.px(x, y, hex(o.cracks[o.cracks.length - 1]!));
        else if (q < 0.045) L.px(x, y, hex(o.cracks[Math.max(0, o.cracks.length - 2)]!));
        else if (q < 0.065 && bayer(x, y) < 0.5) L.px(x, y, hex(o.cracks[0]!));
      }
    }
  ring(true);
}

/** Tia sét gấp khúc có nhánh. */
export function bolt(L: Layer, x0: number, y0: number, x1: number, y1: number, seed: number, core = 0xf4ecff, halo = 0xa078ff, depth = 0): void {
  const r = rand(seed), n = Math.max(4, Math.round(Math.hypot(x1 - x0, y1 - y0) / 7));
  let px = x0, py = y0;
  for (let i = 1; i <= n; i++) {
    const k = i / n, j = i === n ? 0 : 6;
    const x = x0 + (x1 - x0) * k + (r() - 0.5) * j * 2, y = y0 + (y1 - y0) * k + (r() - 0.5) * j;
    L.glow((px + x) / 2, (py + y) / 2, depth ? 5 : 8, halo, 0.35);
    L.line(px, py, x, y, core, 1);
    if (depth < 1 && r() < 0.35) bolt(L, x, y, x + (r() - 0.5) * 34, y + 8 + r() * 18, seed * 3 + i, core, halo, depth + 1);
    px = x;
    py = y;
  }
}

/** Hố đen: đĩa bồi tụ nghiêng xoáy, vành sáng, tâm đen; nửa trước của đĩa đè lên tâm. */
export function blackHole(L: Layer, cx: number, cy: number, r: number, tilt: number, rot: number, seed: number, ramp: number[]): void {
  const ca = Math.cos(rot), sa = Math.sin(rot), M = r * 4.2;
  L.glow(cx, cy, r * 4.4, ramp[1]!, 0.4, 0.8);
  const disc = (front: boolean): void => {
    for (let y = Math.floor(cy - M); y <= cy + M; y++)
      for (let x = Math.floor(cx - M); x <= cx + M; x++) {
        const dx = x - cx, dy = y - cy, u = dx * ca + dy * sa, v = (-dx * sa + dy * ca) / tilt;
        if (v > 0 !== front) continue;
        const d = Math.hypot(u, v) / r;
        if (d < 1.15 || d > 4) continue;
        const a = Math.atan2(v, u), sw = a + 2.6 * Math.log(d);
        const n = fbm(Math.cos(sw) * 2.2 + d * 0.9 + 5, Math.sin(sw) * 2.2 + 5, seed, 4);
        const k = (1.55 - (d - 1.15) / 2.0) * (0.35 + n * 1.05) - (d > 2.6 ? (d - 2.6) * 0.55 : 0);
        if (k <= 0.18) continue;
        const i = Math.floor(clamp01(k) * (ramp.length - 1) + bayer(x, y));
        if (i > 0) L.px(x, y, hex(ramp[Math.min(ramp.length - 1, i)]!));
      }
  };
  disc(false);
  for (let y = Math.floor(cy - r * 1.3); y <= cy + r * 1.3; y++)
    for (let x = Math.floor(cx - r * 1.3); x <= cx + r * 1.3; x++) {
      const d = Math.hypot(x - cx, y - cy) / r;
      if (d < 1) L.px(x, y, [5, 3, 12]);
      else if (d < 1.12) L.px(x, y, hex(ramp[ramp.length - 1]!));
      else if (d < 1.24 && bayer(x, y) < 0.6) L.px(x, y, hex(ramp[ramp.length - 2]!));
    }
  disc(true);
}
