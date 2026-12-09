import type { PlayerInput, SkillId } from "../core/state";

// Gộp bàn phím, chuột và cảm ứng thành một PlayerInput cho lõi.
// - Cảm ứng: cần lái ảo nổi ở nửa trái màn hình (chạm chỗ nào, cần hiện ở đó). Kéo về hướng nào trên màn
//   hình, tàu quay mũi về hướng đó; kéo càng xa càng nhanh; kéo quá tầm thì gốc cần trượt theo ngón tay.
//   Nửa phải: chạm nhanh vào tàu địch để đánh dấu mục tiêu (nút kỹ năng nằm ở đó).
// - Bàn phím: WASD / mũi tên lái theo hướng màn hình (W = lên trên), bấm hai phím để đi chéo.
// - Chuột: giữ trên mặt biển để lái tới điểm đó; bấm nhanh vào tàu địch để đánh dấu.

export interface InputDeps {
  canvas: HTMLElement;
  screenToWorld(px: number, py: number): { x: number; z: number } | null;
  /** Hướng trên màn hình (dx sang phải, dy xuống dưới) → hướng đơn vị trên mặt biển. */
  screenDirToWorld(dx: number, dy: number): { x: number; z: number };
  pickShip(px: number, py: number): number | null;
  onFirstGesture(): void;
}

/** Tầm kéo tối đa của núm (px CSS). */
const JOY_R = 52;
/** Vùng chết (tỉ lệ tầm kéo): chạm nhẹ không làm tàu chạy. */
const DEAD = 0.16;
/** Chạm nhanh: dưới thời gian và quãng kéo này thì coi là chạm để chọn mục tiêu. */
const TAP_MS = 220;
const TAP_PX = 12;

interface Press {
  id: number;
  x0: number;
  y0: number;
  t0: number;
  x: number;
  y: number;
}

export class InputManager {
  private keys = new Set<string>();
  private mouse: Press | null = null;
  private joy: Press | null = null;
  private taps = new Map<number, Press>();
  private skillQueue: SkillId[] = [];
  /** Kỹ năng riêng của tàu đang lái (phím cách / số 1). */
  signature: SkillId = "focusVolley";
  private focusQueue: number | null = null;
  private root: HTMLDivElement;
  private knob: HTMLDivElement;
  private usedJoy = false;
  /** Hướng phím đang áp dụng, và lúc bắt đầu nhả một phím của cặp chéo. */
  private kDir = { x: 0, y: 0 };
  private kHold = 0;
  /** Máy cảm ứng (con trỏ chính là ngón tay): hiện sẵn cần lái mờ ở góc trái dưới. */
  readonly touchUI = matchMedia("(pointer: coarse)").matches;
  /** Đang chọn thẻ lên cấp: phím số dùng để chọn thẻ, không kích kỹ năng. */
  cardKeys = false;

  constructor(private deps: InputDeps) {
    addEventListener("keydown", (e) => {
      const k = e.key.toLowerCase();
      this.keys.add(k);
      if (k === " " || (k === "1" && !this.cardKeys)) this.skill(this.signature);
      if (k === "q" || (k === "2" && !this.cardKeys)) this.skill("windSurge");
      if (k === "e" || (k === "3" && !this.cardKeys)) this.skill("patch");
      if (k === " " || k.startsWith("arrow")) e.preventDefault();
    });
    addEventListener("keyup", (e) => this.keys.delete(e.key.toLowerCase()));
    addEventListener("blur", () => this.clear());

    // cần lái ảo: phần hình nằm trong HUD (chỉ hiện khi đang chơi), không nhận sự kiện
    this.root = document.createElement("div");
    this.root.id = "joy";
    this.root.innerHTML = `<div class="jb"></div><div class="jk"></div><div class="jh">Kéo để lái</div>`;
    this.knob = this.root.querySelector(".jk") as HTMLDivElement;
    document.getElementById("hud")?.appendChild(this.root);
    this.rest();

    const c = deps.canvas;
    c.addEventListener("pointerdown", (e) => {
      deps.onFirstGesture();
      const p: Press = { id: e.pointerId, x0: e.clientX, y0: e.clientY, t0: performance.now(), x: e.clientX, y: e.clientY };
      if (e.pointerType === "mouse") {
        this.mouse = p;
        return;
      }
      if (!this.joy && e.clientX < innerWidth * 0.5) {
        this.joy = p;
        this.drawJoy();
      } else this.taps.set(e.pointerId, p);
    });
    addEventListener("pointermove", (e) => {
      const p = this.find(e.pointerId);
      if (!p) return;
      p.x = e.clientX;
      p.y = e.clientY;
      if (p === this.joy) this.drawJoy();
    });
    const up = (e: PointerEvent): void => {
      const p = this.find(e.pointerId);
      if (!p) return;
      if (p === this.mouse) this.mouse = null;
      else if (p === this.joy) {
        this.joy = null;
        this.rest();
      } else this.taps.delete(e.pointerId);
      // chạm nhanh, không kéo: thử đánh dấu tàu địch
      if (e.type === "pointerup" && performance.now() - p.t0 < TAP_MS && Math.hypot(e.clientX - p.x0, e.clientY - p.y0) < TAP_PX) {
        const id = deps.pickShip(e.clientX, e.clientY);
        if (id !== null) this.focusQueue = id;
      }
    };
    addEventListener("pointerup", up);
    addEventListener("pointercancel", up);
  }

  private find(id: number): Press | null {
    if (this.mouse?.id === id) return this.mouse;
    if (this.joy?.id === id) return this.joy;
    return this.taps.get(id) ?? null;
  }

  /** Vector cần lái theo màn hình, độ dài 0..1. Kéo quá tầm thì gốc cần trượt theo ngón tay. */
  private joyVec(): { x: number; y: number; m: number } | null {
    const j = this.joy;
    if (!j) return null;
    let dx = j.x - j.x0, dy = j.y - j.y0;
    const L = Math.hypot(dx, dy);
    const lim = JOY_R * 1.4;
    if (L > lim) {
      j.x0 += (dx * (L - lim)) / L;
      j.y0 += (dy * (L - lim)) / L;
      dx = j.x - j.x0;
      dy = j.y - j.y0;
    }
    const m = Math.min(1, Math.hypot(dx, dy) / JOY_R);
    return { x: dx, y: dy, m };
  }

  private drawJoy(): void {
    const v = this.joyVec();
    const j = this.joy;
    if (!v || !j) return;
    this.root.className = "on";
    this.root.style.left = `${j.x0}px`;
    this.root.style.top = `${j.y0}px`;
    const L = Math.hypot(v.x, v.y) || 1;
    const k = Math.min(L, JOY_R) / L;
    this.knob.style.transform = `translate(${v.x * k}px, ${v.y * k}px)`;
  }

  /** Cần lái về chỗ nghỉ: hiện mờ ở góc trái dưới trên máy cảm ứng, ẩn trên máy tính. */
  private rest(): void {
    this.root.className = this.touchUI ? (this.usedJoy ? "rest" : "rest hint") : "";
    this.root.style.left = this.root.style.top = "";
    this.knob.style.transform = "";
  }

  /**
   * Nhả hai phím chéo gần như cùng lúc thì phím nhả sau vẫn còn giữ thêm vài mili giây; nếu áp dụng ngay,
   * tàu kịp bẻ lệch về hướng của phím đó. Chờ 90 ms trước khi đổi từ hướng chéo sang hướng thẳng.
   */
  private keyDir(kx: number, ky: number): { x: number; y: number } {
    const d = this.kDir;
    if (kx === d.x && ky === d.y) {
      this.kHold = 0;
      return d;
    }
    const wasDiag = d.x !== 0 && d.y !== 0;
    const nowAxis = (kx === 0) !== (ky === 0);
    if (wasDiag && nowAxis && (kx === d.x || ky === d.y)) {
      const now = performance.now();
      if (!this.kHold) this.kHold = now;
      if (now - this.kHold < 90) return d;
    }
    this.kHold = 0;
    this.kDir = { x: kx, y: ky };
    return this.kDir;
  }

  skill(s: SkillId): void {
    if (!this.skillQueue.includes(s)) this.skillQueue.push(s);
  }

  /** Lấy input cho một bước mô phỏng. Kỹ năng và đánh dấu chỉ gửi một lần. */
  read(): PlayerInput {
    const k = this.keys;
    let move: PlayerInput["move"] = null;
    let target: PlayerInput["target"] = null;
    const jv = this.joyVec();
    if (jv && jv.m > DEAD) {
      const w = this.deps.screenDirToWorld(jv.x, jv.y);
      const m = (jv.m - DEAD) / (1 - DEAD);
      move = { x: w.x * m, z: w.z * m };
      this.usedJoy = true;
    } else {
      const kx = (k.has("d") || k.has("arrowright") ? 1 : 0) - (k.has("a") || k.has("arrowleft") ? 1 : 0);
      const ky = (k.has("s") || k.has("arrowdown") ? 1 : 0) - (k.has("w") || k.has("arrowup") ? 1 : 0);
      const dir = this.keyDir(kx, ky);
      if (dir.x || dir.y) move = this.deps.screenDirToWorld(dir.x, dir.y);
      else if (this.mouse && performance.now() - this.mouse.t0 > 120) target = this.deps.screenToWorld(this.mouse.x, this.mouse.y);
    }
    const input: PlayerInput = { throttle: 0, turn: 0, target, move, skills: this.skillQueue, focusId: this.focusQueue };
    this.skillQueue = [];
    this.focusQueue = null;
    return input;
  }

  clear(): void {
    this.keys.clear();
    this.kDir = { x: 0, y: 0 };
    this.kHold = 0;
    this.mouse = null;
    this.joy = null;
    this.taps.clear();
    this.skillQueue = [];
    this.rest();
  }
}
