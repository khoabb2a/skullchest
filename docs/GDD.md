# GDD — tóm tắt cho repo

Bản đầy đủ (cập nhật liên tục): https://claude.ai/artifact/32UW7aC24kpnjpwTGmS1CK — thẻ "v2 — Hải trình (hiện hành)".
Từ 09/12/2026 game đi theo GDD v2: chương → màn 2–4 phút. Từ 17/12/2026 đổi bối cảnh sang **không gian** ở nhánh `space`; khung chơi,
kinh tế, lộ trình của GDD giữ nguyên. Phần "Bản biển" ở cuối là lịch sử.

## Bản không gian — trạng thái 27/12/2026

Đổi chữ khi đọc GDD: biển → không gian · đảo → tiểu hành tinh, trạm bỏ hoang · đảo nhà → trạm nhà · hải đồ → tinh đồ · Ngọc Biển → Ngọc Sao ·
gỗ → sợi carbon · chìm → nổ · bến → cảng trạm · hải quân → đội tuần tra · cá voi giữ tên, bơi trong tinh vân.

Đồ họa: từ 24/12/2026 game chạy **nét cao** (Khoa chọn): ánh sáng thật, bóng mềm, quầng sáng, tinh vân, giao diện kính; mọi hình vẫn sinh bằng code. Bản pixel cũ chỉ còn là
bản nhẹ dự phòng cho máy không chạy nổi. Trụ cột 4 ở dưới viết cho bản pixel: góc camera ngang và "nhìn là hiểu" vẫn giữ, phần "pixel" và "tranh AI" không còn đúng.

Đã có, theo giai đoạn của GDD:

- [x] **A · Bản chơi thử**: đủ như bản biển, dựng lại hình: 4 phi thuyền, địch, mẫu hạm, tiểu hành tinh, trạm, thiên thạch, lửa động cơ thay
  bọt sóng, tháp pháo xoay theo mục tiêu, đạn theo loại, quầng sáng phe ta xanh, địch đỏ
- [x] **B · Vòng ngày**: chương 2; nhiệm vụ ngày và tuần, rương điểm; 2 phó bản ngày; tiến hóa tàu 8 hướng; sĩ quan 5 cấp có tài lẻ; Chợ trạm; trang phục;
  quảng cáo thưởng và gói bỏ quảng cáo ở chế độ thử. Cổng B (sim 14 ngày): `npm run life-sim`
- [x] **C · Nội dung dài hạn**: chương 3–6, Tàu Ma Vô Chủ, Tháp Vực Thẳm 100 tầng, Săn boss 6 loại, 6 bộ trang bị
- [x] **D (một phần)**: Đấu trường với 100 băng cướp máy, vòng bão thu hẹp sau 45 giây
- [x] **E (một phần)**: chơi chung hai người (lockstep), bảng xếp hạng vô tận theo tuần (Supabase)

Giao diện làm lại ngày 22/12/2026 (Khoa yêu cầu: bấm ra ngoài là đóng, bớt chữ, không cuộn, màn chờ có chuyển động):

- [x] Mỗi trang gọn trong một màn hình, chỉ có hình và số; câu chữ nằm trong cửa sổ chi tiết, chạm mới hiện. 44 thành tựu trên một màn, túi đồ chia trang
- [x] Bấm ra ngoài (hoặc phím Esc) đóng mọi cửa sổ, trừ quảng cáo đang chạy và lời mời hồi sinh
- [x] Màn đầu: tàu mình bị ba tàu tuần tra đuổi bắn; trạm nhà: trạm bồng bềnh, tàu con thoi, thủy thủ, khói lò, đèn, tàu đang dùng neo ở góc; tinh đồ và
  bản đồ chương: tàu qua lại, sét, hố đen, tàu mình bay sang màn kế khi thắng; vào trận có màn nhảy không gian kèm mục tiêu
- [x] Nút mới: lắp đồ xịn nhất, ghép hết, nhận hết thành tựu; phân rã phải chạm hai lần

Thêm ngoài GDD, Khoa duyệt ngày 18/12/2026: tuyệt kỹ 4 loại, khiên năng lượng, hiểm họa 6 vùng, drone, chế độ Vô tận, quà đăng nhập
7 ngày, 44 thành tựu và danh hiệu, nhạc nền sinh bằng code, mẫu hạm có khoang phóng.

| Chương | Tên | Lực chiến gợi ý | Boss |
| --- | --- | --- | --- |
| 1 | Tinh Vân Ngọc Bích | 110 → 240 | Mẫu hạm Đô đốc Sắt |
| 2 | Bãi Xác Tàu | 250 → 395 | Tàu Ma Vô Chủ |
| 3 | Hành Tinh Sọ Khỉ | 415 → 640 | Quái Xúc Tu Vực Thẳm |
| 4 | Cổng Bão | 665 → 1000 | Pháo Đài Sấm |
| 5 | Mắt Bão | 1110 → 1670 | Song Sinh Sấm Sét |
| 6 | Ngai Sấm Sét | 1750 → 2580 | Vua Bão |

Chương 5–6 (24/12/2026), mỗi loại địch mới một cách đối phó riêng:

- **Tàu Rải Mìn** cắt ngang mũi rồi thả mìn; hạ nó thì mìn đổi sang phe ta. **Tàu Xích Điện** đi cặp, dây sét nối giữa hai chiếc quét qua rồi vòng lại;
  hạ một chiếc là dây đứt. **Tàu Móc Kéo** ngắm một giây rồi phóng móc, lôi và làm chậm tàu ta; Tăng tốc (hoặc Phóng vút) giật đứt xích. **Pháo Hạm Lôi** đứng xa nã sét đón
  đường chạy; áp sát thì nó không bắn được.
- **Song Sinh Sấm Sét**: hai tàu, theo nhịp bật dây sét quét vòng. Chiếc hết máu trước chỉ gục 14 giây rồi sống lại với 40% máu, phải hạ nốt chiếc kia trong lúc đó.
- **Vua Bão**: vành khiên xoay, chỉ đòn bay qua khe hở mới trúng trọn (phía kín lọt 12%). Dưới 2/3 máu có hai khe nhưng quay nhanh hơn, dưới 1/3 máu vành vỡ. Đòn: sét chạy từng hàng,
  vòng cầu, hút tàu ta lại rồi nổ lớn; mỗi lần đổi giai đoạn gọi thêm tàu.
- Địch mới cũng ra ở Vô tận và Tháp (từ tầng 28), hai boss mới ở Săn boss và các tầng boss từ 65.

Số liệu đổi cùng lúc (bot mô phỏng, chờ chơi thử):

- Cường hóa ô Buồm, Mũi húc, Bản đồ sao: sau cấp 15 / 15 / 25 chỉ số chính chỉ nhích nhẹ, phần còn lại thành máu hoặc sát thương. Trước đó tốc độ cộng quá +100% (không lái nổi), chí mạng
  và hồi chiêu chạm trần nên cường hóa tiếp là phí. Từ cấp 30, giá cường hóa bớt vàng, thêm thép và carbon (hai thứ này trước đây dồn đống).
- Vô tận mạnh dần thật: địch đợt k có lực chiến 240 + 1,3k². Trước đây tàu lực chiến 1000 đánh 25 phút không nổ lần nào; giờ khoảng 10 phút, đợt 30.
- Tuyệt kỹ giữ nhịp 20–60 giây một lần ở mọi chương. Trước đây nạp theo sát thương thô nên về cuối thành nút bấm liên tục (Xuồng Tia Chớp ở chương 6: 3–4 giây một lần). Bù lại máu địch
  tăng theo lực chiến mũ 1,4 (trước là 1,5), Xích Lôi Điện mạnh hơn khoảng một nửa.
- Boss và tàu chỉ huy trả kinh nghiệm dần theo máu mất. Trước đây trận boss gần như không lên cấp: Song Sinh phải tới giây 80 mới có thẻ đầu tiên, phần lớn thẻ tới lúc đã thắng.
- Số sát thương gộp theo tàu (các phát liền nhau cộng vào một số), bỏ chữ "CHÍ MẠNG" chồng lên nhau. Khiên đỡ hết thì số màu xanh, không loé đỏ; viền đỏ loé theo phần máu vừa mất
  (trước đây cứ trúng đạn là đỏ gần hết màn hình điện thoại).
- Cháy, hiểm họa, đâm đá, sửa tàu ở trạm tính theo mức mạnh của màn. Trước đây là số cố định của chương 1, càng về cuối càng vô nghĩa (hướng Ong Lửa thiệt nhất).

Người mới, boss, đo máy, tiếng Anh (25/12/2026):

- **Trận đầu dẫn bằng hình**: chọn tàu xong vào thẳng 1-1. Bàn tay chỉ cách kéo cần lái, vệt sáng dẫn tới trạm có rương rồi về cảng, góc bắn sáng lên khi dạy áp mạn; mỗi việc nhắc bằng
  một câu ba đến năm chữ, làm được rồi thì thôi nhắc. Ở trạm, ngừng tay vài giây thì bàn tay chỉ nút của nhiệm vụ đang làm (16 nhiệm vụ đầu). Cổng A của GDD (chơi chương 1 không phải hỏi)
  vẫn cần người thật chơi thử.
- **Boss có màn ra mắt**: thời gian gần như dừng, máy quay lia tới, tên lớn; gặp lại thì ngắn hơn. Đòn kết liễu quay chậm và nổ dây chuyền. Chơi chung thì chỉ hiện tên, không làm chậm giờ.
- **Đo máy** (Cài đặt): trận đông cố định 11 giây, báo khung/giây; chép kèm nhật ký 40 trận gần nhất (chỉ nằm trong máy người chơi) để gửi về chỉnh số liệu.
- **Tiếng Anh**: đổi ở màn đầu hoặc Cài đặt; máy ở Việt Nam mặc định tiếng Việt, nơi khác tiếng Anh.

Sĩ quan làm lại (25/12/2026, việc cuối của giai đoạn B): bảy người cũ, mỗi người giờ có

- 5 cấp: đi cùng một trận được kinh nghiệm (thắng 2, thua 1), đủ 12 / 50 / 140 / 320 thì trả vàng và Ngọc Sao để thăng cấp;
- một **tài lẻ** tự kích hoạt trong trận, có chân dung và câu hô: Hoa tiêu giật đứt móc, Pháo thủ nạp xong cả tàu rồi bắn dồn 4 giây, Thợ mộc vá nóng khi còn dưới 35% máu, Kế toán tăng thưởng
  chuyến hàng, Chú Rùa giữ món sắp rơi, Thầy Lù hứa thẻ Hiếm, Mắt Ưng chỉ điểm tàu trâu nhất;
- bốn cặp ăn ý (Lão Sẹo với Mắt Ưng, Bà Ba với Chú Rùa, Út Đục với Cô Tư, Thầy Lù với Lão Sẹo) thêm một chỉ số nhỏ khi cùng lên tàu.

Chỉ số nền cấp 1 thấp hơn trước một chút (ví dụ Pháo thủ +6% thay vì +10%) để bù cho tài lẻ. Sim 14 ngày: lực chiến khi vào màn mới, giữa 1,23–1,45 lần gợi ý (trước 1,21–1,31), Tàu Lướt cao nhất.

Sương và ánh sáng (27/12/2026, từ danh sách 12 kỹ thuật đồ họa Khoa gửi; tám cái đã có sẵn trong bản nét cao):

- Sương có tia sáng: nắng rọi qua màn mây, vật thể chắn tia thì để lại vệt tối. Ở màn đầu và trạm nhà, mảng nắng trôi chậm trên mặt đất và bụi loé lên khi bay vào tia.
  Lò rèn, quán rượu và vụ nổ thắp sáng sương quanh nó. Lúc boss ra mắt và đòn kết, tia gắt hơn 1,7 lần.
- Trong trận, sương phủ lên tàu chỉ bằng một phần tư so với phủ lên nền, để tàu và đạn vẫn rõ. Tia vàng chỉ có ở trạm nhà; trong trận tia mang màu tinh vân của vùng.
- Ánh sáng xuyên qua chỗ mỏng: da Quái Xúc Tu, cá voi, tinh thể, mái vải.
- Bỏ hai cái không hợp: phản chiếu phẳng (phải vẽ cả cảnh hai lần mỗi khung) và vân sáng dưới nước (game không còn nước).
- Máy chậm thì tắt sương trước, rồi mới giảm độ nét. Chưa đo trên điện thoại thật.

Khác GDD, cần nhớ khi đọc:

- Chìm tàu và rơi hàng giữ nguyên, thêm lớp khiên: khiên còn thì trúng đạn không rơi hàng.
- Khiên là chỗ cân bốn tàu: Xuồng 220, Tàu Lướt 200, Thuyền Mành 130, Tàu Pháo 60 (thân mỏng khiên dày, thân dày khiên mỏng). Trước đó Tàu
  Pháo mạnh gấp rưỡi Xuồng ở cùng công sức; giờ cấp 1 chênh dưới 10% đúng luật của GDD (`npm run ship-balance`).
- Xưởng đúc bị nguyền trả carbon, thép, vàng và một món trang bị; chưa có "đá cường hóa" vì cường hóa ô đang dùng vàng và thép.

Còn lại:

- [ ] Chơi thử trên điện thoại thật, chốt số liệu (mọi con số chương 2–6, tiến hóa, thử thách, chợ là của bot mô phỏng)
- [ ] Vùng 3 (chương 7–9) · thẻ ngày/tuần/tháng, vé mùa
- [ ] Lên store: gói Capacitor, mã AdMob, sản phẩm mua trong app, chính sách bảo mật
- [ ] Máy chủ: đồng bộ hồ sơ, kiểm nhật ký trận trước khi nhận điểm (bảng xếp hạng hiện tin điểm máy gửi lên), đấu trường người thật

## Trụ cột (v2)

1. Lái là bắn — người chơi tự lái, vũ khí tự bắn theo góc mạn; không tự lái, không treo máy.
2. Chở càng cao, càng giàu, càng dễ mất — hàng xếp chồng trên boong ở mọi màn, trúng đạn rơi món trên cùng.
3. Mỗi màn một bộ thẻ, giữa các màn lớn dần — chọn 1 trong 3 khi lên cấp trong trận; tàu, trang bị, sĩ quan, bản vẽ ở đảo.
4. Đẹp, nhìn là hiểu — trận đánh là pixel 3D vẽ bằng code, một góc camera ngang (A: từ phía nam, nghiêng 56°); giao diện ngoài
   trận (đảo nhà, hải đồ, bản đồ chương, vật phẩm, tàu nhìn ngang) là tranh AI hạ về lưới pixel, phần chuyển động vẽ bằng code.
5. Sẵn sàng chơi mạng — hồ sơ đổi bằng lệnh JSON, trận ghi được đầu vào và chạy lại khớp, mọi thứ gọi theo id dữ liệu.
6. Miễn phí, không trả tiền để thắng — quảng cáo có thưởng và gói (trang phục, bỏ quảng cáo, quyền lợi ngày/tuần/tháng).

# Bản biển (lịch sử, nhánh `main`)

## Giai đoạn A (v2) — trạng thái 09/12/2026

Đợt 1 · Hồi sinh, đạn, trúng đạn:
- [x] Chìm tàu hiện đếm ngược hồi sinh: 10 giây, mỗi lần chìm thêm 3 giây (tối đa 20), hồi sinh miễn thương 2 giây; 3 giây cuối có tiếng tích tắc, kèm mẹo chơi
- [x] Đạn theo phe (người chơi vàng/cam, địch đỏ), vệt đạn, vụn gỗ và tia lửa khi trúng, khói nòng, vòng đỏ báo trước chỗ đạn cối địch rơi, màn hình chớp đỏ khi trúng

Đợt 2 · Hồ sơ bản 2, 4 tàu:
- [x] Hồ sơ chỉ đổi qua `applyCommand(profile, cmd)` (lệnh JSON thuần, máy chủ kiểm lại được); hồ sơ bản 1 tự chuyển sang bản 2
- [x] Lần đầu chọn 1 trong 4 tàu, 3 tàu kia đóng dần ở Xưởng (1000 / 1800 / 2800 vàng + vật liệu):
  Xuồng Tia Chớp (330 máu, nhanh, Lướt sóng), Tàu Lướt (450, cân bằng, Loạt đạn tập trung), Tàu Pháo (620, +20% sát thương mỗi phát, −42% tốc độ bắn, Pháo kích), Thuyền Mành (520, 12 ô hàng, Khóa kho)
- [x] Tàu lên cấp 1→4 (300 / 700 / 1400 vàng + vật liệu), mỗi dòng tàu tăng chỉ số riêng, mở thêm ô vũ khí ở cấp 3–4; trang trí theo cấp (nẹp đồng, đèn, cột cao cờ lớn)
- [ ] Tiến hóa hai hướng ở cấp 5–8 (đổi hướng tốn 3 Ngọc Biển) — giai đoạn B

Đợt 3 · Hệ màn, chương 1:
- [x] Chương 1 "Vịnh Ngọc Bích": 10 màn, 5 loại — cướp hàng (1-1, 1-2, 1-6), diệt hạm (1-3, 1-7), đuổi thuyền vàng (1-4, 1-8), chiếm đảo phá tháp pháo (1-5, 1-9), boss Đô đốc Sắt (1-10); lực chiến đề xuất 110 → 240
- [x] 3 sao: thắng · không chìm · mục tiêu riêng (thời gian, máu còn lại, một lần cất nhiều món); thắng thì thủy thủ vớt nốt hàng trôi gần; chìm lần thứ 3 là thua, thua giữ 50% hàng đã cất (tạm)
- [x] Rương chương ở 10 / 20 / 30 sao; bản đồ Hải trình có đường đi, nút màn, bảng thông tin màn
- [x] Ghi đầu vào (lượng tử 1/256) và hành động; chạy lại từ seed + đầu vào cho cùng dấu vân tay trạng thái (Node và trình duyệt)
- [x] `npm run stage-sim`: bot chơi từng màn với cả 4 tàu, rồi chơi nối cả chương bằng hồ sơ và lệnh

Đợt 4 · Trang bị:
- [x] 6 ô trang bị (Hỏa lực, Giáp vỏ tàu, Cơ cấu nạp đạn, Bộ buồm, Tượng mũi tàu, La bàn cổ), mở ở cấp thuyền trưởng 1 / 1 / 3 / 3 / 5 / 5
- [x] 5 phẩm chất Trắng → Lục → Lam → Tím → Vàng; dòng phụ theo phẩm chất, dòng nội tại từ Tím; rơi khi thắng màn, rương chương
- [x] Cường hóa theo ô (thay món vẫn giữ cấp ô), ghép 3 món cùng ô cùng phẩm chất thành 1 món cao hơn, phân rã; túi 60 món
- [x] Lực chiến tính từ tàu, cấp, trang bị, sĩ quan, vũ khí; so với lực chiến đề xuất của màn

Đợt 5 · Đảo chính, mở tính năng, nhiệm vụ dẫn dắt:
- [x] Đảo: thanh trên (cấp thuyền trưởng, kinh nghiệm, lực chiến, tài nguyên), bảng Nhật ký thuyền trưởng, thanh dưới 5 mục (Xưởng tàu: Tàu / Trang bị / Vũ khí / Công trình · Thủy thủ · Hải trình · Thử thách · Chợ), nút Ra khơi vào thẳng màn kế tiếp, chấm đỏ chỗ có việc làm được
- [x] Mở tính năng theo cấp thuyền trưởng: Lò rèn 3, ghép đồ 5, Quán rượu 7; chợ đảo 7, phó bản ngày 10, tiến hóa 12, tháp và săn boss 15, đấu trường 20 hiện là "sắp có"
- [x] Nhật ký thuyền trưởng: 17 nhiệm vụ nối nhau (ra khơi, chất rương, đánh chìm tàu buôn, chọn thẻ, chở hàng, thắng màn, lắp đồ, nâng tàu, dùng kỹ năng, 3 sao, cường hóa, học bản vẽ, đóng tàu thứ hai, ghép đồ, hạ Đô đốc); dòng nhiệm vụ trên HUD, nhãn "!" chỉ đảo còn rương, tàu buôn hoặc bến gần nhất; bỏ qua được

Giao diện mobile + tranh AI (10/12/2026, theo mockup đã duyệt):
- [x] Đảo nhà 2D: 6 công trình trên bãi đất (Hải đăng → hải đồ, Lò rèn → vũ khí, Kho báu → trang bị, Xưởng tàu → tàu,
  Chợ, Quán rượu), chấm đỏ, khóa theo cấp; nhật ký bên trái, Thử thách bên phải, Ra khơi ở đáy; trang mở đè lên đảo
- [x] Hải đồ 6 vùng (vùng 1 Quần Đảo Dừa mở, 5 vùng phủ sương vẽ bằng code); bản đồ chương trên tranh, 10 nút màn
  (màn lẻ trên đảo, màn chẵn ngoài biển), đường hải trình, rương chương bằng tranh, thẻ màn trượt lên; chương 2–3 "sắp mở"
- [x] Tàu nhìn ngang ở Xưởng: thân tàu là tranh, buồm đỏ đầu lâu, dây chằng, cờ, dập dềnh, sóng vẽ bằng code
- [x] Tranh trang bị theo ô và phẩm chất (túi đồ, ô lắp, chi tiết, chiến lợi phẩm); màn đầu tranh hoàng hôn
- [x] HUD gọn cho màn thấp (iPhone 13 mini 812×375, Safari có thanh địa chỉ); nhãn tránh khoang hàng và nút kỹ năng
- [x] Cài vào màn hình chính: manifest, biểu tượng, service worker (chơi không cần mạng), iOS hướng dẫn 3 bước,
  Android nút Cài đặt + toàn màn hình khi Ra khơi; nhắc xoay ngang khi dựng đứng
- [ ] Chưa dùng: tranh chân dung thủy thủ (8, chờ làm lại sĩ quan ở giai đoạn B), cửa hàng (mockup có, chờ mua hàng thật)

Cổng A còn lại: chơi thử chương 1 trên điện thoại thật (skullchest.vercel.app, cài vào màn hình chính).

Các giai đoạn sau (theo GDD):
- B · Vòng ngày: chương 2, nhiệm vụ ngày và tuần, 2 phó bản ngày, tiến hóa tàu (8 nhánh), sĩ quan và chợ đảo làm lại, cửa hàng trang phục (mua hàng, quảng cáo ở chế độ giả)
- C · Nội dung dài hạn: chương 3–4, Tàu Ma, Tháp Vực Thẳm, săn boss, bộ trang bị, bản tiếng Anh; sau C mới xét sprite-stacking
- D · Lên store: Capacitor, AdMob, mua hàng trong app, đấu trường với bot
- E · Chơi mạng: đồng bộ đám mây (máy chủ kiểm lệnh hồ sơ và nhật ký trận), đấu trường người thật, bảng xếp hạng, boss hợp sức

Câu hỏi còn mở (GDD): thẻ ngày/tuần/tháng có thêm lượt phó bản không; thua màn giữ 50% hàng đã cất có quá dễ không (code đang dùng 50%).

## Mốc (bản chuyến 10 phút, lịch sử)

| Mốc | Phạm vi | Cổng |
| --- | --- | --- |
| M0 · Nguyên mẫu (2 tuần) | Vite + TS, lớp pixel, nước, xuồng, chồng hàng, pháo tự bắn theo góc mạn, tàu buôn + hải quân, pixelfx | Người lạ hiểu luật trong 60 giây; ≥ 45 fps trên điện thoại thật |
| M1 · Vòng lặp chuyến (3 tuần) | Chọn 1-trong-3, 4 trạng thái, 5 vũ khí, cá voi, mô phỏng cân bằng | Chơi trọn chuyến 10 phút; TTK đúng mốc |
| M2 · Tiến trình (3 tuần) | 3 tàu × 3 bậc, 8 vũ khí, bản vẽ, lò rèn, sĩ quan, lưu game, Việt + Anh | Có mục tiêu chế tạo đạt được sau 2–3 chuyến |
| M3 · Nội dung, boss (3 tuần) | Truy nã, tàu buôn lưu động, bản đồ kho báu, sương, cá mập, Kraken | 20 người thử: ≥ 70% xong chuyến đầu |
| M4 · Lên store (3–4 tuần) | Capacitor, mua trong app, quảng cáo có thưởng, 3 mức chất lượng | Ngân sách trên 5 máy thật; Apple và Google duyệt |

## Trạng thái M0 (bản đầu, 08/12/2026)

Đã có:
- [x] Khung Vite + TypeScript strict + three.js 0.187, cấu trúc thư mục, CLAUDE.md
- [x] Lõi headless: vật lý tàu (quán tính, xoay 65% khi đứng yên, trượt mép đảo), chồng hàng, bến chất rương, cất vàng + thưởng chuyến lớn, rơi hàng khi trúng đạn, hàng trôi nhặt lại, chìm và hồi sinh, AI tàu buôn (đi tuyến, bỏ chạy) và hải quân (giữ cự ly ngang mạn), lịch xuất hiện hải quân, Ngọc Biển và lên cấp
- [x] Pháo tự bắn theo góc và tầm của từng vị trí lắp, dẫn đường, công thức giáp phi tuyến, chí mạng, 3 kỹ năng (Căng buồm, Loạt pháo tập trung, Vá tàu tốn 1 món hàng)
- [x] Lớp pixel, shader nước, góc bắn vẽ trên mặt nước (mờ khi có địch gần, sáng khi sắp bắn)
- [x] Hiệu ứng pixelfx: nổ khi trúng, nổ lớn khi chìm, cột nước khi trượt, lửa nòng pháo
- [x] HUD, nhãn chỉ hướng, giữ-để-lái, chạm đánh dấu mục tiêu, tự tạm dừng khi rời app
- [x] Công cụ: balance-sim (TTK tàu buôn 4,7 giây, hải quân 10,5 giây — đạt mốc), visual-check, shots, check-assets

Nâng cấp đồ hoạ (08/12/2026, tối):
- [x] Đường vẽ pixel riêng: ~300 dòng, viền xanh than quanh vật thể (không viền bờ cát), nét sáng ở mép lồi, lớp hiệu ứng và góc bắn cùng độ phân giải, phóng đúng lưới nguyên
- [x] Nước: hai tông sâu, dải nông hoà sắc hẹp, nét sóng ngắn kiểu vẽ tay, bọt ôm bờ + vòng sóng vỗ, lấp lánh, bóng mây, nhận bóng đổ thật
- [x] Tàu: thân vuốt theo mặt cắt, boong ván, lan can, lâu đuôi có cửa sổ, buồm cong ô màu (người chơi đỏ thẫm đầu lâu, tàu buôn sọc vàng đất, hải quân trắng chữ thập xanh), buồm bẻ chéo nên không bao giờ dẹt thành vạch
- [x] Đảo: bãi cát → vách đá xếp viên → mép cỏ; bậc đá, cầu tàu, đường mòn, cây dừa/cây tròn/thông/hoa; cột mốc theo tên (rừng dừa + võng, sọ khỉ, rùa đá, tháp đổ + xác tàu, tháp chuông đung đưa, cột đá hải âu) trên gò đất
- [x] Hang ổ: tảng đá đầu lâu, quán rượu, lán, chòi canh, cờ bay, phao đèn; đống vàng lớn dần theo số vàng đã cất
- [x] Bọt đuôi tàu chữ V, bọt quanh tàu chìm, hải âu bay vòng có bóng, đèn cửa sổ và đèn lồng sáng lên lúc chạng vạng
- [x] HUD: biểu tượng pixel cho kỹ năng và đồng vàng, hàng ô khoang hàng; nhãn ngoài màn hình không chồng lên nút
- [x] Draw call khi giao tranh: trung bình ~37, cao nhất ~45 (ngân sách 80); dựng thế giới mới ~65 ms

Điều khiển (08/12/2026, khuya):
- [x] Cần lái ảo nổi ở nửa trái màn hình cảm ứng: kéo hướng nào tàu quay mũi về hướng đó, kéo xa chạy nhanh, thả tay tàu trôi chậm dần; nửa phải để chạm đánh dấu mục tiêu và bấm kỹ năng
- [x] WASD / mũi tên lái theo hướng màn hình (thay kiểu bẻ lái A/D cũ), đi chéo được; chuột vẫn giữ-để-lái
- [x] Tàu tự giảm ga khi quay gấp (vòng quay hẹp hơn), hỗ trợ men bờ (sát đảo thì trượt dọc bờ thay vì húc đầu đứng im)
- [x] Va chạm đảo dò 3 điểm dọc thân: mũi tàu không còn chọc lên mặt đảo
- [x] `npm run input-check`: thử chạm thật trên điện thoại giả lập và phím, kiểm hướng tàu

Còn lại trước cổng M0:
- [ ] Chơi thử trên điện thoại thật (`npm run dev`, mở địa chỉ mạng LAN trên điện thoại), đo fps
- [ ] 3–5 người lạ chơi thử 60 giây không hướng dẫn
- [ ] Chốt góc camera (nhìn từ phía nam như hiện tại, hay thử isometric xoay 45°)
- [x] Viền đẹp hơn: đã thay bằng đường vẽ pixel riêng (`src/render/pixel.ts`), không cần shader của hello-threejs

## Trạng thái M1–M3 (09/12/2026)

Gói 1 · Nâng cấp trong chuyến (M1):
- [x] Lên cấp chọn 1 trong 3 thẻ (4 với Thầy bói): 17 thẻ chỉ số/nguyên tố/sửa tàu + thẻ lắp vũ khí mới + thẻ lên cấp vũ khí (cấp 1–5); thời gian chậm ×0,25 khi chọn, vẫn lái được
- [x] 8 vũ khí: đại bác đồng, súng xoay, pháo chùm, đạn xích, đại bác nặng, súng cối (bắn vòng cầu, nổ lan), mìn nước (thả sau đuôi), pháo lửa Hải Linh; mỗi khẩu một kiểu đạn
- [x] 4 trạng thái: Cháy (trần theo 400 máu để boss không tan chảy), Thủng vỏ (cộng 2 tầng), Rách buồm (chậm), Tê liệt (lan sang 1 địch)
- [x] Cộng hưởng tag ở mốc 2 và 4 khẩu: Thuốc súng, Bắn nhanh, Hải Linh, Khống chế

Gói 2 · Hang ổ giữa các chuyến (M2):
- [x] Hồ sơ lưu trong máy: tài nguyên (vàng, gỗ, thép, Ngọc Hải Linh, mảnh bản vẽ), cấp thuyền trưởng (thưởng mỗi cấp)
- [x] Xưởng tàu: Xuồng Tia Chớp, Tàu Lướt, Tàu Pháo, mỗi tàu 3 bậc (bậc II nẹp đồng, bậc III cột cao cờ lớn đèn đuôi), nội tại riêng
- [x] Lò rèn: học 4 bản vẽ hiếm/sử thi bằng mảnh bản vẽ, lắp sẵn vũ khí theo vị trí; cấp 2 vũ khí ra khơi ở cấp 2
- [x] Quán rượu: 7 sĩ quan có chân dung pixel, số người đi cùng theo cấp quán
- [x] Công trình hiện ngay trên đảo Hang ổ: lò rèn, xưởng đóng tàu (khung sườn, cần cẩu), quán rượu (đèn lồng, bàn ngoài sân), bến cảng mở rộng (cầu tàu phụ, cần cẩu), hải đăng
- [x] Báo cáo cuối chuyến: tài nguyên mang về, hợp đồng, kinh nghiệm thuyền trưởng, bản vẽ mới

Gói 3 · Nhiệm vụ, sự kiện, boss (M3):
- [x] Bảng hợp đồng (3, Hải đăng cấp 1 thêm 1): 10 loại, theo dõi ngay trong chuyến (bảng tạm dừng)
- [x] Truy nã 0–3 sao (cướp tàu buôn, đánh chìm hải quân), mỗi sao thêm tàu tuần tra, tự giảm khi yên ắng; đủ 3 sao gặp Đô đốc Sắt (thanh máu boss)
- [x] Cá voi trồi lên báo trước 3 giây, sóng lớn lan ra: chở nhiều mà chạy nhanh thì rơi hàng
- [x] Tàu buôn lưu động: cập mạn mua thẻ, sửa tàu, mảnh bản đồ, bản vẽ (trả bằng vàng đã cất trong chuyến), hoặc cướp (+1 sao)
- [x] Mảnh bản đồ rơi từ tàu địch → đủ mảnh hiện dấu X trên một bãi đá → đứng yên đào 2 giây được 3 rương, ngọc, mảnh bản vẽ
- [x] Kraken Vực Thẳm (từ thuyền trưởng cấp 2): Vực Thẳm mở giữa chuyến; giai đoạn 1 xúc tu trồi đập với vùng đỏ báo trước 1,4 giây; giai đoạn 2 đầu nổi, xoáy nước kéo tàu; hạ được nhận bản vẽ chưa học
- [x] Sim: TTK Đô đốc 23 giây (xuồng) / 13 giây (Tàu Lướt); Kraken 87 giây (xuồng) / 48 giây (Tàu Lướt); lên cấp ~12 lần/chuyến; Tàu Lướt sau ~4 chuyến, Tàu Pháo sau ~9 chuyến

Chưa làm (theo bảng mốc):
- [ ] Sương mù, cá mập (M3)
- [ ] Bản tiếng Anh (M2)
- [ ] Chơi thử trên điện thoại thật, chỉnh số liệu theo người chơi thật
