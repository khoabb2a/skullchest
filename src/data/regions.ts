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
  { id: 1, name: "Vành Đai Thiên Thạch", desc: "Thiên thạch trôi dày, tàu buôn đông, đội tuần tra lỏng lẻo. Hiểm họa: mưa thiên thạch.", chapters: [1, 2, 3] },
  { id: 2, name: "Tinh Vân Bão Điện", desc: "Tinh vân tích điện, sét đánh quanh năm. Hiểm họa: bão điện từ tắt khiên.", chapters: [4, 5, 6] },
  { id: 3, name: "Cụm Tinh Thể Đỏ", desc: "Bụi tinh thể đỏ che tầm nhìn, lính đánh thuê rình trong bụi. Hiểm họa: tinh vân giảm tầm bắn.", chapters: [7, 8, 9] },
  { id: 4, name: "Vành Băng", desc: "Sao chổi băng trôi, tinh lộ đóng băng theo mùa. Hiểm họa: mưa sao chổi băng.", chapters: [10, 11, 12] },
  { id: 5, name: "Hành Tinh Dung Nham", desc: "Dung nham phun ra không gian, gió mặt trời dữ dội. Hiểm họa: bão mặt trời tắt khiên.", chapters: [13, 14, 15] },
  { id: 6, name: "Hố Đen Đầu Lâu", desc: "Hang ổ cuối cùng bên miệng hố đen. Chưa ai trở về kể lại. Hiểm họa: giếng hấp dẫn.", chapters: [16, 17, 18] },
];

/** Tên các chương chưa làm (đã có tranh bản đồ ở vùng 1). */
export const CHAPTER_NAMES: Record<number, string> = {
  2: "Bãi Xác Tàu",
  3: "Hành Tinh Sọ Khỉ",
};

export function regionOfChapter(chapter: number): RegionDef | undefined {
  return REGIONS.find((r) => r.chapters.includes(chapter));
}
