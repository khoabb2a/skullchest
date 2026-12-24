import * as THREE from "three";
import type { Tone } from "./tones";

// Ánh sáng môi trường: một bầu trời tinh vân vẽ bằng code (dưới sáng vì có biển tinh vân, phía bắc có dải mây rực để mặt
// trên của tàu bắt sáng khi nhìn chéo), lọc sẵn thành bản phản chiếu theo độ nhám.

let mat: THREE.ShaderMaterial | null = null, pm: THREE.PMREMGenerator | null = null;
/** Vật liệu vẽ bầu trời, giữ lại dùng cho mọi vùng (view.ts gửi dịch sớm cùng loạt vân bề mặt). */
export function envMat(): THREE.ShaderMaterial {
  const c = (): THREE.IUniform => ({ value: new THREE.Color() });
  return (mat ??= new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: { cUp: c(), cA: c(), cB: c(), cH: c(), cS: c(), uSun: { value: new THREE.Vector3() } },
    vertexShader: "varying vec3 vD; void main() { vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: /* glsl */ `
      uniform vec3 cUp, cA, cB, cH, cS, uSun; varying vec3 vD;
      float h(vec3 p) { p = fract(p * vec3(0.1031, 0.103, 0.0973)); p += dot(p, p.yzx + 33.33); return fract((p.x + p.y) * p.z); }
      float vn(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(mix(h(i), h(i + vec3(1,0,0)), f.x), mix(h(i + vec3(0,1,0)), h(i + vec3(1,1,0)), f.x), f.y), mix(mix(h(i + vec3(0,0,1)), h(i + vec3(1,0,1)), f.x), mix(h(i + vec3(0,1,1)), h(i + vec3(1,1,1)), f.x), f.y), f.z); }
      void main() {
        vec3 d = normalize(vD);
        float n = vn(d * 2.3 + 4.0) * 0.6 + vn(d * 5.1) * 0.4;
        vec3 c = mix(cUp * 0.6, cUp * 1.45, smoothstep(-0.2, 0.9, d.y));
        c = mix(c, mix(cA, cB, smoothstep(-0.5, 0.6, d.x + (n - 0.5))) * 1.5, smoothstep(0.3, -0.5, d.y) * 0.9);
        // dải mây sáng phía bắc (trên màn hình), cao 20–60 độ: phản chiếu lên mặt trên của tàu
        float band = smoothstep(0.15, 0.95, -d.z) * smoothstep(0.1, 0.45, d.y) * (1.0 - smoothstep(0.75, 0.98, d.y));
        c += mix(cH, vec3(1.0), 0.35) * band * (0.5 + 1.9 * smoothstep(0.42, 0.72, n));
        float k = max(0.0, dot(d, uSun));
        c += cS * (pow(k, 220.0) * 26.0 + pow(k, 12.0) * 0.7);
        gl_FragColor = vec4(c, 1.0);
      }`,
  }));
}

export function makeEnv(r: THREE.WebGLRenderer, T: Tone, sun: THREE.Vector3): THREE.Texture {
  const s = new THREE.Scene(), m = envMat(), u = m.uniforms;
  for (const [k, v] of [["cUp", T.sky], ["cA", T.a], ["cB", T.b], ["cH", T.hot], ["cS", T.sun]] as const) (u[k]!.value as THREE.Color).setHex(v);
  (u.uSun!.value as THREE.Vector3).copy(sun).normalize();
  const ball = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16).deleteAttribute("normal"), m);
  s.add(ball);
  pm ??= new THREE.PMREMGenerator(r);
  const rt = pm.fromScene(s, 0, 0.1, 50);
  ball.geometry.dispose();
  return rt.texture;
}
