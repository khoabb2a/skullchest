import * as THREE from "three";
import { clearFrame, composite, createFrame, createFx, type FxInstance, type PixelFrame } from "../vendor/pixelfx/core/index.js";
import { EFFECTS, type EffectName } from "../vendor/pixelfx/registry.js";

// Lớp nối pixelfx → three.js. Mỗi hiệu ứng vẽ vào khung pixel ở kích thước gốc, lấy mẫu giảm `ds` lần
// để mỗi pixel hiệu ứng bằng đúng một pixel của cảnh (độ phân giải thấp), rồi dán lên tấm phẳng quay về camera.
// Hiệu ứng nằm trong cảnh phủ riêng (overlay) để không bị lớp pixel dò viền thành khung chữ nhật.

interface EffectConfig {
  ds: number;
  /** Giây trước khi tự dừng (hiệu ứng mờ dần 0,3 giây sau đó). */
  stopAfter: number;
  options?: Record<string, unknown>;
}

const CONFIG: Record<EffectName, EffectConfig> = {
  explosion: { ds: 3, stopAfter: 1.4, options: { size: 0.5 } },
  bigExplosion: { ds: 3, stopAfter: 2.4, options: {} },
  splash: { ds: 3, stopAfter: 1.4 },
  muzzle: { ds: 3, stopAfter: 0.9 },
};

/** Bảng màu biển của Vịnh Ngọc Bích cho cột nước, từ tối đến sáng. */
const WATER_PALETTE = ["#0b2a44", "#1d5a86", "#2b93ad", "#52c8c3", "#9fe6e0", "#e9fbf4"];

interface Live {
  fx: FxInstance;
  cfg: EffectConfig;
  frame: PixelFrame;
  rgba: Uint8ClampedArray;
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  image: ImageData;
  tex: THREE.CanvasTexture;
  mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  pos: THREE.Vector3;
  w: number;
  h: number;
  ox: number;
  oy: number;
  age: number;
  acc: number;
  ds: number;
}

const MAX_LIVE = 10;

export class FxLayer {
  readonly scene = new THREE.Scene();
  private live: Live[] = [];
  private seed = 1;
  private geo = new THREE.PlaneGeometry(1, 1);
  /** Số dòng pixel của cảnh: cảnh càng nét thì lấy mẫu hiệu ứng càng dày để cỡ trong thế giới giữ nguyên. */
  private lines = 240;

  setLines(lines: number): void {
    this.lines = Math.max(120, lines);
  }

  spawn(name: EffectName, x: number, y: number, z: number, opts: { flip?: boolean } = {}): void {
    const mod = EFFECTS[name];
    const cfg = CONFIG[name];
    const [W, H] = mod.meta.size;
    const [OX, OY] = mod.meta.origin;
    const extra: Record<string, unknown> = { ...(cfg.options ?? {}) };
    if (name === "splash") extra.palette = WATER_PALETTE;
    const fx = createFx(mod, { x: OX, y: OY, seed: this.seed++, flip: !!opts.flip, ...extra });
    // cfg.ds chỉnh cho cảnh ~240 dòng; cảnh nét hơn thì giảm ds để hiệu ứng không bé đi
    const ds = Math.min(4, Math.max(1, Math.round((cfg.ds * 240) / this.lines)));
    const w = Math.floor(W / ds), h = Math.floor(H / ds);
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d")!;
    const tex = new THREE.CanvasTexture(canvas);
    tex.magFilter = tex.minFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    tex.colorSpace = THREE.SRGBColorSpace;
    const mesh = new THREE.Mesh(this.geo, new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false }));
    mesh.renderOrder = 10;
    this.scene.add(mesh);
    this.live.push({
      fx, cfg, frame: createFrame(W, H), rgba: new Uint8ClampedArray(W * H * 4), canvas, ctx,
      image: ctx.createImageData(w, h), tex, mesh, pos: new THREE.Vector3(x, y, z),
      w, h, ox: OX / ds, oy: OY / ds, age: 0, acc: 1, ds,
    });
    while (this.live.length > MAX_LIVE) this.dispose(0);
  }

  /** wpp: số đơn vị thế giới trên một pixel cảnh (độ phân giải thấp). */
  update(dt: number, camera: THREE.Camera, wpp: number, camRight: THREE.Vector3, camUp: THREE.Vector3): void {
    for (let i = this.live.length - 1; i >= 0; i--) {
      const L = this.live[i]!;
      L.age += dt;
      L.fx.update(dt);
      if (L.age > L.cfg.stopAfter) L.fx.stop();
      if (L.fx.done()) {
        this.dispose(i);
        continue;
      }
      // vẽ lại khung ở 30 hình/giây là đủ: pixelfx tạo hiệu ứng ở 30 fps
      L.acc += dt;
      if (L.acc >= 1 / 30) {
        L.acc = 0;
        this.redraw(L);
      }
      const m = L.mesh;
      m.quaternion.copy(camera.quaternion);
      m.scale.set(L.w * wpp, L.h * wpp, 1);
      const dx = (L.w / 2 - L.ox) * wpp, dy = (L.oy - L.h / 2) * wpp;
      m.position.copy(L.pos).addScaledVector(camRight, dx).addScaledVector(camUp, dy);
    }
  }

  private redraw(L: Live): void {
    clearFrame(L.frame);
    L.fx.draw(L.frame);
    composite(L.frame, L.rgba, null);
    const W = L.frame.w, ds = L.ds, out = L.image.data;
    for (let y = 0; y < L.h; y++) {
      const sy = y * ds * W;
      for (let x = 0; x < L.w; x++) {
        const si = (sy + x * ds) * 4, di = (y * L.w + x) * 4;
        out[di] = L.rgba[si]!;
        out[di + 1] = L.rgba[si + 1]!;
        out[di + 2] = L.rgba[si + 2]!;
        out[di + 3] = L.rgba[si + 3]!;
      }
    }
    L.ctx.putImageData(L.image, 0, 0);
    L.tex.needsUpdate = true;
  }

  private dispose(i: number): void {
    const L = this.live[i]!;
    this.scene.remove(L.mesh);
    L.mesh.material.dispose();
    L.tex.dispose();
    this.live.splice(i, 1);
  }

  get count(): number {
    return this.live.length;
  }
}
