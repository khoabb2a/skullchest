import { mountShips, shipArtName } from "../shipArt";
import { pic, ready, rnd, still } from "../pics";
import { SHIP_ANCHORS } from "../shipAnchors";
import { CYAN, glow, Jet, type G } from "./engine";

// Màn chờ vào trận: tàu mình lao qua đường hầm sao kéo vệt trong lúc game dựng bản đồ, kèm mục tiêu màn bằng biểu tượng.
// Chạm để bỏ qua. Máy bật "giảm chuyển động" thì không hiện.

const DUR = 1.35;

class Warp {
  private t = -1;
  private last = 0;
  private art = "ship-sloop-1" as ReturnType<typeof shipArtName>;
  private jets: Jet[] = [];

  /** Đang hiện (trận chưa chạy). */
  get active(): boolean {
    return this.t >= 0;
  }
  /** Đang mờ dần: cảnh 3D phía sau phải vẽ. */
  get revealing(): boolean {
    return this.t >= DUR - 0.4;
  }

  show(art: ReturnType<typeof shipArtName>, html: string): void {
    if (still()) return;
    const O = document.getElementById("warpO")!;
    if (art !== this.art || !this.jets.length) {
      this.art = art;
      this.jets = (SHIP_ANCHORS[art] ?? []).map(([, , r, vx, vy]) => {
        const l = Math.hypot(vx, vy) || 1;
        return new Jet((vx / l) * r * 7, (vy / l) * r * 7, r, CYAN);
      });
    }
    document.getElementById("warpT")!.innerHTML = html;
    mountShips(O);
    O.hidden = false;
    O.style.opacity = "1";
    this.t = 0;
    this.last = performance.now();
    O.onclick = () => (this.t = Math.max(this.t, DUR - 0.4));
    this.paint();
  }

  /** Gọi mỗi khung hình; true khi vừa xong. */
  tick(now: number): boolean {
    if (this.t < 0) return false;
    this.t += Math.max(0, Math.min(0.05, (now - this.last) / 1000));
    this.last = now;
    if (this.t >= DUR) {
      this.t = -1;
      document.getElementById("warpO")!.hidden = true;
      return true;
    }
    document.getElementById("warpO")!.style.opacity = String(Math.min(1, (DUR - this.t) / 0.4));
    this.paint();
    return false;
  }

  private paint(): void {
    const cv = document.getElementById("warpC") as HTMLCanvasElement, W = 360, H = Math.round((360 * innerHeight) / Math.max(1, innerWidth));
    if (cv.width !== W || cv.height !== H) {
      cv.width = W;
      cv.height = H;
    }
    const g: G = cv.getContext("2d")!, t = this.t, k = t / DUR, cx = W * 0.5, cy = H * 0.44;
    g.imageSmoothingEnabled = false;
    g.fillStyle = "#070a1e";
    g.fillRect(0, 0, W, H);
    // sao kéo vệt ra từ tâm, càng lúc càng dài
    const v = 0.35 + Math.min(1, k * 1.6) ** 2 * 1.5;
    for (let i = 0; i < 150; i++) {
      const a = rnd(i, 101) * Math.PI * 2, z = (rnd(i, 102) + t * v * (0.5 + rnd(i, 103))) % 1, r = 8 + z * z * W * 0.72, len = (2 + z * 46 * v) * z, c = Math.cos(a), s = Math.sin(a);
      g.fillStyle = i % 5 === 0 ? "#c9a0ff" : i % 3 ? "#9fd8ff" : "#ffffff";
      g.globalAlpha = Math.min(1, z * 1.6);
      for (let q = 0; q < len; q += 1.5) g.fillRect(Math.round(cx + c * (r + q)), Math.round(cy + s * (r + q) * 0.8), z > 0.6 ? 2 : 1, 1);
    }
    g.globalAlpha = 1;
    glow(g, cx, cy, 60, "#5a3ab0", 0.5);
    const im = pic(this.art);
    if (ready(im)) {
      const e = Math.max(0, 1 - t / 0.35), out = Math.max(0, (t - DUR + 0.55) / 0.55), x = Math.round(cx - im.naturalWidth / 2 - e * e * 240 + out * out * 300 + Math.sin(t * 31) * 1.2), y = Math.round(cy - im.naturalHeight / 2 + e * e * 70 - out * out * 90 + Math.sin(t * 27) * 1.2);
      for (const [i, E] of (SHIP_ANCHORS[this.art] ?? []).entries()) {
        this.jets[i]?.draw(g, x + E[0], y + E[1], t, i);
        glow(g, x + E[0], y + E[1], 26, "#3ab4f0", 0.5);
      }
      g.drawImage(im, x, y);
    }
  }
}

export const warp = new Warp();
