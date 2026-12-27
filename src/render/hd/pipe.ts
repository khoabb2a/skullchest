import * as THREE from "three";
import { FullScreenQuad } from "three/addons/postprocessing/Pass.js";
import { Haze } from "./haze";
import { Pace } from "./pace";
import { warm } from "./surface";

// Đường vẽ nét cao: cảnh + lớp phủ vẽ một lượt vào ảnh HDR khử răng cưa → quầng sáng (thu nhỏ dần rồi cộng ngược) →
// bẻ cong hình (sóng nổ, hố đen) → nén sáng, chỉnh màu, tối góc. Tự hạ độ phân giải khi máy không kịp.
// Cùng giao diện với PixelRenderer (ps = 1) nên phần còn lại của view.ts không cần biết đang vẽ kiểu nào.

const VERT = "varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }";
const LEVELS = 6;
export const MAX_WARP = 8;
/** Đường cong phim (xấp xỉ ACES của Stephen Hill). Xưởng tranh (tools/artlab/hd.ts) dùng chung để ảnh tàu cùng tông với trận. */
export const ACES = /* glsl */ `vec3 aces(vec3 v) {
        v = mat3(0.59719, 0.076, 0.0284, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777) * v;
        v = (v * (v + 0.0245786) - 0.000090537) / (v * (0.983729 * v + 0.4329510) + 0.238081);
        return clamp(mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602) * v, 0.0, 1.0);
      }`;

const coarse = (): boolean => typeof matchMedia !== "undefined" && matchMedia("(pointer: coarse)").matches;

export class HDRenderer {
  readonly renderer: THREE.WebGLRenderer;
  readonly ps = 1;
  lowW = 2;
  lowH = 2;
  bufW = 1;
  bufH = 1;
  /** Nhịp khung hình: tỉ lệ độ phân giải đang dùng và nấc tiết kiệm. */
  readonly pace = new Pace();
  private readonly main: THREE.WebGLRenderTarget;
  private readonly down: THREE.WebGLRenderTarget[] = [];
  private readonly up: THREE.WebGLRenderTarget[] = [];
  private readonly downQ: FullScreenQuad;
  private readonly upQ: FullScreenQuad;
  private readonly outQ: FullScreenQuad;
  private readonly downM: THREE.ShaderMaterial;
  private readonly upM: THREE.ShaderMaterial;
  private readonly outM: THREE.ShaderMaterial;
  private readonly size = new THREE.Vector2();
  /** Sương có khối và tia sáng; view.ts đặt cảnh rồi gán đèn nắng để đọc ảnh bóng đổ. */
  readonly haze: Haze;
  hazeSun: THREE.DirectionalLight | null = null;
  private args: [number, number, number] = [1, 1, 1];
  private frame = 0;
  private checked = false;
  /** Sóng nổ và thấu kính hấp dẫn: xy = tâm (0..1), z = bán kính (theo chiều cao màn hình), w = độ mạnh (âm = hút vào). */
  readonly warps = Array.from({ length: MAX_WARP }, () => new THREE.Vector4());
  warpN = 0;

  constructor(renderer: THREE.WebGLRenderer) {
    this.renderer = renderer;
    const ext = renderer.extensions, hdr = ext.has("EXT_color_buffer_float") || ext.has("EXT_color_buffer_half_float");
    const type = hdr ? THREE.HalfFloatType : THREE.UnsignedByteType, lin = { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false, type } as const;
    this.main = new THREE.WebGLRenderTarget(2, 2, { ...lin, samples: 4, depthTexture: new THREE.DepthTexture(2, 2, THREE.UnsignedIntType) });
    this.pace.haze = hdr;
    this.pace.noHaze = !hdr; // máy không vẽ được ảnh số thực thì bỏ sương: 256 mức xám không đủ mịn
    this.haze = new Haze(this.main.depthTexture!, coarse() ? 8 : 10);
    for (let i = 0; i < LEVELS; i++) {
      this.down.push(new THREE.WebGLRenderTarget(2, 2, { ...lin, depthBuffer: false }));
      if (i < LEVELS - 1) this.up.push(new THREE.WebGLRenderTarget(2, 2, { ...lin, depthBuffer: false }));
    }
    const mk = (uniforms: Record<string, THREE.IUniform>, fragmentShader: string): THREE.ShaderMaterial => new THREE.ShaderMaterial({ uniforms, vertexShader: VERT, fragmentShader, depthTest: false, depthWrite: false });
    this.downM = mk(
      { t: { value: null }, uTx: { value: new THREE.Vector2() }, uFirst: { value: 0 } },
      /* glsl */ `uniform sampler2D t; uniform vec2 uTx; uniform float uFirst; varying vec2 vUv;
      vec3 S(vec2 o) { vec3 c = texture2D(t, vUv + o * uTx).rgb; return uFirst > 0.5 ? min(c, vec3(24.0)) : c; }
      float K(vec3 c) { return 1.0 / (1.0 + max(c.r, max(c.g, c.b))); }
      void main() {
        vec3 a = S(vec2(-2.0, 2.0)), b = S(vec2(0.0, 2.0)), c = S(vec2(2.0, 2.0)), d = S(vec2(-2.0, 0.0)), e = S(vec2(0.0)), f = S(vec2(2.0, 0.0)), g = S(vec2(-2.0, -2.0)), h = S(vec2(0.0, -2.0)), i = S(vec2(2.0, -2.0));
        vec3 j = S(vec2(-1.0, 1.0)), k = S(vec2(1.0, 1.0)), l = S(vec2(-1.0, -1.0)), m = S(vec2(1.0, -1.0));
        vec3 r;
        if (uFirst > 0.5) {
          // lần đầu: chống nhấp nháy điểm sáng nhỏ, chỉ lấy phần vượt ngưỡng (ngưỡng mềm)
          vec3 q0 = (j + k + l + m) * 0.25, q1 = (a + b + d + e) * 0.25, q2 = (b + c + e + f) * 0.25, q3 = (d + e + g + h) * 0.25, q4 = (e + f + h + i) * 0.25;
          float w0 = K(q0) * 0.5, w1 = K(q1) * 0.125, w2 = K(q2) * 0.125, w3 = K(q3) * 0.125, w4 = K(q4) * 0.125;
          r = (q0 * w0 + q1 * w1 + q2 * w2 + q3 * w3 + q4 * w4) / (w0 + w1 + w2 + w3 + w4);
          float br = max(r.r, max(r.g, r.b)), kn = clamp(br - 0.75, 0.0, 0.9);
          kn = kn * kn / 1.8;
          r *= max(kn, br - 1.2) / max(br, 1e-4);
        } else r = e * 0.125 + (a + c + g + i) * 0.03125 + (b + d + f + h) * 0.0625 + (j + k + l + m) * 0.125;
        gl_FragColor = vec4(r, 1.0);
      }`,
    );
    this.upM = mk(
      { t: { value: null }, tB: { value: null }, uTx: { value: new THREE.Vector2() }, uK: { value: 1 } },
      /* glsl */ `uniform sampler2D t, tB; uniform vec2 uTx; uniform float uK; varying vec2 vUv;
      void main() {
        vec3 s = texture2D(t, vUv).rgb * 4.0;
        s += (texture2D(t, vUv + vec2(uTx.x, 0.0)).rgb + texture2D(t, vUv - vec2(uTx.x, 0.0)).rgb + texture2D(t, vUv + vec2(0.0, uTx.y)).rgb + texture2D(t, vUv - vec2(0.0, uTx.y)).rgb) * 2.0;
        s += texture2D(t, vUv + uTx).rgb + texture2D(t, vUv - uTx).rgb + texture2D(t, vUv + vec2(uTx.x, -uTx.y)).rgb + texture2D(t, vUv + vec2(-uTx.x, uTx.y)).rgb;
        gl_FragColor = vec4(texture2D(tB, vUv).rgb + s / 16.0 * uK, 1.0);
      }`,
    );
    this.outM = mk(
      {
        t: { value: this.main.texture }, tB: { value: null }, uBloom: { value: 0.16 }, uExp: { value: 1 }, uAsp: { value: 1.7 }, uW: { value: this.warps }, uWN: { value: 0 }, uT: { value: 0 },
        uLift: { value: new THREE.Color(0x02040c) }, uVig: { value: 0.34 },
        tH: { value: this.haze.rt.texture }, tZ: { value: this.main.depthTexture }, uHs: { value: new THREE.Vector2(2, 2) }, uHz: { value: 0 }, uHb: { value: 1 }, uHy: { value: new THREE.Vector4() },
      },
      /* glsl */ `uniform sampler2D t, tB; uniform float uBloom, uExp, uAsp, uT, uVig; uniform vec4 uW[${MAX_WARP}]; uniform int uWN; uniform vec3 uLift; varying vec2 vUv;
      uniform sampler2D tH, tZ; uniform vec2 uHs; uniform float uHz, uHb; uniform vec4 uHy;
      ${ACES}
      /** Phóng ảnh sương lên: bốn điểm quanh chỗ này, điểm nào khác độ sâu thì coi nhẹ (mép tàu, mép nhà không bị viền sương). */
      vec3 haze(vec2 uv, float z) {
        vec2 q = uv * uHs - 0.5, f = fract(q), e = 1.0 / uHs, b = (floor(q) + 0.5) * e;
        vec4 h0 = texture2D(tH, b), h1 = texture2D(tH, b + vec2(e.x, 0.0)), h2 = texture2D(tH, b + vec2(0.0, e.y)), h3 = texture2D(tH, b + e);
        vec4 w = vec4((1.0 - f.x) * (1.0 - f.y), f.x * (1.0 - f.y), (1.0 - f.x) * f.y, f.x * f.y) / (abs(vec4(h0.a, h1.a, h2.a, h3.a) - z) * 900.0 + 0.08);
        return (h0.rgb * w.x + h1.rgb * w.y + h2.rgb * w.z + h3.rgb * w.w) / (w.x + w.y + w.z + w.w);
      }
      void main() {
        vec2 uv = vUv;
        float ring = 0.0, core = 1.0;
        for (int i = 0; i < ${MAX_WARP}; i++) {
          if (i >= uWN) break;
          vec4 w = uW[i];
          vec2 d = (vUv - w.xy) * vec2(uAsp, 1.0);
          float L = length(d) + 1e-5;
          if (w.w > 0.0) { // sóng nổ: đẩy hình ở mép vòng
            float k = (L - w.z) / (0.018 + w.z * 0.16);
            float g = exp(-k * k) * w.w;
            uv -= d / L * g * 0.03 / vec2(uAsp, 1.0);
            ring += g;
          } else { // hố đen: ánh sáng vòng quanh tâm
            float k = w.z * w.z / (L * L + w.z * w.z * 0.35);
            uv -= d * k * -w.w * smoothstep(w.z * 4.0, w.z * 0.8, L) / vec2(uAsp, 1.0);
            core *= smoothstep(w.z * 0.4, w.z * 0.5, L); // chân trời sự kiện: tối hẳn
          }
        }
        vec3 c = texture2D(t, uv).rgb;
        if (ring > 0.02) { // tách màu nhẹ ở mép sóng
          vec2 o = vec2(0.0016, 0.0) * min(ring, 1.0);
          c.r = texture2D(t, uv + o).r;
          c.b = texture2D(t, uv - o).b;
        }
        if (uHz > 0.0) { // sương: nuốt bớt hình phía sau theo quãng đường nhìn xuyên qua, rồi cộng ánh sáng trong sương
          float z = texture2D(tZ, uv).r, y = max(uHy.x + uHy.y * uv.y + uHy.z * z, 0.0);
          c = c * exp(-uHz * exp(-y * uHy.w) * mix(1.0, uHb, smoothstep(0.1, 0.45, y))) + haze(uv, z);
        }
        c *= core;
        c += texture2D(tB, uv).rgb * uBloom * (0.3 + 0.7 * core);
        c *= uExp;
        vec2 q = vUv - 0.5;
        c *= 1.0 - uVig * smoothstep(0.18, 0.85, dot(q, q) * 2.0);
        vec3 a = aces(c * 1.05);
        float l = dot(a, vec3(0.2126, 0.7152, 0.0722));
        a = max(vec3(0.0), mix(vec3(l), a, 1.16));
        a = a + uLift * (1.0 - a);
        gl_FragColor = vec4(a, 1.0);
        #include <colorspace_fragment>
        // nhiễu nửa mức xám: vùng tối chuyển sắc không bị vằn
        float n = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
        gl_FragColor.rgb += (n - 0.5) / 255.0;
      }`,
    );
    this.downQ = new FullScreenQuad(this.downM);
    this.upQ = new FullScreenQuad(this.upM);
    this.outQ = new FullScreenQuad(this.outM);
  }

  setOutline(): void {}

  /** Số điểm ảnh tối đa mỗi khung: điện thoại ~1,5 triệu, máy tính ~3 triệu. */
  private cap(): number {
    return coarse() ? 1.5e6 : 3.2e6;
  }

  setSize(cssW: number, cssH: number, dpr: number): void {
    this.args = [cssW, cssH, dpr];
    const r = Math.min(dpr, Math.sqrt(this.cap() / Math.max(1, cssW * cssH))) * this.pace.scale;
    this.renderer.setPixelRatio(r);
    this.renderer.setSize(cssW, cssH);
    this.renderer.getDrawingBufferSize(this.size);
    this.bufW = this.lowW = this.size.x;
    this.bufH = this.lowH = this.size.y;
    this.main.setSize(this.bufW, this.bufH);
    for (let i = 0; i < LEVELS; i++) {
      const w = Math.max(2, this.bufW >> (i + 1)), h = Math.max(2, this.bufH >> (i + 1));
      this.down[i]!.setSize(w, h);
      this.up[i]?.setSize(w, h);
    }
    this.outM.uniforms.uAsp!.value = this.bufW / this.bufH;
    const hz = coarse() ? 4 : 3;
    this.haze.setSize(Math.ceil(this.bufW / hz), Math.ceil(this.bufH / hz));
    (this.outM.uniforms.uHs!.value as THREE.Vector2).set(this.haze.rt.width, this.haze.rt.height);
  }

  /** Tự chỉnh độ phân giải theo nhịp khung hình thật (pace.ts). Trả về true khi vừa đổi cỡ: view cần tính lại khung nhìn. */
  tick(dt: number): boolean {
    const P = this.pace, { lite, scale } = P;
    if (!P.push(dt)) return false;
    if (P.lite !== lite) {
      if (P.lite === 2) {
        this.main.samples = 0;
        this.main.dispose();
      }
      return false;
    }
    if (P.scale === scale) return false; // chỉ bật hay tắt sương
    this.setSize(...this.args);
    return true;
  }

  /** Gửi dịch mọi shader của cảnh cùng lúc, trước khung vẽ đầu: trình duyệt dịch song song, thay vì khựng lần lượt từng cái. */
  precompile(scene: THREE.Scene, camera: THREE.Camera): void {
    const r = this.renderer, old = r.getRenderTarget();
    r.setRenderTarget(this.main);
    r.compile(scene, camera);
    r.setRenderTarget(this.down[0]!);
    warm(r, [this.downM, this.upM]);
    r.setRenderTarget(null);
    warm(r, [this.outM]);
    r.setRenderTarget(this.haze.rt);
    warm(r, [this.haze.mat, this.haze.soft]);
    r.setRenderTarget(old);
  }

  /** Sương cần ảnh độ sâu chép ra từ ảnh khử răng cưa. Máy nào chép không được thì cả khung hình hỏng theo: dò ngay khung đầu, hỏng thì bỏ sương và vẽ lại. */
  private firstFrame(scene: THREE.Scene, camera: THREE.Camera): void {
    const r = this.renderer, gl = r.getContext();
    this.checked = true;
    for (let i = 0; i < 8 && gl.getError(); i++);
    r.render(scene, camera);
    if (!gl.getError()) return;
    this.pace.haze = false;
    this.pace.noHaze = true;
    this.main.dispose();
    this.main.depthTexture = null;
    r.setRenderTarget(this.main);
    r.render(scene, camera);
  }

  render(scene: THREE.Scene, _overlay: THREE.Scene, camera: THREE.Camera): void {
    const r = this.renderer;
    r.shadowMap.needsUpdate = !this.pace.lite || this.frame++ % 2 === 0;
    r.setRenderTarget(this.main);
    if (!this.checked) this.firstFrame(scene, camera);
    else r.render(scene, camera);
    const H = this.haze, foggy = H.k > 0.001 && this.hazeSun !== null && this.pace.haze && !this.pace.lite, o = this.outM.uniforms;
    o.uHz!.value = 0;
    if (foggy) {
      H.render(r, this.hazeSun!);
      const cam = camera as THREE.OrthographicCamera, m = H.mat.uniforms, F = m.uF!.value as THREE.Vector3, L = H.look;
      o.uHb!.value = L.body;
      o.uHz!.value = (L.den * H.k * L.fall * 0.7) / -F.y;
      (o.uHy!.value as THREE.Vector4).set((m.uO!.value as THREE.Vector3).y, (m.uY!.value as THREE.Vector3).y, F.y * (cam.far - cam.near), 1 / L.fall);
    }
    // quầng sáng
    let src: THREE.WebGLRenderTarget = this.main;
    const d = this.downM.uniforms;
    for (let i = 0; i < LEVELS; i++) {
      d.t!.value = src.texture;
      (d.uTx!.value as THREE.Vector2).set(1 / src.width, 1 / src.height);
      d.uFirst!.value = i === 0 ? 1 : 0;
      r.setRenderTarget(this.down[i]!);
      this.downQ.render(r);
      src = this.down[i]!;
    }
    const u = this.upM.uniforms;
    for (let i = LEVELS - 2; i >= 0; i--) {
      u.t!.value = src.texture;
      u.tB!.value = this.down[i]!.texture;
      (u.uTx!.value as THREE.Vector2).set(1 / src.width, 1 / src.height);
      u.uK!.value = i > 2 ? 1.1 : 0.95;
      r.setRenderTarget(this.up[i]!);
      this.upQ.render(r);
      src = this.up[i]!;
    }
    this.outM.uniforms.tB!.value = src.texture;
    this.outM.uniforms.uWN!.value = this.warpN;
    r.setRenderTarget(null);
    this.outQ.render(r);
  }

  set exposure(v: number) {
    this.outM.uniforms.uExp!.value = v;
  }
}
