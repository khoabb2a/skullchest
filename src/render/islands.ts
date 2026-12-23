import * as THREE from "three";
import type { Island } from "../core/state";
import { Builder, rng, type Place } from "./builder";
import { litMaterial } from "./materials";
import { PAL, PLANET_PALS, type PlanetPal } from "./palette";
import { flag, lootInto } from "./ships";
import { HD } from "./gfx";
import { K } from "./hd/kinds";
import { houseHd, scatterPlanet, skullHd, stationDetail } from "./hd/decor";
import { planetTerrain, type Crater } from "./hd/planet";
import { boulder } from "./hd/shapes";

// Đảo dựng bằng code: bãi cát thoai thoải → vách đá xếp viên → mép cỏ nhô ra → mặt cỏ loang màu.
// Bến gỗ, bậc đá lên đỉnh, đường mòn, cây (dừa, cây tròn, thông, hoa), nhà, đèn lồng sáng ban đêm.
// Mỗi đảo kho báu có một cột mốc riêng theo tên (Đảo Dừa, Sọ Khỉ, Vịnh Rùa, Đảo Bão, Đảo Chuông,
// Mũi Hải Âu) để nhìn là nhận ra. Hang ổ có tảng đá đầu lâu, quán rượu, chòi canh và đống vàng lớn dần.
// Phần tĩnh của một đảo gộp thành một mesh; phần động (cờ, chuông) và đống rương/vàng là mesh riêng.

const TAU = Math.PI * 2;
const TOP = 2.12;

export interface IslandModel {
  group: THREE.Group;
  setChests(n: number): void;
  setGold(gold: number): void;
  update(t: number): void;
  /** Trạm nhà: chỗ từng công trình (toạ độ cục bộ x, z, độ cao nóc, bề ngang) để giao diện nét cao đặt nút và bảng tên. */
  anchors?: Record<string, [x: number, z: number, top: number, w: number]>;
}

type Rnd = () => number;
type R = (th: number) => number;

function shapeOf(I: Island): R {
  return (th) => I.r * (1 + 0.13 * Math.sin(3 * th + I.pa) + 0.07 * Math.sin(5 * th + I.pb));
}

function hash(a: number, b: number): number {
  const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return s - Math.floor(s);
}

/** Toạ độ cục bộ (x, z) ở góc th, tỉ lệ k bán kính bờ. */
function at(R: R, th: number, k: number): [number, number] {
  const r = R(th) * k;
  return [Math.cos(th) * r, Math.sin(th) * r];
}

// ---------------- địa hình ----------------

interface Ring {
  k: number;
  y: number;
  jit?: number;
}

function terrain(b: Builder, R: R, rings: Ring[], color: (band: number, seg: number) => number, cap: { y: number; color: (x: number, z: number, i: number) => number }, seg = 48): void {
  const pts = rings.map((r, ri) => {
    const row: number[][] = [];
    for (let s = 0; s < seg; s++) {
      const th = (s / seg) * TAU;
      const j = 1 + (r.jit ? (hash(s, ri) - 0.5) * 2 * r.jit : 0);
      const rad = R(th) * r.k * j;
      row.push([Math.cos(th) * rad, r.y, Math.sin(th) * rad]);
    }
    return row;
  });
  for (let ri = 0; ri < rings.length - 1; ri++)
    for (let s = 0; s < seg; s++) {
      const s1 = (s + 1) % seg;
      b.quad(pts[ri]![s]!, pts[ri + 1]![s]!, pts[ri + 1]![s1]!, pts[ri]![s1]!, color(ri, s));
    }
  // mặt trên phẳng tuyệt đối (lệch chút xíu là ánh sáng toon ra các tam giác loang lổ)
  const last = pts[pts.length - 1]!;
  for (let s = 0; s < seg; s++) {
    const s1 = (s + 1) % seg;
    const a = last[s]!, c = last[s1]!;
    b.tri([0, cap.y, 0], [c[0]!, cap.y, c[2]!], [a[0]!, cap.y, a[2]!], cap.color(a[0]!, a[2]!, s));
  }
}

/** Mảng cỏ đậm hình bất định, nằm sát mặt đất: tạo vân cho mặt cỏ mà không làm gãy mặt phẳng. */
function patch(b: Builder, rnd: Rnd, x: number, y: number, z: number, r: number, color: number): void {
  const n = 9;
  const pts: number[][] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU;
    const rr = r * (0.65 + rnd() * 0.5);
    pts.push([x + Math.cos(a) * rr, y, z + Math.sin(a) * rr * 0.85]);
  }
  for (let i = 0; i < n; i++) b.tri([x, y, z], pts[(i + 1) % n]!, pts[i]!, color);
}

/** Gò đất nhỏ hai tầng (vách đá thấp + mặt cỏ) để mặt đảo có tầng lớp; cột mốc đứng trên gò. */
function hill(b: Builder, x: number, z: number, r: number, h: number, seed: number, P: PlanetPal | null = null): void {
  // Gò thấp hai tầng dưới cột mốc: trên hành tinh là gò đá cùng màu hành tinh, trên trạm là bệ kim loại viền sọc cảnh báo.
  const pa = seed * 1.7, pb = seed * 2.9;
  const Rh: R = (th) => r * (1 + 0.12 * Math.sin(3 * th + pa) + 0.06 * Math.sin(5 * th + pb));
  b.push({ x, y: TOP - 0.02, z });
  if (HD && P) {
    planetTerrain(b, (th) => Rh(th) * 1.22, r * 1.22, h + 0.02, P, [], [{ x: 0, z: 0, r: r * 0.95 }], seed * 31, 0.42);
    b.pop();
    return;
  }
  terrain(
    b,
    Rh,
    [
      { k: 1.04, y: 0 },
      { k: 1.0, y: h * 0.5, jit: P ? 0.05 : 0 },
      { k: 0.99, y: h - 0.1, jit: P ? 0.04 : 0 },
      { k: 1.03, y: h - 0.06, jit: P ? 0.02 : 0 },
      { k: 1.03, y: h, jit: P ? 0.02 : 0 },
      { k: 0.97, y: h + 0.02 },
    ],
    P
      ? (band) => P.bands[Math.min(P.bands.length - 1, band + 2)]!
      : (band, s) => (band === 0 ? PAL.hullPanelDark : band === 1 ? (s % 2 ? PAL.hazard : PAL.black) : band === 2 ? PAL.hullPanel : PAL.hullPanelLight),
    { y: h + 0.02, color: () => (P ? P.top : PAL.deck) },
    P ? 24 : 10,
  );
  b.pop();
}

/** Vách đá xếp viên: màu từng ô xen kẽ như xây gạch, dải trên là đất. */
function cliffColor(band: number, s: number): number {
  const brick = (s + (band % 2) * 1) % 3 === 0;
  switch (band) {
    case 0:
      return PAL.sandWet;
    case 1:
      return PAL.sand;
    case 2:
      return hash(s, 3) < 0.25 ? PAL.sandShade : PAL.sand;
    case 3:
      return PAL.sandShade;
    case 4:
      return brick ? PAL.rock : PAL.rockDark;
    case 5:
      return brick ? PAL.rockLight : PAL.rock;
    case 6:
      return hash(s, 6) < 0.3 ? PAL.dirtDark : PAL.dirt;
    case 7:
      return PAL.grassDeep;
    case 8:
      return PAL.grassLight;
    default:
      return PAL.grassLight;
  }
}

function grassColor(): number {
  return PAL.grass;
}

const ISLAND_RINGS: Ring[] = [
  { k: 1.02, y: -0.08 },
  { k: 0.97, y: 0.1 },
  { k: 0.9, y: 0.25 },
  { k: 0.84, y: 0.33 },
  { k: 0.8, y: 0.35, jit: 0.02 },
  { k: 0.79, y: 0.95, jit: 0.035 },
  { k: 0.78, y: 1.5, jit: 0.035 },
  { k: 0.775, y: 1.92, jit: 0.02 },
  { k: 0.8, y: 2.0, jit: 0.012 },
  { k: 0.8, y: TOP - 0.02, jit: 0.012 },
  { k: 0.765, y: TOP },
];


// ---------------- không gian: hành tinh nhỏ, trạm bỏ hoang ----------------

type Look = "planet" | "station";

/** Hang ổ và các đảo Dừa, Sọ Khỉ, Hải Âu là hành tinh nhỏ; Rùa, Bão, Chuông và đảo pháo đài là trạm không gian bỏ hoang. */
function lookOf(I: Island): Look {
  if (I.kind === "home") return "planet";
  if (I.fort) return "station";
  return I.theme === 2 || I.theme === 3 || I.theme === 4 ? "station" : "planet";
}

function planetPal(I: Island): PlanetPal {
  if (I.kind === "home") return PLANET_PALS.home;
  return I.theme === 1 ? PLANET_PALS.rust : I.theme === 5 ? PLANET_PALS.ice : PLANET_PALS.teal;
}

/** Hành tinh: sườn bo tròn như nửa quả cầu dẹt, mặt trên phẳng (giữ chỗ đặt công trình như mặt đảo cũ). */
const PLANET_RINGS: Ring[] = [
  { k: 1.0, y: -0.08 },
  { k: 0.99, y: 0.4, jit: 0.02 },
  { k: 0.96, y: 0.85, jit: 0.025 },
  { k: 0.92, y: 1.3, jit: 0.02 },
  { k: 0.87, y: 1.7, jit: 0.015 },
  { k: 0.83, y: 1.98, jit: 0.01 },
  { k: 0.8, y: 2.08 },
  { k: 0.78, y: TOP },
];

/** Trạm: tường thẳng đứng 12 mặt (chân, gờ, tường cửa sổ, mái chìa, tường trên, viền sọc cảnh báo), sàn phẳng. */
const STATION_RINGS: Ring[] = [
  { k: 1.0, y: -0.08 },
  { k: 1.0, y: 0.45 },
  { k: 0.96, y: 0.55 },
  { k: 0.96, y: 1.45 },
  { k: 1.0, y: 1.55 },
  { k: 1.0, y: 1.98 },
  { k: 0.985, y: TOP },
];
const STATION_SEG = 12;

/** Nét cao: hố đục thẳng vào địa hình, nên chỉ ghi lại rồi dựng địa hình sau cùng. */
let hdCraters: Crater[] = [];

function crater(b: Builder, x: number, z: number, r: number, P: PlanetPal): void {
  if (HD) {
    hdCraters.push({ x, z, r: r * 1.35 });
    return;
  }
  b.cyl(r * 1.28, r * 1.28, 0.03, 12, P.rim, { x, y: TOP, z });
  b.cyl(r, r, 0.045, 12, P.crater, { x, y: TOP, z });
}

/** Hành tinh nhỏ: sườn sọc theo vĩ độ lốm đốm hố, vành bụi nằm trên mặt phẳng (vài hành tinh), mặt trăng con quay quanh. */
function planetBase(b: Builder, g: THREE.Group, I: Island, R: R, rnd: Rnd, anim: ((t: number) => void)[]): void {
  const P = planetPal(I);
  if (HD) hdCraters = [];
  else terrain(b, R, PLANET_RINGS, (band, sg) => (hash(sg, band + I.id * 3) < 0.13 ? P.crater : P.bands[Math.min(band, P.bands.length - 1)]!), { y: TOP, color: () => P.top }, 56);
  if (P.ring && HD) {
    // vành bụi: đá vụn đủ cỡ rải quanh quỹ đạo, dày ở giữa vành
    for (let i = 0; i < 70; i++) {
      const a = rnd() * TAU, q = (rnd() + rnd() + rnd()) / 3, d = I.r * (1.28 + q * 0.62), sz = 0.05 + Math.pow(rnd(), 3) * 0.26;
      b.addHd(boulder(sz, Math.floor(rnd() * 900), sz > 0.14 ? 3 : 1), (n) => (n.y > 0.4 ? P.rim : P.bands[3]!), { x: Math.cos(a) * d, y: 0.1 + rnd() * 0.35, z: Math.sin(a) * d }, 0, K.rock);
    }
  } else if (P.ring) {
    let r = I.r * 1.3;
    const w = [0.16, 0.08, 0.22];
    for (let i = 0; i < 3; i++) {
      const r1 = r + I.r * w[i]!;
      b.add(new THREE.RingGeometry(r, r1, 48), P.ring[i]!, { y: 0.03, rx: -Math.PI / 2 });
      r = r1 + I.r * 0.04;
    }
  }
  if (P.moon) {
    const mb = new Builder(K.rock);
    if (HD) mb.addHd(boulder(0.6, I.id * 7 + 3, 6), (n) => (n.y > 0.45 ? P.rim : P.bands[4]!), {}, 0, K.rock);
    else mb.addFn(new THREE.IcosahedronGeometry(0.55, 1), (n) => (n.y > 0.3 ? P.rim : n.y < -0.3 ? P.crater : P.bands[3]!));
    const moon = mesh(mb);
    g.add(moon);
    const a0 = rnd() * TAU;
    anim.push((t) => {
      const a = a0 + t * 0.22;
      moon.position.set(Math.cos(a) * I.r * 1.5, 3.0 + Math.sin(t * 0.7) * 0.15, Math.sin(a) * I.r * 1.5);
      moon.rotation.y = t * 0.4;
    });
  }
}

/** Trạm không gian bỏ hoang: tường kim loại 12 mặt có dải cửa sổ (vài ô tắt, vài lỗ thủng còn lửa), sàn kẻ ô,
 * dầm gãy chìa ra phía sau, hai cánh pin mặt trời hai bên. */
function stationBase(b: Builder, I: Island, R: R, rnd: Rnd, phi: number): void {
  const seed = I.id * 13 + 5;
  const wall = (band: number, sg: number): number => {
    const h = hash(sg, band + seed);
    switch (band) {
      case 0:
        return PAL.hullPanelDark;
      case 1:
        return PAL.ironDark;
      case 2:
        return h < 0.16 ? PAL.rust : sg % 2 ? PAL.hullPanel : PAL.hullPanelLight;
      case 3:
        return PAL.ironDark;
      case 4:
        return h < 0.12 ? PAL.rust : PAL.hullPanel;
      default:
        return sg % 2 ? PAL.hazard : PAL.black;
    }
  };
  terrain(b, R, STATION_RINGS, wall, { y: TOP, color: () => PAL.deck }, STATION_SEG);
  for (let sg = 0; sg < STATION_SEG; sg++) {
    const t0 = (sg / STATION_SEG) * TAU, t1 = ((sg + 1) / STATION_SEG) * TAU, mid = (t0 + t1) / 2;
    const [x0, z0] = at(R, t0, 0.96), [x1, z1] = at(R, t1, 0.96);
    const tx = x1 - x0, tz = z1 - z0, L = Math.hypot(tx, tz) || 1;
    let nx = tz / L, nz = -tx / L;
    if (nx * Math.cos(mid) + nz * Math.sin(mid) < 0) {
      nx = -nx;
      nz = -nz;
    }
    const ry = Math.atan2(-tz, tx);
    const nearDock = Math.abs(((mid - phi + Math.PI * 3) % TAU) - Math.PI) < 0.4;
    const breach = !nearDock && hash(sg, seed + 7) < 0.2;
    for (const f of [0.25, 0.5, 0.75]) {
      if (nearDock && f === 0.5) continue;
      const x = x0 + tx * f + nx * 0.03, z = z0 + tz * f + nz * 0.03;
      if (breach && f === 0.5) {
        b.box(0.55, 0.45, 0.06, PAL.breach, { x, y: 1.0, z, ry });
        b.box(0.3, 0.2, 0.07, PAL.fire, { x: x + nx * 0.006, y: 0.95, z: z + nz * 0.006, ry }, 1.5);
        continue;
      }
      const dark = hash(sg * 3 + f * 10, seed) < 0.3;
      b.box(0.34, 0.14, 0.05, dark ? PAL.winDark : PAL.plasma, { x, y: 1.05, z, ry }, dark ? 0 : 1.45);
    }
    if (sg % 3 === 0) {
      const [lx, lz] = at(R, t0, 0.985);
      b.box(0.1, 0.1, 0.1, sg % 2 ? PAL.engineFoe : PAL.plasma, { x: lx, y: TOP + 0.08, z: lz }, 2);
    }
  }
  // đường ghép tấm sàn
  const rin = I.r * 0.72;
  for (let gp = -rin + 0.55; gp < rin; gp += 1.1) {
    const half = Math.sqrt(Math.max(0, rin * rin - gp * gp));
    b.box(0.04, 0.012, half * 2, PAL.deckSeam, { x: gp, y: TOP + 0.006 });
    b.box(half * 2, 0.012, 0.04, PAL.deckSeam, { z: gp, y: TOP + 0.006 });
  }
  // dầm gãy chìa ra phía sau trạm (xa cảng)
  for (let i = 0; i < 3; i++) {
    const th = phi + Math.PI * (0.65 + i * 0.35) + (rnd() - 0.5) * 0.3;
    const [x0, z0] = at(R, th, 0.97), [x1, z1] = at(R, th + (rnd() - 0.5) * 0.2, 1.22 + rnd() * 0.12);
    b.beam([x0, TOP - 0.15, z0], [x1, TOP + 0.2 + rnd() * 0.5, z1], 0.06, PAL.iron, 4);
    b.beam([x0, 1.0, z0], [x1 * 0.98, 0.8, z1 * 0.98], 0.05, PAL.ironDark, 4);
  }
  // hai cánh pin mặt trời hai bên (vuông góc hướng cảng)
  for (const sg of [-1, 1]) {
    const th = phi + sg * Math.PI * 0.5;
    const [mx, mz] = at(R, th, 0.78), [px, pz] = at(R, th, 1.1);
    b.beam([mx, TOP, mz], [mx, TOP + 1.45, mz], 0.06, PAL.iron, 5);
    b.beam([mx, TOP + 1.38, mz], [px, TOP + 1.38, pz], 0.04, PAL.ironDark, 4);
    b.push({ x: (mx + px) / 2, y: TOP + 1.42, z: (mz + pz) / 2, ry: -th, rz: 0.12 * sg });
    const len = Math.hypot(px - mx, pz - mz) + 0.5;
    b.box(len, 0.04, 0.85, PAL.solar);
    for (let k = 1; k < 4; k++) b.box(0.025, 0.05, 0.85, PAL.solarLine, { x: -len / 2 + (len * k) / 4 });
    b.box(len, 0.05, 0.025, PAL.solarLine);
    b.pop();
  }
  if (HD) stationDetail(b, R, TOP, STATION_SEG, phi, seed);
  // vài tấm sàn bong mất
  for (let i = 0; i < 2; i++) {
    const s = at(R, rnd() * TAU, 0.3 + rnd() * 0.3);
    b.box(0.8, 0.004, 0.8, PAL.breach, { x: s[0], y: TOP + 0.008, z: s[1], ry: rnd() });
  }
}

/** Đồ trên sàn trạm (thay cây cối): bồn nhiên liệu, pin mặt trời trên giá, cột ăng-ten, thùng hàng. */
function stationProp(b: Builder, rnd: Rnd, p: Place, i: number): void {
  b.push({ ...p, ry: rnd() * TAU });
  switch (i % 4) {
    case 0:
      b.cyl(0.32, 0.32, 0.9, 8, PAL.hullPanelLight);
      b.cyl(0.34, 0.34, 0.08, 8, PAL.hazard, { y: 0.55 });
      b.ico(0.32, PAL.hullPanelLight, { y: 0.9, sy: 0.6 });
      break;
    case 1:
      b.beam([0, 0, 0], [0, 0.7, 0], 0.04, PAL.iron, 4);
      b.push({ y: 0.75, rx: -0.5 });
      b.box(0.9, 0.03, 0.6, PAL.solar);
      for (const x of [-0.22, 0.22]) b.box(0.02, 0.035, 0.6, PAL.solarLine, { x });
      b.box(0.9, 0.035, 0.02, PAL.solarLine);
      b.pop();
      break;
    case 2:
      b.pop();
      deadTree(b, rnd, p);
      return;
    default:
      b.block(0.5, 0.45, 0.9, PAL.hullPanel);
      b.block(0.52, 0.08, 0.92, PAL.hazard, { y: 0.2 });
      b.box(0.02, 0.06, 0.2, PAL.plasma, { x: 0.26, y: 0.36 }, 1.5);
      break;
  }
  b.pop();
}

// ---------------- cây cối, đồ vật nhỏ ----------------

function palm(b: Builder, rnd: Rnd, p: Place, h = 2.0, fruit: number = PAL.coconut): void {
  // Cây tinh thể (thay cây dừa): mũi tinh thể cao ở giữa hơi phát sáng, 3–4 mũi nghiêng quanh, hạt năng lượng ở gốc.
  b.push(p);
  b.add(new THREE.OctahedronGeometry(1, 0), PAL.palmB, { y: h / 2, sx: 0.2, sy: h / 2, sz: 0.2, ry: rnd() * 3 }, 1.25);
  const n = 3 + Math.floor(rnd() * 2);
  for (let k = 0; k < n; k++) {
    const a = (k / n) * TAU + rnd() * 0.6, lean = 0.35 + rnd() * 0.25, hh = h * (0.45 + rnd() * 0.25);
    b.add(new THREE.OctahedronGeometry(1, 0), k % 2 ? PAL.palmA : PAL.leafDark, { x: Math.cos(a) * 0.22, y: hh * 0.42, z: Math.sin(a) * 0.22, sx: 0.13, sy: hh / 2, sz: 0.13, rx: Math.sin(a) * lean, rz: -Math.cos(a) * lean });
  }
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * TAU + 0.4;
    b.ico(0.08, fruit, { x: Math.cos(a) * 0.36, y: 0.08, z: Math.sin(a) * 0.36 }, 0, 1.6);
  }
  b.pop();
}

function roundTree(b: Builder, rnd: Rnd, p: Place, blossom = false): void {
  // Nấm khổng lồ (thay cây tán tròn): thân nhạt, mũ vòm dẹt, đốm phát quang trên mũ.
  b.push(p);
  const s = 0.85 + rnd() * 0.35;
  b.cyl(0.09 * s, 0.14 * s, 1.0 * s, 6, PAL.trunkLight);
  const cap = blossom ? PAL.blossom : PAL.leaf, under = blossom ? 0xe06f9f : PAL.leafDark;
  b.cyl(0.6 * s, 0.6 * s, 0.05, 10, under, { y: 0.93 * s });
  b.addFn(new THREE.SphereGeometry(0.62 * s, 10, 5, 0, TAU, 0, Math.PI / 2), (n) => (n.y > 0.7 ? cap : PAL.leafLight), { y: 0.97 * s, sy: 0.55 });
  for (let i = 0; i < 4; i++) {
    const a = rnd() * TAU, r = 0.28 * s;
    b.ico(0.06, PAL.plasma, { x: Math.cos(a) * r, y: 0.97 * s + 0.3 * s, z: Math.sin(a) * r }, 0, 1.8);
  }
  b.pop();
}

function pine(b: Builder, rnd: Rnd, p: Place): void {
  // Mũi tinh thể cao (thay cây thông) và hai mũi nhỏ dưới chân.
  b.push(p);
  const s = 0.85 + rnd() * 0.4;
  b.add(new THREE.OctahedronGeometry(1, 0), PAL.pineLight, { y: 0.9 * s, sx: 0.24 * s, sy: 0.9 * s, sz: 0.24 * s, ry: rnd() * 3 }, 1.3);
  b.add(new THREE.OctahedronGeometry(1, 0), PAL.pine, { x: 0.28 * s, y: 0.35 * s, sx: 0.12 * s, sy: 0.38 * s, sz: 0.12 * s, rz: -0.5 });
  b.add(new THREE.OctahedronGeometry(1, 0), PAL.pine, { x: -0.22 * s, y: 0.3 * s, z: 0.1, sx: 0.1 * s, sy: 0.32 * s, sz: 0.1 * s, rz: 0.45 });
  b.pop();
}

function deadTree(b: Builder, rnd: Rnd, p: Place): void {
  // Cột ăng-ten cũ (thay cây chết): cột sắt, ba thanh ngang, đèn đỏ trên đỉnh.
  b.push(p);
  const H = 1.4 + rnd() * 0.5;
  b.beam([0, 0, 0], [0.05, H, 0], 0.045, PAL.iron, 4);
  for (let i = 0; i < 3; i++) {
    const w = 0.35 - i * 0.08;
    b.box(w * 2, 0.03, 0.03, PAL.ironDark, { y: 0.5 + i * 0.35, ry: i * 0.7 });
  }
  b.box(0.09, 0.09, 0.09, PAL.engineFoe, { x: 0.05, y: H + 0.05 }, 2);
  b.pop();
}

function bush(b: Builder, rnd: Rnd, p: Place): void {
  // Cụm tinh thể thấp (thay bụi cây).
  b.push(p);
  for (let k = 0; k < 3; k++) {
    const a = rnd() * TAU, r = 0.12 + rnd() * 0.12, hh = 0.25 + rnd() * 0.3;
    b.add(new THREE.OctahedronGeometry(1, 0), k % 2 ? PAL.leafLight : PAL.leaf, { x: Math.cos(a) * r, y: hh * 0.45, z: Math.sin(a) * r, sx: 0.09, sy: hh / 2, sz: 0.09, rz: (rnd() - 0.5) * 0.6 }, k === 0 ? 1.3 : 0);
  }
  b.pop();
}

function rockLump(b: Builder, rnd: Rnd, p: Place, r: number, mossy = false): void {
  if (HD) {
    const k = 0.85 + rnd() * 0.35, kz = 0.85 + rnd() * 0.35;
    b.addHd(boulder(r * 1.12, Math.floor(rnd() * 990), r > 0.9 ? 10 : r > 0.35 ? 6 : 2), (n) => (n.y > 0.5 ? (mossy ? PAL.moss : PAL.rockLight) : n.y < -0.35 ? PAL.rockDark : PAL.rock), { ...p, sx: (p.sx ?? 1) * k, sz: (p.sz ?? 1) * kz, ry: rnd() * 3 }, 0, K.rock);
    return;
  }
  // tảng đá tròn méo (khối 80 mặt), đỉnh sáng hoặc phủ rêu, chân tối
  const geo = new THREE.IcosahedronGeometry(r, 1);
  const sx = 0.85 + rnd() * 0.35, sz = 0.85 + rnd() * 0.35;
  b.addFn(geo, (n) => (n.y > 0.62 ? (mossy ? PAL.moss : PAL.rockLight) : n.y > 0.25 ? PAL.rockLight : n.y < -0.2 ? PAL.rockDark : PAL.rock), { ...p, sx: (p.sx ?? 1) * sx, sz: (p.sz ?? 1) * sz, ry: rnd() * 3 });
}

function lantern(b: Builder, p: Place, h = 1.0): void {
  // Cột đèn kim loại, bóng xanh lơ luôn sáng.
  b.push(p);
  b.cyl(0.04, 0.05, h, 5, PAL.iron);
  b.box(0.3, 0.04, 0.04, PAL.ironDark, { x: 0.1, y: h });
  b.box(0.14, 0.1, 0.14, PAL.plasma, { x: 0.2, y: h - 0.08 }, 1.8);
  b.pop();
}

function barrel(b: Builder, p: Place): void {
  lootInto(b, "crate", p);
}

function crate(b: Builder, p: Place): void {
  // Thùng hàng kim loại có vạch cảnh báo và đèn khoá.
  b.push(p);
  b.block(0.44, 0.42, 0.44, PAL.hullPanelLight);
  b.block(0.46, 0.07, 0.46, PAL.hazard, { y: 0.17 });
  b.box(0.2, 0.05, 0.02, PAL.plasma, { y: 0.33, z: 0.225 }, 1.5);
  b.pop();
}

/** Nhà: tường kem, mái dốc hai mái lợp từng hàng ngói, cửa, cửa sổ sáng ban đêm. Mặt tiền nhìn về +z. */
function house(b: Builder, p: Place, w: number, d: number, h: number, roof: number, roofDark: number, opts: { chimney?: boolean; wall?: number } = {}): void {
  if (HD) return houseHd(b, p, w, d, h, roof, roofDark, !!opts.chimney);
  // Mô-đun ở (thay nhà mái ngói): vỏ kim loại, mái vòm dẹt theo màu công trình, cửa khoá khí, dải cửa sổ sáng.
  // Mặt tiền nhìn về +z.
  b.push(p);
  b.block(w, h, d, PAL.hullPanelLight);
  b.block(w + 0.06, 0.12, d + 0.06, PAL.ironDark);
  b.block(w + 0.06, 0.08, d + 0.06, PAL.ironDark, { y: h - 0.02 });
  b.addFn(new THREE.SphereGeometry(1, 10, 5, 0, TAU, 0, Math.PI / 2), (n) => (n.y > 0.75 ? roof : roofDark), { y: h + 0.06, sx: w * 0.42, sy: Math.min(w, d) * 0.32, sz: d * 0.42 });
  b.block(0.34, 0.6, 0.05, PAL.ironDark, { y: 0.05, z: d / 2 + 0.01 });
  b.box(0.26, 0.04, 0.02, PAL.plasma, { y: 0.67, z: d / 2 + 0.04 }, 1.6);
  for (const x of [-w * 0.3, w * 0.3]) if (Math.abs(x) >= 0.3) b.box(0.24, 0.12, 0.04, PAL.window, { x, y: h * 0.62, z: d / 2 + 0.02 }, 1.4);
  b.box(0.04, 0.12, d * 0.5, PAL.window, { x: w / 2 + 0.02, y: h * 0.62 }, 1.4);
  if (opts.chimney) {
    b.cyl(0.07, 0.09, 0.7, 6, PAL.iron, { x: w * 0.3, y: h, z: -d * 0.2 });
    b.box(0.08, 0.08, 0.08, PAL.engineFoe, { x: w * 0.3, y: h + 0.74, z: -d * 0.2 }, 2);
  }
  b.pop();
}

function watchtower(b: Builder, p: Place): void {
  // Cột cảm biến (thay chòi canh): bốn chân giàn sắt, sàn, đĩa ra-đa ngửa, đèn đỏ.
  b.push(p);
  const H = 2.2;
  for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) b.beam([x * 0.38, 0, z * 0.38], [x * 0.2, H, z * 0.2], 0.045, PAL.iron, 4);
  b.beam([-0.36, 0.5, 0.36], [0.28, 1.4, 0.28], 0.025, PAL.ironDark, 4);
  b.beam([0.36, 0.5, 0.36], [-0.28, 1.4, 0.28], 0.025, PAL.ironDark, 4);
  b.block(0.7, 0.08, 0.7, PAL.ironDark, { y: H });
  b.cone(0.5, 0.22, 10, PAL.hullPanelLight, { y: H + 0.55, rx: Math.PI * 0.8 });
  b.box(0.12, 0.12, 0.12, PAL.engineFoe, { y: H + 0.15 }, 2);
  b.pop();
}

function xMark(b: Builder, p: Place): void {
  // Dấu X phát sáng đỏ đánh dấu chỗ giấu rương.
  b.push(p);
  b.box(0.85, 0.03, 0.16, PAL.red, { ry: Math.PI / 4 }, 1.5);
  b.box(0.85, 0.03, 0.16, PAL.red, { ry: -Math.PI / 4 }, 1.5);
  b.pop();
}

function flowers(b: Builder, rnd: Rnd, R: R, n: number, avoid: number[][]): void {
  // Mầm tinh thể và sỏi phát sáng rải trên mặt hành tinh.
  const cols = [PAL.plasma, 0xffe066, PAL.blossom, 0xb18cff];
  for (let i = 0; i < n; i++) {
    const th = rnd() * TAU, k = Math.sqrt(rnd()) * 0.68;
    const [x, z] = at(R, th, k);
    if (avoid.some((a) => Math.hypot(a[0]! - x, a[1]! - z) < a[2]!)) continue;
    if (rnd() < 0.55) b.add(new THREE.OctahedronGeometry(1, 0), rnd() < 0.5 ? PAL.grassLight : PAL.palmB, { x, y: TOP + 0.08, z, sx: 0.045, sy: 0.1, sz: 0.045, ry: rnd() * 3 });
    else b.box(0.06, 0.06, 0.06, cols[Math.floor(rnd() * cols.length)]!, { x, y: TOP + 0.03, z }, 1.4);
  }
}

function beachBits(b: Builder, rnd: Rnd, R: R, n: number, avoidTh: number): void {
  // Mảnh vụn quanh chân hành tinh: đá nhỏ và mảnh kim loại trôi.
  for (let i = 0; i < n; i++) {
    const th = rnd() * TAU;
    if (Math.abs(((th - avoidTh + Math.PI * 3) % TAU) - Math.PI) < 0.45) continue;
    const [x, z] = at(R, th, 1.02 + rnd() * 0.08);
    if (rnd() < 0.6) rockLump(b, rnd, { x, y: 0.12 + rnd() * 0.25, z }, 0.12 + rnd() * 0.12);
    else b.box(0.22, 0.04, 0.12, rnd() < 0.5 ? PAL.iron : PAL.hullPanelLight, { x, y: 0.2 + rnd() * 0.2, z, ry: rnd() * 3, rz: rnd() - 0.5 });
  }
}

// ---------------- bến, bậc đá, đường mòn ----------------

function dockAndStairs(b: Builder, R: R, phi: number, look: Look, opts: { props: boolean }): void {
  // Cảng cập tàu: trên hành tinh là thang kim loại bám sườn xuống đầu cầu; trên trạm là tháp thang máy áp tường.
  // Cầu cảng giàn thép có đèn dẫn đường, vòng cập cảng dựng đứng ở cuối, bãi đáp lục giác phát sáng ở chỗ tàu đậu.
  const edge = R(phi);
  const ux = Math.cos(phi), uz = Math.sin(phi), ry = Math.PI / 2 - phi;
  let r0: number;
  if (look === "planet") {
    const n = 9, kA = 0.78, kB = 0.995;
    const rail: [number, number, number][][] = [[], []];
    for (let i = 0; i < n; i++) {
      const k = kA + (i + 0.5) * ((kB - kA) / n);
      const y = Math.max(0.44, surfaceY(PLANET_RINGS, k));
      b.box(0.72, 0.1, 0.26, i % 2 ? PAL.hullPanel : PAL.hullPanelDark, { x: ux * edge * k, y: y + 0.03, z: uz * edge * k, ry });
      [-1, 1].forEach((sg, j) => rail[j]!.push([ux * edge * k - uz * sg * 0.4, y + 0.35, uz * edge * k + ux * sg * 0.4]));
    }
    for (const r of rail) for (let i = 0; i < r.length - 1; i++) b.beam(r[i]!, r[i + 1]!, 0.03, PAL.ironDark, 4);
    r0 = edge * 0.99;
  } else {
    b.push({ x: ux * (edge + 0.28), z: uz * (edge + 0.28), ry });
    b.block(0.9, TOP + 0.12, 0.55, PAL.hullPanelDark);
    b.block(0.96, 0.1, 0.6, PAL.hazard, { y: TOP + 0.12 });
    b.box(0.08, TOP - 0.7, 0.02, PAL.plasma, { y: (TOP + 0.3) / 2 + 0.2, z: 0.28 }, 1.8);
    b.box(0.5, 0.6, 0.03, PAL.ironDark, { y: 0.75, z: 0.28 });
    b.pop();
    r0 = edge + 0.56;
  }
  const r1 = edge + 2.7;
  gantry(b, phi, r0, r1, { ring: true, props: opts.props });
  landingPad(b, ux * (edge + 3.4), uz * (edge + 3.4), 1.25);
}

/** Độ cao mặt thiên thể ở tỉ lệ bán kính k theo bộ vòng địa hình (để thang bám sườn). */
function surfaceY(rings: Ring[], k: number): number {
  if (k >= rings[0]!.k) return rings[0]!.y;
  for (let i = 0; i < rings.length - 1; i++) {
    const a = rings[i]!, c = rings[i + 1]!;
    if (k <= a.k && k >= c.k) return a.k === c.k ? c.y : a.y + ((c.y - a.y) * (a.k - k)) / (a.k - c.k);
  }
  return TOP;
}

/** Cầu cảng giàn thép từ r0 tới r1 theo hướng phi: sàn tấm kim loại, dầm dọc, giàn chéo, đèn dẫn đường hai mép. */
function gantry(b: Builder, phi: number, r0: number, r1: number, opts: { ring: boolean; props: boolean; w?: number }): void {
  const ux = Math.cos(phi), uz = Math.sin(phi);
  const len = r1 - r0, w = opts.w ?? 1.0;
  // khung cục bộ: +z hướng ra ngoài, x theo phương tiếp tuyến
  b.push({ x: ux * r0, z: uz * r0, ry: Math.PI / 2 - phi });
  const n = Math.max(2, Math.round(len / 0.32));
  for (let i = 0; i < n; i++) b.box(w, 0.07, len / n - 0.03, i % 2 ? PAL.iron : PAL.ironDark, { y: 0.44, z: (i + 0.5) * (len / n) });
  for (const sg of [-1, 1]) {
    const x = sg * (w / 2 - 0.04);
    b.beam([x, 0.36, 0], [x, 0.36, len], 0.05, PAL.ironDark, 4);
    b.beam([x, 0.08, 0.2], [x, 0.08, len], 0.04, PAL.ironDark, 4);
    for (let z = 0.2; z < len - 0.5; z += 0.6) {
      b.beam([x, 0.08, z], [x, 0.36, z + 0.3], 0.03, PAL.iron, 3);
      b.beam([x, 0.36, z + 0.3], [x, 0.08, z + 0.6], 0.03, PAL.iron, 3);
    }
    for (let z = 0.3; z <= len; z += 0.6) b.box(0.07, 0.06, 0.07, PAL.plasma, { x: sg * (w / 2 + 0.03), y: 0.5, z }, 2.2);
  }
  if (opts.ring) {
    // vòng cập cảng dựng đứng ở cuối cầu, quay mặt ra ngoài; đèn xen sọc cảnh báo; hai càng kẹp
    b.add(new THREE.TorusGeometry(0.85, 0.09, 6, 20), PAL.hullPanelLight, { y: 1.05, z: len });
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * TAU;
      b.box(0.11, 0.11, 0.13, k % 2 ? PAL.plasma : PAL.hazard, { x: Math.cos(a) * 0.85, y: 1.05 + Math.sin(a) * 0.85, z: len }, k % 2 ? 2 : 0);
    }
    for (const sg of [-1, 1]) b.beam([sg * 0.45, 0.44, len - 0.25], [sg * 1.0, 0.44, len + 0.55], 0.06, PAL.iron, 4);
  }
  if (opts.props) {
    crate(b, { x: 0.24, y: 0.48, z: 0.45 });
    crate(b, { x: -0.22, y: 0.48, z: 0.95, ry: 0.3 });
  }
  b.pop();
}

/** Bãi đáp lục giác phát sáng trên mặt phẳng, chỗ tàu đậu khi cập cảng. */
function landingPad(b: Builder, x: number, z: number, r: number): void {
  for (let k = 0; k < 6; k++) {
    const a0 = (k / 6) * TAU, a1 = ((k + 1) / 6) * TAU;
    const x0 = x + Math.cos(a0) * r, z0 = z + Math.sin(a0) * r, x1 = x + Math.cos(a1) * r, z1 = z + Math.sin(a1) * r;
    b.box(Math.hypot(x1 - x0, z1 - z0), 0.03, 0.09, PAL.plasma, { x: (x0 + x1) / 2, y: 0.03, z: (z0 + z1) / 2, ry: Math.atan2(-(z1 - z0), x1 - x0) }, 1.35);
  }
}

/** Đường mòn cát từ tâm đảo tới đầu bậc đá. */
function path(b: Builder, R: R, phi: number, fromK: number): void {
  // Lối đi lát tấm kim loại từ tâm ra đầu thang xuống cảng.
  const edge = R(phi);
  const ux = Math.cos(phi), uz = Math.sin(phi), px = -uz, pz = ux;
  const n = 6;
  for (let i = 0; i < n; i++) {
    const k0 = fromK + ((0.74 - fromK) * i) / n, k1 = fromK + ((0.74 - fromK) * (i + 1)) / n;
    const c0 = [ux * edge * k0, TOP + 0.02, uz * edge * k0];
    const c1 = [ux * edge * k1, TOP + 0.02, uz * edge * k1];
    const hw = 0.38;
    b.quad([c0[0]! - px * hw, c0[1]!, c0[2]! - pz * hw], [c1[0]! - px * hw, c1[1]!, c1[2]! - pz * hw], [c1[0]! + px * hw, c1[1]!, c1[2]! + pz * hw], [c0[0]! + px * hw, c0[1]!, c0[2]! + pz * hw], i % 2 ? PAL.ironDark : PAL.iron);
    if (i % 2 === 0) for (const sg of [-1, 1]) b.box(0.06, 0.04, 0.06, PAL.plasma, { x: c0[0]! + px * sg * (hw + 0.05), y: TOP + 0.04, z: c0[2]! + pz * sg * (hw + 0.05) }, 1.8);
  }
}

// ---------------- cột mốc ----------------

export function skullRock(b: Builder, p: Place, s = 1, tint: number = PAL.bone, ears = false): void {
  if (HD) return skullHd(b, p, s, ears ? 0xffb43a : 0x7affc8, ears);
  // ngửa mặt lên ~17° để camera (cúi 56°) nhìn thấy hốc mắt
  b.push({ ...p, s: (p.s ?? 1) * s, rx: -0.3 });
  const shade = tint === PAL.bone ? PAL.boneShade : 0x9a9488;
  const col = (n: THREE.Vector3): number => (n.y < -0.2 ? shade : n.y > 0.5 ? tint : n.z > 0.2 ? tint : shade);
  b.addFn(new THREE.IcosahedronGeometry(1.25, 1), col, { y: 1.55, sx: 1.08, sy: 0.95, sz: 0.92 });
  // gò má, hàm, răng
  b.addFn(new THREE.IcosahedronGeometry(0.7, 1), col, { x: 0, y: 0.85, z: 0.35, sx: 1.25, sy: 0.75, sz: 0.9 });
  b.block(1.25, 0.42, 0.9, tint, { y: 0.0, z: 0.25 });
  for (let i = 0; i < 6; i++) b.block(0.14, 0.22, 0.08, PAL.bone, { x: -0.43 + i * 0.172, y: 0.38, z: 0.72 });
  b.block(1.2, 0.08, 0.05, PAL.socket, { y: 0.34, z: 0.7 });
  // hốc mắt, mũi
  for (const x of [-0.47, 0.47]) b.ico(0.43, PAL.socket, { x, y: 1.5, z: 1.0, sx: 1.0, sy: 1.1, sz: 0.6 }, 1);
  b.add(new THREE.ConeGeometry(0.2, 0.36, 3), PAL.socket, { y: 1.0, z: 1.12, rx: Math.PI });
  if (ears)
    for (const x of [-1.25, 1.25]) {
      b.add(new THREE.CylinderGeometry(0.42, 0.42, 0.14, 10), tint, { x, y: 1.7, z: -0.1, rz: Math.PI / 2 });
      b.add(new THREE.CylinderGeometry(0.26, 0.26, 0.16, 10), PAL.blossom, { x: x * 1.03, y: 1.7, z: -0.06, rz: Math.PI / 2 });
    }
  b.pop();
}

function turtle(b: Builder, p: Place): void {
  // Vòm quan sát kính (thay tảng đá rùa): bệ kim loại, vòm kính xanh thẫm, sườn sắt bám theo mặt vòm, đèn đỉnh.
  b.push(p);
  b.cyl(1.3, 1.4, 0.35, 12, PAL.hullPanel);
  b.cyl(1.32, 1.32, 0.06, 12, PAL.hazard, { y: 0.32 });
  const RD = 1.15;
  b.addFn(new THREE.SphereGeometry(RD, 12, 6, 0, TAU, 0, Math.PI / 2), (_n, _c, f) => (f % 7 === 0 ? PAL.winDark : PAL.glass), { y: 0.38 }, 1.15);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU;
    const pt = (ph: number): [number, number, number] => [Math.cos(a) * Math.cos(ph) * (RD + 0.02), 0.38 + Math.sin(ph) * (RD + 0.02), Math.sin(a) * Math.cos(ph) * (RD + 0.02)];
    for (let k = 0; k < 3; k++) b.beam(pt((k / 3) * (Math.PI / 2)), pt(((k + 1) / 3) * (Math.PI / 2)), 0.035, PAL.ironDark, 4);
  }
  b.ico(0.12, PAL.plasma, { y: 0.38 + RD + 0.06 }, 0, 2);
  b.pop();
}

function ruinTower(b: Builder, rnd: Rnd, p: Place): void {
  // Trụ trạm gãy (thay tháp đèn đổ nát): bốn đốt kim loại, đỉnh gãy lởm chởm dầm, lỗ thủng, cửa sổ chớp tắt.
  b.push(p);
  for (let i = 0; i < 4; i++) {
    b.cyl(0.62 - i * 0.05, 0.66 - i * 0.05, 0.6, 8, i % 2 ? PAL.hullPanel : PAL.hullPanelDark, { y: i * 0.6 });
    b.cyl(0.68 - i * 0.05, 0.68 - i * 0.05, 0.06, 8, PAL.ironDark, { y: i * 0.6 + 0.56 });
  }
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * TAU + rnd() * 0.3, r1 = 0.6 + rnd() * 0.4;
    b.beam([Math.cos(a) * 0.45, 2.35, Math.sin(a) * 0.45], [Math.cos(a) * r1, 2.6 + rnd() * 0.7, Math.sin(a) * r1], 0.04, PAL.iron, 4);
  }
  b.box(0.3, 0.12, 0.05, PAL.plasma, { y: 0.8, z: 0.62 }, 1.4);
  b.box(0.3, 0.12, 0.05, PAL.winDark, { y: 1.6, z: 0.58 });
  b.box(0.36, 0.3, 0.06, PAL.breach, { y: 1.2, x: 0.3, z: 0.52, ry: -0.45 });
  b.box(0.18, 0.12, 0.07, PAL.fire, { y: 1.18, x: 0.31, z: 0.53, ry: -0.45 }, 1.5);
  b.block(0.5, 0.3, 0.4, PAL.hullPanelDark, { x: 1.1, y: 0, z: 0.5, ry: 0.5, rz: 0.15 });
  b.block(0.36, 0.22, 0.3, PAL.ironDark, { x: -0.9, y: 0, z: 0.8, ry: 1.2 });
  b.pop();
}

function bellTower(b: Builder, p: Place): void {
  // Tháp ra-đa (thay tháp chuông): bốn chân giàn thép thon dần, giằng ngang, sàn trên đỉnh, đèn đỏ.
  // Đĩa ra-đa quay là mesh riêng (bell()) đặt trên sàn.
  b.push(p);
  const H = 2.3;
  for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) b.beam([x * 0.55, 0, z * 0.55], [x * 0.32, H, z * 0.32], 0.05, PAL.iron, 4);
  for (const y of [0.75, 1.55]) {
    const w = 0.55 - (y / H) * 0.23;
    for (const sg of [-1, 1]) {
      b.box(w * 2, 0.04, 0.04, PAL.ironDark, { y, z: sg * w });
      b.box(0.04, 0.04, w * 2, PAL.ironDark, { y, x: sg * w });
    }
  }
  b.block(0.95, 0.1, 0.95, PAL.hullPanel, { y: H });
  b.block(1.2, 0.12, 1.2, PAL.hullPanelDark, {});
  b.box(0.1, 0.1, 0.1, PAL.engineFoe, { x: 0.42, y: H + 0.16, z: 0.42 }, 2);
  b.pop();
}

function bell(): THREE.BufferGeometry {
  // Đĩa ra-đa quay quanh trục đứng (thay quả chuông); gốc ở mặt sàn tháp.
  const b = new Builder();
  b.cyl(0.05, 0.07, 0.4, 6, PAL.iron);
  b.push({ y: 0.5, rx: -0.9 });
  b.cone(0.55, 0.25, 12, PAL.hullPanelLight, { rx: Math.PI });
  b.beam([0, 0, 0], [0, 0.45, 0], 0.025, PAL.ironDark, 4);
  b.ico(0.06, PAL.engineFoe, { y: 0.47 }, 0, 2);
  b.pop();
  return b.build()!;
}

function gullSpire(b: Builder, rnd: Rnd, p: Place): void {
  // Cột ăng-ten trên khối đá (thay cột đá tổ hải âu): giàn thép thon, đĩa thu sóng, đèn đỏ, hai drone đậu.
  b.push(p);
  b.addFn(new THREE.DodecahedronGeometry(0.9, 0), (n) => (n.y > 0.5 ? PAL.rockLight : n.y < -0.3 ? PAL.rockDark : PAL.rock), { y: 0.5, ry: rnd() * 3 });
  for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) b.beam([x * 0.3, 1.1, z * 0.3], [x * 0.06, 3.4, z * 0.06], 0.035, PAL.iron, 4);
  for (let i = 0; i < 4; i++) {
    const y = 1.5 + i * 0.5, w = 0.3 - ((y - 1.1) / 2.3) * 0.24;
    b.box(w * 2, 0.03, 0.03, PAL.ironDark, { y });
    b.box(0.03, 0.03, w * 2, PAL.ironDark, { y });
  }
  b.push({ x: 0.14, y: 2.6, rz: -1.1 });
  b.cone(0.38, 0.16, 10, PAL.hullPanelLight, { rx: Math.PI });
  b.pop();
  b.box(0.1, 0.1, 0.1, PAL.engineFoe, { y: 3.45 }, 2);
  for (const x of [-0.25, 0.3]) {
    const y = 1.34 + (x > 0 ? 0.08 : 0);
    b.box(0.16, 0.08, 0.16, PAL.gull, { x, y, z: 0.2 });
    b.box(0.05, 0.03, 0.05, PAL.beak, { x, y: y + 0.06, z: 0.29 }, 1.8);
  }
  b.pop();
}

function shipwreck(b: Builder, p: Place): void {
  // Xác phi thuyền: sườn sắt, tấm vỏ, ống động cơ gãy.
  b.push(p);
  for (let i = 0; i < 5; i++) {
    const z = -0.9 + i * 0.45, hg = 0.6 - Math.abs(i - 2) * 0.08;
    b.beam([-0.5, 0, z], [-0.58, hg, z], 0.045, PAL.iron, 4);
    b.beam([0.5, 0, z], [0.55, hg * 0.85, z], 0.045, PAL.iron, 4);
  }
  b.box(1.05, 0.08, 2.0, PAL.hullPanelDark, { y: 0.05 });
  b.box(0.08, 0.32, 1.5, PAL.hullPanel, { x: -0.54, y: 0.24, rz: 0.15 });
  b.cyl(0.28, 0.34, 0.7, 8, PAL.ironDark, { y: 0.3, z: -1.0, rx: -Math.PI / 2 - 0.2 });
  b.cyl(0.22, 0.22, 0.05, 8, PAL.breach, { y: 0.17, z: -1.68, rx: -Math.PI / 2 - 0.2 });
  b.beam([0, 0.05, 0.3], [0.45, 1.2, -0.2], 0.05, PAL.iron, 5);
  b.pop();
}

function hammock(b: Builder, a: number[], c: number[]): void {
  // Dây cáp chùng giữa hai cây tinh thể, treo đèn nhỏ xen màu.
  const n = 6;
  const pts: [number, number, number][] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    pts.push([a[0]! + (c[0]! - a[0]!) * t, a[1]! + (c[1]! - a[1]!) * t - Math.sin(t * Math.PI) * 0.35, a[2]! + (c[2]! - a[2]!) * t]);
  }
  for (let i = 0; i < n; i++) {
    b.beam(pts[i]!, pts[i + 1]!, 0.02, PAL.ironDark, 3);
    if (i > 0) b.box(0.07, 0.07, 0.07, i % 2 ? PAL.plasma : PAL.blossom, { x: pts[i]![0], y: pts[i]![1] - 0.06, z: pts[i]![2] }, 1.8);
  }
}

// ---------------- đặt đồ trên mặt đảo ----------------

class Spots {
  private taken: number[][] = [];
  constructor(private R: R, private rnd: Rnd) {}
  block(x: number, z: number, r: number): void {
    this.taken.push([x, z, r]);
  }
  /** Tìm chỗ trống trên mặt cỏ (kMax: tỉ lệ bán kính bờ tối đa). */
  find(r: number, kMin = 0, kMax = 0.62, tries = 40): [number, number] | null {
    for (let i = 0; i < tries; i++) {
      const th = this.rnd() * TAU, k = kMin + Math.sqrt(this.rnd()) * (kMax - kMin);
      const [x, z] = at(this.R, th, k);
      if (this.taken.some((t) => Math.hypot(t[0]! - x, t[1]! - z) < t[2]! + r)) continue;
      this.taken.push([x, z, r]);
      return [x, z];
    }
    return null;
  }
  get list(): number[][] {
    return this.taken;
  }
}

/** Góc đặt cột mốc: xa bến, ưu tiên phía sau đảo (−z, xa camera) để không che bến và tàu. */
function backAngle(phi: number): number {
  let best = 0, bestS = -1e9;
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * TAU;
    const away = Math.abs(((a - phi + Math.PI * 3) % TAU) - Math.PI);
    const s = away * 1.0 - Math.sin(a) * 1.2;
    if (s > bestS) {
      bestS = s;
      best = a;
    }
  }
  return best;
}

// ---------------- dựng đảo ----------------

/** Cấp công trình Hang ổ (lò rèn, xưởng tàu, quán rượu, bến cảng, hải đăng) để dựng đúng những gì đã xây. */
export type HomeLevels = Partial<Record<"forge" | "shipyard" | "tavern" | "harbor" | "lighthouse", number>>;

export function makeIsland(I: Island, home: HomeLevels = {}): IslandModel {
  const g = new THREE.Group();
  g.position.set(I.x, 0, I.z);
  const R = shapeOf(I);
  const rnd = rng(I.id * 7919 + 17 + Math.round(I.pa * 1000));
  const b = new Builder(I.kind !== "rock" && lookOf(I) === "station" ? K.plate : K.paint, 0.7);
  const model: IslandModel = { group: g, setChests: () => {}, setGold: () => {}, update: () => {} };
  const anim: ((t: number) => void)[] = [];

  if (I.kind === "rock") {
    // cụm thiên thạch lơ lửng (thay bãi đá): một khối lớn, vài khối nhỏ quanh, đôi khi một mũi tinh thể lấp lánh
    rockLump(b, rnd, { y: I.r * 0.38, sy: 1.1 + rnd() * 0.35 }, I.r * 0.58, false);
    const n = 3 + Math.floor(rnd() * 3);
    for (let i = 0; i < n; i++) {
      const th = rnd() * TAU;
      const [x, z] = at(R, th, 0.55 + rnd() * 0.35);
      rockLump(b, rnd, { x, y: 0.25 + rnd() * 0.7, z }, I.r * (0.14 + rnd() * 0.14), false);
    }
    if (rnd() < 0.6) bush(b, rnd, { x: (rnd() - 0.5) * 0.4, y: I.r * 0.85, z: (rnd() - 0.5) * 0.4 });
    g.add(mesh(b));
    return model;
  }

  const look = lookOf(I);
  const phi = I.dockAngle;
  if (look === "planet") planetBase(b, g, I, R, rnd, anim);
  else stationBase(b, I, R, rnd, phi);
  dockAndStairs(b, R, phi, look, { props: true });
  path(b, R, phi, I.kind === "home" ? 0.15 : 0.3);
  const spots = new Spots(R, rnd);
  // giữ trống lối đi và đầu thang
  for (let k = 0.15; k <= 0.8; k += 0.13) {
    const [x, z] = at(R, phi, k);
    spots.block(x, z, 0.55);
  }
  if (look === "planet") beachBits(b, rnd, R, 12, phi);

  if (I.kind === "home") {
    buildHome(b, g, I, R, rnd, spots, model, anim, home);
  } else {
    buildTreasure(b, g, I, R, rnd, spots, model, anim, look);
  }
  if (look === "planet") {
    const P = planetPal(I);
    for (let i = 0; i < 6; i++) {
      const th = rnd() * TAU, k = 0.12 + rnd() * 0.5;
      const [x, z] = at(R, th, k);
      if (spots.list.some((a) => Math.hypot(a[0]! - x, a[1]! - z) < a[2]! + 0.2)) continue;
      crater(b, x, z, 0.22 + rnd() * 0.3, P);
    }
    flowers(b, rnd, R, HD ? 90 : 40, spots.list);
    if (HD) scatterPlanet(b, R, TOP, P, spots.list, I.id * 7 + 3, I.kind === "home" ? [0xb06cff, 0x6ae0ff] : I.theme === 1 ? [0xffa03c, 0xff5a3c] : I.theme === 5 ? [0x8fe8ff, 0xb8a0ff] : [0xc07aff, 0x5ff0c8]);
    if (HD) planetTerrain(b, R, I.r, TOP, P, hdCraters, spots.list.map((q) => ({ x: q[0]!, z: q[1]!, r: q[2]! + 0.25 })), I.id * 13 + 5);
  }
  g.add(mesh(b));
  model.update = (t) => {
    for (const f of anim) f(t);
  };
  return model;
}

function mesh(b: Builder): THREE.Mesh {
  const m = new THREE.Mesh(b.build()!, litMaterial());
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

function buildHome(b: Builder, g: THREE.Group, I: Island, R: R, rnd: Rnd, spots: Spots, model: IslandModel, anim: ((t: number) => void)[], home: HomeLevels): void {
  // tảng đá đầu lâu trên một gò đất ở phía sau, nhìn về bến (về phía camera)
  const [sx, sz] = at(R, -Math.PI / 2, 0.42);
  const HH = 0.55;
  hill(b, sx, sz + 0.2, 2.05, HH, 3, PLANET_PALS.home);
  skullRock(b, { x: sx, y: TOP + HH - 0.05, z: sz - 0.2 }, 1.0);
  spots.block(sx, sz + 0.2, 2.2);
  // quán rượu, lán, chòi canh
  const [hx, hz] = at(R, Math.PI * 0.95, 0.45);
  house(b, { x: hx, y: TOP, z: hz, ry: 0.25 }, 1.5, 1.15, 0.95, PAL.roofRed, PAL.roofRedDark, { chimney: true });
  spots.block(hx, hz, 1.1);
  const [ax, az] = at(R, -0.15, 0.5);
  house(b, { x: ax, y: TOP, z: az, ry: -0.35 }, 1.1, 0.9, 0.8, PAL.roofTeal, PAL.roofTealDark);
  spots.block(ax, az, 0.9);
  const [tx, tz] = at(R, Math.PI * 0.3, 0.6);
  if ((home.lighthouse ?? 0) >= 1) lighthouse(b, { x: tx, y: TOP, z: tz }, home.lighthouse ?? 1);
  else watchtower(b, { x: tx, y: TOP, z: tz });
  spots.block(tx, tz, 0.8);
  // lò rèn sau lán: lò lửa, đe, giá vũ khí (cấp 2), ống khói bốc lửa vàng (cấp 3)
  const [ox, oz] = at(R, -0.78, 0.7);
  forge(b, { x: ox, y: TOP, z: oz, ry: -0.6 }, home.forge ?? 1);
  spots.block(ox, oz, 0.9);
  // quán rượu cấp 2: dây đèn lồng; cấp 3: bàn thùng gỗ ngoài sân
  if ((home.tavern ?? 1) >= 2) {
    const [qx, qz] = at(R, Math.PI * 0.82, 0.3);
    b.cyl(0.04, 0.05, 1.3, 5, PAL.woodDark, { x: qx, y: TOP, z: qz });
    for (let i = 0; i < 5; i++) {
      const k = (i + 0.5) / 5;
      b.box(0.1, 0.12, 0.1, i % 2 ? PAL.lamp : PAL.ruby, { x: hx + (qx - hx) * k, y: TOP + 1.25 - Math.sin(k * Math.PI) * 0.22, z: hz + 0.35 + (qz - hz - 0.35) * k }, 1);
    }
  }
  if ((home.tavern ?? 1) >= 3)
    for (const [dx, dz] of [[-0.9, 1.1], [0.1, 1.35]] as [number, number][]) {
      lootInto(b, "crate", { x: hx + dx, y: TOP, z: hz + dz });
      for (const s of [-1, 1]) b.cyl(0.09, 0.09, 0.22, 6, PAL.wood, { x: hx + dx + s * 0.38, y: TOP, z: hz + dz + 0.1 });
    }
  // cột cờ cạnh đầu lâu, cờ bay (mesh riêng để phất phơ)
  const fx = sx + 1.5, fz = sz - 0.1;
  b.cyl(0.05, 0.06, 3.6, 5, PAL.iron, { x: fx, y: TOP + HH, z: fz });
  const fb = new Builder();
  flag(fb, 1.0, 0.68, ["kkkkkkk", "kkwwwkk", "kwkwkwk", "kkwwwkk", "kwkkkwk"], { k: PAL.black, w: PAL.bone });
  const fl = new THREE.Mesh(fb.build()!, litMaterial());
  fl.castShadow = true;
  fl.position.set(fx, TOP + HH + 3.55, fz);
  g.add(fl);
  // cờ bay về phía phải (ra xa đầu lâu)
  anim.push((t) => (fl.rotation.y = Math.PI + Math.sin(t * 2.6) * 0.22 + Math.sin(t * 7.1) * 0.05));
  // đèn dọc đường, thùng gỗ, cây
  for (const k of [0.32, 0.6]) {
    const [lx, lz] = at(R, Math.PI / 2 + 0.22, k);
    lantern(b, { x: lx, y: TOP, z: lz });
  }
  const [cx, cz] = at(R, Math.PI / 2 + 0.7, 0.56);
  barrel(b, { x: cx, y: TOP, z: cz });
  barrel(b, { x: cx + 0.45, y: TOP, z: cz - 0.1 });
  crate(b, { x: cx + 0.2, y: TOP, z: cz + 0.4, ry: 0.4 });
  spots.block(cx, cz, 0.8);
  for (let i = 0; i < 3; i++) {
    const s = spots.find(0.75, 0.2, 0.66);
    if (s) palm(b, rnd, { x: s[0], y: TOP, z: s[1] }, 1.9 + rnd() * 0.4);
  }
  for (let i = 0; i < 3; i++) {
    const s = spots.find(0.45, 0.2, 0.68);
    if (s) bush(b, rnd, { x: s[0], y: TOP, z: s[1] });
  }
  // đèn hiệu dẫn đường hai bên lối vào cảng (đỏ bên trái, xanh lá bên phải), lơ lửng
  for (const sg of [-1, 1]) {
    const e = R(I.dockAngle) + 2.4;
    const bx = Math.cos(I.dockAngle) * e - Math.sin(I.dockAngle) * sg * 2.2, bz = Math.sin(I.dockAngle) * e + Math.cos(I.dockAngle) * sg * 2.2;
    b.cyl(0.24, 0.24, 0.05, 8, PAL.ironDark, { x: bx, y: 0.22, z: bz });
    b.add(new THREE.OctahedronGeometry(0.2, 0), sg < 0 ? PAL.engineFoe : 0x6aff8a, { x: bx, y: 0.6, z: bz, sy: 1.5 }, 2);
  }
  // xưởng đóng tàu ngoài quỹ đạo: bệ kim loại lơ lửng cạnh hành tinh, nối bằng cầu ngắn; cấp 2 có khung sườn tàu lớn
  const yA = Math.PI * 0.78;
  const [rx, rz] = at(R, yA, 1.38);
  const [jx, jz] = at(R, yA, 0.99);
  b.beam([jx, 0.4, jz], [rx, 0.4, rz], 0.08, PAL.ironDark, 4);
  b.block(1.5, 0.1, 3.0, PAL.hullPanelDark, { x: rx, y: 0.3, z: rz, ry: 0.85 });
  for (const [dx, dz] of [[-0.7, -1.45], [0.7, -1.45], [-0.7, 1.45], [0.7, 1.45]] as [number, number][]) {
    const c = Math.cos(0.85), sn = Math.sin(0.85);
    b.box(0.1, 0.08, 0.1, PAL.plasma, { x: rx + dx * c + dz * sn, y: 0.44, z: rz - dx * sn + dz * c }, 2);
  }
  if ((home.shipyard ?? 1) >= 2) shipFrame(b, { x: rx, y: 0.4, z: rz, ry: 0.85 });
  else {
    b.push({ x: rx, y: 0.4, z: rz, ry: 0.85 });
    b.block(0.55, 0.18, 1.1, PAL.hullPanel);
    b.block(0.45, 0.04, 0.95, PAL.hullPanelLight, { y: 0.15 });
    b.cyl(0.12, 0.14, 0.3, 6, PAL.ironDark, { z: -0.55, y: 0.1, rx: -Math.PI / 2 });
    b.pop();
  }
  // bến cảng mở rộng: cầu tàu thứ hai; cấp 2 thêm cần cẩu và hàng chất đống
  if ((home.harbor ?? 0) >= 1) pier(b, R, I.dockAngle + 0.62, home.harbor ?? 1);

  model.anchors = { vault: [sx, sz, TOP + HH + 2.75, 2.6], tavern: [hx, hz, TOP + 1.55, 2.0], market: [ax, az, TOP + 1.35, 1.7], lighthouse: [tx, tz, TOP + ((home.lighthouse ?? 0) >= 1 ? 2.7 : 1.9), 1.5], forge: [ox, oz, TOP + 1.75, 1.7], shipyard: [rx, rz, 1.15, 2.8] };

  // đống vàng trước miệng đầu lâu: lớn dần theo số vàng đã cất
  const pileAt = { x: sx, z: sz + 1.05 };
  const PY = TOP + HH + 0.02;
  let level = -1, pile: THREE.Mesh | null = null;
  model.setGold = (gold: number) => {
    const L = Math.min(9, Math.floor(gold / 120));
    if (L === level) return;
    level = L;
    if (pile) {
      g.remove(pile);
      pile.geometry.dispose();
    }
    const pb = new Builder();
    const r0 = 0.28 + L * 0.06;
    pb.cone(r0, 0.16 + L * 0.05, 9, PAL.gold, { x: pileAt.x, y: PY, z: pileAt.z });
    pb.cone(r0 * 0.6, 0.1 + L * 0.04, 7, PAL.goldDark, { x: pileAt.x + r0 * 0.5, y: PY, z: pileAt.z + 0.1 });
    const pr = rng(7);
    for (let i = 0; i < 4 + L * 2; i++) {
      const a = pr() * TAU, d = r0 * (0.6 + pr() * 0.7);
      pb.cyl(0.07, 0.07, 0.025, 6, pr() < 0.8 ? PAL.gold : PAL.goldDark, { x: pileAt.x + Math.cos(a) * d, y: PY + 0.01, z: pileAt.z + Math.sin(a) * d * 0.8 });
    }
    for (let i = 0; i < Math.min(3, Math.floor(L / 2)); i++) lootInto(pb, "chest", { x: pileAt.x - 0.75 + i * 0.6, y: PY, z: pileAt.z - 0.25 + (i % 2) * 0.15, ry: (i - 1) * 0.3 });
    if (L >= 3) pb.ico(0.09, PAL.gem, { x: pileAt.x, y: PY + 0.2 + L * 0.05, z: pileAt.z }, 0);
    if (L >= 5) pb.ico(0.09, PAL.ruby, { x: pileAt.x + 0.2, y: PY + 0.12 + L * 0.04, z: pileAt.z + 0.1 }, 0);
    pile = mesh(pb);
    g.add(pile);
  };
  model.setGold(0);
}

/** Hải đăng sọc đỏ trắng, ban công, buồng đèn sáng ban đêm. Cấp 2 cao hơn, đèn lớn hơn. */
function lighthouse(b: Builder, p: Place, level: number): void {
  // Tháp đèn hiệu (thay hải đăng): thân kim loại thon, dải cảnh báo đỏ, buồng đèn xanh lơ luôn sáng, ăng-ten.
  // Cấp 2 cao hơn.
  b.push(p);
  const H = level >= 2 ? 3.4 : 2.6, n = level >= 2 ? 5 : 4;
  for (let i = 0; i < n; i++) {
    const y0 = (i / n) * H, y1 = ((i + 1) / n) * H, r0 = 0.5 - (i / n) * 0.2, r1 = 0.5 - ((i + 1) / n) * 0.2;
    b.cyl(r1, r0, y1 - y0, 8, i % 2 ? PAL.red : PAL.hullPanelLight, { y: y0 });
  }
  b.box(0.22, 0.32, 0.05, PAL.ironDark, { y: 0.16, z: 0.48 });
  b.cyl(0.5, 0.5, 0.08, 8, PAL.ironDark, { y: H });
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU;
    b.box(0.04, 0.22, 0.04, PAL.ironDark, { x: Math.cos(a) * 0.45, y: H + 0.15, z: Math.sin(a) * 0.45 });
  }
  b.cyl(0.26, 0.26, 0.4, 8, PAL.plasma, { y: H + 0.08 }, 2);
  b.cyl(0.36, 0.36, 0.06, 8, PAL.ironDark, { y: H + 0.48 });
  b.beam([0, H + 0.54, 0], [0, H + 1.2, 0], 0.025, PAL.iron, 4);
  b.ico(0.06, PAL.engineFoe, { y: H + 1.22 }, 0, 2);
  b.pop();
}

/** Lò rèn: lò đá miệng lửa, đe sắt, thùng nước; cấp 2 giá vũ khí; cấp 3 ống khói cao viền vàng. */
function forge(b: Builder, p: Place, level: number): void {
  b.push(p);
  b.block(0.9, 0.75, 0.7, PAL.stoneDark);
  b.block(0.96, 0.08, 0.76, PAL.stone, { y: 0.75 });
  b.box(0.42, 0.3, 0.04, 0xff7a2a, { y: 0.3, z: 0.36 }, 1.6);
  b.block(0.3, level >= 3 ? 1.4 : 0.9, 0.3, PAL.stone, { x: -0.22, y: 0.8, z: -0.12 });
  if (level >= 3) b.block(0.36, 0.08, 0.36, PAL.gold, { x: -0.22, y: 2.2, z: -0.12 });
  // đe và búa
  b.block(0.2, 0.25, 0.16, PAL.woodDark, { x: 0.85, z: 0.25 });
  b.block(0.4, 0.13, 0.18, PAL.iron, { x: 0.85, y: 0.25, z: 0.25 });
  b.box(0.06, 0.06, 0.3, PAL.woodDark, { x: 0.8, y: 0.42, z: 0.25, ry: 0.5 });
  lootInto(b, "crate", { x: -0.75, z: 0.35 });
  if (level >= 2) {
    b.block(0.06, 0.7, 0.06, PAL.woodDark, { x: 1.25, z: -0.3 });
    b.block(0.06, 0.7, 0.06, PAL.woodDark, { x: 1.25, z: 0.35 });
    b.box(0.06, 0.06, 0.7, PAL.woodDark, { x: 1.25, y: 0.62, z: 0.02 });
    for (let i = 0; i < 3; i++) b.box(0.05, 0.55, 0.05, PAL.iron, { x: 1.2, y: 0.35, z: -0.18 + i * 0.2, rx: 0.15 });
  }
  b.pop();
}

/** Khung sườn tàu lớn đang đóng trên đường trượt gỗ, cạnh cần cẩu. */
function shipFrame(b: Builder, p: Place): void {
  // Khung sườn phi thuyền đang đóng trên bệ, cạnh cần cẩu kim loại.
  b.push(p);
  b.block(0.9, 0.06, 2.6, PAL.hullPanelDark);
  b.box(0.08, 0.12, 2.5, PAL.ironDark, { y: 0.25 });
  for (let i = 0; i < 6; i++) {
    const z = -1.05 + i * 0.42, w = 0.5 - Math.abs(i - 2.5) * 0.06;
    for (const sg of [-1, 1]) b.beam([0, 0.25, z], [sg * w, 0.85, z], 0.035, PAL.iron, 4);
  }
  b.box(0.06, 0.06, 2.3, PAL.hullPanelLight, { y: 0.85, x: 0.42 });
  b.box(0.06, 0.06, 2.3, PAL.hullPanelLight, { y: 0.85, x: -0.42 });
  b.beam([0.9, 0, -0.9], [0.9, 2.1, -0.9], 0.06, PAL.iron, 5);
  b.beam([0.9, 2.0, -0.9], [0.1, 2.25, -0.2], 0.04, PAL.ironDark, 4);
  b.beam([0.12, 2.22, -0.22], [0.12, 1.3, -0.22], 0.015, PAL.ironDark, 3);
  b.box(0.08, 0.08, 0.08, PAL.engineFoe, { x: 0.9, y: 2.16, z: -0.9 }, 2);
  lootInto(b, "crate", { x: 0.12, y: 1.05, z: -0.22, s: 0.6 });
  b.pop();
}

/** Cầu tàu phụ của Bến cảng mở rộng; cấp 2 có cần cẩu và hàng chất đống. */
function pier(b: Builder, R: R, phi: number, level: number): void {
  // Cầu cảng phụ của Bến cảng mở rộng; cấp 2 có cần cẩu kim loại và hàng chất đống.
  const edge = R(phi);
  const ux = Math.cos(phi), uz = Math.sin(phi);
  const ry = Math.PI / 2 - phi;
  const r0 = edge * 0.99, r1 = edge + 2.2;
  gantry(b, phi, r0, r1, { ring: false, props: false, w: 0.8 });
  lootInto(b, "chest", { x: ux * (r1 - 0.35), y: 0.47, z: uz * (r1 - 0.35), ry });
  if (level >= 2) {
    lootInto(b, "ironbox", { x: ux * (r0 + 0.6), y: 0.47, z: uz * (r0 + 0.6), ry });
    lootInto(b, "crate", { x: ux * (r0 + 0.6) - uz * 0.05, y: 0.83, z: uz * (r0 + 0.6) + ux * 0.05, ry });
    const cx = ux * (r1 - 0.9) + uz * 0.3, cz = uz * (r1 - 0.9) - ux * 0.3;
    b.beam([cx, 0.47, cz], [cx, 2.2, cz], 0.06, PAL.iron, 5);
    b.beam([cx, 2.1, cz], [cx + ux * 0.9, 2.3, cz + uz * 0.9], 0.04, PAL.ironDark, 4);
    b.beam([cx + ux * 0.88, 2.28, cz + uz * 0.88], [cx + ux * 0.88, 1.2, cz + uz * 0.88], 0.015, PAL.ironDark, 3);
    b.box(0.08, 0.08, 0.08, PAL.engineFoe, { x: cx, y: 2.25, z: cz }, 2);
    lootInto(b, "crate", { x: cx + ux * 0.88, y: 0.95, z: cz + uz * 0.88, s: 0.6 });
  }
}

function buildTreasure(b: Builder, g: THREE.Group, I: Island, R: R, rnd: Rnd, spots: Spots, model: IslandModel, anim: ((t: number) => void)[], look: Look): void {
  const phi = I.dockAngle;
  const la = backAngle(phi);
  const [lx, lz] = at(R, la, I.theme === 3 ? 0.4 : 0.36);
  // cột mốc quay mặt về phía camera (nam, +z), nghiêng nhẹ về tâm đảo để không quay lưng ra biển
  const toCenter = -la + Math.PI / 2 + Math.PI;
  const dc = Math.atan2(Math.sin(toCenter), Math.cos(toCenter));
  const face = Math.max(-0.6, Math.min(0.6, dc));
  const treeKind = I.theme;
  // cột mốc đứng trên gò đất (trừ Đảo Dừa: rừng dừa trên bãi bằng)
  const HH = I.theme === 0 ? 0 : 0.5;
  const hr = [0, 1.55, 1.75, 1.45, 1.3, 1.35][I.theme] ?? 1.4;
  if (HH) hill(b, lx, lz, hr, HH, I.id + 1, look === "planet" ? planetPal(I) : null);
  const ly = TOP + HH;
  switch (I.theme) {
    case 0: {
      // Đảo Dừa: rừng dừa, võng, chòi lá, đống dừa
      const [hx, hz] = at(R, la + 0.9, 0.42);
      house(b, { x: hx, y: TOP, z: hz, ry: rnd() * 0.6 - 0.3 }, 1.0, 0.85, 0.7, PAL.straw, PAL.strawDark, { wall: PAL.woodLight });
      spots.block(hx, hz, 0.9);
      const p1 = at(R, la - 0.35, 0.45), p2 = at(R, la + 0.2, 0.47);
      palm(b, rnd, { x: p1[0], y: TOP, z: p1[1] }, 2.1);
      palm(b, rnd, { x: p2[0], y: TOP, z: p2[1] }, 2.0);
      hammock(b, [p1[0], TOP + 1.0, p1[1]], [p2[0], TOP + 1.0, p2[1]]);
      spots.block(p1[0], p1[1], 0.6);
      spots.block(p2[0], p2[1], 0.6);
      for (let i = 0; i < 6; i++) b.ico(0.12, PAL.coconut, { x: lx + (rnd() - 0.5) * 0.5, y: TOP + 0.1 + (i > 3 ? 0.15 : 0), z: lz + (rnd() - 0.5) * 0.4 });
      break;
    }
    case 1:
      // Đảo Sọ Khỉ: đầu lâu khỉ tai tròn, chuối
      skullRock(b, { x: lx, y: ly - 0.05, z: lz, ry: face }, 0.8, 0xd9d2bf, true);
      spots.block(lx, lz, hr + 0.2);
      break;
    case 2:
      // Vịnh Rùa: tảng đá rùa khổng lồ
      turtle(b, { x: lx, y: ly, z: lz, ry: face });
      spots.block(lx, lz, hr + 0.2);
      break;
    case 3: {
      // Đảo Bão: tháp đèn đổ nát, cây chết, xác tàu trên bãi
      ruinTower(b, rnd, { x: lx, y: ly, z: lz });
      spots.block(lx, lz, hr + 0.2);
      const st = look === "station";
      const [wx, wz] = at(R, la + 1.4, st ? 0.6 : 0.88);
      shipwreck(b, { x: wx, y: st ? TOP : 0.25, z: wz, ry: -la - 1.0, rz: st ? 0.06 : 0.2 });
      if (st) spots.block(wx, wz, 1.2);
      break;
    }
    case 4: {
      // Đảo Chuông: tháp chuông, chuông vàng đung đưa, nhà nguyện mái xanh
      bellTower(b, { x: lx, y: ly, z: lz, ry: face });
      spots.block(lx, lz, hr + 0.2);
      const bl = new THREE.Mesh(bell(), litMaterial());
      bl.castShadow = true;
      bl.position.set(lx, ly + 2.4, lz);
      bl.rotation.order = "YXZ";
      bl.rotation.y = face;
      g.add(bl);
      anim.push((t) => (bl.rotation.y = face + t * 0.9));
      const [hx, hz] = at(R, la + 1.0, 0.42);
      house(b, { x: hx, y: TOP, z: hz, ry: rnd() * 0.4 - 0.2 }, 1.2, 0.9, 0.85, PAL.roofBlue, PAL.roofBlueDark);
      spots.block(hx, hz, 1.0);
      break;
    }
    default:
      // Mũi Hải Âu: cột đá cao, tổ chim
      gullSpire(b, rnd, { x: lx, y: ly - 0.1, z: lz });
      spots.block(lx, lz, hr + 0.2);
      break;
  }

  // dấu X
  const xs = spots.find(0.5, 0.1, 0.4);
  if (xs) xMark(b, { x: xs[0], y: TOP + 0.02, z: xs[1] });

  // cây theo chủ đề
  const nTrees = treeKind === 0 ? 7 : 6;
  for (let i = 0; i < nTrees; i++) {
    const s = spots.find(treeKind === 0 ? 0.7 : 0.6, 0.15, 0.64);
    if (!s) continue;
    const p = { x: s[0], y: TOP, z: s[1] };
    if (look === "station") stationProp(b, rnd, p, i);
    else if (treeKind === 0) palm(b, rnd, p, 1.8 + rnd() * 0.5);
    else if (treeKind === 1) i % 2 ? palm(b, rnd, p, 1.8, PAL.banana) : roundTree(b, rnd, p);
    else if (treeKind === 2) i % 2 ? roundTree(b, rnd, p, true) : palm(b, rnd, p, 1.9);
    else if (treeKind === 3) i % 2 ? deadTree(b, rnd, p) : pine(b, rnd, p);
    else if (treeKind === 4) roundTree(b, rnd, p, i % 3 === 0);
    else pine(b, rnd, p);
  }
  for (let i = 0; i < 5; i++) {
    const s = spots.find(0.4, 0.2, 0.7);
    if (!s) continue;
    if (look === "station") stationProp(b, rnd, { x: s[0], y: TOP, z: s[1] }, i + 1);
    else bush(b, rnd, { x: s[0], y: TOP, z: s[1] });
  }

  // đống rương ở đầu bậc đá; dựng lại khi số rương đổi
  const [cx, cz] = at(R, phi + 0.38, 0.55);
  spots.block(cx, cz, 0.8);
  let count = -1, pile: THREE.Mesh | null = null;
  model.setChests = (n: number) => {
    if (n === count) return;
    count = n;
    if (pile) {
      g.remove(pile);
      pile.geometry.dispose();
      pile = null;
    }
    if (n <= 0) return;
    const pb = new Builder();
    for (let i = 0; i < n; i++) lootInto(pb, "chest", { x: cx + (i % 2) * 0.66 - 0.33, y: TOP + Math.floor(i / 2) * 0.44, z: cz, ry: -phi + Math.PI / 2 + ((i * 3) % 5) * 0.05 });
    pile = mesh(pb);
    g.add(pile);
  };
  model.setChests(I.chests);
}
