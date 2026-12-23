import { SKINS } from "../data/meta";
import { ART, type ArtName } from "./art";
import { HD_BOX, HD_PAD, hdPic, hdSrc } from "./artHd";
import { pic, ready, rnd, still } from "./pics";
import { SHIP_ANCHORS } from "./shipAnchors";

// Phi thuyền ở Xưởng tàu và màn chọn tàu: thân tàu là tranh chụp từ chính mô hình 3D trong trận (npm run art3d), theo
// cấp tàu và trang phục; nền sao trôi, dập dềnh và lửa động cơ vẽ bằng code. Miệng động cơ nằm ở SHIP_ANCHORS.
// Khung lớn (hero) tự co theo ô chứa: nền sao phủ kín, tàu lơ lửng trên vòng sáng, nổ hạt khi lên cấp.

const PAD_X = 14;
const PAD_Y = 6;

/** Tên tranh của một tàu: tiến hóa thì theo hướng + trang phục; có trang phục thì dùng tranh cấp 4 của nó, không thì theo cấp. */
export function shipArtName(id: string, tier = 1, skin = "base", branch = ""): ArtName {
  if (branch) {
    const e = `ship-${id}${branch.toUpperCase()}-${skin}`;
    if (e in ART) return e as ArtName;
  }
  const n = skin !== "base" && `ship-${id}-${skin}` in ART ? `ship-${id}-${skin}` : `ship-${id}-${Math.max(1, Math.min(4, tier))}`;
  return (n in ART ? n : "ship-sloop-1") as ArtName;
}

const css = (n: number): string => `#${n.toString(16).padStart(6, "0")}`;

interface Star {
  x: number;
  y: number;
  v: number;
  c: string;
}

/** Lúc bắn hạt gần nhất (lên cấp, đóng tàu, tiến hóa). */
let burstAt = -1e9;
export function shipBurst(): void {
  burstAt = performance.now() / 1000;
}

class ShipArt {
  private readonly ctx: CanvasRenderingContext2D;
  private readonly img: HTMLImageElement;
  private readonly eng: [number, number, number, number, number][];
  private readonly stars: Star[] = [];
  private readonly flame: string[];
  private readonly w: number;
  private readonly h: number;

  constructor(readonly cv: HTMLCanvasElement, art: ArtName, flame: number, private readonly hero: boolean) {
    this.ctx = cv.getContext("2d")!;
    this.img = pic(art);
    this.w = ART[art].w;
    this.h = ART[art].h;
    this.eng = SHIP_ANCHORS[art] ?? [];
    this.flame = ["#ffffff", css(flame), css(((flame >> 1) & 0x7f7f7f) + 0x101030)];
    for (let i = 0; i < (hero ? 70 : 26); i++) {
      const v = rnd(i, 3);
      this.stars.push({ x: rnd(i, 1), y: rnd(i, 2), v: 4 + v * v * 26, c: v > 0.7 ? "#ffffff" : v > 0.35 ? "#8fb4ff" : "#4a62a8" });
    }
  }

  /** Khung lớn: lưới pixel theo cỡ ô chứa, tàu chiếm khoảng chín phần mười bề ngang. */
  private fit(): void {
    const cw = this.cv.clientWidth, ch = this.cv.clientHeight;
    if (!cw || !ch) return;
    const k = Math.max(0.5, Math.floor(Math.min((cw * 0.94) / this.w, (ch * 0.8) / this.h) * 4) / 4), W = Math.ceil(cw / k), H = Math.ceil(ch / k);
    if (this.cv.width !== W || this.cv.height !== H) {
      this.cv.width = W;
      this.cv.height = H;
    }
  }

  draw(t: number): void {
    if (this.hero) this.fit();
    const g = this.ctx, W = this.cv.width, H = this.cv.height;
    g.imageSmoothingEnabled = false;
    g.clearRect(0, 0, W, H);
    // sao trôi ngược hướng tàu; sao gần kéo vệt ngắn
    const e0 = this.eng[0], l = e0 ? Math.hypot(e0[3], e0[4]) || 1 : 1, ux = e0 ? e0[3] / l : -1, uy = e0 ? e0[4] / l : 0;
    for (const s of this.stars) {
      const x = (((s.x * W + ux * s.v * t) % W) + W) % W, y = (((s.y * H + uy * s.v * t) % H) + H) % H;
      g.fillStyle = s.c;
      g.fillRect(Math.round(x), Math.round(y), s.v > 18 ? 3 : 1, 1);
    }
    const bob = Math.round(Math.sin(t * 1.7) * 2);
    const dx = this.hero ? Math.round((W - this.w) / 2 + 5) : PAD_X, dy = this.hero ? Math.round(H * 0.47 - this.h / 2) + bob : bob + PAD_Y;
    if (this.hero) this.pad(t, dx + this.w / 2 - 4, dy + this.h * 0.86 - bob);
    // lửa động cơ: nón nhọn dần, phập phồng, lõi trắng
    for (const [ex, ey, r, vx, vy] of this.eng) {
      const n = Math.hypot(vx, vy) || 1, ax = vx / n, ay = vy / n, len = r * 3.1 * (0.8 + 0.2 * Math.sin(t * 23 + ex) + 0.12 * Math.sin(t * 41 + ey));
      for (let k = 2; k >= 0; k--) {
        g.fillStyle = this.flame[k]!;
        const w0 = r * [0.42, 0.72, 0.98][k]!, L = len * [0.5, 0.78, 1][k]!;
        for (let q = 0; q <= L; q += 0.5) {
          const w = w0 * (1 - q / L);
          for (let j = -w; j <= w; j += 0.5) g.fillRect(Math.round(ex + dx + ax * q - ay * j), Math.round(ey + dy + ay * q + ax * j), 1, 1);
        }
      }
    }
    if (ready(this.img)) g.drawImage(this.img, dx, dy);
    const age = t - burstAt;
    if (this.hero && age >= 0 && age < 0.9) this.burst(age, dx + this.w / 2, dy + this.h / 2);
  }

  /** Vòng sáng dưới tàu: hai vòng elip đứt đoạn quay ngược chiều nhau. */
  private pad(t: number, cx: number, cy: number): void {
    const g = this.ctx;
    for (const [rx, sp, c, n] of [[66, 0.35, "#2f6fb0", 120], [52, -0.6, "#5ff0ff", 84]] as const)
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        if (Math.sin(a * 6 + t * sp * 6) < -0.25) continue;
        g.fillStyle = c;
        g.globalAlpha = 0.35 + 0.35 * Math.sin(a);
        g.fillRect(Math.round(cx + Math.cos(a) * rx), Math.round(cy + Math.sin(a) * rx * 0.26), 1, 1);
      }
    g.globalAlpha = 1;
  }

  /** Lên cấp: hạt vàng bắn ra và một vòng sáng nở. */
  private burst(age: number, cx: number, cy: number): void {
    const g = this.ctx, k = age / 0.9;
    for (let i = 0; i < 56; i++) {
      const a = rnd(i, 5) * Math.PI * 2, d = (24 + rnd(i, 6) * 78) * (1 - (1 - k) * (1 - k));
      g.fillStyle = i % 3 ? "#ffd84a" : "#ffffff";
      g.globalAlpha = 1 - k;
      const s = rnd(i, 7) > 0.6 ? 2 : 1;
      g.fillRect(Math.round(cx + Math.cos(a) * d), Math.round(cy + Math.sin(a) * d * 0.62), s, s);
    }
    g.fillStyle = "#fff3b0";
    for (let i = 0; i < 90; i++) {
      const a = (i / 90) * Math.PI * 2, d = 20 + k * 84;
      g.globalAlpha = (1 - k) * 0.8;
      g.fillRect(Math.round(cx + Math.cos(a) * d), Math.round(cy + Math.sin(a) * d * 0.6), 1, 1);
    }
    g.globalAlpha = 1;
  }
}

/** Bản nét cao: cùng bố cục, vẽ theo điểm ảnh thật của màn hình; ảnh chụp mô hình nét cao, lửa và vòng sáng là chuyển sắc cộng sáng. */
class ShipArtHd {
  private readonly g: CanvasRenderingContext2D;
  private readonly img: HTMLImageElement;
  private readonly eng: [number, number, number, number, number][];
  private readonly rgb: string;

  constructor(readonly cv: HTMLCanvasElement, private readonly art: ArtName, flame: number, private readonly hero: boolean) {
    this.g = cv.getContext("2d")!;
    this.img = hdPic(art)!;
    this.eng = SHIP_ANCHORS[art] ?? [];
    this.rgb = `${(flame >> 16) & 255},${(flame >> 8) & 255},${flame & 255}`;
  }

  draw(t: number): void {
    const cv = this.cv, g = this.g, cw = cv.clientWidth, ch = cv.clientHeight;
    if (!cw || !ch) return;
    const d = Math.min(2.5, window.devicePixelRatio || 1), W = Math.round(cw * d), H = Math.round(ch * d);
    if (cv.width !== W || cv.height !== H) {
      cv.width = W;
      cv.height = H;
    }
    const [bw, bh] = HD_BOX, k = this.hero ? Math.min((W * 0.94) / bw, (H * 0.8) / bh) : Math.min(W / (bw + PAD_X), H / (bh + PAD_Y * 2));
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalCompositeOperation = "source-over";
    g.globalAlpha = 1;
    g.clearRect(0, 0, W, H);
    const e0 = this.eng[0], l = e0 ? Math.hypot(e0[3], e0[4]) || 1 : 1, ux = e0 ? e0[3] / l : -1, uy = e0 ? e0[4] / l : 0;
    // sao trôi ngược hướng tàu
    g.lineCap = "round";
    for (let i = 0; i < (this.hero ? 90 : 30); i++) {
      const v = rnd(i, 3), sp = (4 + v * v * 30) * k, x = (((rnd(i, 1) * W + ux * sp * t) % W) + W) % W, y = (((rnd(i, 2) * H + uy * sp * t) % H) + H) % H, L = v > 0.7 ? 7 * k * v : 0;
      g.strokeStyle = v > 0.7 ? "#e8f2ff" : v > 0.35 ? "#8fb4ff" : "#5a74c0";
      g.globalAlpha = 0.25 + v * 0.6;
      g.lineWidth = (0.5 + v * 0.7) * k * 0.62;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + ux * L + 0.01, y + uy * L);
      g.stroke();
    }
    g.globalAlpha = 1;
    const bob = Math.sin(t * 1.7) * 2, dx = this.hero ? W / k / 2 - bw / 2 + 5 : PAD_X, dy = (this.hero ? (H / k) * 0.47 - bh / 2 : PAD_Y) + bob;
    g.setTransform(k, 0, 0, k, dx * k, dy * k);
    if (this.hero) this.pad(t, bw / 2 - 4, bh * 0.86 - bob);
    g.globalCompositeOperation = "lighter";
    for (const [ex, ey, r, vx, vy] of this.eng) {
      const n = Math.hypot(vx, vy) || 1, ax = vx / n, ay = vy / n, len = r * 5.2 * (0.85 + 0.12 * Math.sin(t * 23 + ex) + 0.08 * Math.sin(t * 41 + ey));
      const halo = g.createRadialGradient(ex, ey, 0, ex, ey, r * 3.4);
      halo.addColorStop(0, `rgba(${this.rgb},.55)`);
      halo.addColorStop(1, `rgba(${this.rgb},0)`);
      g.fillStyle = halo;
      g.fillRect(ex - r * 3.4, ey - r * 3.4, r * 6.8, r * 6.8);
      for (const [w, q, a, white] of [[1.25, 1, 0.4, 0], [0.86, 0.8, 0.75, 0], [0.5, 0.52, 1, 1]] as const) {
        const L = len * q, x1 = ex + ax * L, y1 = ey + ay * L, px = -ay * r * w, py = ax * r * w;
        const f = g.createLinearGradient(ex, ey, x1, y1), c = white ? "255,255,255" : this.rgb;
        f.addColorStop(0, `rgba(${c},${a})`);
        f.addColorStop(0.45, `rgba(${c},${a * 0.5})`);
        f.addColorStop(1, `rgba(${c},0)`);
        g.fillStyle = f;
        g.beginPath();
        g.moveTo(ex + px, ey + py);
        g.quadraticCurveTo(ex + ax * L * 0.4 + px * 1.15, ey + ay * L * 0.4 + py * 1.15, x1, y1);
        g.quadraticCurveTo(ex + ax * L * 0.4 - px * 1.15, ey + ay * L * 0.4 - py * 1.15, ex - px, ey - py);
        g.closePath();
        g.fill();
      }
    }
    g.globalCompositeOperation = "source-over";
    if (ready(this.img)) g.drawImage(this.img, -HD_PAD[0], -HD_PAD[1], bw + HD_PAD[0] * 2, bh + HD_PAD[1] * 2);
    const age = t - burstAt;
    if (this.hero && age >= 0 && age < 0.9) this.burst(age, bw / 2, bh / 2);
  }

  /** Bệ sáng dưới tàu: quầng mềm và hai vòng elip đứt đoạn quay ngược chiều. */
  private pad(t: number, cx: number, cy: number): void {
    const g = this.g;
    g.save();
    g.translate(cx, cy);
    g.scale(1, 0.27);
    const q = g.createRadialGradient(0, 0, 10, 0, 0, 92);
    q.addColorStop(0, "rgba(70,150,255,.34)");
    q.addColorStop(1, "rgba(70,150,255,0)");
    g.fillStyle = q;
    g.fillRect(-92, -92, 184, 184);
    g.shadowColor = "#5fd8ff";
    g.shadowBlur = 8;
    for (const [r, sp, c, w, n] of [[78, 0.22, "rgba(90,170,255,.75)", 1.1, 5], [62, -0.4, "rgba(130,240,255,.9)", 1.7, 3]] as const)
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + t * sp;
        g.strokeStyle = c;
        g.lineWidth = w;
        g.beginPath();
        g.arc(0, 0, r, a, a + (Math.PI * 2 * 0.72) / n);
        g.stroke();
      }
    g.restore();
  }

  private burst(age: number, cx: number, cy: number): void {
    const g = this.g, k = age / 0.9, e = 1 - (1 - k) * (1 - k);
    g.globalCompositeOperation = "lighter";
    for (let i = 0; i < 64; i++) {
      const a = rnd(i, 5) * Math.PI * 2, d = (24 + rnd(i, 6) * 86) * e, s = 0.8 + rnd(i, 7) * 1.5;
      g.fillStyle = i % 3 ? "#ffd257" : "#ffffff";
      g.globalAlpha = 1 - k;
      g.beginPath();
      g.arc(cx + Math.cos(a) * d, cy + Math.sin(a) * d * 0.62, s, 0, 7);
      g.fill();
    }
    g.globalAlpha = (1 - k) * 0.9;
    g.strokeStyle = "#fff0b0";
    g.lineWidth = 3 * (1 - k) + 0.4;
    g.beginPath();
    g.ellipse(cx, cy, 20 + k * 92, (20 + k * 92) * 0.6, 0, 0, 7);
    g.stroke();
    g.globalAlpha = 1;
    g.globalCompositeOperation = "source-over";
  }

  get ready(): boolean {
    return ready(this.img);
  }
}

const live = new Set<ShipArt | ShipArtHd>();
let raf = 0;
function loop(ms: number): void {
  raf = 0;
  for (const s of [...live]) {
    if (!s.cv.isConnected) {
      live.delete(s);
      continue;
    }
    if (s.cv.offsetParent !== null) s.draw(ms / 1000);
  }
  if (live.size) raf = requestAnimationFrame(loop);
}

/** Khung tranh một tàu (canvas chạy khi mountShips gọi). hero: khung lớn co theo ô chứa. */
export function shipArtHtml(shipId: string, tier = 1, skin = "base", branch = "", hero = false): string {
  const name = shipArtName(shipId, tier, skin, branch), A = ART[name];
  const warm = branch === "b" && (shipId === "sloop" || shipId === "junk");
  const flame = skin === "base" && warm ? 0xff9a3c : (SKINS.find((s) => s.id === skin)?.flame ?? 0x5ff0ff);
  return `<canvas class="shipArt${hero ? " heroArt" : ""}" data-art="${name}" data-flame="${flame}" width="${A.w + PAD_X}" height="${A.h + PAD_Y * 2}" aria-hidden="true"></canvas>`;
}

/** Gắn tàu động vào mọi khung .shipArt chưa gắn trong khối; một vòng requestAnimationFrame chung, tự dừng khi không còn khung. */
export function mountShips(root: ParentNode): void {
  root.querySelectorAll<HTMLCanvasElement>("canvas.shipArt:not([data-on])").forEach((cv) => {
    cv.dataset.on = "1";
    const name = cv.dataset.art as ArtName, s = new (hdSrc(name) ? ShipArtHd : ShipArt)(cv, name, Number(cv.dataset.flame), cv.classList.contains("heroArt"));
    if (still()) {
      const img = hdPic(name) ?? pic(name), once = (): void => s.draw(0);
      if (ready(img)) once();
      else img.addEventListener("load", once, { once: true });
      return;
    }
    // vẽ ngay khung đầu để trang dựng lại không chớp trống
    s.draw(performance.now() / 1000);
    live.add(s);
  });
  if (live.size && !raf) raf = requestAnimationFrame(loop);
}
