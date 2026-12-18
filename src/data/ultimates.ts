// Tuyệt kỹ của bốn phi thuyền người chơi: thanh năng lượng 100 nạp bằng sát thương gây ra, tàu địch bị hạ và hàng chở về
// (không tự nạp theo thời gian). Đầy thì bấm nút tuyệt kỹ. Mọi con số ở đây; lõi ở core/ultimate.ts.

export type UltId = "chain" | "beam" | "meteor" | "hole";

export const ULT_INFO: Record<UltId, { name: string; short: string; desc: string; icon: string }> = {
  chain: { name: "Xích Lôi Điện", short: "Xích lôi", desc: "Sét nhảy 6 lần qua các tàu địch (dội lại tàu lớn khi ít địch), sát thương giảm dần, làm tê liệt vũ khí 1,5 giây", icon: "ultChain" },
  beam: { name: "Pháo Đầu Lâu", short: "Pháo Đầu Lâu", desc: "Tia plasma lớn bắn từ mũi tàu 2,5 giây, xuyên mọi tàu địch; tàu chậm lại, lái để quét tia", icon: "ultBeam" },
  meteor: { name: "Mưa Sao Băng", short: "Sao băng", desc: "12 thiên thạch rơi trong 3 giây quanh mục tiêu, mỗi viên nổ lan", icon: "ultMeteor" },
  hole: { name: "Hố Đen", short: "Hố đen", desc: "Hố đen 4 giây trước mũi tàu hút tàu nhỏ và hàng trôi; hàng hút tới tâm rơi thẳng vào khoang", icon: "ultHole" },
};

export const ULT = {
  max: 100,
  /** Năng lượng nạp: mỗi điểm sát thương gây ra, mỗi tàu địch bị hạ (boss gấp 3), mỗi món chở về bến. */
  perDamage: 0.055,
  perKill: 6,
  perDelivery: 3,
  /** Xích Lôi Điện: tầm tìm mục tiêu đầu, tầm nhảy, sát thương đầu, giảm mỗi lần nhảy, thời gian tê liệt. */
  chain: { targets: 6, range: 10, jump: 7, damage: 140, falloff: 0.8, stun: 1.5, armorPen: 12, maxHits: 3 },
  /** Pháo Đầu Lâu: thời gian, chiều dài, bề rộng, sát thương mỗi giây (chia nhịp), tốc độ tàu khi bắn. */
  beam: { duration: 2.5, length: 15, width: 1.6, dps: 140, tick: 0.25, slow: 0.45, armorPen: 20 },
  /** Mưa Sao Băng: số viên, thời gian rơi hết, độ toả quanh mục tiêu, sát thương, nổ lan, tầm chọn mục tiêu, thời gian một viên rơi. */
  meteor: { count: 12, duration: 3, spread: 3.2, damage: 70, aoe: 2.0, range: 18, fall: 0.6, armorPen: 15 },
  /** Hố Đen: thời gian, cách mũi tàu, bán kính hút, tốc độ hút tối đa, sát thương mỗi giây, bán kính hút hàng, bán kính thu hàng. */
  hole: { duration: 4, ahead: 6, radius: 7, pull: 6, dps: 45, tick: 0.25, lootRadius: 9, lootPull: 7, collect: 1.2, armorPen: 10 },
  /** Mỗi điểm thẻ "Ổn định trường" kéo dài thời gian thêm phần trăm này; Xích Lôi thêm mục tiêu thay vì thời gian. */
  chainPerTime: 8,
} as const;
