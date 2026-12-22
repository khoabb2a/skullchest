import { emptyInput, type Loadout, type PlayerInput } from "../core/state";

// Chơi chung hai người qua mạng theo kiểu lockstep: hai máy chạy cùng một mô phỏng tất định (cùng seed, cùng cấu hình
// hai tàu), chỉ gửi đầu vào. Đầu vào của bước t được hẹn trước DELAY bước và gửi theo lô; một bước chỉ chạy khi đã có
// đầu vào của cả hai máy. Hành động ngoài bước (chọn thẻ, tuyệt kỹ...) đi kèm lô đầu vào của đúng bước nó được hẹn,
// nên hai máy áp dụng cùng lúc. Vài giây so dấu vân tay trạng thái một lần để phát hiện lệch.
// Kênh: Supabase Realtime (broadcast); không nối được thì dùng BroadcastChannel (hai tab cùng máy, để thử).

export type Role = "host" | "guest";

export interface CoopAct {
  who: Role;
  a: "card" | "ult" | "buy" | "rob" | "quit" | "revive" | "giveUp";
  i?: number;
}

export type CoopMsg =
  | { t: "hello"; from: Role; name: string; loadout: Loadout }
  | { t: "start"; seed: number; stage: string; host: Loadout; guest: Loadout }
  | { t: "in"; from: Role; list: [number, PlayerInput][]; acts: [number, CoopAct][] }
  | { t: "hash"; from: Role; tick: number; h: string }
  | { t: "bye"; from: Role };

export interface Transport {
  readonly kind: "online" | "local";
  send(m: CoopMsg): void;
  onMessage(cb: (m: CoopMsg) => void): void;
  close(): void;
}

class LocalTransport implements Transport {
  readonly kind = "local" as const;
  private bc: BroadcastChannel;
  constructor(room: string) {
    this.bc = new BroadcastChannel(`rdl-coop-${room}`);
  }
  send(m: CoopMsg): void {
    this.bc.postMessage(m);
  }
  onMessage(cb: (m: CoopMsg) => void): void {
    this.bc.onmessage = (e) => cb(e.data as CoopMsg);
  }
  close(): void {
    this.bc.close();
  }
}

const env: Record<string, string | undefined> = (import.meta as unknown as { env?: Record<string, string | undefined> }).env ?? {};
const SB_URL = env.VITE_SUPABASE_URL ?? "https://conuowirffpxtbthcvpl.supabase.co";
const SB_KEY = env.VITE_SUPABASE_KEY ?? "sb_publishable_zomLzMGVHNHqfl-fNbNAoA_s8CSuY2w";

/** Mở kênh phòng: thử Supabase Realtime (tối đa 5 giây), không được thì dùng kênh trong máy. */
export async function openTransport(room: string, preferLocal = false): Promise<Transport> {
  if (!preferLocal)
    try {
      const { createClient } = await import("@supabase/supabase-js");
      const sb = createClient(SB_URL, SB_KEY, { auth: { persistSession: false }, realtime: { params: { eventsPerSecond: 30 } } });
      const ch = sb.channel(`rdl-coop-${room}`, { config: { broadcast: { self: false, ack: false } } });
      let cb: (m: CoopMsg) => void = () => {};
      ch.on("broadcast", { event: "m" }, ({ payload }) => cb(payload as CoopMsg));
      const ok = await new Promise<boolean>((res) => {
        const t = setTimeout(() => res(false), 5000);
        ch.subscribe((status) => {
          if (status === "SUBSCRIBED") {
            clearTimeout(t);
            res(true);
          } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
            clearTimeout(t);
            res(false);
          }
        });
      });
      if (ok)
        return {
          kind: "online",
          send: (m) => void ch.send({ type: "broadcast", event: "m", payload: m }),
          onMessage: (f) => (cb = f),
          close: () => void sb.removeChannel(ch),
        };
      void sb.removeChannel(ch);
    } catch {
      /* không có mạng hoặc máy chủ: dùng kênh trong máy */
    }
  return new LocalTransport(room);
}

/** Mã phòng 4 chữ cái dễ đọc. */
export function roomCode(): string {
  const A = "ABCDEFGHJKLMNPQRSTUVWXYZ";
  return Array.from({ length: 4 }, () => A[Math.floor(Math.random() * A.length)]).join("");
}

export class Lockstep {
  /** Số bước hẹn trước của đầu vào (~0,2 giây) và số bước mỗi lô gửi. */
  static readonly DELAY = 6;
  static readonly BATCH = 3;
  /** Bước sắp chạy. */
  tick = 0;
  private sentUpTo = Lockstep.DELAY - 1;
  private readonly mine = new Map<number, PlayerInput>();
  private readonly theirs = new Map<number, PlayerInput>();
  private readonly acts = new Map<number, CoopAct[]>();
  private outList: [number, PlayerInput][] = [];
  private outActs: [number, CoopAct][] = [];
  private readonly hashes = new Map<number, string>();
  private readonly theirHashes = new Map<number, string>();
  desync = false;
  lastRemote = performance.now();
  peerLeft = false;

  constructor(private readonly tr: Transport, readonly role: Role) {
    // DELAY bước đầu: cả hai coi như đứng yên
    for (let t = 0; t < Lockstep.DELAY; t++) {
      this.mine.set(t, emptyInput());
      this.theirs.set(t, emptyInput());
    }
  }

  /** Nhận một tin của máy kia (main chuyển vào). */
  receive(m: CoopMsg): void {
    if (m.t === "in" && m.from !== this.role) {
      this.lastRemote = performance.now();
      for (const [k, inp] of m.list) this.theirs.set(k, inp);
      for (const [k, A] of m.acts) this.addAct(k, A);
    } else if (m.t === "hash" && m.from !== this.role) {
      this.theirHashes.set(m.tick, m.h);
      this.checkHash(m.tick);
    } else if (m.t === "bye" && m.from !== this.role) this.peerLeft = true;
  }

  private addAct(k: number, A: CoopAct): void {
    const L = this.acts.get(k) ?? [];
    L.push(A);
    // thứ tự tất định: hành động của chủ phòng trước, của khách sau (mỗi bên giữ thứ tự gửi)
    L.sort((a, b) => (a.who === b.who ? 0 : a.who === "host" ? -1 : 1));
    this.acts.set(k, L);
  }

  /** Mỗi bước thời gian thực: hẹn đầu vào của máy này cho bước kế chưa gửi. */
  schedule(input: PlayerInput): void {
    if (this.sentUpTo >= this.tick + Lockstep.DELAY + Lockstep.BATCH * 2) return; // đang chờ máy kia: không hẹn quá xa
    const k = ++this.sentUpTo;
    this.mine.set(k, input);
    this.outList.push([k, input]);
    if (this.outList.length >= Lockstep.BATCH) this.flush();
  }

  /** Hành động ngoài bước: hẹn vào bước đầu tiên chưa gửi đầu vào (đi cùng lô của bước đó). */
  action(a: CoopAct["a"], i?: number): void {
    const k = this.sentUpTo + 1;
    const A: CoopAct = { who: this.role, a, i };
    this.addAct(k, A);
    this.outActs.push([k, A]);
  }

  flush(): void {
    if (!this.outList.length && !this.outActs.length) return;
    this.tr.send({ t: "in", from: this.role, list: this.outList, acts: this.outActs });
    this.outList = [];
    this.outActs = [];
  }

  ready(): boolean {
    return this.mine.has(this.tick) && this.theirs.has(this.tick);
  }

  /** Đầu vào của chủ phòng, của khách và hành động của bước tick; rồi sang bước kế. */
  next(): { host: PlayerInput; guest: PlayerInput; acts: CoopAct[] } {
    const t = this.tick, a = this.mine.get(t)!, b = this.theirs.get(t)!;
    const acts = this.acts.get(t) ?? [];
    this.mine.delete(t);
    this.theirs.delete(t);
    this.acts.delete(t);
    this.tick++;
    return this.role === "host" ? { host: a, guest: b, acts } : { host: b, guest: a, acts };
  }

  /** Sau khi chạy xong bước tick−1: thỉnh thoảng gửi dấu vân tay để so. */
  stepped(hash: () => string): void {
    const t = this.tick - 1;
    if (t % 150 !== 0) return;
    const h = hash();
    this.hashes.set(t, h);
    this.tr.send({ t: "hash", from: this.role, tick: t, h });
    this.checkHash(t);
  }

  private checkHash(t: number): void {
    const a = this.hashes.get(t), b = this.theirHashes.get(t);
    if (a && b && a !== b) this.desync = true;
  }

  /** Giây đã chờ máy kia (để hiện "đang chờ đồng đội"). */
  waiting(): number {
    return this.ready() ? 0 : (performance.now() - this.lastRemote) / 1000;
  }

  leave(): void {
    this.tr.send({ t: "bye", from: this.role });
    this.tr.close();
  }
}
