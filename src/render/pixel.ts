import * as THREE from "three";
import { FullScreenQuad } from "three/addons/postprocessing/Pass.js";

// Đường vẽ pixel: dựng cảnh ở độ phân giải thấp (~300 dòng), dò viền, vẽ lớp hiệu ứng cũng ở độ phân
// giải đó, rồi phóng lên màn hình theo đúng lưới nguyên (mỗi pixel cảnh = ps×ps pixel màn hình).
// Viền tối kiểu tranh pixel:
//  - pixel vật thể sát pixel nước mà cao hơn mặt nước rõ rệt (bờ cát chạm nước thì không viền, giống mẫu);
//  - pixel vật thể có hàng xóm ở xa hơn quá ngưỡng (tán cây trước bãi cỏ, mái nhà trước tường...).
// Mép lồi (pháp tuyến đổi hướng) được làm sáng lên một chút: hiệu ứng "nét sáng" của tranh pixel.

export interface WaterDepth {
  /** Độ sâu [0..1] của mặt nước tại pixel = a + b × v (v: toạ độ dọc 0..1 từ dưới lên). */
  a: number;
  b: number;
  /** Khoảng sâu (far − near) theo đơn vị thế giới. */
  range: number;
  /** sin góc cúi của camera. */
  sinPitch: number;
}

const VERT = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

export class PixelRenderer {
  readonly renderer: THREE.WebGLRenderer;
  ps = 3;
  lowW = 2;
  lowH = 2;
  bufW = 1;
  bufH = 1;
  private beauty: THREE.WebGLRenderTarget;
  private normals: THREE.WebGLRenderTarget;
  private comp: THREE.WebGLRenderTarget;
  private normalMat = new THREE.MeshNormalMaterial();
  private compQ: FullScreenQuad;
  private blitQ: FullScreenQuad;
  private compMat: THREE.ShaderMaterial;
  private blitMat: THREE.ShaderMaterial;
  private tmpC = new THREE.Color();
  private size = new THREE.Vector2();

  constructor(renderer: THREE.WebGLRenderer) {
    this.renderer = renderer;
    const nearest = { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false };
    // màu tuyến tính cần nửa-float để vùng tối ban đêm không bị vằn; máy không vẽ được thì lùi về 8 bit
    const ext = renderer.extensions;
    const type = ext.has("EXT_color_buffer_float") || ext.has("EXT_color_buffer_half_float") ? THREE.HalfFloatType : THREE.UnsignedByteType;
    this.beauty = new THREE.WebGLRenderTarget(2, 2, { ...nearest, type, depthTexture: new THREE.DepthTexture(2, 2) });
    this.normals = new THREE.WebGLRenderTarget(2, 2, { ...nearest });
    this.comp = new THREE.WebGLRenderTarget(2, 2, { ...nearest, type, depthBuffer: false });

    this.compMat = new THREE.ShaderMaterial({
      uniforms: {
        tColor: { value: this.beauty.texture },
        tDepth: { value: this.beauty.depthTexture },
        tNormal: { value: this.normals.texture },
        uTexel: { value: new THREE.Vector2() },
        uRange: { value: 100 },
        uWaterA: { value: 0 },
        uWaterB: { value: 0 },
        uSinP: { value: 0.8 },
        uThr: { value: 0.32 },
        uMinH: { value: 0.16 },
        uNEdge: { value: 0.22 },
        uOutline: { value: new THREE.Color(0x151a33) },
        uSat: { value: 1.08 },
      },
      vertexShader: VERT,
      fragmentShader: /* glsl */ `
        uniform sampler2D tColor, tDepth, tNormal;
        uniform vec2 uTexel;
        uniform float uRange, uWaterA, uWaterB, uSinP, uThr, uMinH, uNEdge, uSat;
        uniform vec3 uOutline;
        varying vec2 vUv;
        void main() {
          vec3 c = texture2D(tColor, vUv).rgb;
          vec4 n0 = texture2D(tNormal, vUv);
          if (n0.a > 0.5) {
            float d0 = texture2D(tDepth, vUv).r * uRange;
            float h0 = ((uWaterA + uWaterB * vUv.y) * uRange - d0) * uSinP;
            vec3 N0 = n0.rgb * 2.0 - 1.0;
            bool edge = false;
            float nei = 0.0;
            for (int i = 0; i < 4; i++) {
              vec2 o = i == 0 ? vec2(1.0, 0.0) : i == 1 ? vec2(-1.0, 0.0) : i == 2 ? vec2(0.0, 1.0) : vec2(0.0, -1.0);
              vec2 uv = vUv + o * uTexel;
              vec4 n1 = texture2D(tNormal, uv);
              float d1 = texture2D(tDepth, uv).r * uRange;
              if (n1.a < 0.5) {
                if (h0 > uMinH) edge = true;
              } else if (d1 - d0 > uThr) {
                edge = true;
              } else {
                vec3 N1 = n1.rgb * 2.0 - 1.0;
                float bias = clamp(smoothstep(-0.01, 0.01, dot(N0 - N1, vec3(1.0))), 0.0, 1.0);
                float shallower = step(-0.05, d1 - d0);
                nei += (1.0 - dot(N0, N1)) * bias * shallower;
              }
            }
            if (edge) c = mix(uOutline, c * 0.42, 0.3);
            else c *= 1.0 + uNEdge * step(0.12, nei);
          }
          float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
          c = max(vec3(0.0), mix(vec3(l), c, uSat));
          gl_FragColor = vec4(c, 1.0);
        }`,
      depthTest: false,
      depthWrite: false,
    });

    this.blitMat = new THREE.ShaderMaterial({
      uniforms: { tComp: { value: this.comp.texture }, uLow: { value: new THREE.Vector2(2, 2) }, uPs: { value: 3 } },
      vertexShader: VERT,
      fragmentShader: /* glsl */ `
        uniform sampler2D tComp;
        uniform vec2 uLow;
        uniform float uPs;
        void main() {
          vec2 px = floor(gl_FragCoord.xy / uPs);
          gl_FragColor = texture2D(tComp, (px + 0.5) / uLow);
          #include <colorspace_fragment>
        }`,
      depthTest: false,
      depthWrite: false,
    });
    this.compQ = new FullScreenQuad(this.compMat);
    this.blitQ = new FullScreenQuad(this.blitMat);
  }

  /** Đặt cỡ: lines là số dòng pixel cảnh mong muốn; ps (cỡ pixel) luôn là số nguyên. */
  setSize(cssW: number, cssH: number, dpr: number, lines: number): void {
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(cssW, cssH);
    this.renderer.getDrawingBufferSize(this.size);
    this.bufW = this.size.x;
    this.bufH = this.size.y;
    this.ps = Math.max(1, Math.round(this.bufH / lines));
    this.lowW = Math.ceil(this.bufW / this.ps);
    this.lowH = Math.ceil(this.bufH / this.ps);
    for (const t of [this.beauty, this.normals, this.comp]) t.setSize(this.lowW, this.lowH);
    (this.compMat.uniforms.uTexel!.value as THREE.Vector2).set(1 / this.lowW, 1 / this.lowH);
    (this.blitMat.uniforms.uLow!.value as THREE.Vector2).set(this.lowW, this.lowH);
    this.blitMat.uniforms.uPs!.value = this.ps;
  }

  setOutline(hex: number, saturation: number): void {
    (this.compMat.uniforms.uOutline!.value as THREE.Color).setHex(hex);
    this.compMat.uniforms.uSat!.value = saturation;
  }

  /**
   * Vẽ một khung. hideInNormals: các vật coi như "nước" (ẩn khỏi lượt pháp tuyến, để vật thể
   * khác được viền khi chạm vào chúng).
   */
  render(scene: THREE.Scene, overlay: THREE.Scene, camera: THREE.Camera, hideInNormals: THREE.Object3D[], wd: WaterDepth): void {
    const r = this.renderer;
    const u = this.compMat.uniforms;
    u.uRange!.value = wd.range;
    u.uWaterA!.value = wd.a;
    u.uWaterB!.value = wd.b;
    u.uSinP!.value = wd.sinPitch;

    // 1) màu + độ sâu (bóng đổ chỉ cập nhật một lần mỗi khung)
    r.shadowMap.needsUpdate = true;
    r.setRenderTarget(this.beauty);
    r.render(scene, camera);

    // 2) pháp tuyến; nước và bọt sóng ẩn đi để alpha = 0 ở đó
    const vis = hideInNormals.map((o) => o.visible);
    for (const o of hideInNormals) o.visible = false;
    const bg = scene.background;
    scene.background = null;
    r.getClearColor(this.tmpC);
    const ca = r.getClearAlpha();
    r.setClearColor(0x000000, 0);
    scene.overrideMaterial = this.normalMat;
    r.setRenderTarget(this.normals);
    r.clear();
    r.render(scene, camera);
    scene.overrideMaterial = null;
    r.setClearColor(this.tmpC, ca);
    scene.background = bg;
    hideInNormals.forEach((o, i) => (o.visible = vis[i]!));

    // 3) ghép + viền, 4) lớp hiệu ứng ở cùng độ phân giải thấp
    r.setRenderTarget(this.comp);
    this.compQ.render(r);
    const ac = r.autoClear;
    r.autoClear = false;
    r.render(overlay, camera);
    r.autoClear = ac;

    // 5) phóng lên màn hình
    r.setRenderTarget(null);
    this.blitQ.render(r);
  }
}
