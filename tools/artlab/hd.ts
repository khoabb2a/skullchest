import * as THREE from "three";
import { FullScreenQuad } from "three/addons/postprocessing/Pass.js";
import { SKINS } from "../../src/data/meta";
import { AOBaker, setBaker } from "../../src/render/hd/ao";
import { makeEnv } from "../../src/render/hd/env";
import { hdUniforms } from "../../src/render/hd/lit";
import { ACES } from "../../src/render/hd/pipe";
import { bakeSurfaces } from "../../src/render/hd/surface";
import { HD_TONES } from "../../src/render/hd/tones";
import { Builder } from "../../src/render/builder";
import { chestHd } from "../../src/render/hd/decor";
import { makeKrakenHead, makeTentacle } from "../../src/render/monsters";
import * as K from "./models";

// Ảnh nét cao cho giao diện (phi thuyền, trang bị, boss, phó bản, rương): chụp bằng đúng mô hình và vật liệu của chế độ nét cao, nền trong suốt.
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
hdUniforms.uEmitK.value = 1.9; // ảnh không có quầng sáng toả nên hạ phần tự phát sáng cho khỏi cháy trắng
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

interface Cam {
  /** Bề ngang nhìn thấy (đơn vị thế giới), độ cao tâm nhìn, góc cúi (độ). */
  width: number;
  y: number;
  pitch: number;
}

/** Chụp một vật ra canvas nền trong suốt cỡ pw × ph. */
function snap(o: THREE.Object3D, C: Cam, pw: number, ph: number, flip = false): HTMLCanvasElement {
  scene.add(o);
  const w = C.width, h = (w * ph) / pw, cam = new THREE.OrthographicCamera(-w / 2, w / 2, h / 2, -h / 2, 1, 120), p = (C.pitch * Math.PI) / 180;
  cam.position.set(0, C.y + Math.sin(p) * 40, Math.cos(p) * 40);
  cam.lookAt(0, C.y, 0);
  Object.assign(sun.shadow.camera, { left: -w * 0.75, right: w * 0.75, top: w * 0.75, bottom: -w * 0.75 });
  sun.shadow.camera.updateProjectionMatrix();
  sun.target.position.set(0, C.y, 0);
  sun.target.updateMatrixWorld();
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
  scene.remove(o);
  rt.dispose();
  out.dispose();
  const cv = document.createElement("canvas");
  cv.width = pw;
  cv.height = ph;
  const ctx = cv.getContext("2d")!, im = ctx.createImageData(pw, ph);
  for (let y = 0; y < ph; y++)
    for (let x = 0; x < pw; x++) {
      const s = ((ph - 1 - y) * pw + (flip ? pw - 1 - x : x)) * 4, d = (y * pw + x) * 4;
      for (let c = 0; c < 4; c++) im.data[d + c] = buf[s + c]!;
    }
  ctx.putImageData(im, 0, 0);
  return cv;
}

/** Cắt sát phần có hình. */
function trim(cv: HTMLCanvasElement): HTMLCanvasElement {
  const { width: w, height: h } = cv, D = cv.getContext("2d")!.getImageData(0, 0, w, h).data;
  let x0 = w, y0 = h, x1 = 0, y1 = 0;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++)
      if (D[(y * w + x) * 4 + 3]! > 6) {
        x0 = Math.min(x0, x);
        y0 = Math.min(y0, y);
        x1 = Math.max(x1, x);
        y1 = Math.max(y1, y);
      }
  const o = document.createElement("canvas");
  o.width = Math.max(1, x1 - x0 + 1);
  o.height = Math.max(1, y1 - y0 + 1);
  o.getContext("2d")!.drawImage(cv, -x0, -y0);
  return o;
}

/** Tàu người chơi, k lần khung gốc. */
function ship(id: string, tier: number, skin: string, branch: string, k: number): HTMLCanvasElement {
  const C = SHOT[id]!, w = C.width * (branch ? (id === "frigate" && branch === "b" ? 1.2 : 1.1) : 1), g = K.playerShip(id, tier, skin, undefined, branch);
  g.rotation.y = C.yaw;
  return snap(g, { width: (w * W) / 176, y: C.y, pitch: 33 }, Math.round(W * k), Math.round(H * k), C.flip);
}

const LISTED: Record<string, (k: number) => HTMLCanvasElement> = {};
// trang bị: cùng góc chụp với scenes.ts
for (const [name, f] of Object.entries(K.GEAR))
  LISTED[name] = () => {
    const b = new Builder();
    f(b);
    const m = K.mesh(b), front = name.startsWith("g-cannon") || name === "g-bow-ram";
    m.rotation.y = front ? 0.85 : name.startsWith("g-sail") || name.startsWith("g-hull") ? -0.42 : 0.3;
    return trim(snap(m, { width: 3.9, y: front ? 0.75 : 1.35, pitch: front ? 26 : 16 }, 256, 256));
  };
const big = (name: string, make: () => THREE.Object3D, yaw: number, C: Partial<Cam> & { width: number }, w = 480, h = 330): void => {
  LISTED[name] = () => {
    const o = make();
    o.rotation.y = yaw;
    return trim(snap(o, { y: 0.4, pitch: 34, ...C }, w, h));
  };
};
big("boss-mothership", () => K.foeShip("mothership"), 1.05, { width: 9.4 });
big("boss-ghost_ship", () => K.foeShip("ghost_ship"), -1.0, { width: 8.2, y: 1.0 });
big("boss-storm_fort", () => K.foeShip("storm_fort"), 0.5, { width: 12.6, y: 0.5 });
big("boss-navy_admiral", () => K.foeShip("navy_admiral"), 1.05, { width: 6.6 });
big("boss-storm_twins", () => K.twinsGroup(), 0.55, { width: 9.4, y: 0.5 });
big("boss-storm_king", () => K.foeShip("storm_king"), -0.8, { width: 8.8, y: 0.7 });
big("boss-kraken", () => K.krakenGroup(makeKrakenHead(), [makeTentacle(1), makeTentacle(2), makeTentacle(3), makeTentacle(4)]), 0.25, { width: 14.5, y: 1.6 });
big("t-convoy", () => K.foeShip("gold_convoy"), -0.98, { width: 9.8, y: 0.3 });
big("t-tower", () => K.abyssTower(), 0.35, { width: 9.6, y: 6.2, pitch: 14 }, 330, 540);
big("b-forge", () => K.forgeB(), 0, { width: 7.4, y: 1.6, pitch: 38 }, 400, 400);
// rương ba bậc (gỗ, thép, vàng) và rương bị nguyền
for (const [i, n] of ["wood", "iron", "gold", "cursed"].entries())
  LISTED[`i-chest-${n}`] = () => {
    const b = new Builder();
    chestHd(b, i);
    const m = K.mesh(b);
    m.rotation.y = 0.5;
    return trim(snap(m, { width: 1.06, y: 0.24, pitch: 30 }, 256, 220));
  };

const LIST: [name: string, id: string, tier: number, skin: string, branch: string][] = [];
for (const id of Object.keys(SHOT)) {
  for (let t = 1; t <= 4; t++) LIST.push([`ship-${id}-${t}`, id, t, "base", ""]);
  for (const sk of SKINS) if (sk.id !== "base") LIST.push([`ship-${id}-${sk.id}`, id, 4, sk.id, ""]);
  for (const br of ["a", "b"]) for (const sk of SKINS) LIST.push([`ship-${id}${br.toUpperCase()}-${sk.id}`, id, 5, sk.id, br]);
}
// dải tàu bay cho bản đồ: 16 hướng, hướng 0 quay về người xem (như fly-* bản pixel, ui/maps.ts FLY)
const FLYERS: [string, () => THREE.Object3D, number, number][] = [
  ["sloop", () => K.playerShip("sloop", 2), 4.8, 0.25], ["brig", () => K.playerShip("brig", 2), 5.2, 0.25], ["frigate", () => K.playerShip("frigate", 2), 5.8, 0.25], ["junk", () => K.playerShip("junk", 2), 5.8, 0.8],
  ["merchant", () => K.foeShip("merchant"), 6.6, 0.4], ["patrol", () => K.foeShip("navy_patrol"), 6.2, 0.25],
];
for (const [id, make, width, y] of FLYERS)
  LISTED[`fly-${id}`] = () => {
    const N = 128, cv = document.createElement("canvas"), o = make();
    cv.width = N * 16;
    cv.height = N;
    for (let k = 0; k < 16; k++) {
      o.rotation.y = (k / 16) * K.TAU;
      cv.getContext("2d")!.drawImage(snap(o, { width, y, pitch: 40 }, N, N), k * N, 0);
    }
    return cv;
  };
for (const [name, id, tier, skin, branch] of LIST) LISTED[name] = (k) => ship(id, tier, skin, branch, k);
Object.assign(window, { __hd: { list: Object.keys(LISTED), shoot: (name: string, k: number) => LISTED[name]!(k).toDataURL("image/png") } });
