import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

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
  add(geo: THREE.BufferGeometry, color: number, p: Place = {}, emit = 0): this {
    return this.addFn(geo, () => color, p, emit);
  }

  /**
   * Thêm hình học, màu từng mặt do hàm quyết định theo pháp tuyến (sau khi đặt vào thế giới),
   * tâm mặt và số thứ tự mặt. Dùng cho đá (mặt trên sáng, mặt dưới tối), mái ngói...
   */
  addFn(geo: THREE.BufferGeometry, colorOf: (n: THREE.Vector3, c: THREE.Vector3, face: number) => number, p: Place = {}, emit = 0): this {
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

  box(w: number, h: number, d: number, color: number, p: Place = {}, emit = 0): this {
    return this.add(new THREE.BoxGeometry(w, h, d), color, p, emit);
  }

  /** Khối hộp đặt đáy lên mặt y (tiện cho nhà, thùng). */
  block(w: number, h: number, d: number, color: number, p: Place = {}, emit = 0): this {
    return this.add(new THREE.BoxGeometry(w, h, d).translate(0, h / 2, 0), color, p, emit);
  }

  cyl(rTop: number, rBot: number, h: number, seg: number, color: number, p: Place = {}, emit = 0): this {
    return this.add(new THREE.CylinderGeometry(rTop, rBot, h, seg).translate(0, h / 2, 0), color, p, emit);
  }

  cone(r: number, h: number, seg: number, color: number, p: Place = {}, emit = 0): this {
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
    const geo = new THREE.CylinderGeometry(r, r, len, seg).translate(0, len / 2, 0);
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
    geo.applyQuaternion(q).translate(A.x, A.y, A.z);
    return this.add(geo, color, {}, emit);
  }

  /** Tam giác thô theo khung hiện tại (đỉnh theo chiều ngược kim đồng hồ khi nhìn từ phía mặt). */
  tri(a: number[], b: number[], c: number[], color: number, emit = 0): this {
    const m = this.top();
    _c.setHex(color);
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
    return this.geos.length === 0 && this.rawPos.length === 0;
  }

  /** Gộp mọi thứ đã thêm thành một hình học (null nếu trống). */
  build(): THREE.BufferGeometry | null {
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
}
