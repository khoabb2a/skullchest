import { createGame, step } from "../core/game";
import { chooseCard } from "../core/cards";
import { loadoutFromProfile, newProfile } from "../core/profile";
import { emptyInput, type GameState, type PlayerInput } from "../core/state";
import { BALANCE } from "../data/balance";
import { stageById } from "../data/stages";

// Đo máy (Cài đặt): dựng một trận đông (sáu địch chương 6 cùng lúc, đủ drone), tàu tự lượn vòng khoảng 11 giây, đếm khung hình thật.
// Trận đo cố định hạt giống nên hai máy đo cùng một cảnh, so được với nhau.

const WARM = 2.5, RUN = 9, LEAD = 9;

export interface BenchResult {
  fps: number;
  /** Khung/giây của 1% khung chậm nhất, khung dài nhất (ms). */
  low: number;
  worst: number;
}

export class Bench {
  t = 0;
  private readonly ms: number[] = [];

  /** Thêm một khung (giây thật). Trả về true khi đã đo đủ. */
  push(sec: number): boolean {
    this.t += Math.min(sec, 0.5);
    if (this.t > WARM) this.ms.push(sec * 1000);
    return this.t >= WARM + RUN;
  }

  get left(): number {
    return Math.max(0, Math.ceil(WARM + RUN - this.t));
  }

  result(): BenchResult {
    const a = [...this.ms].sort((x, y) => y - x), n = Math.max(1, a.length), sum = a.reduce((x, y) => x + y, 0) || 1, k = Math.max(1, Math.round(n / 100));
    const slow = a.slice(0, k).reduce((x, y) => x + y, 0) / k;
    return { fps: (n * 1000) / sum, low: 1000 / (slow || 1), worst: a[0] ?? 0 };
  }
}

/** Lượn quanh tàu địch gần nhất để cả hai bên cùng nổ súng. */
function benchInput(st: GameState): PlayerInput {
  const p = st.player;
  let foe = null, bd = Infinity;
  for (const s of st.ships) {
    const d = Math.hypot(s.x - p.x, s.z - p.z);
    if (s !== p && s.sinking === 0 && !s.hidden && s.faction === "navy" && d < bd) (bd = d), (foe = s);
  }
  const i = emptyInput(), c = foe ?? { x: 0, z: 0 }, dx = p.x - c.x, dz = p.z - c.z, L = Math.hypot(dx, dz) || 1, pull = Math.max(-1, Math.min(1, (L - 7) / 5));
  const mx = -dz / L - (dx / L) * pull, mz = dx / L - (dz / L) * pull, M = Math.hypot(mx, mz) || 1;
  i.move = { x: mx / M, z: mz / M };
  return i;
}

/** Một bước của trận đo: tàu không chết, tự chọn thẻ đầu. */
export function benchStep(st: GameState): void {
  if (st.choice) chooseCard(st, 0);
  st.player.invuln = 9;
  step(st, benchInput(st), BALANCE.fixedDt);
}

export function benchState(): GameState {
  const p = newProfile();
  p.ships.frigate = { level: 8, branch: "a" };
  p.ship = "frigate";
  const L = loadoutFromProfile(p);
  L.mods.reload += 0.8;
  L.drones = 3;
  const def = stageById("6-6")!;
  const st = createGame({ seed: 77, loadout: L, stage: { ...def, time: 9999, waveDelay: 1, waves: [["navy_captain", "siege", "chainer", "hooker", "arc_frigate", "bomber"]], goal: 1, foePower: 4000 } });
  // chạy trước cho địch kéo tới gần rồi mới vẽ
  for (let i = 0; i < LEAD / BALANCE.fixedDt; i++) benchStep(st);
  return st;
}

/** Tên card đồ họa viết gọn: trình duyệt gói nó trong nhiều kiểu "ANGLE (hãng, tên, phiên bản)". */
export function gpuName(raw: string): string {
  const a = /^ANGLE \((.*)\)$/.exec(raw);
  let s = a ? a[1]! : raw;
  const vk = /Vulkan [\d.]+ \((.+?)(?: \(0x[\da-f]+\))?\)(?:,|$)/i.exec(s);
  if (vk) s = vk[1]!;
  else if (a) s = s.split(", ")[1] ?? s;
  return s.replace(/^ANGLE Metal Renderer: /, "").replace(/ \(0x[\da-f]+\).*$/i, "").replace(/ Direct3D.*$/, "").trim().slice(0, 32) || "?";
}

export function deviceName(gl: WebGLRenderingContext | WebGL2RenderingContext): { gpu: string; os: string } {
  const x = gl.getExtension("WEBGL_debug_renderer_info");
  const gpu = gpuName(String((x && gl.getParameter(x.UNMASKED_RENDERER_WEBGL)) || gl.getParameter(gl.RENDERER) || "?"));
  const ua = navigator.userAgent, ios = /(?:iPhone|CPU) OS ([\d_]+)/.exec(ua)?.[1];
  return { gpu, os: ios ? `iOS ${ios.replace(/_/g, ".")}` : (/Android [\d.]+/.exec(ua)?.[0] ?? /Windows|Mac OS X|Linux/.exec(ua)?.[0] ?? "?") };
}
