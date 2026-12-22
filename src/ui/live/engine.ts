import type { ArtName } from "../art";
import { FLY } from "../maps";
import { pic, ready, rnd, still } from "../pics";

// Cảnh động 2D cho các màn ngoài trận: mỗi cảnh là một canvas đúng lưới pixel của tranh, vẽ lại khoảng 30 khung mỗi giây bằng code.
// Ở đây là đồ nghề chung: vòng vẽ, sao nhấp nháy, lửa động cơ, quầng sáng, nổ, sét, sao băng, tàu bay 16 hướng.

export type G = CanvasRenderingContext2D;
export const TAU = Math.PI * 2;

export abstract class Live {
  protected cv: HTMLCanvasElement | null = null;
  protected g!: G;
  private last = 0;
  private drawn = false;
  /** Giây trôi qua của cảnh (dừng khi cảnh ẩn). */
  protected t = 0;

  constructor(protected readonly W: number, protected readonly H: number, private readonly cls = "") {}

  /** Đặt canvas vào khung cảnh (dưới các nút). */
  mount(host: HTMLElement): void {
    if (this.cv) return;
    const cv = document.createElement("canvas");
    cv.width = this.W;
    cv.height = this.H;
    cv.className = `live ${this.cls}`.trim();
    cv.setAttribute("aria-hidden", "true");
    const img = host.querySelector(":scope > img.art");
    if (img) img.after(cv);
    else host.prepend(cv);
    this.cv = cv;
    this.g = cv.getContext("2d")!;
    this.g.imageSmoothingEnabled = false;
  }

  /** Gọi mỗi khung hình khi cảnh đang hiện. slow: có bảng che phía trên, vẽ thưa hơn cho đỡ tốn pin. */
  tick(now: number, slow = false): void {
    if (!this.cv) return;
    const dt = Math.min(0.1, (now - this.last) / 1000);
    if (still()) {
      // giảm chuyển động: vẽ một khung tĩnh, vẽ lại khi tranh vừa tải xong hoặc trạng thái đổi
      if (this.drawn && now - this.last < 1000) return;
      this.last = now;
      this.drawn = true;
      this.draw(0);
      return;
    }
    if (now - this.last < (slow ? 95 : 30)) return;
    this.last = now;
    this.t += dt;
    this.draw(dt);
  }

  protected abstract draw(dt: number): void;
}

// ---------------- tranh ----------------

export function img(g: G, name: ArtName, x: number, y: number): boolean {
  const im = pic(name);
  if (!ready(im)) return false;
  g.drawImage(im, Math.round(x), Math.round(y));
  return true;
}

/** Nền trời dịch nhẹ sang ngang (dx nguyên): mép hở được kéo giãn từ cột mép tranh. */
export function sky(g: G, name: ArtName, dx: number, W: number, H: number): void {
  const im = pic(name);
  if (!ready(im)) return;
  dx = Math.round(dx);
  g.drawImage(im, dx, 0);
  if (dx > 0) g.drawImage(im, 0, 0, 1, H, 0, 0, dx, H);
  else if (dx < 0) g.drawImage(im, W - 1, 0, 1, H, W + dx, 0, -dx, H);
}

/** Bản xám tối của một tranh (công trình chưa mở). */
const greyCache = new Map<string, HTMLCanvasElement>();
export function grey(name: ArtName): HTMLCanvasElement | null {
  const hit = greyCache.get(name);
  if (hit) return hit;
  const im = pic(name);
  if (!ready(im)) return null;
  const cv = document.createElement("canvas");
  cv.width = im.naturalWidth;
  cv.height = im.naturalHeight;
  const g = cv.getContext("2d")!;
  g.drawImage(im, 0, 0);
  const d = g.getImageData(0, 0, cv.width, cv.height);
  for (let i = 0; i < d.data.length; i += 4) {
    const l = d.data[i]! * 0.3 + d.data[i + 1]! * 0.55 + d.data[i + 2]! * 0.15;
    for (let k = 0; k < 3; k++) d.data[i + k] = (l * 0.62 + d.data[i + k]! * 0.38) * [0.72, 0.74, 0.86][k]!;
  }
  g.putImageData(d, 0, 0);
  greyCache.set(name, cv);
  return cv;
}

// ---------------- sao nhấp nháy ----------------

interface Twinkle {
  x: number;
  y: number;
  bg: string;
  p: number;
  s: number;
}

/** Tìm các ngôi sao có sẵn trên tranh trời (điểm sáng lẻ giữa nền tối) để cho chúng nhấp nháy tại chỗ. */
export class Stars {
  private list: Twinkle[] | null = null;
  constructor(private readonly name: ArtName, private readonly n = 90) {}

  private scan(im: HTMLImageElement): Twinkle[] {
    const w = im.naturalWidth, h = im.naturalHeight, cv = document.createElement("canvas"), out: Twinkle[] = [];
    cv.width = w;
    cv.height = h;
    const g = cv.getContext("2d", { willReadFrequently: true })!;
    g.drawImage(im, 0, 0);
    let d: Uint8ClampedArray;
    try {
      d = g.getImageData(0, 0, w, h).data;
    } catch {
      return out;
    }
    const L = (x: number, y: number): number => {
      const i = (y * w + x) * 4;
      return d[i]! * 0.3 + d[i + 1]! * 0.59 + d[i + 2]! * 0.11;
    };
    for (let y = 2; y < h - 2; y++)
      for (let x = 2; x < w - 2; x++) {
        if (L(x, y) < 105) continue;
        if (L(x - 1, y) > 62 || L(x + 1, y) > 62 || L(x, y - 1) > 62 || L(x, y + 1) > 62) continue;
        const i = (y * w + x + 1) * 4, k = out.length;
        out.push({ x, y, bg: `rgb(${d[i]},${d[i + 1]},${d[i + 2]})`, p: rnd(k, 1) * TAU, s: 0.8 + rnd(k, 2) * 2.6 });
      }
    // chọn đều trong số tìm được
    return out.length <= this.n ? out : out.map((s, i) => [rnd(i, 9), s] as const).sort((a, b) => a[0] - b[0]).slice(0, this.n).map((q) => q[1]);
  }

  draw(g: G, t: number, dx = 0): void {
    if (!this.list) {
      const im = pic(this.name);
      if (!ready(im)) return;
      this.list = this.scan(im);
    }
    dx = Math.round(dx);
    for (const s of this.list) {
      const v = Math.sin(t * s.s + s.p), x = s.x + dx;
      if (v < -0.45) {
        g.fillStyle = s.bg;
        g.fillRect(x, s.y, 1, 1);
      } else if (v > 0.72) {
        g.fillStyle = "#ffffff";
        g.fillRect(x, s.y, 1, 1);
        g.globalAlpha = (v - 0.72) * 2.4;
        g.fillRect(x - 1, s.y, 3, 1);
        g.fillRect(x, s.y - 1, 1, 3);
        g.globalAlpha = 1;
      }
    }
  }
}

/** Sao băng: thỉnh thoảng một vệt sáng vụt qua khung. */
export class Comet {
  private at = 2.5;
  private k = -1;
  private x = 0;
  private y = 0;
  private a = 0;
  constructor(private readonly W: number, private readonly H: number, private readonly every = 7) {}
  draw(g: G, t: number, dt: number): void {
    if (this.k < 0) {
      if (t < this.at) return;
      this.k = 0;
      this.x = this.W * (0.15 + Math.random() * 0.8);
      this.y = this.H * Math.random() * 0.35;
      this.a = 0.45 + Math.random() * 0.5;
      if (Math.random() < 0.5) this.a = Math.PI - this.a;
    }
    this.k += dt / 0.85;
    const c = Math.cos(this.a), s = Math.sin(this.a), d = this.k * 190;
    for (let i = 0; i < 26; i++) {
      const q = d - i * 1.6;
      if (q < 0) break;
      g.globalAlpha = Math.max(0, (1 - i / 26) * Math.min(1, (1 - this.k) * 2.4));
      g.fillStyle = i < 3 ? "#ffffff" : "#9fd8ff";
      g.fillRect(Math.round(this.x + c * q), Math.round(this.y + s * q), i < 2 ? 2 : 1, i < 2 ? 2 : 1);
    }
    g.globalAlpha = 1;
    if (this.k >= 1) {
      this.k = -1;
      this.at = t + this.every * (0.6 + Math.random() * 0.8);
    }
  }
}

// ---------------- lửa động cơ, quầng sáng, nổ, sét ----------------

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);
const bay = (x: number, y: number): number => BAYER[(y & 3) * 4 + (x & 3)]!;
const rgb = (hex: string): [number, number, number] => [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];

export const CYAN = ["#ffffff", "#9ff6ff", "#3ab4f0", "#2458b8"];
export const RED = ["#fff0e0", "#ffa050", "#d03a2a"];

/** Vài khung lửa động cơ vẽ sẵn (nón nhọn dần, mép xé), đổi khung theo thời gian thì lửa phập phồng. */
export class Jet {
  private readonly frames: HTMLCanvasElement[] = [];
  private readonly ox: number;
  private readonly oy: number;
  constructor(dx: number, dy: number, r: number, ramp: string[], n = 6) {
    const len = Math.hypot(dx, dy) || 1, ux = dx / len, uy = dy / len, R = Math.ceil(r) + 2, L = len * 1.12;
    const x0 = Math.floor(Math.min(0, ux * L) - R), y0 = Math.floor(Math.min(0, uy * L) - R), x1 = Math.ceil(Math.max(0, ux * L) + R), y1 = Math.ceil(Math.max(0, uy * L) + R);
    this.ox = x0;
    this.oy = y0;
    const cols = ramp.map(rgb), W = x1 - x0, H = y1 - y0;
    for (let f = 0; f < n; f++) {
      const cv = document.createElement("canvas");
      cv.width = W;
      cv.height = H;
      const g = cv.getContext("2d")!, im = g.createImageData(W, H), l = len * (0.86 + 0.24 * rnd(f, 41));
      for (let y = 0; y < H; y++)
        for (let x = 0; x < W; x++) {
          const px = x + x0, py = y + y0, a = px * ux + py * uy, b = Math.abs(-px * uy + py * ux);
          if (a < -0.5 || a > l) continue;
          const k = Math.max(0, a) / l, w = r * (1 - k) * (0.86 + 0.28 * rnd(Math.round(a) + f * 97, 5));
          if (b > w || (k > 0.45 && rnd(x + y * 131 + f * 977, 8) < (k - 0.45) * 0.95)) continue;
          const c = cols[Math.min(cols.length - 1, Math.floor((b / (r + 0.01) + k * 0.9) * cols.length * 0.95))]!, i = (y * W + x) * 4;
          im.data[i] = c[0];
          im.data[i + 1] = c[1];
          im.data[i + 2] = c[2];
          im.data[i + 3] = 255;
        }
      g.putImageData(im, 0, 0);
      this.frames.push(cv);
    }
  }
  draw(g: G, x: number, y: number, t: number, phase = 0): void {
    g.drawImage(this.frames[Math.abs(Math.floor(t * 14 + phase * 3)) % this.frames.length]!, Math.round(x + this.ox), Math.round(y + this.oy));
  }
}

const glows = new Map<string, HTMLCanvasElement>();
/** Quầng sáng tròn hoà sắc, cộng sáng lên nền. */
export function glow(g: G, x: number, y: number, r: number, color: string, a = 1): void {
  const key = `${color}|${r}`;
  let cv = glows.get(key);
  if (!cv) {
    cv = document.createElement("canvas");
    cv.width = cv.height = r * 2;
    const q = cv.getContext("2d")!, im = q.createImageData(r * 2, r * 2), [R, Gc, B] = rgb(color);
    for (let j = 0; j < r * 2; j++)
      for (let i = 0; i < r * 2; i++) {
        const d = Math.hypot(i + 0.5 - r, j + 0.5 - r) / r;
        if (d >= 1) continue;
        const s = Math.floor((1 - d) * (1 - d) * 5 + bay(i, j)) / 5, k = (j * r * 2 + i) * 4;
        im.data[k] = R;
        im.data[k + 1] = Gc;
        im.data[k + 2] = B;
        im.data[k + 3] = Math.min(255, s * 255);
      }
    q.putImageData(im, 0, 0);
    glows.set(key, cv);
  }
  if (a <= 0.02) return;
  g.globalCompositeOperation = "lighter";
  g.globalAlpha = Math.min(1, a);
  g.drawImage(cv, Math.round(x - r), Math.round(y - r));
  g.globalAlpha = 1;
  g.globalCompositeOperation = "source-over";
}

/** Mây khí phập phồng: vài quầng lớn trôi chậm, sáng tối theo nhịp riêng. */
export function mist(g: G, t: number, W: number, H: number, color: string, n = 5, r = 88, a = 0.3): void {
  for (let i = 0; i < n; i++) {
    const x = W * ((i + 0.5 + (rnd(i, 71) - 0.5) * 0.7) / n) + Math.sin(t * (0.16 + 0.05 * i) + i * 2.1) * 34, y = H * (0.2 + 0.6 * rnd(i, 72)) + Math.cos(t * (0.13 + 0.04 * i) + i) * 18;
    glow(g, x, y, r, color, a * (0.5 + 0.5 * Math.sin(t * 0.8 + i * 1.9)));
  }
}

/** Bụi sao trôi theo ba lớp gần xa: cả khung có dòng chảy dù tranh nền đứng yên. */
export function dust(g: G, t: number, W: number, H: number, n = 66, vx = -11, vy = 3): void {
  for (let i = 0; i < n; i++) {
    const L = i % 3, v = 0.45 + L * 0.95, x = rnd(i, 61) * W + t * vx * v, y = rnd(i, 62) * H + t * vy * v + Math.sin(t * 0.7 + i) * 2;
    g.globalAlpha = 0.4 + L * 0.2;
    g.fillStyle = L === 2 ? "#cfdcff" : L === 1 ? "#8f9fe0" : "#5f6cb4";
    g.fillRect(Math.round(((x % W) + W) % W), Math.round(((y % H) + H) % H), L === 2 ? 2 : 1, 1);
  }
  g.globalAlpha = 1;
}

/** Thiên thạch trôi ngang khung; hàng sau nhỏ và chậm, hàng trước to và nhanh. */
export function rocks(g: G, t: number, W: number, H: number, n = 8): void {
  for (let i = 0; i < n; i++) {
    const near = i % 4 === 3, sp = near ? 13 + rnd(i, 54) * 6 : 4 + rnd(i, 54) * 6, span = W + 90;
    img(g, `rock-${near ? 1 + (i % 3) : 4 + (i % 2)}` as ArtName, W + 45 - ((t * sp + rnd(i, 55) * span) % span), (near ? (i % 8 === 3 ? 0.04 : 0.95) : 0.1 + rnd(i, 56) * 0.8) * H + Math.sin(t * 0.5 + i) * 4);
  }
}

/** Vạch thẳng từng ô pixel (tia đạn, đường nối). */
export function line(g: G, x0: number, y0: number, x1: number, y1: number, color: string, w = 1): void {
  const n = Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))) || 1, o = (w - 1) >> 1;
  g.fillStyle = color;
  for (let i = 0; i <= n; i++) g.fillRect(Math.round(x0 + ((x1 - x0) * i) / n) - o, Math.round(y0 + ((y1 - y0) * i) / n) - o, w, w);
}

/** Vụ nổ: vòng lửa nở ra rồi tan thành khói. k 0..1. */
export function blast(g: G, x: number, y: number, r: number, k: number, seed = 0): void {
  const n = Math.round(26 + r * 2.4);
  for (let i = 0; i < n; i++) {
    const a = rnd(i, seed + 1) * TAU, d = Math.sqrt(rnd(i, seed + 2)) * r * (0.35 + 0.75 * Math.min(1, k * 2)), heat = k * 1.5 + d / r * 0.5 + rnd(i, seed + 3) * 0.3;
    if (rnd(i, seed + 4) < (k - 0.35) * 1.5) continue;
    const s = Math.max(1, Math.round((1 - k) * (2 + rnd(i, seed + 5) * r * 0.26)));
    g.fillStyle = heat < 0.4 ? "#ffffff" : heat < 0.75 ? "#ffe07a" : heat < 1.1 ? "#ff9a3c" : heat < 1.45 ? "#d0452a" : "#5a4a6a";
    g.fillRect(Math.round(x + Math.cos(a) * d - s / 2), Math.round(y + Math.sin(a) * d * 0.85 - k * 3 - s / 2), s, s);
  }
}

/** Tia sét gấp khúc, đổi hình theo seed. */
export function bolt(g: G, x0: number, y0: number, x1: number, y1: number, seed: number, a = 1): void {
  const n = Math.max(4, Math.round(Math.hypot(x1 - x0, y1 - y0) / 8));
  let px = x0, py = y0;
  for (let i = 1; i <= n; i++) {
    const k = i / n, j = i === n ? 0 : 12, x = x0 + (x1 - x0) * k + (rnd(i, seed) - 0.5) * j, y = y0 + (y1 - y0) * k + (rnd(i, seed + 1) - 0.5) * j * 0.5;
    glow(g, (px + x) / 2, (py + y) / 2, 9, "#a078ff", a * 0.6);
    g.globalAlpha = a;
    line(g, px, py, x, y, "#f4ecff");
    if (rnd(i, seed + 2) < 0.28) line(g, x, y, x + (rnd(i, seed + 3) - 0.5) * 26, y + 6 + rnd(i, seed + 4) * 12, "#c8b0ff");
    g.globalAlpha = 1;
    px = x;
    py = y;
  }
}

// ---------------- tàu bay ----------------

export type Flyer = "sloop" | "brig" | "frigate" | "junk" | "merchant" | "patrol";
const SIN_P = Math.sin((FLY.pitch * Math.PI) / 180);

/** Vẽ tàu bay theo hướng đi trên màn hình (vx, vy); tự chọn khung hướng mũi gần nhất và kéo lửa sau đuôi. */
export function fly(g: G, kind: Flyer, x: number, y: number, vx: number, vy: number, t: number, flame = 1): void {
  const im = pic(`fly-${kind}` as ArtName);
  if (!ready(im)) return;
  const yaw = Math.atan2(vx, vy / SIN_P), k = ((Math.round((yaw / TAU) * FLY.dirs) % FLY.dirs) + FLY.dirs) % FLY.dirs, a = (k / FLY.dirs) * TAU;
  const hx = Math.sin(a), hy = Math.cos(a) * SIN_P, L = kind === "merchant" ? 9 : kind === "sloop" ? 11 : 13;
  if (flame > 0) {
    const [c0, c1] = kind === "patrol" ? ["#ffe0a0", "#ff6a3a"] : kind === "merchant" ? ["#fff0c0", "#ffb13d"] : ["#ffffff", "#5ff0ff"], n = Math.round((6 + 2 * Math.sin(t * 31 + x)) * flame);
    for (let i = 0; i < n; i++) {
      g.fillStyle = i < 3 ? c0! : c1!;
      g.globalAlpha = 1 - (i / n) * 0.75;
      const s = i < n * 0.4 ? 2 : 1;
      g.fillRect(Math.round(x - hx * (L + i) - s / 2), Math.round(y - hy * (L + i) - s / 2), s, s);
    }
    g.globalAlpha = 1;
  }
  g.drawImage(im, k * FLY.cell, 0, FLY.cell, FLY.cell, Math.round(x - FLY.cell / 2), Math.round(y - FLY.cell / 2), FLY.cell, FLY.cell);
}

/** Bóng nhấp nhô nguyên pixel. */
export const bob = (t: number, amp: number, speed: number, phase = 0): number => Math.round(Math.sin(t * speed + phase) * amp);
