import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { fwdX, fwdZ, rightX, rightZ } from "../core/math";
import type { GameState, Ship } from "../core/state";
import { BALANCE } from "../data/balance";
import { SHIPS } from "../data/ships";
import { KING } from "../data/foes";
import { WEAPONS } from "../data/weapons";
import type { LootKind } from "../data/types";
import { Builder } from "./builder";
import { FxLayer } from "./fxlayer";
import { makeIsland, type HomeLevels, type IslandModel } from "./islands";
import { Birds } from "./life";
import { ghostMaterial, holoMaterial, flashMaterial, glowUniforms, litMaterial } from "./materials";
import { Sparks } from "./sparks";
import { makeKrakenHead, makeTentacle, makeTower, makeTreasureMark, makeWhale, mineGeometry, raftGeometry, projectileGeometry } from "./monsters";
import { PAL } from "./palette";
import { PixelRenderer } from "./pixel";
import { engineColor, engineMounts, fighterGeometry, hullLength, makeLoot, makeShip, makeStack, playerFlame, type ShipModel } from "./ships";
import { TurretLayer } from "./turrets";
import { UltFx } from "./ultfx";
import { FoeFx } from "./foefx";
import { StormFx } from "./stormfx";
import { HazardFx } from "./hazardfx";
import { StormRing } from "./stormring";
import { ArcLayer, GuideLayer, TeleLayer, type ArcDef } from "./flatlayers";
import { arenaCrew } from "../data/trials";
import type { UltId } from "../data/ultimates";
import { Wake } from "./wake";
import { makeWater, SPACE_TONES, type WaterMesh } from "./water";
import { HD } from "./gfx";
import { AOBaker, setBaker } from "./hd/ao";
import { envMat, makeEnv } from "./hd/env";
import { makeHomeBase, type BaseModel } from "./hd/homebase";
import { goboUniforms, Motes, type HazeLook } from "./hd/haze";
import { hdUniforms } from "./hd/lit";
import { HdFx } from "./hd/fx";
import { HDRenderer } from "./hd/pipe";
import { S as SPR } from "./hd/sprites";
import { cloudMats, makeSpace, type Space } from "./hd/space";
import { bakeSurfaces } from "./hd/surface";
import { HD_TONES, type Tone } from "./hd/tones";

// Phần vẽ chỉ đọc trạng thái lõi, không quyết định luật chơi.

/** Chiều rộng tối thiểu nhìn thấy (đơn vị thế giới). */
const VIEW_W = 23;
const MIN_W = 17;
/** Camera nhìn từ phía nam, cúi ~40° (hạ từ 56° để thấy thân phi thuyền). */
const CAM_OFF = new THREE.Vector3(0, 46, 55);
/** Số dòng pixel cảnh mong muốn (cỡ pixel luôn là số nguyên nên thực tế dao động quanh số này). */
const LINES = 300;
/** Độ cao lơ lửng của phi thuyền so với mặt phẳng nền. */
const HOVER = 0.5;
const NEAR = 20;
const FAR = 160;
/** Sương có khối: trạm nhà nằm cao trên mây nên lớp sương dày và cao; trong trận sương thấp, mỏng để tàu và đạn luôn rõ. */
const HZ = { warm: new THREE.Color(), cool: new THREE.Color(), mist: new THREE.Color(), dust: new THREE.Color() };
const HAZE_BASE: HazeLook = { top: 17, fall: 9, den: 0.034, sun: 0.4, amb: 0.14, lamp: 0.8, body: 0.3, phase: 0 };
const HAZE_SEA: HazeLook = { top: 10, fall: 4.5, den: 0.034, sun: 0.32, amb: 0.12, lamp: 1, body: 0.25, phase: 0 };
/** Nét cao: nắng chếch từ góc trên trái màn hình, để mặt trên bắt sáng và bóng đổ về phía người chơi. */
const SUN_OFF = HD ? new THREE.Vector3(-27, 28, 3) : new THREE.Vector3(-16, 30, 14);

export interface Snapshot {
  x: number;
  z: number;
  a: number;
}

interface ShipView {
  model: ShipModel;
  cargoKey: string;
  stack: THREE.Mesh | null;
  wakeAcc: number;
  phase: number;
  len: number;
  /** Miệng phun động cơ (toạ độ cục bộ) và màu lửa theo phe. */
  engines: { x: number; y: number; z: number; r: number }[];
  /** Đang hoá bóng: không vẽ viền. */
  ghost: boolean;
  engineCol: number;
  engineHot: number;
  /** Đầu Kraken / xúc tu: nhô lên hụp xuống theo rise, không vệt sóng. */
  monster: "" | "kraken" | "tentacle";
  /** Hướng đang quay (quái quay dần về phía tàu người chơi). */
  face: number;
  /** Tháp pháo: đứng yên trên bãi đá, không bập bềnh, không vệt sóng; bị phá thì sụp xuống. */
  fixed: boolean;
}

type FlatMesh = THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;

/** Vòng loang trên mặt biển (nổ lan, xúc tu đập, đào xong kho báu). */
interface Pulse {
  mesh: FlatMesh;
  x: number;
  z: number;
  r: number;
  t: number;
  life: number;
}

const PROJ_LOOKS = ["ball", "grape", "chain", "flame", "mortar"] as const;
/** Đạn ta và đạn địch khác màu để nhìn là biết đạn nào bay tới mình. */
const SIDES = ["ally", "foe"] as const;
/** Màu vệt khói sau đạn theo phe. */
const TRAIL = { ally: 0x46d2ff, foe: 0xff4a7a } as const;
/** Màu mảnh gỗ văng khi trúng đạn. */
const CHIPS = [0x5b6170, 0x8a5a3a, 0xc8914f, 0x9fe8ff] as const;

function flat(geo: THREE.BufferGeometry, color: number): FlatMesh {
  const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0, depthTest: false, depthWrite: false, side: THREE.DoubleSide }));
  m.rotation.x = -Math.PI / 2;
  m.renderOrder = 2;
  m.visible = false;
  return m;
}

function monsterModel(g: THREE.Group): ShipModel {
  return { group: g, body: g.children[0] as THREE.Mesh, cargo: new THREE.Group(), cargoY: 0 };
}

/** Mốc bầu trời theo tiến độ chuyến (0 sáng → 1 nửa đêm): màu nắng, cường độ nắng, ánh sáng trời, sắc nước. */
const SKY: [number, number, number, number, number][] = [
  [0, 0xfff3dc, 2.05, 1.05, 0xffffff],
  [0.5, 0xffe6bc, 1.95, 1.0, 0xfffaf2],
  [0.72, 0xffa070, 1.55, 0.82, 0xffe2cc],
  [0.86, 0xa07ad0, 0.95, 0.6, 0xe6d8ff],
  [1, 0x6a80d0, 0.6, 0.45, 0xffffff],
];

/** Nét cao: giờ trong trận chỉ đổi màu nắng và độ gắt (nền tinh vân tự có tông theo chương). */
const SKY_HD: [number, number, number, number, number][] = [
  [0, 0xffffff, 3.5, 0.55, 0xffffff],
  [0.5, 0xfff0d8, 3.3, 0.52, 0xfffaf2],
  [0.72, 0xffb888, 3.0, 0.46, 0xffe6d6],
  [0.86, 0xc8a0f0, 2.3, 0.42, 0xe6d8ff],
  [1, 0x9ab0ff, 1.9, 0.38, 0xdfe6ff],
];

const smooth = (a: number, b: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export class GameView {
  readonly renderer: THREE.WebGLRenderer;
  readonly camera = new THREE.OrthographicCamera(-1, 1, 1, -1, NEAR, FAR);
  readonly scene = new THREE.Scene();
  readonly fx = new FxLayer();
  readonly overlay: THREE.Scene;
  private px: PixelRenderer | HDRenderer;
  /** Nét cao: nền tinh vân, tông màu đang dùng, ảnh môi trường theo tông. */
  private space: Space | null = null;
  private tone: Tone = HD_TONES[0]!;
  private readonly envs = new Map<number, THREE.Texture>();
  /** Nét cao: mọi hiệu ứng sáng (null ở chế độ pixel). */
  private hd: HdFx | null = null;
  private sun = new THREE.DirectionalLight(0xfff3dc, 2.05);
  private hemi = new THREE.HemisphereLight(0xd6ecff, 0x2a4a5a, 1.05);
  private camR = new THREE.Vector3();
  private camU = new THREE.Vector3();
  private camF = new THREE.Vector3();
  private camTarget = new THREE.Vector3();
  private shake = 0;
  wpp = 0.1;
  private water: WaterMesh | null = null;
  private world = new THREE.Group();
  private islandModels = new Map<number, IslandModel>();
  private rocks: THREE.Mesh | null = null;
  private homeModel: IslandModel | null = null;
  private ships = new Map<number, ShipView>();
  private turrets: TurretLayer;
  private ultFx: UltFx;
  private allyUltFx: UltFx;
  private hazardFx: HazardFx;
  private readonly stormRing: StormRing;
  private foeFx: FoeFx;
  /** Hiệu ứng địch chương 5–6: dây sét, xích móc, mìn, vành khiên. main.ts gọi thẳng các sự kiện. */
  readonly storm: StormFx;
  private deepCol: number = PAL.deep;
  /** Drone hộ tống: một InstancedMesh, vị trí vẽ đuổi theo vị trí lõi cho mượt. */
  private droneMesh: THREE.InstancedMesh;
  private readonly dronePos = new Map<number, THREE.Vector3>();
  private readonly dm = new THREE.Matrix4();
  private readonly dq = new THREE.Quaternion();
  private readonly dv = new THREE.Vector3();
  private readonly dOne = new THREE.Vector3(1, 1, 1);
  /** Tiêm kích của mẫu hạm: một InstancedMesh; vật rỗng giữ vị trí để đầu súng nhắm theo. */
  private fighterMesh: THREE.InstancedMesh;
  private readonly fighterObj = new Map<number, THREE.Object3D>();
  private projectiles = new Map<string, THREE.InstancedMesh>();
  private mineMesh: THREE.InstancedMesh;
  private raftMesh: THREE.InstancedMesh;
  private lootMeshes = new Map<number, THREE.Mesh>();
  private readonly tele = new TeleLayer();
  private readonly guideLayer = new GuideLayer();
  private pulses: Pulse[] = [];
  private whale = makeWhale();
  private whaleT = 0;
  private whaleSpout = false;
  private whaleFace = 0;
  private treasure = makeTreasureMark();
  private digRing = flat(new THREE.RingGeometry(0.9, 1, 32), 0xffd166);
  private digFill = flat(new THREE.CircleGeometry(1, 32), 0xffd166);
  private lairK = 0;
  private lastShips: Ship[] = [];
  /** Chơi chung: id tàu mà camera, góc bắn, hàng chất bám theo (null = tàu ta). */
  follow: number | null = null;
  private arcKey = "";
  private wake = new Wake();
  /** Hạt bay: vệt khói sau đạn, khói nòng, mảnh gỗ. */
  readonly sparks = new Sparks(1600);
  private trailAcc = 0;
  private birds = new Birds();
  private tmpM = new THREE.Matrix4();
  private tmpP = new THREE.Vector3();
  private tmpQ = new THREE.Quaternion();
  private upAxis = new THREE.Vector3(0, 1, 0);
  private one = new THREE.Vector3(1, 1, 1);
  private arcs = new THREE.Group();
  private readonly arcLayer = new ArcLayer();
  private t = 0;
  private raycaster = new THREE.Raycaster();
  private plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private cssW = 1;
  private cssH = 1;
  private skyCol = new THREE.Color();
  private tintCol = new THREE.Color();
  private worldW = 40;
  /** Màn hình tiêu đề: camera đặt đảo Hang ổ lệch phải để chừa chỗ cho bảng tiêu đề. */
  titleFocus: { x: number; z: number } | null = null;
  /** Nét cao: khung hình dựng sẵn của màn đầu và trạm nhà (tâm nhìn, bề ngang thấy được); null là bám theo tàu. */
  private shot: { x: number; z: number; w: number } | null = null;
  /** Đang chọn thẻ: camera dời lên để tàu hiện ở nửa dưới màn hình, không bị bảng thẻ che. */
  lowerPlayer = false;
  private shiftK = 0;
  /** Vệt dẫn đường cho người mới (ui/coach.ts đặt); null là không dẫn. */
  guide: { x: number; z: number }[] | null = null;
  /** Đang dạy bắn: góc bắn hiện rõ dù địch còn xa. */
  arcHint = false;
  /** Máy quay kịch tính (ui/cine.ts): điểm nhìn phụ, mức ngả về đó 0..1, phóng gần 0..1. */
  private cine: { x: number; z: number; k: number; zoom: number } | null = null;
  /** Đang dựng cảnh nền của màn đầu và trạm nhà. */
  private base = false;
  private motes: Motes | null = null;
  /** Độ đậm của sương và tia sáng so với mức đã chỉnh (0 là tắt). */
  hazeK = 1;

  constructor(container: HTMLElement) {
    this.renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: "high-performance" });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = HD ? THREE.PCFShadowMap : THREE.BasicShadowMap;
    // bóng chỉ tính một lần mỗi khung (đường vẽ pixel gọi render nhiều lượt)
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.info.autoReset = false;
    container.appendChild(this.renderer.domElement);
    if (HD) {
      // máy nào không dịch được shader nét cao thì báo cho main.ts lùi về pixel, thay vì để màn hình đen
      this.renderer.debug.onShaderError = (gl, program, vs, fs) => {
        console.error("shader nét cao lỗi:", gl.getProgramInfoLog(program), gl.getShaderInfoLog(vs), gl.getShaderInfoLog(fs));
        dispatchEvent(new Event("gfxfail"));
      };
      const clouds = cloudMats(), S = bakeSurfaces(this.renderer, [clouds.far, clouds.near, envMat()]);
      hdUniforms.uSA.value = S.a;
      hdUniforms.uSN.value = S.n;
      setBaker(new AOBaker(this.renderer));
      this.px = new HDRenderer(this.renderer);
    } else {
      this.px = new PixelRenderer(this.renderer);
      this.px.setOutline(PAL.outline, 1.06);
    }

    this.camera.position.copy(CAM_OFF);
    this.camera.lookAt(0, 0, 0);
    this.camera.updateMatrixWorld();
    this.camR.setFromMatrixColumn(this.camera.matrixWorld, 0);
    this.camU.setFromMatrixColumn(this.camera.matrixWorld, 1);
    this.camF.setFromMatrixColumn(this.camera.matrixWorld, 2).negate();

    if (this.px instanceof HDRenderer) {
      this.hd = new HdFx(this.scene, this.px, null, this.camR, this.camU, this.camF);
      this.hd.sparks = this.sparks;
      this.sparks.hd = this.hd;
      this.motes = new Motes();
      this.scene.add(this.motes.mesh);
      this.sparks.mesh.visible = false;
    }

    this.sun.castShadow = true;
    this.sun.shadow.mapSize.setScalar(HD ? 2048 : 1024);
    Object.assign(this.sun.shadow.camera, { left: -26, right: 26, top: 22, bottom: -22, near: 1, far: 120 });
    this.sun.shadow.bias = -0.0015;
    this.sun.shadow.normalBias = 0.02;
    if (HD) {
      this.sun.shadow.bias = -0.0006;
      this.sun.shadow.normalBias = 0.035;
      this.sun.shadow.radius = 3;
      Object.assign(this.sun.shadow.camera, { left: -29, right: 29, top: 26, bottom: -26 });
    }
    this.scene.add(this.sun, this.sun.target, this.hemi, this.world);
    this.scene.background = new THREE.Color(PAL.deep);

    this.overlay = this.fx.scene;
    this.arcs.add(this.arcLayer.mesh);
    this.overlay.add(this.arcs, this.tele.mesh, this.guideLayer.mesh);
    // nét cao vẽ mọi thứ trong một lượt (khử răng cưa một lần), lớp phủ nằm luôn trong cảnh
    if (HD) this.scene.add(this.overlay);

    for (const look of PROJ_LOOKS)
      for (const side of SIDES) {
        const m = new THREE.InstancedMesh(projectileGeometry(look, side), litMaterial(), look === "ball" ? 300 : 120);
        m.frustumCulled = false;
        m.castShadow = true;
        m.count = 0;
        this.projectiles.set(`${look}|${side}`, m);
        this.scene.add(m);
      }
    this.mineMesh = new THREE.InstancedMesh(mineGeometry(), litMaterial(), 60);
    this.raftMesh = new THREE.InstancedMesh(raftGeometry(), litMaterial(), 18);
    this.raftMesh.frustumCulled = false;
    this.raftMesh.visible = false;
    this.turrets = new TurretLayer(this.world);
    this.ultFx = new UltFx(this.world, this.overlay, this.sparks, this);
    this.allyUltFx = new UltFx(this.world, this.overlay, this.sparks, this, true);
    this.hazardFx = new HazardFx(this.world, this.overlay, this.sparks, this);
    this.stormRing = new StormRing(this.overlay, this.sparks);
    this.foeFx = new FoeFx(this.world, this.overlay, this.sparks, this);
    this.storm = new StormFx(this.world, this.overlay, this.sparks, this);
    const db = new Builder();
    db.cyl(0.26, 0.2, 0.1, 8, 0x5c6a8e);
    db.cyl(0.12, 0.16, 0.12, 8, PAL.plasma, { y: 0.1 }, 2.0);
    db.box(0.64, 0.03, 0.08, 0x262c40, { y: 0.06 });
    db.box(0.08, 0.03, 0.64, 0x262c40, { y: 0.06 });
    this.droneMesh = new THREE.InstancedMesh(db.build()!.scale(1.4, 1.4, 1.4), litMaterial(), 8);
    this.droneMesh.count = 0;
    this.droneMesh.visible = false;
    this.droneMesh.frustumCulled = false;
    this.world.add(this.droneMesh);
    this.fighterMesh = new THREE.InstancedMesh(fighterGeometry(), litMaterial(), 16);
    this.fighterMesh.count = 0;
    this.fighterMesh.visible = false;
    this.fighterMesh.frustumCulled = false;
    this.fighterMesh.castShadow = true;
    this.world.add(this.fighterMesh);
    this.mineMesh.frustumCulled = false;
    this.mineMesh.castShadow = true;
    this.mineMesh.count = 0;
    this.whale.group.visible = false;
    this.whale.group.rotation.order = "YXZ";
    this.treasure.visible = false;
    this.scene.add(this.raftMesh, this.mineMesh, this.whale.group, this.treasure, this.wake.mesh, this.birds.mesh, this.sparks.mesh);
    this.overlay.add(this.digRing, this.digFill);
    void Builder;
    this.resize();
  }

  resize(): void {
    this.cssW = window.innerWidth;
    this.cssH = window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, HD ? 3 : 2);
    this.px.setSize(this.cssW, this.cssH, dpr, LINES);
    this.fitCamera();
  }

  /** Khung nhìn theo cỡ ảnh đang vẽ. */
  private fitCamera(): void {
    const { bufW, bufH, lowW, lowH, ps } = this.px;
    const asp = this.cssW / this.cssH;
    const worldW = this.shot ? this.shot.w : Math.max(VIEW_W * Math.min(asp, 1.9), MIN_W) * (this.cine ? 1 - this.cine.zoom * this.cine.k : 1);
    this.worldW = worldW;
    // k: đơn vị thế giới trên một pixel thiết bị; khung pixel thấp phủ lowW×ps (≥ bufW) bắt đầu từ góc dưới trái
    const k = worldW / bufW;
    this.wpp = k * ps;
    const left = (-bufW * k) / 2, bottom = (-bufH * k) / 2;
    Object.assign(this.camera, { left, right: left + lowW * ps * k, bottom, top: bottom + lowH * ps * k });
    this.camera.updateProjectionMatrix();
    this.fx.setLines(lowH);
  }

  /** Máy quay kịch tính: ngả dần về một điểm và phóng gần; null là trả về bám tàu. */
  setCine(c: { x: number; z: number; k: number; zoom: number } | null): void {
    const z0 = this.cine ? this.cine.zoom * this.cine.k : 0, z1 = c ? c.zoom * c.k : 0;
    this.cine = c;
    if (z0 !== z1) this.fitCamera();
  }

  /** Đặt khung hình dựng sẵn. snap: nhảy tới ngay, không trôi dần. */
  setShot(s: { x: number; z: number; w: number } | null, snap = false): void {
    const refit = (s?.w ?? 0) !== (this.shot?.w ?? 0);
    this.shot = s;
    if (refit) this.fitCamera();
    if (!s || !snap) return;
    // đặt luôn camera để đổi toạ độ màn hình ↔ thế giới đúng ngay trước khung vẽ kế tiếp
    this.camTarget.set(s.x, 0, s.z);
    this.camera.position.copy(this.camTarget).add(CAM_OFF);
    this.camera.updateMatrixWorld();
  }

  /** Vị trí trên mặt phẳng bay (tính từ tâm khung hình) để vật ở độ cao lơ lửng hiện đúng chỗ (u, v): −0,5..0,5 bề ngang, bề dọc (v dương là lên). */
  groundAt(u: number, v: number, w: number, asp: number): { x: number; z: number } {
    return { x: u * w, z: (HOVER * this.camU.y - (v * w) / asp) / -this.camF.y };
  }

  /** Điểm neo các công trình trạm nhà trên màn hình (px CSS): chân, nóc, bề ngang. Tính theo đúng khung hình đang đặt. */
  homeSpots(): Record<string, { x: number; y: number; top: number; w: number }> {
    const out: Record<string, { x: number; y: number; top: number; w: number }> = {}, H = this.homeModel, g = H?.group.position;
    if (!H?.anchors || !g) return out;
    this.camera.position.copy(this.camTarget).add(CAM_OFF);
    this.camera.updateMatrixWorld();
    const px = this.cssW / this.worldW;
    for (const [id, [x, z, top, w, foot]] of Object.entries(H.anchors)) {
      const a = this.project(g.x + x, foot, g.z + z), b = this.project(g.x + x, top, g.z + z);
      out[id] = { x: a.x, y: a.y, top: b.y, w: w * px };
    }
    return out;
  }

  /** Dựng cảnh cho một chuyến mới. base: cảnh nền nét cao của màn đầu và trạm nhà (trạm lớn thay tiểu hành tinh nhà). */
  setWorld(state: GameState, home: HomeLevels = {}, base = false): void {
    for (const m of this.islandModels.values()) this.drop(m.group);
    if (this.rocks) this.drop(this.rocks);
    this.rocks = null;
    this.islandModels.clear();
    this.homeModel = null;
    for (const v of this.ships.values()) this.drop(v.model.group);
    this.ships.clear();
    for (const g of this.lootMeshes.values()) this.world.remove(g);
    this.lootMeshes.clear();
    if (this.water) this.scene.remove(this.water);
    const tone = state.stage?.def.tone ?? state.stage?.def.chapter ?? 0;
    this.deepCol = SPACE_TONES[tone]?.[0] ?? PAL.deep;
    const oldSpace = this.space;
    this.base = base;
    if (HD) this.water = this.hdWorld(state, tone, base);
    else this.water = makeWater(state.islands, tone);
    this.scene.add(this.water);
    // cụm thiên thạch đứng yên và không có phần động: gộp hết vào một lưới
    const lumps: THREE.BufferGeometry[] = [];
    for (const I of state.islands) {
      const m = base && I.kind === "home" ? makeHomeBase(I, home) : makeIsland(I, I.kind === "home" ? home : {});
      if (I.kind === "rock") {
        lumps.push((m.group.children[0] as THREE.Mesh).geometry.translate(I.x, 0, I.z));
        continue;
      }
      this.world.add(m.group);
      this.islandModels.set(I.id, m);
      if (I.kind === "home") this.homeModel = m;
    }
    if (lumps.length) {
      this.rocks = new THREE.Mesh(mergeGeometries(lumps, false)!, litMaterial());
      this.rocks.castShadow = this.rocks.receiveShadow = true;
      this.world.add(this.rocks);
      for (const g of lumps) g.dispose();
    }
    this.wake.clear();
    this.sparks.clear();
    this.birds.setWorld(state.islands, state.islands.length * 31 + Math.round(state.islands[1]?.x ?? 0), base ? 4 : 0);
    this.arcKey = "";
    this.buildArcs(state);
    for (const P of this.pulses) this.overlay.remove(P.mesh);
    this.pulses = [];
    this.whale.group.visible = false;
    this.whaleT = 0;
    this.lairK = 0;
    this.camTarget.copy(this.lookAt(state.player.x, state.player.z, 0, 0));
    if (HD) this.prewarm(state);
    if (this.px instanceof HDRenderer) this.px.precompile(this.scene, this.camera);
    // trả nền cũ sau khi nền mới đã gửi dịch: hai nền chung shader, trả sớm thì phải dịch lại
    oldSpace?.dispose();
  }

  /** Nét cao: dựng sẵn mọi tàu địch của màn (hình được giữ lại dùng chung) để giữa trận không khựng khi địch mới xuất hiện. */
  private prewarm(state: GameState): void {
    const ids = new Set<string>();
    const walk = (v: unknown): void => {
      if (typeof v === "string") {
        const id = v.split("*")[0]!;
        if (SHIPS[id]) ids.add(id);
      } else if (v && typeof v === "object") Object.values(v).forEach(walk);
    };
    walk(state.stage?.def);
    if (state.stage) for (const id of ["navy_patrol", "merchant"]) ids.add(id);
    if (ids.has("storm_twins")) ids.add("storm_twin_b");
    if (ids.has("storm_king")) for (const id of KING.call.ids) ids.add(id);
    for (const id of ids) {
      const c = SHIPS[id]!;
      if (c.model !== "kraken" && c.model !== "tentacle" && c.model !== "tower" && c.model !== "fighter") makeShip(c);
      if (c.carrier) makeShip(SHIPS[c.carrier.bay]!);
    }
  }

  /** Nét cao: nền tinh vân, ánh sáng môi trường và màu viền theo tông của vùng. */
  private hdWorld(state: GameState, id: number, base: boolean): WaterMesh {
    const key = HD_TONES[id] ? id : 0, T = HD_TONES[key]!;
    this.tone = T;
    if (this.space) this.scene.remove(this.space.extras);
    let half = 40;
    for (const I of state.islands) half = Math.max(half, Math.abs(I.x) + I.r + 12, Math.abs(I.z) + I.r + 12);
    // trạm lớn trôi cao hẳn trên mặt phẳng: không có bụi và bóng ôm chân như các thiên thể trong trận
    this.space = makeSpace(this.renderer, base ? [] : state.islands, key, T, half, SUN_OFF, Math.round((state.islands[1]?.x ?? 3) * 100) + 7);
    this.scene.add(this.space.extras);
    goboUniforms.tGo.value = this.space.noise;
    // tia sáng lọc qua mây: ở trạm nhà xen tia nắng vàng với tia lạnh; trong trận toàn màu tinh vân của vùng (tia vàng mờ trên nền xanh hoá màu bùn)
    HZ.warm.setHex(base ? T.sun : T.rim).lerp(this.tintCol.setHex(base ? T.hot : T.b), 0.45);
    HZ.cool.setHex(T.rim).lerp(this.tintCol.setHex(T.a), 0.35);
    HZ.mist.setHex(T.mist);
    HZ.dust.setHex(T.sun).lerp(this.tintCol.setHex(T.hot), 0.25);
    if (this.hd) {
      this.hd.noise = this.space.noise;
      this.hd.clear();
    }
    let env = this.envs.get(key);
    if (!env) this.envs.set(key, (env = makeEnv(this.renderer, T, SUN_OFF)));
    this.scene.environment = env;
    hdUniforms.uRim.value.setHex(T.rim);
    hdUniforms.uMist.value.setHex(T.mist).multiplyScalar(0.8);
    return this.space.mesh;
  }

  /** Trạm nhà nét cao: lửa, khói, tàn lửa ở ống khói, hai ngọn đèn hắt sáng thật. */
  private baseFx(t: number, dt: number): void {
    const H = this.homeModel as BaseModel | null, F = this.hd;
    if (!F) return;
    if (!H?.emitters) {
      F.hold = null;
      return;
    }
    const g = H.group.position, R = Math.random;
    H.emitters.forEach((e, i) => {
      const x = g.x + e.x, z = g.z + e.z;
      F.flame(x, e.y + 0.16, z, 0.24, 0xff8a2a, i * 0.37);
      if (R() < dt * 2.6) F.puff(x + (R() - 0.5) * 0.1, e.y + 0.45, z, 0.3 + R() * 0.2, 2.4 + R(), 0x3c3852, 0.28 + R() * 0.2, 0.75, -0.1);
      if (R() < dt * 9) this.sparks.spawn(x + (R() - 0.5) * 0.2, e.y + 0.2, z + (R() - 0.5) * 0.2, { vx: 0.2 + (R() - 0.3) * 0.5, vy: 1.1 + R() * 1.1, vz: (R() - 0.5) * 0.4, life: 0.7 + R() * 0.8, size: 0.085, grow: -0.05, color: R() < 0.5 ? 0xffc060 : 0xff6a2a });
    });
    const f = H.anchors!.forge!, v = H.anchors!.tavern!;
    F.hold = [
      { x: g.x + f[0] - 0.4, y: f[4] + 1.1, z: g.z + f[1] + 0.3, color: 0xff8a34, k: 15 + Math.sin(t * 11) * 1.6 + Math.sin(t * 17.3) * 1.2 },
      { x: g.x + v[0], y: v[4] + 1.2, z: g.z + v[1] + 0.4, color: 0xffa850, k: 9 },
    ];
  }

  /** Bỏ một mô hình khỏi cảnh và trả bộ nhớ GPU của hình (mỗi mô hình có hình riêng, vật liệu dùng chung). */
  private drop(o: THREE.Object3D): void {
    this.world.remove(o);
    o.traverse((c) => {
      const g = (c as THREE.Mesh).geometry;
      if (g && !g.userData.keep) g.dispose();
    });
  }

  private lookAt(px: number, pz: number, a: number, v: number): THREE.Vector3 {
    if (this.shot) return new THREE.Vector3(this.shot.x, 0, this.shot.z);
    if (this.titleFocus) {
      const land = this.cssW / this.cssH > 1.2;
      return new THREE.Vector3(this.titleFocus.x - (land ? this.worldW * 0.17 : 0), 0, this.titleFocus.z + (land ? 1.0 : 5));
    }
    const groundH = (this.camera.top - this.camera.bottom) / Math.max(0.3, -this.camF.y);
    const at = new THREE.Vector3(px + fwdX(a) * v * 0.35, 0, pz + fwdZ(a) * v * 0.35 - this.shiftK * groundH * 0.2), C = this.cine;
    return C ? at.lerp(new THREE.Vector3(C.x, 0, C.z), C.k) : at;
  }

  /** Góc bắn quanh tàu người chơi; dựng lại khi lắp vũ khí mới hoặc tầm bắn đổi (thẻ Ống nhòm). */
  private buildArcs(state: GameState): void {
    const p = this.me(state);
    const rk = 1 + state.mods.range + (p.cls.passive === "longRange" ? 0.15 : 0);
    const key = p.weapons.map((w) => `${w.hardpointId}:${w.weaponId}`).join(",") + `|${rk.toFixed(3)}`;
    if (key === this.arcKey) return;
    this.arcKey = key;
    const arcs: ArcDef[] = [];
    for (const wpn of p.weapons) {
      const h = p.cls.hardpoints.find((hp) => hp.id === wpn.hardpointId);
      const w = WEAPONS[wpn.weaponId];
      if (!h || !w || h.arcDeg >= 360) continue;
      // trong khung tàu: mũi = +z cục bộ, mạn phải = -x cục bộ; góc đo từ +x
      const arc = (h.arcDeg * Math.PI) / 180;
      arcs.push({ id: wpn.hardpointId, x: -h.offset[0], z: h.offset[1], start: -((h.bearingDeg * Math.PI) / 180) - Math.PI / 2 - arc / 2, arc, range: w.range * rk });
    }
    this.arcLayer.rebuild(arcs);
  }

  private get dprEff(): number {
    return this.px.bufW / this.cssW;
  }

  /** Điểm trên mặt biển dưới toạ độ màn hình (px CSS). */
  screenToWorld(cx: number, cy: number): { x: number; z: number } | null {
    const { lowW, lowH, ps, bufH } = this.px;
    const dx = cx * this.dprEff, dyb = bufH - cy * this.dprEff;
    const ndc = new THREE.Vector2((dx / (lowW * ps)) * 2 - 1, (dyb / (lowH * ps)) * 2 - 1);
    this.raycaster.setFromCamera(ndc, this.camera);
    const hit = new THREE.Vector3();
    return this.raycaster.ray.intersectPlane(this.plane, hit) ? { x: hit.x, z: hit.z } : null;
  }

  /**
   * Hướng trên màn hình (dx sang phải, dy xuống dưới) → hướng đơn vị trên mặt biển có hình chiếu đúng hướng đó
   * (đã tính độ cúi của camera), để kéo cần lái lên trên là tàu chạy lên trên màn hình.
   */
  screenDirToWorld(dx: number, dy: number): { x: number; z: number } {
    const R = this.camR, U = this.camU;
    const det = R.x * U.z - R.z * U.x || -1;
    const gx = (dx * U.z - R.z * -dy) / det, gz = (R.x * -dy - dx * U.x) / det;
    const L = Math.hypot(gx, gz) || 1;
    return { x: gx / L, z: gz / L };
  }

  /** Toạ độ màn hình (px CSS) của một điểm thế giới. */
  project(x: number, y: number, z: number): { x: number; y: number } {
    const { lowW, lowH, ps, bufH } = this.px;
    const v = this.tmpP.set(x, y, z).project(this.camera);
    const dx = ((v.x + 1) / 2) * lowW * ps, dyb = ((v.y + 1) / 2) * lowH * ps;
    return { x: dx / this.dprEff, y: (bufH - dyb) / this.dprEff };
  }

  /** Tàu của máy này: tàu ta, hoặc tàu đồng đội khi máy này là khách trong phòng chơi chung. */
  private me(state: GameState): Ship {
    return this.follow !== null && state.ally?.id === this.follow ? state.ally : state.player;
  }

  /** Tìm tàu địch gần điểm chạm (để đánh dấu mục tiêu). */
  pickShip(state: GameState, cx: number, cy: number): number | null {
    let best: number | null = null, bestD = 48;
    for (const s of state.ships) {
      if (s.faction === "player" || s.sinking > 0) continue;
      const p = this.project(s.x, 1, s.z);
      const d = Math.hypot(p.x - cx, p.y - cy);
      if (d < bestD) {
        bestD = d;
        best = s.id;
      }
    }
    return best;
  }

  /** Khiên năng lượng: trúng (chấm sáng trên vòm), vỡ (mảnh bắn ra + vòng), hồi đầy (vòng sáng). */
  shieldFx(x: number, z: number, r: number, what: "hit" | "break" | "up"): void {
    if (this.hd) return this.hd.shield(x, HOVER + 0.2, z, r, what);
    const n = what === "hit" ? 14 : 28;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + Math.random() * 0.2, out = what === "break" ? 3 : 0.3;
      this.sparks.spawn(x + Math.cos(a) * r, HOVER + 0.35 + Math.random() * 0.4, z + Math.sin(a) * r, {
        vx: Math.cos(a) * out, vy: what === "break" ? 1.5 : 0.2, vz: Math.sin(a) * out, life: what === "break" ? 0.5 : 0.25, size: 0.2, grow: -0.3, color: i % 3 ? 0x5ff0ff : 0xe8ffff,
      });
    }
    if (what !== "hit") this.pulse(x, z, r * 1.3, 0x5ff0ff, 0.5);
  }

  /** Tuyệt kỹ vừa kích hoạt. */
  ultStart(ult: UltId, x: number, z: number, pts: number[], ally = false): void {
    (ally ? this.allyUltFx : this.ultFx).start(ult, x, z, pts);
  }

  /** Thiên thạch chạm đất. */
  ultImpact(x: number, z: number, r: number): void {
    this.ultFx.impact(x, z, r);
  }

  addShake(s: number): void {
    this.shake = Math.max(this.shake, s);
  }

  spawnFx(name: Parameters<FxLayer["spawn"]>[0], x: number, y: number, z: number, flip = false): void {
    if (this.hd) {
      if (name === "explosion") this.hd.boom(x, y + 0.4, z, 0.85);
      else if (name === "bigExplosion") this.hd.boom(x, y + 0.4, z, 2.1);
      return; // chớp nòng đã có ở muzzleSmoke
    }
    this.fx.spawn(name, x, y, z, { flip });
  }

  /** Vẽ một khung. alpha: nội suy giữa bước mô phỏng trước và hiện tại. */
  render(state: GameState, prev: Map<number, Snapshot>, alpha: number, dt: number, realDt = dt): void {
    this.lastShips = state.ships;
    this.t += dt;
    if (this.px instanceof HDRenderer && this.px.tick(realDt)) this.fitCamera();
    this.shiftK += ((this.lowerPlayer ? 1 : 0) - this.shiftK) * Math.min(1, realDt * 5);
    const t = this.t;
    glowUniforms.uT.value = t;
    this.hd?.batch.begin(t);
    this.hd?.ribbons.begin();
    this.setSky(state.endless ? 0.3 : state.stage ? 0.12 + 0.62 * Math.min(1, state.t / state.stage.def.time) : Math.min(1, state.t / BALANCE.runSeconds));

    // tàu và quái
    const seen = new Set<number>();
    const pl = state.player;
    let fn = 0;
    for (const s of state.ships) {
      seen.add(s.id);
      if (s.cls.model === "fighter") {
        // tiêm kích: vẽ chung, không có mesh riêng
        const f0 = prev.get(s.id);
        const fx = f0 ? f0.x + (s.x - f0.x) * alpha : s.x, fz = f0 ? f0.z + (s.z - f0.z) * alpha : s.z, fa = f0 ? f0.a + angLerp(f0.a, s.a) * alpha : s.a;
        let o = this.fighterObj.get(s.id);
        if (!o) this.fighterObj.set(s.id, (o = new THREE.Object3D()));
        o.position.set(fx, HOVER + 0.3 + Math.sin(t * 3 + s.id) * 0.06, fz);
        o.rotation.set(0, fa, Math.sin(t * 2 + s.id) * 0.08);
        if (s.sinking > 0 || fn >= this.fighterMesh.instanceMatrix.count) continue;
        o.updateMatrix();
        this.fighterMesh.setMatrixAt(fn++, o.matrix);
        if (Math.random() < dt * 40) this.sparks.spawn(fx - Math.sin(fa) * 0.7, o.position.y, fz - Math.cos(fa) * 0.7, { vx: -Math.sin(fa) * 2, vy: 0, vz: -Math.cos(fa) * 2, life: 0.2, size: 0.16, grow: -0.5, color: PAL.engineFoe });
        continue;
      }
      let v = this.ships.get(s.id);
      if (!v) {
        const mk = s.cls.model;
        const monster = mk === "kraken" || mk === "tentacle" ? mk : "";
        // tàu người chơi (và đồng đội) theo cấp tàu và trang phục của từng người
        // đối thủ ở đấu trường: tàu, cấp, trang phục của băng cướp ở hạng đó, lửa động cơ đỏ như phe địch
        const rival = s.faction === "rival" ? arenaCrew(Number(state.stage?.def.id.slice(3)) || 1) : null;
        const crewL = s === pl || s.id === state.decoyId ? state.loadout : s === state.ally ? state.allyLoadout : rival;
        const model =
          mk === "kraken" ? monsterModel(makeKrakenHead()) : mk === "tentacle" ? monsterModel(makeTentacle(s.id)) : mk === "tower" ? monsterModel(makeTower()) : makeShip(s.cls, crewL?.level ?? 1, crewL?.skin ?? "base");
        const ec = rival ? PAL.engineFoe : crewL ? playerFlame(mk, crewL.skin ?? "base") : engineColor(mk);
        v = { model, cargoKey: "", stack: null, wakeAcc: 0, phase: Math.random() * 6, len: hullLength(mk), monster, face: Math.atan2(pl.x - s.x, pl.z - s.z), fixed: mk === "tower" || mk === "stormfort" || mk === "pylon", ghost: false, engines: monster || mk === "tower" ? [] : engineMounts(mk), engineCol: ec, engineHot: ec === PAL.plasma ? PAL.plasmaHot : 0xffe2b8 };
        model.group.rotation.order = "YXZ";
        // khoang phóng dập dềnh cùng nhịp với mẫu hạm
        if (s.attach) v.phase = this.ships.get(s.attach.to)?.phase ?? v.phase;
        this.world.add(model.group);
        this.ships.set(s.id, v);
      }
      const p0 = prev.get(s.id);
      const x = p0 ? p0.x + (s.x - p0.x) * alpha : s.x;
      const z = p0 ? p0.z + (s.z - p0.z) * alpha : s.z;
      const a = p0 ? p0.a + angLerp(p0.a, s.a) * alpha : s.a;
      const g = v.model.group;
      const sink = s.sinking;
      v.model.body.material = s.id === state.decoyId ? holoMaterial() : s.ghost ? ghostMaterial() : s.hitFlash > 0 ? flashMaterial() : litMaterial();
      v.model.body.castShadow = !s.ghost && !s.attach;
      v.ghost = s.ghost || s.id === state.decoyId;
      if (v.monster) {
        // quái quay dần về phía tàu người chơi, nhô lên theo rise, chìm hẳn khi chết
        const want = Math.atan2(pl.x - s.x, pl.z - s.z);
        v.face += angLerp(v.face, want) * Math.min(1, dt * (v.monster === "kraken" ? 0.8 : 2.5));
        const H = v.monster === "kraken" ? 2.3 : 4.6;
        g.position.set(x, -H * (1 - s.rise) - sink * 1.1 + Math.sin(t * 1.6 + v.phase) * 0.06, z);
        g.rotation.y = v.face;
        g.rotation.x = v.monster === "tentacle" ? Math.sin(t * 1.7 + v.phase) * 0.12 + sink * 0.3 : 0;
        g.rotation.z = v.monster === "tentacle" ? Math.sin(t * 1.3 + v.phase) * 0.16 : Math.sin(t * 0.9 + v.phase) * 0.02;
        g.visible = s.rise > 0.02 || (sink > 0 && sink < 2.8);
        if (s.rise > 0.1 && s.rise < 0.95 && !s.hidden && Math.random() < dt * 30) {
          const ra = Math.random() * Math.PI * 2, rr = s.cls.radius * (0.7 + Math.random() * 0.5);
          this.sparks.spawn(x + Math.cos(ra) * rr, 0.3, z + Math.sin(ra) * rr, { vx: Math.cos(ra) * 1.2, vy: 0.8, vz: Math.sin(ra) * 1.2, life: 0.5, size: 0.2, grow: -0.3, color: Math.random() < 0.5 ? 0xa070ff : 0x4fe0d8 });
        }
        continue;
      }
      if (v.fixed) {
        g.position.set(x, -sink * 0.9, z);
        g.rotation.set(sink * 0.12, a, sink * 0.18);
        g.visible = sink < 2.8;
        continue;
      }
      // phi thuyền lơ lửng trên mặt phẳng không gian (quầng sáng phe vẽ bên dưới)
      g.position.set(x, HOVER + Math.sin(t * 2.2 + v.phase) * 0.08 - sink * 0.6, z);
      g.rotation.y = a;
      g.rotation.z = Math.sin(t * 1.7 + v.phase) * 0.045 + sink * 0.45;
      g.rotation.x = Math.sin(t * 2.1 + v.phase) * 0.025 - sink * 0.2;
      // Song Sinh đang gục: nghiêng hẳn, trôi lềnh bềnh sát mặt phẳng, động cơ tắt
      const down = state.boss?.kind === "twins" && state.boss.down === s.id;
      if (down) {
        g.position.y -= 0.16;
        g.rotation.z += 0.42;
        g.rotation.x += 0.14;
      }
      // vừa hồi sinh (miễn thương): nhấp nháy
      g.visible = !((s === pl || s === state.ally) && sink > 2.5) && !(s.invuln > 0 && !down && Math.floor(t * 12) % 2 === 0);
      if (s === pl) {
        const key = state.cargo.join(",");
        if (key !== v.cargoKey) {
          v.cargoKey = key;
          if (v.stack) {
            v.model.cargo.remove(v.stack);
            v.stack.geometry.dispose();
          }
          v.stack = makeStack(state.cargo as LootKind[], 3);
          if (v.stack) v.model.cargo.add(v.stack);
        }
        if (v.stack) v.stack.material = s.hitFlash > 0 ? flashMaterial() : litMaterial();
        v.model.cargo.rotation.z = Math.sin(t * 3) * 0.012 * state.cargo.length;
      }
      // lửa động cơ: hạt sáng phun ra sau từ từng miệng phun (màu theo phe), dài và dày hơn khi chạy nhanh
      v.wakeAcc += dt;
      if (down) {
        // không lửa động cơ
      } else if (this.hd && sink === 0 && v.engines.length && g.visible) {
        const thr = Math.min(1, s.v / 5), ca = Math.cos(a), sa = Math.sin(a), gp = g.position;
        v.engines.forEach((m, i) => {
          const wx = gp.x + m.x * ca + m.z * sa, wz = gp.z - m.x * sa + m.z * ca, wy = gp.y + m.y;
          this.hd!.plume(wx, wy, wz, -sa, -ca, m.r, thr, v.engineCol, i * 0.37 + v.phase);
          if (m.r > 0.145 && !s.ghost) this.hd!.ribbons.push(`${s.id}:${i}`, wx, wy, wz, m.r * 0.85, v.engineCol, dt);
        });
      } else if (!this.hd && sink === 0 && v.engines.length && v.wakeAcc >= 1 / 60) {
        v.wakeAcc = 0;
        const thr = Math.min(1, s.v / 5);
        const ca = Math.cos(a), sa = Math.sin(a);
        const gp = g.position;
        for (const m of v.engines) {
          const mz = m.z - 0.06;
          const wx = gp.x + m.x * ca + mz * sa, wz = gp.z - m.x * sa + mz * ca, wy = gp.y + m.y;
          const back = 0.8 + thr * 3.2;
          // vầng lửa ngoài màu phe, lõi nóng sáng nhỏ hơn bay chậm hơn
          for (const hot of [false, true]) {
            const sp = hot ? back * 0.6 : back;
            this.sparks.spawn(wx, wy, wz, {
              vx: -sa * sp + (Math.random() - 0.5) * 0.3,
              vy: (Math.random() - 0.5) * 0.15,
              vz: -ca * sp + (Math.random() - 0.5) * 0.3,
              life: hot ? 0.14 + thr * 0.12 : 0.22 + thr * 0.38,
              size: m.r * (hot ? 1.0 + thr * 0.4 : 1.7 + thr * 1.0),
              grow: -m.r * (hot ? 3.0 : 2.2),
              color: hot ? v.engineHot : v.engineCol,
            });
          }
        }
      }
    }
    // tàu đang chìm: bọt sủi quanh thân
    for (const s of state.ships)
      if (s.sinking > 0 && s.sinking < 2.6 && Math.random() < dt * 24) {
        const a = Math.random() * Math.PI * 2, r = 0.4 + Math.random() * 1.1 * Math.max(1, s.cls.radius);
        const fire = Math.random() < 0.45;
        this.sparks.spawn(s.x + Math.cos(a) * r, HOVER + 0.4, s.z + Math.sin(a) * r, { vx: Math.cos(a) * 0.4, vy: fire ? 1.4 : 0.8, vz: Math.sin(a) * 0.4, life: fire ? 0.4 : 0.9, size: fire ? 0.22 : 0.35, grow: fire ? -0.3 : 0.4, color: fire ? (Math.random() < 0.5 ? 0xffb13d : 0xff5a2a) : 0x3a3550 });
      }
    for (const [id, v] of this.ships)
      if (!seen.has(id)) {
        this.world.remove(v.model.group);
        if (!v.model.body.geometry.userData.keep) v.model.body.geometry.dispose();
        v.stack?.geometry.dispose();
        this.ships.delete(id);
      }

    this.fighterMesh.count = fn;
    this.fighterMesh.visible = fn > 0;
    if (fn) this.fighterMesh.instanceMatrix.needsUpdate = true;
    for (const id of this.fighterObj.keys()) if (!seen.has(id)) this.fighterObj.delete(id);
    this.turrets.update(state, (id) => this.ships.get(id)?.model.group ?? this.fighterObj.get(id) ?? null, dt);
    this.ultFx.update(state, this.ships.get(state.player.id)?.model.group ?? null, t, dt);
    if (state.ally) this.allyUltFx.update(state, this.ships.get(state.ally.id)?.model.group ?? null, t, dt);
    this.hazardFx.update(state, t, dt);
    this.stormRing.update(state, t, dt);
    this.foeFx.update(state, (id) => this.ships.get(id)?.model.group ?? null, t, dt);
    this.storm.update(state, (id) => this.ships.get(id)?.model.group ?? null, t, dt);
    let dn = 0;
    for (const d of state.drones) {
      let v = this.dronePos.get(d.id);
      if (!v) this.dronePos.set(d.id, (v = new THREE.Vector3(d.x, 0, d.z)));
      v.x += (d.x - v.x) * Math.min(1, dt * 14);
      v.z += (d.z - v.z) * Math.min(1, dt * 14);
      if (dn >= this.droneMesh.instanceMatrix.count) continue;
      this.dv.set(v.x, HOVER + 0.95 + Math.sin(t * 5 + d.id) * 0.08, v.z);
      this.dq.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, t * 7 + d.id);
      this.droneMesh.setMatrixAt(dn++, this.dm.compose(this.dv, this.dq, this.dOne));
      if (d.carry && Math.random() < dt * 20) this.sparks.spawn(v.x, HOVER + 0.6, v.z, { vx: 0, vy: -0.4, vz: 0, life: 0.3, size: 0.18, grow: -0.3, color: 0xffd36a });
    }
    this.droneMesh.count = dn;
    this.droneMesh.visible = dn > 0;
    if (dn) this.droneMesh.instanceMatrix.needsUpdate = true;

    // đảo: rương còn lại, vàng đã cất ở Hang ổ, cờ và chuông
    for (const I of state.islands) {
      const m = this.islandModels.get(I.id);
      if (!m) continue;
      m.setChests(I.chests);
      m.update(t);
    }
    this.homeModel?.setGold(state.stats.gold);
    this.baseFx(t, dt);

    // đạn theo kiểu (đại bác, chùm, xích xoay, lửa, súng cối bay vòng cao)
    const counts = new Map<string, number>();
    this.trailAcc += dt;
    const puff = this.trailAcc >= 1 / 45;
    if (puff) this.trailAcc = 0;
    if (this.hd)
      for (const pr of state.projectiles) {
        const look = WEAPONS[pr.weaponId]?.look ?? "ball", arcH = pr.lob ? 4.2 : look === "flame" ? 0.7 : Math.min(0.35, BALANCE.combat.arcHeight), ally = pr.faction === "player";
        // vẽ sớm hơn vị trí lõi phần nội suy của khung để đạn trôi mượt giữa hai bước mô phỏng
        const back = (1 - alpha) * BALANCE.fixedDt, y = 0.6 + HOVER + Math.sin(Math.PI * Math.min(1, pr.age / pr.life)) * arcH;
        this.hd.shot(pr.lob ? "mortar" : look, ally, pr.x - pr.vx * back, y, pr.z - pr.vz * back, pr.vx, pr.vz, pr.id, pr.weaponId === "heavy_cannon" ? 1.35 : 1);
        if (puff && (pr.lob || look === "flame")) this.sparks.spawn(pr.x, y, pr.z, { life: pr.lob ? 0.45 : 0.24, size: 0.24, grow: -0.3, color: TRAIL[ally ? "ally" : "foe"] });
      }
    else for (const pr of state.projectiles) {
      const side = pr.faction === "player" ? "ally" : "foe";
      const look0 = WEAPONS[pr.weaponId]?.look ?? "ball";
      const key = `${look0}|${side}`;
      const m = this.projectiles.get(key) ?? this.projectiles.get(`ball|${side}`)!;
      const look = this.projectiles.has(key) ? look0 : "ball";
      const i = counts.get(key) ?? 0;
      if (i >= m.instanceMatrix.count) continue;
      counts.set(key, i + 1);
      // tia plasma bay gần thẳng (không vồng như đạn đại bác), ngang tầm phi thuyền lơ lửng
      const arcH = pr.lob ? 4.2 : look === "flame" ? 0.7 : Math.min(0.35, BALANCE.combat.arcHeight);
      this.tmpP.set(pr.x, 0.6 + HOVER + Math.sin(Math.PI * Math.min(1, pr.age / pr.life)) * arcH, pr.z);
      // vệt khói sau đạn: màu theo phe, đạn cầu vồng để vệt dài hơn
      if (puff && look !== "flame") this.sparks.spawn(this.tmpP.x, this.tmpP.y, this.tmpP.z, { life: pr.lob ? 0.5 : 0.26, size: look === "grape" ? 0.12 : 0.2, grow: -0.25, color: TRAIL[side] });
      this.tmpQ.setFromAxisAngle(this.upAxis, look === "chain" ? t * 14 + pr.id : Math.atan2(pr.vx, pr.vz));
      this.tmpM.compose(this.tmpP, this.tmpQ, this.one);
      m.setMatrixAt(i, this.tmpM);
    }
    for (const [key, m] of this.projectiles) {
      m.count = counts.get(key) ?? 0;
      m.instanceMatrix.needsUpdate = true;
    }
    // mìn nổi
    let nm = 0, nr = 0;
    for (const mn of state.mines) {
      const raft = !!mn.burn, mesh = raft ? this.raftMesh : this.mineMesh, i = raft ? nr : nm;
      if (i >= mesh.instanceMatrix.count) continue;
      if (raft) {
        nr++;
        if (Math.random() < dt * 14) this.sparks.spawn(mn.x + (Math.random() - 0.5) * 0.3, 0.7, mn.z + (Math.random() - 0.5) * 0.3, { vy: 1.6, life: 0.4, size: 0.22, grow: -0.3, color: Math.random() < 0.5 ? 0xffd36a : 0xff6a2a });
      } else nm++;
      this.tmpP.set(mn.x, -0.06 + Math.sin(t * 2.6 + mn.id) * 0.05, mn.z);
      this.tmpQ.setFromAxisAngle(this.upAxis, mn.id + t * 0.4);
      this.tmpM.compose(this.tmpP, this.tmpQ, this.one);
      mesh.setMatrixAt(i, this.tmpM);
    }
    this.mineMesh.count = nm;
    this.raftMesh.count = nr;
    this.raftMesh.visible = nr > 0;
    if (nr) this.raftMesh.instanceMatrix.needsUpdate = true;
    this.mineMesh.instanceMatrix.needsUpdate = true;

    // hàng trôi
    const lootSeen = new Set<number>();
    for (const L of state.loot) {
      lootSeen.add(L.id);
      let g = this.lootMeshes.get(L.id);
      if (!g) {
        g = makeLoot(L.kind);
        this.world.add(g);
        this.lootMeshes.set(L.id, g);
      }
      g.position.set(L.x, 0.35 + Math.sin(t * 2.4 + L.id) * 0.1, L.z);
      g.rotation.y = t * 0.3 + L.id;
      g.rotation.z = Math.sin(t * 1.8 + L.id) * 0.15;
      g.visible = L.age < BALANCE.cargo.floatSeconds - 3 || Math.floor(t * 6) % 2 === 0;
      if (Math.floor((t + L.id) * 2) !== Math.floor((t + L.id - dt) * 2)) this.sparks.spawn(L.x + (Math.random() - 0.5) * 0.4, 0.9, L.z + (Math.random() - 0.5) * 0.4, { vy: 0.6, life: 0.45, size: 0.16, grow: -0.3, color: 0xfff2b0 });
    }
    for (const [id, g] of this.lootMeshes)
      if (!lootSeen.has(id)) {
        this.world.remove(g);
        g.geometry.dispose();
        this.lootMeshes.delete(id);
      }

    this.wake.update(dt);
    this.sparks.update(dt);
    const p = this.me(state);
    const pv = this.ships.get(p.id);
    this.birds.update(t, dt, pv?.model.group.position.x ?? p.x, pv?.model.group.position.z ?? p.z);
    this.updateHappenings(state, dt);

    // góc bắn quanh tàu người chơi
    this.buildArcs(state);
    if (pv) {
      this.arcs.position.set(pv.model.group.position.x, 0, pv.model.group.position.z);
      this.arcs.rotation.y = pv.model.group.rotation.y;
    }
    this.arcs.visible = p.sinking === 0 && !state.over;
    // GDD: góc bắn chỉ hiện mờ khi có địch ở gần, góc nào sắp bắn thì sáng lên
    const near = state.ships.some((s) => s !== p && s.sinking === 0 && s.faction !== "player" && Math.hypot(s.x - p.x, s.z - p.z) < 16);
    // nền góc bắn luôn xanh nhạt (vàng pha trong không gian tuyến tính thành mảng xám); chỉ viền đổi vàng
    const rim = this.arcHint ? 0.5 + 0.18 * Math.sin(t * 6) : near ? 0.3 : 0;
    for (const wpn of p.weapons) this.arcLayer.set(wpn.hardpointId, wpn.hasTarget, rim, Math.min(1, dt * 8));
    this.guideLayer.update(this.guide, pv?.model.group.position ?? p, t, realDt);

    // camera theo tàu, nhìn trước theo hướng chạy, khoá theo lưới pixel để không rung hình
    const look = this.lookAt(pv?.model.group.position.x ?? p.x, pv?.model.group.position.z ?? p.z, p.a, p.v);
    this.camTarget.lerp(look, 1 - Math.exp(-(this.cine ? 5 : 3) * Math.max(dt, realDt * (this.cine || this.lowerPlayer || this.shiftK > 0.01 ? 1 : 0))));
    const tgt = this.camTarget.clone();
    const ca = tgt.dot(this.camR), cb = tgt.dot(this.camU), q = this.wpp;
    tgt.addScaledVector(this.camR, Math.round(ca / q) * q - ca).addScaledVector(this.camU, Math.round(cb / q) * q - cb);
    this.shake = Math.max(0, this.shake - realDt);
    if (this.shake > 0) tgt.addScaledVector(this.camR, Math.round((Math.random() * 4 - 2) * this.shake * 3) * q).addScaledVector(this.camU, Math.round((Math.random() * 4 - 2) * this.shake * 3) * q);
    this.camera.position.copy(tgt).add(CAM_OFF);
    this.camera.updateMatrixWorld();
    this.sun.position.copy(this.camTarget).add(SUN_OFF);
    this.sun.target.position.copy(this.camTarget);
    this.sun.target.updateMatrixWorld();

    // đồng phục cho nước và bọt (hoà sắc khoá theo lưới pixel thế giới)
    const sinP = -this.camF.y;
    if (this.water) {
      const u = this.water.material.uniforms;
      this.water.position.set(Math.round(this.camTarget.x), 0, Math.round(this.camTarget.z));
      u.uT!.value = t;
      (u.uCamR!.value as THREE.Vector3).copy(this.camR);
      (u.uCamU!.value as THREE.Vector3).copy(this.camU);
      u.uWpp!.value = this.wpp;
      u.uSinP!.value = sinP;
      // quầng sáng dưới tàu: xanh lơ cho tàu người chơi, đỏ cho tàu thù địch
      const S = u.uS!.value as THREE.Vector4[];
      let n = 0;
      for (const s of this.lastShips) {
        if (n >= S.length) break;
        if (s.sinking > 0 || s.hidden || s.ghost || s.faction === "monster") continue;
        S[n++]!.set(s.x, s.z, s.cls.radius * 1.9, s.faction === "player" ? 1 : -1);
      }
      u.uSN!.value = n;
    }
    this.space?.update(this.camTarget, t, sinP);
    if (this.hd) {
      for (const s of this.lastShips) {
        if (s.sinking > 0 || s.hidden || s.ghost || s.faction === "monster" || s.attach) continue;
        const P = this.ships.get(s.id)?.model.group.position ?? this.fighterObj.get(s.id)?.position;
        if (P) this.hd.halo(P.x, P.z, s.cls.radius * 2.15, s.faction === "player" ? PAL.glowAlly : s.faction === "merchant" || s.faction === "trader" ? 0xffb45a : PAL.glowFoe, s.id === p.id ? 0.62 : 0.55, t * 0.2 + s.id);
      }
      this.hd.update(dt, (x, y, z) => this.project(x, y, z), this.cssW, this.cssH, this.wpp);
      this.hd.flush(dt);
    }
    const su = this.sparks.material.uniforms;
    (su.uCamR!.value as THREE.Vector3).copy(this.camR);
    (su.uCamU!.value as THREE.Vector3).copy(this.camU);
    su.uWpp!.value = this.wpp;
    const wu = this.wake.material.uniforms;
    (wu.uCamR!.value as THREE.Vector3).copy(this.camR);
    (wu.uCamU!.value as THREE.Vector3).copy(this.camU);
    wu.uWpp!.value = this.wpp;

    this.fx.update(dt, this.camera, this.wpp, this.camR, this.camU);

    // độ sâu mặt nước theo dòng pixel (để dò viền vật thể chạm nước)
    const C = this.camera.position, f = this.camF, range = FAR - NEAR;
    const dist = (yc: number): number => -(C.y + this.camU.y * yc) / f.y;
    const d0 = dist(this.camera.bottom), d1 = dist(this.camera.top);
    if (this.px instanceof HDRenderer) {
      const H = this.px.haze;
      this.px.hazeSun = this.sun;
      H.look = this.base ? HAZE_BASE : HAZE_SEA;
      H.k = this.hazeK * (1 + 0.7 * (this.cine?.k ?? 0)); // boss ra mắt, đòn kết: tia sáng gắt hơn
      goboUniforms.uGoK.value = this.hazeK > 0 ? (this.base ? 0.7 : 0.35) : 0;
      this.hd?.lamps(H.glows);
      this.motes?.update(this.base && this.px.pace.haze ? this.hazeK * 11 : 0, this.camTarget, HZ.dust, this.renderer.getPixelRatio());
      H.place(this.camera, this.camR, this.camU, this.camF, this.sun, SUN_OFF, HZ.warm, HZ.cool, HZ.mist, t);
    }
    this.renderer.info.reset();
    const noLine: THREE.Object3D[] = this.water ? [this.water, this.wake.mesh, this.sparks.mesh] : [this.wake.mesh, this.sparks.mesh];
    for (const v of this.ships.values()) if (v.ghost) noLine.push(v.model.group);
    this.px.render(this.scene, this.overlay, this.camera, noLine, {
      a: (d0 - NEAR) / range,
      b: (d1 - d0) / range,
      range,
      sinPitch: sinP,
    });
  }

  railFx(x: number, z: number, a: number, len: number, hit: boolean): void {
    this.foeFx.rail(x, z, a, len, hit);
  }

  boltFx(x: number, z: number, r: number): void {
    this.foeFx.bolt(x, z, r);
  }

  /** Hạt vàng (mua chuộc), hạt xanh (tia kéo giật hàng, ảo ảnh tan). */
  burst(x: number, z: number, n: number, color: number): void {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, v = 1.5 + Math.random() * 3.5;
      this.sparks.spawn(x, HOVER + 0.6, z, { vx: Math.cos(a) * v, vy: 1 + Math.random() * 2, vz: Math.sin(a) * v, life: 0.6, size: 0.22, grow: -0.25, color });
    }
  }

  ghostFx(x: number, z: number, big: boolean): void {
    this.foeFx.ghost(x, z, big);
  }

  /** Trúng thân tàu: mảnh gỗ văng (chí mạng văng nhiều hơn). */
  hitFx(x: number, z: number, crit: boolean, byPlayer: boolean): void {
    if (this.hd) return this.hd.hit(x, 0.9, z, crit, byPlayer);
    this.sparks.splinters(x, 0.9, z, crit ? 12 : 7, CHIPS);
    // chớp lửa nhỏ, sắc nét tại điểm trúng (thay cho đám khói lớn che mất tàu)
    const col = byPlayer ? 0xbff8ff : 0xff5a7a;
    for (let k = 0; k < (crit ? 9 : 5); k++) {
      const a = Math.random() * Math.PI * 2, sp = 3 + Math.random() * 3;
      this.sparks.spawn(x, 0.9, z, { vx: Math.cos(a) * sp, vy: 1 + Math.random() * 2, vz: Math.sin(a) * sp, life: 0.16 + Math.random() * 0.08, size: 0.16, grow: -0.4, color: col });
    }
  }

  /** Bụi sao toả ra từ một điểm (cá voi sao phun, quái trồi lên). */
  stardust(x: number, y: number, z: number, n: number, color: number): void {
    for (let k = 0; k < n; k++) {
      const a = Math.random() * Math.PI * 2, sp = 0.6 + Math.random() * 1.8;
      this.sparks.spawn(x, y, z, { vx: Math.cos(a) * sp, vy: 1.2 + Math.random() * 2.2, vz: Math.sin(a) * sp, life: 0.6 + Math.random() * 0.5, size: 0.14, grow: -0.12, grav: 2.5, color: Math.random() < 0.3 ? 0xffffff : color });
    }
  }

  /** Đạn trượt tan thành tia lửa nhỏ giữa không gian (thay bọt nước bắn tung). */
  fizzle(x: number, z: number, ally = true): void {
    const col = ally ? PAL.plasma : 0xff4a7a;
    for (let k = 0; k < 7; k++) {
      const a = Math.random() * Math.PI * 2, sp = 1 + Math.random() * 2.2;
      this.sparks.spawn(x, 0.9 + HOVER * 0.5, z, { vx: Math.cos(a) * sp, vy: 0.4 + Math.random(), vz: Math.sin(a) * sp, life: 0.22 + Math.random() * 0.15, size: 0.13, grow: -0.3, color: k % 3 === 0 ? 0xffffff : col });
    }
  }

  /** Chớp plasma ở đầu nòng sau phát bắn (không gian: không có khói), màu theo phe. */
  muzzleSmoke(x: number, z: number, a: number, ally = true): void {
    if (this.hd) return this.hd.muzzle(x, 0.4 + HOVER, z, a, ally);
    const col = ally ? 0xbff8ff : 0xff7a9a;
    for (let k = 0; k < 4; k++) {
      const sp = 1.6 + k * 0.7;
      this.sparks.spawn(x + Math.sin(a) * 0.4, 0.75 + HOVER, z + Math.cos(a) * 0.4, {
        vx: Math.sin(a) * sp + (Math.random() - 0.5) * 0.8, vy: 0.1, vz: Math.cos(a) * sp + (Math.random() - 0.5) * 0.8,
        life: 0.14 + k * 0.03, size: 0.18 - k * 0.02, grow: -0.6, color: col,
      });
    }
  }

  /** Vòng loang trên mặt biển: nổ lan, xúc tu đập, đào xong kho báu. */
  pulse(x: number, z: number, r: number, color: number, life = 0.6): void {
    if (this.hd) return this.hd.ring(x, z, r, color, life);
    const mesh = flat(new THREE.RingGeometry(0.82, 1, 40), color);
    this.overlay.add(mesh);
    this.pulses.push({ mesh, x, z, r, t: 0, life });
    while (this.pulses.length > 12) {
      const P = this.pulses.shift()!;
      this.overlay.remove(P.mesh);
      P.mesh.geometry.dispose();
      P.mesh.material.dispose();
    }
  }

  /** Vùng đỏ báo trước, cá voi và sóng lớn, Vực Thẳm, dấu X kho báu. */
  private updateHappenings(state: GameState, dt: number): void {
    const t = this.t;
    this.tele.update(state.telegraphs, t);
    // vòng loang
    for (let i = this.pulses.length - 1; i >= 0; i--) {
      const P = this.pulses[i]!;
      P.t += dt;
      const k = P.t / P.life;
      if (k >= 1) {
        this.overlay.remove(P.mesh);
        P.mesh.geometry.dispose();
        P.mesh.material.dispose();
        this.pulses.splice(i, 1);
        continue;
      }
      P.mesh.visible = true;
      P.mesh.position.set(P.x, 0.07, P.z);
      P.mesh.scale.setScalar(P.r * (0.35 + 0.65 * Math.sqrt(k)));
      P.mesh.material.opacity = 0.8 * (1 - k);
    }

    const u = this.water?.material.uniforms;
    // cá voi: trồi lên trong lúc cảnh báo, phun nước, rồi lặn chổng đuôi khi sóng lan ra
    const W = state.happen.whale;
    const wg = this.whale.group;
    let whaleShadow = 0, wave = 0;
    if (W && (W.phase === "warn" || (W.phase === "wave" && this.whaleT < 2.8))) {
      if (!wg.visible) {
        wg.visible = true;
        this.whaleT = 0;
        this.whaleSpout = false;
        this.whaleFace = Math.atan2(state.player.x - W.x, state.player.z - W.z) + Math.PI / 2;
      }
      wg.position.x = W.x;
      wg.position.z = W.z;
      wg.rotation.y = this.whaleFace;
      if (W.phase === "warn") {
        const k = 1 - Math.max(0, W.t) / BALANCE.events.whaleWarn;
        const e = k * k * (3 - 2 * k);
        wg.position.y = -1.7 + 1.35 * e;
        wg.rotation.x = -0.08 * e;
        whaleShadow = Math.min(1, k * 2.2);
        if (!this.whaleSpout && k > 0.55) {
          this.whaleSpout = true;
          this.stardust(W.x + Math.sin(this.whaleFace) * 1.1, 1.4, W.z + Math.cos(this.whaleFace) * 1.1, 18, PAL.plasmaHot);
        }
      } else {
        this.whaleT += dt;
        const d = Math.min(1, this.whaleT / 1.3);
        wg.position.y = -0.35 - this.whaleT * 0.75;
        wg.rotation.x = 0.95 * d;
        whaleShadow = Math.max(0, 1 - this.whaleT);
      }
      this.whale.tail.rotation.x = Math.sin(t * 2.4) * 0.25 - (W.phase === "wave" ? 0.5 : 0);
    } else if (wg.visible) wg.visible = false;
    if (W && W.phase === "wave") wave = Math.max(0, 1 - W.r / BALANCE.events.waveMaxRadius) * 1.1;
    if (u) {
      (u.uWhale!.value as THREE.Vector4).set(W?.x ?? 0, W?.z ?? 0, whaleShadow, 0);
      (u.uWave!.value as THREE.Vector4).set(W?.x ?? 0, W?.z ?? 0, W?.r ?? 0, wave);
    }

    // Vực Thẳm của Kraken: hiện dần khi mở, mờ đi sau khi Kraken chết
    const K = state.happen.kraken;
    const lairOn = !!K && K.phase >= 1 && K.phase < 4;
    this.lairK += ((lairOn ? 1 : 0) - this.lairK) * Math.min(1, dt * (lairOn ? 0.6 : 0.35));
    if (u) {
      (u.uLair!.value as THREE.Vector4).set(K?.x ?? 0, K?.z ?? 0, BALANCE.kraken.vortexRadius * 0.75, this.lairK);
      u.uVortex!.value = K?.vortex ?? 0;
    }

    // kho báu bí mật: dấu X trên bãi đá, vòng vàng đầy dần khi đào
    const TR = state.happen.treasure;
    this.treasure.visible = !!TR;
    this.digRing.visible = this.digFill.visible = !!TR && !this.hd;
    if (TR && this.hd) {
      const k = Math.min(1, TR.dig / BALANCE.events.digSeconds), R = BALANCE.events.digRadius;
      this.hd.groundRing(TR.x, TR.z, R, 0xffd166, 0.55 + 0.25 * Math.sin(t * 4));
      if (k > 0) this.hd.batch.add(0, SPR.cloud, TR.x, 0.3, TR.z, R * k, R * k, 0xffd166, 1, 1, 0.3, 2);
    }
    if (TR) {
      this.treasure.position.set(TR.x, 0.24, TR.z);
      const k = Math.min(1, TR.dig / BALANCE.events.digSeconds);
      const R = BALANCE.events.digRadius;
      this.digRing.position.set(TR.x, 0.3, TR.z);
      this.digRing.scale.setScalar(R);
      this.digRing.material.opacity = 0.35 + 0.25 * Math.sin(t * 4);
      this.digFill.position.set(TR.x, 0.29, TR.z);
      this.digFill.scale.setScalar(Math.max(0.01, R * k));
      this.digFill.material.opacity = k > 0 ? 0.3 : 0;
    }
  }

  private setSky(k: number): void {
    let i = 0;
    const S = HD ? SKY_HD : SKY;
    while (i < S.length - 2 && k > S[i + 1]![0]) i++;
    const a = S[i]!, b = S[i + 1]!;
    const f = Math.min(1, Math.max(0, (k - a[0]) / (b[0] - a[0])));
    this.sun.color.setHex(a[1]).lerp(this.skyCol.setHex(b[1]), f);
    this.sun.intensity = a[2] + (b[2] - a[2]) * f;
    this.hemi.intensity = a[3] + (b[3] - a[3]) * f;
    if (HD) {
      this.sun.color.multiply(this.tintCol.setHex(this.tone.sun));
      this.hemi.color.setHex(this.tone.sky);
      this.hemi.groundColor.setHex(this.tone.mist);
      this.scene.environmentIntensity = 0.75 - 0.2 * smooth(0.62, 1, k);
    }
    const night = smooth(0.62, 1, k);
    glowUniforms.uGlowMix.value = smooth(0.55, 0.8, k);
    glowUniforms.uGlow.value = 0.25 + 1.25 * smooth(0.6, 0.95, k);
    if (this.water) {
      const u = this.water.material.uniforms;
      u.uNight!.value = night;
      (u.uTint!.value as THREE.Color).setHex(a[4]).lerp(this.tintCol.setHex(b[4]), f);
    }
    this.wake.material.uniforms.uNight!.value = night;
    this.sparks.material.uniforms.uNight!.value = night;
    (this.scene.background as THREE.Color).setHex(this.deepCol).lerp(this.skyCol.setHex(0x101a3e), night);
  }

  /** Số draw call của khung vừa vẽ (để kiểm tra ngân sách hiệu năng). */
  get drawCalls(): number {
    return this.renderer.info.render.calls;
  }

  /** Độ phân giải game đang giữ được so với mức đủ nét (0..1), sau khi pace.ts tự hạ cho mượt. */
  get sharp(): number {
    return this.px instanceof HDRenderer ? this.px.pace.scale : 1;
  }

  /** Còn vẽ sương và tia sáng không (máy chậm thì pace.ts đã tắt). */
  get foggy(): boolean {
    return this.px instanceof HDRenderer && this.px.pace.haze && !this.px.pace.lite;
  }
}

function angLerp(a: number, b: number): number {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}
