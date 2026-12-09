# GDD — tóm tắt cho repo

Bản đầy đủ (cập nhật liên tục): https://claude.ai/artifact/32UW7aC24kpnjpwTGmS1CK

## Trụ cột

1. Lái là bắn — vũ khí tự bắn theo góc mạn; kỹ năng nằm ở vị trí và cự ly.
2. Chở càng cao, càng giàu, càng dễ mất — hàng xếp chồng trên boong, mỗi món chậm 6% (tối đa 45%), trúng đạn rơi món trên cùng, cất n món một lần thưởng n × (n − 1) × 5 vàng.
3. Mỗi chuyến một bộ trang bị — chọn 1 trong 3 khi lên cấp (M1).
4. Đẹp bằng code, nhìn là hiểu — pixel 3D, không file ảnh.

## Mốc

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
