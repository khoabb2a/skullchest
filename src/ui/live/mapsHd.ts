import { hdPic } from "../artHd";
import { CHAPTER_MAPS, FLY, lanes, onCurve, WORLD_HUBS, WORLD_LANES, type Curve } from "../maps";
import { ready, rnd, still } from "../pics";
import { TAU, type Flyer, type G } from "./engine";

// Lớp chuyển động nét cao của tinh đồ và bản đồ chương, vẽ đè lên ảnh chụp cảnh 3D (src/art/hd/region-*, world): tinh lộ phát sáng, tàu qua
// lại, sét, hố đen xoáy. Toạ độ viết theo khung 591×295 như bản pixel; canvas mang đúng số điểm ảnh của màn hình.

const W = 591, H = 295, SIN_P = Math.sin((FLY.pitch * Math.PI) / 180);

function glow(g: G, x: number, y: number, r: number, rgb: string, a: number): void {
  if (a <= 0.01) return;
  const q = g.createRadialGradient(x, y, 0, x, y, r);
  q.addColorStop(0, `rgba(${rgb},${Math.min(1, a)})`);
  q.addColorStop(0.4, `rgba(${rgb},${Math.min(1, a) * 0.32})`);
  q.addColorStop(1, `rgba(${rgb},0)`);
  g.globalCompositeOperation = "lighter";
  g.fillStyle = q;
  g.fillRect(x - r, y - r, r * 2, r * 2);
  g.globalCompositeOperation = "source-over";
}

/** Điểm và hướng đi trên đường cong, đổi từ % sang khung 591×295. */
const at = (C: Curve, u: number): [number, number, number, number] => {
  const [x, y, dx, dy] = onCurve(C, u);
  return [(x / 100) * W, (y / 100) * H, (dx / 100) * W, (dy / 100) * H];
};

function fly(g: G, kind: Flyer, x: number, y: number, vx: number, vy: number, t: number, size = 34): void {
  const im = hdPic(`fly-${kind}`);
  if (!im || !ready(im)) return;
  const yaw = Math.atan2(vx, vy / SIN_P), k = ((Math.round((yaw / TAU) * FLY.dirs) % FLY.dirs) + FLY.dirs) % FLY.dirs, a = (k / FLY.dirs) * TAU, hx = Math.sin(a), hy = Math.cos(a) * SIN_P;
  const rgb = kind === "patrol" ? "255,90,80" : kind === "merchant" ? "255,180,70" : "95,230,255", L0 = size * 0.24, L = size * (0.42 + 0.05 * Math.sin(t * 27 + x));
  glow(g, x, y, size * 0.6, rgb, 0.28);
  // lửa sau đuôi
  const x0 = x - hx * L0, y0 = y - hy * L0, x1 = x0 - hx * L, y1 = y0 - hy * L, q = g.createLinearGradient(x0, y0, x1, y1), n = Math.hypot(hx, hy) || 1, px = (-hy / n) * size * 0.07, py = (hx / n) * size * 0.07;
  q.addColorStop(0, "rgba(255,255,255,.95)");
  q.addColorStop(0.25, `rgba(${rgb},.85)`);
  q.addColorStop(1, `rgba(${rgb},0)`);
  g.globalCompositeOperation = "lighter";
  g.fillStyle = q;
  g.beginPath();
  g.moveTo(x0 + px, y0 + py);
  g.lineTo(x1, y1);
  g.lineTo(x0 - px, y0 - py);
  g.closePath();
  g.fill();
  g.globalCompositeOperation = "source-over";
  g.drawImage(im, k * im.naturalHeight, 0, im.naturalHeight, im.naturalHeight, x - size / 2, y - size / 2, size, size);
}

/** Tia sét: đường gấp khúc hai lớp, nhánh nhỏ. */
function bolt(g: G, x0: number, y0: number, x1: number, y1: number, seed: number): void {
  const n = 12, pts: [number, number][] = [[x0, y0]];
  for (let i = 1; i < n; i++) pts.push([x0 + ((x1 - x0) * i) / n + (rnd(i, seed) - 0.5) * 13, y0 + ((y1 - y0) * i) / n + (rnd(i, seed + 1) - 0.5) * 6]);
  pts.push([x1, y1]);
  g.globalCompositeOperation = "lighter";
  g.lineJoin = g.lineCap = "round";
  for (const [w, c] of [[5, "rgba(130,90,255,.28)"], [2, "rgba(190,160,255,.75)"], [0.8, "#ffffff"]] as const) {
    g.strokeStyle = c;
    g.lineWidth = w;
    g.beginPath();
    pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    for (let i = 3; i < n; i += 4) {
      const [x, y] = pts[i]!;
      g.moveTo(x, y);
      g.lineTo(x + (rnd(i, seed + 2) - 0.5) * 34, y + 8 + rnd(i, seed + 3) * 14);
    }
    g.stroke();
  }
  g.globalCompositeOperation = "source-over";
  glow(g, x1, y1, 26, "170,130,255", 0.7);
}

abstract class HdMap {
  private cv: HTMLCanvasElement | null = null;
  private last = 0;
  private drawn = 0;
  protected t = 0;
  private flash = 1.2;
  private seg = 0;
  private comet = { k: -1, at: 3, x: 0, y: 0, a: 0 };

  mount(host: HTMLElement): void {
    if (this.cv) return;
    const cv = document.createElement("canvas");
    cv.className = "live";
    cv.setAttribute("aria-hidden", "true");
    const img = host.querySelector(":scope > img.art");
    if (img) img.after(cv);
    else host.prepend(cv);
    this.cv = cv;
  }

  tick(now: number): void {
    const cv = this.cv;
    if (!cv || !cv.clientWidth) return;
    const quiet = still();
    if (now - this.last < (quiet ? 900 : 30) && this.drawn) return;
    const dt = quiet ? 0 : Math.max(0, Math.min(0.1, (now - this.last) / 1000));
    this.last = now;
    this.drawn++;
    this.t += dt;
    const k = (cv.clientWidth * Math.min(2, window.devicePixelRatio || 1)) / W, w = Math.round(W * k), h = Math.round(H * k);
    if (cv.width !== w || cv.height !== h) {
      cv.width = w;
      cv.height = h;
    }
    const g = cv.getContext("2d")!;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, w, h);
    g.setTransform(k, 0, 0, k, 0, 0);
    g.globalAlpha = 1;
    this.dust(g);
    this.draw(g, dt);
    this.star(g, dt);
  }

  protected abstract draw(g: G, dt: number): void;

  private dust(g: G): void {
    const t = this.t;
    for (let i = 0; i < 60; i++) {
      const L = i % 3, v = 0.45 + L * 0.95, x = (((rnd(i, 61) * W - t * 9 * v) % W) + W) % W, y = (((rnd(i, 62) * H + t * 2.6 * v + Math.sin(t * 0.7 + i) * 2) % H) + H) % H;
      g.globalAlpha = 0.25 + L * 0.2;
      g.fillStyle = L === 2 ? "#e6eeff" : "#9fb4f0";
      g.beginPath();
      g.arc(x, y, 0.35 + L * 0.3, 0, 7);
      g.fill();
    }
    g.globalAlpha = 1;
  }

  /** Sao băng thỉnh thoảng vụt qua. */
  private star(g: G, dt: number): void {
    const c = this.comet;
    if (c.k < 0) {
      if (this.t < c.at) return;
      Object.assign(c, { k: 0, x: W * (0.15 + Math.random() * 0.8), y: H * Math.random() * 0.35, a: 0.45 + Math.random() * 0.5 });
      if (Math.random() < 0.5) c.a = Math.PI - c.a;
    }
    c.k += dt / 0.8;
    const d = c.k * 210, x = c.x + Math.cos(c.a) * d, y = c.y + Math.sin(c.a) * d, x0 = x - Math.cos(c.a) * 60, y0 = y - Math.sin(c.a) * 60, q = g.createLinearGradient(x, y, x0, y0), a = Math.max(0, Math.min(1, (1 - c.k) * 2.2));
    q.addColorStop(0, `rgba(255,255,255,${a})`);
    q.addColorStop(1, "rgba(120,190,255,0)");
    g.strokeStyle = q;
    g.lineWidth = 1.3;
    g.lineCap = "round";
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x0, y0);
    g.stroke();
    if (c.k >= 1) {
      c.k = -1;
      c.at = this.t + 5 + Math.random() * 6;
    }
  }

  /** Tinh lộ: đường chấm mờ; đoạn đã đi sáng vàng có hạt sáng chảy. */
  protected lane(g: G, C: Curve, done: boolean, i: number): void {
    const t = this.t, path = (): void => {
      g.beginPath();
      g.moveTo((C[0] / 100) * W, (C[1] / 100) * H);
      g.quadraticCurveTo((C[2] / 100) * W, (C[3] / 100) * H, (C[4] / 100) * W, (C[5] / 100) * H);
    };
    g.lineCap = "round";
    path();
    g.setLineDash(done ? [] : [0.1, 5]);
    if (done) {
      g.globalCompositeOperation = "lighter";
      g.strokeStyle = "rgba(255,180,60,.22)";
      g.lineWidth = 6;
      g.stroke();
      g.globalCompositeOperation = "source-over";
      g.strokeStyle = "rgba(255,214,100,.85)";
      g.lineWidth = 1.5;
      g.stroke();
      for (let k = 0; k < 3; k++) {
        const [x, y] = at(C, (t * 0.42 + i * 0.3 + k / 3) % 1);
        glow(g, x, y, 7, "255,236,170", 0.95);
      }
    } else {
      g.strokeStyle = "rgba(190,215,255,.62)";
      g.lineWidth = 1.9;
      g.stroke();
    }
    g.setLineDash([]);
  }

  protected storm(g: G, dt: number, B: [number, number, number, number][]): void {
    this.flash -= dt;
    if (this.flash < 0) {
      this.flash = 0.8 + Math.random() * 2.4;
      this.seg = Math.floor(Math.random() * 1000);
    }
    const b = B[this.seg % B.length]!;
    if (this.flash < 1 && this.flash % 0.45 < 0.2) bolt(g, (b[0] / 100) * W, (b[1] / 100) * H, (b[2] / 100) * W, (b[3] / 100) * H, this.seg + Math.floor(this.t * 12));
  }
}

export class WorldHd extends HdMap {
  private ship: Flyer = "sloop";
  private region = 1;
  set(ship: string, region: number): void {
    this.ship = ship as Flyer;
    this.region = region;
  }

  protected draw(g: G, dt: number): void {
    const t = this.t, X = (p: number): number => (p / 100) * W, Y = (p: number): number => (p / 100) * H;
    WORLD_LANES.forEach((C, i) => this.lane(g, C, i + 1 < this.region, i));
    this.hole(g, X(WORLD_HUBS[5]![0]), Y(WORLD_HUBS[5]![1]));
    this.storm(g, dt, [[27, 4, 30, 24], [37, 4, 35.5, 22], [22, 8, 25, 30], [31, 6, 38, 28]]);
    for (const [k, L, sp, off, d] of [["merchant", 0, 0.05, 0.1, 1], ["patrol", 1, 0.042, 0.5, -1], ["merchant", 2, 0.04, 0.8, 1], ["patrol", 3, 0.05, 0.3, 1]] as const) {
      const u = (t * sp + off) % 1, [x, y, dx, dy] = at(WORLD_LANES[L]!, 0.08 + 0.84 * (d > 0 ? u : 1 - u));
      g.globalAlpha = Math.min(1, Math.min(u, 1 - u) * 10);
      fly(g, k, x, y - 3, dx * d, dy * d, t, 26);
      g.globalAlpha = 1;
    }
    const H0 = WORLD_HUBS[this.region - 1] ?? WORLD_HUBS[0]!, a = t * 0.5;
    fly(g, this.ship, X(H0[0]) + Math.cos(a) * 50, Y(H0[1]) + Math.sin(a) * 27, -Math.sin(a) * 50, Math.cos(a) * 27, t, 34);
  }

  /** Hố đen: đĩa bồi tụ quay, vòng photon, tâm tối. */
  private hole(g: G, cx: number, cy: number): void {
    const t = this.t;
    glow(g, cx, cy, 62, "150,80,255", 0.75);
    g.save();
    g.translate(cx, cy);
    g.rotate(-0.22);
    g.scale(1, 0.36);
    g.globalCompositeOperation = "lighter";
    g.lineCap = "round";
    for (let i = 0; i < 70; i++) {
      const r = 14 + rnd(i, 21) ** 1.4 * 34, a = rnd(i, 22) * TAU + t * (26 / r) ** 1.5 * 1.2, w = 0.5 + rnd(i, 23) * 1.3;
      g.strokeStyle = r < 22 ? "rgba(255,240,210,.55)" : r < 32 ? "rgba(255,170,120,.42)" : "rgba(180,100,255,.34)";
      g.lineWidth = w * 1.7;
      g.beginPath();
      g.arc(0, 0, r, a, a + w);
      g.stroke();
    }
    g.restore();
    const q = g.createRadialGradient(cx, cy, 5, cx, cy, 14);
    q.addColorStop(0, "rgba(2,1,8,1)");
    q.addColorStop(0.66, "rgba(2,1,8,1)");
    q.addColorStop(0.76, "rgba(255,240,220,.95)");
    q.addColorStop(1, "rgba(255,180,140,0)");
    g.fillStyle = q;
    g.beginPath();
    g.arc(cx, cy, 14, 0, 7);
    g.fill();
  }
}

export class ChapterHd extends HdMap {
  private chapter = 0;
  private L: Curve[] = [];
  private P: [number, number][] = [];
  private ship: Flyer = "sloop";
  private cur = 0;
  private pos = -1;
  private here = true;

  set(o: { chapter: number; ship: string; cur: number; here: boolean; from?: number }): void {
    if (o.chapter !== this.chapter || !this.L.length) {
      this.chapter = o.chapter;
      this.L = lanes(o.chapter);
      this.P = (CHAPTER_MAPS[o.chapter]?.nodes ?? []).map(([x, y]) => [(x / 100) * W, (y / 100) * H]);
      this.pos = -1;
    }
    this.ship = o.ship as Flyer;
    this.cur = o.cur;
    this.here = o.here;
    if (o.from !== undefined) this.pos = o.from;
    else if (this.pos < 0 || this.pos > o.cur) this.pos = o.cur;
  }

  protected draw(g: G, dt: number): void {
    const t = this.t, n = this.L.length;
    if (!n) return;
    if (this.chapter === 4) this.storm(g, dt, [[24, 3, 28, 38], [47, 2, 43, 32], [80, 5, 77, 48], [58, 80, 55, 52], [94, 48, 91, 82], [36, 4, 39, 26]]);
    if (this.chapter === 5) {
      const e = this.P[this.P.length - 1]!;
      this.eye(g, e[0], e[1]);
      this.storm(g, dt, [[4, 2, 7, 30], [96, 4, 93, 34], [3, 98, 6, 74], [97, 98, 93, 78], [60, 2, 57, 16], [24, 98, 27, 82]]);
    }
    if (this.chapter === 6) {
      // sét liên tục đổ về ngai
      this.storm(g, dt, [[80, 2, 86, 36], [98, 6, 89, 38], [74, 4, 84, 40], [98, 84, 90, 54], [40, 2, 42, 20], [8, 4, 6, 24]]);
      for (let i = 0; i < 22; i++) {
        const k = (t * (0.05 + rnd(i, 61) * 0.05) + rnd(i, 62)) % 1, e = this.P[this.P.length - 1]!, a = rnd(i, 63) * TAU, r = (1 - k) * (70 + rnd(i, 64) * 90);
        glow(g, e[0] + Math.cos(a + k * 2) * r, e[1] + Math.sin(a + k * 2) * r * 0.5, 2.6, "255,226,130", 0.85 * Math.sin(k * Math.PI));
      }
    }
    this.L.forEach((C, i) => this.lane(g, C, i < this.cur, i));
    // boss cuối chương rực theo nhịp
    const bn = this.P[this.P.length - 1]!;
    glow(g, bn[0], bn[1], 52, ["255,60,80", "90,255,150", "190,90,255", "170,130,255", "255,190,70", "255,226,110"][this.chapter - 1] ?? "255,60,80", 0.24 + 0.24 * Math.max(0, Math.sin(t * 1.6)));
    if (this.cur > 0) {
      const u = (t * 0.11 + 0.2) % this.cur, i = Math.min(this.cur - 1, Math.floor(u)), [x, y, dx, dy] = at(this.L[i]!, u - i);
      fly(g, "merchant", x, y - 2, dx, dy, t, 28);
    }
    if (this.cur < n - 1) {
      const span = n - 1 - this.cur, q = (t * 0.09) % (span * 2), back = q > span, u = this.cur + 1 + (back ? span * 2 - q : q), i = Math.min(n - 1, Math.floor(u)), [x, y, dx, dy] = at(this.L[i]!, Math.min(1, u - i));
      fly(g, "patrol", x, y - 2, back ? -dx : dx, back ? -dy : dy, t, 28);
    }
    if (this.here) this.mine(g, dt);
  }

  /** Mắt bão: những dải mây mảnh xoáy chậm quanh tâm, càng gần tâm càng nhanh, để hở khoảng lặng ở giữa. */
  private eye(g: G, cx: number, cy: number): void {
    const t = this.t;
    g.save();
    g.translate(cx, cy);
    g.scale(1, 0.52);
    g.globalCompositeOperation = "lighter";
    g.lineCap = "round";
    for (let i = 0; i < 84; i++) {
      const r = 62 + rnd(i, 71) ** 0.8 * 190, a = rnd(i, 72) * TAU + t * (30 / r) * 0.9, w = 0.25 + rnd(i, 73) * 0.8, k = 0.05 + 0.09 * rnd(i, 74);
      g.strokeStyle = i % 5 ? `rgba(255,206,130,${k})` : `rgba(150,190,255,${k * 1.3})`;
      g.lineWidth = 1.2 + rnd(i, 75) * 4.5;
      g.beginPath();
      g.arc(0, 0, r, a, a + w);
      g.stroke();
    }
    g.restore();
    g.globalCompositeOperation = "source-over";
  }

  /** Tàu mình: bay dọc tinh lộ tới màn kế rồi lượn quanh nút màn. */
  private mine(g: G, dt: number): void {
    const to = Math.min(this.cur, this.P.length - 1), t = this.t;
    if (Math.abs(this.pos - to) > 0.002) {
      const d = to - this.pos, s = Math.sign(d);
      this.pos += s * Math.min(Math.abs(d), Math.max(0.25, Math.min(1.1, Math.abs(d) * 1.6)) * dt);
      const i = Math.max(0, Math.min(this.L.length - 1, Math.floor(this.pos))), [x, y, dx, dy] = at(this.L[i]!, this.pos - i);
      fly(g, this.ship, x, y - 4, dx * s, dy * s, t, 40);
      return;
    }
    this.pos = to;
    const a = t * 0.9, P = this.P[to]!;
    fly(g, this.ship, P[0] + Math.cos(a) * 36, P[1] + Math.sin(a) * 21, -Math.sin(a) * 36, Math.cos(a) * 21, t, 38);
  }
}
