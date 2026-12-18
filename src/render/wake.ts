import * as THREE from "three";
import { PAL } from "./palette";

// Bọt sóng: các đốm tròn nằm trên mặt nước, nở ra và tan dần bằng hoà sắc (dither) theo lưới
// pixel của thế giới, nên đuôi tàu là một vệt bọt chữ V mềm chứ không phải hai vạch trắng cứng.
// Một InstancedMesh cho mọi tàu (một draw call).

const STRIDE = 8; // x, z, vx, vz, life, maxLife, size, grow

export class Wake {
  readonly mesh: THREE.InstancedMesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  readonly material: THREE.ShaderMaterial;
  private data: Float32Array;
  private life: THREE.InstancedBufferAttribute;
  private next = 0;
  private m = new THREE.Matrix4();

  constructor(private max = 900) {
    const geo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    this.life = new THREE.InstancedBufferAttribute(new Float32Array(max), 1);
    this.life.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute("aLife", this.life);
    this.material = new THREE.ShaderMaterial({
      uniforms: {
        uCamR: { value: new THREE.Vector3(1, 0, 0) },
        uCamU: { value: new THREE.Vector3(0, 0.8, -0.6) },
        uWpp: { value: 0.08 },
        uNight: { value: 0 },
        uNightTint: { value: new THREE.Color(0.34, 0.42, 0.74) },
        cFoam: { value: new THREE.Color(PAL.plasmaHot) },
        cFoam2: { value: new THREE.Color(PAL.glowAlly) },
      },
      vertexShader: /* glsl */ `
        attribute float aLife;
        varying float vLife;
        varying vec2 vUv;
        varying vec3 vWP;
        void main() {
          vUv = uv;
          vLife = aLife;
          vec4 wp = modelMatrix * instanceMatrix * vec4(position, 1.0);
          vWP = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uCamR, uCamU, cFoam, cFoam2, uNightTint;
        uniform float uWpp, uNight;
        varying float vLife;
        varying vec2 vUv;
        varying vec3 vWP;
        float bayer2(vec2 a) { a = floor(a); return fract(a.x / 2.0 + a.y * a.y * 0.75); }
        float bayer4(vec2 a) { return bayer2(0.5 * a) * 0.25 + bayer2(a); }
        void main() {
          float r = length(vUv - 0.5) * 2.0;
          if (r > 1.0) discard;
          vec2 pix = floor(vec2(dot(vWP, uCamR), dot(vWP, uCamU)) / uWpp);
          float th = bayer4(pix) + 0.03125;
          if (th > vLife * (1.2 - r * 0.6)) discard;
          vec3 c = vLife > 0.5 ? cFoam : cFoam2;
          c = mix(c, c * uNightTint, uNight);
          gl_FragColor = vec4(c, 1.0);
        }`,
      depthWrite: false,
    });
    this.mesh = new THREE.InstancedMesh(geo, this.material, max);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 1;
    this.mesh.count = 0;
    this.data = new Float32Array(max * STRIDE);
  }

  spawn(x: number, z: number, vx: number, vz: number, life: number, size: number, grow: number): void {
    const i = this.next++ % this.max;
    this.data.set([x, z, vx, vz, life, life, size, grow], i * STRIDE);
  }

  clear(): void {
    for (let i = 0; i < this.max; i++) this.data[i * STRIDE + 4] = 0;
  }

  update(dt: number): void {
    const d = this.data;
    const damp = Math.exp(-1.6 * dt);
    let n = 0;
    for (let i = 0; i < this.max; i++) {
      const o = i * STRIDE;
      const life = (d[o + 4] ?? 0) - dt;
      if (life <= 0) {
        d[o + 4] = 0;
        continue;
      }
      const vx = (d[o + 2] ?? 0) * damp, vz = (d[o + 3] ?? 0) * damp;
      const x = (d[o] ?? 0) + vx * dt, z = (d[o + 1] ?? 0) + vz * dt;
      const size = (d[o + 6] ?? 0) + (d[o + 7] ?? 0) * dt;
      d[o] = x;
      d[o + 1] = z;
      d[o + 2] = vx;
      d[o + 3] = vz;
      d[o + 4] = life;
      d[o + 6] = size;
      this.m.makeScale(size, 1, size).setPosition(x, 0.03, z);
      this.mesh.setMatrixAt(n, this.m);
      this.life.setX(n, life / (d[o + 5] || 1));
      n++;
    }
    this.mesh.count = n;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.life.needsUpdate = true;
  }
}
