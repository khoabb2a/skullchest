// Ảnh nét cao cho giao diện (phi thuyền, trang bị, boss, phó bản, rương): mở tools/artlab/hd.html trong Chromium,
// chụp bằng đúng mô hình của chế độ nét cao rồi ghi ra src/art/hd/*.webp (biểu tượng app: public/icons/). Chạy: npm run art3d-hd (ONLY=ship-sloop,g-,boss chụp riêng; K=3 là tỉ lệ). Khung 220×144 đơn vị.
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
  const list = (await page.evaluate(() => window.__hd.list)).filter((n) => !only || only.some((o) => n.startsWith(o)));
  for (const name of list) {
    const url = await page.evaluate(([n, k]) => window.__hd.shoot(n, k), [name, K]);
    if (name === "app-icon") {
      const png = Buffer.from(url.split(",")[1], "base64");
      for (const [s, f] of [[512, "icon-512.png"], [192, "icon-192.png"], [180, "apple-touch-icon.png"], [32, "favicon-32.png"]])
        await sharp(png).resize(s, s, { kernel: "lanczos3" }).sharpen(s < 64 ? 0.7 : 0.4).png({ compressionLevel: 9, palette: true, colours: 256, dither: 0.9 }).toFile(`public/icons/${f}`);
      continue;
    }
    await sharp(Buffer.from(url.split(",")[1], "base64")).webp({ quality: name.startsWith("ship-") ? 68 : 78, alphaQuality: 80, effort: 6 }).toFile(`src/art/hd/${name}.webp`);
  }
  // bản đồ chương và tinh đồ: dựng một thế giới 3D đúng chỗ các nút màn rồi chụp bằng chính đường vẽ của trận
  const maps = ["region-1-1", "region-1-2", "region-1-3", "region-2-1", "region-2-2", "region-2-3", "world"].filter((n) => !only || only.some((o) => n.startsWith(o)));
  if (maps.length) {
    const g = await browser.newPage({ viewport: { width: 1600, height: 799 } });
    g.on("pageerror", (e) => console.error("lỗi trang:", String(e).slice(0, 600)));
    const open = async () => {
      await g.goto(`http://127.0.0.1:${server.httpServer.address().port}/?gfx=hd`, { waitUntil: "commit", timeout: 120000 });
      await g.waitForFunction(() => window.__rdl, null, { timeout: 240000 });
      await g.addScriptTag({ type: "module", url: "/tools/artlab/hdmaps.ts" });
      await g.waitForFunction(() => window.__map, null, { timeout: 60000 });
    };
    for (const n of maps) {
      // lần đầu Vite có thể tự tải lại trang khi gặp thư viện mới: mở lại rồi làm tiếp
      for (let k = 0; k < 4; k++) {
        try {
          if (k || n === maps[0]) await open();
          await g.evaluate((n) => window.__map(n), n);
          break;
        } catch (e) {
          console.log(`  ${n}: thử lại (${String(e).slice(0, 80)})`);
          await g.waitForTimeout(2000);
        }
      }
      await g.waitForTimeout(300);
      await sharp(await g.screenshot({ timeout: 120000 })).webp({ quality: 76, effort: 6 }).toFile(`src/art/hd/${n}.webp`);
    }
    await g.close();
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
