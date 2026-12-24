import type { Cost } from "./progression";
import type { ModelKind, SkillId } from "./types";
import type { Mods } from "./upgrades";

// Tiến hóa tàu (GDD v2, mục "Tàu"): ở cấp 5 chọn 1 trong 2 hướng, mỗi hướng có dáng riêng, kỹ năng riêng thay kỹ năng
// gốc và chỉ số tăng riêng ở cấp 6–8. Mở ở cấp thuyền trưởng 12; đổi sang hướng kia tốn 3 Ngọc Sao, giữ nguyên cấp.

export type Branch = "a" | "b";

export interface BranchDef {
  ship: string;
  branch: Branch;
  name: string;
  role: string;
  model: ModelKind;
  skill: SkillId;
  /** Cộng ngay khi tiến hóa (cấp 5) và thêm mỗi cấp 6–8. armorPct: +% giáp gốc. */
  start: Partial<Mods> & { armorPct?: number };
  perLevel: Partial<Mods> & { armorPct?: number };
  /** Cộng lượng khiên năng lượng (phần). */
  shield?: number;
  desc: string;
}

export const BRANCHES: BranchDef[] = [
  {
    ship: "sloop", branch: "a", name: "Cánh Én", role: "Né tránh", model: "sloopA", skill: "decoy",
    start: { speed: 0.05, crit: 0.05, damage: 0.09, maxHp: 0.06 }, perLevel: { speed: 0.02, crit: 0.02, damage: 0.05, maxHp: 0.06, reload: 0.02 },
    desc: "Nhanh nhất tinh hệ. Thả ảo ảnh cho địch bắn vào rồi vòng ra sau lưng chúng.",
  },
  {
    ship: "sloop", branch: "b", name: "Ong Lửa", role: "Đốt phá", model: "sloopB", skill: "fireraft",
    start: { damage: 0.12, statusDur: 0.2, maxHp: 0.1 }, perLevel: { damage: 0.09, statusDur: 0.08, maxHp: 0.09, aoe: 0.05 },
    desc: "Mũi bọc thép, bụng đầy plasma cháy. Lướt qua trước mặt địch rồi để lại biển lửa.",
  },
  {
    ship: "brig", branch: "a", name: "Tinh Ưng", role: "Cướp hàng", model: "brigA", skill: "hook",
    start: { speed: 0.05, pickup: 0.3, cargo: 1, damage: 0.16, maxHp: 0.12 }, perLevel: { speed: 0.02, damage: 0.09, maxHp: 0.09, bankGold: 0.04, reload: 0.03 },
    desc: "Tia kéo hai bên cánh giật hàng khỏi tàu buôn mà không cần bắn hạ.",
  },
  {
    ship: "brig", branch: "b", name: "Khiên Đồng", role: "Chịu đòn", model: "brigB", skill: "bulwark",
    start: { maxHp: 0.14, armorPct: 0.3 }, perLevel: { maxHp: 0.1, armorPct: 0.1, damage: 0.05, regen: 0.001 }, shield: 0.4,
    desc: "Hai mạn bọc giáp đồng. Đứng giữa vòng vây mà bật đạn trả lại.",
  },
  {
    ship: "frigate", branch: "a", name: "Thành Nổi", role: "Pháo đài", model: "frigateA", skill: "anchor",
    start: { maxHp: 0.06, armorPct: 0.12, damage: 0.03 }, perLevel: { maxHp: 0.07, armorPct: 0.06, damage: 0.05, reload: 0.02 }, shield: 0.5,
    desc: "Thêm một tầng pháo và giáp thép. Neo lại một chỗ rồi bắn như bão.",
  },
  {
    ship: "frigate", branch: "b", name: "Long Pháo", role: "Bắn tỉa", model: "frigateB", skill: "lance",
    start: { range: 0.08, damage: 0.12, crit: 0.04 }, perLevel: { damage: 0.09, range: 0.02, crit: 0.02, maxHp: 0.06 },
    desc: "Nòng đại pháo chạy suốt thân, đầu rồng ở mũi. Một phát xuyên cả hàng địch.",
  },
  {
    ship: "junk", branch: "a", name: "Phú Thương", role: "Kinh tế", model: "junkA", skill: "bribe",
    start: { bankGold: 0.1, cargo: 2, maxHp: 0.08 }, perLevel: { bankGold: 0.05, cargo: 0.5, maxHp: 0.09, damage: 0.07, regen: 0.001 }, shield: 0.2,
    desc: "Ba buồm vàng, đèn lồng rực rỡ. Tiền nói chuyện thay cho đại bác.",
  },
  {
    ship: "junk", branch: "b", name: "Mành Hỏa Tiễn", role: "Chiến đấu", model: "junkB", skill: "rockets",
    start: { damage: 0.12, aoe: 0.15 }, perLevel: { damage: 0.08, aoe: 0.06, maxHp: 0.06, reload: 0.03 },
    desc: "Giàn phóng thay cho nửa khoang hàng: mười hai hỏa tiễn tự tìm địch.",
  },
];

export const branchOf = (ship: string, branch: string): BranchDef | undefined => BRANCHES.find((b) => b.ship === ship && b.branch === branch);

export const EVOLVE = {
  /** Cấp tàu lúc tiến hóa, cấp thuyền trưởng cần đạt; giá đổi hướng. */
  level: 5,
  captain: 12,
  respec: { pearls: 3 } as Cost,
};
