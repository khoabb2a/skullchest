import type { HardpointDef, ShipClassDef } from "./types";

// Địch của chương 2–6 và các chế độ thử thách. Mỗi loại một lối đánh (ShipClassDef.ai, lõi ở core/foes.ts, boss ở
// core/bosses.ts). Máu và sát thương ở đây là mức chương 1; màn sau nhân theo lực chiến của màn (FOE_SCALE).

/** Địch mạnh theo lực chiến gợi ý của màn: từ `base` trở xuống giữ nguyên, trên đó nhân (lực chiến / base)^mũ.
 *  `ult`: tuyệt kỹ nạp chậm đi theo cùng nhịp (sát thương của ta lớn dần), nên màn nào cũng khoảng 20–40 giây một lần. */
export const FOE_SCALE = { base: 240, hp: 1.4, dmg: 1.0, ult: 1.0 };
export interface FoeScale {
  hp: number;
  dmg: number;
  ult: number;
}
export const foeScale = (power: number): FoeScale => {
  const k = Math.max(1, power / FOE_SCALE.base);
  const at = (exp: number): number => Math.round(k ** exp * 100) / 100;
  return { hp: at(FOE_SCALE.hp), dmg: at(FOE_SCALE.dmg), ult: at(FOE_SCALE.ult) };
};

/** Danh xưng boss, hiện dưới tên lúc ra mắt (ui/cine.ts). */
export const BOSS_TITLE: Record<string, string> = {
  navy_admiral: "Nanh vuốt của hạm đội",
  mothership: "Tổ của ngàn tiêm kích",
  ghost_ship: "Không ai lái, không ai sống",
  kraken: "Thứ ngủ dưới đáy vực",
  storm_fort: "Bốn trụ sấm, một thân thép",
  storm_twins: "Gục một, còn một",
  storm_king: "Chủ nhân ngai sấm sét",
};

export const FOE_AI = {
  /** U Linh: đặc bao lâu, hoá bóng bao lâu (không bị nhắm), nhanh hơn khi là bóng. */
  blink: { solid: 4.4, ghost: 1.7, speed: 1.4 },
  /** Cảm Tử: lại gần cỡ này thì châm ngòi, ngòi cháy, bán kính và sát thương nổ; bị bắn hạ thì nổ ngược vào phe nó. */
  charge: { arm: 3.0, fuse: 0.8, radius: 2.7, damage: 58, backfire: 95 },
  /** Bắn Tỉa: cự ly giữ, tầm ngắm, thời gian ngắm (khoá hướng ở `lock` giây cuối), nghỉ giữa hai phát, tia dài/rộng, sát thương. */
  sniper: { keep: 13, range: 18, aim: 1.25, lock: 0.42, rest: 4.2, length: 26, width: 0.55, damage: 46, armorPen: 14 },
  /** Sửa Chữa: tầm tia, hồi mỗi giây theo máu tối đa (boss và tháp ít hơn), khoảng cách bám. */
  mender: { range: 8, heal: 0.03, healBig: 0.005, keep: 4.5 },
  /** Tàu Khiên: bán kính che, phần sát thương lọt qua lên tàu được che. */
  warden: { radius: 6.5, mult: 0.45 },
  /** Tàu Rải Mìn: chạy cắt trước mũi tàu ta (ahead) và thả mìn; bị hạ thì mìn của nó đổi sang phe ta (sát thương backfire). */
  layer: { ahead: 8.5, reach: 24, every: 1.9, max: 6, life: 13, damage: 44, armorPen: 10, aoe: 2.3, trigger: 1.15, backfire: 120 },
  /** Tàu Xích Điện: đi cặp, gần nhau dưới range thì có dây sét nối (báo trước warn giây); bay song song cách nhau 2 × spread, quét qua tàu ta rồi vòng lại. */
  chain: { range: 11.5, spread: 4.9, over: 9, warn: 0.7, dps: 34, armorPen: 6, width: 0.5, shock: 0.2 },
  /** Tàu Móc Kéo: ngắm rồi phóng móc; trúng thì kéo tàu ta về phía nó và làm chậm, đứt khi hết giờ, ra quá xa hoặc tàu ta tăng tốc. */
  hook: { keep: 8, range: 11.5, aim: 1.0, lock: 0.34, length: 13, width: 0.7, rest: 5.4, damage: 18, hold: 3.4, pull: 2.4, near: 3.6, snap: 15.5, slow: 0.62 },
  /** Pháo Hạm Lôi: đứng xa nã từng loạt sét đón đường chạy; áp sát hơn min thì không bắn được. */
  siege: { keep: 16.5, min: 7.5, range: 25, rest: 4.6, shots: 3, gap: 0.42, delay: 1.2, radius: 2.0, damage: 48, armorPen: 10, lead: [1.0, 1.5, 2.0], scatter: 0.9 },
};

/** Boss Tàu Ma: đánh một lúc rồi tan vào bóng tối, hiện lại quanh tàu ta cùng các bóng giả. */
export const GHOST = {
  fight: [9.5, 7] as [number, number],
  fade: 1.5,
  ring: 8.2,
  decoys: [2, 3] as [number, number],
  decoyHp: 0.055,
  decoyDmg: 0.3,
  orbs: 12,
  orbDamage: 13,
  orbSpeed: 5.2,
};

/** Boss Quái Xúc Tu (chương 3): thêm vòng cầu tím ở giai đoạn đầu trồi lên; số xúc tu cùng lúc. */
export const KRAKEN_BOSS = { first: 2.5, every: 5.2, count: 16, hole: 4, speed: 4.8, damage: 17, armorPen: 4, tentacles: 3 };

/** Boss Pháo Đài Sấm: bốn trụ khiên dựng lại sau một lúc; ba kiểu đòn luân phiên. */
export const STORM_FORT = {
  /** Trụ dựng lại sau (giây), máu trụ dựng lại (phần). */
  rebuild: 15,
  rebuildHp: 0.6,
  pause: [2.4, 1.6] as [number, number],
  sweep: { warn: 1.3, time: 4.6, spin: 0.46, arms: [2, 3] as [number, number], length: 15, width: 0.95, dps: 44, armorPen: 10 },
  orbs: { rings: 3, gap: 0.55, count: 18, hole: 3, speed: 5.4, damage: 15, armorPen: 4 },
  bolts: { count: [5, 7] as [number, number], delay: 0.95, every: 0.32, radius: 1.8, damage: 36, armorPen: 8 },
};

/**
 * Boss Song Sinh Sấm Sét (chương 5): hai tàu nối nhau bằng dây sét theo nhịp (đi lại, báo trước, bật dây quét). Hạ một chiếc thì nó gục
 * `down` giây rồi sống lại với `revive` máu, phải hạ nốt chiếc kia trong lúc đó.
 */
export const TWINS = {
  keep: 7.6, start: 10, orbit: 0.36, roam: [5.2, 3.6] as [number, number], warn: 1.25, on: [2.6, 3.2] as [number, number], half: 6.8, sweep: 0.42, drift: 4.2,
  dps: 62, armorPen: 8, width: 0.7, shock: 0.25, down: 14, revive: 0.4,
  orbs: { count: 14, hole: 3, speed: 5, damage: 15, armorPen: 4 }, rage: 3.4,
};

/**
 * Boss Vua Bão (chương 6): vành khiên xoay quanh thân, chỉ đạn bay qua khe hở mới trúng trọn sát thương. Dưới 2/3 máu có hai khe nhưng xoay nhanh
 * hơn, dưới 1/3 máu vành vỡ hẳn và đòn dồn dập.
 */
export const KING = {
  phases: [0.66, 0.33] as [number, number],
  ring: { gaps: [1, 2], half: [0.66, 0.5], spin: [0.4, 0.58], mult: 0.12, flip: 9, radius: 4.1 },
  pause: [2.4, 1.9, 1.3] as [number, number, number],
  lances: { lines: [1, 3, 3], fan: 0.46, n: 8, step: 2.5, from: 4.2, delay: 0.95, run: 0.13, radius: 1.45, damage: 38, armorPen: 10 },
  orbs: { rings: [2, 2, 3], gap: 1.05, count: 20, hole: 4, speed: 5.2, damage: 12, armorPen: 4 },
  pull: { time: 2.7, force: 2.5, range: 17, near: 3.2, nova: 0.55, radius: 6.3, damage: 85, armorPen: 12 },
  call: { ids: ["hooker", "minelayer"], max: 2 },
};

const bow = (z: number): HardpointDef => ({ id: "bow", position: "bow", offset: [0, z], bearingDeg: 0, arcDeg: 70 });
const deck = (z: number): HardpointDef => ({ id: "deck", position: "deck", offset: [0, z], bearingDeg: 0, arcDeg: 360 });
const side = (s: "port" | "starboard", z: number, i: number, x = 0.8): HardpointDef => ({
  id: `${s}${i}`, position: s, offset: [s === "port" ? -x : x, z], bearingDeg: s === "port" ? -90 : 90, arcDeg: 90,
});

/** Song Sinh: thân nửa vầng trăng chỉ nằm một bên trục (s = −1 mạn trái, 1 mạn phải), nên ổ pháo hai mạn cùng đặt trên nửa thân đó. */
const twinMounts = (s: 1 | -1): HardpointDef[] => {
  const at = (h: HardpointDef, x: number, z: number): HardpointDef => ({ ...h, offset: [x * s, z] });
  const out = s > 0 ? "starboard" : "port", inn = s > 0 ? "port" : "starboard";
  return [at(side(out, 0, 0), 0.98, 1.05), at(side(inn, 0, 0), 0.42, 1.2), at(side(out, 0, 1), 0.98, -1.05), at(side(inn, 0, 1), 0.42, -1.2), at(bow(0), 0.24, 2.4)];
};

export const FOES: Record<string, ShipClassDef> = {
  /** Đoàn tàu vàng của phó bản Đột kích: không hạ được, chỉ tính sát thương. */
  gold_convoy: {
    id: "gold_convoy", name: "Đoàn tàu vàng", faction: "merchant", model: "goldtrain",
    maxHp: 90000, armor: 10, maxSpeed: 4.7, turnDegPerSec: 60, acceleration: 2.4, cargoCapacity: 0, radius: 1.35,
    hardpoints: [], loadout: {}, drops: [], xp: 0,
  },
  ghost_skiff: {
    id: "ghost_skiff", name: "U Linh", faction: "navy", model: "ghostskiff", ai: "blink",
    maxHp: 210, armor: 8, maxSpeed: 6.2, turnDegPerSec: 110, acceleration: 4, cargoCapacity: 0, radius: 0.9,
    hardpoints: [side("port", 0, 0, 0.6), side("starboard", 0, 0, 0.6), bow(1.3)],
    loadout: { port0: "ghost_gun", starboard0: "ghost_gun", bow: "ghost_gun" },
    drops: ["crate", "ironbox"], xp: 7,
  },
  bomber: {
    id: "bomber", name: "Tàu Cảm Tử", faction: "navy", model: "bomber", ai: "charge",
    maxHp: 120, armor: 4, maxSpeed: 6.4, turnDegPerSec: 120, acceleration: 5, cargoCapacity: 0, radius: 0.8,
    hardpoints: [], loadout: {},
    drops: ["crate"], xp: 5,
  },
  sniper: {
    id: "sniper", name: "Tàu Bắn Tỉa", faction: "navy", model: "sniper", ai: "sniper",
    maxHp: 240, armor: 10, maxSpeed: 4.8, turnDegPerSec: 90, acceleration: 3, cargoCapacity: 0, radius: 1.0,
    hardpoints: [], loadout: {},
    drops: ["ironbox", "crate"], xp: 10,
  },
  mender: {
    id: "mender", name: "Tàu Sửa Chữa", faction: "navy", model: "mender", ai: "mender",
    maxHp: 230, armor: 12, maxSpeed: 5.4, turnDegPerSec: 95, acceleration: 3.4, cargoCapacity: 0, radius: 1.0,
    hardpoints: [deck(-0.2)], loadout: { deck: "fighter_laser" },
    drops: ["crate", "crate", "ironbox"], xp: 10,
  },
  warden: {
    id: "warden", name: "Tàu Khiên", faction: "navy", model: "warden", ai: "warden",
    maxHp: 460, armor: 30, maxSpeed: 4.2, turnDegPerSec: 60, acceleration: 2.4, cargoCapacity: 0, radius: 1.2,
    hardpoints: [deck(0)], loadout: { deck: "fort_gun" },
    drops: ["ironbox", "ironbox", "chest"], xp: 13,
  },
  arc_frigate: {
    id: "arc_frigate", name: "Chiến Hạm Sấm", faction: "navy", model: "arc",
    maxHp: 560, armor: 22, maxSpeed: 4.9, turnDegPerSec: 66, acceleration: 2.6, cargoCapacity: 0, radius: 1.15,
    hardpoints: [side("port", 0.4, 0, 0.9), side("starboard", 0.4, 0, 0.9), side("port", -0.5, 1, 0.9), side("starboard", -0.5, 1, 0.9), bow(1.9)],
    loadout: { port0: "arc_gun", starboard0: "arc_gun", port1: "bronze_cannon", starboard1: "bronze_cannon", bow: "arc_gun" },
    drops: ["chest", "ironbox"], xp: 12,
  },
  // ---- chương 5 · Mắt Bão ----
  minelayer: {
    id: "minelayer", name: "Tàu Rải Mìn", faction: "navy", model: "minelayer", ai: "layer",
    maxHp: 250, armor: 12, maxSpeed: 6.6, turnDegPerSec: 105, acceleration: 4, cargoCapacity: 0, radius: 1.0,
    hardpoints: [deck(0.3)], loadout: { deck: "fort_gun" },
    drops: ["crate", "ironbox"], xp: 9,
  },
  chainer: {
    id: "chainer", name: "Tàu Xích Điện", faction: "navy", model: "chainer", ai: "chain",
    maxHp: 290, armor: 12, maxSpeed: 6.0, turnDegPerSec: 105, acceleration: 4, cargoCapacity: 0, radius: 0.95,
    hardpoints: [deck(-1.02)], loadout: { deck: "fighter_laser" },
    drops: ["ironbox", "crate"], xp: 10,
  },
  // ---- chương 6 · Ngai Sấm Sét ----
  hooker: {
    id: "hooker", name: "Tàu Móc Kéo", faction: "navy", model: "hooker", ai: "hook",
    maxHp: 430, armor: 20, maxSpeed: 5.0, turnDegPerSec: 85, acceleration: 3, cargoCapacity: 0, radius: 1.15,
    hardpoints: [deck(-0.2)], loadout: { deck: "fort_gun" },
    drops: ["ironbox", "ironbox", "crate"], xp: 13,
  },
  siege: {
    id: "siege", name: "Pháo Hạm Lôi", faction: "navy", model: "siege", ai: "siege",
    maxHp: 340, armor: 16, maxSpeed: 2.9, turnDegPerSec: 55, acceleration: 2, cargoCapacity: 0, radius: 1.2,
    hardpoints: [], loadout: {},
    drops: ["chest", "ironbox"], xp: 13,
  },
  /** Boss chương 5: hai tàu, tàu thứ hai ra cùng lúc (core/bosses.ts). */
  storm_twins: {
    id: "storm_twins", name: "Song Sinh Sấm Sét", faction: "navy", model: "twinA", boss: "twins", ai: "twin",
    maxHp: 1050, armor: 22, maxSpeed: 5.4, turnDegPerSec: 80, acceleration: 3, cargoCapacity: 0, radius: 1.4,
    hardpoints: twinMounts(-1),
    loadout: { port0: "twin_cannon", starboard0: "twin_cannon", port1: "twin_gun", starboard1: "twin_gun", bow: "twin_gun" },
    drops: ["chest", "chest", "ironbox", "ironbox", "pearl"], xp: 30,
  },
  storm_twin_b: {
    id: "storm_twin_b", name: "Song Sinh Sấm Sét", faction: "navy", model: "twinB", ai: "twin",
    maxHp: 1050, armor: 22, maxSpeed: 5.4, turnDegPerSec: 80, acceleration: 3, cargoCapacity: 0, radius: 1.4,
    hardpoints: twinMounts(1),
    loadout: { port0: "twin_gun", starboard0: "twin_gun", port1: "twin_cannon", starboard1: "twin_cannon", bow: "twin_gun" },
    drops: ["chest", "chest", "ironbox", "ironbox"], xp: 30,
  },
  /** Boss chương 6. */
  storm_king: {
    id: "storm_king", name: "Vua Bão", faction: "navy", model: "stormking", boss: "king", ai: "king",
    maxHp: 1450, armor: 26, maxSpeed: 2.7, turnDegPerSec: 46, acceleration: 1.6, cargoCapacity: 0, radius: 2.3,
    hardpoints: [deck(0.6), side("port", 0.4, 0, 1.6), side("starboard", 0.4, 0, 1.6), side("port", -0.9, 1, 1.6), side("starboard", -0.9, 1, 1.6)],
    loadout: { deck: "twin_gun", port0: "twin_cannon", starboard0: "twin_cannon", port1: "twin_gun", starboard1: "twin_gun" },
    drops: ["chest", "chest", "chest", "chest", "chest", "ironbox", "ironbox", "pearl"], xp: 60,
  },
  /** Boss chương 2. */
  ghost_ship: {
    id: "ghost_ship", name: "Tàu Ma Vô Chủ", faction: "navy", model: "ghostship", boss: "ghost",
    maxHp: 1900, armor: 22, maxSpeed: 5.0, turnDegPerSec: 62, acceleration: 2.6, cargoCapacity: 0, radius: 1.7,
    hardpoints: [bow(2.8), side("port", 1.0, 0, 1.1), side("port", 0, 1, 1.15), side("port", -1.1, 2, 1.1), side("starboard", 1.0, 0, 1.1), side("starboard", 0, 1, 1.15), side("starboard", -1.1, 2, 1.1)],
    loadout: { bow: "chainshot", port0: "ghost_gun", port1: "ghost_cannon", port2: "ghost_gun", starboard0: "ghost_gun", starboard1: "ghost_cannon", starboard2: "ghost_gun" },
    drops: ["chest", "chest", "chest", "ironbox", "ironbox", "pearl"], xp: 40,
  },
  /** Bóng giả của Tàu Ma: cùng hình dáng, máu mỏng, đạn nhẹ. */
  ghost_decoy: {
    id: "ghost_decoy", name: "Bóng giả", faction: "navy", model: "ghostship",
    maxHp: 100, armor: 0, maxSpeed: 5.0, turnDegPerSec: 62, acceleration: 2.6, cargoCapacity: 0, radius: 1.6,
    hardpoints: [side("port", 0.6, 0, 1.1), side("port", -0.6, 1, 1.1), side("starboard", 0.6, 0, 1.1), side("starboard", -0.6, 1, 1.1)],
    loadout: { port0: "ghost_gun", port1: "ghost_gun", starboard0: "ghost_gun", starboard1: "ghost_gun" },
    drops: [], xp: 2,
  },
  /** Boss chương 4: pháo đài đứng yên, bốn trụ khiên quanh thân. */
  storm_fort: {
    id: "storm_fort", name: "Pháo Đài Sấm", faction: "navy", model: "stormfort", boss: "storm",
    maxHp: 1700, armor: 28, maxSpeed: 0, turnDegPerSec: 0, acceleration: 0, cargoCapacity: 0, radius: 2.7,
    hardpoints: [deck(0)], loadout: { deck: "fort_gun" },
    drops: ["chest", "chest", "chest", "chest", "ironbox", "ironbox", "pearl"], xp: 50,
    carrier: {
      bays: [[3.4, 3.4], [-3.4, 3.4], [3.4, -3.4], [-3.4, -3.4]],
      bay: "storm_pylon", fighter: "fighter", launchEvery: 999, maxFighters: 0, patrol: "navy_patrol", patrolEvery: 999, maxPatrols: 0, shieldMult: 0.1,
    },
  },
  storm_pylon: {
    id: "storm_pylon", name: "Trụ khiên", faction: "navy", model: "pylon",
    maxHp: 230, armor: 12, maxSpeed: 0, turnDegPerSec: 0, acceleration: 0, cargoCapacity: 0, radius: 0.95,
    hardpoints: [], loadout: {},
    drops: [], xp: 6,
  },
};
