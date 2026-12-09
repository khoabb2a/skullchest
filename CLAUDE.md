# CLAUDE.md — Rương Đầu Lâu

Quy tắc bắt buộc cho mọi phiên Claude Code trong dự án. Đọc trước khi tạo hoặc sửa file.
GDD đầy đủ: https://claude.ai/artifact/32UW7aC24kpnjpwTGmS1CK, thẻ "v2 — Hải trình (hiện hành)" (tóm tắt trong `docs/GDD.md`).

## 1. Game là gì

- Hải chiến pixel 3D cho điện thoại (iOS/Android qua Capacitor), bản web để thử. Miễn phí, không trả tiền để thắng.
- GDD v2: chương → màn 2–4 phút (cướp hàng, diệt hạm, đuổi thuyền vàng, chiếm đảo, boss), 3 sao mỗi màn, rương chương.
- Người chơi **tự lái**; vũ khí **tự bắn** khi địch nằm trong góc và tầm của vị trí lắp. Không tự lái, không treo máy.
  Chiến lợi phẩm **xếp chồng trên boong** ở mọi màn: chở càng nhiều càng chậm, trúng đạn rơi món trên cùng.
- Trong màn: lên cấp chọn 1 trong 3 thẻ, cộng hưởng tag ở mốc 2 và 4 khẩu, kỹ năng riêng của từng tàu, chìm thì đếm ngược
  hồi sinh (chìm lần 3 là thua). Biển mở cũ (truy nã, cá voi, tàu buôn lưu động, kho báu, Kraken) vẫn còn, vào bằng `__rdl.start()`.
- Ở đảo (hồ sơ lưu trong máy): 4 tàu cấp 1–4 (chọn 1 tàu đầu, 3 tàu đóng sau ở Xưởng), 6 ô trang bị 5 phẩm chất
  (cường hóa ô, ghép 3 → 1), Lò rèn, Quán rượu (7 sĩ quan), 5 công trình hiện trên đảo, cấp thuyền trưởng mở dần tính năng,
  Nhật ký thuyền trưởng (17 nhiệm vụ dẫn dắt).
- Phong cách: cảnh 3D render độ phân giải thấp (~300 dòng pixel) + viền tối màu xanh than + toon bốn bậc + hoà sắc (dither) khoá theo lưới thế giới, giống video Tall Order. Bảng màu chung ở `src/render/palette.ts`.
- Giao diện ngoài trận (từ 10/12/2026, theo mockup đã duyệt): màn đầu, đảo nhà (6 công trình mở các trang), hải đồ 6 vùng,
  bản đồ chương, biểu tượng trang bị, tàu nhìn ngang ở Xưởng là tranh 2D vẽ bằng AI rồi hạ về lưới pixel thật (~300 dòng,
  khớp cảnh 3D). Cài vào màn hình chính (PWA) để chơi toàn màn hình; điện thoại dựng đứng thì nhắc xoay ngang.

## 2. Ba điều không thương lượng

1. **Cảnh 3D, hiệu ứng, âm thanh bằng code.** Không nạp mô hình, âm thanh. Ảnh chỉ dùng cho giao diện 2D: tranh AI gốc ở
   `art/src/*.webp`, chạy `npm run art` (tools/art.mjs) để hạ lưới pixel, tách nền hồng #FF00FF, cắt tấm sprite → `src/art/*.png`
   + `src/ui/art.ts` (tự sinh); biểu tượng app ở `public/icons/`. Phần chuyển động (buồm, dây, cờ, dập dềnh, sóng, sương mù hải đồ)
   vẽ bằng code trên tranh tĩnh. Font: VT323 (`@fontsource/vt323`). `npm run build` chạy `tools/check-assets.mjs`: chặn âm thanh,
   mô hình, ảnh nằm ngoài `assets/` và `icons/`, ảnh vượt 3 MB.
2. **`src/core/` headless.** Không `import "three"`, không `window`/`document`. Lõi phải chạy được trên Node cho `npm run sim`.
3. **Số liệu nằm trong `src/data/`.** Không hardcode chỉ số tàu, vũ khí, kinh tế trong logic. Thêm vũ khí = thêm dữ liệu.

Không dùng tên, nhân vật, nhạc của Pirates of the Caribbean hay One Piece ở bất cứ đâu.

## 3. Kiến trúc

```
src/
  data/      regions.ts (6 vùng hải đồ, chương theo vùng, tên chương sắp mở), ships.ts (4 tàu người chơi + kỹ năng riêng, tàu địch, tháp pháo), weapons.ts (8 khẩu + vũ khí riêng của địch),
             balance.ts (hồi sinh, kỹ năng, truy nã, sự kiện, Kraken), upgrades.ts (thẻ, cộng hưởng), progression.ts (sĩ quan,
             công trình, đóng tàu, cấp tàu, bản vẽ, cấp thuyền trưởng), stages.ts (chương, 10 màn, sao, rương chương),
             gear.ts (6 ô, phẩm chất, cường hóa, ghép), unlocks.ts (mở tính năng theo cấp), quests.ts (Nhật ký thuyền trưởng),
             types.ts — mọi con số
  core/      game.ts (bước mô phỏng, AI, bến, sinh tàu, kỹ năng), ship.ts (vật lý, va chạm), combat.ts (góc bắn, đạn,
             nổ lan, mìn, trạng thái, phe thù địch, vòng báo đạn cối), actions.ts (sát thương, đánh chìm, hồi sinh, rơi đồ,
             Ngọc Biển, truy nã), cards.ts (rút/áp thẻ, tính lại chỉ số tàu), happen.ts (cá voi, tàu buôn lưu động, kho báu,
             Kraken), stage.ts (màn: đợt địch, mục tiêu, sao, thắng/thua), profile.ts (hồ sơ bản 2 + `applyCommand`,
             cấu hình trận từ hồ sơ), result.ts (kết quả trận gửi vào lệnh), replay.ts (ghi đầu vào, chạy lại, dấu vân tay),
             gear.ts (sinh món, ghép, chỉ số), power.ts (lực chiến), quests.ts (tiến độ nhiệm vụ, mục tiêu mũi tên),
             world.ts (sinh đảo theo seed và bố cục màn), state.ts (kiểu trạng thái), math.ts (toán, RNG có seed)
  render/    view.ts (cảnh, camera, đồng bộ với lõi), pixel.ts (đường vẽ pixel: độ phân giải thấp, dò viền,
             phóng theo lưới nguyên), palette.ts (bảng màu), builder.ts (dựng hình màu theo đỉnh → một mesh),
             ships.ts (mô hình tàu theo `model`, trang trí cấp tàu, hàng hoá), monsters.ts (đầu Kraken, xúc tu, cá voi,
             mìn, kiểu đạn theo phe, dấu X, tháp pháo), islands.ts (địa hình, cây, nhà, cột mốc theo tên đảo, công trình
             Hang ổ theo cấp, đảo pháo đài), water.ts (shader nước + bóng đổ), wake.ts (bọt sóng), life.ts (hải âu),
             sparks.ts (tia lửa, vụn gỗ khi trúng), fxlayer.ts (pixelfx → three), materials.ts (vật liệu toon chung + đèn ban đêm)
  audio/     sfx.ts — Web Audio tổng hợp
  input/     input.ts — cần lái ảo (cảm ứng), WASD theo hướng màn hình, chuột giữ-để-lái, chạm đánh dấu mục tiêu
  ui/        hud.ts — HUD bằng DOM (mục tiêu màn, dòng nhiệm vụ, nhãn chỉ hướng, đếm ngược hồi sinh, thanh boss);
             screens.ts — chọn tàu đầu, thẻ lên cấp, tàu buôn, đảo nhà + trang Xưởng tàu/Kho báu/Lò rèn/Quán rượu (HubScreen),
             hải đồ (WorldScreen, sương mù vẽ bằng code), bản đồ chương + thẻ màn trượt lên (MapScreen), kết quả màn;
             maps.ts — bố cục trên tranh (% ảnh): công trình đảo nhà, nhãn vùng hải đồ, nút màn theo chương;
             art.ts — tự sinh (npm run art); itemArt.ts — tranh trang bị theo ô + phẩm chất, rương chương;
             shipArt.ts — tàu nhìn ngang: thân tàu là tranh, buồm/dây/cờ/sóng vẽ bằng code (toạ độ cột, xà đo trên tranh);
             pwa.ts — cài vào màn hình chính (iOS 3 bước, Android hộp thoại cài), toàn màn hình Android, service worker;
             icons.ts — biểu tượng pixel SVG từ bitmap chữ; tips.ts — mẹo hiện lúc chờ hồi sinh
  art/       src/art/*.png — tranh đã hạ lưới (Vite gắn hash); gốc ở art/src/*.webp (thư mục art/ ở gốc repo)
  platform/  storage.ts — lưu hồ sơ (localStorage; đổi sang Capacitor Preferences khi lên app)
  vendor/pixelfx/  bản chép MIT của patch-gg/pixelfx (core + water, explosions, projectiles)
tools/       art.mjs (ảnh AI → ảnh pixel cho giao diện), balance-sim.ts (TTK, kinh tế biển mở), stage-sim.ts (bot chơi từng màn với 4 tàu, cả chương bằng lệnh hồ sơ,
             chạy lại nhật ký), visual-check.mjs, shots.mjs (bộ ảnh xem đồ hoạ), input-check.mjs, ui-check.mjs (đảo, màn,
             trang bị, nhiệm vụ, sự kiện), gallery.mjs (ảnh mô hình), check-assets.mjs
```

- Logic chạy bước cố định 1/30 giây (`BALANCE.fixedDt`); phần vẽ nội suy giữa hai bước.
- Điều khiển: `PlayerInput.move` là hướng trên mặt biển (độ dài 0..1 = mức ga), lấy từ cần lái ảo (nửa trái màn hình
  cảm ứng) hoặc WASD theo hướng màn hình, đổi bằng `view.screenDirToWorld()`. Lõi tự giảm ga khi quay gấp và hỗ trợ
  men bờ (`BALANCE.steer`). Chuột giữ để lái tới điểm (`target`). Va chạm đảo dò 3 điểm dọc thân (mũi, giữa, đuôi).
- Lõi phát `state.events` mỗi bước; `main.ts` biến sự kiện thành hiệu ứng, âm thanh, thông báo. Hành động ngoài bước
  (chọn thẻ, mua bán, cướp) gọi qua `act()` trong `main.ts` để xử lý ngay sự kiện chúng sinh ra.
- Chế độ trong `main.ts`: title → starter (lần đầu chọn tàu) → hub (đảo nhà; trang Xưởng tàu… mở đè lên) → world (hải đồ)
  → map (bản đồ chương) → play (đang chọn thẻ: thời gian
  ×`CARD_RULES.slowMo`, vẫn lái được) → trade (dừng hẳn) / pause → end (lệnh `finishStage`/`finishRun` cộng vào hồ sơ rồi lưu).
  Nút Ra khơi ở đảo vào thẳng màn kế tiếp (`currentStage`). Biển êm là luyện tập: không cộng hồ sơ.
  Màn title/hub/world/map là tranh 2D phủ kín: vòng lặp không bước, không vẽ cảnh 3D (đỡ tốn pin); starter vẫn vẽ 3D.
- Tranh 2D: `.scene` giữ đúng tỉ lệ ảnh và phủ kín màn hình, nút đặt theo % ảnh (`src/ui/maps.ts`), ảnh hiện kiểu pixel.
  Đổi tranh: thay file trong `art/src/`, chạy `npm run art`, đo lại toạ độ (bãi đất, nút màn, cột buồm) nếu bố cục khác.
- **Hồ sơ chỉ đổi qua lệnh**: `applyCommand(profile, cmd)` trong `core/profile.ts` là hàm thuần (làm trên bản sao), lệnh là JSON
  (`Command`), kết quả trận đi vào lệnh dưới dạng `StageResult`/`RunResult`. Giao diện gọi `runCommand` trong `main.ts`,
  không sửa `profile` trực tiếp. RNG trang bị có seed nằm trong hồ sơ; `Math.random` chỉ dùng để tạo id hồ sơ và seed màn.
  Mục tiêu: máy chủ sau này chạy lại đúng lệnh này để kiểm.
- **Nhật ký trận**: `Recorder` ghi đầu vào đã lượng tử (`quantize`, 1/256) và hành động (thẻ, mua, cướp, rút lui);
  `replay(log)` chạy lại, `stateHash` so dấu vân tay. Mọi thứ ảnh hưởng mô phỏng phải đi qua `PlayerInput` hoặc hành động
  được ghi; không đọc thời gian thực hay DOM trong lõi.
- Mở tính năng theo cấp thuyền trưởng: `featureOpen(p, id)` (số ở `data/unlocks.ts`); lệnh hồ sơ cũng chặn, không chỉ giao diện.
- Nhiệm vụ dẫn dắt: bộ đếm trong hồ sơ cộng dồn khi kết thúc màn (`StageResult.counts`, cả thắng lẫn thua); HUD cộng thêm
  phần đếm của màn đang chơi (`stageCounts`) để báo ngay. Nhận thưởng ở đảo bằng lệnh `claimQuest`.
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

- ≤ 80 draw call mỗi khung khi giao tranh (cảnh vẽ 3 lượt: bóng, màu, pháp tuyến; hiện trung bình ~35, cao nhất ~47).
  Mỗi đảo, mỗi tàu là một mesh dựng bằng `Builder`; vật lặp lại (đạn, bọt, chim) dùng `InstancedMesh`.
- Không tạo object mới trong vòng lặp vẽ nếu tránh được; dùng pool.
- Bản build ≤ 8 MB. 60 fps máy tính, ≥ 45 fps điện thoại tầm trung.

## 5. Sau mỗi thay đổi

```bash
npm run typecheck          # luôn
npm run sim                # khi đụng src/core hoặc src/data — TTK phải nằm trong mốc
npm run stage-sim          # khi đụng màn, tàu, trang bị, hồ sơ — mọi màn thắng được với cả 4 tàu, nhật ký chạy lại khớp
npm run art                # khi đổi ảnh gốc trong art/src/ (sinh lại src/art/*.png, src/ui/art.ts, public/icons/)
npm run build              # gồm check-assets (+ sinh sw.js cho bản cài vào màn hình chính)
npm run visual-check       # khi đụng render/ui — xem ảnh trong .tmp/screenshots/
npm run shots              # bộ ảnh đồ hoạ: tiêu đề, 4 đảo, giao tranh, chạng vạng, đêm, điện thoại (.tmp/shots/)
npm run input-check        # khi đụng input/, core/ship.ts, phần lái trong core/game.ts
npm run ui-check           # khi đụng ui/, main.ts, core/profile.ts, happen.ts — đảo nhà, hải đồ, bản đồ chương, mở khóa,
                           # nhiệm vụ, màn, trang bị, thẻ, tàu buôn, kho báu, Kraken, chạy lại nhật ký; 3 cỡ màn hình
                           # (máy tính, điện thoại 844×390, iPhone 13 mini 812×375) (.tmp/ui/)
npm run gallery            # khi đụng mô hình — 11 mô hình tàu/tháp, Kraken, xúc tu, cá voi, đảo đủ công trình (.tmp/gallery/)
```

Sim phải đạt: TTK tàu buôn 3–6 giây (Tàu Pháo 2–6), hải quân 8–20, Đô đốc 12–28 (xuồng giữa chuyến), Kraken 75–130 (xuồng) /
45–100 (Tàu Lướt), lên cấp 7–14 lần mỗi chuyến. Phần 4 của sim in nhịp kinh tế 14 chuyến liền.
Stage-sim phải đạt: mỗi cặp màn/tàu thắng ít nhất 2/4 lần; cả chương bằng hồ sơ thắng hết, lực chiến bám lực chiến đề xuất;
Nhật ký thuyền trưởng đi hết 17 nhiệm vụ; mọi nhật ký trận chạy lại khớp. `ONLY=1-10` để chạy riêng một màn.

Lần đầu chạy visual-check: `npx playwright install chromium` (hoặc đặt CHROME_PATH tới một Chromium có sẵn).
Đọc ảnh chụp để xác nhận: không lỗi console, tàu rõ khối, góc bắn hiện khi có địch gần, HUD không chồng nút cảm ứng.

## 6. Skill nên dùng

Theo mục "Bộ công cụ cho Claude Code" trong GDD: router + web-engines của gamedev-skills/awesome-gamedev-agent-skills;
threejs-game-skills (director, gameplay-systems, game-ui-designer, debug-profiler, qa-release — KHÔNG dùng 3 bộ sinh asset bằng AI);
cloudai-x/threejs-skills; game-ux-ui-skill cho HUD/menu; pixelfx cho hiệu ứng mới.

## 7. Phiếu việc (mỗi gói việc)

Mục tiêu một câu · tiêu chí nghiệm thu kiểm chứng được · thư mục được sửa · test phải qua · ngân sách không vượt.
Con người giữ ba quyết định: chốt góc camera và phong cách, chốt số liệu sau chơi thử, duyệt phát hành.
