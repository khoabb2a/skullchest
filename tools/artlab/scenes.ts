import * as THREE from "three";
import { SKINS } from "../../src/data/meta";
import { Builder, rng } from "../../src/render/builder";
import { makeIsland, skullRock } from "../../src/render/islands";
import { makeKrakenHead, makeTentacle } from "../../src/render/monsters";
import { lootInto } from "../../src/render/ships";
import { CHAPTER_MAPS, FLY, HOME_BUILDINGS, LANE_SEED, lanes, onCurve, WORLD_LANES } from "../../src/ui/maps";
import * as K from "./models";
import { blackHole, hex, Layer, planet, rand, smooth, space, type Cloud } from "./paint";
import { Studio, trim, type Cam } from "./studio";

export interface Out {
  url: string;
  w: number;
  h: number;
  /** Miệng động cơ trên tranh tàu ở Xưởng (ghi vào src/ui/shipAnchors.ts). */
  meta?: unknown;
  /** Toạ độ cho cảnh động (ghi vào src/ui/live/sceneMeta.ts): góc đặt lớp, đèn, miệng động cơ... */
  scene?: unknown;
}
const out = (L: Layer, meta?: unknown, scene?: unknown): Out => ({ url: L.url(), w: L.w, h: L.h, meta, scene });
const r1 = (n: number): number => +n.toFixed(1);
const S = new Studio();

const NAVY = [0x070a1e, 0x0a1030, 0x0e1640, 0x141e52];

// ---------------- trạm nhà ----------------

/** Camera chung của trạm nhà và sáu công trình (cùng tỉ lệ pixel nên đặt lên khớp nét). */
const HOME_W = 615, HOME_H = 283;
const HOME_CAM: Cam = { pitch: 42, yaw: 0, width: 46, at: [0, 0, 0] };
const PPU = HOME_W / HOME_CAM.width;

function buildings(): Record<string, Out> {
  const r: Record<string, Out> = {};
  for (const [name, f] of [["b-lighthouse", K.observatory], ["b-forge", K.forgeB], ["b-vault", K.vault], ["b-shipyard", K.shipyard], ["b-market", K.market], ["b-tavern", K.tavern]] as const) {
    const w = 110, h = 120;
    const L = S.shot([f()], { pitch: 38, yaw: 0, width: w / PPU, at: [0, 1.6, 0] }, w, h, { lamps: 1, hemi: 1.15 });
    r[name] = out(trim(L).L);
  }
  return r;
}

/** Thân thiên thạch của trạm: mặt phẳng phủ bụi, sườn vách nhiều tầng thu lại phía dưới. */
function asteroidBase(b: Builder, rx: number, rz: number, seed: number): (th: number) => number {
  const rnd = rand(seed), ph = [rnd() * 6, rnd() * 6, rnd() * 6];
  const R = (th: number): number => 1 + 0.05 * Math.sin(3 * th + ph[0]!) + 0.045 * Math.sin(5 * th + ph[1]!) + 0.025 * Math.sin(9 * th + ph[2]!);
  const seg = 72;
  const rings = [[0.985, 0], [1.0, -0.35], [1.0, -1.5], [0.95, -1.7], [0.94, -3.0], [0.86, -3.3], [0.8, -4.7], [0.62, -5.2], [0.46, -6.6], [0.16, -7.4]] as const;
  const cols = [0xa99bd0, 0x8d7fb8, 0x54497c, 0x6e6298, 0x463c6c, 0x5c5186, 0x3a315c, 0x4a4072, 0x2e2750];
  const P = (i: number, k: number, y: number, j: number): number[] => {
    const th = (i / seg) * K.TAU, q = R(th) * k * (1 + (rng(seed + (i % seg) * 31 + j * 977)() - 0.5) * (j > 1 ? 0.06 : 0.0));
    return [Math.cos(th) * rx * q, y, Math.sin(th) * rz * q];
  };
  for (let j = 0; j + 1 < rings.length; j++)
    for (let i = 0; i < seg; i++) {
      const [k0, y0] = rings[j]!, [k1, y1] = rings[j + 1]!;
      const v = rng(seed + i * 13 + j * 101)();
      const c = v < 0.16 ? cols[Math.min(cols.length - 1, j + 1)]! : cols[j]!;
      b.quad(P(i + 1, k0, y0, j), P(i, k0, y0, j), P(i, k1, y1, j + 1), P(i + 1, k1, y1, j + 1), c);
    }
  // mặt trên: quạt tam giác, đốm đất sáng tối
  for (let i = 0; i < seg; i++) b.tri([0, 0, 0], P(i + 1, 0.985, 0, 0), P(i, 0.985, 0, 0), 0x9a8cc4);
  return R;
}

function home(): Record<string, Out> {
  const W = HOME_W, H = HOME_H;
  const L = space(W, H, {
    seed: 11, base: NAVY, baseMask: (u, v) => 0.35 + 0.4 * smooth(0.9, 0.1, v) * smooth(1, 0.2, u), stars: 30,
    clouds: [
      { ramp: [0x1c1a56, 0x2c2470, 0x40308c, 0x5a3ea6], scale: 150, seed: 31, thr: 0.5, gain: 3.2, warp: 1.4, mask: (u, v) => smooth(0.75, 0.05, u + v * 0.35) },
      { ramp: [0x123a5e, 0x175472, 0x1f7488], scale: 130, seed: 47, thr: 0.53, gain: 3.2, warp: 1.2, mask: (u, v) => smooth(0.45, 1.0, u - v * 0.1) },
      { ramp: [0x4a2468, 0x6e3084, 0x9a4496], scale: 90, seed: 77, thr: 0.6, gain: 3.6, warp: 1.6, mask: (u, v) => smooth(0.7, 0.1, u + v * 0.5) },
    ],
  });
  planet(L, 548, 40, 46, { a: [0x1a2c5a, 0x26508a, 0x3a86b4, 0x74c8d8, 0xc8f4f0], b: [0x20315e, 0x3e62a0, 0x6aa0cc, 0xb4e0ea], seed: 5, scale: 1.8, bands: true, ring: { ramp: [0x2a2c5c, 0x5a5a94, 0x9a92c0, 0xe0d2e0], r0: 1.35, r1: 2.0, tilt: 0.3, rot: -0.35 }, halo: 0x2a6aa8 });
  planet(L, 60, 236, 17, { a: [0x3a1c30, 0x6e3040, 0xa85448, 0xe09a68], seed: 9, scale: 2.4, halo: 0x6a2a4a });

  const b = new Builder();
  const cz = -1.1, rx = 17.8, rz = 10.0;
  b.push({ z: cz });
  const R = asteroidBase(b, rx, rz, 21);
  const rnd = rand(99);
  const inside = (x: number, z: number, k: number): boolean => Math.hypot(x / rx, z / rz) < R(Math.atan2(z / rz, x / rx)) * k;
  // bãi đáp ở đúng toạ độ sáu công trình
  const pads = HOME_BUILDINGS.map((B) => {
    const [x, z] = S.ground(HOME_CAM, W, H, (B.x / 100) * W, (B.y / 100) * H - 15, 0);
    return [x, z - cz] as const;
  });
  // đốm đất, hố va chạm
  for (let i = 0; i < 90; i++) {
    const x = (rnd() - 0.5) * 2 * rx, z = (rnd() - 0.5) * 2 * rz;
    if (!inside(x, z, 0.9)) continue;
    const r = 0.35 + rnd() * 1.1, c = rnd() < 0.5 ? 0x8a7cb4 : 0xaa9cd2;
    b.cyl(r, r, 0.03, 9, c, { x, y: 0.0, z, sz: 0.8 });
    if (i % 7 === 0) {
      b.cyl(r * 0.7, r * 0.7, 0.05, 9, 0xb8aade, { x, y: 0.02, z });
      b.cyl(r * 0.52, r * 0.52, 0.05, 9, 0x5e5288, { x, y: 0.035, z });
    }
  }
  // lối đi nối các bãi
  const [p1, p2, p3, p4, p5, p6] = pads as unknown as [number, number][];
  for (const [a, c] of [[p1, p2], [p2, p3], [p4, p5], [p5, p6], [p1, p4], [p2, p5], [p3, p6]] as const) K.walkway(b, a![0], a![1], c![0], c![1], 1.0);
  K.walkway(b, p6![0], p6![1], 17.2, 3.4, 1.0);
  for (const [x, z] of pads) K.pad(b, x, z, 2.75);
  // đầu lâu khổng lồ ở mép sau
  skullRock(b, { x: 0, y: -0.6, z: -8.6, s: 1.75 });
  for (const [x, z, s, sd] of [[-2.9, -9.0, 1.35, 3], [3.0, -9.1, 1.5, 4], [-4.7, -8.6, 0.95, 5], [4.9, -8.6, 1.05, 6]] as const) K.rock(b, sd, x, 0.3, z, s, [0xb8aade, 0x8d7fb8, 0x54497c]);
  // tinh thể, container, cột ăng-ten rải quanh mép
  K.crystals(b, 1, -14.6, 0, -1.2, 1.7, 0x5ff0ff, 0x2a9ac8);
  K.crystals(b, 2, 13.6, 0, -5.2, 1.5, 0xc07aff, 0x7a48c8);
  K.crystals(b, 3, -12.0, 0, 6.6, 1.2, 0xc07aff, 0x7a48c8, 4);
  K.crystals(b, 4, 3.4, 0, 9.4, 0.9, 0x5ff0ff, 0x2a9ac8, 3);
  for (const [x, z, c, ry] of [[-12.4, 2.2, 0xd8762e, 0.2], [-13.7, 3.0, 0x2f8f8a, 0.15], [-12.9, 3.7, 0x3e5f9a, 0.25], [13.2, 0.2, 0xc9a23a, -0.3], [14.4, -0.6, 0x8a3a3a, -0.25]] as const) {
    b.block(1.15, 0.85, 1.9, c, { x, y: 0, z, ry });
    for (const k of [-0.6, 0, 0.6]) b.block(1.2, 0.87, 0.1, 0x262b3c, { x: x + Math.sin(ry) * k, y: 0, z: z + Math.cos(ry) * k, ry });
  }
  b.block(1.15, 0.8, 1.9, 0x9a92b8, { x: -13.0, y: 0.87, z: 2.7, ry: 0.35 });
  for (const [x, z, h] of [[-9.4, -8.2, 3.4], [9.6, -8.0, 3.0], [11.8, 6.4, 2.4], [-7.6, 9.0, 2.0]] as const) {
    b.cyl(0.07, 0.12, h, 5, 0x3c4356, { x, z });
    b.box(0.9, 0.06, 0.06, 0x5c6478, { x, y: h * 0.8, z });
    b.box(0.2, 0.2, 0.2, 0xff5a5a, { x, y: h, z }, 2.2);
  }
  lootInto(b, "chest", { x: 6.9, y: 0, z: 8.4, s: 1.8, ry: 0.4 });
  lootInto(b, "crate", { x: 8.2, y: 0, z: 8.0, s: 1.7, ry: -0.2 });
  // đèn và cửa sổ khoét trong vách phía trước
  for (let i = 0; i < 26; i++) {
    const th = 0.25 + (i / 25) * (Math.PI - 0.5), k = R(th) * 0.985;
    if (i % 4 === 3) continue;
    b.box(0.42, 0.3, 0.2, i % 5 === 0 ? 0x5ff0ff : 0xffcf7a, { x: Math.cos(th) * rx * k, y: -0.75, z: Math.sin(th) * rz * k, ry: Math.PI / 2 - th }, 1.7);
  }
  // động cơ giữ quỹ đạo dưới bụng
  for (const [x, z] of [[-6.8, 5.6], [0, 6.9], [6.8, 5.6]] as const) {
    b.cyl(0.85, 1.05, 1.3, 10, 0x3c4356, { x, y: -6.0, z });
    b.cyl(0.8, 0.8, 0.1, 10, 0x5ff0ff, { x, y: -6.05, z }, 2.3);
  }
  // vòng cập cảng bên phải
  b.push({ x: 20.2, y: 0.6, z: 3.6, ry: 1.25 });
  b.add(new THREE.TorusGeometry(2.5, 0.28, 8, 26), 0x767e94);
  b.add(new THREE.TorusGeometry(2.5, 0.12, 5, 26), 0x5ff0ff, { z: 0.22 }, 1.9);
  for (let i = 0; i < 8; i++) b.box(0.42, 0.42, 0.7, i % 2 ? 0xe0a83c : 0x3c4356, { x: Math.cos((i / 8) * K.TAU) * 2.5, y: Math.sin((i / 8) * K.TAU) * 2.5 });
  b.pop();
  b.pop();
  const at = (x: number, y: number, z: number): [number, number] => S.project(HOME_CAM, W, H, [x, y, z + cz]).map(r1) as [number, number];
  // toạ độ cho cảnh động: đèn đỏ trên cột, cửa sổ trong vách, miệng động cơ dưới bụng, tâm vòng cập cảng
  const scene = {
    lamps: ([[-9.4, -8.2, 3.4], [9.6, -8.0, 3.0], [11.8, 6.4, 2.4], [-7.6, 9.0, 2.0]] as const).map(([x, z, hh]) => at(x, hh + 0.1, z)),
    windows: Array.from({ length: 26 }, (_, i) => i).filter((i) => i % 4 !== 3).map((i) => {
      const th = 0.25 + (i / 25) * (Math.PI - 0.5), k = R(th) * 0.985;
      return at(Math.cos(th) * rx * k, -0.6, Math.sin(th) * rz * k);
    }),
    jets: ([[-6.8, 5.6], [0, 6.9], [6.8, 5.6]] as const).map(([x, z]) => at(x, -6.1, z)),
    ring: at(20.2, 0.6, 3.6),
  };
  const station = S.shot([K.mesh(b)], HOME_CAM, W, H, { lamps: 1, shadow: 26, hemi: 1.1 });
  // hai lớp: trời sao (đứng yên) và trạm (bập bềnh); tàu, lửa động cơ, thiên thạch trôi do cảnh động vẽ (src/ui/live/home.ts)
  return { "home-sky": out(L), home: out(station, undefined, scene) };
}

// ---------------- phi thuyền ở Xưởng ----------------

/** Khung chụp từng tàu: bề ngang khung, độ cao ngắm, góc quay; flip = lật ngang (Thuyền Mành quay trái để thấy mặt buồm rồi lật lại). */
const SHIP_SHOT: Record<string, { width: number; y: number; yaw: number; flip?: boolean }> = {
  sloop: { width: 4.7, y: 0.25, yaw: 1.02 },
  brig: { width: 5.2, y: 0.25, yaw: 1.02 },
  frigate: { width: 5.7, y: 0.25, yaw: 1.05 },
  junk: { width: 5.4, y: 0.95, yaw: -0.98, flip: true },
};

function ships(): Record<string, Out> {
  const r: Record<string, Out> = {};
  const W = 176, H = 116;
  const shot = (name: string, id: string, tier: number, skin: string, branch = ""): void => {
    const C = { ...SHIP_SHOT[id]! };
    if (branch) C.width *= id === "frigate" && branch === "b" ? 1.2 : 1.1;
    const cam: Cam = { pitch: 33, yaw: 0, width: C.width, at: [0, C.y, 0] };
    const g = K.playerShip(id, tier, skin, undefined, branch);
    g.rotation.y = C.yaw;
    let L = S.shot([g], cam, W, H, { lamps: 1, hemi: 1.25 });
    const c = Math.cos(C.yaw), s = Math.sin(C.yaw);
    const eng = K.engineMounts(branch ? `${id}${branch.toUpperCase()}` : id).map((e) => {
      const at = (z: number): [number, number] => S.project(cam, W, H, [e.x * c + z * s, e.y, -e.x * s + z * c]);
      const a = at(e.z), d = at(e.z - 1);
      const x = C.flip ? W - a[0] : a[0], dx = (d[0] - a[0]) * (C.flip ? -1 : 1);
      return [+x.toFixed(1), +a[1].toFixed(1), +((e.r * W) / C.width).toFixed(1), +dx.toFixed(2), +(d[1] - a[1]).toFixed(2)];
    });
    if (C.flip) {
      const F = new Layer(W, H);
      L.each((x, y) => {
        const k = (y * W + x) * 4;
        if (L.d[k + 3]) F.px(W - 1 - x, y, [L.d[k]!, L.d[k + 1]!, L.d[k + 2]!]);
      });
      L = F;
    }
    r[name] = out(L, eng);
  };
  for (const id of ["sloop", "brig", "frigate", "junk"]) {
    for (let t = 1; t <= 4; t++) shot(`ship-${id}-${t}`, id, t, "base");
    for (const sk of SKINS) if (sk.id !== "base") shot(`ship-${id}-${sk.id}`, id, 4, sk.id);
    // tàu tiến hóa: mỗi hướng một dáng, đủ mọi trang phục
    for (const br of ["a", "b"]) for (const sk of SKINS) shot(`ship-${id}${br.toUpperCase()}-${sk.id}`, id, 5, sk.id, br);
  }
  return r;
}

// ---------------- tinh đồ ----------------

const ROCK: [number, number, number] = [0x9a90bc, 0x6a6092, 0x40386a];

function world(): Record<string, Out> {
  const W = 591, H = 295;
  const at = (cx: number, cy: number, r0: number, r1: number) => (u: number, v: number): number => smooth(r1, r0, Math.hypot((u - cx) * 2, v - cy));
  const L = space(W, H, {
    seed: 3, base: [0x060919, 0x090e2a, 0x0c1438, 0x111b48], stars: 34,
    baseMask: (u, v) => 0.3 + 0.35 * fnoise(u * 3, v * 2),
    clouds: [
      { ramp: [0x141c4c, 0x1c2660, 0x263274], scale: 190, seed: 8, thr: 0.5, gain: 2.6, warp: 1.8 },
      // vùng 2: tinh vân bão điện tím
      { ramp: [0x2a1a5c, 0x43257e, 0x6433a2, 0x8a4cc4, 0xb478e0], scale: 74, seed: 22, thr: 0.34, gain: 2.3, warp: 1.8, mask: at(0.32, 0.25, 0.05, 0.36) },
      // vùng 3: bụi đỏ
      { ramp: [0x3a1230, 0x5e1a3c, 0x8a2646, 0xb83c50], scale: 66, seed: 35, thr: 0.38, gain: 2.3, warp: 1.6, mask: at(0.44, 0.75, 0.05, 0.32) },
      // vùng 4: sương băng
      { ramp: [0x12365c, 0x1c527e, 0x2f78a2], scale: 80, seed: 52, thr: 0.42, gain: 2.2, warp: 1.2, mask: at(0.73, 0.2, 0.08, 0.42) },
      // vùng 5: khói lửa
      { ramp: [0x33141e, 0x54201e, 0x7c3420], scale: 60, seed: 61, thr: 0.42, gain: 2.3, warp: 1.4, mask: at(0.69, 0.6, 0.04, 0.3) },
      // vùng 1: bụi xanh nhạt
      { ramp: [0x123a4e, 0x1a5466, 0x26707c], scale: 70, seed: 71, thr: 0.45, gain: 2.0, warp: 1.4, mask: at(0.14, 0.65, 0.05, 0.36) },
    ],
  });
  const X = (p: number): number => (p / 100) * W, Y = (p: number): number => (p / 100) * H;
  // tinh lộ nối sáu vùng
  for (const C of WORLD_LANES)
    for (let k = 4, n = 60; k < n - 4; k += 2) {
      const [x, y] = onCurve(C, k / n);
      L.px(X(x), Y(y), hex(0x8fd8ff));
      L.px(X(x) + 1, Y(y), hex(0x4a8ac0));
    }
  planet(L, X(33), Y(25), 13, { a: [0x2a1a50, 0x4a2e86, 0x7a50c0, 0xb48af0], b: [0x342060, 0x5e3a9c, 0x9468d4], seed: 40, scale: 2.2, bands: true, halo: 0x7a48d0 });
  // 4: hành tinh băng có vành đai
  planet(L, X(73), Y(23), 27, { a: [0x1c3a6a, 0x3a72a6, 0x7ab8d8, 0xc4ecf6, 0xffffff], b: [0x20467a, 0x4a8abc, 0x9ad2e8, 0xe4fbff], seed: 12, scale: 2.6, ring: { ramp: [0x20406c, 0x4a7eae, 0x9acce6, 0xeafcff], r0: 1.3, r1: 1.95, tilt: 0.32, rot: 0.3 }, halo: 0x3a8ac8 });
  // 5: hành tinh dung nham
  planet(L, X(69), Y(61), 25, { a: [0x160c16, 0x2c1620, 0x4a2428, 0x6e3630], b: [0x1e1018, 0x381c22, 0x58302c], seed: 77, scale: 2.4, cracks: [0xb03a18, 0xff7a28, 0xffd86a], halo: 0xd0481c });
  // 6: hố đen dưới một đầu lâu đá khổng lồ, hàm ngậm lấy đĩa bồi tụ
  {
    const sb = new Builder();
    skullRock(sb, { s: 2.9 }, 1, 0x6a5488);
    for (const x of [-0.47, 0.47]) sb.ico(0.42, 0xff9a5a, { x: x * 2.9, y: 4.5, z: 2.95, sz: 0.4 }, 0, 2.1);
    const c6: Cam = { pitch: 14, yaw: 0, width: 59.1, at: [0, 0, 0] };
    const k = S.shot([K.mesh(sb)], c6, W, H, { hemi: 0.7, sun: 1.5, sunCol: 0xffb0c0, from: [-8, -6, 20] });
    L.glow(X(89.5), Y(46), 60, 0x6a2a9a, 0.35);
    L.blit(k, Math.round(X(89.5) - W / 2), Math.round(Y(58) - H / 2));
  }
  blackHole(L, X(89.5), Y(60), 12, 0.36, -0.2, 91, [0x000000, 0x2e1650, 0x6a2a8a, 0xc0508c, 0xff9a5a, 0xffe2a0]);
  // vật thể 3D: vành đai thiên thạch, trạm nhà nhỏ, cụm tinh thể đỏ, băng trôi, trạm hoang
  const cam: Cam = { pitch: 40, yaw: 0, width: 59.1, at: [0, 0, 0] };
  const g = (px: number, py: number): [number, number] => S.ground(cam, W, H, X(px), Y(py), 0);
  const b = new Builder(), r = rand(17);
  const belt = (cx: number, cy: number, rx: number, ry: number, a0: number, a1: number, n: number, pal: [number, number, number], smin: number, smax: number, sd: number): void => {
    for (let i = 0; i < n; i++) {
      const a = a0 + (a1 - a0) * r(), j = 0.86 + r() * 0.28;
      const [x, z] = g(cx + Math.cos(a) * rx * j, cy + Math.sin(a) * ry * j);
      K.rock(b, sd + i, x, (r() - 0.5) * 1.2, z, smin + r() * r() * (smax - smin), pal);
    }
  };
  belt(14, 64, 11, 17, 0, K.TAU, 62, ROCK, 0.25, 1.25, 100);
  belt(73, 22, 15, 15, 0, K.TAU, 26, [0xe4fbff, 0x9ad2e8, 0x4a86b4], 0.2, 0.8, 200);
  belt(69, 61, 9, 16, 0, K.TAU, 16, [0x6e3630, 0x3c1c22, 0x200e16], 0.2, 0.6, 300);
  // trạm nhà
  {
    const [x, z] = g(14, 65);
    K.rock(b, 7, x, -0.6, z, 3.0, [0xa99bd0, 0x7a6ea8, 0x4a4072], 0.55);
    skullRock(b, { x, y: 0.5, z, s: 1.15 });
    K.pad(b, x - 2.1, z + 1.2, 0.9, 0.35);
    K.pad(b, x + 2.1, z + 1.2, 0.9, 0.35);
  }
  // tinh thể đỏ
  for (const [px, py, s, sd] of [[44, 77, 2.6, 1], [39.5, 73, 1.6, 2], [48.5, 72, 1.8, 3], [41.5, 83, 1.4, 4], [47.5, 84, 1.7, 5], [36, 80, 1.1, 6], [52, 79, 1.2, 7]] as const) {
    const [x, z] = g(px, py);
    K.rock(b, 400 + sd, x, -0.3, z, s * 0.62, [0x6e3044, 0x4a2034, 0x2c1222], 0.5);
    K.crystals(b, 410 + sd, x, 0, z, s, 0xff5a6a, 0xb02a48, 6);
  }
  const wreck = K.foeShip("navy_patrol");
  {
    const [x, z] = g(26, 33);
    wreck.position.set(x, 0, z);
    wreck.rotation.set(0.3, 0.8, 0.5);
    wreck.scale.multiplyScalar(0.8);
  }
  L.blit(S.shot([K.mesh(b), wreck], cam, W, H, { lamps: 1, hemi: 1.1, shadow: 34 }));
  for (const [px, py] of [[44, 74], [39.5, 71], [48.5, 70]] as const) L.glow(X(px), Y(py), 26, 0xff3a5a, 0.35);
  L.glow(X(69), Y(61), 40, 0xff5a1c, 0.2);
  return { world: out(L) };
}
const fnoise = (x: number, y: number): number => (Math.sin(x * 2.1 + 1) * Math.cos(y * 3.3) + 1) / 2;

// ---------------- bản đồ chương ----------------

interface Region {
  seed: number;
  base: number[];
  clouds: Cloud[];
  back: (L: Layer) => void;
  rock: [number, number, number];
  crystal: [number, number];
  /** Chủ đề thiên thể ở các trạm dừng lẻ (theme của makeIsland). */
  themes: number[];
  extra?: (b: Builder, at: (px: number, py: number) => [number, number], objs: THREE.Object3D[]) => void;
  boss: (at: (px: number, py: number) => [number, number]) => { objs: THREE.Object3D[]; glow: number };
  lane: number;
}

const isle = (id: number, theme: number, x: number, z: number, r: number, s: number, fort = false): THREE.Object3D => {
  const g = makeIsland({ id, kind: "treasure", name: "", x: 0, z: 0, r, pa: id * 1.7, pb: id * 2.9, dockAngle: 0.9 + ((id * 37) % 10) / 14, dockX: 0, dockZ: r + 3, chests: 0, maxChests: 0, theme, fort }).group;
  g.position.set(x, -0.6, z);
  g.scale.setScalar(s);
  return g;
};

function region(name: string, chapter: number, R: Region): Record<string, Out> {
  const W = 591, H = 295, nodes = CHAPTER_MAPS[chapter]!.nodes;
  const L = space(W, H, { seed: R.seed, base: R.base, clouds: R.clouds, stars: 26, baseMask: (u, v) => 0.35 + 0.35 * fnoise(u * 2 + R.seed, v * 2) });
  R.back(L);
  const X = (p: number): number => (p / 100) * W, Y = (p: number): number => (p / 100) * H;
  const cam: Cam = { pitch: 40, yaw: 0, width: 50, at: [0, 0, 0] };
  const at = (px: number, py: number): [number, number] => S.ground(cam, W, H, X(px), Y(py), 0);
  // tinh lộ: chấm sáng cong nhẹ nối các trạm (đường cong ở src/ui/maps.ts, cảnh động cho tàu chạy đúng trên đó)
  const lane = hex(R.lane), dim: [number, number, number] = [lane[0] * 0.5, lane[1] * 0.5, lane[2] * 0.6];
  for (const C of lanes(chapter)) {
    const n = Math.round(Math.hypot(X(C[4] - C[0]), Y(C[5] - C[1])) / 5);
    for (let k = 1; k < n; k++) {
      const [px, py] = onCurve(C, k / n), x = Math.round(X(px)), y = Math.round(Y(py));
      for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]] as const) L.px(x + dx, y + dy, dx || dy ? dim : lane);
    }
  }
  const r = rand(LANE_SEED[chapter]! + 3);
  for (let i = 0; i + 1 < nodes.length; i++) r(), r();
  const b = new Builder(), objs: THREE.Object3D[] = [];
  const clear = (px: number, py: number, d: number): boolean => nodes.every((n) => Math.hypot(X(n[0] - px), Y(n[1] - py) * 1.3) > d);
  // thiên thạch rải thành dải chéo
  for (let i = 0; i < 90; i++) {
    const t = r(), px = 100 * t + (r() - 0.5) * 16, py = 50 + 46 * Math.sin(t * 5.2 + R.seed) * (0.5 + r() * 0.6) + (r() - 0.5) * 20;
    if (!clear(px, py, 32)) continue;
    const [x, z] = at(px, py);
    K.rock(b, R.seed * 50 + i, x, (r() - 0.5) * 2, z, 0.18 + r() * r() * 0.95, R.rock);
  }
  nodes.forEach((n, i) => {
    if (i === nodes.length - 1) return;
    const [x, z] = at(n[0], n[1]);
    if (i % 2 === 0) objs.push(isle(chapter * 20 + i, R.themes[(i / 2) % R.themes.length]!, x, z, 6.6, 0.42));
    else {
      // phao dẫn đường: vòng sáng và cột đèn
      b.push({ x, y: 0, z });
      b.add(new THREE.TorusGeometry(1.05, 0.13, 5, 18), 0x767e94, { rx: Math.PI / 2 });
      b.add(new THREE.TorusGeometry(1.05, 0.06, 4, 18), R.lane, { rx: Math.PI / 2, y: 0.12 }, 1.9);
      for (let k = 0; k < 4; k++) b.box(0.3, 0.24, 0.3, 0x3c4356, { x: Math.cos((k * Math.PI) / 2 + 0.6) * 1.05, z: Math.sin((k * Math.PI) / 2 + 0.6) * 1.05 });
      b.pop();
    }
  });
  for (let i = 0; i < 9; i++) {
    const px = 6 + r() * 88, py = 14 + r() * 74;
    if (!clear(px, py, 40)) continue;
    const [x, z] = at(px, py);
    K.rock(b, R.seed * 90 + i, x, -0.4, z, 0.9 + r() * 0.7, R.rock, 0.5);
    K.crystals(b, R.seed * 91 + i, x, 0.1, z, 0.7 + r() * 0.7, R.crystal[0], R.crystal[1], 4);
  }
  R.extra?.(b, at, objs);
  const boss = R.boss(at), bn = nodes[nodes.length - 1]!;
  L.glow(X(bn[0]), Y(bn[1]), 62, boss.glow, 0.45, 0.75);
  L.blit(S.shot([K.mesh(b), ...objs, ...boss.objs], cam, W, H, { lamps: 1, hemi: 1.1, shadow: 30 }));
  return { [name]: out(L) };
}

function regions(): Record<string, Out> {
  const X = (p: number): number => (p / 100) * 591, Y = (p: number): number => (p / 100) * 295;
  return {
    // chương 1: tinh vân ngọc bích
    ...region("region-1-1", 1, {
      seed: 4, base: [0x050c1c, 0x08152c, 0x0b2038, 0x0f2c46], rock: [0x8ea6b4, 0x5e7488, 0x364656], crystal: [0x5fffd0, 0x2a9a8a], themes: [0, 5, 2, 0, 5], lane: 0x9ff6ff,
      clouds: [
        { ramp: [0x0e3a4a, 0x135260, 0x1b7074, 0x2f9a8c, 0x62c8a4], scale: 120, seed: 14, thr: 0.44, gain: 2.4, warp: 2.0, mask: (u, v) => 0.35 + 0.65 * smooth(0.75, 0.1, Math.abs(v - 0.75 + u * 0.55)) },
        { ramp: [0x1c1c56, 0x2c2a72, 0x43388e], scale: 90, seed: 29, thr: 0.54, gain: 2.6, warp: 1.4, mask: (u) => smooth(0.35, 0.95, u) },
      ],
      back: (L) => {
        planet(L, X(8), Y(24), 34, { a: [0x0e2e3a, 0x1a5a5e, 0x2f8f7c, 0x74cc9a, 0xd0f4c0], b: [0x123642, 0x226a6a, 0x4aae92, 0xa4e2b4], seed: 3, scale: 2, halo: 0x2a9a8a });
        planet(L, X(62), Y(17), 11, { a: [0x2a2450, 0x4e4488, 0x8a7cc4, 0xccc0f0], seed: 8, scale: 2 });
      },
      boss: (at) => {
        const m = K.foeShip("mothership"), [x, z] = at(86, 34);
        m.position.set(x, 0, z);
        m.rotation.y = -0.9;
        m.scale.multiplyScalar(0.86);
        return { objs: [m], glow: 0xd02a3a };
      },
    }),
    // chương 2: bãi xác tàu
    ...region("region-1-2", 2, {
      seed: 9, base: [0x080a14, 0x0d1220, 0x131b2c, 0x1a2638], rock: [0x7c8478, 0x545c54, 0x323832], crystal: [0xa8ff7a, 0x4a9a3a], themes: [3, 4, 2, 3, 4], lane: 0xb8e8a0,
      clouds: [
        { ramp: [0x18281e, 0x223a28, 0x305234, 0x4a7244], scale: 110, seed: 41, thr: 0.45, gain: 2.3, warp: 1.8, mask: (u, v) => 0.4 + 0.6 * smooth(0.6, 0.05, Math.abs(v - 0.3 - u * 0.4)) },
        { ramp: [0x241c30, 0x342844, 0x4a3a5c], scale: 90, seed: 44, thr: 0.55, gain: 2.4, warp: 1.4 },
      ],
      back: (L) => {
        planet(L, X(93), Y(14), 40, { a: [0x141c1a, 0x26352c, 0x43583f, 0x6f8456, 0xa8b878], b: [0x1a2422, 0x33463a, 0x5a7050, 0x90a070], seed: 31, scale: 2.2, halo: 0x4a7a3a });
      },
      extra: (b, at, objs) => {
        const W2: [string, number, number, number, number, number][] = [["navy_patrol", 24, 24, 1.9, 0.4, 0.9], ["merchant", 36, 52, 0.4, -0.5, 1.0], ["navy_captain", 64, 60, 2.6, 0.5, 0.95], ["merchant", 86, 44, -0.8, 0.35, 0.9], ["navy_patrol", 56, 86, 0.9, -0.6, 0.85], ["navy_admiral", 14, 74, 0.7, 0.3, 1.0]];
        for (const [id, px, py, ry, tilt, s] of W2) {
          const g = K.foeShip(id), [x, z] = at(px, py);
          g.position.set(x, -0.2, z);
          g.rotation.set(tilt, ry, tilt * 1.2);
          g.scale.multiplyScalar(s * 0.72);
          objs.push(g);
          for (let k = 0; k < 9; k++) b.box(0.12 + (k % 3) * 0.12, 0.06, 0.2 + (k % 2) * 0.24, k % 2 ? 0x767e94 : 0x4a5164, { x: x + Math.cos(k * 2.1) * (1.6 + k * 0.16), y: (k % 4) * 0.4 - 0.4, z: z + Math.sin(k * 2.1) * (1.4 + k * 0.14), rx: k, ry: k * 2, rz: k * 1.4 });
        }
      },
      boss: (at) => {
        const g = K.foeShip("navy_admiral"), [x, z] = at(90, 76);
        g.position.set(x, 0, z);
        g.rotation.y = -1.0;
        g.scale.multiplyScalar(1.15);
        return { objs: [g], glow: 0x5aff8a };
      },
    }),
    // chương 3: hành tinh sọ khỉ
    ...region("region-1-3", 3, {
      seed: 15, base: [0x120a18, 0x1c1024, 0x281832, 0x352040], rock: [0xb08468, 0x7c5648, 0x4a3030], crystal: [0xffc24a, 0xb0702a], themes: [1, 0, 1, 4, 1], lane: 0xffd89a,
      clouds: [
        { ramp: [0x3e1c30, 0x5e2a36, 0x86403c, 0xb8683e, 0xe0a050], scale: 125, seed: 63, thr: 0.45, gain: 2.3, warp: 2.0, mask: (u, v) => 0.35 + 0.65 * smooth(0.7, 0.05, Math.abs(v - 0.35 - (1 - u) * 0.3)) },
        { ramp: [0x2a1a52, 0x40286e, 0x5c3a8c], scale: 90, seed: 66, thr: 0.52, gain: 2.6, warp: 1.6, mask: (u) => smooth(0.6, 0.05, u) },
      ],
      back: (L) => {
        planet(L, X(46), Y(16), 30, { a: [0x3a1a1c, 0x6a3428, 0xa85c38, 0xe09a54, 0xffd890], b: [0x4a2222, 0x864630, 0xc87c46, 0xf4c070], seed: 6, scale: 2.2, bands: true, halo: 0xb0602a });
      },
      extra: (b, at) => {
        const [x, z] = at(77, 74);
        K.rock(b, 901, x, -0.8, z, 3.4, [0xb08468, 0x7c5648, 0x4a3030], 0.5);
        skullRock(b, { x, y: 0.4, z, s: 1.7 }, 1, 0xd8b088, true);
      },
      boss: (at) => {
        const [x, z] = at(13, 32), objs: THREE.Object3D[] = [];
        const h = makeKrakenHead();
        h.position.set(x, 0, z);
        h.scale.multiplyScalar(0.8);
        objs.push(h);
        for (let k = 0; k < 6; k++) {
          const t = makeTentacle(k), a = (k / 6) * K.TAU + 0.3;
          t.position.set(x + Math.cos(a) * 3.3, 0, z + Math.sin(a) * 3.0);
          t.rotation.y = a * 2;
          t.scale.multiplyScalar(0.62);
          objs.push(t);
        }
        return { objs, glow: 0x9a4aff };
      },
    }),
    // chương 4 (vùng 2): cửa bão
    ...region("region-2-1", 4, {
      seed: 23, base: [0x0a0820, 0x120e34, 0x1a1448, 0x241c5c], rock: [0x8478b8, 0x564a88, 0x302858], crystal: [0xc08aff, 0x6a3ac8], themes: [3, 5, 4, 3, 2], lane: 0xd8b8ff,
      clouds: [
        { ramp: [0x2a1a62, 0x442a8a, 0x6640b0, 0x9464d4, 0xc89cf0], scale: 120, seed: 83, thr: 0.41, gain: 2.3, warp: 2.4 },
        { ramp: [0x14305e, 0x1e4a80, 0x2f6ea2], scale: 80, seed: 86, thr: 0.56, gain: 2.8, warp: 1.6 },
      ],
      back: (L) => {
        planet(L, X(51), Y(14), 16, { a: [0x1c1448, 0x3a2a80, 0x6a4cc0, 0xa88cf0], seed: 45, scale: 2, bands: true, halo: 0x6a40d0 });
      },
      boss: (at) => {
        const [x, z] = at(87, 28), g = isle(777, 4, x, z, 7.4, 0.52, true);
        return { objs: [g], glow: 0xb070ff };
      },
    }),
    // chương 5: mắt bão — mây hổ phách xoáy quanh khoảng lặng ở giữa
    ...region("region-2-2", 5, {
      seed: 31, base: [0x080c1c, 0x0e1630, 0x162244, 0x1e2e58], rock: [0xa89a88, 0x6e6458, 0x3c3a44], crystal: [0xffd86a, 0xb8822a], themes: [5, 0, 3, 2, 5], lane: 0xffe6a0,
      clouds: [
        { ramp: [0x3a2814, 0x5e4018, 0x8a6020, 0xbc8a34, 0xf0c468], scale: 120, seed: 91, thr: 0.42, gain: 2.3, warp: 2.4, mask: (u, v) => smooth(0.16, 0.44, Math.hypot(u - 0.48, (v - 0.5) * 0.72)) },
        { ramp: [0x16284e, 0x213c70, 0x34589c], scale: 84, seed: 97, thr: 0.54, gain: 2.6, warp: 1.6 },
      ],
      back: (L) => {
        planet(L, X(91), Y(16), 22, { a: [0x1a2c54, 0x2c4a82, 0x4a72b0, 0x9ac0ec], seed: 52, scale: 2, bands: true, halo: 0x4a7ad0 });
      },
      boss: (at) => {
        const g = K.twinsGroup(), [x, z] = at(48, 51);
        g.position.set(x, 0, z);
        g.rotation.y = 0.5;
        g.scale.multiplyScalar(0.92);
        return { objs: [g], glow: 0xffc23a };
      },
    }),
    // chương 6: ngai sấm sét — mây đỏ tím rực quanh ngai
    ...region("region-2-3", 6, {
      seed: 37, base: [0x12061c, 0x1e0a2e, 0x2c1044, 0x3c185a], rock: [0xa07ab0, 0x6a4a80, 0x382448], crystal: [0xffe06a, 0xc04a9a], themes: [4, 1, 5, 4, 3], lane: 0xffd0f0,
      clouds: [
        { ramp: [0x4a1650, 0x742070, 0xa23490, 0xd05aac, 0xf8a0c8], scale: 122, seed: 103, thr: 0.42, gain: 2.3, warp: 2.3, mask: (u, v) => 0.35 + 0.65 * smooth(0.75, 0.1, Math.hypot(u - 0.86, (v - 0.42) * 0.6)) },
        { ramp: [0x241a6a, 0x362a92, 0x5244c0], scale: 86, seed: 109, thr: 0.54, gain: 2.7, warp: 1.6 },
      ],
      back: (L) => {
        planet(L, X(8), Y(13), 24, { a: [0x3a1c3c, 0x6e3a3e, 0xb87a34, 0xf4d070], seed: 58, scale: 2.1, bands: true, halo: 0xc07a2a });
      },
      boss: (at) => {
        const g = K.foeShip("storm_king"), [x, z] = at(87, 47);
        g.position.set(x, 0, z);
        g.rotation.y = -0.75;
        g.scale.multiplyScalar(0.98);
        return { objs: [g], glow: 0xffe45a };
      },
    }),
  };
}

// ---------------- màn đầu ----------------

function splash(): Record<string, Out> {
  const W = 615, H = 283;
  const L = space(W, H, {
    seed: 28, base: [0x060818, 0x0a0f2a, 0x101842, 0x18225a], stars: 34, baseMask: (u, v) => 0.2 + 0.5 * smooth(0.0, 0.9, u) + 0.2 * v,
    clouds: [
      { ramp: [0x241a5e, 0x3a2a82, 0x583ca6, 0x7e56c6], scale: 170, seed: 18, thr: 0.45, gain: 2.6, warp: 2.2, mask: (u, v) => smooth(0.15, 0.75, u) * smooth(1.2, 0.4, v) },
      { ramp: [0x5a2466, 0x84347a, 0xb84c8a, 0xf08a90, 0xffd0a0], scale: 130, seed: 27, thr: 0.52, gain: 2.8, warp: 2.0, mask: (u, v) => smooth(0.42, 0.95, u) * smooth(0.95, 0.25, v) },
      { ramp: [0x12405e, 0x1a5e78, 0x2a8a96], scale: 120, seed: 39, thr: 0.52, gain: 2.6, warp: 1.6, mask: (u, v) => smooth(0.6, 0.0, u) * smooth(0.3, 1.0, v) },
    ],
  });
  planet(L, 500, 66, 62, { a: [0x2a1846, 0x5a2e74, 0xa04c8a, 0xe88a90, 0xffe0b0], b: [0x381e58, 0x783c84, 0xc0669a, 0xffb69c], seed: 14, scale: 2, bands: true, ring: { ramp: [0x3a2458, 0x7a4c86, 0xd08aa0, 0xffe0c0], r0: 1.32, r1: 2.05, tilt: 0.24, rot: -0.42 }, halo: 0xb04a8a });
  planet(L, 92, 44, 13, { a: [0x142a4a, 0x2a5a80, 0x58a0b8, 0xb0e4e4], seed: 4, scale: 2 });
  // căn cứ đầu lâu phía xa bên trái, thiên thạch
  const far: Cam = { pitch: 16, yaw: 0, width: 46, at: [0, 0, 0] };
  const b = new Builder(), r = rand(12);
  K.rock(b, 5, -16.5, -5.6, -4, 6.4, [0x8478b8, 0x5a4e8c, 0x322a58], 0.6);
  K.rock(b, 6, -21.5, -4.4, -6, 4.2, [0x8478b8, 0x5a4e8c, 0x322a58], 0.8);
  K.rock(b, 8, -10.8, -6.4, -3, 3.8, [0x8478b8, 0x5a4e8c, 0x322a58], 0.7);
  skullRock(b, { x: -16.2, y: -2.6, z: -3.4, s: 1.9, ry: 0.35 });
  K.crystals(b, 3, -11.4, -4.2, -2, 1.5, 0x5ff0ff, 0x2a9ac8);
  K.crystals(b, 4, -20.8, -2.2, -2, 1.3, 0xc07aff, 0x7a48c8);
  for (let i = 0; i < 16; i++) b.box(0.36, 0.28, 0.2, i % 4 ? 0xffcf7a : 0x5ff0ff, { x: -22 + i * 0.86 + (i % 2) * 0.3, y: -4.6 - (i % 3) * 0.7, z: 1.4 }, 1.8);
  const base = trim(S.shot([K.mesh(b)], far, W, H, { lamps: 1, hemi: 0.95, sun: 1.7, sunCol: 0xffd0c0, from: [20, 22, 16], shadow: 30 }));
  const res: Record<string, Out> = { splash: out(L), "splash-base": out(base.L, undefined, { at: [base.x, base.y], windows: Array.from({ length: 16 }, (_, i) => S.project(far, W, H, [-22 + i * 0.86 + (i % 2) * 0.3, -4.5 - (i % 3) * 0.7, 1.4]).map(r1)) }) };
  // tàu tuần tra đuổi theo: mỗi loại một tranh, gốc toạ độ là tâm tàu
  const chase = (name: string, id: string, s: number, yaw: number): void => {
    const g = K.foeShip(id);
    g.rotation.set(0.05, yaw, -0.12, "YXZ");
    const cam: Cam = { pitch: 24, yaw: 0, width: W / s, at: [0, 0, 0] };
    const p = trim(S.shot([g], cam, W, H, { lamps: 1, hemi: 0.95, sunCol: 0xffd8c8, from: [18, 24, 14] }));
    const fx = Math.sin(yaw), fz = Math.cos(yaw);
    const [ax, ay] = S.project(cam, W, H, [-fx * 2.4, 0, -fz * 2.4]), [bx, by] = S.project(cam, W, H, [-fx * 5.4, 0, -fz * 5.4]);
    res[name] = out(p.L, undefined, { at: [p.x - W / 2, p.y - H / 2], jets: [[ax - W / 2, ay - H / 2, s * 0.3, (bx - ax) * 0.8, (by - ay) * 0.8].map(r1)] });
  };
  chase("splash-foe1", "navy_patrol", 9, 1.05);
  chase("splash-foe2", "navy_captain", 12, 1.0);
  // tàu cướp biển lớn lao về phía người xem
  const yaw = 0.98, sc = 40, cam: Cam = { pitch: 27, yaw: 0, width: W / sc, at: [0, 0, 0] };
  const hero = K.playerShip("frigate", 4);
  hero.rotation.set(0.02, yaw, -0.13, "YXZ");
  const hb = new Builder();
  lootInto(hb, "chest", { x: 0.16, y: 0.32, z: 0.7, ry: 0.2, s: 1.15 });
  lootInto(hb, "chest", { x: -0.2, y: 0.32, z: 0.3, ry: -0.25, s: 1.15 });
  lootInto(hb, "ironbox", { x: 0.1, y: 0.84, z: 0.5, ry: 0.4, s: 1.1 });
  hero.add(K.mesh(hb));
  const p = trim(S.shot([hero], cam, W, H, { lamps: 1, hemi: 1.1, sun: 2.1, sunCol: 0xffe4d8, from: [18, 26, 16] }));
  const jets = K.engineMounts("frigate").map((e) => {
    const c = Math.cos(yaw), s = Math.sin(yaw), P = (z: number): [number, number] => S.project(cam, W, H, [e.x * c + z * s, e.y - e.x * 0.13, -e.x * s + z * c]);
    const a = P(e.z + 0.05), d = P(e.z - 1);
    return [a[0] - W / 2, a[1] - H / 2, e.r * sc * 1.15, (d[0] - a[0]) * 3.6, (d[1] - a[1]) * 3.6].map(r1);
  });
  res["splash-ship"] = out(p.L, undefined, { at: [p.x - W / 2, p.y - H / 2], jets });
  return res;
}

// ---------------- vật nhỏ cho cảnh động ----------------

/** Tàu bay trên bản đồ và quanh trạm: 16 hướng mũi xếp thành một dải (hướng 0 = quay về người xem). */
function flyers(): Record<string, Out> {
  const r: Record<string, Out> = {}, N = FLY.cell;
  const sheet = (name: string, make: () => THREE.Object3D, width: number, y = 0.25): void => {
    const L = new Layer(N * FLY.dirs, N);
    for (let k = 0; k < FLY.dirs; k++) {
      const g = make();
      g.rotation.y = (k / FLY.dirs) * K.TAU;
      L.blit(S.shot([g], { pitch: FLY.pitch, yaw: 0, width, at: [0, y, 0] }, N, N, { lamps: 1, hemi: 1.25 }), k * N, 0);
    }
    r[name] = out(L);
  };
  sheet("fly-sloop", () => K.playerShip("sloop", 2), 4.6);
  sheet("fly-brig", () => K.playerShip("brig", 2), 5.0);
  sheet("fly-frigate", () => K.playerShip("frigate", 2), 5.6);
  sheet("fly-junk", () => K.playerShip("junk", 2), 5.6, 0.8);
  sheet("fly-merchant", () => K.foeShip("merchant"), 6.4, 0.4);
  sheet("fly-patrol", () => K.foeShip("navy_patrol"), 6.0);
  // thiên thạch trôi: năm cỡ
  for (const [i, rr] of [1.95, 1.35, 0.95, 0.65, 0.42].entries()) {
    const b = new Builder();
    K.rock(b, 70 + i * 3, 0, 0, 0, rr, [0x8a80b4, 0x5c5288, 0x3a3260]);
    r[`rock-${i + 1}`] = out(trim(S.shot([K.mesh(b)], { pitch: 30, yaw: 0, width: 6, at: [0, 0, 0] }, 60, 60, { hemi: 0.85, sun: 1.7 })).L);
  }
  return r;
}

// ---------------- trang bị, biểu tượng app ----------------

function gear(): Record<string, Out> {
  const r: Record<string, Out> = {};
  for (const [name, f] of Object.entries(K.GEAR)) {
    const b = new Builder();
    f(b);
    const m = K.mesh(b), front = name.startsWith("g-cannon") || name === "g-bow-ram";
    m.rotation.y = front ? 0.85 : name.startsWith("g-sail") || name.startsWith("g-hull") ? -0.42 : 0.3;
    const L = S.shot([m], { pitch: front ? 26 : 16, yaw: 0, width: 3.7, at: [0, front ? 0.75 : 1.35, 0] }, 76, 76, { lamps: 1, hemi: 1.25 });
    r[name] = out(trim(L).L);
  }
  return r;
}

function appIcon(): Record<string, Out> {
  const N = 128, L = new Layer(N, N);
  L.each((x, y) => L.ramp(x, y, [0x0a0e28, 0x141a48, 0x2a2470, 0x46308e, 0x6a42ac], smooth(1.0, 0.05, Math.hypot(x - 64, y - 58) / 92)));
  const r = rand(6);
  for (let i = 0; i < 46; i++) L.px(r() * N, r() * N, hex(r() < 0.5 ? 0xffffff : 0x9fc8ff), 0.8);
  L.glow(64, 62, 66, 0x2ab0e0, 0.5);
  const b = new Builder();
  b.add(new THREE.TorusGeometry(3.35, 0.2, 8, 48), 0x5ff0ff, { y: 1.5, z: -1.2 }, 2.1);
  b.add(new THREE.TorusGeometry(3.75, 0.1, 6, 48), 0x2a8ac8, { y: 1.5, z: -1.3 }, 1.6);
  for (const s of [-1, 1]) {
    b.push({ y: 1.3, z: -0.55, rz: s * 0.8 });
    b.cyl(0.34, 0.42, 7.2, 10, 0x7a88a8, { y: -3.5 });
    for (const y of [1.9, 2.5]) b.cyl(0.46, 0.46, 0.22, 10, 0x3c4660, { y });
    b.cyl(0.54, 0.54, 0.6, 10, 0xf0c04a, { y: 3.3 });
    b.cyl(0.36, 0.36, 0.16, 10, 0x9ff6ff, { y: 3.86 }, 2.4);
    b.cyl(0.6, 0.7, 1.1, 10, 0x3c4660, { y: -4.2 });
    b.cyl(0.52, 0.52, 0.2, 10, 0x5ff0ff, { y: -2.4 }, 2.0);
    b.pop();
  }
  skullRock(b, { y: -0.5, z: 0.6, s: 1.3 });
  L.blit(S.shot([K.mesh(b)], { pitch: 6, yaw: 0, width: 9.4, at: [0, 1.4, 0] }, N, N, { lamps: 1, hemi: 1.2, sun: 2.0, from: [-12, 18, 26] }));
  return { "app-icon": out(L) };
}

// ---------------- thử thách: boss, tháp, đoàn tàu vàng ----------------

function trials(): Record<string, Out> {
  const r: Record<string, Out> = {};
  const shot = (name: string, g: THREE.Object3D, o: { yaw: number; width: number; y?: number; pitch?: number; w?: number; h?: number }): void => {
    g.rotation.y = o.yaw;
    const W = o.w ?? 176, H = o.h ?? 116;
    r[name] = out(trim(S.shot([g], { pitch: o.pitch ?? 34, yaw: 0, width: o.width, at: [0, o.y ?? 0.4, 0] }, W, H, { lamps: 1, hemi: 1.2 })).L);
  };
  shot("boss-mothership", K.foeShip("mothership"), { yaw: 1.05, width: 9.2 });
  shot("boss-ghost_ship", K.foeShip("ghost_ship"), { yaw: -1.0, width: 8.0, y: 1.0 });
  shot("boss-storm_fort", K.foeShip("storm_fort"), { yaw: 0.5, width: 12.4, y: 0.5 });
  shot("boss-navy_admiral", K.foeShip("navy_admiral"), { yaw: 1.05, width: 6.4 });
  shot("boss-storm_twins", K.twinsGroup(), { yaw: 0.55, width: 9.2, y: 0.5 });
  shot("boss-storm_king", K.foeShip("storm_king"), { yaw: -0.8, width: 8.6, y: 0.7 });
  shot("boss-kraken", K.krakenGroup(makeKrakenHead(), [makeTentacle(1), makeTentacle(2), makeTentacle(3), makeTentacle(4)]), { yaw: 0.25, width: 13.5, y: 1.6 });
  shot("t-convoy", K.foeShip("gold_convoy"), { yaw: -0.98, width: 9.6, y: 0.3 });
  shot("t-tower", K.abyssTower(), { yaw: 0.35, width: 9.4, y: 6.2, pitch: 14, w: 110, h: 176 });
  return r;
}

export const ALL: Record<string, () => Record<string, Out>> = { buildings, home, ships, world, regions, splash, flyers, gear, appIcon, trials };
