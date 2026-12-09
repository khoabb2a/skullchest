// Hải đồ thế giới (GDD v2 + mockup giao diện 09/12/2026): 6 vùng biển, mỗi vùng 3 chương, mỗi chương 10 màn.
// Chương có trong STAGES/CHAPTERS thì chơi được; chương chỉ có tên ở đây là "sắp mở" (đã có tranh bản đồ, chưa có màn).

export interface RegionDef {
  id: number;
  name: string;
  /** Một câu giới thiệu trên hải đồ. */
  desc: string;
  /** Các chương thuộc vùng, theo thứ tự (số chương toàn game). */
  chapters: number[];
}

export const REGIONS: RegionDef[] = [
  { id: 1, name: "Quần Đảo Dừa", desc: "Vịnh nông, tàu buôn đông, hải quân tuần tra lỏng lẻo.", chapters: [1, 2, 3] },
  { id: 2, name: "Vịnh Bão Táp", desc: "Sét đánh quanh năm, vách đá dựng đứng.", chapters: [4, 5, 6] },
  { id: 3, name: "Rạn San Hô Đỏ", desc: "Rạn san hô sắc như dao, cá mập rình dưới nước.", chapters: [7, 8, 9] },
  { id: 4, name: "Biển Băng", desc: "Núi băng trôi, hải lộ đóng băng theo mùa.", chapters: [10, 11, 12] },
  { id: 5, name: "Đảo Núi Lửa", desc: "Dung nham chảy ra biển, khói che kín trời.", chapters: [13, 14, 15] },
  { id: 6, name: "Hang Đầu Lâu", desc: "Hang ổ cuối cùng. Chưa ai trở về kể lại.", chapters: [16, 17, 18] },
];

/** Tên các chương chưa làm (đã có tranh bản đồ ở vùng 1). */
export const CHAPTER_NAMES: Record<number, string> = {
  2: "Rạn Cá Mập",
  3: "Đảo Sọ Khỉ",
};

export function regionOfChapter(chapter: number): RegionDef | undefined {
  return REGIONS.find((r) => r.chapters.includes(chapter));
}
