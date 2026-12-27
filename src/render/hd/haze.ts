import * as THREE from "three";
import { FullScreenQuad } from "three/addons/postprocessing/Pass.js";

// Sương có khối và tia sáng xuyên mây (volumetric fog), bản rút gọn cho điện thoại.
//  - Nắng rọi qua một màn mây tưởng tượng có lỗ hổng. Camera vuông góc, nắng song song, nên toạ độ cắt ngang tia sáng (uGoB) không đổi dọc theo
//    cả đường nhìn: mỗi điểm ảnh chỉ hỏi "đang ở trong tia hay ngoài tia" đúng một lần, không phải dò từng bước.
//  - Dò từng bước chỉ để biết đoạn nào bị vật thể che nắng (đọc lại ảnh bóng đổ đã có) và sương chỗ đó dày hay mỏng.
//  - Đèn (nổ, lò rèn, lõi boss) thắp sáng sương quanh nó bằng công thức kín, không cần dò.
//  - Vẽ ở độ phân giải thấp, lúc ra màu (pipe.ts) mới trộn vào; ở mép vật thể chỉ lấy điểm ảnh cùng độ sâu để sương phía sau không lem lên trước.
// Máy chậm thì pace.ts tắt lớp này trước tiên.

export const MAX_GLOW = 4;

/** Màn mây che nắng, dùng chung cho sương và cho vệt nắng loang trên mặt vật thể (lit.ts). uGoK = 0 là không che. */
export const goboUniforms = {
  tGo: { value: null as THREE.Texture | null },
  uGoB: { value: new THREE.Vector3(1, 0, 0) },
  uGoT: { value: 0 },
  uGoP: { value: 0 },
  uGoK: { value: 0 },
};

export const GOBO = /* glsl */ `
uniform sampler2D tGo; uniform vec3 uGoB; uniform float uGoT, uGoP, uGoK;
/**
 * x: 0 = khuất sau mây, 1 = giữa tia nắng; y: tia ấm hay lạnh. b: toạ độ cắt ngang tia.
 * Nhịp đều (khoảng 12 đơn vị một tia) để lúc nào trên màn hình cũng có vài tia, nhiễu bẻ lệch cho khỏi đều tăm tắp, lớp mịn xé thành sợi.
 */
vec2 gobo(float b) {
  vec4 a = texture2D(tGo, vec2(b * 0.0125 + uGoT * 0.0014, 0.17)), c = texture2D(tGo, vec2(b * 0.045 - uGoT * 0.0024, 0.63));
  float m = 0.5 + 0.5 * sin(b * 0.52 + uGoP + (a.r - 0.5) * 9.0 + uGoT * 0.03);
  return vec2(smoothstep(0.3, 0.92, m * 0.72 + (c.r - 0.36) * 0.95), smoothstep(0.25, 0.75, 0.5 + 0.5 * sin(b * 0.27 + uGoP * 0.5 + 0.9)));
}`;

/** Dáng sương của một cảnh. */
export interface HazeLook {
  /** Nóc lớp sương, độ cao mà sương loãng còn 1/e, độ đặc. */
  top: number;
  fall: number;
  den: number;
  /** Độ sáng: tia nắng, sương nền, đèn thắp sương. */
  sun: number;
  amb: number;
  lamp: number;
  /** Sương phủ lên vật thể còn mấy phần so với phủ lên nền (trong trận để thấp cho tàu luôn rõ). */
  body: number;
  /** Pha của tia sáng: chỉnh để tia rọi đúng chỗ muốn khoe. */
  phase: number;
}

export interface Glow {
  x: number;
  y: number;
  z: number;
  /** Màu tuyến tính đã nhân độ sáng; r: tầm sáng. */
  c: THREE.Color;
  k: number;
  r: number;
}

const VERT = "varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }";

export class Haze {
  /** Ảnh sương đã lọc mịn (pipe.ts trộn vào khung hình); a = độ sâu. */
  readonly rt: THREE.WebGLRenderTarget;
  private readonly raw: THREE.WebGLRenderTarget;
  /** 0 tắt; view.ts đặt mỗi khung (boss ra mắt thì tăng). */
  k = 0;
  look: HazeLook = { top: 9, fall: 4, den: 0.05, sun: 1, amb: 1, lamp: 1, body: 1, phase: 0 };
  /** Đèn thắp sương trong khung này, sáng nhất trước. */
  readonly glows: Glow[] = [];
  readonly mat: THREE.ShaderMaterial;
  readonly soft: THREE.ShaderMaterial;
  private readonly q: FullScreenQuad;
  private readonly sq: FullScreenQuad;
  private readonly v = new THREE.Vector3();

  constructor(depth: THREE.Texture, steps: number) {
    const mk = (): THREE.WebGLRenderTarget => new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false, depthBuffer: false });
    this.rt = mk();
    this.raw = mk();
    this.mat = new THREE.ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      uniforms: {
        ...goboUniforms,
        tD: { value: depth }, tSh: { value: null }, uSM: { value: new THREE.Matrix4() },
        uO: { value: new THREE.Vector3() }, uX: { value: new THREE.Vector3() }, uY: { value: new THREE.Vector3() }, uF: { value: new THREE.Vector3(0, -1, 0) },
        uLay: { value: new THREE.Vector4() }, uSun: { value: new THREE.Color() }, uCool: { value: new THREE.Color() }, uAmb: { value: new THREE.Color() }, uLs: { value: new THREE.Vector4() }, uT: { value: 0 },
        uG: { value: Array.from({ length: MAX_GLOW }, () => new THREE.Vector4()) }, uGc: { value: Array.from({ length: MAX_GLOW }, () => new THREE.Color()) },
      },
      vertexShader: VERT,
      fragmentShader: /* glsl */ `
        precision highp sampler2DShadow;
        uniform sampler2D tD; uniform sampler2DShadow tSh; uniform mat4 uSM;
        uniform vec3 uO, uX, uY, uF, uSun, uCool, uAmb; uniform vec4 uLay, uLs; uniform float uT;
        uniform vec4 uG[${MAX_GLOW}]; uniform vec3 uGc[${MAX_GLOW}];
        varying vec2 vUv;
        ${GOBO}
        void main() {
          vec3 p0 = uO + uX * vUv.x + uY * vUv.y;
          float s0 = (uLay.x - p0.y) / uF.y, s1 = -p0.y / uF.y, d = texture2D(tD, vUv).r;
          // ảnh độ sâu hỏng (toàn 0 hay 1) thì coi như nhìn tới tận nền
          float body = 0.0;
          if (d > 0.001 && d < 0.999) {
            body = smoothstep(0.15, 0.7, s1 - d * uLay.w);
            s1 = min(s1, d * uLay.w);
          }
          float ds = max(s1 - s0, 0.0) / ${steps.toFixed(1)};
          // chín điểm ảnh cạnh nhau dò lệch nhau 1/9 bước; lọc 3 × 3 ngay sau đó gom lại thành số bước gấp chín, không còn hạt
          vec2 g3 = mod(floor(gl_FragCoord.xy), 3.0);
          float j = (g3.x * 3.0 + mod(g3.x + g3.y, 3.0) + 0.5) / 9.0;
          vec3 P = p0 + uF * (s0 + ds * j), dP = uF * ds;
          vec3 q = (uSM * vec4(P, 1.0)).xyz, dq = mat3(uSM) * dP;
          float L = 0.0, A = 0.0;
          for (int i = 0; i < ${steps}; i++) {
            float n = textureLod(tGo, P.xz * 0.019 + vec2(uT * 0.0035, P.y * 0.021 - uT * 0.0022), 1.0).r;
            float rho = exp(-max(P.y, 0.0) * uLay.y) * (0.22 + 1.5 * smoothstep(0.34, 0.68, n));
            float lit = max(textureLod(tSh, vec3(q.xy, q.z - 0.0012), 0.0), step(0.5, max(abs(q.x - 0.5), abs(q.y - 0.5))));
            L += rho * lit;
            A += rho;
            P += dP;
            q += dq;
          }
          L *= ds * uLay.z;
          A *= ds * uLay.z;
          // phía mặt trời sáng hơn: sương tán xạ mạnh về hướng nắng
          float g = clamp(0.5 - dot((vUv - 0.5) * vec2(uLs.z, 1.0), uLs.xy) * 0.75, 0.0, 1.0);
          float b = dot(p0, uGoB);
          vec2 S = gobo(b);
          S.x *= 0.66 + 0.72 * texture2D(tGo, vec2(b * 0.052 + uGoT * 0.001, 0.41)).b; // sợi mảnh trong lòng tia
          vec3 c = mix(uCool, uSun, S.y) * L * (0.06 + 0.94 * S.x * S.x) * (0.5 + 0.9 * g) + uAmb * A;
          c *= mix(1.0, uLs.w, body);
          for (int i = 0; i < ${MAX_GLOW}; i++) {
            if (uG[i].w <= 0.0) continue;
            vec3 e = uG[i].xyz - p0;
            float tc = dot(e, uF), h2 = max(dot(e, e) - tc * tc, 0.03), h = sqrt(h2), w = max(0.0, 1.0 - h2 / (uG[i].w * uG[i].w));
            c += uGc[i] * (atan((s1 - tc) / h) - atan((s0 - tc) / h)) / h * w * w;
          }
          gl_FragColor = vec4(c, min(d, 1.0));
        }`,
    });
    this.soft = new THREE.ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      uniforms: { t: { value: this.raw.texture }, uTx: { value: new THREE.Vector2() } },
      vertexShader: VERT,
      fragmentShader: /* glsl */ `uniform sampler2D t; uniform vec2 uTx; varying vec2 vUv;
        void main() {
          vec4 c = textureLod(t, vUv, 0.0); vec3 s = c.rgb; float n = 1.0;
          for (int i = 0; i < 9; i++) {
            if (i == 4) continue;
            vec4 q = textureLod(t, vUv + vec2(float(i - i / 3 * 3) - 1.0, float(i / 3) - 1.0) * uTx, 0.0);
            float w = 1.0 / (1.0 + abs(q.a - c.a) * 4000.0);
            s += q.rgb * w;
            n += w;
          }
          gl_FragColor = vec4(s / n, c.a);
        }`,
    });
    this.q = new FullScreenQuad(this.mat);
    this.sq = new FullScreenQuad(this.soft);
  }

  setSize(w: number, h: number): void {
    for (const r of [this.rt, this.raw]) r.setSize(Math.max(2, w), Math.max(2, h));
    (this.soft.uniforms.uTx!.value as THREE.Vector2).set(1 / this.rt.width, 1 / this.rt.height);
  }

  /** Đặt khung nhìn, nắng và màu cho khung này. sunOff: vị trí nắng so với tâm nhìn. */
  place(cam: THREE.OrthographicCamera, R: THREE.Vector3, U: THREE.Vector3, F: THREE.Vector3, sun: THREE.DirectionalLight, sunOff: THREE.Vector3, warm: THREE.Color, cool: THREE.Color, mist: THREE.Color, t: number): void {
    const u = this.mat.uniforms, L = this.look, w = cam.right - cam.left, h = cam.top - cam.bottom;
    (u.uO!.value as THREE.Vector3).copy(cam.position).addScaledVector(R, cam.left).addScaledVector(U, cam.bottom).addScaledVector(F, cam.near);
    (u.uX!.value as THREE.Vector3).copy(R).multiplyScalar(w);
    (u.uY!.value as THREE.Vector3).copy(U).multiplyScalar(h);
    (u.uF!.value as THREE.Vector3).copy(F);
    (u.uLay!.value as THREE.Vector4).set(L.top, 1 / L.fall, L.den * this.k, cam.far - cam.near);
    (u.uSM!.value as THREE.Matrix4).copy(sun.shadow.matrix);
    // hướng nắng đi; trục cắt ngang tia vuông góc với cả nắng lẫn đường nhìn
    const ld = this.v.copy(sunOff).normalize().negate();
    goboUniforms.uGoB.value.crossVectors(ld, F).normalize();
    goboUniforms.uGoT.value = u.uT!.value = t;
    const lx = ld.dot(R), ly = ld.dot(U), ll = Math.hypot(lx, ly) || 1;
    (u.uLs!.value as THREE.Vector4).set(lx / ll, ly / ll, w / h, L.body);
    goboUniforms.uGoP.value = L.phase;
    (u.uSun!.value as THREE.Color).copy(warm).multiplyScalar(sun.intensity * L.sun);
    (u.uCool!.value as THREE.Color).copy(cool).multiplyScalar(sun.intensity * L.sun * 0.8);
    (u.uAmb!.value as THREE.Color).copy(mist).multiplyScalar(L.amb);
    this.glows.sort((a, b) => b.k - a.k);
    for (let i = 0; i < MAX_GLOW; i++) {
      const G = this.glows[i], at = (u.uG!.value as THREE.Vector4[])[i]!;
      if (!G || G.k <= 0) at.w = 0;
      else {
        at.set(G.x, G.y, G.z, G.r);
        (u.uGc!.value as THREE.Color[])[i]!.copy(G.c).multiplyScalar(G.k * L.lamp * this.k);
      }
    }
    this.glows.length = 0;
  }

  render(r: THREE.WebGLRenderer, sun: THREE.DirectionalLight): void {
    this.mat.uniforms.tSh!.value = sun.shadow.map?.depthTexture ?? null;
    r.setRenderTarget(this.raw);
    this.q.render(r);
    r.setRenderTarget(this.rt);
    this.sq.render(r);
  }
}

/** Bụi bay lơ lửng quanh trạm nhà, chỉ loé lên khi trôi vào trong tia nắng. Một draw call. */
export class Motes {
  readonly mesh: THREE.Points;
  private readonly mat: THREE.ShaderMaterial;

  constructor(n = 240, box = new THREE.Vector3(46, 15, 34)) {
    const pos = new Float32Array(n * 3), inf = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) {
      pos.set([Math.random() * box.x, Math.random() * box.y, Math.random() * box.z], i * 3);
      inf.set([Math.random(), 0.6 + Math.random() * Math.random() * 1.9], i * 2);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setAttribute("aInf", new THREE.BufferAttribute(inf, 2));
    this.mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { ...goboUniforms, uAt: { value: new THREE.Vector3() }, uBox: { value: box }, uPx: { value: 1 }, uK: { value: 0 }, uC: { value: new THREE.Color() } },
      vertexShader: /* glsl */ `attribute vec2 aInf; uniform vec3 uAt, uBox; uniform float uPx, uK; varying float vA;
        ${GOBO}
        void main() {
          float t = uGoT, a = aInf.x * 6.2832;
          vec3 p = position + vec3(t * 0.22 + sin(t * 0.31 + a) * 0.6, sin(t * 0.23 + a * 3.0) * 0.5 - t * 0.05, cos(t * 0.27 + a * 2.0) * 0.6);
          p = uAt + (fract(p / uBox) - vec3(0.5, 0.0, 0.5)) * uBox;
          vec3 e = abs(p - uAt) / uBox * 2.0;
          vA = uK * smoothstep(0.35, 0.95, gobo(dot(p, uGoB)).x) * (0.35 + 0.65 * pow(0.5 + 0.5 * sin(t * (0.7 + aInf.x) + a * 5.0), 3.0)) * smoothstep(1.0, 0.8, e.x) * smoothstep(1.0, 0.8, e.z);
          gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
          gl_PointSize = vA > 0.01 ? (1.4 + aInf.y * 1.5) * uPx : 0.0;
        }`,
      fragmentShader: /* glsl */ `uniform vec3 uC; varying float vA;
        void main() { float r = length(gl_PointCoord * 2.0 - 1.0); gl_FragColor = vec4(uC * (exp(-r * r * 3.2) * smoothstep(1.0, 0.7, r) * vA), 1.0); }`,
    });
    this.mesh = new THREE.Points(g, this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 3;
    this.mesh.visible = false;
  }

  /** k: độ sáng (0 là ẩn); at: tâm vùng bụi, mặt đáy; px: điểm ảnh trên một điểm CSS. */
  update(k: number, at: THREE.Vector3, color: THREE.Color, px: number): void {
    const u = this.mat.uniforms;
    this.mesh.visible = k > 0.01;
    u.uK!.value = k;
    u.uPx!.value = px;
    (u.uAt!.value as THREE.Vector3).copy(at);
    (u.uC!.value as THREE.Color).copy(color);
  }
}
