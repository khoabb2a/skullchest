# Rương Đầu Lâu

Game cướp biển không gian 3D trên trình duyệt: tự lái phi thuyền, vũ khí tự bắn, hàng cướp được chất trên lưng tàu. Cảnh, hiệu ứng, âm thanh và nhạc đều sinh bằng code (three.js,
Web Audio). 4 chương 40 màn, thử thách, chơi chung hai người; tiến trình lưu trong máy. Quy tắc và kiến trúc: `CLAUDE.md`; trạng thái từng phần: `docs/GDD.md`.

## Chạy thử

Cần Node.js 20 trở lên (https://nodejs.org).

```bash
npm install
npm run dev
```

Trên Windows có thể nhấp đúp `chay-game.bat` thay cho hai lệnh trên. Mở địa chỉ `Local` trên máy tính. Để thử trên điện thoại: điện thoại và máy tính cùng mạng Wi-Fi, mở địa chỉ `Network` mà lệnh trên in ra.

**Điều khiển:** điện thoại: kéo cần lái ảo ở nửa trái màn hình (kéo hướng nào tàu chạy hướng đó, kéo càng xa càng nhanh) · máy tính: WASD / mũi tên lái theo hướng màn hình, hoặc giữ chuột trên biển để lái tới đó · pháo tự bắn khi địch vào góc mạn · chạm (bấm) nhanh vào tàu địch để đánh dấu mục tiêu · Space: Loạt pháo, Q: Căng buồm, E: Vá tàu · lên cấp: chạm thẻ hoặc phím 1–4 (thời gian chậm lại, vẫn lái được) · cập mạn tàu buôn lưu động để mua bán · Esc/P: tạm dừng (xem hợp đồng).

Hồ sơ Hang ổ lưu trong trình duyệt (localStorage). Muốn chơi lại từ đầu: xoá dữ liệu trang của địa chỉ đang mở.

**Chơi toàn màn hình trên điện thoại:** mở skullchest.vercel.app, trên iPhone chạm Chia sẻ → Thêm vào MH chính; trên Android
bấm nút cài (biểu tượng tải xuống trên đảo) hoặc menu → Cài đặt ứng dụng. Mở game từ biểu tượng mới là không còn thanh địa chỉ.

## Lệnh khác

| Lệnh | Việc |
| --- | --- |
| `npm run typecheck` | Kiểm tra kiểu TypeScript |
| `npm run sim` | Mô phỏng cân bằng trên Node (TTK, chạy thử cả chuyến bằng bot) |
| `npm run build` | Build vào `dist/` (kèm `sw.js` cho bản cài vào màn hình chính), chặn âm thanh/mô hình và ảnh ngoài chỗ cho phép |
| `npm run art` | Ảnh AI gốc (`art/src/`) → ảnh pixel cho giao diện (`src/art/`, `src/ui/art.ts`, `public/icons/`) |
| `npm run visual-check` | Chụp ảnh máy tính + điện thoại, báo lỗi console và draw call (lần đầu: `npx playwright install chromium`) |
| `npm run input-check` | Thử điều khiển trên điện thoại giả lập (cần lái ảo) và bàn phím: tàu phải quay đúng hướng |
| `npm run shots` | Bộ ảnh xem đồ hoạ: tiêu đề, từng đảo, giao tranh, chạng vạng, ban đêm, điện thoại (lưu ở `.tmp/shots/`) |
| `npm run ui-check` | Thử Hang ổ (mua tàu, xây công trình, thuê sĩ quan, học bản vẽ, lưu), thẻ lên cấp, tàu buôn, cá voi, kho báu, Đô đốc, Kraken, báo cáo cuối chuyến (`.tmp/ui/`) |
| `npm run gallery` | Ảnh mô hình: dàn tàu, Kraken, xúc tu, cá voi, Hang ổ đủ công trình (`.tmp/gallery/`) |

Quy tắc làm việc cho Claude Code: xem `CLAUDE.md`. GDD: `docs/GDD.md`.

## Giấy phép bên thứ ba

- `src/vendor/pixelfx/` — patch-gg/pixelfx, MIT (xem LICENSE và NOTICE.md trong thư mục đó). Không chép font Patch Pixel.
- Font VT323 — SIL Open Font License, qua `@fontsource/vt323`.
