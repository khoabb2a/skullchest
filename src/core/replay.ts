import { BALANCE } from "../data/balance";
import { stageById } from "../data/stages";
import { chooseCard } from "./cards";
import { createGame, endRun, step } from "./game";
import { buyOffer, robTrader } from "./happen";
import { useUltimate } from "./ultimate";
import { giveUp, reviveNow } from "./stage";
import type { GameState, Loadout, PlayerInput, SkillId } from "./state";
import { emptyInput } from "./state";

// Nhật ký đầu vào (GDD v2, phần kiến trúc): một màn = seed + cấu hình tàu + chuỗi đầu vào theo bước + hành động
// ngoài bước (chọn thẻ, mua, cướp). Lõi chạy bước cố định và RNG có seed, nên chạy lại nhật ký ra đúng trận cũ.
// Sau này máy chủ chạy lại nhật ký để xác nhận kết quả bảng xếp hạng, đấu trường (chống gian lận).

/** Đầu vào làm tròn tới 1/256 để ghi gọn và chạy lại khớp từng bit. */
export function quantize(i: PlayerInput): PlayerInput {
  const q = (v: number): number => Math.round(v * 256) / 256;
  return {
    throttle: q(i.throttle),
    turn: q(i.turn),
    target: i.target ? { x: q(i.target.x), z: q(i.target.z) } : null,
    move: i.move ? { x: q(i.move.x), z: q(i.move.z) } : null,
    skills: [...i.skills],
    focusId: i.focusId,
  };
}

/** Một khung đầu vào: chỉ ghi khi khác khung trước (s = số bước). */
interface Frame {
  s: number;
  i: PlayerInput;
  /** Đầu vào của đồng đội (chơi chung). */
  j?: PlayerInput;
}

export interface ReplayAction {
  s: number;
  a: "card" | "buy" | "rob" | "quit" | "ult" | "revive" | "giveUp";
  i?: number;
}

export interface ReplayLog {
  v: 1;
  seed: number;
  stage: string | null;
  loadout: Loadout;
  /** Chơi chung: cấu hình tàu đồng đội. */
  ally?: Loadout;
  frames: Frame[];
  actions: ReplayAction[];
  steps: number;
  hash: string;
}

const same = (a: PlayerInput, b: PlayerInput): boolean => JSON.stringify(a) === JSON.stringify(b);

export class Recorder {
  readonly log: ReplayLog;
  private last: PlayerInput = emptyInput();
  private lastJ: PlayerInput = emptyInput();
  steps = 0;

  constructor(seed: number, stage: string | null, loadout: Loadout, ally?: Loadout) {
    this.log = { v: 1, seed, stage, loadout: structuredClone(loadout), frames: [], actions: [], steps: 0, hash: "" };
    if (ally) this.log.ally = structuredClone(ally);
  }

  /** Ghi đầu vào của bước sắp chạy (đã làm tròn; j là đầu vào đồng đội khi chơi chung) rồi tăng đếm bước. */
  input(i: PlayerInput, j?: PlayerInput): void {
    const jd = !!j && !same(j, this.lastJ);
    if (!same(i, this.last) || i.skills.length || jd) {
      this.log.frames.push(j ? { s: this.steps, i, j } : { s: this.steps, i });
      this.last = i;
      if (j) this.lastJ = j;
    }
    this.steps++;
  }

  /** Hành động ngoài bước (xảy ra giữa bước steps−1 và steps). */
  action(a: ReplayAction["a"], i?: number): void {
    this.log.actions.push({ s: this.steps, a, i });
  }

  finish(state: GameState): ReplayLog {
    this.log.steps = this.steps;
    this.log.hash = stateHash(state);
    return this.log;
  }
}

/** Dấu vân tay của trận: vị trí, máu, thời gian, thống kê, kết quả màn. */
export function stateHash(s: GameState): string {
  const p = s.player;
  const parts = [s.t.toFixed(4), p.x.toFixed(4), p.z.toFixed(4), p.hp.toFixed(3), s.level, s.xp, s.cargo.join(""), JSON.stringify(s.stats), s.stage?.result ?? "", s.stage?.progress ?? 0, s.ships.length];
  let h = 2166136261;
  for (const ch of parts.join("|")) {
    h ^= ch.charCodeAt(0);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h.toString(16).padStart(8, "0");
}

function doAction(st: GameState, A: ReplayAction): void {
  if (A.a === "card") chooseCard(st, A.i ?? 0);
  else if (A.a === "buy") buyOffer(st, A.i ?? 0);
  else if (A.a === "rob") robTrader(st);
  else if (A.a === "ult") useUltimate(st, A.i === 1);
  else if (A.a === "revive") reviveNow(st);
  else if (A.a === "giveUp") giveUp(st);
  else endRun(st);
}

/** Chạy lại một nhật ký từng bước: máy kiểm dùng qua replay(), xưởng phim (tools/film.mjs) vẽ từng khung. */
export class Playback {
  readonly state: GameState;
  private s = 0;
  private fi = 0;
  private ai = 0;
  private cur: PlayerInput = emptyInput();
  private curJ: PlayerInput = emptyInput();

  constructor(private readonly log: ReplayLog) {
    const stage = log.stage ? stageById(log.stage) : undefined;
    this.state = createGame({ seed: log.seed, loadout: structuredClone(log.loadout), stage, ally: log.ally ? structuredClone(log.ally) : undefined });
  }

  /** Chạy một bước. Hết nhật ký thì làm nốt các hành động cuối rồi trả về false. */
  next(): boolean {
    const { log, state: st } = this, end = this.s >= log.steps;
    while (this.ai < log.actions.length && (end || log.actions[this.ai]!.s <= this.s)) doAction(st, log.actions[this.ai++]!);
    if (end) return false;
    let inp: PlayerInput;
    if (this.fi < log.frames.length && log.frames[this.fi]!.s === this.s) {
      const F = log.frames[this.fi++]!;
      inp = this.cur = F.i;
      if (F.j) this.curJ = F.j;
    } else inp = { ...this.cur, skills: [] as SkillId[] };
    step(st, structuredClone(inp), BALANCE.fixedDt, log.ally ? structuredClone(this.curJ) : null);
    this.s++;
    return true;
  }
}

/** Chạy lại một nhật ký từ đầu; trả về trạng thái cuối (so stateHash với log.hash). */
export function replay(log: ReplayLog): GameState {
  const p = new Playback(log);
  while (p.next());
  return p.state;
}
