// Kiểu dữ liệu dùng chung. Mọi chỉ số nằm trong src/data, không hardcode trong logic.

import type { UltId } from "./ultimates";
import type { Mods } from "./upgrades";

export type HardpointPosition = "bow" | "port" | "starboard" | "stern" | "deck";
export type WeaponTag = "blackpowder" | "rapid" | "seaspirit" | "control";
export type StatusEffectType = "burn" | "breach" | "torn_sails" | "shock";
/** trader: tàu buôn lưu động (không tự bị bắn); monster: Kraken. */
export type Faction = "player" | "merchant" | "navy" | "rival" | "trader" | "monster";
/** Hàng xếp chồng trên boong (mỗi món chiếm một ô khoang). */
export type CargoKind = "chest" | "crate" | "ironbox";
/** Mọi thứ trôi trên biển: hàng chiếm ô khoang + đồ nhỏ bỏ túi (mảnh bản đồ, Ngọc Hải Linh, mảnh bản vẽ). */
export type LootKind = CargoKind | "map" | "pearl" | "shard";
export type Rarity = "common" | "rare" | "epic";
/** Hình dạng mô hình để phần vẽ dựng đúng con tàu / quái. */
export type ModelKind = "sloop" | "brig" | "frigate" | "junk" | "merchant" | "navy" | "captain" | "admiral" | "goldship" | "trader" | "tower" | "kraken" | "tentacle" | "mothership" | "bay" | "fighter"
  | "sloopA" | "sloopB" | "brigA" | "brigB" | "frigateA" | "frigateB" | "junkA" | "junkB"
  | "ghostskiff" | "bomber" | "sniper" | "mender" | "warden" | "arc" | "ghostship" | "stormfort" | "pylon" | "goldtrain"
  | "minelayer" | "chainer" | "hooker" | "siege" | "twinA" | "twinB" | "stormking";
/** Lối đánh của địch (mặc định: giữ ngang mạn mà bắn). */
export type FoeAi = "blink" | "charge" | "sniper" | "mender" | "warden" | "layer" | "chain" | "hook" | "siege" | "twin" | "king";
/** Nội tại riêng của từng dòng tàu (GDD v2, mục "Tàu"). */
export type ShipPassive = "lightLoad" | "crowdFire" | "longRange" | "steadyHold";
/**
 * Kỹ năng bấm tay. Gió lốc và Vá tàu dùng chung; ô thứ ba là kỹ năng riêng của dòng tàu
 * (Lướt sóng, Loạt đạn tập trung, Pháo kích, Khóa kho).
 */
export type SkillId =
  | "windSurge" | "patch" | "focusVolley" | "dash" | "barrage" | "lockHold"
  // tiến hóa tàu (data/evolve.ts)
  | "decoy" | "fireraft" | "hook" | "bulwark" | "anchor" | "lance" | "bribe" | "rockets";

export interface HardpointDef {
  id: string;
  position: HardpointPosition;
  /** Vị trí cục bộ trên thân tàu: x sang phải mạn, z về phía mũi. */
  offset: [number, number];
  /** Hướng gốc so với mũi tàu, độ: 0 = mũi, 90 = mạn phải, -90 = mạn trái, 180 = đuôi. */
  bearingDeg: number;
  arcDeg: number;
  /** Ô chỉ mở khi tàu người chơi đạt cấp này (mặc định 1). */
  minLevel?: number;
}

export interface WeaponDef {
  id: string;
  name: string;
  rarity: Rarity;
  tags: WeaponTag[];
  allowed: HardpointPosition[];
  damage: number;
  /** Số viên mỗi lần bắn. */
  count: number;
  spreadDeg: number;
  armorPen: number;
  range: number;
  cooldown: number;
  projectileSpeed: number;
  status?: { type: StatusEffectType; chance: number; duration: number };
  /** Nổ lan bán kính này (đơn vị) khi đạn chạm mục tiêu hoặc rơi xuống. */
  aoe?: number;
  /** Đạn bay vòng cầu (súng cối): rơi đúng điểm ngắm, không trúng giữa đường. */
  lob?: boolean;
  /** Thả mìn thay vì bắn: số mìn mỗi lần, bán kính kích nổ, thời gian tồn tại (giây). */
  mine?: { count: number; trigger: number; life: number };
  /** Kiểu vẽ đạn. */
  look: "ball" | "grape" | "chain" | "flame" | "mortar" | "mine";
  /** Cần học bản vẽ ở Lò rèn mới xuất hiện trong kho thẻ (vũ khí hiếm, sử thi). */
  blueprint?: boolean;
  /** Mô tả ngắn cho thẻ và Lò rèn. */
  desc: string;
}

export interface CarrierDef {
  /** Vị trí khoang phóng theo thân mẫu hạm: [x (dương = mạn phải), z (dương = mũi)]. */
  bays: [number, number][];
  bay: string;
  fighter: string;
  /** Mỗi bao lâu thả một tiêm kích, tối đa bao nhiêu chiếc cùng lúc. */
  launchEvery: number;
  maxFighters: number;
  /** Mỗi bao lâu thả một tàu tuần tra, tối đa bao nhiêu chiếc cùng lúc. */
  patrol: string;
  patrolEvery: number;
  maxPatrols: number;
  /** Phần sát thương lọt qua khiên thân khi còn khoang phóng. */
  shieldMult: number;
}

export interface ShipClassDef {
  id: string;
  name: string;
  faction: Faction;
  model: ModelKind;
  maxHp: number;
  armor: number;
  maxSpeed: number;
  turnDegPerSec: number;
  acceleration: number;
  cargoCapacity: number;
  /** Bán kính va chạm. */
  radius: number;
  hardpoints: HardpointDef[];
  /** Vũ khí lắp sẵn theo id vị trí. */
  loadout: Record<string, string>;
  /** Thứ rơi ra khi bị đánh chìm. */
  drops: LootKind[];
  /** Ngọc Biển (kinh nghiệm trong chuyến) khi bị đánh chìm. */
  xp: number;
  passive?: ShipPassive;
  /** Mô tả ngắn ở Xưởng tàu. */
  desc?: string;
  /** Tàu người chơi: lối chơi một dòng và mô tả nội tại (màn chọn tàu, Xưởng). */
  role?: string;
  passiveDesc?: string;
  /** Tàu người chơi: chỉ số gốc riêng (vd Tàu Pháo +25% sát thương, −15% tốc độ bắn). */
  mods?: Partial<Mods>;
  /** Tàu người chơi: kỹ năng riêng ở ô thứ ba. */
  skill?: SkillId;
  /** Khiên năng lượng tối đa (0 = không có): hấp thụ sát thương trước thân tàu, tự hồi khi ngớt giao tranh. */
  shield?: number;
  /** Lối đánh riêng của địch (core/foes.ts); boss có kịch bản riêng (core/bosses.ts). */
  ai?: FoeAi;
  boss?: "ghost" | "storm" | "twins" | "king";
  /** Mẫu hạm: các khoang phóng gắn quanh thân, thả tiêm kích và tàu tuần tra; còn khoang thì thân có khiên. */
  carrier?: CarrierDef;
  /** Tàu người chơi: tuyệt kỹ (nút lớn, nạp bằng giao tranh). */
  ultimate?: UltId;
}

export interface LootDef {
  kind: CargoKind;
  gold: number;
  wood: number;
  iron: number;
}
