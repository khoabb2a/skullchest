import * as THREE from "three";
import { HD } from "./gfx";

// Hai lớp phẳng của khung giao tranh, mỗi lớp gộp thành một draw call:
// góc bắn quanh tàu ta (mọi cung một lưới, màu và độ mờ từng cung qua uniform) và vòng đỏ báo trước (vẽ theo bản thể).

const MAX_ARC = 16;

export interface ArcDef {
  id: string;
  /** Tâm cung trong khung tàu. */
  x: number;
  z: number;
  start: number;
  arc: number;
  range: number;
}

const flatMat = (o: THREE.ShaderMaterialParameters): THREE.ShaderMaterial =>
  new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, ...o });

// nét cao: một dải cho mỗi cung, toạ độ (dọc cung, ra xa) nội suy; nền loang dần ra mép, mép là nét sáng mảnh có vạch chia
const ARC_V = `attribute float aId; attribute vec2 aR; uniform vec4 uC[${MAX_ARC * 2}]; varying vec4 vF, vE; varying vec2 vR;
  void main() { int i = int(aId + 0.5); vF = uC[i]; vE = uC[i + 1]; vR = aR; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const ARC_F = `varying vec4 vF, vE; varying vec2 vR;
  void main() {
    if (vE.a < 0.01) discard;
    float e = vR.y, w = fwidth(e), side = min(vR.x, 1.0 - vR.x), ws = fwidth(vR.x);
    float ln = smoothstep(w * 1.9, w * 0.5, abs(e - 0.985)), glow = exp(-abs(e - 0.985) * 34.0) * step(e, 1.0);
    float tick = smoothstep(ws * 14.0, ws * 5.0, abs(fract(vR.x * 12.0) - 0.5)) * smoothstep(0.945, 0.955, e) * step(e, 0.985);
    float sd = smoothstep(ws * 2.4, ws * 0.6, side) * smoothstep(0.15, 1.0, e) * 0.5;
    float fill = pow(max(0.0, e), 3.0) * 0.5;
    vec3 c = vE.rgb * (ln * 0.95 + glow * 0.24 + tick * 0.5 + sd * 0.55) * vE.a + vE.rgb * fill * vE.a * 0.09;
    gl_FragColor = vec4(c, 1.0);
  }`;

export class ArcLayer {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private ids: string[] = [];
  /** Mỗi cung hai màu: nền (chẵn), viền (lẻ); thành phần w là độ mờ. */
  private readonly col = Array.from({ length: MAX_ARC * 2 }, () => new THREE.Vector4(0, 0, 0, 0));
  private readonly idle = new THREE.Color(0xa8e6ff);
  private readonly hot = new THREE.Color(0xffd166);

  constructor() {
    this.mesh = new THREE.Mesh(
      new THREE.BufferGeometry(),
      flatMat({
        uniforms: { uC: { value: this.col } },
        vertexShader: HD ? ARC_V : `attribute float aId; uniform vec4 uC[${MAX_ARC * 2}]; varying vec4 vC;
          void main() { vC = uC[int(aId + 0.5)]; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: HD ? ARC_F : "varying vec4 vC; void main() { if (vC.a < 0.01) discard; gl_FragColor = vC; }",
        ...(HD ? { depthTest: true, blending: THREE.AdditiveBlending } : {}),
      }),
    );
    this.mesh.renderOrder = 1;
    this.mesh.frustumCulled = false;
  }

  /** Dựng lại lưới khi đổi vũ khí hoặc tầm bắn. */
  rebuild(arcs: ArcDef[]): void {
    const pos: number[] = [], ids: number[] = [], idx: number[] = [], SEG = HD ? 64 : 32, ar: number[] = [];
    this.ids = arcs.slice(0, MAX_ARC).map((a) => a.id);
    arcs.slice(0, MAX_ARC).forEach((A, k) => {
      for (const [e, r0, r1] of HD ? ([[0, 1.4, A.range]] as const) : ([[0, 1.4, A.range - 0.25], [1, A.range - 0.25, A.range]] as const)) {
        const base = pos.length / 3;
        for (let i = 0; i <= SEG; i++) {
          const t = A.start + (i / SEG) * A.arc, c = Math.cos(t), s = Math.sin(t);
          pos.push(A.x + c * r0, 0.05, A.z - s * r0, A.x + c * r1, 0.05, A.z - s * r1);
          ids.push(k * 2 + e, k * 2 + e);
          ar.push(i / SEG, 0, i / SEG, 1);
          if (i < SEG) idx.push(base + i * 2, base + i * 2 + 1, base + i * 2 + 2, base + i * 2 + 2, base + i * 2 + 1, base + i * 2 + 3);
        }
      }
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("aId", new THREE.Float32BufferAttribute(ids, 1));
    if (HD) g.setAttribute("aR", new THREE.Float32BufferAttribute(ar, 2));
    g.setIndex(idx);
    this.mesh.geometry.dispose();
    this.mesh.geometry = g;
    for (const c of this.col) c.set(0, 0, 0, 0);
  }

  /** GDD: góc bắn chỉ hiện mờ khi có địch ở gần; góc nào sắp bắn thì viền sáng vàng. near: độ rõ của viền lúc chờ (0 = ẩn). */
  set(id: string, on: boolean, near: number, k: number): void {
    const i = this.ids.indexOf(id);
    if (i < 0) return;
    const fill = this.col[i * 2]!, edge = this.col[i * 2 + 1]!, E = on ? this.hot : this.idle;
    fill.set(this.idle.r, this.idle.g, this.idle.b, fill.w + ((on ? 0.035 : near ? 0.012 : 0) - fill.w) * k);
    edge.set(E.r, E.g, E.b, edge.w + ((on ? 0.75 : near) - edge.w) * k);
  }
}

const MAX_TELE = 48;

export interface TeleDef {
  x: number;
  z: number;
  r: number;
  t: number;
  total: number;
}

// nét cao: viền đôi sáng, vạch cảnh báo xoay, nền đỏ dâng dần tới mép (chạm mép là đập)
const TELE_F = `varying vec2 vP; varying float vK; uniform float uT; uniform vec3 cR, cP;
  void main() {
    float d = length(vP), w = fwidth(d);
    if (d > 1.0) discard;
    float an = atan(vP.y, vP.x) / 6.2831853;
    float ln = smoothstep(w * 2.4, w * 0.6, abs(d - 0.975)) + exp(-abs(d - 0.975) * 26.0) * 0.45;
    float dash = smoothstep(0.42, 0.5, abs(fract(an * 18.0 + uT * 0.35) - 0.5) * 2.0) * smoothstep(0.84, 0.86, d) * smoothstep(0.945, 0.925, d);
    float front = smoothstep(0.05, 0.0, vK - d) * step(d, vK), body = step(d, vK) * (0.18 + 0.3 * d * d);
    float pulse = 0.75 + 0.25 * sin(uT * (10.0 + 14.0 * vK));
    vec3 c = cR * (ln * 1.9 * pulse + dash * 0.9) + cP * (front * 1.6 + body * 0.9);
    float a = clamp(body * 0.55 + front * 0.6 + ln * 0.7 + dash * 0.6 + 0.07, 0.0, 0.9);
    gl_FragColor = vec4(c / max(a, 0.05) * 0.8, a);
  }`;

/** Vòng đỏ báo trước: viền, nền nhấp nháy, đĩa đậm lớn dần; chạm viền là lúc đập. */
export class TeleLayer {
  readonly mesh: THREE.InstancedMesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private readonly prog: THREE.InstancedBufferAttribute;
  private readonly m = new THREE.Matrix4();

  constructor() {
    const geo = new THREE.PlaneGeometry(2.04, 2.04);
    this.prog = new THREE.InstancedBufferAttribute(new Float32Array(MAX_TELE), 1);
    this.prog.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute("aK", this.prog);
    this.mesh = new THREE.InstancedMesh(
      geo,
      flatMat({
        uniforms: { uT: { value: 0 }, cR: { value: new THREE.Color(0xff3b3b) }, cP: { value: new THREE.Color(0xff6a3b) } },
        vertexShader: `attribute float aK; varying vec2 vP; varying float vK;
          void main() { vP = position.xy; vK = aK; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position.x, 0.0, -position.y, 1.0); }`,
        ...(HD ? { depthTest: true } : {}),
        fragmentShader: HD ? TELE_F : `varying vec2 vP; varying float vK; uniform float uT; uniform vec3 cR, cP;
          void main() {
            float d = length(vP);
            if (d > 1.0) discard;
            float fa = 0.1 + 0.08 * sin(uT * 18.0), pa = d < vK ? 0.32 : 0.0;
            float a = pa + fa * (1.0 - pa);
            vec3 c = (cP * pa + cR * fa * (1.0 - pa)) / max(a, 0.001);
            if (d > 0.86) { c = mix(c, cR, 0.9); a = 0.88; }
            gl_FragColor = vec4(c, a);
          }`,
      }),
      MAX_TELE,
    );
    this.mesh.count = 0;
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 2;
  }

  update(list: TeleDef[], t: number): void {
    let n = 0;
    for (const g of list) {
      if (g.t <= 0 || n >= MAX_TELE) continue;
      this.m.makeScale(g.r, 1, g.r).setPosition(g.x, 0.06, g.z);
      this.mesh.setMatrixAt(n, this.m);
      this.prog.setX(n++, 1 - g.t / g.total);
    }
    this.mesh.count = n;
    this.mesh.visible = n > 0;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.prog.needsUpdate = true;
    this.mesh.material.uniforms.uT!.value = t;
  }
}

const MAX_GUIDE = 48;

/** Vệt mũi tên dẫn đường trên mặt phẳng bay (người mới): từng mũi trôi dần tới đích, đích có vòng sáng lan ra. Một draw call. */
export class GuideLayer {
  readonly mesh: THREE.InstancedMesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private readonly a: THREE.InstancedBufferAttribute;
  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly up = new THREE.Vector3(0, 1, 0);
  private k = 0;
  private path: { x: number; z: number }[] = [];

  constructor() {
    const geo = new THREE.PlaneGeometry(2, 2);
    // x: độ sáng, y: 0 = mũi tên, 1 = vòng đích
    this.a = new THREE.InstancedBufferAttribute(new Float32Array(MAX_GUIDE * 2), 2);
    this.a.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute("aG", this.a);
    this.mesh = new THREE.InstancedMesh(
      geo,
      flatMat({
        uniforms: { uT: { value: 0 }, cG: { value: new THREE.Color(0xffd45e) } },
        vertexShader: `attribute vec2 aG; varying vec2 vP, vG;
          void main() { vP = position.xy; vG = aG; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position.x, 0.0, -position.y, 1.0); }`,
        fragmentShader: `varying vec2 vP, vG; uniform float uT; uniform vec3 cG;
          void main() {
            float a;
            if (vG.y > 0.5) {
              float d = length(vP), w = fwidth(d), f = fract(uT * 0.8);
              a = smoothstep(w * 2.5, w * 0.5, abs(d - 0.62)) * 0.8 + smoothstep(0.09, 0.0, abs(d - mix(0.5, 0.98, f))) * (1.0 - f) * 0.7;
            } else {
              // chữ V dày, đầu nhọn hướng +y
              float v = vP.y + abs(vP.x) * 0.85, w = fwidth(v);
              a = smoothstep(0.5 + w, 0.5 - w, v) * smoothstep(-0.12 - w, -0.12 + w, v) * smoothstep(0.86, 0.78, abs(vP.x));
            }
            if (a * vG.x < 0.01) discard;
            gl_FragColor = vec4(cG${HD ? " * a * vG.x * 0.9, 1.0" : ", a * vG.x * 0.8"});
          }`,
        ...(HD ? { depthTest: true, blending: THREE.AdditiveBlending } : {}),
      }),
      MAX_GUIDE,
    );
    this.mesh.count = 0;
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 2;
  }

  /** path: từ tàu tới đích (null = tắt dần). from: chỗ tàu đang vẽ, thay điểm đầu cho vệt bám sát tàu. */
  update(path: { x: number; z: number }[] | null, from: { x: number; z: number }, t: number, dt: number): void {
    if (path) this.path = path;
    this.k += ((path ? 1 : 0) - this.k) * Math.min(1, dt * 5);
    if (this.k < 0.02 || this.path.length < 2) {
      this.mesh.visible = false;
      return;
    }
    const P = [from, ...this.path.slice(1)], GAP = 1.9;
    let L = 0;
    for (let i = 0; i + 1 < P.length; i++) L += Math.hypot(P[i + 1]!.x - P[i]!.x, P[i + 1]!.z - P[i]!.z);
    let n = 0, i = 0, done = 0;
    for (let s = 2.1 + ((t * 2.6) % GAP); s < L - 1.6 && n < MAX_GUIDE - 1; s += GAP) {
      while (i + 2 < P.length && s > done + Math.hypot(P[i + 1]!.x - P[i]!.x, P[i + 1]!.z - P[i]!.z)) done += Math.hypot(P[i + 1]!.x - P[i]!.x, P[i + 1]!.z - P[i++]!.z);
      const A = P[i]!, B = P[i + 1]!, l = Math.hypot(B.x - A.x, B.z - A.z) || 1, u = (s - done) / l;
      this.q.setFromAxisAngle(this.up, Math.atan2(B.x - A.x, B.z - A.z) + Math.PI);
      this.m.compose(new THREE.Vector3(A.x + (B.x - A.x) * u, 0.09, A.z + (B.z - A.z) * u), this.q, ONE.setScalar(0.8));
      this.mesh.setMatrixAt(n, this.m);
      this.a.setXY(n++, this.k * Math.min(1, (s - 2) / 2) * Math.min(1, (L - 1.4 - s) / 1.5) * (0.8 + 0.4 * Math.sin(s * 0.9 - t * 5)), 0);
    }
    const E = P[P.length - 1]!;
    this.m.makeScale(2.3, 1, 2.3).setPosition(E.x, 0.09, E.z);
    this.mesh.setMatrixAt(n, this.m);
    this.a.setXY(n++, this.k, 1);
    this.mesh.count = n;
    this.mesh.visible = true;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.a.needsUpdate = true;
    this.mesh.material.uniforms.uT!.value = t;
  }
}
const ONE = new THREE.Vector3(1, 1, 1);
