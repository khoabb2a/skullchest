import { SKINS } from "../data/meta";
import { ART, type ArtName } from "./art";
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

const live = new Set<ShipArt>();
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
    const name = cv.dataset.art as ArtName, s = new ShipArt(cv, name, Number(cv.dataset.flame), cv.classList.contains("heroArt"));
    if (still()) {
      const img = pic(name), once = (): void => s.draw(0);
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
