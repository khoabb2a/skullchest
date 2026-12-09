import { ART, type ArtName } from "./art";

// Tàu nhìn ngang ở Xưởng tàu: thân tàu, cột, xà là tranh tĩnh (ảnh AI đã hạ lưới pixel); buồm, dây chằng, cờ đuôi nheo,
// độ dập dềnh và sóng do code vẽ mỗi khung hình. Vẽ ở độ phân giải tranh rồi phóng kiểu pixel nên nghiêng tàu, buồm phồng
// vẫn sắc nét. Đổi màu buồm (trang phục) chỉ là đổi dữ liệu SAIL_STYLES, không cần ảnh mới.

type Pt = [number, number];

/** Một tấm buồm vuông treo dưới xà: mép trên (x0..x1 tại y0), chân buồm ở y1. */
interface SquareSail {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
}

interface Rig {
  art: ArtName;
  /** Cột buồm: x, đỉnh, chân (mặt boong) — toạ độ pixel trên tranh thân tàu. */
  masts: { x: number; top: number; deck: number; sails: SquareSail[] }[];
  /** Buồm tam giác mũi: đỉnh (trên cột trước), góc mũi (đầu cần mũi), góc dưới (mũi boong). */
  jib: [Pt, Pt, Pt];
  bow: Pt;
  stern: Pt;
  /** Đường nước: từ đây xuống bị sóng che. */
  water: number;
}

// Toạ độ đo trên tranh đã hạ lưới (src/art/hull-*.png); đổi tranh thì đo lại.
const RIGS: Record<string, Rig> = {
  sloop: {
    art: "hull-sloop",
    masts: [{ x: 80, top: 2, deck: 86, sails: [{ x0: 48, x1: 114, y0: 38, y1: 80 }] }],
    jib: [[83, 26], [163, 73], [128, 85]],
    bow: [165, 73],
    stern: [10, 60],
    water: 130,
  },
  brig: {
    art: "hull-brig",
    masts: [
      { x: 76, top: 2, deck: 108, sails: [{ x0: 45, x1: 102, y0: 56, y1: 100 }] },
      { x: 129, top: 14, deck: 108, sails: [{ x0: 105, x1: 160, y0: 56, y1: 100 }] },
    ],
    jib: [[131, 44], [211, 92], [180, 106]],
    bow: [214, 92],
    stern: [5, 82],
    water: 158,
  },
  galleon: {
    art: "hull-galleon",
    masts: [
      { x: 59, top: 22, deck: 120, sails: [{ x0: 32, x1: 90, y0: 70, y1: 116 }] },
      { x: 121, top: 2, deck: 130, sails: [{ x0: 95, x1: 149, y0: 51, y1: 84 }, { x0: 92, x1: 153, y0: 88, y1: 126 }] },
      { x: 178, top: 27, deck: 122, sails: [{ x0: 153, x1: 207, y0: 76, y1: 118 }] },
    ],
    jib: [[181, 52], [244, 112], [214, 124]],
    bow: [248, 112],
    stern: [10, 92],
    water: 188,
  },
};

/** Kiểu buồm: màu chính, màu bóng, dải trên, hình trên buồm; battens = buồm mành có nẹp ngang (Thuyền Mành). */
export interface SailStyle {
  a: string;
  b: string;
  band: string;
  skull?: boolean;
  battens?: boolean;
}

export const SAIL_STYLES: Record<string, SailStyle> = {
  crimson: { a: "#c8403a", b: "#94262a", band: "#f3ead2", skull: true },
  junk: { a: "#d0743c", b: "#9a4a26", band: "#5a2c18", battens: true },
};

/** Tàu người chơi → tranh thân tàu và kiểu buồm (cùng sắc đỏ thẫm đầu lâu như mô hình 3D lúc chơi). */
const SHIP_RIG: Record<string, { rig: string; sail: string }> = {
  sloop: { rig: "sloop", sail: "crimson" },
  brig: { rig: "brig", sail: "crimson" },
  frigate: { rig: "galleon", sail: "crimson" },
  junk: { rig: "brig", sail: "junk" },
};

const PAD = 10;
const OUTLINE = "#0d0e22";
const ROPE = "#3a2314";

const images = new Map<string, HTMLImageElement>();
function hullImage(name: ArtName): HTMLImageElement {
  let img = images.get(name);
  if (!img) {
    img = new Image();
    img.src = ART[name].src;
    images.set(name, img);
  }
  return img;
}

function rect(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, col: string): void {
  c.fillStyle = col;
  c.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

/** Tô đa giác theo từng hàng pixel (không khử răng cưa), trả về các đoạn [y, x trái, x phải] để tô bóng. */
function poly(c: CanvasRenderingContext2D, p: Pt[], col: string): [number, number, number][] {
  let y0 = Infinity, y1 = -Infinity;
  for (const q of p) {
    y0 = Math.min(y0, q[1]);
    y1 = Math.max(y1, q[1]);
  }
  const spans: [number, number, number][] = [];
  c.fillStyle = col;
  for (let y = Math.ceil(y0); y <= Math.floor(y1); y++) {
    const xs: number[] = [];
    const yc = y + 0.01;
    for (let i = 0; i < p.length; i++) {
      const a = p[i]!, b = p[(i + 1) % p.length]!;
      if ((a[1] <= yc && b[1] > yc) || (b[1] <= yc && a[1] > yc)) xs.push(a[0] + ((yc - a[1]) / (b[1] - a[1])) * (b[0] - a[0]));
    }
    xs.sort((m, n) => m - n);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      const l = Math.round(xs[k]!), r = Math.round(xs[k + 1]!);
      if (r > l) {
        c.fillRect(l, y, r - l, 1);
        spans.push([y, l, r]);
      }
    }
  }
  return spans;
}

/** Dây: nét 1 pixel võng xuống giữa (sag pixel). */
function rope(c: CanvasRenderingContext2D, a: Pt, b: Pt, sag: number): void {
  c.fillStyle = ROPE;
  const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) * 1.4) + 2;
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    c.fillRect(Math.round(a[0] + (b[0] - a[0]) * t), Math.round(a[1] + (b[1] - a[1]) * t + sag * 4 * t * (1 - t)), 1, 1);
  }
}

class ShipArt {
  private layer = document.createElement("canvas");
  private L: CanvasRenderingContext2D;
  private ctx: CanvasRenderingContext2D;
  private rig: Rig;
  private style: SailStyle;
  private phase = Math.random() * 10;

  constructor(public cv: HTMLCanvasElement, ship: string) {
    const S = SHIP_RIG[ship] ?? SHIP_RIG.sloop!;
    this.rig = RIGS[S.rig]!;
    this.style = SAIL_STYLES[S.sail]!;
    const A = ART[this.rig.art];
    this.layer.width = A.w + PAD * 2;
    this.layer.height = A.h + PAD * 2;
    cv.width = A.w + PAD * 2;
    cv.height = A.h + PAD * 2;
    this.L = this.layer.getContext("2d")!;
    this.ctx = cv.getContext("2d")!;
    this.ctx.imageSmoothingEnabled = false;
    hullImage(this.rig.art);
  }

  private sail(s: SquareSail, belly: number, flut: number, t: number, emblem: boolean): void {
    const c = this.L, st = this.style, N = 10, h = s.y1 - s.y0, dx = belly * 6;
    const pts: Pt[] = [];
    for (let i = 0; i <= N; i++) pts.push([s.x0 + ((s.x1 - s.x0) * i) / N, s.y0]);
    for (let i = 1; i <= N; i++) {
      const v = i / N, f = Math.sin(Math.PI * v * 0.92), w = flut * Math.sin(t * 13 + v * 7);
      pts.push([s.x1 + dx * f + w + v * 1.5, s.y0 + h * v]);
    }
    for (let i = N - 1; i >= 1; i--) {
      const u = i / N;
      pts.push([s.x0 + (s.x1 - s.x0) * u + dx * 0.85 + flut * Math.sin(t * 11 + u * 9), s.y1 - belly * 3 * Math.sin(Math.PI * u)]);
    }
    for (let i = N; i >= 1; i--) {
      const v = i / N, f = Math.sin(Math.PI * v * 0.92), w = flut * Math.sin(t * 13 + v * 7 + 1);
      pts.push([s.x0 + dx * f * 0.7 + w - v * 1.5, s.y0 + h * v]);
    }
    const sp = poly(c, pts.map(([x, y]) => [x + PAD, y + PAD]), st.a);
    for (const [y, l, r] of sp) {
      rect(c, l, y, 2, 1, st.b);
      rect(c, l + Math.round((r - l) * 0.62), y, 1, 1, "rgba(255,255,255,0.18)");
      if (y < s.y0 + PAD + 3) rect(c, l, y, r - l, 1, st.band);
      if (st.battens && (y - s.y0 - PAD) % 9 === 8) rect(c, l, y, r - l, 1, st.band);
    }
    if (emblem && st.skull) {
      const cx = Math.round((s.x0 + s.x1) / 2 + dx * 0.75) + PAD, cy = Math.round(s.y0 + h * 0.42) + PAD;
      const m = ["0111110", "1111111", "1001001", "1111111", "0110110", "0010100"];
      m.forEach((row, j) => [...row].forEach((ch, i) => ch === "1" && rect(c, cx - 3 + i, cy - 3 + j, 1, 1, "#f3ead2")));
    }
  }

  draw(time: number): void {
    const t = time + this.phase, R = this.rig, c = this.L, st = this.style;
    const img = hullImage(R.art);
    c.clearRect(0, 0, this.layer.width, this.layer.height);
    const wind = 0.75, flut = 0.15;
    const sway = Math.sin(t * 1.6) * 0.6;
    // dây chằng sau buồm: dây cột trước tới mũi, cột sau tới đuôi, dây giằng hai bên cột
    const first = R.masts[R.masts.length - 1]!, last = R.masts[0]!;
    const P = (q: Pt): Pt => [q[0] + PAD, q[1] + PAD];
    rope(c, P([first.x, first.top + 6]), P(R.bow), 2 + sway);
    rope(c, P([last.x, last.top + 6]), P(R.stern), 2 - sway);
    for (const M of R.masts) {
      rope(c, P([M.x, M.top + 10]), P([M.x - 22, M.deck - 2]), 1);
      rope(c, P([M.x, M.top + 10]), P([M.x + 22, M.deck - 2]), 1);
    }
    if (img.complete && img.naturalWidth) c.drawImage(img, PAD, PAD);
    // buồm tam giác mũi
    const [hd, tk, cl] = R.jib, bel = 1 + wind * 3;
    const jib: Pt[] = [];
    for (let i = 0; i <= 8; i++) jib.push([hd[0] + ((tk[0] - hd[0]) * i) / 8, hd[1] + ((tk[1] - hd[1]) * i) / 8]);
    for (let i = 8; i >= 0; i--) {
      const u = i / 8;
      jib.push([cl[0] + (tk[0] - cl[0]) * u + bel * Math.sin(Math.PI * u) + flut * Math.sin(t * 14 + u * 8), cl[1] + (tk[1] - cl[1]) * u - bel * 0.5 * Math.sin(Math.PI * u)]);
    }
    for (const [y, l] of poly(c, jib.map(P), st.battens ? st.a : "#efe6cc")) rect(c, l, y, 1, 1, st.battens ? st.b : "#c9bc9a");
    // buồm vuông, cột chính mang hình đầu lâu
    const tallest = R.masts.reduce((a, b) => (b.top < a.top ? b : a));
    for (const M of R.masts) M.sails.forEach((s, i) => this.sail(s, 0.5 + wind * 0.8, flut, t + M.x * 0.03, M === tallest && i === M.sails.length - 1));
    // cờ đuôi nheo trên cột cao nhất
    const len = 14;
    for (let i = 0; i < len; i++) {
      const y = Math.round(Math.sin(t * 9 - i * 0.55) * 1.6 * (i / len)), hh = Math.max(1, 3 - Math.floor((i * 3) / len));
      rect(c, tallest.x + 1 + i + PAD, tallest.top + 1 + y + PAD, 1, hh, i < 2 ? OUTLINE : "#e2574c");
    }
    // ghép lên khung: dập dềnh, nghiêng nhẹ, rồi sóng phía trước che chân thân tàu
    const g = this.ctx, W = this.cv.width, H = this.cv.height;
    g.clearRect(0, 0, W, H);
    const ang = Math.sin(t * 1.25) * 0.03 + Math.sin(t * 2.05) * 0.01, dy = Math.round(Math.sin(t * 1.25 + 1.2) * 2);
    g.save();
    g.translate(W / 2, R.water + PAD + dy);
    g.rotate(ang);
    g.drawImage(this.layer, -W / 2, -(R.water + PAD));
    g.restore();
    const wy = R.water + PAD - 2;
    for (let x = 0; x < W; x++) {
      const h = Math.round(Math.sin(x * 0.16 - t * 2.4) * 1.6 + Math.sin(x * 0.05 + t * 0.9));
      rect(g, x, wy + h, 1, H - wy - h, "#1f6f9f");
      rect(g, x, wy + h, 1, 1, "#7fd6f0");
      if ((x + Math.floor(t * 12)) % 23 === 0) rect(g, x, wy + h + 3, 3, 1, "#2b86b6");
    }
    // bọt ở mũi tàu
    for (let i = 0; i < 4; i++) rect(g, R.bow[0] - 30 + PAD + i * 3 + Math.round(Math.sin(t * 5 + i) * 1.5), wy - 1 + (i % 2), 2, 1, "#f4ead2");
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

/** Khung tàu nhìn ngang (thay bằng canvas động khi mountShips chạy). */
export function shipArtHtml(shipId: string): string {
  const S = SHIP_RIG[shipId] ?? SHIP_RIG.sloop!;
  const A = ART[RIGS[S.rig]!.art];
  return `<canvas class="shipArt" data-ship="${shipId}" width="${A.w + PAD * 2}" height="${A.h + PAD * 2}" aria-hidden="true"></canvas>`;
}

/** Gắn tàu động vào mọi khung .shipArt chưa gắn trong khối; một vòng requestAnimationFrame chung, tự dừng khi không còn khung. */
export function mountShips(root: ParentNode): void {
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  root.querySelectorAll<HTMLCanvasElement>("canvas.shipArt:not([data-on])").forEach((cv) => {
    cv.dataset.on = "1";
    const s = new ShipArt(cv, cv.dataset.ship ?? "sloop");
    if (still) {
      const img = hullImage(RIGS[(SHIP_RIG[cv.dataset.ship ?? ""] ?? SHIP_RIG.sloop!).rig]!.art);
      const once = (): void => s.draw(0);
      if (img.complete) once();
      else img.addEventListener("load", once, { once: true });
    } else live.add(s);
  });
  if (live.size && !raf) raf = requestAnimationFrame(loop);
}
