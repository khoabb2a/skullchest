import * as THREE from "three";
import { FullScreenQuad } from "three/addons/postprocessing/Pass.js";
import { SKINS } from "../../src/data/meta";
import { AOBaker, setBaker } from "../../src/render/hd/ao";
import { makeEnv } from "../../src/render/hd/env";
import { hdUniforms } from "../../src/render/hd/lit";
import { ACES } from "../../src/render/hd/pipe";
import { bakeSurfaces } from "../../src/render/hd/surface";
import { HD_TONES } from "../../src/render/hd/tones";
import * as K from "./models";

// Ảnh phi thuyền nét cao cho giao diện: chụp bằng đúng mô hình và vật liệu của chế độ nét cao, nền trong suốt.
// Khung chụp trùng với bản pixel (scenes.ts, 176×116), chừa thêm lề PAD mỗi bên cho cánh dài khỏi bị cắt, nên miệng động cơ ở
// shipAnchors.ts dùng lại được: chỉ cộng lề rồi nhân tỉ lệ (ui/shipArt.ts).
// Mở qua tools/art3d-hd.mjs (phải có ?gfx=hd trên địa chỉ để mô hình dựng theo chế độ nét cao).

const PAD: [number, number] = [22, 14], W = 176 + PAD[0] * 2, H = 116 + PAD[1] * 2;
const SHOT: Record<string, { width: number; y: number; yaw: number; flip?: boolean }> = {
  sloop: { width: 4.7, y: 0.25, yaw: 1.02 },
  brig: { width: 5.2, y: 0.25, yaw: 1.02 },
  frigate: { width: 5.7, y: 0.25, yaw: 1.05 },
  junk: { width: 5.4, y: 0.95, yaw: -0.98, flip: true },
};

const r = new THREE.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true, alpha: true });
r.shadowMap.enabled = true;
r.shadowMap.type = THREE.PCFShadowMap;
const S = bakeSurfaces(r);
hdUniforms.uSA.value = S.a;
hdUniforms.uSN.value = S.n;
hdUniforms.uMistK.value = 0;
setBaker(new AOBaker(r));
const T = HD_TONES[0]!, SUN = new THREE.Vector3(-14, 30, 16);
hdUniforms.uRim.value.setHex(T.rim);
const scene = new THREE.Scene();
scene.environment = makeEnv(r, T, SUN);
scene.environmentIntensity = 1.25;
const sun = new THREE.DirectionalLight(0xfff4e2, 3.6);
sun.position.copy(SUN);
sun.castShadow = true;
sun.shadow.mapSize.setScalar(2048);
Object.assign(sun.shadow.camera, { left: -5, right: 5, top: 5, bottom: -5, near: 1, far: 80 });
sun.shadow.bias = -0.0006;
sun.shadow.normalBias = 0.02;
sun.shadow.radius = 3;
const back = new THREE.DirectionalLight(0x7ab8ff, 1.6);
back.position.set(10, 8, -20);
scene.add(sun, back, new THREE.HemisphereLight(0xcfe2ff, 0x2a2f60, 0.7));

const tone = new THREE.ShaderMaterial({
  uniforms: { t: { value: null } },
  vertexShader: "varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }",
  fragmentShader: `uniform sampler2D t; varying vec2 vUv; ${ACES}
    void main() {
      vec4 q = texture2D(t, vUv);
      vec3 c = aces(q.rgb / max(q.a, 1e-3) * 1.05);
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
      c = max(vec3(0.0), mix(vec3(l), c, 1.16));
      c = mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
      gl_FragColor = vec4(c, clamp(q.a, 0.0, 1.0));
    }`,
  depthTest: false, depthWrite: false,
});
const quad = new FullScreenQuad(tone);

/** Chụp một tàu ở cỡ k lần khung gốc; trả về PNG (data URL). */
function shoot(id: string, tier: number, skin: string, branch: string, k: number): string {
  const C = { ...SHOT[id]! };
  if (branch) C.width *= id === "frigate" && branch === "b" ? 1.2 : 1.1;
  const g = K.playerShip(id, tier, skin, undefined, branch);
  g.rotation.y = C.yaw;
  scene.add(g);
  const w = (C.width * W) / 176, h = (w * H) / W, cam = new THREE.OrthographicCamera(-w / 2, w / 2, h / 2, -h / 2, 1, 80), p = (33 * Math.PI) / 180;
  cam.position.set(0, C.y + Math.sin(p) * 30, Math.cos(p) * 30);
  cam.lookAt(0, C.y, 0);
  const pw = Math.round(W * k), ph = Math.round(H * k);
  const rt = new THREE.WebGLRenderTarget(pw, ph, { samples: 8, type: THREE.HalfFloatType }), out = new THREE.WebGLRenderTarget(pw, ph, { depthBuffer: false });
  r.setClearColor(0, 0);
  r.setRenderTarget(rt);
  r.clear();
  r.render(scene, cam);
  tone.uniforms.t!.value = rt.texture;
  r.setRenderTarget(out);
  r.clear();
  quad.render(r);
  const buf = new Uint8Array(pw * ph * 4);
  r.readRenderTargetPixels(out, 0, 0, pw, ph, buf);
  r.setRenderTarget(null);
  scene.remove(g);
  rt.dispose();
  out.dispose();
  const cv = document.createElement("canvas");
  cv.width = pw;
  cv.height = ph;
  const ctx = cv.getContext("2d")!, im = ctx.createImageData(pw, ph);
  for (let y = 0; y < ph; y++)
    for (let x = 0; x < pw; x++) {
      const s = ((ph - 1 - y) * pw + (C.flip ? pw - 1 - x : x)) * 4, d = (y * pw + x) * 4;
      for (let c = 0; c < 4; c++) im.data[d + c] = buf[s + c]!;
    }
  ctx.putImageData(im, 0, 0);
  return cv.toDataURL("image/png");
}

const LIST: [name: string, id: string, tier: number, skin: string, branch: string][] = [];
for (const id of Object.keys(SHOT)) {
  for (let t = 1; t <= 4; t++) LIST.push([`ship-${id}-${t}`, id, t, "base", ""]);
  for (const sk of SKINS) if (sk.id !== "base") LIST.push([`ship-${id}-${sk.id}`, id, 4, sk.id, ""]);
  for (const br of ["a", "b"]) for (const sk of SKINS) LIST.push([`ship-${id}${br.toUpperCase()}-${sk.id}`, id, 5, sk.id, br]);
}
Object.assign(window, { __hd: { list: LIST.map((l) => l[0]), shoot: (name: string, k: number) => { const L = LIST.find((l) => l[0] === name)!; return shoot(L[1], L[2], L[3], L[4], k); } } });
