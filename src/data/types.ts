// Kiểu dữ liệu dùng chung. Mọi chỉ số nằm trong src/data, không hardcode trong logic.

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
export type ModelKind = "sloop" | "brig" | "frigate" | "merchant" | "navy" | "admiral" | "trader" | "kraken" | "tentacle";
/** Nội tại riêng của từng dòng tàu (GDD, mục "Ba dòng tàu bản đầu"). */
export type ShipPassive = "lightLoad" | "crowdFire" | "longRange";

export interface HardpointDef {
  id: string;
  position: HardpointPosition;
  /** Vị trí cục bộ trên thân tàu: x sang phải mạn, z về phía mũi. */
  offset: [number, number];
  /** Hướng gốc so với mũi tàu, độ: 0 = mũi, 90 = mạn phải, -90 = mạn trái, 180 = đuôi. */
  bearingDeg: number;
  arcDeg: number;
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
}

export interface LootDef {
  kind: CargoKind;
  gold: number;
  wood: number;
  iron: number;
}
