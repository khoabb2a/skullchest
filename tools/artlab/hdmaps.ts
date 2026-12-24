import * as THREE from "three";
import type { GameState, Island } from "../../src/core/state";
import type { GameView } from "../../src/render/view";
import { CHAPTER_MAPS, WORLD_HUBS } from "../../src/ui/maps";
import * as K from "./models";

// Dựng cảnh cho bản đồ chương và tinh đồ nét cao ngay trong trang game (tools/art3d-hd.mjs nạp vào): mỗi nút màn lẻ là một thiên thể,
// nút chẵn là cụm thiên thạch, nút cuối là boss. Chụp bằng đường vẽ của trận nên tông màu, ánh sáng trùng khớp.

interface Hook {
  state: GameState;
  view: Pick<GameView, "setShot" | "screenToWorld" | "setWorld" | "render"> & { sun: THREE.DirectionalLight; world: THREE.Group; islandModels: Map<number, { group: THREE.Group }>; hd: { hole(x: number, y: number, z: number, r: number, k: number): void; batch: { add(...a: unknown[]): void } } };
  stage(id: string): void;
  unlock(id: string): void;
  cmd(c: unknown): void;
}
const R = (window as unknown as { __rdl: Hook }).__rdl;

const THEMES: Record<number, number[]> = { 1: [0, 5, 2, 0, 5], 2: [3, 4, 2, 3, 4], 3: [1, 0, 1, 4, 1], 4: [3, 5, 4, 3, 2], 5: [5, 0, 3, 2, 5], 6: [4, 1, 5, 4, 3] };
const BOSS: Record<number, [string, number, number]> = { 1: ["mothership", -0.9, 1.25], 2: ["ghost_ship", -1.1, 1.5], 3: ["kraken", 0.5, 1.6], 4: ["storm_fort", 0.3, 1.0], 5: ["storm_twins", 0.35, 1.3], 6: ["storm_king", -0.75, 1.35] };

function island(id: number, kind: Island["kind"], x: number, z: number, r: number, theme: number): Island {
  const dock = 0.9 + id * 1.7;
  return { id, kind, name: "", x, z, r, pa: id * 1.9, pb: id * 2.7, dockAngle: dock, dockX: x + Math.cos(dock) * r * 1.3, dockZ: z + Math.sin(dock) * r * 1.3, chests: 0, maxChests: 0, theme };
}

function build(name: string): void {
  document.body.classList.add("shotMap");
  if (!document.getElementById("shotCss")) {
    const s = document.createElement("style");
    s.id = "shotCss";
    s.textContent = ".shotMap > *:not(#game) { display: none !important }";
    document.head.append(s);
  }
  const chapter = Number(Object.entries(CHAPTER_MAPS).find(([, m]) => m.art === name)?.[0] ?? 0), v = R.view;
  R.cmd({ t: "chooseStarter", ship: "sloop" });
  R.unlock("6-10");
  R.stage(chapter ? `${chapter}-1` : "1-1");
  // dừng trận: chỉ còn cảnh đứng yên
  document.getElementById("pauseB")!.click();
  const st = R.state, W = chapter ? 96 : 112;
  st.stage!.def = { ...st.stage!.def, tone: chapter || 4, chapter: chapter || 4 } as never;
  st.t = 0;
  v.setShot({ x: 0, z: 0, w: W }, true);
  const at = (p: [number, number]): [number, number] => {
    const q = v.screenToWorld((p[0] / 100) * innerWidth, (p[1] / 100) * innerHeight)!;
    return [q.x, q.z];
  };
  const list: Island[] = [];
  const objs: [THREE.Object3D, number, number, number, number][] = [];
  if (chapter) {
    CHAPTER_MAPS[chapter]!.nodes.forEach((n, i) => {
      const [x, z] = at(n);
      if (i === 9) {
        const [id, a, k] = BOSS[chapter]!;
        // Song Sinh: hai nửa vầng trăng quay lưng ra ngoài
        if (id === "storm_twins") objs.push([K.foeShip(id), x + 1.5, z - 0.4, a, k], [K.foeShip("storm_twin_b"), x - 1.9, z + 0.6, a, k]);
        else objs.push([id === "kraken" ? new THREE.Group() : K.foeShip(id), x, z, a, k]);
      } else if (i % 2 === 0) list.push(island(i + 1, "treasure", x, z + 1.2, 6.2 + (i % 4) * 0.5, THEMES[chapter]![i / 2]!));
      else list.push(island(i + 1, "rock", x, z + 1.5, 2.6, -1));
    });
  } else {
    const [a, b, c, d, e, f] = WORLD_HUBS.map((h) => at(h)) as [number, number][];
    list.push(island(1, "home", a![0], a![1], 8.4, -1), island(2, "treasure", b![0], b![1], 7.6, 3), island(3, "treasure", c![0], c![1], 7.4, 1), island(4, "treasure", d![0], d![1], 8.6, 2), island(5, "treasure", e![0], e![1], 7.6, 5));
    list.push(island(6, "rock", f![0] - 9, f![1] + 5, 2.4, -1), island(7, "rock", f![0] + 8, f![1] - 6, 2.0, -1));
  }
  // thiên thạch rải thêm cho đầy khung
  let s = 7 + chapter * 13;
  const rnd = (): number => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
  for (let i = 0; i < 16; i++) {
    const p = at([rnd() * 100, rnd() * 100]);
    if (list.every((I) => Math.hypot(I.x - p[0], I.z - p[1]) > I.r + 6)) list.push(island(20 + i, "rock", p[0], p[1], 0.9 + rnd() * 1.4, -1));
  }
  st.islands = list;
  // hành tinh nền xoay chỗ theo hạt giống của cảnh, nên giữ nguyên thứ tự thiên thể khi chỉnh bố cục
  st.ships = st.ships.filter((q) => q === st.player);
  st.player.x = 900;
  st.player.z = 900;
  v.setWorld(st, { lighthouse: 1, forge: 2, tavern: 2, shipyard: 2, harbor: 1 });
  v.setShot({ x: 0, z: 0, w: W }, true);
  for (const [o, x, z, a, k] of objs) {
    o.position.set(x, 0.8, z);
    o.rotation.y = a;
    o.scale.multiplyScalar(k);
    v.world.add(o);
  }
  if (chapter === 3) {
    const [x, z] = at(CHAPTER_MAPS[3]!.nodes[9]!);
    const g = K.krakenGroup((window as never as { __kr: () => THREE.Group }).__kr(), [1, 2, 3, 4].map((n) => (window as never as { __tn: (n: number) => THREE.Group }).__tn(n)));
    g.position.set(x, 0.2, z);
    g.rotation.y = 0.5;
    g.scale.setScalar(1.35);
    v.world.add(g);
  }
  // bóng phủ hết khung rộng
  const c = v.sun.shadow.camera;
  Object.assign(c, { left: -72, right: 72, top: 62, bottom: -62, near: 1, far: 200 });
  c.updateProjectionMatrix();
  if (v.sun.shadow.mapSize.x !== 4096) {
    v.sun.shadow.mapSize.setScalar(4096);
    v.sun.shadow.map?.dispose();
    v.sun.shadow.map = null;
  }
  if (!chapter) {
    // vùng 6: hố đen
    const [x, z] = at(WORLD_HUBS[5]!), draw = v.render.bind(v);
    v.render = (...a) => {
      v.hd.hole(x, 1, z, 5.4, 0.55);
      draw(...a);
    };
  }
}
Object.assign(window, {
  __map: async (name: string) => {
    const M = await import("../../src/render/monsters");
    Object.assign(window, { __kr: M.makeKrakenHead, __tn: M.makeTentacle });
    build(name);
    await new Promise((r) => setTimeout(r, 2500));
  },
});
