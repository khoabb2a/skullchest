// Kiểm tra chơi chung (lockstep): hai "máy" chạy cùng màn với đường truyền trễ ngẫu nhiên, đầu vào ngẫu nhiên,
// chủ phòng chọn thẻ qua hành động; cuối cùng so dấu vân tay hai bên ở cùng bước. Chạy: npm run coop-check
import { chooseCard } from "../src/core/cards";
import { useUltimate } from "../src/core/ultimate";
import { createGame, step } from "../src/core/game";
import { makeRng } from "../src/core/math";
import { defaultLoadout } from "../src/core/profile";
import { quantize, stateHash } from "../src/core/replay";
import { emptyInput, type GameState, type PlayerInput } from "../src/core/state";
import { BALANCE } from "../src/data/balance";
import { SHIPS } from "../src/data/ships";
import { stageById } from "../src/data/stages";
import { Lockstep, type CoopMsg, type Role, type Transport } from "../src/net/coop";
import { OFFICERS } from "../src/data/crew";
import { loadoutAt } from "./bot";

const DT = BALANCE.fixedDt;
let bad = 0;

// Giả lập hai trình duyệt khác nhau: khi máy khách chạy, mọi hàm Math.* được phép sai khác giữa các trình duyệt đều bị
// làm lệch. Mức lệch cố ý lớn (1e-3): lệch thật chỉ ở bit cuối, tích luỹ chậm nên trong vài phút thử khó thấy, còn ở đây
// lõi chỉ cần gọi nhầm một hàm của trình duyệt là hai bên lệch ngay. Lõi dùng hàm tất định (core/math.ts) nên không đổi.
let noisy = false;
const M = Math as unknown as Record<string, (...a: number[]) => number>;
for (const k of ["sin", "cos", "tan", "atan", "atan2", "asin", "acos", "hypot", "pow", "exp", "log", "log2", "cbrt"]) {
  const f = M[k]!.bind(Math);
  M[k] = (...a: number[]): number => {
    const v = f(...a);
    return noisy ? v * 1.001 + 1e-4 : v;
  };
}
/** Màn, seed, và sự kiện của lối đánh mới phải thấy trong trận (dây sét, móc, pháo lôi, boss đổi giai đoạn). */
const RUNS: [string, number, string[]][] = [
  ["1-3", 11, []],
  ["1-10", 23, []],
  ["5-2", 31, ["arc"]],
  ["5-7", 37, ["mineFlip"]],
  ["5-10", 41, ["arc", "twin"]],
  ["6-6", 43, ["hook", "siege"]],
  ["6-10", 47, ["king"]],
];
for (const [stageId, seed, wantEvents] of RUNS) {
  const def = stageById(stageId)!, late = def.chapter > 4;
  // chương sau: hai tàu mạnh gấp ba gợi ý để trụ được tới lúc các đòn mới xuất hiện
  const host = late ? loadoutAt("sloop", 8, def.power * 3) : defaultLoadout(), guest = late ? loadoutAt("brig", 8, def.power * 3) : defaultLoadout();
  const seen = new Set<string>();
  // tàu chủ phòng chở đủ bảy sĩ quan để mọi tài lẻ đều chạy
  if (late) (host.crew = OFFICERS.map((o) => ({ id: o.id, lv: 3 }))), wantEvents.push("crew");
  guest.ship = late ? guest.ship : SHIPS.brig!;
  guest.shipId = "brig";
  const net = makeRng(seed * 7);
  let frame = 0;
  const queues: Record<Role, { at: number; m: CoopMsg }[]> = { host: [], guest: [] };
  const peers = (["host", "guest"] as Role[]).map((role) => {
    const tr: Transport = {
      kind: "local",
      // tin tới máy kia sau 0–4 khung (giữ thứ tự theo người gửi)
      send: (m) => {
        const q = queues[role === "host" ? "guest" : "host"];
        const last = q.length ? q[q.length - 1]!.at : 0;
        q.push({ at: Math.max(last, frame + net.int(0, 4)), m: structuredClone(m) });
      },
      onMessage: () => {},
      close: () => {},
    };
    const st = createGame({ seed, loadout: structuredClone(host), stage: def, ally: structuredClone(guest) });
    return { role, st, ls: new Lockstep(tr, role), rng: makeRng(seed + (role === "host" ? 1 : 2)), hashAt: new Map<number, string>() };
  });
  const botInput = (st: GameState, rng: ReturnType<typeof makeRng>): PlayerInput => {
    const i = emptyInput();
    i.move = { x: rng.range(-1, 1), z: rng.range(-1, 1) };
    if (late) {
      // tìm tới địch gần nhất, thỉnh thoảng đổi hướng
      const p = st.player, foe = st.ships.filter((o) => o.faction === "navy" && o.sinking === 0 && o.invuln <= 0).sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z))[0];
      if (foe && rng.next() < 0.8) {
        const dx = foe.x - p.x, dz = foe.z - p.z, d = Math.hypot(dx, dz) || 1, k = d > 7 ? 1 : 0.25;
        i.move = { x: (dx / d) * k + (dz / d) * 0.6, z: (dz / d) * k - (dx / d) * 0.6 };
      }
    }
    if (rng.next() < 0.02) i.skills = ["windSurge"];
    if (rng.next() < 0.01) i.focusId = st.ships[Math.floor(rng.next() * st.ships.length)]?.id ?? null;
    return quantize(i);
  };
  for (frame = 0; frame < (late ? 5200 : 2600); frame++) {
    for (const P of peers) {
      noisy = P.role === "guest";
      // nhận tin đã tới
      const q = queues[P.role];
      while (q.length && q[0]!.at <= frame) P.ls.receive(q.shift()!.m);
      // máy chạy chậm ngẫu nhiên (bỏ khung) để thử chờ nhau
      if (P.rng.next() < 0.05) continue;
      P.ls.schedule(botInput(P.st, P.rng));
      if (P.role === "host" && P.st.choice && P.rng.next() < 0.3) P.ls.action("card", 0);
      // cả hai bên thử tuyệt kỹ (lõi tự từ chối khi chưa đầy)
      if (P.rng.next() < 0.03) P.ls.action("ult", P.role === "guest" ? 1 : 0);
      while (P.ls.ready()) {
        const { host: hi, guest: gi, acts } = P.ls.next();
        for (const A of acts) {
          if (A.a === "card" && P.st.choice) chooseCard(P.st, A.i ?? 0);
          if (A.a === "ult") useUltimate(P.st, A.i === 1);
        }
        noisy = P.role === "guest";
        step(P.st, hi, DT, gi);
        for (const e of P.st.events) seen.add(e.type);
        if (P.ls.tick % 300 === 0) P.hashAt.set(P.ls.tick, stateHash(P.st));
        P.ls.stepped(() => stateHash(P.st));
        if (P.st.over) break;
      }
    }
  }
  noisy = false;
  const [A, B] = peers;
  const common = [...A!.hashAt.keys()].filter((k) => B!.hashAt.has(k));
  const same = common.every((k) => A!.hashAt.get(k) === B!.hashAt.get(k));
  const miss = wantEvents.filter((e) => !seen.has(e));
  if (!same || A!.ls.desync || B!.ls.desync || common.length < 3 || miss.length) bad++;
  console.log(`${stageId}: chủ ${A!.ls.tick} bước, khách ${B!.ls.tick} bước · so ${common.length} mốc · ${same ? "khớp" : "LỆCH"} · đồng đội máu ${Math.round(A!.st.ally!.hp)} · tuyệt kỹ ${A!.st.ult.used}+${A!.st.allyUlt.used} · hàng cất ${A!.st.stage!.delivered}${wantEvents.length ? ` · ${miss.length ? `THIẾU ${miss.join(", ")}` : `đã gặp ${wantEvents.join(", ")}`}` : ""}`);
}
console.log(bad ? "\ncoop-check: LỆCH" : "\ncoop-check: OK — hai máy chạy khớp từng bước");
if (bad) process.exit(1);
