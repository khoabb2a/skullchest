import { BALANCE } from "../data/balance";
import { makeRng, TAU, type Rng } from "./math";
import type { Island } from "./state";

/** Tên đảo kho báu; vị trí trong danh sách là chủ đề cột mốc mà phần vẽ dựng cho đảo đó. */
export const TREASURE_NAMES = ["Hành Tinh Pha Lê", "Hành Tinh Sọ Khỉ", "Trạm Vòm Rùa", "Trạm Bão Điện", "Trạm Ra-đa", "Hành Tinh Drone"];

/** Bán kính bờ đảo theo góc θ (đo bằng atan2(z, x) quanh tâm đảo). Shader nước dùng đúng hàm này. */
export function islandRadiusAt(I: Island, theta: number): number {
  return I.r * (1 + 0.13 * Math.sin(3 * theta + I.pa) + 0.07 * Math.sin(5 * theta + I.pb));
}

/** Khoảng cách tới bờ đảo (âm khi ở trên đảo). */
export function islandDistance(I: Island, x: number, z: number): number {
  const dx = x - I.x, dz = z - I.z;
  return Math.hypot(dx, dz) - islandRadiusAt(I, Math.atan2(dz, dx));
}

function makeIsland(rng: Rng, id: number, kind: Island["kind"], name: string, x: number, z: number, r: number, maxChests: number): Island {
  const I: Island = {
    id, kind, name, x, z, r,
    pa: rng.range(0, TAU),
    pb: rng.range(0, TAU),
    dockAngle: 0, dockX: x, dockZ: z,
    chests: maxChests, maxChests,
    theme: kind === "treasure" ? TREASURE_NAMES.indexOf(name) : -1,
  };
  // bến hướng về phía Hang ổ (tâm bản đồ); Hang ổ thì bến hướng về phía nam (+z, phía camera)
  I.dockAngle = kind === "home" ? Math.PI / 2 : Math.atan2(-z, -x);
  const edge = islandRadiusAt(I, I.dockAngle);
  I.dockX = x + Math.cos(I.dockAngle) * (edge + 3.4);
  I.dockZ = z + Math.sin(I.dockAngle) * (edge + 3.4);
  return I;
}

/** Bố cục bản đồ: số đảo kho báu, rương mỗi đảo, khoảng cách từ bến, số bãi đá, đảo pháo đài. */
export interface MapLayout {
  radius: number;
  islands: number;
  chests: number;
  dist: [number, number];
  rocks: number;
  /** Có đảo pháo đài (màn Chiếm đảo): thêm một đảo không rương. */
  fort?: boolean;
}

/** Bản đồ biển mở (Biển êm): Hang ổ ở giữa, 4 đảo kho báu xa, ~10 bãi đá. */
export const OPEN_SEA: MapLayout = { radius: BALANCE.worldRadius, islands: 4, chests: 4, dist: [55, 74], rocks: 17 };

/** Sinh bản đồ từ seed: bến (Hang ổ) ở giữa, đảo kho báu rải quanh, bãi đá ngẫu nhiên. */
export function generateIslands(seed: number, L: MapLayout = OPEN_SEA): Island[] {
  const rng = makeRng(seed ^ 0x9e3779b9);
  const out: Island[] = [];
  let id = 0;
  out.push(makeIsland(rng, id++, "home", "Hang ổ", 0, 0, 5, 0));

  const n = L.islands + (L.fort ? 1 : 0);
  const base = rng.range(0, TAU);
  const names = [...TREASURE_NAMES];
  for (let i = 0; i < n; i++) {
    const a = base + (i / n) * TAU + rng.range(-0.3, 0.3);
    const fort = !!L.fort && i === n - 1;
    const d = fort ? L.dist[1] : rng.range(L.dist[0], L.dist[1]);
    const name = names.splice(rng.int(0, names.length - 1), 1)[0] ?? `Trạm ${i + 1}`;
    const I = makeIsland(rng, id++, "treasure", name, Math.cos(a) * d, Math.sin(a) * d, fort ? rng.range(5.6, 6.2) : rng.range(4.8, 5.8), fort ? 0 : L.chests);
    if (fort) I.fort = true;
    out.push(I);
  }

  const R = L.radius - 16;
  for (let k = 0, m = 0; k < 300 && m < L.rocks; k++) {
    const x = rng.range(-R, R), z = rng.range(-R, R);
    if (Math.hypot(x, z) < 15 || Math.hypot(x, z) > R) continue;
    if (out.some((I) => Math.hypot(I.x - x, I.z - z) < I.r + 9)) continue;
    out.push(makeIsland(rng, id++, "rock", "", x, z, rng.range(1.3, 2.4), 0));
    m++;
  }
  return out;
}

/** Một điểm ngoài biển, cách các đảo và (tuỳ chọn) cách một điểm cho trước. */
export function freeSeaPoint(rng: Rng, islands: Island[], minR: number, maxR: number, awayX = 0, awayZ = 0, awayMin = 0): [number, number] {
  for (let k = 0; k < 120; k++) {
    const a = rng.range(0, TAU), d = rng.range(minR, maxR);
    const x = Math.cos(a) * d, z = Math.sin(a) * d;
    if (Math.hypot(x - awayX, z - awayZ) < awayMin) continue;
    if (islands.some((I) => islandDistance(I, x, z) < 5)) continue;
    return [x, z];
  }
  return [maxR, 0];
}
