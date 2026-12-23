import * as THREE from "three";
import type { HdFx } from "./hd/fx";
import { S } from "./hd/sprites";

// Hạt nhỏ bay trong không trung: vệt khói sau đạn, khói nòng pháo, mảnh gỗ văng khi trúng đạn.
// Mỗi hạt là một tấm vuông luôn quay về camera, tan dần bằng hoà sắc (dither) theo lưới pixel của
// thế giới như bọt sóng, nên nhìn như pixel art chứ không phải chấm mờ. Một InstancedMesh cho mọi hạt
// (một draw call); ẩn khỏi lượt pháp tuyến để không bị viền.

const STRIDE = 13; // x y z vx vy vz life maxLife size grow grav solid ... (màu lưu riêng)

export interface SparkOpts {
  vx?: number;
  vy?: number;
  vz?: number;
  life: number;
  size: number;
  /** Đơn vị/giây kích thước tăng (khói nở ra) hoặc giảm (âm). */
  grow?: number;
  /** Gia tốc rơi (mảnh gỗ); 0 = trôi lơ lửng. */
  grav?: number;
  /** Giữ đặc tới 2/3 đời rồi mới tan (mảnh gỗ); không thì tan đều từ đầu (khói). */
  solid?: boolean;
  color: number;
}

export class Sparks {
  readonly mesh: THREE.InstancedMesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  readonly material: THREE.ShaderMaterial;
  private data: Float32Array;
  private colors: Float32Array;
  private life: THREE.InstancedBufferAttribute;
  private col: THREE.InstancedBufferAttribute;
  private next = 0;
  private m = new THREE.Matrix4();
  private c = new THREE.Color();
  /** Nét cao: hạt đi vào mẻ tấm sáng chung thay vì lưới hoà sắc của bản pixel. */
  hd: HdFx | null = null;
  private readonly hex: Uint32Array;
  private readonly dark: Uint8Array;

  constructor(private max = 700) {
    const geo = new THREE.PlaneGeometry(1, 1);
    this.life = new THREE.InstancedBufferAttribute(new Float32Array(max), 1);
    this.life.setUsage(THREE.DynamicDrawUsage);
    this.col = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3);
    this.col.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute("aLife", this.life);
    geo.setAttribute("aCol", this.col);
    this.material = new THREE.ShaderMaterial({
      uniforms: {
        uCamR: { value: new THREE.Vector3(1, 0, 0) },
        uCamU: { value: new THREE.Vector3(0, 0.8, -0.6) },
        uWpp: { value: 0.08 },
        uNight: { value: 0 },
        uNightTint: { value: new THREE.Color(0.5, 0.56, 0.82) },
      },
      vertexShader: /* glsl */ `
        uniform vec3 uCamR, uCamU;
        attribute float aLife;
        attribute vec3 aCol;
        varying float vLife;
        varying vec3 vCol;
        varying vec2 vUv;
        varying vec3 vWP;
        void main() {
          vUv = uv;
          vLife = aLife;
          vCol = aCol;
          vec3 c = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
          float s = length(instanceMatrix[0].xyz);
          vec3 wp = c + (position.x * uCamR + position.y * uCamU) * s;
          vWP = wp;
          gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uCamR, uCamU, uNightTint;
        uniform float uWpp, uNight;
        varying float vLife;
        varying vec3 vCol;
        varying vec2 vUv;
        varying vec3 vWP;
        float bayer2(vec2 a) { a = floor(a); return fract(a.x / 2.0 + a.y * a.y * 0.75); }
        float bayer4(vec2 a) { return bayer2(0.5 * a) * 0.25 + bayer2(a); }
        void main() {
          float r = length(vUv - 0.5) * 2.0;
          if (r > 1.0) discard;
          vec2 pix = floor(vec2(dot(vWP, uCamR), dot(vWP, uCamU)) / uWpp);
          float th = bayer4(pix) + 0.03125;
          if (th > vLife * (1.25 - r * 0.5)) discard;
          vec3 c = mix(vCol, vCol * uNightTint, uNight * 0.6);
          gl_FragColor = vec4(c, 1.0);
        }`,
      depthWrite: false,
    });
    this.mesh = new THREE.InstancedMesh(geo, this.material, max);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 3;
    this.mesh.count = 0;
    this.data = new Float32Array(max * STRIDE);
    this.colors = new Float32Array(max * 3);
    this.hex = new Uint32Array(max);
    this.dark = new Uint8Array(max);
  }

  spawn(x: number, y: number, z: number, o: SparkOpts): void {
    const i = this.next++ % this.max;
    this.data.set([x, y, z, o.vx ?? 0, o.vy ?? 0, o.vz ?? 0, o.life, o.life, o.size, o.grow ?? 0, o.grav ?? 0, o.solid ? 1 : 0, 0], i * STRIDE);
    this.c.setHex(o.color);
    if (this.hd) {
      this.hex[i] = o.color;
      this.dark[i] = Math.max((o.color >> 16) & 255, (o.color >> 8) & 255, o.color & 255) < 120 ? 1 : 0;
    }
    this.colors[i * 3] = this.c.r;
    this.colors[i * 3 + 1] = this.c.g;
    this.colors[i * 3 + 2] = this.c.b;
  }

  /** Mảnh gỗ văng tung toé khi đạn trúng thân tàu. */
  splinters(x: number, y: number, z: number, n: number, colors: readonly number[]): void {
    if (this.hd) return this.hd.debris(x, y, z, Math.ceil(n / 5), 0.7);
    for (let k = 0; k < n; k++) {
      const a = Math.random() * Math.PI * 2, sp = 1.6 + Math.random() * 2.8;
      this.spawn(x, y, z, {
        vx: Math.cos(a) * sp, vy: 2.6 + Math.random() * 3.2, vz: Math.sin(a) * sp,
        life: 0.55 + Math.random() * 0.35, size: 0.09 + Math.random() * 0.07, grav: 11, solid: true,
        color: colors[k % colors.length]!,
      });
    }
  }

  clear(): void {
    for (let i = 0; i < this.max; i++) this.data[i * STRIDE + 6] = 0;
  }

  update(dt: number): void {
    const d = this.data;
    const damp = Math.exp(-1.8 * dt);
    let n = 0;
    for (let i = 0; i < this.max; i++) {
      const o = i * STRIDE;
      const life = (d[o + 6] ?? 0) - dt;
      if (life <= 0) {
        d[o + 6] = 0;
        continue;
      }
      const grav = d[o + 10] ?? 0;
      const vx = (d[o + 3] ?? 0) * damp, vz = (d[o + 5] ?? 0) * damp;
      const vy = (d[o + 4] ?? 0) * (grav > 0 ? 1 : damp) - grav * dt;
      const x = (d[o] ?? 0) + vx * dt, y = (d[o + 1] ?? 0) + vy * dt, z = (d[o + 2] ?? 0) + vz * dt;
      if (grav > 0 && y < 0.02) {
        d[o + 6] = 0;
        continue;
      }
      const size = Math.max(0.01, (d[o + 8] ?? 0) + (d[o + 9] ?? 0) * dt);
      d[o] = x;
      d[o + 1] = y;
      d[o + 2] = z;
      d[o + 3] = vx;
      d[o + 4] = vy;
      d[o + 5] = vz;
      d[o + 6] = life;
      d[o + 8] = size;
      if (this.hd) {
        const k = life / (d[o + 7] || 1), sp = Math.hypot(vx, vy, vz), B = this.hd.batch;
        if (this.dark[i]) B.add(1, S.smoke, x, y, z, size * 1.5, size * 1.5, this.hex[i]!, 1.6, k, (i % 53) / 53);
        else if (sp > 2.2) B.add(2, S.streak, x, y, z, size * 0.42, size * 0.5 + sp * 0.045, this.hex[i]!, 1, Math.min(1, k * 1.6), 0, 1, vx, vy, vz);
        else B.add(2, S.spark, x, y, z, size * 0.8, size * 0.8, this.hex[i]!, 1, Math.min(1, k * 1.6));
        continue;
      }
      this.m.makeScale(size, size, size).setPosition(x, y, z);
      this.mesh.setMatrixAt(n, this.m);
      const k = life / (d[o + 7] || 1);
      this.life.setX(n, d[o + 11] ? Math.min(1, k * 3) : k);
      this.col.setXYZ(n, this.colors[i * 3]!, this.colors[i * 3 + 1]!, this.colors[i * 3 + 2]!);
      n++;
    }
    this.mesh.count = n;
    if (this.hd) return;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.life.needsUpdate = true;
    this.col.needsUpdate = true;
  }
}
