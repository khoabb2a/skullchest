import * as THREE from "three";
import { Builder } from "./builder";
import { HD } from "./gfx";
import { krakenHd, tentacleHd } from "./hd/decor";
import { K } from "./hd/kinds";
import { litMaterial } from "./materials";
import { PAL } from "./palette";

// Quái biển và vật thể sự kiện dựng bằng code: đầu Kraken, xúc tu, cá voi, mìn nổi, các kiểu đạn.
// Mỗi mô hình là một mesh; phần nhô khỏi mặt nước do view.ts điều khiển theo trạng thái lõi.

// Quái xúc tu vũ trụ (thay Kraken): da tím than, đốm phát quang xanh ngọc, giác hút tím sáng.
const K_SKIN = 0x3a2a6a;
const K_DARK = 0x1e1640;
const K_SPOT = 0x4fe0d8;
const K_PINK = 0xa070ff;
const K_GLOW = 1.6;

function mesh(b: Builder): THREE.Mesh {
  const m = new THREE.Mesh(b.build()!, litMaterial());
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

/** Đầu Kraken: vòm thịt tím cao, đốm hồng, hai mắt vàng phát sáng đồng tử dọc ở sườn trước (nhìn từ trên vẫn thấy),
 * mày cau, miệng răng ngà sát mặt nước, các xúc tu ngắn ôm quanh chân. Mặt quay về +z. Cao ~2,1. */
export function makeKrakenHead(): THREE.Group {
  const b = new Builder();
  if (HD) {
    krakenHd(b);
    return new THREE.Group().add(mesh(b));
  }
  const SX = 1.9, SY = 2.1, SZ = 2.15;
  const surf = (th: number, ph: number, k = 1): { x: number; y: number; z: number } => ({
    x: Math.sin(ph) * Math.sin(th) * SX * k,
    y: Math.cos(ph) * SY * k,
    z: Math.sin(ph) * Math.cos(th) * SZ * k,
  });
  b.addFn(new THREE.SphereGeometry(1, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), (n) => (n.y > 0.82 ? 0x4a3a86 : n.y > 0.3 ? K_SKIN : K_DARK), { sx: SX, sy: SY, sz: SZ });
  b.cyl(SX * 1.04, SX * 1.1, 0.3, 16, K_DARK, { y: -0.25, sz: SZ / SX });
  // đốm hồng nằm trên mặt vòm (phía sau và hai bên)
  const spots: [number, number, number][] = [[2.4, 0.5, 0.3], [3.0, 0.75, 0.26], [-2.5, 0.6, 0.28], [1.6, 1.0, 0.22], [-1.5, 0.95, 0.24], [3.6, 1.1, 0.2], [-3.1, 1.15, 0.22], [0.0, 0.25, 0.2]];
  for (const [th, ph, r] of spots) b.ico(r, K_SPOT, surf(th, ph, 0.97), 0, K_GLOW);
  // mắt ở sườn trước, hơi chếch lên để camera nhìn từ trên thấy rõ
  for (const sgn of [-1, 1]) {
    const e = surf(sgn * 0.42, 1.0, 0.96);
    b.ico(0.46, 0xff4ad8, { ...e, sz: 0.62 }, 1, 1.85);
    b.box(0.12, 0.5, 0.12, PAL.black, { x: e.x * 1.04, y: e.y, z: e.z + 0.26 });
    const br = surf(sgn * 0.44, 0.78, 1.0);
    b.box(0.95, 0.2, 0.32, K_DARK, { ...br, rz: sgn * 0.32, rx: -0.5 });
  }
  // miệng: rãnh tối sát mặt nước, răng ngà
  const m = surf(0, 1.42, 0.98);
  b.box(1.3, 0.2, 0.36, 0x2a1024, { x: 0, y: m.y, z: m.z });
  for (let i = 0; i < 6; i++) b.cone(0.07, 0.18, 4, PAL.bone, { x: -0.52 + i * 0.21, y: m.y + 0.1, z: m.z + 0.16, rx: Math.PI });
  // xúc tu ngắn ôm quanh chân đầu
  for (let i = 0; i < 6; i++) {
    const a = Math.PI * 0.3 + (i / 6) * Math.PI * 1.4 + Math.PI / 2;
    const cx = Math.sin(a), cz = Math.cos(a);
    const p0: [number, number, number] = [cx * SX * 0.95, 0.15, cz * SZ * 0.95];
    const p1: [number, number, number] = [cx * (SX + 0.9), 0.35, cz * (SZ + 0.9)];
    const p2: [number, number, number] = [cx * (SX + 1.5) + cz * 0.4, 0.15, cz * (SZ + 1.5) - cx * 0.4];
    b.beam(p0, p1, 0.32, K_SKIN, 6);
    b.beam(p1, p2, 0.2, K_SPOT, 6);
    b.ico(0.12, K_PINK, { x: p1[0], y: p1[1] + 0.22, z: p1[2] }, 0, K_GLOW);
  }
  const g = new THREE.Group();
  g.add(mesh(b));
  return g;
}

/** Xúc tu: cong hình chữ S, thon dần, giác hút hồng mặt trong, đầu cuộn. Gốc ở y = 0, cao ~3,2. */
export function makeTentacle(seed = 0): THREE.Group {
  const b = new Builder();
  if (HD) {
    tentacleHd(b, seed);
    const m = mesh(b);
    m.scale.setScalar(1.35);
    return new THREE.Group().add(m);
  }
  const N = 11;
  const pts: [number, number, number][] = [];
  const bend = 0.55 + ((seed * 37) % 10) * 0.02;
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    const curl = t > 0.75 ? (t - 0.75) * 4 : 0;
    pts.push([Math.sin(t * 2.2) * bend * t * 1.4 - curl * curl * 0.55, t * 3.1 - curl * curl * 0.35, Math.sin(t * 3.1) * 0.25]);
  }
  for (let i = 0; i < N; i++) {
    const t = i / N;
    const r = 0.36 * Math.pow(1 - t, 0.75) + 0.07;
    b.beam(pts[i]!, pts[i + 1]!, r, i % 3 === 1 ? K_SPOT : K_SKIN, 7);
    // giác hút ở mặt trong (phía -x của đường cong)
    if (i < N - 1) {
      const [x, y, z] = pts[i]!;
      b.ico(r * 0.42, K_PINK, { x: x - r * 0.85, y: y + 0.12, z: z + r * 0.35, sx: 0.6 }, 0, K_GLOW);
    }
  }
  b.ico(0.11, K_SPOT, { x: pts[N]![0], y: pts[N]![1], z: pts[N]![2] }, 0);
  // vòng bọt quanh gốc (vẫn thuộc mô hình để lên xuống cùng xúc tu)
  b.cyl(0.62, 0.66, 0.08, 10, PAL.plasma, { y: -0.04 }, 1.8);
  const g = new THREE.Group();
  const m = mesh(b);
  m.scale.setScalar(1.35);
  g.add(m);
  return g;
}

/** Cá voi xanh xám bụng trắng, dài ~6, đầu về +z, đuôi ở -z. Gốc ở giữa thân, mặt nước y = 0. */
export function makeWhale(): { group: THREE.Group; tail: THREE.Object3D } {
  const b = new Builder(K.skin);
  // Cá voi sao (không gian): thân xanh đêm, bụng xanh nhạt, chấm sao phát sáng dọc lưng
  const BODY = 0x2b3a7a, BELLY = 0x8fd0ff, DARK = 0x1c2656;
  b.addFn(new THREE.SphereGeometry(1, 14, 9), (n) => (n.y < -0.25 ? BELLY : n.y > 0.75 ? DARK : BODY), { sx: 1.15, sy: 0.85, sz: 2.9 });
  // hàm dưới có rãnh, mắt, lỗ thở, hà bám
  for (let i = 0; i < 4; i++) b.box(0.9 - i * 0.12, 0.03, 0.9, PAL.white, { y: -0.55 - i * 0.06, z: 1.6 });
  for (const s of [-1, 1]) {
    b.box(0.08, 0.1, 0.12, PAL.black, { x: s * 0.95, y: -0.05, z: 1.75 });
    b.box(1.1, 0.08, 0.5, DARK, { x: s * 1.2, y: -0.4, z: 0.7, rz: s * -0.35, ry: s * 0.4 });
  }
  b.box(0.18, 0.05, 0.12, 0x23324a, { y: 0.86, z: 1.1 });
  for (const [x, z] of [[0.3, 2.2], [-0.25, 2.35], [0.1, 2.5], [0.4, 1.2], [-0.35, 0.6], [0.2, -0.2], [-0.15, -1.0], [0.3, -1.7]] as [number, number][]) b.ico(0.08, PAL.plasmaHot, { x, y: 0.82, z }, 0, 2.2);
  const group = new THREE.Group();
  group.add(mesh(b));
  // vây đuôi: mesh riêng để vẫy
  const tb = new Builder(K.skin);
  tb.cyl(0.42, 0.25, 1.3, 8, BODY, { rx: -Math.PI / 2, z: 0 });
  for (const s of [-1, 1]) tb.box(1.25, 0.08, 0.6, DARK, { x: s * 0.6, z: -1.35, ry: s * 0.35 });
  const tail = mesh(tb);
  tail.position.set(0, 0, -2.6);
  group.add(tail);
  return { group, tail };
}

/** Mìn từ trường: cầu sắt có gai, đèn đỏ trên đỉnh, vành đỏ phát sáng ngang thân. */
export function mineGeometry(): THREE.BufferGeometry {
  const b = new Builder();
  b.ico(0.24, PAL.ironDark, {}, 1);
  const dirs: [number, number, number][] = [[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0.7, 0.7, 0], [-0.7, 0.7, 0], [0, 0.7, 0.7], [0, 0.7, -0.7]];
  for (const [x, y, z] of dirs) b.beam([x * 0.18, y * 0.18, z * 0.18], [x * 0.36, y * 0.36, z * 0.36], 0.035, PAL.iron, 4);
  b.box(0.08, 0.08, 0.08, PAL.ruby, { y: 0.26 }, 1.9);
  b.cyl(0.27, 0.27, 0.04, 10, PAL.engineFoe, {}, 1.7);
  return b.build()!;
}

/** Thùng plasma cháy của Ong Lửa. */
export function raftGeometry(): THREE.BufferGeometry {
  const b = new Builder();
  b.cyl(0.26, 0.26, 0.46, 8, 0xff8a2a, { y: -0.1 }, 1.5);
  for (const y of [-0.1, 0.3]) b.cyl(0.31, 0.31, 0.08, 8, 0x2a2024, { y });
  b.cone(0.16, 0.42, 6, 0xffd36a, { y: 0.4 }, 2.4);
  b.cone(0.24, 0.3, 6, 0xff5a2a, { y: 0.38 }, 1.9);
  return b.build()!;
}

/** Hình đạn theo kiểu vẽ trong dữ liệu vũ khí. */
/**
 * Hình đạn theo kiểu và phe. Đạn tự phát sáng: đạn ta vàng trắng, đạn địch đỏ cam, để giữa trận vẫn
 * nhìn ra ngay đạn nào đang bay tới mình (GDD v2: đạn rõ ràng hơn).
 */
export function projectileGeometry(look: string, side: "ally" | "foe" = "ally"): THREE.BufferGeometry {
  // Không gian (18/12/2026): đạn ta là tia plasma xanh lơ thon dài theo hướng bay; đạn địch tròn đỏ hồng lõi trắng.
  const b = new Builder();
  const foe = side === "foe";
  const core = foe ? 0xff2d6a : PAL.plasma, hot = foe ? 0xffe0ea : PAL.plasmaHot;
  if (look === "grape") {
    if (foe) b.ico(0.13, core, {}, 0, 1.8);
    else b.box(0.09, 0.09, 0.34, core, {}, 1.8).box(0.05, 0.05, 0.36, hot, { y: 0.02 }, 2);
  } else if (look === "chain") {
    b.ico(0.13, core, { x: -0.22 }, 0, 1.7);
    b.ico(0.13, core, { x: 0.22 }, 0, 1.7);
    b.beam([-0.2, 0, 0], [0.2, 0, 0], 0.03, hot, 4, 2);
  } else if (look === "flame") {
    b.ico(0.17, foe ? 0xff4a2a : 0x9a6bff, {}, 1, 1.9);
    b.ico(0.1, foe ? 0xffb070 : 0xe6dcff, { y: 0.04 }, 0, 2);
  } else if (look === "mortar") {
    b.ico(0.26, core, {}, 1, 1.75);
    b.ico(0.13, hot, { y: 0.12 }, 0, 2);
  } else if (foe) {
    b.ico(0.24, core, {}, 1, 1.75);
    b.ico(0.12, hot, { y: 0.08, z: 0.08 }, 0, 2);
  } else {
    b.box(0.15, 0.15, 0.7, core, {}, 1.8);
    b.box(0.08, 0.08, 0.74, hot, { y: 0.03 }, 2.2);
  }
  return b.build()!;
}

/** X đỏ đánh dấu kho báu bí mật, cọc gỗ và xẻng cắm cạnh. */
export function makeTreasureMark(): THREE.Group {
  const b = new Builder();
  for (const r of [0.75, -0.75]) b.box(1.3, 0.05, 0.22, PAL.red, { y: 0.02, ry: r });
  b.cyl(0.04, 0.05, 0.9, 5, PAL.woodDark, { x: 0.65, z: -0.2 });
  b.box(0.22, 0.3, 0.04, PAL.iron, { x: 0.65, y: 0.05, z: -0.2 });
  b.box(0.05, 0.05, 0.3, PAL.woodDark, { x: 0.65, y: 0.92, z: -0.2 });
  const g = new THREE.Group();
  g.add(mesh(b));
  return g;
}

/** Tháp pháo canh đảo (màn Chiếm đảo): bệ đá ngầm, thân tháp tròn, lỗ châu mai, pháo trên đỉnh, cờ hải quân. */
export function makeTower(): THREE.Group {
  const b = new Builder();
  // bệ đá nhô khỏi mặt nước
  b.cyl(1.15, 1.35, 0.55, 8, PAL.stoneDark, { y: -0.3 });
  b.cyl(1.0, 1.15, 0.25, 8, PAL.stone, { y: 0.2 });
  // thân tháp: hai tầng đá, dải gạch tối ở giữa
  b.cyl(0.72, 0.82, 1.3, 8, PAL.stone, { y: 0.45 });
  b.cyl(0.74, 0.74, 0.12, 8, PAL.stoneDark, { y: 1.2 });
  b.cyl(0.78, 0.72, 0.5, 8, PAL.stone, { y: 1.32 });
  // lỗ châu mai quanh đỉnh
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2;
    b.box(0.22, 0.22, 0.18, PAL.stoneDark, { x: Math.cos(a) * 0.7, y: 1.92, z: Math.sin(a) * 0.7, ry: -a });
  }
  // cửa sổ sáng ban đêm, cửa gỗ
  b.box(0.16, 0.22, 0.05, PAL.window, { y: 1.45, z: 0.77 }, 1);
  b.box(0.3, 0.42, 0.05, PAL.woodDark, { y: 0.62, z: 0.8 });
  // pháo trên đỉnh và cột cờ
  b.add(new THREE.CylinderGeometry(0.08, 0.11, 0.7, 6), PAL.black, { y: 1.98, z: 0.32, rx: Math.PI / 2 });
  b.cyl(0.03, 0.03, 1.0, 4, PAL.woodDark, { x: -0.35, y: 1.82, z: -0.35 });
  b.box(0.5, 0.28, 0.02, PAL.red, { x: -0.6, y: 2.62, z: -0.35 });
  const g = new THREE.Group();
  g.add(mesh(b));
  return g;
}

