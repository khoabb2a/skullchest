# CLAUDE.md — Rương Đầu Lâu

Quy tắc bắt buộc cho mọi phiên Claude Code trong dự án. Đọc trước khi tạo hoặc sửa file.
GDD đầy đủ: https://claude.ai/artifact/32UW7aC24kpnjpwTGmS1CK (tóm tắt trong `docs/GDD.md`).

## 1. Game là gì

- Roguelite hải chiến pixel 3D cho điện thoại (iOS/Android qua Capacitor), bản web để thử.
- Lái tàu; vũ khí **tự bắn** khi địch nằm trong góc và tầm của vị trí lắp. Chiến lợi phẩm **xếp chồng trên boong**: chở càng nhiều càng chậm, trúng đạn rơi món trên cùng. Về Hang ổ cất vàng trước nửa đêm.
- Trong chuyến: lên cấp chọn 1 trong 3 thẻ (vũ khí mới, lên cấp vũ khí, chỉ số, nguyên tố), cộng hưởng tag ở mốc 2 và 4 khẩu,
  truy nã 0–3 sao (đủ 3 sao gặp Đô đốc Sắt), cá voi và sóng lớn, tàu buôn lưu động (mua hoặc cướp), mảnh bản đồ → kho báu bí mật,
  Kraken Vực Thẳm hai giai đoạn (từ thuyền trưởng cấp 2), hợp đồng nhận ở Hang ổ.
- Giữa các chuyến (Hang ổ, lưu trong máy): 3 tàu × 3 bậc, Lò rèn (học bản vẽ, lắp sẵn vũ khí), Quán rượu (7 sĩ quan),
  5 công trình hiện ngay trên đảo, bảng hợp đồng, cấp thuyền trưởng.
- Phong cách: cảnh 3D render độ phân giải thấp (~300 dòng pixel) + viền tối màu xanh than + toon bốn bậc + hoà sắc (dither) khoá theo lưới thế giới, giống video Tall Order. Bảng màu chung ở `src/render/palette.ts`.

## 2. Ba điều không thương lượng

1. **Mọi thứ bằng code.** Không nạp file ảnh, mô hình, âm thanh. Ngoại lệ duy nhất: font VT323 (`@fontsource/vt323`). `npm run build` tự chạy `tools/check-assets.mjs` và chặn bản build nếu vi phạm.
2. **`src/core/` headless.** Không `import "three"`, không `window`/`document`. Lõi phải chạy được trên Node cho `npm run sim`.
3. **Số liệu nằm trong `src/data/`.** Không hardcode chỉ số tàu, vũ khí, kinh tế trong logic. Thêm vũ khí = thêm dữ liệu.

Không dùng tên, nhân vật, nhạc của Pirates of the Caribbean hay One Piece ở bất cứ đâu.

## 3. Kiến trúc

```
src/
  data/      ships.ts, weapons.ts (8 khẩu), balance.ts (truy nã, sự kiện, Kraken), upgrades.ts (thẻ, cộng hưởng),
             progression.ts (sĩ quan, công trình, bậc tàu, bản vẽ, hợp đồng, cấp thuyền trưởng), types.ts — mọi con số
  core/      game.ts (bước mô phỏng, AI, bến, sinh tàu, hợp đồng), ship.ts (vật lý, va chạm), combat.ts (góc bắn, đạn,
             nổ lan, mìn, trạng thái, phe thù địch), actions.ts (sinh tàu, sát thương, đánh chìm, rơi đồ, Ngọc Biển, truy nã),
             cards.ts (rút/áp thẻ, tính lại chỉ số tàu), happen.ts (cá voi, tàu buôn lưu động, kho báu, Kraken),
             profile.ts (hồ sơ Hang ổ, cấu hình chuyến từ hồ sơ, cộng kết quả chuyến), world.ts (sinh đảo theo seed),
             state.ts (kiểu trạng thái), math.ts (toán, RNG có seed)
  render/    view.ts (cảnh, camera, đồng bộ với lõi), pixel.ts (đường vẽ pixel: độ phân giải thấp, dò viền,
             phóng theo lưới nguyên), palette.ts (bảng màu), builder.ts (dựng hình màu theo đỉnh → một mesh),
             ships.ts (7 mô hình tàu theo `model`, trang trí bậc tàu, hàng hoá), monsters.ts (đầu Kraken, xúc tu, cá voi,
             mìn, kiểu đạn, dấu X), islands.ts (địa hình, cây, nhà, cột mốc theo tên đảo, công trình Hang ổ theo cấp),
             water.ts (shader nước + bóng đổ), wake.ts (bọt sóng), life.ts (hải âu), fxlayer.ts (pixelfx → three),
             materials.ts (vật liệu toon chung + đèn ban đêm)
  audio/     sfx.ts — Web Audio tổng hợp
  input/     input.ts — cần lái ảo (cảm ứng), WASD theo hướng màn hình, chuột giữ-để-lái, chạm đánh dấu mục tiêu
  ui/        hud.ts — HUD bằng DOM (truy nã, đồ bỏ túi, thanh boss); screens.ts — thẻ lên cấp, tàu buôn, Hang ổ 5 thẻ,
             báo cáo cuối chuyến; icons.ts — biểu tượng pixel SVG từ bitmap chữ (vũ khí, thẻ, tài nguyên, chân dung)
  platform/  storage.ts — lưu hồ sơ (localStorage; đổi sang Capacitor Preferences khi lên app)
  vendor/pixelfx/  bản chép MIT của patch-gg/pixelfx (core + water, explosions, projectiles)
tools/       balance-sim.ts, visual-check.mjs, shots.mjs (bộ ảnh xem đồ hoạ), input-check.mjs, ui-check.mjs (Hang ổ,
             thẻ, sự kiện), gallery.mjs (ảnh mô hình), check-assets.mjs
```

- Logic chạy bước cố định 1/30 giây (`BALANCE.fixedDt`); phần vẽ nội suy giữa hai bước.
- Điều khiển: `PlayerInput.move` là hướng trên mặt biển (độ dài 0..1 = mức ga), lấy từ cần lái ảo (nửa trái màn hình
  cảm ứng) hoặc WASD theo hướng màn hình, đổi bằng `view.screenDirToWorld()`. Lõi tự giảm ga khi quay gấp và hỗ trợ
  men bờ (`BALANCE.steer`). Chuột giữ để lái tới điểm (`target`). Va chạm đảo dò 3 điểm dọc thân (mũi, giữa, đuôi).
- Lõi phát `state.events` mỗi bước; `main.ts` biến sự kiện thành hiệu ứng, âm thanh, thông báo. Hành động ngoài bước
  (chọn thẻ, mua bán, cướp) gọi qua `act()` trong `main.ts` để xử lý ngay sự kiện chúng sinh ra.
- Chế độ trong `main.ts`: title → hub (Hang ổ) → play (đang chọn thẻ: thời gian ×`CARD_RULES.slowMo`, vẫn lái được) →
  trade (dừng hẳn) / pause → end (`applyRun` cộng vào hồ sơ rồi lưu). Biển êm là luyện tập: không cộng hồ sơ.
- Lõi không chờ người chơi chọn thẻ: `state.choice` mở thì game vẫn chạy (bot trong sim tự chọn).
- Tàu buôn lưu động và quái (`faction` trader, monster) do `happen.ts` điều khiển, AI thường bỏ qua. Quái lặn
  (`hidden`) thì không bị nhắm, đạn bay qua; `rise` 0..1 cho phần vẽ nhô lên.
- Quy ước hướng: góc `a`, mũi tàu quay về `(sin a, cos a)`. Vị trí lắp vũ khí: `offset.x` dương = mạn phải; `bearingDeg` +90 = mạn phải. Trong mô hình three.js, mạn phải là trục -x cục bộ.
- Đường vẽ (`pixel.ts`): bóng đổ (1 lần/khung) → màu + độ sâu → pháp tuyến (nước và bọt ẩn, alpha = 0) → ghép + viền →
  lớp phủ (hiệu ứng, góc bắn) ở cùng độ phân giải thấp → phóng lên màn hình đúng lưới nguyên `ps`. Viền vẽ khi pixel vật
  thể chạm nước mà cao hơn mặt nước > `uMinH` (bờ cát chạm nước thì không viền), hoặc khi hàng xóm sâu hơn > `uThr` đơn vị.
- Khung pixel thấp phủ `lowW×ps` ≥ bề rộng canvas tính từ góc dưới trái; mọi đổi toạ độ màn hình ↔ thế giới đi qua
  `view.project()` và `view.screenToWorld()` (không tự tính bằng `window.innerWidth`).
- Mô hình tĩnh dựng bằng `Builder` (màu theo đỉnh + thuộc tính `aEmit`) và dùng chung `litMaterial()`: một mô hình = một
  draw call. `aEmit` 0..1 cho đèn, cửa sổ: ban ngày là kính tối, chạng vạng sáng dần (`glowUniforms`); `aEmit` > 1 là luôn
  tự phát sáng với cường độ `aEmit − 1` (mắt Kraken, lửa, ngọc, đèn mìn).
- Hoà sắc (Bayer 4×4) trong nước và bọt tính theo toạ độ pixel của thế giới (camera khoá lưới), không theo màn hình.
- Mặt phẳng trong mô hình phải phẳng tuyệt đối (lệch nhẹ là toon ra mảng tam giác loang); vân cỏ dùng mảng màu dán sát mặt.
- Màu cộng trong không gian tuyến tính: lớp phủ trong suốt màu sáng trên nước tối hiện rất đậm, nên giữ opacity thấp.
- Hiệu ứng pixelfx vẽ vào khung pixel, lấy mẫu giảm `ds` lần (tự chỉnh theo số dòng cảnh) để pixel hiệu ứng bằng pixel cảnh, rồi dán lên tấm phẳng quay về camera trong cảnh phủ. Thêm hiệu ứng: import trong `src/vendor/pixelfx/registry.js` + cấu hình trong `fxlayer.ts`.

## 4. Ngân sách hiệu năng

- ≤ 80 draw call mỗi khung khi giao tranh (cảnh vẽ 3 lượt: bóng, màu, pháp tuyến; hiện trung bình ~39, cao nhất ~49).
  Mỗi đảo, mỗi tàu là một mesh dựng bằng `Builder`; vật lặp lại (đạn, bọt, chim) dùng `InstancedMesh`.
- Không tạo object mới trong vòng lặp vẽ nếu tránh được; dùng pool.
- Bản build ≤ 8 MB. 60 fps máy tính, ≥ 45 fps điện thoại tầm trung.

## 5. Sau mỗi thay đổi

```bash
npm run typecheck          # luôn
npm run sim                # khi đụng src/core hoặc src/data — TTK phải nằm trong mốc
npm run build              # gồm check-assets
npm run visual-check       # khi đụng render/ui — xem ảnh trong .tmp/screenshots/
npm run shots              # bộ ảnh đồ hoạ: tiêu đề, 4 đảo, giao tranh, chạng vạng, đêm, điện thoại (.tmp/shots/)
npm run input-check        # khi đụng input/, core/ship.ts, phần lái trong core/game.ts
npm run ui-check           # khi đụng ui/, main.ts, core/profile.ts, happen.ts — Hang ổ, thẻ, tàu buôn, kho báu, Kraken (.tmp/ui/)
npm run gallery            # khi đụng mô hình — dàn tàu, Kraken, xúc tu, cá voi, Hang ổ đủ công trình (.tmp/gallery/)
```

Sim phải đạt: TTK tàu buôn 3–6 giây, hải quân 8–20, Đô đốc 12–28 (xuồng giữa chuyến), Kraken 75–130 (xuồng) / 45–100
(Tàu Lướt), lên cấp 7–14 lần mỗi chuyến. Phần 4 của sim in nhịp kinh tế 14 chuyến liền.

Lần đầu chạy visual-check: `npx playwright install chromium`.
Đọc ảnh chụp để xác nhận: không lỗi console, tàu rõ khối, góc bắn hiện khi có địch gần, HUD không chồng nút cảm ứng.

## 6. Skill nên dùng

Theo mục "Bộ công cụ cho Claude Code" trong GDD: router + web-engines của gamedev-skills/awesome-gamedev-agent-skills;
threejs-game-skills (director, gameplay-systems, game-ui-designer, debug-profiler, qa-release — KHÔNG dùng 3 bộ sinh asset bằng AI);
cloudai-x/threejs-skills; game-ux-ui-skill cho HUD/menu; pixelfx cho hiệu ứng mới.

## 7. Phiếu việc (mỗi gói việc)

Mục tiêu một câu · tiêu chí nghiệm thu kiểm chứng được · thư mục được sửa · test phải qua · ngân sách không vượt.
Con người giữ ba quyết định: chốt góc camera và phong cách, chốt số liệu sau chơi thử, duyệt phát hành.
