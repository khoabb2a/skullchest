import * as THREE from "three";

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
        vertexShader: `attribute float aId; uniform vec4 uC[${MAX_ARC * 2}]; varying vec4 vC;
          void main() { vC = uC[int(aId + 0.5)]; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: "varying vec4 vC; void main() { if (vC.a < 0.01) discard; gl_FragColor = vC; }",
      }),
    );
    this.mesh.renderOrder = 1;
    this.mesh.frustumCulled = false;
  }

  /** Dựng lại lưới khi đổi vũ khí hoặc tầm bắn. */
  rebuild(arcs: ArcDef[]): void {
    const pos: number[] = [], ids: number[] = [], idx: number[] = [], SEG = 32;
    this.ids = arcs.slice(0, MAX_ARC).map((a) => a.id);
    arcs.slice(0, MAX_ARC).forEach((A, k) => {
      for (const [e, r0, r1] of [[0, 1.4, A.range - 0.25], [1, A.range - 0.25, A.range]] as const) {
        const base = pos.length / 3;
        for (let i = 0; i <= SEG; i++) {
          const t = A.start + (i / SEG) * A.arc, c = Math.cos(t), s = Math.sin(t);
          pos.push(A.x + c * r0, 0.05, A.z - s * r0, A.x + c * r1, 0.05, A.z - s * r1);
          ids.push(k * 2 + e, k * 2 + e);
          if (i < SEG) idx.push(base + i * 2, base + i * 2 + 1, base + i * 2 + 2, base + i * 2 + 2, base + i * 2 + 1, base + i * 2 + 3);
        }
      }
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("aId", new THREE.Float32BufferAttribute(ids, 1));
    g.setIndex(idx);
    this.mesh.geometry.dispose();
    this.mesh.geometry = g;
    for (const c of this.col) c.set(0, 0, 0, 0);
  }

  /** GDD: góc bắn chỉ hiện mờ khi có địch ở gần; góc nào sắp bắn thì viền sáng vàng. */
  set(id: string, on: boolean, near: boolean, k: number): void {
    const i = this.ids.indexOf(id);
    if (i < 0) return;
    const fill = this.col[i * 2]!, edge = this.col[i * 2 + 1]!, E = on ? this.hot : this.idle;
    fill.set(this.idle.r, this.idle.g, this.idle.b, fill.w + ((on ? 0.035 : near ? 0.012 : 0) - fill.w) * k);
    edge.set(E.r, E.g, E.b, edge.w + ((on ? 0.75 : near ? 0.3 : 0) - edge.w) * k);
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
        fragmentShader: `varying vec2 vP; varying float vK; uniform float uT; uniform vec3 cR, cP;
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
