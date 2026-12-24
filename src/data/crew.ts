import type { Cost } from "./progression";
import type { Mods } from "./upgrades";

// Sĩ quan (Quán rượu): bảy người, mỗi người 5 cấp. Ba thứ mỗi người mang lên tàu:
//  - chỉ số nền, lớn dần theo cấp;
//  - một "tài lẻ" tự kích hoạt trong trận khi gặp đúng lúc (core/crew.ts), hiện chân dung và câu hô ngắn;
//  - cặp ăn ý: hai người hợp nhau cùng lên tàu thì thêm một chỉ số nhỏ.
// Kinh nghiệm tới từ các trận đi cùng; đủ kinh nghiệm thì trả phí để thăng cấp.

export type OfficerId = "navigator" | "gunner" | "carpenter" | "purser" | "bosun" | "seer" | "marksman";

export const CREW = {
  max: 5,
  /** Kinh nghiệm cộng dồn cần cho cấp 2, 3, 4, 5. */
  need: [12, 50, 140, 320],
  /** Kinh nghiệm mỗi trận đi cùng; thua mà đánh chưa tới minTime giây thì không tính. */
  xp: { win: 2, lose: 1, minTime: 40 },
  /** Phí thăng lên cấp 2, 3, 4, 5. */
  cost: [{ gold: 400 }, { gold: 1200, shards: 3 }, { gold: 3200, pearls: 3 }, { gold: 7500, pearls: 8 }] as Cost[],
  /** Máu dưới mức này là nguy: Hoa tiêu và Thợ mộc ra tay. */
  danger: 0.35,
  /** Tầm Pháo thủ coi là giáp mặt, bắn dồn mấy giây; tầm Xạ thủ chỉ điểm, dấu chỉ điểm giữ mấy giây. */
  meet: 13,
  rushTime: 4,
  spot: 17,
  markTime: 7,
  /** Kế toán: cất từ chừng này món một lần mới chốt sổ. */
  haul: 3,
};

export interface Talent {
  name: string;
  /** Câu hô trong trận, ba bốn chữ. */
  shout: string;
  icon: string;
  /** Câu mô tả ở cấp lv (1..5). */
  desc: (lv: number) => string;
  /** Giây chờ giữa hai lần, theo cấp (0 = không tính giờ). */
  cd: number[];
  /** Con số của tài lẻ theo cấp. */
  v: number[];
  /** Phần cộng vào lực chiến, theo cấp. */
  power: number[];
}

export interface OfficerDef {
  id: OfficerId;
  name: string;
  role: string;
  cost: Cost;
  /** Chỉ số nền theo cấp 1..5. */
  stats: Partial<Record<keyof Mods, number[]>>;
  talent: Talent;
  /** Chân dung pixel 10×10 (ký tự → màu trong src/ui/icons.ts). */
  portrait: string[];
}

const pct = (v: number): number => Math.round(v * 100);
/** Giá trị theo cấp của một dãy số trong bảng dưới. */
export const atLv = (a: number[], lv: number): number => a[Math.max(1, Math.min(a.length, lv)) - 1] ?? 0;

const T = {
  way: { cd: [40, 36, 32, 28, 24], v: [0, 0, 0, 0, 0], power: [0.01, 0.01, 0.012, 0.012, 0.015] },
  load: { cd: [20, 19, 18, 17, 15], v: [0.15, 0.17, 0.19, 0.22, 0.25], power: [0.035, 0.038, 0.042, 0.046, 0.052] },
  mend: { cd: [60, 55, 50, 45, 40], v: [0.12, 0.13, 0.15, 0.17, 0.2], power: [0.02, 0.023, 0.027, 0.031, 0.037] },
  sum: { cd: [0, 0, 0, 0, 0], v: [0.5, 0.75, 1, 1.25, 1.6], power: [0, 0, 0, 0, 0] },
  hold: { cd: [14, 12, 10, 8, 6], v: [0, 0, 0, 0, 0], power: [0, 0, 0, 0, 0] },
  luck: { cd: [0, 0, 0, 0, 0], v: [4, 4, 3, 3, 2], power: [0.01, 0.01, 0.015, 0.015, 0.02] },
  spot: { cd: [15, 15, 14, 13, 12], v: [0.15, 0.17, 0.19, 0.22, 0.25], power: [0.035, 0.038, 0.042, 0.046, 0.052] },
};

export const OFFICERS: OfficerDef[] = [
  {
    id: "navigator", name: "Bà Ba Tinh Đồ", role: "Hoa tiêu", cost: { gold: 300 }, stats: { speed: [0.08, 0.085, 0.09, 0.1, 0.11] },
    talent: { ...T.way, name: "Đường tắt", shout: "Lối này!", icon: "speed", desc: (lv) => `Bị móc hoặc máu dưới ${pct(CREW.danger)}%: tự bật Tăng tốc. ${atLv(T.way.cd, lv)} giây một lần.` },
    portrait: ["...rrrr...", "..rrrrrr..", "..ssssss..", ".sseesees.", ".ssssssss.", "..ssmmss..", "...ssss...", "..bbbbbb..", ".bbbwwbbb.", ".bbbbbbbb."],
  },
  {
    id: "gunner", name: "Lão Sẹo", role: "Pháo thủ", cost: { gold: 350 }, stats: { reload: [0.06, 0.07, 0.08, 0.09, 0.1] },
    talent: { ...T.load, name: "Nạp hết", shout: "Nạp hết, bắn!", icon: "reload", desc: (lv) => `Giáp mặt địch: mọi khẩu nạp xong ngay, bắn nhanh thêm ${pct(atLv(T.load.v, lv))}% trong ${CREW.rushTime} giây. ${atLv(T.load.cd, lv)} giây một lần.` },
    portrait: ["..kkkkkk..", ".kkkkkkkk.", "..ssssss..", ".skkesses.", ".ssssssrs.", "..sgggss..", "...gggg...", "..rrrrrr..", ".rrrkkrrr.", ".rrrrrrrr."],
  },
  {
    id: "carpenter", name: "Út Đục", role: "Thợ mộc", cost: { gold: 400 }, stats: { regen: [0.007, 0.008, 0.009, 0.01, 0.012] },
    talent: { ...T.mend, name: "Vá nóng", shout: "Để em vá!", icon: "patch", desc: (lv) => `Máu dưới ${pct(CREW.danger)}%: vá ngay ${pct(atLv(T.mend.v, lv))}% máu. ${atLv(T.mend.cd, lv)} giây một lần.` },
    portrait: ["...yyyy...", "..yyyyyy..", "..ssssss..", ".sseesses.", ".ssssssss.", "..ssmmss..", "...ssss...", "..oooooo..", ".ooOOOOoo.", ".oooooooo."],
  },
  {
    id: "purser", name: "Cô Tư Sổ Sách", role: "Kế toán", cost: { gold: 450 }, stats: { bankGold: [0.08, 0.1, 0.12, 0.15, 0.2] },
    talent: { ...T.sum, name: "Chốt sổ", shout: "Có lời rồi!", icon: "coin", desc: (lv) => `Cất từ ${CREW.haul} món một lần: thưởng chuyến hàng thêm ${pct(atLv(T.sum.v, lv))}%.` },
    portrait: ["..kkkkkk..", ".kkkkkkkk.", ".kssssssk.", ".kseesesk.", ".kssssssk.", "..ssmmss..", "...ssss...", "..gggggg..", ".ggyyyygg.", ".gggggggg."],
  },
  {
    id: "bosun", name: "Chú Rùa", role: "Phi hành đoàn trưởng", cost: { gold: 500 }, stats: { cargo: [1, 1, 1, 2, 2], cargoSlow: [0, 0.003, 0.006, 0.006, 0.01] },
    talent: { ...T.hold, name: "Giữ chặt", shout: "Còn nguyên!", icon: "lock", desc: (lv) => `Trúng đạn mà sắp rơi hàng thì giữ lại. ${atLv(T.hold.cd, lv)} giây một lần.` },
    portrait: ["..bbbbbb..", ".bbbbbbbb.", "..ssssss..", ".sseesees.", ".ssssssss.", ".sggggggs.", "..gggggg..", "..wwbbww..", ".wwbbbbww.", ".wbbbbbbw."],
  },
  {
    id: "seer", name: "Thầy Lù", role: "Thầy bói", cost: { gold: 600 }, stats: { extraChoice: [1, 1, 1, 1, 1], ultCharge: [0, 0.03, 0.06, 0.09, 0.12] },
    talent: { ...T.luck, name: "Điềm lành", shout: "Lá này tốt!", icon: "cards", desc: (lv) => `Cứ ${atLv(T.luck.v, lv)} lần lên cấp chắc chắn có một thẻ Hiếm trở lên.` },
    portrait: ["....pp....", "...pppp...", "..pppppp..", "..ssssss..", ".sseesees.", ".ssssssss.", "..swwwws..", "...wwww...", "..pppppp..", ".pppyyppp."],
  },
  {
    id: "marksman", name: "Mắt Ưng", role: "Xạ thủ", cost: { gold: 550 }, stats: { crit: [0.05, 0.06, 0.07, 0.08, 0.09] },
    talent: { ...T.spot, name: "Chỉ điểm", shout: "Nhắm nó!", icon: "crit", desc: (lv) => `Đánh dấu tàu trâu nhất trong tầm ${CREW.markTime} giây: nó chịu thêm ${pct(atLv(T.spot.v, lv))}% sát thương. ${atLv(T.spot.cd, lv)} giây một lần.` },
    portrait: ["..rrrrrr..", ".rrrrrrrr.", "..ssssss..", ".skkkssks.", ".ssssssss.", "..ssmmss..", "...ssss...", "..kkkkkk..", ".kkkrrkkk.", ".kkkkkkkk."],
  },
];

export const officer = (id: string): OfficerDef | undefined => OFFICERS.find((o) => o.id === id);

/** Cặp ăn ý: cùng ở trên tàu thì cộng thêm. */
export interface CrewPair {
  a: OfficerId;
  b: OfficerId;
  mods: Partial<Mods>;
}
export const CREW_PAIRS: CrewPair[] = [
  { a: "gunner", b: "marksman", mods: { damage: 0.03 } },
  { a: "navigator", b: "bosun", mods: { speed: 0.04 } },
  { a: "carpenter", b: "purser", mods: { maxHp: 0.05 } },
  { a: "seer", b: "gunner", mods: { ultPower: 0.08 } },
];

/** Chỉ số nền của một sĩ quan ở cấp lv. */
export function officerMods(o: OfficerDef, lv: number): Partial<Mods> {
  const m: Partial<Mods> = {};
  for (const [k, a] of Object.entries(o.stats) as [keyof Mods, number[]][]) if (atLv(a, lv)) m[k] = atLv(a, lv);
  return m;
}
