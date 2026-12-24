import type { CargoKind, Faction, LootKind, Rarity, ShipClassDef, SkillId, StatusEffectType, WeaponTag } from "../data/types";
export type { SkillId } from "../data/types";
import type { StageDef } from "../data/stages";
import type { FoeScale } from "../data/foes";
import type { UltId } from "../data/ultimates";
import type { HazardId } from "../data/hazards";
import type { Drone } from "./drones";
import type { CrewMate } from "./crew";
import type { Mods } from "../data/upgrades";
import type { Rng } from "./math";

export interface Island {
  id: number;
  kind: "home" | "treasure" | "rock";
  name: string;
  x: number;
  z: number;
  r: number;
  /** Pha của hàm hình dạng: r(θ) = r × (1 + 0.13 sin(3θ + pa) + 0.07 sin(5θ + pb)). */
  pa: number;
  pb: number;
  dockAngle: number;
  dockX: number;
  dockZ: number;
  chests: number;
  maxChests: number;
  /** Chỉ số chủ đề của đảo kho báu (theo tên, để phần vẽ dựng cột mốc riêng); -1 với Hang ổ và bãi đá. */
  theme: number;
  /** Đảo pháo đài (màn Chiếm đảo): có tháp pháo canh, không có rương. */
  fort?: boolean;
}

export interface Weapon {
  hardpointId: string;
  weaponId: string;
  cooldown: number;
  /** Có mục tiêu trong góc và tầm ở bước vừa rồi (để vẽ góc bắn sáng lên). */
  hasTarget: boolean;
  /** Id tàu đang nhắm (-1 = không có), để phần vẽ xoay đầu súng. */
  targetId: number;
  /** Cấp vũ khí trong chuyến (1..5). */
  level: number;
}

/** Tuyệt kỹ của người chơi. */
export interface UltState {
  /** Năng lượng 0..ULT.max. */
  charge: number;
  /** Đang chạy: thời gian còn lại (0 = không). */
  time: number;
  /** Nhịp kế tiếp (sát thương theo nhịp, viên thiên thạch kế). */
  tick: number;
  /** Tâm hố đen / vùng mưa sao băng. */
  x: number;
  z: number;
  /** Mưa sao băng: tàu mục tiêu, số viên còn thả. */
  target: number;
  left: number;
  /** Số lần đã dùng trong trận. */
  used: number;
}

/** Vùng hiểm họa cố định trên bản đồ: đám tinh vân, giếng hấp dẫn. */
export interface HazardZone {
  kind: "nebula" | "gravity";
  x: number;
  z: number;
  r: number;
}

export interface HazardState {
  id: HazardId | null;
  /** Đếm ngược tới đợt kế (mưa thiên thạch, bão). */
  next: number;
  /** Bão điện từ: còn bao lâu (0 = không bão). */
  storm: number;
  /** Đã báo trước đợt sắp tới chưa. */
  warned: boolean;
  zones: HazardZone[];
}

/** Đòn rơi từ trên trời (thiên thạch của tuyệt kỹ hoặc hiểm họa vùng): nổ lan khi t ≥ delay. */
export interface Strike {
  id: number;
  x: number;
  z: number;
  t: number;
  delay: number;
  r: number;
  damage: number;
  armorPen: number;
  faction: Faction;
  /** meteor: thiên thạch rơi; bolt: sét đánh; blast: nổ tại chỗ (Tàu Cảm Tử bị bắn hạ); nova: Vua Bão nổ lớn. */
  kind: "meteor" | "bolt" | "blast" | "nova";
  /** Thiên thạch của hiểm họa vùng: trúng mọi tàu. */
  hazard?: boolean;
}

/** Tia năng lượng của địch: ngắm (chưa gây sát thương) rồi bắn. rail = một phát của Bắn Tỉa, sweep = tia quét của pháo đài. */
export interface Beam {
  id: number;
  ownerId: number;
  faction: Faction;
  kind: "rail" | "sweep" | "hook";
  x: number;
  z: number;
  a: number;
  len: number;
  w: number;
  /** Giây ngắm còn lại / tổng; giây bắn còn lại; tốc độ quay (rad/s). */
  warn: number;
  warnTotal: number;
  time: number;
  spin: number;
  /** Sát thương mỗi phát (rail) hoặc mỗi giây (sweep). */
  damage: number;
  armorPen: number;
  tick: number;
  fired: boolean;
}

/** Dây sét nối hai tàu địch (Tàu Xích Điện, Song Sinh). warn > 0: mới là vạch báo trước; về 0 thì có điện. */
export interface Arc {
  id: number;
  a: number;
  b: number;
  warn: number;
  /** Hai đầu xa hơn cự ly này thì đứt. */
  range: number;
  w: number;
  dps: number;
  armorPen: number;
  /** Xác suất gây Tê liệt mỗi nhịp. */
  shock: number;
  tick: number;
}

/** Dây móc của Tàu Móc Kéo đang giữ một tàu phe ta. */
export interface Tether {
  id: number;
  from: number;
  to: number;
  /** Giây còn lại. */
  t: number;
}

/** Kịch bản boss (Tàu Ma, Pháo Đài Sấm, Song Sinh Sấm Sét, Vua Bão). */
export interface BossState {
  id: number;
  kind: "ghost" | "storm" | "twins" | "king";
  mode: string;
  /** Đếm ngược của chế độ hiện tại. */
  t: number;
  /** Đòn thứ mấy; đòn đang thả dở (còn bao nhiêu, nhịp kế). */
  k: number;
  left: number;
  tick: number;
  /** Hướng quay của tia quét, chỗ hiện lại của Tàu Ma. */
  dir: number;
  spots: [number, number][];
  decoys: number[];
  /** Đếm ngược dựng lại trụ khiên; Song Sinh: giây nữa chiếc gục sống lại; Vua Bão: giây nữa vành khiên đổi chiều. */
  rebuild: number;
  /** Song Sinh: id chiếc đang gục (−1 không có, −2 cả hai cùng nổ). */
  down: number;
  /** Vua Bão: hướng khe hở của vành khiên (rad), giai đoạn 0..2. */
  gap: number;
  phase: number;
}

export interface Status {
  type: StatusEffectType;
  time: number;
  /** Cường độ: Cháy = phần máu mất mỗi giây; Rách buồm = phần tốc độ mất. */
  power: number;
}

export interface Ship {
  id: number;
  cls: ShipClassDef;
  faction: Faction;
  x: number;
  z: number;
  a: number;
  v: number;
  hp: number;
  weapons: Weapon[];
  statuses: Status[];
  alive: boolean;
  /** Thời gian đã chìm (giây), 0 khi còn nổi. */
  sinking: number;
  /** Trạng thái AI. guard: id tàu đang hộ tống (thuyền vàng). */
  ai: { tx: number; tz: number; flee: number; side: number; guard?: number; /** Đồng hồ và bước của lối đánh riêng; tàu đang sửa. */ t: number; step: number; link: number };
  /** Nhân sát thương (địch mạnh theo màn; 1 với tàu ta). */
  dmg: number;
  /** Đang hoá bóng (U Linh, Tàu Ma): không bị nhắm, đạn bay qua, không bắn. */
  ghost: boolean;
  /** Giây ngừng bắn còn lại (bị Phú Thương mua chuộc). */
  truce: number;
  /** Tính chất tinh nhuệ (data/affixes.ts), "" = tàu thường. */
  affix: string;
  hitFlash: number;
  /** Gắn cứng trên tàu khác (khoang phóng của mẫu hạm): id tàu mẹ và vị trí theo thân tàu mẹ. */
  attach: { to: number; x: number; z: number } | null;
  /** Khiên năng lượng (0 nếu không có): còn lại, tối đa, giây chờ trước khi hồi. */
  shield: number;
  shieldMax: number;
  shieldWait: number;
  /** Tàu lớn: số phần kinh nghiệm đã trả (BALANCE.xp.parts). */
  xpPaid: number;
  /** Đang lặn dưới nước (xúc tu, Kraken giai đoạn 1): không bị nhắm, đạn bay qua. */
  hidden: boolean;
  /** 0..1: độ nhô khỏi mặt nước (để vẽ xúc tu, đầu Kraken). */
  rise: number;
  /** Giây miễn thương còn lại (vừa hồi sinh): không bị nhắm, đạn bay qua. */
  invuln: number;
}

export interface StatusRoll {
  type: StatusEffectType;
  chance: number;
  duration: number;
  power: number;
}

export interface Projectile {
  id: number;
  ownerId: number;
  faction: Faction;
  x: number;
  z: number;
  vx: number;
  vz: number;
  age: number;
  life: number;
  damage: number;
  armorPen: number;
  weaponId: string;
  /** Đạn vòng cầu (súng cối): không trúng giữa đường, nổ lan ở điểm rơi. */
  lob: boolean;
  /** Bán kính nổ lan (0 = không). */
  aoe: number;
  crit: number;
  statuses: StatusRoll[];
  /** +% sát thương lên mục tiêu đang Rách buồm (cộng hưởng Kiểm soát 4). */
  vsSlowed: number;
  /** Tự dẫn: tốc độ xoay (rad/s), 0/bỏ trống = bay thẳng. */
  homing?: number;
}

export interface Mine {
  id: number;
  ownerId: number;
  faction: Faction;
  x: number;
  z: number;
  age: number;
  life: number;
  damage: number;
  armorPen: number;
  aoe: number;
  trigger: number;
  crit: number;
  /** Bè lửa: nổ gây Cháy bao lâu (giây). */
  burn?: number;
}

/** Vùng đỏ báo trước đòn diện rộng (xúc tu đập). */
export interface Telegraph {
  id: number;
  x: number;
  z: number;
  r: number;
  /** Thời gian còn lại và tổng thời gian báo trước. */
  t: number;
  total: number;
}

export interface Loot {
  id: number;
  kind: LootKind;
  x: number;
  z: number;
  age: number;
  /** Không nhặt lại ngay sau khi rơi. */
  grace: number;
}

/** Một lựa chọn trên thẻ lên cấp. */
export interface CardOffer {
  key: string;
  kind: "stat" | "heal" | "element" | "weapon" | "level";
  name: string;
  desc: string;
  rarity: Rarity;
  icon: string;
  cardId?: string;
  weaponId?: string;
  slots?: string[];
}

export interface TradeOffer {
  id: "card" | "repair" | "shards" | "map" | "blueprint";
  name: string;
  desc: string;
  price: number;
  sold: boolean;
  weaponId?: string;
}

export interface TentacleState {
  shipId: number;
  mode: "down" | "warn" | "up";
  t: number;
  tx: number;
  tz: number;
  telegraphId: number;
}

/** Sự kiện lớn trong chuyến (cá voi, tàu buôn lưu động, kho báu bí mật, Kraken). */
export interface Happenings {
  whale: { at: number; phase: "wait" | "warn" | "wave" | "done"; t: number; x: number; z: number; r: number; passed: boolean } | null;
  trader: { at: number; shipId: number | null; until: number; offers: TradeOffer[]; robbed: boolean; docked: boolean; left: boolean } | null;
  treasure: { islandId: number; x: number; z: number; dig: number } | null;
  kraken: {
    at: number;
    /** 0 chưa mở, 1 Vực Thẳm (ngủ), 2 thức (giai đoạn 1), 3 giai đoạn 2 (xoáy nước), 4 đã hạ. */
    phase: number;
    x: number;
    z: number;
    headId: number | null;
    tentacles: TentacleState[];
    t: number;
    away: number;
    kills: number;
    regrow: number;
    vortex: number;
    /** Boss chương (không ngủ lại, trồi lên ngay). */
    boss?: boolean;
    /** Đếm ngược vòng cầu tím. */
    orb?: number;
  } | null;
}

/** Cấu hình một chuyến, lấy từ hồ sơ (tàu và cấp tàu, sĩ quan, bản vẽ, công trình). */
export interface Loadout {
  shipId: string;
  /** Lớp tàu ở cấp hiện tại (chỉ các ô vũ khí đã mở, giáp theo cấp). Lõi nhân bản để thẻ sửa thoải mái. */
  ship: ShipClassDef;
  /** Cấp tàu (1..8); phần vẽ dùng để trang trí thân tàu. */
  level: number;
  /** Hướng tiến hóa ("" = chưa tiến hóa). */
  branch: string;
  /** Nguyên tố gắn vào mọi vũ khí từ trang bị (tỉ lệ). */
  elements: Partial<Record<StatusEffectType, number>>;
  weapons: Record<string, string>;
  weaponLevel: number;
  mods: Mods;
  pool: string[];
  unloadMult: number;
  safeSlot: boolean;
  /** Cấp drone hộ tống (0 = không có). */
  drones: number;
  /** Trang phục phi thuyền (chỉ phần vẽ dùng). */
  skin: string;
  mapPieces: number;
  krakenEnabled: boolean;
  captainLevel: number;
  /** Kỹ năng riêng của dòng tàu (ô thứ ba). */
  signature: SkillId;
  /** Bản vẽ hiếm chưa học (để Kraken / tàu buôn chọn quà). */
  unlearned: string[];
  /** Sĩ quan đi cùng và cấp của họ (nhật ký trận cũ không có). */
  crew?: { id: string; lv: number }[];
}

export type GameEvent =
  /** Sĩ quan vừa dùng tài lẻ (core/crew.ts). */
  | { type: "crew"; id: string }
  | { type: "fire"; x: number; z: number; a: number; faction: Faction; weaponId: string }
  | { type: "hit"; x: number; z: number; shipId: number; damage: number; crit: boolean; faction: Faction }
  | { type: "splash"; x: number; z: number }
  | { type: "boom"; x: number; z: number; r: number; faction: Faction }
  | { type: "sunk"; x: number; z: number; shipId: number; faction: Faction }
  | { type: "load"; kind: LootKind }
  | { type: "bank"; kind: CargoKind; gold: number }
  | { type: "haul"; count: number; bonus: number }
  | { type: "drop"; kind: LootKind }
  | { type: "pickup"; kind: LootKind }
  | { type: "full" }
  | { type: "levelup"; level: number }
  | { type: "choice" }
  | { type: "card"; name: string }
  | { type: "navy" }
  | { type: "wanted"; stars: number }
  | { type: "admiral" }
  | { type: "playerSunk"; seconds: number; lost: number }
  | { type: "respawn" }
  | { type: "skill"; skill: SkillId }
  | { type: "ult"; ult: UltId; x: number; z: number; pts: number[]; ally: boolean }
  | { type: "ultReady"; ally: boolean }
  | { type: "reviveOffer" }
  | { type: "launch"; x: number; z: number }
  | { type: "hazard"; hazard: HazardId; what: "warn" | "start" | "end" }
  /** ring: đòn bị vành khiên của Vua Bão chặn tại (x, z). */
  | { type: "shield"; shipId: number; x: number; z: number; what: "hit" | "break" | "up" | "ring" }
  | { type: "strike"; x: number; z: number; r: number; kind: Strike["kind"] }
  | { type: "rock" }
  | { type: "whaleWarn"; x: number; z: number }
  | { type: "whaleWave"; x: number; z: number }
  | { type: "whaleHit"; dropped: boolean }
  | { type: "trader"; x: number; z: number }
  | { type: "traderOpen" }
  | { type: "traderLeft" }
  | { type: "robbed" }
  | { type: "trade"; name: string }
  | { type: "mapPiece"; have: number; need: number }
  | { type: "treasureMap"; x: number; z: number }
  | { type: "dug"; x: number; z: number }
  | { type: "krakenLair"; x: number; z: number }
  | { type: "krakenWake" }
  | { type: "krakenPhase" }
  | { type: "slam"; x: number; z: number; hit: boolean }
  | { type: "krakenDead"; x: number; z: number }
  | { type: "blueprint"; weaponId: string }
  | { type: "wave"; n: number; total: number }
  | { type: "aim"; x: number; z: number }
  | { type: "rail"; x: number; z: number; a: number; len: number; hit: boolean }
  | { type: "sweep"; x: number; z: number }
  | { type: "bossFade"; x: number; z: number }
  | { type: "bossAppear"; x: number; z: number }
  | { type: "bossPhase"; boss: string; phase: number }
  | { type: "pylons"; up: boolean }
  /** Tàu Móc Kéo phóng móc (len: tới chỗ trúng), dây đứt. */
  | { type: "hook"; x: number; z: number; a: number; len: number; hit: boolean }
  /** Pháo Hạm Lôi khai hỏa; mìn của Tàu Rải Mìn đổi phe; dây sét vừa có điện. */
  | { type: "siege"; x: number; z: number; a: number }
  | { type: "mineFlip"; x: number; z: number; n: number }
  | { type: "arc"; x: number; z: number }
  | { type: "unhook"; x: number; z: number }
  /** Song Sinh: một chiếc gục, sống lại. */
  | { type: "twin"; x: number; z: number; what: "down" | "up" }
  /** Vua Bão: thêm khe hở, vành vỡ, bắt đầu hút. */
  | { type: "king"; x: number; z: number; what: "gaps" | "break" | "pull" }
  | { type: "reflect"; x: number; z: number }
  | { type: "rivalHeal"; x: number; z: number }
  | { type: "rivalUlt"; ult: UltId; x: number; z: number }
  | { type: "ringShrink" }
  | { type: "holoEnd"; x: number; z: number; r: number }
  | { type: "bribed"; n: number; gold: number }
  | { type: "steal"; x: number; z: number; tx: number; tz: number }
  | { type: "towerDown"; left: number }
  | { type: "goalUp"; progress: number; goal: number }
  | { type: "stageEnd"; won: boolean; reason: string }
  | { type: "end" };


export interface PlayerInput {
  /** -1..1: tăng (+) hoặc giảm (-) buồm. */
  throttle: number;
  /** -1..1: bẻ lái; + là quay ngược chiều kim đồng hồ khi nhìn từ trên xuống. */
  turn: number;
  /** Điểm trên mặt biển để lái tới (giữ chuột). Ghi đè turn/throttle. */
  target: { x: number; z: number } | null;
  /**
   * Lái theo hướng (cần lái ảo, WASD): vector trên mặt biển, độ dài 0..1 là mức ga.
   * Ưu tiên cao nhất, ghi đè target và turn/throttle.
   */
  move: { x: number; z: number } | null;
  /** Kỹ năng bấm trong khung này. */
  skills: SkillId[];
  /** Mục tiêu được chạm đánh dấu. */
  focusId: number | null;
}

export const emptyInput = (): PlayerInput => ({ throttle: 0, turn: 0, target: null, move: null, skills: [], focusId: null });

export interface RunStats {
  gold: number;
  wood: number;
  iron: number;
  sunkMerchants: number;
  /** Tiêm kích bị hạ (không tính vào tàu tuần tra). */
  sunkFighters: number;
  sunkNavy: number;
  biggestHaul: number;
  lostCargo: number;
  sunkAdmiral: number;
  krakenKilled: number;
  treasures: number;
  timesSunk: number;
  traded: number;
  wantedPeak: number;
  /** Tổng vàng đã cất trong chuyến (kể cả phần đã tiêu ở tàu buôn lưu động). */
  goldBanked: number;
  /** Đếm cho nhiệm vụ dẫn dắt: rương đã chất, thẻ đã chọn, lần dùng kỹ năng riêng. */
  chests: number;
  cards: number;
  skills: number;
}

/** Trạng thái màn chơi (null = Biển êm / chuyến biển mở). */
export interface StageState {
  def: StageDef;
  /** Cướp hàng: số món đã chở về bến; Diệt hạm: số đợt đã xong; Chiếm đảo: số tháp đã phá; Đuổi tàu, Boss: 0/1. */
  progress: number;
  /** Diệt hạm, Boss: đợt đang đánh (−1 = chưa ra), id tàu của đợt, lúc ra đợt kế. */
  wave: number;
  waveIds: number[];
  nextWaveAt: number;
  /** Thuyền vàng / tháp pháo / boss. */
  targets: number[];
  /** Số món đã chở về bến (mọi loại màn). */
  delivered: number;
  result: "" | "won" | "lost";
  reason: string;
  /** Lúc kết thúc hẳn (chờ hiệu ứng chìm vài giây sau khi có kết quả). */
  endT: number;
  /** Lúc có kết quả, phần máu còn khi thắng (0..1). */
  doneAt: number;
  hpAtEnd: number;
  /** Hàng còn trên boong và hàng trôi vớt được lúc thắng (đổi thành thưởng). */
  swept: CargoKind[];
  stars: [boolean, boolean, boolean];
  /** Chế độ vô tận: điểm hiện tại. */
  score: number;
  /** Đang mời xem quảng cáo hồi sinh (giây còn lại, 0 = không); đã mời trong màn này chưa. */
  revive: number;
  reviveUsed: boolean;
}

export interface GameState {
  seed: number;
  /** Bán kính vùng biển (màn chơi nhỏ hơn Biển êm). */
  radius: number;
  stage: StageState | null;
  rng: Rng;
  t: number;
  /** Chuyến không giới hạn thời gian (chế độ biển êm). */
  endless: boolean;
  over: boolean;
  nextId: number;
  islands: Island[];
  home: Island;
  ships: Ship[];
  player: Ship;
  /** Lớp tàu gốc của người chơi (đã cộng bậc tàu); lớp đang dùng = gốc + thẻ. */
  baseCls: ShipClassDef;
  loadout: Loadout;
  projectiles: Projectile[];
  mines: Mine[];
  telegraphs: Telegraph[];
  loot: Loot[];
  cargo: CargoKind[];
  /** Số món đã cất trong lần cập bến hiện tại (để tính thưởng chuyến lớn). */
  haul: number;
  loadTimer: number;
  unloadTimer: number;
  respawnTimer: number;
  /** Tổng thời gian chờ của lần chìm hiện tại (để vẽ đồng hồ đếm ngược). */
  respawnTotal: number;
  skillCooldown: Record<SkillId, number>;
  windSurge: number;
  /** Kỹ năng tiến hóa đang chạy: giây còn lại; id ảo ảnh. */
  hook: number;
  bulwark: number;
  anchor: number;
  decoyId: number;
  decoyT: number;
  ult: UltState;
  strikes: Strike[];
  beams: Beam[];
  boss: BossState | null;
  /** Dây móc đang giữ tàu phe ta; dây sét nối hai tàu địch. */
  tethers: Tether[];
  arcs: Arc[];
  /** Vòng bão đấu trường (null ngoài đấu trường). */
  ring: { r: number; tick: number; warned: boolean } | null;
  /** Địch mạnh theo màn: nhân máu, nhân sát thương. */
  foe: FoeScale;
  hazard: HazardState;
  drones: Drone[];
  /** Sĩ quan đi cùng và giờ chờ tài lẻ; tàu địch đang bị Mắt Ưng chỉ điểm (id, giây còn lại, phần sát thương thêm). */
  crew: CrewMate[];
  mark: { id: number; t: number; v: number } | null;
  /** Lão Sẹo hô bắn dồn: giây còn lại, phần tốc độ bắn thêm. */
  rush: { t: number; v: number } | null;
  /** Lượt hồi sinh thêm (xem quảng cáo). */
  extraLives: number;
  /** Chơi chung: tàu đồng đội (người chơi thứ hai), cấu hình của nó, giây chờ hồi sinh. */
  ally: Ship | null;
  allyLoadout: Loadout | null;
  allyRespawn: number;
  /** Đồng đội: tuyệt kỹ riêng, Tăng tốc (giây còn lại, giây hồi). */
  allyUlt: UltState;
  allySurge: number;
  allySurgeCd: number;
  /** Mẫu hạm đang có: nhịp thả tiêm kích, tàu tuần tra, khoang kế tiếp, tàu đã thả. */
  carriers: { id: number; launch: number; patrol: number; k: number; fighters: number[]; patrols: number[] }[];
  focusId: number | null;
  xp: number;
  level: number;
  nextLevelXp: number;
  /** Tổng Ngọc Biển trong chuyến (cộng vào kinh nghiệm thuyền trưởng). */
  runXp: number;
  /** Chỉ số cộng dồn (sĩ quan + bậc tàu + thẻ). */
  mods: Mods;
  /** Nguyên tố gắn vào mọi vũ khí (tỉ lệ). */
  elements: Partial<Record<StatusEffectType, number>>;
  /** Số tag theo vũ khí đang lắp (để tính cộng hưởng). */
  tags: Record<WeaponTag, number>;
  cardsTaken: Record<string, number>;
  /** Thẻ đang chờ chọn (null = không) và số lần lên cấp còn chờ. */
  choice: CardOffer[] | null;
  pendingLevels: number;
  /** Truy nã 0..3 sao (số thực, hiện phần nguyên). */
  wanted: number;
  lastCrime: number;
  admiralSpawned: boolean;
  lastNavySpawn: number;
  /** Đồ nhỏ bỏ túi trong chuyến (không chiếm ô khoang). */
  pocket: { pearls: number; shards: number; maps: number };
  /** Bản vẽ nhận được trong chuyến (cộng vào hồ sơ khi hết chuyến). */
  blueprints: string[];
  happen: Happenings;
  /** Kỹ năng riêng đang chạy: Lướt sóng (giây phóng còn lại), Khóa kho (giây còn lại). */
  dash: number;
  holdLock: number;
  /** Lúc rơi hàng gần nhất (nội tại Thuyền Mành). */
  lastDrop: number;
  /** Số giây người chơi không giao tranh (không trúng đạn, không có mục tiêu): để Thợ mộc tự hồi máu. */
  calm: number;
  stats: RunStats;
  events: GameEvent[];
}
