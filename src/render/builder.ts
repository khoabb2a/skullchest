import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { HD } from "./gfx";
import { getBaker } from "./hd/ao";
import { K, kindOf, type Kind } from "./hd/kinds";
import { chamferBox, HdBuf, refine, roundCyl } from "./hd/shapes";

// Bộ dựng hình: gom mọi khối nhỏ thành MỘT hình học có màu theo đỉnh (color) và độ phát sáng (aEmit).
// Một mô hình (tàu, đảo, cây...) dựng xong chỉ tốn một draw call. Pháp tuyến tính theo mặt (flat)
// để ánh sáng toon ra các mảng màu phẳng như tranh pixel.

export interface Place {
  x?: number;
  y?: number;
  z?: number;
  rx?: number;
  ry?: number;
  rz?: number;
  /** Tỉ lệ đều. */
  s?: number;
  sx?: number;
  sy?: number;
  sz?: number;
}

const _e = new THREE.Euler(0, 0, 0, "YXZ");
const _q = new THREE.Quaternion();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _c = new THREE.Color();
const _T = new Float32Array(27);

export function placeMatrix(p: Place, out = new THREE.Matrix4()): THREE.Matrix4 {
  _e.set(p.rx ?? 0, p.ry ?? 0, p.rz ?? 0, "YXZ");
  _q.setFromEuler(_e);
  _p.set(p.x ?? 0, p.y ?? 0, p.z ?? 0);
  const s = p.s ?? 1;
  _s.set((p.sx ?? 1) * s, (p.sy ?? 1) * s, (p.sz ?? 1) * s);
  return out.compose(_p, _q, _s);
}

/** Màu hex (sRGB) → màu tuyến tính đúng như shader đọc thuộc tính color. */
export function lin(hex: number): THREE.Color {
  return new THREE.Color(hex);
}

/** Bộ sinh số giả ngẫu nhiên có seed cho phần vẽ (mỗi đảo một seed để hình dáng ổn định). */
export function rng(seed: number): () => number {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class Builder {
  private geos: THREE.BufferGeometry[] = [];
  private stack: THREE.Matrix4[] = [new THREE.Matrix4()];
  // tam giác thô (địa hình, buồm): gom riêng rồi đổi thành một hình học
  private rawPos: number[] = [];
  private rawCol: number[] = [];
  private rawEmit: number[] = [];
  // nét cao: gom thẳng tam giác (đủ pháp tuyến, chất liệu)
  private readonly hb: HdBuf;
  private seedN = 1;
  /** Nét cao: ép chất liệu cho các khối thêm sau đó (null = suy từ màu). */
  force: Kind | null = null;

  /**
   * base: chất liệu của màu không có trong bảng (tàu là sơn, đảo là đá); edge: cạnh tam giác dài nhất sau khi chia nhỏ
   * (nét cao, để khe tối theo đỉnh đủ mịn); ao: có tính khe tối không.
   */
  constructor(public base: Kind = K.paint, edge = 0.6, private readonly ao = true) {
    this.hb = new HdBuf(edge);
  }

  /** Vào một khung toạ độ con (các lệnh sau đặt theo khung này). */
  push(p: Place): this {
    const m = placeMatrix(p);
    this.stack.push(this.top().clone().multiply(m));
    return this;
  }

  pop(): this {
    if (this.stack.length > 1) this.stack.pop();
    return this;
  }

  private top(): THREE.Matrix4 {
    return this.stack[this.stack.length - 1]!;
  }

  /** Thêm một hình học tô một màu. */
  add(geo: THREE.BufferGeometry, color: number, p: Place = {}, emit = 0, kind?: Kind): this {
    return this.addFn(geo, () => color, p, emit, kind);
  }

  /**
   * Thêm hình học, màu từng mặt do hàm quyết định theo pháp tuyến (sau khi đặt vào thế giới),
   * tâm mặt và số thứ tự mặt. Dùng cho đá (mặt trên sáng, mặt dưới tối), mái ngói...
   */
  addFn(geo: THREE.BufferGeometry, colorOf: (n: THREE.Vector3, c: THREE.Vector3, face: number) => number, p: Place = {}, emit = 0, kind?: Kind): this {
    if (HD) return this.addHd(refine(geo, this.seedN++), colorOf, p, emit, kind);
    let g = geo.index ? geo.toNonIndexed() : geo.clone();
    for (const k of Object.keys(g.attributes)) if (k !== "position") g.deleteAttribute(k);
    g.applyMatrix4(this.top().clone().multiply(placeMatrix(p)));
    g.computeVertexNormals();
    const pos = g.attributes.position as THREE.BufferAttribute;
    const nor = g.attributes.normal as THREE.BufferAttribute;
    const n = pos.count;
    const col = new Float32Array(n * 3);
    const em = new Float32Array(n).fill(emit);
    const N = new THREE.Vector3(), C = new THREE.Vector3();
    for (let f = 0; f < n / 3; f++) {
      const i = f * 3;
      N.set(nor.getX(i), nor.getY(i), nor.getZ(i));
      C.set(
        (pos.getX(i) + pos.getX(i + 1) + pos.getX(i + 2)) / 3,
        (pos.getY(i) + pos.getY(i + 1) + pos.getY(i + 2)) / 3,
        (pos.getZ(i) + pos.getZ(i + 1) + pos.getZ(i + 2)) / 3,
      );
      _c.setHex(colorOf(N, C, f));
      for (let k = 0; k < 3; k++) col.set([_c.r, _c.g, _c.b], (i + k) * 3);
    }
    g.setAttribute("color", new THREE.BufferAttribute(col, 3));
    g.setAttribute("aEmit", new THREE.BufferAttribute(em, 1));
    this.geos.push(g);
    if (g !== geo && geo !== g) geo.dispose();
    return this;
  }

  /** Nét cao: đưa hình đã có pháp tuyến vào mảng; hình cong tính màu theo đỉnh, hình phẳng theo mặt. kind: ép chất liệu. */
  addHd(geo: THREE.BufferGeometry, colorOf: (n: THREE.Vector3, c: THREE.Vector3, face: number) => number, p: Place = {}, emit = 0, kind?: Kind): this {
    let g = geo.index ? geo.toNonIndexed() : geo;
    if (!g.attributes.normal) g.computeVertexNormals();
    const M = this.top().clone().multiply(placeMatrix(p)), N3 = new THREE.Matrix3().getNormalMatrix(M);
    const P = g.attributes.position as THREE.BufferAttribute, Q = g.attributes.normal as THREE.BufferAttribute, smooth = !!geo.userData.smooth;
    const flip = M.determinant() < 0;
    const v = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()], n = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    const N = new THREE.Vector3(), C = new THREE.Vector3(), e1 = new THREE.Vector3();
    for (let i = 0, f = 0; i + 2 < P.count; i += 3, f++) {
      for (let k = 0; k < 3; k++) {
        v[k]!.fromBufferAttribute(P, i + k).applyMatrix4(M);
        n[k]!.fromBufferAttribute(Q, i + k).applyMatrix3(N3).normalize();
      }
      N.subVectors(v[1]!, v[0]!).cross(e1.subVectors(v[2]!, v[0]!));
      if (N.lengthSq() < 1e-14) continue;
      N.normalize();
      C.copy(v[0]!).add(v[1]!).add(v[2]!).divideScalar(3);
      let hex = smooth ? 0 : colorOf(N, C, f), kd: Kind = K.paint;
      for (let j = 0; j < 3; j++) {
        const k = flip && j ? 3 - j : j;
        if (smooth) hex = colorOf(n[k]!, v[k]!, f);
        // một tam giác chỉ có một chất liệu (thuộc tính phẳng)
        if (!j) kd = kind ?? (emit > 1.02 ? null : this.force) ?? kindOf(hex, this.base, emit);
        _c.setHex(hex);
        const o = j * 9;
        _T[o] = v[k]!.x;
        _T[o + 1] = v[k]!.y;
        _T[o + 2] = v[k]!.z;
        _T[o + 3] = n[k]!.x;
        _T[o + 4] = n[k]!.y;
        _T[o + 5] = n[k]!.z;
        _T[o + 6] = _c.r;
        _T[o + 7] = _c.g;
        _T[o + 8] = _c.b;
      }
      this.hb.tri(_T, emit, kd);
    }
    if (g !== geo) g.dispose();
    geo.dispose();
    return this;
  }

  /** Nét cao: đưa thẳng lưới đã tính sẵn (địa hình): vị trí, pháp tuyến, màu tuyến tính, chất liệu theo đỉnh. */
  addRaw(pos: ArrayLike<number>, nor: ArrayLike<number>, col: ArrayLike<number>, mat: ArrayLike<number>, emit = 0): this {
    const M = this.top(), N3 = new THREE.Matrix3().getNormalMatrix(M), v = new THREE.Vector3();
    for (let i = 0; i + 8 < pos.length; i += 9) {
      for (let k = 0; k < 3; k++) {
        const q = i + k * 3, o = k * 9;
        v.set(pos[q]!, pos[q + 1]!, pos[q + 2]!).applyMatrix4(M);
        v.toArray(_T, o);
        v.set(nor[q]!, nor[q + 1]!, nor[q + 2]!).applyMatrix3(N3).normalize();
        v.toArray(_T, o + 3);
        for (let c = 0; c < 3; c++) _T[o + 6 + c] = col[q + c]!;
      }
      this.hb.tri(_T, emit, mat[i / 3]!);
    }
    return this;
  }

  box(w: number, h: number, d: number, color: number, p: Place = {}, emit = 0): this {
    if (HD) return this.addHd(chamferBox(w, h, d), () => color, p, emit);
    return this.add(new THREE.BoxGeometry(w, h, d), color, p, emit);
  }

  /** Khối hộp đặt đáy lên mặt y (tiện cho nhà, thùng). */
  block(w: number, h: number, d: number, color: number, p: Place = {}, emit = 0): this {
    if (HD) return this.addHd(chamferBox(w, h, d).translate(0, h / 2, 0), () => color, p, emit);
    return this.add(new THREE.BoxGeometry(w, h, d).translate(0, h / 2, 0), color, p, emit);
  }

  cyl(rTop: number, rBot: number, h: number, seg: number, color: number, p: Place = {}, emit = 0): this {
    if (HD) return this.addHd(roundCyl(rTop, rBot, h), () => color, p, emit);
    return this.add(new THREE.CylinderGeometry(rTop, rBot, h, seg).translate(0, h / 2, 0), color, p, emit);
  }

  cone(r: number, h: number, seg: number, color: number, p: Place = {}, emit = 0): this {
    if (HD && seg > 3) return this.addHd(roundCyl(0, r, h), () => color, p, emit);
    return this.add(new THREE.ConeGeometry(r, h, seg).translate(0, h / 2, 0), color, p, emit);
  }

  ico(r: number, color: number, p: Place = {}, detail = 0, emit = 0): this {
    return this.add(new THREE.IcosahedronGeometry(r, detail), color, p, emit);
  }

  /** Đoạn thẳng có độ dày (cột, xà, cành) nối hai điểm trong khung hiện tại. */
  beam(a: [number, number, number], b: [number, number, number], r: number, color: number, seg = 5, emit = 0): this {
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b);
    const d = B.clone().sub(A);
    const len = d.length();
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
    if (HD) {
      const h = roundCyl(r, r, len);
      h.applyQuaternion(q).translate(A.x, A.y, A.z);
      return this.addHd(h, () => color, {}, emit);
    }
    const geo = new THREE.CylinderGeometry(r, r, len, seg).translate(0, len / 2, 0);
    geo.applyQuaternion(q).translate(A.x, A.y, A.z);
    return this.add(geo, color, {}, emit);
  }

  /** Tam giác thô theo khung hiện tại (đỉnh theo chiều ngược kim đồng hồ khi nhìn từ phía mặt). */
  tri(a: number[], b: number[], c: number[], color: number, emit = 0): this {
    const m = this.top();
    _c.setHex(color);
    if (HD) {
      const V = [a, b, c].map((v) => new THREE.Vector3(v[0]!, v[1]!, v[2]!).applyMatrix4(m));
      const N = V[1]!.clone().sub(V[0]!).cross(_p.copy(V[2]!).sub(V[0]!));
      if (N.lengthSq() < 1e-14) return this;
      N.normalize();
      V.forEach((v, k) => {
        v.toArray(_T, k * 9);
        N.toArray(_T, k * 9 + 3);
        _T[k * 9 + 6] = _c.r;
        _T[k * 9 + 7] = _c.g;
        _T[k * 9 + 8] = _c.b;
      });
      this.hb.tri(_T, emit, (emit > 1.02 ? null : this.force) ?? kindOf(color, this.base, emit));
      return this;
    }
    for (const v of [a, b, c]) {
      _p.set(v[0]!, v[1]!, v[2]!).applyMatrix4(m);
      this.rawPos.push(_p.x, _p.y, _p.z);
      this.rawCol.push(_c.r, _c.g, _c.b);
      this.rawEmit.push(emit);
    }
    return this;
  }

  quad(a: number[], b: number[], c: number[], d: number[], color: number, emit = 0): this {
    return this.tri(a, b, c, color, emit).tri(a, c, d, color, emit);
  }

  /** Mặt hai phía (buồm, cờ, lá): thêm cả mặt sau. */
  quad2(a: number[], b: number[], c: number[], d: number[], color: number, back = color, emit = 0): this {
    return this.quad(a, b, c, d, color, emit).quad(a, d, c, b, back, emit);
  }

  get empty(): boolean {
    return this.geos.length === 0 && this.rawPos.length === 0 && this.hb.n === 0;
  }

  /** Gộp mọi thứ đã thêm thành một hình học (null nếu trống). */
  build(): THREE.BufferGeometry | null {
    if (HD) return this.buildHd();
    const all = [...this.geos];
    if (this.rawPos.length) {
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(this.rawPos, 3));
      g.computeVertexNormals();
      g.setAttribute("color", new THREE.Float32BufferAttribute(this.rawCol, 3));
      g.setAttribute("aEmit", new THREE.Float32BufferAttribute(this.rawEmit, 1));
      all.push(g);
    }
    if (!all.length) return null;
    const merged = all.length === 1 ? all[0]! : mergeGeometries(all, false);
    for (const g of all) if (g !== merged) g.dispose();
    if (!merged) return null;
    merged.computeBoundingSphere();
    return merged;
  }

  private buildHd(): THREE.BufferGeometry | null {
    if (!this.hb.n) return null;
    const b = this.ao ? getBaker() : null, g = this.hb.build(b ? (q) => b.bake(q) : null);
    this.hb.n = 0;
    return g;
  }
}
