import * as THREE from "three";
import type { Baked } from "./ao";

// Hình khối nét cao thay cho khối thô của bản pixel: hộp vát mép, trụ tròn mịn có mép vát, cầu mịn, đá gồ ghề, tinh thể
// lục giác. Mọi hình trả về không đánh chỉ số, có sẵn pháp tuyến; userData.smooth = màu tính theo đỉnh thay vì theo mặt.

type V = [number, number, number];

class Acc {
  p: number[] = [];
  n: number[] = [];
  v(a: V, n: V): void {
    this.p.push(a[0], a[1], a[2]);
    this.n.push(n[0], n[1], n[2]);
  }
  tri(a: V, b: V, c: V, na: V, nb: V, nc: V): void {
    this.v(a, na);
    this.v(b, nb);
    this.v(c, nc);
  }
  quad(a: V, b: V, c: V, d: V, na: V, nb: V, nc: V, nd: V): void {
    this.tri(a, b, c, na, nb, nc);
    this.tri(a, c, d, na, nc, nd);
  }
  geo(smooth: boolean): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(this.n, 3));
    g.userData.smooth = smooth;
    g.userData.hd = true;
    return g;
  }
}

/** Hộp vát mép: mặt phẳng, mép và góc bo sáng (pháp tuyến chuyển dần giữa hai mặt). */
export function chamferBox(w: number, h: number, d: number, bevel?: number): THREE.BufferGeometry {
  const m = Math.min(w, h, d), c = Math.min(m * 0.32, bevel ?? Math.min(0.045, Math.max(0.006, m * 0.16)));
  // tấm mỏng, hộp tí hon: hộp trơn (mép vát nhỏ hơn một điểm ảnh)
  if (m < 0.034 || Math.max(w, h, d) < 0.11) return plainBox(w, h, d);
  const a = new Acc(), H: V = [w / 2, h / 2, d / 2];
  // đỉnh thuộc mặt trục k phía s, hai trục còn lại lùi vào c
  const pt = (k: number, s: number, u: number, v: number): V => {
    const o: V = [0, 0, 0], i = (k + 1) % 3, j = (k + 2) % 3;
    o[k] = s * H[k]!;
    o[i] = u * (H[i]! - c);
    o[j] = v * (H[j]! - c);
    return o;
  };
  const nr = (k: number, s: number): V => {
    const o: V = [0, 0, 0];
    o[k] = s;
    return o;
  };
  for (let k = 0; k < 3; k++)
    for (const s of [1, -1]) {
      const n = nr(k, s), q = [pt(k, s, -1, -1), pt(k, s, 1, -1), pt(k, s, 1, 1), pt(k, s, -1, 1)] as [V, V, V, V];
      if (s > 0) a.quad(q[0], q[1], q[2], q[3], n, n, n, n);
      else a.quad(q[0], q[3], q[2], q[1], n, n, n, n);
    }
  // 12 cạnh: nối mặt (k,s) với mặt (i,t) dọc trục j
  for (let k = 0; k < 3; k++) {
    const i = (k + 1) % 3;
    for (const s of [1, -1])
      for (const t of [1, -1]) {
        const A0 = pt(k, s, t, -1), A1 = pt(k, s, t, 1);
        // cùng cạnh nhìn từ mặt i: với mặt i, trục (i+1)=j là u, (i+2)=k là v
        const B0 = pt(i, t, -1, s), B1 = pt(i, t, 1, s);
        const na = nr(k, s), nb = nr(i, t);
        if (s * t > 0) a.quad(A0, B0, B1, A1, na, nb, nb, na);
        else a.quad(A0, A1, B1, B0, na, na, nb, nb);
      }
  }
  for (const x of [1, -1])
    for (const y of [1, -1])
      for (const z of [1, -1]) {
        const X = pt(0, x, y, z), Y = pt(1, y, z, x), Z = pt(2, z, x, y);
        if (x * y * z > 0) a.tri(X, Y, Z, nr(0, x), nr(1, y), nr(2, z));
        else a.tri(X, Z, Y, nr(0, x), nr(2, z), nr(1, y));
      }
  return a.geo(false);
}

/** Hộp trơn sáu mặt. */
function plainBox(w: number, h: number, d: number): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(w, h, d), o = g.toNonIndexed();
  g.dispose();
  o.deleteAttribute("uv");
  o.userData.hd = true;
  return o;
}

const segFor = (r: number): number => (r < 0.03 ? 5 : r < 0.07 ? 7 : r < 0.15 ? 10 : r < 0.32 ? 16 : r < 0.9 ? 24 : 36);

/** Trụ/nón cụt tròn mịn, mép trên và dưới vát; đáy ở y0, cao h. */
export function roundCyl(rt: number, rb: number, h: number, y0 = 0): THREE.BufferGeometry {
  const a = new Acc(), R = Math.max(rt, rb), n = segFor(R);
  // mép vát chỉ đáng làm khi đủ to để nhìn thấy
  const c = R < 0.05 || h < 0.035 ? 0 : Math.min(0.03, h * 0.28, R * 0.22), ct = rt > 0.012 ? c : 0, cb = rb > 0.012 && h > 0.12 ? c : 0;
  const L = Math.hypot(h, rb - rt) || 1, ny = (rb - rt) / L, nh = h / L;
  const P = (r: number, y: number, i: number): V => {
    const t = (i / n) * Math.PI * 2;
    return [Math.cos(t) * r, y0 + y, Math.sin(t) * r];
  };
  const S = (i: number): V => {
    const t = (i / n) * Math.PI * 2;
    return [Math.cos(t) * nh, ny, Math.sin(t) * nh];
  };
  const up: V = [0, 1, 0], dn: V = [0, -1, 0];
  const rAt = (y: number): number => rb + (rt - rb) * (y / h);
  for (let i = 0; i < n; i++) {
    const j = i + 1, si = S(i), sj = S(j);
    const y1 = cb, y2 = h - ct, r1 = rAt(y1), r2 = rAt(y2);
    a.quad(P(r1, y1, i), P(r2, y2, i), P(r2, y2, j), P(r1, y1, j), si, si, sj, sj);
    if (ct) {
      const q = Math.max(0, rt - ct);
      a.quad(P(r2, y2, i), P(q, h, i), P(q, h, j), P(r2, y2, j), si, up, up, sj);
      a.tri([0, y0 + h, 0], P(q, h, j), P(q, h, i), up, up, up);
    } else if (rt > 0) a.tri([0, y0 + h, 0], P(rt, h, j), P(rt, h, i), up, up, up);
    if (cb) {
      const q = Math.max(0, rb - cb);
      a.quad(P(q, 0, i), P(r1, y1, i), P(r1, y1, j), P(q, 0, j), dn, si, sj, dn);
      a.tri([0, y0, 0], P(q, 0, i), P(q, 0, j), dn, dn, dn);
    } else if (rb > 0) a.tri([0, y0, 0], P(rb, 0, i), P(rb, 0, j), dn, dn, dn);
  }
  return a.geo(true);
}

function smooth(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const o = g.index ? g.toNonIndexed() : g;
  if (o !== g) g.dispose();
  for (const k of Object.keys(o.attributes)) if (k !== "position" && k !== "normal") o.deleteAttribute(k);
  o.userData.smooth = true;
  o.userData.hd = true;
  return o;
}

export function ball(r: number): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(r, r < 0.06 ? 1 : r < 0.15 ? 2 : r < 0.35 ? 3 : r < 0.8 ? 5 : 8);
  // pháp tuyến cầu thật (bản gốc của three là pháp tuyến theo mặt khi detail = 0)
  const p = g.attributes.position as THREE.BufferAttribute, n = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), l = Math.hypot(x, y, z) || 1;
    n.set([x / l, y / l, z / l], i * 3);
  }
  g.setAttribute("normal", new THREE.BufferAttribute(n, 3));
  return smooth(g);
}

// ---------------- nhiễu cho đá, địa hình ----------------

const fract = (x: number): number => x - Math.floor(x);
function h3(x: number, y: number, z: number): number {
  let a = fract(x * 0.1031), b = fract(y * 0.103), c = fract(z * 0.0973);
  const d = a * (b + 33.33) + b * (c + 33.33) + c * (a + 33.33);
  a += d;
  b += d;
  c += d;
  return fract((a + b) * c);
}
export function noise3(x: number, y: number, z: number): number {
  const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z);
  let u = x - X, v = y - Y, w = z - Z;
  u = u * u * (3 - 2 * u);
  v = v * v * (3 - 2 * v);
  w = w * w * (3 - 2 * w);
  const L = (a: number, b: number, t: number): number => a + (b - a) * t;
  return L(
    L(L(h3(X, Y, Z), h3(X + 1, Y, Z), u), L(h3(X, Y + 1, Z), h3(X + 1, Y + 1, Z), u), v),
    L(L(h3(X, Y, Z + 1), h3(X + 1, Y, Z + 1), u), L(h3(X, Y + 1, Z + 1), h3(X + 1, Y + 1, Z + 1), u), v),
    w,
  );
}
export function fbm3(x: number, y: number, z: number, oct = 4): number {
  let a = 0.5, r = 0, w = 0;
  for (let i = 0; i < oct; i++) {
    r += a * noise3(x, y, z);
    w += a;
    a *= 0.5;
    x = x * 2.03 + 17.1;
    y = y * 2.03 + 9.2;
    z = z * 2.03 + 5.7;
  }
  return r / w;
}

/** Tính pháp tuyến mịn cho lưới không chỉ số: gộp các đỉnh trùng vị trí. */
export function weldNormals(g: THREE.BufferGeometry, eps = 1e3): void {
  g.computeVertexNormals();
  const p = g.attributes.position as THREE.BufferAttribute, n = g.attributes.normal as THREE.BufferAttribute;
  const m = new Map<string, [number, number, number]>(), keys: string[] = [];
  for (let i = 0; i < p.count; i++) {
    const k = `${Math.round(p.getX(i) * eps)},${Math.round(p.getY(i) * eps)},${Math.round(p.getZ(i) * eps)}`;
    keys.push(k);
    const e = m.get(k);
    if (e) {
      e[0] += n.getX(i);
      e[1] += n.getY(i);
      e[2] += n.getZ(i);
    } else m.set(k, [n.getX(i), n.getY(i), n.getZ(i)]);
  }
  for (let i = 0; i < p.count; i++) {
    const e = m.get(keys[i]!)!, l = Math.hypot(e[0], e[1], e[2]) || 1;
    n.setXYZ(i, e[0] / l, e[1] / l, e[2] / l);
  }
}

/** Tảng đá: khối cầu méo theo nhiễu, vài mặt cắt phẳng, vài hố. */
export function boulder(r: number, seed: number, detail = 8): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(1, detail), p = g.attributes.position as THREE.BufferAttribute;
  const s = (seed % 997) * 1.37 + 3.1;
  const cuts: [number, number, number, number][] = [], holes: [number, number, number, number][] = [];
  for (let i = 0; i < 9; i++) {
    const a = h3(i, s, 1) * 6.283, u = h3(i, s, 2) * 2 - 1, q = Math.sqrt(1 - u * u);
    cuts.push([Math.cos(a) * q, u, Math.sin(a) * q, 0.78 + h3(i, s, 3) * 0.2]);
  }
  for (let i = 0; i < 6; i++) {
    const a = h3(i, s, 5) * 6.283, u = h3(i, s, 6) * 1.5 - 0.5, q = Math.sqrt(Math.max(0, 1 - u * u));
    holes.push([Math.cos(a) * q, u, Math.sin(a) * q, 0.16 + h3(i, s, 7) * 0.24]);
  }
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    let k = 0.82 + (fbm3(x * 1.3 + s, y * 1.3, z * 1.3, 3) - 0.5) * 0.75;
    k += (fbm3(x * 4.2 + s, y * 4.2 + s, z * 4.2, 3) - 0.5) * 0.18;
    for (const c of cuts) {
      const d = (x * c[0] + y * c[1] + z * c[2]) * k;
      if (d > c[3] * 0.86) k *= 1 - (1 - (c[3] * 0.86) / d) * 0.8;
    }
    for (const c of holes) {
      const d = Math.hypot(x - c[0], y - c[1], z - c[2]) / c[3];
      if (d < 1.35) k += d < 1 ? -0.11 * (c[3] / 0.3) * (1 - d * d) : 0.03 * (1.35 - d) * 2.8 * (c[3] / 0.3);
    }
    x *= k;
    y *= k;
    z *= k;
    p.setXYZ(i, x * r, y * r, z * r);
  }
  weldNormals(g, 4e3);
  return smooth(g);
}

/** Tinh thể lục giác: thân hơi thon, đầu vát lệch, chân nhỏ; cao từ -1 tới 1, bán kính ~1 (như khối tám mặt cũ). */
export function crystal(seed: number): THREE.BufferGeometry {
  const a = new Acc(), n = 6, s = seed * 3.7 + 1;
  const ring = (y: number, r: number, k: number): V[] => Array.from({ length: n }, (_, i) => {
    const t = ((i + 0.5 * h3(k, i, s)) / n) * Math.PI * 2;
    const q = r * (0.85 + 0.3 * h3(i, k, s + 2));
    return [Math.cos(t) * q, y + (h3(i, k, s + 5) - 0.5) * 0.12 * (k === 2 ? 2.2 : 0.4), Math.sin(t) * q] as V;
  });
  const R = [ring(-1, 0.55, 0), ring(-0.3, 0.92, 1), ring(0.48, 0.98, 2)];
  const top: V = [(h3(1, s, 1) - 0.5) * 0.7, 1, (h3(2, s, 1) - 0.5) * 0.7];
  const fn = (p: V, q: V, r: V): V => {
    const ux = q[0] - p[0], uy = q[1] - p[1], uz = q[2] - p[2], vx = r[0] - p[0], vy = r[1] - p[1], vz = r[2] - p[2];
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = Math.hypot(x, y, z) || 1;
    return [x / l, y / l, z / l];
  };
  for (let k = 0; k < 2; k++)
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, A = R[k]![i]!, B = R[k + 1]![i]!, C = R[k + 1]![j]!, D = R[k]![j]!, m = fn(A, B, C);
      a.quad(A, B, C, D, m, m, m, m);
    }
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, A = R[2]![i]!, C = R[2]![j]!, m = fn(A, top, C);
    a.tri(A, top, C, m, m, m);
  }
  return a.geo(false);
}

/** Nâng một hình thô của three lên bản nét cao (chỉ các hình chưa bị dời tâm); hình lạ giữ nguyên. */
export function refine(g: THREE.BufferGeometry, seed: number): THREE.BufferGeometry {
  if (g.userData.hd) return g;
  g.computeBoundingBox();
  const c = g.boundingBox!.getCenter(new THREE.Vector3());
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const P = (g as any).parameters as Record<string, number> | undefined;
  if (!P) return g;
  const at0 = c.length() < 1e-3;
  let out: THREE.BufferGeometry | null = null;
  switch (g.type) {
    case "BoxGeometry":
      out = chamferBox(P.width!, P.height!, P.depth!);
      out.translate(c.x, c.y, c.z);
      break;
    case "OctahedronGeometry":
      if (at0) out = crystal(seed);
      if (out && P.radius !== 1) out.scale(P.radius!, P.radius!, P.radius!);
      break;
    case "TorusGeometry":
      if (at0) out = smooth(new THREE.TorusGeometry(P.radius, P.tube, P.tube! < 0.05 ? 5 : P.tube! < 0.12 ? 7 : 10, Math.min(64, Math.max(16, Math.round(P.radius! * 44))), P.arc));
      break;
    case "SphereGeometry":
      out = smooth(new THREE.SphereGeometry(P.radius, 28, 14, P.phiStart, P.phiLength, P.thetaStart, P.thetaLength));
      break;
    case "CylinderGeometry":
      if (at0) out = roundCyl(P.radiusTop!, P.radiusBottom!, P.height!, -P.height! / 2);
      break;
    case "ConeGeometry":
      if (at0) out = P.radialSegments! <= 3 ? null : roundCyl(0, P.radius!, P.height!, -P.height! / 2);
      break;
    case "IcosahedronGeometry":
      if (at0) out = ball(P.radius!);
      break;
    case "DodecahedronGeometry":
      if (at0) out = boulder(P.radius!, seed);
      break;
    case "RingGeometry":
      out = new THREE.RingGeometry(P.innerRadius, P.outerRadius, 96, 2).toNonIndexed();
      break;
  }
  if (!out) return g;
  g.dispose();
  out.userData.hd = true;
  return out;
}

const ST = 11; // x y z · nx ny nz · r g b · phát sáng · chất liệu
/**
 * Bộ gom tam giác của một mô hình: tam giác có cạnh dài quá L được chẻ đôi dần (để độ tối khe theo đỉnh đủ mịn trên mặt lớn),
 * cuối cùng gộp đỉnh trùng, nén thuộc tính (24 byte mỗi đỉnh thay vì 48).
 */
export class HdBuf {
  private a = new Float32Array(ST * 3 * 512);
  n = 0;
  private readonly L2: number;
  private readonly pool: Float32Array[] = [];

  constructor(L: number) {
    this.L2 = L * L;
  }

  private room(v: number): void {
    if ((this.n + v) * ST <= this.a.length) return;
    const b = new Float32Array(this.a.length * 2);
    b.set(this.a);
    this.a = b;
  }

  /** T: 27 số = 3 đỉnh × (vị trí, pháp tuyến, màu). */
  tri(T: Float32Array, e: number, m: number, depth = 0): void {
    const d = (i: number, j: number): number => (T[i]! - T[j]!) ** 2 + (T[i + 1]! - T[j + 1]!) ** 2 + (T[i + 2]! - T[j + 2]!) ** 2;
    const ab = d(0, 9), bc = d(9, 18), ca = d(18, 0), mx = Math.max(ab, bc, ca);
    if (mx > this.L2 && depth < 14) {
      // cạnh dài nhất i→j, đỉnh còn lại k
      const [i, j] = mx === ab ? [0, 9] : mx === bc ? [9, 18] : [18, 0];
      const U = this.pool.pop() ?? new Float32Array(27), W = this.pool.pop() ?? new Float32Array(27);
      U.set(T);
      W.set(T);
      for (let c = 0; c < 9; c++) {
        const v = (T[i! + c]! + T[j! + c]!) / 2;
        U[j! + c] = v;
        W[i! + c] = v;
      }
      this.tri(U, e, m, depth + 1);
      this.tri(W, e, m, depth + 1);
      this.pool.push(U, W);
      return;
    }
    this.room(3);
    for (let v = 0; v < 3; v++) {
      const o = this.n++ * ST;
      for (let c = 0; c < 9; c++) this.a[o + c] = T[v * 9 + c]!;
      this.a[o + 9] = e;
      this.a[o + 10] = m;
    }
  }

  build(bake: ((g: THREE.BufferGeometry) => Baked) | null): THREE.BufferGeometry {
    const A = this.a, N = this.n, pos = new Float32Array(N * 3), nor = new Int8Array(N * 4), col = new Uint8Array(N * 4), x = new Uint8Array(N * 4), idx = N > 65535 ? new Uint32Array(N) : new Uint16Array(N);
    let cap = 1;
    while (cap < N * 2) cap <<= 1;
    const tab = new Int32Array(cap).fill(-1);
    const pI = new Int32Array(pos.buffer), nI = new Int32Array(nor.buffer), cI = new Int32Array(col.buffer), xI = new Int32Array(x.buffer);
    let u = 0;
    for (let i = 0; i < N; i++) {
      const o = i * ST;
      pos[u * 3] = Math.round(A[o]! * 8192) / 8192;
      pos[u * 3 + 1] = Math.round(A[o + 1]! * 8192) / 8192;
      pos[u * 3 + 2] = Math.round(A[o + 2]! * 8192) / 8192;
      const l = Math.hypot(A[o + 3]!, A[o + 4]!, A[o + 5]!) || 1;
      for (let c = 0; c < 3; c++) {
        nor[u * 4 + c] = Math.round((A[o + 3 + c]! / l) * 127);
        col[u * 4 + c] = Math.round(Math.sqrt(Math.min(1, Math.max(0, A[o + 6 + c]!))) * 255);
      }
      nor[u * 4 + 3] = 0;
      col[u * 4 + 3] = 255;
      x[u * 4] = Math.min(255, Math.floor((A[o + 9]! / 4) * 255));
      x[u * 4 + 1] = A[o + 10]!;
      x[u * 4 + 2] = 255;
      x[u * 4 + 3] = 0;
      const a = pI[u * 3]!, b = pI[u * 3 + 1]!, c = pI[u * 3 + 2]!, n = nI[u]!, k = cI[u]!, e = xI[u]!;
      let h = Math.imul(a, 73856093) ^ Math.imul(b, 19349663) ^ Math.imul(c, 83492791) ^ Math.imul(n, 2654435) ^ Math.imul(k, 961748927) ^ e;
      h = (h ^ (h >>> 15)) & (cap - 1);
      let at = -1;
      for (;;) {
        const t = tab[h]!;
        if (t < 0) break;
        if (pI[t * 3] === a && pI[t * 3 + 1] === b && pI[t * 3 + 2] === c && nI[t] === n && cI[t] === k && xI[t] === e) {
          at = t;
          break;
        }
        h = (h + 1) & (cap - 1);
      }
      if (at < 0) {
        tab[h] = at = u;
        u++;
      }
      idx[i] = at;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos.slice(0, u * 3), 3));
    g.setAttribute("normal", new THREE.BufferAttribute(nor.slice(0, u * 4), 4, true));
    g.setAttribute("color", new THREE.BufferAttribute(col.slice(0, u * 4), 4, true));
    const X = x.slice(0, u * 4);
    g.setAttribute("aX", new THREE.BufferAttribute(X, 4, true));
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    if (bake) {
      const { ao, thin } = bake(g), byte = (v: number): number => Math.round(Math.min(1, Math.max(0, v)) * 255);
      for (let i = 0; i < u; i++) {
        X[i * 4 + 2] = byte(ao[i]!);
        X[i * 4 + 3] = byte(thin[i]!);
      }
    }
    g.computeBoundingSphere();
    return g;
  }
}
