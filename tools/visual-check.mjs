// Kiểm tra trực quan: build, mở bản preview bằng Chromium không giao diện ở hai cỡ màn hình,
// chơi thử vài giây, chụp ảnh và báo lỗi console + số draw call.
// Lần đầu cần: npx playwright install chromium
// Chạy: npm run visual-check   (ảnh lưu ở .tmp/screenshots/)
import { booted } from "./ui-kit.mjs";
import { spawn } from "node:child_process";
import { mkdirSync } from "node:fs";
import { chromium } from "playwright";

const PORT = 4179;
/** Cách vẽ để kiểm: nét cao (bản chính, mặc định) hoặc GFX=pixel cho bản nhẹ dự phòng. */
const GFX = process.env.GFX ?? "hd";
const OUT = ".tmp/screenshots";
mkdirSync(OUT, { recursive: true });

// chạy thẳng file vite bằng node để lệnh kill tắt đúng tiến trình (không để server mồ côi)
const server = spawn(process.execPath, ["node_modules/vite/bin/vite.js", "preview", "--port", String(PORT), "--strictPort", "--bypass-lock"], { stdio: "ignore" });
await new Promise((r) => setTimeout(r, 2500));

const sizes = [
  { name: "desktop", width: 1280, height: 720, touch: false },
  { name: "mobile", width: 844, height: 390, touch: true },
];
let failed = false;
const browser = await chromium.launch({
  args: ["--use-gl=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist"],
  // CHROME_PATH: dùng một Chromium có sẵn thay cho bản của Playwright (tuỳ chọn)
  executablePath: process.env.CHROME_PATH || undefined,
});
try {
  for (const s of sizes) {
    const page = await browser.newPage({ viewport: { width: s.width, height: s.height }, hasTouch: s.touch });
    const errors = [];
    page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
    page.on("pageerror", (e) => errors.push(String(e)));
    await page.goto(`http://localhost:${PORT}/?gfx=${GFX}&lang=${process.env.UILANG ?? "vi"}`);
    await booted(page);
    await page.waitForTimeout(2500);
    await page.screenshot({ path: `${OUT}/${s.name}-title.png` });
    await page.evaluate(() => window.__rdl.start(false));
    // WASD lái theo hướng màn hình: S = xuống dưới, rời bến Hang ổ ra biển
    await page.keyboard.down("s");
    await page.waitForTimeout(3000);
    await page.keyboard.up("s");
    // đặt một tàu buôn ngay cạnh mạn phải để thấy pháo tự bắn
    await page.evaluate(() => {
      const st = window.__rdl.state;
      const p = st.player;
      const m = st.ships.find((x) => x.faction === "merchant");
      if (m) {
        m.x = p.x - Math.cos(p.a) * 6;
        m.z = p.z + Math.sin(p.a) * 6;
        m.v = 0;
      }
    });
    // lấy mẫu draw call trong 3 giây giao tranh
    const samples = [];
    for (let i = 0; i < 15; i++) {
      await page.waitForTimeout(200);
      samples.push(await page.evaluate(() => window.__rdl.drawCalls));
    }
    await page.screenshot({ path: `${OUT}/${s.name}-combat.png` });
    const avg = Math.round(samples.reduce((a, b) => a + b, 0) / samples.length), max = Math.max(...samples);
    console.log(`${s.name} ${s.width}×${s.height}: draw call trung bình ${avg}, cao nhất ${max} (ngân sách 80), lỗi console ${errors.length}`);
    for (const e of errors) console.log("  " + e);
    if (errors.length || max > 80) failed = true;
    await page.close();
  }
} finally {
  await browser.close();
  server.kill();
}
console.log(failed ? "visual-check: CÓ VẤN ĐỀ" : `visual-check: OK — xem ảnh trong ${OUT}/`);
process.exit(failed ? 1 : 0);
