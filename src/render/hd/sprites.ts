import * as THREE from "three";

// Một mẻ tấm sáng cho mọi hiệu ứng nét cao: lửa động cơ, đạn, tia lửa, khói, cầu lửa, chớp, vòng sóng, quầng phe, tia năng
// lượng, sét. Mỗi khung dựng lại danh sách rồi vẽ MỘT lượt; hình vẽ bằng công thức trong shader nên nét ở mọi cỡ.
// Pha kiểu "nhân sẵn alpha": alpha 0 là cộng sáng thuần, alpha > 0 là che nền (khói, viền tối của đạn địch).

export const S = {
  glow: 0, spark: 1, smoke: 2, plume: 3, bolt: 4, orb: 5, fire: 6, flash: 7, ring: 8, chain: 9, flame: 10, mortar: 11, shield: 12, halo: 13, beam: 14, arc: 15, disk: 16, streak: 17, cloud: 18,
} as const;

/** Hướng tấm: 0 quay về camera (ax = góc xoay), 1 dọc theo trục cho trước, 2 nằm trên mặt phẳng (ax = góc xoay). */
export type Mode = 0 | 1 | 2;

const STRIDE = 15;

export class SpriteBatch {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private readonly lists = [new Float32Array(0), new Float32Array(0), new Float32Array(0)];
  private readonly n = [0, 0, 0];
  private readonly buf: Float32Array;
  private readonly ib: THREE.InstancedInterleavedBuffer;
  private readonly c = new THREE.Color();
  t = 0;

  constructor(private readonly max: number, noise: THREE.Texture | null, camR: THREE.Vector3, camU: THREE.Vector3, camF: THREE.Vector3) {
    for (let i = 0; i < 3; i++) this.lists[i] = new Float32Array(max * STRIDE);
    this.buf = new Float32Array(max * STRIDE);
    this.ib = new THREE.InstancedInterleavedBuffer(this.buf, STRIDE, 1);
    this.ib.setUsage(THREE.DynamicDrawUsage);
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    g.setAttribute("iP", new THREE.InterleavedBufferAttribute(this.ib, 3, 0));
    g.setAttribute("iA", new THREE.InterleavedBufferAttribute(this.ib, 4, 3));
    g.setAttribute("iS", new THREE.InterleavedBufferAttribute(this.ib, 4, 7));
    g.setAttribute("iC", new THREE.InterleavedBufferAttribute(this.ib, 4, 11));
    g.instanceCount = 0;
    const m = new THREE.ShaderMaterial({
      uniforms: { uT: { value: 0 }, tN: { value: noise }, uR: { value: camR }, uU: { value: camU }, uF: { value: camF } },
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: /* glsl */ `
        attribute vec3 iP; attribute vec4 iA, iS, iC;
        uniform vec3 uR, uU, uF;
        varying vec2 vQ; varying vec3 vC; varying float vT, vAsp;
        flat varying float vK, vSeed;
        void main() {
          vQ = position.xy; vC = iC.rgb; vSeed = iC.a; vK = iS.z; vT = iS.w; vAsp = iS.y / max(iS.x, 1e-4);
          vec3 X, Y; float push = 1.4;
          if (iA.w < 0.5) { float c = cos(iA.x), s = sin(iA.x); X = uR * c + uU * s; Y = uU * c - uR * s; push += iA.y; }
          else if (iA.w < 1.5) { Y = normalize(iA.xyz); X = normalize(cross(Y, uF)); push = 0.55; }
          else { float c = cos(iA.x), s = sin(iA.x); X = vec3(c, 0.0, -s); Y = vec3(-s, 0.0, -c); push = 0.0; }
          vec3 wp = iP + X * vQ.x * iS.x + Y * vQ.y * iS.y;
          // camera trực giao: nhích về phía mắt không đổi chỗ trên màn hình, chỉ để khỏi bị thân tàu cắt ngang
          gl_Position = projectionMatrix * viewMatrix * vec4(wp - uF * push, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        precision highp float;
        uniform sampler2D tN; uniform float uT;
        varying vec2 vQ; varying vec3 vC; varying float vT, vAsp;
        flat varying float vK, vSeed;
        float h1(float x) { return fract(sin(x * 91.17) * 43758.5453); }
        vec3 hot(vec3 c, float k) { return mix(c, vec3(1.0), clamp(k, 0.0, 1.0)); }
        void main() {
          int k = int(vK + 0.5); vec2 q = vQ; float r = length(q), a = 0.0; vec3 c = vec3(0.0);
          if (k == 0) { float g = exp(-r * r * 4.2) * smoothstep(1.0, 0.6, r); c = vC * g; }
          else if (k == 1) { float g = exp(-r * r * 5.0) * smoothstep(1.0, 0.7, r); c = hot(vC, exp(-r * r * 22.0) * 0.8) * g * 2.6 * vT; }
          else if (k == 17) { // vệt lửa bay: đầu sáng, đuôi thon
            float v = clamp(q.y * 0.5 + 0.5, 0.0, 1.0), w = mix(0.25, 1.0, v), x = q.x / w;
            float g = exp(-x * x * 5.0) * pow(v, 1.8) * smoothstep(1.0, 0.86, v);
            c = hot(vC, g * v) * g * 3.4 * vT;
          }
          else if (k == 2) { // khói
            vec4 n = texture2D(tN, q * 0.11 + vec2(vSeed, vSeed * 1.7) + vec2(0.0, -uT * 0.012));
            float d = 1.0 - r + (n.r - 0.5) * 1.5;
            a = smoothstep(0.1, 0.85, d) * vT * 0.62;
            float lit = 0.55 + 0.6 * smoothstep(-0.7, 0.8, q.y - q.x * 0.7 + (n.g - 0.4));
            c = vC * lit * a;
          }
          else if (k == 3) { // lửa động cơ: y = -1 ở miệng phun; thân mềm thon dần, lõi trắng ngắn, nút sáng dọc luồng
            float v = clamp(q.y * 0.5 + 0.5, 0.0, 1.0), n = texture2D(tN, vec2(q.x * 0.05 + vSeed, v * 0.12 - uT * 0.9)).r;
            float w = mix(0.8, 0.3, pow(v, 0.7)), x = q.x / w;
            float body = exp(-x * x * 3.0) * pow(1.0 - v, 1.7) * smoothstep(0.0, 0.05, v) * smoothstep(1.0, 0.8, abs(q.x));
            float core = exp(-x * x * 13.0) * pow(max(0.0, 1.0 - v * 1.9), 1.3);
            float dia = 0.75 + 0.35 * sin(v * 30.0 - uT * 9.0) * exp(-v * 4.0);
            c = vC * body * (0.75 + 0.6 * n) * 2.3 * vT + hot(vC, 0.82) * core * dia * 4.0 * vT;
          }
          else if (k == 4) { // tia plasma phe ta: đầu ở y = +1
            float v = clamp(q.y * 0.5 + 0.5, 0.0, 1.0), w = mix(0.35, 1.0, smoothstep(0.0, 0.8, v)), x = q.x / w;
            float tail = smoothstep(0.0, 0.55, v) * smoothstep(1.0, 0.92, v);
            float g = exp(-x * x * 3.2) * tail, cr = exp(-x * x * 26.0) * smoothstep(0.25, 0.8, v) * smoothstep(0.985, 0.93, v);
            c = vC * g * 1.7 + hot(vC, 0.85) * cr * 6.0;
            a = g * 0.25;
          }
          else if (k == 5) { // đạn địch: lõi trắng, vỏ đỏ, viền tối để nổi trên mây sáng
            float ring = exp(-pow((r - 0.42) / 0.13, 2.0)), cr = exp(-r * r * 26.0);
            c = vC * (ring * 2.7 + exp(-r * r * 5.0) * 1.2) + vec3(1.0, 0.92, 0.9) * cr * 5.0;
            a = smoothstep(0.98, 0.5, r) * 0.72;
          }
          else if (k == 6) { // cầu lửa: nở nhanh, nguội dần thành khói
            float t = vT, R = 0.34 + 0.62 * (1.0 - pow(1.0 - t, 3.0));
            vec2 u = q / R; float rr = r / R;
            vec4 n = texture2D(tN, u * 0.13 + vSeed + vec2(0.0, -t * 0.05)), n2 = texture2D(tN, u * 0.31 - vSeed + n.rg * 0.09);
            float d = 1.05 - rr + (n.r - 0.5) * 1.5 + (n2.g - 0.42) * 0.75;
            float body = smoothstep(0.02, 0.4, d), heat = clamp(d * 1.25 - t * 2.1 + 0.95 + (n2.r - 0.5) * 0.9, 0.0, 2.0);
            vec3 f = vec3(2.9, 0.62, 0.1) * smoothstep(0.08, 0.7, heat) + vec3(3.4, 2.2, 0.7) * smoothstep(0.6, 1.25, heat) + vec3(3.0, 3.0, 3.2) * smoothstep(1.2, 1.9, heat);
            f = mix(f, f.brg * vec3(0.6, 1.1, 1.5), step(0.5, vC.b - vC.r)); // nổ plasma (màu xanh) thay lửa thường
            float dark = body * (1.0 - smoothstep(0.5, 1.0, t)) * smoothstep(0.0, 0.12, t);
            vec3 sm = vec3(0.055, 0.05, 0.075) * (0.7 + 1.1 * smoothstep(-0.5, 0.8, q.y - q.x));
            a = dark * 0.85;
            c = f * body * (1.0 - smoothstep(0.35, 0.8, t)) + sm * a;
          }
          else if (k == 7) { // chớp: lõi loá và tia toả
            float an = atan(q.y, q.x), ray = pow(0.5 + 0.5 * sin(an * 7.0 + vSeed * 40.0), 6.0) * 0.6 + pow(0.5 + 0.5 * sin(an * 11.0 - vSeed * 23.0), 9.0);
            float fade = pow(1.0 - vT, 2.0), g = exp(-r * r * 14.0) * 5.0 + exp(-r * 4.6) * (0.6 + ray * 1.6);
            c = hot(vC, exp(-r * 6.0)) * g * fade * smoothstep(1.0, 0.65, r) * 2.4;
          }
          else if (k == 8) { // vòng sóng: mép sáng mảnh, phía trong loang mờ
            float w = 0.035 + 0.05 * (1.0 - vT), e = r - 0.93;
            float ln = exp(-e * e / (w * w * 0.35)), in1 = smoothstep(0.35, 0.93, r) * step(r, 0.94) * 0.28;
            vec4 n = texture2D(tN, q * 0.2 + vSeed);
            c = vC * (ln * 2.0 + in1 * (0.4 + 1.2 * n.g)) * vT;
          }
          else if (k == 9) { // đạn xích: hai quả cầu nối bằng hồ quang
            float d1 = length(vec2(q.x, q.y - 0.62) * vec2(1.0, 1.0)), d2 = length(vec2(q.x, q.y + 0.62));
            float o = min(d1, d2), x = q.x + sin(q.y * 9.0 + uT * 60.0 + vSeed * 9.0) * 0.1 * (1.0 - q.y * q.y);
            float ln = exp(-x * x * 90.0) * step(abs(q.y), 0.62);
            c = vC * (exp(-o * o * 16.0) * 2.4 + ln * 1.6) + vec3(1.0) * (exp(-o * o * 80.0) * 4.0 + ln * 1.6);
            a = exp(-o * o * 9.0) * 0.4;
          }
          else if (k == 10) { // lửa phun
            vec4 n = texture2D(tN, q * 0.16 + vSeed + vec2(0.0, uT * 0.5));
            float d = 1.0 - r + (n.r - 0.5) * 1.3;
            float b = smoothstep(0.1, 0.7, d);
            c = vC * b * 2.0 + hot(vC, 0.75) * smoothstep(0.55, 1.1, d) * 3.0;
          }
          else if (k == 11) { // đạn cối: quả cầu nặng có vành xoay
            float an = atan(q.y, q.x), ring = exp(-pow((r - 0.66) / 0.07, 2.0)) * (0.5 + 0.5 * sin(an * 3.0 + uT * 14.0));
            c = vC * (exp(-r * r * 7.0) * 2.4 + ring * 2.0) + vec3(1.0) * exp(-r * r * 30.0) * 4.5;
            a = smoothstep(0.8, 0.3, r) * 0.6;
          }
          else if (k == 12) { // khiên trúng đạn: mảng lưới lục giác trên vòm
            if (r > 1.0) discard;
            float z = sqrt(1.0 - r * r);
            vec2 u = q * (1.0 + 0.35 * (1.0 - z)) * 5.5;
            vec2 s = vec2(1.0, 1.7320508), ga = mod(u, s) - s * 0.5, gb = mod(u - s * 0.5, s) - s * 0.5, g = dot(ga, ga) < dot(gb, gb) ? ga : gb;
            vec2 ag = abs(g); float hx = 0.5 - max(ag.x, dot(ag, s * 0.5));
            float ln = smoothstep(0.09, 0.0, hx), fr = pow(1.0 - z, 1.6);
            float sweep = exp(-pow((r - vT * 1.25) / 0.28, 2.0));
            c = vC * (fr * 1.3 + ln * (0.16 + 1.3 * sweep) + 0.02) * (1.0 - vT) * (1.0 - vT) * 1.15;
          }
          else if (k == 13) { // quầng phe dưới tàu: loang mềm và một vòng mảnh
            float g = exp(-r * r * 3.4) * 0.5, ln = exp(-pow((r - 0.8) / 0.022, 2.0)) * 0.7, an = atan(q.y, q.x);
            ln *= 0.35 + 0.65 * smoothstep(0.1, 0.4, abs(fract(an / 6.2832 * 3.0 + uT * 0.05) - 0.5));
            c = vC * (g + ln) * vT * smoothstep(1.0, 0.86, r);
          }
          else if (k == 14) { // tia năng lượng: y dọc theo tia
            float v = clamp(q.y * 0.5 + 0.5, 0.0, 1.0), L = v * vAsp;
            float n = texture2D(tN, vec2(q.x * 0.1 + vSeed, L * 0.045 - uT * 1.9)).r, n2 = texture2D(tN, vec2(L * 0.09 - uT * 2.7, q.x * 0.06 + 0.4)).g;
            float x = q.x + (n - 0.5) * 0.42, e = smoothstep(0.0, 0.012, v) * smoothstep(1.0, 0.93, v);
            c = (vC * (exp(-x * x * 5.0) * (0.7 + 1.5 * n2) * 1.5) + hot(vC, 0.9) * exp(-q.x * q.x * 42.0) * 6.0) * e * vT;
          }
          else if (k == 15) { // sét: đoạn thẳng rực
            float g = exp(-q.x * q.x * 60.0) * 6.0, h = exp(-q.x * q.x * 5.0) * 0.8;
            c = (hot(vC, 0.85) * g + vC * h) * smoothstep(1.0, 0.9, abs(q.y)) * vT;
          }
          else if (k == 16) { // đĩa bồi tụ hố đen (nằm nghiêng)
            float an = atan(q.y, q.x), sw = texture2D(tN, vec2(an / 6.2832 * 2.0 + uT * 0.12 + r * 0.7, r * 0.5 + vSeed)).r, sw2 = texture2D(tN, vec2(an / 6.2832 * 3.0 + uT * 0.21, r * 1.1)).g;
            float d = smoothstep(0.3, 0.42, r) * smoothstep(1.0, 0.5, r);
            c = mix(vec3(1.0, 0.85, 0.7), vC, smoothstep(0.34, 0.62, r)) * d * (0.35 + 1.7 * sw * sw2 * 2.0) * 2.4 * vT;
            c *= 1.0 + 0.7 * sin(an + 0.6);
            a = d * 0.4 * vT;
          }
          else if (k == 18) { // đám mây rực loang trên mặt phẳng
            vec4 n = texture2D(tN, q * 0.16 + vSeed + uT * vec2(0.004, -0.003)), n2 = texture2D(tN, q * 0.4 - vSeed + n.rg * 0.12 - uT * 0.006);
            float d = 1.0 - r + (n.r - 0.5) * 1.1;
            float b = smoothstep(0.02, 0.75, d) * smoothstep(1.0, 0.8, r);
            c = vC * b * (0.22 + 1.5 * n2.g * n2.g * 1.6) * vT;
            a = b * 0.18 * vT;
          }
          if (dot(c, vec3(1.0)) + a < 0.003) discard;
          gl_FragColor = vec4(c, a);
        }`,
    });
    this.mesh = new THREE.Mesh(g, m);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 6;
  }

  /** Đầu khung: xoá danh sách. */
  begin(t: number): void {
    this.t = t;
    this.n.fill(0);
  }

  /** layer: 0 sát mặt phẳng, 1 khói (che nền), 2 sáng. */
  add(layer: 0 | 1 | 2, kind: number, x: number, y: number, z: number, w: number, l: number, color: number, gain = 1, t = 1, seed = 0, mode: Mode = 0, ax = 0, ay = 0, az = 0): void {
    const n = this.n[layer]!;
    if (n >= this.max) return;
    this.c.setHex(color);
    const L = this.lists[layer]!, o = n * STRIDE;
    L[o] = x;
    L[o + 1] = y;
    L[o + 2] = z;
    L[o + 3] = ax;
    L[o + 4] = ay;
    L[o + 5] = az;
    L[o + 6] = mode;
    L[o + 7] = w;
    L[o + 8] = l;
    L[o + 9] = kind;
    L[o + 10] = t;
    L[o + 11] = this.c.r * gain;
    L[o + 12] = this.c.g * gain;
    L[o + 13] = this.c.b * gain;
    L[o + 14] = seed;
    this.n[layer] = n + 1;
  }

  /** Cuối khung: gộp ba danh sách theo thứ tự lớp. */
  flush(): void {
    let k = 0;
    for (let i = 0; i < 3; i++) {
      const c = Math.min(this.n[i]!, this.max - k);
      this.buf.set(this.lists[i]!.subarray(0, c * STRIDE), k * STRIDE);
      k += c;
    }
    this.ib.clearUpdateRanges();
    if (k) this.ib.addUpdateRange(0, k * STRIDE);
    this.ib.needsUpdate = true;
    this.mesh.geometry.instanceCount = k;
    this.mesh.visible = k > 0;
    this.mesh.material.uniforms.uT!.value = this.t % 600;
  }
}

/** Dải sáng kéo dài sau động cơ: mỗi miệng phun giữ một vệt vị trí, dựng thành dải luôn quay về camera. Một lượt vẽ. */
export class Ribbons {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly trails = new Map<string, { p: Float32Array; n: number; acc: number; seen: number; w: number; c: THREE.Color }>();
  private frame = 0;
  private readonly pos: Float32Array;
  private readonly inf: Float32Array;
  private readonly col: Float32Array;

  constructor(private readonly camF: THREE.Vector3, private readonly max = 72, private readonly N = 26, private readonly step = 0.045) {
    const V = max * N * 2;
    this.pos = new Float32Array(V * 3);
    this.inf = new Float32Array(V * 2);
    this.col = new Float32Array(V * 3);
    const idx: number[] = [];
    for (let t = 0; t < max; t++)
      for (let i = 0; i < N - 1; i++) {
        const a = (t * N + i) * 2;
        idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
    const g = new THREE.BufferGeometry();
    for (const [k, a, n] of [["position", this.pos, 3], ["aI", this.inf, 2], ["aC", this.col, 3]] as const) g.setAttribute(k, new THREE.BufferAttribute(a, n).setUsage(THREE.DynamicDrawUsage));
    g.setIndex(idx);
    this.mesh = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
        vertexShader: "attribute vec2 aI; attribute vec3 aC; varying vec2 vI; varying vec3 vC; void main() { vI = aI; vC = aC; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }",
        fragmentShader: /* glsl */ `varying vec2 vI; varying vec3 vC;
          void main() { float x = vI.x, k = vI.y; float g = exp(-x * x * 3.0) * k * k; gl_FragColor = vec4(vC * g * 1.15 + mix(vC, vec3(1.0), 0.6) * exp(-x * x * 22.0) * k * k * k * 1.1, 0.0); }`,
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 5;
  }

  begin(): void {
    this.frame++;
  }

  /** Vị trí miệng phun khung này; w: bề rộng dải; k: độ đậm theo ga (0..1). */
  push(key: string, x: number, y: number, z: number, w: number, color: number, dt: number): void {
    let T = this.trails.get(key);
    if (!T) {
      if (this.trails.size >= this.max) return;
      this.trails.set(key, (T = { p: new Float32Array(this.N * 3), n: 0, acc: 0, seen: 0, w, c: new THREE.Color() }));
    }
    T.seen = this.frame;
    T.w = w;
    T.c.setHex(color);
    const P = T.p;
    // nhảy xa (hồi sinh, dịch chuyển): cắt dải
    if (T.n && Math.hypot(P[0]! - x, P[2]! - z) > 3) T.n = 0;
    T.acc += dt;
    if (!T.n || T.acc >= this.step) {
      T.acc = 0;
      P.copyWithin(3, 0, (this.N - 1) * 3);
      T.n = Math.min(this.N, T.n + 1);
      if (T.n === 1) P.set([x, y, z], 3);
    }
    P.set([x, y, z], 0);
  }

  flush(dt: number): void {
    let t = 0;
    const F = this.camF;
    for (const [key, T] of this.trails) {
      if (T.seen !== this.frame) {
        // tàu đã nổ hoặc ẩn: dải ngắn dần rồi biến mất
        T.acc += dt;
        if (T.acc >= this.step) {
          T.acc = 0;
          T.n--;
        }
        if (T.n < 2) {
          this.trails.delete(key);
          continue;
        }
      }
      if (T.n < 2) continue;
      const P = T.p, base = t * this.N * 2;
      for (let i = 0; i < this.N; i++) {
        const j = Math.min(i, T.n - 1), a = Math.max(0, j - 1), b = Math.min(T.n - 1, j + 1);
        const dx = P[a * 3]! - P[b * 3]!, dy = P[a * 3 + 1]! - P[b * 3 + 1]!, dz = P[a * 3 + 2]! - P[b * 3 + 2]!;
        let sx = dy * F.z - dz * F.y, sy = dz * F.x - dx * F.z, sz = dx * F.y - dy * F.x;
        const l = Math.hypot(sx, sy, sz) || 1, k = i < T.n ? 1 - i / (T.n - 1) : 0, w = (T.w * (0.55 + 0.45 * k)) / l;
        sx *= w;
        sy *= w;
        sz *= w;
        for (const s of [-1, 1]) {
          const v = base + i * 2 + (s > 0 ? 1 : 0);
          this.pos[v * 3] = P[j * 3]! + sx * s - F.x * 0.4;
          this.pos[v * 3 + 1] = P[j * 3 + 1]! + sy * s - F.y * 0.4;
          this.pos[v * 3 + 2] = P[j * 3 + 2]! + sz * s - F.z * 0.4;
          this.inf[v * 2] = s;
          this.inf[v * 2 + 1] = k;
          this.col[v * 3] = T.c.r;
          this.col[v * 3 + 1] = T.c.g;
          this.col[v * 3 + 2] = T.c.b;
        }
      }
      if (++t >= this.max) break;
    }
    const g = this.mesh.geometry;
    g.setDrawRange(0, t * (this.N - 1) * 6);
    for (const k of ["position", "aI", "aC"]) (g.attributes[k] as THREE.BufferAttribute).needsUpdate = true;
    this.mesh.visible = t > 0;
  }

  clear(): void {
    this.trails.clear();
  }
}
