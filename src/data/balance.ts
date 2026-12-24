import type { CargoKind, LootDef } from "./types";

// Mốc cân bằng khởi đầu, theo mục "Hệ thống chơi" trong GDD. Đổi số ở đây, không sửa logic.
export const BALANCE = {
  /** Bước mô phỏng cố định (giây). 30 lần/giây theo GDD. */
  fixedDt: 1 / 30,
  /** Độ dài một chuyến (giây). GDD: 8–12 phút; M0 rút ngắn để chơi thử nhanh. */
  runSeconds: 360,
  worldRadius: 120,
  /** Tàu buôn, thuyền vàng bỏ chạy: trong dải này sát mép bản đồ thì bẻ lái men theo mép (chạy vòng), không ép vào biên. */
  fleeEdgeMargin: 14,

  cargo: {
    slowPerItem: 0.06,
    maxSlow: 0.45,
    loadInterval: 0.5,
    unloadInterval: 0.28,
    dockRadius: 3.2,
    dockMaxSpeed: 2.6,
    floatSeconds: 20,
    pickupRadius: 1.6,
    /** Thưởng chuyến lớn: n × (n − 1) × bonusK. */
    bonusK: 5,
  },

  /** Nội tại Thuyền Mành: trúng đạn rơi hàng tối đa 1 lần mỗi chừng này giây. */
  steadyHoldGap: 8,
  /** Chìm tàu: chờ base giây, mỗi lần chìm sau trong cùng chuyến/màn +perExtra, tối đa max; ra lại được miễn thương. */
  respawn: { base: 10, perExtra: 3, max: 20, invuln: 2 },

  ship: {
    /** Tỉ lệ tốc độ xoay khi đứng yên. */
    standstillTurn: 0.65,
    drag: 1.2,
    brake: 7,
    hardHitSpeed: 3.5,
    /** Đâm đá: sát thương mức chương 1, nhân theo màn như đòn của địch (foeScale). */
    rockDamage: 15,
    /** Đậu gần trạm nhà: hồi mỗi giây chừng này phần máu tối đa. */
    homeRepair: 0.03,
    /** Thợ mộc tự hồi máu sau chừng này giây không giao tranh. */
    calmRegenAfter: 3,
  },

  /** Lái theo hướng (cần lái ảo, phím WASD): tàu vẫn có quán tính và bán kính quay của nó. */
  steer: {
    /** Độ lệch giữa hướng muốn đi và mũi tàu (radian) mà từ đó tàu tự giảm ga để quay gấp. */
    sharpTurn: 1.6,
    /** Mức ga khi quay gấp (tỉ lệ tốc độ tối đa): vòng quay hẹp hơn, dễ lái hơn. */
    sharpTurnSpeed: 0.45,
    /** Giảm ga tối đa khi lệch gần tới ngưỡng quay gấp. */
    turnSlow: 0.4,
    /** Hỗ trợ men bờ: trong khoảng này (đơn vị) mà hướng lái chĩa vào đảo thì bẻ theo tiếp tuyến bờ. */
    coastAssist: 1.8,
  },

  combat: {
    critChance: 0.1,
    critMult: 1.6,
    hitRadius: 1.25,
    /** Đạn bay vòng: độ cao đỉnh (chỉ để vẽ). */
    arcHeight: 1.6,
  },

  /** Khiên năng lượng: chờ bao lâu sau lần trúng cuối mới hồi, chờ lâu hơn khi khiên vỡ, hồi bao nhiêu phần khiên mỗi giây. */
  shield: { delay: 3, breakDelay: 5, regenFrac: 0.16 },

  skills: {
    windSurge: { cooldown: 10, duration: 3, speedMult: 1.6, turnMult: 1.5 },
    focusVolley: { cooldown: 14, damageMult: 1.25 },
    patch: { cooldown: 20, healFrac: 0.2 },
    /** Xuồng Tia Chớp: phóng ngắn, miễn thương trong lúc phóng. */
    dash: { cooldown: 7, duration: 0.45, speedMult: 2.4, invuln: 0.5 },
    /** Tàu Pháo: mưa đạn cối xuống vùng quanh mục tiêu (bắn từ mọi phía, không cần xoay mạn). */
    barrage: { cooldown: 16, shells: 7, spread: 2.4, damage: 55, aoe: 1.8, range: 16, minFlight: 0.7, maxFlight: 1.35 },
    /** Thuyền Mành: chằng chặt hàng, không rơi món nào. */
    lockHold: { cooldown: 18, duration: 5 },
    // ---- kỹ năng tiến hóa (cấp tàu 5) ----
    /** Cánh Én: ảo ảnh bay thẳng kéo mọi hỏa lực, tan vỡ thì làm tê liệt địch sát nó. */
    decoy: { cooldown: 13, duration: 3.2, speed: 3.4, shockRadius: 4.5, shock: 1.3 },
    /** Ong Lửa: ba thùng plasma cháy thả sau đuôi. */
    fireraft: { cooldown: 12, count: 3, damage: 88, aoe: 2.9, trigger: 2.0, life: 10, armorPen: 15, burn: 5 },
    /** Tinh Ưng: tia kéo hàng trôi, giật hàng tàu buôn gần nhất, khóa chặt vài tàu địch gần nhất (tê liệt, vỏ hở). */
    hook: { cooldown: 11, duration: 1.7, radius: 17, pull: 15, merchant: 13, steal: 2, grab: { range: 11, n: 2, stun: 1.8, breach: 5 } },
    /** Khiên Đồng: giảm sát thương nhận vào, bật một phần đạn. */
    bulwark: { cooldown: 14, duration: 4.2, mult: 0.38, reflect: 0.6, reflectDamage: 1.4 },
    /** Thành Nổi: đứng yên, giáp dày, bắn nhanh. */
    anchor: { cooldown: 20, duration: 5, mult: 0.62, rate: 2.0, speed: 0.12 },
    /** Long Pháo: một phát siêu xa xuyên thẳng hàng. */
    lance: { cooldown: 13, warn: 0.28, damage: 300, length: 30, width: 1.1, armorPen: 34 },
    /** Phú Thương: trả vàng, đội tuần tra gần đó ngừng bắn một lúc, bớt một sao truy nã. */
    bribe: { cooldown: 20, gold: 30, radius: 15, truce: 6.5 },
    /** Mành Hỏa Tiễn: loạt hỏa tiễn tự dẫn xòe quạt. */
    rockets: { cooldown: 13, count: 12, damage: 42, aoe: 1.3, speed: 11, turn: 3.2, life: 2.6, armorPen: 10, spreadDeg: 150 },
  },

  spawn: {
    merchants: 4,
    merchantRespawn: 8,
    /** Số tàu hải quân mong muốn theo thời gian chuyến (giây). */
    navySchedule: [
      { at: 40, count: 1 },
      { at: 140, count: 2 },
      { at: 250, count: 3 },
    ],
    navyMinGap: 12,
    navyKeepDistance: 7,
  },

  /** Ngọc Biển: lần lên cấp đầu cần firstLevel, mỗi cấp sau ×growth. Cất mỗi món hàng cũng được Ngọc Biển. */
  xp: {
    firstLevel: 5,
    growth: 1.18,
    perBanked: 1,
    treasure: 5,
    /** Tàu lớn (cho từ `big` kinh nghiệm): trả dần thành `parts` phần theo máu nó mất, để trận boss lên cấp đều tay chứ không dồn hết vào lúc đã thắng. */
    big: 30,
    parts: 10,
  },

  /** Truy nã 0–3 sao (GDD "Kẻ thù bản đầu"). */
  wanted: {
    max: 3,
    /** Cướp tàu buôn là tội chính (3 chiếc = 1 sao); đánh chìm hải quân cũng bị ghi sổ. */
    perNavy: 0.2,
    perMerchant: 0.34,
    perRob: 1,
    /** Sau bao lâu không gây án thì sao bắt đầu giảm, và giảm 1 sao mất bao lâu (giây). */
    calmAfter: 20,
    decaySeconds: 50,
    /** Trần số tàu tuần tra cùng lúc (chưa tính Đô đốc). */
    maxPatrols: 4,
    /** Mỗi sao thêm 1 tàu hải quân và rút ngắn khoảng chờ giữa hai lần xuất hiện. */
    gapPerStar: 0.15,
    /** Đô đốc Sắt xuất hiện khi đủ số sao này (một lần mỗi chuyến), sau giây thứ: */
    admiralStars: 3,
    admiralAfter: 90,
  },

  /** Sự kiện trong chuyến (GDD "Sự kiện trong chuyến"). */
  events: {
    /** Cá voi trồi lên trong khoảng thời gian này; cảnh báo 3 giây rồi sóng lan ra. */
    whaleWindow: [70, 280] as [number, number],
    whaleWarn: 3,
    whaleDistance: 7.5,
    waveSpeed: 9,
    waveWidth: 1.6,
    waveMaxRadius: 42,
    /** Chở từ chừng này món và chạy quá nửa tốc độ thì sóng làm rơi 1 món. */
    waveCargo: 5,
    waveSpeedFrac: 0.5,

    traderChance: 0.7,
    traderWindow: [90, 160] as [number, number],
    traderStay: 100,
    traderDock: 3.6,
    /** Giá ở tàu buôn lưu động (trả bằng vàng đã cất trong chuyến). */
    traderPrices: { card: 120, repair: 60, shards: 140, map: 90, blueprint: 260 },

    /** Tỉ lệ rơi mảnh bản đồ / mảnh bản vẽ khi đánh chìm tàu. */
    mapDrop: { navy: 0.22, merchant: 0.12 } as Record<string, number>,
    shardDrop: 0.05,
    mapPieces: 2,
    digRadius: 2.8,
    digSeconds: 2,
    digMaxSpeed: 1.6,
    treasureChests: 3,
  },

  /** Boss Kraken Vực Thẳm: hai giai đoạn (GDD "Kẻ thù bản đầu", quy tắc boss). */
  kraken: {
    /** Vực Thẳm mở ra ở giây này của chuyến. */
    lairAt: 170,
    awakenRadius: 9,
    /** Vùng Kraken với tới; ra ngoài vùng ngủ lại sau sleepAfter giây. */
    domain: 18,
    leaveRadius: 26,
    sleepAfter: 12,
    tentacles: 4,
    phase2Tentacles: 2,
    /** Vùng đỏ báo trước tối thiểu 1,2 giây (GDD). */
    telegraph: 1.4,
    slamRadius: 2.2,
    slamDamage: 55,
    upTime: 3.2,
    downTime: [1.2, 2.6] as [number, number],
    /** Giai đoạn 2 khi đã chặt đủ xúc tu (và đánh ít nhất phase2Min giây), hoặc sau phase2After giây. */
    phase2Kills: 3,
    phase2Min: 25,
    phase2After: 45,
    regrow: 6,
    vortexRadius: 16,
    vortexPull: 1.4,
    vortexSwirl: 0.8,
  },
};

export const LOOT: Record<CargoKind, LootDef> = {
  chest: { kind: "chest", gold: 50, wood: 0, iron: 0 },
  crate: { kind: "crate", gold: 20, wood: 3, iron: 0 },
  ironbox: { kind: "ironbox", gold: 10, wood: 0, iron: 3 },
};

export function haulBonus(n: number): number {
  return n >= 2 ? n * (n - 1) * BALANCE.cargo.bonusK : 0;
}
