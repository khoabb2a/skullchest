// Tranh ngoài trận dựng bằng code: mở tools/artlab trong Chromium, vẽ bằng chính bộ vẽ 3D của game rồi ghi ra src/art/*.png,
// public/icons/* và src/ui/shipAnchors.ts (vị trí miệng động cơ trên tranh tàu). Chạy: npm run art3d
// Chỉ vẽ vài nhóm: ONLY=home,ships npm run art3d
import { mkdirSync, writeFileSync } from "node:fs";
import { chromium } from "playwright";
import sharp from "sharp";
import { createServer } from "vite";
import { writeIndex } from "./art-index.mjs";

const only = process.env.ONLY;
const server = await createServer({ configFile: "vite.config.ts", server: { port: 0, host: "127.0.0.1" }, logLevel: "error" });
await server.listen();
const port = server.httpServer.address().port;
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ["--use-gl=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist"] });
let code = 0;
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 800 } });
  page.on("pageerror", (e) => console.error("lỗi trang:", String(e).slice(0, 400)));
  await page.goto(`http://127.0.0.1:${port}/tools/artlab/index.html${only ? `?only=${only}` : ""}`);
  await page.waitForFunction(() => window.__art || window.__artErr, null, { timeout: 240000 });
  const err = await page.evaluate(() => window.__artErr);
  if (err) throw new Error(err);
  const art = await page.evaluate(() => window.__art);
  mkdirSync("src/art", { recursive: true });
  const anchors = {};
  for (const [name, a] of Object.entries(art)) {
    const png = Buffer.from(a.url.split(",")[1], "base64");
    if (name === "app-icon") {
      for (const [s, f] of [[512, "icon-512.png"], [192, "icon-192.png"], [180, "apple-touch-icon.png"], [32, "favicon-32.png"]])
        await sharp(png).resize(s, s, { kernel: s % a.w === 0 ? "nearest" : "lanczos3" }).png({ compressionLevel: 9, palette: true, colours: 256, dither: 0 }).toFile(`public/icons/${f}`);
      continue;
    }
    await sharp(png).png({ palette: true, colours: 256, dither: 0, compressionLevel: 9, effort: 10 }).toFile(`src/art/${name}.png`);
    if (a.meta) anchors[name] = a.meta;
  }
  if (Object.keys(anchors).length)
    writeFileSync("src/ui/shipAnchors.ts", `// Tự sinh bởi tools/art3d.mjs (npm run art3d) — đừng sửa tay.
// Miệng động cơ trên tranh phi thuyền ở Xưởng: [x, y, bán kính, hướng phun x, hướng phun y] theo pixel của ảnh.
export const SHIP_ANCHORS: Record<string, [number, number, number, number, number][]> = ${JSON.stringify(anchors)};
`);
  const { count, bytes } = writeIndex();
  console.log(`art3d: vẽ ${Object.keys(art).length} tranh; src/art có ${count} ảnh, ${(bytes / 1024).toFixed(0)} KB`);
} catch (e) {
  console.error(String(e).slice(0, 1500));
  code = 1;
} finally {
  await browser.close();
  await server.close();
}
process.exit(code);
