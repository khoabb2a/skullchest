import { ART, type ArtName } from "../art";
import { CHAPTER_MAPS, lanes, onCurve, WORLD_HUBS, WORLD_LANES, type Curve } from "../maps";
import { rnd } from "../pics";
import { HD } from "../../render/gfx";
import { ChapterHd, WorldHd } from "./mapsHd";
import { blast, bolt, Comet, dust, fly, glow, Live, mist, rocks, Stars, TAU, type Flyer, type G } from "./engine";

// Bản đồ chuyển động, vẽ đè lên tranh nền: tinh đồ (tàu chạy trên tinh lộ, sét, hố đen xoáy) và bản đồ chương (đường đã đi sáng dần,
// tuần tra lượn ở phần chưa mở, tàu mình đậu ở màn kế và bay sang màn mới khi thắng).

type XY = [number, number];

/** Hướng đi trên màn hình của một điểm trên đường cong (đổi từ % sang pixel). */
const step = (C: Curve, u: number, W: number, H: number): [number, number, number, number] => {
  const [x, y, dx, dy] = onCurve(C, u);
  return [(x / 100) * W, (y / 100) * H, (dx / 100) * W, (dy / 100) * H];
};

// ---------------- tinh đồ ----------------

const WW = ART.world.w, WH = ART.world.h;

class WorldLive extends Live {
  private readonly stars = new Stars("world", 120);
  private readonly comet = new Comet(WW, WH, 5);
  private ship: Flyer = "sloop";
  private region = 1;
  private flash = 1.5;
  private seg = 0;

  constructor() {
    super(WW, WH);
  }

  set(ship: string, region: number): void {
    this.ship = ship as Flyer;
    this.region = region;
  }

  protected draw(dt: number): void {
    const g = this.g, t = this.t, X = (p: number): number => (p / 100) * WW, Y = (p: number): number => (p / 100) * WH;
    g.clearRect(0, 0, WW, WH);
    mist(g, t, WW, WH, "#3a3ad0", 6);
    this.stars.draw(g, t);
    dust(g, t, WW, WH, 72);
    this.comet.draw(g, t, dt);
    rocks(g, t, WW, WH, 5);
    // vùng 2: sét giật từng đợt
    this.flash -= dt;
    if (this.flash < 0) {
      this.flash = 0.8 + Math.random() * 2.6;
      this.seg = Math.floor(Math.random() * 1000);
    }
    const B: [number, number, number, number][] = [[27, 9, 30, 41], [37, 7, 35.5, 35], [22, 21, 25, 43], [31, 14, 38, 37]], b = B[this.seg % B.length]!, on = this.flash % 0.5 < 0.2 && this.flash < 1.1;
    if (on) bolt(g, X(b[0]), Y(b[1]), X(b[2]), Y(b[3]), this.seg + Math.floor(t * 12), 0.95);
    // vùng 5: dung nham phập phồng, tàn lửa bay lên; vùng 3: tinh thể đỏ
    glow(g, X(69), Y(61), 44, "#ff5a1c", 0.22 + 0.14 * Math.sin(t * 1.3));
    for (let i = 0; i < 14; i++) {
      const k = (t * 0.22 + rnd(i, 11)) % 1, a = rnd(i, 12) * TAU;
      g.globalAlpha = 1 - k;
      g.fillStyle = k < 0.4 ? "#ffd86a" : "#ff7a28";
      g.fillRect(Math.round(X(69) + Math.cos(a) * (22 + k * 22)), Math.round(Y(61) + Math.sin(a) * (20 + k * 18) - k * 9), 1, 1);
    }
    g.globalAlpha = 1;
    for (const [i, [x, y]] of ([[44, 74], [39.5, 71], [48.5, 70]] as const).entries()) glow(g, X(x), Y(y), 20, "#ff3a5a", 0.25 + 0.25 * Math.sin(t * 1.7 + i * 2));
    this.hole(g, t, X(89.5), Y(60));
    // tàu trên tinh lộ: thương thuyền đi, tuần tra về
    for (const [k, L, sp, off, d] of [["merchant", 0, 0.05, 0.1, 1], ["patrol", 1, 0.042, 0.5, -1], ["merchant", 2, 0.04, 0.8, 1], ["patrol", 3, 0.05, 0.3, 1]] as const) {
      const u = (t * sp + off) % 1, C = WORLD_LANES[L]!, [x, y, dx, dy] = step(C, 0.08 + 0.84 * (d > 0 ? u : 1 - u), WW, WH);
      const a = Math.min(1, Math.min(u, 1 - u) * 10);
      g.globalAlpha = a;
      if (a > 0.9) fly(g, k, x, y - 3, dx * d, dy * d, t);
      g.globalAlpha = 1;
    }
    // tàu mình bay vòng quanh vùng đang đi
    const H0 = WORLD_HUBS[this.region - 1] ?? WORLD_HUBS[0]!, a = t * 0.5;
    const x = X(H0[0]) + Math.cos(a) * 30, y = Y(H0[1]) + Math.sin(a) * 15;
    glow(g, x, y, 17, "#5ff0ff", 0.5);
    fly(g, this.ship, x, y, -Math.sin(a) * 30, Math.cos(a) * 15, t);
  }

  /** Đĩa bồi tụ quay quanh hố đen: hạt gần tâm quay nhanh hơn. */
  private hole(g: G, t: number, cx: number, cy: number): void {
    for (let i = 0; i < 90; i++) {
      const r = 15 + rnd(i, 21) ** 1.5 * 32, a = rnd(i, 22) * TAU + t * (26 / r) ** 1.5 * 1.5, u = Math.cos(a) * r, v = Math.sin(a) * r * 0.36;
      if (v < 0 && Math.hypot(u, v) < 13) continue;
      g.fillStyle = r < 21 ? "#ffe2a0" : r < 30 ? "#ff9a5a" : r < 39 ? "#c0508c" : "#7a3a9a";
      g.globalAlpha = 0.85;
      g.fillRect(Math.round(cx + u * 0.98 + v * 0.2), Math.round(cy - u * 0.2 + v), r < 24 ? 2 : 1, 1);
    }
    g.globalAlpha = 1;
  }
}

// ---------------- bản đồ chương ----------------

const MW = ART["region-1-1"].w, MH = ART["region-1-1"].h;

class ChapterLive extends Live {
  private stars: Stars | null = null;
  private art = "";
  private readonly comet = new Comet(MW, MH, 8);
  private chapter = 1;
  private L: Curve[] = [];
  private P: XY[] = [];
  private ship: Flyer = "sloop";
  /** Số màn đã thắng liên tiếp; tàu đậu ở màn này. */
  private cur = 0;
  /** Vị trí tàu tính theo số đoạn đường (1,5 = giữa màn 2 và 3); chạy dần tới cur. */
  private at = -1;
  private here = true;
  private flash = 1;
  private seg = 0;

  constructor() {
    super(MW, MH);
  }

  /** cur: chỉ số màn kế tiếp trong chương; here: chương đang đi (tàu mình ở đây); from: xuất phát từ màn này rồi bay tới cur. */
  set(o: { chapter: number; ship: string; cur: number; here: boolean; from?: number }): void {
    if (o.chapter !== this.chapter || !this.L.length) {
      this.chapter = o.chapter;
      this.L = lanes(o.chapter);
      this.P = (CHAPTER_MAPS[o.chapter]?.nodes ?? []).map(([x, y]) => [(x / 100) * MW, (y / 100) * MH]);
      this.at = -1;
    }
    this.art = CHAPTER_MAPS[o.chapter]?.art ?? "region-1-1";
    if (!this.stars || this.starArt !== this.art) {
      this.starArt = this.art;
      this.stars = new Stars(this.art as ArtName, 90);
    }
    this.ship = o.ship as Flyer;
    this.cur = o.cur;
    this.here = o.here;
    if (o.from !== undefined) this.at = o.from;
    else if (this.at < 0 || this.at > o.cur) this.at = o.cur;
  }
  private starArt = "";

  protected draw(dt: number): void {
    const g = this.g, t = this.t;
    g.clearRect(0, 0, MW, MH);
    mist(g, t, MW, MH, ["#2a5ad0", "#2a9a4a", "#7a3ad0", "#6a2ad8", "#a86a1a", "#b02a9a"][this.chapter - 1] ?? "#3a3ad0");
    this.stars?.draw(g, t);
    dust(g, t, MW, MH);
    this.comet.draw(g, t, dt);
    if (this.chapter >= 4) this.storm(g, t, dt);
    if (this.chapter === 2) for (const [i, [x, y]] of ([[24, 24], [36, 52], [64, 60], [86, 44], [56, 86], [14, 74]] as const).entries()) this.spark(g, t, i, (x / 100) * MW, (y / 100) * MH);
    if (this.chapter === 3) {
      const e = 0.35 + 0.3 * Math.sin(t * 1.1);
      glow(g, 0.13 * MW, 0.3 * MH, 34, "#9a4aff", e);
      for (let i = 0; i < 26; i++) {
        const k = (t * 0.05 + rnd(i, 51)) % 1;
        g.globalAlpha = 0.5 * Math.sin(k * Math.PI);
        g.fillStyle = "#ffd89a";
        g.fillRect(Math.round(rnd(i, 52) * MW + k * 60), Math.round(rnd(i, 53) * MH - k * 26), 1, 1);
      }
      g.globalAlpha = 1;
    }
    rocks(g, t, MW, MH);
    if (!this.L.length) return;
    this.route(g, t);
    this.traffic(g, t);
    // boss cuối chương rực lên theo nhịp
    const bn = this.P[this.P.length - 1]!;
    glow(g, bn[0], bn[1], 46, ["#d02a3a", "#5aff8a", "#9a4aff", "#b070ff", "#ffc23a", "#ffe45a"][this.chapter - 1] ?? "#d02a3a", 0.2 + 0.2 * Math.max(0, Math.sin(t * 1.6)));
    if (this.here) this.myShip(g, t, dt);
  }

  /** Đường đã đi: hạt vàng chảy; đoạn kế tiếp: chấm trắng chạy tới màn mới. */
  private route(g: G, t: number): void {
    this.L.forEach((C, i) => {
      if (i > this.cur) return;
      const done = i < this.cur, n = Math.max(6, Math.round(Math.hypot(((C[4] - C[0]) / 100) * MW, ((C[5] - C[1]) / 100) * MH) / 8));
      if (!done) return;
      for (let k = 0; k <= n; k++) {
        const [x, y] = step(C, k / n, MW, MH), w = (k / n - t * 0.55 - i * 0.3) % 1, hot = ((w % 1) + 1) % 1 > 0.82;
        g.fillStyle = hot ? "#fffbe0" : "#ffd84a";
        const s = hot ? 3 : 2;
        g.fillRect(Math.round(x - s / 2), Math.round(y - s / 2), s, s);
      }
    });
  }

  private traffic(g: G, t: number): void {
    const n = this.L.length;
    // thương thuyền chạy trên đường đã mở, tuần tra đỏ lượn ở đoạn sau
    if (this.cur > 0) {
      const u = (t * 0.11 + 0.2) % (this.cur * 1), i = Math.min(this.cur - 1, Math.floor(u)), [x, y, dx, dy] = step(this.L[i]!, u - i, MW, MH);
      fly(g, "merchant", x, y - 2, dx, dy, t);
    }
    if (this.cur < n - 1) {
      const span = n - 1 - this.cur, q = (t * 0.09) % (span * 2), back = q > span, u = this.cur + 1 + (back ? span * 2 - q : q), i = Math.min(n - 1, Math.floor(u)), [x, y, dx, dy] = step(this.L[i]!, Math.min(1, u - i), MW, MH);
      fly(g, "patrol", x, y - 2, back ? -dx : dx, back ? -dy : dy, t);
    }
  }

  private myShip(g: G, t: number, dt: number): void {
    const to = Math.min(this.cur, this.P.length - 1);
    let x: number, y: number, vx = 1, vy = -0.2;
    if (Math.abs(this.at - to) > 0.002) {
      // bay dọc tinh lộ tới màn kế
      const d = to - this.at, v = Math.sign(d) * Math.min(Math.abs(d), Math.max(0.25, Math.min(1.1, Math.abs(d) * 1.6)) * dt);
      this.at += v;
      const i = Math.max(0, Math.min(this.L.length - 1, Math.floor(this.at))), [px, py, dx, dy] = step(this.L[i]!, this.at - i, MW, MH), s = Math.sign(d);
      x = px;
      y = py - 4;
      vx = dx * s;
      vy = dy * s;
      glow(g, x, y, 24, "#5ff0ff", 0.8);
    } else {
      // tới nơi: bay vòng quanh nút màn
      this.at = to;
      const a = t * 0.9, P = this.P[to]!;
      x = P[0] + Math.cos(a) * 31;
      y = P[1] + Math.sin(a) * 17;
      vx = -Math.sin(a) * 31;
      vy = Math.cos(a) * 17;
      glow(g, x, y, 17, "#5ff0ff", 0.55);
    }
    fly(g, this.ship, x, y, vx, vy, t);
  }

  private storm(g: G, t: number, dt: number): void {
    this.flash -= dt;
    if (this.flash < 0) {
      this.flash = 0.7 + Math.random() * 2;
      this.seg = Math.floor(Math.random() * 1000);
    }
    const B: [number, number, number, number][] = [[24, 3, 28, 42], [47, 2, 43, 36], [80, 5, 77, 52], [58, 90, 55, 58], [94, 48, 91, 86], [36, 4, 39, 30]], b = B[this.seg % B.length]!;
    if (this.flash < 1 && this.flash % 0.45 < 0.2) bolt(g, (b[0] / 100) * MW, (b[1] / 100) * MH, (b[2] / 100) * MW, (b[3] / 100) * MH, this.seg + Math.floor(t * 12), 0.95);
  }

  /** Xác tàu chập điện. */
  private spark(g: G, t: number, i: number, x: number, y: number): void {
    const n = Math.floor(t / 2.6 + i * 0.37), k = t / 2.6 + i * 0.37 - n;
    if (rnd(n, 91 + i) < 0.5 || k > 0.22) return;
    const px = x + (rnd(n, 92) - 0.5) * 20, py = y + (rnd(n, 93) - 0.5) * 12;
    glow(g, px, py, 10, "#8fe0ff", 1 - k * 4);
    blast(g, px, py, 5, k * 4, n);
  }
}

/** Chế độ nét cao dùng lớp chuyển động riêng (mapsHd.ts), cùng cách gọi. */
export const worldLive: WorldLive | WorldHd = HD ? new WorldHd() : new WorldLive();
export const chapterLive: ChapterLive | ChapterHd = HD ? new ChapterHd() : new ChapterLive();
