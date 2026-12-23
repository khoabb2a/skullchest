// Ảnh phi thuyền nét cao cho giao diện (Xưởng tàu, chọn tàu, trang phục, đấu trường, màn chờ): mở tools/artlab/hd.html trong Chromium,
// chụp bằng đúng mô hình của chế độ nét cao rồi ghi ra src/art/hd/*.webp. Chạy: npm run art3d-hd (ONLY=sloop,brig chụp riêng; K=3 là tỉ lệ). Khung 220×144 đơn vị.
import { mkdirSync, statSync, readdirSync } from "node:fs";
import { chromium } from "playwright";
import sharp from "sharp";
import { createServer } from "vite";

const only = process.env.ONLY?.split(","), K = Number(process.env.K ?? 2.7);
const server = await createServer({ configFile: "vite.config.ts", server: { port: 0, host: "127.0.0.1" }, logLevel: "error" });
await server.listen();
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist", "--enable-unsafe-swiftshader"] });
let code = 0;
try {
  const page = await browser.newPage();
  page.on("pageerror", (e) => console.error("lỗi trang:", String(e).slice(0, 600)));
  await page.goto(`http://127.0.0.1:${server.httpServer.address().port}/tools/artlab/hd.html?gfx=hd`);
  await page.waitForFunction(() => window.__hd, null, { timeout: 240000 });
  mkdirSync("src/art/hd", { recursive: true });
  const list = (await page.evaluate(() => window.__hd.list)).filter((n) => !only || only.some((o) => n.startsWith(`ship-${o}`)));
  for (const name of list) {
    const url = await page.evaluate(([n, k]) => window.__hd.shoot(n, k), [name, K]);
    await sharp(Buffer.from(url.split(",")[1], "base64")).webp({ quality: 74, alphaQuality: 80, effort: 6 }).toFile(`src/art/hd/${name}.webp`);
  }
  const files = readdirSync("src/art/hd");
  console.log(`art3d-hd: chụp ${list.length} ảnh; src/art/hd có ${files.length} ảnh, ${(files.reduce((a, f) => a + statSync(`src/art/hd/${f}`).size, 0) / 1024).toFixed(0)} KB`);
} catch (e) {
  console.error(String(e).slice(0, 1500));
  code = 1;
} finally {
  await browser.close();
  await server.close();
}
process.exit(code);
