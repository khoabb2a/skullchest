import * as THREE from "three";
import { rng, type Builder } from "../builder";
import { area2, cap, inset, side, type Eng, type P2, type Scheme, type SlabOpt } from "../hull";
import { PAL } from "../palette";
import { K } from "./kinds";

// Thân tàu ở chế độ nét cao: tấm đa giác vát hai nấc, mặt trên tự ốp thêm tấm giáp, khe thoáng, nắp, hộp máy (đối xứng hai
// mạn, cố định theo hình tấm nên lần nào dựng cũng giống nhau); buồng lái là vòm kính cong; huy hiệu là hình véc-tơ; ống động
// cơ có vành, nan tản nhiệt và lòng rực.

/** Nhân sáng tối một màu (hệ sRGB). */
export function shade(hex: number, k: number): number {
  const f = (s: number): number => Math.max(0, Math.min(255, Math.round(((hex >> s) & 255) * k)));
  return (f(16) << 16) | (f(8) << 8) | f(0);
}

const inside = (p: P2[], x: number, z: number): boolean => {
  let r = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const [xi, zi] = p[i]!, [xj, zj] = p[j]!;
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) r = !r;
  }
  return r;
};

function dims(poly: P2[]): { A: number; hw: number } {
  let per = 0;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i]!, c = poly[(i + 1) % poly.length]!;
    per += Math.hypot(c[0] - a[0], c[1] - a[1]);
  }
  const A = Math.abs(area2(poly)) / 2;
  return { A, hw: (2 * A) / Math.max(1e-6, per) };
}

export function slabHd(b: Builder, poly: P2[], y0: number, ym: number, y1: number, top: number, o: SlabOpt = {}): void {
  const { A, hw } = dims(poly), emit = o.emit ?? 0;
  if (emit > 1 && poly.length > 4) return canopy(b, poly, y0, ym, y1, top, emit);
  const h = y1 - ym, dt = h > 1e-4 ? Math.min(Math.max(o.dt ?? 0, 0.016), hw * 0.5, Math.max(0.016, h * 3)) : 0, db = Math.min(o.db ?? 0, hw * 0.9);
  const T = inset(poly, dt), M = inset(poly, dt * 0.26), B = inset(poly, db);
  const yM = ym + h * 0.68, sideC = o.side ?? top, low = o.low ?? sideC, n = poly.length, sg = area2(poly) > 0 ? 1 : -1;
  cap(b, T, y1, top, true, emit);
  cap(b, B, y0, low, false, emit);
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, P = poly[i]!, Q = poly[j]!, ox = (Q[1] - P[1]) * sg, oz = -(Q[0] - P[0]) * sg;
    const q = (a: P2[], ya: number, c: P2[], yc: number, col: number): void => side(b, [a[i]![0], ya, a[i]![1]], [a[j]![0], ya, a[j]![1]], [c[j]![0], yc, c[j]![1]], [c[i]![0], yc, c[i]![1]], ox, oz, col, emit);
    if (dt > 0) {
      q(poly, ym, M, yM, sideC);
      q(M, yM, T, y1, top);
    } else if (h > 1e-4) q(poly, ym, T, y1, sideC);
    if (ym > y0) q(B, y0, poly, ym, low);
  }
  if (!emit && A > 0.14 && h + ym - y0 > 0.045 && hw > 0.1) plating(b, inset(poly, dt + 0.02), y1, top, low, A);
}

/** Vòm kính: các vòng co dần theo cung tròn, pháp tuyến cong. */
function canopy(b: Builder, poly: P2[], y0: number, ym: number, y1: number, col: number, emit: number): void {
  const { hw } = dims(poly), D = Math.min(hw * 0.92, 0.3), h = y1 - Math.min(y0, ym), yb = Math.min(y0, ym), N = 6, n = poly.length;
  const rings: { p: P2[]; y: number; f: number }[] = [];
  for (let k = 0; k <= N; k++) {
    const f = (k / N) * Math.PI * 0.5;
    rings.push({ p: inset(poly, D * (1 - Math.cos(f)) * 0.98), y: yb + h * 1.12 * Math.sin(f), f });
  }
  const I = inset(poly, 0.02), out = poly.map((p, i) => {
    const x = p[0] - I[i]![0], z = p[1] - I[i]![1], l = Math.hypot(x, z) || 1;
    return [x / l, z / l] as P2;
  });
  const pos: number[] = [], nor: number[] = [], cc: number[] = [], mt: number[] = [], c = new THREE.Color(col), sg = area2(poly) > 0 ? 1 : -1;
  const put = (k: number, i: number): void => {
    const R = rings[k]!, p = R.p[i]!, o = out[i]!, cf = Math.cos(R.f), sf = Math.sin(R.f);
    pos.push(p[0], R.y, p[1]);
    nor.push(o[0] * cf, sf, o[1] * cf);
    cc.push(c.r, c.g, c.b);
    mt.push(K.canopy);
  };
  for (let k = 0; k < N; k++)
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, q: [number, number][] = sg > 0 ? [[k, i], [k + 1, i], [k + 1, j], [k, i], [k + 1, j], [k, j]] : [[k, i], [k + 1, j], [k + 1, i], [k, i], [k, j], [k + 1, j]];
      for (const [a, e] of q) put(a, e);
    }
  // chỏm: quạt tam giác quanh tâm
  const L = rings[N]!, m: P2 = [L.p.reduce((s, q) => s + q[0], 0) / n, L.p.reduce((s, q) => s + q[1], 0) / n];
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    for (const q of sg > 0 ? [L.p[j]!, L.p[i]!, m] : [L.p[i]!, L.p[j]!, m]) {
      pos.push(q[0], L.y, q[1]);
      nor.push(0, 1, 0);
      cc.push(c.r, c.g, c.b);
      mt.push(K.canopy);
    }
  }
  b.addRaw(pos, nor, cc, mt, emit);
  // gờ khung quanh chân kính
  const F = inset(poly, -0.022);
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    b.beam([F[i]![0], yb + h * 0.1, F[i]![1]], [F[j]![0], yb + h * 0.1, F[j]![1]], 0.017, PAL.ironDark);
  }
}

/** Ốp chi tiết lên mặt phẳng nằm ngang: tấm giáp, khe thoáng, nắp tròn, hộp máy, đèn. */
function plating(b: Builder, T: P2[], y: number, col: number, dark: number, A: number): void {
  let mx = 0, seed = 7;
  for (const [x, z] of T) {
    mx += x / T.length;
    seed = (Math.imul(seed, 31) + Math.round(Math.abs(x) * 100) * 17 + Math.round((z + 9) * 100)) | 0;
  }
  const mid = Math.abs(mx) < 0.03, sg = mx < 0 && !mid ? -1 : 1, P = T.map(([x, z]) => [x * sg, z] as P2), R = rng(seed + Math.round(y * 1000));
  let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
  for (const [x, z] of P) {
    x0 = Math.min(x0, x);
    x1 = Math.max(x1, x);
    z0 = Math.min(z0, z);
    z1 = Math.max(z1, z);
  }
  if (mid) x0 = 0;
  const want = Math.min(26, Math.round((mid ? A / 2 : A) * 22)), done: [number, number, number, number][] = [];
  for (let t = 0; t < want * 7 && done.length < want; t++) {
    const lg = R() < 0.6;
    let w = 0.05 + R() * 0.13, d = 0.09 + R() * 0.3;
    if (!lg) [w, d] = [d * 0.8, w];
    const cx = x0 + R() * (x1 - x0), cz = z0 + R() * (z1 - z0), hx = w / 2 + 0.012, hz = d / 2 + 0.012;
    if (mid && cx - hx < 0.01) continue;
    if (![[1, 1], [1, -1], [-1, 1], [-1, -1]].every(([u, v]) => inside(P, cx + u! * hx, cz + v! * hz))) continue;
    if (done.some((q) => Math.abs(q[0] - cx) < q[2] + hx && Math.abs(q[1] - cz) < q[3] + hz)) continue;
    done.push([cx, cz, hx, hz]);
    const k = R(), tone = shade(col, 0.8 + R() * 0.36), r2 = R();
    for (const s of mid ? [1, -1] : [sg]) {
      const x = cx * s;
      if (k < 0.56) b.box(w, 0.018, d, tone, { x, y: y + 0.006, z: cz });
      else if (k < 0.7) {
        b.box(w, 0.012, d, shade(dark, 0.55), { x, y: y + 0.002, z: cz });
        const m = Math.max(2, Math.round((lg ? d : w) / 0.045));
        for (let i = 0; i < m; i++) {
          const u = (i + 0.5) / m - 0.5;
          if (lg) b.box(w * 0.86, 0.02, 0.018, shade(col, 0.7), { x, y: y + 0.008, z: cz + u * d * 0.9 });
          else b.box(0.018, 0.02, d * 0.86, shade(col, 0.7), { x: x + u * w * 0.9, y: y + 0.008, z: cz });
        }
      } else if (k < 0.8) b.cyl(Math.min(w, d) * 0.42, Math.min(w, d) * 0.46, 0.022, 8, tone, { x, y, z: cz });
      else if (k < 0.93) {
        b.box(w * 0.72, 0.045, d * 0.72, r2 < 0.5 ? PAL.iron : shade(col, 0.7), { x, y: y + 0.016, z: cz });
        b.box(w * 0.4, 0.03, d * 0.3, PAL.ironDark, { x, y: y + 0.045, z: cz + d * 0.12 });
      } else {
        b.cyl(0.02, 0.026, 0.016, 6, PAL.ironDark, { x, y, z: cz });
        b.box(0.02, 0.014, 0.02, 0xffe2b0, { x, y: y + 0.02, z: cz }, 2.0);
      }
    }
  }
}

// ---------------- huy hiệu ----------------

type Draw = (S: (pts: P2[], ch: string, lift?: number) => void) => void;
const circle = (cx: number, cy: number, r: number, n = 22, ry = r, a0 = 0): P2[] => Array.from({ length: n }, (_, i) => [cx + Math.cos(a0 + (i / n) * Math.PI * 2) * r, cy + Math.sin(a0 + (i / n) * Math.PI * 2) * ry] as P2);
const star = (n: number, r0: number, r1: number, a0 = Math.PI / 2): P2[] => Array.from({ length: n * 2 }, (_, i) => {
  const a = a0 + (i / (n * 2)) * Math.PI * 2, r = i % 2 ? r1 : r0;
  return [Math.cos(a) * r, Math.sin(a) * r] as P2;
});
const bone = (a: number): P2[] => {
  const c = Math.cos(a), s = Math.sin(a), L = 0.62, w = 0.055, k = 0.1;
  const p: P2[] = [[-L, -w], [-L - k * 0.4, -w - k], [-L - k * 1.1, -w - k * 0.2], [-L - k * 0.8, 0], [-L - k * 1.1, w + k * 0.2], [-L - k * 0.4, w + k], [-L, w], [L, w], [L + k * 0.4, w + k], [L + k * 1.1, w + k * 0.2], [L + k * 0.8, 0], [L + k * 1.1, -w - k * 0.2], [L + k * 0.4, -w - k], [L, -w]];
  return p.map(([x, y]) => [x * c - y * s, x * s + y * c - 0.08] as P2);
};

/** Khoá = các hàng của huy hiệu ô màu cũ nối lại. Toạ độ -0,5..0,5, y dương về phía mũi tàu. */
const EMBLEMS: Record<string, Draw> = {
  ".www.|wwwww|wkwkw|wwwww|.w.w.": (S) => {
    S(bone(0.62), "w");
    S(bone(-0.62), "w");
    S([[-0.36, 0.1], [-0.33, 0.33], [-0.2, 0.48], [0, 0.53], [0.2, 0.48], [0.33, 0.33], [0.36, 0.1], [0.31, -0.08], [0.2, -0.16], [0.19, -0.4], [0.1, -0.44], [-0.1, -0.44], [-0.19, -0.4], [-0.2, -0.16], [-0.31, -0.08]], "w", 0.004);
    S(circle(-0.155, 0.1, 0.105, 16, 0.12), "k", 0.008);
    S(circle(0.155, 0.1, 0.105, 16, 0.12), "k", 0.008);
    S([[0, -0.02], [0.05, -0.13], [-0.05, -0.13]], "k", 0.008);
    for (const x of [-0.095, 0, 0.095]) S([[x - 0.012, -0.24], [x + 0.012, -0.24], [x + 0.012, -0.42], [x - 0.012, -0.42]], "k", 0.008);
  },
  "..r..|.rwr.|rwwwr|.rwr.|..r..": (S) => {
    S(circle(0, 0, 0.5, 30), "r");
    S(star(5, 0.43, 0.17), "w", 0.004);
  },
  "yy.r.yy|.yyryy.|...y...": (S) => {
    for (const s of [1, -1]) for (let i = 0; i < 3; i++) S([[s * 0.07, 0.1 - i * 0.12], [s * (0.5 - i * 0.09), 0.34 - i * 0.16], [s * (0.42 - i * 0.09), 0.14 - i * 0.15], [s * 0.07, 0.0 - i * 0.12]], "y");
    S(star(4, 0.3, 0.1), "r", 0.004);
  },
  ".yyy.|yydyy|ydydy|yydyy|.yyy.": (S) => {
    S(circle(0, 0, 0.5, 32), "y");
    S(circle(0, 0, 0.4, 32), "d", 0.004);
    S(circle(0, 0, 0.35, 32), "y", 0.007);
    S(star(4, 0.24, 0.09), "d", 0.01);
  },
  ".www.|wwkww|.www.": (S) => {
    S(circle(0, 0, 0.5, 26, 0.36), "w");
    S(circle(0, 0, 0.2, 20), "k", 0.004);
    S(circle(0.06, 0.07, 0.06, 12), "w", 0.008);
  },
  ".g.|ggg|.g.": (S) => S([[-0.16, 0.5], [0.16, 0.5], [0.16, 0.16], [0.5, 0.16], [0.5, -0.16], [0.16, -0.16], [0.16, -0.5], [-0.16, -0.5], [-0.16, -0.16], [-0.5, -0.16], [-0.5, 0.16], [-0.16, 0.16]], "g"),
  "..yy|.yy.|yyyy|.yy.|yy..": (S) => S([[0.18, 0.55], [-0.34, -0.02], [-0.04, -0.02], [-0.2, -0.55], [0.36, 0.1], [0.04, 0.1]], "y"),
  "..r..|.ryr.|ryyyr|ryyyr|.rrr.": (S) => {
    S([[0, 0.6], [0.14, 0.26], [0.3, 0.32], [0.42, -0.08], [0.34, -0.36], [0.12, -0.5], [-0.12, -0.5], [-0.34, -0.36], [-0.42, -0.08], [-0.26, 0.16], [-0.16, 0.06]], "r");
    S([[0.02, 0.22], [0.18, -0.06], [0.2, -0.28], [0.06, -0.42], [-0.08, -0.42], [-0.2, -0.28], [-0.16, -0.06]], "y", 0.004);
  },
};

/** Vẽ huy hiệu véc-tơ thay cho hình ô màu; false nếu không có bản véc-tơ. */
export function emblem(b: Builder, bmp: string[], pal: Record<string, number>, cx: number, y: number, cz: number, cell: number, glow: Record<string, number>): boolean {
  const D = EMBLEMS[bmp.join("|")];
  if (!D) return false;
  const s = Math.max(bmp.length, bmp[0]!.length) * cell * 1.12;
  D((pts, ch, lift = 0) => cap(b, pts.map(([x, q]) => [cx - x * s, cz + q * s] as P2), y + 0.016 + lift, pal[ch] ?? 0xff00ff, true, glow[ch] ?? 0));
  return true;
}

/** Cánh buồm, cờ ô màu: chia mịn gấp nhiều lần rồi chọn ký tự theo nội suy, nên hình tròn ra tròn chứ không ra bậc. */
export function smoothMap(bmp: string[], up: number): string[] {
  const R = bmp.length, C = bmp[0]!.length, chars = [...new Set(bmp.join(""))], out: string[] = [];
  const at = (r: number, c: number): string => bmp[Math.max(0, Math.min(R - 1, r))]![Math.max(0, Math.min(C - 1, c))]!;
  for (let j = 0; j < R * up; j++) {
    let row = "";
    for (let i = 0; i < C * up; i++) {
      const v = (j + 0.5) / up - 0.5, u = (i + 0.5) / up - 0.5, r = Math.floor(v), c = Math.floor(u);
      let fv = v - r, fu = u - c;
      fv = fv * fv * (3 - 2 * fv);
      fu = fu * fu * (3 - 2 * fu);
      let best = "", bw = -1;
      for (const ch of chars) {
        const w = (at(r, c) === ch ? (1 - fu) * (1 - fv) : 0) + (at(r, c + 1) === ch ? fu * (1 - fv) : 0) + (at(r + 1, c) === ch ? (1 - fu) * fv : 0) + (at(r + 1, c + 1) === ch ? fu * fv : 0);
        if (w > bw) {
          bw = w;
          best = ch;
        }
      }
      row += best;
    }
    out.push(row);
  }
  return out;
}

// ---------------- động cơ, ổ súng ----------------

export function engineHd(b: Builder, e: Eng, flame: number, ring: number, boost: boolean): void {
  const r = e.r, z = e.z, q = Math.PI / 2;
  b.cyl(r * 0.98, r * 1.1, 0.62, 8, PAL.iron, { x: e.x, y: e.y, z: z + 0.12, rx: q });
  // nan tản nhiệt quanh thân
  for (let i = 0; i < 3; i++) b.cyl(r * 1.13, r * 1.13, 0.035, 8, PAL.ironDark, { x: e.x, y: e.y, z: z + 0.26 + i * 0.11, rx: q });
  // miệng loe: vành ngoài, vành màu, lòng rực lõm vào
  b.add(new THREE.TorusGeometry(r * 1.08, r * 0.17, 8, 24), PAL.ironDark, { x: e.x, y: e.y, z: z + 0.02 });
  b.add(new THREE.TorusGeometry(r * 1.16, r * 0.08, 8, 24), ring, { x: e.x, y: e.y, z: z + 0.1 });
  b.cyl(r * 0.96, r * 0.96, 0.03, 8, flame, { x: e.x, y: e.y, z: z + 0.03, rx: q }, 2.6);
  b.cyl(r * 0.5, r * 0.5, 0.03, 8, 0xffffff, { x: e.x, y: e.y, z: z + 0.012, rx: q }, 3.2);
  if (boost) {
    b.add(new THREE.TorusGeometry(r * 1.24, r * 0.06, 8, 24), flame, { x: e.x, y: e.y, z: z + 0.22 }, 2.2);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + 0.78;
      b.box(0.035, 0.035, 0.3, PAL.iron, { x: e.x + Math.cos(a) * r * 1.22, y: e.y + Math.sin(a) * r * 1.22, z: z + 0.2 });
    }
  }
}

export function socketHd(b: Builder, x: number, y: number, z: number, C: Scheme, r: number): void {
  b.cyl(r * 1.16, r * 1.3, 0.045, 8, PAL.ironDark, { x, y, z });
  b.add(new THREE.TorusGeometry(r * 1.02, r * 0.075, 8, 24), C.glow, { x, y: y + 0.052, z, rx: Math.PI / 2 }, 1.9);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    b.cyl(0.013, 0.013, 0.012, 6, PAL.rockLight, { x: x + Math.cos(a) * r * 1.16, y: y + 0.04, z: z + Math.sin(a) * r * 1.16 });
  }
}
