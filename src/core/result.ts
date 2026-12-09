import type { GameState } from "./state";
import { cargoValue } from "./stage";

// Kết quả một chuyến / một màn, rút gọn từ trạng thái lõi thành dữ liệu thuần để cộng vào hồ sơ bằng lệnh
// (sau này gửi được lên máy chủ kèm nhật ký đầu vào để máy chủ chạy lại và xác nhận).

export interface RunResult {
  gold: number;
  wood: number;
  iron: number;
  pearls: number;
  shards: number;
  /** Kinh nghiệm thuyền trưởng kiếm trong chuyến (Ngọc Biển). */
  runXp: number;
  blueprints: string[];
}

export interface StageResult extends RunResult {
  stage: string;
  won: boolean;
  stars: number;
  /** Giây chơi tới lúc có kết quả. */
  time: number;
  sunk: number;
}

/** Biển êm / chuyến biển mở: vàng đã cất, đồ bỏ túi, bản vẽ. */
export function runResult(s: GameState): RunResult {
  return {
    gold: s.stats.gold, wood: s.stats.wood, iron: s.stats.iron, pearls: s.pocket.pearls, shards: s.pocket.shards,
    runXp: s.runXp, blueprints: [...s.blueprints],
  };
}

/** Màn chơi: đã cất về bến + (thắng thì) hàng trên boong và hàng trôi vớt được lúc thắng. */
export function stageResult(s: GameState): StageResult {
  const S = s.stage!;
  const won = S.result === "won";
  const extra = won ? cargoValue(s, S.swept) : { gold: 0, wood: 0, iron: 0 };
  return {
    stage: S.def.id,
    won,
    stars: won ? S.stars.filter(Boolean).length : 0,
    time: Math.round(S.doneAt || s.t),
    sunk: s.stats.timesSunk,
    gold: s.stats.gold + extra.gold,
    wood: s.stats.wood + extra.wood,
    iron: s.stats.iron + extra.iron,
    pearls: s.pocket.pearls,
    shards: s.pocket.shards,
    runXp: s.runXp,
    blueprints: [...s.blueprints],
  };
}
