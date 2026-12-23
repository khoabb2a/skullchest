import { mountShips, shipArtName } from "../shipArt";
import { pic, ready, rnd, still } from "../pics";
import { SHIP_ANCHORS } from "../shipAnchors";
import { CYAN, glow, Jet, type G } from "./engine";
import { HD_BOX, HD_PAD, hdPic } from "../artHd";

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

  /** Bản nét cao: vẽ theo điểm ảnh thật, sao là vệt chuyển sắc cộng sáng, tàu là ảnh chụp mô hình nét cao. */
  private paintHd(cv: HTMLCanvasElement, im: HTMLImageElement): void {
    const d = Math.min(1.6, window.devicePixelRatio || 1), W = Math.round(innerWidth * d), H = Math.round(innerHeight * d);
    if (cv.width !== W || cv.height !== H) {
      cv.width = W;
      cv.height = H;
    }
    const g: G = cv.getContext("2d")!, t = this.t, k = t / DUR, cx = W * 0.5, cy = H * 0.44, R = Math.hypot(W, H) * 0.56, v = 0.35 + Math.min(1, k * 1.6) ** 2 * 1.5;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalCompositeOperation = "source-over";
    g.globalAlpha = 1;
    const bg = g.createRadialGradient(cx, cy, 0, cx, cy, R);
    bg.addColorStop(0, "#2a2a86");
    bg.addColorStop(0.28, "#141a56");
    bg.addColorStop(1, "#050716");
    g.fillStyle = bg;
    g.fillRect(0, 0, W, H);
    g.globalCompositeOperation = "lighter";
    g.lineCap = "round";
    for (let i = 0; i < 260; i++) {
      const a = rnd(i, 101) * Math.PI * 2, z = (rnd(i, 102) + t * v * (0.5 + rnd(i, 103))) % 1, r = R * (0.03 + z * z * 0.98), len = R * (0.01 + z * 0.2 * v) * z, c = Math.cos(a), s = Math.sin(a) * 0.86;
      g.strokeStyle = i % 5 === 0 ? "#c79bff" : i % 3 ? "#7fd0ff" : "#ffffff";
      g.globalAlpha = Math.min(0.9, z * 1.5);
      g.lineWidth = (0.6 + z * 2.2) * d;
      g.beginPath();
      g.moveTo(cx + c * r, cy + s * r);
      g.lineTo(cx + c * (r + len), cy + s * (r + len));
      g.stroke();
    }
    g.globalAlpha = 1;
    const e = Math.max(0, 1 - t / 0.35), out = Math.max(0, (t - DUR + 0.55) / 0.55), u = Math.min(W / 460, H / 250);
    const x = cx - (HD_BOX[0] / 2) * u + (-e * e * 260 + out * out * 330 + Math.sin(t * 31) * 0.8) * u, y = cy - (HD_BOX[1] / 2) * u + (e * e * 76 - out * out * 98 + Math.sin(t * 27) * 0.8) * u;
    g.setTransform(u, 0, 0, u, x, y);
    for (const [ex, ey, r, vx, vy] of SHIP_ANCHORS[this.art] ?? []) {
      const n = Math.hypot(vx, vy) || 1, ax = vx / n, ay = vy / n, L = r * (9 + 2 * Math.sin(t * 43 + ex)), h = g.createRadialGradient(ex, ey, 0, ex, ey, r * 5);
      h.addColorStop(0, "rgba(90,230,255,.7)");
      h.addColorStop(1, "rgba(90,230,255,0)");
      g.fillStyle = h;
      g.fillRect(ex - r * 5, ey - r * 5, r * 10, r * 10);
      for (const [w, q, col] of [[1.3, 1, "95,230,255"], [0.7, 0.6, "255,255,255"]] as const) {
        const f = g.createLinearGradient(ex, ey, ex + ax * L * q, ey + ay * L * q);
        f.addColorStop(0, `rgba(${col},.95)`);
        f.addColorStop(1, `rgba(${col},0)`);
        g.fillStyle = f;
        g.beginPath();
        g.moveTo(ex - ay * r * w, ey + ax * r * w);
        g.lineTo(ex + ax * L * q, ey + ay * L * q);
        g.lineTo(ex + ay * r * w, ey - ax * r * w);
        g.closePath();
        g.fill();
      }
    }
    g.globalCompositeOperation = "source-over";
    if (ready(im)) g.drawImage(im, -HD_PAD[0], -HD_PAD[1], HD_BOX[0] + HD_PAD[0] * 2, HD_BOX[1] + HD_PAD[1] * 2);
  }

  private paint(): void {
    const hd = hdPic(this.art);
    if (hd) return this.paintHd(document.getElementById("warpC") as HTMLCanvasElement, hd);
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
