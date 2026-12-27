# CLAUDE.md — Rương Đầu Lâu

Quy tắc bắt buộc cho mọi phiên Claude Code trong dự án. Đọc trước khi tạo hoặc sửa file.
GDD đầy đủ: https://claude.ai/artifact/32UW7aC24kpnjpwTGmS1CK, thẻ "v2 — Hải trình (hiện hành)" (viết cho bản biển, khung chơi
vẫn đúng). Bản không gian và trạng thái từng phần: `docs/GDD.md`.

## 1. Game là gì

- Cướp biển **không gian**, 3D nét cao cho điện thoại (iOS/Android qua Capacitor), bản web để thử. Miễn phí, không trả tiền để thắng.
  Làm việc ở nhánh `space`; nhánh `main` là bản đang chạy ở skullchest.vercel.app (nét cao từ 24/12/2026), chỉ gộp khi Khoa duyệt.
- GDD v2: chương → màn 2–4 phút (cướp hàng, diệt hạm, đuổi thuyền vàng, chiếm đảo, boss), 3 sao mỗi màn, rương chương. Có 6 chương, 60 màn (hết vùng 2).
- Người chơi **tự lái**; vũ khí **tự bắn** khi địch nằm trong góc và tầm của vị trí lắp. Không tự lái, không treo máy.
  Chiến lợi phẩm **xếp chồng trên boong** ở mọi màn: chở càng nhiều càng chậm, trúng đạn rơi món trên cùng.
- Trong màn: lên cấp chọn 1 trong 3 thẻ, cộng hưởng tag ở mốc 2 và 4 khẩu, kỹ năng riêng của từng tàu, **tuyệt kỹ** nạp bằng sát thương,
  khiên năng lượng hồi khi yên, hiểm họa theo vùng, nổ tàu thì đếm ngược ra lại (nổ lần 3 là thua). Chuyến biển mở cũ vẫn còn
  (truy nã, cá voi, tàu buôn lưu động, kho báu, Kraken), vào bằng `__rdl.start()`.
- Ở trạm nhà (hồ sơ lưu trong máy): 4 tàu cấp 1–8, tiến hóa hai hướng ở cấp 5, 8 trang phục, drone, 6 ô trang bị 5 phẩm chất và 6 bộ
  trang bị, Lò rèn, Quán rượu (7 sĩ quan 5 cấp, mỗi người một tài lẻ tự chạy trong trận, 4 cặp ăn ý), 5 công trình, Chợ trạm, quà đăng nhập, nhiệm vụ ngày và tuần, 44 thành tựu, danh hiệu,
  Nhật ký thuyền trưởng (33 nhiệm vụ). Cấp thuyền trưởng mở dần tính năng.
- Thử thách: Vô tận (bảng xếp hạng tuần), 2 phó bản ngày, Tháp Vực Thẳm 100 tầng, Săn boss 6 × 3 độ khó, Đấu trường 100 băng cướp máy.
- Chơi chung hai người qua mạng (lockstep), phòng mã 4 chữ.
- Tiếng Việt là bản gốc, có bản tiếng Anh (nút ở màn đầu và Cài đặt).
- Phong cách (**Khoa chọn nét cao 24/12/2026**): độ phân giải thật + khử răng cưa, vật liệu PBR có vân và khe tối, ánh sáng môi trường từ tinh vân, bóng mềm,
  sương có tia sáng, quầng sáng, bẻ cong hình (sóng nổ, hố đen). Mọi thứ vẫn sinh bằng code. Phe ta xanh ngọc, địch đỏ: quầng sáng dưới tàu, lửa động cơ và đạn đều theo màu phe.
- Giao diện ngoài trận: màn đầu và trạm nhà là cảnh 3D thật (`stageHome` trong `main.ts`, `view.setShot`); tinh đồ 6 vùng và bản đồ chương là ảnh chụp cảnh 3D +
  lớp động `ui/live/mapsHd.ts`; ảnh tàu, trang bị, boss, rương chụp từ chính mô hình trong game. Cài vào màn hình chính (PWA) để chơi toàn màn hình; điện thoại
  dựng đứng thì nhắc xoay ngang.

**Cách vẽ:** `src/render/gfx.ts` chốt một lần lúc mở game. Lõi, dữ liệu, luật chơi dùng chung, chỉ khác cách dựng hình:

- **Nét cao là bản chính.** Mã ở `src/render/hd/`; mô hình khai báo như cũ, tự nâng cấp vì đều đi qua `Builder`. Giao diện: `ui/hd.css` (áp khi
  `<html class="hd">`, bố cục nằm ở `style.css` và `hub.css`), chữ Chakra Petch, biểu tượng `ui/iconsHd.ts` (thêm biểu tượng thì vẽ bản véc-tơ ở đây), chân dung `ui/faces.ts`.
- Màn đầu và trạm nhà dựng ở `render/hd/homebase.ts`: thiên thạch lớn, sáu công trình to (chỗ đặt ở `SPOTS`), giữ lại giữa các lần dựng cảnh (`kept`), nâng cấp nhà nào chỉ dựng
  lại nhà đó. Trong trận, trạm nhà vẫn là tiểu hành tinh nhỏ ở `islands.ts`.
- `render/hd/pace.ts` giữ nhịp khung hình: chậm thì tắt sương trước, rồi mới hạ độ phân giải; nhanh lại thì nâng lên.
- `render/hd/haze.ts`: sương có khối và tia sáng xuyên mây. Vẽ ở 1/4 độ phân giải (máy tính 1/3), đọc lại ảnh bóng đổ nên vật thể chắn được tia, trộn vào hình theo độ sâu.
  Dáng sương ở `HAZE_BASE`, `HAZE_SEA` (`view.ts`); trong trận giữ `body` thấp để tàu không mờ. Hàm `gobo` (màn mây che nắng) dùng chung với `lit.ts` (nắng loang trên mặt vật thể)
  và `Motes` (bụi trong tia). Muốn so có và không: `__rdl.view.hazeK = 0`.
- Ánh sáng xuyên vật thể: `ao.ts` đo độ mỏng của từng đỉnh vào kênh thứ tư của `aX`, `lit.ts` dùng cho da quái, tinh thể, vải. Độ mạnh ở `SOFT` (`kinds.ts`).
- **Shader phải dịch nhanh trên Windows** (Direct3D mở hết vòng lặp, tính lặp một hàm nhiễu nhiều lần là dịch rất lâu; bản gộp của `surface.ts` từng mất 17 giây). Mỗi shader một việc nhỏ,
  gửi dịch cả loạt trước khi vẽ (`warm` ở surface.ts, `precompile` ở pipe.ts). Shader mới của cảnh tự vào loạt này nếu vật liệu đã nằm trong cảnh lúc `setWorld`.
- **Pixel chỉ còn là bản nhẹ dự phòng**, người chơi không tự chọn được. Game tự lùi về đó (và nhớ tới bản build sau) khi máy không dịch được shader, không mở được WebGL,
  hoặc sập ba lần (`watchCrash`). Card đồ họa bị thu lại thì trang tự tải lại và về đúng màn. Xem bằng `?gfx=pixel`: ~300 dòng pixel, viền tối, toon bốn bậc, tranh 2D ở `src/art/*.png`
  (tools/artlab). Tính năng mới chỉ cần chạy được ở đó, không cần đẹp.

**Quy tắc giao diện (Khoa yêu cầu 22/12/2026, áp cho mọi trang mới):**

- Mỗi trang vừa **một màn hình, không cuộn**: lưới chia theo khổ trống (`.hubBody` là container, dùng `cqw`/`cqh`), danh sách dài thì chia trang.
- Trên trang chỉ có **hình và số**. Câu chữ nằm trong cửa sổ chi tiết (`Pop`, ui/pop.ts), chạm vào món, tàu, kỹ năng, nhiệm vụ mới hiện.
  Mỗi con số có `title` là tên của nó: trong cửa sổ chi tiết tên tự hiện cạnh số, ngoài trang chạm vào số thì hiện ở mép trên.
- Mọi cửa sổ **bấm ra ngoài là đóng**: khai báo trong `dismissable([...])` ở `main.ts` (cái nằm trên đứng trước). Quảng cáo đang chạy và lời mời
  hồi sinh cố ý không đóng kiểu này. Khung phải chừa chỗ trống để bấm (`.ov.sheet` chừa 44 px hai bên).
- Việc không lấy lại được (phân rã) phải chạm hai lần.
- Màn chờ, màn đầu, trạm, bản đồ phải có chuyển động; máy bật "giảm chuyển động" thì đứng yên. Nút không được phóng to thu nhỏ liên tục
  (dùng quầng sáng, biểu tượng nhún), để dễ chạm và bộ kiểm bấm được.
- Người mới được dẫn bằng hình, không bằng bảng hướng dẫn: `core/guide.ts` quyết định nhắc gì (hàm thuần), `ui/coach.ts` vẽ viên chữ và bàn tay, `GuideLayer` vẽ vệt sáng. Mỗi câu nhắc
  tối đa năm chữ, làm được rồi không nhắc lại (cờ `coach` trong máy). Cơ chế mới cần dạy thì thêm một `Hint`.
- Màn thấp hơn 360 px hoặc hẹp hơn 667 px: `--z` (`fitUi` trong `main.ts`) thu nhỏ đều cửa sổ và thanh nút, HUD trong trận giữ nguyên.

## 2. Ba điều không thương lượng

1. **Cảnh 3D, hiệu ứng, âm thanh, nhạc và tranh bằng code.** Không nạp mô hình, âm thanh, nhạc. Tranh giao diện sinh bằng
   `npm run art3d` (→ `src/art/*.png`, `src/ui/shipAnchors.ts`, `src/ui/live/sceneMeta.ts`) rồi `src/ui/art.ts` tự sinh. Còn hai tấm tranh AI:
   biểu tượng món đồ và chân dung thủy thủ (`art/src/*.webp`, `npm run art`); tranh biển cũ cất ở `art/sea/`. Font: VT323
   (`@fontsource/vt323`), Chakra Petch cho nét cao. `npm run build` chạy `tools/check-assets.mjs`: chặn âm thanh, mô hình, ảnh nằm ngoài
   `assets/` và `icons/`, ảnh vượt 4 MB (3 MB cho một bộ tranh, tạm nới khi còn hai bộ). Ảnh nét cao (`src/art/hd/*.webp`: tàu, trang bị, boss, rương,
   bản đồ) và biểu tượng app (`public/icons/`) chụp từ chính mô hình trong game bằng `npm run art3d-hd`.
2. **`src/core/` headless và tất định.** Không `import "three"`, không `window`/`document`, không `Math.random`, không đọc giờ thật.
   Không gọi `Math.sin/cos/atan2/hypot/pow`: dùng `dsin, dcos, datan2, hypot` ở `core/math.ts` để iPhone và Android ra cùng từng bit
   (`npm run coop-check` chặn). Lõi phải chạy được trên Node cho các bộ mô phỏng.
3. **Số liệu nằm trong `src/data/`.** Không hardcode chỉ số tàu, vũ khí, kinh tế trong logic. Thêm vũ khí, địch, màn = thêm dữ liệu.

Không dùng tên, nhân vật, nhạc của Pirates of the Caribbean hay One Piece ở bất cứ đâu.

## 3. Kiến trúc

```
src/
  data/      stages.ts (chương, 60 màn, sao, rương chương), regions.ts (6 vùng, chương sắp mở), ships.ts (4 tàu, tàu địch chương 1),
             foes.ts (địch chương 2–6, boss, hệ số địch theo lực chiến), weapons.ts, ultimates.ts, hazards.ts, drones.ts,
             evolve.ts (8 hướng tiến hóa), upgrades.ts (thẻ, cộng hưởng), crew.ts (sĩ quan: cấp, tài lẻ, cặp ăn ý), progression.ts (giá, cấp tàu, công trình, cấp thuyền
             trưởng), gear.ts (ô, phẩm chất, cường hóa, bộ), trials.ts (phó bản, tháp, săn boss, đấu trường), affixes.ts (tính chất tinh
             nhuệ), market.ts, meta.ts (đăng nhập, nhiệm vụ ngày và tuần, thành tựu, trang phục, vô tận), quests.ts (Nhật ký thuyền
             trưởng), unlocks.ts (mở tính năng theo cấp), balance.ts, ads.ts, types.ts — mọi con số
  core/      game.ts (bước mô phỏng, AI, bến, kỹ năng), ship.ts (vật lý, va chạm), combat.ts (góc bắn, đạn, nổ lan, trạng thái),
             actions.ts (sát thương, khiên, bắn hạ, ra lại, rơi đồ), cards.ts, ultimate.ts, hazard.ts, drones.ts, evoskills.ts,
             foes.ts (AI địch chương 2–6, tia, dây sét, dây móc), bosses.ts, guard.ts (vành khiên Vua Bão), carrier.ts (mẫu hạm), rivals.ts (tinh nhuệ, đối thủ đấu trường, vòng bão),
             crew.ts (tài lẻ của sĩ quan), guide.ts (người mới: đang cần nhắc việc gì, đường đi tới đâu), happen.ts (sự kiện chuyến biển mở), stage.ts (đợt, mục tiêu, sao, thắng thua), profile.ts (hồ sơ bản 2 + `applyCommand`),
             meta.ts, result.ts, replay.ts (ghi đầu vào, chạy lại, dấu vân tay), gear.ts, power.ts (lực chiến), quests.ts, world.ts,
             state.ts (kiểu trạng thái), math.ts (toán tất định, RNG có seed)
  render/    view.ts (cảnh, camera, đồng bộ với lõi), pixel.ts (đường vẽ pixel), palette.ts, builder.ts (hình màu theo đỉnh → một mesh),
             hull.ts (tấm vát, vạch, vây, động cơ dùng chung), ships.ts (phi thuyền ta, địch chương 1, trang phục), evoships.ts,
             foeships.ts, monsters.ts, islands.ts (tiểu hành tinh, trạm, thiên thạch), water.ts (mặt không gian + tông theo chương),
             turrets.ts (tháp pháo xoay theo mục tiêu), flatlayers.ts (góc bắn, vòng đỏ báo trước), foefx.ts, stormfx.ts (dây sét, xích móc, mìn, vành khiên), ultfx.ts, hazardfx.ts,
             stormring.ts, wake.ts, sparks.ts, life.ts, fxlayer.ts (pixelfx → three), materials.ts
  audio/     sfx.ts (hiệu ứng), music.ts (nhạc nền sinh bằng Web Audio, 9 bài theo nơi)
  input/     input.ts — cần lái ảo, WASD theo hướng màn hình, chuột giữ-để-lái, chạm đánh dấu mục tiêu
  net/       coop.ts — lockstep hai máy, kênh Supabase Realtime, dự phòng BroadcastChannel (`?coop=local`)
  ui/        hud.ts, hub.ts (HubScreen: trạm nhà, khung trang, mọi hành động data-act), screens.ts (thẻ lên cấp, chọn tàu đầu, tinh đồ, bản đồ
             chương, bảng kết quả), pop.ts (cửa sổ chi tiết `Pop`, `dismissable`), kit.ts (chip, vạch, vòng tiến độ, giá, `bindActs`),
             pages/ (yard, gear, works, daily, trials: mỗi file dựng HTML của trang và các cửa sổ `*_POPS` "loại:id"; types.ts),
             live/ (cảnh động: engine.ts lớp `Live` + sao, bụi, lửa, nổ, sét; title, home, maps, warp là màn chờ vào trận; sceneMeta.ts tự sinh),
             pics.ts, maps.ts (toạ độ trên tranh, tinh lộ, `keepIn`), shipArt.ts, itemArt.ts, icons.ts + iconsUi.ts (biểu tượng từ bitmap chữ),
             tips.ts, pwa.ts, art.ts và shipAnchors.ts (tự sinh); kiểu dáng: style.css (nền, HUD, cảnh, bản đồ), ui/hub.css (trang, cửa sổ)
  i18n/      lang.ts (chọn ngôn ngữ, định dạng số), translate.ts (tra câu), dom.ts (dịch cả trang), en.ts (bản tiếng Anh)
  platform/  bench.ts (đo máy), playlog.ts (nhật ký 40 trận trong máy), storage.ts (localStorage; đổi sang Capacitor Preferences khi lên app), ads.ts (quảng cáo thưởng, gói bỏ quảng cáo),
             leaderboard.ts (bảng xếp hạng vô tận trên Supabase)
  vendor/pixelfx/  bản chép MIT của patch-gg/pixelfx (core + water, explosions, projectiles)
tools/       artlab/ (xưởng tranh: models, paint, scenes), art3d.mjs, art.mjs, art-index.mjs, check-assets.mjs,
             bot.ts (bot lái dùng chung), spend.ts (bot tiêu tiền), balance-sim.ts, stage-sim.ts, trial-sim.ts, life-sim.ts,
             ship-balance.ts, coop-check.ts, visual-check.mjs, shots.mjs, input-check.mjs, ui-check.mjs,
             fit-check.mjs, ui-kit.mjs (đồ nghề chung của hai bộ kiểm giao diện), gallery.mjs, film.mjs (quay phim)
```

- Logic chạy bước cố định 1/30 giây (`BALANCE.fixedDt`); phần vẽ nội suy giữa hai bước.
- Điều khiển: `PlayerInput.move` là hướng trên mặt phẳng bay (độ dài 0..1 = mức ga), lấy từ cần lái ảo hoặc WASD, đổi bằng
  `view.screenDirToWorld()`. Lõi tự giảm ga khi quay gấp và hỗ trợ men bờ (`BALANCE.steer`). Va chạm dò 3 điểm dọc thân.
- Lõi phát `state.events` mỗi bước; `main.ts` biến sự kiện thành hiệu ứng, âm thanh, thông báo. Hành động ngoài bước
  (chọn thẻ, tuyệt kỹ, mua bán, cướp) gọi qua `act()` trong `main.ts`.
- Chế độ trong `main.ts`: title → starter → hub (trạm nhà; trang mở đè lên) → world (tinh đồ) → map (bản đồ chương) → `sail()` (màn chờ nhảy
  không gian, chạm để bỏ qua) → play → revive (mời xem quảng cáo) / trade / pause → end. Màn chương dùng lệnh `finishStage`, vô tận `finishEndless`, thử thách `finishTrial`,
  chuyến biển mở `finishRun`.
- Màn thử thách là `StageDef` sinh từ id (`dg-gold:395`, `tw-12`, `bh-kraken-2`, `ar-37`, `endless`): `stageById` nhận cả, nên trận, nhật ký
  chạy lại, bot và HUD dùng chung hệ màn. `def.chapter === 0` nghĩa là không thuộc chương (HUD không hiện sao).
- Địch mạnh theo màn: `foeScale(def.foePower ?? def.power)` nhân máu và sát thương, và làm tuyệt kỹ nạp chậm theo. Con số sát thương cố định (hiểm họa, cháy, đâm đá) phải nhân `foeMult` (`core/combat.ts`),
  không thì về cuối chiến dịch thành vô nghĩa; so máu tàu với một ngưỡng thì so với máu gốc (`/ state.foe.hp`). Tàu tinh nhuệ viết `id*tính_chất` trong danh sách đợt.
- **Hồ sơ chỉ đổi qua lệnh**: `applyCommand(profile, cmd)` trong `core/profile.ts` là hàm thuần (làm trên bản sao), lệnh là JSON
  (`Command`). Giao diện gọi `runCommand` trong `main.ts`, không sửa `profile` trực tiếp. RNG trang bị có seed nằm trong hồ sơ;
  `Math.random` chỉ dùng để tạo id hồ sơ và seed màn. Hồ sơ cũ thiếu trường mới thì `parseProfile`/`parseMeta` tự bù.
- Tốc độ bắn và sát thương bẩm sinh của dòng tàu (`SHIPS[id].mods`) **nhân riêng**, không cộng chung với trang bị, thẻ.
- **Nhật ký trận**: `Recorder` ghi đầu vào đã lượng tử (`quantize`, 1/256) và hành động; `replay(log)` chạy lại, `stateHash` so dấu vân
  tay. Mọi thứ ảnh hưởng mô phỏng phải đi qua `PlayerInput` hoặc hành động được ghi. Chơi chung dựa vào đúng tính chất này.
- Mở tính năng theo cấp thuyền trưởng: `featureOpen(p, id)` (số ở `data/unlocks.ts`); lệnh hồ sơ cũng chặn, không chỉ giao diện.
  Tính năng mới phải kèm 1–2 nhiệm vụ trong `data/quests.ts`, thêm vào **cuối** danh sách (hồ sơ lưu chỉ số bước).
- Lõi không chờ người chơi chọn thẻ: `state.choice` mở thì game vẫn chạy chậm. Màn đã ngã ngũ thì bỏ thẻ đang chờ.
- Tài lẻ của sĩ quan: số ở `data/crew.ts`, điều kiện ở `core/crew.ts`, phát sự kiện `crew`. Phần cộng vào lực chiến (`talent.power`) phải đo bằng trận mô phỏng, không ước.
- **Thêm một loại địch**: số ở `data/foes.ts` (`FOES`, `FOE_AI`) → nhánh trong `stepFoe` (`core/foes.ts`) → mô hình ở `render/foeships.ts`, hiệu ứng ở `foefx.ts`/`stormfx.ts` → mẹo ở `ui/tips.ts`
  (`FOE_TIPS`) → bot biết né ở `tools/bot.ts` → sự kiện riêng vào danh sách phải gặp của `coop-check`. Thêm boss: thêm kịch bản ở `core/bosses.ts`, một dòng `HUNTS`, bộ trang bị, ảnh `boss-<id>`
  (`art3d` và `art3d-hd`), kiểm ở phần `late` của `ui-check`. Thêm chương: tông màu ở `hd/tones.ts` và `water.ts`, nút ở `ui/maps.ts`, tranh `region-*`.
- Quy ước hướng: góc `a`, mũi tàu quay về `(sin a, cos a)`. Vị trí lắp vũ khí: `offset.x` dương = mạn phải; `bearingDeg` +90 = mạn phải.
  Trong mô hình three.js, mạn phải là trục -x cục bộ. Tàu lơ lửng ở `HOVER = 0,5`.
- Đường vẽ (`pixel.ts`): bóng đổ → màu + độ sâu → pháp tuyến (nước và bọt ẩn, alpha = 0) → ghép + viền → lớp phủ (hiệu ứng, góc bắn)
  ở cùng độ phân giải thấp → phóng lên màn hình đúng lưới nguyên `ps`.
- Khoảnh khắc kịch tính (boss ra mắt, đòn kết, băng chữ thắng thua) nằm ở `ui/cine.ts`: chuyển động tính theo `--k`, `--w` đẩy từng khung, không dùng hoạt ảnh CSS (để xưởng phim quay lại được);
  làm chậm giờ chỉ là nhân bộ đếm thời gian ở `frame()`, không đụng lõi, và không bao giờ làm khi chơi chung. Boss mới: thêm danh xưng ở `BOSS_TITLE` (`data/foes.ts`).
- **Ngôn ngữ**: viết chữ mới bằng tiếng Việt ngay trong mã như cũ, rồi thêm câu dịch vào `src/i18n/en.ts` (khóa là đúng câu tiếng Việt, chỗ ghép là `{}`; cách ghi ở `translate.ts`).
  `i18n/dom.ts` dịch chữ trên trang trước khi trình duyệt vẽ. Số hiện ra dùng `dec()`, `big()` ở `i18n/lang.ts`. Chỗ không được dịch (tên người chơi, mã phòng) đặt `data-raw`. Chỗ nào đo bề rộng
  chữ vừa ghi thì gọi `lang.flush()` trước. Đừng so sánh `textContent` với câu tiếng Việt.
- Mọi đổi toạ độ màn hình ↔ thế giới đi qua `view.project()` và `view.screenToWorld()`.
- Mô hình tĩnh dựng bằng `Builder` (màu theo đỉnh + `aEmit`) và dùng chung `litMaterial()`: một mô hình = một draw call. `aEmit` 0..1 cho
  đèn, cửa sổ (sáng dần khi tối); > 1 là luôn tự phát sáng với cường độ `aEmit − 1`. Đổi màn thì `view.drop()` trả bộ nhớ hình cũ.
- Mặt phẳng trong mô hình phải phẳng tuyệt đối (lệch nhẹ là toon ra mảng tam giác loang).
- Lớp phủ pha trong không gian tuyến tính: màu sáng trong suốt trên nền tối hiện rất đậm, nên giữ opacity thấp.
- Hiệu ứng mới: import trong `src/vendor/pixelfx/registry.js` + cấu hình trong `fxlayer.ts`.
- Kiểm thử trong trình duyệt qua `window.__rdl` (cuối `main.ts`): `stage(id)`, `unlock(id)`, `fast(giây, điều kiện)`, `cmd(lệnh)`, `grant()`,
  `spawnNear()`, `hazard()`, `popup("loại:id")`, `verifyReplay()`, `drawCalls`. `stage()` vào thẳng trận, không qua màn chờ.

## 4. Ngân sách hiệu năng

- ≤ 80 draw call mỗi khung khi giao tranh (cảnh vẽ 3 lượt: bóng, màu, pháp tuyến). Hiện trận thường 30–45, boss và phó bản tới ~65.
  Thiên thạch gộp một lưới; góc bắn, vòng đỏ báo trước, đạn, tiêm kích, hạt đều là một lưới hoặc `InstancedMesh`.
- Không tạo object mới trong vòng lặp vẽ nếu tránh được; dùng pool.
- Bản build ≤ 8 MB. 60 fps máy tính, ≥ 45 fps điện thoại tầm trung.

## 5. Sau mỗi thay đổi

```bash
npm run typecheck          # luôn
npm run sim                # khi đụng src/core hoặc src/data — TTK phải nằm trong mốc
npm run stage-sim          # khi đụng màn, địch, tàu, trang bị, hồ sơ — mọi màn thắng được với cả 4 tàu, nhật ký chạy lại khớp
                           # (ONLY=1-10 hoặc ONLY=c2 chạy riêng; QUICK=1 bỏ phần hồ sơ)
npm run trial-sim          # khi đụng thử thách, tính chất, đấu trường (ONLY=dg,tw,bh,ar)
npm run life-sim           # khi đụng kinh tế — 14 ngày chơi: tới màn nào, lực chiến so với gợi ý, vàng từ đâu, nhật ký có đi hết không
npm run ship-balance       # khi đụng chỉ số tàu, tiến hóa — bốn tàu ngang sức (BATTLE=1 đo bằng trận thật)
npm run coop-check         # khi đụng src/core — hai máy khớp từng bit, không dùng hàm toán của trình duyệt
npm run art3d              # khi đổi mô hình tàu, công trình, tranh (ONLY=ships,trials chạy riêng)
npm run art3d-hd           # như trên cho bộ ảnh nét cao và biểu tượng app (ONLY=ship-sloop,g-,boss,region,world,app-icon chụp riêng)
npm run build              # gồm check-assets (+ sinh sw.js cho bản cài vào màn hình chính)
npm run ui-check           # khi đụng ui/, main.ts, core/profile.ts — chơi qua mọi chức năng ở 3 cỡ màn hình (ONLY=mobile, PART=sea|meta chạy riêng) (.tmp/ui/)
npm run fit-check          # khi đụng ui/, style.css, hub.css hoặc chữ trong src/data — 5 cỡ màn hình, ~475 cửa sổ chi tiết: nút nằm trọn màn hình,
                           # không khung nào phải cuộn, bấm ra ngoài là đóng (ONLY=740 chạy một cỡ) (.tmp/fit/)
npm run lang-check         # khi thêm, đổi chữ — mọi câu tiếng Việt trong mã có bản tiếng Anh (UILANG=en npm run fit-check đo cả bản tiếng Anh, liệt kê câu còn sót)
npm run visual-check       # khi đụng render/ui — xem ảnh trong .tmp/screenshots/
npm run input-check        # khi đụng input/, core/ship.ts, phần lái trong core/game.ts
npm run gallery            # khi đụng mô hình (.tmp/gallery/)
npm run shots              # bộ ảnh đồ hoạ (.tmp/shots/)
node tools/film.mjs .tmp/film/a.mp4 6-10:frigate:46:10   # quay phim có tiếng: bot chơi thật, vẽ từng khung (màn:tàu:giây đầu:số giây[:hạt giống[:nhánh]])
```

Sim phải đạt: TTK tàu buôn 3–6 giây (Tàu Pháo 2–6), tuần tra 8–20, Đô đốc 12–28 (xuồng giữa chuyến), Kraken 75–130 (xuồng) /
45–100 (Tàu Lướt), lên cấp 7–14 lần mỗi chuyến.
Stage-sim phải đạt: mỗi cặp màn/tàu thắng ít nhất 2/4 lần; cả sáu chương bằng hồ sơ thắng hết; mọi nhật ký trận chạy lại khớp.
Life-sim: lực chiến khi vào màn mới (số giữa) quanh 1,2–1,45 lần gợi ý ở cả 4 tàu; Nhật ký thuyền trưởng đi hết.

Các bộ kiểm có trình duyệt chạy bản nét cao; thêm `GFX=pixel` để kiểm bản nhẹ dự phòng (máy không có GPU vẽ nét cao rất chậm, nên `ui-check` chỉ vẽ 1/6 số khung).

Lần đầu chạy các bộ kiểm có trình duyệt: `npx playwright install chromium` (hoặc đặt CHROME_PATH tới một Chromium có sẵn).
Đọc ảnh chụp để xác nhận: không lỗi console, tàu rõ khối, góc bắn hiện khi có địch gần, HUD không chồng nút cảm ứng.

## 6. Skill nên dùng

Theo mục "Bộ công cụ cho Claude Code" trong GDD: router + web-engines của gamedev-skills/awesome-gamedev-agent-skills;
threejs-game-skills (director, gameplay-systems, game-ui-designer, debug-profiler, qa-release — KHÔNG dùng 3 bộ sinh asset bằng AI);
cloudai-x/threejs-skills; game-ux-ui-skill cho HUD/menu; pixelfx cho hiệu ứng mới.

## 7. Phiếu việc (mỗi gói việc)

Mục tiêu một câu · tiêu chí nghiệm thu kiểm chứng được · thư mục được sửa · test phải qua · ngân sách không vượt.
Con người giữ ba quyết định: chốt góc camera và phong cách, chốt số liệu sau chơi thử, duyệt phát hành.
