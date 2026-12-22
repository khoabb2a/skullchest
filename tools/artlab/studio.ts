import * as THREE from "three";
import { glowUniforms } from "../../src/render/materials";
import { PAL } from "../../src/render/palette";
import { PixelRenderer } from "../../src/render/pixel";
import { Layer } from "./paint";

// Chụp mô hình của game thành ảnh pixel trong suốt: cùng đường vẽ với trận đánh (toon bốn bậc, viền xanh than,
// nét sáng mép lồi), camera trực giao đặt tuỳ ý, mỗi pixel của khung là một pixel ảnh.

export interface Cam {
  /** Góc cúi và góc quay (độ). yaw 0 = nhìn từ phía nam (+z) như trong trận. */
  pitch: number;
  yaw: number;
  /** Bề ngang khung hình theo đơn vị thế giới. */
  width: number;
  /** Điểm giữa khung. */
  at: [number, number, number];
}

export interface ShotOpt {
  sun?: number;
  hemi?: number;
  sunCol?: number;
  hemiCol?: number;
  /** 0 = đèn, cửa sổ là kính tối; 1 = sáng như ban đêm. */
  lamps?: number;
  shadow?: number;
  /** Hướng nắng so với camera: [phải, lên, về phía camera]. */
  from?: [number, number, number];
  outline?: number;
}

const DIST = 200;

export class Studio {
  private readonly renderer = new THREE.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true });
  private readonly px: PixelRenderer;
  private readonly cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, DIST * 2);

  constructor() {
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.BasicShadowMap;
    this.renderer.shadowMap.autoUpdate = false;
    this.px = new PixelRenderer(this.renderer);
  }

  private place(c: Cam, w: number, h: number): void {
    const p = (c.pitch * Math.PI) / 180, y = (c.yaw * Math.PI) / 180, k = c.width / w;
    const at = new THREE.Vector3(...c.at);
    this.cam.position.set(at.x + Math.sin(y) * Math.cos(p) * DIST, at.y + Math.sin(p) * DIST, at.z + Math.cos(y) * Math.cos(p) * DIST);
    this.cam.up.set(0, 1, 0);
    this.cam.lookAt(at);
    Object.assign(this.cam, { left: (-w * k) / 2, right: (w * k) / 2, bottom: (-h * k) / 2, top: (h * k) / 2 });
    this.cam.updateProjectionMatrix();
    this.cam.updateMatrixWorld();
  }

  /** Điểm thế giới → pixel ảnh. */
  project(c: Cam, w: number, h: number, p: [number, number, number]): [number, number] {
    this.place(c, w, h);
    const v = new THREE.Vector3(...p).project(this.cam);
    return [((v.x + 1) / 2) * w, ((1 - v.y) / 2) * h];
  }

  /** Pixel ảnh → điểm trên mặt phẳng ngang ở độ cao y. */
  ground(c: Cam, w: number, h: number, px: number, py: number, y = 0): [number, number] {
    this.place(c, w, h);
    const o = new THREE.Vector3((px / w) * 2 - 1, 1 - (py / h) * 2, -1).unproject(this.cam);
    const d = new THREE.Vector3();
    this.cam.getWorldDirection(d);
    const t = (y - o.y) / d.y;
    return [o.x + d.x * t, o.z + d.z * t];
  }

  shot(objs: THREE.Object3D[], c: Cam, w: number, h: number, o: ShotOpt = {}): Layer {
    const scene = new THREE.Scene(), overlay = new THREE.Scene();
    scene.background = new THREE.Color(0xff00ff);
    const sun = new THREE.DirectionalLight(o.sunCol ?? 0xfff3dc, o.sun ?? 2.05);
    const hemi = new THREE.HemisphereLight(o.hemiCol ?? 0xd6e4ff, 0x3a3a6a, o.hemi ?? 1.1);
    const y = (c.yaw * Math.PI) / 180, [fx, fy, fz] = o.from ?? [-16, 30, 14];
    const at = new THREE.Vector3(...c.at);
    sun.position.set(at.x + fx * Math.cos(y) + fz * Math.sin(y), at.y + fy, at.z - fx * Math.sin(y) + fz * Math.cos(y)).sub(at).multiplyScalar(3).add(at);
    sun.target.position.copy(at);
    const S = o.shadow ?? c.width * 0.6;
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { left: -S, right: S, top: S, bottom: -S, near: 1, far: 400 });
    sun.shadow.bias = -0.0015;
    sun.shadow.normalBias = 0.02;
    scene.add(sun, sun.target, hemi);
    for (const m of objs) scene.add(m);
    scene.updateMatrixWorld(true);
    glowUniforms.uGlowMix.value = o.lamps ?? 1;
    glowUniforms.uGlow.value = 0.2 + 1.2 * (o.lamps ?? 1);
    this.px.setSize(w, h, 1, h);
    this.px.setOutline(o.outline ?? PAL.outline, 1.06);
    this.place(c, w, h);
    this.px.render(scene, overlay, this.cam, [], { a: 1e4, b: 0, range: DIST * 2 - 1, sinPitch: 1 });
    const gl = this.renderer.getContext(), buf = new Uint8Array(w * h * 4);
    gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, buf);
    const L = new Layer(w, h);
    for (let yy = 0; yy < h; yy++)
      for (let x = 0; x < w; x++) {
        const i = ((h - 1 - yy) * w + x) * 4;
        if (buf[i]! > 250 && buf[i + 1]! < 6 && buf[i + 2]! > 250) continue;
        L.px(x, yy, [buf[i]!, buf[i + 1]!, buf[i + 2]!]);
      }
    for (const m of objs) scene.remove(m);
    return L;
  }
}

/** Cắt bỏ phần trong suốt quanh vật; trả về ảnh và góc cắt. */
export function trim(L: Layer, pad = 0): { L: Layer; x: number; y: number } {
  let x0 = L.w, y0 = L.h, x1 = -1, y1 = -1;
  L.each((x, y) => {
    if (!L.d[(y * L.w + x) * 4 + 3]) return;
    x0 = Math.min(x0, x);
    y0 = Math.min(y0, y);
    x1 = Math.max(x1, x);
    y1 = Math.max(y1, y);
  });
  x0 -= pad;
  y0 -= pad;
  x1 += pad;
  y1 += pad;
  const o = new Layer(x1 - x0 + 1, y1 - y0 + 1);
  return { L: o.blit(L, -x0, -y0), x: x0, y: y0 };
}
