import type { HardpointDef, ShipClassDef } from "./types";

// Địch của chương 2–4 và các chế độ thử thách. Mỗi loại một lối đánh (ShipClassDef.ai, lõi ở core/foes.ts, boss ở
// core/bosses.ts). Máu và sát thương ở đây là mức chương 1; màn sau nhân theo lực chiến của màn (FOE_SCALE).

/** Địch mạnh theo lực chiến gợi ý của màn: từ `base` trở xuống giữ nguyên, trên đó nhân (lực chiến / base)^mũ. */
export const FOE_SCALE = { base: 240, hp: 1.5, dmg: 1.0 };
export const foeScale = (power: number): { hp: number; dmg: number } => {
  const k = Math.max(1, power / FOE_SCALE.base);
  return { hp: Math.round(k ** FOE_SCALE.hp * 100) / 100, dmg: Math.round(k ** FOE_SCALE.dmg * 100) / 100 };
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

const bow = (z: number): HardpointDef => ({ id: "bow", position: "bow", offset: [0, z], bearingDeg: 0, arcDeg: 70 });
const deck = (z: number): HardpointDef => ({ id: "deck", position: "deck", offset: [0, z], bearingDeg: 0, arcDeg: 360 });
const side = (s: "port" | "starboard", z: number, i: number, x = 0.8): HardpointDef => ({
  id: `${s}${i}`, position: s, offset: [s === "port" ? -x : x, z], bearingDeg: s === "port" ? -90 : 90, arcDeg: 90,
});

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
