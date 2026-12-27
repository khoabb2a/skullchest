import * as THREE from "three";

// Khe tối tính sẵn cho từng mô hình, trên GPU lúc dựng: vẽ độ sâu của mô hình từ nhiều hướng quanh nó, mỗi hướng cộng dồn
// "đỉnh này có nhìn thấy trời không" (nhân cos với pháp tuyến) vào một ảnh mà mỗi điểm ảnh là một đỉnh, rồi đọc lại thành aAO.
// Cùng ảnh độ sâu đó cho biết luôn chỗ này mỏng tới đâu: nhìn từ phía sau tới, ánh sáng phải đi xuyên bao nhiêu thịt mới ra tới đỉnh
// (lit.ts dùng cho da quái, tinh thể, vải). Không tốn gì lúc chơi.

const ROW = 1024;
/** Quãng đường ánh sáng còn lại 1/e khi đi xuyên vật thể (đơn vị thế giới). */
const FREE = 0.42;

export interface Baked {
  /** Khe tối: 1 là thoáng. */
  ao: Float32Array;
  /** Độ mỏng: 1 là ánh sáng xuyên qua gần hết. */
  thin: Float32Array;
}

export class AOBaker {
  private readonly depthRT: THREE.WebGLRenderTarget;
  private readonly cam = new THREE.OrthographicCamera();
  private readonly scene = new THREE.Scene();
  private readonly ptsScene = new THREE.Scene();
  private readonly depthMat: THREE.ShaderMaterial;
  private readonly accMat: THREE.ShaderMaterial;
  private readonly mesh: THREE.Mesh;
  private readonly pts: THREE.Points;
  private readonly dirs: THREE.Vector3[] = [];
  readonly ok: boolean;

  constructor(private readonly r: THREE.WebGLRenderer, size = 320, n = 32) {
    this.ok = r.extensions.has("EXT_color_buffer_float") || r.extensions.has("EXT_color_buffer_half_float");
    this.depthRT = new THREE.WebGLRenderTarget(size, size, { type: THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    this.depthMat = new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
      vertexShader: "varying float vD; void main() { vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); vD = p.z * 0.5 + 0.5; gl_Position = p; }",
      fragmentShader: "varying float vD; void main() { gl_FragColor = vec4(1.0 - vD, 0.0, 0.0, 1.0); }",
    });
    this.accMat = new THREE.ShaderMaterial({
      uniforms: { tD: { value: this.depthRT.texture }, uVP: { value: new THREE.Matrix4() }, uDir: { value: new THREE.Vector3() }, uSize: { value: new THREE.Vector2() }, uBias: { value: 0.01 }, uThick: { value: 1 }, uOff: { value: 0.01 } },
      vertexShader: /* glsl */ `
        uniform mat4 uVP; uniform vec2 uSize; uniform float uOff;
        varying vec3 vP, vN;
        void main() {
          vec4 q = uVP * vec4(position + normal * uOff, 1.0);
          vP = q.xyz * 0.5 + 0.5;
          vN = normal;
          float id = float(gl_VertexID);
          vec2 px = vec2(mod(id, uSize.x), floor(id / uSize.x)) + 0.5;
          gl_Position = vec4(px / uSize * 2.0 - 1.0, 0.0, 1.0);
          gl_PointSize = 1.0;
        }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D tD; uniform vec3 uDir; uniform float uBias, uThick;
        varying vec3 vP, vN;
        void main() {
          float nd = dot(normalize(vN), uDir), w = max(0.0, nd), b = max(0.0, -nd);
          float occ = 1.0 - texture2D(tD, vP.xy).r; // độ sâu gần nhất theo hướng này (1 = không có gì)
          float vis = vP.z <= occ + uBias ? 1.0 : 0.0;
          gl_FragColor = vec4(w * vis, w, b * exp(-max(0.0, vP.z - occ) * uThick), b);
        }`,
      depthTest: false, depthWrite: false, transparent: true,
      blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
    });
    this.mesh = new THREE.Mesh(new THREE.BufferGeometry(), this.depthMat);
    this.pts = new THREE.Points(new THREE.BufferGeometry(), this.accMat);
    this.mesh.frustumCulled = this.pts.frustumCulled = false;
    this.scene.add(this.mesh);
    this.ptsScene.add(this.pts);
    // hướng rải đều trên cầu; nửa dưới thưa hơn (ánh sáng trời chủ yếu từ trên)
    for (let i = 0; i < n; i++) {
      const y = 1 - ((i + 0.5) / n) * 1.55, q = Math.sqrt(Math.max(0, 1 - y * y)), a = i * 2.39996;
      this.dirs.push(new THREE.Vector3(Math.cos(a) * q, y, Math.sin(a) * q));
    }
  }

  /** Tính khe tối và độ mỏng (0..1 mỗi đỉnh) cho hình đã có position, normal. */
  bake(g: THREE.BufferGeometry): Baked {
    const N = g.attributes.position!.count, ao = new Float32Array(N).fill(1), thin = new Float32Array(N), out = { ao, thin };
    if (!this.ok || N < 3) return out;
    g.computeBoundingSphere();
    const S = g.boundingSphere!, R = S.radius * 1.02, r = this.r, H = Math.ceil(N / ROW);
    const acc = new THREE.WebGLRenderTarget(ROW, H, { type: THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false });
    const old = r.getRenderTarget(), auto = r.autoClear, cc = new THREE.Color(), ca = r.getClearAlpha(), sm = r.shadowMap.enabled;
    r.getClearColor(cc);
    r.shadowMap.enabled = false;
    this.mesh.geometry = g;
    // mỗi đỉnh đúng một điểm: dùng lại thuộc tính nhưng bỏ chỉ số
    const pg = new THREE.BufferGeometry();
    pg.setAttribute("position", g.attributes.position!);
    pg.setAttribute("normal", g.attributes.normal!);
    this.pts.geometry = pg;
    const u = this.accMat.uniforms;
    (u.uSize!.value as THREE.Vector2).set(ROW, H);
    u.uBias!.value = 0.006 + 0.004 / Math.max(0.2, R);
    u.uOff!.value = Math.min(0.03, R * 0.006 + 0.004);
    u.uThick!.value = (2 * R) / FREE;
    r.setClearColor(0x000000, 0);
    r.setRenderTarget(acc);
    r.clear();
    Object.assign(this.cam, { left: -R, right: R, top: R, bottom: -R, near: 0, far: 2 * R });
    this.cam.updateProjectionMatrix();
    for (const d of this.dirs) {
      this.cam.position.copy(S.center).addScaledVector(d, R);
      this.cam.up.set(0, Math.abs(d.y) > 0.95 ? 0 : 1, Math.abs(d.y) > 0.95 ? 1 : 0);
      this.cam.lookAt(S.center);
      this.cam.updateMatrixWorld();
      r.autoClear = true;
      r.setRenderTarget(this.depthRT);
      r.render(this.scene, this.cam);
      (u.uVP!.value as THREE.Matrix4).multiplyMatrices(this.cam.projectionMatrix, this.cam.matrixWorldInverse);
      (u.uDir!.value as THREE.Vector3).copy(d);
      r.autoClear = false;
      r.setRenderTarget(acc);
      r.render(this.ptsScene, this.cam);
    }
    const buf = new Float32Array(ROW * H * 4), gl = r.getContext() as WebGL2RenderingContext;
    r.setRenderTarget(acc);
    gl.readPixels(0, 0, ROW, H, gl.RGBA, gl.FLOAT, buf);
    if (!buf.some((v) => v > 0)) return out; // máy không cho đọc ngược ảnh thực: bỏ khe tối, không làm sai màu
    for (let i = 0; i < N; i++) {
      const w = buf[i * 4 + 1]!, b = buf[i * 4 + 3]!;
      ao[i] = w > 1e-4 ? Math.pow(buf[i * 4]! / w, 1.25) : 0.6;
      thin[i] = b > 1e-4 ? buf[i * 4 + 2]! / b : 0;
    }
    r.setRenderTarget(old);
    r.autoClear = auto;
    r.setClearColor(cc, ca);
    r.shadowMap.enabled = sm;
    acc.dispose();
    this.mesh.geometry = this.pts.geometry = EMPTY;
    return out;
  }
}

const EMPTY = new THREE.BufferGeometry();
let baker: AOBaker | null = null;
export const setBaker = (b: AOBaker | null): void => void (baker = b);
export const getBaker = (): AOBaker | null => baker;
