// Mẹo hiện trên màn hình chìm tàu: mỗi lần một câu, nhắc cơ chế người chơi hay quên.
export const TIPS: readonly string[] = [
  "Pháo chỉ tự bắn khi địch nằm trong góc mạn: xoay mạn tàu về phía địch.",
  "Chở càng nhiều hàng tàu càng chậm. Về cảng cất bớt trước khi đánh tiếp.",
  "Trúng đạn là rơi món trên cùng. Vớt lại hàng trôi trước khi nó tan mất.",
  "Vá tàu đổi một món hàng lấy máu: dùng khi sắp nổ tàu.",
  "Tăng tốc giúp chạy thoát và gỡ Hỏng động cơ.",
  "Vòng đỏ là chỗ đạn sắp rơi: lái ra khỏi vòng.",
  "Bấm vào một tàu địch để dồn hỏa lực vào nó.",
  "Truy nã càng cao, đội tuần tra càng đông. Yên ắng một lúc là sao giảm dần.",
  "Vừa hồi sinh, tàu miễn thương 2 giây: tranh thủ chạy ra chỗ an toàn.",
];

/** Mẹo theo lối đánh của địch (ShipClassDef.ai hoặc boss): nổ tàu khi loại nào đang ở gần thì nhắc đúng loại đó. */
export const FOE_TIPS: Record<string, string> = {
  charge: "Tàu Cảm Tử: bắn hạ từ xa, nó sẽ nổ ngược vào đồng bọn.",
  sniper: "Vạch đỏ là Bắn Tỉa đang ngắm: vạch sáng lên thì đổi hướng ngay.",
  mender: "Dây xanh là đang hồi máu: hạ Tàu Sửa Chữa trước.",
  warden: "Trong vòng khiên lam, địch chịu chưa tới nửa sát thương. Hạ Tàu Khiên trước.",
  layer: "Hạ Tàu Rải Mìn thì mìn của nó đổi sang phe ta.",
  chain: "Cặp Xích Điện: chỉ cần hạ một chiếc là dây sét đứt.",
  hook: "Bị móc thì bấm Tăng tốc để giật đứt xích.",
  siege: "Áp sát Pháo Hạm Lôi thì nó không bắn được.",
  ghost: "Tàu Ma chỉ có một thân thật: chiếc nhiều máu nhất.",
  storm: "Phá bốn trụ khiên của Pháo Đài Sấm rồi mới bắn vào thân.",
  twin: "Song Sinh: bắn cho hai chiếc cạn máu gần bằng nhau, rồi hạ nốt cả đôi.",
  king: "Vua Bão chỉ hở ở khe sáng xanh của vành khiên: chạy theo khe mà bắn.",
};
