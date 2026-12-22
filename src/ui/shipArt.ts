import { SKINS } from "../data/meta";
import { ART, type ArtName } from "./art";
import { SHIP_ANCHORS } from "./shipAnchors";

// Phi thuyền ở Xưởng tàu và màn chọn tàu: thân tàu là tranh chụp từ chính mô hình 3D trong trận (npm run art3d), theo
// cấp tàu và trang phục; nền sao trôi, dập dềnh và lửa động cơ vẽ bằng code. Miệng động cơ nằm ở SHIP_ANCHORS.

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

const images = new Map<string, HTMLImageElement>();
function image(name: ArtName): HTMLImageElement {
  let img = images.get(name);
  if (!img) {
    img = new Image();
    img.src = ART[name].src;
    images.set(name, img);
  }
  return img;
}

const css = (n: number): string => `#${n.toString(16).padStart(6, "0")}`;

interface Star {
  x: number;
  y: number;
  v: number;
  c: string;
}

class ShipArt {
  private readonly ctx: CanvasRenderingContext2D;
  private readonly img: HTMLImageElement;
  private readonly eng: [number, number, number, number, number][];
  private readonly stars: Star[] = [];
  private readonly flame: string[];
  private readonly phase = Math.random() * 10;

  constructor(readonly cv: HTMLCanvasElement, art: ArtName, flame: number) {
    this.ctx = cv.getContext("2d")!;
    this.ctx.imageSmoothingEnabled = false;
    this.img = image(art);
    this.eng = SHIP_ANCHORS[art] ?? [];
    this.flame = ["#ffffff", css(flame), css(((flame >> 1) & 0x7f7f7f) + 0x101030)];
    for (let i = 0; i < 26; i++) {
      const v = Math.random();
      this.stars.push({ x: Math.random() * cv.width, y: Math.random() * cv.height, v: 4 + v * v * 26, c: v > 0.7 ? "#ffffff" : v > 0.35 ? "#8fb4ff" : "#4a62a8" });
    }
  }

  draw(time: number): void {
    const t = time + this.phase, g = this.ctx, W = this.cv.width, H = this.cv.height;
    g.clearRect(0, 0, W, H);
    // sao trôi ngược hướng tàu; sao gần kéo vệt ngắn
    const e0 = this.eng[0], l = e0 ? Math.hypot(e0[3], e0[4]) || 1 : 1, ux = e0 ? e0[3] / l : -1, uy = e0 ? e0[4] / l : 0;
    for (const s of this.stars) {
      const x = (((s.x + ux * s.v * t) % W) + W) % W, y = (((s.y + uy * s.v * t) % H) + H) % H;
      g.fillStyle = s.c;
      g.fillRect(Math.round(x), Math.round(y), s.v > 18 ? 3 : 1, 1);
    }
    const dy = Math.round(Math.sin(t * 1.7) * 2) + PAD_Y, dx = PAD_X;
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
    if (this.img.complete && this.img.naturalWidth) g.drawImage(this.img, dx, dy);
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

/** Khung tranh một tàu (thay bằng canvas động khi mountShips chạy). */
export function shipArtHtml(shipId: string, tier = 1, skin = "base", branch = ""): string {
  const name = shipArtName(shipId, tier, skin, branch), A = ART[name];
  const warm = branch === "b" && (shipId === "sloop" || shipId === "junk");
  const flame = skin === "base" && warm ? 0xff9a3c : (SKINS.find((s) => s.id === skin)?.flame ?? 0x5ff0ff);
  return `<canvas class="shipArt" data-art="${name}" data-flame="${flame}" width="${A.w + PAD_X}" height="${A.h + PAD_Y * 2}" aria-hidden="true"></canvas>`;
}

/** Gắn tàu động vào mọi khung .shipArt chưa gắn trong khối; một vòng requestAnimationFrame chung, tự dừng khi không còn khung. */
export function mountShips(root: ParentNode): void {
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  root.querySelectorAll<HTMLCanvasElement>("canvas.shipArt:not([data-on])").forEach((cv) => {
    cv.dataset.on = "1";
    const name = cv.dataset.art as ArtName, s = new ShipArt(cv, name, Number(cv.dataset.flame));
    if (still) {
      const img = image(name);
      const once = (): void => s.draw(0);
      if (img.complete) once();
      else img.addEventListener("load", once, { once: true });
    } else live.add(s);
  });
  if (live.size && !raf) raf = requestAnimationFrame(loop);
}
