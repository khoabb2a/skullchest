import * as THREE from "three";
import type { Builder } from "../builder";
import type { PlanetPal } from "../palette";
import { K } from "./kinds";
import { fbm3, noise3 } from "./shapes";

// Địa hình hành tinh nhỏ ở chế độ nét cao: lưới cực mịn, mặt trên gần phẳng (giữ độ cao TOP cho công trình) có hố va chạm
// khoét thật, mép lở, vách đá gồ ghề có thớ ngang ăn xuống dưới lớp sương. Màu theo độ dốc, độ cao và nhiễu.

export interface Crater {
  x: number;
  z: number;
  r: number;
}

const lin = (h: number): THREE.Color => new THREE.Color(h);
const sm = (a: number, b: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const ridge = (x: number, y: number, z: number, o = 3): number => {
  let a = 0.5, r = 0, w = 0;
  for (let i = 0; i < o; i++) {
    const n = 1 - Math.abs(noise3(x, y, z) * 2 - 1);
    r += a * n * n;
    w += a;
    a *= 0.5;
    x = x * 2.1 + 3.3;
    y = y * 2.1 + 7.7;
    z = z * 2.1 + 1.9;
  }
  return r / w;
};

export function planetTerrain(b: Builder, R: (th: number) => number, rMean: number, top: number, P: PlanetPal, craters: Crater[], flat: { x: number; z: number; r: number }[], seed: number, amp = 1): void {
  const nT = Math.min(190, Math.max(72, Math.round(rMean * 23)));
  const nTop = Math.max(8, Math.round(rMean * 2.4)), nLip = 4, nSide = 12, nR = nTop + nLip + nSide;
  const S = (seed % 97) * 3.17 + 5.3;
  const pos: THREE.Vector3[] = [], H: number[] = [];
  for (let j = 0; j <= nR; j++)
    for (let i = 0; i < nT; i++) {
      const th = (i / nT) * Math.PI * 2, e = R(th), c = Math.cos(th), s = Math.sin(th);
      let k: number, y: number, side = 0;
      if (j <= nTop) {
        k = 0.74 * (j / nTop);
        y = top;
      } else if (j <= nTop + nLip) {
        const t = (j - nTop) / nLip;
        k = 0.74 + 0.065 * t;
        y = top - 0.16 * t * t;
        side = t * 0.35;
      } else {
        const t = (j - nTop - nLip) / nSide;
        k = 0.805 + 0.225 * Math.sin(t * 1.45);
        y = top - 0.16 - (top + 0.75) * Math.pow(t, 1.18);
        side = 0.35 + 0.65 * sm(0, 0.15, t);
      }
      let x = c * e * k, z = s * e * k;
      if (side > 0) {
        // vách: gợn lớn, nếp gãy dọc, thớ ngang bậc thang
        const q = fbm3(x * 0.55 + S, y * 0.5, z * 0.55, 3) - 0.5, v = ridge(x * 0.9 + S, y * 0.55 + 3, z * 0.9, 3);
        const str = y * 2.6 + fbm3(x * 0.8, y * 0.4 + S, z * 0.8, 2) * 1.6, step = Math.abs((((str % 1) + 1) % 1) - 0.5) * 2;
        const out = (q * 1.15 + (v - 0.45) * 0.95 + (sm(0.25, 0.75, step) - 0.5) * 0.24) * side;
        x += c * out * 0.62 * amp;
        z += s * out * 0.62 * amp;
        y += (v - 0.5) * 0.16 * side * amp;
        H.push(v * 0.6 + step * 0.4);
      } else {
        // mặt trên: gợn nhẹ, chỗ đặt đồ thì phẳng hẳn
        let f = 1;
        for (const q of flat) f = Math.min(f, sm(q.r * 0.8, q.r * 1.35, Math.hypot(x - q.x, z - q.z)));
        y += (-0.05 + (fbm3(x * 0.9 + S, 2, z * 0.9, 3) - 0.42) * 0.3 * sm(0.5, 0.74, k) + (fbm3(x * 1.7, S, z * 1.7, 3) - 0.5) * 0.1) * f;
        let dent = 0;
        for (const q of craters) {
          const d = Math.hypot(x - q.x, z - q.z) / q.r;
          if (d < 1.7) {
            const dep = q.r * 0.34;
            y += d < 1 ? -dep * (1 - d * d) + dep * 0.3 * d * d : dep * 0.3 * (1 - sm(1, 1.7, d));
            if (d < 1) dent = Math.max(dent, 1 - d * d);
          }
        }
        H.push(-dent);
      }
      pos.push(new THREE.Vector3(x, y, z));
    }
  // pháp tuyến mịn trên lưới
  const nor = pos.map(() => new THREE.Vector3()), id = (j: number, i: number): number => j * nT + ((i + nT) % nT);
  const u = new THREE.Vector3(), v = new THREE.Vector3(), tris: [number, number, number][] = [];
  for (let j = 0; j < nR; j++)
    for (let i = 0; i < nT; i++) {
      const A = id(j, i), B = id(j, i + 1), C = id(j + 1, i + 1), D = id(j + 1, i);
      if (j > 0) tris.push([A, B, C]);
      tris.push([A, C, D]);
    }
  for (const [a, c, d] of tris) {
    u.subVectors(pos[c]!, pos[a]!);
    v.subVectors(pos[d]!, pos[a]!);
    u.cross(v);
    nor[a]!.add(u);
    nor[c]!.add(u);
    nor[d]!.add(u);
  }
  // tâm: mọi đỉnh vòng 0 trùng nhau
  const c0 = new THREE.Vector3();
  for (let i = 0; i < nT; i++) c0.add(nor[i]!);
  for (let i = 0; i < nT; i++) nor[i]!.copy(c0);
  for (const n of nor) n.normalize();
  // màu
  const T = lin(P.top), Td = lin(P.crater), Tl = lin(P.rim), bands = P.bands.map(lin), col: THREE.Color[] = [];
  pos.forEach((p, i) => {
    const n = nor[i]!, up = n.y, w = sm(0.5, 0.82, up), a = fbm3(p.x * 0.45 + S, 1, p.z * 0.45, 4), f = fbm3(p.x * 2.1, S, p.z * 2.1, 3);
    const ground = T.clone().lerp(Td, sm(0.42, 0.72, a) * 0.75).lerp(Tl, sm(0.55, 0.75, f) * 0.45);
    if (H[i]! < 0) ground.lerp(Td, -H[i]! * 0.75);
    const h = Math.max(0, Math.min(bands.length - 1.001, (p.y + 0.4) / (top + 0.4) * (bands.length - 1) + (a - 0.5) * 2.4));
    const rock = bands[Math.floor(h)]!.clone().lerp(bands[Math.floor(h) + 1]!, h % 1).multiplyScalar(0.72 + 0.62 * Math.max(0, H[i]!));
    col.push(rock.lerp(ground, w));
  });
  const P3: number[] = [], N3: number[] = [], C3: number[] = [], M1: number[] = [];
  for (const t of tris) {
    // hướng ra ngoài: đảo chiều nếu cần (lưới đi theo góc tăng dần nên mặt trên quay xuống)
    const up = (nor[t[0]]!.y + nor[t[1]]!.y + nor[t[2]]!.y) / 3;
    const kd = up > 0.66 ? K.soil : K.rock;
    for (const i of t) {
      P3.push(pos[i]!.x, pos[i]!.y, pos[i]!.z);
      N3.push(nor[i]!.x, nor[i]!.y, nor[i]!.z);
      C3.push(col[i]!.r, col[i]!.g, col[i]!.b);
      M1.push(kd);
    }
  }
  b.addRaw(P3, N3, C3, M1);
}
