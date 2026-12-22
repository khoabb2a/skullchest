import { ART, type ArtName } from "../art";
import { HOME_BUILDINGS } from "../maps";
import { pic, ready, rnd } from "../pics";
import { shipArtName } from "../shipArt";
import { SHIP_ANCHORS } from "../shipAnchors";
import { bob, Comet, CYAN, fly, glow, grey, img, Jet, line, Live, sky, Stars, TAU, type Flyer, type G } from "./engine";
import { SCENE_META } from "./sceneMeta";

// Trạm nhà chuyển động: trạm bập bềnh trên trời sao, động cơ giữ quỹ đạo phụt lửa, tàu ra vào vòng cập cảng, thủy thủ đi giữa các nhà,
// khói lò rèn, tia đài thiên văn, tia hàn ở xưởng, nốt nhạc quán rượu; phi thuyền của người chơi neo bên trái, đúng cấp và trang phục.

const W = ART.home.w, H = ART.home.h, M = SCENE_META.home!;

interface HomeState {
  ship: string;
  level: number;
  skin: string;
  branch: string;
  locked: Set<string>;
  drones: number;
}

/** Bản nửa cỡ của tranh tàu ở Xưởng (trung bình từng ô 2×2) để neo cạnh trạm đúng tỉ lệ. */
const halves = new Map<ArtName, HTMLCanvasElement>();
export function half(name: ArtName): HTMLCanvasElement | null {
  const hit = halves.get(name);
  if (hit) return hit;
  const im = pic(name);
  if (!ready(im)) return null;
  const w = im.naturalWidth, h = im.naturalHeight, a = document.createElement("canvas"), o = document.createElement("canvas");
  a.width = w;
  a.height = h;
  o.width = w >> 1;
  o.height = h >> 1;
  const ga = a.getContext("2d")!, go = o.getContext("2d")!;
  ga.drawImage(im, 0, 0);
  const s = ga.getImageData(0, 0, w, h).data, d = go.createImageData(o.width, o.height);
  for (let y = 0; y < o.height; y++)
    for (let x = 0; x < o.width; x++) {
      let n = 0;
      const c = [0, 0, 0];
      for (const [i, j] of [[0, 0], [1, 0], [0, 1], [1, 1]] as const) {
        const k = ((y * 2 + j) * w + x * 2 + i) * 4;
        if (s[k + 3]! < 128) continue;
        n++;
        for (let q = 0; q < 3; q++) c[q]! += s[k + q]!;
      }
      if (n < 2) continue;
      const k = (y * o.width + x) * 4;
      for (let q = 0; q < 3; q++) d.data[k + q] = c[q]! / n;
      d.data[k + 3] = 255;
    }
  go.putImageData(d, 0, 0);
  halves.set(name, o);
  return o;
}

// ---------------- thủy thủ ----------------

const CREW: [string, string[]][] = [["#d8433a", ["#3f6fd0", "#f3ead2"]], ["#5fd38a", ["#8d5b3b", "#f3ead2"]], ["#ffd84a", ["#7b4bb0", "#e4a0bf"]], ["#f3ead2", ["#2fa093", "#f3ead2"]]];

/** Người 4×7 pixel, hai khung bước chân; quay trái phải theo hướng đi. */
function sailor(g: G, x: number, y: number, i: number, step: boolean, moving: boolean): void {
  const [cap, [coat, shirt]] = CREW[i % CREW.length]! as [string, [string, string]], px = Math.round(x), py = Math.round(y);
  const r = (c: string, a: number, b: number, w: number, h: number): void => {
    g.fillStyle = c;
    g.fillRect(px + a, py + b, w, h);
  };
  g.globalAlpha = 0.3;
  r("#0b0e22", -2, 0, 5, 1);
  g.globalAlpha = 1;
  r(cap, -1, -7, 3, 2);
  r("#e8b48a", -1, -5, 3, 1);
  r(coat, -2, -4, 5, 2);
  r(shirt, 0, -4, 1, 2);
  r("#23222e", moving && step ? -2 : -1, -2, 1, 2);
  r("#23222e", moving && step ? 2 : 1, -2, 1, 2);
}

/** Đường đi dạo trên mặt thiên thạch (pixel tranh). */
const WALKS: [number, number][][] = [
  [[176, 172], [206, 186], [262, 199], [336, 201], [392, 190]],
  [[156, 120], [150, 142], [172, 168]],
  [[452, 132], [466, 118], [452, 104]],
  [[246, 192], [300, 206], [364, 204]],
];
/** Cầu nối giữa các nhà: chỉ thấy người ở đoạn giữa hai nhà. */
const BRIDGES: [number, number][] = [[0, 1], [1, 2], [3, 4], [4, 5]];
const PADS = HOME_BUILDINGS.map((B) => [(B.x / 100) * W, (B.y / 100) * H - 13] as const);

class HomeLive extends Live {
  private S: HomeState = { ship: "sloop", level: 1, skin: "base", branch: "", locked: new Set(), drones: 0 };
  private readonly stars = new Stars("home-sky", 110);
  private readonly comet = new Comet(W, H, 9);
  private readonly thrust = new Jet(0, 24, 7, CYAN);
  private jets: Jet[] = [];
  private jetKey = "";
  private pressed = "";
  private pressT = 0;
  private blds: HTMLElement | null = null;
  private lastBy = 99;
  /** Mép trái phần tranh đang thấy (màn hình hẹp cắt bớt hai bên). */
  private left = 0;
  private fitT = 0;

  constructor() {
    super(W, H);
  }

  override mount(host: HTMLElement): void {
    super.mount(host);
    this.blds = host.querySelector("#homeBlds");
  }

  set(s: HomeState): void {
    this.S = s;
  }

  press(id: string): void {
    this.pressed = id;
    this.pressT = this.t + 0.18;
  }

  /** Tỉ lệ khung của tranh công trình (để nút trong suốt phủ đúng hình). */
  ratio(art: ArtName): string {
    return `${ART[art].w} / ${ART[art].h}`;
  }

  protected draw(dt: number): void {
    const g = this.g, t = this.t;
    if ((this.fitT -= dt) <= 0) {
      this.fitT = 0.5;
      const r = this.cv!.getBoundingClientRect();
      if (r.width) this.left = Math.max(0, (-r.left / r.width) * W);
    }
    const par = Math.sin(t * 0.09) * 5, by = bob(t, 2, 0.75);
    sky(g, "home-sky", par, W, H);
    this.stars.draw(g, t, par);
    this.comet.draw(g, t, dt);
    // thiên thạch trôi phía sau
    for (let i = 0; i < 9; i++) {
      const sp = 1.6 + rnd(i, 61) * 4, n = 2 + Math.floor(rnd(i, 62) * 4), y = 14 + rnd(i, 63) * 250;
      img(g, `rock-${n}` as ArtName, W + 30 - ((t * sp + rnd(i, 64) * (W + 70)) % (W + 70)), y + Math.sin(t * 0.4 + i) * 3);
    }
    this.traffic(g, t);
    // trạm
    for (const [i, [x, y]] of M.jets!.entries()) {
      this.thrust.draw(g, x!, y! + by + 3, t, i);
      glow(g, x!, y! + by + 10, 26, "#2a8ad8", 0.55 + 0.15 * Math.sin(t * 9 + i));
    }
    img(g, "home", 0, by);
    this.lights(g, t, by);
    this.buildings(g, t, by);
    this.shuttle(g, t);
    this.myShip(g, t);
    if (by !== this.lastBy && this.blds) {
      this.lastBy = by;
      this.blds.style.transform = `translateY(${((by / H) * 100).toFixed(3)}%)`;
    }
  }

  /** Tàu qua lại phía sau trạm. */
  private traffic(g: G, t: number): void {
    const L: [Flyer, number, number, number, number][] = [["merchant", 17, 24, 31, 1], ["junk", 11, 62, 47, -1], ["patrol", 29, 12, 83, -1]];
    for (const [k, sp, y, gap, d] of L) {
      const span = W + 80 + gap * sp, q = (t * sp + gap * 5) % span, x = d > 0 ? q - 40 : W + 40 - q;
      if (x > -40 && x < W + 40) fly(g, k, x, y + Math.sin(t * 0.7 + gap) * 3, d, 0.06, t);
    }
  }

  private lights(g: G, t: number, by: number): void {
    // đèn đỏ trên cột
    for (const [i, [x, y]] of M.lamps!.entries()) {
      if (Math.sin(t * 3.1 + i * 1.7) < 0.1) {
        g.fillStyle = "#4a1c28";
        g.fillRect(Math.round(x! - 1), Math.round(y! + by - 1), 3, 3);
      } else glow(g, x!, y! + by, 9, "#ff4a4a", 0.8);
    }
    // cửa sổ trong vách tắt rồi sáng lại
    for (const [i, [x, y]] of M.windows!.entries())
      if (rnd(i, 200 + Math.floor(t / 2.7 + rnd(i, 7))) < 0.14) {
        g.fillStyle = "#2a2246";
        g.fillRect(Math.round(x! - 3), Math.round(y! + by - 1), 6, 4);
      }
    // hốc mắt đầu lâu thỉnh thoảng rực lên
    const e = Math.max(0, Math.sin(t * 0.7)) ** 6;
    for (const x of [296, 319]) glow(g, x, 39 + by, 13, "#5ff0ff", e * 0.9);
    // vẹt bay quanh đầu lâu
    const a = t * 0.8, px = 308 + Math.cos(a) * 52, pyy = 26 + Math.sin(a * 2) * 9 + by, up = Math.floor(t * 9) % 2;
    g.fillStyle = "#5fd38a";
    g.fillRect(Math.round(px), Math.round(pyy), 3, 2);
    g.fillStyle = "#e2574c";
    g.fillRect(Math.round(px) + (Math.sin(a) > 0 ? -1 : 3), Math.round(pyy), 1, 1);
    g.fillStyle = "#2f58b8";
    g.fillRect(Math.round(px), Math.round(pyy) + (up ? -1 : 2), 2, 1);
  }

  private buildings(g: G, t: number, by: number): void {
    const row = (from: number, to: number): void => {
      for (const B of HOME_BUILDINGS.slice(from, to)) {
        const A = ART[B.art], x = Math.round((B.x / 100) * W - A.w / 2), y = Math.round((B.y / 100) * H - A.h) + by, lock = this.S.locked.has(B.id), down = this.pressed === B.id && t < this.pressT ? 1 : 0;
        if (lock) {
          const q = grey(B.art);
          if (q) g.drawImage(q, x, y + down);
          continue;
        }
        img(g, B.art, x, y + down);
        FX[B.id]?.(g, x, y + down, t);
      }
    };
    row(0, 3);
    this.crew(g, t, by, true);
    row(3, 6);
    this.crew(g, t, by, false);
  }

  /** Thủy thủ: đi dạo trên mặt thiên thạch và qua cầu giữa các nhà. back: phần nằm sau hàng nhà trước. */
  private crew(g: G, t: number, by: number, back: boolean): void {
    if (back) {
      for (const [i, [a, b]] of BRIDGES.entries()) {
        const T = 15 + i * 3.7, q = ((t + i * 6.1) % T) / T, k = q < 0.5 ? q * 2 : 2 - q * 2, [x0, y0] = PADS[a]!, [x1, y1] = PADS[b]!, x = x0 + (x1 - x0) * k;
        if (Math.min(x - x0, x1 - x) < 33) continue;
        sailor(g, x, y0 + (y1 - y0) * k + by, i, Math.floor(t * 6) % 2 === 0, true);
      }
      return;
    }
    for (const [i, P] of WALKS.entries()) {
      const seg = P.slice(1).map((p, j) => Math.hypot(p[0] - P[j]![0], p[1] - P[j]![1])), L = seg.reduce((a, b) => a + b, 0), sp = 9 + i * 1.3, T = (2 * L) / sp + 6;
      let s = ((t + i * 9.3) % T) * sp;
      const rest = s > L && s < L + 3 * sp;
      s = s <= L ? s : rest ? L : Math.max(0, 2 * L + 3 * sp - s);
      let j = 0;
      while (j < seg.length - 1 && s > seg[j]!) s -= seg[j++]!;
      const k = Math.min(1, s / seg[j]!), a = P[j]!, b = P[j + 1]!;
      sailor(g, a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k + by, i + 1, Math.floor(t * 6 + i) % 2 === 0, !rest && s > 0);
    }
  }

  /** Tàu tiếp tế: chui qua vòng cập cảng, lượn trước mặt trạm rồi bay đi. */
  private shuttle(g: G, t: number): void {
    const T = 19, q = (t + 11) % T, k = q / 13;
    if (k > 1) return;
    const P: [number, number][] = [[660, 96], [M.ring![0]!, M.ring![1]!], [486, 236], [250, 262], [-40, 214]], n = P.length - 1, u = Math.min(n - 1e-4, k * n), i = Math.floor(u), f = u - i;
    const at = (j: number): [number, number] => P[Math.max(0, Math.min(n, j))]!;
    const [p0, p1, p2, p3] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    const cr = (a: number, b: number, c: number, d: number, x: number): number => 0.5 * (2 * b + (c - a) * x + (2 * a - 5 * b + 4 * c - d) * x * x + (3 * b - a - 3 * c + d) * x * x * x);
    const x = cr(p0[0], p1[0], p2[0], p3[0], f), y = cr(p0[1], p1[1], p2[1], p3[1], f), h = 0.02, x2 = cr(p0[0], p1[0], p2[0], p3[0], f + h), y2 = cr(p0[1], p1[1], p2[1], p3[1], f + h);
    fly(g, Math.floor((t + 11) / T) % 2 ? "brig" : "merchant", x, y, x2 - x, y2 - y, t);
    // vòng cập cảng sáng lên khi có tàu qua
    const d = Math.hypot(x - M.ring![0]!, y - M.ring![1]!);
    if (d < 60) glow(g, M.ring![0]!, M.ring![1]!, 30, "#5ff0ff", 1 - d / 60);
  }

  /** Phi thuyền của người chơi neo cạnh trạm. */
  private myShip(g: G, t: number): void {
    const { ship, level, skin, branch, drones } = this.S, name = shipArtName(ship, level, skin, branch), im = half(name);
    if (!im) return;
    if (this.jetKey !== name) {
      this.jetKey = name;
      const warm = branch === "b" && (ship === "sloop" || ship === "junk");
      this.jets = (SHIP_ANCHORS[name] ?? []).map(([, , r, vx, vy]) => {
        const l = Math.hypot(vx, vy) || 1;
        return new Jet((vx / l) * r * 1.5, (vy / l) * r * 1.5, r / 2, warm ? ["#ffffff", "#ffd08a", "#ff7a2a"] : CYAN);
      });
    }
    const cx = Math.max(108, this.left + 58), x = Math.round(cx - im.width / 2 + Math.sin(t * 0.31) * 3), y = 196 + bob(t, 2, 1.1, 1);
    // vòng neo dưới bụng tàu
    for (let i = 0; i < 44; i++) {
      const a = (i / 44) * TAU;
      if (Math.sin(a * 4 + t * 2) < -0.2) continue;
      g.fillStyle = "#5ff0ff";
      g.globalAlpha = 0.28 + 0.2 * Math.sin(a);
      g.fillRect(Math.round(cx + Math.cos(a) * 36), Math.round(249 + Math.sin(a) * 8), 1, 1);
    }
    g.globalAlpha = 1;
    for (const [i, e] of (SHIP_ANCHORS[name] ?? []).entries()) this.jets[i]?.draw(g, x + e[0] / 2, y + e[1] / 2, t, i);
    g.drawImage(im, x, y);
    // drone hộ tống lượn quanh
    for (let i = 0; i < Math.min(2, drones); i++) {
      const a = t * 1.1 + i * Math.PI, dx = Math.round(cx + Math.cos(a) * 46), dy = Math.round(y + 26 + Math.sin(a) * 14);
      g.fillStyle = "#8890a2";
      g.fillRect(dx - 2, dy, 5, 2);
      g.fillStyle = Math.floor(t * 5 + i) % 2 ? "#5ff0ff" : "#ffffff";
      g.fillRect(dx, dy - 1, 1, 1);
    }
  }
}

// ---------------- chuyển động riêng của từng công trình (toạ độ theo góc trên trái của tranh) ----------------

const FX: Record<string, (g: G, x: number, y: number, t: number) => void> = {
  // lò rèn: hai ống khói nhả khói, tia lửa ở miệng lò
  forge: (g, x, y, t) => {
    for (const [cx, cy, s] of [[36, 8, 0], [43, 2, 5]] as const)
      for (let i = 0; i < 9; i++) {
        const k = (t * 0.42 + i / 9 + s * 0.1) % 1, w = 1 + Math.round(k * 4);
        g.globalAlpha = (1 - k) * 0.55;
        g.fillStyle = k < 0.25 ? "#c9b4c8" : "#6a5c86";
        g.fillRect(Math.round(x + cx + Math.sin(k * 5 + i + s) * 3 * k + k * 7), Math.round(y + cy - k * 26), w, w);
      }
    g.globalAlpha = 1;
    glow(g, x + 24, y + 52, 15, "#ff9a3c", 0.35 + 0.25 * Math.sin(t * 11) * Math.sin(t * 7));
    for (let i = 0; i < 5; i++) {
      const k = (t * 1.3 + i * 0.21) % 1;
      g.fillStyle = k < 0.5 ? "#fff0a0" : "#ff8a3c";
      if (k < 0.85) g.fillRect(Math.round(x + 24 + (rnd(i, Math.floor(t * 1.3 + i * 0.21)) - 0.5) * 26 * k), Math.round(y + 50 - 16 * k + 22 * k * k), 1, 1);
    }
  },
  // đài thiên văn: tia quét trời và bản đồ sao nổi quay tròn
  lighthouse: (g, x, y, t) => {
    const a = -0.62 + Math.sin(t * 0.4) * 0.35, c = Math.cos(a), s = Math.sin(a);
    g.globalCompositeOperation = "lighter";
    for (let i = 4; i < 84; i += 2) {
      const w = 2 + i * 0.17;
      g.globalAlpha = (1 - i / 84) * 0.17;
      g.fillStyle = "#7fe8ff";
      g.fillRect(Math.round(x + 46 + c * i - w / 2), Math.round(y + 18 + s * i - w / 2), Math.round(w), Math.round(w));
    }
    g.globalCompositeOperation = "source-over";
    g.globalAlpha = 1;
    for (let i = 0; i < 6; i++) {
      const b = t * 1.6 + (i / 6) * TAU;
      g.fillStyle = Math.sin(b) > 0 ? "#ffffff" : "#5ff0ff";
      g.fillRect(Math.round(x + 10 + Math.cos(b) * 9), Math.round(y + 15 + Math.sin(b) * 3), 1, 1);
    }
  },
  // kho báu: vàng lấp lánh
  vault: (g, x, y, t) => {
    for (const [i, [gx, gy]] of ([[49, 52], [13, 50], [20, 21], [42, 23], [31, 46]] as const).entries()) {
      const k = (t * 0.6 + i * 0.37) % 1.6;
      if (k > 0.3) continue;
      const r = k < 0.15 ? 2 : 1;
      g.fillStyle = "#fffbe0";
      g.fillRect(x + gx - r, y + gy, r * 2 + 1, 1);
      g.fillRect(x + gx, y + gy - r, 1, r * 2 + 1);
    }
  },
  // xưởng: tia hàn chớp trên thân tàu đang đóng
  shipyard: (g, x, y, t) => {
    const n = Math.floor(t / 2.2), k = t / 2.2 - n;
    if (k > 0.62) return;
    const wx = x + 22 + rnd(n, 31) * 24, wy = y + 29 + rnd(n, 32) * 12;
    if (Math.floor(t * 22) % 3) {
      glow(g, wx, wy, 11, "#9fd8ff", 0.9);
      g.fillStyle = "#ffffff";
      g.fillRect(Math.round(wx) - 1, Math.round(wy) - 1, 2, 2);
    }
    for (let i = 0; i < 6; i++) {
      const q = (t * 2.4 + i / 6) % 1;
      g.fillStyle = q < 0.4 ? "#ffffff" : "#ffcf7a";
      g.fillRect(Math.round(wx + (rnd(i, Math.floor(t * 2.4 + i / 6)) - 0.5) * 18 * q), Math.round(wy + 16 * q * q), 1, 1);
    }
  },
  // chợ: đồng xu trên biển quay tròn, đèn lồng nhấp nháy
  market: (g, x, y, t) => {
    const im = pic("b-market"), w = Math.max(1, Math.round(13 * Math.abs(Math.cos(t * 1.5))));
    if (ready(im)) {
      g.fillStyle = "#161a2e";
      g.fillRect(x + 29, y + 2, 13, 11);
      g.drawImage(im, 29, 2, 13, 11, x + 29 + Math.floor((13 - w) / 2), y + 2, w, 11);
    }
    for (const [i, [lx, ly, c]] of ([[9, 42, "#ff9a3c"], [18, 41, "#5fd38a"], [26, 40, "#ffd84a"], [36, 48, "#5ff0ff"], [43, 50, "#ff7ad8"]] as const).entries()) if (Math.sin(t * 2.6 + i * 1.9) > 0.2) glow(g, x + lx, y + ly, 6, c, 0.75);
  },
  // quán rượu: nốt nhạc bay lên từ mái, biển cốc bia nhấp nháy
  tavern: (g, x, y, t) => {
    glow(g, x + 9, y + 24, 12, "#ffd84a", 0.25 + 0.25 * Math.max(0, Math.sin(t * 2.2)));
    for (let i = 0; i < 3; i++) {
      const k = (t * 0.33 + i / 3) % 1, nx = Math.round(x + 31 + Math.sin(k * 7 + i * 2) * 6 + i * 3), ny = Math.round(y + 6 - k * 26);
      g.globalAlpha = Math.min(1, (1 - k) * 1.6);
      g.fillStyle = ["#ffd84a", "#9ff6ff", "#ff9ad0"][i]!;
      g.fillRect(nx, ny + 3, 2, 2);
      line(g, nx + 1, ny - 1, nx + 1, ny + 3, g.fillStyle);
      g.fillRect(nx + 1, ny - 1, 3, 1);
      g.globalAlpha = 1;
    }
  },
};

export const homeLive = new HomeLive();
