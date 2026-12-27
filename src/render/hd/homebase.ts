import * as THREE from "three";
import { SHIPS } from "../../data/ships";
import { Builder, rng, type Place } from "../builder";
import type { HomeLevels, IslandModel } from "../islands";
import { litMaterial } from "../materials";
import { PAL, PLANET_PALS } from "../palette";
import { makeShip } from "../ships";
import { boxAt, chestHd, domeGeo, lootHd, skullHd } from "./decor";
import { K, type Kind } from "./kinds";
import { boulder, fbm3, noise3 } from "./shapes";

// Trạm nhà nét cao: chỉ dùng làm cảnh nền của màn đầu và trạm nhà (trong trận vẫn là tiểu hành tinh nhỏ ở islands.ts). Một thiên thạch lớn trôi
// lơ lửng, mặt trên phẳng, sáu công trình to đứng trên bãi tròn nối bằng lối đi có đèn, đầu lâu khổng lồ phía sau.
// Toạ độ cục bộ: gốc ở tâm trạm trên mặt phẳng không gian, mặt đất của trạm ở độ cao TOP.

const TAU = Math.PI * 2, Q = Math.PI / 2;
/** Độ cao mặt đất của trạm. */
export const BASE_TOP = 5;
const TOP = BASE_TOP;
/** Nửa bề ngang, nửa bề sâu mặt trên. */
const RX = 13.6, RZ = 8.3;
/** Bán kính bãi đáp của mỗi công trình; tỉ lệ công trình so với cỡ dựng gốc. */
const PAD = 2.35, S = 0.88;
/** Tâm sáu bãi (x, z). */
export const SPOTS = { lighthouse: [-6.8, -3.5], forge: [0, -3.5], vault: [6.8, -3.5], shipyard: [-6.8, 3.5], market: [0, 3.5], tavern: [6.8, 3.5] } as const;

const C = { wall: 0xc2cadb, wallDark: 0x7d879e, white: 0xe6ebf5, warm: 0xffc46a, amber: 0xffb14a, orange: 0xff8a2a, cyan: PAL.plasma, red: 0xc8483e, cream: 0xf2ead6, navy: 0x2a3658 };

type V3 = [number, number, number];
const sm = (a: number, b: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

function mesh(b: Builder): THREE.Mesh {
  const m = new THREE.Mesh(b.build()!, litMaterial());
  m.castShadow = m.receiveShadow = true;
  return m;
}

/** Lăng trụ n cạnh mặt phẳng, đáy ở y = 0. */
function prism(rt: number, rb: number, h: number, n: number): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(rt, rb, h, n, 1).rotateY(Math.PI / n).translate(0, h / 2, 0), o = g.toNonIndexed();
  g.dispose();
  o.deleteAttribute("uv");
  o.computeVertexNormals();
  return o;
}

/** Khối tròn xoay từ đường viền [bán kính, cao]. */
function lathe(pts: [number, number][], seg = 32): THREE.BufferGeometry {
  const g = new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg), o = g.toNonIndexed();
  g.dispose();
  o.deleteAttribute("uv");
  o.userData.smooth = true;
  return o;
}

/** Hộp bo góc rộng, tâm ở p. */
const rbox = (b: Builder, w: number, h: number, d: number, bevel: number, color: number, p: Place, kind: Kind): Builder => b.addHd(boxAt(w, h, d, bevel), () => color, p, 0, kind);

/** Đặt n món quanh vòng tròn bán kính r; f nhận góc và số thứ tự, khung đã quay mặt +z ra ngoài. */
function around(b: Builder, n: number, r: number, f: (i: number, a: number) => void, from = 0, to = TAU): void {
  for (let i = 0; i < n; i++) {
    const a = from + ((i + (to - from < TAU - 0.01 ? 0 : 0.5)) / (to - from < TAU - 0.01 ? Math.max(1, n - 1) : n)) * (to - from);
    b.push({ x: Math.cos(a) * r, z: Math.sin(a) * r, ry: Q - a });
    f(i, a);
    b.pop();
  }
}

// ---------------- thân thiên thạch ----------------

interface Flat {
  x: number;
  z: number;
  r: number;
}

/** Thiên thạch bầu dục lơ lửng: mặt trên phẳng có hố, vách nhiều bậc thu dần xuống đáy. Trả về hàm tìm điểm trên vách theo góc và độ cao. */
function asteroid(b: Builder, flats: Flat[], craters: Flat[], seed: number): (a: number, y: number) => { x: number; y: number; z: number; ry: number } {
  const P = PLANET_PALS.home, nT = 184, nTop = 26, nLip = 3, nSide = 24, nR = nTop + nLip + nSide, s0 = seed * 1.7 + 3;
  const lump = (a: number): number => 1 + 0.045 * Math.sin(3 * a + s0) + 0.035 * Math.sin(5 * a + s0 * 2.1) + 0.02 * Math.sin(9 * a + s0 * 3.3);
  const pos: THREE.Vector3[] = [], cav: number[] = [];
  const ridge = (x: number, y: number, z: number): number => {
    let a = 0.5, r = 0, w = 0;
    for (let i = 0; i < 3; i++) {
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
  for (let j = 0; j <= nR; j++)
    for (let i = 0; i < nT; i++) {
      const a = (i / nT) * TAU, ca = Math.cos(a), sa = Math.sin(a), q = lump(a);
      let k: number, y: number, side = 0;
      if (j <= nTop) {
        k = 0.95 * Math.pow(j / nTop, 0.9);
        y = TOP;
      } else if (j <= nTop + nLip) {
        const t = (j - nTop) / nLip;
        k = 0.95 + 0.05 * t;
        y = TOP - 0.22 * t * t;
        side = t * 0.4;
      } else {
        const t = (j - nTop - nLip) / nSide;
        k = 1.015 - 0.03 * sm(0.0, 0.3, t) - 0.13 * sm(0.36, 0.46, t) - 0.17 * sm(0.55, 0.68, t) - 0.26 * sm(0.72, 0.88, t) - 0.3 * sm(0.88, 1, t);
        y = TOP - 0.22 - (TOP - 0.1) * t;
        side = 0.4 + 0.6 * sm(0, 0.12, t);
      }
      let x = ca * RX * q * k, z = sa * RZ * q * k;
      if (side > 0) {
        const nx = ca / RX, nz = sa / RZ, l = Math.hypot(nx, nz), v = ridge(x * 0.5 + s0, y * 0.5 + 3, z * 0.5), f = fbm3(x * 0.32 + s0, y * 0.4, z * 0.32, 3) - 0.5;
        const str = y * 1.7 + fbm3(x * 0.5, y * 0.3 + s0, z * 0.5, 2) * 1.4, step = Math.abs((((str % 1) + 1) % 1) - 0.5) * 2;
        const out = (f * 1.9 + (v - 0.45) * 1.7 + (sm(0.25, 0.75, step) - 0.5) * 0.42) * side * 0.72;
        x += (nx / l) * out;
        z += (nz / l) * out;
        y += (v - 0.5) * 0.3 * side;
        cav.push(v * 0.6 + step * 0.4);
      } else {
        let f = 1, near = 9;
        for (const p of flats) {
          const d = Math.hypot(x - p.x, z - p.z) - p.r;
          near = Math.min(near, d);
          f = Math.min(f, sm(0, 0.9, d));
        }
        y += ((fbm3(x * 0.55 + s0, 2, z * 0.55, 3) - 0.46) * 0.42 + (fbm3(x * 1.5, s0, z * 1.5, 3) - 0.5) * 0.12) * f - 0.02;
        let dent = 0;
        for (const p of craters) {
          const d = Math.hypot(x - p.x, z - p.z) / p.r;
          if (d < 1.7) {
            const dep = p.r * 0.32;
            y += d < 1 ? -dep * (1 - d * d) + dep * 0.32 * d * d : dep * 0.32 * (1 - sm(1, 1.7, d));
            if (d < 1) dent = Math.max(dent, 1 - d * d);
          }
        }
        // đất sẫm dần sát bãi đáp, lối đi: như bóng tiếp xúc
        cav.push(-Math.max(dent, 0.75 * (1 - sm(0, 0.55, near))));
      }
      pos.push(new THREE.Vector3(x, y, z));
    }
  const nor = pos.map(() => new THREE.Vector3()), id = (j: number, i: number): number => j * nT + ((i + nT) % nT), u = new THREE.Vector3(), v = new THREE.Vector3(), tris: V3[] = [];
  for (let j = 0; j < nR; j++)
    for (let i = 0; i < nT; i++) {
      const A = id(j, i), B = id(j, i + 1), D = id(j + 1, i), E = id(j + 1, i + 1);
      if (j > 0) tris.push([A, B, E]);
      tris.push([A, E, D]);
    }
  for (const [a, c, d] of tris) {
    u.subVectors(pos[c]!, pos[a]!);
    v.subVectors(pos[d]!, pos[a]!);
    u.cross(v);
    for (const k of [a, c, d]) nor[k]!.add(u);
  }
  const c0 = new THREE.Vector3();
  for (let i = 0; i < nT; i++) c0.add(nor[i]!);
  for (let i = 0; i < nT; i++) nor[i]!.copy(c0);
  for (const n of nor) n.normalize();
  const col3 = (h: number): THREE.Color => new THREE.Color(h), T = col3(P.top), Td = col3(P.crater), Tl = col3(P.rim), bands = P.bands.map(col3), col: THREE.Color[] = [];
  pos.forEach((p, i) => {
    const w = sm(0.5, 0.82, nor[i]!.y), a = fbm3(p.x * 0.3 + s0, 1, p.z * 0.3, 4), f = fbm3(p.x * 1.7, s0, p.z * 1.7, 3), c = cav[i]!;
    const ground = T.clone().lerp(Td, sm(0.42, 0.72, a) * 0.7).lerp(Tl, sm(0.52, 0.75, f) * 0.5);
    if (c < 0) ground.lerp(Td, -c * 0.8).multiplyScalar(1 + c * 0.3);
    const h = Math.max(0, Math.min(bands.length - 1.001, (p.y / TOP) * (bands.length - 1) + (a - 0.5) * 2.6));
    const rock = bands[Math.floor(h)]!.clone().lerp(bands[Math.floor(h) + 1]!, h % 1).multiplyScalar(0.7 + 0.66 * Math.max(0, c));
    col.push(rock.lerp(ground, w));
  });
  const P3: number[] = [], N3: number[] = [], C3: number[] = [], M1: number[] = [];
  for (const t of tris) {
    const kd = nor[t[0]]!.y + nor[t[1]]!.y + nor[t[2]]!.y > 2 ? K.dust : K.rock;
    for (const i of t) {
      P3.push(...pos[i]!.toArray());
      N3.push(...nor[i]!.toArray());
      C3.push(col[i]!.r, col[i]!.g, col[i]!.b);
      M1.push(kd);
    }
  }
  b.addRaw(P3, N3, C3, M1);
  return (a, y) => {
    const i = Math.round((a / TAU) * nT);
    let j = nTop + nLip + 1;
    while (j < nR - 1 && pos[id(j, i)]!.y > y) j++;
    const p = pos[id(j, i)]!, n = nor[id(j, i)]!.clone().add(nor[id(j, i + 2)]!).add(nor[id(j, i - 2)]!);
    return { x: p.x, y: p.y, z: p.z, ry: Math.atan2(n.x, n.z) };
  };
}

// ---------------- bãi, lối đi, đồ rải ----------------

/** Bãi tròn: bệ thép hai tầng, sàn chống trượt, vạch sơn, đèn viền. */
function pad(b: Builder, x: number, z: number): void {
  b.push({ x, y: TOP, z });
  b.cyl(PAD * 1.05, PAD * 1.13, 0.2, 36, PAL.ironDark, { y: -0.08 });
  around(b, 12, PAD * 1.08, () => b.block(0.3, 0.16, 0.2, PAL.iron, { y: -0.04 }));
  b.cyl(PAD, PAD, 0.1, 36, PAL.deck, { y: 0.1 });
  const f = b.force;
  b.force = K.rough;
  b.add(new THREE.RingGeometry(PAD * 0.86, PAD * 0.895, 64), 0xe0a83c, { y: 0.206, rx: -Q });
  b.force = f;
  around(b, 24, PAD * 0.965, (i) => b.box(0.13, 0.05, 0.07, i % 6 ? C.cyan : 0xffd27a, { y: 0.21 }, 2.1));
  b.pop();
}

/** Lối đi: sàn thép có gờ, hai dãy đèn. */
function walkway(b: Builder, x0: number, z0: number, x1: number, z1: number, w = 0.95): void {
  const dx = x1 - x0, dz = z1 - z0, l = Math.hypot(dx, dz), n = Math.max(1, Math.round(l / 0.5));
  b.push({ x: (x0 + x1) / 2, y: TOP + 0.03, z: (z0 + z1) / 2, ry: Math.atan2(dx, dz) });
  b.box(w + 0.18, 0.12, l, PAL.ironDark);
  b.box(w, 0.06, l, PAL.deck, { y: 0.07 });
  for (let i = 0; i < n; i++) {
    const k = ((i + 0.5) / n - 0.5) * l;
    b.box(w, 0.02, 0.05, PAL.iron, { y: 0.105, z: k });
    for (const s of [-1, 1]) b.box(0.05, 0.06, 0.16, C.cyan, { x: s * (w / 2 + 0.05), y: 0.09, z: k }, i % 2 ? 1.9 : 1.3);
  }
  b.pop();
}

/** Thùng hàng dài, sườn dập gân, hai đầu có khoá. */
function container(b: Builder, p: Place, color: number): void {
  b.push(p);
  rbox(b, 0.92, 0.8, 1.9, 0.03, color, { y: 0.42 }, K.paint);
  for (let i = 0; i < 9; i++) for (const s of [-1, 1]) b.box(0.04, 0.66, 0.09, color, { x: s * 0.47, y: 0.42, z: -0.8 + i * 0.2 });
  for (const z of [-0.95, 0.95]) for (const x of [-0.44, 0.44]) b.block(0.09, 0.84, 0.09, PAL.ironDark, { x, z });
  for (const s of [-1, 1]) b.box(0.03, 0.62, 0.03, PAL.iron, { x: s * 0.16, y: 0.42, z: 0.975 });
  b.box(0.5, 0.1, 0.02, C.cream, { y: 0.66, z: 0.965 });
  b.pop();
}

/** Cột đèn. */
function lampPost(b: Builder, x: number, z: number, h: number, color = C.warm): void {
  b.push({ x, y: TOP, z });
  b.cyl(0.13, 0.17, 0.12, 12, PAL.ironDark);
  b.cyl(0.035, 0.05, h, 8, PAL.iron, { y: 0.1 });
  b.cyl(0.1, 0.06, 0.06, 12, PAL.ironDark, { y: h + 0.08 });
  b.ico(0.11, color, { y: h + 0.22 }, 1, 2.5);
  b.cyl(0.03, 0.1, 0.05, 12, PAL.ironDark, { y: h + 0.31 });
  b.pop();
}

function crystals(b: Builder, seed: number, x: number, z: number, s: number, c0: number, c1: number, n = 6): void {
  const r = rng(seed);
  for (let i = 0; i < n; i++) {
    const a = r() * TAU, d = i ? (0.2 + r() * 0.5) * s : 0, h = (i ? 0.4 + r() * 0.55 : 1.05) * s, lean = i ? 0.25 + r() * 0.35 : 0.06;
    b.add(new THREE.OctahedronGeometry(1, 0), i % 2 ? c1 : c0, { x: x + Math.cos(a) * d, y: TOP + h * 0.62, z: z + Math.sin(a) * d, sx: h * 0.24, sy: h, sz: h * 0.24, rx: Math.sin(a) * lean, rz: -Math.cos(a) * lean, ry: r() * 3 }, 1.1, K.crystal);
  }
}

function rocks(b: Builder, list: [x: number, z: number, r: number, seed: number][]): void {
  const P = PLANET_PALS.home;
  for (const [x, z, r, sd] of list) b.addHd(boulder(r, sd, r > 0.8 ? 9 : r > 0.4 ? 6 : 3), (n) => (n.y > 0.5 ? P.top : n.y > 0 ? P.bands[4]! : P.bands[2]!), { x, y: TOP + r * 0.3, z, sy: 0.85 }, 0, K.rock);
}

// ---------------- sáu công trình (dựng ở cỡ gốc, gốc toạ độ ở mặt bãi) ----------------

interface Part {
  group: THREE.Group;
  /** Chuyển động riêng của công trình. */
  anim?: (t: number) => void;
}

const part = (b: Builder, anim?: (t: number) => void, ...more: THREE.Object3D[]): Part => {
  const group = new THREE.Group();
  group.add(mesh(b), ...more);
  return { group, anim };
};

/** Cửa sổ khung thép sáng ấm, mặt quay ra +z của khung hiện tại. */
function win(b: Builder, w: number, h: number, y: number, z: number, color = C.warm, emit = 1.75): void {
  b.box(w + 0.12, h + 0.12, 0.1, PAL.ironDark, { y, z });
  b.box(w, h, 0.08, color, { y, z: z + 0.035 }, emit);
  b.box(0.035, h, 0.1, PAL.iron, { y, z: z + 0.04 });
}

/** Cửa khoá khí có vạch đèn trên đầu và bậc thềm. */
function door(b: Builder, z: number, color = C.cyan): void {
  rbox(b, 0.86, 1.06, 0.26, 0.05, PAL.ironDark, { y: 0.53, z }, K.metal);
  b.box(0.27, 0.84, 0.06, C.navy, { x: -0.145, y: 0.45, z: z + 0.13 });
  b.box(0.27, 0.84, 0.06, C.navy, { x: 0.145, y: 0.45, z: z + 0.13 });
  b.box(0.62, 0.06, 0.05, color, { y: 0.97, z: z + 0.14 }, 2.4);
  b.block(1.0, 0.07, 0.34, PAL.iron, { z: z + 0.26 });
}

/** Đài thiên văn: thân tròn trắng, vòm xanh nhạt xẻ khe, kính viễn vọng lớn đầu rực sáng, vòng bản đồ sao nổi. */
function observatory(L: number): Part {
  const b = new Builder(K.paint, 0.5);
  b.cyl(1.8, 1.9, 0.18, 36, PAL.ironDark);
  b.addHd(lathe([[0, 0.1], [1.68, 0.1], [1.7, 0.2], [1.58, 1.22], [1.54, 1.28], [0, 1.28]], 48), () => C.wall, {}, 0, K.plate);
  b.cyl(1.72, 1.72, 0.14, 36, PAL.iron, { y: 1.26 });
  b.cyl(1.62, 1.66, 0.1, 36, C.white, { y: 1.38 });
  around(b, 12, 1.62, (i, a) => {
    if (Math.abs(a - Q) < 0.3) return;
    b.box(0.1, 1.06, 0.14, C.wallDark, { x: 0.42, y: 0.72, rx: -0.09 });
    win(b, 0.4, 0.42, 0.74, 0.0);
  });
  door(b, 1.6);
  // ban công nhỏ có lan can phía trước vòm
  around(b, 22, 1.7, () => b.cyl(0.018, 0.018, 0.24, 6, PAL.iron, { y: 1.4 }));
  b.add(new THREE.TorusGeometry(1.7, 0.022, 6, 48), PAL.iron, { y: 1.64, rx: Q });
  // chảo ăng-ten và cột đèn đỏ
  b.beam([1.55, 0, -0.95], [1.7, 2.35, -1.0], 0.05, PAL.iron);
  b.push({ x: 1.7, y: 2.45, z: -1.0, ry: 0.7, rx: 0.85 });
  b.addHd(lathe([[0, 0], [0.24, 0.05], [0.44, 0.17], [0.52, 0.28], [0.49, 0.29], [0.41, 0.2], [0.22, 0.09], [0, 0.04]]), () => C.white, {}, 0, K.rough);
  b.beam([0, 0.04, 0], [0, 0.42, 0], 0.018, PAL.iron);
  b.ico(0.05, C.orange, { y: 0.44 }, 1, 2.2);
  b.pop();
  b.beam([-1.5, 0, -1.0], [-1.55, 2.9, -1.0], 0.035, PAL.iron);
  b.ico(0.07, PAL.engineFoe, { x: -1.55, y: 2.95, z: -1.0 }, 1, 2.6);
  // vòm quay cùng kính viễn vọng
  const d = new Builder(K.paint, 0.5);
  d.addHd(domeGeo(), (n) => (n.y > 0.92 ? C.white : 0xa9cfe4), { sx: 1.52, sy: 1.46, sz: 1.52 }, 0, K.paint);
  for (let i = 0; i < 10; i++) {
    const a = ((i + 0.5) / 10) * TAU;
    for (let k = 0; k < 5; k++) {
      const p = (u: number): V3 => [Math.cos(a) * Math.cos(u) * 1.535, Math.sin(u) * 1.475, Math.sin(a) * Math.cos(u) * 1.535];
      d.beam(p((k / 5) * 1.25), p(((k + 1) / 5) * 1.25), 0.022, 0x6f9cb8);
    }
  }
  for (let k = 0; k < 9; k++) {
    const u = 0.12 + (k / 8) * 1.75;
    d.push({ y: Math.sin(u) * 1.45, z: Math.cos(u) * 1.5, rx: -u });
    d.box(0.8, 0.36, 0.09, 0x141a30, { z: 0.01 });
    for (const s of [-1, 1]) d.box(0.08, 0.37, 0.14, C.white, { x: s * 0.44, z: 0.03 });
    d.pop();
  }
  d.push({ y: 0.42, z: 0.24, rx: 0.86 });
  d.addHd(lathe([[0, 0], [0.34, 0], [0.36, 0.05], [0.4, 1.2], [0.47, 1.26], [0.47, 1.42], [0.43, 1.48], [0.44, 2.0], [0, 2.0]]), (_, c) => (c.y > 99 ? 0 : 0xeef2f8), {}, 0, K.paint);
  d.cyl(0.52, 0.52, 0.3, 24, PAL.gold, { y: 1.92 });
  d.cyl(0.49, 0.49, 0.1, 24, PAL.gold, { y: 0.72 });
  d.cyl(0.42, 0.42, 0.05, 24, C.cyan, { y: 2.2 }, L > 0 ? 3.0 : 1.2);
  d.cyl(0.2, 0.2, 0.03, 16, 0xffffff, { y: 2.24 }, L > 0 ? 3.2 : 1.2);
  d.cyl(0.08, 0.08, 0.9, 10, PAL.iron, { x: 0.5, y: 1.0 });
  d.cyl(0.05, 0.05, 0.02, 8, C.cyan, { x: 0.5, y: 1.9 }, 2.4);
  d.pop();
  const dome = mesh(d);
  dome.position.y = 1.44;
  // bản đồ sao nổi
  const h = new Builder(K.light, 0.5, false);
  h.add(new THREE.TorusGeometry(0.8, 0.035, 8, 48), C.cyan, {}, 2.3);
  h.add(new THREE.TorusGeometry(0.5, 0.022, 6, 40), C.cyan, { rx: 0.5 }, 2.0);
  h.add(new THREE.TorusGeometry(0.62, 0.014, 6, 40), 0xb48cff, { rx: -0.9, ry: 0.4 }, 2.2);
  for (const [x, y, z] of [[0.35, 0.3, 0.1], [-0.4, 0.15, -0.1], [0.12, -0.32, 0.2], [-0.15, -0.1, 0.3], [0.5, -0.1, -0.2]] as const) h.ico(0.045, 0xffffff, { x, y, z }, 0, 3);
  h.ico(0.13, 0xffc46a, {}, 1, 2.6);
  const holo = mesh(h);
  holo.castShadow = false;
  holo.position.set(-1.95, 2.75, 0.75);
  holo.visible = L > 0;
  return part(
    b,
    (t) => {
      dome.rotation.y = 0.45 + Math.sin(t * 0.22) * 0.55;
      holo.rotation.set(0.5, t * 0.55, 0.15);
      holo.position.y = 2.75 + Math.sin(t * 1.1) * 0.07;
    },
    dome,
    holo,
  );
}

/** Lò rèn: thân gạch nẹp sắt, miệng lò rực, dòng kim loại chảy ra khuôn, ống khói có lửa, bánh răng, cần cẩu. */
function forge(L: number): Part {
  const b = new Builder(K.rough, 0.5), brick = 0x7a4a40, brick2 = 0x8c584a;
  b.block(3.2, 0.14, 2.5, PAL.ironDark, { z: -0.3 });
  rbox(b, 2.9, 1.46, 2.1, 0.06, brick, { y: 0.84, z: -0.35 }, K.rock);
  // hàng gạch nổi
  for (let r = 0; r < 5; r++)
    for (let i = 0; i < 9; i++) {
      const x = -1.3 + i * 0.325 + (r % 2) * 0.16;
      if (x > 1.34 || (x > -1.35 && x < 0.35 && r < 4)) continue;
      b.addHd(boxAt(0.28, 0.2, 0.06, 0.015), () => ((i * 7 + r * 5) % 3 ? brick : brick2), { x, y: 0.3 + r * 0.27, z: 0.71 }, 0, K.rock);
    }
  for (const x of [-1.42, 1.42]) for (const z of [-1.36, 0.66]) b.block(0.2, 1.6, 0.2, PAL.iron, { x, z });
  for (const y of [0.34, 1.34]) b.box(2.98, 0.1, 2.2, PAL.iron, { y, z: -0.35 });
  b.block(3.04, 0.14, 2.24, 0x4a3a40, { y: 1.56, z: -0.35 });
  for (const x of [-1.46, 1.46]) b.box(0.12, 0.16, 2.24, PAL.iron, { x, y: 1.74, z: -0.35 });
  for (const z of [-1.41, 0.71]) b.box(3.04, 0.16, 0.12, PAL.iron, { y: 1.74, z });
  rbox(b, 2.5, 0.42, 1.74, 0.08, 0x7a4a42, { y: 1.92, z: -0.35 }, K.plate);
  rbox(b, 1.8, 0.34, 1.2, 0.08, 0x8c584a, { y: 2.28, z: -0.35 }, K.plate);
  for (let i = 0; i < 3; i++) b.box(0.32, 0.12, 0.03, C.orange, { x: -0.7 + i * 0.7, y: 1.93, z: 0.535 }, 2.0);
  // miệng lò vòm
  b.push({ x: -0.5, y: 0.78, z: 0.7 });
  b.add(new THREE.TorusGeometry(0.66, 0.12, 8, 24, Math.PI), PAL.iron, { z: 0.06 });
  for (const s of [-1, 1]) b.box(0.24, 0.72, 0.26, PAL.iron, { x: s * 0.66, y: -0.34, z: 0.06 });
  b.add(new THREE.CircleGeometry(0.62, 28, 0, Math.PI), C.orange, { z: 0.05 }, 2.5);
  b.box(1.2, 0.72, 0.04, C.orange, { y: -0.35, z: 0.04 }, 2.5);
  b.add(new THREE.CircleGeometry(0.4, 24, 0, Math.PI), 0xffe08a, { y: -0.12, z: 0.075 }, 3.1);
  b.box(0.8, 0.46, 0.04, 0xffe08a, { y: -0.36, z: 0.07 }, 3.1);
  for (const x of [-0.36, 0, 0.36]) b.box(0.06, 1.16, 0.06, PAL.ironDark, { x, y: -0.12, z: 0.13 });
  b.box(1.2, 0.06, 0.07, PAL.ironDark, { y: 0.02, z: 0.14 });
  b.pop();
  // máng và khuôn kim loại nóng chảy
  b.block(0.5, 0.16, 0.95, PAL.ironDark, { x: -0.5, z: 1.25 });
  b.box(0.3, 0.05, 0.95, 0xffa030, { x: -0.5, y: 0.15, z: 1.25 }, 2.7);
  b.block(1.3, 0.24, 0.62, PAL.ironDark, { x: -0.5, z: 1.86 });
  b.box(1.1, 0.05, 0.42, 0xffb040, { x: -0.5, y: 0.23, z: 1.86 }, 2.5);
  for (const x of [-0.78, -0.5, -0.22]) b.box(0.06, 0.1, 0.46, PAL.iron, { x, y: 0.24, z: 1.86 });
  // ống khói
  for (const [x, h, r] of (L >= 2 ? [[0.95, 1.85, 0.32], [0.12, 1.35, 0.26]] : [[0.95, 1.85, 0.32]]) as V3[]) {
    b.addHd(lathe([[0, 0], [r * 1.25, 0], [r * 1.2, 0.1], [r, 0.3], [r * 0.86, h - 0.16], [r * 1.12, h - 0.12], [r * 1.12, h], [r * 0.8, h], [r * 0.8, h - 0.14], [0, h - 0.14]]), () => 0x6a6e80, { x, y: 1.7, z: -0.85 }, 0, K.metal);
    b.cyl(r * 0.98, r * 1.0, 0.09, 20, L >= 3 ? PAL.gold : PAL.ironDark, { x, y: 1.7 + h * 0.45, z: -0.85 });
    b.cyl(r * 0.78, r * 0.78, 0.03, 16, C.orange, { x, y: 1.7 + h - 0.1, z: -0.85 }, 2.8);
  }
  // cửa sổ hông, ống dẫn
  for (const s of [-1, 1]) {
    b.push({ x: s * 1.4, z: -0.4, ry: s * Q });
    win(b, 0.36, 0.44, 0.86, 0.04, C.amber);
    b.pop();
  }
  b.beam([-1.5, 1.75, -0.9], [-1.5, 0.1, -0.9], 0.07, PAL.iron);
  b.beam([-1.5, 1.75, -0.9], [-0.9, 2.05, -0.9], 0.07, PAL.iron);
  // cần cẩu treo thỏi nóng
  b.block(0.36, 0.14, 0.36, PAL.ironDark, { x: 1.7, z: 1.0 });
  b.beam([1.7, 0, 1.0], [1.7, 2.35, 1.0], 0.085, PAL.hazard);
  b.beam([1.75, 2.28, 0.96], [0.62, 2.62, 1.5], 0.065, PAL.hazard);
  b.beam([1.7, 1.75, 1.0], [1.2, 2.42, 1.22], 0.04, PAL.hazard);
  b.beam([0.66, 2.6, 1.48], [0.66, 1.62, 1.48], 0.014, PAL.ironDark);
  b.box(0.52, 0.2, 0.26, 0xff8a4a, { x: 0.66, y: 1.5, z: 1.48 }, 2.2);
  // đe, búa, thùng làm nguội, than
  b.block(0.36, 0.3, 0.3, PAL.woodDark, { x: 0.62, z: 1.05 });
  rbox(b, 0.66, 0.15, 0.26, 0.03, 0x8d93a6, { x: 0.62, y: 0.38, z: 1.05 }, K.metal);
  b.cone(0.1, 0.24, 10, 0x8d93a6, { x: 0.93, y: 0.38, z: 1.05, rz: -Q });
  b.beam([0.5, 0.48, 1.0], [0.72, 0.54, 1.16], 0.022, PAL.woodDark);
  b.addHd(lathe([[0, 0], [0.3, 0], [0.36, 0.22], [0.33, 0.46], [0.28, 0.46], [0.28, 0.36], [0, 0.36]]), () => PAL.wood, { x: -1.72, z: 1.0 }, 0, K.wood);
  b.cyl(0.27, 0.27, 0.02, 16, C.cyan, { x: -1.72, y: 0.37, z: 1.0 }, 1.5);
  for (let i = 0; i < 7; i++) b.addHd(boulder(0.14, i * 7 + 3, 3), () => 0x2a2630, { x: 1.55 + (i % 3) * 0.2 - 0.2, y: 0.08 + (i > 4 ? 0.14 : 0), z: 0.2 + Math.floor(i / 3) * 0.17 }, 0, K.rock);
  // bánh răng quay bên hông
  const g = new Builder(K.metal, 0.5);
  g.cyl(0.46, 0.46, 0.1, 24, PAL.goldDark, { y: -0.05 });
  g.cyl(0.32, 0.32, 0.14, 24, PAL.iron, { y: -0.07 });
  g.cyl(0.12, 0.12, 0.2, 14, PAL.gold, { y: -0.1 });
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU;
    g.box(0.14, 0.1, 0.12, PAL.goldDark, { x: Math.cos(a) * 0.5, z: Math.sin(a) * 0.5, ry: -a });
  }
  const gear = mesh(g);
  gear.position.set(0.92, 0.88, 0.78);
  const g2 = gear.clone();
  g2.scale.setScalar(0.62);
  g2.position.set(1.24, 1.32, 0.8);
  gear.rotation.order = g2.rotation.order = "XYZ";
  return part(b, (t) => (gear.rotation.set(Q, t * 0.5, 0), g2.rotation.set(Q, 0.26 - t * 0.81, 0)), gear, g2);
}

/** Kho báu: lô cốt tám cạnh nẹp vàng, cửa hầm tròn hé sáng, đầu lâu trên nóc, vàng tràn ra cửa. */
function vault(): Part {
  const b = new Builder(K.plate, 0.5), z0 = -0.35, wall = 0x5a688c;
  b.addHd(prism(2.0, 2.12, 0.16, 8), () => PAL.ironDark, { z: z0 }, 0, K.metal);
  b.addHd(prism(1.72, 1.98, 1.62, 8), () => wall, { y: 0.14, z: z0 }, 0, K.plate);
  b.addHd(prism(1.36, 1.74, 0.52, 8), () => 0x6c7ca4, { y: 1.76, z: z0 }, 0, K.plate);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU + Math.PI / 8, ca = Math.cos(a), sa = Math.sin(a);
    b.beam([ca * 1.99, 0.1, sa * 1.99 + z0], [ca * 1.74, 1.78, sa * 1.74 + z0], 0.085, PAL.goldDark);
    b.beam([ca * 1.74, 1.78, sa * 1.74 + z0], [ca * 1.38, 2.28, sa * 1.38 + z0], 0.07, PAL.gold);
    b.ico(0.12, PAL.gold, { x: ca * 1.76, y: 1.78, z: sa * 1.76 + z0 }, 1);
  }
  b.addHd(prism(1.46, 1.5, 0.14, 8), () => PAL.gold, { y: 2.26, z: z0 }, 0, K.gold);
  b.addHd(prism(1.3, 1.36, 0.08, 8), () => PAL.ironDark, { y: 2.38, z: z0 }, 0, K.metal);
  // khe sáng hai bên
  for (const s of [-1, 1]) {
    b.push({ x: s * 1.33, y: 0, z: 0.98, ry: s * 0.785 });
    for (const y of [0.6, 0.86, 1.12]) b.box(0.5, 0.1, 0.05, C.amber, { y }, 1.9);
    b.pop();
  }
  // cửa hầm tròn
  b.push({ y: 0.98, z: 1.42, rx: Q });
  b.cyl(1.1, 1.16, 0.26, 36, PAL.ironDark, { y: -0.16 });
  b.add(new THREE.TorusGeometry(1.0, 0.09, 10, 48), PAL.gold, { y: 0.1, rx: Q });
  b.cyl(0.95, 0.95, 0.04, 36, 0xffc850, { y: 0.09 }, 2.3);
  b.addHd(lathe([[0, 0], [0.84, 0], [0.86, 0.04], [0.86, 0.14], [0.8, 0.2], [0.58, 0.2], [0.54, 0.16], [0, 0.16]], 40), () => 0xb4bccf, { y: 0.1 }, 0, K.metal);
  b.cyl(0.18, 0.2, 0.22, 20, PAL.gold, { y: 0.24 });
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU;
    b.beam([Math.cos(a) * 0.12, 0.34, Math.sin(a) * 0.12], [Math.cos(a) * 0.5, 0.34, Math.sin(a) * 0.5], 0.045, PAL.gold);
    b.ico(0.075, PAL.gold, { x: Math.cos(a) * 0.52, y: 0.34, z: Math.sin(a) * 0.52 }, 1);
    b.cyl(0.06, 0.06, 0.07, 10, PAL.iron, { x: Math.cos(a + 0.52) * 0.7, y: 0.28, z: Math.sin(a + 0.52) * 0.7 });
  }
  b.pop();
  b.block(1.7, 0.08, 0.5, PAL.iron, { z: 1.7 });
  skullHd(b, { y: 2.4, z: z0 }, 0.52, 0x7affc8, false);
  for (const s of [-1, 1]) {
    b.cyl(0.1, 0.13, 0.12, 12, PAL.ironDark, { x: s * 1.7, z: 1.15 });
    b.cyl(0.035, 0.04, 1.2, 8, PAL.gold, { x: s * 1.7, y: 0.1, z: 1.15 });
    b.ico(0.13, C.warm, { x: s * 1.7, y: 1.42, z: 1.15 }, 1, 2.5);
  }
  b.push({ x: -1.15, y: 0.02, z: 1.78, ry: 0.35, s: 1.35 });
  chestHd(b, 2);
  b.pop();
  return part(b);
}

/** Đống vàng trước cửa hầm, to dần theo số vàng đang có (mức 0..8). */
function goldPile(L: number): THREE.Mesh | null {
  if (L <= 0) return null;
  const b = new Builder(K.gold, 0.5), r = rng(7), n = 14 + L * 11, R = 0.46 + L * 0.055, H = 0.2 + L * 0.06;
  b.addHd(lathe([[R, 0], [R * 0.85, H * 0.18], [R * 0.45, H * 0.7], [0, H * 0.86]], 20), () => PAL.goldDark, {}, 0, K.gold);
  for (let i = 0; i < n; i++) {
    const a = r() * TAU, d = Math.sqrt(r()) * R * 1.15;
    b.cyl(0.085, 0.085, 0.028, 10, r() < 0.7 ? PAL.gold : 0xffe08a, { x: Math.cos(a) * d, y: Math.max(0.01, H * (1 - d / R)) + r() * 0.03, z: Math.sin(a) * d, rx: (r() - 0.5) * 1.1, rz: (r() - 0.5) * 1.1 });
  }
  for (let i = 0; i < Math.min(5, L); i++) {
    const a = r() * TAU, d = r() * R * 0.7;
    b.add(new THREE.OctahedronGeometry(0.075, 0), [PAL.gem, PAL.ruby, 0xb48cff][i % 3]!, { x: Math.cos(a) * d, y: H * (1 - d / R) + 0.06, z: Math.sin(a) * d }, 1.3);
  }
  return mesh(b);
}

/** Xưởng tàu: hai cổng trục vàng, phi thuyền trên giá đỡ, thanh hàn tóe lửa, buồng điều khiển. */
function shipyard(): Part {
  const b = new Builder(K.paint, 0.5);
  b.box(3.5, 0.05, 0.16, PAL.iron, { y: 0.03, z: -1.25 });
  for (const x of [-1.95, 1.95]) b.box(0.16, 0.08, 3.3, PAL.ironDark, { x, y: 0.03, z: -0.1 });
  for (const z of [-1.3, 0.95]) {
    for (const s of [-1, 1]) {
      rbox(b, 0.42, 0.24, 0.62, 0.05, PAL.ironDark, { x: s * 1.95, y: 0.16, z }, K.metal);
      for (const dz of [-0.2, 0.2]) {
        b.beam([s * 1.95, 0.2, z + dz], [s * 1.66, 2.62, z + dz * 0.5], 0.065, PAL.hazard);
        b.cyl(0.09, 0.09, 0.06, 12, PAL.iron, { x: s * 1.95, y: 0.08, z: z + dz * 1.1, rx: Q });
      }
      for (let k = 0; k < 4; k++) {
        const u0 = k / 4, u1 = (k + 1) / 4, x = (u: number): number => s * (1.95 - 0.29 * u), y = (u: number): number => 0.2 + 2.42 * u, d = (u: number): number => 0.2 - 0.1 * u;
        b.beam([x(u0), y(u0), z - d(u0)], [x(u1), y(u1), z + d(u1)], 0.028, PAL.hazard);
      }
    }
    rbox(b, 3.7, 0.28, 0.32, 0.04, PAL.hazard, { y: 2.74, z }, K.paint);
    for (let i = 0; i < 6; i++) b.box(0.2, 0.29, 0.33, 0x23262f, { x: -1.5 + i * 0.6, y: 2.74, z });
    for (const s of [-1, 1]) b.box(0.18, 0.08, 0.12, 0xfff0c8, { x: s * 1.1, y: 2.56, z: z + (z > 0 ? 0.06 : 0) }, 2.6);
  }
  // xe cẩu chạy ngang, tấm vỏ đang treo
  b.box(0.12, 0.12, 2.5, PAL.iron, { x: -0.45, y: 2.94, z: -0.18 });
  b.box(0.12, 0.12, 2.5, PAL.iron, { x: 0.45, y: 2.94, z: -0.18 });
  // giá đỡ
  for (const z of [-0.8, 0.5]) {
    b.block(1.7, 0.12, 0.26, PAL.ironDark, { z });
    for (const s of [-1, 1]) b.beam([s * 0.75, 0.1, z], [s * 0.42, 0.62, z], 0.06, PAL.iron);
    b.box(1.0, 0.08, 0.2, PAL.hazard, { y: 0.62, z });
  }
  // buồng điều khiển, tủ dụng cụ, tấm vỏ xếp chồng
  b.push({ x: 1.62, z: 1.62, ry: -0.5 });
  rbox(b, 0.78, 0.86, 0.62, 0.05, C.wall, { y: 0.45 }, K.plate);
  b.box(0.6, 0.34, 0.04, C.cyan, { y: 0.58, z: 0.31 }, 1.7);
  b.block(0.9, 0.06, 0.74, PAL.ironDark, { y: 0.88 });
  b.ico(0.05, PAL.engineFoe, { x: 0.3, y: 1.0 }, 1, 2.6);
  b.pop();
  for (let i = 0; i < 4; i++) b.box(0.95, 0.07, 0.42, [C.wall, PAL.hullPanel, C.white, PAL.hullPanelDark][i]!, { x: -1.55, y: 0.05 + i * 0.085, z: 1.66, ry: 0.14 + i * 0.07 });
  rbox(b, 0.42, 0.42, 0.34, 0.03, C.red, { x: -0.65, y: 0.22, z: 1.85, ry: -0.2 }, K.paint);
  const trolley = new Builder(K.metal, 0.5);
  rbox(trolley, 1.16, 0.2, 0.56, 0.04, C.wallDark, {}, K.plate);
  trolley.box(0.5, 0.2, 0.36, PAL.ironDark, { y: 0.18 });
  trolley.box(0.24, 0.08, 0.02, C.cyan, { y: 0.02, z: 0.29 }, 2.2);
  for (const x of [-0.3, 0.3]) trolley.beam([x, -0.1, 0], [x * 0.9, -0.92, 0], 0.013, PAL.ironDark);
  rbox(trolley, 0.86, 0.08, 0.5, 0.02, C.white, { y: -0.96 }, K.plate);
  const tr = mesh(trolley);
  tr.position.set(0, 3.08, 0.3);
  // tia hàn: hai đốm chớp tắt
  const w = new Builder(K.light, 0.5, false);
  w.ico(0.08, 0xffffff, {}, 1, 3.6);
  for (let i = 0; i < 6; i++) w.beam([0, 0, 0], [Math.cos(i * 1.05) * 0.24, Math.sin(i * 1.05) * 0.24, 0.05], 0.014, 0x9fdcff, 4, 3);
  const weldA = mesh(w), weldB = weldA.clone();
  weldA.castShadow = weldB.castShadow = false;
  weldA.position.set(-0.78, 1.02, 0.62);
  weldB.position.set(0.72, 0.95, -0.55);
  const ship = makeShip(SHIPS.sloop!, 1).group;
  ship.position.set(0, 0.78, -0.12);
  ship.scale.setScalar(0.92);
  return part(
    b,
    (t) => {
      tr.position.z = -0.15 + Math.sin(t * 0.35) * 0.75;
      weldA.visible = Math.sin(t * 2.1) > -0.2 && Math.sin(t * 47) > -0.35;
      weldB.visible = Math.sin(t * 1.7 + 2) > 0.1 && Math.sin(t * 53) > -0.35;
      weldA.rotation.z = t * 21;
      weldB.rotation.z = -t * 19;
    },
    ship,
    tr,
    weldA,
    weldB,
  );
}

/** Chợ: hai sạp mái vải sọc, hàng phát sáng, dây đèn lồng, biển đồng xu. */
function market(): Part {
  const b = new Builder(K.wood, 0.5);
  const stall = (x: number, z: number, w: number, c: number, ry: number, goods: number[]): void => {
    b.push({ x, z, ry });
    for (const px of [-w / 2, w / 2]) for (const pz of [-0.6, 0.62]) b.cyl(0.045, 0.055, pz > 0 ? 1.5 : 1.95, 10, PAL.iron, { x: px, z: pz });
    // quầy gỗ, ngăn kệ sau
    rbox(b, w + 0.05, 0.56, 0.52, 0.03, PAL.wood, { y: 0.28, z: 0.36 }, K.wood);
    b.block(w + 0.22, 0.08, 0.66, PAL.woodLight, { y: 0.56, z: 0.36 });
    for (let i = 0; i < Math.round(w / 0.3); i++) b.box(0.03, 0.46, 0.02, PAL.woodDark, { x: -w / 2 + 0.15 + i * 0.3, y: 0.29, z: 0.63 });
    for (const y of [0.62, 1.05]) b.block(w - 0.1, 0.05, 0.3, PAL.woodDark, { y, z: -0.46 });
    for (let i = 0; i < Math.round(w / 0.28) - 1; i++) b.cyl(0.07, 0.09, 0.2, 10, [0x9fdcff, 0xff9ad0, 0xb8ff9a, 0xffd27a][i % 4]!, { x: -w / 2 + 0.3 + i * 0.28, y: i % 2 ? 0.67 : 1.1, z: -0.46 }, 1.35);
    // mái vải võng, mép răng cưa bo tròn
    const n = Math.round(w / 0.27), fw = w + 0.5;
    for (let i = 0; i < n; i++) {
      const X = -fw / 2 + ((i + 0.5) * fw) / n, col = i % 2 ? C.cream : c, hw = fw / n / 2;
      const y = (u: number): number => 1.98 - 0.42 * u - Math.sin(u * Math.PI) * 0.09, zz = (u: number): number => -0.78 + 1.72 * u;
      for (let k = 0; k < 6; k++) {
        const u0 = k / 6, u1 = (k + 1) / 6;
        b.force = K.cloth;
        b.quad2([X - hw, y(u0), zz(u0)], [X - hw, y(u1), zz(u1)], [X + hw, y(u1), zz(u1)], [X + hw, y(u0), zz(u0)], col);
        b.force = null;
      }
      b.push({ x: X, y: y(1), z: zz(1) + 0.01 });
      b.addHd(boxAt(hw * 2, 0.2, 0.03, 0.006), () => col, { y: -0.1 }, 0, K.cloth);
      b.addHd(new THREE.CylinderGeometry(hw, hw, 0.03, 18).rotateX(Q), () => col, { y: -0.2 }, 0, K.cloth);
      b.pop();
    }
    goods.forEach((g, i) => {
      const X = -w / 2 + 0.24 + (i * (w - 0.48)) / Math.max(1, goods.length - 1), glow = g === C.cyan || g === 0xff6ad0 || g === 0xb48cff;
      if (glow) b.add(new THREE.OctahedronGeometry(1, 0), g, { x: X, y: 0.84, z: 0.42, sx: 0.12, sy: 0.24, sz: 0.12 }, 1.5);
      else for (const [dx, dy, dz] of [[-0.08, 0, 0.06], [0.08, 0, 0.05], [0, 0, -0.08], [0, 0.13, 0.01]] as V3[]) b.addHd(new THREE.SphereGeometry(0.095, 14, 10), () => g, { x: X + dx, y: 0.73 + dy, z: 0.4 + dz }, 0, K.rough);
    });
    b.pop();
  };
  stall(-0.78, -0.78, 2.15, 0x1f9a90, 0.12, [0xff8a4a, 0x8ad64a, 0xffd05a, 0xd8507a]);
  stall(1.08, 0.42, 1.65, 0xd24a44, -0.35, [C.cyan, 0xff6ad0, 0xb48cff]);
  // hàng xếp trước sạp
  const put = (kind: "crate" | "chest" | "ironbox", p: Place): void => {
    b.push(p);
    lootHd(b, kind);
    b.pop();
  };
  put("crate", { x: -1.62, z: 0.72, s: 1.35 });
  put("crate", { x: -1.05, z: 1.05, s: 1.2 });
  put("ironbox", { x: -1.45, z: 1.42, s: 1.35, ry: 0.5 });
  put("ironbox", { x: -1.4, y: 0.48, z: 1.38, s: 1.0, ry: 0.15 });
  put("chest", { x: 0.05, z: 1.65, s: 1.25, ry: 0.18 });
  b.push({ y: 0.01, ry: 0.1 });
  b.addHd(boxAt(1.0, 0.02, 1.3, 0.005), () => 0x7a3a5a, { x: -0.3, y: 0.01, z: 0.95 }, 0, K.cloth);
  b.addHd(boxAt(0.84, 0.022, 1.14, 0.005), () => 0xc89a4a, { x: -0.3, y: 0.012, z: 0.95 }, 0, K.cloth);
  b.addHd(boxAt(0.74, 0.024, 1.04, 0.005), () => 0x8a4468, { x: -0.3, y: 0.013, z: 0.95 }, 0, K.cloth);
  b.pop();
  // dây đèn lồng
  b.beam([-2.0, 0, 0.2], [-2.0, 2.5, 0.2], 0.045, PAL.iron);
  b.beam([2.1, 0, -0.5], [2.1, 2.55, -0.5], 0.045, PAL.iron);
  const line = (k: number): V3 => [-2.0 + 4.1 * k, 2.45 + 0.05 * k - Math.sin(k * Math.PI) * 0.42, 0.2 - 0.7 * k];
  for (let i = 0; i < 12; i++) b.beam(line(i / 12), line((i + 1) / 12), 0.012, PAL.ironDark);
  for (let i = 0; i < 7; i++) {
    const [x, y, z] = line((i + 0.5) / 7);
    b.ico(0.12, i % 2 ? C.warm : 0xff6a5a, { x, y: y - 0.15, z, sy: 1.15 }, 1, 2.2);
    b.cyl(0.05, 0.05, 0.03, 8, PAL.ironDark, { x, y: y - 0.03, z });
  }
  // biển đồng xu xoay
  b.beam([0.42, 0, -1.5], [0.42, 2.7, -1.5], 0.06, PAL.iron);
  const c = new Builder(K.gold, 0.5);
  c.push({ rx: Q });
  c.cyl(0.56, 0.56, 0.12, 36, PAL.gold, { y: -0.06 });
  c.add(new THREE.TorusGeometry(0.5, 0.05, 8, 40), 0xffe08a, { y: 0.06, rx: Q }, 1.7);
  c.add(new THREE.TorusGeometry(0.5, 0.05, 8, 40), 0xffe08a, { y: -0.06, rx: Q }, 1.7);
  c.pop();
  // chữ thập xương và sọ nhỏ nổi trên đồng xu
  for (const s of [-1, 1]) {
    c.addHd(new THREE.SphereGeometry(0.2, 18, 12), () => PAL.goldDark, { y: 0.06, z: s * 0.06, sz: 0.45 }, 0, K.gold);
    c.box(0.2, 0.12, 0.05, PAL.goldDark, { y: -0.14, z: s * 0.075 });
    for (const x of [-0.075, 0.075]) c.ico(0.045, 0x2a1c10, { x, y: 0.05, z: s * 0.14 }, 1);
  }
  const coin = mesh(c);
  coin.position.set(0.42, 3.25, -1.5);
  return part(b, (t) => (coin.rotation.y = Math.sin(t * 0.8) * 0.9), coin);
}

/** Quán rượu: nhà tròn tường mận, mái chóp xanh có gân, cửa sổ ấm, mái hiên sọc, biển cốc rượu đèn nê-ông. */
function tavern(L: number): Part {
  const b = new Builder(K.paint, 0.5), z0 = -0.3;
  b.cyl(1.9, 1.98, 0.14, 36, PAL.ironDark, { z: z0 });
  b.addHd(lathe([[0, 0.1], [1.76, 0.1], [1.78, 0.18], [1.68, 1.62], [0, 1.62]], 48), () => 0xa24a5e, { z: z0 }, 0, K.plate);
  b.cyl(1.82, 1.82, 0.12, 36, PAL.goldDark, { y: 0.3, z: z0 });
  b.cyl(1.8, 1.8, 0.14, 36, PAL.woodDark, { y: 1.56, z: z0 });
  b.addHd(lathe([[1.86, 1.64], [1.92, 1.7], [1.42, 2.0], [0.86, 2.22], [0.62, 2.28], [0, 2.28]], 48), () => 0x2f7488, { z: z0 }, 0, K.paint);
  around(b, 14, 0, (_, a) => {
    b.beam([0, 1.72, 1.9], [0, 2.02, 1.42], 0.03, 0x1f5264);
    b.beam([0, 2.02, 1.42], [0, 2.24, 0.86], 0.03, 0x1f5264);
    void a;
  });
  b.push({ z: z0 });
  // tháp thông gió sáng trên nóc
  b.cyl(0.62, 0.68, 0.14, 28, PAL.iron, { y: 2.24 });
  b.cyl(0.46, 0.46, 0.52, 24, C.amber, { y: 2.38 }, 2.0);
  around(b, 8, 0.48, () => b.box(0.06, 0.54, 0.06, PAL.iron, { y: 2.64 }));
  b.addHd(lathe([[0.56, 2.9], [0.58, 2.94], [0.34, 3.12], [0.08, 3.2], [0, 3.2]], 28), () => 0x2f7488, {}, 0, K.paint);
  b.ico(0.09, C.warm, { y: 3.27 }, 1, 2.4);
  b.pop();
  // cửa sổ tròn
  for (const a of [0.22, 0.78, 2.36, 2.92]) {
    b.push({ x: Math.cos(a) * 1.68, y: 0.98, z: Math.sin(a) * 1.7 + z0, ry: Q - a });
    b.add(new THREE.TorusGeometry(0.34, 0.06, 8, 32), PAL.goldDark, { z: 0.06 });
    b.addHd(new THREE.CylinderGeometry(0.32, 0.32, 0.06, 28).rotateX(Q), () => C.amber, { z: 0.05 }, 2.1);
    b.box(0.045, 0.64, 0.05, PAL.woodDark, { z: 0.1 });
    b.box(0.64, 0.045, 0.05, PAL.woodDark, { z: 0.1 });
    b.pop();
  }
  // cửa gỗ, ánh đèn hắt ra, mái hiên sọc
  rbox(b, 1.0, 1.2, 0.26, 0.05, PAL.woodDark, { y: 0.62, z: 1.4 }, K.wood);
  b.box(0.66, 0.96, 0.06, 0xffb85a, { y: 0.52, z: 1.53 }, 2.0);
  for (const x of [-0.19, 0.19]) rbox(b, 0.27, 0.86, 0.05, 0.02, PAL.wood, { x, y: 0.5, z: 1.565 }, K.wood);
  b.block(1.2, 0.08, 0.42, PAL.woodDark, { z: 1.72 });
  for (let i = 0; i < 7; i++) {
    const x = -0.72 + i * 0.24, col = i % 2 ? C.cream : C.red;
    b.push({ x, y: 1.36, z: 1.46, rx: 0.42 });
    b.addHd(boxAt(0.24, 0.035, 0.72, 0.005), () => col, { z: 0.36 }, 0, K.cloth);
    b.addHd(new THREE.CylinderGeometry(0.12, 0.12, 0.03, 16).rotateX(Q), () => col, { y: -0.05, z: 0.72 }, 0, K.cloth);
    b.pop();
  }
  // bàn thùng ngoài sân, thùng rượu nằm
  const barrel = (p: Place): void => {
    b.push(p);
    b.addHd(lathe([[0, 0], [0.2, 0], [0.26, 0.14], [0.27, 0.25], [0.26, 0.36], [0.2, 0.5], [0, 0.5]], 20), () => PAL.wood, {}, 0, K.wood);
    for (const y of [0.08, 0.38]) b.cyl(0.255, 0.245, 0.04, 20, PAL.iron, { y });
    b.pop();
  };
  for (const [x, z] of L >= 3 ? [[1.55, 1.25], [0.95, 1.95]] : [[1.5, 1.35]]) {
    b.cyl(0.1, 0.18, 0.5, 14, PAL.iron, { x, z });
    b.cyl(0.4, 0.4, 0.07, 24, PAL.woodLight, { x, y: 0.5, z });
    b.cyl(0.07, 0.06, 0.15, 10, C.amber, { x: x! - 0.12, y: 0.57, z: z! + 0.05 }, 1.9);
    b.cyl(0.07, 0.06, 0.15, 10, C.cyan, { x: x! + 0.14, y: 0.57, z: z! - 0.04 }, 1.9);
  }
  barrel({ x: -1.35, z: 1.45 });
  barrel({ x: -1.0, z: 1.85 });
  barrel({ x: -1.2, y: 0.5, z: 1.62, s: 0.9 });
  // biển cốc rượu nê-ông trên cột
  b.beam([-1.95, 0, 0.75], [-1.95, 3.35, 0.75], 0.06, PAL.iron);
  b.beam([-1.95, 3.2, 0.75], [-1.2, 3.2, 0.95], 0.035, PAL.iron);
  const n = new Builder(K.metal, 0.5, false);
  rbox(n, 1.26, 1.3, 0.1, 0.05, 0x1a1530, {}, K.metal);
  for (const [x, y, w, h] of [[-0.44, -0.08, 0.06, 0.76], [0.24, -0.08, 0.06, 0.76], [-0.1, -0.46, 0.74, 0.06]] as const) n.box(w, h, 0.07, C.amber, { x, y, z: 0.08 }, 2.8);
  n.box(0.52, 0.54, 0.03, 0xff9a2a, { x: -0.1, y: -0.12, z: 0.06 }, 1.5);
  n.add(new THREE.TorusGeometry(0.2, 0.035, 8, 24, Math.PI), C.amber, { x: 0.27, y: -0.08, z: 0.08, rz: -Q }, 2.8);
  for (const [x, y, r] of [[-0.4, 0.34, 0.12], [-0.2, 0.42, 0.15], [0.03, 0.4, 0.14], [0.22, 0.33, 0.11]] as const) n.ico(r, 0xffffff, { x, y, z: 0.07, sz: 0.4 }, 1, 2.4);
  const sign = mesh(n);
  sign.position.set(-1.35, 2.72, 1.0);
  return part(b, (t) => sign.rotation.set(0, 0.12, Math.sin(t * 1.3) * 0.03), sign);
}

// ---------------- phi hành đoàn đi lại ----------------

function crewMesh(paths: [V3, V3][]): { mesh: THREE.InstancedMesh; anim: (t: number) => void } {
  const b = new Builder(K.paint, 0.5);
  b.addHd(new THREE.CapsuleGeometry(0.1, 0.13, 3, 8), () => 0xe8ecf4, { y: 0.24 }, 0, K.rough);
  for (const s of [-1, 1]) {
    b.cyl(0.045, 0.05, 0.14, 8, 0xc8d0de, { x: s * 0.055 });
    b.beam([s * 0.11, 0.3, 0], [s * 0.15, 0.16, 0.03], 0.034, 0xe8ecf4);
  }
  b.addHd(new THREE.SphereGeometry(0.105, 12, 8), () => 0xf4f6fa, { y: 0.44 }, 0, K.paint);
  b.addHd(new THREE.SphereGeometry(0.085, 10, 7), () => 0xffb040, { y: 0.44, z: 0.042, sy: 0.75 }, 0, K.canopy);
  b.box(0.14, 0.18, 0.08, C.red, { y: 0.27, z: -0.11 });
  const m = new THREE.InstancedMesh(b.build()!, litMaterial(), paths.length), M = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
  m.castShadow = true;
  m.frustumCulled = false;
  const anim = (t: number): void => {
    paths.forEach(([a, c], i) => {
      const L = Math.hypot(c[0] - a[0], c[2] - a[2]), T = L / 0.55, u = (((t * 0.55 + i * 3.7) / L) % 2 + 2) % 2, k = u < 1 ? u : 2 - u;
      p.set(a[0] + (c[0] - a[0]) * k, a[1] + (c[1] - a[1]) * k + Math.abs(Math.sin(t * 7 + i)) * 0.035, a[2] + (c[2] - a[2]) * k);
      q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, Math.atan2(c[0] - a[0], c[2] - a[2]) + (u < 1 ? 0 : Math.PI));
      m.setMatrixAt(i, M.compose(p, q, one));
      void T;
    });
    m.instanceMatrix.needsUpdate = true;
  };
  anim(0);
  return { mesh: m, anim };
}

// ---------------- ghép trạm ----------------

export interface Emitter {
  x: number;
  y: number;
  z: number;
}

export interface BaseModel extends IslandModel {
  /** Miệng ống khói (toạ độ cục bộ): lửa, khói, tàn lửa. */
  emitters: Emitter[];
}

/** Mặt đất, bãi, lối đi, đồ rải, đầu lâu, phi hành đoàn: không đổi theo cấp công trình. */
function grounds(): Part {
  const g = new THREE.Group(), ground = new Builder(K.rock, 1.2), b = new Builder(K.paint, 1.7), P = SPOTS, spots = Object.values(P);
  // mặt đất: phẳng quanh bãi, lối đi
  const links = [["lighthouse", "forge"], ["forge", "vault"], ["shipyard", "market"], ["market", "tavern"], ["lighthouse", "shipyard"], ["forge", "market"], ["vault", "tavern"]] as const;
  const flats: Flat[] = spots.map(([x, z]) => ({ x, z, r: PAD * 1.1 }));
  for (const [a, c] of links) for (let i = 1; i < 6; i++) flats.push({ x: P[a][0] + ((P[c][0] - P[a][0]) * i) / 6, z: P[a][1] + ((P[c][1] - P[a][1]) * i) / 6, r: 0.62 });
  const craters: Flat[] = [[-10.6, 1.0, 0.85], [-3.3, 0.1, 0.62], [3.4, 5.9, 0.7], [10.7, -2.6, 0.8], [3.3, 0.0, 0.5], [-9.6, 4.6, 0.55], [-2.6, 6.3, 0.5], [10.6, 1.6, 0.45], [-3.6, -5.6, 0.55]].map(([x, z, r]) => ({ x: x!, z: z!, r: r! }));
  const wallAt = asteroid(ground, flats, craters, 5);
  for (const [x, z] of spots) pad(b, x, z);
  for (const [a, c] of links) {
    const [x0, z0] = P[a], [x1, z1] = P[c], l = Math.hypot(x1 - x0, z1 - z0), ux = (x1 - x0) / l, uz = (z1 - z0) / l;
    walkway(b, x0 + ux * PAD, z0 + uz * PAD, x1 - ux * PAD, z1 - uz * PAD);
  }
  // đầu lâu khổng lồ trên gò đá phía sau
  rocks(ground, [[-2.1, -7.2, 1.25, 3], [2.2, -7.3, 1.35, 4], [-3.8, -7.1, 0.85, 5], [4.0, -7.0, 0.95, 6], [0, -7.9, 1.6, 8], [-11.9, -1.4, 0.5, 11], [12.2, 0.6, 0.55, 12], [-11.4, 3.6, 0.3, 13], [10.5, 5.5, 0.34, 14], [-4.3, 7.2, 0.3, 15], [2.6, 7.5, 0.22, 16], [-3.4, 0.3, 0.2, 21], [3.7, -0.4, 0.26, 22], [9.9, 2.0, 0.2, 23]]);
  // tinh thể, thùng hàng, cột đèn
  crystals(b, 1, -11.4, -1.9, 1.25, 0x5ff0ff, 0x2ab4d8);
  crystals(b, 2, 10.9, -4.2, 1.2, 0xc07aff, 0x8a5ae8);
  crystals(b, 3, -10.4, 4.6, 0.85, 0xc07aff, 0x8a5ae8, 5);
  crystals(b, 4, 3.6, 7.0, 0.7, 0x5ff0ff, 0x2ab4d8, 4);
  crystals(b, 5, -3.4, 6.2, 0.45, 0xff7ad0, 0xc07aff, 4);
  for (const [x, z, c, ry, y] of [[10.8, 0.0, 0xd8762e, 0.25, 0], [11.8, -0.5, 0x2f8f8a, 0.2, 0], [11.3, -0.2, 0x3e5f9a, 0.45, 0.84], [-10.8, -4.3, 0xc9a23a, -0.3, 0], [-9.9, -5.0, 0x8a3a3a, -0.25, 0]] as const) container(b, { x, y: TOP + y, z, ry }, c);
  for (const [x, z, h] of [[-3.4, -4.7, 1.5], [3.4, -4.7, 1.5], [-3.4, 2.2, 1.3], [3.4, 2.2, 1.3], [-9.9, 0.2, 1.4], [9.8, 0.7, 1.4], [-3.5, 5.1, 1.2], [3.5, 5.2, 1.2]] as V3[]) lampPost(b, x, z, h);
  // cột ăng-ten đèn đỏ ở mép
  for (const [x, z, h] of [[-8.6, -6.5, 2.6], [8.8, -6.5, 2.3]] as V3[]) {
    b.cyl(0.05, 0.09, h, 8, PAL.iron, { x, y: TOP - 0.1, z });
    for (const y of [0.6, 0.78]) b.box(0.6, 0.04, 0.04, PAL.iron, { x, y: TOP + h * y, z });
    b.ico(0.09, PAL.engineFoe, { x, y: TOP + h, z }, 1, 2.6);
  }
  for (const [kind, x, z, s, ry] of [["chest", 4.5, 6.2, 1.5, 0.4], ["crate", 5.2, 6.6, 1.3, 0], ["ironbox", -4.7, 6.5, 1.4, 0.3], ["crate", -5.4, 6.7, 1.2, 0]] as const) {
    b.push({ x, y: TOP, z, s, ry });
    lootHd(b, kind);
    b.pop();
  }
  // cửa sổ khoét trong vách phía trước, hai hàng so le
  const r = rng(12);
  for (let i = 0; i < 36; i++) {
    if (i % 6 === 5) continue;
    b.push(wallAt(0.42 + (i / 35) * (Math.PI - 0.84), TOP - (i % 2 ? 1.0 : 1.75)));
    b.box(0.5, 0.32, 0.12, PAL.ironDark);
    b.box(0.38, 0.2, 0.15, r() < 0.22 ? C.cyan : C.warm, {}, 1.9);
    b.pop();
  }
  g.add(mesh(ground), mesh(b));
  const sk = new Builder(K.bone, 0.8);
  skullHd(sk, { x: 0, y: TOP + 0.5, z: -7.1 }, 1.34, 0x7affc8, false);
  g.add(mesh(sk));

  const y = TOP + 0.17, [zb, zf] = [P.forge[1], P.market[1]], crew = crewMesh([
    [[-4.3, y, zb - 0.1], [-2.5, y, zb]], [[2.5, y, zb + 0.2], [4.3, y, zb - 0.1]], [[-4.3, y, zf + 0.1], [-2.5, y, zf - 0.1]], [[2.5, y, zf + 0.1], [4.3, y, zf - 0.1]], [[0.1, y, -0.9], [-0.1, y, 0.9]], [[6.9, y, -0.9], [6.7, y, 0.9]], [[-9.7, TOP + 0.02, 1.8], [-9.2, TOP + 0.02, -0.9]], [[1.4, TOP + 0.02, 6.8], [-1.6, TOP + 0.02, 7.0]],
  ]);
  g.add(crew.mesh);
  return { group: g, anim: crew.anim };
}

type SpotId = keyof typeof SPOTS;
/** Dáng công trình theo cấp: nhiều cấp trông giống nhau thì chung một số. */
const LOOKS: Record<SpotId, { lv: (h: HomeLevels) => number; make: (lv: number) => Part }> = {
  lighthouse: { lv: (h) => Math.min(1, h.lighthouse ?? 0), make: observatory },
  forge: { lv: (h) => Math.min(3, h.forge ?? 1), make: forge },
  vault: { lv: () => 0, make: vault },
  shipyard: { lv: () => 0, make: shipyard },
  market: { lv: () => 0, make: market },
  tavern: { lv: (h) => ((h.tavern ?? 1) >= 3 ? 3 : 1), make: tavern },
};
// giữ lại giữa các lần dựng cảnh: về trạm sau mỗi trận không phải dựng lại, nâng cấp nhà nào chỉ dựng nhà đó
const kept = new Map<string, { lv: number; part: Part }>();

function keep(id: string, lv: number, make: () => Part): Part {
  const old = kept.get(id);
  if (old?.lv === lv) return old.part;
  old?.part.group.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
  const part = make();
  part.group.traverse((o) => {
    const q = (o as THREE.Mesh).geometry;
    if (q) q.userData.keep = true;
  });
  kept.set(id, { lv, part });
  return part;
}

export function makeHomeBase(at: { x: number; z: number }, home: HomeLevels): BaseModel {
  const g = new THREE.Group(), P = SPOTS, parts = [keep("ground", 0, grounds)], fl = LOOKS.forge.lv(home), [fx, fz] = P.forge;
  g.position.set(at.x, 0, at.z);
  g.add(parts[0]!.group);
  for (const id of Object.keys(P) as SpotId[]) {
    const lv = LOOKS[id].lv(home), p = keep(id, lv, () => LOOKS[id].make(lv));
    p.group.position.set(P[id][0], TOP + 0.2, P[id][1]);
    p.group.scale.setScalar(S);
    g.add(p.group);
    parts.push(p);
  }
  const emitters: Emitter[] = [{ x: fx + 0.95 * S, y: TOP + 3.3, z: fz - 0.85 * S }];
  if (fl >= 2) emitters.push({ x: fx + 0.12 * S, y: TOP + 2.9, z: fz - 0.85 * S });

  // toạ độ cho giao diện: chân (mép trước bãi), nóc, bề ngang
  const tops: Record<keyof typeof P, number> = { lighthouse: 3.6, forge: 3.6, vault: 4.1, shipyard: 3.4, market: 3.8, tavern: 3.4 };
  const model: BaseModel = {
    group: g, setChests: () => {}, setGold: () => {}, emitters,
    anchors: Object.fromEntries(Object.entries(P).map(([id, [x, z]]) => [id, [x, z + PAD * 0.72, TOP + tops[id as keyof typeof P] * S, PAD * 2.1, TOP]])) as unknown as IslandModel["anchors"],
    update: (t) => parts.forEach((p) => p.anim?.(t)),
  };
  let level = -1, pile: THREE.Mesh | null = null;
  model.setGold = (gold) => {
    const L = gold <= 0 ? 0 : Math.min(8, 1 + Math.floor(Math.log2(1 + gold / 400)));
    if (L === level) return;
    level = L;
    if (pile) {
      g.remove(pile);
      pile.geometry.dispose();
    }
    pile = goldPile(L);
    if (!pile) return;
    pile.position.set(P.vault[0] + 0.98 * S, TOP + 0.21, P.vault[1] + 1.62 * S);
    pile.scale.setScalar(S);
    g.add(pile);
  };
  return model;
}
